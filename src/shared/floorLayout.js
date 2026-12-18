// Where each machine stands on the factory floor, so the on-screen map matches what the
// supervisor sees. Columns left to right; machine numbers run down each column (top to bottom).
// Default confirmed by the client (Dec 2026): column 1 starts M01, column 2 M08, column 3 M15.
// The owner changes it in Settings & Masters (Admin tab 10); see src/shared/settings.js.
import { floorColumns, DEFAULT_COLUMNS } from './settings.js';

// Kept for code and tests that need the default layout.
export const FLOOR_COLUMNS = DEFAULT_COLUMNS;
export const columns = () => floorColumns();

// Grid position (1-based) of a machine, or null if it is not on the layout.
export function floorPlace(machine, cols = floorColumns()) {
  for (let c = 0; c < cols.length; c++) {
    const r = cols[c].indexOf(machine);
    if (r >= 0) return { col: c + 1, row: r + 1 };
  }
  return null;
}

export const floorRows = (cols = floorColumns()) => Math.max(1, ...cols.map((c) => c.length));
