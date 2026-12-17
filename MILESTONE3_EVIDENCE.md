# Milestone 3 Evidence — MA

## Scope and status

MA coordinates integration, test evidence, performance measurement, README instructions, Git evidence, and final demonstration readiness. This checkout is `feature/ma-m3-testing-perf-docs` at `3515c84` and was refreshed from `origin/main` on 2026-12-18; `origin/main` reported already up to date. The MA integration work from `8f14e43` is included, together with the latest HK Milestone 3 validation commit `5df9f5b`.

| Deliverable | Evidence in this repository | Status in this environment |
|---|---|---|
| Integrated application workflow | `backend/tests/e2e.happy-path.test.js` drives login, browse, book, assigned-staff checks, confirmation, completion, notification delivery, cancellation, and slot reuse through HTTP, PostgreSQL, and WebSocket | Present; blocked at database setup because PostgreSQL is not listening on `localhost:5432` |
| Integration seams and unified errors | `backend/tests/integration.seams.test.js` checks booking events, staff ownership, staff schedule retrieval, and error mapping | Unit portion ran successfully |
| Backend suite | `cd backend && npm test` | Before adding the new slot unit suite, 5 suites passed and 6 database-backed suites failed during setup. Jest reported 138 passing and 79 failing tests because connections to `::1:5432` and `127.0.0.1:5432` were refused. The new 17-test slot suite passed separately; the full suite has not been rerun. |
| Frontend lint | `cd frontend && npm run lint` | Passed on 2026-12-18 |
| Real database integration | `backend/db/01_schema.sql`, `02_seed.sql`, and `03_notifications.sql`; database tests in `backend/tests/` | Not verified here; start PostgreSQL, apply the scripts in order, and rerun the suite |
| Slot query validation boundaries | `backend/tests/slot.service.test.js` | 17 unit tests passed on 2026-12-18; the full suite was not rerun after adding these tests |
| Performance requirement | NFR5: search p95 below 2 seconds at 100 concurrent workers | `backend/scripts/load-test.js` measures `/services` and `/slots`; not run because the backend database service is unavailable |
| Design patterns | Repository separation (`backend/src/repositories/`), booking state machine (`backend/src/utils/bookingTransitions.js`), and Observer/EventEmitter (`backend/src/events/bookingEvents.js`) | Present; pattern rationale is summarized below |
| Feature flag | Required team-wide by the assignment | No feature flag or ON/OFF tests were found in the reviewed repository. This remains an AA-owned integration gap and must be merged before final submission. |
| TDD evidence | Test and implementation commit ordering in the Git history | Examples below; the history demonstrates ordering for selected member slices, not every change |
| Git teamwork evidence | Merge commits #7 and #8 and feature commits in the checked-out history | Available locally; use GitHub PR pages during evaluation if reviewers require PR review threads |

## Running verification

Start PostgreSQL and create/seed the database using the three commands in the README. Then run:

```bash
cd backend
npm test
```

Start the backend in another terminal, then from the repository root run the load check:

```bash
node backend/scripts/load-test.js
```

It defaults to 500 requests, 100 concurrent workers, the seeded student demo account, and a 2,000 ms p95 target. Override with `BASE_URL`, `CONCURRENCY`, `REQUESTS`, `P95_TARGET_MS`, `STUDENT_EMAIL`, and `STUDENT_PASSWORD`. The script exits nonzero if any request fails or measured p95 is at or above the target. It reports client-observed latency from this machine; it is a simple local check, not a production capacity study or a statistically controlled benchmark. Record the machine, Node version, database version, database location, request count, concurrency, and output with the submission. Do not claim NFR5 passed until a real run meets the threshold.

## TDD and Git evidence

The checked-out history contains these test-before-implementation examples:

| Work | Test commit | Following implementation |
|---|---|---|
| SA authentication and ownership | `05862fd` — add authentication tests | `c0ae910` — implement authentication and authorization |
| AA notification reliability | `87abf38` — add notification tests | `c6c7e4a` — implement asynchronous notifications |
| HK browse API | `e36c2e9` — add browse tests | `4c1386f` — implement browse services and open slots |

Team integration is represented by merge commit `42d0b38` (PR #7), MA integration commit `8f14e43`, and merge commit `3515c84` (PR #8, HK Milestone 3 browse validation). The current history can be reviewed with `git log --graph --oneline --decorate --all`.

## Test-to-story traceability

| User story / rule | Test coverage | Technique |
|---|---|---|
| US1 / FR1 — student browses active services and open slots | `slots.test.js`; `slot.service.test.js` | PostgreSQL endpoint integration and service validation unit tests |
| US2 / BR5 — student cancels own booking and the slot becomes available | `bookings.test.js`; `ownership.test.js`; `e2e.happy-path.test.js` | PostgreSQL integration, ownership checks, and E2E |
| US4 / BR1 — student books an open slot and cannot double-book | `bookings.test.js`; `e2e.happy-path.test.js` | PostgreSQL integration, concurrent request test, and E2E |
| BR2 / BR3 — booking status transitions follow the state machine | `bookingTransitions.test.js`; `booking.service.test.js`; `bookings.test.js` | Unit and PostgreSQL integration |
| BR4 — only staff assigned to a slot can manage its booking | `integration.seams.test.js`; `e2e.happy-path.test.js` | Service seam unit test and E2E authorization test |
| FR5 — booking status changes persist and notify the student | `notifications.test.js`; `notification.async.test.js`; `notification.integration.test.js`; `e2e.happy-path.test.js` | Unit, PostgreSQL/WebSocket integration, and E2E |
| Security — unauthenticated and unauthorized requests receive 401/403 | `auth.test.js`; `ownership.test.js`; `bookings.test.js`; `e2e.happy-path.test.js` | PostgreSQL-backed endpoint and E2E tests |

## Evaluation limitations and next steps

The full backend suite and load test must be rerun on a machine where PostgreSQL is running and the schema, seed, and notification scripts have been applied. The E2E suite intentionally creates and removes test bookings and slots, so run it against the dedicated seeded development database described in the README. Preserve the actual test and load output as evaluation evidence. The two-window authenticated WebSocket walkthrough is a manual demonstration; automated WebSocket delivery is covered by the E2E test when its database is available.

## Pattern rationale and integration gap

The repository pattern keeps PostgreSQL queries inside repository modules so service rules can be tested independently. The booking state machine keeps valid status transitions in one declarative map, preventing controllers from inventing transitions. The Observer pattern uses the `EventEmitter` booking event bus so notification listeners can react to state changes without coupling notification persistence to booking services. These satisfy the assignment's two-pattern requirement with three visible examples. The feature-flag requirement is a separate team-owned item: no flag implementation or ON/OFF test was present in the checked-out source, so AA needs to add and demonstrate it before the team claims all milestone requirements are complete.
