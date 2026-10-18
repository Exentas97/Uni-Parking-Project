# SmartPark

A smart parking reservation and management platform built as a university database project, for one facility: **SmartPark Central** in Gulshan 2, Dhaka (seven zones over four levels). Drivers check live availability, pick an exact bay on the floor plan, check out with a (simulated) payment, and arrive with a single-use QR ticket. Staff verify tickets and manage parking sessions; administrators manage zones, spaces, pricing, users and analytics.

The home page is an animated, scroll-driven explainer (flat vector illustration + GSAP, smooth-scrolled with Lenis): pick your car (body style and colour), and it gets stuck in Gulshan traffic, books bay B-04 on Level 2 on the phone (live zone counts and prices), drives out, stops at the barrier until you drag your ticket onto the scanner, takes the car lift and parks nose-in. The car you pick is remembered and appears on the Book page floor plan, where it drives into the bay you choose. Tickets are boarding-pass style with a tear-off QR stub, a full-screen barrier mode and an Add to calendar (.ics) export; the dashboard shows a cut-away of the garage with your bay and your past stays as cars parked in a row. The same flat art (cars in seven body styles, street scenes, QR tickets) is used across the app; pages slide in with a quick, light transition. All motion respects `prefers-reduced-motion`.

| Layer | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, Radix UI (shadcn-style components), TanStack Query, React Hook Form + Zod, Recharts, GSAP + Motion (animation), Lucide |
| Backend | Node.js 24, Express 5, TypeScript, Zod, Prisma 7 (MariaDB driver adapter), Argon2id, Helmet, rate limiting |
| Database | MySQL 8.4 (InnoDB) with foreign keys, CHECK constraints, triggers and migrations |
| Tests | Vitest + Supertest integration tests against a dedicated test database |

Documentation: [database design, ER diagram and status lifecycles](docs/DATABASE.md) · [API reference](docs/API.md)

## Getting started

### Prerequisites

- Node.js 22 or newer (developed on 24) and npm 10 or newer
- MySQL 8.0.16 or newer. On Windows: `winget install Oracle.MySQL`. On macOS: `brew install mysql`.

### 1. Install

```bash
npm install
```

### 2. Create the database

**Option A — local helper (no MySQL service needed).** This creates a private data directory in `.mysql/`, starts `mysqld` on `127.0.0.1:3306`, creates the `smartpark`, `smartpark_test` and `smartpark_shadow` databases with an app user, and writes `server/.env` and `server/.env.test` with a generated password and secret.

```bash
npm run db:init
```

If MySQL is not installed in the default location, set `MYSQL_BASEDIR` first (for example `C:/Program Files/MySQL/MySQL Server 8.4`). After a reboot, run `npm run db:start`; to shut it down, run `npm run db:stop`.

**Option B — existing MySQL server.** Copy `server/.env.example` to `server/.env` (and to `server/.env.test`, pointing at a separate `smartpark_test` database). Then fill in `DATABASE_URL`, `SHADOW_DATABASE_URL` and `SESSION_SECRET`. The migrations create triggers, so either grant the user `TRIGGER` and set `log_bin_trust_function_creators=1`, or run the migrations as an administrative user.

### 3. Migrate and seed

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

### 4. Run

```bash
npm run dev
```

- Web app: http://localhost:5173 (proxies `/api` to the API)
- API: http://localhost:4000/api/v1

### Demo accounts

Seeded for development only and listed in [`server/prisma/seed.ts`](server/prisma/seed.ts):

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@smartpark.test` | `SmartPark-Admin-1` |
| Gate staff | `staff@smartpark.test` | `SmartPark-Staff-1` |
| Customer | `customer@smartpark.test` | `SmartPark-Demo-1` |

All seeded rows are flagged `is_demo` and shown with a **Demo** label in the admin console.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (watch mode) and web app together |
| `npm test` | Applies migrations to `smartpark_test`, then runs every backend test |
| `npm run typecheck` | Strict TypeScript checks for server and client |
| `npm run lint` | ESLint for server and client |
| `npm run build` | Compiles the server and builds the client |
| `npm start` | Production server; also serves `client/dist`. Run with `NODE_ENV=production` behind HTTPS so secure cookies work. |
| `npm run db:reset` | Drops and recreates the development database, then seeds it. **Destroys data.** |

## How it works

- **Server-authoritative pricing.** The browser only displays quotes. Rates, daily caps, long-stay discounts, booking fees and overstay charges are calculated in [`server/src/services/pricing.ts`](server/src/services/pricing.ts) using integer cents, and every booking stores a price snapshot.
- **No double bookings.** Holds and bookings lock the space row (`SELECT … FOR UPDATE`) inside a transaction and then re-check the interval overlap rule. See [Preventing double bookings](docs/DATABASE.md#preventing-double-bookings).
- **Tickets only after payment.** The ticket row is created in the same transaction that records a successful payment. The QR code holds a 256-bit random token with no personal data, and admission flips it from `VALID` to `USED` exactly once.
- **Idempotency.** Booking creation and payments accept idempotency keys, so double clicks and repeated callbacks never create duplicates.
- **Security.** Argon2id password hashing; hashed server-side sessions in http-only SameSite cookies; signed double-submit CSRF tokens; Zod validation on every input; role and ownership checks on every endpoint (other users' records return 404); rate limiting; Helmet security headers with a strict CSP; parameterised queries throughout; append-only audit log enforced by database triggers.
- **Simulated payments.** No payment provider is connected. The payment step lets you choose *approve* or *decline* and is clearly labelled everywhere.

## Testing

`npm test` runs 47 tests (4 files) against `smartpark_test`. They cover the scenarios below:

| # | Scenario | Test |
|---|---|---|
| 1–2 | Register, sign in, manage vehicles; plate uniqueness; ownership | `booking-flow.test.ts › registration, login and vehicles` |
| 3–4 | Search with real availability; per-space states | `› search and availability` |
| 5–6 | Holds; overlapping and back-to-back requests; 4 concurrent requests → exactly 1 succeeds | `› holds and conflicting reservations` |
| 7–9 | Server price (client totals ignored); duplicate submission; successful, replayed and failed payments | `› booking, payment and tickets` |
| 10–11 | Ticket verification; reuse rejected; concurrent scans admit once | `› verification, check-in and check-out` |
| 12–13 | Cancellation, refund, ticket revoked, space freed and rebooked | `› cancellation and availability` |
| 14–15 | Check-in, check-out and overstay charge (150.00 = 2 h × 50 × 1.5) | `› verification, check-in and check-out` |
| 16 | Customers can't see or act on others' bookings, tickets or vehicles | `security.test.ts › ownership` |
| 17 | Anonymous, customer and staff limits; role injection ignored; audit log immutable | `› administrative authorization` |
| 18 | Expired holds and closed payment windows | `booking-flow.test.ts › expired holds` |
| 19 | Invalid intervals (reversed, past, too short, over the maximum stay) | `› invalid time intervals` |
| 20 | Empty results; CSRF; malformed JSON; unknown routes; field errors; headers | `› search…`, `security.test.ts › request hardening` |

The single-facility zone rules (live per-zone availability, closed zones refuse holds and bookings, zones can't close with upcoming bookings) are covered in `facility.test.ts`. Pricing, money and cancellation-policy rules also have unit tests in `pricing.test.ts`.

## Project layout

```
client/            React app
  src/api/         Typed API hooks (TanStack Query)
  src/art/         Flat illustration kit: vehicles (7 body styles), street props, scenes, QR
  src/components/  Design system (ui/), parking components, charts
  src/layouts/     Public, customer and admin shells; route guards
  src/pages/       public/ (home/ = the scroll explainer), checkout/, dashboard/, admin/
server/            Express API
  prisma/          Schema, migrations, seed
  src/modules/     auth, parking, vehicles, bookings, payments, tickets, sessions, me, admin
  src/services/    pricing, availability, audit
  src/middleware/  auth, CSRF, validation, errors, rate limits
  tests/           Integration and unit tests
scripts/mysql.mjs  Local MySQL helper
docs/              Database and API documentation
```

## Configuration

`server/.env` — see [`server/.env.example`](server/.env.example). `APP_TIMEZONE` (default `Asia/Dhaka`) is the timezone for lot opening hours; `CURRENCY` defaults to `BDT`.
