# Milestone 1 Architecture & Requirements Alignment Check

This document verifies the Milestone 2 implementation against the Milestone 1 specification (`Project Restructured.pdf`).

---

## 1. System Architecture & Modularity (NFR3)

| Milestone 1 Decision | Milestone 2 Implementation | Status |
|---|---|---|
| Three-tier client-server architecture (React Frontend, Node.js/Express REST API, PostgreSQL) | `frontend/` (React + Vite), `backend/` (Express 5 + `ws`), PostgreSQL 16 (`pg` pool) | **Aligned** |
| Layered backend separation (`routes -> controllers -> services -> repositories`) | Maintained consistently across `auth`, `services`, `slots`, `bookings`, and `notifications` | **Aligned** |
| Separate backend modules per domain (Authentication, Services, Availability, Bookings, Notifications) (NFR3) | Dedicated route/controller/service/repository modules plus `events/bookingEvents.js` & `realtime/wsServer.js` | **Aligned** |
| Core Domain Entities: `User`, `Service`, `AvailabilitySlot`, `Booking`, `Notification` | Tables `users`, `services`, `availability_slots`, `bookings` (`01_schema.sql`), and `notifications` (`03_notifications.sql`) | **Aligned** |

---

## 2. Business Rules Alignment

| Rule | Milestone 1 Definition | Milestone 2 Enforcement | Status |
|---|---|---|---|
| **BR1** | Only one active (`PENDING` or `CONFIRMED`) booking per slot | Partial unique index `one_active_booking_per_slot` in `01_schema.sql` + `23505 -> 409 Conflict` in `booking.service.js` | **Aligned** |
| **BR2** | Allowed transitions: `PENDING -> CONFIRMED -> COMPLETED`, `PENDING\|CONFIRMED -> CANCELLED` | Frozen state map `ALLOWED_TRANSITIONS` + `validateTransition` in `bookingTransitions.js` + conditional `UPDATE ... WHERE status = ...` | **Aligned** |
| **BR3** | `CANCELLED` and `COMPLETED` bookings are final | Empty transition arrays `CANCELLED: []`, `COMPLETED: []` returning `409 Conflict` | **Aligned** |
| **BR4** | Students view/cancel only own bookings; Staff confirm/complete only bookings on own slots | Student ownership via `requireBookingOwner` & `WHERE user_id = $2`; Staff slot ownership via `assigned_staff_id === req.user.id` (`403 Forbidden`) and `GET /bookings/staff` | **Aligned** |
| **BR5** | Cancelled booking immediately frees the slot | Partial index excludes `CANCELLED`/`COMPLETED`; `slot.repository.js` `NOT EXISTS` filters only `PENDING`/`CONFIRMED` | **Aligned** |

---

## 3. Functional & Non-Functional Requirements Traceability

| ID | Requirement / Story | Milestone 2 Coverage | Notes / Milestone 3 Scope |
|---|---|---|---|
| **FR1 / US1** | Logged-in student views active services and filters open slots by service, staff, date; booked/inactive hidden | `GET /services`, `GET /slots`, `BrowsePage.jsx`, `slots.test.js` | **Complete** |
| **FR2 / US2** | Logged-in student cancels own `PENDING`/`CONFIRMED` booking; slot released | `PATCH /bookings/:id/cancel`, `DELETE /bookings/:id`, `MyBookingsPage.jsx`, `bookings.test.js`, `e2e.happy-path.test.js` | **Complete** |
| **FR3 / US3** | Staff create/update/delete own availability slots | Seeded via `02_seed.sql` for M2; staff view & confirm/complete via `GET /bookings/staff` & `StaffBookingsPage.jsx` | **Slot CRUD deferred to M3** (M1 scope explicitly split beta vs final project) |
| **FR4 / US4** | Authenticated student books open slot (`PENDING`), double-booking prevented | `POST /bookings`, `BookingPage.jsx`, `bookings.test.js` | **Complete** |
| **FR5 / US5** | Notifications on booking status transitions, never on invalid/rejected operations | `emitBookingStatusChanged` invoked only after DB commit; `notification.service.js`, `wsServer.js`, `NotificationsPage.jsx`, `notification.*.test.js` | **Complete** |
| **NFR1** | Student submits booking in at most 4 steps (`select service -> select slot -> review -> confirm`) | `BrowsePage` (service + slot) -> `BookingPage` (review + confirm) | **Complete** |
| **NFR2** | Atomic consistency so a slot is never shown free while actively booked | Enforced relationally in PostgreSQL via partial unique index + single-statement `INSERT`/`UPDATE` + `NOT EXISTS` slot query (avoids redundant mutable flag drift) | **Complete** (refined relational design) |
| **NFR3** | Modular backend responsibilities | Separate module files per domain + decoupled `EventEmitter` bus | **Complete** |
| **NFR4** | JWT auth, role access, resource ownership, hashed passwords | `bcrypt` (cost 12), HS256 JWT, `requireAuth`, `requireRole`, `requireBookingOwner`, `auth.test.js`, `ownership.test.js` | **Complete** |
| **NFR5** | Search performance (`< 2s` for 95% of requests at 100 concurrent users) | `backend/scripts/load-test.js` measures `/services` and `/slots` p95 latency with 100 concurrent workers and a 2-second threshold | **Measurement implemented; result pending a run with PostgreSQL available.** See [MILESTONE3_EVIDENCE.md](./MILESTONE3_EVIDENCE.md). |

The current Milestone 3 branch also tightens `/slots` query validation for positive safe integer IDs and real calendar dates. Validation is implemented in `backend/src/services/slot.service.js`; database-backed endpoint behavior remains covered by `backend/tests/slots.test.js`.

---

## 4. API Endpoints Alignment

| Milestone 1 Endpoint | Milestone 2 Implementation | Status & Alignment Notes |
|---|---|---|
| `GET /slots` (`200`, `400`, `401`) | `GET /slots` (`requireAuth`) | **Exact match** |
| `POST /bookings` (`201`, `400`, `401`, `403`, `404`, `409`) | `POST /bookings` (`requireAuth`, `requireRole('STUDENT')`) | **Exact match** |
| `DELETE /bookings/:id` (`200`, `401`, `403`, `404`, `409`) | Both `PATCH /bookings/:id/cancel` and `DELETE /bookings/:id` (`requireAuth`, `requireRole('STUDENT')`, `requireBookingOwner`) | **Aligned** — `PATCH /:id/cancel` reflects non-destructive state transition preserving booking history (`US2`), while `DELETE /:id` is also routed as an alias for strict M1 compatibility |
| Additional M2 endpoints | `POST /auth/login`, `GET /services`, `GET /bookings`, `GET /bookings/staff`, `GET /bookings/:id`, `PATCH /bookings/:id/confirm`, `PATCH /bookings/:id/complete`, `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `WS /ws` | Support complete beta workflow (SA, KT, AA, MA) |
