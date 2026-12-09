import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';

const demoAccounts = [
  {
    email: 'admin@example.com',
    password: 'Superadmin123!',
    role: 'superadmin',
    companyId: null
  },
  {
    email: 'client@example.com',
    password: 'Client123!',
    role: 'client',
    companyId: null
  }
];

async function upsertUser(connection, account) {
  const passwordHash = await bcrypt.hash(account.password, 12);
  const [result] = await connection.execute(
    `INSERT INTO users (company_id, email, password_hash, role)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       id = LAST_INSERT_ID(id),
       company_id = VALUES(company_id),
       password_hash = VALUES(password_hash),
       role = VALUES(role),
       status = 'active'`,
    [account.companyId, account.email, passwordHash, account.role]
  );
  return result.insertId;
}

async function seed() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.execute(
      `INSERT INTO companies (name) VALUES (?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      ['Acme Data Services']
    );
    const [[company]] = await connection.execute(
      'SELECT id FROM companies WHERE name = ?',
      ['Acme Data Services']
    );

    await upsertUser(connection, { ...demoAccounts[0], companyId: null });
    await upsertUser(connection, { ...demoAccounts[1], companyId: company.id });

    await connection.execute(
      `INSERT INTO data_centers (name, address) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      ['North DC', '1 Example Street']
    );
    const [[dataCenter]] = await connection.execute(
      'SELECT id FROM data_centers WHERE name = ?',
      ['North DC']
    );
    await connection.execute(
      `INSERT INTO halls (data_center_id, name) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [dataCenter.id, 'Hall A']
    );
    const [[hall]] = await connection.execute(
      'SELECT id FROM halls WHERE data_center_id = ? AND name = ?',
      [dataCenter.id, 'Hall A']
    );
    await connection.execute(
      `INSERT INTO server_rooms (hall_id, company_id, name) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [hall.id, company.id, 'Acme Room 01']
    );

    await connection.commit();
    console.log('Demo data is ready.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Unable to seed demo data.', error);
  process.exitCode = 1;
});
