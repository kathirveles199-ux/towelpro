// Table set-up: runs each server/migrations/NNN_name.sql once, in order, each in its own transaction,
// and records it in schema_migrations. Run on install and on every update: `npm run server:migrate`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tx } from './db.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export async function migrate(pool, log = () => {}) {
  // Created only when missing: at the factory the running server may not create tables (install/grants.sql).
  const { rows: [t] } = await pool.query("select to_regclass('schema_migrations') as name");
  if (!t.name) await pool.query('create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())');
  const done = new Set((await pool.query('select version from schema_migrations')).rows.map((r) => r.version));
  const files = fs.readdirSync(DIR).filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
  const applied = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(DIR, f), 'utf8');
    await tx(pool, async (db) => {
      await db.query(sql);
      await db.query('insert into schema_migrations (version) values ($1)', [f]);
    });
    applied.push(f);
    log(`applied ${f}`);
  }
  return applied;
}
