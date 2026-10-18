import type { Request } from 'express';
import { money } from '../../lib/money.js';
import { prisma } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import { withTx } from '../../lib/tx.js';
import { audit } from '../../services/audit.js';

export const ticketInclude = {
  booking: {
    include: {
      lot: { select: { name: true, address: true, slug: true } },
      space: { select: { code: true, zone: true, spaceType: true } },
      vehicle: { select: { registration: true, make: true, model: true, color: true, vehicleType: true } },
      payments: { where: { kind: 'BOOKING' as const }, select: { status: true } },
      session: { select: { entryAt: true, exitAt: true, status: true } },
      user: { select: { id: true, firstName: true, lastName: true } },
    },
  },
} as const;

type TicketRow = NonNullable<Awaited<ReturnType<typeof findTicket>>>;
const findTicket = (where: { code: string } | { qrToken: string }) => prisma.ticket.findUnique({ where: where as never, include: ticketInclude });

function serializeTicket(t: TicketRow, opts: { includeToken: boolean }) {
  const b = t.booking;
  return {
    code: t.code,
    status: t.status,
    validFrom: t.validFrom,
    validUntil: t.validUntil,
    issuedAt: t.issuedAt,
    usedAt: t.usedAt,
    revokedAt: t.revokedAt,
    // The QR payload is only ever returned to the ticket owner (or staff).
    ...(opts.includeToken ? { qrPayload: `SPK1:${t.qrToken}` } : {}),
    booking: {
      reference: b.reference,
      status: b.status,
      startAt: b.startAt,
      endAt: b.endAt,
      totalAmount: money(b.totalAmount),
      currency: b.currency,
      paymentStatus: b.payments.some((p) => p.status === 'SUCCEEDED') ? 'PAID' : 'UNPAID',
      lot: b.lot,
      space: b.space,
      vehicle: b.vehicle,
      session: b.session,
    },
    holder: { firstName: b.user.firstName, lastInitial: b.user.lastName.slice(0, 1) },
  };
}

export async function getTicket(req: Request, code: string) {
  const t = await findTicket({ code });
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'STAFF';
  if (!t || (t.booking.userId !== req.user!.id && !isStaff)) throw notFound('Ticket');
  return serializeTicket(t, { includeToken: true });
}

export async function listMyTickets(userId: number) {
  const items = await prisma.ticket.findMany({
    where: { booking: { userId } },
    include: ticketInclude,
    orderBy: { validFrom: 'desc' },
    take: 100,
  });
  return items.map((t) => serializeTicket(t, { includeToken: false }));
}

export type VerificationResult =
  | 'VALID'
  | 'NOT_FOUND'
  | 'CANCELLED'
  | 'ALREADY_USED'
  | 'NOT_YET_VALID'
  | 'EXPIRED'
  | 'UNPAID'
  | 'INVALID_STATE';

const MESSAGES: Record<VerificationResult, string> = {
  VALID: 'Ticket is valid. The vehicle may enter.',
  NOT_FOUND: 'No ticket matches this code. Do not admit the vehicle.',
  CANCELLED: 'This ticket was cancelled or revoked.',
  ALREADY_USED: 'This ticket has already been used for entry.',
  NOT_YET_VALID: 'This ticket is not valid yet. Entry opens shortly before the booked arrival time.',
  EXPIRED: 'This ticket has expired — the booked period has ended.',
  UNPAID: 'Payment for this booking has not been completed.',
  INVALID_STATE: 'This booking is not in a state that allows entry.',
};

/** Accepts the scanned QR payload ("SPK1:<token>"), the bare token, or the printed ticket code. */
function lookupKey(input: string) {
  const value = input.trim();
  if (/^TK-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(value)) return { code: value.toUpperCase() };
  return { qrToken: value.replace(/^SPK1:/, '') };
}

function evaluate(t: TicketRow | null, now = new Date()): VerificationResult {
  if (!t) return 'NOT_FOUND';
  const b = t.booking;
  if (t.status === 'REVOKED' || b.status === 'CANCELLED') return 'CANCELLED';
  if (t.status === 'USED' || t.usedAt || b.session) return 'ALREADY_USED';
  if (!b.payments.some((p) => p.status === 'SUCCEEDED')) return 'UNPAID';
  if (b.status !== 'CONFIRMED') return 'INVALID_STATE';
  if (now < t.validFrom) return 'NOT_YET_VALID';
  if (now > t.validUntil) return 'EXPIRED';
  return 'VALID';
}

function response(result: VerificationResult, t: TicketRow | null, extra: Record<string, unknown> = {}) {
  return {
    result,
    message: MESSAGES[result],
    ticket: t ? serializeTicket(t, { includeToken: false }) : null,
    checkedAt: new Date(),
    ...extra,
  };
}

/**
 * Verifies a ticket and, when `admit` is true, records entry exactly once.
 * The conditional UPDATE (status = VALID → USED) is the guard: two gates scanning the
 * same ticket concurrently cannot both succeed.
 */
export async function verifyTicket(req: Request, input: { token: string; admit: boolean }) {
  const key = lookupKey(input.token);
  const t = await findTicket(key as never);
  const result = evaluate(t);
  if (result !== 'VALID' || !input.admit || !t) {
    await audit(req, { action: 'ticket.verify', entityType: 'ticket', entityId: t?.code ?? null, metadata: { result, admit: input.admit } });
    return response(result, t, { admitted: false });
  }

  const admitted = await withTx(async (tx) => {
    const claim = await tx.ticket.updateMany({ where: { id: t.id, status: 'VALID' }, data: { status: 'USED', usedAt: new Date() } });
    if (claim.count !== 1) return false;
    const moved = await tx.booking.updateMany({ where: { id: t.bookingId, status: 'CONFIRMED' }, data: { status: 'CHECKED_IN' } });
    if (moved.count !== 1) throw new Error('Booking changed state during check-in');
    await tx.parkingSession.create({ data: { bookingId: t.bookingId, entryAt: new Date(), checkedInById: req.user!.id } });
    await audit(req, { action: 'parking_session.check_in', entityType: 'booking', entityId: t.booking.reference, metadata: { ticket: t.code } }, tx);
    return true;
  });

  const fresh = await findTicket({ code: t.code });
  if (!admitted) return response('ALREADY_USED', fresh, { admitted: false });
  return { ...response('VALID', fresh, { admitted: true }), message: 'Entry recorded. The vehicle is checked in.' };
}

export async function verifyByBookingReference(req: Request, reference: string, admit: boolean) {
  const booking = await prisma.booking.findUnique({ where: { reference }, select: { ticket: { select: { code: true } } } });
  if (!booking) throw notFound('Booking');
  if (!booking.ticket) {
    return { result: 'UNPAID' as const, message: 'This booking has no ticket — payment has not been completed.', ticket: null, admitted: false, checkedAt: new Date() };
  }
  return verifyTicket(req, { token: booking.ticket.code, admit });
}
