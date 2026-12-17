import { SCHEDULE, atHour } from '../tailor/rules.js';

// Today's date and the shift, shown in the header (same as tailor mode).
export default function ShiftInfo({ tr, lang, now }) {
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const date = new Date(now).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const t = (h) => new Date(atHour(now, h)).toLocaleTimeString(loc, { hour: 'numeric', hour12: true });
  return (
    <div className="tp-when">
      <b>{date}</b>
      <span>{tr('shift', { from: t(SCHEDULE.startHour), to: t(SCHEDULE.endHour) })}</span>
    </div>
  );
}
