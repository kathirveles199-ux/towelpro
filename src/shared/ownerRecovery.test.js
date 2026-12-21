import { describe, it, expect, beforeEach } from 'vitest';
import { newRecoveryCode, normaliseCode, withNewRecovery, useRecovery, recoveryState, OWNER_KEY } from './ownerRecovery.js';
import { recoverOwner, signInAny } from './session.js';
import { writeJSON, readJSON } from './bus.js';

const NOW = Date.UTC(2026, 11, 21, 6, 0);

describe('owner recovery code (client decision 21 Dec 2026)', () => {
  it('is 12 easy-to-read characters in 3 groups', () => {
    const c = newRecoveryCode();
    expect(c).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(newRecoveryCode()).not.toBe(c);
    expect(normaliseCode(' abcd-efgh jkmn ')).toBe('ABCDEFGHJKMN');
  });
  it('keeps only a scrambled form, works once, and a new code replaces the old', async () => {
    expect(recoveryState({}, 'A01')).toBe('none');
    let o = await withNewRecovery({}, 'A01', 'ABCD-EFGH-JKMN', NOW);
    expect(JSON.stringify(o)).not.toContain('ABCD');
    expect(recoveryState(o, 'A01')).toBe('ready');
    expect((await useRecovery(o, 'A01', 'ABCD-EFGH-JKMP', '482913', NOW)).error).toBe('wrongCode');
    expect((await useRecovery(o, 'A01', 'ABCD-EFGH-JKMN', '123456', NOW)).error).toBe('pinWeak');
    const r = await useRecovery(o, 'A01', 'abcd efgh jkmn', '482913', NOW); // spaces and small letters are fine
    expect(r.owner.pins.A01).toBe('482913');
    expect(recoveryState(r.owner, 'A01')).toBe('used');
    expect((await useRecovery(r.owner, 'A01', 'ABCD-EFGH-JKMN', '573920', NOW)).error).toBe('noCode');
    o = await withNewRecovery(r.owner, 'A01', 'PQRS-TUVW-XYZ2', NOW);
    expect((await useRecovery(o, 'A01', 'ABCD-EFGH-JKMN', '573920', NOW)).error).toBe('wrongCode');
    expect(o.log.map((x) => x.action)).toEqual(['newRecoveryCode', 'pinResetWithRecoveryCode', 'newRecoveryCode']);
  });
});

describe('sign-in page: owner forgot PIN', () => {
  beforeEach(() => {
    const m = new Map();
    globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  });
  it('sets a new owner PIN; the old one stops working', async () => {
    writeJSON(OWNER_KEY, await withNewRecovery({}, 'A01', 'ABCD-EFGH-JKMN', NOW));
    expect(await recoverOwner('a01', 'ABCD-EFGH-JKMN', '482913', '482914', NOW)).toEqual({ error: 'mismatch' });
    expect(await recoverOwner('a01', 'ABCD-EFGH-JKMN', '482913', '482913', NOW)).toBe('done');
    expect(signInAny('A01', '482913')).toMatchObject({ role: 'admin' });
    expect(signInAny('A01', '258036')).toEqual({ error: 'wrongPin' });
    expect(recoveryState(readJSON(OWNER_KEY), 'A01')).toBe('used');
  });
  it('5 wrong codes lock recovery for 15 minutes', async () => {
    writeJSON(OWNER_KEY, await withNewRecovery({}, 'A01', 'ABCD-EFGH-JKMN', NOW));
    for (let i = 0; i < 4; i++) expect(await recoverOwner('A01', 'ZZZZ-ZZZZ-ZZZZ', '482913', '482913', NOW)).toEqual({ error: 'wrongCode' });
    expect((await recoverOwner('A01', 'ZZZZ-ZZZZ-ZZZZ', '482913', '482913', NOW)).error).toBe('locked');
    expect((await recoverOwner('A01', 'ABCD-EFGH-JKMN', '482913', '482913', NOW + 60000)).error).toBe('locked');
    expect(await recoverOwner('A01', 'ABCD-EFGH-JKMN', '482913', '482913', NOW + 15 * 60000)).toBe('done');
  });
});
