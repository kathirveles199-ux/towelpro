import { Plus, Trash2 } from 'lucide-react';
import { validatePartLine, partsList } from '../shared/parts.js';
import { lastPrice, partKey } from '../shared/stock.js';
import { liveStore } from '../shared/settings.js';
import { formatRupees } from '../tailor/rules.js';

export const blankPartLine = () => ({ part: '', qty: '1', cost: '' });

// Parts changed on a machine: part (from the owner's list), quantity, price paid (typed each time;
// the last stock price is suggested). Used when marking a repair fixed and for routine maintenance.
export default function PartLines({ ctx, lines, onChange, now, showErrors }) {
  const { tr, lang } = ctx;
  const parts = partsList(liveStore());
  const set = (i, patch) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const pickPart = (i, part) => {
    const p = lastPrice(liveStore(), now, partKey(part));
    set(i, { part, ...(p != null && !lines[i].cost ? { cost: String((p * Number(lines[i].qty || 1)) / 100) } : {}) });
  };
  return (
    <div className="sv-parts">
      {lines.map((l, i) => {
        const e = showErrors ? validatePartLine(l, parts) : {};
        return (
          <div key={i} className="sv-part-row">
            <label className="sv-part-name">{tr('part')}
              <select value={l.part} onChange={(ev) => pickPart(i, ev.target.value)} aria-invalid={!!e.part}>
                <option value="">{tr('pickPart')}</option>
                {parts.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="sv-part-qty">{tr('qtyShort')}
              <input inputMode="numeric" value={l.qty} onChange={(ev) => set(i, { qty: ev.target.value.replace(/\D/g, '').slice(0, 2) })} aria-invalid={!!e.qty} />
            </label>
            <label className="sv-part-cost">{tr('pricePaid')}
              <input inputMode="decimal" value={l.cost} placeholder="₹" onChange={(ev) => set(i, { cost: ev.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!e.cost} />
            </label>
            <button type="button" className="tp-ghost tp-icon sv-part-del" onClick={() => onChange(lines.filter((_, n) => n !== i))} aria-label={tr('removePart', { n: i + 1 })}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
            {Object.keys(e).length > 0 && <p className="tp-error sv-part-err">{Object.values(e).map((k) => tr(`e_${k}`)).join(' · ')}</p>}
          </div>
        );
      })}
      <button type="button" className="tp-outline sv-part-add" onClick={() => onChange([...lines, blankPartLine()])}><Plus size={16} aria-hidden="true" /> {tr('addPart')}</button>
      {lines.length > 0 && <p className="tp-muted sv-small">{tr('partsTotal', { a: formatRupees(lines.reduce((a, l) => a + Math.round(Number(l.cost || 0) * 100), 0), lang) })}</p>}
    </div>
  );
}
