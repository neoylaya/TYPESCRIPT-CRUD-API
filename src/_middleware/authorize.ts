// src/_middleware/authorize.ts
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../_helpers/db';
import { Role } from '../_helpers/role';

export interface AuthUser {
  id: number;
  role: Role;
}

export type AuthRequest = Request & { user?: AuthUser };

// Hosted deployments set JWT_SECRET (Render generates one). The fallback is
// only for local development.
export const jwtSecret = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('⚠️  JWT_SECRET is not set; using the development fallback.');
}

export function signToken(user: { id: number }): string {
  return jwt.sign({ sub: String(user.id) }, jwtSecret, { expiresIn: '1d' });
}

// Reads "Authorization: Bearer <token>" and loads the user from the database,
// so a deleted user or a changed role takes effect immediately.
async function loadUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const payload = jwt.verify(token, jwtSecret) as { sub: string };
    const user = await db.User.findByPk(Number(payload.sub));
    return user ? { id: user.id, role: user.role } : null;
  } catch {
    return null;
  }
}

// Requires a valid token; optionally restricts to the given roles.
export function authorize(roles: Role[] = []) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = await loadUser(req);
    if (!user) return res.status(401).json({ message: 'Unauthorized' });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    req.user = user;
    next();
  };
}

// Attaches the user when a valid token is sent, but lets the request through
// without one (used for public sign-up, where admins get extra options).
export function optionalAuth() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    req.user = (await loadUser(req)) ?? undefined;
    next();
  };
}

// The signed-in user may act on their own record; admins may act on any.
export function selfOrAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const id = Number(req.params.id);
  if (req.user && (req.user.id === id || req.user.role === Role.Admin)) return next();
  return res.status(403).json({ message: 'Forbidden' });
}
