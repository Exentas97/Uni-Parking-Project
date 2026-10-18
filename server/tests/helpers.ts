import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { HOUR, MINUTE } from '../src/lib/time.js';

export const app = createApp();
export const PASSWORD = 'Test-Password-1';

const TABLES = ['audit_logs', 'parking_sessions', 'payments', 'tickets', 'bookings', 'booking_holds', 'pricing_rules', 'lot_facilities', 'facilities', 'parking_spaces', 'parking_zones', 'parking_lots', 'vehicles', 'sessions', 'users'];

export async function resetDatabase() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of TABLES) await tx.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  });
}

/** A small 24-hour lot with four spaces and a predictable pricing setup. */
export async function createFixtures() {
  const lot = await prisma.parkingLot.create({
    data: {
      slug: 'test-garage',
      name: 'Test Garage',
      address: '1 Test Road',
      area: 'Testville',
      description: 'A garage used by the automated test-suite.',
      parkingType: 'MULTI_STOREY',
      is24Hours: true,
      maxStayHours: 48,
      facilities: { create: [{ facility: { create: { code: 'cctv', name: 'CCTV monitoring' } } }] },
    },
  });
  await prisma.parkingZone.create({ data: { lotId: lot.id, code: 'A', name: 'Level 1', level: 1, kind: 'GENERAL' } });
  const mk = (code: string, spaceType: 'STANDARD' | 'EV_CHARGING' | 'MOTORCYCLE', rate: string, position: number) =>
    prisma.parkingSpace.create({ data: { lotId: lot.id, code, zone: 'A', position, spaceType, hourlyRate: rate } });
  const [a1, a2, ev, moto] = await Promise.all([
    mk('A-01', 'STANDARD', '50.00', 1),
    mk('A-02', 'STANDARD', '50.00', 2),
    mk('A-03', 'EV_CHARGING', '70.00', 3),
    mk('A-04', 'MOTORCYCLE', '20.00', 4),
  ]);
  await prisma.pricingRule.createMany({
    data: [
      { lotId: null, name: 'Booking fee', ruleType: 'SERVICE_FEE', value: '10.00' },
      { lotId: null, name: 'Overstay', ruleType: 'OVERSTAY_MULTIPLIER', value: '1.50' },
    ],
  });
  const pw = await hash(PASSWORD);
  const admin = await prisma.user.create({ data: { email: 'admin@test.local', passwordHash: pw, firstName: 'Ada', lastName: 'Admin', role: 'ADMIN' } });
  const staff = await prisma.user.create({ data: { email: 'staff@test.local', passwordHash: pw, firstName: 'Sam', lastName: 'Staff', role: 'STAFF' } });
  return { lot, spaces: { a1, a2, ev, moto }, admin, staff };
}

/** A cookie-persisting client that handles the CSRF handshake like the real SPA. */
export async function client() {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/auth/csrf');
  const csrf = res.body.csrfToken as string;
  const withCsrf = <T extends request.Test>(t: T) => t.set('X-CSRF-Token', csrf);
  return {
    agent,
    csrf,
    get: (url: string) => agent.get(`/api/v1${url}`),
    post: (url: string, body?: object) => withCsrf(agent.post(`/api/v1${url}`)).send(body ?? {}),
    patch: (url: string, body?: object) => withCsrf(agent.patch(`/api/v1${url}`)).send(body ?? {}),
    del: (url: string) => withCsrf(agent.delete(`/api/v1${url}`)),
  };
}

export type Client = Awaited<ReturnType<typeof client>>;

let counter = 0;
export async function customer(name = 'Casey') {
  const c = await client();
  counter++;
  const email = `${name.toLowerCase()}${counter}@test.local`;
  const res = await c.post('/auth/register', { email, password: PASSWORD, firstName: name, lastName: 'Customer' });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return Object.assign(c, { user: res.body.user as { id: number; email: string } });
}

export async function login(email: string) {
  const c = await client();
  const res = await c.post('/auth/login', { email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${JSON.stringify(res.body)}`);
  return c;
}

export async function addVehicle(c: Client, registration: string, vehicleType = 'CAR') {
  const res = await c.post('/vehicles', { registration, vehicleType, make: 'Toyota', model: 'Axio', color: 'White' });
  if (res.status !== 201) throw new Error(`vehicle failed: ${JSON.stringify(res.body)}`);
  return res.body.vehicle as { id: number };
}

/** Interval starting `startInMin` minutes from now and lasting `hours`. */
export function interval(startInMin: number, hours: number) {
  const startAt = new Date(Math.ceil((Date.now() + startInMin * MINUTE) / MINUTE) * MINUTE);
  return { startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + hours * HOUR).toISOString() };
}

let keySeq = 0;
export const key = (p = 'k') => `${p}-${Date.now().toString(36)}-${(keySeq++).toString(36)}-test`;

/** Hold → booking → simulated payment; returns the booking reference and ticket code. */
export async function bookAndPay(c: Client, spaceId: number, vehicleId: number, when: { startAt: string; endAt: string }, outcome: 'approve' | 'decline' = 'approve') {
  const hold = await c.post('/booking-holds', { spaceId, ...when });
  if (hold.status !== 201) throw new Error(`hold failed: ${JSON.stringify(hold.body)}`);
  const booking = await c.post('/bookings', { holdId: hold.body.hold.id, vehicleId, idempotencyKey: key('bk') });
  if (booking.status !== 201) throw new Error(`booking failed: ${JSON.stringify(booking.body)}`);
  const reference = booking.body.booking.reference as string;
  const pay = await c.post('/payments/simulate', { bookingReference: reference, method: 'CARD', outcome, idempotencyKey: key('pay') });
  const detail = await c.get(`/bookings/${reference}`);
  return { reference, payment: pay, booking: detail.body.booking, ticketCode: detail.body.booking.ticket?.code as string | undefined };
}
