import { useState } from 'react';
import { hourElapsed } from './rules.js';

const PLANNED_HOURS = 8; // visual guide only; real shift length comes from Settings.

// The day drawn as a stitched seam: one bead per hour (T-05, T-07).
export default function HourTimeline({ ctx, hours, now, hourMs, items }) {
  const { tr } = ctx;
  const [open, setOpen] = useState(null);
  const slots = Math.max(PLANNED_HOURS, hours.length);
  const selected = hours.find((h) => h.n === open);

  return (
    <section className="tp-section">
      <ol className="tp-seam-row" aria-label={tr('hour')}>
        {Array.from({ length: slots }, (_, i) => {
          const h = hours[i];
          if (!h) return <li key={i} className="tp-bead is-future"><span>{i + 1}</span></li>;
          const pieces = h.lines.reduce((s, l) => s + l.qty, 0);
          const fill = h.status === 'submitted' ? 1 : Math.min(1, hourElapsed(h, now) / hourMs);
          return (
            <li key={i} className={`tp-bead is-${h.status}${open === h.n ? ' is-open' : ''}`}>
              <button onClick={() => setOpen(open === h.n ? null : h.n)} aria-expanded={open === h.n}
                aria-label={`${tr('hour')} ${h.n}`} style={{ '--fill': fill }}>
                <span>{h.status === 'submitted' ? pieces : h.n}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {selected && <HourDetails ctx={ctx} hour={selected} items={items} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function HourDetails({ ctx, hour, items, onClose }) {
  const { tr } = ctx;
  const maintLabel = { needle: tr('needleChange'), thread: tr('threadChange'), oil: tr('oilChange') };
  const unit = { needle: '', thread: ` ${tr('kg')}`, oil: '' };
  return (
    <div className="tp-details">
      <div className="tp-details-head">
        <b>{tr('hourDetails', { n: hour.n })} · {new Date(hour.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{hour.partial ? ` · ${tr('partialHour')}` : ''}</b>
        {onClose && <button className="tp-link" onClick={onClose}>{tr('close')}</button>}
      </div>
      <h3>{tr('production')}</h3>
      {hour.lines.length === 0 ? <p className="tp-muted">{tr('noEntries')}</p> : (
        <ul className="tp-lines">
          {hour.lines.map((l) => {
            const item = items.find((i) => i.id === l.itemId);
            return (
              <li key={l.id}>
                <span>{item ? `${item.towelType} · ${item.dimensions} · ${item.stitch}` : l.itemId} · {l.colour}</span>
                <b>{l.qty}</b>
                {l.approved != null && <small>{tr('approved')} {l.approved}{l.returned ? ` · ${tr('returned')} ${l.returned}` : ''}</small>}
              </li>
            );
          })}
        </ul>
      )}
      <h3>{tr('maintenance')}</h3>
      {hour.maint.length === 0 ? <p className="tp-muted">{tr('noMaint')}</p> : (
        <ul className="tp-lines">
          {hour.maint.map((m) => <li key={m.id}><span>{maintLabel[m.kind]}</span><b>{m.kind === 'needle' ? '✓' : `${m.amount}${unit[m.kind]}`}</b></li>)}
        </ul>
      )}
    </div>
  );
}
