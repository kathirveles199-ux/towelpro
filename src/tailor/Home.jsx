import { useState } from 'react';
import { Play, Pause, Wrench, Flag, ClipboardPen, Scissors, Cylinder, Droplet, Check, Moon, ArrowLeftRight, X } from 'lucide-react';
import {
  todaysTotals, earningsPaise, shiftHours, formatClock, formatRate, formatRupees, formatDuration,
  dueSlots, runningSlot, slotLabel, formatTime, stitchLabel,
} from './rules.js';
import SlotTimeline from './SlotTimeline.jsx';

export default function Home({ ctx, state, now, dispatch, job, onOpenSheet }) {
  const { tr } = ctx;
  const { shift, alerts } = state;

  if (!shift) {
    return (
      <section className="tp-start">
        <p>{tr('startHint')}</p>
        <button className="tp-primary tp-big" onClick={() => dispatch({ type: 'START_SHIFT' })}>
          <Play size={26} aria-hidden="true" /> {tr('start')}
        </button>
        <Rates ctx={ctx} job={job} />
      </section>
    );
  }

  const totals = todaysTotals(shift.slots);
  if (shift.endedAt) return <ShiftSummary ctx={ctx} shift={shift} totals={totals} now={now} dispatch={dispatch} />;

  const due = dueSlots(shift);
  const slot = runningSlot(shift);

  return (
    <>
      {state.machineNotice && (
        <div className="tp-notice" role="status">
          <ArrowLeftRight size={22} aria-hidden="true" />
          <p>{tr('machineChanged', { m: state.machineNotice.to })}</p>
          <button className="tp-ghost tp-icon tp-dark" onClick={() => dispatch({ type: 'DISMISS_MACHINE_NOTICE' })} aria-label={tr('close')}><X size={20} aria-hidden="true" /></button>
        </div>
      )}
      {due.length > 0 && (
        <section className="tp-hour is-due" aria-live="polite">
          <div className="tp-hour-head">
            <span>{slotLabel(due[0])}</span>
            <span className="tp-state">{due[0].partial ? tr('partialHour') : due[0].overtime ? tr('overtime') : tr('due')}</span>
          </div>
          <div className="tp-due">
            <p>{tr('slotDone', { t: slotLabel(due[0]) })}</p>
            {due.length > 1 && <p className="tp-due-more">{tr('moreDue', { n: due.length - 1 })}</p>}
            <button className="tp-primary tp-big tp-on-dark" onClick={onOpenSheet}>
              <ClipboardPen size={24} aria-hidden="true" /> {tr('enterPieces')}
            </button>
          </div>
        </section>
      )}

      {slot && <RunningSlot ctx={ctx} slot={slot} shift={shift} alerts={alerts} now={now} dispatch={dispatch} />}

      {!slot && shift.afterHours && !shift.ending && (
        <section className="tp-hour is-after">
          <div className="tp-hour-head"><span><Moon size={18} aria-hidden="true" /> {formatTime(now)}</span></div>
          <p className="tp-after-title">{tr('hoursOver')}</p>
          <p className="tp-after-text">{tr('overtimeAsk')}</p>
          <div className="tp-hour-actions">
            <button className="tp-light tp-solid" onClick={() => dispatch({ type: 'ADD_OVERTIME' })}>{tr('addOvertime')}</button>
            <button className="tp-light" onClick={() => dispatch({ type: 'END_SHIFT' })}><Flag size={20} aria-hidden="true" /> {tr('endShift')}</button>
          </div>
        </section>
      )}

      <SlotTimeline ctx={ctx} shift={shift} now={now} job={job} />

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

      {slot && <Maintenance ctx={ctx} alerts={alerts} dispatch={dispatch} />}
      <Rates ctx={ctx} job={job} />

      {slot && (
        <button className="tp-quiet tp-wide" onClick={() => { if (window.confirm(tr('endShiftConfirm'))) dispatch({ type: 'END_SHIFT' }); }}>
          <Flag size={18} aria-hidden="true" /> {tr('endShift')}
        </button>
      )}
    </>
  );
}

function RunningSlot({ ctx, slot, shift, alerts, now, dispatch }) {
  const { tr } = ctx;
  const left = Math.max(0, slot.endsAt - now);
  const progress = Math.min(1, Math.max(0, (now - slot.startsAt) / (slot.endsAt - slot.startsAt)));
  const paused = !!shift.pause;
  const onRepair = shift.pause?.reason === 'repair';
  const openRepair = alerts.some((a) => a.status === 'open' && a.kind === 'repair' && !a.leftMachine);
  const state = paused ? (onRepair ? tr('repair') : tr('onBreak')) : slot.overtime ? tr('overtime') : tr('inProgress');
  return (
    <section className={`tp-hour ${paused ? 'is-paused' : 'is-running'}${slot.overtime ? ' is-ot' : ''}`} aria-live="polite">
      <div className="tp-hour-head">
        <span>{slotLabel(slot)}</span>
        <span className="tp-state">{state}</span>
      </div>
      <div className="tp-clock"><b>{formatClock(left)}</b><small>{tr('timeLeftSlot', { t: formatTime(slot.endsAt) })}</small></div>
      <div className="tp-bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      {onRepair && <p className="tp-banner" role="status">{tr('repairWaiting')}</p>}
      {paused && !onRepair && <p className="tp-banner" role="status">{tr('pausedNote')}</p>}
      <div className="tp-hour-actions">
        {paused && !onRepair && (
          <button className="tp-light" onClick={() => dispatch({ type: 'RESUME' })}><Play size={20} aria-hidden="true" /> {tr('resume')}</button>
        )}
        {!paused && (
          <button className="tp-light" onClick={() => dispatch({ type: 'PAUSE', reason: 'break' })}><Pause size={20} aria-hidden="true" /> {tr('pause')}</button>
        )}
        <button className="tp-light tp-warn" disabled={openRepair} onClick={() => dispatch({ type: 'RAISE_ALERT', kind: 'repair' })}>
          <Wrench size={20} aria-hidden="true" /> {tr('repair')}
        </button>
      </div>
    </section>
  );
}

function Maintenance({ ctx, alerts, dispatch }) {
  const { tr } = ctx;
  const [thread, setThread] = useState('');
  const [oil, setOil] = useState('');
  const [flash, setFlash] = useState('');
  const needleOpen = alerts.some((a) => a.status === 'open' && a.kind === 'needle');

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
          <button className="tp-outline" disabled={needleOpen}
            onClick={() => { dispatch({ type: 'RAISE_ALERT', kind: 'needle' }); dispatch({ type: 'LOG_MAINT', kind: 'needle', amount: 1 }); }}>
            {needleOpen ? <><Check size={16} aria-hidden="true" /> {tr('alertSent')}</> : tr('sendAlert')}
          </button>
        </div>
        <div className="tp-maint-row">
          <label htmlFor="thread"><Cylinder size={18} aria-hidden="true" /> {tr('threadChange')}</label>
          <div className="tp-inline">
            <input id="thread" inputMode="decimal" value={thread} onChange={(e) => setThread(e.target.value.replace(/[^\d.]/g, ''))} placeholder={tr('kg')} />
            <button className="tp-outline" onClick={() => log('thread', thread, setThread)}>{flash === 'thread' ? tr('logged') : tr('log')}</button>
          </div>
        </div>
        <div className="tp-maint-row">
          <label htmlFor="oil"><Droplet size={18} aria-hidden="true" /> {tr('oilChange')}</label>
          <div className="tp-inline">
            <input id="oil" inputMode="numeric" value={oil} onChange={(e) => setOil(e.target.value.replace(/\D/g, ''))} placeholder={tr('count')} />
            <button className="tp-outline" onClick={() => log('oil', oil, setOil)}>{flash === 'oil' ? tr('logged') : tr('log')}</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Rates({ ctx, job }) {
  const { tr, lang } = ctx;
  return (
    <section className="tp-section">
      <h2>{tr('ratesTitle')}</h2>
      <ul className="tp-rates">
        {job.stitchRates.map((r) => (
          <li key={r.stitch}><span>{stitchLabel(r.stitch, lang)}</span><b>{formatRate(r.ratePaise, lang)}</b></li>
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
        <b>{formatRupees(earningsPaise(shift.slots), lang)}</b>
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
