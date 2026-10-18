import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { forbidden, unauthenticated } from '../lib/errors.js';
import { isProduction } from '../config/env.js';
import type { UserRole } from '../generated/prisma/enums.js';
import { MINUTE } from '../lib/time.js';

export const SESSION_COOKIE = 'sp_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * MINUTE;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
}

/** Resolves the session cookie to a user. Never trusts client-supplied identity or roles. */
export async function loadSession(req: Request, _res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 20) return next();

  const id = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, role: true, email: true, firstName: true, lastName: true, status: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') return next();

  const { status: _status, ...user } = session.user;
  req.user = user;
  req.sessionId = id;

  // Sliding activity timestamp, written at most every 5 minutes.
  if (Date.now() - session.lastSeenAt.getTime() > 5 * MINUTE) {
    await prisma.session.update({ where: { id }, data: { lastSeenAt: new Date() } });
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw unauthenticated();
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw unauthenticated();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

export const requireStaff = requireRole('STAFF', 'ADMIN');
export const requireAdmin = requireRole('ADMIN');
