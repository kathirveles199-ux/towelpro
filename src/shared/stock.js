// Inventory & Consumables (Admin tab 5; client's decision 18 Dec 2026: keep stock in and out).
// In: the owner records what was received into the store (quantity, unit price, supplier, bill no.).
// Out: thread, needles and oil used on machines (consumable logs) and parts fitted to machines.
// Balance = received − used since the item's first receipt (its opening stock). Low stock when balance ≤ minimum.
// Client's decisions (19 Dec 2026):
// - Inventory is the one price source: machine material cost uses the price of the latest stock received
//   on or before the day of use; a part fitted to a machine is costed from the latest stock price (editable).
// - A part cannot be recorded as fitted if the stock does not have enough. The supervisor or owner can
//   record a purchase on the spot ("Received now"); it goes into the floor record as a stock receipt.
import { USES_SERVER } from './api.js';
import { atHour, HOUR_MS } from '../tailor/rules.js';
import { allMachines } from './settings.js';
import { partsList, partsSince } from './parts.js';
import { consumableLogs, usedMachines, validateAmount } from '../supervisor/stage2.js';

const DAY_MS = 24 * HOUR_MS;
// Owner's changes, 22 Dec 2026: two threads. Bobbin thread is counted in kg. Needle thread is measured in kg or
// metres (client, 24 Dec): each has its own stock, 'thread' (kg) and 'thread_m' (metres). Nothing is converted.
// Oil is bought in ½ litre and 1 litre bottles, so bottles are what the stock counts:
// a bottle goes out when it is issued. Oil top-ups on machines stay in the machine's history, without a price.
// The owner adds other store items in Settings, by count, weight or length.
export const CONSUMABLES = [
  { key: 'thread', unit: 'kg', decimals: true },
  { key: 'thread_m', unit: 'm' },
  { key: 'bobbin', unit: 'kg', decimals: true },
  // Needles are bought by the dozen and used one at a time (owner, 23 Dec 2026). Stock is kept in pieces.
  { key: 'needle', unit: 'pcs', priceBy: 12 },
];
export const OIL_BOTTLES = [{ key: 'oil_half', unit: 'bottles' }, { key: 'oil_one', unit: 'bottles' }];
// How much oil one top-up takes, in ml (Settings → Stock items; owner, 24 Dec 2026). It fills in the box when a
// top-up is logged; whoever logs it can change it. Not set: the ml is typed each time.
export const SAMPLE_TOPUP_ML = 20; // SAMPLE, demo only
export const oilTopupMl = (store) => { const v = store?.settings?.oilTopupMl; return v === undefined && !USES_SERVER ? SAMPLE_TOPUP_ML : v ?? null; };
export function setOilTopup(store, value, now, by) {
  const v = String(value ?? '').trim();
  if (v !== '' && validateAmount('oil', v, 'ml')) throw new Error('Invalid amount');
  const ml = v === '' ? null : Number(v);
  return { ...store, settings: { ...store.settings, oilTopupMl: ml }, log: [...(store.log ?? []), { at: now, by, action: 'setOilTopup', ml }] };
}
export const MEASURES = { count: 'pcs', weight: 'kg', length: 'm' };
export const DOZEN = 12;
// The needle thread unit last picked on this device, so it need not be chosen again each time.
export function lastThreadUnit() {
  try { return localStorage.getItem('towelpro.threadUnit') === 'm' ? 'm' : 'kg'; } catch { return 'kg'; }
}
export function rememberThreadUnit(unit) {
  try { localStorage.setItem('towelpro.threadUnit', unit); } catch { /* not remembered */ }
}
// A count of pieces as whole dozens and the pieces left over.
export const splitDozens = (n) => ({ d: Math.trunc(n / DOZEN), p: n % DOZEN });
export const partKey = (name) => `part:${name}`;

// SAMPLE stock received 12 days ago, so balances and a low-stock alert can be shown.
const SAMPLE_RECEIPTS = [
  ['thread', 50, 32000], ['bobbin', 25, 28000], ['needle', 200, 800], ['oil_half', 6, 9000], ['oil_one', 2, 17000],
  [partKey('Bobbin'), 40, 2000], [partKey('Bobbin case'), 6, 15000], [partKey('Presser foot'), 4, 22000],
  [partKey('Drive belt'), 3, 18000], [partKey('Needle plate'), 2, 30000], [partKey('Feed dogs'), 2, 26000],
].map(([item, qty, unitPaise], i) => ({ id: `SR-${i}`, item, qty, unitPaise, supplier: 'Sample Traders', billNo: `ST-${101 + i}`, daysAgo: 12, sample: true, by: 'A01' }));
const SAMPLE_MIN = { thread: 10, bobbin: 5, needle: 50, oil_half: 2, oil_one: 2, [partKey('Bobbin')]: 10, [partKey('Bobbin case')]: 2, [partKey('Presser foot')]: 1, [partKey('Drive belt')]: 1 };

const stockOf = (store) => store?.stock ?? {};
// overlay.stockIns: purchases recorded at a machine by the supervisor or owner (shared floor record).
export function receipts(store, now, overlay = {}) {
  // Receipts saved earlier as thread counted in metres belong to the metres stock.
  return [
    ...(USES_SERVER ? [] : SAMPLE_RECEIPTS).map((r) => ({ ...r, at: atHour(now, 0) - r.daysAgo * DAY_MS + 10 * HOUR_MS })),
    ...(stockOf(store).receipts ?? []),
    ...(overlay?.stockIns ?? []),
  ].map((r) => (r.item === 'thread' && r.unit === 'm' ? { ...r, item: 'thread_m' } : r));
}
export const minLevels = (store) => ({ ...(USES_SERVER ? {} : SAMPLE_MIN), ...(stockOf(store).min ?? {}) });

const settingsOf = (store) => store?.settings ?? {};
export const customItems = (store) => settingsOf(store).stockCustom ?? [];

// Every item in the store. `logged`: goes out through machine entries; `issue`: goes out when issued from the
// store; parts go out when fitted. priceBy: the price is typed for 1 or for a dozen (12).
export function stockItems(store) {
  const defs = settingsOf(store).stockDefs ?? {};
  const withDef = (it) => ({ priceBy: 1, ...it, ...(defs[it.key]?.priceBy ? { priceBy: defs[it.key].priceBy } : {}), code: defs[it.key]?.code ?? '' });
  return [
    ...CONSUMABLES.map((c) => ({ ...c, kind: 'consumable', name: c.key, builtin: true, logged: true })),
    ...OIL_BOTTLES.map((c) => ({ ...c, kind: 'consumable', name: c.key, builtin: true, issue: true })),
    ...customItems(store).filter((c) => !c.removed).map((c) => ({ key: c.key, name: c.name, unit: MEASURES[c.measure], decimals: c.measure !== 'count', priceBy: c.priceBy, kind: 'consumable', custom: true, issue: true })),
    ...partsList(store).map((p) => ({ key: partKey(p), name: p, unit: 'pcs', kind: 'part' })),
  ].map(withDef);
}

// ---------- Settings → Stock items ----------
export function validateStockItem(f, store, key = null) {
  const e = {};
  const name = (f.name ?? '').trim();
  if (!name) e.name = 'required';
  else if (name.length > 40) e.name = 'tooLong';
  else if (stockItems(store).some((x) => x.key !== key && x.name.toLowerCase() === name.toLowerCase())) e.name = 'alreadyListed';
  if (!MEASURES[f.measure]) e.measure = 'required';
  if (![1, DOZEN].includes(Number(f.priceBy)) || (f.measure !== 'count' && Number(f.priceBy) !== 1)) e.priceBy = 'required';
  if (String(f.min ?? '').trim() && (!/^\d+(\.\d{1,2})?$/.test(String(f.min).trim()) || Number(f.min) > 100000)) e.min = 'twoDecimals';
  return e;
}
const saveSettings = (store, patch, entry) => ({ ...store, settings: { ...settingsOf(store), ...patch }, log: [...(store.log ?? []), entry] });
export function addStockItem(store, f, now, by) {
  if (Object.keys(validateStockItem(f, store)).length) throw new Error('Invalid stock item');
  const item = { key: `item:${now}`, name: f.name.trim(), measure: f.measure, priceBy: Number(f.priceBy) };
  const next = saveSettings(store, { stockCustom: [...customItems(store), item] }, { at: now, by, action: 'addStockItem', ...item });
  return setMinLevel(next, item.key, f.min ?? '', now, by);
}
// How it is counted cannot change once it is in use: the quantities already recorded would lose their meaning.
export function removeStockItem(store, key, now, by) {
  if (!customItems(store).some((c) => c.key === key && !c.removed)) throw new Error('Not a custom item');
  return saveSettings(store, { stockCustom: customItems(store).map((c) => (c.key === key ? { ...c, removed: true } : c)) }, { at: now, by, action: 'removeStockItem', key });
}
export function setPriceBy(store, key, priceBy, now, by) {
  const it = stockItems(store).find((x) => x.key === key);
  if (!it || !['pcs', 'bottles'].includes(it.unit) || ![1, DOZEN].includes(priceBy)) throw new Error('Cannot price this way');
  const defs = settingsOf(store).stockDefs ?? {};
  return saveSettings(store, { stockDefs: { ...defs, [key]: { ...defs[key], priceBy } } }, { at: now, by, action: 'setPriceBy', key, priceBy });
}
// The factory's own code for an item (owner, 23 Dec 2026): typed by the admin, never generated, and no two
// items share one. It can be left empty, or corrected later.
export function validateItemCode(value, store, key) {
  const code = String(value ?? '').trim();
  if (code.length > 20) return 'tooLong';
  if (code && Object.entries(settingsOf(store).stockDefs ?? {}).some(([k, d]) => k !== key && d.code?.toLowerCase() === code.toLowerCase())) return 'codeTaken';
  return null;
}
export function setItemCode(store, key, value, now, by) {
  if (!stockItems(store).some((x) => x.key === key) || validateItemCode(value, store, key)) throw new Error('Invalid item code');
  const code = String(value ?? '').trim();
  const defs = settingsOf(store).stockDefs ?? {};
  return saveSettings(store, { stockDefs: { ...defs, [key]: { ...defs[key], code } } }, { at: now, by, action: 'setItemCode', key, code });
}

// ---------- Issue from the store ----------
export function validateIssue(f, items, balances, machines) {
  const e = {};
  const it = items.find((x) => x.key === f.item && x.issue);
  if (!it) e.item = 'required';
  const q = String(f.qty ?? '').trim();
  if (!q) e.qty = 'required';
  else if (!(it?.decimals ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(q) || Number(q) <= 0) e.qty = it?.decimals ? 'twoDecimals' : 'wholeNumber';
  else if (it && Number(q) > (balances[it.key] ?? 0)) e.qty = 'moreThanStock';
  if (f.machine && !machines.includes(f.machine)) e.machine = 'required';
  return e;
}
// The cost is fixed when issued: quantity × the latest price paid.
export function addIssue(overlay, f, store, floor, now, by) {
  const items = stockItems(store);
  const rows = stockSummary(store, overlay, floor, now);
  const balances = Object.fromEntries(rows.map((r) => [r.key, r.balance]));
  if (Object.keys(validateIssue(f, items, balances, allMachines(store))).length) throw new Error('Invalid issue');
  const unitPaise = lastPrice(store, now, f.item, overlay) ?? 0;
  const rec = { id: `IS-${now}-${f.item}`, item: f.item, qty: Number(f.qty), machine: f.machine || null, at: now, by, costPaise: Math.round(unitPaise * Number(f.qty)) };
  return { ...overlay, stockOuts: [...(overlay.stockOuts ?? []), rec] };
}
export const issuedIn = (overlay, { from, to }) => (overlay?.stockOuts ?? []).filter((o) => o.at >= from && o.at <= to);

// Everything that went out of the store, per item, since `since` (each item's own opening date).
function usage(store, overlay, floor, now) {
  const machines = [...new Set([...allMachines(store), ...usedMachines(overlay, floor)])];
  const out = [];
  for (const m of machines) {
    for (const l of consumableLogs(m, now, USES_SERVER ? 'all' : 'd30', overlay, floor)) out.push({ item: l.kind === 'thread' && l.unit === 'm' ? 'thread_m' : l.kind, unit: l.unit, qty: l.amount, at: l.at, machine: m, by: l.by, ref: l.id });
  }
  for (const o of overlay?.stockOuts ?? []) out.push({ item: o.item, qty: o.qty, at: o.at, machine: o.machine, by: o.by, ref: o.id, costPaise: o.costPaise });
  for (const p of partsSince(machines, 0, now, overlay)) out.push({ item: partKey(p.part), qty: p.qty, at: p.at, machine: p.machine, by: p.by, ref: p.id, costPaise: p.costPaise });
  return out;
}

// The oil left, in ml: the bottles in stock less what was topped up since the last bottle was finished. A finished
// bottle leaves the stock whole, so its top-ups are not taken off a second time. An estimate when several
// bottles are open at once. null until oil bottles are received.
const BOTTLE_ML = { oil_half: 500, oil_one: 1000 };
export function oilLeft(store, overlay, floor, now) {
  const bottles = stockSummary(store, overlay, floor, now).filter((r) => BOTTLE_ML[r.key] && r.tracked);
  if (!bottles.length) return null;
  const since = Math.max(Math.min(...bottles.map((r) => r.since)), ...(overlay?.stockOuts ?? []).filter((o) => BOTTLE_ML[o.item]).map((o) => o.at));
  const openMl = usage(store, overlay, floor, now).filter((u) => u.unit === 'ml' && u.at > since).reduce((a, u) => a + u.qty, 0);
  return { leftMl: Math.max(0, bottles.reduce((a, r) => a + r.balance * BOTTLE_ML[r.key], 0) - openMl), openMl };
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
  // Machine entries price thread in metres under 'thread@m' (the 'thread_m' stock).
  const all = receipts(store, now, overlay);
  const byItem = {};
  for (const { key } of CONSUMABLES) {
    byItem[key === 'thread_m' ? 'thread@m' : key] = all.filter((r) => r.item === key).sort((a, b) => a.at - b.at);
  }
  return (at) => Object.fromEntries(Object.entries(byItem).map(([key, ins]) => {
    const r = [...ins].reverse().find((x) => x.at <= at) ?? ins[0];
    return [key, r?.unitPaise ?? 0];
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

// The price typed is for 1 or for a dozen (Settings). Both are kept: the price as typed, and the price of one.
// The price of one is not rounded (₹100 a dozen is 833.33 paise each); amounts are rounded when added up.
function priceFields(f, items) {
  const it = items.find((x) => x.key === f.item);
  const pricePaise = Math.round(Number(f.unitPrice) * 100);
  return {
    unitPaise: pricePaise / it.priceBy, ...(it.priceBy > 1 ? { pricePaise, priceBy: it.priceBy } : {}),
    ...(it.key === 'thread' ? { unit: it.unit } : {}),
  };
}

export function addReceipt(store, f, items, now, by) {
  if (Object.keys(validateReceipt(f, items, now)).length) throw new Error('Invalid receipt');
  const [y, m, d] = f.date.split('-').map(Number);
  const day = new Date(y, m - 1, d).getTime();
  const at = dayKey(now) === f.date ? now : day + 12 * HOUR_MS;
  const rec = {
    id: `RC-${now}-${f.item}`, item: f.item, qty: Number(f.qty), ...priceFields(f, items),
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
    id: `RN-${now}-${f.item}`, item: f.item, qty: Number(f.qty), ...priceFields(f, items),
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
