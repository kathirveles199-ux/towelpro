import { useEffect, useRef, useState } from 'react';
import { X, Wrench, ArrowLeftRight } from 'lucide-react';
import { columns } from '../shared/floorLayout.js';
import { placeStyle } from './Dashboard.jsx';

// BR-05a: move a tailor off a machine under repair. The supervisor picks another machine;
// the two tailors swap. Machines that are themselves under repair cannot be picked.
export default function MachinePicker({ ctx, tailor, floor, brokenMachines, onConfirm, onClose }) {
  const { tr } = ctx;
  const [target, setTarget] = useState(null);
  const confirmRef = useRef(null);
  const other = floor.find((t) => t.machine === target);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => { if (target) confirmRef.current?.focus(); }, [target]);

  const machines = floor.filter((x) => x.machine).sort((a, b) => a.machine.localeCompare(b.machine));
  return (
    <div className="tp-sheet-backdrop sv-over" role="presentation">
      <div className="tp-sheet sv-sheet" role="dialog" aria-modal="true" aria-labelledby="mp-title">
        <div className="tp-sheet-head">
          <h2 id="mp-title">{tr('changeMachineFor', { name: tailor.name })}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="tp-muted">{tr('changeMachineHelp', { m: tailor.machine })}</p>
        <div className="sv-colheads" aria-hidden="true" style={{ '--cols': columns().length }}>{columns().map((_, i) => <span key={i}>{tr('column', { n: i + 1 })}</span>)}</div>
        <ol className="sv-machines sv-floor sv-pick" aria-label={tr('floorMap')} style={{ '--cols': columns().length }}>
          {machines.map((x) => {
            const broken = brokenMachines.has(x.machine);
            const own = x.id === tailor.id;
            return (
              <li key={x.id} style={placeStyle(x.machine)}>
                <button type="button" disabled={broken || own} aria-pressed={target === x.machine}
                  className={`sv-mc is-${broken ? 'repair' : x.status}${target === x.machine ? ' is-picked' : ''}`}
                  onClick={() => setTarget(x.machine)}
                  aria-label={`${x.machine} ${x.name}${broken ? `: ${tr('status_repair')}` : ''}`}>
                  <b>{x.machine.replace('M', '')}</b>
                  {broken && <Wrench size={14} aria-hidden="true" />}<small>{x.name}</small>
                </button>
              </li>
            );
          })}
        </ol>
        {other ? (
          <div className="sv-swap" role="status">
            <ArrowLeftRight size={22} aria-hidden="true" />
            <p>{tr('swapExplain', { a: tailor.name, to: other.machine, b: other.name, from: tailor.machine })}</p>
          </div>
        ) : <p className="tp-muted sv-swap-empty">{tr('pickMachine')}</p>}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="button" ref={confirmRef} className="tp-primary" disabled={!other}
            onClick={() => onConfirm(tailor.id, target)}>{tr('swapMachines')}</button>
        </div>
      </div>
    </div>
  );
}
