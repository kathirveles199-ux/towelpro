import { useMemo, useState } from 'react';
import { USES_SERVER } from '../shared/api.js';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { Wrench, Droplet } from 'lucide-react';
import { machineTable } from '../supervisor/stage2.js';
import { MachineSheet } from '../supervisor/Machines.jsx';
import { BottleSheet } from '../supervisor/IssueForm.jsx';
import { formatRupees } from '../tailor/rules.js';
import { CONSUMABLES, OIL_BOTTLES, receipts, partStock, threadUnit } from '../shared/stock.js';

const PERIODS = ['today', 'd7', 'd30'];
const PRICE_LABEL = { thread: 'priceThread', bobbin: 'priceBobbin', needle: 'priceNeedle', oil_half: 'priceOilHalf', oil_one: 'priceOilOne' };

// A-06: the supervisor's machine table with every cost column. Material is costed at the prices paid
// in Inventory (client's decision 19 Dec 2026: Inventory is the one price source; no separate price table).
export default function AdminMachines({ ctx, floor, now, overlay, alerts, actions, store, prices }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('today');
  const [openM, setOpenM] = useState(null);
  const [bottle, setBottle] = useState(false);
  const rows = useMemo(() => machineTable(floor, now, period, overlay, prices),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, period, store, overlay.consumableAdds, overlay.consumableEdits, overlay.partChanges, overlay.fixedAlerts, overlay.stockOuts, overlay.stockIns]);
  const money = (p) => formatRupees(p, lang);
  const cost = (r) => r.materialPaise + r.servicePaise;
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const open = rows.find((r) => r.machine === openM);
  const cols = [
    ['thread', (r) => r.costByKind.thread], ['bobbin', (r) => r.costByKind.bobbin], ['needle', (r) => r.costByKind.needle], ['oil', (r) => r.costByKind.oil], ['otherCol', (r) => r.costByKind.other],
    ['material', (r) => r.materialPaise], ['partsCol', (r) => r.partsPaise], ['labourCol', (r) => r.labourPaise], ['costPerMachine', cost],
  ];

  return (
    <div className="ad-two">
      <section className="tp-section ad-machines">
        <div className="ad-sec-head">
          <h2>{tr('machineMgmt')}</h2>
          {!USES_SERVER && <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={PERIODS} now={now} />}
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
        <button type="button" className="tp-outline sv-bottle" onClick={() => setBottle(true)}><Droplet size={18} aria-hidden="true" /> {tr('bottleTitle')}</button>
        <p className="tp-muted sv-small">{tr('materialHelp')}</p>
      </section>

      <StockPrices ctx={ctx} store={store} overlay={overlay} now={now} />

      {bottle && <BottleSheet ctx={ctx} overlay={overlay} floor={floor} now={now} actions={actions} onClose={() => setBottle(false)} />}
      {open && (
        <MachineSheet ctx={ctx} row={open} period={period} now={now} alerts={alerts} actions={actions} overlay={overlay} floor={floor} onClose={() => setOpenM(null)}
          stock={partStock(store, overlay, floor, now)}
          extra={(
            <dl className="sv-sum ad-split">
              {['thread', 'bobbin', 'needle', 'oil', 'other'].map((k) => <div key={k}><dt>{tr(k === 'other' ? 'otherCol' : k)}</dt><dd>{money(open.costByKind[k])}</dd></div>)}
            </dl>
          )} />
      )}
    </div>
  );
}

// The consumable prices in use: the latest stock received in Inventory. Changed by recording a purchase there.
function StockPrices({ ctx, store, overlay, now }) {
  const { tr, lang } = ctx;
  const all = receipts(store, now, overlay);
  const unit = threadUnit(store);
  const day = (t) => new Date(t).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  return (
    <section className="tp-section ad-prices">
      <h2>{tr('prices')}</h2>
      <ul className="ad-plog">
        {[...CONSUMABLES, ...OIL_BOTTLES].map((c) => {
          const last = all.filter((r) => r.item === c.key && (c.key !== 'thread' || (r.unit ?? 'kg') === unit)).sort((a, b) => b.at - a.at)[0];
          return (
            <li key={c.key}>
              <span>{tr(PRICE_LABEL[c.key], { u: tr(`u_${unit}`) })}</span>
              <b>{last ? formatRupees(last.unitPaise, lang) : '—'}</b>
              {last && <span className="sv-hist-when">{tr('priceFrom', { d: day(last.at), s: last.supplier || '—' })}</span>}
            </li>
          );
        })}
      </ul>
      <p className="tp-muted sv-small">{tr('pricesFromStock')}</p>
    </section>
  );
}
