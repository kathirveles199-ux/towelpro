// Machine parts changed, maintained or repaired (owner's notes, page 4).
// Recorded per machine by the supervisor or the owner, at repair time or as routine maintenance,
// with the price actually paid (typed each time). Prices are never shown in the tailor app.
// Stored in the shared floor record (supervisor data) as `partChanges`.
import { atHour, HOUR_MS } from '../tailor/rules.js';
import { lists, DEFAULT_LISTS } from './settings.js';

import { periodRange } from './period.js';
import { USES_SERVER } from './api.js';

const DAY_MS = 24 * HOUR_MS;

// The owner's list lives in Settings → Lists (needle, thread and oil are consumables, tracked separately).
export const DEFAULT_PARTS = DEFAULT_LISTS.parts;
export const partsList = (store) => lists(store).parts;

// SAMPLE: a few routine part changes in the last weeks, so machine history is not empty.
const SAMPLE = [
  { machine: 'M03', part: 'Bobbin case', qty: 1, costPaise: 15000, daysAgo: 6, hour: 11 },
  { machine: 'M08', part: 'Bobbin', qty: 2, costPaise: 4000, daysAgo: 1, hour: 15 },
  { machine: 'M11', part: 'Drive belt', qty: 1, costPaise: 18000, daysAgo: 12, hour: 10 },
  { machine: 'M17', part: 'Presser foot', qty: 1, costPaise: 22000, daysAgo: 3, hour: 14 },
  { machine: 'M04', part: 'Feed dogs', qty: 1, costPaise: 26000, daysAgo: 20, hour: 12 },
];

export function validatePartLine(l, parts) {
  const e = {};
  if (!l.part) e.part = 'required';
  else if (!parts.includes(l.part)) e.part = 'unknownPart';
  const q = String(l.qty ?? '').trim();
  if (!/^\d+$/.test(q) || Number(q) < 1) e.qty = 'wholeNumber';
  else if (Number(q) > 50) e.qty = 'tooMany';
  const c = String(l.cost ?? '').trim();
  if (c === '') e.cost = 'required';
  else if (!/^\d+(\.\d{1,2})?$/.test(c)) e.cost = 'twoDecimals';
  else if (Number(c) > 100000) e.cost = 'tooHigh';
  return e;
}
export const linesValid = (lines, parts) => lines.every((l) => !Object.keys(validatePartLine(l, parts)).length);
export const linesTotalPaise = (lines) => lines.reduce((a, l) => a + Math.round(Number(l.cost || 0) * 100), 0);

// kind: 'repair' (fitted while fixing a breakdown, linked to the alert) or 'maintenance' (routine).
// cost = what was paid for all `qty` pieces of that line.
export function addPartChanges(list = [], machine, lines, kind, now, by, { alertId = null, note = '' } = {}) {
  const recs = lines.map((l, i) => ({
    id: `PC-${machine}-${now}-${i}`, machine, part: l.part, qty: Number(l.qty), costPaise: Math.round(Number(l.cost) * 100),
    kind, alertId, note: note.trim(), at: now, by,
  }));
  return [...list, ...recs];
}

// Every part change for a machine in the period (sample ones included), newest first.
export function partsFor(machine, now, period, overlay = {}) {
  const { from, to } = period === 'all' ? { from: 0, to: Infinity } : periodRange(now, period);
  // The factory build never shows sample part changes as its own.
  const sample = (USES_SERVER ? [] : SAMPLE).filter((s) => s.machine === machine).map((s) => ({
    id: `PCS-${s.machine}-${s.daysAgo}`, machine, part: s.part, qty: s.qty, costPaise: s.costPaise, kind: 'maintenance',
    at: atHour(now, 0) - s.daysAgo * DAY_MS + s.hour * HOUR_MS, by: 'S01', sample: true,
  }));
  return [...sample, ...(overlay.partChanges ?? [])].filter((p) => p.machine === machine && p.at >= from && p.at <= to).sort((a, b) => b.at - a.at);
}

// Every part fitted on any machine since a time (for stock).
export function partsSince(machines, since, now, overlay = {}) {
  return machines.flatMap((m) => partsFor(m, now, USES_SERVER ? 'all' : 'd30', overlay)).filter((p) => p.at >= since);
}
