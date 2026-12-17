import { useState } from 'react';
import { SCHEDULE, atHour, slotLabel, stitchLabel } from './rules.js';

// The day drawn as a stitched seam: one bead per clock hour, 9–10 … 5–6,
// plus a bead for each overtime hour (T-05, T-07, T-20).
export default function SlotTimeline({ ctx, shift, now, job }) {
  const { tr } = ctx;
  const [open, setOpen] = useState(null);
  const day = shift.startedAt;
  const beads = [];
  for (let h = SCHEDULE.startHour; h < SCHEDULE.endHour; h++) {
    const end = atHour(day, h + 1);
    const slot = shift.slots.find((s) => !s.overtime && s.endsAt === end);
    let status = slot ? slot.status : end <= shift.startedAt ? 'missed' : 'future';
    if (!slot && shift.endedAt) status = 'missed';
    beads.push({ key: `h${h}`, hour: h, slot, status });
  }
  shift.slots.filter((s) => s.overtime).forEach((s) => beads.push({ key: s.id, hour: new Date(s.startsAt).getHours(), slot: s, status: s.status, ot: true }));

  const selected = shift.slots.find((s) => s.id === open);
  const hour12 = (h) => ((h + 11) % 12) + 1;

  return (
    <section className="tp-section">
      <ol className="tp-seam-row" style={{ '--n': beads.length }} aria-label={tr('hour')}>
        {beads.map((b) => {
          const pieces = b.slot ? b.slot.lines.reduce((s, l) => s + l.qty, 0) : 0;
          const fill = !b.slot ? 0 : b.status === 'running'
            ? Math.min(1, (now - b.slot.startsAt) / Math.max(1, b.slot.endsAt - b.slot.startsAt)) : 1;
          const label = b.slot ? slotLabel(b.slot) : `${hour12(b.hour)}–${hour12(b.hour + 1)}`;
          return (
            <li key={b.key} className={`tp-bead is-${b.status}${b.ot ? ' is-ot' : ''}${open && b.slot?.id === open ? ' is-open' : ''}`}>
              {b.slot ? (
                <button onClick={() => setOpen(open === b.slot.id ? null : b.slot.id)} aria-expanded={open === b.slot.id}
                  aria-label={`${label}${b.ot ? ` (${tr('overtime')})` : ''}`} style={{ '--fill': fill }}>
                  <span>{b.status === 'submitted' ? pieces : ''}</span>
                </button>
              ) : (
                <span className="tp-bead-dot" aria-label={b.status === 'missed' ? `${label}: ${tr('notWorked')}` : label} />
              )}
              <small>{b.ot ? '+' : ''}{hour12(b.hour)}</small>
            </li>
          );
        })}
      </ol>
      {selected && <SlotDetails ctx={ctx} slot={selected} job={job} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function SlotDetails({ ctx, slot, job, onClose }) {
  const { tr, lang } = ctx;
  const maintLabel = { needle: tr('needleChange'), thread: tr('threadChange'), oil: tr('oilChange') };
  const unit = { needle: '', thread: ` ${tr('kg')}`, oil: '' };
  return (
    <div className="tp-details">
      <div className="tp-details-head">
        <b>{slotLabel(slot)}{slot.overtime ? ` · ${tr('overtime')}` : ''}{slot.partial ? ` · ${tr('partialHour')}` : ''}</b>
        {onClose && <button className="tp-link" onClick={onClose}>{tr('close')}</button>}
      </div>
      <h3>{tr('production')}</h3>
      {slot.lines.length === 0 ? <p className="tp-muted">{tr('noEntries')}</p> : (
        <ul className="tp-lines">
          {slot.lines.map((l) => {
            const item = job.items.find((i) => i.id === l.itemId);
            return (
              <li key={l.id}>
                <span>{item ? `${item.towelType} · ${item.dimensions}` : l.itemId} · {stitchLabel(l.stitch, lang)} · {l.colour}</span>
                <b>{l.qty}</b>
                {l.approved != null && <small>{tr('approved')} {l.approved}{l.returned ? ` · ${tr('returned')} ${l.returned}` : ''}</small>}
              </li>
            );
          })}
        </ul>
      )}
      <h3>{tr('maintenance')}</h3>
      {slot.maint.length === 0 ? <p className="tp-muted">{tr('noMaint')}</p> : (
        <ul className="tp-lines">
          {slot.maint.map((m) => <li key={m.id}><span>{maintLabel[m.kind]}</span><b>{m.kind === 'needle' ? '✓' : `${m.amount}${unit[m.kind]}`}</b></li>)}
        </ul>
      )}
    </div>
  );
}

