import type { Request } from 'express';
import { money } from '../../lib/money.js';
import type { PaymentMethod } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { paymentReference, qrToken, ticketCode } from '../../lib/ids.js';
import { MINUTE } from '../../lib/time.js';
import { withTx } from '../../lib/tx.js';
import { audit } from '../../services/audit.js';

/** Tickets become valid shortly before arrival so drivers can enter a little early. */
export const TICKET_EARLY_ENTRY_MINUTES = 30;

export const paymentSelect = {
  reference: true,
  kind: true,
  amount: true,
  currency: true,
  method: true,
  status: true,
  isSimulated: true,
  provider: true,
  failureReason: true,
  createdAt: true,
  processedAt: true,
  isDemo: true,
  booking: { select: { reference: true, lot: { select: { name: true } } } },
} as const;

export interface SimulateInput {
  bookingReference: string;
  method: PaymentMethod;
  /** The simulator lets the customer choose the outcome. No real payment is attempted. */
  outcome: 'approve' | 'decline';
  idempotencyKey: string;
}

/**
 * Processes a simulated payment for a booking awaiting payment.
 * - Idempotent: replaying the same key returns the original result without side effects.
 * - The amount always comes from the booking row, never from the client.
 * - A ticket is issued only in the same transaction that records a successful payment.
 */
export async function simulatePayment(req: Request, input: SimulateInput) {
  const userId = req.user!.id;

  const replay = await prisma.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { ...paymentSelect, userId: true } });
  if (replay) {
    if (replay.userId !== userId) throw conflict('This payment key has already been used.');
    return { payment: replay, replayed: true };
  }

  const target = await prisma.booking.findUnique({ where: { reference: input.bookingReference }, select: { id: true, userId: true } });
  if (!target || target.userId !== userId) throw notFound('Booking');

  const payment = await withTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${target.id} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: target.id } });

    // A concurrent request with the same key may have committed while we waited for the lock.
    const raced = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: paymentSelect });
    if (raced) return raced;

    if (booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN' || booking.status === 'COMPLETED') {
      throw conflict('This booking has already been paid.', 'ALREADY_PAID');
    }
    if (booking.status !== 'PENDING_PAYMENT') {
      throw conflict(`This booking is ${booking.status.toLowerCase().replace('_', ' ')} and cannot be paid.`, 'INVALID_STATE');
    }
    if (booking.paymentDueAt <= new Date()) {
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'EXPIRED' } });
      throw new AppError(410, 'BOOKING_EXPIRED', 'The payment window for this booking has closed. Please start a new booking.');
    }

    const approved = input.outcome === 'approve';
    const created = await tx.payment.create({
      data: {
        reference: paymentReference(),
        bookingId: booking.id,
        userId,
        kind: 'BOOKING',
        amount: booking.totalAmount,
        currency: booking.currency,
        method: input.method,
        status: approved ? 'SUCCEEDED' : 'FAILED',
        failureReason: approved ? null : 'Declined by the payment simulator.',
        idempotencyKey: input.idempotencyKey,
        processedAt: new Date(),
      },
      select: paymentSelect,
    });

    if (approved) {
      await tx.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED' } });
      await tx.ticket.create({
        data: {
          bookingId: booking.id,
          code: ticketCode(),
          qrToken: qrToken(),
          validFrom: new Date(booking.startAt.getTime() - TICKET_EARLY_ENTRY_MINUTES * MINUTE),
          validUntil: booking.endAt,
        },
      });
    }
    await audit(
      req,
      {
        action: approved ? 'payment.succeeded' : 'payment.failed',
        entityType: 'payment',
        entityId: created.reference,
        metadata: { booking: booking.reference, amount: money(booking.totalAmount), simulated: true },
      },
      tx,
    );
    return created;
  });

  return { payment, replayed: false };
}

export function serializePayment<T extends { amount: { toString(): string } }>(p: T) {
  return { ...p, amount: money(p.amount) };
}
