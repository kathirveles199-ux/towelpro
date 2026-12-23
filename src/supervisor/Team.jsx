import { useMemo, useState } from 'react';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { ChevronDown } from 'lucide-react';
import { teamHistory, JOB_ORDERS, companies } from './stage2.js';

const PERIODS = ['today', 'd7', 'd15'];

// Employee Development (S-11, S-12): each tailor's production and approval history,
// most approved pieces first, so speed (pieces per hour) and quality (return %) show together.
export default function Team({ ctx, floor, now, jobs = JOB_ORDERS }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('d7');
  const [billNo, setBillNo] = useState('');
  const [company, setCompany] = useState('');
  const [openId, setOpenId] = useState(null);
  const rows = useMemo(() => teamHistory(floor, now, { period, billNo, company }, jobs).filter((r) => r.days > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the floor is rebuilt once a minute
    [floor, period, billNo, company]);
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const fmt = (n) => n.toLocaleString(loc);
  const pct = (n) => `${n.toLocaleString(loc, { maximumFractionDigits: 1 })}%`;
  const day = (t) => new Date(t).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <>
      <section className="tp-section">
        <h2>{tr('teamDev')}</h2>
        <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={PERIODS} now={now} />
        <div className="sv-filters">
          <label>{tr('billNo')}
            <select value={billNo} onChange={(e) => setBillNo(e.target.value)}>
              <option value="">{tr('all')}</option>
              {jobs.map((j) => <option key={j.billNo} value={j.billNo}>{j.billNo}</option>)}
            </select>
          </label>
          <label>{tr('customer')}
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">{tr('all')}</option>
              {companies(jobs).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <p className="tp-muted sv-small">{tr('rankHelp')}</p>
      </section>

      {rows.length === 0 ? <p className="tp-muted sv-empty">{tr('noTeam')}</p> : (
        <ol className="sv-team">
          {rows.map((r, i) => {
            const isOpen = openId === r.tailorId;
            return (
              <li key={r.tailorId} className={isOpen ? 'open' : ''}>
                <button className="sv-team-row" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : r.tailorId)}>
                  <span className="sv-rank">{i + 1}</span>
                  <span className="sv-team-who"><b>{r.name}</b><small>{r.machine}{r.live ? ` · ${tr('live')}` : ''}</small></span>
                  <span className="sv-team-num ok" data-l={tr('approved')}>{fmt(r.approved)}</span>
                  <span className="sv-team-num" data-l={tr('submitted')}>{fmt(r.submitted)}</span>
                  <span className={`sv-team-num${r.returnPct >= 3 ? ' bad' : ''}`} data-l={tr('returnPct')}>{pct(r.returnPct)}</span>
                  <span className="sv-team-num" data-l={tr('perHour')}>{r.perHour.toLocaleString(loc, { maximumFractionDigits: 1 })}</span>
                  <span className="sv-team-num" data-l={tr('daysWorked')}>{r.days}</span>
                  <ChevronDown size={18} className="sv-chev" aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="sv-team-days">
                    <b>{tr('dayBreakdown')}</b>
                    <table>
                      <thead><tr><th>{tr('date')}</th><th>{tr('billNo')}</th><th>{tr('submitted')}</th><th>{tr('approved')}</th><th>{tr('returned')}</th></tr></thead>
                      <tbody>
                        {r.perDay.map((d) => (
                          <tr key={d.daysAgo}>
                            <td>{day(d.date)}</td><td>{d.bills.join(', ')}</td><td>{fmt(d.submitted)}</td><td className="ok">{fmt(d.approved)}</td><td className={d.returned ? 'bad' : ''}>{fmt(d.returned)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {r.pending > 0 && <p className="tp-muted sv-small">{tr('awaiting', { n: fmt(r.pending) })}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
