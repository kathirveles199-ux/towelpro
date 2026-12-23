import { useState } from 'react';
import { Plus, Ban } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodRange, periodText, dayISO, fromISO } from '../shared/period.js';
import { expensesOf, expenseShare, expenseGaps, addExpense, cancelExpense, validateExpense, coverDays } from '../shared/expenses.js';
import { lists } from '../shared/settings.js';
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';
import { formatRupees } from '../tailor/rules.js';

// Expenses in the cost of a piece (22 Dec 2026): each entry covers some days, and each day carries its share.
export default function AdminExpenses({ ctx, store, save, now, by, onToast }) {
  const { tr, lang } = ctx;
  const tell = async (action, args, done) => {
    const r = await send('POST', '/api/records', { action, args });
    onToast(r.ok ? done : tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
    return r.ok;
  };
  const [period, setPeriod] = useState('d30');
  const [adding, setAdding] = useState(false);
  const [ask, setAsk] = useState(null);
  const range = periodRange(now, period);
  const all = expensesOf(store, now);
  const share = expenseShare(all, range);
  const gaps = expenseGaps(all, range);
  const money = (p) => formatRupees(p, lang);
  const day = (s) => new Date(fromISO(s)).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const shown = all.filter((e) => fromISO(e.to) >= range.from && fromISO(e.from) <= range.last).sort((a, b) => b.from.localeCompare(a.from));
  return (
    <>
      <section className="tp-section ad-inv-top">
        <div className="ad-bar-row">
          <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={['today', 'd7', 'd30']} now={now} />
          <button className="tp-primary ad-push" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" /> {tr('ex_add')}</button>
        </div>
        <dl className="sv-sum sv-sum4">
          <div><dt>{tr('ex_total', { p: periodText(tr, lang, period) })}</dt><dd>{money(share.reduce((a, x) => a + x.paise, 0))}</dd></div>
          {share.map((x) => <div key={x.type}><dt>{x.type}</dt><dd>{money(x.paise)}</dd></div>)}
        </dl>
        {gaps.map((g) => <p key={g.type} className="sv-waiting">{tr('ex_gap', { t: g.type, n: g.days })}</p>)}
        <p className="tp-muted sv-small">{tr('ex_help')}</p>
      </section>
      <section className="tp-section">
        {shown.length === 0 ? <p className="tp-muted">{tr('ex_none')}</p> : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th scope="col">{tr('ex_type')}</th><th scope="col" className="num">{tr('ex_amount')}</th><th scope="col">{tr('ex_covers')}</th><th scope="col" className="num">{tr('ex_perDay')}</th><th scope="col"><span className="sr-only">{tr('cancel')}</span></th></tr></thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={e.cancelled ? 'is-off ad-ex-off' : ''}>
                    <th scope="row"><b>{e.type}</b><small>{e.sample ? tr('sampleEmployee') : e.note || e.by}{e.cancelled && ` · ${tr('ex_cancelledBy', { by: e.cancelled.by })}`}</small></th>
                    <td className="num strong">{money(e.amountPaise)}</td>
                    <td>{e.from === e.to ? day(e.from) : `${day(e.from)} – ${day(e.to)}`}<small className="ad-ex-days">{tr('daysN', { n: coverDays(e) })}</small></td>
                    <td className="num">{money(e.amountPaise / coverDays(e))}</td>
                    <td>{!e.cancelled && <button className="tp-link ad-danger-link" onClick={() => setAsk(e)} aria-label={`${tr('ex_cancel')}: ${e.type}`}><Ban size={14} aria-hidden="true" /> {tr('ex_cancel')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {adding && <ExpenseSheet ctx={ctx} store={store} now={now} money={money} onClose={() => setAdding(false)} onSave={async (f) => {
        if (USES_SERVER) { if (!await tell('addExpense', { form: f }, tr('ex_saved', { t: f.type }))) return; }
        else save(addExpense(store, f, now, by), tr('ex_saved', { t: f.type }));
        setAdding(false);
      }} />}
      {ask && (
        <Sheet title={tr('ex_cancel')} onClose={() => setAsk(null)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('ex_cancelBody', { t: ask.type, a: money(ask.amountPaise) })}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setAsk(null)}>{tr('close')}</button>
            <button className="tp-primary ad-danger-solid" onClick={async () => {
              if (USES_SERVER) { if (!await tell('cancelExpense', { id: ask.id }, tr('ex_cancelledToast', { t: ask.type }))) return; }
              else save(cancelExpense(store, ask.id, now, by), tr('ex_cancelledToast', { t: ask.type }));
              setAsk(null);
            }}>{tr('ex_cancel')}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function ExpenseSheet({ ctx, store, now, money, onSave, onClose }) {
  const { tr } = ctx;
  const today = dayISO(now);
  const [f, setF] = useState({ type: '', amount: '', from: today, to: today, note: '' });
  const [errors, setErrors] = useState({});
  const set = (p) => { setF({ ...f, ...p }); setErrors({}); };
  const err = (k) => errors[k] && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>;
  const ok = !Object.keys(validateExpense(f, store)).length;
  return (
    <Sheet title={tr('ex_add')} sub={tr('ex_help')} onClose={onClose} closeLabel={tr('close')}
      onSubmit={() => { const e = validateExpense(f, store); setErrors(e); if (!Object.keys(e).length) onSave(f); }}>
      <div className="ad-form">
        <div className="ad-fields ad-fields2">
          <label>{tr('ex_type')}
            <select value={f.type} onChange={(e) => set({ type: e.target.value })} aria-invalid={!!errors.type}>
              <option value="">{tr('pickOne')}</option>
              {lists(store).expenses.map((x) => <option key={x}>{x}</option>)}
            </select>{err('type')}
          </label>
          <label>{tr('ex_amount')}
            <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.amount} /></span>{err('amount')}
          </label>
          <label>{tr('ex_from')}<input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-invalid={!!errors.from} />{err('from')}</label>
          <label>{tr('ex_to')}<input type="date" value={f.to} min={f.from} onChange={(e) => set({ to: e.target.value })} aria-invalid={!!errors.to} />{err('to')}</label>
          <label className="ad-span2">{tr('att_note')} <small>({tr('optional')})</small><input value={f.note} maxLength={80} onChange={(e) => set({ note: e.target.value })} /></label>
        </div>
        {ok && <p className="ad-ex-preview" role="status">{tr('ex_preview', { a: money(Math.round((Number(f.amount) * 100) / coverDays(f))), n: coverDays(f) })}</p>}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('ex_save')}</button>
        </div>
      </div>
    </Sheet>
  );
}
