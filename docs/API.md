# SmartPark API (`/api/v1`)

JSON over HTTPS. Authentication uses an http-only `sp_session` cookie. Every non-GET request must send the `sp_csrf` cookie value in an `X-CSRF-Token` header (signed double-submit; `GET /auth/csrf` issues the cookie).

**Errors** always look like this:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Human-readable text", "details": { "fields": { "endAt": "Departure must be after arrival." } } } }
```

Codes: `BAD_REQUEST`, `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `SPACE_UNAVAILABLE`, `HOLD_EXPIRED` (410), `BOOKING_EXPIRED` (410), `ALREADY_PAID`, `INVALID_STATE`, `CSRF_INVALID`, `RATE_LIMITED`, `INTERNAL`.

**Lists** accept `page` and `pageSize` and return `{ items, meta: { page, pageSize, total, totalPages } }`. Money is always a two-decimal string (`"210.00"`), and times are ISO-8601 UTC.

## Authentication

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/auth/csrf` | public | Issues the CSRF cookie |
| POST | `/auth/register` | public | `{ email, password, firstName, lastName, phone? }`. Role is always CUSTOMER. Rate limited. |
| POST | `/auth/login` | public | `{ email, password }`. Rate limited, generic error message. |
| POST | `/auth/logout` | any | Destroys the session |
| GET | `/auth/me` | any | `{ user }`, or `{ user: null }` when signed out |
| PATCH | `/auth/me` | signed in | `{ firstName, lastName, phone }` |
| POST | `/auth/change-password` | signed in | Signs out other devices |

## Parking discovery (public)

| Method | Path | Notes |
|---|---|---|
| GET | `/parking-lots` | Filters: `q, area, vehicleType, facilities (csv), parkingType (csv), minPrice, maxPrice, startAt, endAt, availableOnly, sort (recommended, price_asc, price_desc, name)`. `availableSpaces` is computed only when an interval is given. |
| GET | `/parking-filters` | Areas, facilities, types and the rate range for filter UIs |
| GET | `/parking-lots/:slug` | Details, facilities, space-type pricing, effective pricing rules |
| GET | `/parking-lots/:slug/availability` | `startAt, endAt, vehicleType?` → every space with state `AVAILABLE, BOOKED, HELD, YOUR_HOLD, OUT_OF_SERVICE` and `compatible` |
| GET | `/quotes` | `spaceId, startAt, endAt` → authoritative server-side price breakdown |

## Customer

| Method | Path | Notes |
|---|---|---|
| GET | `/me/dashboard` | Metrics, next booking, recent activity |
| GET / POST | `/vehicles` | List / add (registration unique among active vehicles) |
| PATCH / DELETE | `/vehicles/:id` | Owner only. Delete archives the vehicle if it has history, and is refused while bookings are upcoming. |
| POST | `/booking-holds` | `{ spaceId, startAt, endAt }` → 10-minute hold (row-locked, re-validated) |
| GET / DELETE | `/booking-holds/:id` | Hold with server quote / release |
| GET | `/bookings` | `scope (upcoming, past, all), status (csv), q, from, to` |
| POST | `/bookings` | `{ holdId, vehicleId, idempotencyKey }` → `PENDING_PAYMENT` booking. Price is computed server-side. |
| GET | `/bookings/:reference` | Owner, or staff/admin |
| GET | `/bookings/:reference/cancellation` | Policy text and refund amount |
| POST | `/bookings/:reference/cancel` | `{ reason? }` |
| POST | `/payments/simulate` | `{ bookingReference, method (CARD, WALLET), outcome (approve, decline), idempotencyKey }`. Idempotent; issues the ticket on success. |
| GET | `/payments`, `/payments/:reference` | Own payments |
| GET | `/tickets`, `/tickets/:code` | Own tickets. The QR payload (`SPK1:<token>`) is only returned here. |

## Staff (STAFF or ADMIN)

| Method | Path | Notes |
|---|---|---|
| POST | `/tickets/verify` | `{ token, admit }`. Token can be the QR payload or the printed code. Results: `VALID, NOT_FOUND, CANCELLED, ALREADY_USED, NOT_YET_VALID, EXPIRED, UNPAID, INVALID_STATE`. `admit: true` records entry exactly once. |
| POST | `/parking-sessions/check-in` | `{ bookingReference }` — same checks as verification |
| GET | `/parking-sessions` | `status (ACTIVE, COMPLETED), q` |
| GET | `/parking-sessions/:id/checkout-preview` | Overstay minutes and charge |
| POST | `/parking-sessions/check-out` | `{ sessionId, method }` |
| GET | `/admin/overview` | `from, to` — capacity, available now, active bookings, revenue |
| GET | `/admin/bookings` | `q, status, lotId, from, to, sort, dir` |
| GET | `/admin/search` | `q` — bookings (plus users and lots for admins) |

## Admin (ADMIN only)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/analytics` | Daily revenue, bookings and occupancy; status distribution; per-lot performance |
| GET | `/admin/reports/bookings.csv` | `from, to` — CSV export (formula-injection safe) |
| GET / POST | `/admin/parking-lots` | List / create |
| GET / PATCH | `/admin/parking-lots/:id` | Details / update (including status; archiving is refused while bookings are upcoming) |
| GET | `/admin/facilities` | |
| GET / POST | `/admin/parking-spaces` | List (`lotId, status, spaceType, q`) / create |
| POST | `/admin/parking-spaces/bulk` | `{ lotId, zone, count, spaceType, hourlyRate }` |
| PATCH | `/admin/parking-spaces/:id` | Refuses out-of-service or type changes that would break upcoming bookings |
| GET | `/admin/parking-spaces/:id/bookings` | |
| GET / POST / PATCH | `/admin/pricing-rules[/:id]` | |
| GET | `/admin/users`, `/admin/users/:id` | Never includes password hashes |
| PATCH | `/admin/users/:id` | `{ role?, status? }`. Can't modify yourself; at least one active admin must remain; affected sessions are revoked. |
| GET | `/admin/vehicles` | |
| GET | `/admin/payments` | `q, status, kind, from, to`, with a status summary |
| GET | `/admin/audit-logs` | `q, entityType, from, to` (read-only) |
