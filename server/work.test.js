// Stock, parts, machine entries, delivery and earlier days on the server (SAMPLE names and PINs only).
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

describe.skipIf(!ADMIN_URL)('stock, parts, delivery and history', () => {
  const dbName = `towelpro_work_${randomBytes(4).toString('hex')}`;
  let admin, pool, app, now = at(`${DAY}T09:00:00`);
  const cfg = { factoryNetworks: ['192.168.1.0/24'], vpnNetworks: [], trustProxy: false, secureCookies: true, appDir: null, sessionHours: 16 };
  const call = (method, url, { body, cookie } = {}) => app.inject({
    method, url, payload: body, remoteAddress: FACTORY,
    headers: { ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}), ...(method === 'GET' ? {} : { 'x-request-id': randomUUID() }) },
  });
  const signIn = async (id, pin) => (await call('POST', '/api/session', { body: { id, pin } })).cookies.find((c) => c.name === COOKIE).value;
  const setup = (action, args) => call('POST', '/api/setup', { body: { action, args }, cookie: boss });
  const work = (cookie, action, args) => call('POST', '/api/work', { body: { action, args }, cookie });
  const read = async (cookie = boss) => (await call('GET', '/api/work', { cookie })).json();
  const receipt = (item, qty, unitPrice) => ({ form: { item, qty: String(qty), unitPrice: String(unitPrice), date: DAY, supplier: 'Sample Traders', billNo: 'S1' } });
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

  it('keeps the owner’s stock settings and receipts', async () => {
    expect((await setup('addReceipt', receipt('needle', 120, 120))).statusCode).toBe(200);
    expect((await setup('addReceipt', receipt('oil_one', 3, 170))).statusCode).toBe(200);
    expect((await setup('addReceipt', receipt('part:Bobbin', 5, 20))).statusCode).toBe(200);
    expect((await setup('setMinLevel', { key: 'needle', value: '24' })).statusCode).toBe(200);
    expect((await setup('setItemCode', { key: 'needle', value: 'ND-1' })).statusCode).toBe(200);
    expect((await setup('addStockItem', { form: { name: 'Sample tape', measure: 'count', priceBy: 1, min: '2' } })).statusCode).toBe(200);
    const s = (await call('GET', '/api/setup', { cookie: boss })).json();
    expect(s.stock.min.needle).toBe(24);
    expect(s.settings.stockDefs.needle).toMatchObject({ priceBy: 12, code: 'ND-1' });
    expect(s.settings.stockCustom).toMatchObject([{ name: 'Sample tape', measure: 'count' }]);
    const w = await read();
    expect(w.receipts.map((r) => [r.item, r.qty, r.unitPaise])).toEqual([['needle', 120, 1000], ['oil_one', 3, 17000], ['part:Bobbin', 5, 2000]]);
    expect((await call('POST', '/api/setup', { body: { action: 'addReceipt', args: receipt('needle', 1, 1) }, cookie: sup })).statusCode).toBe(403);
  });

  it('records the supervisor’s entries, a correction, parts and a finished bottle', async () => {
    expect((await work(sup, 'addConsumable', { machine: 'M01', kind: 'needle', amount: '2' })).statusCode).toBe(200);
    const [log] = (await read(sup)).consumableAdds;
    expect((await work(sup, 'editConsumable', { id: log.id, amount: '3' })).statusCode).toBe(200);
    expect((await work(sup, 'recordParts', { machine: 'M01', lines: [{ part: 'Bobbin', qty: '2', cost: '40' }], note: 'sample' })).statusCode).toBe(200);
    expect((await work(sup, 'recordParts', { machine: 'M01', lines: [{ part: 'Bobbin', qty: '9', cost: '180' }], note: '' })).statusCode).toBe(409);
    expect((await work(sup, 'issueStock', { form: { item: 'oil_one', qty: '1', machine: 'M01' } })).statusCode).toBe(200);
    expect((await work(sup, 'issueStock', { form: { item: 'oil_one', qty: '5', machine: 'M01' } })).statusCode).toBe(400);
    expect((await work(tailor, 'addConsumable', { machine: 'M01', kind: 'needle', amount: '1' })).statusCode).toBe(403);
    const w = await read();
    expect(w.consumableEdits[log.id]).toMatchObject({ amount: 3, was: 2 });
    expect(w.partChanges).toMatchObject([{ machine: 'M01', part: 'Bobbin', qty: 2, costPaise: 4000, kind: 'maintenance' }]);
    expect(w.stockOuts).toMatchObject([{ item: 'oil_one', qty: 1, costPaise: 17000 }]);
  });

  it('saves counting, damage and dispatch, and shows the next day what was stitched', async () => {
    const item = { name: 'Bath', towelType: 'Bath towel', dimensions: '30 x 60', colours: 'White', quantity: '1000', rates: { '1/4': '0.3', '1/2': '0.8', '3/4': '1' } };
    expect((await call('POST', '/api/job-orders', { cookie: boss, body: { billNo: '9001', company: 'Sample Textiles', received: '2026-12-20', receivedBy: 'Owner', deadline: '2027-01-05', items: [item] } })).statusCode).toBe(201);
    await pool.query(`insert into tailor_shifts (id,tailor_id,work_date,shift_id,start_hour,end_hour,shift_start,shift_end,ot_end,started_at,ended_at,closed_at)
      values ('w1','T07','2026-12-27','D',9,18,'2026-12-27 09:00+05:30','2026-12-27 18:00+05:30','2026-12-27 18:00+05:30','2026-12-27 09:00+05:30','2026-12-27 18:00+05:30','2026-12-27 18:00+05:30')`);
    await pool.query("insert into hour_slots (id,tailor_shift_id,starts_at,ends_at,closed_at,status) values ('ws1','w1','2026-12-27 09:00+05:30','2026-12-27 10:00+05:30','2026-12-27 10:00+05:30','submitted')");
    await pool.query("insert into piece_lines (id,slot_id,line_no,bill_no,item_id,stitch,colour,qty,rate_paise,approved,returned,approved_by) values ('wl1','ws1',1,'9001','9001-1','1/2','White',100,80,90,10,'A01')");
    await pool.query("insert into maint_logs (id,slot_id,kind,amount,at) values ('wm1','ws1','needle',1,'2026-12-27 09:30+05:30')");
    const days = (await read(sup)).floorDays['2026-12-27'];
    expect(days.find((t) => t.id === 'T07')).toMatchObject({ present: true, slots: [{ lines: [{ qty: 100, approved: 90, approvedBy: { id: 'A01', role: 'admin' } }] }] });
    expect(days.find((t) => t.id === 'T12')).toMatchObject({ present: false });
    expect((await read(sup)).material).toMatchObject([{ id: 'wm1', machine: 'M07', kind: 'needle' }]);

    // An entry stays on the machine it was made on, whoever has that machine later (25 Dec 2026).
    await pool.query("update maint_logs set machine_id = 'M07' where id = 'wm1'");
    await pool.query("update people set home_machine = null where id = 'T07'");
    expect((await read(sup)).material).toMatchObject([{ id: 'wm1', machine: 'M07' }]);
    // An older entry without a machine is still sent, so it still leaves the stock.
    await pool.query("update maint_logs set machine_id = null where id = 'wm1'");
    expect((await read(sup)).material).toMatchObject([{ id: 'wm1', machine: null }]);
    await pool.query("update people set home_machine = 'M07' where id = 'T07'");

    const bill = '9001';
    expect((await work(sup, 'recordCounting', { billNo: bill, form: { counts: { '9001-1': '980' }, ready: { '9001-1': '50' }, checkedBy: 'Sample checker' } })).statusCode).toBe(200);
    expect((await work(sup, 'recordDamage', { billNo: bill, form: { itemId: '9001-1', pieces: '5', reason: 'cloth', checkedBy: 'Sample checker' } })).statusCode).toBe(200);
    const send = { date: DAY, sentBy: 'S01', receivedBy: 'Sample buyer', phone: '9876543210', items: { '9001-1': '40' } };
    expect((await work(sup, 'dispatch', { billNo: bill, form: send })).statusCode).toBe(200);
    expect((await work(sup, 'dispatch', { billNo: bill, form: send })).statusCode).toBe(400); // only 10 left ready
    const h = (await read()).handover;
    expect(h.counts[bill]['9001-1'].counted).toBe(980);
    expect(h.ready).toMatchObject([{ items: { '9001-1': 50 }, checkedBy: 'Sample checker' }]);
    expect(h.damages).toMatchObject([{ pieces: 5 }]);
    expect(h.dispatches).toMatchObject([{ items: { '9001-1': 40 }, receivedBy: 'Sample buyer' }]);
  });
});
