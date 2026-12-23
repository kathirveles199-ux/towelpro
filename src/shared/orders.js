// Parallel job orders (client's decision, 20 Dec 2026). Pure functions: no React, no storage.
// - Several job orders can be active (in stitching) at the same time; there is no limit.
// - The supervisor (or owner) assigns each tailor to an active order. It is pre-selected on the tailor's
//   entry screen; the tailor can pick another active order if told to.
// - One hour slot can mix orders: every entry line carries its own bill number.
// - Tailor rates stay per job order; each line keeps the rate it was saved with (BR-02).

// The active orders, oldest activation first (so their order on screen does not jump around).
export function activeJobs(jobs, activeBills) {
  return activeBills.map((b) => jobs.find((j) => j.billNo === b)).filter((j) => j && !j.cancelledAt)
    .sort((a, b) => (a.activatedAt ?? 0) - (b.activatedAt ?? 0));
}

// The orders a tailor may enter pieces on for an hour (client's decision 23 Dec 2026): those being stitched now,
// and any whose stitching was finished after that hour began, so work already done can still be entered and paid.
export function jobsForSlot(jobs, active, slot) {
  const end = slot.closedAt ?? slot.endsAt;
  const finished = jobs.filter((j) => !active.some((a) => a.billNo === j.billNo) && !j.cancelledAt
    && j.stitchingEndedAt > slot.startsAt && j.activatedAt < end);
  return [...active, ...finished];
}

// With no order to enter on, a finished hour waits (stays Missed) until one is active. Only a shift that is
// being ended saves it with no pieces, so nobody is stuck (client, 23 Dec 2026).
export const hourWaits = (open, ending) => open.length === 0 && !ending;

// With no assignment from the supervisor:
// - only one order active: everyone is on it;
// - SAMPLE tailors: M01–M10 on 2481 and M11–M20 on 2490 (the sample orders), else the oldest active order;
// - someone the owner added: none until the supervisor assigns (the tailor picks the order on entry).
// Making another order active never moves anyone by itself: the supervisor assigns tailors to it.
const SAMPLE_SPLIT = (n) => (n <= 10 ? '2481' : '2490');
export function defaultBill(t, active) {
  if (!active.length) return null;
  if (active.length === 1) return active[0].billNo;
  if (t.sample === false) return null;
  const n = Number(String(t.homeMachine ?? t.machine ?? 'M01').replace(/\D/g, '')) || 1;
  const usual = SAMPLE_SPLIT(n);
  return active.some((j) => j.billNo === usual) ? usual : active[0].billNo;
}

// Which order a tailor is assigned to at time `at`: the supervisor's latest assignment made by then,
// if that order is still active; otherwise the default.
export function billAt(t, at, assignments = [], active) {
  const bills = new Set(active.map((j) => j.billNo));
  const mine = assignments.filter((a) => a.tailorId === t.id && a.at <= at && bills.has(a.billNo));
  return mine.length ? mine.reduce((x, y) => (y.at >= x.at ? y : x)).billNo : defaultBill(t, active);
}

// Supervisor or owner assigns a tailor to an active order (kept as a history: who, when).
export function assignOrder(overlay, tailorId, billNo, now, by) {
  return { ...overlay, assignments: [...(overlay.assignments ?? []), { tailorId, billNo, at: now, by }] };
}

// The job order for an entry line (lines saved before 20 Dec have no bill: they belong to the order
// that holds their item, item ids being unique per order).
export function jobOfLine(line, jobs) {
  if (line.billNo) return jobs.find((j) => j.billNo === line.billNo) ?? null;
  return jobs.find((j) => j.items.some((i) => i.id === line.itemId)) ?? null;
}
export const lineBill = (line, jobs) => line.billNo ?? jobOfLine(line, jobs)?.billNo ?? null;

// SAMPLE history: which orders were active on an earlier day, by how many days ago.
// 2476 until 5 days ago; 2481 from then; 2490 alongside it for the last 2 days.
export function sampleBillsOnDay(daysAgo) {
  if (daysAgo <= 2) return ['2481', '2490'];
  if (daysAgo <= 4) return ['2481'];
  return ['2476'];
}
