/**
 * Development / demonstration seed data.
 *
 * Every seeded user, booking and payment has is_demo = 1 so it is clearly
 * distinguishable from live records (the admin UI labels these rows "Demo").
 * The script is deterministic (seeded PRNG) and refuses to run in production or
 * against a database that already contains non-demo users.
 *
 * Demo accounts (development only):
 *   admin@parkease.test     ParkEase-Admin-1   (administrator)
 *   staff@parkease.test     ParkEase-Staff-1   (gate staff)
 *   customer@parkease.test  ParkEase-Demo-1    (customer)
 */
import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import type { BookingStatus, ParkingType, SpaceType, VehicleType } from '../src/generated/prisma/enums.js';
import { prisma } from '../src/lib/prisma.js';
import { env } from '../src/config/env.js';
import { fromCents, toCents } from '../src/lib/money.js';
import { localParts, zonedDateTime, HOUR, MINUTE } from '../src/lib/time.js';
import { calculateOverstay, calculateQuote, type RuleInput } from '../src/services/pricing.js';
import { TICKET_EARLY_ENTRY_MINUTES } from '../src/modules/payments/payments.service.js';

export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@parkease.test', password: 'ParkEase-Admin-1' },
  staff: { email: 'staff@parkease.test', password: 'ParkEase-Staff-1' },
  customer: { email: 'customer@parkease.test', password: 'ParkEase-Demo-1' },
};

// ───────── Deterministic randomness ─────────
let state = 20261014;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
const chance = (p: number) => rand() < p;
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const code = (n: number) => Array.from({ length: n }, () => pick([...CODE_CHARS])).join('');
const used = new Set<string>();
const unique = (make: () => string) => {
  for (;;) {
    const v = make();
    if (!used.has(v)) return used.add(v), v;
  }
};
const token = () => Array.from({ length: 43 }, () => pick([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'])).join('');

// ───────── Reference data ─────────
const FACILITIES = [
  ['cctv', 'CCTV monitoring'],
  ['covered', 'Covered parking'],
  ['ev_charging', 'EV charging'],
  ['accessible', 'Accessible spaces'],
  ['security', 'On-site security'],
  ['restrooms', 'Restrooms'],
  ['car_wash', 'Car wash'],
  ['well_lit', 'Well lit'],
] as const;

interface LotSeed {
  name: string;
  /** Approximate neighbourhood coordinates (the lots themselves are fictional). */
  coords: [number, number];
  area: string;
  address: string;
  description: string;
  parkingType: ParkingType;
  hours: [string, string] | null;
  rate: number;
  zones: { zone: string; name: string; level: number; kind: 'GENERAL' | 'EXPRESS' | 'EV' | 'MOTORCYCLE' | 'LARGE' | 'ROOFTOP'; rate: number; description: string; count: number; mix: SpaceType[] }[];
  facilities: string[];
  dailyCap?: number;
  maxStayHours?: number;
  heightLimitCm?: number;
  rules: string;
  status?: 'ACTIVE' | 'INACTIVE';
  longStay?: { minHours: number; percent: number };
  outOfService?: string[];
  stay: [number, number];
}

const STD: SpaceType = 'STANDARD';
const LOTS: LotSeed[] = [
  {
    name: 'ParkEase Central',
    coords: [23.7937, 90.414],
    area: 'Gulshan',
    address: 'Plot 42, Gulshan Avenue, Gulshan 2, Dhaka 1212',
    description:
      'A four-level smart parking facility in Gulshan 2: an express ground floor for quick stops, two covered levels, an open rooftop, a dedicated EV hub, a bike bay and a large-vehicle zone. Staffed around the clock, with ticket scanning at the entry barrier.',
    parkingType: 'MULTI_STOREY',
    hours: null,
    rate: 80,
    dailyCap: 900,
    heightLimitCm: 210,
    longStay: { minHours: 72, percent: 20 },
    zones: [
      { zone: 'G', name: 'Ground · Express', level: 0, kind: 'EXPRESS', rate: 90, count: 16, mix: ['ACCESSIBLE', 'ACCESSIBLE', STD, STD, STD, STD, STD, STD], description: 'Closest to the entrance and lifts. Ideal for short visits.' },
      { zone: 'A', name: 'Level 1', level: 1, kind: 'GENERAL', rate: 80, count: 24, mix: [STD, STD, STD, STD, STD, 'COMPACT'], description: 'Covered standard and compact bays.' },
      { zone: 'B', name: 'Level 2', level: 2, kind: 'GENERAL', rate: 75, count: 24, mix: [STD, STD, STD, STD, 'COMPACT', 'LARGE'], description: 'Covered bays with a few wider spaces.' },
      { zone: 'E', name: 'EV Hub', level: 1, kind: 'EV', rate: 80, count: 12, mix: ['EV_CHARGING'], description: 'Fast-charging bays for electric vehicles.' },
      { zone: 'R', name: 'Rooftop', level: 3, kind: 'ROOFTOP', rate: 60, count: 20, mix: [STD], description: 'Open-air level with the best rates.' },
      { zone: 'M', name: 'Bike Bay', level: 0, kind: 'MOTORCYCLE', rate: 75, count: 16, mix: ['MOTORCYCLE'], description: 'Covered motorcycle parking beside the entrance.' },
      { zone: 'L', name: 'Large Vehicles', level: 0, kind: 'LARGE', rate: 80, count: 8, mix: ['LARGE'], description: 'Wide bays for vans and minibuses, 2.1 m clearance.' },
    ],
    facilities: ['cctv', 'covered', 'ev_charging', 'accessible', 'security', 'restrooms', 'car_wash', 'well_lit'],
    rules:
      'Maximum vehicle height 2.1 m.\nKeep your ticket ready for scanning at the entry barrier.\nEV Hub bays are for vehicles that are actively charging.\nMotorcycles must use the Bike Bay.',
    outOfService: ['R-20', 'B-12'],
    stay: [1, 10],
  },
];

const FIRST = ['Rahim', 'Nusrat', 'Tanvir', 'Farhana', 'Arif', 'Sadia', 'Imran', 'Tasnim', 'Rafiq', 'Mehnaz', 'Sabbir', 'Laila', 'Fahim', 'Nabila', 'Shakib', 'Jannat', 'Rakib', 'Sumaiya', 'Ashik', 'Tahmina', 'Mahmud', 'Rumana', 'Naim', 'Shirin', 'Kamal', 'Anika', 'Habib', 'Munira', 'Zahid', 'Priya'];
const LAST = ['Ahmed', 'Islam', 'Hossain', 'Rahman', 'Chowdhury', 'Khan', 'Akter', 'Uddin', 'Karim', 'Sarker', 'Haque', 'Begum', 'Talukder', 'Mia', 'Das', 'Siddique'];
const MAKES: [string, string[], VehicleType][] = [
  ['Toyota', ['Axio', 'Premio', 'Allion', 'Corolla Cross', 'Noah'], 'CAR'],
  ['Honda', ['Civic', 'Vezel', 'Grace'], 'CAR'],
  ['Nissan', ['X-Trail', 'Sunny'], 'CAR'],
  ['Mitsubishi', ['Outlander', 'Pajero Sport'], 'CAR'],
  ['Hyundai', ['Ioniq 5'], 'EV'],
  ['BYD', ['Atto 3', 'Seal'], 'EV'],
  ['Toyota', ['HiAce'], 'VAN'],
  ['Yamaha', ['FZS', 'R15'], 'MOTORCYCLE'],
  ['Honda', ['CB Hornet'], 'MOTORCYCLE'],
];
const COLORS = ['White', 'Silver', 'Black', 'Grey', 'Pearl White', 'Blue', 'Red', 'Maroon'];
const SERIES = ['GA', 'KHA', 'GHA', 'CHA', 'BA', 'LA'];
const plate = () => unique(() => `DM-${pick(SERIES)} ${between(11, 39)}-${between(1000, 9999)}`);

const COMPAT: Record<SpaceType, VehicleType[]> = {
  STANDARD: ['CAR', 'EV'],
  COMPACT: ['CAR', 'EV'],
  ACCESSIBLE: ['CAR', 'EV', 'VAN'],
  EV_CHARGING: ['EV'],
  LARGE: ['CAR', 'EV', 'VAN'],
  MOTORCYCLE: ['MOTORCYCLE'],
};
const rateFor = (base: number, t: SpaceType) =>
  ({ STANDARD: base, COMPACT: base - 5, ACCESSIBLE: base, EV_CHARGING: base + 20, LARGE: base + 15, MOTORCYCLE: Math.round(base * 0.4) })[t];

async function main() {
  const lotsCount = await prisma.parkingLot.count();
  if (lotsCount > 0) {
    if (env.NODE_ENV === 'production' && process.env.SEED_FORCE !== '1') {
      console.log('Database already has parking lot data. Skipping seed in production.');
      return;
    }
  }

  const realUsers = await prisma.user.count({ where: { isDemo: false } });
  if (realUsers > 0 && process.env.SEED_FORCE !== '1') {
    console.log(`Database has ${realUsers} real user(s). Skipping seed.`);
    return;
  }

  console.log('Clearing existing demo data…');
  // TRUNCATE ... CASCADE clears every table in one statement regardless of foreign keys,
  // and does not fire the append-only triggers on audit_logs.
  const tables = ['audit_logs', 'parking_sessions', 'payments', 'tickets', 'bookings', 'booking_holds', 'pricing_rules', 'lot_facilities', 'facilities', 'parking_spaces', 'parking_zones', 'parking_lots', 'vehicles', 'sessions', 'users'];
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);

  // ── Users ──
  console.log('Creating users and vehicles…');
  const [adminHash, staffHash, customerHash, otherHash] = await Promise.all([
    hash(DEMO_ACCOUNTS.admin.password),
    hash(DEMO_ACCOUNTS.staff.password),
    hash(DEMO_ACCOUNTS.customer.password),
    hash(`demo-${Date.now()}-not-for-login`),
  ]);
  const now = new Date();
  const users: { id: number; email: string; passwordHash: string; firstName: string; lastName: string; phone: string | null; role: 'ADMIN' | 'STAFF' | 'CUSTOMER'; isDemo: boolean; createdAt: Date; lastLoginAt: Date | null }[] = [
    { id: 1, email: DEMO_ACCOUNTS.admin.email, passwordHash: adminHash, firstName: 'Samira', lastName: 'Haque', phone: '+880 1711 000101', role: 'ADMIN', isDemo: true, createdAt: new Date(now.getTime() - 120 * 24 * HOUR), lastLoginAt: null },
    { id: 2, email: DEMO_ACCOUNTS.staff.email, passwordHash: staffHash, firstName: 'Jamal', lastName: 'Uddin', phone: '+880 1711 000102', role: 'STAFF', isDemo: true, createdAt: new Date(now.getTime() - 110 * 24 * HOUR), lastLoginAt: null },
    { id: 3, email: DEMO_ACCOUNTS.customer.email, passwordHash: customerHash, firstName: 'Ayesha', lastName: 'Rahman', phone: '+880 1819 456123', role: 'CUSTOMER', isDemo: true, createdAt: new Date(now.getTime() - 75 * 24 * HOUR), lastLoginAt: null },
  ];
  const usedEmails = new Set(users.map((u) => u.email));
  for (let i = 0; users.length < 63; i++) {
    const firstName = FIRST[i % FIRST.length]!;
    const lastName = pick(LAST);
    const base = `${firstName}.${lastName}`.toLowerCase();
    const email = usedEmails.has(`${base}@example.com`) ? `${base}${between(2, 99)}@example.com` : `${base}@example.com`;
    if (usedEmails.has(email)) continue;
    usedEmails.add(email);
    users.push({
      id: users.length + 1,
      email,
      passwordHash: otherHash,
      firstName,
      lastName,
      phone: `+880 1${pick(['7', '8', '9', '5', '3'])}${between(10, 99)} ${between(100000, 999999)}`,
      role: 'CUSTOMER',
      isDemo: true,
      createdAt: new Date(now.getTime() - between(62, 200) * 24 * HOUR),
      lastLoginAt: new Date(now.getTime() - between(1, 40) * 24 * HOUR),
    });
  }
  await prisma.user.createMany({ data: users });

  // ── Vehicles ──
  const vehicles: { id: number; userId: number; registration: string; activeRegistration: string; vehicleType: VehicleType; make: string; model: string; color: string; isDefault: boolean; createdAt: Date }[] = [];
  const addVehicle = (userId: number, make: string, model: string, type: VehicleType, isDefault: boolean, createdAt: Date) => {
    const reg = plate();
    vehicles.push({ id: vehicles.length + 1, userId, registration: reg, activeRegistration: reg, vehicleType: type, make, model, color: pick(COLORS), isDefault, createdAt });
    return vehicles[vehicles.length - 1]!;
  };
  const ayeshaCar = addVehicle(3, 'Toyota', 'Axio', 'CAR', true, users[2]!.createdAt);
  addVehicle(3, 'Hyundai', 'Ioniq 5', 'EV', false, users[2]!.createdAt);
  for (const u of users.slice(3)) {
    const n = chance(0.25) ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const [make, models, type] = pick(MAKES);
      addVehicle(u.id, make, pick(models), type, k === 0, u.createdAt);
    }
  }
  await prisma.vehicle.createMany({ data: vehicles });

  // ── Facilities, lots, spaces, pricing ──
  console.log('Creating parking lots and spaces…');
  await prisma.facility.createMany({ data: FACILITIES.map(([c, name], i) => ({ id: i + 1, code: c, name })) });
  const facilityId = (c: string) => FACILITIES.findIndex(([x]) => x === c) + 1;

  const rulesByLot = new Map<number, RuleInput[]>();
  const globalRules: RuleInput[] = [
    { lotId: null, name: 'Booking fee', ruleType: 'SERVICE_FEE', value: '10.00', minHours: null },
    { lotId: null, name: 'Overstay rate (1.5× hourly)', ruleType: 'OVERSTAY_MULTIPLIER', value: '1.50', minHours: null },
    { lotId: null, name: 'Long-stay discount (24h+)', ruleType: 'LONG_STAY_DISCOUNT', value: '10.00', minHours: 24 },
  ];
  await prisma.pricingRule.createMany({ data: globalRules.map((r) => ({ ...r, value: r.value.toString() })) });

  type SpaceRow = { id: number; lotId: number; code: string; zone: string; position: number; spaceType: SpaceType; hourlyRate: string; status: 'ACTIVE' | 'OUT_OF_SERVICE'; notes: string | null };
  const spaces: SpaceRow[] = [];
  const lotMeta: { id: number; seed: LotSeed }[] = [];
  for (const [i, l] of LOTS.entries()) {
    const id = i + 1;
    lotMeta.push({ id, seed: l });
    const slug = l.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await prisma.parkingLot.create({
      data: {
        id,
        slug,
        name: l.name,
        address: l.address,
        area: l.area,
        description: l.description,
        parkingType: l.parkingType,
        is24Hours: !l.hours,
        opensAt: l.hours?.[0] ?? null,
        closesAt: l.hours?.[1] ?? null,
        maxStayHours: l.maxStayHours ?? (l.hours ? 18 : 168),
        heightLimitCm: l.heightLimitCm ?? null,
        latitude: l.coords[0].toFixed(6),
        longitude: l.coords[1].toFixed(6),
        rules: l.rules,
        status: l.status ?? 'ACTIVE',
        createdAt: new Date(now.getTime() - 150 * 24 * HOUR),
        facilities: { create: l.facilities.map((c) => ({ facilityId: facilityId(c) })) },
      },
    });
    const lotRules: RuleInput[] = [];
    if (l.dailyCap) lotRules.push({ lotId: id, name: `Daily maximum ${l.dailyCap} BDT`, ruleType: 'DAILY_CAP', value: fromCents(l.dailyCap * 100), minHours: null });
    if (l.longStay) lotRules.push({ lotId: id, name: `Long-stay discount (${l.longStay.minHours}h+)`, ruleType: 'LONG_STAY_DISCOUNT', value: fromCents(l.longStay.percent * 100), minHours: l.longStay.minHours });
    if (lotRules.length) await prisma.pricingRule.createMany({ data: lotRules.map((r) => ({ ...r, value: r.value.toString() })) });
    rulesByLot.set(id, [...globalRules, ...lotRules]);

    await prisma.parkingZone.createMany({
      data: l.zones.map((z, order) => ({ lotId: id, code: z.zone, name: z.name, level: z.level, kind: z.kind, description: z.description, sortOrder: order })),
    });
    for (const z of l.zones) {
      for (let p = 1; p <= z.count; p++) {
        const type = z.mix[(p - 1) % z.mix.length]!;
        const c = `${z.zone}-${String(p).padStart(2, '0')}`;
        const oos = l.outOfService?.includes(c);
        spaces.push({
          id: spaces.length + 1,
          lotId: id,
          code: c,
          zone: z.zone,
          position: p,
          spaceType: type,
          hourlyRate: fromCents(rateFor(z.rate, type) * 100),
          status: oos ? 'OUT_OF_SERVICE' : 'ACTIVE',
          notes: oos ? 'Line markings being repainted' : null,
        });
      }
    }
  }
  await prisma.parkingSpace.createMany({ data: spaces });

  // ── Bookings ──
  console.log('Generating booking history…');
  type BookingRow = {
    id: number; reference: string; userId: number; vehicleId: number; lotId: number; spaceId: number;
    startAt: Date; endAt: Date; status: BookingStatus; paymentDueAt: Date; billableHours: number; hourlyRate: string;
    baseAmount: string; discountAmount: string; feeAmount: string; totalAmount: string; overstayAmount: string;
    refundAmount: string; currency: string; cancelledAt: Date | null; cancellationReason: string | null; isDemo: boolean; createdAt: Date;
  };
  const bookings: BookingRow[] = [];
  const payments: Record<string, unknown>[] = [];
  const tickets: Record<string, unknown>[] = [];
  const sessionsRows: Record<string, unknown>[] = [];
  const intervals = new Map<number, [number, number][]>();
  const vehicleIntervals = new Map<number, [number, number][]>();
  const overlaps = (list: [number, number][] | undefined, s: number, e: number) => !!list?.some(([a, b]) => a < e && b > s);
  const pay = (bookingId: number, userId: number, kind: 'BOOKING' | 'OVERSTAY' | 'REFUND', amount: string, status: 'SUCCEEDED' | 'FAILED', at: Date) =>
    payments.push({
      reference: unique(() => `PAY-${code(10)}`),
      bookingId,
      userId,
      kind,
      amount,
      currency: env.CURRENCY,
      method: kind === 'OVERSTAY' ? pick(['CARD', 'CASH'] as const) : pick(['CARD', 'CARD', 'WALLET'] as const),
      status,
      failureReason: status === 'FAILED' ? 'Declined by the payment simulator.' : null,
      isDemo: true,
      createdAt: at,
      processedAt: at,
    });

  const staffId = 2;
  function addBooking(space: SpaceRow, vehicle: (typeof vehicles)[number], s: Date, e: Date, forced?: BookingStatus) {
    if (overlaps(intervals.get(space.id), s.getTime(), e.getTime())) return false;
    if (overlaps(vehicleIntervals.get(vehicle.id), s.getTime(), e.getTime())) return false;
    const rules = rulesByLot.get(space.lotId)!;
    const q = calculateQuote({ startAt: s, endAt: e, hourlyRate: space.hourlyRate, rules });
    // Booked 1–96 hours ahead of arrival; future bookings were made at some point in the past few days.
    const leadTime = s.getTime() - between(1, 96) * HOUR - between(0, 59) * MINUTE;
    const createdAt = new Date(leadTime < now.getTime() - 5 * MINUTE ? leadTime : now.getTime() - between(1, 120) * HOUR - between(0, 59) * MINUTE);
    let status: BookingStatus;
    if (forced) status = forced;
    else if (e <= now) status = chance(0.86) ? 'COMPLETED' : chance(0.7) ? 'CANCELLED' : 'EXPIRED';
    else if (s <= now) status = 'CHECKED_IN';
    else status = chance(0.92) ? 'CONFIRMED' : 'CANCELLED';

    const id = bookings.length + 1;
    const paidAt = new Date(createdAt.getTime() + between(1, 4) * MINUTE);
    const row: BookingRow = {
      id,
      reference: unique(() => `SP-${code(6)}`),
      userId: vehicle.userId,
      vehicleId: vehicle.id,
      lotId: space.lotId,
      spaceId: space.id,
      startAt: s,
      endAt: e,
      status,
      paymentDueAt: new Date(createdAt.getTime() + 15 * MINUTE),
      billableHours: q.billableHours,
      hourlyRate: q.hourlyRate,
      baseAmount: q.baseAmount,
      discountAmount: q.discountAmount,
      feeAmount: q.feeAmount,
      totalAmount: q.totalAmount,
      overstayAmount: '0.00',
      refundAmount: '0.00',
      currency: env.CURRENCY,
      cancelledAt: null,
      cancellationReason: null,
      isDemo: true,
      createdAt,
    };

    if (status === 'EXPIRED') {
      if (chance(0.5)) pay(id, vehicle.userId, 'BOOKING', q.totalAmount, 'FAILED', paidAt);
    } else {
      if (chance(0.05)) pay(id, vehicle.userId, 'BOOKING', q.totalAmount, 'FAILED', new Date(paidAt.getTime() - MINUTE));
      pay(id, vehicle.userId, 'BOOKING', q.totalAmount, 'SUCCEEDED', paidAt);
      const t = { bookingId: id, code: unique(() => `TK-${code(4)}-${code(4)}`), qrToken: token(), validFrom: new Date(s.getTime() - TICKET_EARLY_ENTRY_MINUTES * MINUTE), validUntil: e, issuedAt: paidAt, status: 'VALID', usedAt: null as Date | null, revokedAt: null as Date | null };
      tickets.push(t);

      if (status === 'CANCELLED') {
        const cancelledAt = new Date(Math.min(now.getTime() - MINUTE, Math.max(paidAt.getTime() + HOUR, s.getTime() - between(3, 48) * HOUR)));
        const refund = s.getTime() - cancelledAt.getTime() >= 2 * HOUR ? toCents(q.totalAmount) : Math.round(toCents(q.totalAmount) / 2);
        row.cancelledAt = cancelledAt;
        row.cancellationReason = pick(['Plans changed', 'Meeting moved', 'Travelling by ride-share instead', 'Cancelled by customer']);
        row.refundAmount = fromCents(refund);
        t.status = 'REVOKED';
        t.revokedAt = cancelledAt;
        pay(id, vehicle.userId, 'REFUND', fromCents(refund), 'SUCCEEDED', cancelledAt);
      }
      if (status === 'COMPLETED' || status === 'CHECKED_IN') {
        const entryAt = new Date(s.getTime() + between(-20, 25) * MINUTE);
        t.status = 'USED';
        t.usedAt = entryAt;
        const session: Record<string, unknown> = { bookingId: id, entryAt, status: 'ACTIVE', checkedInById: staffId, overstayMinutes: 0, extraCharge: '0.00' };
        if (status === 'COMPLETED') {
          const exitAt = new Date(
            Math.max(entryAt.getTime() + 15 * MINUTE, e.getTime() + (chance(0.15) ? between(20, 150) : between(-45, 10)) * MINUTE),
          );
          const o = calculateOverstay({ endAt: e, exitAt, hourlyRate: space.hourlyRate, rules });
          Object.assign(session, { exitAt, status: 'COMPLETED', checkedOutById: staffId, overstayMinutes: Math.max(0, o.overstayMinutes), extraCharge: o.charge });
          if (toCents(o.charge) > 0) {
            row.overstayAmount = o.charge;
            pay(id, vehicle.userId, 'OVERSTAY', o.charge, 'SUCCEEDED', exitAt);
          }
        }
        sessionsRows.push(session);
      }
    }
    bookings.push(row);
    if (!['CANCELLED', 'EXPIRED'].includes(status)) {
      intervals.set(space.id, [...(intervals.get(space.id) ?? []), [s.getTime(), e.getTime()]]);
      vehicleIntervals.set(vehicle.id, [...(vehicleIntervals.get(vehicle.id) ?? []), [s.getTime(), e.getTime()]]);
    }
    return true;
  }

  const roundTo15 = (t: number) => new Date(Math.round(t / (15 * MINUTE)) * 15 * MINUTE);
  const dayString = (offsetDays: number) => localParts(new Date(now.getTime() + offsetDays * 24 * HOUR)).date;

  // Curated bookings for the demo customer so their dashboard tells a clear story.
  const lotSpace = (lotIdx: number, codeStr: string) => spaces.find((s) => s.lotId === lotIdx + 1 && s.code === codeStr)!;
  const at = (dayOffset: number, hhmm: string) => zonedDateTime(dayString(dayOffset), hhmm);
  addBooking(lotSpace(0, 'A-05'), ayeshaCar, at(1, '09:00'), at(1, '13:30'), 'CONFIRMED');
  addBooking(lotSpace(0, 'R-04'), ayeshaCar, at(5, '18:00'), at(5, '21:00'), 'CONFIRMED');
  addBooking(lotSpace(0, 'B-07'), ayeshaCar, at(12, '06:00'), at(16, '06:00'), 'CONFIRMED');
  addBooking(lotSpace(0, 'G-06'), ayeshaCar, at(-3, '10:00'), at(-3, '12:00'), 'COMPLETED');
  addBooking(lotSpace(0, 'A-11'), ayeshaCar, at(-9, '08:30'), at(-9, '17:30'), 'COMPLETED');
  addBooking(lotSpace(0, 'R-09'), ayeshaCar, at(-16, '09:00'), at(-16, '18:00'), 'COMPLETED');
  addBooking(lotSpace(0, 'B-02'), ayeshaCar, at(-6, '11:00'), at(-6, '14:00'), 'CANCELLED');

  // Background demand across every active lot: past 5 days to 5 days ahead.
  const customerVehicles = vehicles.filter((v) => v.userId > 3);
  const historyStart = now.getTime() - 5 * 24 * HOUR;
  const horizon = now.getTime() + 5 * 24 * HOUR;
  for (const space of spaces) {
    const lot = lotMeta.find((l) => l.id === space.lotId)!.seed;
    if (lot.status === 'INACTIVE' && chance(0.6)) continue;
    const fits = customerVehicles.filter((v) => COMPAT[space.spaceType].includes(v.vehicleType));
    if (!fits.length) continue;
    let t = historyStart + between(0, 24) * HOUR;
    while (t < horizon) {
      // Demand rises toward the present and is lower further in the future (fewer advance bookings).
      const futureFactor = t > now.getTime() ? 3 : 1;
      t += between(2, 20) * HOUR * futureFactor;
      const hours = between(lot.stay[0], lot.stay[1]);
      let s = roundTo15(t);
      let e = new Date(s.getTime() + hours * HOUR + pick([0, 0, 15, 30, 45]) * MINUTE);
      if (lot.hours) {
        const d = localParts(s).date;
        const open = zonedDateTime(d, lot.hours[0]).getTime();
        const close = zonedDateTime(d, lot.hours[1]).getTime();
        if (s.getTime() < open) s = new Date(open + between(0, 8) * 30 * MINUTE);
        if (s.getTime() >= close - HOUR) continue;
        e = new Date(Math.min(e.getTime(), close));
        if (e.getTime() - s.getTime() < HOUR) continue;
      }
      if (space.status === 'OUT_OF_SERVICE' && e.getTime() > now.getTime() - 3 * 24 * HOUR) continue;
      if (lot.status === 'INACTIVE' && e.getTime() > now.getTime() - 14 * 24 * HOUR) continue;
      addBooking(space, pick(fits), s, e);
      t = e.getTime();
    }
  }

  const chunk = async <T>(rows: T[], fn: (part: T[]) => Promise<unknown>) => {
    for (let i = 0; i < rows.length; i += 1000) await fn(rows.slice(i, i + 1000));
  };
  console.log(`Writing ${bookings.length} bookings, ${payments.length} payments, ${tickets.length} tickets, ${sessionsRows.length} sessions…`);
  await chunk(bookings, (part) => prisma.booking.createMany({ data: part }));
  await chunk(tickets, (part) => prisma.ticket.createMany({ data: part as never }));
  await chunk(payments, (part) => prisma.payment.createMany({ data: part as never }));
  await chunk(sessionsRows, (part) => prisma.parkingSession.createMany({ data: part as never }));

  await prisma.auditLog.create({
    data: {
      actorRole: 'SYSTEM',
      action: 'system.seed',
      entityType: 'system',
      metadata: { note: 'Development demo data loaded. All seeded rows are flagged is_demo.', bookings: bookings.length },
    },
  });

  // Rows above were inserted with explicit ids; move each id sequence past the highest id.
  await prisma.$executeRawUnsafe(`DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_name, c.column_name, pg_get_serial_sequence(format('%I.%I', c.table_schema, c.table_name), c.column_name) AS seq
    FROM information_schema.columns c
    WHERE c.table_schema = current_schema() AND c.column_default LIKE 'nextval(%'
  LOOP
    EXECUTE format('SELECT setval(%L, COALESCE((SELECT MAX(%I) FROM %I), 0) + 1, false)', r.seq, r.column_name, r.table_name);
  END LOOP;
END $$;`);

  console.log('\nSeed complete. Demo sign-in accounts (development only):');
  for (const [role, a] of Object.entries(DEMO_ACCOUNTS)) console.log(`  ${role.padEnd(9)} ${a.email.padEnd(26)} ${a.password}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
