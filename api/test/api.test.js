import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.JWT_SECRET ??= 'test-only-secret-that-is-long-enough-123';
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_USER ??= 'root';
process.env.DB_NAME ??= 'badge_management';
process.env.SCANNER_API_KEY ??= 'test-scanner-key';

const [{ app }, { pool }] = await Promise.all([
  import('../src/app.js'),
  import('../src/db.js')
]);

const generatedEmails = [];

after(async () => {
  if (generatedEmails.length) {
    await pool.query('DELETE FROM users WHERE email IN (?)', [generatedEmails]);
  }
  await pool.end();
});

async function login(email, password) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email, password });
  assert.equal(response.status, 200);
  return response.body;
}

test('health endpoint responds without authentication', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('login rejects invalid credentials and returns a role-scoped token', async () => {
  const invalid = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'wrong-password' });
  assert.equal(invalid.status, 401);

  const result = await login(' CLIENT@example.com ', 'Client123!');
  assert.equal(result.user.role, 'client');
  assert.ok(result.token);

  const me = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${result.token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'client@example.com');
});

test('client can create a company-scoped badgeowner but cannot manage clients', async () => {
  const client = await login('client@example.com', 'Client123!');
  const halls = await request(app)
    .get('/api/locations/halls')
    .set('Authorization', `Bearer ${client.token}`);
  assert.equal(halls.status, 200);
  assert.ok(halls.body.halls.length >= 3);
  assert.ok(new Set(halls.body.halls.map((hall) => String(hall.dataCenterId))).size >= 2);

  const [rooms] = await pool.execute(
    'SELECT id, company_id AS companyId FROM server_rooms WHERE name = ?',
    ['Acme Room 01']
  );
  assert.ok(rooms.length);

  const denied = await request(app)
    .get('/api/clients')
    .set('Authorization', `Bearer ${client.token}`);
  assert.equal(denied.status, 403);

  const unique = Date.now();
  const ownerEmail = `test-${unique}@example.com`;
  generatedEmails.push(ownerEmail);
  const created = await request(app)
    .post('/api/badgeowners')
    .set('Authorization', `Bearer ${client.token}`)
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

  const noAccess = await request(app)
    .put(`/api/badgeowners/${created.body.badgeowner.id}/room-access`)
    .set('Authorization', `Bearer ${client.token}`)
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
  const suspended = await request(app)
    .patch(`/api/badgeowners/${created.body.badgeowner.id}/status`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'suspended' });
  assert.equal(suspended.status, 200);
  const blockedBadge = await request(app)
    .get(`/api/scanner/access/serial-${unique}`)
    .query({ roomId: rooms[0].id })
    .set('X-Scanner-Key', 'test-scanner-key');
  assert.deepEqual(blockedBadge.body, { allowed: false, reason: 'badge_inactive' });

  const self = await login(`test-${unique}@example.com`, 'BadgeOwnerTest123!');
  const profile = await request(app)
    .patch('/api/profile')
    .set('Authorization', `Bearer ${self.token}`)
    .send({ firstName: 'Updated', lastName: 'Owner', phone: '555-0100' });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.firstName, 'Updated');
});

test('superadmin can provision NOC and security accounts', async () => {
  const admin = await login('admin@example.com', 'Superadmin123!');
  const forbidden = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${(await login('client@example.com', 'Client123!')).token}`);
  assert.equal(forbidden.status, 403);

  const email = `security-${Date.now()}@example.com`;
  generatedEmails.push(email);
  const created = await request(app)
    .post('/api/users')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({
      email,
      password: 'SecurityTest123!',
      role: 'security'
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.role, 'security');
});

test('temporary badgeowners require expiry and scanner credentials are enforced', async () => {
  const client = await login('client@example.com', 'Client123!');
  const invalidOwner = await request(app)
    .post('/api/badgeowners')
    .set('Authorization', `Bearer ${client.token}`)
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

  const unauthorized = await request(app)
    .get('/api/scanner/access/missing')
    .query({ roomId: 1 });
  assert.equal(unauthorized.status, 401);
});
