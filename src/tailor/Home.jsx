import { useState } from 'react';
import {
  Play, Pause, Wrench, Flag, ClipboardPen, Scissors, Cylinder, CircleDot, Droplet, Check, Moon, ArrowLeftRight, X, AlertTriangle, CircleCheck,
} from 'lucide-react';
import {
  todaysTotals, earningsPaise, shiftHours, formatClock, formatRupees, formatDuration,
  dueSlots, runningSlot, slotLabel, formatTime, maintToday } from './rules.js';
import SlotTimeline from './SlotTimeline.jsx';
import RateTable from '../shared/RateTable.jsx';
import { lastThreadUnit, rememberThreadUnit, oilTopupMl } from '../shared/stock.js';
import { validateAmount } from '../supervisor/stage2.js';
import { liveStore } from '../shared/settings.js';

// Home (tailor mode). Sections, top to bottom:
// 1. Production panel: hours to enter, the running hour with its timer, pause and repair, and today's hour timeline.
// 2. Machine & alerts: open repair or needle requests, machine change, maintenance logging.
// 3. Today's total with the rate per piece.
// job = the order the supervisor put this tailor on (or null); jobs = all orders, to describe entries.
export default function Home({ ctx, state, now, dispatch, job, jobs = [], onOpenSheet, unlocked, onCorrect }) {
  const { tr } = ctx;
  const { shift, alerts } = state;

  if (!shift) {
    return (
      <>
        <section className="tm-panel tm-start">
          <p>{tr('startHint')}</p>
          <button className="tp-primary tm-btn-xl" onClick={() => dispatch({ type: 'START_SHIFT' })}>
            <Play size={26} aria-hidden="true" /> {tr('start')}
          </button>
        </section>
        <section className="tm-panel"><Rates ctx={ctx} job={job} /></section>
      </>
    );
  }

  const totals = todaysTotals(shift.slots);
  if (shift.endedAt) return <ShiftSummary ctx={ctx} shift={shift} totals={totals} now={now} dispatch={dispatch} />;

  const due = dueSlots(shift);
  const slot = runningSlot(shift);
  const afterHours = !slot && shift.afterHours && !shift.ending;

  return (
    <>
      <section className="tm-panel tm-prod" aria-label={tr('production')}>
        {due.length > 0 && (
          <div className="tm-due" aria-live="polite">
            <AlertTriangle size={22} aria-hidden="true" />
            <div className="tm-due-text">
              <b>{tr('missedNow', { t: slotLabel(due[0]) })}</b>
              {due.length > 1 && <small>{tr('moreDue', { n: due.length - 1 })}</small>}
            </div>
            <button className="tm-due-btn" onClick={onOpenSheet}><ClipboardPen size={20} aria-hidden="true" /> {tr('enterPieces')}</button>
          </div>
        )}
        {slot && <RunningSlot ctx={ctx} slot={slot} shift={shift} alerts={alerts} now={now} dispatch={dispatch} />}
        {afterHours && (
          <div className="tm-run is-after">
            <div className="tm-run-head"><span><Moon size={18} aria-hidden="true" /> {formatTime(now)}</span></div>
            <div className="tm-run-body">
              <p className="tm-after-title">{tr('hoursOver')}</p>
              {/* Overtime is possible until 2 hours before this shift starts again (client's decision 20 Dec 2026). */}
              <p className="tm-after-text">{!shift.otEnd || now < shift.otEnd ? tr('overtimeAsk') : tr('overtimeClosed')}</p>
              <div className="tm-actions">
                {(!shift.otEnd || now < shift.otEnd) && <button className="tm-act tm-act-main" onClick={() => dispatch({ type: 'ADD_OVERTIME' })}>{tr('addOvertime')}</button>}
                <button className="tm-act" onClick={() => dispatch({ type: 'END_SHIFT' })}><Flag size={20} aria-hidden="true" /> {tr('endShift')}</button>
              </div>
            </div>
          </div>
        )}
        <SlotTimeline ctx={ctx} shift={shift} now={now} jobs={jobs} unlocked={unlocked} onCorrect={onCorrect} />
      </section>

      <MachineAlerts ctx={ctx} state={state} running={!!slot} dispatch={dispatch} />

      <section className="tm-panel" aria-labelledby="tm-tot">
        <h2 id="tm-tot" className="tm-h">{tr('todaysTotal')}</h2>
        <Totals ctx={ctx} totals={totals} />
        {totals.awaiting > 0 && <p className="tm-note">{tr('waitingApproval', { n: totals.awaiting })}</p>}
        {totals.stitched === 0 && <p className="tm-note">{tr('zeroHint')}</p>}
        <Rates ctx={ctx} job={job} inline />
      </section>

      {slot && (
        <button className="tm-end" onClick={() => { if (window.confirm(tr('endShiftConfirm'))) dispatch({ type: 'END_SHIFT' }); }}>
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
  const mode = onRepair ? 'repair' : paused ? 'paused' : slot.overtime ? 'ot' : 'running';
  const label = onRepair ? tr('repair') : paused ? tr('onBreak') : slot.overtime ? tr('overtime') : tr('inProgress');
  return (
    <div className={`tm-run is-${mode}`} aria-live="polite">
      <div className="tm-run-head">
        <span>{slotLabel(slot)}</span>
        <span className="tm-chip">{label}</span>
      </div>
      <div className="tm-run-body">
        <div className="tm-timer">
          <b>{formatClock(left)}</b>
          <small>{tr('timeLeftSlot', { t: formatTime(slot.endsAt) })}</small>
        </div>
        <div className="tm-bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={tr('hour')}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        {onRepair && <p className="tm-run-note is-repair" role="status">{tr('repairWaiting')}</p>}
        {paused && !onRepair && <p className="tm-run-note" role="status">{tr('pausedNote')}</p>}
        <div className="tm-actions">
          {paused && !onRepair && (
            <button className="tm-act tm-act-main" onClick={() => dispatch({ type: 'RESUME' })}><Play size={22} aria-hidden="true" /> {tr('resume')}</button>
          )}
          {!paused && (
            <button className="tm-act" onClick={() => dispatch({ type: 'PAUSE', reason: 'break' })}><Pause size={22} aria-hidden="true" /> {tr('pause')}</button>
          )}
          <button className="tm-act tm-act-repair" disabled={openRepair} onClick={() => dispatch({ type: 'RAISE_ALERT', kind: 'repair' })}>
            <Wrench size={22} aria-hidden="true" /> {tr('repair')}
          </button>
        </div>
      </div>
    </div>
  );
}

// Section E: active issues first (red/amber), then maintenance logging.
function MachineAlerts({ ctx, state, running, dispatch }) {
  const { tr } = ctx;
  const { alerts } = state;
  const repair = alerts.find((a) => a.status === 'open' && a.kind === 'repair' && !a.leftMachine);
  const needle = alerts.find((a) => a.status === 'open' && a.kind === 'needle');
  const notice = state.machineNotice;
  const issues = (repair ? 1 : 0) + (needle ? 1 : 0) + (notice ? 1 : 0);
  return (
    <section className={`tm-panel${issues ? ' has-issue' : ''}`} aria-labelledby="tm-mach">
      <h2 id="tm-mach" className="tm-h">{tr('machineAlerts')}{issues > 0 && <span className="tm-count">{issues}</span>}</h2>
      <ul className="tm-issues">
        {notice && (
          <li className="is-info" role="status">
            <ArrowLeftRight size={20} aria-hidden="true" />
            <span><b>{tr('machineChanged', { m: notice.to })}</b></span>
            <button className="tm-x" onClick={() => dispatch({ type: 'DISMISS_MACHINE_NOTICE' })} aria-label={tr('close')}><X size={20} aria-hidden="true" /></button>
          </li>
        )}
        {repair && (
          <li className="is-repair">
            <Wrench size={20} aria-hidden="true" />
            <span><b>{tr('repairOpen')}</b><small>{tr('repairOpenSub', { t: formatTime(repair.at) })}</small></span>
          </li>
        )}
        {needle && (
          <li className="is-needle">
            <Scissors size={20} aria-hidden="true" />
            <span><b>{tr('needleOpen')}</b><small>{tr('needleOpenSub', { t: formatTime(needle.at) })}</small></span>
          </li>
        )}
        {!issues && (
          <li className="is-ok"><CircleCheck size={20} aria-hidden="true" /><span>{tr('noIssues')}</span></li>
        )}
      </ul>
      {running && <Maintenance ctx={ctx} needleOpen={!!needle} dispatch={dispatch} shift={state.shift} />}
    </section>
  );
}

// Thread, oil and needle logging, with today's count beside each (client's request, 20 Dec 2026).
function Maintenance({ ctx, needleOpen, dispatch, shift }) {
  const { tr, lang } = ctx;
  // Needle thread: kg or metres, whichever the tailor was told (client, 24 Dec). It starts on the last one
  // used this shift, else the last one picked on this phone.
  const [picked, setPicked] = useState(null);
  const lastUsed = (shift?.slots ?? []).flatMap((s) => s.maint ?? []).filter((m) => m.kind === 'thread').sort((a, b) => a.at - b.at).at(-1)?.unit;
  const unit = picked ?? lastUsed ?? lastThreadUnit();
  const today = maintToday(shift, unit);
  const perUnit = ['kg', 'm'].map((u) => ({ u, ...maintToday(shift, u).thread }));
  const num = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', { maximumFractionDigits: 2 });
  const Today = ({ text }) => <small className="tm-maint-today">{tr('todayCount', { t: text })}</small>;
  const [thread, setThread] = useState('');
  const [bobbin, setBobbin] = useState('');
  // Oil: the admin's usual ml is filled in; the tailor changes it if this top-up took more or less.
  const [typedOil, setTypedOil] = useState(null);
  const oil = typedOil ?? String(oilTopupMl(liveStore()) ?? '');
  const [flash, setFlash] = useState('');
  const [oilBad, setOilBad] = useState(false);
  const used = perUnit.filter((x) => x.times);
  const threadText = (used.length ? used : [{ u: unit, ...today.thread }])
    .map((x) => tr(`${x.u}${x.times === 1 ? 'Once' : 'Times'}`, { [x.u]: num(x.amount), n: num(x.times) })).join(' + ');

  async function log(kind, value, reset) {
    const n = Number(value);
    if (!value || !(n > 0)) return;
    if (kind === 'oil' && validateAmount('oil', value, 'ml')) { setOilBad(true); return; }
    const saved = await dispatch({ type: 'LOG_MAINT', kind, amount: n, ...(kind === 'thread' ? { unit } : kind === 'oil' ? { unit: 'ml' } : {}) });
    if (saved === false) return; // not saved: keep what was typed
    reset('');
    setFlash(kind);
    setTimeout(() => setFlash(''), 1600);
  }

  return (
    <div className="tm-maint">
      <h3 className="tm-sub">{tr('logMaint')}</h3>
      <div className="tm-maint-row">
        <span className="tm-maint-label"><Scissors size={18} aria-hidden="true" /> <span>{tr('needleChange')}<Today text={tr(today.needle.times === 1 ? 'oneChange' : 'nChanges', { n: num(today.needle.times) })} /></span></span>
        <button className="tm-small-btn" disabled={needleOpen}
          onClick={() => { dispatch({ type: 'RAISE_ALERT', kind: 'needle' }); dispatch({ type: 'LOG_MAINT', kind: 'needle', amount: 1 }); }}>
          {needleOpen ? <><Check size={16} aria-hidden="true" /> {tr('alertSent')}</> : tr('sendAlert')}
        </button>
      </div>
      <div className="tm-maint-row">
        <label className="tm-maint-label" htmlFor="thread"><Cylinder size={18} aria-hidden="true" /> <span>{tr('threadChange')}<Today text={threadText} /></span></label>
        <div className="tm-inline">
          <select className="tm-unit" value={unit} aria-label={`${tr('threadChange')}: ${tr('unitLabel')}`} onChange={(e) => { setPicked(e.target.value); rememberThreadUnit(e.target.value); setThread(''); }}>
            <option value="kg">{tr('kg')}</option><option value="m">{tr('metres')}</option>
          </select>
          <input id="thread" inputMode="decimal" value={thread} onChange={(e) => setThread(e.target.value.replace(unit === 'm' ? /\D/g : /[^\d.]/g, ''))} placeholder={tr(unit === 'm' ? 'metres' : 'kg')} />
          <button className="tm-small-btn" onClick={() => log('thread', thread, setThread)}>{flash === 'thread' ? tr('logged') : tr('log')}</button>
        </div>
      </div>
      <div className="tm-maint-row">
        <label className="tm-maint-label" htmlFor="bobbin"><CircleDot size={18} aria-hidden="true" /> <span>{tr('bobbinChange')}<Today text={tr(today.bobbin.times === 1 ? 'kgOnce' : 'kgTimes', { kg: num(today.bobbin.amount), n: num(today.bobbin.times) })} /></span></label>
        <div className="tm-inline">
          <input id="bobbin" inputMode="decimal" value={bobbin} onChange={(e) => setBobbin(e.target.value.replace(/[^\d.]/g, ''))} placeholder={tr('kg')} />
          <button className="tm-small-btn" onClick={() => log('bobbin', bobbin, setBobbin)}>{flash === 'bobbin' ? tr('logged') : tr('log')}</button>
        </div>
      </div>
      <div className="tm-maint-row">
        <label className="tm-maint-label" htmlFor="oil"><Droplet size={18} aria-hidden="true" /> <span>{tr('oilChange')}<Today text={tr(today.oil.times === 1 ? 'mlOnce' : 'mlTimes', { ml: num(today.oil.amount), n: num(today.oil.times) })} /></span></label>
        <div className="tm-inline">
          <input id="oil" inputMode="numeric" value={oil} aria-invalid={oilBad} onChange={(e) => { setTypedOil(e.target.value.replace(/\D/g, '')); setOilBad(false); }} placeholder={tr('ml')} />
          <span className="tm-ml">{tr('ml')}</span>
          <button className="tm-small-btn" onClick={() => log('oil', oil, () => setTypedOil(null))}>{flash === 'oil' ? tr('logged') : tr('log')}</button>
        </div>
        {oilBad && <p className="tp-error" role="alert">{tr('tooMuchOil')}</p>}
      </div>
    </div>
  );
}

// Section D: four figures in one strip, with subtle colour; zero shows in a quieter tone.
export function Totals({ ctx, totals }) {
  const { tr, lang } = ctx;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const cells = [['stitched', totals.stitched, ''], ['approved', totals.approved, 'ok'], ['returned', totals.returned, 'bad'], ['net', totals.net, 'net']];
  return (
    <dl className="tm-totals">
      {cells.map(([k, v, c]) => (
        <div key={k} className={`${c}${v === 0 ? ' is-zero' : ''}`}><dt>{tr(k)}</dt><dd>{fmt(v)}</dd></div>
      ))}
    </dl>
  );
}

function Rates({ ctx, job, inline = false }) {
  const { tr } = ctx;
  if (!job) return <p className="tm-note">{tr('noOrderYet')}</p>;
  return (
    <div className={inline ? 'tm-rates is-inline' : 'tm-rates'}>
      <h3 className={inline ? 'tm-sub' : 'tm-h'}>{tr('ratesTitle')}{ctx.multiOrder && <small className="tm-rates-bill"> · {tr('bill')} {job.billNo}</small>}</h3>
      <RateTable ctx={ctx} job={job} caption={tr('ratesTitle')} />
    </div>
  );
}

function ShiftSummary({ ctx, shift, totals, now, dispatch }) {
  const { tr, lang } = ctx;
  const { totalMs, workingMs } = shiftHours(shift, now);
  return (
    <section className="tm-panel tm-summary">
      <h2 className="tm-h">{tr('shiftDone')}</h2>
      <div className="tm-earn">
        <small>{tr('earnings')}</small>
        <b>{formatRupees(earningsPaise(shift.slots), lang)}</b>
        {totals.awaiting > 0 && <p>{tr('awaiting')}: {totals.awaiting}. {tr('earningsNote')}</p>}
      </div>
      <Totals ctx={ctx} totals={totals} />
      <dl className="tm-hours">
        <div><dt>{tr('workingHours')}</dt><dd>{formatDuration(workingMs, lang)}</dd></div>
        <div><dt>{tr('totalHours')}</dt><dd>{formatDuration(totalMs, lang)}</dd></div>
      </dl>
      <button className="tm-end" onClick={() => dispatch({ type: 'CLOSE_DAY' })}>{tr('closeDay')}</button>
    </section>
  );
}
