import { app } from './app.js';
import { config } from './config.js';
import { checkDatabaseConnection, pool } from './db.js';

try {
  await checkDatabaseConnection();
  app.listen(config.PORT, () => {
    console.log(`API listening on http://localhost:${config.PORT}`);
  });
} catch (error) {
  await pool.end();
  console.error('Unable to connect to the configured MySQL database.', error);
  process.exitCode = 1;
}
