import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Floor from '../supervisor/Floor.jsx';
import TailorSheet from '../supervisor/TailorSheet.jsx';
import { floorOnDay } from './rules.js';
import { atHour, HOUR_MS } from '../tailor/rules.js';

const DAY_MS = 24 * HOUR_MS;
const MAX_BACK = 30; // SAMPLE: the demo keeps 30 days of invented history.
const iso = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// A-02: the supervisor's Production Floor, plus any earlier day (read-only).
// jobsOn(daysAgo): the orders active that day (several at once since 20 Dec 2026).
export default function FloorHistory({ ctx, floor, now, actions, jobs, jobsOn, admin }) {
  const { tr, lang } = ctx;
  const [back, setBack] = useState(0); // days before today
  const [openId, setOpenId] = useState(null); // a tailor on an earlier day
  const today0 = atHour(now, 0);
  const dayStart = today0 - back * DAY_MS;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (back === 0 ? floor : floorOnDay(dayStart, jobsOn(back), now)), [back, floor, dayStart]);
  const label = back === 0 ? tr('today')
    : new Date(dayStart).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  const head = (
    <div className="ad-day">
      <span className="ad-day-label">{tr('day')}</span>
      <div className="ad-day-step">
        <button type="button" className="tp-outline tp-icon" disabled={back >= MAX_BACK} onClick={() => setBack(back + 1)} aria-label={tr('prevDay')}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <input type="date" value={iso(dayStart)} min={iso(today0 - MAX_BACK * DAY_MS)} max={iso(today0)} aria-label={tr('day')}
          onChange={(e) => {
            if (!e.target.value) return;
            const [y, m, d] = e.target.value.split('-').map(Number);
            const n = Math.round((today0 - new Date(y, m - 1, d).getTime()) / DAY_MS);
            setBack(Math.max(0, Math.min(MAX_BACK, n)));
          }} />
        <button type="button" className="tp-outline tp-icon" disabled={back === 0} onClick={() => setBack(back - 1)} aria-label={tr('nextDay')}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        {back > 0 && <button type="button" className="tp-link" onClick={() => setBack(0)}>{tr('today')}</button>}
      </div>
      <p className="ad-day-sum"><b>{label}</b> · {tr('bill')} {(back === 0 ? jobsOn(0) : jobsOn(back)).map((j) => j.billNo).join(', ') || '—'}{back > 0 && <> · {tr('historyNote')}</>}</p>
    </div>
  );

  const open = shown.find((x) => x.id === openId);
  const dayActions = back === 0 ? actions : { ...actions, open: (id) => setOpenId(id) };
  // key: reset the hour filter when the day changes.
  return (
    <>
      <Floor key={back} ctx={ctx} floor={shown} now={back === 0 ? now : dayStart + 21 * HOUR_MS} actions={dayActions} readOnly={back > 0} head={head} />
      {back > 0 && open && (
        <TailorSheet ctx={ctx} tailor={open} approveMode={false} readOnly jobs={admin.jobs} onApprove={() => {}} onClose={() => setOpenId(null)}
          moves={[]} nameOf={(id) => shown.find((x) => x.id === id)?.name ?? id} onChangeMachine={null} />
      )}
    </>
  );
}
