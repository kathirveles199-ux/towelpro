// Server tests against a real PostgreSQL database with SAMPLE data only.
// Set TOWELPRO_TEST_DB to a database server you may create throwaway databases on, for example
//   TOWELPRO_TEST_DB=postgres://postgres:devonly@localhost:54329/postgres npm test
// Without it these tests are skipped (the app's own tests still run).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import fs from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { makePool } from './db.js';
import { migrate } from './migrate.js';
import { buildApp, COOKIE } from './app.js';
import { devSeed } from './scripts/dev-seed.js';
import { createAdmin } from './scripts/create-admin.js';
import { hashSecret, verifySecret } from './secrets.js';
import { parseSettings, networkChecker } from './config.js';

process.env.TZ = 'Asia/Kolkata'; // the factory's clock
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
    expect((await call('GET', '/api/health')).json()).toMatchObject({ ok: true, tables: '011_log_machine.sql' });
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

  // Job orders: admin -> supervisor -> tailor, on sample data (hand-offs H1, H2, H10, H12, H13).
  describe('job orders between the three roles', () => {
    let a, s, t;
    const send = (method, url, cookie, body, requestId = randomUUID()) => app.inject({
      method, url, payload: body, remoteAddress: FACTORY, headers: { cookie: `${COOKIE}=${cookie}`, 'x-request-id': requestId },
    });
    const list = async (cookie) => (await send('GET', '/api/job-orders', cookie)).json();
    const event = (bill, name) => send('POST', `/api/job-orders/${encodeURIComponent(bill)}/events`, a, { event: name });
    const draft = (billNo) => ({
      billNo, company: 'Sample Textiles', received: '2026-12-23', receivedBy: 'Owner', deadline: '2027-01-05',
      items: [{
        name: '', towelType: 'Bath towel', dimensions: '30 x 60 in', colours: 'White, Navy', quantity: '1000',
        rates: { '1/4': '0.30', '1/2': '0.80', '3/4': '1' }, customerPrices: { '1/2': '2.50' },
      }],
    });

    beforeAll(async () => {
      now = T0 + 86400000; // a day on, past any wrong-PIN lock left by the tests above
      // the tests above change sample PINs and lock IDs: set them back
      await pool.query('delete from signin_tries');
      for (const [id, pin] of [['A01', '258036'], ['S01', '567809'], ['T07', '124680']]) {
        await pool.query('update credentials set pin_hash = $2 where person_id = $1', [id, await hashSecret(pin)]);
      }
      await pool.query('update people set active = true');
      a = (await signIn('A01', '258036')).cookie;
      s = (await signIn('S01', '567809')).cookie;
      t = (await signIn('T07', '124680')).cookie;
      expect([a, s, t].every(Boolean)).toBe(true);
    });

    it('lets only the admin create an order, with the app\u2019s own checks', async () => {
      expect((await send('POST', '/api/job-orders', s, draft('9001'))).statusCode).toBe(403);
      expect((await send('POST', '/api/job-orders', t, draft('9001'))).statusCode).toBe(403);
      const bad = draft('9001'); bad.items[0].rates['1/4'] = '';
      expect((await send('POST', '/api/job-orders', a, bad)).json()).toMatchObject({ code: 'invalid', errors: { 'items.0.rate.1/4': 'required' } });
      expect((await send('POST', '/api/job-orders', a, draft('9001'))).statusCode).toBe(201);
      expect((await send('POST', '/api/job-orders', a, draft('9001'))).json().errors.billNo).toBe('billTaken');
    });

    it('saves once when the same request arrives twice, even at the same moment', async () => {
      const id = randomUUID();
      const both = await Promise.all([send('POST', '/api/job-orders', a, draft('A/9002'), id), send('POST', '/api/job-orders', a, draft('A/9002'), id)]);
      expect(both.map((r) => r.statusCode)).toEqual([201, 201]);
      expect((await list(a)).jobs.filter((j) => j.billNo === 'A/9002')).toHaveLength(1);
    });

    it('shows a tailor only active orders, and nobody but the admin a customer price', async () => {
      expect((await list(t)).jobs).toEqual([]);
      expect((await event('9001', 'makeActive')).statusCode).toBe(200);
      expect((await event('9001', 'makeActive')).statusCode).toBe(409);
      const mine = await list(t);
      expect(mine.myBill).toBe('9001');
      expect(mine.jobs.map((j) => j.billNo)).toEqual(['9001']);
      expect(mine.jobs[0].items[0].rates).toEqual({ '1/4': 30, '1/2': 80, '3/4': 100 });
      expect(JSON.stringify([mine, await list(s)])).not.toContain('customerPrice');
      expect((await list(a)).jobs[0].items[0].customerPrices).toEqual({ '1/2': 250 });
    });

    it('keeps every price change', async () => {
      const id = (await list(a)).jobs[0].items[0].id;
      expect((await send('PUT', '/api/job-orders/9001/prices', s, { [id]: { '1/2': '3' } })).statusCode).toBe(403);
      expect((await send('PUT', '/api/job-orders/9001/prices', a, { [id]: { '1/2': '3' } })).json()).toEqual({ changed: 1 });
      expect((await send('PUT', '/api/job-orders/9001/prices', a, { [id]: {} })).json()).toEqual({ changed: 1 });
      expect((await list(a)).jobs[0].items[0].customerPrices).toBeUndefined();
      const { rows } = await pool.query("select price_paise from item_prices where item_id = $1 and stitch = '1/2' order by id", [id]);
      expect(rows.map((r) => r.price_paise)).toEqual([250, 300, null]);
    });

    it('lets the supervisor put a tailor on one of several active orders', async () => {
      expect((await send('POST', '/api/assignments', s, { tailorId: 'T07', billNo: 'A/9002' })).json()).toEqual({ code: 'orderNotActive' });
      expect((await event('A/9002', 'makeActive')).statusCode).toBe(200);
      expect((await list(t)).myBill).toBeNull(); // two orders and no assignment yet
      expect((await send('POST', '/api/assignments', t, { tailorId: 'T07', billNo: 'A/9002' })).statusCode).toBe(403);
      expect((await send('POST', '/api/assignments', s, { tailorId: 'T07', billNo: 'A/9002' })).statusCode).toBe(201);
      expect((await list(t)).myBill).toBe('A/9002');
      expect((await event('A/9002', 'finishStitching')).statusCode).toBe(200);
      expect((await list(t)).myBill).toBe('9001');
    });

    it('corrects, cancels and restores a queued job order', async () => {
      const order = async () => (await list(a)).jobs.find((j) => j.billNo === '9300');
      const item = { name: 'Bath', towelType: 'Bath towel', dimensions: '30 x 60', colours: 'White', quantity: '100', rates: { '1/4': '0.3', '1/2': '0.8', '3/4': '1' } };
      const draft = { billNo: '9300', company: 'Test Textiles', received: '2026-12-20', receivedBy: 'Owner', deadline: '2026-12-30', items: [item] };
      expect((await send('POST', '/api/job-orders', a, draft)).statusCode).toBe(201);
      const changed = { ...draft, company: 'New Name', items: [{ ...item, quantity: '150', rates: { ...item.rates, '1/2': '0.9' } }] };
      expect((await send('PUT', '/api/job-orders/9300', a, changed)).statusCode).toBe(200);
      expect(await order()).toMatchObject({ company: 'New Name', items: [{ id: '9300-1', quantity: 150, rates: { '1/2': 90 } }] });
      expect((await send('POST', '/api/job-orders/9300/events', a, { event: 'cancel', reason: 'twice' })).statusCode).toBe(200);
      expect(await order()).toMatchObject({ cancelReason: 'twice', cancelledBy: 'A01' });
      expect((await send('PUT', '/api/job-orders/9300', a, draft)).statusCode).toBe(409);
      expect((await send('POST', '/api/job-orders/9300/events', a, { event: 'makeActive' })).statusCode).toBe(409);
      expect((await send('POST', '/api/job-orders/9300/events', a, { event: 'restore' })).statusCode).toBe(200);
      expect((await order()).cancelledAt).toBeUndefined();
    });
  });

  // The tailor's day on the server (hand-offs H3, H4, H7, H13), on sample data.
  describe('the tailor\u2019s day', () => {
    let a, t, t2, item;
    const on = (h, m = 0) => new Date(2026, 11, 28, h, m).getTime();
    const post = (url, cookie, body, requestId = randomUUID()) => app.inject({
      method: 'POST', url, payload: body, remoteAddress: FACTORY, headers: { cookie: `${COOKIE}=${cookie}`, 'x-request-id': requestId },
    });
    const day = async (cookie) => (await app.inject({ method: 'GET', url: '/api/my/day', remoteAddress: FACTORY, headers: { cookie: `${COOKIE}=${cookie}` } })).json();
    const line = (qty, extra = {}) => ({ billNo: '9100', itemId: item, stitch: '1/2', colour: 'White', qty, ...extra });
    const signInAll = async () => {
      a = (await signIn('A01', '258036')).cookie;
      t = (await signIn('T07', '124680')).cookie;
      t2 = (await signIn('T12', '432197')).cookie;
    };

    beforeAll(async () => {
      now = on(10, 5);
      await pool.query('delete from signin_tries');
      await pool.query('update credentials set pin_hash = $2 where person_id = $1', ['T12', await hashSecret('432197')]);
      await signInAll();
      expect((await post('/api/job-orders', a, {
        billNo: '9100', company: 'Sample Textiles', received: '2026-12-28', receivedBy: 'Owner', deadline: '2027-01-10',
        items: [{ name: '', towelType: 'Bath towel', dimensions: '30 x 60 in', colours: 'White', quantity: '1000', rates: { '1/4': '0.30', '1/2': '0.80', '3/4': '1' } }],
      })).statusCode).toBe(201);
      expect((await post('/api/job-orders/9100/events', a, { event: 'makeActive' })).statusCode).toBe(200);
      item = '9100-1';
    });

    it('tells the phone who is signed in, the shift timings and the factory time', async () => {
      await signInAll();
      const d = await day(t);
      expect(d.now).toBe(now);
      expect(d.me).toMatchObject({ id: 'T07', machine: 'M07', shiftId: 'D', shiftName: null, schedule: { startHour: 9, endHour: 18 } });
    });

    it('starts on the clock, once, and only for a tailor', async () => {
      expect((await post('/api/my/day/start', a)).statusCode).toBe(403);
      const id = randomUUID();
      const first = (await post('/api/my/day/start', t, undefined, id)).json();
      expect(first.shift.slots).toHaveLength(1);
      expect(first.shift.slots[0]).toMatchObject({ startsAt: on(10, 5), endsAt: on(11), status: 'running' });
      expect((await post('/api/my/day/start', t, undefined, id)).json()).toEqual(first); // a retry
      expect((await post('/api/my/day/start', t)).json()).toEqual({ code: 'alreadyStarted' });
      expect((await day(t2)).shift).toBeNull(); // another tailor sees only their own
    });

    it('records pauses, thread and a needle alert', async () => {
      now = on(10, 10);
      expect((await post('/api/my/day/pause', t)).statusCode).toBe(200);
      now = on(10, 20);
      expect((await post('/api/my/day/resume', t)).statusCode).toBe(200);
      expect((await post('/api/my/maint', t, { kind: 'thread', amount: 0.25, unit: 'kg' })).statusCode).toBe(200);
      expect((await post('/api/my/maint', t, { kind: 'oil', amount: 1.5, unit: 'ml' })).statusCode).toBe(400);
      expect((await post('/api/my/maint', t, { kind: 'oil', amount: 1 })).statusCode).toBe(400); // ml, not a count
      expect((await post('/api/my/maint', t, { kind: 'oil', amount: 1001, unit: 'ml' })).statusCode).toBe(400);
      expect((await post('/api/my/maint', t, { kind: 'oil', amount: 20, unit: 'ml' })).statusCode).toBe(200);
      expect((await post('/api/my/alerts', t, { kind: 'needle' })).statusCode).toBe(200);
      expect((await post('/api/my/alerts', t, { kind: 'needle' })).json()).toEqual({ code: 'alreadyRaised' });
      const d = await day(t);
      expect(d.shift.pauses).toEqual([{ since: on(10, 10), until: on(10, 20), reason: 'break' }]);
      expect(d.shift.slots[0].maint.map((m) => m.kind)).toEqual(['thread', 'oil', 'needle']);
    });

    it('takes the pieces for a finished hour at the order\u2019s rate, not the phone\u2019s', async () => {
      const running = (await day(t)).shift.slots[0];
      expect((await post(`/api/my/slots/${running.id}/entry`, t, { lines: [line(40)] })).json()).toEqual({ code: 'notDue' });
      now = on(11, 2);
      const d = await day(t);
      expect(d.shift.slots.map((x) => x.status)).toEqual(['due', 'running']);
      const url = `/api/my/slots/${d.shift.slots[0].id}/entry`;
      expect((await post(url, t2, { lines: [line(40)] })).statusCode).toBe(404); // not their hour
      expect((await post(url, t, { lines: [line(40, { ratePaise: 999 })] })).statusCode).toBe(400);
      expect((await post(url, t, { lines: [line(40, { colour: 'Pink' })] })).json().errors).toEqual([{ colour: 'chooseColour' }]);
      expect((await post(url, t, { lines: [] })).json()).toEqual({ code: 'needLine' });
      const saved = (await post(url, t, { lines: [line(40)] })).json();
      expect(saved.shift.slots[0].lines).toMatchObject([{ qty: 40, ratePaise: 80, approved: null }]);
      expect((await post(url, t, { lines: [line(40)] })).json()).toEqual({ code: 'notDue' });
    });

    it('still takes an hour worked before its order was finished', async () => {
      now = on(12, 1);
      expect((await post('/api/job-orders/9100/events', a, { event: 'finishStitching' })).statusCode).toBe(200);
      const d = await day(t); // the 11-12 hour is waiting
      const url = `/api/my/slots/${d.shift.slots[1].id}/entry`;
      expect((await post(url, t, { lines: [] })).json()).toEqual({ code: 'needLine' });
      expect((await post(url, t, { lines: [line(30)] })).json().shift.slots[1].lines).toMatchObject([{ qty: 30, ratePaise: 80 }]);
      now = on(14, 1);
      const [, , noon, after] = (await day(t)).shift.slots; // 12-1 began before the order was finished, 1-2 after
      expect((await post(`/api/my/slots/${noon.id}/entry`, t, { lines: [line(5)] })).statusCode).toBe(200);
      expect((await post(`/api/my/slots/${after.id}/entry`, t, { lines: [line(5)] })).statusCode).toBe(400);
      // another order is still being stitched, so the hour is entered on that one
      expect((await post(`/api/my/slots/${after.id}/entry`, t, { lines: [line(0, { billNo: '9001', itemId: '9001-1' })] })).statusCode).toBe(200);
      expect((await post('/api/job-orders/9100/events', a, { event: 'makeActive' })).statusCode).toBe(200);
    });

    it('pauses work for a repair, which the tailor cannot resume', async () => {
      expect((await post('/api/my/alerts', t, { kind: 'repair' })).statusCode).toBe(200);
      expect((await day(t)).shift.pause).toMatchObject({ reason: 'repair' });
      expect((await post('/api/my/day/resume', t)).json()).toEqual({ code: 'notAllowed' });
      const { rows } = await pool.query("select machine_id, status from machine_alerts where kind = 'repair'");
      expect(rows).toEqual([{ machine_id: 'M07', status: 'open' }]);
    });

    it('catches up after the shift, allows overtime, ends and closes the day', async () => {
      now = on(18, 30);
      await signInAll();
      let d = await day(t);
      expect(d.shift.afterHours).toBe(true);
      expect(d.shift.slots).toHaveLength(8); // 10-11 ... 5-6 pm
      d = (await post('/api/my/day/overtime', t)).json();
      expect(d.shift.slots.at(-1)).toMatchObject({ overtime: true, startsAt: on(18, 30), endsAt: on(19) });
      now = on(18, 45);
      d = (await post('/api/my/day/end', t)).json();
      expect(d.shift).toMatchObject({ ending: true, endedAt: null });
      expect((await post('/api/my/day/close', t)).json()).toMatchObject({ code: 'notEnded' });
      for (const s of d.shift.slots.filter((x) => x.status === 'due')) {
        d = (await post(`/api/my/slots/${s.id}/entry`, t, { lines: [line(0)] })).json();
      }
      expect(d.shift.endedAt).toBe(on(18, 45));
      expect((await post('/api/my/day/close', t)).json()).toMatchObject({ shift: null, alerts: [], machine: 'M07' });
      const { rows: [n] } = await pool.query('select count(*)::int as slots from hour_slots');
      expect(n.slots).toBe(9); // the record stays
    });
  });

  it('has every table described in docs/data-model.md, and no other', async () => {
    const doc = fs.readFileSync(new URL('../docs/data-model.md', import.meta.url), 'utf8');
    const inDoc = [...doc.split('## Tables')[1].matchAll(/^\| (`[^|]+) \|/gm)].flatMap((m) => [...m[1].matchAll(/`(\w+)`/g)].map((x) => x[1]));
    const { rows } = await pool.query("select table_name from information_schema.tables where table_schema = 'public' and table_name <> 'schema_migrations'");
    expect(inDoc.sort()).toEqual(rows.map((r) => r.table_name).sort());
  });

  it('keeps the new records to their rules', async () => {
    const bad = [
      "insert into register_marks (work_date, person_id, present, at, by) values ('2026-12-28', 'S01', true, now(), 'S01')", // nobody marks themselves
      "insert into attendance_fixes (work_date, person_id, present, at, by) values ('2026-12-28', 'T01', true, now(), 'A01')", // present needs an in time
      "insert into expenses (id, type, amount_paise, from_date, to_date, at, by) values ('E1', 'Tea', 100, '2026-12-10', '2026-12-01', now(), 'A01')",
      "insert into dispatches (id, bill_no, sent_on, sent_by, received_by, phone, at, by) values ('D1', '9100', '2026-12-28', 'S01', 'X', '12345', now(), 'S01')",
      "insert into pick_lists (list, value, added_by) values ('other', 'x', 'A01')",
    ];
    for (const q of bad) await expect(pool.query(q)).rejects.toThrow();
    await pool.query("insert into pick_lists (list, value, added_by) values ('expenses', 'Water', 'A01')");
  });

  // The supervisor's floor (hand-offs H3, H5, H13), on sample data.
  describe('the supervisor\u2019s floor', () => {
    let s, a, t, t2;
    const on = (h, m = 0) => new Date(2026, 11, 29, h, m).getTime();
    const post = (url, cookie, body, requestId = randomUUID()) => app.inject({
      method: 'POST', url, payload: body, remoteAddress: FACTORY, headers: { cookie: `${COOKIE}=${cookie}`, 'x-request-id': requestId },
    });
    const get = async (url, cookie) => (await app.inject({ method: 'GET', url, remoteAddress: FACTORY, headers: { cookie: `${COOKIE}=${cookie}` } })).json();
    const floor = () => get('/api/floor', s);
    const of = (f, id) => f.tailors.find((x) => x.id === id);
    let lineId;

    beforeAll(async () => {
      now = on(10, 5);
      await pool.query('delete from signin_tries');
      s = (await signIn('S01', '567809')).cookie;
      a = (await signIn('A01', '258036')).cookie;
      t = (await signIn('T07', '124680')).cookie;
      t2 = (await signIn('T12', '432197')).cookie;
      // any order another test left active is finished, so this one is the only one
      for (const j of (await get('/api/job-orders', a)).activeBills) await post(`/api/job-orders/${encodeURIComponent(j)}/events`, a, { event: 'finishStitching' });
      expect((await post('/api/job-orders/9100/events', a, { event: 'makeActive' })).statusCode).toBe(200);
      await post('/api/my/day/start', t);
      await post('/api/my/day/start', t2);
      // a repair left open on an earlier day keeps its machine marked broken until someone fixes it
      const left = (await get('/api/floor', s)).alerts;
      expect(left.some((x) => x.kind === 'repair' && x.machine === 'M07')).toBe(true);
      for (const x of left) await post(`/api/floor/alerts/${x.id}/fix`, s, {});
    });

    it('shows every tailor, to a supervisor but never to a tailor', async () => {
      expect(await get('/api/floor', t)).toEqual({ code: 'noAccess' });
      const f = await floor();
      expect(f.tailors).toHaveLength(20);
      expect(of(f, 'T07')).toMatchObject({ status: 'working', machine: 'M07', billNo: '9100', present: true });
      expect(of(f, 'T01')).toMatchObject({ status: 'notStarted', present: false });
      expect(JSON.stringify(f)).not.toContain('customerPrice');
    });

    it('approves entered pieces once, and the tailor sees the result', async () => {
      now = on(11, 2);
      const day = await get('/api/my/day', t);
      await post(`/api/my/slots/${day.shift.slots[0].id}/entry`, t, { lines: [{ billNo: '9100', itemId: '9100-1', stitch: '1/2', colour: 'White', qty: 40 }] });
      lineId = (await floor()).pending.find((p) => p.tailorId === 'T07' && p.date === '2026-12-29').lineId;
      expect((await post('/api/floor/approvals', t, { entries: [{ lineId, returned: 0 }] })).statusCode).toBe(403);
      expect((await post('/api/floor/approvals', s, { entries: [{ lineId, returned: 41 }] })).json().errors).toEqual({ [lineId]: 'moreThanStitched' });
      expect((await post('/api/floor/approvals', s, { entries: [{ lineId, returned: 3 }] })).json()).toEqual({ approved: 1 });
      expect((await post('/api/floor/approvals', a, { entries: [{ lineId, returned: 0 }] })).json()).toEqual({ code: 'alreadyApproved' });
      expect((await get('/api/my/day', t)).shift.slots[0].lines[0]).toMatchObject({ approved: 37, returned: 3, approvedBy: { id: 'S01', role: 'supervisor', name: expect.any(String) } });
      expect((await floor()).pending.some((p) => p.lineId === lineId)).toBe(false);
    });

    it('closes a repair, and the tailor\u2019s work resumes', async () => {
      now = on(11, 10);
      await post('/api/my/alerts', t, { kind: 'repair' });
      const alert = (await floor()).alerts.find((x) => x.tailorId === 'T07' && x.kind === 'repair' && x.at === now);
      expect(of(await floor(), 'T07').status).toBe('repair');
      now = on(11, 30);
      expect((await post(`/api/floor/alerts/${alert.id}/fix`, s, { servicePaise: 15000, note: 'belt' })).statusCode).toBe(200);
      expect((await post(`/api/floor/alerts/${alert.id}/fix`, s, {})).json()).toEqual({ code: 'alreadyFixed' });
      const day = await get('/api/my/day', t);
      expect(day.shift.pause).toBeNull();
      expect(day.shift.pauses.at(-1)).toEqual({ since: on(11, 10), until: on(11, 30), reason: 'repair' });
      expect(of(await floor(), 'T07').status).not.toBe('repair');
    });

    it('swaps two tailors\u2019 machines, leaving the fault with the broken machine', async () => {
      now = on(11, 40);
      await post('/api/my/alerts', t, { kind: 'repair' });
      expect((await post('/api/floor/moves', s, { tailorId: 'T12', toMachine: 'M07' })).json()).toEqual({ code: 'notAllowed' }); // onto a broken one
      expect((await post('/api/floor/moves', s, { tailorId: 'T07', toMachine: 'M12' })).statusCode).toBe(201);
      const f = await floor();
      expect(of(f, 'T07')).toMatchObject({ machine: 'M12', status: expect.not.stringMatching('repair') });
      expect(of(f, 'T12')).toMatchObject({ machine: 'M07', status: 'repair' });
      expect(f.alerts.find((x) => x.kind === 'repair').machine).toBe('M07');
      const day = await get('/api/my/day', t);
      expect(day).toMatchObject({ machine: 'M12' });
      expect(day.shift.pause).toBeNull();
    });

    it('keeps the tailor moved onto the broken machine waiting, until it is fixed', async () => {
      const waiting = async () => (await get('/api/my/day', t2)).shift.pause;
      expect(await waiting()).toEqual({ since: on(11, 40), reason: 'repair' });
      expect((await post('/api/my/day/resume', t2)).statusCode).toBe(409);
      now = on(12, 0);
      const alert = (await floor()).alerts.find((x) => x.kind === 'repair');
      expect((await post(`/api/floor/alerts/${alert.id}/fix`, s, {})).statusCode).toBe(200);
      expect(await waiting()).toBeNull();
      expect(of(await floor(), 'T12').status).not.toBe('repair');
      expect((await floor()).fixedAlerts[alert.id]).toMatchObject({ by: 'S01' });
    });

    it('keeps counting an order\u2019s earlier days', async () => {
      const job = async () => (await get('/api/job-orders', a)).jobs.find((j) => j.billNo === '9100');
      const sameDay = now;
      now = on(10, 0) + 86400000;
      a = (await signIn('A01', '258036')).cookie; // the day before's sign-in has run out
      expect((await job()).earlier['9100-1']).toBeGreaterThanOrEqual(40);
      expect((await job()).earlierApproved['9100-1']).toBeGreaterThanOrEqual(37);
      now = sameDay;
    });
  });
});
