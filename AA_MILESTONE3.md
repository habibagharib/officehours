# AA — Milestone 3: Notifications and Feature Flag

Scope: Abdullah Abuelkheir (AA), Member 4. Continues the Milestone 2 notification work; the whole team's final milestone is still subject to integration and review.

Base: repository `habibagharib/officehours`, main commit `3515c846455e150cb03b5dbbc8113020ea862ae9`. No changes were made to main. The existing layered architecture and security rules are retained.

**Attribution:** The Milestone 3 additions, tests and documentation were prepared with OpenAI ChatGPT assistance on 18 December 2026 from the team's existing project. Review and understand the code before submission. This is disclosed because the course policy requires attribution for substantial generated code. Milestone 2 author/contribution records are unchanged.

## 1. What changed

| File | Responsibility |
|---|---|
| `backend/src/config/featureFlags.js` | Read a single flag, safely default to OFF. |
| `backend/src/events/bookingEvents.js` | Existing asynchronous EventEmitter listener; bounded persistence retry (maximum three attempts, 100 ms then 200 ms delay). |
| `backend/src/services/notification.service.js` | Store first, suppress duplicates, push only when enabled; isolate push failure. |
| `backend/src/realtime/wsServer.js` | Continue sending to other windows when one socket throws; log synchronous/callback/socket errors. |
| `backend/src/repositories/notification.repository.js` and `backend/db/03_notifications.sql` | Existing idempotency remains unchanged: unique (booking_id, status) and ON CONFLICT DO NOTHING. |
| `frontend/src/notificationTracker.js` | Track valid notification IDs, suppress repeated push-triggered refresh, detect new inbox records on polling/reconnect. |
| `frontend/src/useNotifications.js` | REST inbox refresh on push, reconnect and 15-second polling; update booking views only for new inbox IDs. |
| `frontend/src/NotificationsPage.jsx` | Clearly label socket connection and polling fallback. |
| `backend/tests/` and `frontend/tests/` | New flag, retry, failure, duplicate, real DB/socket and frontend tracker tests. |
| `backend/.env.example`, `README.md` | Configuration and test instructions. |

## 2. Mechanism (what to explain)

1. The booking service persists a valid booking transition before calling `emitBookingStatusChanged({userId, bookingId, status})`.
2. The event bus uses Node's EventEmitter and setImmediate, allowing notification processing independently of the booking response.
3. The notification service maps status to a message and calls the notification repository.
4. PostgreSQL stores one record per booking and status. Repeated events return null on conflict; the service sends no second push.
5. The feature flag controls WebSocket delivery. If enabled, the server sends a JSON message only to the authenticated booking owner's active sockets.
6. In the browser, a valid, previously unseen notification ID triggers a REST inbox refresh. The REST inbox is the authoritative source of notification/read state; the unread counter and booking view update from it.
7. Users who were offline, or whose pushes fail, can retrieve stored records on reconnect, manual refresh, or the next 15-second poll.

Flow: booking controller → booking service → booking repository/PostgreSQL → asynchronous booking event → notification service → notification repository/PostgreSQL → optional authenticated WebSocket → React dashboard → GET /notifications.

### APIs and message
- `PATCH /bookings/:id/confirm`: assigned staff confirms a pending booking.
- `GET /notifications`: owner's notification list (authenticated).
- `PATCH /notifications/:id/read`: owner's individual notification marked read.
- `PATCH /notifications/read-all`: authenticated user's notifications marked read.
- `/ws?token=<JWT>`: authenticated WebSocket upgrade; verified with HS256, sockets mapped by user ID.
- Message shape: `{ "type": "notification", "notification": { "id": 5, "userId": 1, "bookingId": 10, "status": "CONFIRMED", "message": "...", "isRead": false, "createdAt": "..." } }`.

## 3. Feature flag

In `backend/.env` set `LIVE_NOTIFICATIONS_ENABLED=true` or `false`. Restart the backend after editing the file. The flag is read on each notification at delivery time; only the exact value "true" enables push.

| Configuration | Booking transition | Database inbox | WebSocket notification push | Browser fallback |
|---|---|---|---|---|
| true | Works | Stored | Yes (if connected) | REST poll/reconnect |
| false | Works | Stored | No | REST poll/reconnect |
| Missing, invalid or unreadable | Works | Stored | No (safe default) | REST poll/reconnect |

The flag controls a feature, not permissions. It never allows an unauthorized user to perform a booking action or read another user's notification. The connection itself remains authenticated and may stay open in OFF mode; connection status is not a claim that push is enabled. Existing records remain available. Previously suppressed pushes are not replayed when the flag is turned ON.

## 4. Duplicate and failure handling

**Duplicate event:** PostgreSQL's unique constraint prevents concurrent duplicate inserts. The notification repository returns null on conflict; the service skips push. The UI also tracks message IDs, so a replay does not create multiple inbox cards or repeatedly trigger a refresh.

**Socket offline or send fails:** the notification has already been persisted. A failed send logs an error and does not roll back the completed booking or the inbox record. Failure of one connection does not prevent attempts to other windows. A connected client recovers from missed pushes through polling or reconnect. Socket acceptance is not a browser acknowledgement.

**Database failure before persistence:** the asynchronous listener tries up to three times. If all fail, the error is logged and booking state is not rolled back. This is best-effort recovery, not guaranteed delivery. Events are in-process and a crash/restart can lose pending events. A production improvement would be a transactional outbox and durable worker, with retries and monitored dead-letter handling.

**Limitations:** no exactly-once network guarantee or acknowledgement, no distributed queue, no replay of missed WebSocket frames, and no permanent recovery after exhausted retries. The REST booking state is authoritative even when notification events arrive out of order. Existing query-string JWT authentication is acceptable for local demo but production should use WSS and short-lived connection credentials and avoid token logging. The feature flag does not affect authorization.

## 5. Design patterns and code quality

- **Observer / publish-subscribe:** `bookingEvents.js` publishes status changes and registers a listener. The booking service does not directly implement notification storage or delivery. Other listeners could be added without modifying booking transition logic. Existing pattern retained and improved.
- **Repository:** `notification.repository.js` encapsulates SQL and database idempotency; service controls business logic independently from SQL. Existing pattern retained; mock repository tests exercise service behavior. Coordinate with KT to include these as already-applied patterns in the team report.
- **SRP:** separate flag reader, event listener, service, repository, transport and frontend tracker.
- **Imperative style:** retry loop, socket send loop and event handling.
- **Declarative style:** SQL unique constraint/queries, React JSX, functional ID comparison.

## 6. User stories and test traceability

| User story | Verification |
|---|---|
| US-AA1: As a student, I want to receive confirmation notifications so I can see my booking's status without refreshing manually. | `e2e.happy-path.test.js`, `notification.integration.test.js`, `notification.reliability.integration.test.js`, two-browser ON run. |
| US-AA2: As a platform operator, I want to disable live push without losing notification records, so the system can still operate if real-time delivery is unsuitable. | `featureFlags.test.js`, `notification.async.test.js`, real OFF integration, two-browser OFF run. |
| US-AA3: As a student, I want consistent notifications even if an event is delivered twice or my connection fails, so I am not confused by duplicates or missing updates. | `notification.retry.test.js`, async service tests, real duplicate/offline/broken socket tests, `notificationTracker.test.js`. |
| US-AA4: As a student, I want my notification inbox to be private so other users cannot access my notifications. | Real socket 401 and recipient isolation tests; existing owner-only mark-read unit tests. |

### Actual evidence
- All backend: **14 suites passed, 236 tests passed** using a fresh real PostgreSQL 19.0 database and all three existing SQL scripts.
- Frontend tracker: **3 passed**; ESLint and production build passed.
- Browser demo: two independent headless Chromium contexts, staff and student. Flag ON: CONFIRMED frame arrived and student inbox updated without a manual refresh (66 ms measured from click in this run). Flag OFF: no CONFIRMED frame, inbox updated via 15-second polling (14,022 ms). Single local observations, not a performance/load-test guarantee.
- Screenshots: [staff confirmation](docs/aa-evidence/staff-confirmed-on.png), [student live ON](docs/aa-evidence/student-live-on.png), [student recovery with OFF](docs/aa-evidence/student-polling-off.png).
- Run summary: [test-results.txt](docs/aa-evidence/test-results.txt).

### Test-first evidence
The flag, notification async/retry and tracker tests were written and executed before their implementations. The backend red run had 3 failed suites (6 failed, 8 passed actual executed tests; flag module absent); the frontend red run failed due to the absent tracker. The focused green run passed 26 tests; the final suite passed 236. The supplied Git patch contains the test-first commit before the implementation commit; actual local results above document red/green. These are AI-assisted development commits, not invented team code reviews.

## 7. How to run on your laptop

Follow the repository README and use a clean **local test database** with all three SQL scripts applied in order. Never reset a shared/production database. Install with `npm ci` in both directories. Set `DATABASE_URL`, `JWT_SECRET`, and `LIVE_NOTIFICATIONS_ENABLED=true` in `backend/.env`. Run `npm run dev` from backend, then `npm run dev` from frontend in a second terminal.

Run all automated backend tests:
```bash
cd backend
npm test
```

Focused AA unit tests (no running DB needed):
```bash
npm test -- --runTestsByPath tests/featureFlags.test.js tests/notification.async.test.js tests/notification.retry.test.js tests/notifications.test.js
```

Real database and WebSocket tests:
```bash
npm test -- --runTestsByPath tests/notification.integration.test.js tests/notification.reliability.integration.test.js tests/e2e.happy-path.test.js
```

Frontend checks from frontend:
```bash
node --test tests/notificationTracker.test.js
npm run lint
npm run build
```

## 8. Live demonstration (2 minutes)

1. Open `http://localhost:5173` in two browser windows (use an incognito window for one login if convenient).
2. Window 1: login as Dr. Weber, `weber@guc.de` / `Staff123!`. Open Staff Schedule.
3. Window 2: login as Sara Student, `student@guc.de` / `Student123!`. Browse Academic Advising and book an available future slot assigned to Dr. Weber. Seeded slots are relative to the date the seed ran; if they are stale, ask MA to prepare fresh local slots.
4. In the student window, open Notifications. Confirm the green "WebSocket connected" label; the PENDING notification should appear. Optionally open DevTools > Network > WS > Messages and select the /ws connection (do not expose the token).
5. In staff window, Refresh schedule, then click Confirm booking on the pending booking.
6. Point out the student's CONFIRMED message and unread counter updating automatically. Mark the notification as read.
7. For OFF: set LIVE_NOTIFICATIONS_ENABLED=false, restart the backend, and wait for both browsers to reconnect (or log in again). Create another fresh slot/booking. Confirm it as staff. No notification frame should arrive; the saved notification appears on Refresh or the next 15-second poll. Switch back to true and restart for the final demonstration.
8. Explain duplicate and failure handling and the safe default.

Optional: reproduce the recorded browser run using Python + Playwright and a fresh seeded DB; the test uses two independent contexts and actual frontend pages. Install Playwright separately (`pip install playwright`, `python -m playwright install chromium`). Start backend with flag ON and frontend on port 5173, then from repository root run `python docs/aa-evidence/browser-demo.py true docs/aa-evidence/recheck`. Restart backend with flag OFF using the same database and run `python docs/aa-evidence/browser-demo.py false docs/aa-evidence/recheck`. This script assumes fresh seed data when the ON run starts. CHROMIUM_PATH is optional if specifying a Chromium executable.

## 9. Individual discussion — suggested answers

**What did you do?** I improved the existing event-driven booking notification flow and frontend. I added a feature flag for WebSocket push, bounded retries for notification persistence failures, duplicate-ID protection in the frontend and socket failure isolation. I kept notifications persisted in PostgreSQL so users can retrieve them through the REST inbox even if push is disabled or fails.

**Why asynchronous?** Booking requests should not wait for notification I/O. The booking is persisted first and EventEmitter schedules independent processing via setImmediate.

**What if a notification is delivered twice?** The unique database key prevents two records for one booking/status, ON CONFLICT DO NOTHING returns null and skips duplicate push; the frontend tracks IDs and refreshes the authoritative list rather than appending duplicate cards.

**What if delivery fails?** A stored notification survives failed push. Reconnect or polling recovers it. A persistence failure triggers up to three attempts; after that it is logged, and a crash can lose in-memory work. A durable outbox is a future improvement.

**Why default OFF?** Unexpected or unavailable settings cannot accidentally activate live push. The inbox and booking functions remain available, and no security permission changes.

**How did you prove it?** Through unit, real DB/socket integration, existing E2E and two-browser tests; 236 backend and 3 frontend tests passed. Demonstrate staff confirmation while the student watches Notifications, flag OFF fallback, and explain the traced test files.

## 10. Team handoff

The shared GitHub integration denied branch creation (HTTP 403). No remote changes or pull request were made. Apply the provided patch on a new branch from the verified base, then push and open a PR for review. Do not copy the full ZIP over a teammate's current branch. MA should integrate, review and collect genuine PR/code review evidence before final submission. The provided laptop demo is reproducible; AA still needs to practise it and explain the code personally.
