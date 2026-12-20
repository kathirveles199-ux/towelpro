import { shiftAt } from '../shared/settings.js';
import { hourShort } from '../tailor/rules.js';

// Choose which shift a screen shows (named shifts, client's decision 20 Dec 2026). Hidden with one shift.
export default function ShiftChips({ ctx, shifts, value, onChange, now }) {
  const { tr } = ctx;
  if (shifts.length < 2) return null;
  return (
    <div className="sv-chips sv-shift-chips" role="group" aria-label={tr('shiftFilter')}>
      {shifts.map((x) => {
        const o = shiftAt(now, x.id);
        return (
          <button key={x.id} className={value === x.id ? 'on' : ''} aria-pressed={value === x.id} onClick={() => onChange(x.id)}>
            {x.name}<small>{hourShort(o.startHour)}–{hourShort(o.endHour)}</small>
          </button>
        );
      })}
    </div>
  );
}
