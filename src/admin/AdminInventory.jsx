import { useMemo, useState } from 'react';
import { PackagePlus, PackageMinus, AlertTriangle, Droplet } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import IssueForm, { stockName, BottleSheet, hasIssueItems, isOil } from '../supervisor/IssueForm.jsx';
import { oilLeft, stockSummary, stockItems, validateReceipt, validateItemCode, DOZEN, splitDozens } from '../shared/stock.js';
import { applySetup } from './setupActions.js';
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';
import { formatRupees, formatTime } from '../tailor/rules.js';

const FILTERS = ['all', 'low', 'consumable', 'part'];
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// Admin tab 5: stock in and out for consumables (thread, needles, oil) and machine parts.
export default function AdminInventory({ ctx, store, save, overlay, floor, now, by, actions, onToast }) {
  // A change by name (setupActions.js): the factory build sends it to the server. Answers true when saved.
  const change = async (action, args, msg) => {
    if (USES_SERVER) {
      const r = await send('POST', '/api/setup', { action, args });
      onToast(r.ok ? msg : ctx.tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
      return r.ok;
    }
    try { save(applySetup(store, action, args, now, by), msg); return true; }
    catch { save(store, ctx.tr('notSaved'), null); return false; }
  };
  const { tr, lang } = ctx;
  const [filter, setFilter] = useState('all');
  const [receive, setReceive] = useState(null); // item key or ''
  const [bottle, setBottle] = useState(null); // oil bottle finished: item key or ''
  const [openKey, setOpenKey] = useState(null);
  const [issue, setIssue] = useState(null); // item key or ''
  const rows = useMemo(() => stockSummary(store, overlay, floor, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.stock, store.settings, overlay.partChanges, overlay.consumableAdds, overlay.consumableEdits, overlay.stockOuts, overlay.stockIns, floor]);
  const oil = oilLeft(store, overlay, floor, now);
  const money = (p) => formatRupees(p, lang);
  const name = (r) => stockName(tr, r);
  // Items bought by the dozen are shown as dozens and pieces.
  const qty = (r, n) => {
    const num = (x) => x.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
    const unit = tr(`u_${r.unit}`);
    if (r.priceBy !== DOZEN || Math.abs(n) < DOZEN) return `${num(n)} ${unit}`;
    const { d, p } = splitDozens(Math.abs(n));
    return `${n < 0 ? '−' : ''}${tr(p ? 'dz_qty' : 'dz_only', { d: num(d), p: num(p), u: unit })}`;
  };
  const shown = rows.filter((r) => filter === 'all' || (filter === 'low' ? r.low : r.kind === filter))
    .sort((a, b) => (b.low - a.low) || (b.tracked - a.tracked) || 0);
  const low = rows.filter((r) => r.low);
  const open = rows.find((r) => r.key === openKey);

  return (
    <>
      <section className="tp-section ad-inv-top">
        <dl className="sv-sum sv-sum4">
          <div><dt>{tr('inv_tracked')}</dt><dd>{rows.filter((r) => r.tracked).length}<small>/{rows.length}</small></dd></div>
          <div className={low.length ? 'bad' : 'ok'}><dt>{tr('inv_low')}</dt><dd>{low.length}</dd></div>
          <div><dt>{tr('inv_value')}</dt><dd>{money(rows.reduce((a, r) => a + r.valuePaise, 0))}</dd></div>
          <div><dt>{tr('inv_used30')}</dt><dd>{rows.reduce((a, r) => a + r.outs.length, 0)}</dd></div>
        </dl>
        {low.length > 0 && <p className="sv-waiting"><AlertTriangle size={16} aria-hidden="true" /> {tr('inv_lowList', { items: low.map(name).join(', ') })}</p>}
        {oil && <p className="ad-oil-left"><Droplet size={16} aria-hidden="true" /> {tr('inv_oilLeft', { l: (oil.leftMl / 1000).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', { maximumFractionDigits: 2 }), ml: oil.openMl.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN') })}</p>}
        <div className="ad-bar-row">
          <div className="sv-chips" role="group" aria-label={tr('tab_inventory')}>
            {FILTERS.map((f) => <button key={f} className={filter === f ? 'on' : ''} aria-pressed={filter === f} onClick={() => setFilter(f)}>{tr(`inv_f_${f}`)}</button>)}
          </div>
          <button className="tp-outline ad-push" onClick={() => setBottle('')}><Droplet size={18} aria-hidden="true" /> {tr('bottleTitle')}</button>
          {hasIssueItems() && <button className="tp-outline" onClick={() => setIssue('')}><PackageMinus size={18} aria-hidden="true" /> {tr('issueTitle')}</button>}
          <button className="tp-primary" onClick={() => setReceive('')}><PackagePlus size={18} aria-hidden="true" /> {tr('inv_receive')}</button>
        </div>
      </section>

      <section className="tp-section">
        <div className="ad-table-wrap">
          <table className="ad-table ad-inv">
            <thead>
              <tr>
                <th scope="col">{tr('inv_item')}</th><th scope="col" className="num">{tr('inv_balance')}</th><th scope="col" className="num">{tr('inv_min')}</th>
                <th scope="col" className="num">{tr('inv_received')}</th><th scope="col" className="num">{tr('inv_used')}</th><th scope="col" className="num">{tr('inv_lastPrice')}</th>
                <th scope="col"><span className="sr-only">{tr('inv_receive')}</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className={r.low ? 'is-low' : r.tracked ? '' : 'is-off'}>
                  <th scope="row">
                    <button type="button" className="ad-mbtn" onClick={() => setOpenKey(r.key)}><b>{name(r)}</b>
                      <small>{r.code && <>{r.code} · </>}{r.kind === 'part' ? tr('inv_part') : tr('inv_consumable')}{r.low && <> · <span className="ad-lowtag">{tr('inv_lowTag')}</span></>}</small></button>
                  </th>
                  <td className="num strong">{r.tracked ? qty(r, r.balance) : <i className="tp-muted">{tr('inv_notTracked')}</i>}</td>
                  <td className="num"><MinInput ctx={ctx} row={r} onSave={(v) => change('setMinLevel', { key: r.key, value: v }, tr('inv_minSaved', { item: name(r) }))} />
                    {r.priceBy === DOZEN && r.min >= DOZEN && <small className="tp-muted ad-min-dz">{qty(r, r.min)}</small>}</td>
                  <td className="num">{r.tracked ? qty(r, r.received) : '—'}</td>
                  <td className="num">{r.tracked ? qty(r, r.used) : '—'}</td>
                  <td className="num">{r.lastUnitPaise != null ? money(r.lastUnitPaise) : '—'}</td>
                  <td><button className="tp-link" onClick={() => setReceive(r.key)} aria-label={`${tr('inv_receive')}: ${name(r)}`}>{tr('inv_in')}</button>{r.issue && <button className="tp-link ad-issue-link" onClick={() => (isOil(r.key) ? setBottle : setIssue)(r.key)} aria-label={`${tr(isOil(r.key) ? 'bottleShort' : 'issue')}: ${name(r)}`}>− {tr(isOil(r.key) ? 'bottleShort' : 'issue')}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="tp-muted sv-small">{tr('inv_help')}</p>
      </section>

      {bottle !== null && <BottleSheet ctx={ctx} overlay={overlay} floor={floor} now={now} item={bottle} actions={actions} onClose={() => setBottle(null)} />}
      {issue !== null && (
        <Sheet title={tr('issueTitle')} sub={tr('issueHelp')} onClose={() => setIssue(null)} closeLabel={tr('close')}>
          <IssueForm ctx={ctx} overlay={overlay} floor={floor} now={now} item={issue} onIssue={actions.issueStock} onDone={() => setIssue(null)} />
        </Sheet>
      )}
      {receive !== null && (
        <ReceiveSheet ctx={ctx} store={store} now={now} initial={receive} name={name} onClose={() => setReceive(null)}
          onSave={async (f) => { if (await change('addReceipt', { form: f }, tr('inv_received_toast', { q: f.qty, item: name(stockItems(store).find((x) => x.key === f.item)) }))) setReceive(null); }} />
      )}
      {open && (
        <Sheet title={open.code ? `${open.code} · ${name(open)}` : name(open)} sub={open.tracked ? `${tr('inv_balance')}: ${qty(open, open.balance)}` : tr('inv_notTracked')} onClose={() => setOpenKey(null)} closeLabel={tr('close')} wide>
          <h3 className="sv-h3">{tr('inv_movements')}</h3>
          {open.ins.length + open.outs.length === 0 ? <p className="tp-muted">{tr('inv_noMoves')}</p> : (
            <ul className="sv-hist">
              {[...open.ins.map((r) => ({ t: 'in', at: r.at, r })), ...open.outs.map((u) => ({ t: 'out', at: u.at, u }))].sort((a, b) => (b.at - a.at) || (a.t === 'out' ? -1 : 1)).slice(0, 80).map((m, i) => (
                <li key={i} className={m.t === 'in' ? 'is-in' : ''}>
                  <span className="sv-hist-when">{new Date(m.at).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' })} {formatTime(m.at)}</span>
                  {m.t === 'in'
                    ? <span><b>+{qty(open, m.r.qty)}</b> · {money(m.r.pricePaise ?? m.r.unitPaise)} {tr(m.r.priceBy ? 'si_dozen' : 'inv_each')}{m.r.supplier && ` · ${m.r.supplier}`}{m.r.billNo && ` · ${tr('bill')} ${m.r.billNo}`}{m.r.atMachine && ` · ${tr('inv_atMachine', { m: m.r.atMachine })}`} · {m.r.by}</span>
                    : <span>−{qty(open, m.u.qty)} · {m.u.machine ?? tr('issueGeneral')}{m.u.by && ` · ${m.u.by}`}</span>}
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}

export function MinInput({ ctx, row, onSave }) {
  const { tr } = ctx;
  const [v, setV] = useState(row.min == null ? '' : String(row.min));
  const changed = v !== (row.min == null ? '' : String(row.min));
  return (
    <span className="ad-min">
      <input inputMode="decimal" value={v} aria-label={tr('inv_minFor', { item: row.name })} placeholder="—"
        onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter' && changed) onSave(v); }} />
      {changed && <button type="button" className="tp-link" onClick={() => onSave(v)}>{tr('save')}</button>}
    </span>
  );
}

function ReceiveSheet({ ctx, store, now, initial, name, onSave, onClose }) {
  const { tr } = ctx;
  const items = stockItems(store);
  const [f, setF] = useState({ item: initial, code: '', qty: '', unitPrice: '', supplier: '', billNo: '', date: dayKey(now) });
  const [errors, setErrors] = useState({});
  const set = (p) => { setF({ ...f, ...p }); setErrors({}); };
  const it = items.find((x) => x.key === f.item);
  // Dozens and loose pieces are two boxes; the quantity recorded is the total in pieces.
  const [dz, setDz] = useState({ d: '', p: '' });
  const setDozens = (patch) => {
    const next = { ...dz, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v.replace(/\D/g, '')])) };
    setDz(next);
    const total = Number(next.d) * DOZEN + Number(next.p);
    set({ qty: total ? String(total) : '' });
  };
  const err = (k) => errors[k] && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>;
  function submit() {
    const e = validateReceipt(f, items, now);
    const bad = it && !it.code && validateItemCode(f.code, store, it.key);
    if (bad) e.code = bad;
    setErrors(e);
    if (!Object.keys(e).length) onSave(f);
  }
  return (
    <Sheet title={tr('inv_receive')} sub={tr('inv_receiveHelp')} onClose={onClose} onSubmit={submit} closeLabel={tr('close')}>
      <div className="ad-form">
        <label>{tr('inv_item')}
          <select value={f.item} onChange={(e) => { setDz({ d: '', p: '' }); set({ item: e.target.value, qty: '', code: '' }); }} aria-invalid={!!errors.item}>
            <option value="">{tr('pickOne')}</option>
            <optgroup label={tr('inv_consumable')}>{items.filter((x) => x.kind === 'consumable').map((x) => <option key={x.key} value={x.key}>{name(x)}</option>)}</optgroup>
            <optgroup label={tr('inv_part')}>{items.filter((x) => x.kind === 'part').map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
          </select>{err('item')}
        </label>
        {it && !it.code && (
          <label>{tr('si_code')} <small>({tr('optional')})</small>
            <input value={f.code} maxLength={20} onChange={(e) => set({ code: e.target.value })} aria-invalid={!!errors.code} />{err('code')}
          </label>
        )}
        <div className="ad-fields ad-fields2">
          {it?.priceBy === DOZEN ? (
            <div className="ad-dz">
              <label>{tr('inv_dozens')}<input inputMode="numeric" value={dz.d} onChange={(e) => setDozens({ d: e.target.value })} aria-invalid={!!errors.qty} /></label>
              <label>{tr('inv_loose')}<input inputMode="numeric" value={dz.p} onChange={(e) => setDozens({ p: e.target.value })} aria-invalid={!!errors.qty} /></label>
              {err('qty')}
              {Number(f.qty) > 0 && <small className="tp-muted">{tr('inv_piecesTotal', { n: f.qty })}</small>}
            </div>
          ) : (
            <label>{tr('inv_qty')} {it && <small>({tr(`u_${it.unit}`)})</small>}
              <input inputMode="decimal" value={f.qty} onChange={(e) => set({ qty: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.qty} />{err('qty')}
            </label>
          )}
          <label>{it?.priceBy > 1 ? tr('inv_priceDozen') : it ? tr('inv_pricePer', { u: tr(`u_${it.unit}`) }) : tr('inv_unitPrice')}
            <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={f.unitPrice} onChange={(e) => set({ unitPrice: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.unitPrice} /></span>{err('unitPrice')}
          </label>
          <label>{tr('inv_supplier')} <small>({tr('optional')})</small>
            <input value={f.supplier} onChange={(e) => set({ supplier: e.target.value })} aria-invalid={!!errors.supplier} />{err('supplier')}
          </label>
          <label>{tr('inv_billNo')} <small>({tr('optional')})</small>
            <input value={f.billNo} onChange={(e) => set({ billNo: e.target.value })} aria-invalid={!!errors.billNo} />{err('billNo')}
          </label>
          <label>{tr('inv_date')}
            <input type="date" value={f.date} max={dayKey(now)} onChange={(e) => set({ date: e.target.value })} aria-invalid={!!errors.date} />{err('date')}
          </label>
        </div>
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('inv_saveReceipt')}</button>
        </div>
      </div>
    </Sheet>
  );
}
