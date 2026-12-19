import { useState } from 'react';
import { Plus, Trash2, PackagePlus } from 'lucide-react';
import { validatePartLine, partsList, linesValid } from '../shared/parts.js';
import { partKey, stockItems, stockShortfall, validateReceipt } from '../shared/stock.js';
import { liveStore } from '../shared/settings.js';
import { formatRupees } from '../tailor/rules.js';

export const blankPartLine = () => ({ part: '', qty: '1', cost: '', auto: false });

// A set of lines can be saved when every line is complete and the stock has enough of each part
// (client's decision 19 Dec 2026: fitting is blocked when stock is short; record the purchase first).
export const linesReady = (lines, stock) => linesValid(lines, partsList(liveStore())) && !Object.keys(stockShortfall(lines, stock)).length;

const costFor = (unitPaise, qty) => (unitPaise == null ? '' : String((unitPaise * (Number(qty) || 1)) / 100));

// Parts changed on a machine: part (the inventory's parts), quantity and cost. The cost is filled in
// from the latest stock price and can be changed if this purchase cost differently.
// stock: { [part]: { balance, unitPaise } } from partStock(); onReceive(form): "Received now".
export default function PartLines({ ctx, lines, onChange, showErrors, stock = {}, onReceive, machine }) {
  const { tr, lang } = ctx;
  const parts = partsList(liveStore());
  const short = stockShortfall(lines, stock);
  const [receiving, setReceiving] = useState(null); // line index with the "Received now" form open
  const set = (i, patch) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const pickPart = (i, part) => {
    const unit = stock[part]?.unitPaise ?? null;
    set(i, { part, cost: costFor(unit, lines[i].qty), auto: unit != null });
    setReceiving(null);
  };
  const setQty = (i, qty) => {
    const l = lines[i];
    set(i, { qty, ...(l.auto ? { cost: costFor(stock[l.part]?.unitPaise ?? null, qty) } : {}) });
  };
  return (
    <div className="sv-parts">
      {lines.map((l, i) => {
        const e = showErrors ? validatePartLine(l, parts) : {};
        const s = l.part ? stock[l.part] : null;
        const sh = short[i];
        return (
          <div key={i} className="sv-part-row">
            <label className="sv-part-name">{tr('part')}
              <select value={l.part} onChange={(ev) => pickPart(i, ev.target.value)} aria-invalid={!!e.part}>
                <option value="">{tr('pickPart')}</option>
                {parts.map((p) => <option key={p} value={p}>{p} ({tr('inStockShort', { n: Math.max(0, stock[p]?.balance ?? 0) })})</option>)}
              </select>
            </label>
            <label className="sv-part-qty">{tr('qtyShort')}
              <input inputMode="numeric" value={l.qty} onChange={(ev) => setQty(i, ev.target.value.replace(/\D/g, '').slice(0, 2))} aria-invalid={!!e.qty || !!sh} />
            </label>
            <label className="sv-part-cost">{tr('partCost')}
              <input inputMode="decimal" value={l.cost} placeholder="₹" onChange={(ev) => set(i, { cost: ev.target.value.replace(/[^\d.]/g, ''), auto: false })} aria-invalid={!!e.cost} />
            </label>
            <button type="button" className="tp-ghost tp-icon sv-part-del" onClick={() => { onChange(lines.filter((_, n) => n !== i)); setReceiving(null); }} aria-label={tr('removePart', { n: i + 1 })}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
            {s && !sh && (
              <p className="tp-muted sv-part-info">
                {tr('inStockN', { n: Math.max(0, s.balance) })}
                {s.unitPaise != null && <> · {tr('stockPriceEach', { a: formatRupees(s.unitPaise, lang) })}{!l.auto && l.cost !== '' && <> · {tr('costChanged')}</>}</>}
              </p>
            )}
            {sh && (
              <div className="sv-part-short" role="alert">
                <p>{tr('notEnoughStock', { have: sh.have, need: sh.need })}</p>
                {onReceive && receiving !== i && (
                  <button type="button" className="tp-outline" onClick={() => setReceiving(i)}><PackagePlus size={16} aria-hidden="true" /> {tr('receivedNow')}</button>
                )}
              </div>
            )}
            {sh && receiving === i && onReceive && (
              <ReceiveNow ctx={ctx} part={l.part} need={sh.need - sh.have} unitPaise={s?.unitPaise ?? null}
                onCancel={() => setReceiving(null)}
                onSave={(f) => { onReceive({ ...f, item: partKey(l.part), name: l.part }, machine); setReceiving(null); }} />
            )}
            {Object.keys(e).length > 0 && <p className="tp-error sv-part-err">{Object.values(e).map((k) => tr(`e_${k}`)).join(' · ')}</p>}
          </div>
        );
      })}
      <button type="button" className="tp-outline sv-part-add" onClick={() => onChange([...lines, blankPartLine()])}><Plus size={16} aria-hidden="true" /> {tr('addPart')}</button>
      {lines.length > 0 && <p className="tp-muted sv-small">{tr('partsTotal', { a: formatRupees(lines.reduce((a, l) => a + Math.round(Number(l.cost || 0) * 100), 0), lang) })}</p>}
    </div>
  );
}

// A part bought on the spot (e.g. from a nearby shop): goes into stock as today's receipt, then it can be fitted.
function ReceiveNow({ ctx, part, need, unitPaise, onSave, onCancel }) {
  const { tr } = ctx;
  const [f, setF] = useState({ qty: String(Math.max(1, need)), unitPrice: unitPaise == null ? '' : String(unitPaise / 100), supplier: '', billNo: '' });
  const [errors, setErrors] = useState({});
  const items = stockItems(liveStore());
  function save() {
    const today = new Date(); const pad = (n) => String(n).padStart(2, '0');
    const date = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const er = validateReceipt({ ...f, item: partKey(part), date }, items, Date.now());
    setErrors(er);
    if (Object.keys(er).length) return;
    onSave(f);
  }
  const field = (k, label, props = {}) => (
    <label>{label}
      <input value={f[k]} aria-invalid={!!errors[k]} {...props}
        onChange={(ev) => { setF({ ...f, [k]: props.inputMode ? ev.target.value.replace(props.inputMode === 'numeric' ? /\D/g : /[^\d.]/g, '') : ev.target.value }); setErrors({ ...errors, [k]: undefined }); }} />
      {errors[k] && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>}
    </label>
  );
  return (
    <div className="sv-receive" role="group" aria-label={tr('receivedNowTitle', { p: part })}>
      <h4>{tr('receivedNowTitle', { p: part })}</h4>
      <p className="tp-muted sv-small">{tr('receivedNowHelp')}</p>
      <div className="sv-receive-grid">
        {field('qty', tr('qtyReceived'), { inputMode: 'numeric', maxLength: 3 })}
        {field('unitPrice', tr('pricePerPiece'), { inputMode: 'decimal', placeholder: '₹' })}
        {field('supplier', `${tr('shopName')} (${tr('optional')})`, { maxLength: 40 })}
        {field('billNo', `${tr('billNoShort')} (${tr('optional')})`, { maxLength: 20 })}
      </div>
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onCancel}>{tr('cancel')}</button>
        <button type="button" className="tp-primary" onClick={save}>{tr('addToStock')}</button>
      </div>
    </div>
  );
}
