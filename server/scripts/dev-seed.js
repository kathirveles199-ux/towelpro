// DEVELOPMENT ONLY: fills an empty test database with the app's SAMPLE people and machines, using the
// public demo PINs (A01 258036, S01 567809, T07 124680, T12 432197). `npm run server:dev-seed`
// Refuses unless called with { dev: true } (the --dev flag) and the database is empty, so it can never touch real factory data.
import { loadConfig } from '../config.js';
import { makePool, tx } from '../db.js';
import { migrate } from '../migrate.js';
import { hashSecret } from '../secrets.js';

export const SAMPLE = {
  tailors: ['Lakshmi', 'Selvi', 'Kavitha', 'Ramesh', 'Saranya', 'Muthu', 'Geetha', 'Vijaya', 'Anitha', 'Prakash',
    'Revathi', 'Murugan', 'Jaya', 'Senthil', 'Malar', 'Bharathi', 'Kumar', 'Deepa', 'Sathya', 'Mani'],
  supervisors: [['S01', 'Selvam', 2200000], ['S02', 'Kannan', 2000000]],
  helpers: [['H01', 'Pavithra', 50000], ['H02', 'Sumathi', 48000], ['H03', 'Ravi', 50000], ['H04', 'Kannan', 46000]],
  pins: { A01: '258036', S01: '567809', T07: '124680', T12: '432197' },
};

export async function devSeed(pool, { dev = false } = {}) {
  if (!dev) throw new Error('dev-seed runs only with --dev, on an empty test database');
  return tx(pool, async (db) => {
    const { rows: [{ n }] } = await db.query('select count(*)::int as n from people');
    if (n > 0) throw new Error('The database already has people: dev-seed only fills an empty test database');
    const cols = [[1, 7], [8, 14], [15, 20]];
    for (const [c, [a, b]] of cols.entries()) {
      for (let m = a; m <= b; m++) await db.query("insert into machines (id, col, position, added_by) values ($1, $2, $3, 'dev-seed')", [`M${String(m).padStart(2, '0')}`, c, m - a]);
    }
    const add = (id, name, role, extra = {}) => db.query(
      `insert into people (id, name, role, shift_id, home_machine, daily_wage_paise, monthly_salary_paise, created_by)
       values ($1, $2, $3, 'D', $4, $5, $6, 'dev-seed')`, [id, name, role, extra.machine ?? null, extra.wage ?? null, extra.salary ?? null]);
    await add('A01', 'Owner', 'admin');
    for (const [id, name, salary] of SAMPLE.supervisors) await add(id, name, 'supervisor', { salary });
    for (const [i, name] of SAMPLE.tailors.entries()) await add(`T${String(i + 1).padStart(2, '0')}`, name, 'tailor', { machine: `M${String(i + 1).padStart(2, '0')}` });
    for (const [id, name, wage] of SAMPLE.helpers) await add(id, name, 'helper', { wage });
    for (const [id, pin] of Object.entries(SAMPLE.pins)) await db.query("insert into credentials (person_id, pin_hash, set_by) values ($1, $2, 'dev-seed')", [id, await hashSecret(pin)]);
  });
}

if (process.argv[1]?.endsWith('dev-seed.js')) {
  const pool = makePool(loadConfig().databaseUrl);
  try {
    await migrate(pool);
    await devSeed(pool, { dev: process.argv.includes('--dev') });
    console.log('Sample people and machines added (development only).');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
