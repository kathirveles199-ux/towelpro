// SAMPLE DATA ONLY. Invented names and figures for demonstration.
// In production this comes from the server (job orders are created by the admin).

export const SAMPLE_TAILORS = [
  { id: 'T07', pin: '1234', name: 'Geetha', machine: 'M07' },
  { id: 'T12', pin: '4321', name: 'Murugan', machine: 'M12' },
];

// Job orders now live in the shared admin data (src/shared/adminData.js). These names remain for
// code and tests that need the default sample order.
import { SAMPLE_JOB_ORDERS, EARLIER_ENTERED } from '../shared/adminData.js';
export const ACTIVE_JOB_ORDER = SAMPLE_JOB_ORDERS[0];
export const FLOOR_ENTERED = EARLIER_ENTERED['2481'];

// Earlier days for the "My work" tab.
export const SAMPLE_HISTORY = [
  { date: '2026-12-14', stitched: 412, approved: 398, returned: 14, earningsPaise: 30640, workingMs: 7.6 * 3600000, totalMs: 8.5 * 3600000 },
  { date: '2026-12-13', stitched: 385, approved: 380, returned: 5, earningsPaise: 28900, workingMs: 7.2 * 3600000, totalMs: 8.4 * 3600000 },
  { date: '2026-12-12', stitched: 440, approved: 421, returned: 19, earningsPaise: 33680, workingMs: 7.9 * 3600000, totalMs: 8.6 * 3600000 },
];
