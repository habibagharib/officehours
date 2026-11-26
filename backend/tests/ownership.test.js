const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/db');

const { requireAuth } = require('../src/middleware/auth.middleware');
const { requireBookingOwner } = require('../src/middleware/ownership.middleware');

const testApp = express();

testApp.get(
  '/bookings/:id',
  requireAuth,
  requireBookingOwner,
  (req, res) => {
    res.status(200).json({ message: 'Access granted' });
  }
);

let token;
let ownBookingId;
let otherBookingId;
let otherUserId;

beforeAll(async () => {
  const login = await request(app)
    .post('/auth/login')
    .send({
      email: 'student@guc.de',
      password: 'Student123!'
    });

  expect(login.status).toBe(200);
  token = login.body.token;

  const ownBooking = await pool.query(
    'SELECT id FROM bookings WHERE user_id = 1 LIMIT 1'
  );

  ownBookingId = ownBooking.rows[0].id;

  const otherUser = await pool.query(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES ('Test Student', 'ownership-test@guc.de', 'TEST', 'STUDENT')
    RETURNING id
  `);

  otherUserId = otherUser.rows[0].id;

  const otherBooking = await pool.query(
    `INSERT INTO bookings (user_id, slot_id, status)
     VALUES ($1, 1, 'CANCELLED')
     RETURNING id`,
    [otherUserId]
  );

  otherBookingId = otherBooking.rows[0].id;
});

afterAll(async () => {
  if (otherBookingId) {
    await pool.query(
      'DELETE FROM bookings WHERE id = $1',
      [otherBookingId]
    );
  }

  if (otherUserId) {
    await pool.query(
      'DELETE FROM users WHERE id = $1',
      [otherUserId]
    );
  }

  await pool.end();
});

describe('Booking ownership', () => {
  test('returns 200 for the students own booking', async () => {
    const res = await request(testApp)
      .get(`/bookings/${ownBookingId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
  });

  test('returns 403 for another students booking', async () => {
    const res = await request(testApp)
      .get(`/bookings/${otherBookingId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('returns 401 without authentication', async () => {
    const res = await request(testApp)
      .get(`/bookings/${ownBookingId}`);

    expect(res.status).toBe(401);
  });

  test('returns 404 for a nonexistent booking', async () => {
    const res = await request(testApp)
      .get('/bookings/999999')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  test('returns 400 for an invalid booking ID', async () => {
    const res = await request(testApp)
      .get('/bookings/abc')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
  });
});