import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { tailorTotals } from './floor.js';
import { scheduleOn } from '../shared/settings.js';

const hour12 = (h) => ((h + 11) % 12) + 1;

// Production floor (S-04 to S-07): every machine with its pieces, and batch approval.
export default function Floor({ ctx, floor, now, actions, readOnly = false, head = null }) {
  const { tr, lang } = ctx;
  const [hour, setHour] = useState(null);
  const nowHour = new Date(now).getHours();
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const hours = [];
  const shift = scheduleOn(now);
  for (let h = shift.startHour; h < shift.endHour; h++) hours.push(h);

  const rows = floor.map((x) => ({ x, tot: tailorTotals(x, hour), all: tailorTotals(x) }));
  const sum = rows.reduce((a, r) => ({
    submitted: a.submitted + r.tot.submitted, approved: a.approved + r.tot.approved, returned: a.returned + r.tot.returned,
  }), { submitted: 0, approved: 0, returned: 0 });

  return (
    <>
      <section className="tp-section sv-floor-head">
        {head}
        <div className="sv-chips" role="group" aria-label={tr('piecesByHour')}>
          <button className={hour == null ? 'on' : ''} aria-pressed={hour == null} onClick={() => setHour(null)}>{tr('allDay')}</button>
          {hours.map((h) => (
            <button key={h} className={hour === h ? 'on' : ''} aria-pressed={hour === h} disabled={h > nowHour}
              onClick={() => setHour(h)}>{hour12(h)}–{hour12(h + 1)}</button>
          ))}
        </div>
        <dl className="sv-sum">
          <div><dt>{tr('submitted')}</dt><dd>{fmt(sum.submitted)}</dd></div>
          <div className="ok"><dt>{tr('approved')}</dt><dd>{fmt(sum.approved)}</dd></div>
          <div className="bad"><dt>{tr('rework')}</dt><dd>{fmt(sum.returned)}</dd></div>
        </dl>
      </section>

      <ul className="sv-cards">
        {rows.map(({ x, tot, all }) => (
          <li key={x.id} className={`sv-card is-${x.status}`}>
            <button className="sv-card-top" onClick={() => actions.open(x.id)} aria-label={`${x.machine} ${x.name}: ${tr('viewDay')}`}>
              <span className="sv-mno">{x.machine}</span>
              <span className="sv-name">{x.name}{x.live && <i className="sv-live">{tr('live')}</i>}</span>
              <span className={`sv-status is-${x.status}`}>{tr(`status_${x.status}`)}</span>
            </button>
            <dl className="sv-card-nums">
              <div><dt>{tr('submitted')}</dt><dd>{tot.submitted}</dd></div>
              <div className="bad"><dt>{tr('rework')}</dt><dd>{tot.returned}</dd></div>
              <div className="ok"><dt>{tr('approved')}</dt><dd>{tot.approved}</dd></div>
            </dl>
            {all.pending > 0 && readOnly ? (
              <p className="sv-done sv-waiting">{tr('awaitingSupervisor', { n: all.pending })}</p>
            ) : all.pending > 0 ? (
              <button className="tp-primary sv-approve" onClick={() => actions.open(x.id, true)}>
                <ClipboardCheck size={18} aria-hidden="true" /> {tr('countApprove', { n: all.pending })}
              </button>
            ) : (
              <p className="sv-done">{x.present ? tr('allApproved') : tr('status_notStarted')}</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
