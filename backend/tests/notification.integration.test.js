const http = require('http');
const jwt = require('jsonwebtoken');
const WebSocket = require('ws');
const request = require('supertest');

const app = require('../src/app');
const pool = require('../src/config/db');

const {
  attachWebSocketServer,
  closeWebSocketServer
} = require('../src/realtime/wsServer');

const {
  emitBookingStatusChanged,
  registerBookingNotificationListener,
  removeBookingNotificationListener
} = require('../src/events/bookingEvents');

let server;
let socket;
let bookingId;
let token;
const originalFlag = process.env.LIVE_NOTIFICATIONS_ENABLED;

beforeAll(async () => {
  process.env.LIVE_NOTIFICATIONS_ENABLED = 'true';
  const result = await pool.query(
    `INSERT INTO bookings (user_id, slot_id, status, price)
     VALUES (1, 2, 'CANCELLED', 0)
     RETURNING id`
  );

  bookingId = result.rows[0].id;

  token = jwt.sign(
    { id: 1, role: 'STUDENT' },
    process.env.JWT_SECRET,
    { expiresIn: '5m' }
  );

  server = http.createServer(app);

  attachWebSocketServer(server);
  registerBookingNotificationListener();

  await new Promise(resolve => server.listen(0, resolve));
});

afterAll(async () => {
  if (originalFlag === undefined) delete process.env.LIVE_NOTIFICATIONS_ENABLED;
  else process.env.LIVE_NOTIFICATIONS_ENABLED = originalFlag;
  if (socket) socket.terminate();

  removeBookingNotificationListener();
  await closeWebSocketServer();

  if (server) {
    await new Promise(resolve => server.close(resolve));
  }

  if (bookingId) {
    await pool.query(
      'DELETE FROM bookings WHERE id = $1',
      [bookingId]
    );
  }

  await pool.end();
});

test('delivers and stores a booking notification', async () => {
  const port = server.address().port;

  socket = new WebSocket(
    `ws://localhost:${port}/ws?token=${token}`
  );

  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });

  const received = new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Notification delivery timed out')),
      5000
    );

    socket.once('message', data => {
      clearTimeout(timeout);
      resolve(JSON.parse(data.toString()));
    });
  });

  emitBookingStatusChanged({
    userId: 1,
    bookingId,
    status: 'CANCELLED'
  });

  const event = await received;

  expect(event.type).toBe('notification');
  expect(event.notification.bookingId).toBe(bookingId);
  expect(event.notification.status).toBe('CANCELLED');

  const response = await request(app)
    .get('/notifications')
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(200);

  const notification = response.body.find(
    n => n.bookingId === bookingId
  );

  expect(notification).toBeDefined();
  expect(notification.isRead).toBe(false);

  const updated = await request(app)
    .patch(`/notifications/${notification.id}/read`)
    .set('Authorization', `Bearer ${token}`);

  expect(updated.status).toBe(200);
  expect(updated.body.isRead).toBe(true);
}, 15000);
