import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import AttendanceDay from '../supervisor/Attendance.jsx';
import { attendanceDay, dateKey } from '../shared/attendance.js';
import { floorForDay } from '../supervisor/floor.js';
import { atHour } from '../tailor/rules.js';

// A-11 to A-13: a month calendar (how many were present each day), then the chosen day in full.
export default function AdminAttendance({ ctx, now, floor, overlay, tailorState, actions, jobsOn }) {
  const { tr, lang } = ctx;
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const today = atHour(now, 0);
  const [month, setMonth] = useState(() => { const d = new Date(now); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [picked, setPicked] = useState(today);
  const corrections = overlay.attendance ?? {};
  const rowsFor = (day) => attendanceDay(day, { now, floor: floorForDay(day, now, floor, jobsOn), tailorState, corrections, moves: overlay.moves ?? [], staffShifts: overlay.staffShifts ?? {} });

  // Present count for every day of the month up to today.
  const days = useMemo(() => {
    const first = new Date(month.y, month.m, 1);
    const n = new Date(month.y, month.m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => {
      const t = new Date(month.y, month.m, i + 1).getTime();
      if (t > today) return { t, future: true };
      const rows = rowsFor(t);
      return { t, present: rows.filter((r) => r.present).length, total: rows.length, unmarked: rows.filter((r) => r.unmarked).length };
    }).map((d, i) => ({ ...d, col: i === 0 ? ((first.getDay() + 6) % 7) + 1 : undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month.y, month.m, today, floor, corrections, overlay.staffShifts]);
  const rows = useMemo(() => rowsFor(picked),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, floor, corrections, tailorState, overlay.staffShifts]);

  const monthName = new Date(month.y, month.m, 1).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
  const isThisMonth = month.y === new Date(now).getFullYear() && month.m === new Date(now).getMonth();
  const step = (k) => setMonth(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: 'short' }));

  return (
    <>
      <section className="tp-section ad-cal">
        <div className="ad-cal-head">
          <button type="button" className="tp-outline tp-icon" onClick={() => step(-1)} aria-label={tr('prevMonth')}><ChevronLeft size={18} aria-hidden="true" /></button>
          <h2>{monthName}</h2>
          <button type="button" className="tp-outline tp-icon" onClick={() => step(1)} disabled={isThisMonth} aria-label={tr('nextMonth')}><ChevronRight size={18} aria-hidden="true" /></button>
          <input type="date" className="ad-cal-pick" value={dateKey(picked)} max={dateKey(today)} aria-label={tr('pickDate')}
            onChange={(e) => {
              if (!e.target.value) return;
              const [y, m, d] = e.target.value.split('-').map(Number);
              setPicked(new Date(y, m - 1, d).getTime()); setMonth({ y, m: m - 1 });
            }} />
        </div>
        <div className="ad-cal-grid" role="grid" aria-label={monthName}>
          {weekdays.map((w) => <span key={w} className="ad-cal-wd" aria-hidden="true">{w}</span>)}
          {days.map((d) => {
            const n = new Date(d.t).getDate();
            const on = d.t === picked;
            const full = !d.future && d.present === d.total;
            return (
              <button key={d.t} type="button" role="gridcell" style={d.col ? { gridColumnStart: d.col } : undefined} disabled={d.future}
                className={`ad-cal-day${on ? ' on' : ''}${d.t === today ? ' is-today' : ''}${d.unmarked ? ' has-unmarked' : ''}`}
                aria-selected={on} onClick={() => setPicked(d.t)}
                aria-label={d.future ? `${n}` : `${n}: ${tr('att_present')} ${d.present} / ${d.total}${d.unmarked ? `, ${tr('att_unmarked')} ${d.unmarked}` : ''}`}>
                <b>{n}</b>
                {!d.future && <small className={full ? 'is-full' : ''}>{d.present}/{d.total}</small>}
              </button>
            );
          })}
        </div>
      </section>
      <h2 className="ad-day-title">{new Date(picked).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      <AttendanceDay key={picked} ctx={ctx} rows={rows} dayStart={picked} now={now} actions={actions} />
    </>
  );
}
