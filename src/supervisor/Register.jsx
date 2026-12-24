import { useMemo, useState } from 'react';
import { Check, X, AlertTriangle } from 'lucide-react';
import AttendanceDay, { AttendanceRange } from './Attendance.jsx';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodRange, periodText, dayISO, addDays } from '../shared/period.js';
import { attendanceDay, dateKey } from '../shared/attendance.js';
import { roleCounts } from '../shared/register.js';
import { floorForDay } from './floor.js';
import { atHour, formatTime } from '../tailor/rules.js';

const ROLES = ['tailor', 'supervisor', 'helper'];

// Manual attendance (owner's change, 22 Dec 2026): the supervisor marks everyone present or absent by looking
// at the floor. Beside each mark is what the app recorded (Start), and a difference is flagged.
export function Register({ ctx, rows, dayStart, actions, selfId = null, onTimes }) {
  const { tr } = ctx;
  const [only, setOnly] = useState('all');
  const key = dateKey(dayStart);
  const taken = rows.filter((r) => r.register).length;
  const odd = rows.filter((r) => r.mismatch);
  const show = (r) => only === 'all' || (only === 'open' ? !r.register : r.mismatch);
  const app = (r) => (r.role === 'helper' ? tr('rg_noApp') : r.in ? tr('rg_started', { t: formatTime(r.in) }) : r.present ? tr('att_present') : tr('rg_notStarted'));
  return (
    <section className="tp-section sv-reg">
      <p className="tp-muted sv-small">{tr('rg_help')}</p>
      <div className="sv-chips" role="group" aria-label={tr('rg_title')}>
        {[['all', rows.length], ['open', rows.length - taken], ['odd', odd.length]].map(([k, n]) => (
          <button key={k} className={only === k ? 'on' : ''} aria-pressed={only === k} onClick={() => setOnly(k)}>{tr(`rg_f_${k}`)} <span className="ad-n">{n}</span></button>
        ))}
      </div>
      {!rows.some(show) && <p className="tp-muted">{tr(only === 'odd' ? 'rg_noOdd' : 'rg_allTaken')}</p>}
      {ROLES.map((role) => {
        const list = rows.filter((r) => r.role === role && show(r));
        if (!list.length) return null;
        return (
          <div key={role}>
            <h3 className="sv-h3">{tr(`r_${role}`)}</h3>
            <ul className="sv-reg-list">
              {list.map((r) => (
                <li key={r.id} className={r.mismatch ? 'is-odd' : ''}>
                  <span className="sv-reg-who"><b>{r.name}</b><small>{r.id}{r.machines?.[0] ? ` · ${r.machines[0]}` : ''} · {app(r)}</small></span>
                  {r.id === selfId ? <small className="sv-reg-own">{tr('rg_own')}</small> : (
                    <span className="sv-reg-btns" role="group" aria-label={r.name}>
                      <button type="button" className={r.register?.present === true ? 'on is-p' : ''} aria-pressed={r.register?.present === true} onClick={() => actions.markRegister(key, r, true)}><Check size={16} aria-hidden="true" /> {tr('att_present')}</button>
                      <button type="button" className={r.register?.present === false ? 'on is-a' : ''} aria-pressed={r.register?.present === false} onClick={() => actions.markRegister(key, r, false)}><X size={16} aria-hidden="true" /> {tr('att_absent')}</button>
                    </span>
                  )}
                  {r.mismatch && (
                    <p className="sv-reg-odd"><AlertTriangle size={15} aria-hidden="true" /> <span>{tr(`rg_${r.mismatch}`, { by: r.register.by })}</span>
                      {r.id !== selfId && <button type="button" className="tp-link" onClick={onTimes}>{tr('rg_fix')}</button>}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

// One day: the register and the times, as two views of the same people.
export function AttendanceViews({ ctx, rows, dayStart, now, actions, selfId = null, signIns = null }) {
  const { tr } = ctx;
  const [view, setView] = useState('register');
  const c = roleCounts(rows);
  const odd = rows.filter((r) => r.mismatch).length;
  const list = useMemo(() => [...rows].sort((a, b) => a.id.localeCompare(b.id)), [rows]);
  return (
    <>
      <div className="sv-reg-sum">
        <span className="sv-tsh"><b>T{c.T}</b> <b>S{c.S}</b> <b>H{c.H}</b></span>
        <span>{tr('rg_taken', { n: rows.filter((r) => r.register).length, t: rows.length })}</span>
        {odd > 0 && <span className="sv-reg-flag"><AlertTriangle size={15} aria-hidden="true" /> {tr('rg_oddN', { n: odd })}</span>}
      </div>
      <div className="sv-seg" role="tablist" aria-label={tr('attendance')}>
        {['register', 'times'].map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{tr(`rg_v_${v}`)}</button>)}
      </div>
      {view === 'register'
        ? <Register ctx={ctx} rows={list} dayStart={dayStart} actions={actions} selfId={selfId} onTimes={() => setView('times')} />
        : <AttendanceDay ctx={ctx} rows={rows} dayStart={dayStart} now={now} actions={actions} selfId={selfId} signIns={signIns} />}
    </>
  );
}

// Supervisor's Attendance tab: today, one day, or a range, going back up to 7 days.
export default function AttendanceTab({ ctx, now, floor, tailorState, overlay, jobsOn, actions, selfId }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('today');
  const range = periodRange(now, period);
  const single = range.days.length === 1;
  const rowsFor = (day) => attendanceDay(day, {
    now, floor: floorForDay(day, now, floor, jobsOn), tailorState, corrections: overlay.attendance ?? {}, moves: overlay.moves ?? [], staffShifts: overlay.staffShifts ?? {}, register: overlay.register ?? {},
  });
  const dayRows = useMemo(() => range.days.map(rowsFor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range.from, range.last, floor, tailorState, overlay.attendance, overlay.staffShifts, overlay.register]);
  const label = !single ? periodText(tr, lang, period) : range.startAgo === 0 ? tr('today')
    : new Date(range.from).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <>
      <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={['today', 'd7']} now={now} min={dayISO(addDays(atHour(now, 0), -7))} />
      <h2 className="ad-day-title">{label}</h2>
      {single
        ? <AttendanceViews key={range.from} ctx={ctx} rows={dayRows[0]} dayStart={range.from} now={now} actions={actions} selfId={selfId} />
        : <AttendanceRange ctx={ctx} dayRows={dayRows} />}
    </>
  );
}
