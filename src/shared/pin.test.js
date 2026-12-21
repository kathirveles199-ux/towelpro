import { describe, it, expect, beforeEach } from 'vitest';
import { pinProblem, lockOf, withFail, withoutTries, withRequest, openRequests, withDecision, MAX_TRIES, LOCK_MINUTES, PIN_REQUESTS_KEY } from './pin.js';
import { signInLimited, askPinReset, afterPinReset, declinePinReset } from './session.js';
import { resetPin } from '../admin/settingsRules.js';
import { validateEmployee } from '../admin/rules.js';

const NOW = Date.UTC(2026, 11, 21, 5, 0);

describe('6-digit PINs (client decision 21 Dec 2026)', () => {
  it('needs exactly 6 digits', () => {
    expect(pinProblem('258036')).toBeNull();
    expect(pinProblem('2580')).toBe('pinFormat');
    expect(pinProblem('2580361')).toBe('pinFormat');
    expect(pinProblem('25803a')).toBe('pinFormat');
    expect(pinProblem('')).toBe('pinFormat');
  });
  it('refuses PINs that are easy to guess', () => {
    for (const p of ['000000', '111111', '123456', '654321', '345678', '987654']) expect(pinProblem(p)).toBe('pinWeak');
    for (const p of ['123457', '112233', '135792']) expect(pinProblem(p)).toBeNull();
  });
  it('the owner can only set a good 6-digit PIN', () => {
    expect(() => resetPin({}, 'T05', '1234', NOW, 'A01')).toThrow();
    expect(() => resetPin({}, 'T05', '123456', NOW, 'A01')).toThrow();
    const e = validateEmployee({ name: 'Priya', role: 'tailor', id: 'T21', pin: '1234', phone: '9876543210', salary: '', joinedOn: '2026-12-01' }, []);
    expect(e.pin).toBe('pinFormat');
  });
});

describe('wrong tries lock an ID for 15 minutes', () => {
  it('locks after 5 wrong tries and opens again after 15 minutes', () => {
    let t = {};
    for (let i = 0; i < MAX_TRIES - 1; i++) t = withFail(t, 'T07', NOW);
    expect(lockOf(t, 'T07', NOW)).toEqual({ locked: false, left: 1 });
    t = withFail(t, 'T07', NOW);
    expect(lockOf(t, 'T07', NOW + 60000).locked).toBe(true);
    expect(lockOf(t, 'T12', NOW).locked).toBe(false); // other IDs are not affected
    expect(lockOf(t, 'T07', NOW + LOCK_MINUTES * 60000)).toEqual({ locked: false, left: MAX_TRIES });
    expect(lockOf(withoutTries(t, 'T07'), 'T07', NOW).locked).toBe(false);
  });
});

describe('forgot PIN goes to the owner, who decides', () => {
  it('keeps one open request per person', () => {
    let r = withRequest([], 'T07', NOW);
    r = withRequest(r, 'T07', NOW + 1000);
    expect(openRequests(r)).toEqual([{ id: 'T07', at: NOW, status: 'open' }]);
    r = withDecision(r, 'T07', 'notNow', NOW + 2000, 'A01');
    expect(openRequests(r)).toEqual([]);
    expect(r[0]).toMatchObject({ status: 'notNow', decidedBy: 'A01' });
  });
});

describe('sign-in page (demo, this browser)', () => {
  // A stand-in for the browser's storage.
  beforeEach(() => {
    const m = new Map();
    globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  });
  it('counts wrong PINs, locks, and the owner reset lifts the lock', () => {
    for (let i = 0; i < 3; i++) expect(signInLimited('T07', '000001', NOW)).toEqual({ error: 'wrongPin', left: MAX_TRIES - 1 - i });
    signInLimited('T07', '000001', NOW);
    expect(signInLimited('T07', '000001', NOW).error).toBe('locked');
    expect(signInLimited('T07', '124680', NOW + 1000).error).toBe('locked'); // even the right PIN waits
    afterPinReset('T07', NOW + 2000, 'A01');
    expect(signInLimited('T07', '124680', NOW + 3000)).toMatchObject({ role: 'tailor', id: 'T07' });
  });
  it('a right PIN clears the wrong-try count', () => {
    signInLimited('T07', '000001', NOW);
    signInLimited('T07', '124680', NOW);
    expect(signInLimited('T07', '000001', NOW).left).toBe(MAX_TRIES - 1);
  });
  it('sends a request for real people only, answers the same either way, and not for the owner', () => {
    expect(askPinReset('', NOW)).toBe('needId');
    expect(askPinReset('t07', NOW)).toBe('sent');
    expect(askPinReset('T99', NOW)).toBe('sent');
    expect(askPinReset('A01', NOW)).toBe('owner');
    const saved = JSON.parse(localStorage.getItem(PIN_REQUESTS_KEY));
    expect(openRequests(saved).map((r) => r.id)).toEqual(['T07']);
    declinePinReset('T07', NOW, 'A01');
    expect(openRequests(JSON.parse(localStorage.getItem(PIN_REQUESTS_KEY)))).toEqual([]);
  });
});
