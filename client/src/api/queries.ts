import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type {
  Availability,
  Booking,
  Dashboard,
  FacilityInfo,
  Insights,
  Filters,
  Hold,
  LotCard,
  LotDetail,
  Paged,
  Payment,
  Quote,
  Ticket,
  User,
  Vehicle,
  VehicleType,
} from './types';

// ───────── Auth ─────────

export const meKey = ['me'] as const;

export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: () => api.get<{ user: User | null }>('/auth/me').then((r) => r.user),
    staleTime: 5 * 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => api.post<{ user: User }>('/auth/login', body),
    onSuccess: (r) => {
      qc.clear();
      qc.setQueryData(meKey, r.user);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string; firstName: string; lastName: string; phone?: string }) =>
      api.post<{ user: User }>('/auth/register', body),
    onSuccess: (r) => {
      qc.clear();
      qc.setQueryData(meKey, r.user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/auth/logout'),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(meKey, null);
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { firstName: string; lastName: string; phone?: string | null }) => api.patch<{ user: User }>('/auth/me', body),
    onSuccess: (r) => qc.setQueryData(meKey, r.user),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => api.post<void>('/auth/change-password', body),
  });
}

// ───────── Parking discovery ─────────

export interface LotSearch {
  q?: string;
  area?: string;
  vehicleType?: VehicleType;
  facilities?: string[];
  parkingType?: string[];
  minPrice?: number;
  maxPrice?: number;
  startAt?: string;
  endAt?: string;
  availableOnly?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export function useFilters() {
  return useQuery({ queryKey: ['filters'], queryFn: () => api.get<Filters>('/parking-filters'), staleTime: 10 * 60_000 });
}

export function useLots(params: LotSearch, enabled = true) {
  return useQuery({
    queryKey: ['lots', params],
    queryFn: () => api.get<Paged<LotCard>>('/parking-lots', params as Record<string, string>),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useLot(slug: string | undefined) {
  return useQuery({
    queryKey: ['lot', slug],
    queryFn: () => api.get<{ lot: LotDetail }>(`/parking-lots/${slug}`).then((r) => r.lot),
    enabled: !!slug,
  });
}

export function useAvailability(slug: string | undefined, startAt?: string, endAt?: string, vehicleType?: VehicleType) {
  return useQuery({
    queryKey: ['availability', slug, startAt, endAt, vehicleType],
    queryFn: () => api.get<Availability>(`/parking-lots/${slug}/availability`, { startAt, endAt, vehicleType }),
    enabled: !!slug && !!startAt && !!endAt,
    // Availability changes as other people book; refresh while the page is open.
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useQuote(spaceId?: number, startAt?: string, endAt?: string) {
  return useQuery({
    queryKey: ['quote', spaceId, startAt, endAt],
    queryFn: () => api.get<{ quote: Quote }>('/quotes', { spaceId, startAt, endAt }).then((r) => r.quote),
    enabled: !!spaceId && !!startAt && !!endAt,
    retry: false,
  });
}

// ───────── Vehicles ─────────

export type VehicleInput = Pick<Vehicle, 'registration' | 'vehicleType' | 'make' | 'model' | 'color'> & { isDefault?: boolean };

export function useVehicles(enabled = true) {
  return useQuery({ queryKey: ['vehicles'], queryFn: () => api.get<{ items: Vehicle[] }>('/vehicles').then((r) => r.items), enabled });
}

export function useSaveVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: VehicleInput & { id?: number }) =>
      (id ? api.patch<{ vehicle: Vehicle }>(`/vehicles/${id}`, body) : api.post<{ vehicle: Vehicle }>('/vehicles', body)).then((r) => r.vehicle),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vehicles'] }),
  });
}

export function useDeleteVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete<{ archived: boolean }>(`/vehicles/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vehicles'] }),
  });
}

// ───────── Holds, bookings, payments ─────────

export function useCreateHold() {
  return useMutation({
    mutationFn: (body: { spaceId: number; startAt: string; endAt: string }) => api.post<{ hold: Hold }>('/booking-holds', body).then((r) => r.hold),
  });
}

export function useHold(id: string | undefined) {
  return useQuery({
    queryKey: ['hold', id],
    queryFn: () => api.get<{ hold: Hold }>(`/booking-holds/${id}`).then((r) => r.hold),
    enabled: !!id,
    retry: false,
  });
}

export function useReleaseHold() {
  return useMutation({ mutationFn: (id: string) => api.delete<{ released: boolean }>(`/booking-holds/${id}`) });
}

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { holdId: string; vehicleId: number; idempotencyKey: string }) => api.post<{ booking: Booking }>('/bookings', body).then((r) => r.booking),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bookings'] }),
  });
}

export interface BookingQuery {
  q?: string;
  status?: string;
  scope?: 'upcoming' | 'past' | 'all';
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export function useBookings(params: BookingQuery) {
  return useQuery({
    queryKey: ['bookings', params],
    queryFn: () => api.get<Paged<Booking>>('/bookings', params as Record<string, string>),
    placeholderData: keepPreviousData,
  });
}

export function useBooking(reference: string | undefined, opts: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: ['booking', reference],
    queryFn: () => api.get<{ booking: Booking }>(`/bookings/${reference}`).then((r) => r.booking),
    enabled: !!reference,
    retry: false,
    ...opts,
  });
}

export function useCancellationPreview(reference: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['cancellation', reference],
    queryFn: () => api.get<{ allowed: boolean; policy: string; refundAmount: string }>(`/bookings/${reference}/cancellation`),
    enabled: !!reference && enabled,
    staleTime: 0,
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reference, reason }: { reference: string; reason?: string }) =>
      api.post<{ booking: Booking; refundAmount: string }>(`/bookings/${reference}/cancel`, { reason }),
    onSuccess: (r) => {
      qc.setQueryData(['booking', r.booking.reference], r.booking);
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['availability'] });
      qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}

export function useSimulatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { bookingReference: string; method: 'CARD' | 'WALLET'; outcome: 'approve' | 'decline'; idempotencyKey: string }) =>
      api.post<{ payment: Payment; replayed: boolean }>('/payments/simulate', body).then((r) => r.payment),
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: ['booking', vars.bookingReference] });
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['tickets'] });
    },
  });
}

export function usePayments(page: number) {
  return useQuery({
    queryKey: ['payments', page],
    queryFn: () => api.get<Paged<Payment>>('/payments', { page, pageSize: 15 }),
    placeholderData: keepPreviousData,
  });
}

// ───────── Tickets & dashboard ─────────

export function useTickets() {
  return useQuery({ queryKey: ['tickets'], queryFn: () => api.get<{ items: Ticket[] }>('/tickets').then((r) => r.items) });
}

export function useTicket(code: string | undefined) {
  return useQuery({
    queryKey: ['ticket', code],
    queryFn: () => api.get<{ ticket: Ticket }>(`/tickets/${code}`).then((r) => r.ticket),
    enabled: !!code,
    retry: false,
  });
}

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Dashboard>('/me/dashboard') });
}

// ───────── Facility & insights ─────────

export function useFacility(params: { startAt?: string; endAt?: string; vehicleType?: VehicleType } = {}) {
  return useQuery({
    queryKey: ['facility', params],
    queryFn: () => api.get<FacilityInfo>('/facility', params),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useInsights(period: Insights['period']) {
  return useQuery({ queryKey: ['insights', period], queryFn: () => api.get<Insights>('/me/insights', { period }), placeholderData: keepPreviousData });
}
