// Owner recovery code (client's decision, 21 Dec 2026). Nobody is above the owner to approve a
// "Forgot PIN" request, so the owner creates a one-time recovery code, prints it and keeps it in the
// office safe. If the owner forgets the PIN: sign-in page → Forgot PIN? → owner ID → the code → a new PIN.
// - The code works once. After use (or when the owner makes a new one) the old code stops working.
// - Only a scrambled form (hash) of the code is kept; the code is shown once, to print.
// - Wrong codes count like wrong PINs: 5 wrong lock it for 15 minutes.
// Demo only: kept in this browser. With the backend the server keeps it (hashed with a slow hash).
import { pinProblem } from './pin.js';

export const OWNER_KEY = 'towelpro.owner.v1';
// No 0/O or 1/I, so the printed code cannot be misread.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export function newRecoveryCode(rand = randomBytes) {
  const s = [...rand(12)].map((x) => ALPHABET[x & 31]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
export const normaliseCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function hashCode(code, salt) {
  return hex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${normaliseCode(code)}`)));
}

// The owner's record: { pins: { A01: '…' }, recovery: { A01: { salt, hash, createdAt, createdBy, usedAt } }, log: [] }
export const recoveryOf = (owner, id) => owner?.recovery?.[id] ?? null;
// 'none' (never made), 'ready' (in the safe), 'used' (used up: make a new one).
export function recoveryState(owner, id) {
  const r = recoveryOf(owner, id);
  return !r ? 'none' : r.usedAt ? 'used' : 'ready';
}

// A new code replaces the old one. Returns the new owner record; the caller shows `code` once.
export async function withNewRecovery(owner, id, code, now) {
  const salt = hex(randomBytes(8));
  const rec = { salt, hash: await hashCode(code, salt), createdAt: now, createdBy: id, usedAt: null };
  return {
    ...owner, recovery: { ...(owner?.recovery ?? {}), [id]: rec },
    log: [...(owner?.log ?? []), { at: now, by: id, action: 'newRecoveryCode' }],
  };
}

// Use the code to set a new PIN. Returns { owner } or { error }:
// 'pinFormat' / 'pinWeak' (new PIN), 'noCode' (none ready), 'wrongCode'.
export async function useRecovery(owner, id, code, newPin, now) {
  const bad = pinProblem(newPin);
  if (bad) return { error: bad };
  const r = recoveryOf(owner, id);
  if (!r || r.usedAt) return { error: 'noCode' };
  if ((await hashCode(code, r.salt)) !== r.hash) return { error: 'wrongCode' };
  return {
    owner: {
      ...owner,
      pins: { ...(owner?.pins ?? {}), [id]: newPin },
      recovery: { ...owner.recovery, [id]: { ...r, usedAt: now } },
      log: [...(owner?.log ?? []), { at: now, by: id, action: 'pinResetWithRecoveryCode' }],
    },
  };
}
