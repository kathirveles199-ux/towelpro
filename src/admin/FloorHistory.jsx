import { useMemo, useState } from 'react';
import Floor from '../supervisor/Floor.jsx';
import TailorSheet from '../supervisor/TailorSheet.jsx';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { USES_SERVER } from '../shared/api.js';
import { tailorTotals } from '../supervisor/floor.js';
import { floorOnDay } from './rules.js';
import { periodRange, periodText, isCustom } from '../shared/period.js';

// A-02: the supervisor's Production Floor for today, one earlier day (read-only), or a date range as totals
// per tailor (owner's request, 23 Dec 2026). jobsOn(daysAgo): the orders active that day.
export default function FloorHistory({ ctx, floor, now, actions, jobs, jobsOn, admin }) {
  const { tr, lang } = ctx;
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const [period, setPeriod] = useState('today');
  const [openId, setOpenId] = useState(null); // a tailor on an earlier day
  const range = periodRange(now, period);
  const single = range.days.length === 1;
  const back = range.startAgo;
  const onDay = (day, ago) => (ago === 0 ? floor : floorOnDay(day, jobsOn(ago), now));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (single ? onDay(range.from, back) : []), [single, range.from, floor]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const totals = useMemo(() => (single ? [] : rangeTotals(range.days.map((d, i) => onDay(d, range.endAgo + i)))), [single, range.from, range.last, floor]);
  const label = back === 0 ? tr('today') : new Date(range.from).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });
  const bills = single ? jobsOn(back).map((j) => j.billNo).join(', ') || '—' : null;

  const head = (
    <div className="ad-day">
      {/* Factory build: earlier days are not read from the server yet, so only today is offered. */}
      {!USES_SERVER && <PeriodPicker ctx={ctx} value={period} onChange={(p) => { setPeriod(p); setOpenId(null); }} options={['today', 'd7', 'd30']} now={now} />}
      <p className="ad-day-sum">{single
        ? <><b>{label}</b> · {tr('bill')} {bills}{back > 0 && <> · {tr('historyNote')}</>}</>
        : <b>{isCustom(period) ? periodText(tr, lang, period) : tr(`p_${period}`)}</b>}</p>
    </div>
  );

  if (!single) return <FloorRange ctx={ctx} rows={totals} head={head} />;

  const open = shown.find((x) => x.id === openId);
  const dayActions = back === 0 ? actions : { ...actions, open: (id) => setOpenId(id) };
  // key: reset the hour filter when the day changes.
  return (
    <>
      <Floor key={range.from} ctx={ctx} floor={shown} now={now} day={back > 0 ? range.from : null} actions={dayActions} readOnly={back > 0} head={head} />
      {back > 0 && open && (
        <TailorSheet ctx={ctx} tailor={open} approveMode={false} readOnly jobs={admin.jobs} onApprove={() => {}} onClose={() => setOpenId(null)}
          moves={[]} nameOf={(id) => shown.find((x) => x.id === id)?.name ?? id} onChangeMachine={null} />
      )}
    </>
  );
}

// Each tailor's pieces added up over several days.
export function rangeTotals(floors) {
  const by = new Map();
  for (const f of floors) {
    for (const x of f) {
      const r = by.get(x.id) ?? { id: x.id, name: x.name, days: 0, submitted: 0, returned: 0, approved: 0, pending: 0 };
      const t = tailorTotals(x);
      if (x.present) r.days += 1;
      for (const k of ['submitted', 'returned', 'approved', 'pending']) r[k] += t[k];
      by.set(x.id, r);
    }
  }
  return [...by.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function FloorRange({ ctx, rows, head }) {
  const { tr, lang } = ctx;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  return (
    <>
      <section className="tp-section sv-floor-head">
        {head}
        <dl className="sv-sum">
          <div><dt>{tr('submitted')}</dt><dd>{fmt(sum('submitted'))}</dd></div>
          <div className="ok"><dt>{tr('approved')}</dt><dd>{fmt(sum('approved'))}</dd></div>
          <div className="bad"><dt>{tr('rework')}</dt><dd>{fmt(sum('returned'))}</dd></div>
        </dl>
      </section>
      <section className="tp-section">
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead><tr>
              <th scope="col">{tr('name')}</th><th scope="col" className="num">{tr('rn_days')}</th><th scope="col" className="num">{tr('submitted')}</th>
              <th scope="col" className="num">{tr('rework')}</th><th scope="col" className="num">{tr('approved')}</th><th scope="col" className="num">{tr('rn_notApproved')}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}><th scope="row"><b>{r.name}</b><small>{r.id}</small></th>
                  <td className="num">{r.days}</td><td className="num">{fmt(r.submitted)}</td><td className="num">{fmt(r.returned)}</td>
                  <td className="num">{fmt(r.approved)}</td><td className="num">{fmt(r.pending)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
