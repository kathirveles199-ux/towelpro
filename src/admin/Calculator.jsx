import { useEffect, useMemo, useState } from 'react';
import { Plus, X, Download, Eraser } from 'lucide-react';
import { USES_SERVER } from '../shared/api.js';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodText } from '../shared/period.js';
import { readJSON, writeJSON } from '../shared/bus.js';
import { formatRupees, stitchLabel } from '../tailor/rules.js';
import { costSummary, pricesText } from './rules.js';
import { PIECE_COSTS, TOTAL_COSTS, blankCalc, fillFrom, calculate } from './calc.js';

const KEY = 'towelpro.calc.v1'; // the admin's unfinished sum on this device, nothing else reads it

// Admin's calculator (23 Dec 2026): cost per piece and net revenue, from the app's figures or typed by hand.
// It changes nothing in the records.
export default function Calculator({ ctx, floor, now, overlay, prices, store, jobs }) {
  const { tr, lang } = ctx;
  const [d, setD] = useState(() => readJSON(KEY) ?? blankCalc());
  const [period, setPeriod] = useState(USES_SERVER ? 'today' : 'd30');
  useEffect(() => writeJSON(KEY, d), [d]);
  const r = useMemo(() => calculate(d), [d]);
  const money = (p) => formatRupees(p, lang);
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const n = (x) => x.toLocaleString(loc);
  const numeric = (v) => v.replace(/[^\d.]/g, '');
  const setRow = (id, p) => setD({ ...d, rows: d.rows.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const setExtra = (id, p) => setD({ ...d, extras: d.extras.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  function fill() {
    const s = costSummary(floor, now, overlay, prices, period, store, jobs);
    const itemOf = ({ billNo, itemId }) => jobs.find((j) => j.billNo === billNo)?.items.find((i) => i.id === itemId);
    const labelOf = (x) => { const it = itemOf(x); const { billNo, itemId, stitch } = x; return `${tr('bill')} ${billNo} · ${it ? `${it.towelType} ${it.dimensions}` : itemId} · ${stitchLabel(stitch, lang)}`; };
    setD({ ...fillFrom(s, { source: { period, gaps: s.gaps }, labelOf, priceOf: (x) => pricesText(itemOf(x))[x.stitch] ?? '' }), target: d.target });
  }
  const costRow = (k) => (
    <label key={k}><span>{tr(k === 'wages' ? 'calc_wages' : k)}</span>
      <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={d.costs[k].text} placeholder="0" aria-invalid={!!r.errors[k]}
        onChange={(e) => setD({ ...d, costs: { ...d.costs, [k]: { text: numeric(e.target.value) } } })} /></span>
    </label>
  );
  const extraRows = (per) => d.extras.filter((x) => x.per === per).map((x) => (
    <div key={x.id} className="ad-calc-extra">
      <input value={x.name} maxLength={40} placeholder={tr('calc_extraName')} aria-label={tr('calc_extraName')} onChange={(e) => setExtra(x.id, { name: e.target.value })} />
      <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={x.text} placeholder="0" aria-label={x.name || tr('calc_extraName')} aria-invalid={!!r.errors[x.id]} onChange={(e) => setExtra(x.id, { text: numeric(e.target.value) })} /></span>
      <button type="button" className="tp-ghost tp-icon" onClick={() => setD({ ...d, extras: d.extras.filter((y) => y.id !== x.id) })} aria-label={tr('removeValue', { v: x.name || tr('calc_extraName') })}><X size={16} aria-hidden="true" /></button>
    </div>
  ));
  const addExtra = (per) => <button type="button" className="tp-link ad-calc-add" onClick={() => setD({ ...d, extras: [...d.extras, { id: `x${Date.now()}`, per, name: '', text: '' }] })}><Plus size={15} aria-hidden="true" /> {tr('calc_addCost')}</button>;
  const bad = Object.keys(r.errors).length > 0;
  const loss = r.netPaise < 0;

  return (
    <div className="ad-calc">
      <div className="ad-calc-in">
        <section className="tp-section">
          <h2>{tr('calc_fillTitle')}</h2>
          <p className="tp-muted sv-small">{tr('calc_fillHelp')}</p>
          {!USES_SERVER && <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={['today', 'd7', 'd30']} now={now} />}
          <div className="ad-calc-btns">
            <button type="button" className="tp-primary" onClick={fill}><Download size={16} aria-hidden="true" /> {tr('calc_fill', { p: periodText(tr, lang, period) })}</button>
            <button type="button" className="tp-outline" onClick={() => setD(blankCalc())}><Eraser size={16} aria-hidden="true" /> {tr('calc_clear')}</button>
          </div>
          {d.source && <p className="sv-small">{tr('calc_from', { p: periodText(tr, lang, d.source.period) })}</p>}
          {d.source?.gaps.map((g) => <p key={g.type} className="sv-waiting">{tr('ex_gap', { t: g.type, n: g.days })}</p>)}
        </section>

        <section className="tp-section">
          <h2>{tr('calc_sales')}</h2>
          <p className="tp-muted sv-small">{tr('calc_salesHelp')}</p>
          <ul className="ad-calc-rows">
            {d.rows.map((x) => (
              <li key={x.id}>
                <label className="is-name">{tr('inv_item')}<input value={x.label} maxLength={80} placeholder={tr('calc_itemPh')} onChange={(e) => setRow(x.id, { label: e.target.value })} /></label>
                <label>{tr('calc_pieces')}<input inputMode="numeric" value={x.pieces} aria-invalid={!!r.errors[`${x.id}.pieces`]} onChange={(e) => setRow(x.id, { pieces: e.target.value.replace(/\D/g, '') })} /></label>
                <label>{tr('calc_price')}<span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={x.price} aria-invalid={!!r.errors[`${x.id}.price`]} onChange={(e) => setRow(x.id, { price: numeric(e.target.value) })} /></span></label>
                {d.rows.length > 1 && <button type="button" className="tp-ghost tp-icon" onClick={() => setD({ ...d, rows: d.rows.filter((y) => y.id !== x.id) })} aria-label={tr('removeValue', { v: x.label || tr('inv_item') })}><X size={16} aria-hidden="true" /></button>}
              </li>
            ))}
          </ul>
          <button type="button" className="tp-link ad-calc-add" onClick={() => setD({ ...d, rows: [...d.rows, { id: `r${Date.now()}`, label: '', pieces: '', price: '' }] })}><Plus size={15} aria-hidden="true" /> {tr('calc_addRow')}</button>
        </section>

        <section className="tp-section">
          <h2>{tr('calc_costs')}</h2>
          <div className="ad-calc-costs">
            <fieldset><legend>{tr('calc_perPiece')}</legend><p className="tp-muted sv-small">{tr('calc_perPieceHelp')}</p>{PIECE_COSTS.map(costRow)}{extraRows('piece')}{addExtra('piece')}</fieldset>
            <fieldset><legend>{tr('calc_total')}</legend><p className="tp-muted sv-small">{tr('calc_totalHelp')}</p>{TOTAL_COSTS.map(costRow)}{extraRows('total')}{addExtra('total')}</fieldset>
          </div>
        </section>
      </div>

      <section className="tp-section ad-calc-out" aria-live="polite">
        <h2>{tr('calc_result')}</h2>
        {bad ? <p className="tp-error">{tr('calc_bad')}</p> : !r.pieces ? <p className="tp-muted">{tr('calc_needPieces')}</p> : (
          <>
            <dl className="ad-calc-big">
              <div><dt>{tr('calc_costPer')}</dt><dd>{money(r.costPerPiece)}</dd></div>
              <div className={r.netPaise == null ? '' : loss ? 'is-loss' : 'is-gain'}><dt>{tr(loss ? 'calc_loss' : 'calc_net')}</dt><dd>{r.netPaise == null ? '—' : money(Math.abs(r.netPaise))}</dd></div>
            </dl>
            {r.unpriced > 0 && <p className="sv-waiting">{tr('calc_unpriced', { n: r.unpriced })}</p>}
            <dl className="ad-calc-lines">
              <div><dt>{tr('calc_pieces')}</dt><dd>{n(r.pieces)}</dd></div>
              {r.revenuePaise != null && <div><dt>{tr('calc_revenue')}</dt><dd>{money(r.revenuePaise)}</dd></div>}
              <div><dt>{tr('calc_allCosts')}</dt><dd>− {money(r.costPaise)}</dd></div>
              {r.netPaise != null && <>
                <div className="is-sum"><dt>{tr(loss ? 'calc_loss' : 'calc_net')}</dt><dd>{money(r.netPaise)}</dd></div>
                <div><dt>{tr('calc_netPer')}</dt><dd>{money(r.netPerPiece)}</dd></div>
                {r.netPct != null && <div><dt>{tr('calc_netPct')}</dt><dd>{r.netPct.toLocaleString(loc, { maximumFractionDigits: 1 })}%</dd></div>}
                <div><dt>{tr('calc_even')}</dt><dd>{r.breakEven == null ? tr('calc_evenNever') : n(r.breakEven)}</dd></div>
              </>}
            </dl>
            <label className="ad-calc-target">{tr('calc_target')}
              <span><input inputMode="decimal" value={d.target} placeholder="0" aria-invalid={!!r.errors.target} onChange={(e) => setD({ ...d, target: numeric(e.target.value) })} /> %</span>
            </label>
            {r.targetPrice != null && <p className="ad-ex-preview">{tr('calc_targetPrice', { a: money(Math.ceil(r.targetPrice)) })}</p>}
          </>
        )}
        <details className="ad-calc-how"><summary>{tr('calc_how')}</summary><p>{tr('calc_how1')}</p><p>{tr('calc_how2')}</p><p>{tr('calc_how3')}</p></details>
      </section>
    </div>
  );
}
