# Milestone 3 Laptop Demo and Verification Script

Follow this script during the live Milestone 3 evaluation to demonstrate the integrated end-to-end happy path, security controls, real-time notifications, performance evidence, and automated tests.

---

## 1. Pre-Demo Checklist (Before Entering the Room)

1. Confirm PostgreSQL is running on `localhost:5432` and `officehours` is seeded cleanly:
   - Tables present: `users`, `services`, `availability_slots`, `bookings`, `notifications`.
   - Seeded future slots exist on tomorrow (`+1 day` at `10:00` for Academic Advising, open) and `+2 days` (`14:00` and `15:00` for Thesis Meeting, open).
2. Confirm `backend/.env` contains `DATABASE_URL` and `JWT_SECRET`.
3. Start the backend in Terminal 1:
   ```bash
   cd backend
   npm run dev
   ```
   Verify output: `API running on http://localhost:3000`.
4. Start the frontend in Terminal 2:
   ```bash
   cd frontend
   npm run dev
   ```
   Verify Vite is serving `http://localhost:5173`.
5. Open **two browser windows** side-by-side:
   - **Window A (Normal):** `http://localhost:5173` (for Student)
   - **Window B (Incognito/Private):** `http://localhost:5173` (for Staff — avoids sharing session state)
6. Run the backend suite and frontend lint/build in advance. Keep the output available; the database-backed tests require PostgreSQL and all three SQL scripts applied:
   ```bash
   cd backend && npm test
   cd ../frontend && npm run lint && npm run build
   ```
7. Run the Milestone 3 search performance check with the backend running:
   ```bash
   node backend/scripts/load-test.js
   ```
   Record the machine, Node/PostgreSQL versions, and measured p95. The requirement is p95 below 2 seconds at 100 concurrent workers. Do not report a pass unless the actual output meets it.

---

## 2. Live Walkthrough (3–4 Minutes)

### Step 1 — Student Login & Browse (HK + SA)
1. In **Window A**, sign in as **Student**:
   - Email: `student@guc.de`
   - Password: `Student123!`
2. Show the **Browse** page:
   - Open the **Service** dropdown: point out that only active services (**Academic Advising**, **Thesis Meeting**) appear; inactive **Lab Help** is hidden (FR1).
   - Select **Academic Advising** (and optionally select tomorrow's date): show only the open `10:00` slot with **Dr. Weber** appears (the `11:00` seeded `CONFIRMED` slot is hidden).
   - Select a date with no slots (e.g. next month) to show `"No slots available."` (US1), then clear the date back.

### Step 2 — 4-Step Booking Creation (NFR1 + KT)
1. Click **Select** on the `10:00` Academic Advising slot -> lands on **Review your booking** (`BookingPage`).
2. Click **Confirm booking request** -> redirects to **My Bookings**, showing the new booking with status **`PENDING`**.
3. Switch briefly to **Browse** and select **Academic Advising** again -> confirm the `10:00` slot is no longer listed (BR1 double-booking prevention).
4. Point out **Notifications (1)** in the top bar (or open **Notifications** to show live WebSocket status `"Live updates connected"` and the `PENDING` message).

### Step 3 — Staff Confirmation & Real-Time Notification (KT + AA + MA)
1. In **Window B (Incognito)**, sign in as **Staff**:
   - Email: `weber@guc.de`
   - Password: `Staff123!`
2. On **Staff Schedule**, point out Sara Student's `PENDING` Academic Advising booking.
3. Click **Confirm booking** -> status immediately updates to **`CONFIRMED`**.
4. Look at **Window A (Student)** without refreshing:
   - The **Notifications** counter increments automatically via WebSocket (`/ws`).
   - Open **My Bookings** -> status updated to **`CONFIRMED`**.
   - Open **Notifications** -> shows `"Your booking has been confirmed."`; click **Mark as read**.
5. *(Optional)* In **Window B**, click **Mark completed** -> status updates to **`COMPLETED`** and Student receives the `COMPLETED` notification (confirming `COMPLETED` cannot be cancelled or re-confirmed).

### Step 4 — Cancellation & Slot Release (BR5 + US2)
1. In **Window A (Student)**, book an open **Thesis Meeting** slot -> go to **My Bookings** -> click **Cancel booking** and confirm.
2. Status updates to **`CANCELLED`** (preserved in history) and the student receives a `CANCELLED` notification.
3. Open **Browse** -> select **Thesis Meeting** -> show the cancelled slot is immediately open again (BR5).

---

## 3. Security & Automated Test Verification (1–2 Minutes)

Run the full automated suite in a terminal to demonstrate TDD, security (`401`/`403`/ownership), transition guards, DB integration, and E2E verification:

```bash
cd backend
npm test
```

Highlight the test suites:
- `auth.test.js` & `ownership.test.js`: `401` unauthenticated, `403` wrong role / wrong student booking owner.
- `slots.test.js`: FR1/US1 filtering against real PostgreSQL.
- `bookingTransitions.test.js`, `booking.service.test.js`, `bookings.test.js`: valid/invalid status transitions, BR1 concurrent race condition tests (`Promise.all` -> `[201, 409]`), cancellation slot release.
- `notifications.test.js`, `notification.async.test.js`, `notification.integration.test.js`: idempotent DB duplicate protection (`UNIQUE (booking_id, status)`) and real WebSocket delivery.
- `e2e.happy-path.test.js`: full `login -> browse -> book -> BR4 staff-check -> confirm -> complete -> WebSocket notifications` and `DELETE /bookings/:id` slot release.

*(Optional quick `curl` 401/403 check if requested by evaluator)*:
```bash
curl -i http://localhost:3000/slots
```
Returns `401 Unauthorized`.

See [MILESTONE3_EVIDENCE.md](./MILESTONE3_EVIDENCE.md) for commit-based TDD/Git evidence and the current database verification status.
