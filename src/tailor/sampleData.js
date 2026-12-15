// SAMPLE DATA ONLY. Invented names and figures for demonstration.
// In production this comes from the server (job orders are created by the admin).

export const SAMPLE_TAILORS = [
  { id: 'T07', pin: '1234', name: 'Geetha', machine: 'M07' },
  { id: 'T12', pin: '4321', name: 'Murugan', machine: 'M12' },
];

export const ACTIVE_JOB_ORDER = {
  billNo: '2481',
  company: 'Sample Textiles',
  deadline: '2026-12-22',
  items: [
    { id: 'i1', towelType: 'Bath towel', dimensions: '30 × 60 in', stitch: '½ inch', ratePaise: 80, quantity: 1200, colours: ['White', 'Navy', 'Maroon'] },
    { id: 'i2', towelType: 'Bath towel', dimensions: '30 × 60 in', stitch: '¾ inch', ratePaise: 100, quantity: 600, colours: ['White', 'Navy'] },
    { id: 'i3', towelType: 'Hand towel', dimensions: '16 × 24 in', stitch: '¼ inch', ratePaise: 30, quantity: 1500, colours: ['White', 'Grey'] },
  ],
};

// Pieces already entered by the whole floor, per item (from the server in production).
export const FLOOR_ENTERED = { i1: 900, i2: 120, i3: 410 };

// Earlier days for the "My work" tab.
export const SAMPLE_HISTORY = [
  { date: '2026-12-14', stitched: 412, approved: 398, returned: 14, earningsPaise: 30640, workingMs: 7.6 * 3600000, totalMs: 8.5 * 3600000 },
  { date: '2026-12-13', stitched: 385, approved: 380, returned: 5, earningsPaise: 28900, workingMs: 7.2 * 3600000, totalMs: 8.4 * 3600000 },
  { date: '2026-12-12', stitched: 440, approved: 421, returned: 19, earningsPaise: 33680, workingMs: 7.9 * 3600000, totalMs: 8.6 * 3600000 },
];
