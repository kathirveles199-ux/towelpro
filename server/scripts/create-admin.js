// One-time set-up at the factory: creates the admin's account. `npm run server:create-admin`
// The admin types their own ID, name and 6-digit PIN on the factory PC; nothing is written in code or files.
// Refuses if an admin already exists (a lost PIN is reset with the printed recovery code instead).
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { pinProblem } from '../../src/shared/pin.js';
import { DEFAULT_COLUMNS } from '../../src/shared/settings.js';
import { loadConfig } from '../config.js';
import { makePool, tx, audit } from '../db.js';
import { migrate } from '../migrate.js';
import { hashSecret } from '../secrets.js';

export async function createAdmin(pool, { id, name, pin }) {
  if (!/^A\d{2,3}$/.test(id)) throw new Error('The admin ID is A followed by 2 or 3 digits, for example A01');
  if (!name.trim() || name.trim().length > 60) throw new Error('Enter a name of up to 60 characters');
  const bad = pinProblem(pin);
  if (bad) throw new Error(bad === 'pinWeak' ? 'That PIN is too easy to guess' : 'The PIN must be exactly 6 digits');
  return tx(pool, async (db) => {
    const { rows } = await db.query("select 1 from people where role = 'admin'");
    if (rows.length) throw new Error('An admin already exists');
    await db.query("insert into people (id, name, role, created_by) values ($1, $2, 'admin', 'setup')", [id, name.trim()]);
    await db.query("insert into credentials (person_id, pin_hash, set_by) values ($1, $2, 'setup')", [id, await hashSecret(pin)]);
    // The factory's floor as confirmed (Dec 2026): 20 machines in 3 columns. Changed later in Settings → Floor.
    if (!(await db.query('select 1 from machines limit 1')).rows.length) {
      for (const [col, list] of DEFAULT_COLUMNS.entries()) {
        for (const [position, m] of list.entries()) await db.query("insert into machines (id, col, position, added_by) values ($1, $2, $3, 'setup')", [m, col, position]);
      }
    }
    await audit(db, { personId: id, action: 'createAdmin', entity: 'person', entityId: id, after: { name: name.trim() } });
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('create-admin.js')) {
  const pool = makePool(loadConfig().databaseUrl);
  await migrate(pool);
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const id = (await rl.question('Admin ID (for example A01): ')).trim().toUpperCase();
    const name = await rl.question('Admin name: ');
    const pin = (await rl.question('New 6-digit PIN (type it with nobody watching): ')).trim();
    const again = (await rl.question('The same PIN again: ')).trim();
    if (pin !== again) throw new Error('The two PINs are different');
    await createAdmin(pool, { id, name, pin });
    console.log(`Admin ${id} created. Next: sign in and print the recovery code (Settings → Admin recovery code).`);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
}
