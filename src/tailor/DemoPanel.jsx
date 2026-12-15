import { HOUR_MS } from './rules.js';

// Demo-only controls so the client can see a whole day in a few minutes.
// Remove when the real backend and supervisor screens exist.
export default function DemoPanel({ ctx, state, dispatch }) {
  const { tr } = ctx;
  const fast = state.hourMs !== HOUR_MS;
  const hasOpenRepair = state.alerts.some((a) => a.status === 'open');
  const hasUnreviewed = state.shift?.hours.some((h) => h.lines.some((l) => l.approved == null));
  return (
    <details className="tp-demo">
      <summary>{tr('demoControls')}</summary>
      <p className="tp-muted">{tr('demoExplain')}</p>
      <div className="tp-demo-row">
        <button className={fast ? 'tp-outline' : 'tp-outline on'} onClick={() => dispatch({ type: 'SET_SPEED', hourMs: HOUR_MS })}>{tr('realHour')}</button>
        <button className={fast ? 'tp-outline on' : 'tp-outline'} onClick={() => dispatch({ type: 'SET_SPEED', hourMs: 60 * 1000 })}>{tr('fastHour')}</button>
      </div>
      <div className="tp-demo-row">
        <button className="tp-outline" disabled={!hasUnreviewed} onClick={() => dispatch({ type: 'SUPERVISOR_REVIEW' })}>{tr('simApprove')}</button>
        <button className="tp-outline" disabled={!hasOpenRepair} onClick={() => dispatch({ type: 'SUPERVISOR_FIXED' })}>{tr('simFixed')}</button>
      </div>
    </details>
  );
}
