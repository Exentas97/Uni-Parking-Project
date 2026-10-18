import { hash, verify } from '@node-rs/argon2';
import { prisma } from '../../lib/prisma.js';
import { AppError, conflict, unauthenticated } from '../../lib/errors.js';
import { sessionToken } from '../../lib/ids.js';
import { hashToken, SESSION_TTL_MS } from '../../middleware/auth.js';

// A precomputed hash used to keep login timing similar when an email does not exist.
let dummyHash: string | undefined;

export const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

export const hashPassword = (password: string) => hash(password);

export async function register(input: { email: string; password: string; firstName: string; lastName: string; phone?: string | null }) {
  const email = input.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) throw conflict('An account with this email already exists. Try signing in instead.');
  return prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(input.password),
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      role: 'CUSTOMER', // roles are never accepted from the client
    },
    select: publicUserSelect,
  });
}

export async function authenticate(emailRaw: string, password: string) {
  const email = emailRaw.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    dummyHash ??= await hash('not-a-real-password');
    await verify(dummyHash, password);
    throw unauthenticated('Incorrect email or password.');
  }
  const ok = await verify(user.passwordHash, password);
  if (!ok) throw unauthenticated('Incorrect email or password.');
  if (user.status !== 'ACTIVE') throw new AppError(403, 'FORBIDDEN', 'This account has been suspended. Contact support for help.');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return user;
}

export async function createSession(userId: number, meta: { userAgent?: string; ip?: string }) {
  const token = sessionToken();
  await prisma.session.create({
    data: {
      id: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      userAgent: meta.userAgent?.slice(0, 255),
      ipAddress: meta.ip?.slice(0, 64),
    },
  });
  return token;
}

export async function destroySession(sessionId: string) {
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

export async function changePassword(userId: number, currentSessionId: string | undefined, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verify(user.passwordHash, current))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Your current password is incorrect.', {
      fields: { currentPassword: 'Incorrect password.' },
    });
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } }),
    // Sign out every other device.
    prisma.session.deleteMany({ where: { userId, NOT: currentSessionId ? { id: currentSessionId } : undefined } }),
  ]);
}
