// Job orders on the server. The rules are the app's own (src/admin/rules.js), so the two cannot differ.
import { validateJobOrder, createJobOrder, setCustomerPrices, validatePrices, makeActive, moveBackToQueue, finishStitching, cancelJob, restoreJob, updateQueuedJob, STITCHES } from '../src/admin/rules.js';
import { activeJobs, billAt, assignOrder } from '../src/shared/orders.js';
import { withoutPrices } from '../src/shared/adminData.js';
import { tx, audit } from './db.js';

const ACTIONS = {
  makeActive, moveBack: moveBackToQueue, finishStitching, restore: restoreJob,
  cancel: (store, bill, now, by, reason) => cancelJob(store, bill, reason, now, by),
};

// The saved orders in the shape the app's rules use.
export async function loadStore(db) {
  const q = async (sql) => (await db.query(sql)).rows;
  const orders = await q('select * from job_orders order by created_at, bill_no');
  const items = await q('select * from job_items order by bill_no, line_no');
  const latest = (table, col) => q(`select distinct on (item_id, stitch) item_id, stitch, ${col} as paise from ${table} order by item_id, stitch, id desc`);
  const rates = await latest('item_rates', 'rate_paise');
  const prices = await latest('item_prices', 'price_paise');
  const events = await q('select bill_no, event, at, by, reason from order_events order by id');
  const bySize = (rows, id) => Object.fromEntries(rows.filter((r) => r.item_id === id && r.paise != null && r.stitch !== 'all').map((r) => [r.stitch, r.paise]));

  const active = new Set();
  const jobOrders = orders.map((o) => {
    const job = {
      billNo: o.bill_no, company: o.company, gstin: o.gstin ?? '', received: o.received_on, receivedTime: o.received_at ?? '',
      receivedBy: o.received_by, deadline: o.deadline, createdAt: o.created_at.getTime(), createdBy: o.created_by,
      items: items.filter((i) => i.bill_no === o.bill_no).map((i) => {
        const price = bySize(prices, i.id);
        return {
          id: i.id, name: i.name, towelType: i.towel_type, dimensions: i.dimensions, colours: i.colours,
          quantity: i.quantity, sides: i.sides, design: i.design ?? '', rates: bySize(rates, i.id),
          ...(Object.keys(price).length ? { customerPrices: price } : {}),
        };
      }),
    };
    for (const e of events.filter((x) => x.bill_no === o.bill_no)) {
      const at = e.at.getTime();
      if (e.event === 'makeActive') {
        if (job.stitchingEndedAt) { delete job.stitchingEndedAt; job.reopenedAt = at; } else job.activatedAt = at;
        active.add(o.bill_no);
      } else if (e.event === 'cancel') {
        Object.assign(job, { cancelledAt: at, cancelledBy: e.by, cancelReason: e.reason ?? '' });
      } else if (e.event === 'restore') {
        delete job.cancelledAt; delete job.cancelledBy; delete job.cancelReason;
      } else {
        active.delete(o.bill_no);
        if (e.event === 'moveBack') {
          job.activeSpells = [...(job.activeSpells ?? []), { from: job.activatedAt, to: at }];
          delete job.activatedAt;
        } else job.stitchingEndedAt = at;
      }
    }
    return job;
  });
  return { jobOrders, activeBills: [...active], log: [] };
}

const loadAssignments = async (db) => (await db.query('select tailor_id, bill_no, at, by from assignments order by id')).rows
  .map((a) => ({ tailorId: a.tailor_id, billNo: a.bill_no, at: a.at.getTime(), by: a.by }));

// What each role may see: the admin everything; the supervisor no customer prices;
// the tailor only the orders being stitched, no customer prices, and which one is theirs.
// Pieces entered before today, per item: today's are counted from the floor. Without this an order's
// progress would start again from zero every morning.
export async function addEarlier(pool, jobs, now) {
  const { rows } = await pool.query(
    `select l.item_id, sum(l.qty)::int as qty, coalesce(sum(l.approved), 0)::int as approved
       from piece_lines l join hour_slots s on s.id = l.slot_id join tailor_shifts d on d.id = s.tailor_shift_id
      where d.work_date < $1 group by l.item_id`, [new Date(now).toLocaleDateString('en-CA')]);
  const by = new Map(rows.map((r) => [r.item_id, r]));
  for (const j of jobs) {
    j.earlier = Object.fromEntries(j.items.filter((i) => by.has(i.id)).map((i) => [i.id, by.get(i.id).qty]));
    j.earlierApproved = Object.fromEntries(j.items.filter((i) => by.has(i.id)).map((i) => [i.id, by.get(i.id).approved]));
  }
}

export async function ordersFor(pool, session, now) {
  const store = await loadStore(pool);
  await addEarlier(pool, store.jobOrders, now);
  const active = activeJobs(store.jobOrders, store.activeBills);
  if (session.mode === 'admin') return { jobs: store.jobOrders, activeBills: active.map((j) => j.billNo), assignments: await loadAssignments(pool) };
  const safe = withoutPrices({ jobs: store.jobOrders, activeJobs: active });
  if (session.mode === 'supervisor') return { jobs: safe.jobs, activeBills: active.map((j) => j.billNo), assignments: await loadAssignments(pool) };
  const { rows: [p] } = await pool.query('select id, home_machine from people where id = $1', [session.person.id]);
  const myBill = billAt({ id: p.id, homeMachine: p.home_machine, sample: false }, now, await loadAssignments(pool), active);
  // Plus orders finished in the last two days: an hour worked on one may still be waiting to be entered.
  const recent = safe.jobs.filter((j) => !active.some((a) => a.billNo === j.billNo) && j.stitchingEndedAt > now - 2 * 86400000);
  return { jobs: [...safe.activeJobs, ...recent], activeBills: active.map((j) => j.billNo), myBill };
}

// One save at a time for orders, and a repeated request (weak Wi-Fi, double tap) is answered, not saved again.
export async function once(pool, { requestId, personId, now }, fn) {
  return tx(pool, async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('towelpro.orders'))");
    if (requestId) {
      const { rows: [old] } = await db.query('select person_id, status, response from request_ids where id = $1', [requestId]);
      if (old) return old.person_id === personId ? { status: old.status, body: old.response } : { status: 409, body: { code: 'requestIdUsed' } };
    }
    const out = await fn(db);
    if (requestId && out.status < 300) {
      await db.query('insert into request_ids (id, person_id, at, status, response) values ($1, $2, $3, $4, $5)',
        [requestId, personId, new Date(now), out.status, JSON.stringify(out.body)]);
    }
    return out;
  });
}

const who = (s) => ({ personId: s.person.id, sessionId: s.sessionId });

export async function saveNewOrder(db, session, draft, now) {
  const store = await loadStore(db);
  const errors = validateJobOrder(draft, store.jobOrders);
  if (Object.keys(errors).length) return { status: 400, body: { code: 'invalid', errors } };
  const by = session.person.id, at = new Date(now);
  const job = createJobOrder(store, draft, now, by).jobOrders.at(-1);
  await db.query(
    'insert into job_orders (bill_no, company, gstin, received_on, received_at, received_by, deadline, created_at, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [job.billNo, job.company, job.gstin || null, job.received, job.receivedTime || null, job.receivedBy, job.deadline, at, by]);
  for (const [n, i] of job.items.entries()) {
    await db.query('insert into job_items (id, bill_no, line_no, name, towel_type, dimensions, colours, quantity, sides, design) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [i.id, job.billNo, n + 1, i.name, i.towelType, i.dimensions, i.colours, i.quantity, i.sides, i.design || null]);
    for (const s of STITCHES) {
      await db.query('insert into item_rates (item_id, stitch, rate_paise, set_at, set_by) values ($1,$2,$3,$4,$5)', [i.id, s, i.rates[s], at, by]);
      const price = i.customerPrices?.[s];
      if (price != null) await db.query('insert into item_prices (item_id, stitch, price_paise, set_at, set_by) values ($1,$2,$3,$4,$5)', [i.id, s, price, at, by]);
    }
  }
  await audit(db, { ...who(session), action: 'createJob', entity: 'jobOrder', entityId: job.billNo, after: job });
  return { status: 201, body: { billNo: job.billNo } };
}

export async function savePrices(db, session, billNo, prices, now) {
  const store = await loadStore(db);
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job) return { status: 404, body: { code: 'notFound' } };
  if (Object.keys(validatePrices(prices)).length || Object.keys(prices).some((id) => !job.items.some((i) => i.id === id))) {
    return { status: 400, body: { code: 'invalid', errors: validatePrices(prices) } };
  }
  const next = setCustomerPrices(store, billNo, prices, now, session.person.id);
  const changes = next === store ? [] : next.log.at(-1).changes;
  for (const c of changes) {
    await db.query('insert into item_prices (item_id, stitch, price_paise, set_at, set_by) values ($1,$2,$3,$4,$5)', [c.itemId, c.stitch, c.now, new Date(now), session.person.id]);
  }
  if (changes.length) await audit(db, { ...who(session), action: 'customerPrice', entity: 'jobOrder', entityId: billNo, after: { changes } });
  return { status: 200, body: { changed: changes.length } };
}

// A queued order can be corrected. Items keep their ids; rates and prices that changed are added, not overwritten.
export async function saveOrderChange(db, session, billNo, draft, now) {
  const store = await loadStore(db);
  const old = store.jobOrders.find((j) => j.billNo === billNo);
  if (!old) return { status: 404, body: { code: 'notFound' } };
  const errors = validateJobOrder({ ...draft, billNo }, store.jobOrders.filter((j) => j.billNo !== billNo));
  if (Object.keys(errors).length) return { status: 400, body: { code: 'invalid', errors } };
  let job;
  try {
    job = updateQueuedJob(store, billNo, draft, now, session.person.id).jobOrders.find((j) => j.billNo === billNo);
  } catch {
    return { status: 409, body: { code: 'notAllowed' } };
  }
  const by = session.person.id, at = new Date(now);
  const gone = old.items.map((i) => i.id).filter((id) => !job.items.some((i) => i.id === id));
  if (gone.length) {
    const { rows: [{ n }] } = await db.query('select count(*)::int as n from piece_lines where item_id = any($1)', [gone]);
    if (n) return { status: 409, body: { code: 'itemHasPieces' } };
    for (const table of ['item_rates', 'item_prices']) await db.query(`delete from ${table} where item_id = any($1)`, [gone]);
    await db.query('delete from job_items where id = any($1)', [gone]);
  }
  await db.query('update job_orders set company = $2, gstin = $3, received_on = $4, received_at = $5, received_by = $6, deadline = $7 where bill_no = $1',
    [billNo, job.company, job.gstin || null, job.received, job.receivedTime || null, job.receivedBy, job.deadline]);
  for (const [n, i] of job.items.entries()) {
    await db.query(`insert into job_items (id, bill_no, line_no, name, towel_type, dimensions, colours, quantity, sides, design) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      on conflict (id) do update set line_no = $3, name = $4, towel_type = $5, dimensions = $6, colours = $7, quantity = $8, sides = $9, design = $10`,
    [i.id, billNo, n + 1, i.name, i.towelType, i.dimensions, i.colours, i.quantity, i.sides, i.design || null]);
    const was = old.items.find((x) => x.id === i.id);
    for (const s of STITCHES) {
      if (was?.rates[s] !== i.rates[s]) await db.query('insert into item_rates (item_id, stitch, rate_paise, set_at, set_by) values ($1,$2,$3,$4,$5)', [i.id, s, i.rates[s], at, by]);
      const price = i.customerPrices?.[s] ?? null;
      if ((was?.customerPrices?.[s] ?? null) !== price) await db.query('insert into item_prices (item_id, stitch, price_paise, set_at, set_by) values ($1,$2,$3,$4,$5)', [i.id, s, price, at, by]);
    }
  }
  await audit(db, { ...who(session), action: 'editJob', entity: 'jobOrder', entityId: billNo, before: old, after: job });
  return { status: 200, body: { billNo } };
}

export async function saveOrderEvent(db, session, billNo, event, now, reason = '') {
  const store = await loadStore(db);
  if (!store.jobOrders.some((j) => j.billNo === billNo)) return { status: 404, body: { code: 'notFound' } };
  try {
    ACTIONS[event](store, billNo, now, session.person.id, reason); // the app's rule decides whether this is allowed now
  } catch {
    return { status: 409, body: { code: 'notAllowed' } };
  }
  await db.query('insert into order_events (bill_no, event, at, by, reason) values ($1,$2,$3,$4,$5)', [billNo, event, new Date(now), session.person.id, reason || null]);
  await audit(db, { ...who(session), action: event, entity: 'jobOrder', entityId: billNo });
  return { status: 200, body: { billNo, event } };
}

export async function saveAssignment(db, session, { tailorId, billNo }, now) {
  const { rows: [t] } = await db.query("select id from people where id = $1 and role = 'tailor' and active", [tailorId]);
  if (!t) return { status: 400, body: { code: 'unknownTailor' } };
  const store = await loadStore(db);
  if (!store.activeBills.includes(billNo)) return { status: 409, body: { code: 'orderNotActive' } };
  const [a] = assignOrder({}, tailorId, billNo, now, session.person.id).assignments;
  await db.query('insert into assignments (tailor_id, bill_no, at, by) values ($1,$2,$3,$4)', [a.tailorId, a.billNo, new Date(a.at), a.by]);
  await audit(db, { ...who(session), action: 'assignOrder', entity: 'person', entityId: tailorId, after: { billNo } });
  return { status: 201, body: { tailorId, billNo } };
}
