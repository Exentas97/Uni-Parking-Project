import type { VehicleType } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { conflict, notFound } from '../../lib/errors.js';

export interface VehicleInput {
  registration: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  color: string;
  isDefault?: boolean;
}

/** Uppercase, single-spaced plate — the canonical form used for uniqueness. */
export const normalizeRegistration = (value: string) => value.trim().toUpperCase().replace(/\s+/g, ' ');

export const vehicleSelect = {
  id: true,
  registration: true,
  vehicleType: true,
  make: true,
  model: true,
  color: true,
  isDefault: true,
  createdAt: true,
} as const;

export function listVehicles(userId: number) {
  return prisma.vehicle.findMany({
    where: { userId, archivedAt: null },
    select: vehicleSelect,
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });
}

/** Loads a vehicle only if it belongs to the user — the ownership check for every mutation. */
async function ownedVehicle(userId: number, id: number) {
  const v = await prisma.vehicle.findFirst({ where: { id, userId, archivedAt: null } });
  if (!v) throw notFound('Vehicle');
  return v;
}

async function assertPlateFree(registration: string, exceptId?: number) {
  const taken = await prisma.vehicle.findUnique({ where: { activeRegistration: registration }, select: { id: true } });
  if (taken && taken.id !== exceptId) {
    throw conflict('This registration number is already registered to an account.', 'CONFLICT', {
      fields: { registration: 'Already registered.' },
    });
  }
}

export async function createVehicle(userId: number, input: VehicleInput) {
  const registration = normalizeRegistration(input.registration);
  await assertPlateFree(registration);
  const count = await prisma.vehicle.count({ where: { userId, archivedAt: null } });
  const isDefault = input.isDefault || count === 0;
  return prisma.$transaction(async (tx) => {
    if (isDefault) await tx.vehicle.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.vehicle.create({
      data: {
        userId,
        registration,
        activeRegistration: registration,
        vehicleType: input.vehicleType,
        make: input.make,
        model: input.model,
        color: input.color,
        isDefault,
      },
      select: vehicleSelect,
    });
  });
}

export async function updateVehicle(userId: number, id: number, input: Partial<VehicleInput>) {
  const existing = await ownedVehicle(userId, id);
  const registration = input.registration ? normalizeRegistration(input.registration) : existing.registration;
  if (registration !== existing.registration) await assertPlateFree(registration, id);

  if (input.vehicleType && input.vehicleType !== existing.vehicleType) {
    const upcoming = await prisma.booking.count({
      where: { vehicleId: id, status: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] } },
    });
    if (upcoming) throw conflict('This vehicle has upcoming bookings, so its type cannot be changed.');
  }

  return prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.vehicle.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.vehicle.update({
      where: { id },
      data: {
        registration,
        activeRegistration: registration,
        vehicleType: input.vehicleType,
        make: input.make,
        model: input.model,
        color: input.color,
        isDefault: input.isDefault ?? undefined,
      },
      select: vehicleSelect,
    });
  });
}

/**
 * Removes a vehicle when safe:
 *  - blocked while it has pending, confirmed or in-progress bookings;
 *  - archived (kept for history) if it has past bookings;
 *  - deleted outright otherwise.
 */
export async function removeVehicle(userId: number, id: number) {
  const v = await ownedVehicle(userId, id);
  const [active, any] = await Promise.all([
    prisma.booking.count({ where: { vehicleId: id, status: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] } } }),
    prisma.booking.count({ where: { vehicleId: id } }),
  ]);
  if (active) throw conflict('This vehicle is attached to an upcoming or active booking. Cancel or complete it first.');

  await prisma.$transaction(async (tx) => {
    if (any) await tx.vehicle.update({ where: { id }, data: { archivedAt: new Date(), activeRegistration: null, isDefault: false } });
    else await tx.vehicle.delete({ where: { id } });
    if (v.isDefault) {
      const next = await tx.vehicle.findFirst({ where: { userId, archivedAt: null, id: { not: id } }, orderBy: { createdAt: 'asc' } });
      if (next) await tx.vehicle.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
  return { archived: any > 0 };
}
