import { useState } from 'react';
import { todaysTotals, earningsPaise, shiftHours, formatRupees, formatDuration } from './rules.js';
import { SAMPLE_HISTORY } from './sampleData.js';
import { HourDetails } from './HourTimeline.jsx';

// "My work": today's hours (tap to see details) and earlier days.
export default function MyWork({ ctx, state, now, items }) {
  const { tr, lang } = ctx;
  const { shift } = state;
  const [open, setOpen] = useState(null);
  const dateFmt = (d) => new Date(d).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <>
      <section className="tp-section">
        <h2>{tr('today')}</h2>
        {!shift ? <p className="tp-muted">{tr('notStarted')}</p> : (
          <>
            <TodayStrip ctx={ctx} shift={shift} now={now} />
            <ul className="tp-hourlist">
              {shift.hours.map((h) => {
                const pcs = h.lines.reduce((s, l) => s + l.qty, 0);
                return (
                  <li key={h.n}>
                    <button onClick={() => setOpen(open === h.n ? null : h.n)} aria-expanded={open === h.n}>
                      <span>{tr('hour')} {h.n} · {new Date(h.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                      <b>{h.status === 'submitted' ? `${pcs} ${tr('pieces').toLowerCase()}` : tr(h.status === 'due' ? 'due' : h.status === 'paused' ? 'paused' : 'inProgress')}</b>
                    </button>
                    {open === h.n && <HourDetails ctx={ctx} hour={h} items={items} />}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section className="tp-section">
        <h2>{tr('earlierDays')}</h2>
        <p className="tp-muted">{tr('sampleData')}</p>
        <table className="tp-table">
          <thead><tr><th scope="col"></th><th scope="col">{tr('stitched')}</th><th scope="col">{tr('approved')}</th><th scope="col">{tr('returned')}</th><th scope="col">₹</th></tr></thead>
          <tbody>
            {SAMPLE_HISTORY.map((d) => (
              <tr key={d.date}>
                <th scope="row">{dateFmt(d.date)}<small>{formatDuration(d.workingMs, lang)}</small></th>
                <td>{d.stitched}</td><td>{d.approved}</td><td>{d.returned}</td>
                <td>{formatRupees(d.earningsPaise, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function TodayStrip({ ctx, shift, now }) {
  const { tr, lang } = ctx;
  const totals = todaysTotals(shift.hours);
  const { totalMs, workingMs } = shiftHours(shift, now);
  return (
    <dl className="tp-hours">
      <div><dt>{tr('net')}</dt><dd>{totals.net}</dd></div>
      <div><dt>{tr('workingHours')}</dt><dd>{formatDuration(workingMs, lang)}</dd></div>
      <div><dt>{tr('totalHours')}</dt><dd>{formatDuration(totalMs, lang)}</dd></div>
      {shift.endedAt && <div><dt>{tr('earnings')}</dt><dd>{formatRupees(earningsPaise(shift.hours), lang)}</dd></div>}
    </dl>
  );
}
