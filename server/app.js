// The TOWEL PRO server: the API under /api, and the app's built screens.
// buildApp is separate from starting it, so the tests can run it against a test database.
import fs from 'node:fs';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { networkChecker } from './config.js';
import { signIn, sessionFrom, signOut, askPinReset, recoverAdmin } from './signin.js';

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
