import type { BookingStatus, ParkingType, SpaceType, VehicleType } from '@/api/types';

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'CAR', label: 'Car' },
  { value: 'EV', label: 'Electric vehicle' },
  { value: 'MOTORCYCLE', label: 'Motorcycle' },
  { value: 'VAN', label: 'Van or minibus' },
];
export const vehicleLabel = (v: VehicleType) => VEHICLE_TYPES.find((x) => x.value === v)?.label ?? v;

export const PARKING_TYPES: Record<ParkingType, string> = {
  SURFACE: 'Open-air lot',
  MULTI_STOREY: 'Multi-storey',
  UNDERGROUND: 'Underground',
  COVERED: 'Covered garage',
};

export const SPACE_TYPES: Record<SpaceType, { label: string; short: string }> = {
  STANDARD: { label: 'Standard', short: 'STD' },
  COMPACT: { label: 'Compact', short: 'CMP' },
  ACCESSIBLE: { label: 'Accessible', short: 'ACC' },
  EV_CHARGING: { label: 'EV charging', short: 'EV' },
  LARGE: { label: 'Large vehicle', short: 'LRG' },
  MOTORCYCLE: { label: 'Motorcycle', short: 'MC' },
};

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'brand' },
  CHECKED_IN: { label: 'Parked', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  SUCCEEDED: { label: 'Succeeded', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  PENDING: { label: 'Pending', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  UNPAID: { label: 'Unpaid', tone: 'warning' },
};

export const PAYMENT_KIND: Record<string, string> = { BOOKING: 'Booking', OVERSTAY: 'Overstay', REFUND: 'Refund' };
export const PAYMENT_METHOD: Record<string, string> = { CARD: 'Card', WALLET: 'Mobile wallet', CASH: 'Cash' };

export const TICKET_STATUS: Record<string, { label: string; tone: Tone }> = {
  VALID: { label: 'Valid', tone: 'success' },
  USED: { label: 'Used', tone: 'neutral' },
  REVOKED: { label: 'Revoked', tone: 'danger' },
};

/** Mirrors the server's compatibility table for display; the server re-checks on booking. */
export const SPACE_COMPAT: Record<SpaceType, VehicleType[]> = {
  STANDARD: ['CAR', 'EV'],
  COMPACT: ['CAR', 'EV'],
  ACCESSIBLE: ['CAR', 'EV', 'VAN'],
  EV_CHARGING: ['EV'],
  LARGE: ['CAR', 'EV', 'VAN'],
  MOTORCYCLE: ['MOTORCYCLE'],
};
