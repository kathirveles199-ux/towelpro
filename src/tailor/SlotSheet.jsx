import { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus, Trash2 } from 'lucide-react';
import { validateLine, balanceWarning, enteredForItem, formatRate, rateFor, slotLabel, stitchLabel } from './rules.js';
import { earlierEntered } from '../shared/adminData.js';

const blank = () => ({ towelType: '', dimensions: '', stitch: '', colour: '', qty: '' });

function resolveItem(line, job) {
  return job.items.find((i) => i.towelType === line.towelType && i.dimensions === line.dimensions);
}

// Entry for one finished slot (T-06, T-11, T-12). Choices come from the active job order:
// towel type and size from its items, stitch size and rate from its stitch rates.
export default function SlotSheet({ ctx, slot, job, allSlots, remaining, ending, onSubmit, onClose }) {
  const { tr, lang } = ctx;
  const [lines, setLines] = useState([blank()]);
  const [errors, setErrors] = useState([]);
  const first = useRef(null);

  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const types = [...new Set(job.items.map((i) => i.towelType))];

  function update(idx, patch) {
    setLines((ls) => ls.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      if ('towelType' in patch) { next.dimensions = ''; next.colour = ''; }
      if ('dimensions' in patch) next.colour = '';
      return next;
    }));
    setErrors((es) => es.map((e, i) => (i === idx ? {} : e)));
  }

  function submit(e) {
    e.preventDefault();
    const built = lines.map((l) => ({
      itemId: resolveItem(l, job)?.id, stitch: l.stitch, colour: l.colour, qty: l.qty, ratePaise: rateFor(job, l.stitch),
    }));
    const errs = built.map((b) => validateLine(b, job));
    if (errs.some((x) => Object.keys(x).length)) { setErrors(errs); return; }
    onSubmit(built);
  }

  const last = ending && remaining === 0;

  return (
    <div className="tp-sheet-backdrop" role="presentation">
      <form className="tp-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onSubmit={submit} noValidate>
        <div className="tp-sheet-head">
          <h2 id="sheet-title">{slotLabel(slot)}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="tp-muted">
          {slot.overtime ? `${tr('overtime')} · ` : ''}{slot.partial ? `${tr('partialHour')} · ` : ''}{tr('zeroOk')}
        </p>

        {lines.map((l, idx) => {
          const dims = [...new Set(job.items.filter((i) => i.towelType === l.towelType).map((i) => i.dimensions))];
          const item = resolveItem(l, job);
          const err = errors[idx] || {};
          const warn = item && l.qty !== '' && balanceWarning(item, (earlierEntered(job)[item.id] ?? 0) + enteredForItem(allSlots, item.id), l.qty);
          return (
            <fieldset key={idx} className="tp-line">
              <legend className="sr-only">{tr('pieces')} {idx + 1}</legend>
              <div className="tp-grid2">
                <label>{tr('towelType')}
                  <select ref={idx === 0 ? first : null} value={l.towelType} onChange={(e) => update(idx, { towelType: e.target.value })}>
                    <option value="">—</option>
                    {types.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
                <label>{tr('dimensions')}
                  <select value={l.dimensions} disabled={!l.towelType} onChange={(e) => update(idx, { dimensions: e.target.value })}>
                    <option value="">—</option>
                    {dims.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
              </div>
              {err.itemId && <p className="tp-error">{tr(err.itemId)}</p>}

              <div className="tp-field">
                <span>{tr('stitchType')}</span>
                <div className="tp-chips" role="radiogroup" aria-label={tr('stitchType')}>
                  {job.stitchRates.map((r) => (
                    <button type="button" key={r.stitch} role="radio" aria-checked={l.stitch === r.stitch}
                      className={l.stitch === r.stitch ? 'on' : ''} onClick={() => update(idx, { stitch: r.stitch })}>
                      {stitchLabel(r.stitch, lang)}<small>{formatRate(r.ratePaise, lang)}</small>
                    </button>
                  ))}
                </div>
                {err.stitch && <p className="tp-error">{tr(err.stitch)}</p>}
              </div>

              <div className="tp-grid2">
                <label>{tr('colour')}
                  <select value={l.colour} disabled={!item} onChange={(e) => update(idx, { colour: e.target.value })}>
                    <option value="">—</option>
                    {(item?.colours ?? []).map((c) => <option key={c}>{c}</option>)}
                  </select>
                  {err.colour && <span className="tp-error">{tr(err.colour)}</span>}
                </label>
                <label>{tr('pieces')}
                  <div className="tp-stepper">
                    <button type="button" aria-label="−" onClick={() => update(idx, { qty: String(Math.max(0, Number(l.qty || 0) - 1)) })}><Minus size={18} aria-hidden="true" /></button>
                    <input inputMode="numeric" value={l.qty} onChange={(e) => update(idx, { qty: e.target.value.replace(/\D/g, '').slice(0, 5) })} placeholder="0" />
                    <button type="button" aria-label="+" onClick={() => update(idx, { qty: String(Number(l.qty || 0) + 1) })}><Plus size={18} aria-hidden="true" /></button>
                  </div>
                  {err.qty && <span className="tp-error">{tr(err.qty)}</span>}
                </label>
              </div>
              {warn && <p className="tp-warning">{tr('balanceWarn', { n: Math.max(0, warn.remaining) })}</p>}
              {lines.length > 1 && (
                <button type="button" className="tp-link tp-remove" onClick={() => { setLines(lines.filter((_, i) => i !== idx)); setErrors(errors.filter((_, i) => i !== idx)); }}>
                  <Trash2 size={16} aria-hidden="true" /> {tr('removeLine')}
                </button>
              )}
            </fieldset>
          );
        })}

        <button type="button" className="tp-outline tp-wide" onClick={() => setLines([...lines, blank()])}>
          <Plus size={18} aria-hidden="true" /> {tr('addLine')}
        </button>
        {remaining > 0 && <p className="tp-muted">{tr('moreDue', { n: remaining })}</p>}
        <button type="submit" className="tp-primary tp-wide tp-big">{last ? tr('submitLast') : tr('submitHour')}</button>
      </form>
    </div>
  );
}
