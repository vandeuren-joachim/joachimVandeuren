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
const generatedCompanies = [];
const generatedRoomNames = [];
const sessionHashes = [];

after(async () => {
  if (sessionHashes.length) {
    await pool.query('DELETE FROM user_sessions WHERE token_hash IN (?)', [sessionHashes]);
  }
  if (generatedEmails.length) {
    await pool.query('DELETE FROM users WHERE email IN (?)', [generatedEmails]);
  }
  if (generatedRoomNames.length) {
    await pool.query('DELETE FROM server_rooms WHERE name IN (?)', [generatedRoomNames]);
  }
  if (generatedCompanies.length) {
    await pool.query('DELETE FROM companies WHERE name IN (?)', [generatedCompanies]);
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

test('directory tables sort by their primary column and rooms can share a hall', async () => {
  const unique = Date.now();
  const admin = await login('admin@example.com', 'Superadmin123!');

  const nocEmail = `z-role-${unique}@example.com`;
  const securityEmail = `a-role-${unique}@example.com`;
  generatedEmails.push(nocEmail, securityEmail);
  for (const [email, role] of [[nocEmail, 'noc_admin'], [securityEmail, 'security']]) {
    const created = await withSession(request(app).post('/api/users'), admin, true)
      .send({ email, password: 'SortingTestPass123!', role });
    assert.equal(created.status, 201);
  }
  const users = await withSession(request(app).get('/api/users'), admin);
  assert.equal(users.status, 200);
  const userEmails = users.body.users.map((user) => user.email);
  assert.deepEqual(userEmails, [...userEmails].sort());

  const companyAName = `A Sort Org ${unique}`;
  const companyZName = `Z Sort Org ${unique}`;
  generatedCompanies.push(companyAName, companyZName);
  const companyA = await withSession(request(app).post('/api/companies'), admin, true)
    .send({ name: companyAName });
  const companyZ = await withSession(request(app).post('/api/companies'), admin, true)
    .send({ name: companyZName });
  assert.equal(companyA.status, 201);
  assert.equal(companyZ.status, 201);
  const companies = await withSession(request(app).get('/api/companies'), admin);
  assert.equal(companies.status, 200);
  const companyNames = companies.body.companies.map((company) => company.name);
  assert.deepEqual(companyNames, [...companyNames].sort());

  const clientZEmail = `z-client-${unique}@example.com`;
  const clientAEmail = `a-client-${unique}@example.com`;
  generatedEmails.push(clientZEmail, clientAEmail);
  const clientZ = await withSession(request(app).post('/api/clients'), admin, true)
    .send({ companyId: companyA.body.company.id, email: clientZEmail, password: 'SortingTestPass123!' });
  const clientA = await withSession(request(app).post('/api/clients'), admin, true)
    .send({ companyId: companyZ.body.company.id, email: clientAEmail, password: 'SortingTestPass123!' });
  assert.equal(clientZ.status, 201);
  assert.equal(clientA.status, 201);

  const clients = await withSession(request(app).get('/api/clients'), admin);
  assert.equal(clients.status, 200);
  const clientEmails = clients.body.clients.map((client) => client.email);
  assert.deepEqual(clientEmails, [...clientEmails].sort());

  const client = await login('client@example.com', 'Client123!');
  const ownerSpecs = [
    { email: `z-owner-${unique}@example.com`, firstName: 'Zoe', lastName: 'Alpha' },
    { email: `a-owner-${unique}@example.com`, firstName: 'Amy', lastName: 'Zulu' }
  ];
  generatedEmails.push(...ownerSpecs.map((owner) => owner.email));
  for (const [index, owner] of ownerSpecs.entries()) {
    const created = await withSession(request(app).post('/api/badgeowners'), client, true)
      .send({
        ...owner,
        password: 'SortingTestPass123!',
        badgeNumber: `sorting-badge-${index}-${unique}`,
        serialNumber: `sorting-serial-${index}-${unique}`,
        ownerType: 'long_term',
        roomIds: []
      });
    assert.equal(created.status, 201);
  }
  const badgeowners = await withSession(request(app).get('/api/badgeowners'), client);
  assert.equal(badgeowners.status, 200);
  const createdOwners = badgeowners.body.badgeowners
    .filter((owner) => owner.email.endsWith(`-${unique}@example.com`))
    .map((owner) => `${owner.firstName} ${owner.lastName}`);
  assert.deepEqual(createdOwners, ['Amy Zulu', 'Zoe Alpha']);

  const [[company]] = await pool.execute(
    'SELECT id FROM companies WHERE name = ?',
    ['Acme Data Services']
  );
  const [[hallA]] = await pool.execute(
    `SELECT h.id FROM halls h
     JOIN data_centers dc ON dc.id = h.data_center_id
     WHERE dc.name = ? AND h.name = ?`,
    ['North DC', 'Hall A']
  );
  const [[hallC]] = await pool.execute(
    `SELECT h.id FROM halls h
     JOIN data_centers dc ON dc.id = h.data_center_id
     WHERE dc.name = ? AND h.name = ?`,
    ['South DC', 'Hall C']
  );
  assert.ok(company && hallA && hallC);

  const roomNames = [`AAA Sort Room ${unique}`, `ZZZ Sort Room ${unique}`];
  generatedRoomNames.push(...roomNames);
  for (const [name, hallId] of [[roomNames[1], hallA.id], [roomNames[0], hallC.id]]) {
    const created = await withSession(request(app).post('/api/locations/rooms'), admin, true)
      .send({ hallId, companyId: company.id, name });
    assert.equal(created.status, 201);
  }

  const rooms = await withSession(request(app).get('/api/locations/rooms'), admin);
  assert.equal(rooms.status, 200);
  const createdRooms = rooms.body.rooms.filter((room) => roomNames.includes(room.name));
  assert.deepEqual(createdRooms.map((room) => room.name), roomNames);

  const companyRooms = await withSession(request(app).get('/api/locations/rooms'), client);
  const roomsInHallA = companyRooms.body.rooms.filter((room) => String(room.hallId) === String(hallA.id));
  const roomInHallA = companyRooms.body.rooms.find((room) => room.name === roomNames[1]);
  assert.ok(roomInHallA);
  assert.equal(String(roomInHallA.hallId), String(hallA.id));
  assert.ok(roomsInHallA.some((room) => room.name === 'Acme Room 01'));
  assert.ok(roomsInHallA.length >= 2);
  assert.ok(companyRooms.body.rooms.every((room) => String(room.companyId) === client.user.companyId));
  assert.ok(new Set(companyRooms.body.rooms.map((room) => String(room.hallId))).size >= 3);
  assert.ok(new Set(companyRooms.body.rooms.map((room) => String(room.dataCenterId))).size >= 2);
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
