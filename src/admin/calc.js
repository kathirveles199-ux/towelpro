// Admin's calculator: cost per piece and net revenue (23 Dec 2026). Pure functions; amounts in paise.
// - Some costs grow with every piece (tailor rate, thread and other material): entered per piece.
// - Others are the same however many pieces are made (salaries, rent …): entered as a total for the dates.
//   Cost per piece = costs per piece + totals ÷ pieces. So changing the pieces changes the answer correctly.
// - Net revenue = what customers pay − all costs.
// The customer's price is never guessed: without a price on every row there is no revenue, only a cost.
export const PIECE_COSTS = ['wages', 'materialCost'];
export const TOTAL_COSTS = ['helperWages', 'supSalary', 'serviceCost', 'expensesCost'];

export const blankCalc = () => ({
  source: null, rows: [{ id: 'r1', label: '', pieces: '', price: '' }],
  costs: Object.fromEntries([...PIECE_COSTS, ...TOTAL_COSTS].map((k) => [k, { text: '' }])), extras: [], target: '',
});

// A typed amount in rupees → paise; '' → null; anything else wrong → NaN.
export function toPaise(text) {
  const v = String(text ?? '').trim();
  if (!v) return null;
  return /^\d+(\.\d{1,4})?$/.test(v) ? Number(v) * 100 : NaN;
}
const toPieces = (text) => { const v = String(text ?? '').trim(); return !v ? null : /^\d+$/.test(v) ? Number(v) : NaN; };
// `exact` = the figure filled in from the app, kept unrounded until someone types over it.
const amount = (c) => (c?.exact != null ? c.exact : toPaise(c?.text));

// Fills pieces and costs from costSummary (the same figures as the dashboard). The price comes from the job order; empty if the
// admin has not entered one there.
export function fillFrom(summary, { source, labelOf, priceOf = () => '' }) {
  const n = summary.approved;
  const cell = (paise, per) => { const exact = per ? (n ? paise / n : 0) : paise; return { exact, text: (exact / 100).toFixed(per ? 4 : 2) }; };
  const v = { wages: summary.wagesPaise, materialCost: summary.materialPaise, helperWages: summary.helperPaise, supSalary: summary.salaryPaise, serviceCost: summary.servicePaise, expensesCost: summary.expensePaise };
  return {
    ...blankCalc(), source,
    rows: summary.byItem.map((x) => ({ id: `${x.billNo}-${x.itemId}-${x.stitch}`, label: labelOf(x), pieces: String(x.approved), price: priceOf(x) })),
    costs: Object.fromEntries(Object.entries(v).map(([k, p]) => [k, cell(p, PIECE_COSTS.includes(k))])),
  };
}

export function calculate(d) {
  const errors = {};
  const num = (key, x) => { if (Number.isNaN(x)) { errors[key] = true; return 0; } return x ?? 0; };
  let pieces = 0; let revenue = 0; let unpriced = 0;
  for (const r of d.rows) {
    const n = num(`${r.id}.pieces`, toPieces(r.pieces)); const p = toPaise(r.price);
    pieces += n;
    if (n > 0 && p == null) unpriced += 1;
    revenue += n * num(`${r.id}.price`, p);
  }
  let perPiece = 0; let total = 0;
  for (const k of PIECE_COSTS) perPiece += num(k, amount(d.costs[k]));
  for (const k of TOTAL_COSTS) total += num(k, amount(d.costs[k]));
  for (const x of d.extras) { const a = num(x.id, toPaise(x.text)); if (x.per === 'piece') perPiece += a; else total += a; }
  const target = String(d.target ?? '').trim();
  if (target && !(/^\d+(\.\d)?$/.test(target) && Number(target) < 100)) errors.target = true;
  if (Object.keys(errors).length || !pieces) return { errors, pieces };
  const cost = perPiece * pieces + total;
  const out = { errors, pieces, unpriced, costPaise: cost, costPerPiece: cost / pieces, perPiece, totalPaise: total };
  if (target) out.targetPrice = out.costPerPiece / (1 - Number(target) / 100);
  if (unpriced) return out;
  const avg = revenue / pieces;
  return {
    ...out, revenuePaise: revenue, netPaise: revenue - cost, netPerPiece: (revenue - cost) / pieces,
    netPct: revenue ? ((revenue - cost) / revenue) * 100 : null,
    // Pieces needed before the totals are covered, at this average price and the same mix of items.
    breakEven: avg > perPiece ? Math.ceil(total / (avg - perPiece) - 1e-9) : null,
  };
}
