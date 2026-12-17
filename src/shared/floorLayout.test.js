import { describe, it, expect } from 'vitest';
import { FLOOR_COLUMNS, floorPlace, floorRows } from './floorLayout.js';

describe('factory floor layout', () => {
  it('matches the floor: column 1 starts M01, column 2 starts M08, column 3 starts M15', () => {
    expect(FLOOR_COLUMNS.map((c) => c[0])).toEqual(['M01', 'M08', 'M15']);
    expect(FLOOR_COLUMNS.flat()).toHaveLength(20);
    expect(new Set(FLOOR_COLUMNS.flat()).size).toBe(20);
    expect(floorPlace('M01')).toEqual({ col: 1, row: 1 });
    expect(floorPlace('M07')).toEqual({ col: 1, row: 7 });
    expect(floorPlace('M08')).toEqual({ col: 2, row: 1 });
    expect(floorPlace('M20')).toEqual({ col: 3, row: 6 });
    expect(floorPlace('M99')).toBeNull();
    expect(floorRows()).toBe(7);
  });
});
