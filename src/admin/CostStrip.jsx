import { useMemo, useState } from 'react';
import { costSummary } from './rules.js';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodText, isCustom } from '../shared/period.js';
import { formatRupees } from '../tailor/rules.js';
import { USES_SERVER } from '../shared/api.js';

// A-01: what a piece costs, for today or any dates (owner's changes, 22 Dec 2026).
// The cards under it (alerts, machines, pieces by hour) are always today.
export default function CostStrip({ ctx, floor, now, overlay, prices, store, jobs }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('today');
  const key = isCustom(period) ? `${period.from}_${period.to}` : period;
  const c = useMemo(() => costSummary(floor, now, overlay, prices, period, store, jobs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, floor, store, overlay.attendance, overlay.register, overlay.staffShifts, overlay.stockOuts, overlay.stockIns, overlay.partChanges, overlay.consumableAdds, overlay.consumableEdits, overlay.fixedAlerts]);
  const money = (p) => formatRupees(p, lang);
  const n = (x) => x.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const parts = [
    ['wages', c.wagesPaise], ['helperWages', c.helperPaise], ['supSalary', c.salaryPaise],
    ['materialCost', c.materialPaise], ['serviceCost', c.servicePaise], ['expensesCost', c.expensePaise],
  ];
  return (
    <section className="tp-section ad-cost" aria-labelledby="ad-cost-h">
      <div className="ad-cost-head">
        <h2 id="ad-cost-h">{tr('costFor', { p: periodText(tr, lang, period) })}</h2>
        {!USES_SERVER && <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={['today', 'd7', 'd30']} now={now} />}
      </div>
      <dl className="ad-cost-top">
        <div className="is-main"><dt>{tr('costPerPiece')}</dt><dd>{c.perPiecePaise == null ? '—' : money(c.perPiecePaise)}</dd></div>
        <div><dt>{tr('totalCost')}</dt><dd>{money(c.totalPaise)}</dd></div>
        <div><dt>{tr('approved')}</dt><dd>{n(c.approved)}</dd></div>
        <div><dt>{tr('submitted')}</dt><dd>{n(c.submitted)}</dd></div>
        <div><dt>{tr('returned')}</dt><dd>{n(c.returned)}</dd></div>
      </dl>
      {/* One bar split by share, so the biggest cost is obvious at a glance. */}
      <div className="ad-cost-bar" aria-hidden="true">
        {parts.map(([k, v]) => <span key={k} className={`is-${k}`} style={{ flexGrow: v }} />)}
      </div>
      <dl className="ad-cost-parts">
        {parts.map(([k, v]) => <div key={k} className={`is-${k}`}><dt>{tr(k)}</dt><dd>{money(v)}</dd></div>)}
      </dl>
      {c.byExpense.length > 0 && <p className="ad-cost-exp">{tr('expensesCost')}: {c.byExpense.map((x) => `${x.type} ${money(x.paise)}`).join(' · ')}</p>}
      {c.gaps.map((g) => <p key={g.type} className="sv-waiting">{tr('ex_gap', { t: g.type, n: g.days })}</p>)}
      {period === 'today' && <p className="tp-muted sv-small">{tr('costTodayNote')}</p>}
      <p className="tp-muted sv-small">{tr('costHelp')}</p>
    </section>
  );
}
