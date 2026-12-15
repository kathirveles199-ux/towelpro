import { useState } from 'react';
import { Play, Pause, Wrench, Flag, ClipboardPen, Scissors, Cylinder, Droplet, Check } from 'lucide-react';
import { hourElapsed, todaysTotals, earningsPaise, shiftHours, formatClock, formatRate, formatRupees, formatDuration } from './rules.js';
import HourTimeline from './HourTimeline.jsx';

export default function Home({ ctx, state, now, dispatch, items, onOpenSheet }) {
  const { tr } = ctx;
  const { shift, hourMs, alerts } = state;

  if (!shift) {
    return (
      <section className="tp-start">
        <p>{tr('startHint')}</p>
        <button className="tp-primary tp-big" onClick={() => dispatch({ type: 'START_SHIFT', date: new Date().toISOString().slice(0, 10) })}>
          <Play size={26} aria-hidden="true" /> {tr('start')}
        </button>
        <Rates ctx={ctx} items={items} />
      </section>
    );
  }

  const totals = todaysTotals(shift.hours);
  if (shift.endedAt) return <ShiftSummary ctx={ctx} shift={shift} totals={totals} now={now} dispatch={dispatch} />;

  const hour = shift.hours.at(-1);
  const left = Math.max(0, hourMs - hourElapsed(hour, now));
  const progress = Math.min(1, hourElapsed(hour, now) / hourMs);
  const onRepair = shift.pause?.reason === 'repair';
  const openAlert = alerts.find((a) => a.status === 'open' && a.kind === 'repair');

  return (
    <>
      <section className={`tp-hour is-${hour.status}`} aria-live="polite">
        <div className="tp-hour-head">
          <span>{tr('hour')} {hour.n}</span>
          <span className="tp-state">{hour.status === 'due' ? tr('due') : hour.status === 'paused' ? (onRepair ? tr('repair') : tr('onBreak')) : tr('inProgress')}</span>
        </div>

        {hour.status === 'due' ? (
          <div className="tp-due">
            <p>{hour.partial ? tr('partialHour') : tr('hourDue')}</p>
            <button className="tp-primary tp-big tp-on-dark" onClick={onOpenSheet}>
              <ClipboardPen size={24} aria-hidden="true" /> {tr('enterPieces')}
            </button>
          </div>
        ) : (
          <>
            <div className="tp-clock"><b>{formatClock(left)}</b><small>{tr('timeLeft')}</small></div>
            <div className="tp-bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress * 100}%` }} />
            </div>
            {onRepair && <p className="tp-banner" role="status">{tr('repairWaiting')}</p>}
            <div className="tp-hour-actions">
              {hour.status === 'paused' && !onRepair && (
                <button className="tp-light" onClick={() => dispatch({ type: 'RESUME' })}><Play size={20} aria-hidden="true" /> {tr('resume')}</button>
              )}
              {hour.status === 'running' && (
                <button className="tp-light" onClick={() => dispatch({ type: 'PAUSE', reason: 'break' })}><Pause size={20} aria-hidden="true" /> {tr('pause')}</button>
              )}
              <button className="tp-light tp-warn" disabled={!!openAlert} onClick={() => dispatch({ type: 'RAISE_ALERT', kind: 'repair' })}>
                <Wrench size={20} aria-hidden="true" /> {tr('repair')}
              </button>
            </div>
          </>
        )}
      </section>

      <HourTimeline ctx={ctx} hours={shift.hours} now={now} hourMs={hourMs} items={items} />

      <section className="tp-section">
        <h2>{tr('todaysTotal')}</h2>
        <dl className="tp-totals">
          <div><dt>{tr('stitched')}</dt><dd>{totals.stitched}</dd></div>
          <div className="ok"><dt>{tr('approved')}</dt><dd>{totals.approved}</dd></div>
          <div className="bad"><dt>{tr('returned')}</dt><dd>{totals.returned}</dd></div>
          <div className="net"><dt>{tr('net')}</dt><dd>{totals.net}</dd></div>
        </dl>
        {totals.awaiting > 0 && <p className="tp-muted">{tr('awaiting')}: {totals.awaiting}</p>}
      </section>

      <Maintenance ctx={ctx} hour={hour} alerts={alerts} dispatch={dispatch} />
      <Rates ctx={ctx} items={items} />

      <button className="tp-quiet tp-wide" onClick={() => { if (window.confirm(tr('endShiftConfirm'))) dispatch({ type: 'END_SHIFT' }); }}>
        <Flag size={18} aria-hidden="true" /> {tr('endShift')}
      </button>
    </>
  );
}

function Maintenance({ ctx, hour, alerts, dispatch }) {
  const { tr } = ctx;
  const [thread, setThread] = useState('');
  const [oil, setOil] = useState('');
  const [flash, setFlash] = useState('');
  const needleOpen = alerts.some((a) => a.status === 'open' && a.kind === 'needle');
  const disabled = hour.status === 'due';

  function log(kind, value, reset) {
    const n = Number(value);
    if (!value || !(n > 0)) return;
    dispatch({ type: 'LOG_MAINT', kind, amount: n });
    reset('');
    setFlash(kind);
    setTimeout(() => setFlash(''), 1600);
  }

  return (
    <section className="tp-section">
      <h2>{tr('maintenance')}</h2>
      <div className="tp-maint">
        <div className="tp-maint-row">
          <span><Scissors size={18} aria-hidden="true" /> {tr('needleChange')}</span>
          <button className="tp-outline" disabled={needleOpen || disabled}
            onClick={() => { dispatch({ type: 'RAISE_ALERT', kind: 'needle' }); dispatch({ type: 'LOG_MAINT', kind: 'needle', amount: 1 }); }}>
            {needleOpen ? <><Check size={16} aria-hidden="true" /> {tr('alertSent')}</> : tr('sendAlert')}
          </button>
        </div>
        <div className="tp-maint-row">
          <label htmlFor="thread"><Cylinder size={18} aria-hidden="true" /> {tr('threadChange')}</label>
          <div className="tp-inline">
            <input id="thread" inputMode="decimal" value={thread} disabled={disabled} onChange={(e) => setThread(e.target.value.replace(/[^\d.]/g, ''))} placeholder={tr('kg')} />
            <button className="tp-outline" disabled={disabled} onClick={() => log('thread', thread, setThread)}>{flash === 'thread' ? tr('logged') : tr('log')}</button>
          </div>
        </div>
        <div className="tp-maint-row">
          <label htmlFor="oil"><Droplet size={18} aria-hidden="true" /> {tr('oilChange')}</label>
          <div className="tp-inline">
            <input id="oil" inputMode="numeric" value={oil} disabled={disabled} onChange={(e) => setOil(e.target.value.replace(/\D/g, ''))} placeholder={tr('count')} />
            <button className="tp-outline" disabled={disabled} onClick={() => log('oil', oil, setOil)}>{flash === 'oil' ? tr('logged') : tr('log')}</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Rates({ ctx, items }) {
  const { tr, lang } = ctx;
  const seen = new Map();
  items.forEach((i) => { if (!seen.has(i.stitch)) seen.set(i.stitch, i.ratePaise); });
  return (
    <section className="tp-section">
      <h2>{tr('ratesTitle')}</h2>
      <ul className="tp-rates">
        {[...seen].map(([stitch, rate]) => (
          <li key={stitch}><span>{stitch}</span><b>{formatRate(rate, lang)}</b></li>
        ))}
      </ul>
    </section>
  );
}

function ShiftSummary({ ctx, shift, totals, now, dispatch }) {
  const { tr, lang } = ctx;
  const { totalMs, workingMs } = shiftHours(shift, now);
  return (
    <section className="tp-summary">
      <h2>{tr('shiftDone')}</h2>
      <div className="tp-earn">
        <small>{tr('earnings')}</small>
        <b>{formatRupees(earningsPaise(shift.hours), lang)}</b>
        {totals.awaiting > 0 && <p>{tr('awaiting')}: {totals.awaiting}. {tr('earningsNote')}</p>}
      </div>
      <dl className="tp-totals">
        <div><dt>{tr('stitched')}</dt><dd>{totals.stitched}</dd></div>
        <div className="ok"><dt>{tr('approved')}</dt><dd>{totals.approved}</dd></div>
        <div className="bad"><dt>{tr('returned')}</dt><dd>{totals.returned}</dd></div>
        <div className="net"><dt>{tr('net')}</dt><dd>{totals.net}</dd></div>
      </dl>
      <dl className="tp-hours">
        <div><dt>{tr('workingHours')}</dt><dd>{formatDuration(workingMs, lang)}</dd></div>
        <div><dt>{tr('totalHours')}</dt><dd>{formatDuration(totalMs, lang)}</dd></div>
      </dl>
      <button className="tp-quiet tp-wide" onClick={() => dispatch({ type: 'CLOSE_DAY' })}>{tr('closeDay')}</button>
    </section>
  );
}
