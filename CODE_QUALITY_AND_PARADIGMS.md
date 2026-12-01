# Code Quality, SOLID Principles & Programming Paradigms (Milestone 2)

This document consolidates the code-quality, separation of concerns, SOLID principles, TDD evidence, and imperative/declarative programming paradigms applied by all five members across the **OfficeHours** platform.

---

## 1. HK — Foundation & Browse (`feature/foundation-browse`, `feature/browse-api`, `feature/browse-page`)

- **Separation of Concerns & SOLID:** Follows the Milestone 1 layered backend (`routes -> controllers -> services -> repositories`): [service.controller.js](./backend/src/controllers/service.controller.js) and [slot.controller.js](./backend/src/controllers/slot.controller.js) handle HTTP only, [catalog.service.js](./backend/src/services/catalog.service.js) and [slot.service.js](./backend/src/services/slot.service.js) own validation and logic, and [service.repository.js](./backend/src/repositories/service.repository.js) and [slot.repository.js](./backend/src/repositories/slot.repository.js) contain SQL only (**SRP**). Services depend on repository functions rather than raw database connections (**DIP**), and adding filters (`staffId`, `date`) touches only service and repository without modifying controllers (**OCP**).
- **Declarative Style:** SQL filtering (`WHERE`, `NOT EXISTS`) in [slot.repository.js](./backend/src/repositories/slot.repository.js), `.map()` transformations in [BrowsePage.jsx](./frontend/src/BrowsePage.jsx) and [slots.test.js](./backend/tests/slots.test.js), and React JSX rendering UI from state.
- **Imperative Style:** Step-by-step validation (`toIntOrNull`, `toDateOrNull`) throwing `ValidationError` on the first invalid query value in [slot.service.js](./backend/src/services/slot.service.js), plus the `useEffect` async fetch sequence with cancellation guard in [BrowsePage.jsx](./frontend/src/BrowsePage.jsx).
- **Testing, TDD & DB Integrity:** [slots.test.js](./backend/tests/slots.test.js) was committed in `e36c2e9` before the browse implementation in `4c1386f`, verified against PostgreSQL (open slots, booked hidden, inactive hidden, empty result, `400` invalid date). The partial unique index `one_active_booking_per_slot` in [01_schema.sql](./backend/db/01_schema.sql) enforces BR1 in the database.

---

## 2. SA — Security Basics (`feature/security-auth`, [SECURITY_NOTES.md](./SECURITY_NOTES.md))

- **Separation of Concerns & SOLID:** [auth.routes.js](./backend/src/routes/auth.routes.js), [auth.controller.js](./backend/src/controllers/auth.controller.js), [auth.service.js](./backend/src/services/auth.service.js), [user.repository.js](./backend/src/repositories/user.repository.js), and [ownership.repository.js](./backend/src/repositories/ownership.repository.js) maintain strict single responsibilities (**SRP**). Authentication (`requireAuth`), role checks (`requireRole`), and booking ownership (`requireBookingOwner`) are standalone Express middleware, letting routes adopt security policies without modifying existing middleware (**OCP**).
- **Declarative Style:** `allowedRoles.includes(req.user.role)` in [role.middleware.js](./backend/src/middleware/role.middleware.js), parameterized SQL queries in `user.repository.js` and `ownership.repository.js`, and conditional rendering in [App.jsx](./frontend/src/App.jsx) based on `auth`.
- **Imperative Style:** Sequential credential validation, `bcrypt.compare`, and `jwt.sign` in [auth.service.js](./backend/src/services/auth.service.js), plus explicit guard clauses returning `400`, `401`, `403`, or `404` in [auth.middleware.js](./backend/src/middleware/auth.middleware.js) and [ownership.middleware.js](./backend/src/middleware/ownership.middleware.js).
- **Security & TDD:** Auth tests were committed in `05862fd` before the implementation in `c0ae910`. Passwords use cost-12 bcrypt hashes, JWTs use HS256 with 1-hour expiry, secrets are read from `.env`, and the frontend stores JWTs in React memory rather than `localStorage`.

---

## 3. KT — Booking Workflow (`feature/booking-workflow`, summarized from code & tests)

- **Separation of Concerns & SOLID:** Booking logic is split cleanly across [bookings.routes.js](./backend/src/routes/bookings.routes.js) (routing, auth, role, ownership, ID validation), [booking.controller.js](./backend/src/controllers/booking.controller.js) (HTTP params/status), [booking.service.js](./backend/src/services/booking.service.js) (business rules & PostgreSQL conflict translation), [booking.repository.js](./backend/src/repositories/booking.repository.js) (SQL queries), and [bookingTransitions.js](./backend/src/utils/bookingTransitions.js) (pure state machine) (**SRP**). Transition rules live in a frozen state map (`ALLOWED_TRANSITIONS`) so adding or adjusting allowed statuses does not rewrite controller or SQL handlers (**OCP**). [booking.service.test.js](./backend/tests/booking.service.test.js) mocks `booking.repository.js` to unit-test all service rules in isolation (**DIP**).
- **Declarative Style:** Frozen state-transition table `ALLOWED_TRANSITIONS` and `.includes()` checks in [bookingTransitions.js](./backend/src/utils/bookingTransitions.js), alongside declarative SQL guards (`INSERT ... SELECT ... WHERE sv.active = true AND s.starts_at > now()`, `UPDATE ... WHERE id = $1 AND status = 'PENDING'`) in [booking.repository.js](./backend/src/repositories/booking.repository.js).
- **Imperative Style:** Guard clauses (`validateId`, slot active/future checks, `try/catch` translating PostgreSQL unique-violation code `23505` on `one_active_booking_per_slot` into `ConflictError`) in [booking.service.js](./backend/src/services/booking.service.js), and `validateBookingId` middleware in [bookings.routes.js](./backend/src/routes/bookings.routes.js).
- **Testing:** [bookingTransitions.test.js](./backend/tests/bookingTransitions.test.js), [booking.service.test.js](./backend/tests/booking.service.test.js), and [bookings.test.js](./backend/tests/bookings.test.js) verify every transition, `401`/`403`/`404`/`409` status, slot release upon cancellation, and simultaneous race conditions (`Promise.all`).

---

## 4. AA — Notifications & Frontend (`feature/aa-notifications-frontend`, [AA_CONTRIBUTION.md](./AA_CONTRIBUTION.md))

- **Separation of Concerns & SOLID:** [notification.controller.js](./backend/src/controllers/notification.controller.js), [notification.service.js](./backend/src/services/notification.service.js), [notification.repository.js](./backend/src/repositories/notification.repository.js), [bookingEvents.js](./backend/src/events/bookingEvents.js), [wsServer.js](./backend/src/realtime/wsServer.js), and the React views ([BookingPage.jsx](./frontend/src/BookingPage.jsx), [MyBookingsPage.jsx](./frontend/src/MyBookingsPage.jsx), [NotificationsPage.jsx](./frontend/src/NotificationsPage.jsx)) each focus on one concern (**SRP**). The EventEmitter pattern and frozen `messages` map allow adding listeners or statuses without altering the booking workflow (**OCP**), and `registerBookingNotificationListener(handler)` supports dependency injection in tests (**DIP**).
- **Declarative Style:** Frozen status-message map (`buildNotificationMessage`), SQL idempotent insert (`ON CONFLICT (booking_id, status) DO NOTHING`) in [03_notifications.sql](./backend/db/03_notifications.sql) and `notification.repository.js`, `.map()`/`.filter()` transformations, and React state-driven JSX.
- **Imperative Style:** Validation and ownership guard clauses in `notification.service.js`, WebSocket HTTP `upgrade` JWT validation and reconnect loop in `wsServer.js` and [useNotifications.js](./frontend/src/useNotifications.js), plus `setImmediate` event scheduling in `bookingEvents.js`.
- **Reliability & TDD:** Failing notification unit tests (`87abf38`) were committed before implementation (`c6c7e4a`). Duplicate delivery is blocked at the database level via `UNIQUE (booking_id, status)`, preventing duplicate WebSocket pushes, while offline users retrieve persisted notifications via `GET /notifications`.

---

## 5. MA — System Integration, Quality Consistency & E2E Verification (`feature/integration-m2`)

- **Separation of Concerns & SOLID:**
  - Unified [errorHandler.js](./backend/src/middleware/errorHandler.js) using a declarative `ERROR_STATUS_MAP` covering `ValidationError` (`400`), `ForbiddenError` (`403`), `NotFoundError` (`404`), and `ConflictError` (`409`) (**OCP**).
  - Refactored `confirmBooking` and `completeBooking` in [booking.service.js](./backend/src/services/booking.service.js) to share a single `transitionStaffBooking` helper and `notifyBookingChange` emitter wrapper, enforcing BR4 staff-slot ownership without duplicating transition logic or coupling repositories to events (**SRP / DRY**).
  - Extracted [useBookingList.js](./frontend/src/useBookingList.js) so [MyBookingsPage.jsx](./frontend/src/MyBookingsPage.jsx) and [StaffBookingsPage.jsx](./frontend/src/StaffBookingsPage.jsx) share stale-request-safe async loading rather than duplicating fetch effects, and resolved ESLint `react-hooks/set-state-in-effect` errors.
- **Declarative & Imperative Balance:** Declarative `ERROR_STATUS_MAP` lookup, joined SQL projections (`findBookingsByUserId`, `findBookingsByStaffId`), and `aria-current="page"` navigation state in [App.jsx](./frontend/src/App.jsx), paired with imperative BR4 authorization guards and sequential end-to-end assertions in [e2e.happy-path.test.js](./backend/tests/e2e.happy-path.test.js).
- **Integration & Verification:** Added [integration.seams.test.js](./backend/tests/integration.seams.test.js) and [e2e.happy-path.test.js](./backend/tests/e2e.happy-path.test.js), bringing the backend suite to **11 suites / 217 passing tests** against real PostgreSQL + WebSockets, alongside a clean `npm run lint` and `npm run build` on the frontend.
