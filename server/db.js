// The database connection, and a helper to run several steps as one transaction (all land, or none).
import pg from 'pg';

export function makePool(databaseUrl) {
  // Dates come back as text (yyyy-mm-dd), so a date never shifts by a time zone on the way out.
  pg.types.setTypeParser(1082, (v) => v);
  return new pg.Pool({ connectionString: databaseUrl, max: 10 });
}

export async function tx(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Every change goes in the audit log: who, from which session, what, before and after.
export function audit(db, { personId = null, sessionId = null, action, entity = null, entityId = null, before = null, after = null }) {
  return db.query(
    'insert into audit_log (person_id, session_id, action, entity, entity_id, before, after) values ($1, $2, $3, $4, $5, $6, $7)',
    [personId, sessionId, action, entity, entityId, before && JSON.stringify(before), after && JSON.stringify(after)],
  );
}
