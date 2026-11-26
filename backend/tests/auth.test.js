const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/db');

afterAll(async () => {
  await pool.end();
});

describe('Authentication', () => {
  test('returns 200 and a token for valid credentials', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({
        email: 'student@guc.de',
        password: 'Student123!'
      });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  test('returns 401 for an incorrect password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({
        email: 'student@guc.de',
        password: 'wrongpassword'
      });

    expect(res.status).toBe(401);
  });

  test('returns 401 for an unknown user', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({
        email: 'unknown@guc.de',
        password: 'Student123!'
      });

    expect(res.status).toBe(401);
  });

  test('returns 400 when credentials are missing', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({});

    expect(res.status).toBe(400);
  });

  test('returns 401 when accessing slots without a token', async () => {
    const res = await request(app).get('/slots');

    expect(res.status).toBe(401);
  });

  test('returns 401 when the token is invalid', async () => {
    const res = await request(app)
      .get('/slots')
      .set('Authorization', 'Bearer invalid-token');

    expect(res.status).toBe(401);
  });
});