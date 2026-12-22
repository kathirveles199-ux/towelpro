// Brings the tables up to date (install and every update): `npm run server:migrate`.
import { loadConfig } from '../config.js';
import { makePool } from '../db.js';
import { migrate } from '../migrate.js';

const pool = makePool(loadConfig().databaseUrl);
try {
  const applied = await migrate(pool, (m) => console.log(m));
  console.log(applied.length ? `${applied.length} step(s) applied.` : 'Tables are up to date.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
