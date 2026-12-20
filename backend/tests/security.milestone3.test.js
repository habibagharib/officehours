/**
 * SA Milestone 3 security regression tests.
 * These tests exercise the real HTTP routes with JWTs but mock PostgreSQL only
 * at the repository boundary. They therefore do not mutate a shared test DB.
 * Run: cd backend && npx jest tests/security.milestone3.test.js --runInBand
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/repositories/ownership.repository', () => ({
  findBookingOwner: jest.fn(),
}));
jest.mock('../src/repositories/booking.repository', () => ({
  findBookingByIdAndUserId: jest.fn(),
  findBookingById: jest.fn(),
  findBookingsByUserId: jest.fn(),
  findBookingsByStaffId: jest.fn(),
}));

const app = require('../src/app');
const { findBookingOwner } = require('../src/repositories/ownership.repository');
const bookingRepo = require('../src/repositories/booking.repository');

const ORIGINAL_SECRET = process.env.JWT_SECRET;
const TEST_SECRET = 'sa-milestone3-regression-test-only-jwt-secret';
const sign = (payload, options = {}) => jwt.sign(payload, TEST_SECRET, {
  algorithm: 'HS256', expiresIn: '1h', ...options,
});

beforeAll(() => { process.env.JWT_SECRET = TEST_SECRET; });
afterAll(() => {
  if (ORIGINAL_SECRET === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = ORIGINAL_SECRET;
});
beforeEach(() => {
  jest.clearAllMocks();
  findBookingOwner.mockResolvedValue({ user_id: 1 });
  bookingRepo.findBookingByIdAndUserId.mockResolvedValue({ id: 21, user_id: 1, status: 'PENDING' });
});

describe('SA M3: authentication and JWT regression', () => {
  test.each([
    ['no authorization header', undefined],
    ['wrong authentication scheme', 'Basic abc123'],
    ['empty bearer value', 'Bearer '],
    ['malformed token', 'Bearer not-a-jwt'],
  ])('401: %s', async (_title, authorization) => {
    const req = request(app).get('/auth/admin');
    if (authorization !== undefined) req.set('Authorization', authorization);
    expect((await req).status).toBe(401);
  });

  test('401: expired HS256 token', async () => {
    const token = sign({ id: 1, role: 'ADMIN' }, { expiresIn: -1 });
    expect((await request(app).get('/auth/admin').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('401: token signed with a different secret', async () => {
    const token = jwt.sign({ id: 1, role: 'ADMIN' }, 'attacker-secret', { algorithm: 'HS256' });
    expect((await request(app).get('/auth/admin').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('401: HS384 token is not accepted when HS256 is required', async () => {
    const token = jwt.sign({ id: 1, role: 'ADMIN' }, TEST_SECRET, { algorithm: 'HS384' });
    expect((await request(app).get('/auth/admin').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('403: student may not access admin endpoint', async () => {
    const token = sign({ id: 1, role: 'STUDENT' });
    expect((await request(app).get('/auth/admin').set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });

  test('200: valid admin token reaches admin endpoint', async () => {
    const token = sign({ id: 4, role: 'ADMIN' });
    expect((await request(app).get('/auth/admin').set('Authorization', `Bearer ${token}`)).status).toBe(200);
  });
});

describe('SA M3: booking role / ownership on real routes', () => {
  const url = '/bookings/21';
  test('401: a booking cannot be read anonymously', async () => {
    expect((await request(app).get(url)).status).toBe(401);
    expect(findBookingOwner).not.toHaveBeenCalled();
  });

  test('403: a staff user may not access the student booking detail route', async () => {
    const token = sign({ id: 2, role: 'STAFF' });
    expect((await request(app).get(url).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect(findBookingOwner).not.toHaveBeenCalled();
  });

  test('403: a different student may not read another student booking', async () => {
    const token = sign({ id: 9, role: 'STUDENT' });
    expect((await request(app).get(url).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect(bookingRepo.findBookingByIdAndUserId).not.toHaveBeenCalled();
  });

  test('403: a different student may not cancel another student booking', async () => {
    const token = sign({ id: 9, role: 'STUDENT' });
    expect((await request(app).patch(`${url}/cancel`).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect(bookingRepo.findBookingById).not.toHaveBeenCalled();
  });

  test('200: the owner may read their own booking', async () => {
    const token = sign({ id: 1, role: 'STUDENT' });
    const res = await request(app).get(url).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user_id).toBe(1);
    expect(bookingRepo.findBookingByIdAndUserId).toHaveBeenCalledWith(21, 1);
  });

  test('404: nonexistent booking returns not found', async () => {
    findBookingOwner.mockResolvedValue(null);
    const token = sign({ id: 1, role: 'STUDENT' });
    expect((await request(app).get(url).set('Authorization', `Bearer ${token}`)).status).toBe(404);
  });

  test('400: invalid booking identifier is rejected before ownership query', async () => {
    const token = sign({ id: 1, role: 'STUDENT' });
    expect((await request(app).get('/bookings/not-a-number').set('Authorization', `Bearer ${token}`)).status).toBe(400);
    expect(findBookingOwner).not.toHaveBeenCalled();
  });

  test('403: staff may not submit a student-only create booking request', async () => {
    const token = sign({ id: 2, role: 'STAFF' });
    expect((await request(app).post('/bookings').set('Authorization', `Bearer ${token}`).send({ slotId: 1 })).status).toBe(403);
  });

  test('403: student may not confirm bookings', async () => {
    const token = sign({ id: 1, role: 'STUDENT' });
    expect((await request(app).patch(`${url}/confirm`).set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });
});
