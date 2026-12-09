import bcrypt from 'bcryptjs';

const fullAdminAccounts = [
  { email: 'noc@example.com', password: 'NocAdmin123!', role: 'noc_admin' },
  { email: 'security@example.com', password: 'Security123!', role: 'security' },
  {
    email: 'client.globex@example.com',
    password: 'GlobexClient123!',
    role: 'client',
    companyName: 'Globex Networks'
  },
  {
    email: 'client.disabled@example.com',
    password: 'DisabledClient123!',
    role: 'client',
    companyName: 'Acme Data Services',
    status: 'disabled'
  }
];

async function upsertUser(connection, account, companyId = null) {
  const passwordHash = await bcrypt.hash(account.password, 12);
  const [result] = await connection.execute(
    `INSERT INTO users (company_id, email, password_hash, role, status)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       id = LAST_INSERT_ID(id),
       company_id = VALUES(company_id),
       password_hash = VALUES(password_hash),
       role = VALUES(role),
       status = VALUES(status)`,
    [companyId, account.email, passwordHash, account.role, account.status ?? 'active']
  );
  return result.insertId;
}

async function upsertCompany(connection, name) {
  await connection.execute(
    `INSERT INTO companies (name) VALUES (?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [name]
  );
  const [[company]] = await connection.execute(
    'SELECT id FROM companies WHERE name = ?',
    [name]
  );
  return company.id;
}

async function upsertLocation(connection, location, companyIds) {
  await connection.execute(
    `INSERT INTO data_centers (name, address) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), address = VALUES(address)`,
    [location.dataCenter, location.address]
  );
  const [[dataCenter]] = await connection.execute(
    'SELECT id FROM data_centers WHERE name = ?',
    [location.dataCenter]
  );

  for (const hallData of location.halls) {
    await connection.execute(
      `INSERT INTO halls (data_center_id, name) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [dataCenter.id, hallData.name]
    );
    const [[hall]] = await connection.execute(
      'SELECT id FROM halls WHERE data_center_id = ? AND name = ?',
      [dataCenter.id, hallData.name]
    );

    for (const room of hallData.rooms) {
      const companyId = companyIds[room.companyName];
      if (!companyId) {
        throw new Error(`Unknown company in full seed data: ${room.companyName}`);
      }
      await connection.execute(
        `INSERT INTO server_rooms (hall_id, company_id, name) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), company_id = VALUES(company_id)`,
        [hall.id, companyId, room.name]
      );
    }
  }
}

function formatUtcDateTime(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

async function upsertBadgeowner(connection, companyId, fixture) {
  const userId = await upsertUser(connection, {
    email: fixture.email,
    password: 'BadgeOwner123!',
    role: 'badgeowner',
    status: fixture.userStatus
  }, companyId);
  const [ownerRows] = await connection.execute(
    'SELECT id, user_id AS userId FROM badge_owners WHERE user_id = ? OR badge_number = ?',
    [userId, fixture.badgeNumber]
  );
  if (ownerRows.some((owner) => String(owner.userId) !== String(userId))) {
    throw new Error(`Badge number is already assigned: ${fixture.badgeNumber}`);
  }

  const ownerValues = [
    companyId,
    fixture.badgeNumber,
    fixture.firstName,
    fixture.lastName,
    fixture.ownerType,
    fixture.ownerExpiresAt ?? null,
    fixture.ownerStatus ?? 'active'
  ];
  let ownerId = ownerRows[0]?.id;
  if (ownerId) {
    await connection.execute(
      `UPDATE badge_owners
       SET company_id = ?, badge_number = ?, first_name = ?, last_name = ?,
           owner_type = ?, expires_at = ?, status = ?
       WHERE id = ?`,
      [...ownerValues, ownerId]
    );
  } else {
    const [result] = await connection.execute(
      `INSERT INTO badge_owners
         (user_id, company_id, badge_number, first_name, last_name,
          owner_type, expires_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, ...ownerValues]
    );
    ownerId = result.insertId;
  }

  const [badgeRows] = await connection.execute(
    'SELECT id, badge_owner_id AS badgeOwnerId FROM badges WHERE serial_number = ?',
    [fixture.serialNumber]
  );
  if (badgeRows.length && String(badgeRows[0].badgeOwnerId) !== String(ownerId)) {
    throw new Error(`Badge serial is already assigned: ${fixture.serialNumber}`);
  }

  const badgeValues = [
    fixture.badgeStatus ?? 'active',
    fixture.validFrom,
    fixture.badgeValidUntil ?? null
  ];
  if (badgeRows.length) {
    await connection.execute(
      `UPDATE badges
       SET status = ?, valid_from = ?, valid_until = ?
       WHERE id = ?`,
      [...badgeValues, badgeRows[0].id]
    );
  } else {
    await connection.execute(
      `INSERT INTO badges
         (badge_owner_id, serial_number, status, valid_from, valid_until)
       VALUES (?, ?, ?, ?, ?)`,
      [ownerId, fixture.serialNumber, ...badgeValues]
    );
  }

  await connection.execute(
    'DELETE FROM badge_owner_room_access WHERE badge_owner_id = ?',
    [ownerId]
  );
  if (fixture.roomNames.length) {
    const [rooms] = await connection.query(
      'SELECT id, name FROM server_rooms WHERE company_id = ? AND name IN (?)',
      [companyId, fixture.roomNames]
    );
    const roomIdsByName = new Map(rooms.map((room) => [room.name, room.id]));
    const accessRows = fixture.roomNames.map((name) => {
      const roomId = roomIdsByName.get(name);
      if (!roomId) {
        throw new Error(`Unknown room in full seed data: ${name}`);
      }
      return [ownerId, roomId];
    });
    await connection.query(
      'INSERT INTO badge_owner_room_access (badge_owner_id, server_room_id) VALUES ?',
      [accessRows]
    );
  }
}

export async function seedFullDataset(connection, acmeCompanyId) {
  const companyIds = {
    'Acme Data Services': acmeCompanyId,
    'Globex Networks': await upsertCompany(connection, 'Globex Networks')
  };

  for (const account of fullAdminAccounts) {
    await upsertUser(connection, account, account.companyName
      ? companyIds[account.companyName]
      : null);
  }

  const locations = [
    {
      dataCenter: 'North DC',
      address: '1 Example Street',
      halls: [
        {
          name: 'Hall A',
          rooms: [
            { name: 'Acme Room 04', companyName: 'Acme Data Services' },
            { name: 'Globex Room 01', companyName: 'Globex Networks' }
          ]
        },
        {
          name: 'Hall B',
          rooms: [{ name: 'Globex Room 02', companyName: 'Globex Networks' }]
        }
      ]
    },
    {
      dataCenter: 'South DC',
      address: '2 Example Avenue',
      halls: [{
        name: 'Hall C',
        rooms: [{ name: 'Globex Room 03', companyName: 'Globex Networks' }]
      }]
    }
  ];
  for (const location of locations) {
    await upsertLocation(connection, location, companyIds);
  }

  const yesterday = formatUtcDateTime(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const nextMonth = formatUtcDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  const tomorrow = formatUtcDateTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const fixtures = [
    {
      email: 'owner.alex@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Alex',
      lastName: 'Morgan',
      badgeNumber: 'ACME-1001',
      serialNumber: 'SERIAL-ACME-1001',
      ownerType: 'long_term',
      validFrom: yesterday,
      roomNames: ['Acme Room 01', 'Acme Room 03']
    },
    {
      email: 'owner.temporary@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Taylor',
      lastName: 'Reed',
      badgeNumber: 'ACME-2001',
      serialNumber: 'SERIAL-ACME-2001',
      ownerType: 'temporary',
      ownerExpiresAt: nextMonth,
      badgeValidUntil: nextMonth,
      validFrom: yesterday,
      roomNames: ['Acme Room 02']
    },
    {
      email: 'owner.expired@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Jordan',
      lastName: 'Lee',
      badgeNumber: 'ACME-2002',
      serialNumber: 'SERIAL-ACME-2002',
      ownerType: 'temporary',
      ownerExpiresAt: yesterday,
      badgeValidUntil: yesterday,
      validFrom: yesterday,
      roomNames: ['Acme Room 02']
    },
    {
      email: 'owner.suspended@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Casey',
      lastName: 'Patel',
      badgeNumber: 'ACME-3001',
      serialNumber: 'SERIAL-ACME-3001',
      ownerType: 'long_term',
      ownerStatus: 'suspended',
      badgeStatus: 'suspended',
      validFrom: yesterday,
      roomNames: ['Acme Room 03']
    },
    {
      email: 'owner.badgeexpired@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Morgan',
      lastName: 'Diaz',
      badgeNumber: 'ACME-2003',
      serialNumber: 'SERIAL-ACME-2003',
      ownerType: 'long_term',
      badgeValidUntil: yesterday,
      validFrom: yesterday,
      roomNames: ['Acme Room 03']
    },
    {
      email: 'owner.noaccess@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Riley',
      lastName: 'Chen',
      badgeNumber: 'ACME-1002',
      serialNumber: 'SERIAL-ACME-1002',
      ownerType: 'long_term',
      validFrom: yesterday,
      roomNames: []
    },
    {
      email: 'owner.future@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Sam',
      lastName: 'Rivera',
      badgeNumber: 'ACME-1003',
      serialNumber: 'SERIAL-ACME-1003',
      ownerType: 'long_term',
      validFrom: tomorrow,
      roomNames: ['Acme Room 04']
    },
    {
      email: 'owner.revoked@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Jamie',
      lastName: 'Brooks',
      badgeNumber: 'ACME-3002',
      serialNumber: 'SERIAL-ACME-3002',
      ownerType: 'long_term',
      ownerStatus: 'revoked',
      badgeStatus: 'revoked',
      validFrom: yesterday,
      roomNames: ['Acme Room 01']
    },
    {
      email: 'owner.disabled@example.com',
      companyName: 'Acme Data Services',
      firstName: 'Avery',
      lastName: 'Kim',
      badgeNumber: 'ACME-1004',
      serialNumber: 'SERIAL-ACME-1004',
      ownerType: 'long_term',
      userStatus: 'disabled',
      validFrom: yesterday,
      roomNames: ['Acme Room 01']
    },
    {
      email: 'owner.globex@example.com',
      companyName: 'Globex Networks',
      firstName: 'Drew',
      lastName: 'Okafor',
      badgeNumber: 'GLOBEX-1001',
      serialNumber: 'SERIAL-GLOBEX-1001',
      ownerType: 'long_term',
      validFrom: yesterday,
      roomNames: ['Globex Room 01', 'Globex Room 03']
    }
  ];

  for (const fixture of fixtures) {
    await upsertBadgeowner(connection, companyIds[fixture.companyName], fixture);
  }
}
