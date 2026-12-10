import type { Request } from 'express';
import type { BookingStatus } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { AppError, conflict, forbidden, notFound } from '../../lib/errors.js';
import { bookingReference, holdPublicId, paymentReference } from '../../lib/ids.js';
import { fromCents, toCents, money } from '../../lib/money.js';
import { HOUR, MINUTE } from '../../lib/time.js';
import { withTx } from '../../lib/tx.js';
import { env } from '../../config/env.js';
import { audit } from '../../services/audit.js';
import { calculateQuote, loadRulesForLot } from '../../services/pricing.js';
import {
  findBlockedSpaces,
  HOLD_MINUTES,
  isCompatible,
  lockSpace,
  PAYMENT_WINDOW_MINUTES,
  validateInterval,
} from '../../services/availability.js';

// ───────────────────────── Serialization ─────────────────────────

export const bookingInclude = {
  lot: { select: { id: true, slug: true, name: true, address: true, area: true } },
  space: { select: { id: true, code: true, zone: true, spaceType: true, zoneRef: { select: { name: true } } } },
  vehicle: { select: { id: true, registration: true, make: true, model: true, color: true, vehicleType: true } },
  ticket: { select: { code: true, status: true, validFrom: true, validUntil: true, usedAt: true } },
  session: { select: { id: true, entryAt: true, exitAt: true, status: true, overstayMinutes: true, extraCharge: true } },
  payments: {
    select: { reference: true, kind: true, amount: true, status: true, method: true, isSimulated: true, createdAt: true, failureReason: true },
    orderBy: { createdAt: 'desc' },
  },
  hold: { select: { publicId: true } },
  user: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.BookingInclude;

export type BookingWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function serializeBooking(b: BookingWithRelations, opts: { includeCustomer?: boolean } = {}) {
  const bookingPayments = b.payments.filter((p) => p.kind === 'BOOKING');
  const paid = bookingPayments.some((p) => p.status === 'SUCCEEDED');
  const paymentStatus = paid ? 'PAID' : bookingPayments.some((p) => p.status === 'FAILED') ? 'FAILED' : 'UNPAID';
  return {
    reference: b.reference,
    status: b.status,
    startAt: b.startAt,
    endAt: b.endAt,
    paymentDueAt: b.paymentDueAt,
    billableHours: b.billableHours,
    hourlyRate: money(b.hourlyRate),
    baseAmount: money(b.baseAmount),
    discountAmount: money(b.discountAmount),
    feeAmount: money(b.feeAmount),
    totalAmount: money(b.totalAmount),
    overstayAmount: money(b.overstayAmount),
    refundAmount: money(b.refundAmount),
    currency: b.currency,
    cancelledAt: b.cancelledAt,
    cancellationReason: b.cancellationReason,
    isDemo: b.isDemo,
    createdAt: b.createdAt,
    paymentStatus,
    // Lets the owner resume an unpaid checkout.
    checkoutId: b.status === 'PENDING_PAYMENT' ? (b.hold?.publicId ?? null) : null,
    lot: b.lot,
    space: { id: b.space.id, code: b.space.code, zone: b.space.zone, spaceType: b.space.spaceType, zoneName: b.space.zoneRef.name },
    vehicle: b.vehicle,
    ticket: b.ticket,
    session: b.session ? { ...b.session, extraCharge: money(b.session.extraCharge) } : null,
    payments: b.payments.map((p) => ({ ...p, amount: money(p.amount) })),
    ...(opts.includeCustomer ? { customer: b.user } : {}),
  };
}

// ───────────────────────── Expiry ─────────────────────────

/**
 * Marks stale holds and unpaid bookings as expired. Availability queries never rely on this
 * (they compare timestamps directly), so it only keeps stored statuses tidy.
 */
export async function expireStale(now = new Date()) {
  const [holds, bookings] = await Promise.all([
    prisma.bookingHold.updateMany({ where: { status: 'ACTIVE', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } }),
    prisma.booking.updateMany({
      where: { status: 'PENDING_PAYMENT', paymentDueAt: { lte: now } },
      data: { status: 'EXPIRED' },
    }),
  ]);
  return { holds: holds.count, bookings: bookings.count };
}

// ───────────────────────── Holds ─────────────────────────

export async function createHold(req: Request, input: { spaceId: number; startAt: Date; endAt: Date }) {
  const userId = req.user!.id;
  const space = await prisma.parkingSpace.findUnique({ where: { id: input.spaceId }, include: { lot: true } });
  if (!space || space.status === 'ARCHIVED') throw notFound('Parking space');
  validateInterval(input.startAt, input.endAt, space.lot);

  const hold = await withTx(async (tx) => {
    await lockSpace(tx, space.id);
    // Re-read the space inside the lock: it may have been taken out of service meanwhile.
    const current = await tx.parkingSpace.findUniqueOrThrow({ where: { id: space.id }, include: { lot: true, zoneRef: { select: { status: true } } } });
    if (current.status !== 'ACTIVE' || current.lot.status !== 'ACTIVE' || current.zoneRef.status !== 'OPEN') {
      throw conflict('This space is not currently accepting reservations.', 'SPACE_UNAVAILABLE');
    }
    // One checkout at a time: release the customer's other open holds.
    await tx.bookingHold.updateMany({ where: { userId, status: 'ACTIVE' }, data: { status: 'RELEASED' } });

    const blocked = await findBlockedSpaces([space.id], input.startAt, input.endAt, { tx });
    if (blocked.has(space.id)) {
      throw conflict('Someone else has just reserved this space for an overlapping time. Please choose another space.', 'SPACE_UNAVAILABLE');
    }
    return tx.bookingHold.create({
      data: {
        publicId: holdPublicId(),
        userId,
        spaceId: space.id,
        startAt: input.startAt,
        endAt: input.endAt,
        expiresAt: new Date(Date.now() + HOLD_MINUTES * MINUTE),
      },
    });
  });
  await audit(req, { action: 'hold.create', entityType: 'booking_hold', entityId: hold.id, metadata: { spaceId: space.id } });
  return getHold(userId, hold.publicId);
}

export async function getHold(userId: number, publicId: string) {
  const hold = await prisma.bookingHold.findUnique({
    where: { publicId },
    include: {
      space: { include: { lot: { select: { id: true, slug: true, name: true, address: true, area: true } } } },
      booking: { select: { reference: true, status: true } },
    },
  });
  if (!hold || hold.userId !== userId) throw notFound('Reservation hold');
  const quote = calculateQuote({
    startAt: hold.startAt,
    endAt: hold.endAt,
    hourlyRate: hold.space.hourlyRate,
    rules: await loadRulesForLot(hold.space.lotId),
  });
  const expired = hold.status === 'ACTIVE' && hold.expiresAt <= new Date();
  return {
    id: hold.publicId,
    status: expired ? 'EXPIRED' : hold.status,
    startAt: hold.startAt,
    endAt: hold.endAt,
    expiresAt: hold.expiresAt,
    serverTime: new Date(),
    space: { id: hold.space.id, code: hold.space.code, zone: hold.space.zone, spaceType: hold.space.spaceType },
    lot: hold.space.lot,
    quote,
    booking: hold.booking,
  };
}

export async function releaseHold(userId: number, publicId: string) {
  const res = await prisma.bookingHold.updateMany({ where: { publicId, userId, status: 'ACTIVE' }, data: { status: 'RELEASED' } });
  return res.count > 0;
}

// ───────────────────────── Bookings ─────────────────────────

export async function createBooking(req: Request, input: { holdId: string; vehicleId: number; idempotencyKey?: string }) {
  const userId = req.user!.id;

  // Duplicate submission (double click, retry after a timeout): return the original booking.
  if (input.idempotencyKey) {
    const existing = await prisma.booking.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: bookingInclude });
    if (existing) {
      if (existing.userId !== userId) throw conflict('This request key has already been used.');
      return { booking: serializeBooking(existing), replayed: true };
    }
  }

  const hold = await prisma.bookingHold.findUnique({ where: { publicId: input.holdId } });
  if (!hold || hold.userId !== userId) throw notFound('Reservation hold');

  const created = await withTx(async (tx) => {
    await lockSpace(tx, hold.spaceId);

    const fresh = await tx.bookingHold.findUniqueOrThrow({ where: { id: hold.id } });
    if (fresh.status === 'CONVERTED') throw conflict('This reservation has already been turned into a booking.', 'INVALID_STATE');
    if (fresh.status !== 'ACTIVE' || fresh.expiresAt <= new Date()) {
      throw new AppError(410, 'HOLD_EXPIRED', 'Your reservation hold expired. Please select the space again.');
    }

    const space = await tx.parkingSpace.findUniqueOrThrow({ where: { id: fresh.spaceId }, include: { lot: true, zoneRef: { select: { status: true } } } });
    if (space.status !== 'ACTIVE' || space.lot.status !== 'ACTIVE' || space.zoneRef.status !== 'OPEN') {
      throw conflict('This space is no longer accepting reservations.', 'SPACE_UNAVAILABLE');
    }
    validateInterval(fresh.startAt, fresh.endAt, space.lot);

    const vehicle = await tx.vehicle.findFirst({ where: { id: input.vehicleId, userId, archivedAt: null } });
    if (!vehicle) throw notFound('Vehicle');
    if (!isCompatible(space.spaceType, vehicle.vehicleType)) {
      throw new AppError(400, 'VALIDATION_ERROR', `Space ${space.code} does not accept this vehicle type.`, {
        fields: { vehicleId: 'Not compatible with the selected space.' },
      });
    }

    // Final authoritative availability check, excluding the customer's own hold.
    const blocked = await findBlockedSpaces([space.id], fresh.startAt, fresh.endAt, { tx, excludeHoldId: fresh.id });
    if (blocked.has(space.id)) throw conflict('This space is no longer available for the selected time.', 'SPACE_UNAVAILABLE');

    // The vehicle cannot be booked into two places at once.
    const vehicleClash = await tx.booking.findFirst({
      where: {
        vehicleId: vehicle.id,
        startAt: { lt: fresh.endAt },
        endAt: { gt: fresh.startAt },
        OR: [{ status: { in: ['CONFIRMED', 'CHECKED_IN'] } }, { status: 'PENDING_PAYMENT', paymentDueAt: { gt: new Date() } }],
      },
      select: { reference: true },
    });
    if (vehicleClash) {
      throw conflict(`${vehicle.registration} already has booking ${vehicleClash.reference} at an overlapping time.`);
    }

    const quote = calculateQuote({
      startAt: fresh.startAt,
      endAt: fresh.endAt,
      hourlyRate: space.hourlyRate,
      rules: await loadRulesForLot(space.lotId, tx),
    });

    const booking = await tx.booking.create({
      data: {
        reference: bookingReference(),
        userId,
        vehicleId: vehicle.id,
        lotId: space.lotId,
        spaceId: space.id,
        holdId: fresh.id,
        startAt: fresh.startAt,
        endAt: fresh.endAt,
        status: 'PENDING_PAYMENT',
        paymentDueAt: new Date(Date.now() + PAYMENT_WINDOW_MINUTES * MINUTE),
        billableHours: quote.billableHours,
        hourlyRate: quote.hourlyRate,
        baseAmount: quote.baseAmount,
        discountAmount: quote.discountAmount,
        feeAmount: quote.feeAmount,
        totalAmount: quote.totalAmount,
        currency: env.CURRENCY,
        idempotencyKey: input.idempotencyKey,
      },
      include: bookingInclude,
    });
    await tx.bookingHold.update({ where: { id: fresh.id }, data: { status: 'CONVERTED' } });
    await audit(req, { action: 'booking.create', entityType: 'booking', entityId: booking.reference, metadata: { total: quote.totalAmount } }, tx);
    return booking;
  });

  return { booking: serializeBooking(created), replayed: false };
}

/** Loads a booking the requester may see: the owner, or staff/admins. */
export async function getBookingForUser(req: Request, reference: string) {
  const booking = await prisma.booking.findUnique({ where: { reference }, include: bookingInclude });
  if (!booking) throw notFound('Booking');
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'STAFF';
  // Report "not found" to non-owners so references cannot be probed.
  if (booking.userId !== req.user!.id && !isStaff) throw notFound('Booking');
  return booking;
}

export interface BookingListQuery {
  q?: string;
  status?: BookingStatus[];
  scope?: 'upcoming' | 'past' | 'all';
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}

export async function listMyBookings(userId: number, query: BookingListQuery) {
  await expireStale();
  const now = new Date();
  const where: Prisma.BookingWhereInput = {
    userId,
    ...(query.status?.length ? { status: { in: query.status } } : {}),
    ...(query.scope === 'upcoming' ? { endAt: { gte: now }, status: { in: query.status?.length ? query.status : ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] } } : {}),
    ...(query.scope === 'past' ? { OR: [{ endAt: { lt: now } }, { status: { in: ['COMPLETED', 'CANCELLED', 'EXPIRED'] } }] } : {}),
    ...(query.from || query.to ? { startAt: { gte: query.from, lte: query.to } } : {}),
    ...(query.q
      ? {
          AND: [
            {
              OR: [
                { reference: { contains: query.q, mode: 'insensitive' } },
                { lot: { name: { contains: query.q, mode: 'insensitive' } } },
                { space: { code: { contains: query.q, mode: 'insensitive' } } },
                { vehicle: { registration: { contains: query.q, mode: 'insensitive' } } },
              ],
            },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { startAt: query.scope === 'upcoming' ? 'asc' : 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.booking.count({ where }),
  ]);
  return { items: items.map((b) => serializeBooking(b)), total };
}

// ───────────────────────── Cancellation ─────────────────────────

export const FREE_CANCELLATION_HOURS = 2;
export const LATE_CANCELLATION_REFUND_PERCENT = 50;

/** Pure policy function so the preview and the actual cancellation always agree. */
export function cancellationTerms(
  booking: { status: BookingStatus; startAt: Date },
  paidCents: number,
  actor: 'customer' | 'admin',
  now = new Date(),
) {
  if (booking.status === 'PENDING_PAYMENT') {
    return { allowed: true, refundCents: 0, policy: 'This booking has not been paid, so nothing will be charged.' };
  }
  if (booking.status !== 'CONFIRMED') {
    return { allowed: false, refundCents: 0, policy: `Bookings that are ${booking.status.toLowerCase().replace('_', ' ')} cannot be cancelled.` };
  }
  if (actor === 'admin') {
    return { allowed: true, refundCents: paidCents, policy: 'Administrator cancellation: the full amount paid is refunded.' };
  }
  const msToStart = booking.startAt.getTime() - now.getTime();
  if (msToStart <= 0) {
    return { allowed: false, refundCents: 0, policy: 'This booking has already started and can no longer be cancelled online.' };
  }
  if (msToStart >= FREE_CANCELLATION_HOURS * HOUR) {
    return { allowed: true, refundCents: paidCents, policy: `Free cancellation up to ${FREE_CANCELLATION_HOURS} hours before arrival — you receive a full refund.` };
  }
  return {
    allowed: true,
    refundCents: Math.round((paidCents * LATE_CANCELLATION_REFUND_PERCENT) / 100),
    policy: `Cancelling within ${FREE_CANCELLATION_HOURS} hours of arrival refunds ${LATE_CANCELLATION_REFUND_PERCENT}% of the amount paid.`,
  };
}

async function paidCentsFor(bookingId: number, tx: Tx | typeof prisma = prisma) {
  const agg = await tx.payment.aggregate({ where: { bookingId, kind: 'BOOKING', status: 'SUCCEEDED' }, _sum: { amount: true } });
  return toCents(agg._sum.amount ?? 0);
}

export async function cancellationPreview(req: Request, reference: string) {
  const booking = await getBookingForUser(req, reference);
  const actor = booking.userId === req.user!.id ? 'customer' : 'admin';
  const terms = cancellationTerms(booking, await paidCentsFor(booking.id), actor);
  return { allowed: terms.allowed, policy: terms.policy, refundAmount: fromCents(terms.refundCents), currency: booking.currency };
}

export async function cancelBooking(req: Request, reference: string, reason?: string) {
  const user = req.user!;
  const target = await prisma.booking.findUnique({ where: { reference }, select: { id: true, userId: true } });
  if (!target) throw notFound('Booking');
  const isOwner = target.userId === user.id;
  if (!isOwner && user.role !== 'ADMIN') {
    if (user.role === 'STAFF') throw forbidden('Only administrators can cancel customer bookings.');
    throw notFound('Booking');
  }

  const result = await withTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${target.id} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: target.id } });
    const paid = await paidCentsFor(booking.id, tx);
    const terms = cancellationTerms(booking, paid, isOwner ? 'customer' : 'admin');
    if (!terms.allowed) throw conflict(terms.policy, 'INVALID_STATE');

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: reason?.slice(0, 255) || (isOwner ? 'Cancelled by customer' : 'Cancelled by administrator'),
        refundAmount: fromCents(terms.refundCents),
      },
    });
    await tx.ticket.updateMany({ where: { bookingId: booking.id, status: 'VALID' }, data: { status: 'REVOKED', revokedAt: new Date() } });
    if (terms.refundCents > 0) {
      await tx.payment.create({
        data: {
          reference: paymentReference(),
          bookingId: booking.id,
          userId: booking.userId,
          kind: 'REFUND',
          amount: fromCents(terms.refundCents),
          currency: booking.currency,
          method: 'CARD',
          status: 'SUCCEEDED',
          processedAt: new Date(),
        },
      });
    }
    await audit(
      req,
      { action: 'booking.cancel', entityType: 'booking', entityId: booking.reference, metadata: { refund: fromCents(terms.refundCents), byOwner: isOwner } },
      tx,
    );
    return terms;
  });

  const booking = await prisma.booking.findUniqueOrThrow({ where: { id: target.id }, include: bookingInclude });
  return { booking: serializeBooking(booking, { includeCustomer: !isOwner }), refundAmount: fromCents(result.refundCents) };
}
