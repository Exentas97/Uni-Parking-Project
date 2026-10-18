# SmartPark database design

MySQL 8.4, InnoDB, `utf8mb4`. All timestamps are stored in UTC as `DATETIME(3)`; money is `DECIMAL(10,2)` (rates `DECIMAL(8,2)`). The schema is defined in [`server/prisma/schema.prisma`](../server/prisma/schema.prisma) and created by the migrations in [`server/prisma/migrations`](../server/prisma/migrations).

## Entity–relationship diagram

```mermaid
erDiagram
    users ||--o{ sessions : "signs in with"
    users ||--o{ vehicles : owns
    users ||--o{ booking_holds : places
    users ||--o{ bookings : makes
    users ||--o{ payments : pays
    users ||--o{ audit_logs : "acts in"
    users ||--o{ parking_sessions : "checks in / out (staff)"

    parking_lots ||--o{ parking_spaces : contains
    parking_lots ||--o{ lot_facilities : offers
    facilities  ||--o{ lot_facilities : "offered at"
    parking_lots ||--o{ pricing_rules : "priced by (NULL lot = global)"
    parking_lots ||--o{ bookings : "hosts (denormalised)"

    parking_spaces ||--o{ booking_holds : "held by"
    parking_spaces ||--o{ bookings : "reserved by"
    vehicles ||--o{ bookings : "parked in"
    booking_holds |o--o| bookings : "converts to"

    bookings ||--o| tickets : "issues (after payment)"
    bookings ||--o{ payments : "charged by"
    bookings ||--o| parking_sessions : "becomes (at entry)"

    users {
        int id PK
        varchar email UK
        varchar password_hash
        enum role "CUSTOMER | STAFF | ADMIN"
        enum status "ACTIVE | SUSPENDED"
        bool is_demo
    }
    vehicles {
        int id PK
        int user_id FK
        varchar registration
        varchar active_registration UK "NULL when archived"
        enum vehicle_type
        datetime archived_at
    }
    parking_lots {
        int id PK
        varchar slug UK
        enum parking_type
        char opens_at
        char closes_at
        bool is_24_hours
        int max_stay_hours
        enum status "ACTIVE | INACTIVE | ARCHIVED"
    }
    parking_spaces {
        int id PK
        int lot_id FK
        varchar code "UK with lot_id"
        varchar zone
        enum space_type
        decimal hourly_rate
        enum status "ACTIVE | OUT_OF_SERVICE | ARCHIVED"
    }
    booking_holds {
        int id PK
        char public_id UK
        int user_id FK
        int space_id FK
        datetime start_at
        datetime end_at
        datetime expires_at
        enum status
    }
    bookings {
        int id PK
        varchar reference UK
        int user_id FK
        int vehicle_id FK
        int lot_id FK
        int space_id FK
        int hold_id FK "UK"
        datetime start_at
        datetime end_at
        datetime payment_due_at
        decimal total_amount
        enum status
        varchar idempotency_key UK
    }
    tickets {
        int id PK
        int booking_id FK "UK"
        varchar code UK
        varchar qr_token UK
        enum status "VALID | USED | REVOKED"
        datetime valid_from
        datetime valid_until
    }
    payments {
        int id PK
        varchar reference UK
        int booking_id FK
        enum kind "BOOKING | OVERSTAY | REFUND"
        decimal amount
        enum status "PENDING | SUCCEEDED | FAILED"
        bool is_simulated
        varchar idempotency_key UK
    }
    parking_sessions {
        int id PK
        int booking_id FK "UK"
        datetime entry_at
        datetime exit_at
        int overstay_minutes
        decimal extra_charge
    }
    audit_logs {
        bigint id PK
        int actor_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        json metadata
    }
```

## Tables

| Table | Purpose |
|---|---|
| `users` | Customers, gate staff and administrators. Passwords are Argon2id hashes. Accounts are suspended, never deleted, so history stays intact. |
| `sessions` | Server-side login sessions. Only the SHA-256 hash of the cookie token is stored, so a database leak does not expose live sessions. |
| `vehicles` | Customer vehicles. `active_registration` mirrors `registration` while the vehicle is active and becomes `NULL` when archived; its unique index enforces *one active owner per plate* while archived history keeps the plate. |
| `parking_lots` | Locations, opening hours (local time), maximum stay, height limit and status. Deactivating (`INACTIVE`) stops new bookings; archiving requires no upcoming bookings. |
| `facilities`, `lot_facilities` | Normalised many-to-many list of amenities per lot. |
| `parking_spaces` | Individual bays (`code` unique per lot). `zone` + `position` draw the facility map. The space type determines which vehicle types fit. |
| `pricing_rules` | Daily caps, long-stay discounts, booking fees and overstay multipliers. `lot_id = NULL` means global; a lot-specific rule replaces global rules of the same type. |
| `booking_holds` | 10-minute claims on a space while the customer checks out. |
| `bookings` | Reservations with a full price snapshot (rate, base, discount, fee, total). Snapshots mean later rate changes never alter existing bookings. |
| `tickets` | Issued only in the same transaction as a successful payment. `qr_token` is 256 bits of randomness and contains no personal data. |
| `payments` | Every payment attempt, overstay charge and refund. All rows are simulated (`is_simulated = 1`, provider `SIMULATED`). |
| `parking_sessions` | Physical stays: created at entry, closed at exit with any overstay charge. |
| `audit_logs` | Append-only history of significant actions. |

## Integrity rules

Beyond primary keys, foreign keys (`ON DELETE RESTRICT` for business records) and unique constraints, the `integrity_rules` migration adds:

- **CHECK constraints** – `end_at > start_at` on bookings and holds; non-negative amounts; `refund_amount <= total_amount`; `hourly_rate > 0`; `exit_at >= entry_at`; non-24-hour lots must have opening times.
- **Append-only audit log** – `BEFORE UPDATE` and `BEFORE DELETE` triggers on `audit_logs` raise `SQLSTATE 45000`. This is enforced by the database itself, for every client, including administrators using SQL directly.
- **Indexes** for the hot paths: `(space_id, start_at, end_at)` for overlap checks, `(space_id, status, expires_at)` for holds, `(user_id, start_at)` for customer history, `(status, start_at)` and `created_at` for analytics.

## Preventing double bookings

A requested interval conflicts with an existing reservation when

```
existing.start_at < requested.end_at AND existing.end_at > requested.start_at
```

Blocking records are bookings that are `CONFIRMED` or `CHECKED_IN`, `PENDING_PAYMENT` bookings whose `payment_due_at` is still in the future, and `ACTIVE` holds whose `expires_at` is in the future. Cancelled, expired and completed bookings, and expired or released holds, never block. A vehicle that is still on site after its booking ended also blocks bookings starting within the next hour.

Allocation is concurrency-safe:

1. Each hold or booking runs in an interactive `READ COMMITTED` transaction.
2. The transaction first runs `SELECT … FROM parking_spaces WHERE id = ? FOR UPDATE`, which serialises all allocations for that space.
3. Only then does it run the overlap query, so it sees every competing transaction that committed before it.
4. Deadlocks are retried automatically (up to three attempts).

The test suite fires four simultaneous hold requests for the same space and interval and asserts that exactly one succeeds.

Because the conflict query compares timestamps directly, correctness never depends on a background job. A one-minute sweeper only tidies stored statuses (`ACTIVE → EXPIRED`).

## Status lifecycles

### Booking

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: hold converted
    PENDING_PAYMENT --> CONFIRMED: payment succeeded (ticket issued)
    PENDING_PAYMENT --> PENDING_PAYMENT: payment failed (retry allowed)
    PENDING_PAYMENT --> EXPIRED: payment window (15 min) passed
    PENDING_PAYMENT --> CANCELLED: cancelled
    CONFIRMED --> CHECKED_IN: ticket admitted at entry
    CONFIRMED --> CANCELLED: cancelled (refund per policy)
    CHECKED_IN --> COMPLETED: checked out (overstay charged)
    COMPLETED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
```

| Transition | Who | Rule |
|---|---|---|
| `PENDING_PAYMENT → CONFIRMED` | customer | Simulated payment approved within the window. The ticket is created in the same transaction. |
| `CONFIRMED → CANCELLED` | customer | Before the start time. Full refund at least 2 h before arrival; 50% within 2 h. |
| `CONFIRMED → CANCELLED` | admin | Any time before check-in; full refund. |
| `CONFIRMED → CHECKED_IN` | staff/admin | Ticket valid (paid, not revoked, inside its validity window, not used). A conditional `UPDATE … WHERE status = 'VALID'` guarantees a single admission. |
| `CHECKED_IN → COMPLETED` | staff/admin | Overstay beyond a 15-minute grace period is charged per started hour × the overstay multiplier. |

### Hold

`ACTIVE → CONVERTED` (booking created) · `ACTIVE → RELEASED` (customer started another checkout) · `ACTIVE → EXPIRED` (10 minutes passed).

### Ticket

`VALID → USED` (admitted) · `VALID → REVOKED` (booking cancelled).

### Payment

Rows are immutable once processed: `SUCCEEDED` or `FAILED`. Refunds are separate `REFUND` rows. Every payment request carries an idempotency key (unique index), so a replayed callback or double click returns the original result instead of charging twice.

## Seed data

`npm run db:seed` loads deterministic demo data: 9 lots in Dhaka (one inactive), 178 spaces, 63 users and about 8,000 bookings spanning the past 60 days and the next 10, with their payments, tickets and sessions. Every seeded user, booking and payment has `is_demo = 1`, and the admin console labels these rows **Demo**. The script refuses to run in production, or against a database that contains non-demo users.
