import { useState } from 'react';
import { Wrench, Scissors, Check, ArrowLeftRight } from 'lucide-react';
import { floorStats, piecesByHour, jobProgress, tailorTotals } from './floor.js';
import { formatTime, rangeLines } from '../tailor/rules.js';
import { shiftList, currentShift } from '../shared/settings.js';
import ShiftChips from './ShiftChips.jsx';
import { columns, floorPlace } from '../shared/floorLayout.js';

// Machines sit in the grid where they stand on the factory floor.
export const placeStyle = (m) => { const p = floorPlace(m); return p ? { gridColumn: p.col, gridRow: p.row } : undefined; };
import { earlierEntered } from '../shared/adminData.js';


// Supervisor dashboard (S-01 to S-03): the floor at a glance, alerts first.
// extra: anything the admin adds above the cards (today's cost).
// people: { present, total } from attendance (everyone, not only tailors); tapping it opens attendance.
// jobs: the active job orders (several at once since 20 Dec 2026), one progress card each.
// A small bar under a figure: each part's true share of `of`. The figure itself says the number, so this is hidden from screen readers.
function Ticks({ of, parts }) {
  return <div className="sv-ticks" aria-hidden="true">{of > 0 && parts.map(([k, v]) => <span key={k} className={k} style={{ width: `${Math.min(100, (v / of) * 100)}%` }} />)}</div>;
}

export default function Dashboard({ ctx, floor, alerts, now, actions, jobs = [], extra = null, people = null }) {
  const { tr, lang } = ctx;
  const stats = floorStats(floor);
  // Pieces by hour for one shift: the running one unless chosen (named shifts, 20 Dec 2026).
  const shifts = shiftList();
  const [sid, setSid] = useState(null);
  const shiftId = sid && shifts.some((x) => x.id === sid) ? sid : currentShift(now).id;
  const hours = piecesByHour(floor, now, shiftId);
  const maxH = Math.max(1, ...hours.map((h) => h.qty));
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');

  return (
    <div className="sv-grid">
      <section className={`tp-section sv-alerts${alerts.length ? ' has' : ''}`}>
        <h2>{tr('alerts')}{alerts.length > 0 && <span className="sv-count">{alerts.length}</span>}</h2>
        {alerts.length === 0 ? <p className="tp-muted"><Check size={16} aria-hidden="true" /> {tr('noAlerts')}</p> : (
          <ul className="sv-alert-list">
            {alerts.map((a) => (
              <li key={a.id} className={`sv-alert is-${a.kind}`}>
                <span className="sv-alert-icon" aria-hidden="true">{a.kind === 'repair' ? <Wrench size={20} /> : <Scissors size={20} />}</span>
                <button className="sv-alert-body" onClick={() => actions.open(a.tailorId)}>
                  <b>{a.machine} · {a.tailorName}</b>
                  <span>{a.kind === 'repair' ? tr('repairAlert') : tr('needleAlert')} · {tr('since', { t: formatTime(a.at) })}</span>
                  {a.moved && <span>{tr('movedNote', { name: a.raisedByName })}</span>}
                </button>
                <div className="sv-alert-actions">
                  {a.kind === 'repair' && (
                    <button className="tp-outline" onClick={() => actions.pickMachine(a.tailorId)}>
                      <ArrowLeftRight size={16} aria-hidden="true" /> {tr('changeMachine')}
                    </button>
                  )}
                  <button className="tp-outline" onClick={() => (a.kind === 'repair' ? actions.askFix(a) : actions.fix(a.id))}>{a.kind === 'repair' ? tr('markFixed') : tr('markDone')}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {extra}
      <section className="sv-kpis" aria-label={tr('dashboard')}>
        <div className="sv-kpi sv-kpi-att"><dt>{tr('present')}</dt><dd>{people ? people.present : stats.present}<small>/{people ? people.total : stats.staff}</small></dd>
          <Ticks of={people ? people.total : stats.staff} parts={[['', people ? people.present : stats.present]]} />
          {actions.openAttendance && <button type="button" className="tp-link sv-kpi-link" onClick={actions.openAttendance}>{tr('attendance')}</button>}</div>
        <div className={`sv-kpi${stats.underRepair ? ' warn' : ''}`}>
          <dt>{tr('machines')}</dt><dd>{stats.machinesRunning}<small>/{stats.machinesTotal}</small></dd>
          <Ticks of={stats.machinesTotal} parts={[['', stats.machinesRunning], ['is-bad', stats.underRepair]]} />
          {stats.underRepair > 0 && <span>{tr('underRepair', { n: stats.underRepair })}</span>}
        </div>
        <div className="sv-kpi"><dt>{tr('submitted')}</dt><dd>{fmt(stats.submitted)}</dd><Ticks of={stats.submitted} parts={[['', stats.approved], ['is-wait', stats.pending], ['is-bad', stats.returned]]} /></div>
        <div className="sv-kpi accent"><dt>{tr('pending')}</dt><dd>{fmt(stats.pending)}</dd><Ticks of={stats.submitted} parts={[['', stats.pending]]} /></div>
        <div className="sv-kpi ok"><dt>{tr('approved')}</dt><dd>{fmt(stats.approved)}</dd><Ticks of={stats.submitted} parts={[['', stats.approved]]} /></div>
        <div className="sv-kpi bad"><dt>{tr('returned')}</dt><dd>{fmt(stats.returned)}</dd><Ticks of={stats.submitted} parts={[['is-bad', stats.returned]]} /></div>
      </section>

      <section className="tp-section sv-map">
        <h2>{tr('floorMap')}</h2>
        <div className="sv-colheads" aria-hidden="true" style={{ '--cols': columns().length }}>{columns().map((_, i) => <span key={i}>{tr('column', { n: i + 1 })}</span>)}</div>
        <ol className="sv-machines sv-floor" style={{ '--cols': columns().length }}>
          {/* A machine with no tailor assigned (Settings) still shows on the map. */}
          {columns().flat().filter((m) => !floor.some((x) => x.machine === m)).map((m) => (
            <li key={m} style={placeStyle(m)}><span className="sv-mc is-empty" aria-label={`${m}: ${tr('noTailor')}`}><b>{m.replace('M', '')}</b><small>{tr('noTailor')}</small></span></li>
          ))}
          {/* A tailor without a machine yet (Settings → Floor) has no place on the map. */}
          {floor.filter((x) => x.machine).sort((a, b) => a.machine.localeCompare(b.machine)).map((x) => {
            const tot = tailorTotals(x);
            return (
              <li key={x.id} style={placeStyle(x.machine)}>
                <button className={`sv-mc is-${x.status}`} onClick={() => actions.open(x.id)}
                  aria-label={`${x.machine} ${x.name}: ${tr(`status_${x.status}`)}${tot.pending ? `, ${tr('pending')} ${tot.pending}` : ''}`}>
                  <b>{x.machine.replace('M', '')}</b>
                  {x.status === 'repair' && <Wrench size={14} aria-hidden="true" />}<small>{x.name}</small>
                  {x.live && <i className="sv-live-dot" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ol>
        <ul className="sv-legend">
          {['working', 'break', 'repair', 'due', 'notStarted'].map((s) => <li key={s} className={`is-${s}`}>{tr(`status_${s}`)}</li>)}
        </ul>
      </section>

      <section className="tp-section sv-hours">
        <h2>{tr('piecesByHour')}</h2>
        <ShiftChips ctx={ctx} shifts={shifts} value={shiftId} onChange={setSid} now={now} />
        <ol className="sv-bars" style={{ '--n': hours.length }}>
          {hours.map((h) => (
            <li key={h.at} className={[now >= h.at && now < h.at + 3600000 ? 'is-now' : h.qty === 0 ? 'is-empty' : '', h.ot ? 'is-ot' : ''].join(' ')} title={h.ot ? tr('overtime') : undefined}>
              <span className="sv-bar-val">{h.qty || ''}</span>
              <span className="sv-bar" style={{ height: `${(h.qty / maxH) * 100}%` }} />
              <small>{rangeLines(h.hour)[0]}<span>{rangeLines(h.hour)[1]}</span></small>
            </li>
          ))}
        </ol>
      </section>

      <section className="tp-section sv-job">
        <h2>{tr('activeOrders')}{jobs.length > 1 && <span className="sv-count sv-count-plain">{jobs.length}</span>}</h2>
        {jobs.length === 0 ? <p className="tp-muted">{tr('noActiveOrders')}</p> : (
          <ul className="sv-job-list">
            {jobs.map((J) => {
              const job = jobProgress(floor, Object.values(earlierEntered(J)).reduce((a, b) => a + b, 0), J);
              const pct = job.ordered ? Math.round((job.done / job.ordered) * 100) : 0;
              return (
                <li key={J.billNo}>
                  <p className="sv-job-head">
                    <b>{tr('bill')} {J.billNo}</b> · {J.company} · {tr('deadline', { d: new Date(J.deadline).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' }) })}
                    <span className="sv-job-tailors">{tr('tailorsOn', { n: job.tailors })}</span>
                  </p>
                  <div className="sv-progress" role="progressbar" aria-label={`${tr('bill')} ${J.billNo}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <span style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <dl className="sv-job-nums">
                    <div><dt>{tr('ordered')}</dt><dd>{fmt(job.ordered)}</dd></div>
                    <div><dt>{tr('stitchedSoFar')}</dt><dd>{fmt(job.done)}</dd></div>
                    <div><dt>{tr('balance')}</dt><dd>{fmt(job.balance)}</dd></div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
