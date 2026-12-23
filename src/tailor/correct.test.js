import { describe, it, expect } from 'vitest';
import { canCorrect } from './rules.js';
import { setUnlockEntries } from '../admin/settingsRules.js';

const NOW = new Date(2026, 11, 23, 18, 30).getTime();
const shift = { date: '2026-12-23' };
const slot = (extra = {}) => ({ status: 'submitted', lines: [{ qty: 0, approved: null }], ...extra });

describe('correcting a saved hour', () => {
  it('needs entries unlocked, today, and nothing approved', () => {
    expect(canCorrect(slot(), shift, NOW, true)).toBe(true);
    expect(canCorrect(slot({ lines: [] }), shift, NOW, true)).toBe(true); // saved empty
    expect(canCorrect(slot(), shift, NOW, false)).toBe(false);
    expect(canCorrect(slot(), { date: '2026-12-22' }, NOW, true)).toBe(false);
    expect(canCorrect(slot({ lines: [{ qty: 5, approved: 5 }] }), shift, NOW, true)).toBe(false);
    expect(canCorrect(slot({ status: 'running' }), shift, NOW, true)).toBe(false);
  });
  it('is a logged setting that can be switched back', () => {
    const on = setUnlockEntries({ settings: {}, log: [] }, true, NOW, 'A01');
    expect(on.settings.unlockEntries).toBe(true);
    expect(setUnlockEntries(on, false, NOW, 'A01').settings.unlockEntries).toBe(false);
    expect(on.log.at(-1)).toMatchObject({ action: 'unlockEntries', by: 'A01' });
  });
});
