// Settings and people on the server, from an empty factory database (SAMPLE names and PINs only).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { makePool } from './db.js';
import { migrate } from './migrate.js';
import { buildApp, COOKIE } from './app.js';
import { createAdmin } from './scripts/create-admin.js';

process.env.TZ = 'Asia/Kolkata';
const ADMIN_URL = process.env.TOWELPRO_TEST_DB;
const FACTORY = '192.168.1.40';
const T0 = new Date('2026-12-28T09:00:00+05:30').getTime();

describe.skipIf(!ADMIN_URL)('factory set-up on the server', () => {
  const dbName = `towelpro_setup_${randomBytes(4).toString('hex')}`;
  let admin, pool, app, boss, now = T0;
  const cfg = { factoryNetworks: ['192.168.1.0/24'], vpnNetworks: [], trustProxy: false, secureCookies: true, appDir: null, sessionHours: 16 };
  const call = (method, url, { body, cookie, id = randomUUID() } = {}) => app.inject({
    method, url, payload: body, remoteAddress: FACTORY,
    headers: { ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}), ...(method === 'GET' ? {} : { 'x-request-id': id }) },
  });
  const signIn = async (id, pin) => {
    const r = await call('POST', '/api/session', { body: { id, pin } });
    return { status: r.statusCode, body: r.json(), cookie: r.cookies.find((c) => c.name === COOKIE)?.value };
  };
  const change = (action, args = {}, cookie = boss) => call('POST', '/api/setup', { body: { action, args }, cookie });
  const read = async (cookie = boss) => (await call('GET', '/api/setup', { cookie })).json();
  const staff = (role, id, name, pin, extra = {}) => ({ d: { role, id, name, pin, phone: '9876543210', salary: '', joinedOn: '2026-12-01', designation: '', photo: '', today: '2026-12-28', ...extra } });

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`create database ${dbName}`);
    const url = new URL(ADMIN_URL); url.pathname = `/${dbName}`;
    pool = makePool(url.toString());
    await migrate(pool);
    await createAdmin(pool, { id: 'A01', name: 'Owner', pin: '258036' });
    app = await buildApp({ pool, cfg, clock: () => now });
    boss = (await signIn('A01', '258036')).cookie;
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await admin?.query(`drop database if exists ${dbName}`);
    await admin?.end();
  });

  it('keeps the ml of one oil top-up; it is empty until the admin sets it', async () => {
    expect((await read()).settings.oilTopupMl).toBe(null);
    expect((await change('setOilTopup', { value: '1001' })).statusCode).toBe(400);
    expect((await change('setOilTopup', { value: '25' })).statusCode).toBe(200);
    expect((await read()).settings.oilTopupMl).toBe(25);
    await change('setOilTopup', { value: '' });
    expect((await read()).settings.oilTopupMl).toBe(null);
  });

  it('starts with the factory floor and no sample people', async () => {
    const s = await read();
    expect(s.people).toEqual([]);
    expect(s.settings.columns.map((c) => c.length)).toEqual([7, 7, 6]);
    expect(s.settings.lists.companies).toEqual([]);
  });

  it('adds real staff, who can then sign in; the PIN is stored scrambled', async () => {
    expect((await change('addEmployee', staff('tailor', 'T01', 'Meena', '482915'))).statusCode).toBe(200);
    expect((await change('addEmployee', staff('supervisor', 'S01', 'Arun', '739164', { salary: '18000' }))).statusCode).toBe(200);
    expect((await change('addEmployee', staff('helper', 'H01', 'Devi', '615283', { salary: '450' }))).statusCode).toBe(200);
    expect((await change('assignMachine', { tailorId: 'T01', machine: 'M03' })).statusCode).toBe(200);

    const s = await read();
    expect(s.people.map((p) => [p.id, p.name, p.machine, p.pin])).toEqual([['H01', 'Devi', null, false], ['S01', 'Arun', null, true], ['T01', 'Meena', 'M03', true]]);
    expect(s.people[1].salaryPaise).toBe(1800000);
    const { rows } = await pool.query("select pin_hash from credentials where person_id = 'T01'");
    expect(rows[0].pin_hash).toMatch(/^scrypt\$/);
    const { rows: log } = await pool.query('select after::text as t from audit_log');
    expect(log.map((r) => r.t).join()).not.toContain('482915');

    const t = await signIn('T01', '482915');
    expect(t.body.person).toMatchObject({ id: 'T01', name: 'Meena' });
    expect((await call('GET', '/api/my/day', { cookie: t.cookie })).json().me).toMatchObject({ name: 'Meena', machine: 'M03' });
    expect((await signIn('H01', '615283')).status).toBe(401); // helpers do not sign in
  });

  it('gives each role only what it needs, and only the admin may change', async () => {
    const t = (await signIn('T01', '482915')).cookie;
    const mine = await read(t);
    expect(mine.people.map((p) => p.id)).toEqual(['T01']);
    const s = (await signIn('S01', '739164')).cookie;
    const floor = await read(s);
    expect(floor.people).toHaveLength(3);
    expect(JSON.stringify(floor)).not.toMatch(/9876543210|salaryPaise|dailyWagePaise|recovery|pinRequests/);
    expect((await change('setActive', { id: 'T01', active: false }, s)).statusCode).toBe(403);
    expect((await call('POST', '/api/admin-recovery/make', { cookie: s })).statusCode).toBe(403);
    expect((await call('GET', '/api/setup')).statusCode).toBe(401);
  });

  it('refuses what the app rules refuse', async () => {
    expect((await change('addEmployee', staff('tailor', 'T01', 'Again', '482916'))).statusCode).toBe(400);
    expect((await change('addEmployee', staff('tailor', 'T02', 'Weak', '123456'))).statusCode).toBe(400);
    expect((await change('retireMachine', { machine: 'M03' })).statusCode).toBe(400);
    expect((await change('noSuchThing')).statusCode).toBe(400);
  });

  it('Forgot PIN: the admin sees the request and a new PIN signs the old phone out', async () => {
    const old = (await signIn('T01', '482915')).cookie;
    await call('POST', '/api/pin-requests', { body: { id: 'T01' } });
    expect((await read()).pinRequests.map((r) => r.id)).toEqual(['T01']);
    expect((await change('resetPin', { id: 'T01', pin: '590372' })).statusCode).toBe(200);
    expect((await read()).pinRequests).toEqual([]);
    expect((await call('GET', '/api/session', { cookie: old })).statusCode).toBe(401);
    expect((await signIn('T01', '482915')).status).toBe(401);
    expect((await signIn('T01', '590372')).status).toBe(200);
  });

  it('a person who leaves is signed out and cannot sign in; coming back works', async () => {
    const c = (await signIn('T01', '590372')).cookie;
    await change('setActive', { id: 'T01', active: false });
    expect((await call('GET', '/api/session', { cookie: c })).statusCode).toBe(401);
    expect((await signIn('T01', '590372')).status).toBe(401);
    expect((await read()).people.find((p) => p.id === 'T01')).toMatchObject({ active: false, machine: null });
    await change('setActive', { id: 'T01', active: true });
    expect((await signIn('T01', '590372')).status).toBe(200);
  });

  it('saves floor, shift, overtime and list changes', async () => {
    await change('addMachine', { col: 2 });
    await change('moveMachine', { machine: 'M21', dir: 'up' });
    await change('retireMachine', { machine: 'M01' });
    await change('addColumn');
    let s = await read();
    expect(s.settings.columns.map((c) => c.length)).toEqual([6, 7, 7, 0]);
    expect(s.settings.columns[2].at(-2)).toBe('M21');
    expect(s.settings.retired).toEqual(['M01']);

    await change('setShift', { shiftId: 'D', form: { name: 'Day', startHour: 8, endHour: 17 } });
    expect((await change('setOvertimeLimit', { shiftId: 'D', value: 21 })).statusCode).toBe(200);
    await change('addShift', { form: { name: 'Late', startHour: 14, endHour: 22 } });
    s = await read();
    expect(s.settings.shifts).toContainEqual(expect.objectContaining({ shiftId: 'D', from: '2026-12-29', startHour: 8, endHour: 17 }));
    expect(s.settings.otLimits).toContainEqual(expect.objectContaining({ shiftId: 'D', from: '2026-12-28', hour: 21 }));
    expect(s.settings.shiftList).toContainEqual(expect.objectContaining({ id: 'S1', name: 'Late' }));
    await change('removeShift', { shiftId: 'S1' });
    expect((await read()).settings.shiftsRemoved).toEqual(['S1']);

    await change('addListValue', { key: 'companies', value: 'Sample Textiles' });
    await change('addListValue', { key: 'colours', value: 'Green' });
    await change('removeListValue', { key: 'colours', value: 'Navy' });
    s = await read();
    expect(s.settings.lists.companies).toEqual(['Sample Textiles']);
    expect(s.settings.lists.colours).toContain('Green');
    expect(s.settings.lists.colours).not.toContain('Navy');
    for (const v of s.settings.lists.sizes) await change('removeListValue', { key: 'sizes', value: v });
    expect((await read()).settings.lists.sizes).toEqual([]); // stays empty
  });

  it('keeps one request from being saved twice, and makes the recovery code', async () => {
    const id = randomUUID();
    const body = { action: 'addMachine', args: { col: 0 } };
    await call('POST', '/api/setup', { body, cookie: boss, id });
    await call('POST', '/api/setup', { body, cookie: boss, id });
    expect((await read()).settings.columns[0]).toHaveLength(7);

    const { code } = (await call('POST', '/api/admin-recovery/make', { cookie: boss })).json();
    expect((await read()).recovery).toMatchObject({ usedAt: null });
    const used = await call('POST', '/api/admin-recovery/use', { body: { id: 'A01', code, pin: '904817', again: '904817' } });
    expect(used.statusCode).toBe(200);
    expect((await signIn('A01', '904817')).status).toBe(200);
  });
});
