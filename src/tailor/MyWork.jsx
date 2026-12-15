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
        <ul className="tp-days">
          {SAMPLE_HISTORY.map((d) => (
            <li key={d.date}>
              <div className="tp-day-head">
                <span><b>{dateFmt(d.date)}</b><small>{tr('workingHours')}: {formatDuration(d.workingMs, lang)}</small></span>
                <b className="tp-day-money">{formatRupees(d.earningsPaise, lang)}</b>
              </div>
              <dl className="tp-day-counts">
                <div><dt>{tr('stitched')}</dt><dd>{d.stitched}</dd></div>
                <div className="ok"><dt>{tr('approved')}</dt><dd>{d.approved}</dd></div>
                <div className="bad"><dt>{tr('returned')}</dt><dd>{d.returned}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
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
