import { describe, it, expect, beforeEach } from 'vitest';
import { signInAny, startSession, openSessions, ADMIN_SESSION_KEY } from './session.js';
import { readJSON, TAILOR_KEY, SUPERVISOR_KEY } from './bus.js';

// A stand-in for the browser's storage.
beforeEach(() => {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
});

describe('one sign-in for owner, supervisor and tailor (21 Dec 2026)', () => {
  it('the ID + PIN decide which mode opens', () => {
    expect(signInAny('a01', '258036')).toMatchObject({ role: 'admin', id: 'A01' });
    expect(signInAny(' s01 ', '567809')).toMatchObject({ role: 'supervisor', id: 'S01' });
    expect(signInAny('T07', '124680')).toMatchObject({ role: 'tailor', id: 'T07', name: 'Geetha' });
    expect(signInAny('T07', '9999')).toEqual({ error: 'wrongPin' });
    expect(signInAny('H01', '1111')).toEqual({ error: 'wrongPin' }); // helpers do not sign in
    expect(signInAny('', '')).toEqual({ error: 'wrongPin' });
  });
  it('signing in records the session where that mode looks for it; a second tailor on a phone starts clean', () => {
    startSession('admin', 'A01', 'ta');
    expect(readJSON(ADMIN_SESSION_KEY)).toEqual({ lang: 'ta', adminId: 'A01' });
    startSession('supervisor', 'S01', 'en');
    expect(readJSON(SUPERVISOR_KEY)).toMatchObject({ supervisorId: 'S01', lang: 'en' });
    startSession('tailor', 'T07', 'en', 1000);
    localStorage.setItem(TAILOR_KEY, JSON.stringify({ ...readJSON(TAILOR_KEY), shift: { startedAt: 1 }, clock: { speed: 1 } }));
    startSession('tailor', 'T12', 'ta', 2000);
    expect(readJSON(TAILOR_KEY)).toEqual({ clock: { speed: 1 }, lang: 'ta', tailorId: 'T12', signedInAt: 2000 });
    expect(openSessions().map((s) => `${s.role}:${s.id}`)).toEqual(['admin:A01', 'supervisor:S01', 'tailor:T12']);
  });
});
