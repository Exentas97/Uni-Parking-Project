import type { Request } from 'express';
import type { PaymentMethod, SessionStatus } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { conflict, notFound } from '../../lib/errors.js';
import { paymentReference } from '../../lib/ids.js';
import { fromCents, toCents, money } from '../../lib/money.js';
import { withTx } from '../../lib/tx.js';
import { audit } from '../../services/audit.js';
import { calculateOverstay, loadRulesForLot, OVERSTAY_GRACE_MINUTES } from '../../services/pricing.js';

const sessionInclude = {
  booking: {
    select: {
      reference: true,
      startAt: true,
      endAt: true,
      status: true,
      hourlyRate: true,
      totalAmount: true,
      currency: true,
      isDemo: true,
      lot: { select: { name: true } },
      space: { select: { code: true } },
      vehicle: { select: { registration: true, make: true, model: true } },
      user: { select: { firstName: true, lastName: true, email: true } },
    },
  },
  checkedInBy: { select: { firstName: true, lastName: true } },
  checkedOutBy: { select: { firstName: true, lastName: true } },
} as const;

type SessionRow = NonNullable<Awaited<ReturnType<typeof loadSession>>>;
const loadSession = (id: number) => prisma.parkingSession.findUnique({ where: { id }, include: sessionInclude });

function serialize(s: SessionRow) {
  const { hourlyRate, totalAmount, ...booking } = s.booking;
  return {
    id: s.id,
    status: s.status,
    entryAt: s.entryAt,
    exitAt: s.exitAt,
    overstayMinutes: s.overstayMinutes,
    extraCharge: money(s.extraCharge),
    checkedInBy: s.checkedInBy,
    checkedOutBy: s.checkedOutBy,
    booking: { ...booking, hourlyRate: money(hourlyRate), totalAmount: money(totalAmount) },
  };
}

export async function listSessions(query: { status?: SessionStatus; q?: string; page: number; pageSize: number }) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          booking: {
            OR: [
              { reference: { contains: query.q } },
              { vehicle: { registration: { contains: query.q } } },
              { space: { code: { contains: query.q } } },
            ],
          },
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.parkingSession.findMany({
      where,
      include: sessionInclude,
      orderBy: { entryAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.parkingSession.count({ where }),
  ]);
  return { items: rows.map(serialize), total };
}

/** Previews the exit charge without changing anything, so staff can tell the driver first. */
export async function checkoutPreview(sessionId: number, exitAt = new Date()) {
  const s = await prisma.parkingSession.findUnique({ where: { id: sessionId }, include: { booking: true } });
  if (!s) throw notFound('Parking session');
  const rules = await loadRulesForLot(s.booking.lotId);
  const o = calculateOverstay({ endAt: s.booking.endAt, exitAt, hourlyRate: s.booking.hourlyRate, rules });
  return { ...o, graceMinutes: OVERSTAY_GRACE_MINUTES, exitAt };
}

export async function checkOut(req: Request, input: { sessionId: number; method: PaymentMethod }) {
  const id = await withTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM parking_sessions WHERE id = ${input.sessionId} FOR UPDATE`;
    const s = await tx.parkingSession.findUnique({ where: { id: input.sessionId }, include: { booking: true } });
    if (!s) throw notFound('Parking session');
    if (s.status !== 'ACTIVE') throw conflict('This vehicle has already been checked out.', 'INVALID_STATE');

    const exitAt = new Date();
    const rules = await loadRulesForLot(s.booking.lotId, tx);
    const o = calculateOverstay({ endAt: s.booking.endAt, exitAt, hourlyRate: s.booking.hourlyRate, rules });
    const charge = toCents(o.charge);

    await tx.parkingSession.update({
      where: { id: s.id },
      data: { status: 'COMPLETED', exitAt, overstayMinutes: Math.max(0, o.overstayMinutes), extraCharge: o.charge, checkedOutById: req.user!.id },
    });
    await tx.booking.update({ where: { id: s.bookingId }, data: { status: 'COMPLETED', overstayAmount: o.charge } });
    if (charge > 0) {
      await tx.payment.create({
        data: {
          reference: paymentReference(),
          bookingId: s.bookingId,
          userId: s.booking.userId,
          kind: 'OVERSTAY',
          amount: fromCents(charge),
          currency: s.booking.currency,
          method: input.method,
          status: 'SUCCEEDED',
          processedAt: exitAt,
        },
      });
    }
    await audit(
      req,
      {
        action: 'parking_session.check_out',
        entityType: 'booking',
        entityId: s.booking.reference,
        metadata: { overstayMinutes: o.overstayMinutes, extraCharge: o.charge },
      },
      tx,
    );
    return s.id;
  });
  return serialize((await loadSession(id))!);
}
