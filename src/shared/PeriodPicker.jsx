import { useState } from 'react';
import { isCustom, validateRange, dayISO } from './period.js';

// Quick periods plus "Custom dates" with a from and a to date (client's request, 22 Dec 2026).
// The screen keeps showing the last good period until both dates are right.
export default function PeriodPicker({ ctx, value, onChange, options, now, min }) {
  const { tr } = ctx;
  const [draft, setDraft] = useState(isCustom(value) ? value : null);
  const today = dayISO(now);
  // `min`: the earliest date this person may look at.
  const check = (r) => validateRange(r, now) ?? (min && r.from < min ? 'rangeTooOld' : null);
  const error = draft && check(draft);
  const edit = (patch) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (!check(next)) onChange(next);
  };
  return (
    <div className="tp-period">
      <div className="sv-chips" role="group" aria-label={tr('history')}>
        {options.map((p) => <button key={p} type="button" className={!draft && value === p ? 'on' : ''} aria-pressed={!draft && value === p} onClick={() => { setDraft(null); onChange(p); }}>{tr(`p_${p}`)}</button>)}
        <button type="button" className={draft ? 'on' : ''} aria-pressed={!!draft} onClick={() => { if (draft) return; const d = { from: today, to: today }; setDraft(d); onChange(d); }}>{tr('p_custom')}</button>
      </div>
      {draft && (
        <div className="tp-range">
          <label>{tr('rangeFrom')}<input type="date" value={draft.from} min={min} max={today} aria-invalid={!!error} onChange={(e) => edit({ from: e.target.value })} /></label>
          <label>{tr('rangeTo')}<input type="date" value={draft.to} min={min} max={today} aria-invalid={!!error} onChange={(e) => edit({ to: e.target.value })} /></label>
          {error && <p className="tp-error" role="alert">{tr(`e_${error}`)}</p>}
        </div>
      )}
    </div>
  );
}
