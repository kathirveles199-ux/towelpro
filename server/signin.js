// Sign-in, sessions, "Forgot PIN" and the admin's recovery code, on the server.
// Same rules as the app (src/shared/pin.js): 6-digit PINs, 5 wrong tries lock that ID for 15 minutes.
// Answers are codes the app already translates: wrongPin, locked, notOnFactoryNetwork, noAccess, ...
import { MAX_TRIES, LOCK_MINUTES, pinProblem } from '../src/shared/pin.js';
import { normaliseCode } from '../src/shared/ownerRecovery.js';
import { tx, audit } from './db.js';
import { hashSecret, verifySecret, dummyHash, newToken, tokenHash } from './secrets.js';

const LOCK_MS = LOCK_MINUTES * 60000;
// One phone address may get this many wrong PINs (across all IDs) before it waits too.
export const IP_MAX_TRIES = 30;
const cleanId = (raw) => String(raw ?? '').trim().toUpperCase().slice(0, 10);

// ---------- wrong-try counting (row-locked, so two phones cannot race past the limit) ----------
async function readTries(db, key, now) {
  await db.query('insert into signin_tries (key) values ($1) on conflict do nothing', [key]);
  const { rows: [t] } = await db.query('select count, locked_until from signin_tries where key = $1 for update', [key]);
  const until = t.locked_until ? t.locked_until.getTime() : 0;
  if (until > now) return { locked: true, until, count: t.count };
  return { locked: false, count: until ? 0 : t.count }; // a finished lock starts over
}
async function addFail(db, key, cur, now, max) {
  const count = cur.count + 1;
  const until = count >= max ? now + LOCK_MS : null;
  await db.query('update signin_tries set count = $2, locked_until = $3, updated_at = $4 where key = $1',
    [key, until ? 0 : count, until ? new Date(until) : null, new Date(now)]);
  return until ? { error: 'locked', until } : { error: 'wrongPin', left: max - count };
}
const clearTries = (db, key) => db.query('delete from signin_tries where key = $1', [key]);

// ---------- sign in ----------
// net = { isFactory(ip), isVpn(ip) }. Tailors and supervisors sign in only on the factory Wi-Fi; the admin also through the VPN.
export async function signIn(pool, net, { id: rawId, pin, ip, device, now }) {
  const id = cleanId(rawId);
  if (!id || !pin) return { error: 'wrongPin' };
  return tx(pool, async (db) => {
    const ipKey = `ip:${ip}`;
    const ipTries = await readTries(db, ipKey, now);
    if (ipTries.locked) return { error: 'locked', until: ipTries.until };
    const tries = await readTries(db, id, now);
    if (tries.locked) return { error: 'locked', until: tries.until };

    const { rows: [p] } = await db.query(
      'select p.id, p.name, p.role, p.active, c.pin_hash from people p left join credentials c on c.person_id = p.id where p.id = $1', [id]);
    // Always run the slow check, so an unknown ID answers as slowly as a wrong PIN.
    const pinOk = await verifySecret(String(pin), p?.pin_hash ?? (await dummyHash()));
    if (!pinOk || !p || !p.active || !p.pin_hash) {
      const ipR = await addFail(db, ipKey, ipTries, now, IP_MAX_TRIES);
      const idR = await addFail(db, id, tries, now, MAX_TRIES);
      const r = ipR.error === 'locked' ? ipR : idR;
      await audit(db, { action: 'signInFailed', entity: 'person', entityId: id, after: { ip, locked: r.error === 'locked' } });
      return r;
    }
    if (p.role === 'helper') return { error: 'noAccess' }; // helpers are marked by the supervisor; they do not sign in
    if (!(net.isFactory(ip) || (p.role === 'admin' && net.isVpn(ip)))) {
      await audit(db, { personId: p.id, action: 'signInRefusedNetwork', entity: 'person', entityId: p.id, after: { ip } });
      return { error: 'notOnFactoryNetwork' };
    }
    await clearTries(db, id);
    const token = newToken();
    const { rows: [s] } = await db.query(
      'insert into sessions (token_hash, person_id, mode, device, ip, started_at, last_seen_at) values ($1, $2, $3, $4, $5, $6, $6) returning id',
      [tokenHash(token), p.id, p.role, String(device ?? '').slice(0, 120) || null, ip || null, new Date(now)]);
    await audit(db, { personId: p.id, sessionId: s.id, action: 'signIn', entity: 'session', entityId: s.id, after: { ip, device: device ?? null } });
    return { person: { id: p.id, name: p.name, role: p.role }, mode: p.role, token, sessionId: s.id };
  });
}

// ---------- the session behind a cookie ----------
export async function sessionFrom(pool, token, { now, sessionHours }) {
  if (!token) return null;
  const { rows: [s] } = await pool.query(
    `select s.id, s.person_id, s.mode, s.last_seen_at, p.name, p.role, p.active
       from sessions s join people p on p.id = s.person_id
      where s.token_hash = $1 and s.ended_at is null`, [tokenHash(token)]);
  if (!s) return null;
  const idle = now - s.last_seen_at.getTime() > sessionHours * 3600000;
  if (!s.active || idle) {
    await pool.query("update sessions set ended_at = $2, end_reason = 'idle' where id = $1 and ended_at is null", [s.id, new Date(now)]);
    return null;
  }
  if (now - s.last_seen_at.getTime() > 60000) await pool.query('update sessions set last_seen_at = $2 where id = $1', [s.id, new Date(now)]);
  return { sessionId: s.id, person: { id: s.person_id, name: s.name, role: s.role }, mode: s.mode };
}

export async function signOut(pool, session, now) {
  await tx(pool, async (db) => {
    await db.query("update sessions set ended_at = $2, ended_by = $3, end_reason = 'signedOut' where id = $1 and ended_at is null",
      [session.sessionId, new Date(now), session.person.id]);
    await audit(db, { personId: session.person.id, sessionId: session.sessionId, action: 'signOut', entity: 'session', entityId: session.sessionId });
  });
}

// ---------- "Forgot PIN" ----------
// Same answer whether or not the ID exists ('sent'), so a stranger cannot find out which IDs are real.
// The admin is told to use the recovery code instead ('owner', the code the app already uses).
export async function askPinReset(pool, rawId, now) {
  const id = cleanId(rawId);
  if (!id) return 'needId';
  const { rows: [p] } = await pool.query('select id, role, active from people where id = $1', [id]);
  if (p?.role === 'admin') return 'owner';
  if (p && p.active && p.role !== 'helper') {
    await tx(pool, async (db) => {
      const { rowCount } = await db.query(
        'insert into pin_requests (person_id, asked_at) values ($1, $2) on conflict (person_id) where decision is null do nothing', [id, new Date(now)]);
      if (rowCount) await audit(db, { personId: id, action: 'pinRequest', entity: 'person', entityId: id });
    });
  }
  return 'sent';
}

// ---------- the admin's recovery code ----------
// From the factory Wi-Fi only (the printed code is in the office safe). Works once; sets a new PIN; ends the admin's sessions.
export async function recoverAdmin(pool, net, { id: rawId, code, pin, again, ip, now }) {
  const id = cleanId(rawId);
  if (!net.isFactory(ip)) return { error: 'notOnFactoryNetwork' };
  return tx(pool, async (db) => {
    const key = `${id}:code`;
    const tries = await readTries(db, key, now);
    if (tries.locked) return { error: 'locked', until: tries.until };
    if (String(pin) !== String(again)) return { error: 'mismatch' };
    const bad = pinProblem(pin);
    if (bad) return { error: bad };
    const { rows: [r] } = await db.query(
      `select r.id, r.code_hash from admin_recovery r join people p on p.id = r.admin_id
        where r.admin_id = $1 and p.role = 'admin' and p.active and r.used_at is null and r.replaced_at is null for update of r`, [id]);
    const ok = await verifySecret(normaliseCode(code), r?.code_hash ?? (await dummyHash()));
    if (!r || !ok) {
      const f = await addFail(db, key, tries, now, MAX_TRIES);
      await audit(db, { action: 'recoveryFailed', entity: 'person', entityId: id, after: { ip } });
      return f.error === 'locked' ? f : { error: r ? 'wrongCode' : 'noCode' };
    }
    const at = new Date(now);
    await db.query('update admin_recovery set used_at = $2 where id = $1', [r.id, at]);
    await db.query(
      `insert into credentials (person_id, pin_hash, set_at, set_by) values ($1, $2, $3, $1)
       on conflict (person_id) do update set pin_hash = excluded.pin_hash, set_at = excluded.set_at, set_by = excluded.set_by`,
      [id, await hashSecret(pin), at]);
    await db.query("update sessions set ended_at = $2, end_reason = 'pinReset' where person_id = $1 and ended_at is null", [id, at]);
    await clearTries(db, key);
    await clearTries(db, id);
    await audit(db, { personId: id, action: 'pinResetWithRecoveryCode', entity: 'person', entityId: id, after: { ip } });
    return 'done';
  });
}
