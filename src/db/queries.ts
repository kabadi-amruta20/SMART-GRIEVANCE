import { and, desc, eq, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  admins,
  complaintCategories,
  complaintStatusHistory,
  complaints,
  departments,
  feedback,
  users,
} from './schema.ts';
import { generateComplaintCode } from '../lib/security.ts';

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export interface SafeUser {
  id: number;
  uid: string | null;
  name: string;
  email: string;
  phone: string;
  role: 'citizen' | 'admin';
  hasPassword: boolean;
  createdAt: Date;
  adminDesignation?: string | null;
  adminEmployeeCode?: string | null;
  adminId?: number | null;
}

function toSafeUser(
  row: typeof users.$inferSelect,
  adminRow?: typeof admins.$inferSelect | null,
): SafeUser {
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role === 'admin' ? 'admin' : 'citizen',
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt,
    adminDesignation: adminRow?.designation ?? null,
    adminEmployeeCode: adminRow?.employeeCode ?? null,
    adminId: adminRow?.id ?? null,
  };
}

let referenceSeeded = false;

export async function ensureReferenceData(): Promise<void> {
  if (referenceSeeded) return;
  try {
    const existing = await db.select({ id: departments.id }).from(departments).limit(1);
    if (existing.length > 0) {
      referenceSeeded = true;
      return;
    }

    const insertedDepts = await db
      .insert(departments)
      .values([
        {
          name: 'Public Works & Roads',
          code: 'PWD',
          description: 'Road resurfacing, potholes, bridges, footpaths, and storm drainage maintenance.',
          contactEmail: 'pwd@smartgrievance.gov',
          slaHours: 72,
        },
        {
          name: 'Water Supply & Sewage',
          code: 'WAT',
          description: 'Drinking water pipelines, pressure issues, leakage repair, and sewerage lines.',
          contactEmail: 'water@smartgrievance.gov',
          slaHours: 48,
        },
        {
          name: 'Sanitation & Waste Management',
          code: 'SAN',
          description: 'Door-to-door garbage collection, street sweeping, and waste disposal bins.',
          contactEmail: 'sanitation@smartgrievance.gov',
          slaHours: 24,
        },
        {
          name: 'Electricity & Street Lighting',
          code: 'ELE',
          description: 'Streetlight outages, exposed cables, power fluctuations, and transformer repairs.',
          contactEmail: 'electricity@smartgrievance.gov',
          slaHours: 36,
        },
        {
          name: 'Public Health & Safety',
          code: 'HLT',
          description: 'Vector control, food safety inspections, municipal clinics, and sanitation hazards.',
          contactEmail: 'health@smartgrievance.gov',
          slaHours: 48,
        },
        {
          name: 'Transport & Traffic Control',
          code: 'TRN',
          description: 'Traffic signals, public bus stops, pedestrian crossings, and signage maintenance.',
          contactEmail: 'transport@smartgrievance.gov',
          slaHours: 72,
        },
      ])
      .onConflictDoNothing()
      .returning();

    const allDepts =
      insertedDepts.length > 0 ? insertedDepts : await db.select().from(departments);
    const byCode = new Map(allDepts.map((d) => [d.code, d.id]));

    await db
      .insert(complaintCategories)
      .values([
        {
          name: 'Road & Pothole Damage',
          defaultDepartmentId: byCode.get('PWD') ?? null,
          description: 'Damaged asphalt, potholes, broken sidewalks, or blocked storm drains.',
        },
        {
          name: 'Water Supply Disruption',
          defaultDepartmentId: byCode.get('WAT') ?? null,
          description: 'Low water pressure, pipeline leaks, contaminated supply, or sewage overflow.',
        },
        {
          name: 'Garbage & Waste Collection',
          defaultDepartmentId: byCode.get('SAN') ?? null,
          description: 'Missed collection schedules, overflowing bins, or illegal dumping.',
        },
        {
          name: 'Streetlight & Power Outage',
          defaultDepartmentId: byCode.get('ELE') ?? null,
          description: 'Non-functioning street lamps, flickering poles, or damaged electrical boxes.',
        },
        {
          name: 'Public Hygiene & Health Hazard',
          defaultDepartmentId: byCode.get('HLT') ?? null,
          description: 'Stagnant water, pest breeding grounds, or municipal clinic service concerns.',
        },
        {
          name: 'Traffic Signal & Signage',
          defaultDepartmentId: byCode.get('TRN') ?? null,
          description: 'Malfunctioning traffic lights, faded crosswalks, or damaged road signs.',
        },
      ])
      .onConflictDoNothing();

    referenceSeeded = true;
  } catch (error) {
    console.error('Reference data check failed:', error);
    throw new Error('Unable to load reference directory. Please try again later.', {
      cause: error,
    });
  }
}

export async function findUserById(id: number): Promise<SafeUser | null> {
  try {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!row) return null;
    const [adminRow] =
      row.role === 'admin'
        ? await db.select().from(admins).where(eq(admins.userId, row.id)).limit(1)
        : [];
    return toSafeUser(row, adminRow);
  } catch (error) {
    console.error('Database user lookup by id failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function findRawUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    return row ?? null;
  } catch (error) {
    console.error('Database user lookup by email failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function ensureAdminRecordForUser(
  userId: number,
  designation = 'Chief Grievance Officer',
): Promise<typeof admins.$inferSelect> {
  try {
    const [existing] = await db
      .select()
      .from(admins)
      .where(eq(admins.userId, userId))
      .limit(1);
    if (existing) return existing;

    const employeeCode = `ADM-${String(userId).padStart(4, '0')}`;
    const [created] = await db
      .insert(admins)
      .values({
        userId,
        designation,
        employeeCode,
      })
      .onConflictDoUpdate({
        target: admins.userId,
        set: { designation },
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Admin profile creation failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  name: string;
  promoteToAdmin?: boolean;
}): Promise<SafeUser> {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();

    // Check if an account already exists with this email (link UID seamlessly)
    const [existingByEmail] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let savedUser: typeof users.$inferSelect;
    if (existingByEmail) {
      const nextRole =
        params.promoteToAdmin || existingByEmail.role === 'admin' ? 'admin' : 'citizen';
      const [updated] = await db
        .update(users)
        .set({
          uid: params.uid,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail.id))
        .returning();
      savedUser = updated;
    } else {
      const [upserted] = await db
        .insert(users)
        .values({
          uid: params.uid,
          email: normalizedEmail,
          name: params.name,
          role: params.promoteToAdmin ? 'admin' : 'citizen',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            updatedAt: new Date(),
          },
        })
        .returning();
      savedUser = upserted;
    }

    let adminRow: typeof admins.$inferSelect | null = null;
    if (savedUser.role === 'admin') {
      adminRow = await ensureAdminRecordForUser(savedUser.id);
    }

    return toSafeUser(savedUser, adminRow);
  } catch (error) {
    console.error('Firebase user sync failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function registerCitizenUser(params: {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
}): Promise<SafeUser> {
  try {
    const [created] = await db
      .insert(users)
      .values({
        name: params.name.trim(),
        email: params.email.trim().toLowerCase(),
        phone: params.phone.trim(),
        passwordHash: params.passwordHash,
        role: 'citizen',
      })
      .returning();
    return toSafeUser(created);
  } catch (error) {
    console.error('Citizen registration failed:', error);
    throw new Error('Registration failed. Please check your details.', { cause: error });
  }
}

export async function hasPasswordAdmin(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), isNotNull(users.passwordHash)))
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    console.error('Admin check failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createBootstrapAdmin(params: {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  designation: string;
}): Promise<SafeUser> {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let savedUser: typeof users.$inferSelect;
    if (existing) {
      const [updated] = await db
        .update(users)
        .set({
          name: params.name.trim(),
          phone: params.phone.trim(),
          passwordHash: params.passwordHash,
          role: 'admin',
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      savedUser = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          name: params.name.trim(),
          email: normalizedEmail,
          phone: params.phone.trim(),
          passwordHash: params.passwordHash,
          role: 'admin',
        })
        .returning();
      savedUser = created;
    }

    const adminRow = await ensureAdminRecordForUser(savedUser.id, params.designation);
    return toSafeUser(savedUser, adminRow);
  } catch (error) {
    console.error('Bootstrap admin creation failed:', error);
    throw new Error('Could not initialize administrator account.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: { name: string; phone: string },
): Promise<SafeUser | null> {
  try {
    const [updated] = await db
      .update(users)
      .set({
        name: updates.name.trim(),
        phone: updates.phone.trim(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    if (!updated) return null;
    const [adminRow] =
      updated.role === 'admin'
        ? await db.select().from(admins).where(eq(admins.userId, updated.id)).limit(1)
        : [];
    return toSafeUser(updated, adminRow);
  } catch (error) {
    console.error('Profile update failed:', error);
    throw new Error('Failed to update profile.', { cause: error });
  }
}

export async function updateUserPassword(
  userId: number,
  passwordHash: string,
): Promise<void> {
  try {
    await db
      .update(users)
      .set({
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Password update failed:', error);
    throw new Error('Failed to update password.', { cause: error });
  }
}

export async function setPasswordResetToken(
  userId: number,
  resetTokenHash: string,
  expiresAt: Date,
): Promise<void> {
  try {
    await db
      .update(users)
      .set({
        resetTokenHash,
        resetTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Setting reset token failed:', error);
    throw new Error('Failed to process password reset request.', { cause: error });
  }
}

export async function getDepartmentsWithCounts() {
  try {
    await ensureReferenceData();
    const rows = await db
      .select({
        id: departments.id,
        name: departments.name,
        code: departments.code,
        description: departments.description,
        contactEmail: departments.contactEmail,
        slaHours: departments.slaHours,
        complaintCount: sql<number>`count(${complaints.id})::int`,
      })
      .from(departments)
      .leftJoin(complaints, eq(complaints.departmentId, departments.id))
      .groupBy(departments.id)
      .orderBy(departments.name);
    return rows;
  } catch (error) {
    console.error('Fetching departments failed:', error);
    throw new Error('Failed to load departments.', { cause: error });
  }
}

export async function getCategoriesWithDefaults() {
  try {
    await ensureReferenceData();
    const rows = await db
      .select({
        id: complaintCategories.id,
        name: complaintCategories.name,
        defaultDepartmentId: complaintCategories.defaultDepartmentId,
        defaultDepartmentName: departments.name,
        description: complaintCategories.description,
        complaintCount: sql<number>`count(${complaints.id})::int`,
      })
      .from(complaintCategories)
      .leftJoin(departments, eq(complaintCategories.defaultDepartmentId, departments.id))
      .leftJoin(complaints, eq(complaints.categoryId, complaintCategories.id))
      .groupBy(complaintCategories.id, departments.name)
      .orderBy(complaintCategories.name);
    return rows;
  } catch (error) {
    console.error('Fetching categories failed:', error);
    throw new Error('Failed to load complaint categories.', { cause: error });
  }
}

export async function getPublicStats() {
  try {
    await ensureReferenceData();
    const [totals] = await db
      .select({
        total: sql<number>`count(*)::int`,
        submitted: sql<number>`count(*) filter (where ${complaints.status} = 'Submitted')::int`,
        underReview: sql<number>`count(*) filter (where ${complaints.status} = 'Under Review')::int`,
        inProgress: sql<number>`count(*) filter (where ${complaints.status} = 'In Progress')::int`,
        resolved: sql<number>`count(*) filter (where ${complaints.status} = 'Resolved')::int`,
        rejected: sql<number>`count(*) filter (where ${complaints.status} = 'Rejected')::int`,
      })
      .from(complaints);

    const [ratingAgg] = await db
      .select({
        avgRating: sql<number>`coalesce(round(avg(${feedback.rating})::numeric, 1), 0)::float`,
        feedbackCount: sql<number>`count(*)::int`,
      })
      .from(feedback);

    const [userCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    const recentSampleCodes = await db
      .select({
        complaintCode: complaints.complaintCode,
        title: complaints.title,
        status: complaints.status,
      })
      .from(complaints)
      .orderBy(desc(complaints.createdAt))
      .limit(4);

    return {
      totalComplaints: totals?.total ?? 0,
      pendingComplaints: (totals?.submitted ?? 0) + (totals?.underReview ?? 0),
      submittedComplaints: totals?.submitted ?? 0,
      underReviewComplaints: totals?.underReview ?? 0,
      inProgressComplaints: totals?.inProgress ?? 0,
      resolvedComplaints: totals?.resolved ?? 0,
      rejectedComplaints: totals?.rejected ?? 0,
      avgRating: ratingAgg?.avgRating ?? 0,
      feedbackCount: ratingAgg?.feedbackCount ?? 0,
      totalUsers: userCount?.count ?? 0,
      sampleCodes: recentSampleCodes,
    };
  } catch (error) {
    console.error('Fetching stats failed:', error);
    throw new Error('Failed to load dashboard statistics.', { cause: error });
  }
}

export async function createComplaintRecord(params: {
  userId: number;
  citizenName: string;
  title: string;
  description: string;
  categoryId: number;
  departmentId: number;
  location: string;
  priority: ComplaintPriority;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentPath?: string | null;
}) {
  try {
    let complaintCode = generateComplaintCode();
    // Ensure uniqueness against rare collision
    for (let attempt = 0; attempt < 4; attempt++) {
      const existing = await db
        .select({ id: complaints.id })
        .from(complaints)
        .where(eq(complaints.complaintCode, complaintCode))
        .limit(1);
      if (existing.length === 0) break;
      complaintCode = generateComplaintCode();
    }

    const [created] = await db
      .insert(complaints)
      .values({
        complaintCode,
        userId: params.userId,
        title: params.title.trim(),
        description: params.description.trim(),
        categoryId: params.categoryId,
        departmentId: params.departmentId,
        location: params.location.trim(),
        priority: params.priority,
        status: 'Submitted',
        attachmentName: params.attachmentName ?? null,
        attachmentType: params.attachmentType ?? null,
        attachmentPath: params.attachmentPath ?? null,
      })
      .returning();

    await db.insert(complaintStatusHistory).values({
      complaintId: created.id,
      status: 'Submitted',
      remarks: `Complaint registered online and assigned tracking ID ${complaintCode}.`,
      updatedByUserId: params.userId,
      updatedByName: params.citizenName,
    });

    return getComplaintByCode(created.complaintCode);
  } catch (error) {
    console.error('Creating complaint failed:', error);
    throw new Error('Failed to submit complaint. Please try again.', { cause: error });
  }
}

async function hydrateComplaintDetails(rows: Array<{
  id: number;
  complaintCode: string;
  userId: number;
  citizenName: string;
  citizenEmail: string;
  citizenPhone: string;
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  departmentId: number;
  departmentName: string;
  departmentCode: string;
  location: string;
  priority: string;
  status: string;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentPath: string | null;
  adminRemarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}>) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const historyRows = await db
    .select({
      id: complaintStatusHistory.id,
      complaintId: complaintStatusHistory.complaintId,
      status: complaintStatusHistory.status,
      remarks: complaintStatusHistory.remarks,
      updatedByName: complaintStatusHistory.updatedByName,
      createdAt: complaintStatusHistory.createdAt,
    })
    .from(complaintStatusHistory)
    .where(inArray(complaintStatusHistory.complaintId, ids))
    .orderBy(complaintStatusHistory.createdAt);

  const feedbackRows = await db
    .select({
      id: feedback.id,
      complaintId: feedback.complaintId,
      rating: feedback.rating,
      comments: feedback.comments,
      createdAt: feedback.createdAt,
    })
    .from(feedback)
    .where(inArray(feedback.complaintId, ids));

  const historyMap = new Map<number, typeof historyRows>();
  for (const h of historyRows) {
    const arr = historyMap.get(h.complaintId) ?? [];
    arr.push(h);
    historyMap.set(h.complaintId, arr);
  }

  const feedbackMap = new Map<number, (typeof feedbackRows)[number]>();
  for (const f of feedbackRows) {
    feedbackMap.set(f.complaintId, f);
  }

  return rows.map((row) => ({
    ...row,
    history: historyMap.get(row.id) ?? [],
    feedback: feedbackMap.get(row.id) ?? null,
  }));
}

function baseComplaintSelect() {
  return db
    .select({
      id: complaints.id,
      complaintCode: complaints.complaintCode,
      userId: complaints.userId,
      citizenName: users.name,
      citizenEmail: users.email,
      citizenPhone: users.phone,
      title: complaints.title,
      description: complaints.description,
      categoryId: complaints.categoryId,
      categoryName: complaintCategories.name,
      departmentId: complaints.departmentId,
      departmentName: departments.name,
      departmentCode: departments.code,
      location: complaints.location,
      priority: complaints.priority,
      status: complaints.status,
      attachmentName: complaints.attachmentName,
      attachmentType: complaints.attachmentType,
      attachmentPath: complaints.attachmentPath,
      adminRemarks: complaints.adminRemarks,
      createdAt: complaints.createdAt,
      updatedAt: complaints.updatedAt,
    })
    .from(complaints)
    .innerJoin(users, eq(complaints.userId, users.id))
    .innerJoin(complaintCategories, eq(complaints.categoryId, complaintCategories.id))
    .innerJoin(departments, eq(complaints.departmentId, departments.id));
}

export async function getComplaintByCode(code: string) {
  try {
    const normalized = code.trim().toUpperCase();
    const rows = await baseComplaintSelect()
      .where(ilike(complaints.complaintCode, normalized))
      .limit(1);
    const hydrated = await hydrateComplaintDetails(rows);
    return hydrated[0] ?? null;
  } catch (error) {
    console.error('Tracking complaint failed:', error);
    throw new Error('Failed to look up complaint.', { cause: error });
  }
}

export async function getComplaintsForUser(userId: number, status?: string, search?: string) {
  try {
    const conditions = [eq(complaints.userId, userId)];
    if (status && status !== 'All') {
      conditions.push(eq(complaints.status, status));
    }
    if (search && search.trim().length > 0) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(complaints.complaintCode, pattern),
          ilike(complaints.title, pattern),
          ilike(complaints.location, pattern),
        )!,
      );
    }

    const rows = await baseComplaintSelect()
      .where(and(...conditions))
      .orderBy(desc(complaints.createdAt));

    return await hydrateComplaintDetails(rows);
  } catch (error) {
    console.error('Fetching user complaints failed:', error);
    throw new Error('Failed to load your complaints.', { cause: error });
  }
}

export async function getAdminComplaints(filters: {
  search?: string;
  categoryId?: number;
  departmentId?: number;
  status?: string;
}) {
  try {
    const conditions = [];
    if (filters.status && filters.status !== 'All') {
      conditions.push(eq(complaints.status, filters.status));
    }
    if (filters.categoryId && Number.isFinite(filters.categoryId)) {
      conditions.push(eq(complaints.categoryId, filters.categoryId));
    }
    if (filters.departmentId && Number.isFinite(filters.departmentId)) {
      conditions.push(eq(complaints.departmentId, filters.departmentId));
    }
    if (filters.search && filters.search.trim().length > 0) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(complaints.complaintCode, pattern),
          ilike(complaints.title, pattern),
          ilike(users.name, pattern),
          ilike(users.email, pattern),
        )!,
      );
    }

    const rows =
      conditions.length > 0
        ? await baseComplaintSelect()
            .where(and(...conditions))
            .orderBy(desc(complaints.updatedAt))
        : await baseComplaintSelect().orderBy(desc(complaints.updatedAt));

    return await hydrateComplaintDetails(rows);
  } catch (error) {
    console.error('Fetching admin complaints failed:', error);
    throw new Error('Failed to load complaints queue.', { cause: error });
  }
}

export async function updateComplaintByAdmin(params: {
  complaintId: number;
  status: ComplaintStatus;
  departmentId: number;
  remarks: string;
  adminUser: SafeUser;
}) {
  try {
    const [existing] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, params.complaintId))
      .limit(1);
    if (!existing) return null;

    const adminRecord = await ensureAdminRecordForUser(params.adminUser.id);
    const trimmedRemarks =
      params.remarks.trim() ||
      `Complaint status updated to ${params.status}.`;

    await db
      .update(complaints)
      .set({
        status: params.status,
        departmentId: params.departmentId,
        adminRemarks: trimmedRemarks,
        assignedAdminId: adminRecord.id,
        updatedAt: new Date(),
      })
      .where(eq(complaints.id, params.complaintId));

    await db.insert(complaintStatusHistory).values({
      complaintId: params.complaintId,
      status: params.status,
      remarks: trimmedRemarks,
      updatedByUserId: params.adminUser.id,
      updatedByName: `${params.adminUser.name} (${adminRecord.designation})`,
    });

    return getComplaintByCode(existing.complaintCode);
  } catch (error) {
    console.error('Admin complaint update failed:', error);
    throw new Error('Failed to update complaint record.', { cause: error });
  }
}

export async function submitComplaintFeedback(params: {
  complaintId: number;
  userId: number;
  rating: number;
  comments: string;
}) {
  try {
    const [complaint] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, params.complaintId))
      .limit(1);

    if (!complaint) {
      return { error: 'Complaint not found.', status: 404 as const };
    }
    if (complaint.userId !== params.userId) {
      return { error: 'You can only rate your own complaints.', status: 403 as const };
    }
    if (complaint.status !== 'Resolved') {
      return {
        error: 'Feedback can be submitted once the complaint is Resolved.',
        status: 400 as const,
      };
    }

    const [created] = await db
      .insert(feedback)
      .values({
        complaintId: params.complaintId,
        userId: params.userId,
        rating: params.rating,
        comments: params.comments.trim(),
      })
      .onConflictDoUpdate({
        target: feedback.complaintId,
        set: {
          rating: params.rating,
          comments: params.comments.trim(),
        },
      })
      .returning();

    return { feedback: created, status: 200 as const };
  } catch (error) {
    console.error('Submitting feedback failed:', error);
    throw new Error('Failed to save feedback.', { cause: error });
  }
}

export async function getAllUsersForAdmin() {
  try {
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        createdAt: users.createdAt,
        complaintCount: sql<number>`count(${complaints.id})::int`,
      })
      .from(users)
      .leftJoin(complaints, eq(complaints.userId, users.id))
      .groupBy(users.id)
      .orderBy(desc(users.createdAt));
    return rows;
  } catch (error) {
    console.error('Fetching users for admin failed:', error);
    throw new Error('Failed to load registered users.', { cause: error });
  }
}

export async function getAllFeedbackForAdmin() {
  try {
    const rows = await db
      .select({
        id: feedback.id,
        rating: feedback.rating,
        comments: feedback.comments,
        createdAt: feedback.createdAt,
        complaintId: complaints.id,
        complaintCode: complaints.complaintCode,
        complaintTitle: complaints.title,
        departmentName: departments.name,
        citizenName: users.name,
        citizenEmail: users.email,
      })
      .from(feedback)
      .innerJoin(complaints, eq(feedback.complaintId, complaints.id))
      .innerJoin(departments, eq(complaints.departmentId, departments.id))
      .innerJoin(users, eq(feedback.userId, users.id))
      .orderBy(desc(feedback.createdAt));
    return rows;
  } catch (error) {
    console.error('Fetching feedback for admin failed:', error);
    throw new Error('Failed to load feedback entries.', { cause: error });
  }
}

export async function findComplaintByAttachment(filename: string) {
  try {
    const [row] = await db
      .select({
        id: complaints.id,
        complaintCode: complaints.complaintCode,
        userId: complaints.userId,
        attachmentName: complaints.attachmentName,
        attachmentType: complaints.attachmentType,
        attachmentPath: complaints.attachmentPath,
      })
      .from(complaints)
      .where(eq(complaints.attachmentPath, filename))
      .limit(1);
    return row ?? null;
  } catch (error) {
    console.error('Attachment lookup failed:', error);
    throw new Error('Failed to verify attachment.', { cause: error });
  }
}
