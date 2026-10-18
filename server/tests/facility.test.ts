import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { addVehicle, bookAndPay, createFixtures, customer, interval, login, resetDatabase } from './helpers.js';

let fx: Awaited<ReturnType<typeof createFixtures>>;
beforeAll(async () => {
  await resetDatabase();
  fx = await createFixtures();
});
afterAll(() => prisma.$disconnect());

describe('single facility and zones', () => {
  it('describes the facility with live per-zone availability', async () => {
    const c = await customer('Zed');
    const when = interval(2 * 24 * 60, 2);
    const plain = await c.get('/facility');
    expect(plain.status).toBe(200);
    expect(plain.body.facility.name).toBe('Test Garage');
    expect(plain.body.zones[0]).toMatchObject({ code: 'A', name: 'Level 1', totalSpaces: 4, availableSpaces: null });

    const v = await addVehicle(c, 'DM-GA 41-4141');
    await bookAndPay(c, fx.spaces.a1.id, v.id, when);
    const res = await c.get(`/facility?startAt=${when.startAt}&endAt=${when.endAt}&vehicleType=CAR`);
    // CAR fits the two standard bays; one of them is now booked.
    expect(res.body.zones[0]).toMatchObject({ suitableSpaces: 2, availableSpaces: 1, minRate: '50.00' });
  });

  it('includes zone details in space availability', async () => {
    const c = await customer('Zoe');
    const when = interval(3 * 24 * 60, 1);
    const res = await c.get(`/parking-lots/test-garage/availability?startAt=${when.startAt}&endAt=${when.endAt}`);
    expect(res.body.zones).toEqual([expect.objectContaining({ code: 'A', status: 'OPEN' })]);
  });

  it('makes a closed zone unbookable, and refuses to close a zone with upcoming bookings', async () => {
    const admin = await login(fx.admin.email);
    const zones = await admin.get('/admin/zones');
    const zoneA = zones.body.items[0];
    expect(zoneA.upcomingBookings).toBeGreaterThan(0);
    expect((await admin.patch(`/admin/zones/${zoneA.id}`, { status: 'CLOSED' })).status).toBe(409);

    const created = await admin.post('/admin/zones', { code: 'r', name: 'Rooftop', level: 3, kind: 'ROOFTOP' });
    expect(created.status).toBe(201);
    expect(created.body.zone.code).toBe('R');
    expect((await admin.post('/admin/zones', { code: 'R', name: 'Dup', level: 3, kind: 'ROOFTOP' })).status).toBe(409);
    const space = await admin.post('/admin/parking-spaces', { lotId: fx.lot.id, code: 'R-01', zone: 'R', position: 1, spaceType: 'STANDARD', hourlyRate: 40 });
    expect(space.status).toBe(201);
    expect((await admin.post('/admin/parking-spaces', { lotId: fx.lot.id, code: 'X-01', zone: 'X', position: 1, spaceType: 'STANDARD', hourlyRate: 40 })).status).toBe(400);

    expect((await admin.patch(`/admin/zones/${created.body.zone.id}`, { status: 'CLOSED' })).status).toBe(200);
    const c = await customer('Cy');
    const when = interval(4 * 24 * 60, 1);
    const hold = await c.post('/booking-holds', { spaceId: space.body.space.id, ...when });
    expect(hold.status).toBe(409);
    const avail = await c.get(`/parking-lots/test-garage/availability?startAt=${when.startAt}&endAt=${when.endAt}`);
    expect(avail.body.spaces.find((s: { code: string }) => s.code === 'R-01').state).toBe('OUT_OF_SERVICE');
  });

  it('validates facility coordinates as a pair', async () => {
    const admin = await login(fx.admin.email);
    const lot = (await admin.get(`/admin/parking-lots/${fx.lot.id}`)).body.lot;
    const base = { ...lot, facilities: [] };
    expect((await admin.patch(`/admin/parking-lots/${fx.lot.id}`, { ...base, latitude: 23.79, longitude: null })).status).toBe(400);
    expect((await admin.patch(`/admin/parking-lots/${fx.lot.id}`, { ...base, latitude: 123, longitude: 90.4 })).status).toBe(400);
    expect((await admin.patch(`/admin/parking-lots/${fx.lot.id}`, { ...base, latitude: 23.7937, longitude: 90.414 })).status).toBe(200);
  });
});

describe('dashboards', () => {
  it('returns a six-month spending series from real payments', async () => {
    const c = await customer('Sp');
    const v = await addVehicle(c, 'DM-KHA 42-4242');
    await bookAndPay(c, fx.spaces.a2.id, v.id, interval(5 * 24 * 60, 2));
    const d = await c.get('/me/dashboard');
    expect(d.body.spending).toHaveLength(6);
    expect(d.body.spending.at(-1).amount).toBe('110.00'); // 2 h × 50 + 10 fee, paid this month
  });

  it('reports live occupancy per lot on the admin overview', async () => {
    const admin = await login(fx.admin.email);
    const o = await admin.get('/admin/overview');
    expect(o.body.lotsNow[0]).toMatchObject({ name: 'Test Garage', total: expect.any(Number), occupied: expect.any(Number) });
  });
});
