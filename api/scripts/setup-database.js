import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const schemaUrl = new URL('../sql/schema.sql', import.meta.url);
const schema = await readFile(fileURLToPath(schemaUrl), 'utf8');

try {
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }

  const [columns] = await pool.execute(
    `SELECT COLUMN_NAME AS name
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'badge_owners'`
  );
  const existingColumns = new Set(columns.map((column) => column.name));
  const profileColumns = [
    ['first_name', 'VARCHAR(120) NOT NULL DEFAULT \'\''],
    ['last_name', 'VARCHAR(120) NOT NULL DEFAULT \'\''],
    ['phone', 'VARCHAR(40) NULL']
  ];
  for (const [name, definition] of profileColumns) {
    if (!existingColumns.has(name)) {
      await pool.query(`ALTER TABLE badge_owners ADD COLUMN ${name} ${definition}`);
    }
  }

  const [constraints] = await pool.execute(
    `SELECT CONSTRAINT_NAME
     FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND CONSTRAINT_NAME = 'ck_client_requires_company'
       AND CONSTRAINT_TYPE = 'CHECK'`
  );
  if (!constraints.length) {
    const [[invalidClients]] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM users
       WHERE role = 'client' AND company_id IS NULL`
    );
    if (Number(invalidClients.count) > 0) {
      throw new Error(
        `Cannot add ck_client_requires_company: ${invalidClients.count} client account(s) have no company. Assign each client to a company and rerun db:setup.`
      );
    }

    await pool.query(
      `ALTER TABLE users
       ADD CONSTRAINT ck_client_requires_company
       CHECK (role <> 'client' OR company_id IS NOT NULL)`
    );
  }

  console.log('Database schema is ready.');
} catch (error) {
  console.error('Unable to create the database schema.', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
