import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { tailorTotals } from './floor.js';
import { shiftList, shiftAt, shiftOnDay, currentShift } from '../shared/settings.js';
import { hourRange, HOUR_MS } from '../tailor/rules.js';
import ShiftChips from './ShiftChips.jsx';

// Production floor (S-04 to S-07): every machine with its pieces, and batch approval.
export default function Floor({ ctx, floor, now, actions, readOnly = false, head = null, day = null }) {
  const { tr, lang } = ctx;
  const [hour, setHour] = useState(null); // start time of the chosen clock hour, or null for all hours
  const [bill, setBill] = useState(''); // '' = all orders (several can be active since 20 Dec 2026)
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  // Named shifts (20 Dec 2026): the floor shows one shift at a time, the running one unless chosen.
  const shifts = shiftList();
  const [sid, setSid] = useState(null);
  // `day` (owner's earlier days): the shift that started on that date, every hour selectable.
  const shiftId = sid && shifts.some((x) => x.id === sid) ? sid : day != null ? shifts[0].id : currentShift(now).id;
  const occ = day != null ? shiftOnDay(day, shiftId) : shiftAt(now, shiftId);
  const hours = [];
  for (let at = occ.start; at < occ.end; at += HOUR_MS) hours.push({ h: new Date(at).getHours(), at });
  // Overtime after the shift (client's decision 21 Dec 2026: any time after 6 pm is overtime, no night shift):
  // one chip per clock hour someone worked, until the next morning.
  const otHours = [...new Set(floor.flatMap((x) => x.slots.filter((sl) => sl.overtime && sl.endsAt > occ.end)
    .map((sl) => occ.end + Math.floor((sl.endsAt - 1 - occ.end) / HOUR_MS) * HOUR_MS)))].sort((a, b) => a - b);
  const onShift = (x) => shifts.length < 2 || (x.shiftId ?? 'D') === shiftId;

  // Orders on the floor today: those tailors are on now, and any they entered pieces for.
  const bills = [...new Set(floor.flatMap((x) => [x.billNo, ...x.slots.flatMap((sl) => sl.lines.map((l) => l.billNo))]).filter(Boolean))].sort();
  const showBill = bill && bills.includes(bill) ? bill : '';
  // With an order chosen: tailors on it or with pieces for it, counting only that order's pieces.
  const onlyBill = (x) => (showBill ? { ...x, slots: x.slots.map((sl) => ({ ...sl, lines: sl.lines.filter((l) => (l.billNo ?? x.billNo) === showBill) })) } : x);
  const rows = floor.filter(onShift).map((x0) => { const x = onlyBill(x0); return { x: x0, tot: tailorTotals(x, hour == null ? null : { at: hour }), all: tailorTotals(x) }; })
    .filter(({ x, all }) => !showBill || x.billNo === showBill || all.submitted > 0);
  const sum = rows.reduce((a, r) => ({
    submitted: a.submitted + r.tot.submitted, approved: a.approved + r.tot.approved, returned: a.returned + r.tot.returned,
  }), { submitted: 0, approved: 0, returned: 0 });

  return (
    <>
      <section className="tp-section sv-floor-head">
        {head}
        <ShiftChips ctx={ctx} shifts={shifts} value={shiftId} onChange={(v) => { setSid(v); setHour(null); }} now={now} />
        <div className="sv-chips" role="group" aria-label={tr('piecesByHour')}>
          <button className={hour == null ? 'on' : ''} aria-pressed={hour == null} onClick={() => setHour(null)}>{tr('allDay')}</button>
          {hours.map(({ h, at }) => (
            <button key={at} className={hour === at ? 'on' : ''} aria-pressed={hour === at} disabled={day == null && at > now}
              onClick={() => setHour(at)}>{hourRange(h)}</button>
          ))}
        </div>
        {otHours.length > 0 && (
          <div className="sv-chips sv-ot-chips" role="group" aria-label={tr('overtimeHours')}>
            <span className="sv-chips-label">{tr('overtimeHours')}</span>
            {otHours.map((at) => (
              <button key={at} className={hour === at ? 'on' : ''} aria-pressed={hour === at} onClick={() => setHour(at)}>{hourRange(new Date(at).getHours())}</button>
            ))}
          </div>
        )}
        {bills.length > 1 && (
          <div className="sv-chips sv-bill-chips" role="group" aria-label={tr('order')}>
            <button className={!showBill ? 'on' : ''} aria-pressed={!showBill} onClick={() => setBill('')}>{tr('allOrders')}</button>
            {bills.map((b) => <button key={b} className={showBill === b ? 'on' : ''} aria-pressed={showBill === b} onClick={() => setBill(b)}>{tr('bill')} {b}</button>)}
          </div>
        )}
        <dl className="sv-sum">
          <div><dt>{tr('submitted')}</dt><dd>{fmt(sum.submitted)}</dd></div>
          <div className="ok"><dt>{tr('approved')}</dt><dd>{fmt(sum.approved)}</dd></div>
          <div className="bad"><dt>{tr('rework')}</dt><dd>{fmt(sum.returned)}</dd></div>
        </dl>
      </section>

      <ul className="sv-cards">
        {rows.map(({ x, tot, all }) => (
          <li key={x.id} className={`sv-card is-${x.status}`}>
            <button className="sv-card-top" onClick={() => actions.open(x.id)} aria-label={`${x.machine} ${x.name}: ${tr('viewDay')}`}>
              <span className="sv-mno">{x.machine}</span>
              <span className="sv-name">{x.name}{x.live && <i className="sv-live">{tr('live')}</i>}</span>
              <span className={`sv-status is-${x.status}`}>{tr(`status_${x.status}`)}</span>
            </button>
            {bills.length > 1 && x.billNo && <p className="sv-card-bill">{tr('bill')} {x.billNo}</p>}
            <dl className="sv-card-nums">
              <div><dt>{tr('submitted')}</dt><dd>{tot.submitted}</dd></div>
              <div className="bad"><dt>{tr('rework')}</dt><dd>{tot.returned}</dd></div>
              <div className="ok"><dt>{tr('approved')}</dt><dd>{tot.approved}</dd></div>
            </dl>
            {all.pending > 0 && readOnly ? (
              <p className="sv-done sv-waiting">{tr('awaitingSupervisor', { n: all.pending })}</p>
            ) : all.pending > 0 ? (
              <button className="tp-primary sv-approve" onClick={() => actions.open(x.id, true)}>
                <ClipboardCheck size={18} aria-hidden="true" /> {tr('countApprove', { n: all.pending })}
              </button>
            ) : (
              <p className="sv-done">{x.present ? tr('allApproved') : tr('status_notStarted')}</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
