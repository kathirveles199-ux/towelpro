import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AttendanceViews } from '../supervisor/Register.jsx';
import { AttendanceRange } from '../supervisor/Attendance.jsx';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodRange, periodText, dayISO } from '../shared/period.js';
import { roleCounts } from '../shared/register.js';
import { attendanceDay } from '../shared/attendance.js';
import { floorForDay } from '../supervisor/floor.js';
import { serverSignIns } from '../shared/serverDays.js';
import { USES_SERVER } from '../shared/api.js';
import { demoSignIns } from '../shared/session.js';
import { atHour } from '../tailor/rules.js';

// A-11 to A-13: a month calendar (how many were present each day), then the chosen day in full.
export default function AdminAttendance({ ctx, now, floor, overlay, tailorState, actions, jobsOn }) {
  const { tr, lang } = ctx;
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const today = atHour(now, 0);
  const [month, setMonth] = useState(() => { const d = new Date(now); return { y: d.getFullYear(), m: d.getMonth() }; });
  // The dates shown below the calendar; a tap on the calendar picks that one day.
  const [period, setPeriod] = useState('today');
  const [taps, setTaps] = useState(0); // restarts the date boxes after a calendar tap
  const range = periodRange(now, period);
  const single = range.days.length === 1;
  const picked = range.from;
  const pick = (t) => { setPeriod(t === today ? 'today' : { from: dayISO(t), to: dayISO(t) }); setTaps((n) => n + 1); };
  const corrections = overlay.attendance ?? {};
  const rowsFor = (day) => attendanceDay(day, { now, floor: floorForDay(day, now, floor, jobsOn), tailorState, corrections, moves: overlay.moves ?? [], staffShifts: overlay.staffShifts ?? {}, register: overlay.register ?? {} });

  // Present count for every day of the month up to today.
  const days = useMemo(() => {
    const first = new Date(month.y, month.m, 1);
    const n = new Date(month.y, month.m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => {
      const t = new Date(month.y, month.m, i + 1).getTime();
      if (t > today) return { t, future: true };
      const rows = rowsFor(t);
      return { t, present: rows.filter((r) => r.present).length, total: rows.length, unmarked: rows.filter((r) => r.unmarked).length, odd: rows.filter((r) => r.mismatch).length, by: roleCounts(rows) };
    }).map((d, i) => ({ ...d, col: i === 0 ? ((first.getDay() + 6) % 7) + 1 : undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month.y, month.m, today, floor, corrections, overlay.staffShifts, overlay.register]);
  const dayRows = useMemo(() => range.days.map(rowsFor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range.from, range.last, floor, corrections, tailorState, overlay.staffShifts, overlay.register]);
  const monthName = new Date(month.y, month.m, 1).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
  const isThisMonth = month.y === new Date(now).getFullYear() && month.m === new Date(now).getMonth();
  const step = (k) => setMonth(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: 'short' }));

  return (
    <>
      <PeriodPicker key={taps} ctx={ctx} value={period} onChange={setPeriod} options={['today', 'd7', 'd30']} now={now} />
      <section className="tp-section ad-cal">
        <div className="ad-cal-head">
          <button type="button" className="tp-outline tp-icon" onClick={() => step(-1)} aria-label={tr('prevMonth')}><ChevronLeft size={18} aria-hidden="true" /></button>
          <h2>{monthName}</h2>
          <button type="button" className="tp-outline tp-icon" onClick={() => step(1)} disabled={isThisMonth} aria-label={tr('nextMonth')}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        <div className="ad-cal-grid" role="grid" aria-label={monthName}>
          {weekdays.map((w) => <span key={w} className="ad-cal-wd" aria-hidden="true">{w}</span>)}
          {days.map((d) => {
            const n = new Date(d.t).getDate();
            const on = !d.future && d.t >= range.from && d.t <= range.last;
            const full = !d.future && d.present === d.total;
            return (
              <button key={d.t} type="button" role="gridcell" style={d.col ? { gridColumnStart: d.col } : undefined} disabled={d.future}
                className={`ad-cal-day${on ? ' on' : ''}${d.t === today ? ' is-today' : ''}${d.unmarked ? ' has-unmarked' : ''}`}
                aria-selected={on} onClick={() => pick(d.t)}
                aria-label={d.future ? `${n}` : `${n}: ${tr('att_present')} ${d.present} / ${d.total}: ${tr('r_tailor')} ${d.by.T}, ${tr('r_supervisor')} ${d.by.S}, ${tr('r_helper')} ${d.by.H}${d.odd ? `, ${tr('rg_oddN', { n: d.odd })}` : ''}${d.unmarked ? `, ${tr('att_unmarked')} ${d.unmarked}` : ''}`}>
                <b>{n}</b>
                {!d.future && <small className={`ad-tsh${full ? ' is-full' : ''}`}><span>T{d.by.T}</span> <span>S{d.by.S}</span> <span>H{d.by.H}</span></small>}
                {d.odd > 0 && <i className="ad-cal-odd" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <p className="tp-muted sv-small ad-cal-legend">{tr('tshLegend')} · <i className="ad-cal-odd is-key" aria-hidden="true" /> {tr('rg_f_odd')}</p>
      </section>
      <h2 className="ad-day-title">{single ? new Date(picked).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) : periodText(tr, lang, period)}</h2>
      {single
        ? <AttendanceViews key={picked} ctx={ctx} rows={dayRows[0]} dayStart={picked} now={now} actions={actions} signIns={USES_SERVER ? serverSignIns : demoSignIns()} />
        : <AttendanceRange ctx={ctx} dayRows={dayRows} />}
    </>
  );
}
