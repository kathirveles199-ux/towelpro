import { useEffect, useMemo, useState } from 'react';
import { X, Minus, Plus, ArrowLeftRight } from 'lucide-react';
import { pendingLines, tailorTotals, validateReturn } from './floor.js';
import { findItem } from '../shared/adminData.js';
import { lineBill } from '../shared/orders.js';
import { approversOf } from '../shared/approver.js';
import { slotLabel, stitchLabel, formatTime } from '../tailor/rules.js';

// One tailor's day, and the batch-approval form (S-06, BR-08, BR-09).
// The supervisor ticks the bundles they have physically counted and enters returns per line.
// activeJobs / onAssign: the active orders and assigning this tailor to one (parallel orders, 20 Dec 2026).
export default function TailorSheet({ ctx, tailor, jobs = [], approveMode, onApprove, onClose, moves = [], nameOf = (id) => id, onChangeMachine = null, readOnly = false, activeJobs = [], onAssign = null }) {
  const { tr, lang } = ctx;
  const pending = useMemo(() => pendingLines(tailor), [tailor]);
  const [mode, setMode] = useState(approveMode && pending.length ? 'approve' : 'day');
  const [rows, setRows] = useState(() => Object.fromEntries(pending.map((l) => [l.id, { on: true, returned: '0' }])));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const tot = tailorTotals(tailor);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const describe = (l) => {
    const item = findItem(jobs, l.itemId);
    const bill = lineBill(l, jobs);
    return `${bill ? `${tr('bill')} ${bill} · ` : ''}${item ? `${item.towelType} · ${item.dimensions}` : l.itemId} · ${stitchLabel(l.stitch, lang)} · ${l.colour}`;
  };
  const selected = pending.filter((l) => rows[l.id]?.on);
  const approveCount = selected.reduce((a, l) => a + l.qty - (Number(rows[l.id].returned) || 0), 0);

  function setRow(id, patch) {
    setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
    setErrors((e) => ({ ...e, [id]: null }));
    setFormError('');
  }

  function submit(e) {
    e.preventDefault();
    if (!selected.length) { setFormError(tr('nothingSelected')); return; }
    const errs = {};
    selected.forEach((l) => { const err = validateReturn(rows[l.id].returned, l.qty); if (err) errs[l.id] = err; });
    if (Object.keys(errs).length) { setErrors(errs); return; }
    onApprove(selected.map((l) => ({ lineId: l.id, qty: l.qty, returned: rows[l.id].returned })));
  }

  return (
    <div className="tp-sheet-backdrop" role="presentation">
      <form className="tp-sheet sv-sheet" role="dialog" aria-modal="true" aria-labelledby="ts-title" onSubmit={submit} noValidate>
        <div className="tp-sheet-head">
          <h2 id="ts-title">{tailor.machine} · {tailor.name}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="tp-muted">
          {tr(`status_${tailor.status}`)} · {tr('submitted')} {tot.submitted} · {tr('approved')} {tot.approved} · {tr('returned')} {tot.returned}
        </p>
        {onAssign && !readOnly && activeJobs.length > 0 ? (
          <label className="sv-assign">{tr('assignOrder')}
            <select value={tailor.billNo ?? ''} onChange={(e) => e.target.value && onAssign(e.target.value)}>
              {!tailor.billNo && <option value="">{tr('noOrder')}</option>}
              {activeJobs.map((j) => <option key={j.billNo} value={j.billNo}>{tr('bill')} {j.billNo} · {j.company}</option>)}
            </select>
            <small className="tp-muted">{tr('assignHelp')}</small>
          </label>
        ) : tailor.billNo && <p className="tp-muted sv-small">{tr('onOrder', { b: tailor.billNo })}</p>}
        {onChangeMachine && (
          <button type="button" className="tp-outline sv-change" onClick={onChangeMachine}>
            <ArrowLeftRight size={18} aria-hidden="true" /> {tr('changeMachine')}
          </button>
        )}
        {moves.length > 0 && (
          <div className="sv-moves">
            <b>{tr('movesToday')}</b>
            <ul>{moves.map((m) => <li key={m.at}>{tr('movedLine', { t: formatTime(m.at), from: m.from, to: m.to, name: nameOf(m.other) })}</li>)}</ul>
          </div>
        )}

        {!readOnly && <div className="sv-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'approve'} className={mode === 'approve' ? 'on' : ''}
            disabled={!pending.length} onClick={() => setMode('approve')}>{tr('countApprove', { n: tot.pending })}</button>
          <button type="button" role="tab" aria-selected={mode === 'day'} className={mode === 'day' ? 'on' : ''} onClick={() => setMode('day')}>{tr('today')}</button>
        </div>}

        {mode === 'approve' && !readOnly ? (
          <>
            <p className="tp-muted">{tr('approveHelp')}</p>
            <ul className="sv-approve-list">
              {pending.map((l) => {
                const r = rows[l.id] ?? { on: false, returned: '0' };
                const err = errors[l.id];
                return (
                  <li key={l.id} className={r.on ? '' : 'is-off'}>
                    <label className="sv-check">
                      <input type="checkbox" checked={r.on} onChange={(e) => setRow(l.id, { on: e.target.checked })} />
                      <span><b>{l.slotLabel}</b><small>{describe(l)}</small></span>
                    </label>
                    <div className="sv-approve-nums">
                      <span className="sv-stitched"><small>{tr('stitched')}</small><b>{l.qty}</b></span>
                      <label className="sv-ret">
                        <small>{tr('returnedPcs')}</small>
                        <span className="tp-stepper sv-stepper">
                          <button type="button" aria-label="−" disabled={!r.on} onClick={() => setRow(l.id, { returned: String(Math.max(0, (Number(r.returned) || 0) - 1)) })}><Minus size={16} aria-hidden="true" /></button>
                          <input inputMode="numeric" value={r.returned} disabled={!r.on} aria-label={`${tr('returnedPcs')} – ${l.slotLabel}`}
                            onChange={(e) => setRow(l.id, { returned: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
                          <button type="button" aria-label="+" disabled={!r.on} onClick={() => setRow(l.id, { returned: String(Math.min(l.qty, (Number(r.returned) || 0) + 1)) })}><Plus size={16} aria-hidden="true" /></button>
                        </span>
                      </label>
                    </div>
                    {err && <p className="tp-error">{tr(err)}</p>}
                  </li>
                );
              })}
            </ul>
            {formError && <p className="tp-error" role="alert">{formError}</p>}
            <button type="submit" className="tp-primary tp-wide tp-big">{tr('approveBatch', { n: approveCount })}</button>
          </>
        ) : (
          <ul className="tp-lines sv-day">
            {tailor.slots.length === 0 && <li><span className="tp-muted">{tr('noSlots')}</span></li>}
            {tailor.slots.map((s) => {
              const pcs = s.lines.reduce((a, l) => a + l.qty, 0);
              const pend = s.lines.filter((l) => l.approved == null).reduce((a, l) => a + l.qty, 0);
              const ret = s.lines.reduce((a, l) => a + (l.returned ?? 0), 0);
              const who = approversOf(tr, s.lines);
              return (
                <li key={s.id}>
                  <span>{slotLabel(s)}{s.overtime ? ` · ${tr('overtime')}` : ''}</span>
                  <b>{s.status === 'running' ? tr('running') : s.status === 'due' ? tr('due') : pcs}</b>
                  {s.status === 'submitted' && (
                    <small className={pend ? 'sv-pend' : ''}>
                      {pend ? `${tr('pending')} ${pend}` : `${tr('approved')} ${pcs - ret}${ret ? ` · ${tr('returned')} ${ret}` : ''}`}
                      {who && <span className="sv-approver">{tr('approvedBy', { who })}</span>}
                    </small>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </form>
    </div>
  );
}
