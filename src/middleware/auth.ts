import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, type UserRole } from '../db/schema.ts';

const INITIAL_ADMIN_EMAIL = 'jujee.irin@gmail.com';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userRole?: UserRole;
  userEmail?: string;
}

export async function getOrCreateDbUser(decoded: DecodedIdToken) {
  const email = (decoded.email ?? '').toLowerCase();
  const displayName = decoded.name ?? email.split('@')[0] ?? 'User';
  const defaultRole: UserRole =
    email === INITIAL_ADMIN_EMAIL ? 'ADMIN' : 'VIEWER';

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({ email, displayName, updatedAt: new Date() })
        .where(eq(users.uid, decoded.uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
        role: defaultRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName, updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const dbUser = await getOrCreateDbUser(decoded);
    req.userRole = (dbUser?.role as UserRole) || 'VIEWER';
    req.userEmail = dbUser?.email || decoded.email || '';
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.userRole ?? 'VIEWER';
    if (!allowed.includes(role)) {
      res.status(403).json({ error: `Forbidden: requires ${allowed.join(' or ')} role.` });
      return;
    }
    next();
  };
}
