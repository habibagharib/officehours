require('dotenv').config();

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const pool = require('../src/config/db');

let studentToken;
let staffToken;
let studentId;
let slotId;

beforeAll(async () => {
  const login = await request(app)
    .post('/auth/login')
    .send({
      email: 'student@guc.de',
      password: 'Student123!'
    });

  expect(login.status).toBe(200);

  studentToken = login.body.token;
  studentId = jwt.decode(studentToken).id;

  staffToken = jwt.sign(
    { id: 2, role: 'STAFF' },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  const result = await pool.query(`
    INSERT INTO availability_slots
      (service_id, assigned_staff_id, starts_at, ends_at)
    VALUES
      (1, 2, now() + interval '1 day',
       now() + interval '1 day 30 minutes')
    RETURNING id
  `);

  slotId = result.rows[0].id;
});

afterEach(async () => {
  if (slotId) {
    await pool.query(
      'DELETE FROM bookings WHERE slot_id = $1',
      [slotId]
    );
  }
});

afterAll(async () => {
  if (slotId) {
    await pool.query(
      'DELETE FROM bookings WHERE slot_id = $1',
      [slotId]
    );

    await pool.query(
      'DELETE FROM availability_slots WHERE id = $1',
      [slotId]
    );
  }

  await pool.end();
});

describe('POST /bookings', () => {
  test('creates a PENDING booking', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
    expect(res.body.slot_id).toBe(slotId);
    expect(res.body.user_id).toBe(studentId);
  });

  test('prevents double-booking', async () => {
    const first = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(second.status).toBe(409);
  });

  test('prevents simultaneous double-booking', async () => {
    const responses = await Promise.all([
      request(app)
        .post('/bookings')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ slotId }),

      request(app)
        .post('/bookings')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ slotId })
    ]);

    const statuses = responses.map(res => res.status).sort();

    expect(statuses).toEqual([201, 409]);
  });

  test('returns 400 for an invalid slot ID', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: -1 });

    expect(res.status).toBe(400);
  });

  test('returns 400 when slot ID is missing', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});

    expect(res.status).toBe(400);
  });

  test('returns 404 for a nonexistent slot', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId: 2147483647 });

    expect(res.status).toBe(404);
  });

  test('returns 401 without authentication', async () => {
    const res = await request(app)
      .post('/bookings')
      .send({ slotId });

    expect(res.status).toBe(401);
  });

  test('returns 403 for staff users', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ slotId });

    expect(res.status).toBe(403);
  });

  test('ignores user ID, price and status from request body', async () => {
    const res = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        slotId,
        userId: 2,
        user_id: 2,
        status: 'CONFIRMED',
        price: 999
      });

    expect(res.status).toBe(201);
    expect(res.body.user_id).toBe(studentId);
    expect(res.body.status).toBe('PENDING');

    const result = await pool.query(
      `SELECT sv.base_price
       FROM services sv
       JOIN availability_slots s ON s.service_id = sv.id
       WHERE s.id = $1`,
      [slotId]
    );

    expect(res.body.price).toBe(result.rows[0].base_price);
  });
});


describe('PATCH /bookings/:id/confirm', () => {

  let bookingId;

  beforeEach(async () => {
    const response = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(response.status).toBe(201);

    bookingId = response.body.id;
  });

  // 1. Successful confirmation
  test('allows staff to confirm a PENDING booking', async () => {
    const res = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.id).toBe(bookingId);

    const result = await pool.query(
      'SELECT status FROM bookings WHERE id = $1',
      [bookingId]
    );

    expect(result.rows[0].status).toBe('CONFIRMED');
  });

  // 2. Missing authentication
  test('returns 401 without authentication', async () => {
    const res = await request(app)
      .patch(`/bookings/${bookingId}/confirm`);

    expect(res.status).toBe(401);
  });

  // 3. Unauthorized role
  test('returns 403 when a student attempts confirmation', async () => {
    const res = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(403);
  });

  // 4. Invalid booking ID
  test('returns 400 for an invalid booking ID', async () => {
    const res = await request(app)
      .patch('/bookings/-1/confirm')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(400);
  });

  // 5. Nonexistent booking
  test('returns 404 for a nonexistent booking', async () => {
    const res = await request(app)
      .patch('/bookings/2147483647/confirm')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(404);
  });

  // 6. Already confirmed
  test('returns 409 when confirming an already confirmed booking', async () => {
    const first = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(first.status).toBe(200);

    const second = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(second.status).toBe(409);
  });

  // 7. Cancelled or completed bookings
  test.each([
    'CANCELLED',
    'COMPLETED'
  ])('returns 409 when confirming a %s booking', async (status) => {

    await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2',
      [status, bookingId]
    );

    const res = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(409);
  });

  // 8. Concurrent confirmations
  test('allows only one simultaneous confirmation', async () => {
    const responses = await Promise.all([
      request(app)
        .patch(`/bookings/${bookingId}/confirm`)
        .set('Authorization', `Bearer ${staffToken}`),

      request(app)
        .patch(`/bookings/${bookingId}/confirm`)
        .set('Authorization', `Bearer ${staffToken}`)
    ]);

    const statuses = responses.map(res => res.status).sort();

    expect(statuses).toEqual([200, 409]);
  });
});


describe('PATCH /bookings/:id/cancel', () => {

  let bookingId;
  let otherStudentId;
  let otherStudentToken;

  beforeAll(async () => {
    const result = await pool.query(
      `INSERT INTO users (
         name,
         email,
         password_hash,
         role
       )
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [
        'Cancellation Test Student',
        `cancel-test-${Date.now()}@guc.de`,
        'TEST',
        'STUDENT'
      ]
    );

    otherStudentId = result.rows[0].id;

    otherStudentToken = jwt.sign(
      {
        id: otherStudentId,
        role: 'STUDENT'
      },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '1h'
      }
    );
  });

  beforeEach(async () => {
    const response = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(response.status).toBe(201);

    bookingId = response.body.id;
  });

  afterAll(async () => {
    if (otherStudentId) {
      await pool.query(
        'DELETE FROM users WHERE id = $1',
        [otherStudentId]
      );
    }
  });

  // 1. Cancel a pending booking
  test('allows a student to cancel their PENDING booking', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body.id).toBe(bookingId);

    const result = await pool.query(
      'SELECT status FROM bookings WHERE id = $1',
      [bookingId]
    );

    expect(result.rows[0].status).toBe('CANCELLED');
  });

  // 2. Cancel a confirmed booking
  test('allows a student to cancel their CONFIRMED booking', async () => {

    const confirmed = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(confirmed.status).toBe(200);

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
  });

  // 3. Missing authentication
  test('returns 401 without authentication', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`);

    expect(res.status).toBe(401);
  });

  // 4. Staff cannot cancel
  test('returns 403 when staff attempt cancellation', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });

  // 5. Another student cannot cancel
  test('returns 403 when another student attempts cancellation', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ userId: studentId });

    expect(res.status).toBe(403);

    const result = await pool.query(
      'SELECT status FROM bookings WHERE id = $1',
      [bookingId]
    );

    expect(result.rows[0].status).toBe('PENDING');
  });

  // 6. Invalid booking IDs
  test.each([
    '-1',
    'abc',
    '2147483648'
  ])('returns 400 for invalid booking ID: %s', async (invalidId) => {

    const res = await request(app)
      .patch(`/bookings/${invalidId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(400);
  });

  // 7. Nonexistent booking
  test('returns 404 for a nonexistent booking', async () => {

    const res = await request(app)
      .patch('/bookings/2147483647/cancel')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(404);
  });

  // 8. Invalid status transitions
  test.each([
    'CANCELLED',
    'COMPLETED'
  ])('returns 409 when cancelling a %s booking', async (status) => {

    await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2',
      [status, bookingId]
    );

    const res = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(409);
  });

  // 9. Verify cancellation releases the slot
  test('allows the slot to be booked again after cancellation', async () => {

    const cancelled = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(cancelled.status).toBe(200);

    const newBooking = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${otherStudentToken}`)
      .send({ slotId });

    expect(newBooking.status).toBe(201);
    expect(newBooking.body.status).toBe('PENDING');
    expect(newBooking.body.slot_id).toBe(slotId);
    expect(newBooking.body.user_id).toBe(otherStudentId);
    expect(newBooking.body.id).not.toBe(bookingId);
  });

  // 10. Simultaneous cancellation requests
  test('allows only one simultaneous cancellation', async () => {

    const responses = await Promise.all([
      request(app)
        .patch(`/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${studentToken}`),

      request(app)
        .patch(`/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${studentToken}`)
    ]);

    const statuses = responses.map(res => res.status).sort();

    expect(statuses).toEqual([200, 409]);
  });

  // 11. Verify the slot appears in the browse API again
  test('makes the cancelled slot visible in the open slots API', async () => {

    const before = await request(app)
      .get('/slots')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(before.status).toBe(200);

    expect(
      before.body.some(slot => slot.id === slotId)
    ).toBe(false);

    const cancelled = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(cancelled.status).toBe(200);

    const after = await request(app)
      .get('/slots')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(after.status).toBe(200);

    expect(
      after.body.some(slot => slot.id === slotId)
    ).toBe(true);
  });
});


describe('PATCH /bookings/:id/complete', () => {

  let bookingId;

  beforeEach(async () => {
    // Create a PENDING booking
    const created = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(created.status).toBe(201);

    bookingId = created.body.id;

    // Confirm the booking
    const confirmed = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.status).toBe('CONFIRMED');
  });

  // 1. Successful completion
  test('allows staff to complete a CONFIRMED booking', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('COMPLETED');
    expect(res.body.id).toBe(bookingId);

    const result = await pool.query(
      'SELECT status FROM bookings WHERE id = $1',
      [bookingId]
    );

    expect(result.rows[0].status).toBe('COMPLETED');
  });

  // 2. Missing authentication
  test('returns 401 without authentication', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/complete`);

    expect(res.status).toBe(401);
  });

  // 3. Unauthorized role
  test('returns 403 when a student attempts completion', async () => {

    const res = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(403);
  });

  // 4. Invalid booking IDs
  test.each([
    '-1',
    'abc',
    '2147483648'
  ])('returns 400 for invalid booking ID: %s', async (invalidId) => {

    const res = await request(app)
      .patch(`/bookings/${invalidId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(400);
  });

  // 5. Nonexistent booking
  test('returns 404 for a nonexistent booking', async () => {

    const res = await request(app)
      .patch('/bookings/2147483647/complete')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(404);
  });

  // 6. Invalid status transitions
  test.each([
    'PENDING',
    'CANCELLED',
    'COMPLETED'
  ])('returns 409 when completing a %s booking', async (status) => {

    await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2',
      [status, bookingId]
    );

    const res = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(409);
  });

  // 7. Prevent repeated completion
  test('returns 409 when completing the same booking twice', async () => {

    const first = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(first.status).toBe(200);

    const second = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(second.status).toBe(409);
  });

  // 8. Simultaneous completion requests
  test('allows only one simultaneous completion', async () => {

    const responses = await Promise.all([
      request(app)
        .patch(`/bookings/${bookingId}/complete`)
        .set('Authorization', `Bearer ${staffToken}`),

      request(app)
        .patch(`/bookings/${bookingId}/complete`)
        .set('Authorization', `Bearer ${staffToken}`)
    ]);

    const statuses = responses.map(res => res.status).sort();

    expect(statuses).toEqual([200, 409]);
  });


test('allows only one terminal transition when cancellation and completion race', async () => {
  const [cancelled, completed] = await Promise.all([
    request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`),

    request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`)
  ]);

  expect([
    cancelled.status,
    completed.status
  ].sort((a, b) => a - b)).toEqual([200, 409]);

  const winner = cancelled.status === 200
    ? cancelled
    : completed;

  const expectedStatus = cancelled.status === 200
    ? 'CANCELLED'
    : 'COMPLETED';

  expect(winner.body.status).toBe(expectedStatus);

  const result = await pool.query(
    'SELECT status FROM bookings WHERE id = $1',
    [bookingId]
  );

  expect(result.rows[0].status).toBe(expectedStatus);
});

  // 9. Completed bookings cannot be cancelled
  test('prevents students from cancelling completed bookings', async () => {

    const completed = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(completed.status).toBe(200);

    const cancelled = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(cancelled.status).toBe(409);
  });

  // 10. Completed bookings cannot be confirmed again
  test('prevents staff from confirming completed bookings', async () => {

    const completed = await request(app)
      .patch(`/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(completed.status).toBe(200);

    const confirmed = await request(app)
      .patch(`/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(confirmed.status).toBe(409);
  });
});


describe('GET /bookings and GET /bookings/:id', () => {

  let bookingId;
  let otherStudentId;
  let otherStudentToken;

  beforeAll(async () => {
    const result = await pool.query(
      `INSERT INTO users (
         name,
         email,
         password_hash,
         role
       )
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [
        'Booking Retrieval Test Student',
        `retrieval-${Date.now()}@guc.de`,
        'TEST',
        'STUDENT'
      ]
    );

    otherStudentId = result.rows[0].id;

    otherStudentToken = jwt.sign(
      {
        id: otherStudentId,
        role: 'STUDENT'
      },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '1h'
      }
    );
  });

  beforeEach(async () => {
    const created = await request(app)
      .post('/bookings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ slotId });

    expect(created.status).toBe(201);

    bookingId = created.body.id;
  });

  afterAll(async () => {
    if (otherStudentId) {
      await pool.query(
        'DELETE FROM users WHERE id = $1',
        [otherStudentId]
      );
    }
  });

  // Retrieve all own bookings
  test('returns the authenticated student bookings', async () => {

    const res = await request(app)
      .get('/bookings')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);

    expect(
      res.body.some(b => b.id === bookingId)
    ).toBe(true);

    expect(
      res.body.every(b => b.user_id === studentId)
    ).toBe(true);
  });

  // Empty booking history
  test('returns an empty array for a student with no bookings', async () => {

    const res = await request(app)
      .get('/bookings')
      .set('Authorization', `Bearer ${otherStudentToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // Retrieve individual booking
  test('returns an individual owned booking', async () => {

    const res = await request(app)
      .get(`/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(bookingId);
    expect(res.body.user_id).toBe(studentId);
  });

  // Ownership protection
  test('returns 403 when viewing another student booking', async () => {

    const res = await request(app)
      .get(`/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${otherStudentToken}`);

    expect(res.status).toBe(403);
  });

  // Authentication - list
  test('returns 401 when listing bookings without authentication', async () => {

    const res = await request(app)
      .get('/bookings');

    expect(res.status).toBe(401);
  });

  // Authentication - individual
  test('returns 401 when viewing a booking without authentication', async () => {

    const res = await request(app)
      .get(`/bookings/${bookingId}`);

    expect(res.status).toBe(401);
  });

  // Staff access
  test('returns 403 when staff access student booking lists', async () => {

    const res = await request(app)
      .get('/bookings')
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });

  test('returns 403 when staff access individual student bookings', async () => {

    const res = await request(app)
      .get(`/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });

  // Invalid booking IDs
  test.each([
    '-1',
    'abc',
    '2147483648'
  ])('returns 400 for invalid booking ID: %s', async (invalidId) => {

    const res = await request(app)
      .get(`/bookings/${invalidId}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(400);
  });

  // Nonexistent booking
  test('returns 404 for a nonexistent booking', async () => {

    const res = await request(app)
      .get('/bookings/2147483647')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(404);
  });

  // Cancelled bookings remain visible
  test('includes cancelled bookings in booking history', async () => {

    const cancelled = await request(app)
      .patch(`/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(cancelled.status).toBe(200);

    const res = await request(app)
      .get('/bookings')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);

    expect(res.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: bookingId,
          status: 'CANCELLED'
        })
      ])
    );

  });

  // Ignore attempts to override the authenticated user
  test('ignores a userId supplied through query parameters', async () => {

    const res = await request(app)
      .get(`/bookings?userId=${studentId}`)
      .set('Authorization', `Bearer ${otherStudentToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});



