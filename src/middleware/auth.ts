import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import {
  findUserById,
  syncFirebaseUser,
  type SafeUser,
} from '../db/queries.ts';

export interface AuthRequest extends Request {
  authUser?: SafeUser;
}

const OWNER_ADMIN_EMAIL = 'kabadiamruta20@gmail.com';

async function resolveBearerUser(authHeader: string | undefined): Promise<SafeUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check custom signed session token (email/password or admin bootstrap login)
  if (token.startsWith('sg1.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return findUserById(payload.userId);
  }

  // 2. Verify Firebase Auth ID Token via firebase-admin
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) return null;
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim()
        : email.split('@')[0] || 'Citizen';
    const isOwnerAdmin = email === OWNER_ADMIN_EMAIL;
    return await syncFirebaseUser({
      uid: decoded.uid,
      email,
      name: displayName,
      promoteToAdmin: isOwnerAdmin,
    });
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized: Valid sign-in required.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.authUser || req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator access required.' });
      return;
    }
    next();
  });
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (user) {
      req.authUser = user;
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
};
