import { describe, it, expect } from 'vitest';
import { earlierPending } from './serverFloor.js';

describe('pieces waiting from earlier days', () => {
  it('lists only lines that are not on today\u2019s floor, by tailor and date', () => {
    const line = (lineId, tailorId, date) => ({ lineId, tailorId, date, qty: 5 });
    const groups = earlierPending({
      tailors: [{ slots: [{ lines: [{ id: 'today-1' }] }] }],
      pending: [line('today-1', 'T07', '2026-12-24'), line('old-2', 'T12', '2026-12-23'), line('old-3', 'T07', '2026-12-22'), line('old-4', 'T07', '2026-12-22')],
    });
    expect(groups.map((g) => [g.tailorId, g.date, g.lines.length])).toEqual([['T07', '2026-12-22', 2], ['T12', '2026-12-23', 1]]);
  });
});
