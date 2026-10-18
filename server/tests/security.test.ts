import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { addVehicle, app, bookAndPay, client, createFixtures, customer, interval, login, resetDatabase } from './helpers.js';

let fx: Awaited<ReturnType<typeof createFixtures>>;
beforeAll(async () => {
  await resetDatabase();
  fx = await createFixtures();
});
afterAll(() => prisma.$disconnect());

describe('16. ownership', () => {
  it('hides other customers’ bookings, tickets and holds', async () => {
    const owner = await customer('Ola');
    const intruder = await customer('Ivo');
    const v = await addVehicle(owner, 'DM-GA 31-3131');
    const { reference, ticketCode } = await bookAndPay(owner, fx.spaces.a1.id, v.id, interval(2 * 24 * 60, 2));

    expect((await intruder.get(`/bookings/${reference}`)).status).toBe(404);
    expect((await intruder.get(`/tickets/${ticketCode}`)).status).toBe(404);
    expect((await intruder.post(`/bookings/${reference}/cancel`, {})).status).toBe(404);
    expect((await intruder.get('/bookings')).body.items).toEqual([]);
    const pay = await intruder.post('/payments/simulate', { bookingReference: reference, method: 'CARD', outcome: 'approve', idempotencyKey: 'intruder-key-1' });
    expect(pay.status).toBe(404);
  });

  it('does not let a customer book with someone else’s vehicle', async () => {
    const a = await customer('Ann');
    const b = await customer('Bob');
    const theirs = await addVehicle(a, 'DM-KHA 32-3232');
    const hold = await b.post('/booking-holds', { spaceId: fx.spaces.a2.id, ...interval(3 * 24 * 60, 1) });
    const res = await b.post('/bookings', { holdId: hold.body.hold.id, vehicleId: theirs.id });
    expect(res.status).toBe(404);
  });
});

describe('17. administrative authorization', () => {
  it('blocks anonymous users and customers from admin endpoints', async () => {
    const anon = await client();
    expect((await anon.get('/admin/overview')).status).toBe(401);
    const c = await customer('Cy');
    for (const url of ['/admin/overview', '/admin/bookings', '/admin/users', '/admin/audit-logs', '/admin/parking-lots']) {
      expect((await c.get(url)).status, url).toBe(403);
    }
    expect((await c.post('/admin/parking-lots', {})).status).toBe(403);
    expect((await c.post('/tickets/verify', { token: 'TK-AAAA-AAAA' })).status).toBe(403);
  });

  it('restricts staff to operational endpoints', async () => {
    const staff = await login(fx.staff.email);
    expect((await staff.get('/admin/overview')).status).toBe(200);
    expect((await staff.get('/admin/bookings')).status).toBe(200);
    expect((await staff.get('/admin/users')).status).toBe(403);
    expect((await staff.get('/admin/parking-lots')).status).toBe(403);
    expect((await staff.patch(`/admin/users/${fx.admin.id}`, { role: 'CUSTOMER' })).status).toBe(403);
  });

  it('ignores client-supplied roles on registration', async () => {
    const c = await client();
    const res = await c.post('/auth/register', { email: 'sneaky@test.local', password: 'Sneaky-Pass-1', firstName: 'S', lastName: 'N', role: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('CUSTOMER');
    expect((await c.get('/admin/overview')).status).toBe(403);
  });

  it('lets admins manage lots and records every change in the append-only audit log', async () => {
    const admin = await login(fx.admin.email);
    const created = await admin.post('/admin/parking-lots', {
      name: 'Audit Test Lot',
      address: '9 Audit Lane',
      area: 'Testville',
      description: 'Created by the authorization test.',
      parkingType: 'SURFACE',
      is24Hours: false,
      opensAt: '07:00',
      closesAt: '22:00',
      maxStayHours: 12,
      facilities: ['cctv'],
    });
    expect(created.status).toBe(201);
    const log = await prisma.auditLog.findFirst({ where: { action: 'parking_lot.create', entityId: String(created.body.lot.id) } });
    expect(log?.actorId).toBe(fx.admin.id);

    // Audit history cannot be rewritten, even with direct SQL.
    await expect(prisma.$executeRawUnsafe(`UPDATE audit_logs SET action = 'tampered' WHERE id = ${log!.id}`)).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRawUnsafe(`DELETE FROM audit_logs WHERE id = ${log!.id}`)).rejects.toThrow(/append-only/);
  });

  it('never exposes password hashes', async () => {
    const admin = await login(fx.admin.email);
    const res = await admin.get('/admin/users');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|\$argon2/);
  });

  it('prevents taking a space with upcoming bookings out of service', async () => {
    const c = await customer('Res');
    const v = await addVehicle(c, 'DM-BA 33-3333');
    await bookAndPay(c, fx.spaces.a2.id, v.id, interval(4 * 24 * 60, 2));
    const admin = await login(fx.admin.email);
    const res = await admin.patch(`/admin/parking-spaces/${fx.spaces.a2.id}`, { status: 'OUT_OF_SERVICE' });
    expect(res.status).toBe(409);
    expect((await admin.patch(`/admin/parking-spaces/${fx.spaces.ev.id}`, { status: 'OUT_OF_SERVICE' })).status).toBe(200);
  });
});

describe('20. request hardening and API failures', () => {
  it('requires a CSRF token on state-changing requests', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'x@test.local', password: 'whatever1' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('returns structured JSON errors for bad input and unknown routes', async () => {
    const c = await client();
    const bad = await c.agent.post('/api/v1/auth/login').set('X-CSRF-Token', c.csrf).set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BAD_REQUEST');

    const missing = await c.get('/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const invalid = await c.post('/auth/register', { email: 'not-an-email', password: 'short' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details.fields).toHaveProperty('email');
    expect(invalid.body.error.details.fields).toHaveProperty('password');
  });

  it('sets hardened headers and httpOnly session cookies', async () => {
    const c = await client();
    const res = await c.post('/auth/register', { email: 'hdr@test.local', password: 'Header-Pass-1', firstName: 'H', lastName: 'D' });
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    expect(cookies.find((x) => x.startsWith('sp_session='))).toMatch(/HttpOnly/i);
    expect(cookies.find((x) => x.startsWith('sp_session='))).toMatch(/SameSite=Lax/i);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('signs the user out on logout', async () => {
    const c = await customer('Out');
    expect((await c.post('/auth/logout')).status).toBe(204);
    expect((await c.get('/auth/me')).body.user).toBeNull();
    expect((await c.get('/bookings')).status).toBe(401);
  });
});
