// SAMPLE DATA ONLY. Invented names and figures for demonstration.
// In production this comes from the server (job orders are created by the admin).

export const SAMPLE_TAILORS = [
  { id: 'T07', pin: '1234', name: 'Geetha', machine: 'M07' },
  { id: 'T12', pin: '4321', name: 'Murugan', machine: 'M12' },
];

// A job order sets the rate per stitch size. Any towel item can be stitched
// with any of these sizes; the tailor picks the size each hour.
export const ACTIVE_JOB_ORDER = {
  billNo: '2481',
  company: 'Sample Textiles',
  deadline: '2026-12-22',
  stitchRates: [
    { stitch: '1/4', ratePaise: 30 },
    { stitch: '1/2', ratePaise: 80 },
    { stitch: '3/4', ratePaise: 100 },
  ],
  items: [
    { id: 'i1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 12000, colours: ['White', 'Navy', 'Maroon'] },
    { id: 'i2', towelType: 'Bath towel', dimensions: '27 × 54 in', quantity: 6000, colours: ['White', 'Navy'] },
    { id: 'i3', towelType: 'Hand towel', dimensions: '16 × 24 in', quantity: 9000, colours: ['White', 'Grey'] },
  ],
};

// Pieces already stitched by the whole floor on earlier days, per item (from the server in production).
export const FLOOR_ENTERED = { i1: 5200, i2: 1800, i3: 3400 };

// Earlier days for the "My work" tab.
export const SAMPLE_HISTORY = [
  { date: '2026-12-14', stitched: 412, approved: 398, returned: 14, earningsPaise: 30640, workingMs: 7.6 * 3600000, totalMs: 8.5 * 3600000 },
  { date: '2026-12-13', stitched: 385, approved: 380, returned: 5, earningsPaise: 28900, workingMs: 7.2 * 3600000, totalMs: 8.4 * 3600000 },
  { date: '2026-12-12', stitched: 440, approved: 421, returned: 19, earningsPaise: 33680, workingMs: 7.9 * 3600000, totalMs: 8.6 * 3600000 },
];
