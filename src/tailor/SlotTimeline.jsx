import { useEffect, useRef, useState } from 'react';
import { X, Pause, AlertTriangle } from 'lucide-react';
import { scheduleOn, slotLabel, stitchLabel, hourState, repairHit, hourRange, rangeLines, occurrenceFor, HOUR_MS, canCorrect } from './rules.js';
import { findItem, readAdmin } from '../shared/adminData.js';
import { approverText } from '../shared/approver.js';

// The shift's hours as one compact strip (T-05, T-07, T-20): 9–10 am … 5–6 pm (a night shift 9–10 pm … 5–6 am),
// plus overtime hours.
// States: entered · now · paused · missed (finished, pieces not entered) · later · no work.
// A red strip along the bottom marks an hour in which a machine repair stopped work. Tap any past hour for its details.
export default function SlotTimeline({ ctx, shift, now, jobs = [], unlocked = false, onCorrect }) {
  const { tr } = ctx;
  const [open, setOpen] = useState(null);
  const rowRef = useRef(null);
  const otRef = useRef(null);
  const cells = [];
  const occ = shift.shiftStart != null ? { start: shift.shiftStart, end: shift.shiftEnd } : occurrenceFor(shift.startedAt, shift.schedule ?? scheduleOn(shift.startedAt));
  for (let at = occ.start; at < occ.end; at += HOUR_MS) {
    const h = new Date(at).getHours();
    const end = at + HOUR_MS;
    const slot = shift.slots.find((s) => !s.overtime && s.endsAt === end);
    let state = hourState(slot, shift, now);
    if (!state) state = end <= Math.max(shift.startedAt, Math.min(now, shift.endedAt ?? now)) || shift.endedAt ? 'none' : 'upcoming';
    cells.push({ key: `h${at}`, hour: h, slot, state, label: slot ? slotLabel(slot) : hourRange(h) });
  }
  // Overtime (client's request 23 Dec 2026): the hours after the shift (6 pm onward) are always shown, as open hours
  // until the tailor adds overtime, up to the last time overtime is allowed (2 hours before the shift starts again).
  const otSlots = shift.slots.filter((s) => s.overtime);
  const otEnd = Math.max(shift.otEnd ?? occ.end, ...otSlots.map((s) => s.endsAt));
  const used = new Set();
  for (let at = occ.end; at < otEnd; at += HOUR_MS) {
    const slot = otSlots.find((s) => s.startsAt >= at && s.startsAt < at + HOUR_MS);
    if (slot) used.add(slot.id);
    const end = at + HOUR_MS;
    const state = slot ? hourState(slot, shift, now) : (shift.endedAt || end <= now ? 'none' : 'upcoming');
    cells.push({ key: slot ? slot.id : `o${at}`, hour: new Date(at).getHours(), slot, state, ot: true, label: slot ? slotLabel(slot) : hourRange(new Date(at).getHours()) });
  }
  otSlots.filter((s) => !used.has(s.id)).forEach((s) => cells.push({ key: s.id, hour: new Date(s.startsAt).getHours(), slot: s, state: hourState(s, shift, now), ot: true, label: slotLabel(s) }));
  const selected = cells.find((c) => c.key === open);
  const currentKey = cells.find((c) => c.state === 'current' || c.state === 'paused')?.key;

  // Keep the current hour in view when a row scrolls sideways (a long overtime row).
  useEffect(() => {
    for (const row of [rowRef.current, otRef.current]) {
      const el = row?.querySelector('.is-current, .is-paused');
      if (el && row.scrollWidth > row.clientWidth) row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    }
  }, [currentKey, cells.length]);

  const stateText = { done: tr('st_done'), current: tr('st_current'), paused: tr('st_paused'), missed: tr('st_missed'), upcoming: tr('st_upcoming'), none: tr('noWorkHour') };
  const present = new Set(cells.map((c) => c.state));
  const anyRepair = cells.some((c) => repairHit(c.slot, shift, now));

  const std = cells.filter((c) => !c.ot);
  const ot = cells.filter((c) => c.ot);
  const renderCell = (c) => {
          const pieces = c.slot ? c.slot.lines.reduce((s, l) => s + l.qty, 0) : 0;
          const hit = repairHit(c.slot, shift, now);
          const fill = (c.state === 'current' || c.state === 'paused') && c.slot
            ? Math.min(1, (now - c.slot.startsAt) / Math.max(1, c.slot.endsAt - c.slot.startsAt)) : 0;
          const name = `${c.label}${c.ot ? ` (${tr('overtime')})` : ''}: ${stateText[c.state]}${c.state === 'done' ? `, ${pieces} ${tr('pieces')}` : ''}${hit ? `, ${tr('st_repair')}` : ''}`;
          const body = (
            <>
              <small className="tm-hr">{rangeLines(c.hour)[0]}<span>{rangeLines(c.hour)[1]}</span></small>
              <span className="tm-hv">
                {c.state === 'done' && pieces}
                {c.state === 'missed' && <AlertTriangle size={16} aria-hidden="true" />}
                {c.state === 'paused' && <Pause size={16} aria-hidden="true" />}
                {c.state === 'none' && '–'}
              </span>
              {hit && <i className="tm-hit" aria-hidden="true" />}
            </>
          );
          return (
            <li key={c.key} className={`tm-cell is-${c.state}${c.ot ? ' is-ot' : ''}`} style={{ '--fill': fill }}>
              {c.state === 'upcoming'
                ? <span className="tm-cell-in" aria-label={name} role="img">{body}</span>
                : <button className="tm-cell-in" onClick={() => setOpen(c.key)} aria-haspopup="dialog" aria-label={name}>{body}</button>}
            </li>
          );
  };

  return (
    <div className="tm-tl">
      <div className="tm-tl-head"><h3 className="tm-sub">{tr('todaysHours')}</h3><small>{tr('tapHour')}</small></div>
      <ol className="tm-hours-row" ref={rowRef} style={{ '--n': std.length }}>
        {std.map((c) => renderCell(c))}
      </ol>
      {/* Overtime after the shift (client's request 21 Dec 2026): its own row below the shift's hours. */}
      {ot.length > 0 && (
        <div className="tm-ot">
          <h4 className="tm-ot-title">{tr('overtime')}</h4>
          <ol className="tm-hours-row tm-ot-row" ref={otRef} style={{ '--n': std.length }}>
            {ot.map((c) => renderCell(c))}
          </ol>
        </div>
      )}
      <ul className="tm-legend" aria-hidden="true">
        {['done', 'current', 'paused', 'missed', 'upcoming'].filter((k) => present.has(k) || k === 'done' || k === 'upcoming').map((k) => (
          <li key={k} className={`is-${k}`}><i />{stateText[k]}</li>
        ))}
        {anyRepair && <li className="is-repairkey"><i />{tr('st_repair')}</li>}
      </ul>
      {selected && <HourPopup ctx={ctx} title={selected.label} slot={selected.slot} jobs={jobs} onClose={() => setOpen(null)}
        onCorrect={canCorrect(selected.slot, shift, now, unlocked) ? () => { setOpen(null); onCorrect(selected.slot.id); } : null} />}
    </div>
  );
}

// One hour (T-07). Saved entries can be edited only while the admin has entries unlocked (canCorrect).
export function HourPopup({ ctx, title, slot, jobs = [], onClose, onCorrect = null }) {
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
            <SlotDetails ctx={ctx} slot={slot} jobs={jobs} />
            {slot.status === 'submitted' && (onCorrect
              ? <><p className="tp-readonly">{tr('unlockedNote')}</p><button type="button" className="tp-primary tp-wide" onClick={onCorrect}>{tr('correctHour')}</button></>
              : <p className="tp-readonly">{tr('readOnlyNote')}</p>)}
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

// jobs: all job orders, so a line from any order is described (lines carry their bill since 20 Dec 2026).
export function SlotDetails({ ctx, slot, jobs = [] }) {
  const { tr, lang } = ctx;
  const maintLabel = { needle: tr('needleChange'), thread: tr('threadChange'), bobbin: tr('bobbinChange'), oil: tr('oilChange') };
  // Needle thread carries the unit it was logged in (kg or metres).
  const unit = (m) => (m.kind === 'thread' ? ` ${tr(m.unit === 'm' ? 'metres' : 'kg')}` : m.kind === 'bobbin' ? ` ${tr('kg')}` : m.unit === 'ml' ? ` ${tr('ml')}` : '');
  return (
    <div className="tp-details">
      {(slot.overtime || slot.partial) && (
        <p className="tp-muted">{slot.overtime ? tr('overtime') : ''}{slot.overtime && slot.partial ? ' · ' : ''}{slot.partial ? tr('partialHour') : ''}</p>
      )}
      <h3>{tr('production')}</h3>
      {slot.lines.length === 0 ? <p className="tp-muted">{tr('noEntries')}</p> : (
        <ul className="tp-lines">
          {slot.lines.map((l) => {
            const item = findItem(jobs.length ? jobs : readAdmin().jobs, l.itemId);
            return (
              <li key={l.id}>
                <span>{ctx.multiOrder && l.billNo ? `${tr('bill')} ${l.billNo} · ` : ''}{item ? `${item.towelType} · ${item.dimensions}` : l.itemId} · {stitchLabel(l.stitch, lang)} · {l.colour}</span>
                <b>{l.qty}</b>
                {l.approved != null && <small>{tr('approved')} {l.approved}{l.returned ? ` · ${tr('returned')} ${l.returned}` : ''}{l.approvedBy && <span className="tp-approver">{tr('approvedBy', { who: approverText(tr, l.approvedBy) })}</span>}</small>}
              </li>
            );
          })}
        </ul>
      )}
      <h3>{tr('maintenance')}</h3>
      {slot.maint.length === 0 ? <p className="tp-muted">{tr('noMaint')}</p> : (
        <ul className="tp-lines">
          {slot.maint.map((m) => <li key={m.id}><span>{maintLabel[m.kind]}</span><b>{m.kind === 'needle' ? '✓' : `${m.amount}${unit(m)}`}</b></li>)}
        </ul>
      )}
    </div>
  );
}

