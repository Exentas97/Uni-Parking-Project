import type { SpaceType, VehicleType } from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma, type Tx } from '../lib/prisma.js';
import { AppError, badRequest } from '../lib/errors.js';
import { HOUR, localParts, MINUTE } from '../lib/time.js';

/** Which vehicle types each space type accepts. */
export const SPACE_COMPATIBILITY: Record<SpaceType, VehicleType[]> = {
  STANDARD: ['CAR', 'EV'],
  COMPACT: ['CAR', 'EV'],
  ACCESSIBLE: ['CAR', 'EV', 'VAN'],
  EV_CHARGING: ['EV'],
  LARGE: ['CAR', 'EV', 'VAN'],
  MOTORCYCLE: ['MOTORCYCLE'],
};

export const isCompatible = (space: SpaceType, vehicle: VehicleType) => SPACE_COMPATIBILITY[space].includes(vehicle);

export const MIN_BOOKING_MINUTES = 30;
export const MAX_ADVANCE_DAYS = 90;
export const HOLD_MINUTES = 10;
export const PAYMENT_WINDOW_MINUTES = 15;
/** An overstaying, checked-in vehicle blocks bookings that start within this window. */
const OVERSTAY_BLOCK_MS = HOUR;

/**
 * The overlap rule: an existing reservation conflicts when
 *   existing.start < requested.end AND existing.end > requested.start
 * Cancelled/expired/completed bookings, unpaid bookings past their payment deadline and
 * expired or released holds never block a space.
 */
export function blockingBookingWhere(start: Date, end: Date, now = new Date()): Prisma.BookingWhereInput {
  return {
    OR: [
      {
        startAt: { lt: end },
        endAt: { gt: start },
        OR: [
          { status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
          { status: 'PENDING_PAYMENT', paymentDueAt: { gt: now } },
        ],
      },
      // Vehicle still on site after its booking ended.
      ...(start.getTime() < now.getTime() + OVERSTAY_BLOCK_MS
        ? [{ status: 'CHECKED_IN' as const, endAt: { lte: now }, startAt: { lt: end } }]
        : []),
    ],
  };
}

export function blockingHoldWhere(start: Date, end: Date, now = new Date()): Prisma.BookingHoldWhereInput {
  return { status: 'ACTIVE', expiresAt: { gt: now }, startAt: { lt: end }, endAt: { gt: start } };
}

export type BlockReason = 'BOOKED' | 'HELD';

/** Returns spaces (from the given set) that are unavailable for the interval and why. */
export async function findBlockedSpaces(
  spaceIds: number[],
  start: Date,
  end: Date,
  opts: { excludeHoldId?: number; excludeBookingId?: number; tx?: Tx | typeof prisma } = {},
) {
  const db = opts.tx ?? prisma;
  const blocked = new Map<number, { reason: BlockReason; holdUserId?: number }>();
  if (!spaceIds.length) return blocked;
  const now = new Date();
  const [bookings, holds] = await Promise.all([
    db.booking.findMany({
      where: {
        spaceId: { in: spaceIds },
        ...(opts.excludeBookingId ? { id: { not: opts.excludeBookingId } } : {}),
        ...blockingBookingWhere(start, end, now),
      },
      select: { spaceId: true },
    }),
    db.bookingHold.findMany({
      where: {
        spaceId: { in: spaceIds },
        ...(opts.excludeHoldId ? { id: { not: opts.excludeHoldId } } : {}),
        ...blockingHoldWhere(start, end, now),
      },
      select: { spaceId: true, userId: true },
    }),
  ]);
  for (const h of holds) blocked.set(h.spaceId, { reason: 'HELD', holdUserId: h.userId });
  for (const b of bookings) blocked.set(b.spaceId, { reason: 'BOOKED' }); // bookings take precedence
  return blocked;
}

interface LotHours {
  is24Hours: boolean;
  opensAt: string | null;
  closesAt: string | null;
  maxStayHours: number;
}

/** Validates a requested parking interval against general rules and the lot's operating hours. */
export function validateInterval(start: Date, end: Date, lot?: LotHours) {
  const now = Date.now();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw badRequest('Choose a valid arrival and departure time.');
  if (end <= start) throw new AppError(400, 'VALIDATION_ERROR', 'Departure must be after arrival.', { fields: { endAt: 'Departure must be after arrival.' } });
  if (start.getTime() < now - 5 * MINUTE)
    throw new AppError(400, 'VALIDATION_ERROR', 'Arrival time cannot be in the past.', { fields: { startAt: 'Arrival time cannot be in the past.' } });
  if (end.getTime() - start.getTime() < MIN_BOOKING_MINUTES * MINUTE)
    throw new AppError(400, 'VALIDATION_ERROR', `Bookings must be at least ${MIN_BOOKING_MINUTES} minutes long.`, { fields: { endAt: `Minimum stay is ${MIN_BOOKING_MINUTES} minutes.` } });
  if (start.getTime() > now + MAX_ADVANCE_DAYS * 24 * HOUR)
    throw new AppError(400, 'VALIDATION_ERROR', `Bookings can be made up to ${MAX_ADVANCE_DAYS} days ahead.`, { fields: { startAt: `Up to ${MAX_ADVANCE_DAYS} days ahead.` } });
  if (!lot) return;

  if ((end.getTime() - start.getTime()) / HOUR > lot.maxStayHours)
    throw new AppError(400, 'VALIDATION_ERROR', `The maximum stay at this location is ${lot.maxStayHours} hours.`, { fields: { endAt: `Maximum stay is ${lot.maxStayHours} hours.` } });

  if (!lot.is24Hours && lot.opensAt && lot.closesAt) {
    const s = localParts(start);
    const e = localParts(end);
    const ok = s.date === e.date && s.time >= lot.opensAt && e.time <= lot.closesAt;
    if (!ok) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `This location is open ${lot.opensAt}–${lot.closesAt}. Choose arrival and departure within the same day's opening hours.`,
        { fields: { startAt: 'Outside opening hours.' } },
      );
    }
  }
}

/** Locks a parking space row so concurrent allocations for the same space are serialized. */
export async function lockSpace(tx: Tx, spaceId: number) {
  const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM parking_spaces WHERE id = ${spaceId} FOR UPDATE`;
  return rows.length > 0;
}
