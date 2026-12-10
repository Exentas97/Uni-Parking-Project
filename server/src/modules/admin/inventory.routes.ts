import { Router } from 'express';
import { money } from '../../lib/money.js';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { requireAdmin } from '../../middleware/auth.js';
import { idParam, parseBody, parseParams, parseQuery } from '../../middleware/validate.js';
import { paginationQuery, pageMeta } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { AppError, conflict, notFound } from '../../lib/errors.js';
import { audit } from '../../services/audit.js';
import { isCompatible } from '../../services/availability.js';
import { bookingInclude, serializeBooking } from '../bookings/bookings.service.js';

export const inventoryRouter = Router();
inventoryRouter.use(requireAdmin);

const ACTIVE_BOOKING = ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour).');
const amountInput = z.coerce.number().positive('Must be greater than 0.').max(999, 'Must be under 1,000.').multipleOf(0.01, 'Use at most 2 decimals.');

const lotSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a name.').max(120),
    address: z.string().trim().min(4, 'Enter the street address.').max(255),
    area: z.string().trim().min(2, 'Enter the area or district.').max(80),
    description: z.string().trim().min(10, 'Add a short description (10+ characters).').max(2000),
    parkingType: z.enum(['SURFACE', 'MULTI_STOREY', 'UNDERGROUND', 'COVERED']),
    is24Hours: z.boolean(),
    opensAt: time.nullable().optional(),
    closesAt: time.nullable().optional(),
    maxStayHours: z.coerce.number().int().min(1).max(720),
    heightLimitCm: z.coerce.number().int().min(150).max(500).nullable().optional(),
    rules: z.string().trim().max(2000).nullable().optional(),
    imageUrl: z.url('Enter a valid https URL.').startsWith('https://', 'Use an https URL.').max(500).nullable().optional().or(z.literal('').transform(() => null)),
    latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
    longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
    facilities: z.array(z.string().max(40)).max(20).default([]),
  })
  .refine((v) => v.is24Hours || (v.opensAt && v.closesAt && v.opensAt < v.closesAt), {
    message: 'Set opening and closing times (closing after opening), or mark the lot as open 24 hours.',
    path: ['opensAt'],
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), { message: 'Provide both latitude and longitude, or neither.', path: ['latitude'] });

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);

async function uniqueSlug(name: string, exceptId?: number) {
  const base = slugify(name) || 'parking';
  for (let i = 0; ; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    const hit = await prisma.parkingLot.findUnique({ where: { slug }, select: { id: true } });
    if (!hit || hit.id === exceptId) return slug;
  }
}

async function facilityConnections(codes: string[]) {
  const rows = await prisma.facility.findMany({ where: { code: { in: codes } }, select: { id: true } });
  return rows.map((f) => ({ facilityId: f.id }));
}

// ───────── Parking lots ─────────

inventoryRouter.get('/parking-lots', async (req, res) => {
  const q = parseQuery(req, z.object({ q: z.string().trim().max(80).optional(), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional() }));
  const lots = await prisma.parkingLot.findMany({
    where: {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { area: { contains: q.q, mode: 'insensitive' } }, { address: { contains: q.q, mode: 'insensitive' } }] } : {}),
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
    include: {
      facilities: { select: { facility: { select: { code: true, name: true } } } },
      _count: { select: { spaces: { where: { status: { not: 'ARCHIVED' } } } } },
    },
  });
  const upcoming = await prisma.booking.groupBy({
    by: ['lotId'],
    where: { status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } },
    _count: { _all: true },
  });
  res.json({
    items: lots.map(({ _count, facilities, ...l }) => ({
      ...l,
      facilities: facilities.map((f) => f.facility),
      spaceCount: _count.spaces,
      upcomingBookings: upcoming.find((u) => u.lotId === l.id)?._count._all ?? 0,
    })),
  });
});

inventoryRouter.get('/parking-lots/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const lot = await prisma.parkingLot.findUnique({
    where: { id },
    include: { facilities: { select: { facility: { select: { code: true, name: true } } } } },
  });
  if (!lot) throw notFound('Parking lot');
  const [spaceStats, upcoming] = await Promise.all([
    prisma.parkingSpace.groupBy({ by: ['status'], where: { lotId: id }, _count: { _all: true } }),
    prisma.booking.count({ where: { lotId: id, status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } } }),
  ]);
  res.json({
    lot: { ...lot, facilities: lot.facilities.map((f) => f.facility) },
    spaceStats: Object.fromEntries(spaceStats.map((s) => [s.status, s._count._all])),
    upcomingBookings: upcoming,
  });
});

inventoryRouter.post('/parking-lots', async (req, res) => {
  const body = parseBody(req, lotSchema);
  const { facilities, ...data } = body;
  const lot = await prisma.parkingLot.create({
    data: {
      ...data,
      opensAt: data.is24Hours ? null : data.opensAt,
      closesAt: data.is24Hours ? null : data.closesAt,
      slug: await uniqueSlug(data.name),
      facilities: { create: await facilityConnections(facilities) },
    },
  });
  await audit(req, { action: 'parking_lot.create', entityType: 'parking_lot', entityId: lot.id, metadata: { name: lot.name } });
  res.status(201).json({ lot });
});

inventoryRouter.patch('/parking-lots/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const existing = await prisma.parkingLot.findUnique({ where: { id } });
  if (!existing) throw notFound('Parking lot');
  const body = parseBody(req, lotSchema);
  const { facilities, ...data } = body;

  if (data.status === 'ARCHIVED' && existing.status !== 'ARCHIVED') {
    const upcoming = await prisma.booking.count({ where: { lotId: id, status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } } });
    if (upcoming) {
      throw conflict(`This lot has ${upcoming} upcoming or active booking(s). Deactivate it to stop new bookings, and archive it once they finish.`);
    }
  }

  const lot = await prisma.$transaction(async (tx) => {
    await tx.lotFacility.deleteMany({ where: { lotId: id } });
    return tx.parkingLot.update({
      where: { id },
      data: {
        ...data,
        opensAt: data.is24Hours ? null : data.opensAt,
        closesAt: data.is24Hours ? null : data.closesAt,
        slug: data.name !== existing.name ? await uniqueSlug(data.name, id) : undefined,
        facilities: { create: await facilityConnections(facilities) },
      },
    });
  });
  const changed = Object.keys(data).filter((k) => String((existing as Record<string, unknown>)[k] ?? '') !== String((data as Record<string, unknown>)[k] ?? ''));
  await audit(req, {
    action: existing.status !== lot.status ? `parking_lot.status_${lot.status.toLowerCase()}` : 'parking_lot.update',
    entityType: 'parking_lot',
    entityId: id,
    metadata: { changed },
  });
  res.json({ lot });
});

inventoryRouter.get('/facilities', async (_req, res) => {
  res.json({ items: await prisma.facility.findMany({ orderBy: { name: 'asc' } }) });
});

// ───────── Zones ─────────

const zoneSchema = z.object({
  code: z.string().trim().min(1).max(8).regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers.'),
  name: z.string().trim().min(2, 'Enter a zone name.').max(60),
  level: z.coerce.number().int().min(-5).max(30),
  kind: z.enum(['GENERAL', 'EXPRESS', 'EV', 'MOTORCYCLE', 'LARGE', 'ROOFTOP']),
  description: z.string().trim().max(255).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  status: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
});

async function facilityLotId(lotId?: number) {
  const lot = lotId ? await prisma.parkingLot.findUnique({ where: { id: lotId } }) : await prisma.parkingLot.findFirst({ where: { status: { not: 'ARCHIVED' } }, orderBy: { id: 'asc' } });
  if (!lot) throw notFound('Parking facility');
  return lot.id;
}

inventoryRouter.get('/zones', async (req, res) => {
  const q = parseQuery(req, z.object({ lotId: z.coerce.number().int().positive().optional() }));
  const lotId = await facilityLotId(q.lotId);
  const [zones, counts, upcoming] = await Promise.all([
    prisma.parkingZone.findMany({ where: { lotId }, orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }] }),
    prisma.parkingSpace.groupBy({ by: ['zone', 'status'], where: { lotId }, _count: { _all: true } }),
    prisma.$queryRaw<{ zone: string; n: bigint }[]>`
      SELECT s.zone, COUNT(*) AS n FROM bookings b JOIN parking_spaces s ON s.id = b.space_id
      WHERE s.lot_id = ${lotId} AND b.status IN ('PENDING_PAYMENT','CONFIRMED','CHECKED_IN') AND b.end_at >= ${new Date()}
      GROUP BY s.zone`,
  ]);
  res.json({
    lotId,
    items: zones.map((zn) => ({
      ...zn,
      spaces: Object.fromEntries(counts.filter((c) => c.zone === zn.code).map((c) => [c.status, c._count._all])),
      upcomingBookings: Number(upcoming.find((u) => u.zone === zn.code)?.n ?? 0),
    })),
  });
});

inventoryRouter.post('/zones', async (req, res) => {
  const body = parseBody(req, zoneSchema.extend({ lotId: z.number().int().positive().optional() }));
  const lotId = await facilityLotId(body.lotId);
  const code = body.code.toUpperCase();
  if (await prisma.parkingZone.findUnique({ where: { lotId_code: { lotId, code } } })) {
    throw conflict(`Zone ${code} already exists.`, 'CONFLICT', { fields: { code: 'Already in use.' } });
  }
  const { lotId: _l, ...data } = body;
  const zone = await prisma.parkingZone.create({ data: { ...data, code, lotId, description: data.description || null } });
  await audit(req, { action: 'parking_zone.create', entityType: 'parking_zone', entityId: zone.id, metadata: { code, name: zone.name } });
  res.status(201).json({ zone });
});

inventoryRouter.patch('/zones/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const existing = await prisma.parkingZone.findUnique({ where: { id } });
  if (!existing) throw notFound('Zone');
  const body = parseBody(req, zoneSchema.omit({ code: true }).partial());
  if (body.status === 'CLOSED' && existing.status === 'OPEN') {
    const upcoming = await prisma.booking.count({
      where: { space: { lotId: existing.lotId, zone: existing.code }, status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } },
    });
    if (upcoming) throw conflict(`${existing.name} has ${upcoming} upcoming or active booking(s). Cancel or move them before closing the zone.`);
  }
  const zone = await prisma.parkingZone.update({ where: { id }, data: { ...body, description: body.description === '' ? null : body.description } });
  await audit(req, {
    action: body.status && body.status !== existing.status ? `parking_zone.${body.status.toLowerCase()}` : 'parking_zone.update',
    entityType: 'parking_zone',
    entityId: id,
    metadata: { code: zone.code, from: { name: existing.name, status: existing.status }, to: { name: zone.name, status: zone.status } },
  });
  res.json({ zone });
});

/** Spaces must belong to an existing zone (enforced by a composite foreign key). */
async function assertZone(lotId: number, zone: string) {
  const z = await prisma.parkingZone.findUnique({ where: { lotId_code: { lotId, code: zone } } });
  if (!z) throw new AppError(400, 'VALIDATION_ERROR', `Zone ${zone} doesn't exist. Create it first.`, { fields: { zone: 'Unknown zone.' } });
}

// ───────── Parking spaces ─────────

const spaceType = z.enum(['STANDARD', 'COMPACT', 'ACCESSIBLE', 'EV_CHARGING', 'LARGE', 'MOTORCYCLE']);
const spaceSchema = z.object({
  lotId: z.number().int().positive(),
  code: z.string().trim().min(1).max(12).regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers and hyphens.'),
  zone: z.string().trim().min(1).max(8).regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers.'),
  position: z.coerce.number().int().min(1).max(999),
  spaceType,
  hourlyRate: amountInput,
  status: z.enum(['ACTIVE', 'OUT_OF_SERVICE', 'ARCHIVED']).default('ACTIVE'),
  notes: z.string().trim().max(255).nullable().optional(),
});

inventoryRouter.get('/parking-spaces', async (req, res) => {
  const q = parseQuery(
    req,
    paginationQuery.extend({
      lotId: z.coerce.number().int().positive().optional(),
      status: z.enum(['ACTIVE', 'OUT_OF_SERVICE', 'ARCHIVED']).optional(),
      spaceType: spaceType.optional(),
      zone: z.string().trim().max(8).optional(),
      q: z.string().trim().max(20).optional(),
      pageSize: z.coerce.number().int().min(1).max(200).default(50),
    }),
  );
  const where: Prisma.ParkingSpaceWhereInput = {
    ...(q.lotId ? { lotId: q.lotId } : {}),
    ...(q.status ? { status: q.status } : { status: { not: 'ARCHIVED' } }),
    ...(q.spaceType ? { spaceType: q.spaceType } : {}),
    ...(q.zone ? { zone: q.zone.toUpperCase() } : {}),
    ...(q.q ? { code: { contains: q.q, mode: 'insensitive' } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.parkingSpace.findMany({
      where,
      include: { lot: { select: { id: true, name: true } } },
      orderBy: [{ lotId: 'asc' }, { zone: 'asc' }, { position: 'asc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.parkingSpace.count({ where }),
  ]);
  const upcoming = await prisma.booking.groupBy({
    by: ['spaceId'],
    where: { spaceId: { in: items.map((s) => s.id) }, status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } },
    _count: { _all: true },
  });
  res.json({
    items: items.map((s) => ({ ...s, hourlyRate: money(s.hourlyRate), upcomingBookings: upcoming.find((u) => u.spaceId === s.id)?._count._all ?? 0 })),
    meta: pageMeta(q.page, q.pageSize, total),
  });
});

async function assertCodeFree(lotId: number, code: string, exceptId?: number) {
  const hit = await prisma.parkingSpace.findUnique({ where: { lotId_code: { lotId, code } }, select: { id: true } });
  if (hit && hit.id !== exceptId) throw conflict(`Space ${code} already exists in this lot.`, 'CONFLICT', { fields: { code: 'Already in use.' } });
}

inventoryRouter.post('/parking-spaces', async (req, res) => {
  const body = parseBody(req, spaceSchema);
  const lot = await prisma.parkingLot.findUnique({ where: { id: body.lotId } });
  if (!lot) throw notFound('Parking lot');
  const code = body.code.toUpperCase();
  await assertZone(body.lotId, body.zone.toUpperCase());
  await assertCodeFree(body.lotId, code);
  const space = await prisma.parkingSpace.create({ data: { ...body, code, zone: body.zone.toUpperCase(), hourlyRate: body.hourlyRate.toFixed(2) } });
  await audit(req, { action: 'parking_space.create', entityType: 'parking_space', entityId: space.id, metadata: { lot: lot.name, code } });
  res.status(201).json({ space: { ...space, hourlyRate: money(space.hourlyRate) } });
});

inventoryRouter.post('/parking-spaces/bulk', async (req, res) => {
  const body = parseBody(
    req,
    z.object({
      lotId: z.number().int().positive(),
      zone: z.string().trim().min(1).max(4).regex(/^[A-Za-z0-9]+$/),
      count: z.coerce.number().int().min(1).max(60),
      spaceType,
      hourlyRate: amountInput,
    }),
  );
  const lot = await prisma.parkingLot.findUnique({ where: { id: body.lotId } });
  if (!lot) throw notFound('Parking lot');
  const zone = body.zone.toUpperCase();
  await assertZone(lot.id, zone);
  const last = await prisma.parkingSpace.findFirst({ where: { lotId: lot.id, zone }, orderBy: { position: 'desc' } });
  const startAt = (last?.position ?? 0) + 1;
  const data = Array.from({ length: body.count }, (_, i) => ({
    lotId: lot.id,
    zone,
    position: startAt + i,
    code: `${zone}-${String(startAt + i).padStart(2, '0')}`,
    spaceType: body.spaceType,
    hourlyRate: body.hourlyRate.toFixed(2),
  }));
  const clash = await prisma.parkingSpace.findMany({ where: { lotId: lot.id, code: { in: data.map((d) => d.code) } }, select: { code: true } });
  if (clash.length) throw conflict(`These codes already exist: ${clash.map((c) => c.code).join(', ')}`);
  const result = await prisma.parkingSpace.createMany({ data });
  await audit(req, { action: 'parking_space.bulk_create', entityType: 'parking_lot', entityId: lot.id, metadata: { zone, count: result.count } });
  res.status(201).json({ created: result.count, codes: data.map((d) => d.code) });
});

inventoryRouter.patch('/parking-spaces/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const existing = await prisma.parkingSpace.findUnique({ where: { id } });
  if (!existing) throw notFound('Parking space');
  const body = parseBody(req, spaceSchema.omit({ lotId: true }).partial());

  const upcoming = await prisma.booking.findMany({
    where: { spaceId: id, status: { in: [...ACTIVE_BOOKING] }, endAt: { gte: new Date() } },
    select: { reference: true, vehicle: { select: { vehicleType: true } } },
  });

  // Guard rails: never strand customers who already hold a reservation for this space.
  if (body.status && body.status !== 'ACTIVE' && existing.status === 'ACTIVE' && upcoming.length) {
    throw conflict(
      `Space ${existing.code} has ${upcoming.length} upcoming booking(s) (${upcoming.slice(0, 3).map((u) => u.reference).join(', ')}${upcoming.length > 3 ? '…' : ''}). Cancel or move them before taking it out of service.`,
      'CONFLICT',
      { bookings: upcoming.map((u) => u.reference) },
    );
  }
  if (body.spaceType && body.spaceType !== existing.spaceType) {
    const broken = upcoming.filter((u) => !isCompatible(body.spaceType!, u.vehicle.vehicleType));
    if (broken.length) {
      throw conflict(`Changing the type would make ${broken.length} upcoming booking(s) incompatible with their vehicle.`, 'CONFLICT', {
        bookings: broken.map((u) => u.reference),
      });
    }
  }
  const code = body.code?.toUpperCase();
  if (code && code !== existing.code) await assertCodeFree(existing.lotId, code, id);
  if (body.zone && body.zone.toUpperCase() !== existing.zone) await assertZone(existing.lotId, body.zone.toUpperCase());

  const space = await prisma.parkingSpace.update({
    where: { id },
    data: {
      ...body,
      code,
      zone: body.zone?.toUpperCase(),
      hourlyRate: body.hourlyRate != null ? body.hourlyRate.toFixed(2) : undefined,
    },
  });
  const action =
    body.status && body.status !== existing.status
      ? `parking_space.status_${body.status.toLowerCase()}`
      : body.hourlyRate != null && body.hourlyRate.toFixed(2) !== existing.hourlyRate.toFixed(2)
        ? 'parking_space.rate_change'
        : 'parking_space.update';
  await audit(req, {
    action,
    entityType: 'parking_space',
    entityId: id,
    metadata: { code: space.code, from: { rate: money(existing.hourlyRate), status: existing.status }, to: { rate: money(space.hourlyRate), status: space.status } },
  });
  res.json({ space: { ...space, hourlyRate: money(space.hourlyRate) } });
});

inventoryRouter.get('/parking-spaces/:id/bookings', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const space = await prisma.parkingSpace.findUnique({ where: { id }, include: { lot: { select: { name: true } } } });
  if (!space) throw notFound('Parking space');
  const items = await prisma.booking.findMany({ where: { spaceId: id }, include: bookingInclude, orderBy: { startAt: 'desc' }, take: 50 });
  res.json({
    space: { ...space, hourlyRate: money(space.hourlyRate) },
    items: items.map((b) => serializeBooking(b, { includeCustomer: true })),
  });
});

// ───────── Pricing rules ─────────

const ruleSchema = z.object({
  lotId: z.number().int().positive().nullable(),
  name: z.string().trim().min(2).max(120),
  ruleType: z.enum(['DAILY_CAP', 'LONG_STAY_DISCOUNT', 'SERVICE_FEE', 'OVERSTAY_MULTIPLIER']),
  value: z.coerce.number().min(0).max(10000),
  minHours: z.coerce.number().int().min(1).max(720).nullable().optional(),
  isActive: z.boolean().default(true),
});

const validateRule = (r: z.infer<typeof ruleSchema>) => {
  if (r.ruleType === 'LONG_STAY_DISCOUNT' && (r.value > 90 || !r.minHours)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Long-stay discounts need a percentage up to 90 and a minimum number of hours.', { fields: { value: 'Up to 90%.' } });
  }
  if (r.ruleType === 'OVERSTAY_MULTIPLIER' && (r.value < 1 || r.value > 5)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The overstay multiplier must be between 1 and 5.', { fields: { value: 'Between 1 and 5.' } });
  }
};

inventoryRouter.get('/pricing-rules', async (_req, res) => {
  const items = await prisma.pricingRule.findMany({ include: { lot: { select: { name: true } } }, orderBy: [{ lotId: 'asc' }, { ruleType: 'asc' }] });
  res.json({ items: items.map((r) => ({ ...r, value: money(r.value) })) });
});

inventoryRouter.post('/pricing-rules', async (req, res) => {
  const body = parseBody(req, ruleSchema);
  validateRule(body);
  const rule = await prisma.pricingRule.create({ data: { ...body, value: body.value.toFixed(2), minHours: body.minHours ?? null } });
  await audit(req, { action: 'pricing_rule.create', entityType: 'pricing_rule', entityId: rule.id, metadata: { name: rule.name } });
  res.status(201).json({ rule: { ...rule, value: money(rule.value) } });
});

inventoryRouter.patch('/pricing-rules/:id', async (req, res) => {
  const { id } = parseParams(req, idParam);
  const existing = await prisma.pricingRule.findUnique({ where: { id } });
  if (!existing) throw notFound('Pricing rule');
  const body = parseBody(req, ruleSchema);
  validateRule(body);
  const rule = await prisma.pricingRule.update({ where: { id }, data: { ...body, value: body.value.toFixed(2), minHours: body.minHours ?? null } });
  await audit(req, {
    action: 'pricing_rule.update',
    entityType: 'pricing_rule',
    entityId: id,
    metadata: { from: { value: money(existing.value), active: existing.isActive }, to: { value: money(rule.value), active: rule.isActive } },
  });
  res.json({ rule: { ...rule, value: money(rule.value) } });
});
