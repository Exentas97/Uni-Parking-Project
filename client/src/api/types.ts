// Shapes returned by the SmartPark API. Money is always a two-decimal string.

export type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN';
export type VehicleType = 'CAR' | 'EV' | 'MOTORCYCLE' | 'VAN';
export type ParkingType = 'SURFACE' | 'MULTI_STOREY' | 'UNDERGROUND' | 'COVERED';
export type SpaceType = 'STANDARD' | 'COMPACT' | 'ACCESSIBLE' | 'EV_CHARGING' | 'LARGE' | 'MOTORCYCLE';
export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
export type SpaceState = 'AVAILABLE' | 'BOOKED' | 'HELD' | 'YOUR_HOLD' | 'OUT_OF_SERVICE';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface Paged<T> {
  items: T[];
  meta: PageMeta;
}

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface Facility {
  code: string;
  name: string;
}

export interface LotCard {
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
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  facilities: Facility[];
  vehicleTypes: VehicleType[];
  startingRate: string | null;
  totalSpaces: number;
  availableSpaces: number | null;
}

export interface LotDetail extends Omit<LotCard, 'startingRate' | 'availableSpaces'> {
  maxStayHours: number;
  heightLimitCm: number | null;
  rules: string | null;
  status: string;
  outOfServiceSpaces: number;
  spaceTypes: { spaceType: SpaceType; count: number; minRate: string; maxRate: string; vehicleTypes: VehicleType[] }[];
  pricingRules: { name: string; ruleType: string; value: string; minHours: number | null }[];
}

export interface Filters {
  areas: string[];
  facilities: Facility[];
  parkingTypes: ParkingType[];
  vehicleTypes: VehicleType[];
  priceRange: { min: string; max: string };
}

export interface SpaceAvailability {
  id: number;
  code: string;
  zone: string;
  position: number;
  spaceType: SpaceType;
  hourlyRate: string;
  state: SpaceState;
  compatible: boolean;
}

export interface Availability {
  lotId: number;
  startAt: string;
  endAt: string;
  checkedAt: string;
  zones: { code: string; name: string; level: number; kind: ZoneKind; description: string | null; status: 'OPEN' | 'CLOSED' }[];
  spaces: SpaceAvailability[];
  counts: { total: number; available: number; unavailable: number };
}

export interface Quote {
  spaceId?: number;
  spaceCode?: string;
  startAt?: string;
  endAt?: string;
  billableHours: number;
  durationMinutes: number;
  hourlyRate: string;
  baseAmount: string;
  discountAmount: string;
  feeAmount: string;
  totalAmount: string;
  lines: { label: string; amount: string; kind: 'base' | 'discount' | 'fee' }[];
}

export interface Hold {
  id: string;
  status: 'ACTIVE' | 'CONVERTED' | 'RELEASED' | 'EXPIRED';
  startAt: string;
  endAt: string;
  expiresAt: string;
  serverTime: string;
  space: { id: number; code: string; zone: string; spaceType: SpaceType };
  lot: { id: number; slug: string; name: string; address: string; area: string };
  quote: Quote;
  booking: { reference: string; status: BookingStatus } | null;
}

export interface Vehicle {
  id: number;
  registration: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface PaymentSummary {
  reference: string;
  kind: 'BOOKING' | 'OVERSTAY' | 'REFUND';
  amount: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  method: 'CARD' | 'WALLET' | 'CASH';
  isSimulated: boolean;
  createdAt: string;
  failureReason: string | null;
}

export interface Booking {
  reference: string;
  status: BookingStatus;
  startAt: string;
  endAt: string;
  paymentDueAt: string;
  billableHours: number;
  hourlyRate: string;
  baseAmount: string;
  discountAmount: string;
  feeAmount: string;
  totalAmount: string;
  overstayAmount: string;
  refundAmount: string;
  currency: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  isDemo: boolean;
  createdAt: string;
  paymentStatus: 'PAID' | 'UNPAID' | 'FAILED';
  checkoutId: string | null;
  lot: { id: number; slug: string; name: string; address: string; area: string };
  space: { id: number; code: string; zone: string; spaceType: SpaceType; zoneName: string };
  vehicle: { id: number; registration: string; make: string; model: string; color: string; vehicleType: VehicleType };
  ticket: { code: string; status: 'VALID' | 'USED' | 'REVOKED'; validFrom: string; validUntil: string; usedAt: string | null } | null;
  session: { id: number; entryAt: string; exitAt: string | null; status: 'ACTIVE' | 'COMPLETED'; overstayMinutes: number; extraCharge: string } | null;
  payments: PaymentSummary[];
  customer?: { id: number; firstName: string; lastName: string; email: string };
}

export interface Payment extends PaymentSummary {
  currency: string;
  provider: string;
  processedAt: string | null;
  isDemo: boolean;
  booking: { reference: string; lot: { name: string } };
  user?: { firstName: string; lastName: string; email: string };
}

export interface Ticket {
  code: string;
  status: 'VALID' | 'USED' | 'REVOKED';
  validFrom: string;
  validUntil: string;
  issuedAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  qrPayload?: string;
  booking: {
    reference: string;
    status: BookingStatus;
    startAt: string;
    endAt: string;
    totalAmount: string;
    currency: string;
    paymentStatus: 'PAID' | 'UNPAID';
    lot: { name: string; address: string; slug: string };
    space: { code: string; zone: string; spaceType: SpaceType };
    vehicle: { registration: string; make: string; model: string; color: string; vehicleType: VehicleType };
    session: { entryAt: string; exitAt: string | null; status: string } | null;
  };
  holder: { firstName: string; lastInitial: string };
}

export interface Dashboard {
  metrics: { upcomingBookings: number; activeSessions: number; completedBookings: number; totalSpent: string };
  nextBooking: Booking | null;
  activity: { id: string; type: string; at: string; title: string; reference: string }[];
  vehicleCount: number;
  spending: { month: string; amount: string }[];
}

export type VerificationResult = 'VALID' | 'NOT_FOUND' | 'CANCELLED' | 'ALREADY_USED' | 'NOT_YET_VALID' | 'EXPIRED' | 'UNPAID' | 'INVALID_STATE';

export interface Verification {
  result: VerificationResult;
  message: string;
  ticket: Ticket | null;
  admitted: boolean;
  checkedAt: string;
}

export type ZoneKind = 'GENERAL' | 'EXPRESS' | 'EV' | 'MOTORCYCLE' | 'LARGE' | 'ROOFTOP';

export interface ZoneSummary {
  code: string;
  name: string;
  level: number;
  kind: ZoneKind;
  description: string | null;
  status: 'OPEN' | 'CLOSED';
  totalSpaces: number;
  outOfService: number;
  suitableSpaces: number;
  availableSpaces: number | null;
  minRate: string | null;
  maxRate: string | null;
  spaceTypes: SpaceType[];
}

export interface FacilityInfo {
  facility: LotDetail & { latitude?: number | null; longitude?: number | null };
  interval: { startAt: string; endAt: string } | null;
  zones: ZoneSummary[];
}

export interface Insights {
  period: 'today' | 'week' | 'month';
  from: string;
  current: { bookings: number; hours: number; spent: string };
  previous: { bookings: number; hours: number; spent: string } | null;
  activity: { date: string; bookings: number }[];
  upcoming: { date: string; bookings: number }[];
  zoneMix: { code: string; name: string; bookings: number }[];
  onTime: { completed: number; onTime: number };
}
