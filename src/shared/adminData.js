// Data the ADMIN owns and every mode reads: job orders (with items and rates per stitch size),
// which job order is active (the whole floor works one at a time, BR-06), consumable prices,
// and the staff list. Demo: kept in this browser under ADMIN_KEY and shared live between pages;
// in production it comes from the server.
import { useEffect, useState } from 'react';
import { readJSON, subscribe } from './bus.js';

export const ADMIN_KEY = 'towelpro.admin.demo.v1';

// ---------- SAMPLE DATA (invented) ----------
const RATES = [
  { stitch: '1/4', ratePaise: 30 },
  { stitch: '1/2', ratePaise: 80 },
  { stitch: '3/4', ratePaise: 100 },
];
export const SAMPLE_JOB_ORDERS = [
  {
    billNo: '2481', company: 'Sample Textiles', received: '2026-12-11', receivedTime: '10:30', receivedBy: 'Owner',
    deadline: '2026-12-22', stitchRates: RATES,
    items: [
      { id: 'i1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 12000, colours: ['White', 'Navy', 'Maroon'], sides: '4', design: 'Dobby border' },
      { id: 'i2', name: 'Item 2', towelType: 'Bath towel', dimensions: '27 × 54 in', quantity: 6000, colours: ['White', 'Navy'] },
      { id: 'i3', name: 'Item 3', towelType: 'Hand towel', dimensions: '16 × 24 in', quantity: 9000, colours: ['White', 'Grey'], sides: '2' },
    ],
    createdAt: Date.parse('2026-12-11T10:40:00'), activatedAt: Date.parse('2026-12-11T11:00:00'),
  },
  {
    billNo: '2476', company: 'Sample Home Linen', received: '2026-12-02', receivedTime: '09:15', receivedBy: 'Owner',
    deadline: '2026-12-12', stitchRates: RATES,
    items: [
      { id: 'p1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 8000, colours: ['White'] },
      { id: 'p2', name: 'Item 2', towelType: 'Face towel', dimensions: '12 × 12 in', quantity: 6000, colours: ['White', 'Blue'] },
    ],
    createdAt: Date.parse('2026-12-02T09:30:00'), activatedAt: Date.parse('2026-12-02T10:00:00'), closedAt: Date.parse('2026-12-10T18:00:00'),
  },
  {
    billNo: '2490', company: 'Sample Textiles', received: '2026-12-16', receivedTime: '16:00', receivedBy: 'Owner',
    deadline: '2026-12-30', stitchRates: [{ stitch: '1/4', ratePaise: 35 }, { stitch: '1/2', ratePaise: 85 }, { stitch: '3/4', ratePaise: 110 }],
    items: [
      { id: 'q1', name: 'Item 1', towelType: 'Bath towel', dimensions: '30 × 60 in', quantity: 10000, colours: ['White', 'Beige'] },
      { id: 'q2', name: 'Item 2', towelType: 'Hand towel', dimensions: '16 × 24 in', quantity: 8000, colours: ['White', 'Beige'] },
    ],
    createdAt: Date.parse('2026-12-16T16:20:00'),
  },
];
export const SAMPLE_ACTIVE_BILL = '2481';

// Prices the admin sets (A-06), in paise.
export const SAMPLE_PRICES = { thread: 32000 /* per kg */, needle: 800 /* each */, oil: 1500 /* per top-up */ };

// Pieces the floor stitched on earlier days, per item, for the sample orders (from the server in production).
export const EARLIER_ENTERED = { 2481: { i1: 5200, i2: 1800, i3: 3400 } };

// ---------- reading ----------
// Prices in force at time `at` (client's choice, 18 Dec 2026): a new price counts from the start of
// the day it was saved; earlier days keep the price they had. Uses the admin's price-change list.
export function priceOn(current, log, at) {
  if (!log?.length) return current;
  const sorted = [...log].sort((a, b) => a.at - b.at);
  let p = sorted[0].from;
  for (const ch of sorted) {
    const d = new Date(ch.at); d.setHours(0, 0, 0, 0);
    if (d.getTime() <= at) p = ch.to;
  }
  return p;
}

export function adminData(raw = null) {
  const jobs = raw?.jobOrders?.length ? raw.jobOrders : SAMPLE_JOB_ORDERS;
  const activeBill = raw?.activeBill ?? SAMPLE_ACTIVE_BILL;
  const activeJob = jobs.find((j) => j.billNo === activeBill) ?? jobs[0];
  return {
    jobs,
    activeBill,
    activeJob,
    prices: { ...SAMPLE_PRICES, ...(raw?.prices ?? {}) },
    employees: raw?.employees ?? [],
    priceLog: raw?.priceLog ?? [],
    // Pass this wherever material cost is worked out, so each entry uses the price of its day.
    priceAt: (at) => priceOn({ ...SAMPLE_PRICES, ...(raw?.prices ?? {}) }, raw?.priceLog ?? [], at),
  };
}

export const readAdmin = () => adminData(readJSON(ADMIN_KEY));

// Re-renders when the admin changes something in another tab or page.
export function useAdminData() {
  const [raw, setRaw] = useState(() => readJSON(ADMIN_KEY));
  useEffect(() => subscribe(ADMIN_KEY, setRaw), []);
  return adminData(raw);
}

// An entry line keeps its item id; find the item in whichever job order it belongs to.
export function findItem(jobs, itemId) {
  for (const j of jobs) { const it = j.items.find((i) => i.id === itemId); if (it) return it; }
  return null;
}

export const earlierEntered = (job) => EARLIER_ENTERED[job?.billNo] ?? {};
