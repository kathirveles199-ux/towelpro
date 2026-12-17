import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SCHEDULE, atHour, slotLabel, stitchLabel } from './rules.js';

// The day drawn as a stitched seam: one bead per clock hour, 9–10 … 5–6,
// plus a bead for each overtime hour (T-05, T-07, T-20).
export default function SlotTimeline({ ctx, shift, now, job }) {
  const { tr } = ctx;
  const [open, setOpen] = useState(null);
  const day = shift.startedAt;
  const hour12 = (h) => ((h + 11) % 12) + 1;
  const beads = [];
  for (let h = SCHEDULE.startHour; h < SCHEDULE.endHour; h++) {
    const end = atHour(day, h + 1);
    const slot = shift.slots.find((s) => !s.overtime && s.endsAt === end);
    let status = slot ? slot.status : end <= Math.max(shift.startedAt, Math.min(now, shift.endedAt ?? now)) ? 'past' : 'future';
    if (!slot && shift.endedAt) status = 'past';
    beads.push({ key: `h${h}`, hour: h, slot, status, label: slot ? slotLabel(slot) : `${hour12(h)}–${hour12(h + 1)}` });
  }
  shift.slots.filter((s) => s.overtime).forEach((s) => beads.push({ key: s.id, hour: new Date(s.startsAt).getHours(), slot: s, status: s.status, ot: true, label: slotLabel(s) }));
  const selected = beads.find((b) => b.key === open);

  return (
    <section className="tp-section">
      <ol className="tp-seam-row" style={{ '--n': beads.length }} aria-label={tr('hour')}>
        {beads.map((b) => {
          const pieces = b.slot ? b.slot.lines.reduce((s, l) => s + l.qty, 0) : 0;
          const fill = !b.slot ? 0 : b.status === 'running'
            ? Math.min(1, (now - b.slot.startsAt) / Math.max(1, b.slot.endsAt - b.slot.startsAt)) : 1;
          return (
            <li key={b.key} className={`tp-bead is-${b.status}${b.ot ? ' is-ot' : ''}`}>
              {b.status === 'future' ? (
                <span className="tp-bead-dot" aria-label={b.label} />
              ) : (
                <button onClick={() => setOpen(b.key)} aria-haspopup="dialog"
                  aria-label={`${b.label}${b.ot ? ` (${tr('overtime')})` : ''}`} style={{ '--fill': fill }}>
                  <span>{b.status === 'submitted' ? pieces : ''}</span>
                </button>
              )}
              <small>{b.ot ? '+' : ''}{hour12(b.hour)}</small>
            </li>
          );
        })}
      </ol>
      {selected && <HourPopup ctx={ctx} title={selected.label} slot={selected.slot} job={job} onClose={() => setOpen(null)} />}
    </section>
  );
}

// Read-only view of one hour (T-07). Saved entries cannot be edited by the tailor.
export function HourPopup({ ctx, title, slot, job, onClose }) {
  const { tr } = ctx;
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="tp-sheet-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tp-sheet" role="dialog" aria-modal="true" aria-labelledby="hp-title">
        <div className="tp-sheet-head">
          <h2 id="hp-title">{title}</h2>
          <button ref={closeRef} type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={tr('close')}><X size={22} aria-hidden="true" /></button>
        </div>
        {slot ? (
          <>
            <SlotDetails ctx={ctx} slot={slot} job={job} />
            {slot.status === 'submitted' && <p className="tp-readonly">{tr('readOnlyNote')}</p>}
            {slot.status === 'due' && <p className="tp-readonly">{tr('notEnteredYet')}</p>}
          </>
        ) : (
          <p className="tp-muted">{tr('noWorkHour')}</p>
        )}
        <button type="button" className="tp-quiet tp-wide" onClick={onClose}>{tr('close')}</button>
      </div>
    </div>
  );
}

export function SlotDetails({ ctx, slot, job }) {
  const { tr, lang } = ctx;
  const maintLabel = { needle: tr('needleChange'), thread: tr('threadChange'), oil: tr('oilChange') };
  const unit = { needle: '', thread: ` ${tr('kg')}`, oil: '' };
  return (
    <div className="tp-details">
      {(slot.overtime || slot.partial) && (
        <p className="tp-muted">{slot.overtime ? tr('overtime') : ''}{slot.overtime && slot.partial ? ' · ' : ''}{slot.partial ? tr('partialHour') : ''}</p>
      )}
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

