import { describe, it, expect } from 'vitest';
import { hourWaits } from './orders.js';

describe('a finished hour with no active order', () => {
  it('waits while the shift runs, and can be closed empty when the shift is ending', () => {
    expect(hourWaits([], false)).toBe(true);
    expect(hourWaits([], true)).toBe(false);
    expect(hourWaits([{ billNo: '1' }], false)).toBe(false);
  });
});
