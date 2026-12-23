import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CircleCheck, RotateCcw, Hourglass, ChevronRight, ClipboardPen } from 'lucide-react';
import { todaysTotals, earningsPaise, shiftHours, formatRupees, formatDuration, slotLabel, canCorrect } from './rules.js';
import { tailorDays, lastMonthSummary } from '../supervisor/stage2.js';
import { dayKey } from '../supervisor/floor.js';
import RateTable from '../shared/RateTable.jsx';
import { USES_SERVER, api } from '../shared/api.js';
import { HourPopup } from './SlotTimeline.jsx';

// "My work": what needs the tailor's attention first, then the job order, today's hours with
// their approval status, and earlier days. No admin figures.
// job = this tailor's assigned order (or null); active = all active orders; jobs = all orders.
export default function MyWork({ ctx, state, now, job, active = [], jobs = [], onOpenSheet, unlocked, onCorrect }) {
  const { tr, lang } = ctx;
  const { shift } = state;
  const [open, setOpen] = useState(null);
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const fmt = (n) => n.toLocaleString(loc);
  const dateFmt = (d, opts) => new Date(d).toLocaleDateString(loc, opts ?? { weekday: 'short', day: 'numeric', month: 'short' });

  const slots = shift?.slots ?? [];
  const due = slots.filter((s) => s.status === 'due');
  const lines = slots.flatMap((s) => s.lines);
  const returned = lines.reduce((a, l) => a + (l.returned ?? 0), 0);
  const waiting = lines.filter((l) => l.approved == null).reduce((a, l) => a + l.qty, 0);
  const attention = due.length > 0 || returned > 0;
  const openSlot = slots.find((x) => x.id === open);

  return (
    <>
      <section className={`tm-panel${attention ? ' has-issue' : ''}`} aria-labelledby="mw-att">
        <h2 id="mw-att" className="tm-h">{tr('needsAttention')}</h2>
        <ul className="tm-issues">
          {due.length > 0 && (
            <li className="is-missed">
              <AlertTriangle size={20} aria-hidden="true" />
              <span><b>{tr('hoursToEnter', { n: due.length })}</b><small>{due.map(slotLabel).join(' · ')}</small></span>
              <button className="tm-small-btn tm-solid" onClick={onOpenSheet}><ClipboardPen size={16} aria-hidden="true" /> {tr('enterPieces')}</button>
            </li>
          )}
          {returned > 0 && (
            <li className="is-repair">
              <RotateCcw size={20} aria-hidden="true" />
              <span><b>{tr('returnedLines', { n: fmt(returned) })}</b><small>{tr('returnedNote')}</small></span>
            </li>
          )}
          {waiting > 0 && (
            <li className="is-wait">
              <Hourglass size={20} aria-hidden="true" />
              <span><b>{tr('waitingApproval', { n: fmt(waiting) })}</b></span>
            </li>
          )}
          {!attention && waiting === 0 && (
            <li className="is-ok"><CircleCheck size={20} aria-hidden="true" /><span>{shift ? tr('allClear') : tr('notStarted')}</span></li>
          )}
        </ul>
      </section>

      <section className="tm-panel" aria-labelledby="mw-job">
        <h2 id="mw-job" className="tm-h">{tr('jobOrder')}</h2>
        {!job ? <p className="tm-note">{tr('noOrderYet')}</p> : <>
          <p className="tm-job"><b>{tr('bill')} {job.billNo}</b> · {job.company} · {tr('dueBy', { d: dateFmt(job.deadline, { day: 'numeric', month: 'short' }) })}</p>
          <ul className="tm-job-items">
            {job.items.map((it) => <li key={it.id}><b>{it.towelType}</b> {it.dimensions}<small>{it.colours.join(', ')}</small></li>)}
          </ul>
          <RateTable ctx={ctx} job={job} caption={tr('ratesTitle')} />
        </>}
        {active.filter((j) => j.billNo !== job?.billNo).length > 0 && (
          <p className="tm-note tm-also">{tr('otherOrders')}: {active.filter((j) => j.billNo !== job?.billNo).map((j) => `${tr('bill')} ${j.billNo} · ${j.company}`).join('; ')}</p>
        )}
      </section>

      <section className="tm-panel" aria-labelledby="mw-today">
        <h2 id="mw-today" className="tm-h">{tr('today')}</h2>
        {!shift ? <p className="tm-note">{tr('notStarted')}</p> : (
          <>
            <TodayStrip ctx={ctx} shift={shift} now={now} />
            <ul className="tm-hourlist">
              {slots.map((sl) => {
                const pcs = sl.lines.reduce((s, l) => s + l.qty, 0);
                const ret = sl.lines.reduce((s, l) => s + (l.returned ?? 0), 0);
                const allApproved = sl.lines.length > 0 && sl.lines.every((l) => l.approved != null);
                let chip = null;
                if (sl.status === 'due') chip = <em className="tm-tag is-missed">{tr('st_missed')}</em>;
                else if (sl.status === 'running') chip = <em className="tm-tag is-current">{tr('inProgress')}</em>;
                else if (ret > 0) chip = <em className="tm-tag is-bad">{tr('s_partReturned', { n: ret })}</em>;
                else if (allApproved) chip = <em className="tm-tag is-ok">{tr('s_approved')}</em>;
                else if (sl.lines.length) chip = <em className="tm-tag is-wait">{tr('s_waiting')}</em>;
                return (
                  <li key={sl.id}>
                    <button onClick={() => setOpen(sl.id)} aria-haspopup="dialog">
                      <span className="tm-hl-time">{slotLabel(sl)}{sl.overtime ? <small>{tr('overtime')}</small> : null}</span>
                      {chip}
                      <b>{sl.status === 'submitted' ? tr('piecesN', { n: fmt(pcs) }) : ''}</b>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {openSlot && <HourPopup ctx={ctx} title={slotLabel(openSlot)} slot={openSlot} jobs={jobs} onClose={() => setOpen(null)}
              onCorrect={canCorrect(openSlot, state.shift, now, unlocked) ? () => { setOpen(null); onCorrect(openSlot.id); } : null} />}
          </>
        )}
      </section>

      {USES_SERVER ? <ServerHistory ctx={ctx} dateFmt={dateFmt} fmt={fmt} /> : <>
        <LastMonth ctx={ctx} tailorId={state.tailorId} now={now} fmt={fmt} />
        <LastDays ctx={ctx} tailorId={state.tailorId} now={now} dateFmt={dateFmt} fmt={fmt} />
      </>}
    </>
  );
}

function TodayStrip({ ctx, shift, now }) {
  const { tr, lang } = ctx;
  const totals = todaysTotals(shift.slots);
  const { totalMs, workingMs } = shiftHours(shift, now);
  return (
    <dl className="tm-hours">
      <div><dt>{tr('net')}</dt><dd>{totals.net.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}</dd></div>
      <div><dt>{tr('workingHours')}</dt><dd>{formatDuration(workingMs, lang)}</dd></div>
      <div><dt>{tr('totalHours')}</dt><dd>{formatDuration(totalMs, lang)}</dd></div>
      {shift.endedAt && <div><dt>{tr('earnings')}</dt><dd>{formatRupees(earningsPaise(shift.slots), lang)}</dd></div>}
    </dl>
  );
}

// Factory build: the tailor's own earlier days, from the server.
function ServerHistory({ ctx, dateFmt, fmt }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    api('GET', '/api/my/history').then((r) => { if (on) { if (r.ok) setData(r.data); else setFailed(true); } });
    return () => { on = false; };
  }, []);
  if (failed) return <p className="tm-note">{ctx.tr('offlineNotSaved')}</p>;
  if (!data) return <p className="tm-note">{ctx.tr('connecting')}</p>;
  return (
    <>
      <LastMonth ctx={ctx} summary={data.lastMonth} fmt={fmt} />
      <LastDays ctx={ctx} recorded={data.days} dateFmt={dateFmt} fmt={fmt} />
    </>
  );
}

// The tailor's last 7 days before today: a total, then each day (a day not worked is shown as such).
// Same figures as the supervisor's Team tab.
function LastDays({ ctx, tailorId, now, recorded, dateFmt, fmt }) {
  const { tr, lang } = ctx;
  const today = recorded ? '' : dayKey(now);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute once a day, not every second
  const days = useMemo(() => recorded ?? tailorDays(tailorId, now, 7), [tailorId, today, recorded]);
  const worked = days.filter((d) => d.present);
  const sum = (k) => worked.reduce((a, d) => a + d[k], 0);
  return (
    <section className="tm-panel" aria-labelledby="mw-days">
      <h2 id="mw-days" className="tm-h">{tr('last7Days')}</h2>
      {worked.length === 0 ? <p className="tm-note">{tr('noEarlierWork')}</p> : (
        <dl className="tm-hours tm-week">
          <div><dt>{tr('daysWorked')}</dt><dd>{worked.length}</dd></div>
          <div><dt>{tr('approved')}</dt><dd>{fmt(sum('approved'))}</dd></div>
          <div><dt>{tr('returned')}</dt><dd>{fmt(sum('returned'))}</dd></div>
          <div><dt>{tr('earnings')}</dt><dd>{formatRupees(sum('earningsPaise'), lang)}</dd></div>
        </dl>
      )}
      <ul className="tm-days">
        {days.map((d) => (d.present ? (
          <li key={d.date}>
            <div className="tm-day-head">
              <span><b>{dateFmt(d.date)}</b><small>{tr('workingHours')}: {formatDuration(d.workingMs, lang)} {d.bills.length > 0 && <> · {tr('bill')} {d.bills.join(', ')}</>}</small></span>
              <b className="tm-day-money">{formatRupees(d.earningsPaise, lang)}</b>
            </div>
            <dl className="tm-day-counts">
              <div><dt>{tr('stitched')}</dt><dd>{fmt(d.submitted)}</dd></div>
              <div className="ok"><dt>{tr('approved')}</dt><dd>{fmt(d.approved)}</dd></div>
              <div className="bad"><dt>{tr('returned')}</dt><dd>{fmt(d.returned)}</dd></div>
            </dl>
          </li>
        ) : (
          <li key={d.date} className="is-off">
            <div className="tm-day-head"><span><b>{dateFmt(d.date)}</b></span><small>{tr('notWorked')}</small></div>
          </li>
        )))}
      </ul>
      {!USES_SERVER && <p className="tm-note">{tr('sampleData')}</p>}
    </section>
  );
}

// Last completed month's earnings (client's request 19 Dec 2026), above the last 7 days.
function LastMonth({ ctx, tailorId, now, summary, fmt }) {
  const { tr, lang } = ctx;
  const month = summary ? -1 : new Date(now).getMonth();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute when the month changes, not every second
  const m = useMemo(() => summary ?? lastMonthSummary(tailorId, now), [tailorId, month, summary]);
  const name = new Date(m.monthStart).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'long', year: 'numeric' });
  return (
    <section className="tm-panel tm-month" aria-labelledby="mw-month">
      <h2 id="mw-month" className="tm-h">{tr('monthEarnings', { m: name })}</h2>
      {m.daysWorked === 0 ? <p className="tm-note">{tr('noMonthWork')}</p> : (
        <>
          <p className="tm-month-total">{formatRupees(m.earningsPaise, lang)}</p>
          <dl className="tm-hours tm-week tm-week3">
            <div><dt>{tr('daysWorked')}</dt><dd>{m.daysWorked}</dd></div>
            <div><dt>{tr('approved')}</dt><dd>{fmt(m.approved)}</dd></div>
            <div><dt>{tr('returned')}</dt><dd>{fmt(m.returned)}</dd></div>
          </dl>
          <p className="tm-note">{tr(USES_SERVER ? 'monthNoteReal' : 'monthNote')}</p>
        </>
      )}
    </section>
  );
}
