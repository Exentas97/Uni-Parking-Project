import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { HOUR, MINUTE } from '../src/lib/time.js';
import { addVehicle, bookAndPay, createFixtures, customer, interval, key, login, resetDatabase } from './helpers.js';

let fx: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  await resetDatabase();
  fx = await createFixtures();
});
afterAll(() => prisma.$disconnect());

describe('1–2. registration, login and vehicles', () => {
  it('registers a customer, signs in and manages vehicles', async () => {
    const c = await customer('Riya');
    expect(c.user.email).toMatch(/riya/);
    const me = await c.get('/auth/me');
    expect(me.body.user).toMatchObject({ role: 'CUSTOMER', firstName: 'Riya' });

    const v = await addVehicle(c, 'dm-ga 11-1111');
    const list = await c.get('/vehicles');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ registration: 'DM-GA 11-1111', isDefault: true });

    const upd = await c.patch(`/vehicles/${v.id}`, { color: 'Blue' });
    expect(upd.status).toBe(200);
    expect(upd.body.vehicle.color).toBe('Blue');

    const again = await login(c.user.email);
    expect((await again.get('/vehicles')).body.items).toHaveLength(1);
  });

  it('rejects a registration already owned by someone else', async () => {
    const a = await customer('Ana');
    const b = await customer('Ben');
    await addVehicle(a, 'DM-KHA 12-2222');
    const res = await b.post('/vehicles', { registration: 'dm-kha 12-2222', vehicleType: 'CAR', make: 'Honda', model: 'Civic', color: 'Red' });
    expect(res.status).toBe(409);
  });

  it('never lets a customer modify another customer’s vehicle', async () => {
    const owner = await customer('Owner');
    const other = await customer('Other');
    const v = await addVehicle(owner, 'DM-GHA 13-3333');
    expect((await other.patch(`/vehicles/${v.id}`, { color: 'Pink' })).status).toBe(404);
    expect((await other.del(`/vehicles/${v.id}`)).status).toBe(404);
  });

  it('rejects wrong passwords with a generic message', async () => {
    const c = await customer('Pat');
    const fresh = await (await import('./helpers.js')).client();
    const res = await fresh.post('/auth/login', { email: c.user.email, password: 'wrong-password-9' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Incorrect email or password.');
  });
});

describe('3–4 & 20. search and availability', () => {
  it('finds lots from the database with real availability counts', async () => {
    const c = await customer('Sid');
    const when = interval(60, 2);
    const res = await c.get(`/parking-lots?startAt=${when.startAt}&endAt=${when.endAt}&vehicleType=CAR`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    // CAR fits the two standard bays and the EV bay is EV-only, the motorcycle bay is excluded.
    expect(res.body.items[0]).toMatchObject({ slug: 'test-garage', totalSpaces: 2, availableSpaces: 2, startingRate: '50.00' });
  });

  it('returns an empty result set rather than an error when nothing matches', async () => {
    const c = await customer('Eve');
    const res = await c.get('/parking-lots?q=no-such-place-anywhere');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('shows per-space states for an interval', async () => {
    const c = await customer('Mo');
    const when = interval(60, 2);
    const res = await c.get(`/parking-lots/test-garage/availability?startAt=${when.startAt}&endAt=${when.endAt}&vehicleType=CAR`);
    expect(res.status).toBe(200);
    expect(res.body.spaces).toHaveLength(4);
    expect(res.body.spaces.find((s: { code: string }) => s.code === 'A-04').compatible).toBe(false);
  });
});

describe('19. invalid time intervals', () => {
  it('rejects departure before arrival, past arrivals and too-short stays', async () => {
    const c = await customer('Ivy');
    const now = Date.now();
    const iso = (ms: number) => new Date(now + ms).toISOString();
    const cases = [
      { startAt: iso(2 * HOUR), endAt: iso(HOUR) },
      { startAt: iso(-2 * HOUR), endAt: iso(HOUR) },
      { startAt: iso(HOUR), endAt: iso(HOUR + 10 * MINUTE) },
      { startAt: iso(HOUR), endAt: iso(HOUR + 60 * HOUR) }, // exceeds the 48 h maximum stay
    ];
    for (const when of cases) {
      const res = await c.post('/booking-holds', { spaceId: fx.spaces.a1.id, ...when });
      expect(res.status, JSON.stringify(when)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('5–6. holds and conflicting reservations', () => {
  it('blocks an overlapping hold on the same space and allows a non-overlapping one', async () => {
    const a = await customer('Ali');
    const b = await customer('Bea');
    const when = interval(24 * 60, 3);
    const first = await a.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...when });
    expect(first.status).toBe(201);
    expect(first.body.hold.quote.totalAmount).toBe('160.00'); // 3h × 50 + 10 fee

    const overlapping = { startAt: new Date(new Date(when.startAt).getTime() + HOUR).toISOString(), endAt: new Date(new Date(when.endAt).getTime() + HOUR).toISOString() };
    const clash = await b.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...overlapping });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('SPACE_UNAVAILABLE');

    // Back-to-back is not an overlap (existing.end > requested.start is false).
    const adjacent = await b.post('/booking-holds', { spaceId: fx.spaces.a2.id, startAt: when.endAt, endAt: new Date(new Date(when.endAt).getTime() + HOUR).toISOString() });
    expect(adjacent.status).toBe(201);
  });

  it('allocates a space to exactly one of two simultaneous requests', async () => {
    const racers = await Promise.all([customer('R1'), customer('R2'), customer('R3'), customer('R4')]);
    const when = interval(3 * 24 * 60, 2);
    const results = await Promise.all(racers.map((r) => r.post('/booking-holds', { spaceId: fx.spaces.a1.id, ...when })));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(3);
  });
});

describe('7–10. booking, payment and tickets', () => {
  it('confirms a booking with a server-calculated price and issues a ticket after payment', async () => {
    const c = await customer('Nia');
    const v = await addVehicle(c, 'DM-CHA 14-4444');
    const when = interval(5 * 24 * 60, 4);
    const hold = await c.post('/booking-holds', { spaceId: fx.spaces.a1.id, ...when });
    const idem = key('create');
    const created = await c.post('/bookings', { holdId: hold.body.hold.id, vehicleId: v.id, idempotencyKey: idem, totalAmount: '0.01' });
    expect(created.status).toBe(201);
    const bk = created.body.booking;
    expect(bk.status).toBe('PENDING_PAYMENT');
    expect(bk.totalAmount).toBe('210.00'); // client-supplied totals are ignored
    expect(bk.ticket).toBeNull();

    // Duplicate submission returns the same booking instead of a second one.
    const dup = await c.post('/bookings', { holdId: hold.body.hold.id, vehicleId: v.id, idempotencyKey: idem });
    expect(dup.status).toBe(200);
    expect(dup.body.booking.reference).toBe(bk.reference);

    const payKey = key('pay');
    const pay = await c.post('/payments/simulate', { bookingReference: bk.reference, method: 'CARD', outcome: 'approve', idempotencyKey: payKey });
    expect(pay.status).toBe(201);
    expect(pay.body.payment).toMatchObject({ status: 'SUCCEEDED', amount: '210.00', isSimulated: true });

    // Replayed callback: same result, no second charge or ticket.
    const replay = await c.post('/payments/simulate', { bookingReference: bk.reference, method: 'CARD', outcome: 'approve', idempotencyKey: payKey });
    expect(replay.status).toBe(200);
    expect(replay.body.replayed).toBe(true);
    const another = await c.post('/payments/simulate', { bookingReference: bk.reference, method: 'CARD', outcome: 'approve', idempotencyKey: key('pay') });
    expect(another.status).toBe(409);
    expect(another.body.error.code).toBe('ALREADY_PAID');
    expect(await prisma.payment.count({ where: { booking: { reference: bk.reference }, status: 'SUCCEEDED' } })).toBe(1);

    const detail = await c.get(`/bookings/${bk.reference}`);
    expect(detail.body.booking).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID' });
    const ticket = await c.get(`/tickets/${detail.body.booking.ticket.code}`);
    expect(ticket.status).toBe(200);
    expect(ticket.body.ticket.qrPayload).toMatch(/^SPK1:[A-Za-z0-9_-]{43}$/);
    // The QR payload is opaque: no names, plates or references inside it.
    expect(ticket.body.ticket.qrPayload).not.toContain(bk.reference);
    expect(ticket.body.ticket.qrPayload).not.toContain('Nia');
  });

  it('records a failed payment without confirming the booking or issuing a ticket', async () => {
    const c = await customer('Fay');
    const v = await addVehicle(c, 'DM-BA 15-5555');
    const res = await bookAndPay(c, fx.spaces.a2.id, v.id, interval(6 * 24 * 60, 2), 'decline');
    expect(res.payment.status).toBe(201);
    expect(res.payment.body.payment.status).toBe('FAILED');
    expect(res.booking).toMatchObject({ status: 'PENDING_PAYMENT', paymentStatus: 'FAILED', ticket: null });
    expect(await prisma.ticket.count({ where: { booking: { reference: res.reference } } })).toBe(0);

    // The customer can retry within the payment window.
    const retry = await c.post('/payments/simulate', { bookingReference: res.reference, method: 'WALLET', outcome: 'approve', idempotencyKey: key('retry') });
    expect(retry.body.payment.status).toBe('SUCCEEDED');
  });
});

describe('10–11 & 14–15. verification, check-in and check-out', () => {
  it('admits a valid ticket exactly once and charges overstay at check-out', async () => {
    const c = await customer('Tom');
    const v = await addVehicle(c, 'DM-LA 16-6666');
    const { reference, ticketCode } = await bookAndPay(c, fx.spaces.a1.id, v.id, interval(5, 1));
    const staff = await login(fx.staff.email);

    const check = await staff.post('/tickets/verify', { token: ticketCode, admit: false });
    expect(check.body.result).toBe('VALID');

    const t = await c.get(`/tickets/${ticketCode}`);
    const admit = await staff.post('/tickets/verify', { token: t.body.ticket.qrPayload, admit: true });
    expect(admit.body).toMatchObject({ result: 'VALID', admitted: true });

    const reuse = await staff.post('/tickets/verify', { token: t.body.ticket.qrPayload, admit: true });
    expect(reuse.body).toMatchObject({ result: 'ALREADY_USED', admitted: false });
    expect(await prisma.parkingSession.count({ where: { booking: { reference } } })).toBe(1);

    // Simulate time passing: the booking ended 2 hours ago.
    const now = Date.now();
    await prisma.booking.update({ where: { reference }, data: { startAt: new Date(now - 3 * HOUR), endAt: new Date(now - 2 * HOUR) } });
    const session = await prisma.parkingSession.findFirstOrThrow({ where: { booking: { reference } } });
    const out = await staff.post('/parking-sessions/check-out', { sessionId: session.id, method: 'CASH' });
    expect(out.status).toBe(200);
    // ~120 min over → 2 started hours × 50 × 1.5
    expect(out.body.session.extraCharge).toBe('150.00');
    expect(out.body.session.status).toBe('COMPLETED');

    const detail = await c.get(`/bookings/${reference}`);
    expect(detail.body.booking).toMatchObject({ status: 'COMPLETED', overstayAmount: '150.00' });
    expect((await staff.post('/parking-sessions/check-out', { sessionId: session.id })).status).toBe(409);
  });

  it('admits concurrent scans of the same ticket only once', async () => {
    const c = await customer('Gil');
    const v = await addVehicle(c, 'DM-GA 17-7777');
    const { ticketCode } = await bookAndPay(c, fx.spaces.a2.id, v.id, interval(5, 1));
    const [g1, g2] = await Promise.all([login(fx.staff.email), login(fx.admin.email)]);
    const results = await Promise.all([g1.post('/tickets/verify', { token: ticketCode, admit: true }), g2.post('/tickets/verify', { token: ticketCode, admit: true })]);
    expect(results.map((r) => r.body.admitted).filter(Boolean)).toHaveLength(1);
  });

  it('reports unknown, early and unpaid tickets clearly', async () => {
    const staff = await login(fx.staff.email);
    expect((await staff.post('/tickets/verify', { token: 'TK-ZZZZ-ZZZZ' })).body.result).toBe('NOT_FOUND');

    const c = await customer('Kai');
    const v = await addVehicle(c, 'DM-KHA 18-8888');
    const later = await bookAndPay(c, fx.spaces.a1.id, v.id, interval(10 * 24 * 60, 1));
    expect((await staff.post('/tickets/verify', { token: later.ticketCode })).body.result).toBe('NOT_YET_VALID');

    const unpaid = await bookAndPay(c, fx.spaces.a2.id, v.id, interval(11 * 24 * 60, 1), 'decline');
    const res = await staff.post('/parking-sessions/check-in', { bookingReference: unpaid.reference });
    expect(res.body.result).toBe('UNPAID');
  });
});

describe('12–13. cancellation and availability', () => {
  it('cancels a permitted booking, refunds it, revokes the ticket and frees the space', async () => {
    const c = await customer('Lea');
    const v = await addVehicle(c, 'DM-GHA 19-9999');
    const when = interval(7 * 24 * 60, 2);
    const { reference, ticketCode } = await bookAndPay(c, fx.spaces.a1.id, v.id, when);

    const before = await c.get(`/parking-lots/test-garage/availability?startAt=${when.startAt}&endAt=${when.endAt}`);
    expect(before.body.spaces.find((s: { code: string }) => s.code === 'A-01').state).toBe('BOOKED');

    const preview = await c.get(`/bookings/${reference}/cancellation`);
    expect(preview.body).toMatchObject({ allowed: true, refundAmount: '110.00' });

    const cancel = await c.post(`/bookings/${reference}/cancel`, { reason: 'Plans changed' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('CANCELLED');
    expect(cancel.body.refundAmount).toBe('110.00');

    const after = await c.get(`/parking-lots/test-garage/availability?startAt=${when.startAt}&endAt=${when.endAt}`);
    expect(after.body.spaces.find((s: { code: string }) => s.code === 'A-01').state).toBe('AVAILABLE');

    const staff = await login(fx.staff.email);
    expect((await staff.post('/tickets/verify', { token: ticketCode })).body.result).toBe('CANCELLED');
    expect((await c.post(`/bookings/${reference}/cancel`, {})).status).toBe(409);

    // Another customer can now book the same slot.
    const d = await customer('Dan');
    const dv = await addVehicle(d, 'DM-CHA 20-1010');
    const rebook = await bookAndPay(d, fx.spaces.a1.id, dv.id, when);
    expect(rebook.booking.status).toBe('CONFIRMED');
  });
});

describe('18. expired holds', () => {
  it('rejects booking from an expired hold and releases the space', async () => {
    const a = await customer('Exa');
    const b = await customer('Exb');
    const v = await addVehicle(a, 'DM-BA 21-2121');
    const when = interval(8 * 24 * 60, 2);
    const hold = await a.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...when });
    expect((await b.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...when })).status).toBe(409);

    await prisma.bookingHold.update({ where: { publicId: hold.body.hold.id }, data: { expiresAt: new Date(Date.now() - MINUTE) } });

    const res = await a.post('/bookings', { holdId: hold.body.hold.id, vehicleId: v.id, idempotencyKey: key('exp') });
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('HOLD_EXPIRED');
    expect((await b.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...when })).status).toBe(201);
  });

  it('rejects payment once the payment window has closed', async () => {
    const c = await customer('Late');
    const v = await addVehicle(c, 'DM-LA 22-2222');
    const hold = await c.post('/booking-holds', { spaceId: fx.spaces.a1.id, ...interval(9 * 24 * 60, 1) });
    const bk = await c.post('/bookings', { holdId: hold.body.hold.id, vehicleId: v.id, idempotencyKey: key('late') });
    await prisma.booking.update({ where: { reference: bk.body.booking.reference }, data: { paymentDueAt: new Date(Date.now() - MINUTE) } });
    const pay = await c.post('/payments/simulate', { bookingReference: bk.body.booking.reference, method: 'CARD', outcome: 'approve', idempotencyKey: key('late-pay') });
    expect(pay.status).toBe(410);
    expect(await prisma.ticket.count({ where: { booking: { reference: bk.body.booking.reference } } })).toBe(0);
  });
});

describe('vehicle and space compatibility', () => {
  it('rejects a vehicle that does not fit the space type', async () => {
    const c = await customer('Mia');
    const v = await addVehicle(c, 'DM-GA 23-2323', 'CAR');
    const hold = await c.post('/booking-holds', { spaceId: fx.spaces.moto.id, ...interval(12 * 24 * 60, 1) });
    const res = await c.post('/bookings', { holdId: hold.body.hold.id, vehicleId: v.id });
    expect(res.status).toBe(400);
  });
});
