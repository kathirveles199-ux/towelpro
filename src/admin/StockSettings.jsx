import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import { stockName } from '../supervisor/IssueForm.jsx';
import { stockItems, minLevels, addStockItem, removeStockItem, setPriceBy, setThreadUnit, setMinLevel, validateStockItem, setItemCode, validateItemCode, DOZEN } from '../shared/stock.js';
import { MinInput } from './AdminInventory.jsx';

// Settings → Stock items (22 Dec 2026): how each item is counted, whether its price is for one or for a dozen,
// the level that warns of low stock, and the owner's own items. Machine parts are named in Settings → Lists.
export default function StockSettings({ ctx, store, run, now, by }) {
  const { tr } = ctx;
  const [adding, setAdding] = useState(false);
  const [unitAsk, setUnitAsk] = useState(null);
  const min = minLevels(store);
  const items = stockItems(store);
  const dozenable = (it) => ['pcs', 'bottles'].includes(it.unit);
  return (
    <section className="tp-section ad-set">
      <div className="ad-sec-head">
        <h2>{tr('set_stock')}</h2>
        <button className="tp-outline" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" /> {tr('si_add')}</button>
      </div>
      <p className="tp-muted sv-small">{tr('si_help')}</p>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead><tr><th scope="col">{tr('inv_item')}</th><th scope="col">{tr('si_code')}</th><th scope="col">{tr('si_counted')}</th><th scope="col">{tr('si_priceFor')}</th><th scope="col" className="num">{tr('si_min')}</th><th scope="col"><span className="sr-only">{tr('removePhoto')}</span></th></tr></thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.key}>
                <th scope="row"><b>{stockName(tr, it)}</b><small>{tr(it.kind === 'part' ? 'inv_part' : it.custom ? 'si_own' : 'inv_consumable')}</small></th>
                <td><CodeInput key={`${it.key}-${it.code}`} ctx={ctx} store={store} item={it} onSave={(v) => run(() => setItemCode(store, it.key, v, now, by), tr('si_saved'))} /></td>
                <td>{it.key === 'thread' ? (
                  <select className="ad-inline-sel" value={it.unit} aria-label={`${tr('si_counted')}: ${tr('thread')}`} onChange={(e) => setUnitAsk(e.target.value)}>
                    <option value="kg">{tr('u_kg')}</option><option value="m">{tr('u_m')}</option>
                  </select>
                ) : tr(`u_${it.unit}`)}</td>
                <td>{dozenable(it) ? (
                  <select className="ad-inline-sel" value={it.priceBy} disabled={it.custom} aria-label={`${tr('si_priceFor')}: ${stockName(tr, it)}`}
                    onChange={(e) => run(() => setPriceBy(store, it.key, Number(e.target.value), now, by), tr('si_saved'))}>
                    <option value={1}>{tr('si_one')}</option><option value={DOZEN}>{tr('si_dozen')}</option>
                  </select>
                ) : tr('si_perUnit', { u: tr(`u_${it.unit}`) })}</td>
                <td className="num"><MinInput key={`${it.key}-${min[it.key]}`} ctx={ctx} row={{ min: min[it.key] ?? null, name: stockName(tr, it) }} onSave={(v) => run(() => setMinLevel(store, it.key, v, now, by), tr('inv_minSaved', { item: stockName(tr, it) }))} /></td>
                <td>{it.custom && <button className="tp-link ad-danger-link" onClick={() => run(() => removeStockItem(store, it.key, now, by), tr('listRemoved', { v: it.name }))} aria-label={tr('removeValue', { v: it.name })}><X size={14} aria-hidden="true" /> {tr('removePhoto')}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && <AddItem ctx={ctx} store={store} onClose={() => setAdding(false)} onSave={(f) => { run(() => addStockItem(store, f, now, by), tr('listAdded', { v: f.name.trim() })); setAdding(false); }} />}
      {unitAsk && (
        <Sheet title={tr('si_unitTitle')} onClose={() => setUnitAsk(null)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('si_unitBody', { u: tr(`u_${unitAsk}`) })}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setUnitAsk(null)}>{tr('cancel')}</button>
            <button className="tp-primary" onClick={() => { run(() => setThreadUnit(store, unitAsk, now, by), tr('si_saved')); setUnitAsk(null); }}>{tr('si_unitOk', { u: tr(`u_${unitAsk}`) })}</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function CodeInput({ ctx, store, item, onSave }) {
  const { tr } = ctx;
  const [v, setV] = useState(item.code);
  const changed = v.trim() !== item.code;
  const error = changed && validateItemCode(v, store, item.key);
  return (
    <span className="ad-code">
      <input value={v} maxLength={20} placeholder="—" aria-label={`${tr('si_code')}: ${stockName(tr, item)}`} aria-invalid={!!error}
        onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && changed && !error) onSave(v); }} />
      {changed && !error && <button type="button" className="tp-link" onClick={() => onSave(v)}>{tr('save')}</button>}
      {error && <span className="tp-error">{tr(`e_${error}`)}</span>}
    </span>
  );
}

function AddItem({ ctx, store, onSave, onClose }) {
  const { tr } = ctx;
  const [f, setF] = useState({ name: '', measure: 'count', priceBy: 1, min: '' });
  const [errors, setErrors] = useState({});
  const set = (p) => { setF({ ...f, ...p }); setErrors({}); };
  const err = (k) => errors[k] && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>;
  return (
    <Sheet title={tr('si_add')} onClose={onClose} closeLabel={tr('close')} onSubmit={() => { const e = validateStockItem(f, store); setErrors(e); if (!Object.keys(e).length) onSave(f); }}>
      <div className="ad-form">
        <label>{tr('name')}<input value={f.name} maxLength={40} placeholder={tr('si_namePh')} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name} />{err('name')}</label>
        <div className="ad-fields ad-fields2">
          <label>{tr('si_counted')}
            <select value={f.measure} onChange={(e) => set({ measure: e.target.value, ...(e.target.value !== 'count' ? { priceBy: 1 } : {}) })}>
              {['count', 'weight', 'length'].map((m) => <option key={m} value={m}>{tr(`si_m_${m}`)}</option>)}
            </select>
          </label>
          <label>{tr('si_priceFor')}
            <select value={f.priceBy} disabled={f.measure !== 'count'} onChange={(e) => set({ priceBy: Number(e.target.value) })}>
              <option value={1}>{tr('si_one')}</option><option value={DOZEN}>{tr('si_dozen')}</option>
            </select>
          </label>
          <label>{tr('si_min')} <small>({tr('optional')})</small><input inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.min} />{err('min')}</label>
        </div>
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('si_add')}</button>
        </div>
      </div>
    </Sheet>
  );
}
