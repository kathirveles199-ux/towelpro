// One sign-in for everyone (client's request, 21 Dec 2026): one link, enter ID + PIN, and the app opens
// the right mode. Demo only: accounts are the owner's settings in this browser. With the backend the
// server checks the PIN (stored hashed), limits wrong attempts and gives the browser a session.
import { readJSON, writeJSON, TAILOR_KEY, SUPERVISOR_KEY } from './bus.js';
import { signInCheck, people } from './settings.js';
import { SIGNIN_TRIES_KEY, PIN_REQUESTS_KEY, lockOf, withFail, withoutTries, withRequest, withDecision } from './pin.js';
import { OWNER_KEY, useRecovery } from './ownerRecovery.js';

export const ADMIN_SESSION_KEY = 'towelpro.admin.session.v1';
export const START_LANG_KEY = 'towelpro.lang.v1';

// Sample owner account (demo). Real accounts come from the server.
export const ADMINS = [{ id: 'A01', pin: '258036', name: 'Owner' }];

export const MODE_PAGE = { admin: 'admin.html', supervisor: 'supervisor.html', tailor: 'tailor.html' };

// Which mode an ID + PIN opens. The ID's letter says the role (A owner, S supervisor, T tailor);
// helpers do not sign in. Returns { role, id, name } or { error }.
export function signInAny(rawId, pin) {
  const id = String(rawId ?? '').trim().toUpperCase();
  if (!id || !pin) return { error: 'wrongPin' };
  // The owner's PIN: the one set with the recovery code, else the sample one.
  const ownerPins = readJSON(OWNER_KEY, {})?.pins ?? {};
  const a = ADMINS.find((x) => x.id === id && (ownerPins[x.id] ?? x.pin) === pin);
  if (a) return { role: 'admin', id: a.id, name: a.name };
  for (const role of ['supervisor', 'tailor']) {
    const r = signInCheck(role, id, pin);
    if (r?.error) return { error: r.error };
    if (r) return { role, id: r.id, name: r.name };
  }
  return { error: 'wrongPin' };
}

// Sign-in with the wrong-try limit: 5 wrong PINs lock that ID for 15 minutes. A right PIN clears the count.
// Returns what signInAny returns, or { error: 'locked', until } / { error: 'wrongPin', left }.
export function signInLimited(rawId, pin, now = Date.now()) {
  const id = String(rawId ?? '').trim().toUpperCase();
  const tries = readJSON(SIGNIN_TRIES_KEY, {});
  const lock = lockOf(tries, id, now);
  if (lock.locked) return { error: 'locked', until: lock.until };
  const r = signInAny(id, pin);
  if (r.error === 'wrongPin') {
    const next = withFail(tries, id, now);
    writeJSON(SIGNIN_TRIES_KEY, next);
    const after = lockOf(next, id, now);
    return after.locked ? { error: 'locked', until: after.until } : { error: 'wrongPin', left: after.left };
  }
  if (!r.error) writeJSON(SIGNIN_TRIES_KEY, withoutTries(tries, id));
  return r;
}

// "Forgot PIN": the request goes to the owner, who decides. The answer is the same whether or not the ID
// exists, so the page does not tell a stranger which IDs are real. The owner's own PIN cannot be asked
// for here (nobody is above the owner): see the 'owner' answer.
export function askPinReset(rawId, now = Date.now()) {
  const id = String(rawId ?? '').trim().toUpperCase();
  if (!id) return 'needId';
  if (ADMINS.some((a) => a.id === id)) return 'owner';
  if (people().some((p) => p.id === id && p.active && p.role !== 'helper')) {
    writeJSON(PIN_REQUESTS_KEY, withRequest(readJSON(PIN_REQUESTS_KEY, []), id, now));
  }
  return 'sent';
}

// The owner forgot the PIN: the one-time recovery code from the office safe sets a new one.
// Wrong codes count separately from wrong PINs ('<ID>:code'), 5 wrong → 15-minute lock.
// Returns 'done' or { error: 'locked', until } / { error: 'mismatch' | 'pinFormat' | 'pinWeak' | 'noCode' | 'wrongCode' }.
export async function recoverOwner(rawId, code, newPin, againPin, now = Date.now()) {
  const id = String(rawId ?? '').trim().toUpperCase();
  const key = `${id}:code`;
  const tries = readJSON(SIGNIN_TRIES_KEY, {});
  const lock = lockOf(tries, key, now);
  if (lock.locked) return { error: 'locked', until: lock.until };
  if (newPin !== againPin) return { error: 'mismatch' };
  const r = await useRecovery(readJSON(OWNER_KEY, {}), id, code, newPin, now);
  if (r.error === 'wrongCode' || r.error === 'noCode') {
    const next = withFail(tries, key, now);
    writeJSON(SIGNIN_TRIES_KEY, next);
    const after = lockOf(next, key, now);
    return after.locked ? { error: 'locked', until: after.until } : { error: r.error };
  }
  if (r.error) return r;
  writeJSON(OWNER_KEY, r.owner);
  writeJSON(SIGNIN_TRIES_KEY, withoutTries(withoutTries(tries, key), id));
  return 'done';
}

// After the owner gives a new PIN: close the request and lift any lock on that ID.
export function afterPinReset(id, now, by) {
  writeJSON(PIN_REQUESTS_KEY, withDecision(readJSON(PIN_REQUESTS_KEY, []), id, 'reset', now, by));
  writeJSON(SIGNIN_TRIES_KEY, withoutTries(readJSON(SIGNIN_TRIES_KEY, {}), id));
}
export function declinePinReset(id, now, by) {
  writeJSON(PIN_REQUESTS_KEY, withDecision(readJSON(PIN_REQUESTS_KEY, []), id, 'notNow', now, by));
}

// Demo only: when people signed in and out in this browser, for the admin's attendance. The factory build
// reads the server's sessions instead. Same shape: [{ id, in, out }].
export const SIGNIN_LOG_KEY = 'towelpro.signins.v1';
export const demoSignIns = () => readJSON(SIGNIN_LOG_KEY, []);
export function logSignOut(id, now = Date.now()) {
  writeJSON(SIGNIN_LOG_KEY, demoSignIns().map((s) => (s.id === id && s.out == null ? { ...s, out: now } : s)));
}

// Record the sign-in where that mode looks for it, in the chosen language.
export function startSession(role, id, lang, now = Date.now()) {
  if (role !== 'admin') writeJSON(SIGNIN_LOG_KEY, [...demoSignIns(), { id, in: now, out: null }].slice(-500));
  if (role === 'admin') writeJSON(ADMIN_SESSION_KEY, { ...readJSON(ADMIN_SESSION_KEY, {}), lang, adminId: id });
  if (role === 'supervisor') writeJSON(SUPERVISOR_KEY, { ...readJSON(SUPERVISOR_KEY, {}), lang, supervisorId: id });
  if (role === 'tailor') {
    const t = readJSON(TAILOR_KEY, {});
    // Another tailor on this phone: start clean (their shift is not this tailor's).
    const fresh = t.tailorId && t.tailorId !== id ? { clock: t.clock } : t;
    writeJSON(TAILOR_KEY, { ...fresh, lang, tailorId: id, signedInAt: now });
  }
}

// Who is already signed in on this device, to continue without the PIN again.
export function openSessions() {
  const out = [];
  const a = readJSON(ADMIN_SESSION_KEY, {});
  if (a.adminId) out.push({ role: 'admin', id: a.adminId });
  const s = readJSON(SUPERVISOR_KEY, {});
  if (s.supervisorId) out.push({ role: 'supervisor', id: s.supervisorId });
  const t = readJSON(TAILOR_KEY, {});
  if (t.tailorId) out.push({ role: 'tailor', id: t.tailorId });
  return out;
}

// Back to the one sign-in page (after signing out, or when a mode is opened without a session).
export function goToSignIn() {
  if (typeof location !== 'undefined') location.replace('./index.html');
}
export function openMode(role) {
  if (typeof location !== 'undefined') location.assign(`./${MODE_PAGE[role]}`);
}
