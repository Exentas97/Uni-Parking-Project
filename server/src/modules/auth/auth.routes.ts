import { Router } from 'express';
import { z } from 'zod';
import { parseBody } from '../../middleware/validate.js';
import { clearSessionCookie, requireAuth, setSessionCookie } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { prisma } from '../../lib/prisma.js';
import { audit } from '../../services/audit.js';
import * as auth from './auth.service.js';

const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

const name = (label: string) => z.string().trim().min(1, `${label} is required.`).max(80);
const phone = z
  .string()
  .trim()
  .max(32)
  .regex(/^[+0-9 ()-]*$/, 'Use digits, spaces and + ( ) - only.')
  .optional()
  .nullable();

const registerSchema = z.object({
  email: z.email('Enter a valid email address.').max(191),
  password,
  firstName: name('First name'),
  lastName: name('Last name'),
  phone,
});

const loginSchema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const profileSchema = z.object({ firstName: name('First name'), lastName: name('Last name'), phone });
const passwordSchema = z.object({ currentPassword: z.string().min(1, 'Enter your current password.'), newPassword: password });

export const authRouter = Router();

/** Issues (or re-issues) the CSRF cookie. The SPA calls this on boot. */
authRouter.get('/csrf', (_req, res) => {
  res.json({ csrfToken: res.locals.csrfToken });
});

authRouter.post('/register', authLimiter, async (req, res) => {
  const body = parseBody(req, registerSchema);
  const user = await auth.register(body);
  const token = await auth.createSession(user.id, { userAgent: req.get('user-agent'), ip: req.ip });
  setSessionCookie(res, token);
  req.user = { id: user.id, role: user.role, email: user.email, firstName: user.firstName, lastName: user.lastName };
  await audit(req, { action: 'user.register', entityType: 'user', entityId: user.id });
  res.status(201).json({ user });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const body = parseBody(req, loginSchema);
  const user = await auth.authenticate(body.email, body.password);
  const token = await auth.createSession(user.id, { userAgent: req.get('user-agent'), ip: req.ip });
  setSessionCookie(res, token);
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: auth.publicUserSelect });
  res.json({ user: me });
});

authRouter.post('/logout', async (req, res) => {
  if (req.sessionId) await auth.destroySession(req.sessionId);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', async (req, res) => {
  if (!req.user) return void res.json({ user: null });
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: auth.publicUserSelect });
  res.json({ user });
});

authRouter.patch('/me', requireAuth, async (req, res) => {
  const body = parseBody(req, profileSchema);
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: { firstName: body.firstName, lastName: body.lastName, phone: body.phone || null },
    select: auth.publicUserSelect,
  });
  res.json({ user });
});

authRouter.post('/change-password', requireAuth, authLimiter, async (req, res) => {
  const body = parseBody(req, passwordSchema);
  await auth.changePassword(req.user!.id, req.sessionId, body.currentPassword, body.newPassword);
  await audit(req, { action: 'user.password_change', entityType: 'user', entityId: req.user!.id });
  res.status(204).end();
});
