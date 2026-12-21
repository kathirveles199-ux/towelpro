// One sign-in for everyone (client's request, 21 Dec 2026): one link, enter ID + PIN, and the app opens
// the right mode. Demo only: accounts are the owner's settings in this browser. With the backend the
// server checks the PIN (stored hashed), limits wrong attempts and gives the browser a session.
import { readJSON, writeJSON, TAILOR_KEY, SUPERVISOR_KEY } from './bus.js';
import { signInCheck } from './settings.js';

export const ADMIN_SESSION_KEY = 'towelpro.admin.session.v1';
export const START_LANG_KEY = 'towelpro.lang.v1';

// Sample owner account (demo). Real accounts come from the server.
export const ADMINS = [{ id: 'A01', pin: '2580', name: 'Owner' }];

export const MODE_PAGE = { admin: 'admin.html', supervisor: 'supervisor.html', tailor: 'tailor.html' };

// Which mode an ID + PIN opens. The ID's letter says the role (A owner, S supervisor, T tailor);
// helpers do not sign in. Returns { role, id, name } or { error }.
export function signInAny(rawId, pin) {
  const id = String(rawId ?? '').trim().toUpperCase();
  if (!id || !pin) return { error: 'wrongPin' };
  const a = ADMINS.find((x) => x.id === id && x.pin === pin);
  if (a) return { role: 'admin', id: a.id, name: a.name };
  for (const role of ['supervisor', 'tailor']) {
    const r = signInCheck(role, id, pin);
    if (r?.error) return { error: r.error };
    if (r) return { role, id: r.id, name: r.name };
  }
  return { error: 'wrongPin' };
}

// Record the sign-in where that mode looks for it, in the chosen language.
export function startSession(role, id, lang, now = Date.now()) {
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
