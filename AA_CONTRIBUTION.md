# Milestone 2 - AA Contribution

Author: Abdullah Abuelkheir (AA)
Branch: feature/aa-notifications-frontend

## 1. Implemented Features

- Booking review and confirmation frontend.
- My Bookings page with booking status and cancellation controls.
- Notifications page with unread notification counter.
- Mark individual and all notifications as read.
- Asynchronous booking status event processing.
- Authenticated WebSocket communication.
- Persistent PostgreSQL notification storage.
- Duplicate notification prevention.
- Notification ownership validation.
- Automatic WebSocket reconnection.

## 2. SOLID Principles

### Single Responsibility Principle (SRP)

The notification implementation separates responsibilities:

- notification.controller.js handles HTTP requests.
- notification.service.js handles notification business logic.
- notification.repository.js handles database operations.
- bookingEvents.js handles asynchronous events.
- wsServer.js handles WebSocket connections.
- React components handle individual user interface pages.

This separation improves maintainability and testability.

### Open/Closed Principle (OCP)

The event-driven architecture allows additional event listeners
to be introduced without modifying the booking workflow.

New notification messages can be added to the status-message
mapping without rewriting the notification processing function.

### Dependency Inversion Principle (DIP)

The event listener supports dependency injection through its
handler parameter. This allows different notification handlers
to be supplied during testing.

The notification service also separates persistence and delivery
through repository and WebSocket modules.

Full dependency inversion is not implemented because some
dependencies are imported directly.

## 3. Programming Paradigms

### Asynchronous Programming

The implementation uses async/await, Promises and setImmediate().

Booking status events are processed asynchronously so notification
persistence and delivery do not block the booking response.

### Event-Driven Programming

Node.js EventEmitter publishes booking status change events.
The notification listener processes those events and delivers
notifications through WebSockets.

This reduces coupling between booking and notification logic.

### Functional Programming

The buildNotificationMessage function maps booking statuses to
messages without modifying external state.

Object.freeze protects the status-message mapping.

React uses map(), filter(), and functional state updates to
process collections and render notifications.

### Declarative Programming

React JSX describes the user interface based on component state.

The UI automatically updates when booking or notification state
changes.

SQL queries declaratively describe database operations.

### Object-Oriented Programming

Custom ValidationError, ForbiddenError and NotFoundError classes
extend the JavaScript Error class.

These classes support consistent error handling.

## 4. Testing and Quality Assurance

Test-driven development was demonstrated by committing failing
notification message tests before implementing the required function.

Notification-specific tests:
- 5 notification message unit tests.
- 7 notification service unit tests.
- 1 real integration test.

Final backend regression results:
- Test suites: 6 passed, 6 total.
- Tests: 33 passed, 33 total.
- Failed tests: 0.

The independent integration test verified:
- Real PostgreSQL persistence.
- Asynchronous event processing.
- Authenticated WebSocket delivery.
- Notification retrieval through the REST API.
- Marking a notification as read.

The frontend production build also completed successfully.

Manual verification:
- Student login.
- Browse available slots.
- Booking review page.
- Notifications page.
- Authenticated WebSocket connection.

## 5. Security and Reliability

- JWT authentication protects notification endpoints.
- Notification ownership is checked before updates.
- Notification queries are filtered by authenticated user ID.
- Parameterized SQL queries reduce SQL injection risk.
- Database uniqueness constraints prevent duplicate notifications.
- Notifications remain stored when users are offline.
- The frontend reconnects after WebSocket disconnection.

## 6. Integration Contract

The booking backend should publish an event after a successful
booking creation or status update and database commit.

Import:

const { emitBookingStatusChanged } =
  require('../events/bookingEvents');

Example:

emitBookingStatusChanged({
  userId: booking.user_id,
  bookingId: booking.id,
  status: booking.status
});

The user ID must identify the booking owner.

Supported statuses:
PENDING, CONFIRMED, CANCELLED, COMPLETED.

Notification endpoints:
GET /notifications
PATCH /notifications/:id/read
PATCH /notifications/read-all

WebSocket endpoint:
/ws

Provisional booking frontend API contract:
POST /bookings
GET /bookings
PATCH /bookings/:id/cancel

These booking endpoints require confirmation during team
integration.

## 7. Setup and Verification

Apply backend/db/03_notifications.sql to the local database
after the base schema has been created.

The integration test requires PostgreSQL, the seeded database
and valid backend environment configuration.

Run backend tests:

cd backend
npm test

Build frontend:

cd frontend
npm run build

## 8. Known Limitations

- Complete booking creation and cancellation testing depends
  on the booking backend implemented by KT.
- In-memory events may be lost if the server crashes before
  notification persistence.
- Failed event processing is logged but not automatically retried.
- A durable message queue or transactional outbox would improve
  reliability in a future milestone.
- Production WebSocket authentication should avoid exposing
  reusable JWT tokens in URL query parameters.
- Production deployment should use HTTPS and WSS.
- Full browser-based notification delivery testing remains
  part of final team integration.

## 9. Git Evidence

7b07c4f - Notification database schema
87abf38 - Notification tests before implementation
c6c7e4a - Asynchronous notification backend
6f46a97 - Booking and notifications frontend
30311fc - Real notification integration test
