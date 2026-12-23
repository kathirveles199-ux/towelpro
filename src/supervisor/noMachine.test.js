import { describe, it, expect } from 'vitest';
import { machineTable } from './stage2.js';

// Factory, 23 Dec 2026: a tailor saved without a machine blanked the admin dashboard.
describe('a tailor with no machine yet', () => {
  it('is left out of the machine table instead of stopping the screen', () => {
    const floor = [{ id: 'T21', name: 'New', machine: null, alerts: [], slots: [], status: 'notStarted' }];
    expect(machineTable(floor, Date.now(), 'today')).toEqual([]);
  });
});
