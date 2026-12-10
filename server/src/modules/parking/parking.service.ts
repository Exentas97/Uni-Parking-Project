import type { ParkingType, SpaceType, VehicleType } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import { toCents, fromCents, money } from '../../lib/money.js';
import { pageMeta } from '../../lib/pagination.js';
import { effectiveRules, loadRulesForLot, calculateQuote } from '../../services/pricing.js';
import { findBlockedSpaces, isCompatible, SPACE_COMPATIBILITY, validateInterval } from '../../services/availability.js';

export const lotCardSelect = {
  id: true,
  slug: true,
  name: true,
  address: true,
  area: true,
  description: true,
  parkingType: true,
  is24Hours: true,
  opensAt: true,
  closesAt: true,
  latitude: true,
  longitude: true,
  imageUrl: true,
  status: true,
  facilities: { select: { facility: { select: { code: true, name: true } } } },
  spaces: { where: { status: 'ACTIVE' }, select: { id: true, spaceType: true, hourlyRate: true } },
} satisfies Prisma.ParkingLotSelect;

type LotRow = Prisma.ParkingLotGetPayload<{ select: typeof lotCardSelect }>;

export interface SearchParams {
  q?: string;
  area?: string;
  vehicleType?: VehicleType;
  facilities?: string[];
  parkingTypes?: ParkingType[];
  minPrice?: number;
  maxPrice?: number;
  startAt?: Date;
  endAt?: Date;
  availableOnly?: boolean;
  sort: 'recommended' | 'price_asc' | 'price_desc' | 'name';
  page: number;
  pageSize: number;
}

const vehicleTypesFor = (spaceTypes: SpaceType[]) =>
  [...new Set(spaceTypes.flatMap((t) => SPACE_COMPATIBILITY[t]))].sort() as VehicleType[];

function toCard(lot: LotRow, compatibleSpaces: LotRow['spaces'], available: number | null) {
  const rates = compatibleSpaces.map((s) => toCents(s.hourlyRate));
  return {
    id: lot.id,
    slug: lot.slug,
    name: lot.name,
    address: lot.address,
    area: lot.area,
    description: lot.description,
    parkingType: lot.parkingType,
    is24Hours: lot.is24Hours,
    opensAt: lot.opensAt,
    closesAt: lot.closesAt,
    imageUrl: lot.imageUrl,
    latitude: lot.latitude == null ? null : Number(lot.latitude),
    longitude: lot.longitude == null ? null : Number(lot.longitude),
    facilities: lot.facilities.map((f) => f.facility),
    vehicleTypes: vehicleTypesFor(lot.spaces.map((s) => s.spaceType)),
    startingRate: rates.length ? fromCents(Math.min(...rates)) : null,
    totalSpaces: compatibleSpaces.length,
    /** Only present when the search includes a time interval. Never estimated. */
    availableSpaces: available,
  };
}

export async function searchLots(p: SearchParams) {
  const where: Prisma.ParkingLotWhereInput = {
    status: 'ACTIVE',
    ...(p.area ? { area: p.area } : {}),
    ...(p.parkingTypes?.length ? { parkingType: { in: p.parkingTypes } } : {}),
    ...(p.q
      ? { OR: [{ name: { contains: p.q, mode: 'insensitive' } }, { address: { contains: p.q, mode: 'insensitive' } }, { area: { contains: p.q, mode: 'insensitive' } }] }
      : {}),
    // Every requested facility must be present.
    ...(p.facilities?.length
      ? { AND: p.facilities.map((code) => ({ facilities: { some: { facility: { code } } } })) }
      : {}),
  };
  const lots = await prisma.parkingLot.findMany({ where, select: lotCardSelect, orderBy: { name: 'asc' } });

  const hasInterval = !!(p.startAt && p.endAt);
  if (hasInterval) validateInterval(p.startAt!, p.endAt!);

  const compatibleByLot = new Map<number, LotRow['spaces']>();
  for (const lot of lots) {
    compatibleByLot.set(lot.id, p.vehicleType ? lot.spaces.filter((s) => isCompatible(s.spaceType, p.vehicleType!)) : lot.spaces);
  }
  const blocked = hasInterval
    ? await findBlockedSpaces([...compatibleByLot.values()].flat().map((s) => s.id), p.startAt!, p.endAt!)
    : new Map();

  let cards = lots.map((lot) => {
    const spaces = compatibleByLot.get(lot.id)!;
    const available = hasInterval ? spaces.filter((s) => !blocked.has(s.id)).length : null;
    return toCard(lot, spaces, available);
  });

  cards = cards.filter((c) => {
    if (c.totalSpaces === 0) return false; // no space suits the vehicle type
    const rate = c.startingRate == null ? null : Number(c.startingRate);
    if (p.minPrice != null && (rate == null || rate < p.minPrice)) return false;
    if (p.maxPrice != null && (rate == null || rate > p.maxPrice)) return false;
    if (p.availableOnly && hasInterval && !c.availableSpaces) return false;
    return true;
  });

  const price = (c: (typeof cards)[number]) => Number(c.startingRate ?? Infinity);
  const sorters: Record<SearchParams['sort'], (a: (typeof cards)[number], b: (typeof cards)[number]) => number> = {
    // Recommended: locations with space for the interval first, then wider choice, then lower price.
    recommended: (a, b) =>
      Number((b.availableSpaces ?? 1) > 0) - Number((a.availableSpaces ?? 1) > 0) ||
      b.facilities.length - a.facilities.length ||
      price(a) - price(b),
    price_asc: (a, b) => price(a) - price(b) || a.name.localeCompare(b.name),
    price_desc: (a, b) => price(b) - price(a) || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  cards.sort(sorters[p.sort]);

  const total = cards.length;
  const items = cards.slice((p.page - 1) * p.pageSize, p.page * p.pageSize);
  return { items, meta: pageMeta(p.page, p.pageSize, total) };
}

export async function getFilters() {
  const [areas, facilities, rateRange] = await Promise.all([
    prisma.parkingLot.findMany({ where: { status: 'ACTIVE' }, distinct: ['area'], select: { area: true }, orderBy: { area: 'asc' } }),
    prisma.facility.findMany({ orderBy: { name: 'asc' }, select: { code: true, name: true } }),
    prisma.parkingSpace.aggregate({
      where: { status: 'ACTIVE', lot: { status: 'ACTIVE' } },
      _min: { hourlyRate: true },
      _max: { hourlyRate: true },
    }),
  ]);
  return {
    areas: areas.map((a) => a.area),
    facilities,
    parkingTypes: ['SURFACE', 'MULTI_STOREY', 'UNDERGROUND', 'COVERED'] as ParkingType[],
    vehicleTypes: ['CAR', 'EV', 'MOTORCYCLE', 'VAN'] as VehicleType[],
    priceRange: { min: money(rateRange._min.hourlyRate), max: money(rateRange._max.hourlyRate) },
  };
}

export async function getLot(slug: string, opts: { includeInactive?: boolean } = {}) {
  const lot = await prisma.parkingLot.findUnique({
    where: { slug },
    include: {
      facilities: { select: { facility: { select: { code: true, name: true } } } },
      spaces: { where: { status: { not: 'ARCHIVED' } }, select: { spaceType: true, hourlyRate: true, status: true } },
    },
  });
  if (!lot || (!opts.includeInactive && lot.status !== 'ACTIVE')) throw notFound('Parking location');

  const rules = effectiveRules(await loadRulesForLot(lot.id));
  const active = lot.spaces.filter((s) => s.status === 'ACTIVE');
  const byType = new Map<SpaceType, number[]>();
  for (const s of active) byType.set(s.spaceType, [...(byType.get(s.spaceType) ?? []), toCents(s.hourlyRate)]);

  return {
    id: lot.id,
    slug: lot.slug,
    name: lot.name,
    address: lot.address,
    area: lot.area,
    description: lot.description,
    parkingType: lot.parkingType,
    is24Hours: lot.is24Hours,
    opensAt: lot.opensAt,
    closesAt: lot.closesAt,
    maxStayHours: lot.maxStayHours,
    heightLimitCm: lot.heightLimitCm,
    rules: lot.rules,
    imageUrl: lot.imageUrl,
    status: lot.status,
    latitude: lot.latitude == null ? null : Number(lot.latitude),
    longitude: lot.longitude == null ? null : Number(lot.longitude),
    facilities: lot.facilities.map((f) => f.facility),
    vehicleTypes: vehicleTypesFor(active.map((s) => s.spaceType)),
    totalSpaces: active.length,
    outOfServiceSpaces: lot.spaces.filter((s) => s.status === 'OUT_OF_SERVICE').length,
    spaceTypes: [...byType.entries()].map(([spaceType, rates]) => ({
      spaceType,
      count: rates.length,
      minRate: fromCents(Math.min(...rates)),
      maxRate: fromCents(Math.max(...rates)),
      vehicleTypes: SPACE_COMPATIBILITY[spaceType],
    })),
    pricingRules: rules.map((r) => ({ name: r.name, ruleType: r.ruleType, value: money(r.value), minHours: r.minHours })),
  };
}

export const zoneSelect = { code: true, name: true, level: true, kind: true, description: true, status: true } as const;

export type SpaceState = 'AVAILABLE' | 'BOOKED' | 'HELD' | 'YOUR_HOLD' | 'OUT_OF_SERVICE';

export async function getAvailability(slug: string, startAt: Date, endAt: Date, vehicleType: VehicleType | undefined, userId?: number) {
  const lot = await prisma.parkingLot.findUnique({ where: { slug } });
  if (!lot || lot.status !== 'ACTIVE') throw notFound('Parking location');
  validateInterval(startAt, endAt, lot);

  const [zones, rawSpaces] = await Promise.all([
    prisma.parkingZone.findMany({ where: { lotId: lot.id }, orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }], select: zoneSelect }),
    prisma.parkingSpace.findMany({
      where: { lotId: lot.id, status: { not: 'ARCHIVED' } },
      orderBy: [{ zone: 'asc' }, { position: 'asc' }],
      select: { id: true, code: true, zone: true, position: true, spaceType: true, hourlyRate: true, status: true },
    }),
  ]);
  // Spaces in a closed zone are unbookable, exactly like out-of-service spaces.
  const zoneOrder = new Map(zones.map((z, i) => [z.code, i]));
  const closed = new Set(zones.filter((z) => z.status === 'CLOSED').map((z) => z.code));
  const spaces = rawSpaces
    .map((s) => (closed.has(s.zone) ? { ...s, status: 'OUT_OF_SERVICE' as const } : s))
    .sort((a, b) => (zoneOrder.get(a.zone) ?? 99) - (zoneOrder.get(b.zone) ?? 99) || a.position - b.position);
  const blocked = await findBlockedSpaces(
    spaces.filter((s) => s.status === 'ACTIVE').map((s) => s.id),
    startAt,
    endAt,
  );

  const items = spaces.map((s) => {
    let state: SpaceState = 'AVAILABLE';
    const block = blocked.get(s.id);
    if (s.status === 'OUT_OF_SERVICE') state = 'OUT_OF_SERVICE';
    else if (block?.reason === 'BOOKED') state = 'BOOKED';
    else if (block?.reason === 'HELD') state = block.holdUserId === userId ? 'YOUR_HOLD' : 'HELD';
    return {
      id: s.id,
      code: s.code,
      zone: s.zone,
      position: s.position,
      spaceType: s.spaceType,
      hourlyRate: money(s.hourlyRate),
      state,
      compatible: vehicleType ? isCompatible(s.spaceType, vehicleType) : true,
    };
  });

  const bookable = items.filter((s) => s.compatible && (s.state === 'AVAILABLE' || s.state === 'YOUR_HOLD'));
  return {
    lotId: lot.id,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    checkedAt: new Date().toISOString(),
    zones,
    spaces: items,
    counts: {
      total: items.length,
      available: bookable.length,
      unavailable: items.length - bookable.length,
    },
  };
}

export async function quoteForSpace(spaceId: number, startAt: Date, endAt: Date) {
  const space = await prisma.parkingSpace.findUnique({ where: { id: spaceId }, include: { lot: true } });
  if (!space || space.status === 'ARCHIVED' || space.lot.status !== 'ACTIVE') throw notFound('Parking space');
  validateInterval(startAt, endAt, space.lot);
  const quote = calculateQuote({ startAt, endAt, hourlyRate: space.hourlyRate, rules: await loadRulesForLot(space.lotId) });
  return { spaceId: space.id, spaceCode: space.code, startAt: startAt.toISOString(), endAt: endAt.toISOString(), ...quote };
}

/**
 * The facility this deployment operates (the single active lot), with every zone and,
 * when an interval is supplied, live per-zone availability for that vehicle type.
 */
export async function getFacility(opts: { startAt?: Date; endAt?: Date; vehicleType?: VehicleType }) {
  const lot = await prisma.parkingLot.findFirst({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' }, select: { slug: true, id: true, opensAt: true, closesAt: true, is24Hours: true, maxStayHours: true } });
  if (!lot) throw notFound('Parking facility');
  const hasInterval = !!(opts.startAt && opts.endAt);
  if (hasInterval) validateInterval(opts.startAt!, opts.endAt!, lot);

  const [details, zones, spaces] = await Promise.all([
    getLot(lot.slug),
    prisma.parkingZone.findMany({ where: { lotId: lot.id }, orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }], select: zoneSelect }),
    prisma.parkingSpace.findMany({ where: { lotId: lot.id, status: { not: 'ARCHIVED' } }, select: { id: true, zone: true, spaceType: true, hourlyRate: true, status: true } }),
  ]);
  const blocked = hasInterval ? await findBlockedSpaces(spaces.filter((s) => s.status === 'ACTIVE').map((s) => s.id), opts.startAt!, opts.endAt!) : new Map();

  return {
    facility: details,
    interval: hasInterval ? { startAt: opts.startAt!.toISOString(), endAt: opts.endAt!.toISOString() } : null,
    zones: zones.map((z) => {
      const inZone = spaces.filter((s) => s.zone === z.code);
      const open = z.status === 'OPEN';
      const usable = inZone.filter((s) => s.status === 'ACTIVE' && (!opts.vehicleType || isCompatible(s.spaceType, opts.vehicleType)));
      const rates = usable.map((s) => toCents(s.hourlyRate));
      return {
        ...z,
        totalSpaces: inZone.length,
        outOfService: inZone.filter((s) => s.status === 'OUT_OF_SERVICE').length,
        /** Spaces in this zone that suit the requested vehicle type. */
        suitableSpaces: open ? usable.length : 0,
        /** Only computed when an interval is supplied — never estimated. */
        availableSpaces: hasInterval ? (open ? usable.filter((s) => !blocked.has(s.id)).length : 0) : null,
        minRate: rates.length ? fromCents(Math.min(...rates)) : null,
        maxRate: rates.length ? fromCents(Math.max(...rates)) : null,
        spaceTypes: [...new Set(inZone.map((s) => s.spaceType))],
      };
    }),
  };
}
