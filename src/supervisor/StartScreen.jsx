import { Play } from 'lucide-react';
import { formatTime } from '../tailor/rules.js';
import { atHour } from '../tailor/rules.js';
import { shiftAt, shiftList } from '../shared/settings.js';

// Supervisors start their own shift (client's decision, 21 Dec 2026): after signing in they see the clock
// and their shift, and press Start before they work. Start is their in time for attendance.
// `own` = today's record ({ in, out }) if they started earlier today.
export default function StartScreen({ ctx, now, name, shiftId = 'D', own, onStart }) {
  const { tr, lang } = ctx;
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const occ = shiftAt(now, shiftId);
  const named = shiftList().length > 1 ? shiftList().find((s) => s.id === shiftId)?.name : null;
  const hour = (h) => new Date(atHour(now, h)).toLocaleTimeString(loc, { hour: 'numeric', hour12: true });
  const clock = new Date(now).toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit', hour12: true });
  const [hm, ap] = clock.split(/\s(?=[^\s]+$)/);
  const date = new Date(now).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
  const ended = own?.out;
  return (
    <section className="tp-section sv-start" aria-labelledby="sv-start-h">
      <p className="sv-start-who">{name}</p>
      <h1 id="sv-start-h" className="sr-only">{tr('st_title')}</h1>
      <p className="sv-start-clock" aria-live="off"><b>{hm}</b>{ap && <small>{ap}</small>}</p>
      <p className="sv-start-date">{date}</p>
      <p className="sv-start-shift">{named ? tr('st_shift', { name: named, from: hour(occ.startHour), to: hour(occ.endHour) }) : tr('shift', { from: hour(occ.startHour), to: hour(occ.endHour) })}</p>
      {ended
        ? <p className="sv-start-hint">{tr('st_ended', { t: formatTime(own.out) })} {tr('st_endedHint')}</p>
        : <p className="sv-start-hint">{tr('st_hint')}</p>}
      <button className="tp-primary sv-start-btn" onClick={onStart}>
        <Play size={26} aria-hidden="true" /> {ended ? tr('st_startAgain') : tr('st_start')}
      </button>
    </section>
  );
}
