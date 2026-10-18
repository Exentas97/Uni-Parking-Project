import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { prisma } from '../../lib/prisma.js';
import { fromCents, toCents } from '../../lib/money.js';
import { localParts, zonedDateTime } from '../../lib/time.js';
import { bookingInclude, expireStale, serializeBooking } from '../bookings/bookings.service.js';

export const meRouter = Router();

const DAY_MS = 86_400_000;
const LIVE = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const;

/** Start of the current day/week/month in the facility's timezone, plus the preceding period. */
function periodBounds(period: 'today' | 'week' | 'month', now = new Date()) {
  const today = localParts(now).date;
  const startOfToday = zonedDateTime(today, '00:00');
  if (period === 'today') return { from: startOfToday, prevFrom: new Date(startOfToday.getTime() - DAY_MS) };
  if (period === 'week') {
    const from = new Date(startOfToday.getTime() - 6 * DAY_MS);
    return { from, prevFrom: new Date(from.getTime() - 7 * DAY_MS) };
  }
  const [y, m] = today.split('-').map(Number) as [number, number];
  const from = zonedDateTime(`${y}-${String(m).padStart(2, '0')}-01`, '00:00');
  const prevMonth = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
  return { from, prevFrom: zonedDateTime(prevMonth, '00:00') };
}

async function periodStats(userId: number, from: Date, to: Date) {
  const [bookings, pays] = await Promise.all([
    prisma.booking.findMany({
      where: { userId, status: { in: [...LIVE] }, startAt: { gte: from, lt: to } },
      select: { startAt: true, endAt: true, session: { select: { entryAt: true, exitAt: true } } },
    }),
    prisma.payment.groupBy({ by: ['kind'], where: { userId, status: 'SUCCEEDED', processedAt: { gte: from, lt: to } }, _sum: { amount: true } }),
  ]);
  const minutes = bookings.reduce((s, b) => {
    const start = b.session?.entryAt ?? b.startAt;
    const end = b.session?.exitAt ?? b.endAt;
    return s + Math.max(0, end.getTime() - start.getTime()) / 60_000;
  }, 0);
  const cents = (k: string) => toCents(pays.find((p) => p.kind === k)?._sum.amount ?? 0);
  return { bookings: bookings.length, hours: Math.round(minutes / 6) / 10, spent: fromCents(cents('BOOKING') + cents('OVERSTAY') - cents('REFUND')) };
}

/**
 * Dashboard insights for the signed-in customer: period stats (with the preceding period
 * for comparison), a 30-day activity strip, zone mix and on-time departures.
 */
meRouter.get('/me/insights', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const period = (['today', 'week', 'month'] as const).find((p) => p === req.query.period) ?? 'month';
  const now = new Date();
  const { from, prevFrom } = periodBounds(period, now);
  const thirtyAgo = zonedDateTime(localParts(new Date(now.getTime() - 29 * DAY_MS)).date, '00:00');

  const in14 = new Date(now.getTime() + 14 * DAY_MS);
  const [current, previous, recent, byZone, sessions, ahead] = await Promise.all([
    periodStats(userId, from, now),
    periodStats(userId, prevFrom, from),
    prisma.booking.findMany({ where: { userId, status: { in: [...LIVE] }, startAt: { gte: thirtyAgo, lte: now } }, select: { startAt: true } }),
    prisma.$queryRaw<{ code: string; name: string; n: bigint }[]>`
      SELECT z.code, z.name, COUNT(*) AS n
      FROM bookings b JOIN parking_spaces s ON s.id = b.space_id
      JOIN parking_zones z ON z.lot_id = s.lot_id AND z.code = s.zone
      WHERE b.user_id = ${userId} AND b.status IN ('CONFIRMED','CHECKED_IN','COMPLETED')
      GROUP BY z.code, z.name ORDER BY n DESC`,
    prisma.parkingSession.findMany({ where: { status: 'COMPLETED', booking: { userId } }, select: { overstayMinutes: true } }),
    prisma.booking.findMany({ where: { userId, status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] }, startAt: { gte: now, lt: in14 } }, select: { startAt: true } }),
  ]);

  const counts = new Map<string, number>();
  for (const b of recent) {
    const d = localParts(b.startAt).date;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const activity = Array.from({ length: 30 }, (_, i) => {
    const date = localParts(new Date(thirtyAgo.getTime() + (i + 0.5) * DAY_MS)).date;
    return { date, bookings: counts.get(date) ?? 0 };
  });

  const aheadCounts = new Map<string, number>();
  for (const b of ahead) {
    const d = localParts(b.startAt).date;
    aheadCounts.set(d, (aheadCounts.get(d) ?? 0) + 1);
  }
  const upcoming = Array.from({ length: 14 }, (_, i) => {
    const date = localParts(new Date(now.getTime() + i * DAY_MS)).date;
    return { date, bookings: aheadCounts.get(date) ?? 0 };
  });

  res.json({
    period,
    from,
    upcoming,
    current,
    previous: previous.bookings > 0 || toCents(previous.spent) > 0 ? previous : null,
    activity,
    zoneMix: byZone.map((z) => ({ code: z.code, name: z.name, bookings: Number(z.n) })),
    onTime: { completed: sessions.length, onTime: sessions.filter((s) => s.overstayMinutes <= 15).length },
  });
});

/** Customer dashboard summary — every figure is an authenticated query over the user's own rows. */
meRouter.get('/me/dashboard', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  await expireStale();
  const now = new Date();

  const [upcoming, active, completed, payments, next, recentBookings, recentPayments, vehicleCount] = await Promise.all([
    prisma.booking.count({ where: { userId, status: 'CONFIRMED', endAt: { gt: now } } }),
    prisma.parkingSession.count({ where: { status: 'ACTIVE', booking: { userId } } }),
    prisma.booking.count({ where: { userId, status: 'COMPLETED' } }),
    prisma.payment.groupBy({ by: ['kind'], where: { userId, status: 'SUCCEEDED' }, _sum: { amount: true } }),
    prisma.booking.findFirst({
      where: { userId, status: { in: ['CONFIRMED', 'CHECKED_IN'] }, endAt: { gt: now } },
      orderBy: { startAt: 'asc' },
      include: bookingInclude,
    }),
    prisma.booking.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { reference: true, status: true, createdAt: true, cancelledAt: true, lot: { select: { name: true } } },
    }),
    prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { reference: true, kind: true, status: true, amount: true, createdAt: true, booking: { select: { reference: true } } },
    }),
    prisma.vehicle.count({ where: { userId, archivedAt: null } }),
  ]);

  const sum = (kind: string) => toCents(payments.find((p) => p.kind === kind)?._sum.amount ?? 0);
  const totalSpent = sum('BOOKING') + sum('OVERSTAY') - sum('REFUND');

  const activity = [
    ...recentBookings.map((b) => ({
      id: `b-${b.reference}`,
      type: b.status === 'CANCELLED' ? 'booking_cancelled' : 'booking_created',
      at: b.status === 'CANCELLED' && b.cancelledAt ? b.cancelledAt : b.createdAt,
      title: b.status === 'CANCELLED' ? `Cancelled booking at ${b.lot.name}` : `Booked ${b.lot.name}`,
      reference: b.reference,
    })),
    ...recentPayments.map((p) => ({
      id: `p-${p.reference}`,
      type: p.kind === 'REFUND' ? 'refund' : p.status === 'FAILED' ? 'payment_failed' : 'payment',
      at: p.createdAt,
      title:
        p.kind === 'REFUND'
          ? `Refund of ${fromCents(toCents(p.amount))}`
          : p.status === 'FAILED'
            ? `Payment of ${fromCents(toCents(p.amount))} declined`
            : `Paid ${fromCents(toCents(p.amount))}${p.kind === 'OVERSTAY' ? ' (overstay)' : ''}`,
      reference: p.booking.reference,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 6);

  // Net spending per calendar month (UTC) for the last six months, from processed payments.
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const monthly = await prisma.$queryRaw<{ month: string; kind: string; total: string }[]>`
    SELECT DATE_FORMAT(processed_at, '%Y-%m') AS month, kind, SUM(amount) AS total
    FROM payments
    WHERE user_id = ${userId} AND status = 'SUCCEEDED' AND processed_at >= ${sixMonthsAgo}
    GROUP BY month, kind`;
  const spending = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(sixMonthsAgo.getUTCFullYear(), sixMonthsAgo.getUTCMonth() + i, 1));
    const key = d.toISOString().slice(0, 7);
    const cents = monthly
      .filter((m) => m.month === key)
      .reduce((s, m) => s + (m.kind === 'REFUND' ? -1 : 1) * toCents(m.total), 0);
    return { month: key, amount: fromCents(cents) };
  });

  res.json({
    metrics: { upcomingBookings: upcoming, activeSessions: active, completedBookings: completed, totalSpent: fromCents(totalSpent) },
    nextBooking: next ? serializeBooking(next) : null,
    activity,
    vehicleCount,
    spending,
  });
});
