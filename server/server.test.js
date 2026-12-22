// Server tests against a real PostgreSQL database with SAMPLE data only.
// Set TOWELPRO_TEST_DB to a database server you may create throwaway databases on, for example
//   TOWELPRO_TEST_DB=postgres://postgres:devonly@localhost:54329/postgres npm test
// Without it these tests are skipped (the app's own tests still run).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { makePool } from './db.js';
import { migrate } from './migrate.js';
import { buildApp, COOKIE } from './app.js';
import { devSeed } from './scripts/dev-seed.js';
import { createAdmin } from './scripts/create-admin.js';
import { hashSecret, verifySecret } from './secrets.js';
import { parseSettings, networkChecker } from './config.js';

const ADMIN_URL = process.env.TOWELPRO_TEST_DB;
const FACTORY = '192.168.1.40', VPN = '10.8.0.5', OUTSIDE = '203.0.113.9';
const T0 = new Date('2026-12-22T09:00:00+05:30').getTime();

describe('settings and secrets', () => {
  it('reads the settings file and checks networks', () => {
    expect(parseSettings('# note\nA=1\nB = "two"\n\nC=x=y')).toEqual({ A: '1', B: 'two', C: 'x=y' });
    const ok = networkChecker(['192.168.1.0/24']);
    expect(ok('192.168.1.40')).toBe(true);
    expect(ok('::ffff:192.168.1.40')).toBe(true);
    expect(ok('192.168.2.40')).toBe(false);
    expect(ok(undefined)).toBe(false);
  });
  it('scrambles a PIN so it can be checked but not read', async () => {
    const h = await hashSecret('124680');
    expect(h).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(h).not.toContain('124680');
    expect(await verifySecret('124680', h)).toBe(true);
    expect(await verifySecret('124681', h)).toBe(false);
    expect(await hashSecret('124680')).not.toBe(h); // a new salt each time
  });
});

describe.skipIf(!ADMIN_URL)('server with a test database', () => {
  const dbName = `towelpro_test_${randomBytes(4).toString('hex')}`;
  let admin, pool, app, now = T0;
  const clock = () => now;
  const cfg = { factoryNetworks: ['192.168.1.0/24', '127.0.0.1/32'], vpnNetworks: ['10.8.0.0/24'], trustProxy: false, secureCookies: true, appDir: null, sessionHours: 16 };
  const call = (method, url, { body, ip = FACTORY, cookie } = {}) => app.inject({
    method, url, payload: body, remoteAddress: ip, headers: cookie ? { cookie: `${COOKIE}=${cookie}` } : {},
  });
  const signIn = async (id, pin, ip) => {
    const r = await call('POST', '/api/session', { body: { id, pin }, ip });
    return { r, cookie: r.cookies.find((c) => c.name === COOKIE)?.value, body: r.json() };
  };

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`create database ${dbName}`);
    const url = new URL(ADMIN_URL); url.pathname = `/${dbName}`;
    pool = makePool(url.toString());
    await migrate(pool);
    await expect(devSeed(pool)).rejects.toThrow('only with --dev');
    await devSeed(pool, { dev: true });
    app = await buildApp({ pool, cfg, clock });
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await admin?.query(`drop database if exists ${dbName}`);
    await admin?.end();
  });

  it('sets up the tables once, with the Day shift', async () => {
    expect(await migrate(pool)).toEqual([]);
    const { rows } = await pool.query('select s.name, t.start_hour, t.end_hour from shifts s join shift_timings t on t.shift_id = s.id');
    expect(rows).toEqual([{ name: 'Day', start_hour: 9, end_hour: 18 }]);
    expect((await call('GET', '/api/health')).json()).toMatchObject({ ok: true, tables: '001_foundation.sql' });
  });

  it('refuses data that breaks the rules', async () => {
    const bad = [
      "insert into people (id, name, role, created_by) values ('T99', 'X', 'helper', 't')",                       // ID letter must match the role
      "insert into people (id, name, role, monthly_salary_paise, created_by) values ('H09', 'X', 'helper', 100, 't')", // helpers have a daily wage
      "insert into people (id, name, role, phone, created_by) values ('T98', 'X', 'tailor', '12345', 't')",       // phone format
      "insert into credentials (person_id, pin_hash, set_by) values ('T01', '124680', 't')",                       // a PIN is never stored as typed
      "insert into shift_timings (shift_id, valid_from, start_hour, end_hour, created_by) values ('D', '2027-01-01', 9, 11, 't')", // 2-hour shift
    ];
    for (const q of bad) await expect(pool.query(q)).rejects.toThrow();
    expect((await pool.query("select count(*)::int as n from people where id in ('T99','H09','T98')")).rows[0].n).toBe(0);
  });

  it('signs in with a secure cookie, answers who is signed in, and signs out', async () => {
    const { r, cookie, body } = await signIn('t07', '124680');
    expect(r.statusCode).toBe(200);
    expect(body).toEqual({ person: { id: 'T07', name: 'Geetha', role: 'tailor' }, mode: 'tailor' });
    const c = r.cookies.find((x) => x.name === COOKIE);
    expect(c).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
    const stored = await pool.query('select token_hash from sessions where person_id = $1', ['T07']);
    expect(stored.rows[0].token_hash).not.toBe(cookie); // only a hash of the token is kept
    expect((await call('GET', '/api/session', { cookie })).json()).toMatchObject({ person: { id: 'T07' } });
    expect((await call('DELETE', '/api/session', { cookie })).statusCode).toBe(200);
    expect((await call('GET', '/api/session', { cookie })).json()).toEqual({ code: 'signedOut' });
    const log = await pool.query("select action from audit_log where person_id = 'T07' order by id");
    expect(log.rows.map((x) => x.action)).toEqual(['signIn', 'signOut']);
  });

  it('5 wrong PINs lock that ID for 15 minutes; an unknown ID answers the same way', async () => {
    for (let i = 4; i >= 1; i--) expect((await signIn('T12', '000001')).body).toEqual({ code: 'wrongPin', left: i });
    expect((await signIn('T12', '000001')).body.code).toBe('locked');
    expect((await signIn('T12', '432197')).body.code).toBe('locked'); // even the right PIN waits
    expect((await signIn('T13', '000001')).body).toEqual({ code: 'wrongPin', left: 4 }); // others are not affected
    expect((await signIn('T77', '000001')).body).toEqual({ code: 'wrongPin', left: 4 }); // no such tailor: same answer
    now += 15 * 60000;
    expect((await signIn('T12', '432197')).r.statusCode).toBe(200);
  });

  it('tailors and supervisors sign in only on the factory Wi-Fi; the admin also through the VPN', async () => {
    expect((await signIn('S01', '567809', OUTSIDE)).body).toEqual({ code: 'notOnFactoryNetwork' });
    expect((await signIn('S01', '567809', VPN)).body).toEqual({ code: 'notOnFactoryNetwork' });
    expect((await signIn('A01', '258036', VPN)).r.statusCode).toBe(200);
    expect((await signIn('A01', '258036', OUTSIDE)).body).toEqual({ code: 'notOnFactoryNetwork' });
    // A tailor's session stops working away from the factory Wi-Fi.
    const { cookie } = await signIn('T07', '124680');
    expect((await call('GET', '/api/session', { cookie, ip: OUTSIDE })).statusCode).toBe(401);
    expect((await call('GET', '/api/session', { cookie })).statusCode).toBe(200);
  });

  it('helpers do not sign in; an inactive person cannot; an unused session ends', async () => {
    await pool.query("insert into credentials (person_id, pin_hash, set_by) values ('H01', $1, 't')", [await hashSecret('135792')]);
    expect((await signIn('H01', '135792')).body).toEqual({ code: 'noAccess' });
    const { cookie } = await signIn('T01', '124680').then(async () => {
      await pool.query("insert into credentials (person_id, pin_hash, set_by) values ('T01', $1, 't')", [await hashSecret('246813')]);
      return signIn('T01', '246813');
    });
    await pool.query("update people set active = false where id = 'T01'");
    expect((await call('GET', '/api/session', { cookie })).statusCode).toBe(401);
    expect((await signIn('T01', '246813')).body.code).toBe('wrongPin');
    const s = await signIn('S01', '567809');
    now += 17 * 3600000;
    expect((await call('GET', '/api/session', { cookie: s.cookie })).statusCode).toBe(401);
    const ended = await pool.query("select end_reason from sessions where person_id = 'S01' order by started_at desc limit 1");
    expect(ended.rows[0].end_reason).toBe('idle');
  });

  it('one phone address cannot try one PIN against every ID', async () => {
    const ip = '192.168.1.77';
    let last;
    for (let i = 0; i < 30; i++) last = (await signIn(`T${String(40 + i)}`, '111112', ip)).body;
    expect(last.code).toBe('locked');
    expect((await signIn('T07', '124680', ip)).body.code).toBe('locked');
    expect((await signIn('T07', '124680')).r.statusCode).toBe(200); // another phone is fine
  });

  it('Forgot PIN: a request for a real person, the same answer for anyone, the admin uses the code', async () => {
    const ask = async (id) => (await call('POST', '/api/pin-requests', { body: { id } })).json().result;
    expect(await ask('')).toBe('needId');
    expect(await ask('t07')).toBe('sent');
    expect(await ask('T07')).toBe('sent');
    expect(await ask('T88')).toBe('sent');
    expect(await ask('H02')).toBe('sent');
    expect(await ask('A01')).toBe('owner');
    const { rows } = await pool.query('select person_id from pin_requests where decision is null');
    expect(rows.map((r) => r.person_id)).toEqual(['T07']);
  });

  it("the admin's recovery code sets a new PIN once, from the factory Wi-Fi only", async () => {
    await pool.query("insert into admin_recovery (admin_id, code_hash, made_by) values ('A01', $1, 'A01')", [await hashSecret('ABCDEFGHJKMN')]);
    const { cookie } = await signIn('A01', '258036');
    const use = (body, ip) => call('POST', '/api/admin-recovery/use', { body: { id: 'A01', ...body }, ip });
    expect((await use({ code: 'ABCD-EFGH-JKMN', pin: '482913', again: '482913' }, VPN)).json()).toEqual({ code: 'notOnFactoryNetwork' });
    expect((await use({ code: 'ABCD-EFGH-JKMN', pin: '482913', again: '482914' })).json()).toEqual({ code: 'mismatch' });
    expect((await use({ code: 'ABCD-EFGH-JKMN', pin: '123456', again: '123456' })).json()).toEqual({ code: 'pinWeak' });
    expect((await use({ code: 'ZZZZ-ZZZZ-ZZZZ', pin: '482913', again: '482913' })).json()).toEqual({ code: 'wrongCode' });
    expect((await use({ code: 'abcd efgh jkmn', pin: '482913', again: '482913' })).json()).toEqual({ result: 'done' });
    expect((await call('GET', '/api/session', { cookie })).statusCode).toBe(401); // old sessions ended
    expect((await signIn('A01', '258036')).body.code).toBe('wrongPin');
    expect((await signIn('A01', '482913')).r.statusCode).toBe(200);
    expect((await use({ code: 'ABCD-EFGH-JKMN', pin: '573920', again: '573920' })).json()).toEqual({ code: 'noCode' }); // works once
  });

  it('answers codes, not pages, and sends safety headers', async () => {
    const r = await call('GET', '/api/nothing-here');
    expect(r.json()).toEqual({ code: 'notFound' });
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
    expect((await call('POST', '/api/session', { body: { id: 'T07', pin: '124680', extra: 1 } })).json()).toEqual({ code: 'badRequest' });
  });

  it('the first admin is created once, by hand, with a good PIN', async () => {
    await expect(createAdmin(pool, { id: 'A02', name: 'Second', pin: '482913' })).rejects.toThrow('An admin already exists');
    await expect(createAdmin(pool, { id: 'A02', name: 'Second', pin: '111111' })).rejects.toThrow('too easy');
  });
});
