import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Booking, BookingStatus, Facility, PageMeta, ParkingType, Payment, Role, SpaceType, Verification, VehicleType } from './types';

type Params = Record<string, string | number | boolean | undefined | null | string[]>;

/** Generic admin list query, keyed under ['admin', path, params]. */
export function useAdminQuery<T>(path: string, params?: Params, opts: { enabled?: boolean; refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: ['admin', path, params ?? {}],
    queryFn: () => api.get<T>(`/admin${path}`, params),
    placeholderData: keepPreviousData,
    ...opts,
  });
}

/** Admin mutation that refreshes every admin query (lists, overview, analytics) on success. */
export function useAdminMutation<TBody, TResult = unknown>(fn: (body: TBody) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['lots'] });
      qc.invalidateQueries({ queryKey: ['lot'] });
      qc.invalidateQueries({ queryKey: ['availability'] });
      qc.invalidateQueries({ queryKey: ['filters'] });
    },
  });
}

export interface Overview {
  period: { from: string; to: string };
  generatedAt: string;
  metrics: {
    totalSpaces: number;
    outOfServiceSpaces: number;
    availableNow: number;
    occupiedNow: number;
    activeBookings: number;
    activeSessions: number;
    revenue: { gross: string; refunds: string; net: string };
    bookings: number;
  };
  previous: { revenueNet: string; bookings: number } | null;
  lotsNow: { id: number; name: string; area: string; total: number; occupied: number }[];
}

export interface Analytics {
  period: { from: string; to: string };
  series: { date: string; revenue: string; bookings: number; occupancy: number }[];
  statusDistribution: { status: BookingStatus; count: number }[];
  lots: { id: number; name: string; spaces: number; bookings: number; revenue: string; occupancy: number }[];
}

export interface AdminLot {
  id: number;
  slug: string;
  name: string;
  address: string;
  area: string;
  description: string;
  parkingType: ParkingType;
  is24Hours: boolean;
  opensAt: string | null;
  closesAt: string | null;
  maxStayHours: number;
  heightLimitCm: number | null;
  rules: string | null;
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  facilities: Facility[];
  spaceCount?: number;
  upcomingBookings?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSpace {
  id: number;
  lotId: number;
  code: string;
  zone: string;
  position: number;
  spaceType: SpaceType;
  hourlyRate: string;
  status: 'ACTIVE' | 'OUT_OF_SERVICE' | 'ARCHIVED';
  notes: string | null;
  lot: { id: number; name: string };
  upcomingBookings: number;
}

export interface AdminUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'SUSPENDED';
  isDemo: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  _count?: { bookings: number; vehicles: number };
}

export interface AdminVehicle {
  id: number;
  registration: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  color: string;
  createdAt: string;
  user: { id: number; firstName: string; lastName: string; email: string };
  _count: { bookings: number };
}

export interface AuditEntry {
  id: string;
  actorId: number | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { firstName: string; lastName: string; email: string } | null;
}

export interface ParkingSessionRow {
  id: number;
  status: 'ACTIVE' | 'COMPLETED';
  entryAt: string;
  exitAt: string | null;
  overstayMinutes: number;
  extraCharge: string;
  checkedInBy: { firstName: string; lastName: string } | null;
  checkedOutBy: { firstName: string; lastName: string } | null;
  booking: {
    reference: string;
    startAt: string;
    endAt: string;
    status: BookingStatus;
    hourlyRate: string;
    totalAmount: string;
    isDemo: boolean;
    lot: { name: string };
    space: { code: string };
    vehicle: { registration: string; make: string; model: string };
    user: { firstName: string; lastName: string; email: string };
  };
}

export interface PricingRuleRow {
  id: number;
  lotId: number | null;
  name: string;
  ruleType: 'DAILY_CAP' | 'LONG_STAY_DISCOUNT' | 'SERVICE_FEE' | 'OVERSTAY_MULTIPLIER';
  value: string;
  minHours: number | null;
  isActive: boolean;
  lot: { name: string } | null;
}

export type Paged<T> = { items: T[]; meta: PageMeta };
export type { Booking, Payment, Verification };

export const verifyTicket = (body: { token: string; admit: boolean }) => api.post<Verification>('/tickets/verify', body);

export interface OpsDashboard {
  generatedAt: string;
  facility: { id: number; name: string; address: string; area: string; is24Hours: boolean; opensAt: string | null; closesAt: string | null; zones: number; spaces: number } | null;
  today: {
    hours: { hour: number; onSite: number | null; bookings: number | null; free: number }[];
    currentHour: number;
    onSiteNow: number;
    onSiteYesterday: number | null;
    bookingsSoFar: number;
    bookingsYesterday: number;
    freeNow: number;
    freeYesterday: number;
  };
  statusNow: { parked: number; reserved: number; held: number; available: number; outOfService: number; total: number };
  year: number;
  months: { month: number; occupancy: number | null }[];
  latestArrival: {
    entryAt: string;
    exitAt: string | null;
    reference: string;
    ticketCode: string | null;
    space: string;
    zone: string;
    driver: string;
    vehicle: { registration: string; make: string; model: string; color: string; vehicleType: VehicleType };
    until: string;
  } | null;
}

export interface AdminZone {
  id: number;
  lotId: number;
  code: string;
  name: string;
  level: number;
  kind: 'GENERAL' | 'EXPRESS' | 'EV' | 'MOTORCYCLE' | 'LARGE' | 'ROOFTOP';
  description: string | null;
  sortOrder: number;
  status: 'OPEN' | 'CLOSED';
  spaces: Partial<Record<'ACTIVE' | 'OUT_OF_SERVICE' | 'ARCHIVED', number>>;
  upcomingBookings: number;
}
