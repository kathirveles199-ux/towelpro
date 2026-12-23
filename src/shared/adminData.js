// Data the ADMIN owns and every mode reads: job orders (with items; each item has a rate per stitch size),
// which job orders are active (several at once since 20 Dec 2026, see orders.js) and the staff list. Demo: kept in this browser under ADMIN_KEY and shared live between pages;
// in production it comes from the server.
import { USES_SERVER } from './api.js';
import { useServerData, withSetup } from './serverData.js';
import { useEffect, useState } from 'react';
import { readJSON, subscribe } from './bus.js';
import { activeJobs } from './orders.js';

export const ADMIN_KEY = 'towelpro.admin.demo.v1';

// ---------- SAMPLE DATA (invented) ----------
// Each item has its own rate (paise) for each stitch size: ¼, ½ and ¾ inch (owner's change, 22 Dec 2026).
const rates = (quarter, half, three) => ({ '1/4': quarter, '1/2': half, '3/4': three });
export const SAMPLE_JOB_ORDERS = [
  {
    billNo: '2481', company: 'Sample Textiles', received: '2026-12-11', receivedTime: '10:30', receivedBy: 'Owner',
    deadline: '2026-12-22',
    items: [
      { id: 'i1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 12000, rates: rates(30, 80, 100), colours: ['White', 'Navy', 'Maroon'], sides: '4', design: 'Dobby border' },
      { id: 'i2', name: 'Item 2', towelType: 'Bath towel', dimensions: '27 × 54 in', quantity: 6000, rates: rates(25, 70, 90), colours: ['White', 'Navy'] },
      { id: 'i3', name: 'Item 3', towelType: 'Hand towel', dimensions: '16 × 24 in', quantity: 9000, rates: rates(20, 60, 80), colours: ['White', 'Grey'], sides: '2' },
    ],
    createdAt: Date.parse('2026-12-11T10:40:00'), activatedAt: Date.parse('2026-12-11T11:00:00'),
  },
  {
    billNo: '2476', company: 'Sample Home Linen', received: '2026-12-02', receivedTime: '09:15', receivedBy: 'Owner',
    deadline: '2026-12-12',
    items: [
      { id: 'p1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 8000, rates: rates(30, 80, 100), colours: ['White'] },
      { id: 'p2', name: 'Item 2', towelType: 'Face towel', dimensions: '12 × 12 in', quantity: 6000, rates: rates(15, 50, 70), colours: ['White', 'Blue'] },
    ],
    createdAt: Date.parse('2026-12-02T09:30:00'), activatedAt: Date.parse('2026-12-02T10:00:00'), closedAt: Date.parse('2026-12-10T18:00:00'),
  },
  {
    billNo: '2490', company: 'Sample Textiles', received: '2026-12-16', receivedTime: '16:00', receivedBy: 'Owner',
    deadline: '2026-12-30',
    items: [
      { id: 'q1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 10000, rates: rates(35, 85, 110), colours: ['White', 'Beige'] },
      { id: 'q2', name: 'Item 2', towelType: 'Hand towel', dimensions: '16 × 24 in', quantity: 8000, rates: rates(25, 65, 85), colours: ['White', 'Beige'] },
    ],
    createdAt: Date.parse('2026-12-16T16:20:00'), activatedAt: Date.parse('2026-12-18T09:00:00'),
  },
  {
    billNo: '2493', company: 'Sample Hotel Supplies', received: '2026-12-19', receivedTime: '11:45', receivedBy: 'Owner',
    deadline: '2027-01-08',
    items: [
      { id: 'r1', name: 'Item 1', towelType: 'Bath towel', dimensions: '27 × 54 in', quantity: 5000, rates: rates(30, 80, 100), colours: ['White'] },
      { id: 'r2', name: 'Item 2', towelType: 'Face towel', dimensions: '12 × 12 in', quantity: 7000, rates: rates(15, 50, 70), colours: ['White'] },
    ],
    createdAt: Date.parse('2026-12-19T12:00:00'),
  },
];
// Several orders run at once (client's decision 20 Dec 2026). 2493 waits in the queue.
export const SAMPLE_ACTIVE_BILLS = ['2481', '2490'];

// Prices the admin sets (A-06), in paise.
// Default consumable prices for calculations without stock data (tests); the apps use Inventory prices.
export const SAMPLE_PRICES = { thread: 32000 /* per kg */, bobbin: 28000 /* per kg */, needle: 800 /* each */, oil: 1500 /* per top-up */ };

// Pieces the floor stitched on earlier days, per item, for the sample orders (from the server in production).
export const EARLIER_ENTERED = { 2481: { i1: 5200, i2: 1800, i3: 3400 }, 2490: { q1: 4300, q2: 3500 } };

// ---------- reading ----------
export function adminData(raw = null) {
  // From the server, an empty list means no orders: the sample ones never stand in.
  const jobs = raw?.jobOrders?.length || raw?.fromServer ? raw.jobOrders : SAMPLE_JOB_ORDERS;
  // Saved before 20 Dec: one `activeBill`; now a list.
  const activeBills = raw?.activeBills ?? (raw?.activeBill ? [raw.activeBill] : SAMPLE_ACTIVE_BILLS);
  return {
    jobs,
    activeBills,
    activeJobs: activeJobs(jobs, activeBills),
    employees: raw?.employees ?? [],
  };
}

export const readAdmin = () => withoutPrices(adminData(readJSON(ADMIN_KEY)));

// The customer's price is for the admin only: the supervisor and tailor screens never receive it.
export const withoutPrices = (data) => {
  const strip = (j) => ({ ...j, items: j.items.map(({ customerPrices, customerPricePaise, ...i }) => i) });
  return { ...data, jobs: data.jobs.map(strip), activeJobs: data.activeJobs.map(strip) };
};

// In the factory build the orders come from the server, whatever this browser has saved.
export const withServerOrders = (store, server) => (USES_SERVER
  ? {
    ...withSetup(store, server?.setup), jobOrders: server?.jobOrders ?? [], activeBills: server?.activeBills ?? [],
    expenses: server?.records?.expenses ?? [], expensesCancelled: server?.records?.expensesCancelled ?? {},
  }
  : store);

// For the supervisor and tailor screens. Re-renders when the admin changes something in another tab or page.
export function useAdminData() {
  const [raw, setRaw] = useState(() => readJSON(ADMIN_KEY));
  useEffect(() => subscribe(ADMIN_KEY, setRaw), []);
  const server = useServerData();
  return withoutPrices(adminData(withServerOrders(raw, server)));
}

// An entry line keeps its item id; find the item in whichever job order it belongs to.
export function findItem(jobs, itemId) {
  for (const j of jobs) { const it = j.items.find((i) => i.id === itemId); if (it) return it; }
  return null;
}

// Factory build: the server counts them; the sample figures never stand in.
export const earlierEntered = (job) => (USES_SERVER ? job?.earlier : EARLIER_ENTERED[job?.billNo]) ?? {};
