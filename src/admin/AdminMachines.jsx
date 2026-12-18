import { useState } from 'react';
import { Wrench } from 'lucide-react';
import { machineTable } from '../supervisor/stage2.js';
import { MachineSheet } from '../supervisor/Machines.jsx';
import { formatRupees, formatTime } from '../tailor/rules.js';
import { PRICE_KEYS, validatePrices, setPrices } from './rules.js';

const PERIODS = ['today', 'd7', 'd30'];
const PRICE_LABEL = { thread: 'priceThread', needle: 'priceNeedle', oil: 'priceOil' };
const toForm = (prices) => Object.fromEntries(PRICE_KEYS.map((k) => [k, (prices[k] / 100).toFixed(2)]));

// A-06: the supervisor's machine table with every cost column, plus the prices behind material cost.
export default function AdminMachines({ ctx, floor, now, overlay, alerts, actions, admin, store, save, by }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('today');
  const [openM, setOpenM] = useState(null);
  const rows = machineTable(floor, now, period, overlay, admin.prices);
  const money = (p) => formatRupees(p, lang);
  const cost = (r) => r.materialPaise + r.servicePaise;
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const open = rows.find((r) => r.machine === openM);
  const cols = [
    ['thread', (r) => r.costByKind.thread], ['needle', (r) => r.costByKind.needle], ['oil', (r) => r.costByKind.oil],
    ['material', (r) => r.materialPaise], ['service', (r) => r.servicePaise], ['costPerMachine', cost],
  ];

  return (
    <div className="ad-two">
      <section className="tp-section ad-machines">
        <div className="ad-sec-head">
          <h2>{tr('machineMgmt')}</h2>
          <div className="sv-chips" role="group" aria-label={tr('history')}>
            {PERIODS.map((p) => <button key={p} className={period === p ? 'on' : ''} aria-pressed={period === p} onClick={() => setPeriod(p)}>{tr(`p_${p}`)}</button>)}
          </div>
        </div>
        <div className="ad-table-wrap">
          <table className="ad-table ad-mtable">
            <thead>
              <tr>
                <th scope="col">{tr('machineCol')}</th><th scope="col">{tr('assignedTo')}</th>
                {cols.map(([k]) => <th key={k} scope="col" className="num">{tr(k)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.machine} className={`is-${r.status}`}>
                  <th scope="row">
                    <button type="button" className="ad-mbtn" onClick={() => setOpenM(r.machine)}>
                      <b>{r.machine}</b>
                      <i className={`sv-status is-${r.status}`}>{r.status === 'repair' && <Wrench size={12} aria-hidden="true" />} {tr(`status_${r.status}`)}</i>
                    </button>
                  </th>
                  <td>{r.tailorName}</td>
                  {cols.map(([k, f]) => <td key={k} className={`num${k === 'costPerMachine' ? ' strong' : ''}`}>{money(f(r))}</td>)}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>{tr('allMachines')}</th>
                {cols.map(([k, f]) => <td key={k} className="num">{money(sum(f))}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="tp-muted sv-small">{tr('materialHelp')}</p>
      </section>

      <Prices ctx={ctx} store={store} save={save} by={by} now={now} prices={admin.prices} log={admin.priceLog} />

      {open && (
        <MachineSheet ctx={ctx} row={open} period={period} now={now} alerts={alerts} actions={actions} onClose={() => setOpenM(null)} readOnly
          extra={(
            <dl className="sv-sum ad-split">
              {['thread', 'needle', 'oil'].map((k) => <div key={k}><dt>{tr(k)}</dt><dd>{money(open.costByKind[k])}</dd></div>)}
            </dl>
          )} />
      )}
    </div>
  );
}

function Prices({ ctx, store, save, by, now, prices, log }) {
  const { tr, lang } = ctx;
  const [form, setForm] = useState(() => toForm(prices));
  const [errors, setErrors] = useState({});
  const [note, setNote] = useState('');
  const money = (p) => formatRupees(p, lang);
  const day = (t) => `${new Date(t).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' })} ${formatTime(t)}`;

  function submit(e) {
    e.preventDefault();
    const er = validatePrices(form);
    setErrors(er);
    if (Object.keys(er).length) return;
    const next = setPrices(store, form, now, by);
    if (next === store) { setNote(tr('pricesUnchanged')); return; }
    save(next, tr('pricesSaved'));
    setNote('');
  }

  return (
    <section className="tp-section ad-prices">
      <h2>{tr('prices')}</h2>
      <form onSubmit={submit} noValidate className="ad-price-form">
        {PRICE_KEYS.map((k) => (
          <label key={k}>{tr(PRICE_LABEL[k])}
            <span className="ad-money"><i aria-hidden="true">₹</i>
              <input inputMode="decimal" value={form[k]} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `pe-${k}` : undefined}
                onChange={(e) => { setForm({ ...form, [k]: e.target.value.replace(/[^\d.]/g, '') }); setErrors({ ...errors, [k]: undefined }); setNote(''); }} />
            </span>
            {errors[k] && <span className="tp-error" id={`pe-${k}`}>{tr(`e_${errors[k]}`)}</span>}
          </label>
        ))}
        <button className="tp-primary" type="submit">{tr('savePrices')}</button>
        {note && <p className="tp-muted" role="status">{note}</p>}
      </form>
      <p className="tp-muted sv-small">{tr('pricesHelp')}</p>
      <h3 className="sv-h3">{tr('priceHistory')}</h3>
      {log.length === 0 ? <p className="tp-muted sv-small">{tr('noPriceChanges')}</p> : (
        <ul className="ad-plog">
          {[...log].reverse().map((l) => (
            <li key={l.at}>
              <span className="sv-hist-when">{tr('changedBy', { d: day(l.at), by: l.by })}</span>
              <span>{PRICE_KEYS.filter((k) => l.from[k] !== l.to[k]).map((k) => `${tr(k)} ${money(l.from[k])} → ${money(l.to[k])}`).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
