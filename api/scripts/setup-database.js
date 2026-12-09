import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const schemaUrl = new URL('../sql/schema.sql', import.meta.url);
const schema = await readFile(fileURLToPath(schemaUrl), 'utf8');

try {
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  console.log('Database schema is ready.');
} catch (error) {
  console.error('Unable to create the database schema.', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
