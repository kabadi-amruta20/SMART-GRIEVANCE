import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  createBootstrapAdmin,
  createComplaintRecord,
  ensureAdminRecordForUser,
  findComplaintByAttachment,
  findRawUserByEmail,
  getAdminComplaints,
  getAllFeedbackForAdmin,
  getAllUsersForAdmin,
  getCategoriesWithDefaults,
  getComplaintByCode,
  getComplaintsForUser,
  getDepartmentsWithCounts,
  getPublicStats,
  hasPasswordAdmin,
  registerCitizenUser,
  setPasswordResetToken,
  submitComplaintFeedback,
  updateComplaintByAdmin,
  updateUserPassword,
  updateUserProfile,
  type ComplaintPriority,
  type ComplaintStatus,
} from './src/db/queries.ts';
import {
  createSessionToken,
  generateResetCode,
  hashPassword,
  hashResetCode,
  safeCompareStrings,
  verifyPassword,
} from './src/lib/security.ts';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';

const PORT = 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
      if (!ext) {
        cb(new Error('Only JPG, PNG, WEBP, and PDF attachments are allowed.'), '');
        return;
      }
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Please upload JPG, PNG, WEBP, or PDF.'));
    }
  },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_FILENAME_RE = /^[a-f0-9-]+\.(jpg|jpeg|png|webp|pdf)$/i;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // --- Public Directory & Stats ---

  app.get('/api/public/stats', async (_req, res) => {
    try {
      const stats = await getPublicStats();
      res.json(stats);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load stats.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/departments', async (_req, res) => {
    try {
      const list = await getDepartmentsWithCounts();
      res.json({ departments: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load departments.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/categories', async (_req, res) => {
    try {
      const list = await getCategoriesWithDefaults();
      res.json({ categories: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load categories.';
      res.status(500).json({ error: msg });
    }
  });

  // Public complaint tracking by Complaint ID (masks personal email/phone for public viewers)
  app.get('/api/complaints/track/:code', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const rawCode = String(req.params['code'] ?? '').trim();
      if (!rawCode || rawCode.length > 40) {
        res.status(400).json({ error: 'Please enter a valid Complaint ID.' });
        return;
      }

      const record = await getComplaintByCode(rawCode);
      if (!record) {
        res.status(404).json({
          error: `No complaint found with tracking ID "${rawCode.toUpperCase()}".`,
        });
        return;
      }

      const isOwnerOrAdmin =
        req.authUser &&
        (req.authUser.role === 'admin' || req.authUser.id === record.userId);

      res.json({
        complaint: {
          ...record,
          citizenEmail: isOwnerOrAdmin ? record.citizenEmail : undefined,
          citizenPhone: isOwnerOrAdmin ? record.citizenPhone : undefined,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Tracking lookup failed.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Authentication Routes ---

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.get('/api/auth/admin-status', async (_req, res) => {
    try {
      const envPasscodeSet = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const dbAdminExists = await hasPasswordAdmin();
      res.json({
        needsBootstrap: !envPasscodeSet && !dbAdminExists,
        passcodeConfigured: envPasscodeSet,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to check admin setup.';
      res.status(500).json({ error: msg });
    }
  });

  // One-time first-run Admin Setup / Claim route (locks once claimed or if ADMIN_PASSCODE is set)
  app.post('/api/auth/admin-bootstrap', async (req, res) => {
    try {
      const envPasscodeSet = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const dbAdminExists = await hasPasswordAdmin();
      if (envPasscodeSet || dbAdminExists) {
        res.status(403).json({
          error: 'Administrator account is already configured. Please use Admin Sign In.',
        });
        return;
      }

      const name = String(req.body?.name ?? '').trim();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const phone = String(req.body?.phone ?? '').trim();
      const password = String(req.body?.password ?? '');
      const designation =
        String(req.body?.designation ?? '').trim() || 'Chief Grievance Officer';

      if (name.length < 2 || !EMAIL_RE.test(email) || password.length < 8) {
        res.status(400).json({
          error:
            'Provide a valid name, email address, and a password of at least 8 characters.',
        });
        return;
      }

      const user = await createBootstrapAdmin({
        name,
        email,
        phone,
        passwordHash: hashPassword(password),
        designation,
      });

      const token = createSessionToken({
        userId: user.id,
        email: user.email,
        role: 'admin',
      });

      res.status(201).json({ user, token });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Admin setup failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const phone = String(req.body?.phone ?? '').trim();
      const password = String(req.body?.password ?? '');

      if (name.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!EMAIL_RE.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phone.length < 7 || phone.length > 20) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const existing = await findRawUserByEmail(email);
      if (existing) {
        res.status(409).json({
          error: 'An account with this email already exists. Please sign in instead.',
        });
        return;
      }

      const user = await registerCitizenUser({
        name,
        email,
        phone,
        passwordHash: hashPassword(password),
      });

      const token = createSessionToken({
        userId: user.id,
        email: user.email,
        role: 'citizen',
      });

      res.status(201).json({ user, token });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Registration failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!EMAIL_RE.test(email) || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const rawUser = await findRawUserByEmail(email);
      if (!rawUser || !rawUser.passwordHash) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (!verifyPassword(password, rawUser.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const role = rawUser.role === 'admin' ? 'admin' : 'citizen';
      const adminRow =
        role === 'admin' ? await ensureAdminRecordForUser(rawUser.id) : null;

      const token = createSessionToken({
        userId: rawUser.id,
        email: rawUser.email,
        role,
      });

      res.json({
        token,
        user: {
          id: rawUser.id,
          uid: rawUser.uid,
          name: rawUser.name,
          email: rawUser.email,
          phone: rawUser.phone,
          role,
          hasPassword: true,
          createdAt: rawUser.createdAt,
          adminDesignation: adminRow?.designation ?? null,
          adminEmployeeCode: adminRow?.employeeCode ?? null,
          adminId: adminRow?.id ?? null,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/admin-login', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!EMAIL_RE.test(email) || !password) {
        res.status(400).json({ error: 'Admin email and password are required.' });
        return;
      }

      const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
      const rawUser = await findRawUserByEmail(email);

      // Case 1: Configured server-side ADMIN_PASSCODE overrides fallback
      if (envPasscode && safeCompareStrings(password, envPasscode)) {
        const adminUser = rawUser
          ? await createBootstrapAdmin({
              name: rawUser.name,
              email: rawUser.email,
              phone: rawUser.phone,
              passwordHash: rawUser.passwordHash ?? hashPassword(password),
              designation: 'Chief Grievance Officer',
            })
          : await createBootstrapAdmin({
              name: email.split('@')[0] || 'Administrator',
              email,
              phone: '',
              passwordHash: hashPassword(password),
              designation: 'Chief Grievance Officer',
            });

        const token = createSessionToken({
          userId: adminUser.id,
          email: adminUser.email,
          role: 'admin',
        });
        res.json({ user: adminUser, token });
        return;
      }

      // Case 2: Claimed DB admin with scrypt-hashed password
      if (
        !rawUser ||
        rawUser.role !== 'admin' ||
        !rawUser.passwordHash ||
        !verifyPassword(password, rawUser.passwordHash)
      ) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const adminRow = await ensureAdminRecordForUser(rawUser.id);
      const token = createSessionToken({
        userId: rawUser.id,
        email: rawUser.email,
        role: 'admin',
      });

      res.json({
        token,
        user: {
          id: rawUser.id,
          uid: rawUser.uid,
          name: rawUser.name,
          email: rawUser.email,
          phone: rawUser.phone,
          role: 'admin' as const,
          hasPassword: true,
          createdAt: rawUser.createdAt,
          adminDesignation: adminRow.designation,
          adminEmployeeCode: adminRow.employeeCode,
          adminId: adminRow.id,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Admin sign-in failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const rawUser = await findRawUserByEmail(email);
      if (!rawUser || !rawUser.passwordHash) {
        res.status(404).json({
          error:
            'No password-registered account was found for that email. If you use Google Sign-In, please sign in with Google.',
        });
        return;
      }

      const { plain, hash } = generateResetCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await setPasswordResetToken(rawUser.id, hash, expiresAt);

      res.json({
        message: 'A 6-digit password reset verification code has been generated (valid for 15 minutes).',
        verificationCodePreview: plain,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Reset request failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const code = String(req.body?.code ?? '').trim();
      const newPassword = String(req.body?.newPassword ?? '');

      if (!EMAIL_RE.test(email) || code.length !== 6 || newPassword.length < 6) {
        res.status(400).json({
          error:
            'Provide your email, the 6-digit reset code, and a new password (min 6 characters).',
        });
        return;
      }

      const rawUser = await findRawUserByEmail(email);
      if (
        !rawUser ||
        !rawUser.resetTokenHash ||
        !rawUser.resetTokenExpiresAt ||
        new Date() > new Date(rawUser.resetTokenExpiresAt)
      ) {
        res.status(400).json({ error: 'Reset code is invalid or has expired.' });
        return;
      }

      const incomingHash = hashResetCode(code);
      if (!safeCompareStrings(incomingHash, rawUser.resetTokenHash)) {
        res.status(400).json({ error: 'Verification code does not match.' });
        return;
      }

      await updateUserPassword(rawUser.id, hashPassword(newPassword));
      res.json({ message: 'Your password has been updated. You can now sign in.' });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Password reset failed.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Profile Management ---

  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const phone = String(req.body?.phone ?? '').trim();
      if (name.length < 2) {
        res.status(400).json({ error: 'Name must be at least 2 characters.' });
        return;
      }
      if (phone.length > 25) {
        res.status(400).json({ error: 'Phone number is too long.' });
        return;
      }
      const updated = await updateUserProfile(req.authUser!.id, { name, phone });
      res.json({ user: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Profile update failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/profile/password', requireAuth, async (req: AuthRequest, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }

      const rawUser = await findRawUserByEmail(req.authUser!.email);
      if (!rawUser) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      if (rawUser.passwordHash && !verifyPassword(currentPassword, rawUser.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }

      await updateUserPassword(rawUser.id, hashPassword(newPassword));
      res.json({ message: 'Password updated successfully.' });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Password change failed.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Citizen Complaint Management ---

  app.get('/api/complaints/mine', requireAuth, async (req: AuthRequest, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      const rows = await getComplaintsForUser(req.authUser!.id, status, search);
      res.json({ complaints: rows });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load complaints.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/complaints', requireAuth, (req: AuthRequest, res) => {
    upload.single('attachment')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({
          error:
            uploadErr instanceof Error
              ? uploadErr.message
              : 'Attachment upload failed.',
        });
        return;
      }

      try {
        const title = String(req.body?.title ?? '').trim();
        const description = String(req.body?.description ?? '').trim();
        const location = String(req.body?.location ?? '').trim();
        const categoryId = Number(req.body?.categoryId);
        const departmentId = Number(req.body?.departmentId);
        const rawPriority = String(req.body?.priority ?? 'Normal').trim();
        const priority: ComplaintPriority = (
          COMPLAINT_PRIORITIES as readonly string[]
        ).includes(rawPriority)
          ? (rawPriority as ComplaintPriority)
          : 'Normal';

        if (title.length < 5 || title.length > 160) {
          if (req.file) fs.unlink(req.file.path, () => {});
          res.status(400).json({
            error: 'Complaint title must be between 5 and 160 characters.',
          });
          return;
        }
        if (description.length < 15 || description.length > 3000) {
          if (req.file) fs.unlink(req.file.path, () => {});
          res.status(400).json({
            error: 'Detailed description must be between 15 and 3000 characters.',
          });
          return;
        }
        if (!Number.isInteger(categoryId) || !Number.isInteger(departmentId)) {
          if (req.file) fs.unlink(req.file.path, () => {});
          res.status(400).json({
            error: 'Please select a valid complaint category and department.',
          });
          return;
        }

        const complaint = await createComplaintRecord({
          userId: req.authUser!.id,
          citizenName: req.authUser!.name,
          title,
          description,
          categoryId,
          departmentId,
          location,
          priority,
          attachmentName: req.file?.originalname ?? null,
          attachmentType: req.file?.mimetype ?? null,
          attachmentPath: req.file?.filename ?? null,
        });

        res.status(201).json({ complaint });
      } catch (error: unknown) {
        if (req.file) fs.unlink(req.file.path, () => {});
        const msg = error instanceof Error ? error.message : 'Submission failed.';
        res.status(500).json({ error: msg });
      }
    });
  });

  app.post('/api/complaints/:id/feedback', requireAuth, async (req: AuthRequest, res) => {
    try {
      const complaintId = Number(req.params['id']);
      const rating = Number(req.body?.rating);
      const comments = String(req.body?.comments ?? '').trim();

      if (!Number.isInteger(complaintId)) {
        res.status(400).json({ error: 'Invalid complaint ID.' });
        return;
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
        return;
      }
      if (comments.length < 3 || comments.length > 1000) {
        res.status(400).json({
          error: 'Please share a brief comment (3 to 1000 characters).',
        });
        return;
      }

      const result = await submitComplaintFeedback({
        complaintId,
        userId: req.authUser!.id,
        rating,
        comments,
      });

      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({ feedback: result.feedback });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to submit feedback.';
      res.status(500).json({ error: msg });
    }
  });

  // Confined Attachment Download Route
  app.get('/api/attachments/:filename', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const filename = String(req.params['filename'] ?? '');
      if (!SAFE_FILENAME_RE.test(filename)) {
        res.status(400).json({ error: 'Invalid attachment reference.' });
        return;
      }

      const complaint = await findComplaintByAttachment(filename);
      if (!complaint) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }

      const trackingCode = String(req.query['code'] ?? '').trim().toUpperCase();
      const authorized =
        (req.authUser &&
          (req.authUser.role === 'admin' || req.authUser.id === complaint.userId)) ||
        (trackingCode && trackingCode === complaint.complaintCode.toUpperCase());

      if (!authorized) {
        res.status(403).json({ error: 'Access denied for this attachment.' });
        return;
      }

      const resolvedPath = path.resolve(UPLOAD_DIR, filename);
      if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        res.status(404).json({ error: 'Attachment file is unavailable.' });
        return;
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (complaint.attachmentType) {
        res.setHeader('Content-Type', complaint.attachmentType);
      }
      res.sendFile(resolvedPath);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to retrieve attachment.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Admin Module Routes (RBAC Protected) ---

  app.get('/api/admin/dashboard', requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const [stats, departments, categories] = await Promise.all([
        getPublicStats(),
        getDepartmentsWithCounts(),
        getCategoriesWithDefaults(),
      ]);
      res.json({ stats, departments, categories });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load admin overview.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/complaints', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const categoryId = req.query['categoryId'] ? Number(req.query['categoryId']) : undefined;
      const departmentId = req.query['departmentId']
        ? Number(req.query['departmentId'])
        : undefined;

      const list = await getAdminComplaints({
        search,
        status,
        categoryId,
        departmentId,
      });
      res.json({ complaints: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load complaints.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/admin/complaints/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const complaintId = Number(req.params['id']);
      const rawStatus = String(req.body?.status ?? '').trim();
      const departmentId = Number(req.body?.departmentId);
      const remarks = String(req.body?.remarks ?? '').trim();

      if (!Number.isInteger(complaintId) || !Number.isInteger(departmentId)) {
        res.status(400).json({ error: 'Valid complaint and department IDs are required.' });
        return;
      }
      if (!(COMPLAINT_STATUSES as readonly string[]).includes(rawStatus)) {
        res.status(400).json({ error: 'Invalid complaint status value.' });
        return;
      }
      if (remarks.length > 2000) {
        res.status(400).json({ error: 'Remarks cannot exceed 2000 characters.' });
        return;
      }

      const updated = await updateComplaintByAdmin({
        complaintId,
        status: rawStatus as ComplaintStatus,
        departmentId,
        remarks,
        adminUser: req.authUser!,
      });

      if (!updated) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      res.json({ complaint: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update complaint.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/users', requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const list = await getAllUsersForAdmin();
      res.json({ users: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load users.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/feedback', requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const list = await getAllFeedbackForAdmin();
      res.json({ feedback: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load feedback.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Vite / Static Frontend Serving ---

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Grievance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
