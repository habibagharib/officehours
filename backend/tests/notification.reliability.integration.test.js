const http = require('http');
const jwt = require('jsonwebtoken');
const WebSocket = require('ws');
const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/db');
const { attachWebSocketServer, closeWebSocketServer, sendToUser } = require('../src/realtime/wsServer');
const { registerBookingNotificationListener, removeBookingNotificationListener } = require('../src/events/bookingEvents');
const { notifyBookingStatusChanged } = require('../src/services/notification.service');

const originalFlag = process.env.LIVE_NOTIFICATIONS_ENABLED;
let server, studentToken, staffToken;
const sockets = [];
const slotIds = [];
const bookingIds = [];
const url = () => `ws://localhost:${server.address().port}/ws`;

async function connect(token) {
  const socket = new WebSocket(`${url()}?token=${encodeURIComponent(token)}`);
  sockets.push(socket);
  const messages = [];
  socket.on('message', raw => messages.push(JSON.parse(raw.toString())));
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return { socket, messages };
}

async function disconnect(socket) {
  if (socket.readyState === WebSocket.CLOSED) return;
  await new Promise(resolve => {
    socket.once('close', resolve);
    socket.close();
  });
}

async function until(check) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('Timed out waiting for notification');
}

async function createPendingBooking() {
  const slot = await pool.query(
    `INSERT INTO availability_slots (service_id, assigned_staff_id, starts_at, ends_at)
     VALUES (1, 2, now() + interval '14 days', now() + interval '14 days 30 minutes')
     RETURNING id`
  );
  slotIds.push(slot.rows[0].id);
  const booking = await pool.query(
    `INSERT INTO bookings (user_id, slot_id, status)
     VALUES (1, $1, 'PENDING') RETURNING id`, [slotIds.at(-1)]
  );
  const id = booking.rows[0].id;
  bookingIds.push(id);
  return id;
}

async function inboxNotification(bookingId) {
  const res = await request(app).get('/notifications').set('Authorization', `Bearer ${studentToken}`);
  expect(res.status).toBe(200);
  return res.body.find(n => n.bookingId === bookingId && n.status === 'CONFIRMED');
}

async function confirm(bookingId) {
  const res = await request(app).patch(`/bookings/${bookingId}/confirm`)
    .set('Authorization', `Bearer ${staffToken}`);
  expect(res.status).toBe(200);
  expect(res.body.status).toBe('CONFIRMED');
}

beforeAll(async () => {
  studentToken = jwt.sign({ id: 1, role: 'STUDENT' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  staffToken = jwt.sign({ id: 2, role: 'STAFF' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  server = http.createServer(app);
  attachWebSocketServer(server);
  registerBookingNotificationListener();
  await new Promise(resolve => server.listen(0, resolve));
});

afterAll(async () => {
  if (originalFlag === undefined) delete process.env.LIVE_NOTIFICATIONS_ENABLED;
  else process.env.LIVE_NOTIFICATIONS_ENABLED = originalFlag;
  sockets.forEach(socket => socket.terminate());
  removeBookingNotificationListener();
  await closeWebSocketServer();
  if (server) await new Promise(resolve => server.close(resolve));
  if (bookingIds.length) await pool.query('DELETE FROM bookings WHERE id = ANY($1::int[])', [bookingIds]);
  if (slotIds.length) await pool.query('DELETE FROM availability_slots WHERE id = ANY($1::int[])', [slotIds]);
  await pool.end();
});

test('rejects unauthenticated WebSocket upgrades with 401', async () => {
  const socket = new WebSocket(url());
  sockets.push(socket);
  socket.on('error', () => {});
  const response = await new Promise(resolve => socket.once('unexpected-response', (_, res) => {
    res.resume();
    resolve(res.statusCode);
    socket.terminate();
  }));
  expect(response).toBe(401);
});

test('ON: staff confirmation pushes once to the owner, not another user; concurrent duplicates stay stored once', async () => {
  process.env.LIVE_NOTIFICATIONS_ENABLED = 'true';
  const student = await connect(studentToken);
  const staff = await connect(staffToken);
  const bookingId = await createPendingBooking();
  await confirm(bookingId);
  const notification = await until(() => inboxNotification(bookingId));
  await until(() => student.messages.find(m => m.notification?.id === notification.id));

  const duplicates = await Promise.all([
    notifyBookingStatusChanged({ userId: 1, bookingId, status: 'CONFIRMED' }),
    notifyBookingStatusChanged({ userId: 1, bookingId, status: 'CONFIRMED' })
  ]);
  expect(duplicates).toEqual([null, null]);
  const result = await pool.query(
    'SELECT COUNT(*)::int AS count FROM notifications WHERE booking_id=$1 AND status=$2',
    [bookingId, 'CONFIRMED']
  );
  expect(result.rows[0].count).toBe(1);

  // A barrier on each socket proves all earlier frames have been received.
  sendToUser(1, { type: 'barrier' });
  sendToUser(2, { type: 'barrier' });
  await until(() => student.messages.some(m => m.type === 'barrier') && staff.messages.some(m => m.type === 'barrier'));
  expect(student.messages.filter(m => m.notification?.id === notification.id)).toHaveLength(1);
  expect(staff.messages.filter(m => m.notification?.id === notification.id)).toHaveLength(0);
  await disconnect(student.socket);
  await disconnect(staff.socket);
});

test('OFF: booking still confirms and inbox gets the notification, but no WebSocket push', async () => {
  process.env.LIVE_NOTIFICATIONS_ENABLED = 'false';
  const student = await connect(studentToken);
  const bookingId = await createPendingBooking();
  await confirm(bookingId);
  const notification = await until(() => inboxNotification(bookingId));

  sendToUser(1, { type: 'barrier' });
  await until(() => student.messages.some(m => m.type === 'barrier'));
  expect(student.messages.some(m => m.notification?.id === notification.id)).toBe(false);
  await disconnect(student.socket);
});

test('offline owner can retrieve a persisted confirmation after reconnecting', async () => {
  process.env.LIVE_NOTIFICATIONS_ENABLED = 'true';
  const bookingId = await createPendingBooking();
  await confirm(bookingId);
  const stored = await until(() => inboxNotification(bookingId));
  const student = await connect(studentToken);
  expect(await inboxNotification(bookingId)).toEqual(stored);
  await disconnect(student.socket);
});

test('one broken WebSocket does not prevent a second window receiving a push', async () => {
  const first = await connect(studentToken);
  const second = await connect(studentToken);
  const send = jest.spyOn(WebSocket.prototype, 'send')
    .mockImplementationOnce(() => { throw new Error('Socket closed during send'); });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(sendToUser(1, { type: 'test-probe' })).toBe(1);
    await until(() => first.messages.some(m => m.type === 'test-probe') ||
      second.messages.some(m => m.type === 'test-probe'));
    expect(log).toHaveBeenCalledWith(
      'Notification WebSocket send failed:', 'Socket closed during send'
    );
  } finally {
    send.mockRestore();
    log.mockRestore();
    await disconnect(first.socket);
    await disconnect(second.socket);
  }
});
