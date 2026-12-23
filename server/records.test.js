// Attendance and expenses on the server (SAMPLE names and PINs only).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { makePool } from './db.js';
import { migrate } from './migrate.js';
import { buildApp, COOKIE } from './app.js';
import { devSeed } from './scripts/dev-seed.js';

process.env.TZ = 'Asia/Kolkata';
const ADMIN_URL = process.env.TOWELPRO_TEST_DB;
const FACTORY = '192.168.1.40';
const at = (s) => new Date(`${s}+05:30`).getTime();
const DAY = '2026-12-28';

describe.skipIf(!ADMIN_URL)('attendance and expenses', () => {
  const dbName = `towelpro_rec_${randomBytes(4).toString('hex')}`;
  let admin, pool, app, now = at(`${DAY}T09:00:00`);
  const cfg = { factoryNetworks: ['192.168.1.0/24'], vpnNetworks: [], trustProxy: false, secureCookies: true, appDir: null, sessionHours: 16 };
  const call = (method, url, { body, cookie } = {}) => app.inject({
    method, url, payload: body, remoteAddress: FACTORY,
    headers: { ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}), ...(method === 'GET' ? {} : { 'x-request-id': randomUUID() }) },
  });
  const signIn = async (id, pin) => (await call('POST', '/api/session', { body: { id, pin } })).cookies.find((c) => c.name === COOKIE).value;
  const change = (cookie, action, args = {}) => call('POST', '/api/records', { body: { action, args }, cookie });
  const read = async (cookie) => (await call('GET', '/api/records', { cookie })).json();
  let boss, sup, tailor;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`create database ${dbName}`);
    const url = new URL(ADMIN_URL); url.pathname = `/${dbName}`;
    pool = makePool(url.toString());
    await migrate(pool);
    await devSeed(pool, { dev: true });
    app = await buildApp({ pool, cfg, clock: () => now });
    boss = await signIn('A01', '258036'); sup = await signIn('S01', '567809'); tailor = await signIn('T07', '124680');
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await admin?.query(`drop database if exists ${dbName}`);
    await admin?.end();
  });

  it('records the supervisor’s own Start and End at the server’s time', async () => {
    expect((await change(sup, 'startShift')).statusCode).toBe(200);
    now = at(`${DAY}T12:00:00`);
    await change(sup, 'startShift'); // already started: the first time stays
    expect((await read(sup)).staffShifts[DAY].S01).toEqual({ in: at(`${DAY}T09:00:00`), out: null });
    expect((await change(sup, 'endShift')).statusCode).toBe(200);
    expect((await read(sup)).staffShifts[DAY].S01.out).toBe(now);
    expect((await change(sup, 'endShift')).statusCode).toBe(400);
    expect((await change(boss, 'startShift')).statusCode).toBe(403);
  });

  it('keeps marks and corrections, and refuses marking oneself or a supervisor', async () => {
    expect((await change(sup, 'markRegister', { date: DAY, id: 'H01', present: true })).statusCode).toBe(200);
    await change(sup, 'markRegister', { date: DAY, id: 'H01', present: false });
    const r = (await read(sup)).register[DAY].H01;
    expect(r).toMatchObject({ present: false, by: 'S01' });
    expect(r.history).toHaveLength(1);
    expect((await change(sup, 'markRegister', { date: DAY, id: 'S01', present: true })).statusCode).toBe(400);
    expect((await change(sup, 'markRegister', { date: DAY, id: 'S02', present: true })).statusCode).toBe(403);
    expect((await change(boss, 'markRegister', { date: DAY, id: 'S02', present: true })).statusCode).toBe(200);
    expect((await change(sup, 'markRegister', { date: '2026-12-29', id: 'H01', present: true })).statusCode).toBe(400);

    await change(sup, 'setAttendance', { date: DAY, id: 'T01', form: { present: true, in: '09:10', out: '18:00', note: 'forgot' } });
    await change(sup, 'setAttendance', { date: DAY, id: 'T01', form: { present: false } });
    const fix = (await read(boss)).attendance[DAY].T01;
    expect(fix.present).toBe(false);
    expect(fix.history[0]).toMatchObject({ in: '09:10', out: '18:00', note: 'forgot' });
    expect((await change(sup, 'setAttendance', { date: DAY, id: 'T01', form: { present: true } })).statusCode).toBe(400);
  });

  it('works out a tailor’s day from their own Start and End', async () => {
    now = at(`${DAY}T13:00:00`);
    expect((await call('POST', '/api/my/day/start', { cookie: tailor, body: {} })).statusCode).toBe(200);
    now = at(`${DAY}T15:00:00`);
    let d = (await read(sup)).tailorDays[DAY].T07;
    expect(d).toMatchObject({ present: true, in: at(`${DAY}T13:00:00`), out: null, outAuto: false, workingMs: 2 * 3600000 });
    now = at(`${DAY}T19:30:00`); // never signed out
    d = (await read(sup)).tailorDays[DAY].T07;
    expect(d).toMatchObject({ out: at(`${DAY}T18:00:00`), outAuto: true, workingMs: 5 * 3600000 });
  });

  it('keeps expenses for the admin only; cancelled ones stay on record', async () => {
    const form = { type: 'Rent', amount: '15000', from: '2026-12-01', to: '2026-12-31', note: '' };
    expect((await change(sup, 'addExpense', { form })).statusCode).toBe(403);
    expect((await read(boss)).expenses).toEqual([]);
    expect((await change(boss, 'addExpense', { form })).statusCode).toBe(200);
    expect((await change(boss, 'addExpense', { form: { ...form, amount: '-1' } })).statusCode).toBe(400);
    const [e] = (await read(boss)).expenses;
    expect(e).toMatchObject({ type: 'Rent', amountPaise: 1500000, from: '2026-12-01', to: '2026-12-31' });
    expect((await change(boss, 'cancelExpense', { id: e.id })).statusCode).toBe(200);
    expect((await read(boss)).expensesCancelled[e.id].by).toBe('A01');
    expect((await read(sup)).expenses).toBeUndefined();
    expect((await call('GET', '/api/records', { cookie: tailor })).statusCode).toBe(403);
  });
});
