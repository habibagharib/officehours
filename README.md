# OfficeHours — Service Booking Platform

OfficeHours is a full-stack web platform where students browse active academic services (advising, thesis meetings, lab help), book available office-hour slots, manage their bookings, and receive real-time WebSocket notifications when booking statuses change. Staff members review bookings assigned to their slots and confirm or complete them.

This repository contains the integrated OfficeHours application and Milestone 3 verification package. It uses a three-tier layered architecture (React frontend, Node.js/Express REST + WebSocket API, PostgreSQL database).

---

## Team Contributions (Milestone 2 integration)

| Member | Slice | Deliverables |
|---|---|---|
| **HK** | Foundation & Browse | Project skeleton, PostgreSQL schema/seed (`01_schema.sql`, `02_seed.sql`), `GET /services`, `GET /slots`, `BrowsePage.jsx`, `slots.test.js` |
| **SA** | Security Basics | Bcrypt hashing, `POST /auth/login`, HS256 JWT auth, role & booking-ownership middleware (`401`/`403`), `LoginPage.jsx`, `auth.test.js`, `ownership.test.js` |
| **KT** | Booking Workflow | `POST /bookings`, `GET /bookings`, `GET /bookings/:id`, `PATCH /bookings/:id/confirm`, `PATCH /bookings/:id/cancel`, `PATCH /bookings/:id/complete`, transition state guard, `bookingTransitions.test.js`, `booking.service.test.js`, `bookings.test.js` |
| **AA** | Notifications & Frontend | `03_notifications.sql`, async `EventEmitter` bus, idempotent notification persistence, authenticated `/ws` WebSocket server, `/notifications` REST endpoints, `BookingPage.jsx`, `MyBookingsPage.jsx`, `NotificationsPage.jsx`, notification unit & integration tests |
| **MA** | Integration, Evidence & Package | Branch integration, event wiring in booking workflow, BR4 staff slot ownership enforcement, `GET /bookings/staff` & `StaffBookingsPage.jsx`, unified `errorHandler.js`, `e2e.happy-path.test.js`, `CODE_QUALITY_AND_PARADIGMS.md`, `MILESTONE1_ALIGNMENT.md`, `DEMO_SCRIPT.md`, `README.md`, submission package |

---

## Prerequisites

- **Node.js** (v20+ recommended; verified on v25.9.0) and **npm**
- **PostgreSQL** (v14+; verified on PostgreSQL 16.16)

---

## Database Setup

1. Ensure PostgreSQL is running on `localhost:5432`.
2. Create the shared database role and database (`oh` / `oh`):

```sql
CREATE USER oh WITH PASSWORD 'oh';
CREATE DATABASE officehours OWNER oh;
```

Or from the shell:

```bash
psql -U postgres -c "CREATE USER oh WITH PASSWORD 'oh';"
createdb -U postgres -O oh officehours
```

3. Apply the schema, seed data, and notifications table **in order**:

```bash
psql -U oh -d officehours -f backend/db/01_schema.sql
psql -U oh -d officehours -f backend/db/02_seed.sql
psql -U oh -d officehours -f backend/db/03_notifications.sql
```

> **Note:** `02_seed.sql` already includes valid cost-12 `bcrypt` password hashes matching the demo accounts below. If you are upgrading an older database, do not re-run `02_seed.sql` onto non-empty tables; recreate/reset the database cleanly before applying all three SQL scripts.

---

## Configuration

1. Create `backend/.env` from the template [backend/.env.example](./backend/.env.example):

```env
DATABASE_URL=postgres://oh:oh@localhost:5432/officehours
JWT_SECRET=replace-with-a-long-random-secret
LIVE_NOTIFICATIONS_ENABLED=true
```

The optional `LIVE_NOTIFICATIONS_ENABLED` flag controls WebSocket **push only**. Set it to `true` for the live demo, or `false` to disable push. Missing, invalid or unreadable settings default to OFF. Booking authorization, notification persistence, REST inbox access and mark-as-read still work in either mode. Restart the backend after editing `.env`; the frontend polls the inbox every 15 seconds and also refreshes on reconnect.

2. Frontend configuration is optional: by default [bookingApi.js](./frontend/src/bookingApi.js) targets `http://localhost:3000` (and [vite.config.js](./frontend/vite.config.js) also proxies `/auth`, `/services`, `/slots`, `/bookings`, `/notifications`, and `/ws` to `http://localhost:3000`). Set `VITE_API_URL` in `frontend/.env` only if running the backend on a different host/port.

---

## Installation & Running

### 1. Backend API & WebSocket Server

```bash
cd backend
npm install
npm run dev
```

The Express REST API and WebSocket server (`/ws`) start at `http://localhost:3000`.

### 2. Frontend React App

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite React app starts at `http://localhost:5173`.

---

## Running Tests, Lint & Build

### Backend Automated Tests (Unit, Integration & E2E)

Requires PostgreSQL running with the seeded `officehours` database and `backend/.env` configured:

```bash
cd backend
npm test
```

Runs Jest sequentially (`jest --runInBand`) across 12 suites (234 tests in the current repository):
- **Unit tests:** `bookingTransitions.test.js`, `booking.service.test.js`, `slot.service.test.js`, `notifications.test.js`, `notification.async.test.js`, `integration.seams.test.js`
- **Real PostgreSQL integration tests:** `slots.test.js`, `auth.test.js`, `ownership.test.js`, `bookings.test.js`, `notification.integration.test.js`
- **AA milestone 3:** `featureFlags.test.js`, `notification.retry.test.js`, `notification.reliability.integration.test.js` (real database and WebSocket).
- **Full end-to-end happy-path test (HTTP + PostgreSQL + WebSocket):** `e2e.happy-path.test.js`

The real PostgreSQL integration and E2E suites require the seeded database described above. The E2E suite creates and removes test bookings and availability slots, so use the dedicated development database. The suite cannot pass when PostgreSQL is stopped.

### Frontend Lint & Production Build

```bash
cd frontend
node --test tests/notificationTracker.test.js
npm run lint
npm run build
```

### Search Performance Check (Milestone 3 / NFR5)

Start PostgreSQL with the schema and seed data applied, then start the backend with `npm run dev`. From the repository root, run:

```bash
node backend/scripts/load-test.js
```

This sends 500 requests through 100 concurrent workers to `GET /services` and authenticated `GET /slots` and measures client-observed p50, p95, p99, and maximum latency. The default measurable requirement is **p95 below 2 seconds at 100 concurrent workers**. The script exits with an error if requests fail or p95 is 2 seconds or higher. Set `BASE_URL`, `CONCURRENCY`, `REQUESTS`, `P95_TARGET_MS`, `STUDENT_EMAIL`, and `STUDENT_PASSWORD` to customize it. It uses the demo student credentials by default; override them when testing another seeded account. Record machine and database details with the output. This lightweight local run is not a production capacity guarantee.

See [MILESTONE3_EVIDENCE.md](./MILESTONE3_EVIDENCE.md) for the current verification state, TDD/Git evidence, and known environment limits.

---

## Demo Accounts

| Role | Name | Email | Password |
|---|---|---|---|
| `STUDENT` | Sara Student | `student@guc.de` | `Student123!` |
| `STAFF` | Dr. Weber | `weber@guc.de` | `Staff123!` |
| `STAFF` | Tim TA | `tim@guc.de` | `Staff123!` |
| `ADMIN` | Admin | `admin@guc.de` | `Admin123!` |

---

## API & WebSocket Summary

- **Auth:** `POST /auth/login`, `GET /auth/admin` (`ADMIN` only)
- **Catalog & Browse:** `GET /services` (active only), `GET /slots?serviceId=&staffId=&date=` (auth required, open future slots only)
- **Bookings:**
  - `POST /bookings` (`STUDENT` — creates `PENDING` booking)
  - `GET /bookings` (`STUDENT` — own bookings with service/staff/slot metadata)
  - `GET /bookings/staff` (`STAFF` — bookings on slots assigned to `req.user.id`)
  - `GET /bookings/:id` (`STUDENT` + booking ownership)
  - `PATCH /bookings/:id/confirm` (`STAFF` assigned to slot — `PENDING -> CONFIRMED`)
  - `PATCH /bookings/:id/complete` (`STAFF` assigned to slot — `CONFIRMED -> COMPLETED`)
  - `PATCH /bookings/:id/cancel` and `DELETE /bookings/:id` (`STUDENT` + booking ownership — `PENDING|CONFIRMED -> CANCELLED`)
- **Notifications:** `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- **WebSocket:** `ws://localhost:3000/ws?token=<JWT>` (pushes `{ type: "notification", notification }`)

---

## Project Documentation

- [MILESTONE3_EVIDENCE.md](./MILESTONE3_EVIDENCE.md) — MA's integration, test, performance, TDD, Git, and environment evidence
- [CODE_QUALITY_AND_PARADIGMS.md](./CODE_QUALITY_AND_PARADIGMS.md) — Consolidated team evidence for SOLID, separation of concerns, imperative vs declarative paradigms, and TDD
- [MILESTONE1_ALIGNMENT.md](./MILESTONE1_ALIGNMENT.md) — Traceability matrix checking Milestone 2 against the Milestone 1 architecture, requirements, business rules, and APIs
- [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) — Step-by-step live evaluation demo script for laptop presentation
- [SECURITY_NOTES.md](./SECURITY_NOTES.md) — SA's detailed security & auth notes
- [AA_MILESTONE3.md](./AA_MILESTONE3.md) — AA feature flag, failure/duplicate handling, tests and live demo steps
- [AA_CONTRIBUTION.md](./AA_CONTRIBUTION.md) — AA's detailed notifications & frontend notes
- [BOOKING_SECURITY_INTEGRATION.md](./BOOKING_SECURITY_INTEGRATION.md) — Security middleware integration contract
