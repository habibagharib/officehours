require('dotenv').config();

const http = require('http');
const WebSocket = require('ws');
const request = require('supertest');

const app = require('../src/app');
const pool = require('../src/config/db');
const {
  attachWebSocketServer,
  closeWebSocketServer
} = require('../src/realtime/wsServer');
const {
  registerBookingNotificationListener,
  removeBookingNotificationListener
} = require('../src/events/bookingEvents');

const TEST_DAY = '2032-06-15';
const originalFlag = process.env.LIVE_NOTIFICATIONS_ENABLED;

const waitForNotification = (socket, expectedBookingId, expectedStatus) =>
  new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('message', onMessage);
      reject(
        new Error(
          `Timed out waiting for ${expectedStatus} notification on booking ${expectedBookingId}`
        )
      );
    }, 5000);

    function onMessage(raw) {
      const data = JSON.parse(raw.toString());
      if (
        data.type === 'notification' &&
        data.notification?.bookingId === expectedBookingId &&
        data.notification?.status === expectedStatus
      ) {
        clearTimeout(timeout);
        socket.off('message', onMessage);
        resolve(data.notification);
      }
    }

    socket.on('message', onMessage);
  });

describe('E2E Happy Path & Integration Seams', () => {
  let server;
  let socket;
  let studentToken;
  let weberToken;
  let timToken;
  let primarySlotId;
  let cancelSlotId;

  beforeAll(async () => {
    process.env.LIVE_NOTIFICATIONS_ENABLED = 'true';
    const [studentLogin, weberLogin, timLogin] = await Promise.all([
      request(app)
        .post('/auth/login')
        .send({ email: 'student@guc.de', password: 'Student123!' }),
      request(app)
        .post('/auth/login')
        .send({ email: 'weber@guc.de', password: 'Staff123!' }),
      request(app)
        .post('/auth/login')
        .send({ email: 'tim@guc.de', password: 'Staff123!' })
    ]);

    expect(studentLogin.status).toBe(200);
    expect(weberLogin.status).toBe(200);
    expect(timLogin.status).toBe(200);

    studentToken = studentLogin.body.token;
    weberToken = weberLogin.body.token;
    timToken = timLogin.body.token;

    const slotsResult = await pool.query(
      `INSERT INTO availability_slots (service_id, assigned_staff_id, starts_at, ends_at)
       VALUES
         (1, 2, '${TEST_DAY}T10:00:00Z', '${TEST_DAY}T10:30:00Z'),
         (1, 2, '${TEST_DAY}T11:00:00Z', '${TEST_DAY}T11:30:00Z')
       RETURNING id`
    );

    primarySlotId = slotsResult.rows[0].id;
    cancelSlotId = slotsResult.rows[1].id;

    server = http.createServer(app);
    attachWebSocketServer(server);
    registerBookingNotificationListener();

    await new Promise((resolve) => server.listen(0, resolve));

    const { port } = server.address();
    socket = new WebSocket(`ws://localhost:${port}/ws?token=${studentToken}`);
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
  });

  afterAll(async () => {
    if (originalFlag === undefined) delete process.env.LIVE_NOTIFICATIONS_ENABLED;
    else process.env.LIVE_NOTIFICATIONS_ENABLED = originalFlag;
    if (socket) socket.terminate();
    removeBookingNotificationListener();
    await closeWebSocketServer();

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    const slotIds = [primarySlotId, cancelSlotId].filter(Boolean);
    if (slotIds.length > 0) {
      await pool.query(
        'DELETE FROM bookings WHERE slot_id = ANY($1::int[])',
        [slotIds]
      );
      await pool.query(
        'DELETE FROM availability_slots WHERE id = ANY($1::int[])',
        [slotIds]
      );
    }

    await pool.end();
  });

  test('login -> browse -> book -> confirm -> complete -> real-time notifications', async () => {
    // 1. Browse active services
    const servicesRes = await request(app).get('/services');
    expect(servicesRes.status).toBe(200);
    expect(servicesRes.body.every((s) => s.active)).toBe(true);

    // 2. Browse open slots for Academic Advising on TEST_DAY
    const slotsBefore = await request(app)
      .get(`/slots?serviceId=1&date=${TEST_DAY}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(slotsBefore.status).toBe(200);
    expect(slotsBefore.body.map((s) => s.id)).toContain(primarySlotId);

    // 3. Book slot -> creates PENDING booking and emits PENDING notification
    const createRes = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: primarySlotId });
    expect(createRes.status).toBe(201);
    expect(createRes.body.status).toBe('PENDING');

    const bookingId = createRes.body.id;
    const pendingNotif = await waitForNotification(socket, bookingId, 'PENDING');
    expect(pendingNotif.message).toMatch(/received/i);

    // 4. Booked slot is hidden from browse and rejected on duplicate POST
    const slotsAfter = await request(app)
      .get(`/slots?serviceId=1&date=${TEST_DAY}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(slotsAfter.body.map((s) => s.id)).not.toContain(primarySlotId);

    const dupRes = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: primarySlotId });
    expect(dupRes.status).toBe(409);

    // 5. Student GET /bookings includes enriched service/staff/slot fields
    const myBookingsRes = await request(app)
      .get('/bookings')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(myBookingsRes.status).toBe(200);
    const mine = myBookingsRes.body.find((b) => b.id === bookingId);
    expect(mine).toBeDefined();
    expect(mine.serviceName).toBe('Academic Advising');
    expect(mine.staffName).toBe('Dr. Weber');
    expect(mine.startsAt).toBeDefined();

    // 6. BR4: Unassigned staff (Tim TA) cannot confirm Dr. Weber's booking
    const wrongStaffRes = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${timToken}`);
    expect(wrongStaffRes.status).toBe(403);

    // 7. Assigned staff views GET /bookings/staff and confirms booking
    const staffSchedule = await request(app)
      .get('/bookings/staff')
      .set('Authorization', `Bearer ${weberToken}`);
    expect(staffSchedule.status).toBe(200);
    expect(staffSchedule.body.some((b) => b.id === bookingId && b.studentName === 'Sara Student')).toBe(true);

    const confirmPending = waitForNotification(socket, bookingId, 'CONFIRMED');
    const confirmRes = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${weberToken}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.status).toBe('CONFIRMED');

    const confirmedNotif = await confirmPending;
    expect(confirmedNotif.message).toMatch(/confirmed/i);

    // 8. Student reads and marks notification as read via REST API
    const notifListRes = await request(app)
      .get('/notifications')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(notifListRes.status).toBe(200);
    expect(notifListRes.body.some((n) => n.id === confirmedNotif.id && !n.isRead)).toBe(true);

    const markReadRes = await request(app)
      .patch(`/notifications/${confirmedNotif.id}/read`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(markReadRes.status).toBe(200);
    expect(markReadRes.body.isRead).toBe(true);

    // 9. Assigned staff completes booking and emits COMPLETED notification
    const completePending = waitForNotification(socket, bookingId, 'COMPLETED');
    const completeRes = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${weberToken}`);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.status).toBe('COMPLETED');
    await completePending;
  }, 15000);

  test('cancellation via DELETE /bookings/:id releases slot and sends CANCELLED notification', async () => {
    const createRes = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: cancelSlotId });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;

    await waitForNotification(socket, bookingId, 'PENDING');

    const cancelPending = waitForNotification(socket, bookingId, 'CANCELLED');
    const deleteRes = await request(app)
      .delete(`/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.status).toBe('CANCELLED');
    await cancelPending;

    const slotsAfterCancel = await request(app)
      .get(`/slots?serviceId=1&date=${TEST_DAY}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(slotsAfterCancel.status).toBe(200);
    expect(slotsAfterCancel.body.map((s) => s.id)).toContain(cancelSlotId);

    const rebookRes = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: cancelSlotId });
    expect(rebookRes.status).toBe(201);
  }, 15000);
});
