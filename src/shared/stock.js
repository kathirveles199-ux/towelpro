// Inventory & Consumables (Admin tab 5; client's decision 18 Dec 2026: keep stock in and out).
// In: the owner records what was received into the store (quantity, unit price, supplier, bill no.).
// Out: thread, needles and oil used on machines (consumable logs) and parts fitted to machines.
// Balance = received − used since the item's first receipt (its opening stock). Low stock when balance ≤ minimum.
// Client's decisions (19 Dec 2026):
// - Inventory is the one price source: machine material cost uses the price of the latest stock received
//   on or before the day of use; a part fitted to a machine is costed from the latest stock price (editable).
// - A part cannot be recorded as fitted if the stock does not have enough. The supervisor or owner can
//   record a purchase on the spot ("Received now"); it goes into the floor record as a stock receipt.
import { atHour, HOUR_MS } from '../tailor/rules.js';
import { allMachines } from './settings.js';
import { partsList, partsSince } from './parts.js';
import { consumableLogs } from '../supervisor/stage2.js';

const DAY_MS = 24 * HOUR_MS;
export const CONSUMABLES = [
  { key: 'thread', unit: 'kg', decimals: true },
  { key: 'needle', unit: 'pcs' },
  { key: 'oil', unit: 'topups' },
];
export const partKey = (name) => `part:${name}`;

// SAMPLE stock received 12 days ago, so balances and a low-stock alert can be shown.
const SAMPLE_RECEIPTS = [
  ['thread', 50, 32000], ['needle', 200, 800], ['oil', 100, 1500],
  [partKey('Bobbin'), 40, 2000], [partKey('Bobbin case'), 6, 15000], [partKey('Presser foot'), 4, 22000],
  [partKey('Drive belt'), 3, 18000], [partKey('Needle plate'), 2, 30000], [partKey('Feed dogs'), 2, 26000],
].map(([item, qty, unitPaise], i) => ({ id: `SR-${i}`, item, qty, unitPaise, supplier: 'Sample Traders', billNo: `ST-${101 + i}`, daysAgo: 12, sample: true, by: 'A01' }));
const SAMPLE_MIN = { thread: 10, needle: 50, oil: 20, [partKey('Bobbin')]: 10, [partKey('Bobbin case')]: 2, [partKey('Presser foot')]: 1, [partKey('Drive belt')]: 1 };

const stockOf = (store) => store?.stock ?? {};
// overlay.stockIns: purchases recorded at a machine by the supervisor or owner (shared floor record).
export function receipts(store, now, overlay = {}) {
  return [
    ...SAMPLE_RECEIPTS.map((r) => ({ ...r, at: atHour(now, 0) - r.daysAgo * DAY_MS + 10 * HOUR_MS })),
    ...(stockOf(store).receipts ?? []),
    ...(overlay?.stockIns ?? []),
  ];
}
export const minLevels = (store) => ({ ...SAMPLE_MIN, ...(stockOf(store).min ?? {}) });

export function stockItems(store) {
  return [
    ...CONSUMABLES.map((c) => ({ ...c, kind: 'consumable', name: c.key })),
    ...partsList(store).map((p) => ({ key: partKey(p), name: p, unit: 'pcs', kind: 'part' })),
  ];
}

// Everything that went out of the store, per item, since `since` (each item's own opening date).
function usage(store, overlay, floor, now) {
  const machines = allMachines(store);
  const out = [];
  for (const m of machines) {
    for (const l of consumableLogs(m, now, 'd30', overlay, floor)) out.push({ item: l.kind, qty: l.amount, at: l.at, machine: m, by: l.by, ref: l.id });
  }
  for (const p of partsSince(machines, 0, now, overlay)) out.push({ item: partKey(p.part), qty: p.qty, at: p.at, machine: p.machine, by: p.by, ref: p.id, costPaise: p.costPaise });
  return out;
}

export function stockSummary(store, overlay, floor, now) {
  const all = receipts(store, now, overlay);
  const used = usage(store, overlay, floor, now);
  const min = minLevels(store);
  return stockItems(store).map((it) => {
    const ins = all.filter((r) => r.item === it.key).sort((a, b) => a.at - b.at);
    const since = ins[0]?.at ?? null;
    const outs = since == null ? [] : used.filter((u) => u.item === it.key && u.at >= since);
    const received = round(ins.reduce((a, r) => a + r.qty, 0));
    const usedQty = round(outs.reduce((a, u) => a + u.qty, 0));
    const balance = round(received - usedQty);
    const last = ins.at(-1);
    return {
      ...it, tracked: since != null, since, received, used: usedQty, balance, min: min[it.key] ?? null,
      low: since != null && min[it.key] != null && balance <= min[it.key],
      lastUnitPaise: last?.unitPaise ?? null, lastAt: last?.at ?? null,
      valuePaise: last ? Math.max(0, Math.round(balance * last.unitPaise)) : 0,
      ins: ins.reverse(), outs: outs.sort((a, b) => b.at - a.at),
    };
  });
}
const round = (n) => Math.round(n * 100) / 100;

// The last price paid for an item, to fill in when fitting it (it can be changed).
export function lastPrice(store, now, itemKey, overlay = {}) {
  const r = receipts(store, now, overlay).filter((x) => x.item === itemKey).sort((a, b) => b.at - a.at)[0];
  return r?.unitPaise ?? null;
}

// Material prices for machine cost: for each consumable, the unit price of the latest stock received
// on or before time `at` (if used before the first receipt, that first receipt's price; none at all: 0).
export function stockPrices(store, overlay, now) {
  const byItem = Object.fromEntries(CONSUMABLES.map((c) => [c.key, receipts(store, now, overlay).filter((r) => r.item === c.key).sort((a, b) => a.at - b.at)]));
  return (at) => Object.fromEntries(CONSUMABLES.map((c) => {
    const ins = byItem[c.key];
    const r = [...ins].reverse().find((x) => x.at <= at) ?? ins[0];
    return [c.key, r?.unitPaise ?? 0];
  }));
}

// Stock of each part, for fitting: balance on hand and the price to fill in.
export function partStock(store, overlay, floor, now) {
  return Object.fromEntries(stockSummary(store, overlay, floor, now).filter((it) => it.kind === 'part')
    .map((it) => [it.name, { balance: it.balance, unitPaise: it.lastUnitPaise, tracked: it.tracked }]));
}

// Lines asking for more of a part than the stock has (lines of the same part are added up).
// Returns { [lineIndex]: { have, need } } for every line of a short part.
export function stockShortfall(lines, stock) {
  const need = {};
  for (const l of lines) if (l.part && /^\d+$/.test(String(l.qty))) need[l.part] = (need[l.part] ?? 0) + Number(l.qty);
  const out = {};
  lines.forEach((l, i) => {
    if (!l.part || need[l.part] == null) return;
    const have = Math.max(0, stock[l.part]?.balance ?? 0);
    if (need[l.part] > have) out[i] = { have, need: need[l.part] };
  });
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export function validateReceipt(f, items, now) {
  const e = {};
  const it = items.find((x) => x.key === f.item);
  if (!it) e.item = 'required';
  const q = String(f.qty ?? '').trim();
  if (!q) e.qty = 'required';
  else if (!(it?.decimals ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(q) || Number(q) <= 0) e.qty = it?.decimals ? 'twoDecimals' : 'wholeNumber';
  else if (Number(q) > 100000) e.qty = 'tooHigh';
  const c = String(f.unitPrice ?? '').trim();
  if (!c) e.unitPrice = 'required';
  else if (!/^\d+(\.\d{1,2})?$/.test(c) || Number(c) <= 0) e.unitPrice = 'positiveAmount';
  else if (Number(c) > 100000) e.unitPrice = 'tooHigh';
  if (!f.date) e.date = 'required';
  else if (f.date > dayKey(now)) e.date = 'futureDate';
  if ((f.supplier ?? '').length > 40) e.supplier = 'tooLong';
  if ((f.billNo ?? '').length > 20) e.billNo = 'tooLong';
  return e;
}

export function addReceipt(store, f, items, now, by) {
  if (Object.keys(validateReceipt(f, items, now)).length) throw new Error('Invalid receipt');
  const [y, m, d] = f.date.split('-').map(Number);
  const day = new Date(y, m - 1, d).getTime();
  const at = dayKey(now) === f.date ? now : day + 12 * HOUR_MS;
  const rec = {
    id: `RC-${now}`, item: f.item, qty: Number(f.qty), unitPaise: Math.round(Number(f.unitPrice) * 100),
    supplier: (f.supplier ?? '').trim(), billNo: (f.billNo ?? '').trim(), at, by, enteredAt: now,
  };
  const st = stockOf(store);
  return { ...store, stock: { ...st, receipts: [...(st.receipts ?? []), rec] }, log: [...(store.log ?? []), { at: now, by, action: 'stockIn', item: f.item, qty: rec.qty }] };
}

// "Received now": a purchase recorded at the machine (today, by the supervisor or owner), kept in the floor record.
export function addStockIn(overlay, f, items, now, by, machine = null) {
  const today = dayKey(now);
  if (Object.keys(validateReceipt({ ...f, date: today }, items, now)).length) throw new Error('Invalid receipt');
  const rec = {
    id: `RN-${now}-${f.item}`, item: f.item, qty: Number(f.qty), unitPaise: Math.round(Number(f.unitPrice) * 100),
    supplier: (f.supplier ?? '').trim(), billNo: (f.billNo ?? '').trim(), at: now, by, enteredAt: now, atMachine: machine,
  };
  return { ...overlay, stockIns: [...(overlay.stockIns ?? []), rec] };
}

export function setMinLevel(store, key, value, now, by) {
  const v = String(value ?? '').trim();
  if (v !== '' && (!/^\d+(\.\d{1,2})?$/.test(v) || Number(v) > 100000)) throw new Error('Invalid minimum');
  const st = stockOf(store);
  const min = { ...(st.min ?? {}) };
  if (v === '') min[key] = null; else min[key] = Number(v);
  return { ...store, stock: { ...st, min }, log: [...(store.log ?? []), { at: now, by, action: 'stockMin', item: key, min: min[key] }] };
}
