import { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus, Trash2 } from 'lucide-react';
import { validateLine, balanceWarning, enteredForItem, formatRate } from './rules.js';
import { FLOOR_ENTERED } from './sampleData.js';

const blank = () => ({ towelType: '', dimensions: '', stitch: '', colour: '', qty: '' });

function resolveItem(line, items) {
  return items.find((i) => i.towelType === line.towelType && i.dimensions === line.dimensions && i.stitch === line.stitch);
}

// The hourly entry sheet (T-06, T-11, T-12). The next hour starts only after saving (BR-04).
export default function HourSheet({ ctx, hour, items, allHours, ending, onSubmit, onClose }) {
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

  const types = [...new Set(items.map((i) => i.towelType))];

  function update(idx, patch) {
    setLines((ls) => ls.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      // Clear choices that no longer fit the narrower selection.
      if ('towelType' in patch) { next.dimensions = ''; next.stitch = ''; next.colour = ''; }
      if ('dimensions' in patch) { next.stitch = ''; next.colour = ''; }
      if ('stitch' in patch) next.colour = '';
      return next;
    }));
    setErrors((es) => es.map((e, i) => (i === idx ? {} : e)));
  }

  function submit(e) {
    e.preventDefault();
    const built = lines.map((l) => {
      const item = resolveItem(l, items);
      return { itemId: item?.id, colour: l.colour, qty: l.qty, ratePaise: item?.ratePaise };
    });
    const errs = built.map((b) => validateLine(b, items));
    if (errs.some((x) => Object.keys(x).length)) { setErrors(errs); return; }
    onSubmit(built);
  }

  return (
    <div className="tp-sheet-backdrop" role="presentation">
      <form className="tp-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onSubmit={submit} noValidate>
        <div className="tp-sheet-head">
          <h2 id="sheet-title">{tr('hour')} {hour.n}{hour.partial ? ` · ${tr('partialHour')}` : ''}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="tp-muted">{tr('zeroOk')}</p>

        {lines.map((l, idx) => {
          const dims = [...new Set(items.filter((i) => i.towelType === l.towelType).map((i) => i.dimensions))];
          const stitches = items.filter((i) => i.towelType === l.towelType && i.dimensions === l.dimensions);
          const item = resolveItem(l, items);
          const err = errors[idx] || {};
          const warn = item && l.qty !== '' && balanceWarning(item, (FLOOR_ENTERED[item.id] ?? 0) + enteredForItem(allHours, item.id), l.qty);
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

              <div className="tp-field">
                <span>{tr('stitchType')}</span>
                <div className="tp-chips" role="radiogroup" aria-label={tr('stitchType')}>
                  {stitches.length === 0 && <span className="tp-muted">—</span>}
                  {stitches.map((s) => (
                    <button type="button" key={s.id} role="radio" aria-checked={l.stitch === s.stitch}
                      className={l.stitch === s.stitch ? 'on' : ''} onClick={() => update(idx, { stitch: s.stitch })}>
                      {s.stitch}<small>{formatRate(s.ratePaise, lang)}</small>
                    </button>
                  ))}
                </div>
              </div>
              {err.itemId && <p className="tp-error">{tr(err.itemId)}</p>}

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
        <button type="submit" className="tp-primary tp-wide tp-big">{ending ? tr('submitLast') : tr('submitHour')}</button>
      </form>
    </div>
  );
}
