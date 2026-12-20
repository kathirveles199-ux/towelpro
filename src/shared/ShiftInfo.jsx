import { atHour } from '../tailor/rules.js';
import { shiftList, currentShift } from './settings.js';

// Today's date and the shift running now (named shifts since 20 Dec 2026), shown in the header.
export default function ShiftInfo({ tr, lang, now }) {
  const cur = currentShift(now);
  const named = shiftList().length > 1;
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const date = new Date(now).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const t = (h) => new Date(atHour(now, h)).toLocaleTimeString(loc, { hour: 'numeric', hour12: true });
  return (
    <div className="tp-when">
      <b>{date}</b>
      <span>{named ? `${cur.name} · ` : ''}{tr('shift', { from: t(cur.occ.startHour), to: t(cur.occ.endHour) })}</span>
    </div>
  );
}
