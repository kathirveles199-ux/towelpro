import { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus, Trash2 } from 'lucide-react';
import { validateLine, balanceWarning, enteredForItem, formatRate, rateFor, itemRates, slotLabel, stitchLabel } from './rules.js';
import { earlierEntered } from '../shared/adminData.js';
import { hourWaits } from '../shared/orders.js';

const blank = (billNo = '') => ({ billNo, towelType: '', dimensions: '', stitch: '', colour: '', qty: '', itemId: '' });

// Two items of an order can have the same towel type and size (another design). Their rates can differ, so the
// tailor then picks the item.
const matches = (line, job) => (line.towelType && line.dimensions ? (job?.items ?? []).filter((i) => i.towelType === line.towelType && i.dimensions === line.dimensions) : []);
function resolveItem(line, job) {
  const m = matches(line, job);
  return m.length > 1 ? m.find((i) => i.id === line.itemId) : m[0];
}

// Entry for one finished slot (T-06, T-11, T-12). Several job orders can be active at once (20 Dec 2026):
// each line names its order (the one the supervisor assigned is pre-selected; the tailor can pick another
// active order). Towel type and size come from that order's items, stitch size and rate from the chosen item (22 Dec 2026).
// jobs = the active orders; myBill = the tailor's assigned order (or null).
export default function SlotSheet({ ctx, slot, jobs = [], myBill = null, allSlots, remaining, ending, onSubmit, onClose, correcting = false }) {
  const { tr, lang } = ctx;
  const startBill = myBill && jobs.some((j) => j.billNo === myBill) ? myBill : jobs.length === 1 ? jobs[0].billNo : '';
  // A correction starts from what was saved.
  const saved = () => (correcting ? slot.lines : []).map((l) => {
    const item = jobs.find((j) => j.billNo === l.billNo)?.items.find((i) => i.id === l.itemId);
    return { billNo: l.billNo, towelType: item?.towelType ?? '', dimensions: item?.dimensions ?? '', stitch: l.stitch, colour: l.colour, qty: String(l.qty), itemId: l.itemId };
  });
  const [lines, setLines] = useState(() => (saved().length ? saved() : [blank(startBill)]));
  const jobOf = (l) => jobs.find((j) => j.billNo === l.billNo) ?? null;
  const [errors, setErrors] = useState([]);
  const first = useRef(null);

  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function update(idx, patch) {
    setLines((ls) => ls.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      if ('billNo' in patch && patch.billNo !== l.billNo) { next.towelType = ''; next.dimensions = ''; next.colour = ''; next.stitch = ''; }
      if ('towelType' in patch) { next.dimensions = ''; next.colour = ''; }
      if ('dimensions' in patch) next.colour = '';
      if ('towelType' in patch || 'dimensions' in patch) next.itemId = '';
      if ('itemId' in patch) next.colour = '';
      return next;
    }));
    setErrors((es) => es.map((e, i) => (i === idx ? {} : e)));
  }

  function submit(e) {
    e.preventDefault();
    if (!jobs.length) { onSubmit([]); return; } // no order active: the hour is recorded with no pieces
    const built = lines.map((l) => {
      const job = jobOf(l);
      return { billNo: job?.billNo, itemId: resolveItem(l, job)?.id, stitch: l.stitch, colour: l.colour, qty: l.qty, ratePaise: job ? rateFor(job, l.stitch, resolveItem(l, job)?.id) : undefined };
    });
    const errs = built.map((b, i) => {
      const job = jobOf(lines[i]);
      return job ? validateLine(b, job) : { billNo: 'chooseOrder' };
    });
    if (errs.some((x) => Object.keys(x).length)) { setErrors(errs); return; }
    onSubmit(built);
  }

  const last = ending && remaining === 0;
  const waiting = hourWaits(jobs, ending);

  return (
    <div className="tp-sheet-backdrop" role="presentation">
      <form className="tp-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onSubmit={submit} noValidate>
        <div className="tp-sheet-head">
          <h2 id="sheet-title">{slotLabel(slot)}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        <p className="tp-muted">
          {slot.overtime ? `${tr('overtime')} · ` : ''}{slot.partial ? `${tr('partialHour')} · ` : ''}{waiting ? '' : tr('zeroOk')}
        </p>

        {jobs.length === 0 && <p className="tp-warning">{tr(waiting ? 'noActiveOrder' : 'noActiveOrderEnd')}</p>}
        {jobs.length > 0 && lines.map((l, idx) => {
          const job = jobOf(l);
          const types = [...new Set((job?.items ?? []).map((i) => i.towelType))];
          const dims = [...new Set((job?.items ?? []).filter((i) => i.towelType === l.towelType).map((i) => i.dimensions))];
          const item = resolveItem(l, job);
          const err = errors[idx] || {};
          const warn = item && l.qty !== '' && balanceWarning(item, (earlierEntered(job)[item.id] ?? 0) + enteredForItem(allSlots, item.id), l.qty);
          return (
            <fieldset key={idx} className="tp-line">
              <legend className="sr-only">{tr('pieces')} {idx + 1}</legend>
              {jobs.length > 1 && (
                <div className="tp-field">
                  <span>{tr('orderLabel')}</span>
                  <div className="tp-chips tp-order-chips" role="radiogroup" aria-label={tr('orderLabel')}>
                    {jobs.map((j) => (
                      <button type="button" key={j.billNo} role="radio" aria-checked={l.billNo === j.billNo}
                        className={l.billNo === j.billNo ? 'on' : ''} onClick={() => update(idx, { billNo: j.billNo })}>
                        {tr('bill')} {j.billNo}<small>{j.company}{j.billNo === myBill ? ` · ${tr('yourOrder')}` : ''}</small>
                      </button>
                    ))}
                  </div>
                  {err.billNo && <p className="tp-error">{tr(err.billNo)}</p>}
                </div>
              )}
              <div className="tp-grid2">
                <label>{tr('towelType')}
                  <select ref={idx === 0 ? first : null} value={l.towelType} disabled={!job} onChange={(e) => update(idx, { towelType: e.target.value })}>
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
              {matches(l, job).length > 1 && (
                <div className="tp-field">
                  <span>{tr('whichItem')}</span>
                  <div className="tp-chips" role="radiogroup" aria-label={tr('whichItem')}>
                    {matches(l, job).map((i) => (
                      <button type="button" key={i.id} role="radio" aria-checked={l.itemId === i.id} className={l.itemId === i.id ? 'on' : ''} onClick={() => update(idx, { itemId: i.id })}>
                        {i.name}<small>{i.design || i.colours.join(', ')}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {err.itemId && <p className="tp-error">{tr(err.itemId)}</p>}

              <div className="tp-field">
                <span>{tr('stitchType')}</span>
                <div className="tp-chips" role="radiogroup" aria-label={tr('stitchType')}>
                  {!item && <p className="tp-muted">{tr('chooseItemFirst')}</p>}
                  {(item ? itemRates(job, item) : []).map((r) => (
                    <button type="button" key={r.stitch} role="radio" aria-checked={l.stitch === r.stitch}
                      className={l.stitch === r.stitch ? 'on' : ''} onClick={() => update(idx, { stitch: r.stitch })}>
                      {stitchLabel(r.stitch, lang)}<small>{formatRate(r.ratePaise, lang)}</small>
                    </button>
                  ))}
                </div>
                {item && err.stitch && <p className="tp-error">{tr(err.stitch)}</p>}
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

        {jobs.length > 0 && <button type="button" className="tp-outline tp-wide" onClick={() => setLines([...lines, blank(lines.at(-1)?.billNo ?? startBill)])}>
          <Plus size={18} aria-hidden="true" /> {tr('addLine')}
        </button>}
        {remaining > 0 && <p className="tp-muted">{tr('moreDue', { n: remaining })}</p>}
        {waiting
          ? <button type="button" className="tp-quiet tp-wide" onClick={onClose}>{tr('close')}</button>
          : <button type="submit" className="tp-primary tp-wide tp-big">{correcting ? tr('saveCorrection') : last ? tr('submitLast') : tr('submitHour')}</button>}
      </form>
    </div>
  );
}
