import { Router } from 'express';
import { money } from '../../lib/money.js';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { requireAdmin, requireStaff } from '../../middleware/auth.js';
import { idParam, parseBody, parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery, pageMeta } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { AppError, notFound } from '../../lib/errors.js';
import { audit } from '../../services/audit.js';
import { bookingInclude, expireStale, serializeBooking } from '../bookings/bookings.service.js';
import { paymentSelect, serializePayment } from '../payments/payments.service.js';
import { analytics, dashboard, overview } from './analytics.service.js';

export const recordsRouter = Router();

const DAY = 86_400_000;
const range = z
  .object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() })
  .transform(({ from, to }) => {
    const end = to ?? new Date();
    const start = from ?? new Date(end.getTime() - 30 * DAY);
    return { from: start, to: end };
  })
  .refine((r) => r.to > r.from, { message: 'The end date must be after the start date.', path: ['to'] })
  .refine((r) => r.to.getTime() - r.from.getTime() <= 366 * DAY, { message: 'Choose a range of one year or less.', path: ['from'] });

// ───────── Overview & analytics ─────────

recordsRouter.get('/overview', requireStaff, async (req, res) => {
  const r = parseQuery(req, range);
  await expireStale();
  res.json(await overview(r.from, r.to));
});

recordsRouter.get('/dashboard', requireStaff, async (req, res) => {
  const { year } = parseQuery(req, z.object({ year: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()) }));
  await expireStale();
  res.json(await dashboard(year));
});

recordsRouter.get('/analytics', requireAdmin, async (req, res) => {
  const r = parseQuery(req, range);
  res.json(await analytics(r.from, r.to));
});

// ───────── Bookings ─────────

const bookingStatus = z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'EXPIRED']);
const bookingListSchema = paginationQuery.extend({
  q: z.string().trim().max(80).optional(),
  status: bookingStatus.optional(),
  lotId: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sort: z.enum(['startAt', 'createdAt', 'totalAmount', 'reference']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
});

function bookingWhere(q: z.infer<typeof bookingListSchema>): Prisma.BookingWhereInput {
  return {
    ...(q.status ? { status: q.status } : {}),
    ...(q.lotId ? { lotId: q.lotId } : {}),
    ...(q.from || q.to ? { startAt: { gte: q.from, lte: q.to } } : {}),
    ...(q.q
      ? {
          OR: [
            { reference: { contains: q.q, mode: 'insensitive' } },
            { user: { email: { contains: q.q, mode: 'insensitive' } } },
            { user: { lastName: { contains: q.q, mode: 'insensitive' } } },
            { user: { firstName: { contains: q.q, mode: 'insensitive' } } },
            { vehicle: { registration: { contains: q.q, mode: 'insensitive' } } },
            { space: { code: { contains: q.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
}

recordsRouter.get('/bookings', requireStaff, async (req, res) => {
  const q = parseQuery(req, bookingListSchema);
  await expireStale();
  const where = bookingWhere(q);
  const [items, total] = await Promise.all([
    prisma.booking.findMany({ where, include: bookingInclude, orderBy: { [q.sort]: q.dir }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.booking.count({ where }),
  ]);
  res.json({ items: items.map((b) => serializeBooking(b, { includeCustomer: true })), meta: pageMeta(q.page, q.pageSize, total) });
});

const csvCell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString() : String(v ?? '');
  // Neutralise spreadsheet formula injection and quote every cell.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
};

recordsRouter.get('/reports/bookings.csv', requireAdmin, async (req, res) => {
  const r = parseQuery(req, range);
  const rows = await prisma.booking.findMany({
    where: { startAt: { gte: r.from, lt: r.to } },
    include: bookingInclude,
    orderBy: { startAt: 'asc' },
    take: 10_000,
  });
  const header = ['Reference', 'Status', 'Customer', 'Email', 'Location', 'Space', 'Vehicle', 'Start (UTC)', 'End (UTC)', 'Total', 'Overstay', 'Refund', 'Currency', 'Demo record'];
  const lines = rows.map((b) =>
    [
      b.reference,
      b.status,
      `${b.user.firstName} ${b.user.lastName}`,
      b.user.email,
      b.lot.name,
      b.space.code,
      b.vehicle.registration,
      b.startAt,
      b.endAt,
      money(b.totalAmount),
      money(b.overstayAmount),
      money(b.refundAmount),
      b.currency,
      b.isDemo ? 'yes' : 'no',
    ]
      .map(csvCell)
      .join(','),
  );
  await audit(req, { action: 'report.export', entityType: 'report', entityId: 'bookings', metadata: { from: r.from, to: r.to, rows: rows.length } });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="parkease-bookings-${r.from.toISOString().slice(0, 10)}-to-${r.to.toISOString().slice(0, 10)}.csv"`);
  res.send([header.map(csvCell).join(','), ...lines].join('\r\n'));
});

// ───────── Users ─────────

const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  status: true,
  isDemo: true,
  lastLoginAt: true,
  createdAt: true,
} as const; // password hashes are never selected

recordsRouter.get('/users', requireAdmin, async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({
      q: z.string().trim().max(80).optional(),
      role: z.enum(['CUSTOMER', 'STAFF', 'ADMIN']).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
    }),
  );
  const where: Prisma.UserWhereInput = {
    ...(q.role ? { role: q.role } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q, mode: 'insensitive' } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: { ...userSelect, _count: { select: { bookings: true, vehicles: { where: { archivedAt: null } } } } },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.user.count({ where }),
  ]);
  res.json({ items, meta: pageMeta(q.page, q.pageSize, total) });
});

recordsRouter.get('/users/:id', requireAdmin, async (req, res) => {
  const { id } = parseParams(req, idParam);
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...userSelect,
      vehicles: { where: { archivedAt: null }, select: { id: true, registration: true, make: true, model: true, vehicleType: true } },
    },
  });
  if (!user) throw notFound('User');
  const [bookings, spend] = await Promise.all([
    prisma.booking.findMany({ where: { userId: id }, include: bookingInclude, orderBy: { startAt: 'desc' }, take: 10 }),
    prisma.payment.groupBy({ by: ['kind'], where: { userId: id, status: 'SUCCEEDED' }, _sum: { amount: true } }),
  ]);
  res.json({
    user,
    bookings: bookings.map((b) => serializeBooking(b)),
    payments: spend.map((s) => ({ kind: s.kind, total: money(s._sum.amount) })),
  });
});

recordsRouter.patch('/users/:id', requireAdmin, async (req, res) => {
  const { id } = parseParams(req, idParam);
  const body = parseBody(req, z.object({ role: z.enum(['CUSTOMER', 'STAFF', 'ADMIN']).optional(), status: z.enum(['ACTIVE', 'SUSPENDED']).optional() }));
  if (id === req.user!.id) throw new AppError(400, 'BAD_REQUEST', 'You cannot change your own role or account status.');
  const existing = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!existing) throw notFound('User');

  if (existing.role === 'ADMIN' && (body.role && body.role !== 'ADMIN' || body.status === 'SUSPENDED')) {
    const admins = await prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
    if (admins <= 1) throw new AppError(400, 'BAD_REQUEST', 'At least one active administrator must remain.');
  }

  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id }, data: body, select: userSelect });
    // Suspension or a role change signs the user out everywhere so new permissions apply immediately.
    if (body.status === 'SUSPENDED' || (body.role && body.role !== existing.role)) await tx.session.deleteMany({ where: { userId: id } });
    return updated;
  });
  await audit(req, {
    action: body.role && body.role !== existing.role ? 'user.role_change' : body.status ? `user.status_${body.status.toLowerCase()}` : 'user.update',
    entityType: 'user',
    entityId: id,
    metadata: { from: { role: existing.role, status: existing.status }, to: { role: user.role, status: user.status } },
  });
  res.json({ user });
});

// ───────── Vehicles ─────────

recordsRouter.get('/vehicles', requireAdmin, async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({ q: z.string().trim().max(40).optional(), vehicleType: z.enum(['CAR', 'EV', 'MOTORCYCLE', 'VAN']).optional() }),
  );
  const where: Prisma.VehicleWhereInput = {
    archivedAt: null,
    ...(q.vehicleType ? { vehicleType: q.vehicleType } : {}),
    ...(q.q ? { OR: [{ registration: { contains: q.q, mode: 'insensitive' } }, { make: { contains: q.q, mode: 'insensitive' } }, { model: { contains: q.q, mode: 'insensitive' } }, { user: { email: { contains: q.q, mode: 'insensitive' } } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, _count: { select: { bookings: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.vehicle.count({ where }),
  ]);
  res.json({ items: items.map(({ activeRegistration: _a, ...v }) => v), meta: pageMeta(q.page, q.pageSize, total) });
});

// ───────── Payments ─────────

recordsRouter.get('/payments', requireAdmin, async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({
      q: z.string().trim().max(80).optional(),
      status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']).optional(),
      kind: z.enum(['BOOKING', 'OVERSTAY', 'REFUND']).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  );
  const where: Prisma.PaymentWhereInput = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.kind ? { kind: q.kind } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
    ...(q.q ? { OR: [{ reference: { contains: q.q, mode: 'insensitive' } }, { booking: { reference: { contains: q.q, mode: 'insensitive' } } }, { user: { email: { contains: q.q, mode: 'insensitive' } } }] } : {}),
  };
  const [items, total, sums] = await Promise.all([
    prisma.payment.findMany({
      where,
      select: { ...paymentSelect, user: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ['status'], where, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  res.json({
    items: items.map(serializePayment),
    meta: pageMeta(q.page, q.pageSize, total),
    summary: sums.map((s) => ({ status: s.status, count: s._count._all, amount: money(s._sum.amount) })),
  });
});

// ───────── Audit logs (read-only) ─────────

recordsRouter.get('/audit-logs', requireAdmin, async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({
      q: z.string().trim().max(80).optional(),
      entityType: z.string().max(40).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }),
  );
  const where: Prisma.AuditLogWhereInput = {
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
    ...(q.q ? { OR: [{ action: { contains: q.q, mode: 'insensitive' } }, { entityId: { contains: q.q, mode: 'insensitive' } }, { actor: { email: { contains: q.q, mode: 'insensitive' } } }] } : {}),
  };
  const [items, total, types] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ distinct: ['entityType'], select: { entityType: true }, orderBy: { entityType: 'asc' } }),
  ]);
  res.json({
    items: items.map((a) => ({ ...a, id: a.id.toString() })),
    meta: pageMeta(q.page, q.pageSize, total),
    entityTypes: types.map((t) => t.entityType),
  });
});

// ───────── Global search ─────────

recordsRouter.get('/search', requireStaff, async (req, res) => {
  const { q } = parseQuery(req, z.object({ q: z.string().trim().min(2).max(60) }));
  const isAdmin = req.user!.role === 'ADMIN';
  const [bookings, users, lots] = await Promise.all([
    prisma.booking.findMany({
      where: { OR: [{ reference: { contains: q, mode: 'insensitive' } }, { vehicle: { registration: { contains: q, mode: 'insensitive' } } }] },
      select: { reference: true, status: true, lot: { select: { name: true } }, vehicle: { select: { registration: true } } },
      take: 5,
      orderBy: { createdAt: 'desc' },
    }),
    isAdmin
      ? prisma.user.findMany({
          where: { OR: [{ email: { contains: q, mode: 'insensitive' } }, { firstName: { contains: q, mode: 'insensitive' } }, { lastName: { contains: q, mode: 'insensitive' } }] },
          select: { id: true, firstName: true, lastName: true, email: true, role: true },
          take: 5,
        })
      : Promise.resolve([]),
    isAdmin ? prisma.parkingLot.findMany({ where: { name: { contains: q, mode: 'insensitive' } }, select: { id: true, name: true, area: true }, take: 5 }) : Promise.resolve([]),
  ]);
  res.json({ bookings, users, lots });
});
