// SAMPLE DATA ONLY. Invented names and figures for demonstration.
// In production this comes from the server (job orders are created by the admin).

export const SAMPLE_TAILORS = [
  { id: 'T07', pin: '124680', name: 'Geetha', machine: 'M07' },
  { id: 'T12', pin: '432197', name: 'Murugan', machine: 'M12' },
];

// Job orders now live in the shared admin data (src/shared/adminData.js). These names remain for
// code and tests that need the default sample order.
import { SAMPLE_JOB_ORDERS, EARLIER_ENTERED } from '../shared/adminData.js';
export const ACTIVE_JOB_ORDER = SAMPLE_JOB_ORDERS[0];
export const FLOOR_ENTERED = EARLIER_ENTERED['2481'];

