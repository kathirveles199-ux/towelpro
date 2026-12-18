import { costSummary } from './rules.js';
import { formatRupees } from '../tailor/rules.js';

// A-01: the supervisor dashboard plus today's cost. Spans the full dashboard width.
export default function CostStrip({ ctx, floor, now, overlay, prices }) {
  const { tr, lang } = ctx;
  const c = costSummary(floor, now, overlay, prices);
  const money = (p) => formatRupees(p, lang);
  const parts = [
    ['wages', c.wagesPaise], ['materialCost', c.materialPaise], ['serviceCost', c.servicePaise],
  ];
  return (
    <section className="tp-section ad-cost" aria-labelledby="ad-cost-h">
      <div className="ad-cost-head">
        <h2 id="ad-cost-h">{tr('costToday')}</h2>
        <p className="ad-cost-total"><span>{tr('totalCost')}</span> <b>{money(c.totalPaise)}</b></p>
      </div>
      {/* One bar split by share, so the biggest cost is obvious at a glance. */}
      <div className="ad-cost-bar" aria-hidden="true">
        {parts.map(([k, v]) => <span key={k} className={`is-${k}`} style={{ flexGrow: v }} />)}
      </div>
      <dl className="ad-cost-parts">
        {parts.map(([k, v]) => (
          <div key={k} className={`is-${k}`}><dt>{tr(k)}</dt><dd>{money(v)}</dd></div>
        ))}
        <div className="is-per"><dt>{tr('costPerPiece')}</dt><dd>{c.perPiecePaise == null ? '—' : money(c.perPiecePaise)}</dd></div>
      </dl>
      <p className="tp-muted sv-small">{tr('costHelp')}</p>
    </section>
  );
}
