import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import request from 'supertest';

process.env.NODE_ENV ??= 'test';
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_USER ??= 'root';
process.env.DB_NAME ??= 'badge_management';
process.env.SCANNER_API_KEY ??= 'test-scanner-key';

const [{ app }, { pool }] = await Promise.all([
  import('../src/app.js'),
  import('../src/db.js')
]);

const generatedEmails = [];
const sessionHashes = [];

after(async () => {
  if (sessionHashes.length) {
    await pool.query('DELETE FROM user_sessions WHERE token_hash IN (?)', [sessionHashes]);
  }
  if (generatedEmails.length) {
    await pool.query('DELETE FROM users WHERE email IN (?)', [generatedEmails]);
  }
  await pool.end();
});

async function login(email, password) {
  const response = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:4200')
    .send({ email, password });
  assert.equal(response.status, 200);
  const cookie = response.headers['set-cookie'][0].split(';')[0];
  const token = cookie.slice(cookie.indexOf('=') + 1);
  sessionHashes.push(createHash('sha256').update(token).digest('hex'));
  return { ...response.body, cookie };
}

function withSession(requestBuilder, session, csrf = false) {
  const authenticatedRequest = requestBuilder.set('Cookie', session.cookie);
  return csrf
    ? authenticatedRequest.set('X-CSRF-Token', session.csrfToken)
    : authenticatedRequest;
}

test('health endpoint responds without authentication', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('login rejects invalid credentials and returns a role-scoped session', async () => {
  const invalid = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'wrong-password' });
  assert.equal(invalid.status, 401);

  const result = await login(' CLIENT@example.com ', 'Client123!');
  assert.equal(result.user.role, 'client');
  assert.ok(result.csrfToken);
  assert.equal('token' in result, false);

  const me = await withSession(request(app).get('/api/auth/me'), result);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'client@example.com');
});

test('client can create a company-scoped badgeowner but cannot manage clients', async () => {
  const client = await login('client@example.com', 'Client123!');
  const halls = await withSession(request(app).get('/api/locations/halls'), client);
  assert.equal(halls.status, 200);
  assert.ok(halls.body.halls.length >= 3);
  assert.ok(new Set(halls.body.halls.map((hall) => String(hall.dataCenterId))).size >= 2);

  const [rooms] = await pool.execute(
    'SELECT id, company_id AS companyId FROM server_rooms WHERE name = ?',
    ['Acme Room 01']
  );
  assert.ok(rooms.length);

  const denied = await withSession(request(app).get('/api/clients'), client);
  assert.equal(denied.status, 403);

  const unique = Date.now();
  const ownerEmail = `test-${unique}@example.com`;
  generatedEmails.push(ownerEmail);
  const created = await withSession(request(app)
    .post('/api/badgeowners'), client, true)
    .send({
      companyId: '999999',
      email: ownerEmail,
      password: 'BadgeOwnerTest123!',
      firstName: 'Test',
      lastName: 'Owner',
      badgeNumber: `badge-${unique}`,
      serialNumber: `serial-${unique}`,
      ownerType: 'long_term',
      roomIds: [rooms[0].id]
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.badgeowner.companyId, String(client.user.companyId));

  const noAccess = await withSession(request(app)
    .put(`/api/badgeowners/${created.body.badgeowner.id}/room-access`), client, true)
    .send({ roomIds: [] });
  assert.equal(noAccess.status, 403);

  const scanner = await request(app)
    .get(`/api/scanner/access/serial-${unique}`)
    .query({ roomId: rooms[0].id })
    .set('X-Scanner-Key', 'test-scanner-key');
  assert.equal(scanner.status, 200);
  assert.deepEqual(scanner.body, { allowed: true, reason: 'access_granted' });

  const deniedRoom = await request(app)
    .get(`/api/scanner/access/serial-${unique}`)
    .query({ roomId: 999999 })
    .set('X-Scanner-Key', 'test-scanner-key');
  assert.deepEqual(deniedRoom.body, { allowed: false, reason: 'room_access_denied' });

  const admin = await login('admin@example.com', 'Superadmin123!');
  const suspended = await withSession(request(app)
    .patch(`/api/badgeowners/${created.body.badgeowner.id}/status`), admin, true)
    .send({ status: 'suspended' });
  assert.equal(suspended.status, 200);
  const blockedBadge = await request(app)
    .get(`/api/scanner/access/serial-${unique}`)
    .query({ roomId: rooms[0].id })
    .set('X-Scanner-Key', 'test-scanner-key');
  assert.deepEqual(blockedBadge.body, { allowed: false, reason: 'badge_inactive' });

  await pool.execute(
    'UPDATE badges SET valid_until = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) WHERE badge_owner_id = ?',
    [created.body.badgeowner.id]
  );
  const directory = await withSession(request(app).get('/api/badgeowners'), client);
  assert.equal(directory.status, 200);
  const listedOwner = directory.body.badgeowners.find((owner) => owner.email === ownerEmail);
  assert.ok(listedOwner);
  assert.equal(listedOwner.badgeStatus, 'suspended');
  assert.match(listedOwner.badgeValidUntil, /Z$/);
  assert.ok(Date.parse(listedOwner.badgeValidUntil) < Date.now());

  const self = await login(`test-${unique}@example.com`, 'BadgeOwnerTest123!');
  const profile = await withSession(request(app)
    .patch('/api/profile'), self, true)
    .send({ firstName: 'Updated', lastName: 'Owner', phone: '555-0100' });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.firstName, 'Updated');
});

test('superadmin can provision NOC and security accounts', async () => {
  const admin = await login('admin@example.com', 'Superadmin123!');
  const forbidden = await withSession(request(app)
    .get('/api/users'), await login('client@example.com', 'Client123!'));
  assert.equal(forbidden.status, 403);

  const email = `security-${Date.now()}@example.com`;
  generatedEmails.push(email);
  const created = await withSession(request(app)
    .post('/api/users'), admin, true)
    .send({
      email,
      password: 'SecurityTest123!',
      role: 'security'
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.role, 'security');

  const securityUser = await login(email, 'SecurityTest123!');
  const disabled = await withSession(request(app)
    .patch(`/api/users/${created.body.user.id}/status`), admin, true)
    .send({ status: 'disabled' });
  assert.equal(disabled.status, 200);

  const reenabled = await withSession(request(app)
    .patch(`/api/users/${created.body.user.id}/status`), admin, true)
    .send({ status: 'active' });
  assert.equal(reenabled.status, 200);

  const revokedSession = await withSession(request(app)
    .get('/api/auth/me'), securityUser);
  assert.equal(revokedSession.status, 401);
});

test('temporary badgeowners require expiry and scanner credentials are enforced', async () => {
  const client = await login('client@example.com', 'Client123!');
  const invalidOwner = await withSession(request(app)
    .post('/api/badgeowners'), client, true)
    .send({
      email: `temp-${Date.now()}@example.com`,
      password: 'TemporaryPass123!',
      firstName: 'Temp',
      lastName: 'Owner',
      badgeNumber: `temp-badge-${Date.now()}`,
      serialNumber: `temp-serial-${Date.now()}`,
      ownerType: 'temporary'
    });
  assert.equal(invalidOwner.status, 400);
  assert.equal(JSON.stringify(invalidOwner.body).includes('TemporaryPass123!'), false);

  const expiry = new Date(Math.ceil(Date.now() / 1000) * 1000 + 86400000).toISOString();
  const email = `valid-temp-${Date.now()}@example.com`;
  generatedEmails.push(email);
  const created = await withSession(request(app)
    .post('/api/badgeowners'), client, true)
    .send({
      email,
      password: 'TemporaryPass123!',
      firstName: 'Temp',
      lastName: 'Owner',
      badgeNumber: `valid-temp-badge-${Date.now()}`,
      serialNumber: `valid-temp-serial-${Date.now()}`,
      ownerType: 'temporary',
      expiresAt: expiry
    });
  assert.equal(created.status, 201);

  const directory = await withSession(request(app).get('/api/badgeowners'), client);
  assert.equal(directory.status, 200);
  const listedOwner = directory.body.badgeowners.find((owner) => owner.email === email);
  assert.ok(listedOwner);
  assert.equal(listedOwner.expiresAt, expiry);
  assert.equal(listedOwner.badgeValidUntil, expiry);

  const owner = await login(email, 'TemporaryPass123!');
  const profile = await withSession(request(app).get('/api/profile'), owner);
  assert.equal(profile.body.profile.expiresAt, expiry);

  const unauthorized = await request(app)
    .get('/api/scanner/access/missing')
    .query({ roomId: 1 });
  assert.equal(unauthorized.status, 401);
});
