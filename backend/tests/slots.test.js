const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/db');

const DAY = '2030-01-15';

let token;

beforeAll(async () => {
  const login = await request(app)
    .post('/auth/login')
    .send({
      email: 'student@guc.de',
      password: 'Student123!'
    });

  expect(login.status).toBe(200);
  token = login.body.token;

  await pool.query(`
    INSERT INTO availability_slots (id, service_id, assigned_staff_id, starts_at, ends_at) VALUES
      (9001, 1, 2, '${DAY}T10:00Z', '${DAY}T10:30Z'),
      (9002, 1, 2, '${DAY}T11:00Z', '${DAY}T11:30Z'),
      (9003, 3, 3, '${DAY}T12:00Z', '${DAY}T12:45Z')`);

  await pool.query(
    `INSERT INTO bookings (user_id, slot_id, status) VALUES (1, 9002, 'PENDING')`
  );
});

afterAll(async () => {
  await pool.query('DELETE FROM bookings WHERE slot_id IN (9001, 9002, 9003)');
  await pool.query('DELETE FROM availability_slots WHERE id IN (9001, 9002, 9003)');
  await pool.end();
});

describe('GET /slots (US1 / FR1)', () => {
  test('returns only open slots for the chosen service and date', async () => {
    const res = await request(app)
      .get(`/slots?serviceId=1&date=${DAY}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.map((s) => s.id)).toEqual([9001]);
  });

  test('hides slots that already have an active booking', async () => {
    const res = await request(app)
      .get(`/slots?date=${DAY}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.map((s) => s.id)).not.toContain(9002);
  });

  test('hides slots of inactive services', async () => {
    const res = await request(app)
      .get(`/slots?date=${DAY}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.map((s) => s.id)).not.toContain(9003);
  });

  test('returns an empty list when no slots exist on that date', async () => {
    const res = await request(app)
      .get('/slots?date=2031-05-05')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('returns 400 for an invalid date', async () => {
    const res = await request(app)
      .get('/slots?date=not-a-date')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
  });
});

describe('GET /services (FR1)', () => {
  test('returns active services only', async () => {
    const res = await request(app).get('/services');

    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((s) => s.active)).toBe(true);
  });
});