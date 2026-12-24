import { useState } from 'react';
import Sheet from './Sheet.jsx';
import { stockItems, stockSummary, validateIssue } from '../shared/stock.js';
import { allMachines, liveStore } from '../shared/settings.js';

export const isOil = (key) => String(key).startsWith('oil_');
export const hasIssueItems = () => stockItems(liveStore()).some((x) => x.issue && !isOil(x.key));
// The two needle thread stocks are told apart by their unit.
export const stockName = (tr, it) => {
  if (it.key === 'thread' || it.key === 'thread_m') return `${tr('thread')} (${tr(`u_${it.unit}`)})`;
  return it.builtin ? tr(it.key) : it.name;
};

// Two ways an item leaves the stock here (owner, 23 Dec 2026):
// - oil: recorded when a bottle is finished (`oil`), not when it is handed out;
// - the admin's own items: when they are issued, to a machine or for general use.
export default function IssueForm({ ctx, overlay, floor, now, machine = null, item = '', oil = false, onIssue, onDone = null }) {
  const { tr, lang } = ctx;
  const store = liveStore();
  const items = stockItems(store).filter((x) => x.issue && isOil(x.key) === oil);
  const balances = Object.fromEntries(stockSummary(store, overlay, floor, now).map((r) => [r.key, r.balance]));
  const [f, setF] = useState({ item, qty: '1', machine: machine ?? '' });
  const [errors, setErrors] = useState({});
  const set = (p) => { setF({ ...f, ...p }); setErrors({}); };
  const it = items.find((x) => x.key === f.item);
  const n = (v) => (v ?? 0).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  function submit() {
    const e = validateIssue(f, items, balances, allMachines(store));
    setErrors(e);
    if (Object.keys(e).length) return;
    onIssue({ ...f, name: stockName(tr, it) });
    setF({ item, qty: '1', machine: machine ?? '' });
    onDone?.();
  }
  return (
    <div className="ad-form sv-issue">
      <label>{tr('inv_item')}
        <select value={f.item} onChange={(e) => set({ item: e.target.value })} aria-invalid={!!errors.item}>
          <option value="">{tr('pickOne')}</option>
          {items.map((x) => <option key={x.key} value={x.key}>{stockName(tr, x)} ({tr('inStockShort', { n: n(balances[x.key]) })})</option>)}
        </select>
        {errors.item && <span className="tp-error">{tr('e_required')}</span>}
      </label>
      <div className="ad-fields ad-fields2">
        <label>{tr('inv_qty')}{it && <small> ({tr(`u_${it.unit}`)})</small>}
          <input inputMode="decimal" value={f.qty} onChange={(e) => set({ qty: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.qty} />
          {errors.qty && <span className="tp-error">{tr(`e_${errors.qty}`)}</span>}
        </label>
        {!machine && (
          <label>{tr('machineCol')}
            <select value={f.machine} onChange={(e) => set({ machine: e.target.value })}>
              <option value="">{tr('issueGeneral')}</option>
              {allMachines(store).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="sv-sheet-actions"><button type="button" className="tp-primary" onClick={submit}>{tr(oil ? 'bottleSave' : 'issue')}</button></div>
    </div>
  );
}

// "Oil bottle finished": takes the bottle out of the stock and counts its cost.
export function BottleSheet({ ctx, overlay, floor, now, item = '', actions, onClose }) {
  const { tr } = ctx;
  return (
    <Sheet title={tr('bottleTitle')} sub={tr('bottleHelp')} onClose={onClose} closeLabel={tr('close')}>
      <IssueForm ctx={ctx} overlay={overlay} floor={floor} now={now} item={item} oil onIssue={actions.finishBottle} onDone={onClose} />
    </Sheet>
  );
}
