import { prisma } from '../../lib/prisma.js';
import { fromCents, toCents } from '../../lib/money.js';
import { findBlockedSpaces } from '../../services/availability.js';
import { localParts, MINUTE, zonedDateTime } from '../../lib/time.js';

const DAY = 24 * 60 * MINUTE;

/** Net revenue = successful booking + overstay payments − refunds, by processing time. */
async function revenueBetween(from: Date, to: Date) {
  const rows = await prisma.$queryRaw<{ kind: string; total: string | null }[]>`
    SELECT kind, SUM(amount) AS total
    FROM payments
    WHERE status = 'SUCCEEDED' AND processed_at >= ${from} AND processed_at < ${to}
    GROUP BY kind`;
  const get = (k: string) => toCents(rows.find((r) => r.kind === k)?.total ?? 0);
  const gross = get('BOOKING') + get('OVERSTAY');
  const refunds = get('REFUND');
  return { gross, refunds, net: gross - refunds };
}

export async function overview(from: Date, to: Date) {
  const now = new Date();
  const span = to.getTime() - from.getTime();
  const prevFrom = new Date(from.getTime() - span);

  const [spaces, outOfService, activeBookings, revenue, prevRevenue, bookingsInPeriod, prevBookings, activeSessions] = await Promise.all([
    prisma.parkingSpace.findMany({ where: { status: 'ACTIVE', lot: { status: 'ACTIVE' } }, select: { id: true, lotId: true, lot: { select: { name: true, area: true } } } }),
    prisma.parkingSpace.count({ where: { status: 'OUT_OF_SERVICE', lot: { status: 'ACTIVE' } } }),
    prisma.booking.count({ where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] }, OR: [{ endAt: { gte: now } }, { status: 'CHECKED_IN' }] } }),
    revenueBetween(from, to),
    revenueBetween(prevFrom, from),
    prisma.booking.count({ where: { createdAt: { gte: from, lt: to } } }),
    prisma.booking.count({ where: { createdAt: { gte: prevFrom, lt: from } } }),
    prisma.parkingSession.count({ where: { status: 'ACTIVE' } }),
  ]);

  // "Available now" = active spaces with no booking, check-in or hold covering the current minute.
  const blockedNow = await findBlockedSpaces(spaces.map((s) => s.id), now, new Date(now.getTime() + MINUTE));

  // Live occupancy per lot for the same instant.
  const lotsNow = new Map<number, { id: number; name: string; area: string; total: number; occupied: number }>();
  for (const s of spaces) {
    const entry = lotsNow.get(s.lotId) ?? { id: s.lotId, name: s.lot.name, area: s.lot.area, total: 0, occupied: 0 };
    entry.total += 1;
    if (blockedNow.has(s.id)) entry.occupied += 1;
    lotsNow.set(s.lotId, entry);
  }

  // A prior-period figure is only reported when the database has data for that period.
  const hasPrevious = (await prisma.booking.count({ where: { createdAt: { lt: from } } })) > 0;

  return {
    period: { from, to },
    generatedAt: now,
    metrics: {
      totalSpaces: spaces.length,
      outOfServiceSpaces: outOfService,
      availableNow: spaces.length - blockedNow.size,
      occupiedNow: blockedNow.size,
      activeBookings,
      activeSessions,
      revenue: { gross: fromCents(revenue.gross), refunds: fromCents(revenue.refunds), net: fromCents(revenue.net) },
      bookings: bookingsInPeriod,
    },
    previous: hasPrevious ? { revenueNet: fromCents(prevRevenue.net), bookings: prevBookings } : null,
    lotsNow: [...lotsNow.values()].sort((a, b) => b.occupied / b.total - a.occupied / a.total),
  };
}

function dayKeys(from: Date, to: Date) {
  const keys: string[] = [];
  const start = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  for (let t = start; t < to.getTime(); t += DAY) keys.push(new Date(t).toISOString().slice(0, 10));
  return keys;
}

export async function analytics(from: Date, to: Date) {
  const days = dayKeys(from, to);

  const [revenueRows, bookingRows, statusRows, overlapping, spaceCount, lotRows] = await Promise.all([
    prisma.$queryRaw<{ day: string; kind: string; total: string }[]>`
      SELECT DATE_FORMAT(processed_at, '%Y-%m-%d') AS day, kind, SUM(amount) AS total
      FROM payments
      WHERE status = 'SUCCEEDED' AND processed_at >= ${from} AND processed_at < ${to}
      GROUP BY day, kind`,
    prisma.$queryRaw<{ day: string; total: bigint }[]>`
      SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS total
      FROM bookings
      WHERE created_at >= ${from} AND created_at < ${to}
      GROUP BY day`,
    prisma.booking.groupBy({ by: ['status'], where: { startAt: { gte: from, lt: to } }, _count: { _all: true } }),
    prisma.booking.findMany({
      where: { status: { in: ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] }, startAt: { lt: to }, endAt: { gt: from } },
      select: { startAt: true, endAt: true, lotId: true, session: { select: { entryAt: true, exitAt: true } } },
    }),
    prisma.parkingSpace.count({ where: { status: { not: 'ARCHIVED' }, lot: { status: { not: 'ARCHIVED' } } } }),
    // Per-lot performance: bookings starting in the period and net revenue from processed payments.
    prisma.$queryRaw<{ id: number; name: string; spaces: bigint; bookings: bigint; revenue: string | null }[]>`
      SELECT l.id, l.name,
        (SELECT COUNT(*) FROM parking_spaces s WHERE s.lot_id = l.id AND s.status <> 'ARCHIVED') AS spaces,
        (SELECT COUNT(*) FROM bookings b
           WHERE b.lot_id = l.id AND b.start_at >= ${from} AND b.start_at < ${to}
             AND b.status IN ('CONFIRMED','CHECKED_IN','COMPLETED')) AS bookings,
        (SELECT SUM(CASE WHEN p.kind = 'REFUND' THEN -p.amount ELSE p.amount END)
           FROM payments p JOIN bookings b ON b.id = p.booking_id
           WHERE b.lot_id = l.id AND p.status = 'SUCCEEDED'
             AND p.processed_at >= ${from} AND p.processed_at < ${to}) AS revenue
      FROM parking_lots l
      WHERE l.status <> 'ARCHIVED'
      ORDER BY l.name`,
  ]);

  // Occupancy: booked space-minutes that fall inside each day ÷ available space-minutes.
  const occupiedByDay = new Map<string, number>();
  const occupiedByLot = new Map<number, number>();
  for (const b of overlapping) {
    const s = Math.max(b.startAt.getTime(), from.getTime());
    const e = Math.min((b.session?.exitAt ?? b.endAt).getTime(), to.getTime());
    if (e <= s) continue;
    occupiedByLot.set(b.lotId, (occupiedByLot.get(b.lotId) ?? 0) + (e - s));
    for (let t = s; t < e; ) {
      const dayStart = Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), new Date(t).getUTCDate());
      const dayEnd = dayStart + DAY;
      const chunk = Math.min(e, dayEnd) - t;
      const key = new Date(dayStart).toISOString().slice(0, 10);
      occupiedByDay.set(key, (occupiedByDay.get(key) ?? 0) + chunk);
      t += chunk;
    }
  }

  const revenueByDay = new Map<string, number>();
  for (const r of revenueRows) {
    const sign = r.kind === 'REFUND' ? -1 : 1;
    revenueByDay.set(r.day, (revenueByDay.get(r.day) ?? 0) + sign * toCents(r.total));
  }
  const bookingsByDay = new Map(bookingRows.map((r) => [r.day, Number(r.total)]));
  const periodMs = to.getTime() - from.getTime();

  return {
    period: { from, to },
    series: days.map((day) => ({
      date: day,
      revenue: fromCents(revenueByDay.get(day) ?? 0),
      bookings: bookingsByDay.get(day) ?? 0,
      occupancy: spaceCount ? Math.round(((occupiedByDay.get(day) ?? 0) / (spaceCount * DAY)) * 1000) / 10 : 0,
    })),
    statusDistribution: statusRows.map((r) => ({ status: r.status, count: r._count._all })),
    lots: lotRows.map((l) => ({
      id: l.id,
      name: l.name,
      spaces: Number(l.spaces),
      bookings: Number(l.bookings),
      revenue: fromCents(toCents(l.revenue ?? 0)),
      occupancy: Number(l.spaces) ? Math.round(((occupiedByLot.get(l.id) ?? 0) / (Number(l.spaces) * periodMs)) * 1000) / 10 : 0,
    })),
  };
}

// ───────── Operations dashboard ─────────

const HOUR_MS = 60 * MINUTE;
const BLOCKING = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const;

/**
 * Data for the operations dashboard. Hourly series cover today (facility timezone);
 * hours that haven't happened yet are null for "actuals" and computed from existing
 * reservations for "free spaces". Nothing is estimated or extrapolated.
 */
export async function dashboard(year: number) {
  const now = new Date();
  const dayStart = zonedDateTime(localParts(now).date, '00:00');
  const yStart = new Date(dayStart.getTime() - 24 * HOUR_MS);
  const hours = Array.from({ length: 24 }, (_, h) => new Date(dayStart.getTime() + h * HOUR_MS));
  const currentHour = Math.min(23, Math.floor((now.getTime() - dayStart.getTime()) / HOUR_MS));

  const lot = await prisma.parkingLot.findFirst({ where: { status: { not: 'ARCHIVED' } }, orderBy: { id: 'asc' }, select: { id: true, name: true, address: true, area: true, is24Hours: true, opensAt: true, closesAt: true } });
  const [spaces, zones, sessions, created, reservations, latest] = await Promise.all([
    prisma.parkingSpace.findMany({ where: { status: { not: 'ARCHIVED' }, lot: { status: 'ACTIVE' } }, select: { id: true, status: true, zone: true } }),
    prisma.parkingZone.findMany({ where: lot ? { lotId: lot.id } : {}, select: { code: true, name: true, status: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.parkingSession.findMany({ where: { entryAt: { lt: new Date(dayStart.getTime() + 24 * HOUR_MS) }, OR: [{ exitAt: null }, { exitAt: { gt: yStart } }] }, select: { entryAt: true, exitAt: true } }),
    prisma.booking.findMany({ where: { createdAt: { gte: yStart } }, select: { createdAt: true } }),
    prisma.booking.findMany({
      where: {
        startAt: { lt: new Date(dayStart.getTime() + 24 * HOUR_MS) },
        endAt: { gt: yStart },
        OR: [{ status: { in: [...BLOCKING] } }, { status: 'PENDING_PAYMENT', paymentDueAt: { gt: now } }],
      },
      select: { spaceId: true, startAt: true, endAt: true },
    }),
    prisma.parkingSession.findFirst({
      orderBy: { entryAt: 'desc' },
      select: {
        entryAt: true,
        exitAt: true,
        booking: {
          select: {
            reference: true,
            startAt: true,
            endAt: true,
            ticket: { select: { code: true } },
            space: { select: { code: true, zone: true } },
            vehicle: { select: { registration: true, make: true, model: true, color: true, vehicleType: true } },
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
    }),
  ]);

  const usable = spaces.filter((s) => s.status === 'ACTIVE' && zones.find((z) => z.code === s.zone)?.status !== 'CLOSED');
  const usableIds = new Set(usable.map((s) => s.id));
  const overlaps = (a0: Date, a1: Date, b0: Date, b1: Date) => a0 < b1 && a1 > b0;
  const series = (start: Date, upTo: number | null) =>
    Array.from({ length: 24 }, (_, h) => {
      const h0 = new Date(start.getTime() + h * HOUR_MS);
      const h1 = new Date(h0.getTime() + HOUR_MS);
      const actual = upTo == null || h <= upTo;
      const occupiedSpaces = new Set(reservations.filter((r) => usableIds.has(r.spaceId) && overlaps(r.startAt, r.endAt, h0, h1)).map((r) => r.spaceId));
      return {
        hour: h,
        onSite: actual ? sessions.filter((s) => overlaps(s.entryAt, s.exitAt ?? now, h0, h1)).length : null,
        bookings: actual ? created.filter((c) => c.createdAt >= h0 && c.createdAt < h1).length : null,
        free: usable.length - occupiedSpaces.size,
      };
    });
  const today = series(dayStart, currentHour);
  const yesterday = series(yStart, null);

  // Status of every space right now.
  const blockedNow = await findBlockedSpaces(usable.map((s) => s.id), now, new Date(now.getTime() + MINUTE));
  const parkedNow = await prisma.parkingSession.count({ where: { status: 'ACTIVE' } });
  const heldNow = [...blockedNow.values()].filter((b) => b.reason === 'HELD').length;
  const reservedNow = Math.max(0, blockedNow.size - heldNow - parkedNow);
  const outOfService = spaces.length - usable.length;

  // Monthly occupancy for the requested year (booked space-time ÷ available space-time).
  const yearStart = zonedDateTime(`${year}-01-01`, '00:00');
  const yearEnd = zonedDateTime(`${year + 1}-01-01`, '00:00');
  const yearBookings = await prisma.booking.findMany({
    where: { status: { in: [...BLOCKING] }, startAt: { lt: yearEnd }, endAt: { gt: yearStart } },
    select: { startAt: true, endAt: true, session: { select: { entryAt: true, exitAt: true } } },
  });
  const months = Array.from({ length: 12 }, (_, m) => {
    const m0 = zonedDateTime(`${year}-${String(m + 1).padStart(2, '0')}-01`, '00:00');
    const m1 = m === 11 ? yearEnd : zonedDateTime(`${year}-${String(m + 2).padStart(2, '0')}-01`, '00:00');
    const end = new Date(Math.min(m1.getTime(), now.getTime()));
    if (end <= m0) return { month: m + 1, occupancy: null as number | null };
    let used = 0;
    for (const b of yearBookings) {
      const s = Math.max((b.session?.entryAt ?? b.startAt).getTime(), m0.getTime());
      const e = Math.min((b.session?.exitAt ?? b.endAt).getTime(), end.getTime());
      if (e > s) used += e - s;
    }
    const capacity = usable.length * (end.getTime() - m0.getTime());
    return { month: m + 1, occupancy: capacity ? Math.round((used / capacity) * 1000) / 10 : 0 };
  });

  const sum = (rows: { bookings: number | null }[], upTo: number) => rows.slice(0, upTo + 1).reduce((s, r) => s + (r.bookings ?? 0), 0);
  const latestZone = latest ? zones.find((z) => z.code === latest.booking.space.zone) : null;

  return {
    generatedAt: now,
    facility: lot ? { ...lot, zones: zones.length, spaces: spaces.length } : null,
    today: {
      hours: today,
      currentHour,
      onSiteNow: parkedNow,
      onSiteYesterday: yesterday[currentHour]!.onSite,
      bookingsSoFar: sum(today, currentHour),
      bookingsYesterday: sum(yesterday, currentHour),
      freeNow: usable.length - blockedNow.size,
      freeYesterday: yesterday[currentHour]!.free,
    },
    statusNow: { parked: parkedNow, reserved: reservedNow, held: heldNow, available: usable.length - blockedNow.size, outOfService, total: spaces.length },
    year,
    months,
    latestArrival: latest
      ? {
          entryAt: latest.entryAt,
          exitAt: latest.exitAt,
          reference: latest.booking.reference,
          ticketCode: latest.booking.ticket?.code ?? null,
          space: latest.booking.space.code,
          zone: latestZone?.name ?? latest.booking.space.zone,
          driver: `${latest.booking.user.firstName} ${latest.booking.user.lastName.slice(0, 1)}.`,
          vehicle: latest.booking.vehicle,
          until: latest.booking.endAt,
        }
      : null,
  };
}
