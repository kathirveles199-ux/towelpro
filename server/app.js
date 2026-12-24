// The TOWEL PRO server: the API under /api, and the app's built screens.
// buildApp is separate from starting it, so the tests can run it against a test database.
import './factory.js';
import fs from 'node:fs';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { networkChecker } from './config.js';
import { signIn, sessionFrom, signOut, askPinReset, recoverAdmin } from './signin.js';
import { ordersFor, once, saveNewOrder, saveOrderChange, savePrices, saveOrderEvent, saveAssignment } from './orders.js';
import { tailorDay } from './tailorDay.js';
import { recordsFor, changeRecords, myHistory } from './records.js';
import { workFor, changeWork, fitParts, WORK_ACTIONS } from './work.js';
import { setupFor, changeSetup, makeRecoveryCode } from './setup.js';
import { SETUP_ACTIONS } from '../src/admin/setupActions.js';
import { floorFor, approveLines, fixAlert, swapMachines, settle } from './floor.js';

export const COOKIE = 'tp_session';
const COOKIE_DAYS = 7; // the browser keeps the cookie this long; the server also ends a session after SESSION_HOURS unused

export async function buildApp({ pool, cfg, clock = () => Date.now(), logger = false }) {
  // removeAdditional: false = a request with fields the API does not expect is refused, not quietly trimmed.
  const app = Fastify({ logger, trustProxy: cfg.trustProxy, bodyLimit: 256 * 1024, ajv: { customOptions: { removeAdditional: false } } });
  const isFactory = networkChecker(cfg.factoryNetworks);
  const isVpn = networkChecker(cfg.vpnNetworks);
  const net = { isFactory, isVpn };

  await app.register(cookie);

  // Plain security headers on every answer: no framing, no guessing file types, only our own scripts.
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    return payload;
  });

  // Who is calling: the session behind the cookie, or nobody. Tailors and supervisors only from the factory Wi-Fi.
  app.decorateRequest('session', null);
  app.addHook('preHandler', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    const s = await sessionFrom(pool, req.cookies[COOKIE], { now: clock(), sessionHours: cfg.sessionHours });
    if (s && (s.mode === 'admin' ? isFactory(req.ip) || isVpn(req.ip) : isFactory(req.ip))) req.session = s;
  });
  const needSession = async (req, reply) => {
    if (!req.session) return reply.code(401).send({ code: 'signedOut' });
  };

  const setCookie = (reply, token) => reply.setCookie(COOKIE, token, {
    httpOnly: true, secure: cfg.secureCookies, sameSite: 'strict', path: '/', maxAge: COOKIE_DAYS * 86400,
  });

  // ---------- health ----------
  app.get('/api/health', async () => {
    const { rows: [r] } = await pool.query('select now() as at, (select max(version) from schema_migrations) as tables');
    return { ok: true, at: r.at, tables: r.tables };
  });

  // ---------- sign-in ----------
  const idPin = {
    type: 'object', required: ['id', 'pin'], additionalProperties: false,
    properties: { id: { type: 'string', maxLength: 10 }, pin: { type: 'string', maxLength: 12 } },
  };
  app.post('/api/session', { schema: { body: idPin } }, async (req, reply) => {
    const r = await signIn(pool, net, { id: req.body.id, pin: req.body.pin, ip: req.ip, device: req.headers['user-agent'], now: clock() });
    if (r.error) return reply.code(r.error === 'notOnFactoryNetwork' || r.error === 'noAccess' ? 403 : 401).send({ code: r.error, until: r.until, left: r.left });
    setCookie(reply, r.token);
    return { person: r.person, mode: r.mode };
  });

  app.get('/api/session', { preHandler: needSession }, async (req) => ({ person: req.session.person, mode: req.session.mode }));

  app.delete('/api/session', { preHandler: needSession }, async (req, reply) => {
    await signOut(pool, req.session, clock());
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/pin-requests', {
    schema: { body: { type: 'object', required: ['id'], additionalProperties: false, properties: { id: { type: 'string', maxLength: 10 } } } },
  }, async (req) => ({ result: await askPinReset(pool, req.body.id, clock()) }));

  app.post('/api/admin-recovery/use', {
    schema: {
      body: {
        type: 'object', required: ['id', 'code', 'pin', 'again'], additionalProperties: false,
        properties: { id: { type: 'string', maxLength: 10 }, code: { type: 'string', maxLength: 20 }, pin: { type: 'string', maxLength: 12 }, again: { type: 'string', maxLength: 12 } },
      },
    },
  }, async (req, reply) => {
    const r = await recoverAdmin(pool, net, { ...req.body, ip: req.ip, now: clock() });
    if (r !== 'done') return reply.code(r.error === 'notOnFactoryNetwork' ? 403 : 400).send({ code: r.error, until: r.until });
    return { result: 'done' };
  });

  // ---------- job orders ----------
  const only = (...modes) => async (req, reply) => {
    if (!req.session) return reply.code(401).send({ code: 'signedOut' });
    if (!modes.includes(req.session.mode)) return reply.code(403).send({ code: 'noAccess' });
  };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  // Every save carries an X-Request-Id the phone made up, so a retry is not saved twice.
  const save = async (req, reply, fn) => {
    const requestId = req.headers['x-request-id'];
    if (!uuid.test(requestId ?? '')) return reply.code(400).send({ code: 'badRequest' });
    const now = clock();
    const r = await once(pool, { requestId, personId: req.session.person.id, now }, (db) => fn(db, now));
    return reply.code(r.status).send(r.body);
  };
  const text = (maxLength) => ({ type: 'string', maxLength });
  const object = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, required, properties });
  const sizes = object({ '1/4': text(12), '1/2': text(12), '3/4': text(12) }, []);
  const item = object({
    name: text(60), towelType: text(60), dimensions: text(40), colours: text(300), quantity: text(9), sides: text(1), design: text(40),
    rates: sizes, customerPrices: sizes,
  }, ['name', 'towelType', 'dimensions', 'colours', 'quantity', 'rates']);
  const draft = object({
    billNo: text(20), company: text(80), gstin: text(15), received: { type: 'string', format: 'date' }, receivedTime: text(8),
    receivedBy: text(60), deadline: { type: 'string', format: 'date' }, items: { type: 'array', maxItems: 50, items: item },
  }, ['billNo', 'company', 'received', 'receivedBy', 'deadline', 'items']);

  app.get('/api/job-orders', { preHandler: needSession }, async (req) => ({ mode: req.session.mode, ...await ordersFor(pool, req.session, clock()) }));
  app.post('/api/job-orders', { preHandler: only('admin'), schema: { body: draft } },
    async (req, reply) => save(req, reply, (db, now) => saveNewOrder(db, req.session, { receivedTime: '', ...req.body }, now)));
  app.put('/api/job-orders/:billNo', { preHandler: only('admin'), schema: { body: draft } },
    async (req, reply) => save(req, reply, (db, now) => saveOrderChange(db, req.session, req.params.billNo, { receivedTime: '', ...req.body }, now)));
  app.put('/api/job-orders/:billNo/prices', { preHandler: only('admin'), schema: { body: { type: 'object', maxProperties: 50, additionalProperties: sizes } } },
    async (req, reply) => save(req, reply, (db, now) => savePrices(db, req.session, req.params.billNo, req.body, now)));
  app.post('/api/job-orders/:billNo/events', {
    preHandler: only('admin'), schema: { body: object({ event: { type: 'string', enum: ['makeActive', 'moveBack', 'finishStitching', 'cancel', 'restore'] }, reason: text(120) }, ['event']) },
  }, async (req, reply) => save(req, reply, (db, now) => saveOrderEvent(db, req.session, req.params.billNo, req.body.event, now, req.body.reason)));
  app.post('/api/assignments', { preHandler: only('supervisor', 'admin'), schema: { body: object({ tailorId: text(10), billNo: text(20) }) } },
    async (req, reply) => save(req, reply, (db, now) => saveAssignment(db, req.session, req.body, now)));

  // ---------- the tailor's own day ----------
  const tailorOnly = only('tailor');
  app.get('/api/my/history', { preHandler: tailorOnly }, async (req) => myHistory(pool, req.session.person.id, clock()));
  app.get('/api/my/day', { preHandler: tailorOnly }, async (req) => {
    const now = clock();
    return (await once(pool, { personId: req.session.person.id, now }, (db) => tailorDay(db, req.session, now))).body;
  });
  const dayAction = (path, action, schema) => app.post(path, { preHandler: tailorOnly, ...(schema ? { schema: { body: schema } } : {}) },
    async (req, reply) => save(req, reply, async (db, now) => {
      const out = await tailorDay(db, req.session, now, action, { body: req.body ?? {}, slotId: req.params.slotId });
      if (out.status !== 200 || (action !== 'start' && action !== 'resume')) return out;
      await settle(db, req.session.person.id, now); // started or resumed on a machine still under repair
      return tailorDay(db, req.session, now);
    }));
  for (const a of ['start', 'overtime', 'pause', 'resume', 'end', 'close']) dayAction(`/api/my/day/${a}`, a);
  dayAction('/api/my/alerts', 'alert', object({ kind: { type: 'string', enum: ['repair', 'needle'] } }));
  dayAction('/api/my/maint', 'maint', object({ kind: { type: 'string', enum: ['thread', 'bobbin', 'oil'] }, amount: { type: 'number' }, unit: { type: 'string', enum: ['kg', 'm', 'ml'] } }, ['kind', 'amount']));
  dayAction('/api/my/slots/:slotId/entry', 'entry', object({
    lines: { type: 'array', maxItems: 20, items: object({ billNo: text(20), itemId: text(30), stitch: text(3), colour: text(60), qty: { type: 'integer', minimum: 0, maximum: 2000 } }) },
  }));

  // ---------- settings and people ----------
  app.get('/api/setup', { preHandler: needSession }, async (req) => setupFor(pool, req.session));
  app.post('/api/setup', {
    preHandler: only('admin'), schema: { body: object({ action: { type: 'string', enum: [...SETUP_ACTIONS, 'declinePinReset'] }, args: { type: 'object' } }) },
  }, async (req, reply) => save(req, reply, (db, now) => changeSetup(db, req.session, req.body, now)));
  app.post('/api/admin-recovery/make', { preHandler: only('admin') }, async (req) => makeRecoveryCode(pool, req.session, clock()));

  // ---------- attendance and expenses ----------
  app.get('/api/records', { preHandler: only('admin', 'supervisor') }, async (req) => recordsFor(pool, req.session, clock()));
  app.post('/api/records', {
    preHandler: only('admin', 'supervisor'),
    schema: { body: object({ action: { type: 'string', enum: ['startShift', 'endShift', 'markRegister', 'setAttendance', 'addExpense', 'cancelExpense'] }, args: { type: 'object' } }) },
  }, async (req, reply) => save(req, reply, (db, now) => changeRecords(db, req.session, req.body, now)));

  // ---------- the supervisor's floor (the admin may do the same) ----------
  const floorStaff = only('supervisor', 'admin');
  // Stock, parts, machine entries, delivery and earlier days.
  app.get('/api/work', { preHandler: floorStaff }, async () => workFor(pool, clock()));
  app.post('/api/work', { preHandler: floorStaff, schema: { body: object({ action: { type: 'string', enum: WORK_ACTIONS }, args: { type: 'object' } }) } },
    async (req, reply) => save(req, reply, (db, now) => changeWork(db, req.session, req.body, now)));
  app.get('/api/floor', { preHandler: floorStaff }, async () => {
    const now = clock();
    return (await once(pool, { personId: null, now }, async (db) => ({ status: 200, body: await floorFor(db, now) }))).body;
  });
  app.post('/api/floor/approvals', {
    preHandler: floorStaff, schema: { body: object({ entries: { type: 'array', minItems: 1, maxItems: 500, items: object({ lineId: text(60), returned: { type: 'integer', minimum: 0, maximum: 2000 } }) } }) },
  }, async (req, reply) => save(req, reply, (db, now) => approveLines(db, req.session, req.body.entries, now)));
  app.post('/api/floor/alerts/:alertId/fix', {
    preHandler: floorStaff, schema: { body: object({ servicePaise: { type: 'integer', minimum: 0, maximum: 10000000 }, note: text(200), parts: { type: 'array', maxItems: 20, items: object({ part: text(60), qty: text(6), cost: text(12) }) } }, []) },
  }, async (req, reply) => save(req, reply, (db, now) => fixAlert(db, req.session, req.params.alertId, req.body ?? {}, now)));
  app.post('/api/floor/moves', { preHandler: floorStaff, schema: { body: object({ tailorId: text(10), toMachine: text(10) }) } },
    async (req, reply) => save(req, reply, (db, now) => swapMachines(db, req.session, req.body, now)));

  // Unknown API calls answer a code, not a page.
  app.setNotFoundHandler((req, reply) => (req.url.startsWith('/api/')
    ? reply.code(404).send({ code: 'notFound' })
    : reply.code(404).type('text/plain').send('Not found')));
  // A request the rules reject (wrong shape) answers a code; anything unexpected is logged and answers 'serverError'.
  app.setErrorHandler((err, req, reply) => {
    if (err.validation) return reply.code(400).send({ code: 'badRequest' });
    req.log.error(err);
    return reply.code(500).send({ code: 'serverError' });
  });

  // The app's screens (the factory build in dist/).
  if (cfg.appDir && fs.existsSync(cfg.appDir)) await app.register(fastifyStatic, { root: cfg.appDir });

  return app;
}
