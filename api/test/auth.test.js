import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import request from 'supertest';

process.env.NODE_ENV ??= 'test';
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_USER ??= 'root';
process.env.DB_NAME ??= 'badge_management';

const [{ app }, { pool }] = await Promise.all([
  import('../src/app.js'),
  import('../src/db.js')
]);

const sessionHashes = [];

after(async () => {
  if (sessionHashes.length) {
    await pool.query('DELETE FROM user_sessions WHERE token_hash IN (?)', [sessionHashes]);
  }
  await pool.end();
});

test('database rejects client accounts without a company', async () => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await assert.rejects(
      connection.execute(
        `INSERT INTO users (company_id, email, password_hash, role)
         VALUES (NULL, ?, 'unused', 'client')`,
        [`unassigned-${Date.now()}@example.com`]
      ),
      (error) => error.errno === 3819
    );
  } finally {
    await connection.rollback();
    connection.release();
  }
});

function cookieFrom(login) {
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  const token = cookie.slice(cookie.indexOf('=') + 1);
  sessionHashes.push(createHash('sha256').update(token).digest('hex'));
  return cookie;
}

test('health endpoint is public and login requires valid credentials', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);

  const invalid = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'wrong-password' });
  assert.equal(invalid.status, 401);

  const login = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:4200')
    .send({ email: ' CLIENT@example.com ', password: 'Client123!' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.role, 'client');
  assert.equal('token' in login.body, false);
  assert.match(login.body.csrfToken, /^[A-Za-z0-9_-]{43}$/);
  assert.match(login.headers['set-cookie'][0], /badge_session=[A-Za-z0-9_-]{43}/);
  assert.match(login.headers['set-cookie'][0], /HttpOnly/);
  assert.match(login.headers['set-cookie'][0], /SameSite=Strict/);

  const currentUser = await request(app)
    .get('/api/auth/me')
    .set('Cookie', cookieFrom(login));
  assert.equal(currentUser.status, 200);
  assert.equal(currentUser.body.user.email, 'client@example.com');
  assert.equal(currentUser.body.csrfToken, login.body.csrfToken);

  const missingCookie = await request(app).get('/api/auth/me');
  assert.equal(missingCookie.status, 401);
});

test('cookie-authenticated changes require CSRF and same-origin requests', async () => {
  const login = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:4200')
    .send({ email: 'client@example.com', password: 'Client123!' });
  const cookie = cookieFrom(login);

  const missingCsrf = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'http://localhost:4200')
    .set('Cookie', cookie);
  assert.equal(missingCsrf.status, 403);

  const invalidCsrf = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'http://localhost:4200')
    .set('Cookie', cookie)
    .set('X-CSRF-Token', 'invalid');
  assert.equal(invalidCsrf.status, 403);

  const crossOrigin = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'https://attacker.example')
    .set('Cookie', cookie)
    .set('X-CSRF-Token', login.body.csrfToken);
  assert.equal(crossOrigin.status, 403);

  const logout = await request(app)
    .post('/api/auth/logout')
    .set('Origin', 'http://localhost:4200')
    .set('Cookie', cookie)
    .set('X-CSRF-Token', login.body.csrfToken);
  assert.equal(logout.status, 204);

  const expiredSession = await request(app)
    .get('/api/auth/me')
    .set('Cookie', cookie);
  assert.equal(expiredSession.status, 401);
});

test('login rejects requests from an untrusted browser origin', async () => {
  const login = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'https://attacker.example')
    .send({ email: 'client@example.com', password: 'Client123!' });
  assert.equal(login.status, 403);
});

test('client session cannot list clients or administrative users', async () => {
  const login = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:4200')
    .send({ email: 'client@example.com', password: 'Client123!' });
  assert.equal(login.status, 200);
  const cookie = cookieFrom(login);

  const clients = await request(app)
    .get('/api/clients')
    .set('Cookie', cookie);
  assert.equal(clients.status, 403);

  const users = await request(app)
    .get('/api/users')
    .set('Cookie', cookie);
  assert.equal(users.status, 403);
});
