import { HOUR_MS, atHour } from './rules.js';
import { play } from '../shared/sounds.js';

const SOUNDS = ['hourEnd', 'saved', 'repairSent', 'needleSent', 'repairFixed', 'approved', 'returned', 'afterHours', 'shiftEnded', 'machineChanged'];

// Demo-only controls so the client can see a whole day in a few minutes.
// Remove when the real backend and supervisor screens exist.
export default function DemoPanel({ ctx, state, dispatch, now }) {
  const { tr } = ctx;
  const hasOpenRepair = state.alerts.some((a) => a.status === 'open');
  const hasUnreviewed = state.shift?.slots.some((s) => s.lines.some((l) => l.approved == null));
  const realNow = Date.now();
  return (
    <details className="tp-demo">
      <summary>{tr('demoControls')}</summary>
      <p className="tp-muted">{tr('demoExplain')}</p>
      <div className="tp-demo-row">
        <button className={state.clock ? 'tp-outline' : 'tp-outline on'}
          onClick={() => dispatch({ type: 'SET_CLOCK', clock: null, now: realNow })}>{tr('realHour')}</button>
        <button className={state.clock ? 'tp-outline on' : 'tp-outline'}
          onClick={() => dispatch({ type: 'SET_CLOCK', clock: { simAt: atHour(realNow, 9) + 38 * 60000, realAt: realNow, speed: 60 }, now: realNow })}>
          {tr('demoDay')}
        </button>
      </div>
      <div className="tp-demo-row">
        <button className="tp-outline" disabled={!state.clock} onClick={() => dispatch({ type: 'SKIP_CLOCK', ms: HOUR_MS, now })}>{tr('skipHour')}</button>
        <button className="tp-outline" disabled={!hasUnreviewed} onClick={() => dispatch({ type: 'SUPERVISOR_REVIEW', now })}>{tr('simApprove')}</button>
        <button className="tp-outline" disabled={!hasOpenRepair} onClick={() => dispatch({ type: 'SUPERVISOR_FIXED', now })}>{tr('simFixed')}</button>
      </div>
      <p className="tp-muted">{tr('hearSounds')}</p>
      <div className="tp-demo-row tp-sounds">
        {SOUNDS.map((k) => <button key={k} className="tp-outline" onClick={() => play(k, true)}>{tr(`snd_${k}`)}</button>)}
      </div>
    </details>
  );
}
