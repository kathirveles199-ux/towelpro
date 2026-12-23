import { useState } from 'react';
import { Check } from 'lucide-react';
import { earlierPending } from '../shared/serverFloor.js';
import { validateReturn } from './floor.js';

// Factory build: pieces entered on an earlier day and not yet counted. Without this list they would
// drop off the floor at midnight and never be approved or paid.
export default function EarlierPending({ ctx, data, jobs, onApprove }) {
  const { tr, lang } = ctx;
  const [back, setBack] = useState({}); // lineId -> returned, as typed
  const groups = earlierPending(data);
  if (!groups.length) return null;
  const name = (id) => data.tailors.find((t) => t.id === id)?.name ?? id;
  const item = (l) => jobs.flatMap((j) => j.items).find((i) => i.id === l.itemId);
  const day = (d) => new Date(`${d}T12:00`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <section className="tp-section sv-earlier">
      <h2>{tr('earlierPending')}</h2>
      {groups.map((g) => {
        const entries = g.lines.map((l) => ({ lineId: l.lineId, qty: l.qty, returned: back[l.lineId] ?? '' }));
        const bad = entries.some((e) => validateReturn(e.returned || 0, e.qty));
        return (
          <div key={g.key} className="sv-earlier-group">
            <h3><b>{name(g.tailorId)}</b> <small>{g.tailorId} · {day(g.date)}</small></h3>
            <ul>
              {g.lines.map((l) => (
                <li key={l.lineId}>
                  <span>{tr('bill')} {l.billNo} · {item(l)?.towelType} {l.stitch}″ · {l.colour} · <b>{l.qty}</b></span>
                  <label>{tr('rework')}
                    <input inputMode="numeric" value={back[l.lineId] ?? ''} placeholder="0"
                      onChange={(e) => setBack({ ...back, [l.lineId]: e.target.value.replace(/\D/g, '') })} />
                  </label>
                </li>
              ))}
            </ul>
            <button className="tp-primary" disabled={bad} onClick={() => onApprove(entries.map((e) => ({ ...e, returned: Number(e.returned || 0) })), name(g.tailorId))}>
              <Check size={18} aria-hidden="true" /> {tr('approveEarlier')}
            </button>
          </div>
        );
      })}
    </section>
  );
}
