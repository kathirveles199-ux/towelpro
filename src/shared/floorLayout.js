// Where each machine stands on the factory floor, so the on-screen map matches what the
// supervisor sees. Columns left to right; machine numbers run down each column (top to bottom).
// Confirmed by the client (Dec 2026): column 1 starts M01, column 2 starts M08, column 3 starts M15.
// Will move to Settings & Masters (Admin tab 10) so the owner can change it.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `M${String(a + i).padStart(2, '0')}`);

export const FLOOR_COLUMNS = [range(1, 7), range(8, 14), range(15, 20)];

// Grid position (1-based) of a machine, or null if it is not on the layout.
export function floorPlace(machine) {
  for (let c = 0; c < FLOOR_COLUMNS.length; c++) {
    const r = FLOOR_COLUMNS[c].indexOf(machine);
    if (r >= 0) return { col: c + 1, row: r + 1 };
  }
  return null;
}

export const floorRows = () => Math.max(...FLOOR_COLUMNS.map((c) => c.length));
