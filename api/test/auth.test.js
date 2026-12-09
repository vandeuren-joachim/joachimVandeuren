import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.JWT_SECRET ??= 'test-only-secret-that-is-long-enough-123';
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_USER ??= 'root';
process.env.DB_NAME ??= 'badge_management';

const [{ app }, { pool }] = await Promise.all([
  import('../src/app.js'),
  import('../src/db.js')
]);

after(async () => {
  await pool.end();
});

test('health endpoint is public and login requires valid credentials', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);

  const invalid = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'wrong-password' });
  assert.equal(invalid.status, 401);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: ' CLIENT@example.com ', password: 'Client123!' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.role, 'client');

  const currentUser = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(currentUser.status, 200);
  assert.equal(currentUser.body.user.email, 'client@example.com');
});

test('client token cannot list clients or administrative users', async () => {
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: 'client@example.com', password: 'Client123!' });
  assert.equal(login.status, 200);

  const clients = await request(app)
    .get('/api/clients')
    .set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(clients.status, 403);

  const users = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(users.status, 403);
});
