// PIN rules (client's decisions, 21 Dec 2026):
// - Everyone (owner, supervisor, tailor) signs in with a 6-digit PIN.
// - Only the owner sets or resets PINs.
// - "Forgot PIN" on the sign-in page sends a request to the owner; the owner decides (reset or not now).
// Also: after 5 wrong PINs for an ID, that ID is locked for 15 minutes, so a PIN cannot be guessed.
// Demo only: tries and requests are kept in this browser. With the backend the server keeps them,
// stores PINs scrambled (hashed) and nobody, including the owner, can read a PIN back.

export const PIN_LENGTH = 6;
export const MAX_TRIES = 5;
export const LOCK_MINUTES = 15;
export const SIGNIN_TRIES_KEY = 'towelpro.signin.tries.v1';
export const PIN_REQUESTS_KEY = 'towelpro.pin.requests.v1';

// What is wrong with a new PIN: 'pinFormat' (not 6 digits), 'pinWeak' (easy to guess) or null.
export function pinProblem(pin) {
  const s = String(pin ?? '');
  if (!/^\d{6}$/.test(s)) return 'pinFormat';
  if (/^(\d)\1+$/.test(s)) return 'pinWeak'; // 000000, 111111 …
  const d = [...s].map(Number);
  const step = d[1] - d[0];
  if (Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step)) return 'pinWeak'; // 123456, 654321 …
  return null;
}

// ---------- wrong tries and the 15-minute lock (per employee ID) ----------
const lockMs = LOCK_MINUTES * 60000;
const current = (tries, id, now) => {
  const t = tries?.[id];
  if (!t) return { count: 0, lockedUntil: 0 };
  return t.lockedUntil && t.lockedUntil <= now ? { count: 0, lockedUntil: 0 } : t; // a finished lock starts over
};
export function lockOf(tries, id, now) {
  const t = current(tries, id, now);
  return t.lockedUntil > now ? { locked: true, until: t.lockedUntil } : { locked: false, left: MAX_TRIES - t.count };
}
export function withFail(tries, id, now) {
  const t = current(tries, id, now);
  const count = t.count + 1;
  return { ...tries, [id]: count >= MAX_TRIES ? { count, lockedUntil: now + lockMs } : { count, lockedUntil: 0 } };
}
export function withoutTries(tries, id) {
  const { [id]: _gone, ...rest } = tries ?? {};
  return rest;
}

// ---------- forgot-PIN requests to the owner ----------
// One open request per person; asking again keeps the first request (the owner sees when it was first asked).
export function withRequest(reqs, id, now) {
  const list = reqs ?? [];
  if (list.some((r) => r.id === id && r.status === 'open')) return list;
  return [...list, { id, at: now, status: 'open' }];
}
export const openRequests = (reqs) => (reqs ?? []).filter((r) => r.status === 'open');
// The owner's decision: 'reset' (a new PIN was given) or 'notNow'. Kept for the record.
export function withDecision(reqs, id, outcome, now, by) {
  return (reqs ?? []).map((r) => (r.id === id && r.status === 'open' ? { ...r, status: outcome, decidedAt: now, decidedBy: by } : r));
}
