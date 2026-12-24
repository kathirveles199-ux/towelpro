import { useState } from 'react';
import { Pencil, UserCheck } from 'lucide-react';
import Sheet from './Sheet.jsx';
import { toHHMM, validateCorrection, dateKey } from '../shared/attendance.js';
import { shiftOnDay, people } from '../shared/settings.js';
import { formatTime } from '../tailor/rules.js';

const ROLES = ['all', 'tailor', 'helper', 'supervisor'];
const hrs = (ms) => (ms ? `${Math.floor(ms / 3600000)}h ${String(Math.round((ms % 3600000) / 60000)).padStart(2, '0')}m` : '—');

// One day's attendance (A-12, S-16, S-17): who came, in and out, total and working hours, machine.
// The supervisor and the owner can mark someone present or absent and correct times; each change is kept.
export default function AttendanceDay({ ctx, rows, dayStart, now, actions, canEdit = true, selfId = null, signIns = null }) {
  const { tr, lang } = ctx;
  const [role, setRole] = useState('all');
  const [edit, setEdit] = useState(null);
  const future = dayStart > now;
  const shown = rows.filter((r) => role === 'all' || r.role === role);
  const present = rows.filter((r) => r.present).length;
  const unmarked = rows.filter((r) => r.unmarked).length;
  const working = rows.reduce((a, r) => a + (r.workingMs ?? 0), 0);
  // App sign-ins of that day, for the admin only: each as "in – out".
  const appTimes = (id) => (signIns ?? []).filter((s) => s.id === id && dateKey(s.in) === dateKey(dayStart));
  const label = (r) => (r.present ? tr('att_present') : r.unmarked ? tr('att_unmarked') : tr('att_absent'));

  return (
    <section className="tp-section sv-att">
      <dl className="sv-sum sv-sum4">
        <div className="ok"><dt>{tr('att_present')}</dt><dd>{present}<small>/{rows.length}</small></dd></div>
        <div><dt>{tr('att_unmarked')}</dt><dd>{unmarked}</dd></div>
        <div><dt>{tr('att_forgot')}</dt><dd>{rows.filter((r) => r.outAuto).length}</dd></div>
        <div><dt>{tr('att_workingTotal')}</dt><dd>{hrs(working)}</dd></div>
      </dl>
      <div className="sv-chips" role="group" aria-label={tr('role')}>
        {ROLES.map((r) => <button key={r} className={role === r ? 'on' : ''} aria-pressed={role === r} onClick={() => setRole(r)}>{tr(`r_${r}`)}</button>)}
      </div>
      {future ? <p className="tp-muted">{tr('att_future')}</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table sv-att-table">
            <thead>
              <tr>
                <th scope="col">{tr('name')}</th><th scope="col">{tr('att_status')}</th><th scope="col">{tr('att_in')}</th><th scope="col">{tr('att_out')}</th>
                <th scope="col" className="num">{tr('att_total')}</th><th scope="col" className="num">{tr('att_working')}</th><th scope="col" className="num">{tr('att_overtime')}</th><th scope="col">{tr('machineCol')}</th>
                {signIns && <th scope="col">{tr('att_app')}</th>}
                {canEdit && <th scope="col"><span className="sr-only">{tr('edit')}</span></th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className={r.present ? '' : r.unmarked ? 'is-unmarked' : 'is-absent'}>
                  <th scope="row"><b>{r.name}</b><small>{r.id} · {tr(`r_${r.role}`)}</small></th>
                  <td>
                    <span className={`sv-att-st is-${r.present ? 'present' : r.unmarked ? 'unmarked' : 'absent'}`}>{label(r)}</span>
                    {r.mismatch && <small className="sv-reg-flag">{tr('rg_f_odd')}</small>}
                    {r.corrected && <small className="sv-att-fix">{tr('att_correctedBy', { by: r.corrected.by, t: formatTime(r.corrected.at) })}</small>}
                  </td>
                  <td>{r.in ? formatTime(r.in) : '—'}</td>
                  <td>{r.out ? formatTime(r.out) : r.present ? <i className="tp-muted">{tr('att_still')}</i> : '—'}
                    {r.outAuto && <small className="sv-att-auto">{tr('att_auto')}</small>}</td>
                  <td className="num">{r.present ? hrs(r.totalMs) : '—'}</td>
                  <td className="num">{r.present ? hrs(r.workingMs) : '—'}</td>
                  <td className="num">{r.overtimeMs ? hrs(r.overtimeMs) : '—'}</td>
                  <td>{r.machines?.length ? r.machines.join(', ') : '—'}</td>
                  {signIns && (
                    <td>{appTimes(r.id).length ? appTimes(r.id).map((s) => (
                      <small key={s.in} className="sv-att-app">{formatTime(s.in)} – {s.out ? formatTime(s.out) : <i className="tp-muted">{tr('att_noOut')}</i>}</small>
                    )) : '—'}</td>
                  )}
                  {canEdit && r.id === selfId && <td><small className="tp-muted">{tr('att_ownByOwner')}</small></td>}
                  {canEdit && r.id !== selfId && (
                    <td>
                      <button type="button" className={r.unmarked ? 'tp-primary sv-att-btn' : 'tp-link sv-att-btn'} onClick={() => setEdit(r)}
                        aria-label={`${r.unmarked ? tr('att_mark') : tr('att_correct')}: ${r.name}`}>
                        {r.unmarked ? <><UserCheck size={16} aria-hidden="true" /> {tr('att_mark')}</> : <><Pencil size={14} aria-hidden="true" /> {tr('att_correct')}</>}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="tp-muted sv-small">{tr('att_help')}</p>
      {edit && (
        <CorrectSheet ctx={ctx} row={edit} dayStart={dayStart} lang={lang} onClose={() => setEdit(null)}
          onSave={(form) => { actions.markAttendance(dateKey(dayStart), edit, form); setEdit(null); }} />
      )}
    </section>
  );
}

// Several days: each person's days and hours added up (owner's request, 23 Dec 2026).
export function AttendanceRange({ ctx, dayRows }) {
  const { tr } = ctx;
  const [role, setRole] = useState('all');
  const by = new Map();
  for (const rows of dayRows) {
    for (const r of rows) {
      const p = by.get(r.id) ?? { id: r.id, name: r.name, role: r.role, present: 0, absent: 0, unmarked: 0, working: 0, overtime: 0 };
      p[r.present ? 'present' : r.unmarked ? 'unmarked' : 'absent'] += 1;
      p.working += r.workingMs ?? 0; p.overtime += r.overtimeMs ?? 0;
      by.set(r.id, p);
    }
  }
  const shown = [...by.values()].filter((p) => role === 'all' || p.role === role).sort((a, b) => a.id.localeCompare(b.id));
  return (
    <section className="tp-section sv-att">
      <div className="sv-chips" role="group" aria-label={tr('role')}>
        {ROLES.map((r) => <button key={r} className={role === r ? 'on' : ''} aria-pressed={role === r} onClick={() => setRole(r)}>{tr(`r_${r}`)}</button>)}
      </div>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead><tr>
            <th scope="col">{tr('name')}</th><th scope="col" className="num">{tr('att_present')}</th><th scope="col" className="num">{tr('att_absent')}</th>
            <th scope="col" className="num">{tr('att_unmarked')}</th><th scope="col" className="num">{tr('att_working')}</th><th scope="col" className="num">{tr('att_overtime')}</th>
          </tr></thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}><th scope="row"><b>{p.name}</b><small>{p.id} · {tr(`r_${p.role}`)}</small></th>
                <td className="num">{p.present}</td><td className="num">{p.absent}</td><td className="num">{p.unmarked}</td>
                <td className="num">{hrs(p.working)}</td><td className="num">{hrs(p.overtime)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CorrectSheet({ ctx, row, dayStart, onClose, onSave }) {
  const { tr, lang } = ctx;
  const [f, setF] = useState({
    present: row.unmarked ? true : row.present,
    in: row.in ? toHHMM(row.in) : (row.unmarked ? `${String(shiftOnDay(dayStart, people().find((x) => x.id === row.id)?.shiftId ?? 'D').startHour).padStart(2, '0')}:00` : ''),
    out: row.out && !row.outAuto ? toHHMM(row.out) : '',
    note: '',
  });
  const [errors, setErrors] = useState({});
  const set = (patch) => { const n = { ...f, ...patch }; setF(n); setErrors({}); };
  const day = new Date(dayStart).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const history = row.corrected?.history ?? [];
  function submit() {
    // A night shift's out time can be the next morning (earlier on the clock than the in time).
    const sh = shiftOnDay(dayStart, people().find((x) => x.id === row.id)?.shiftId ?? 'D');
    const e = validateCorrection(f, sh.endHour <= sh.startHour);
    setErrors(e);
    if (Object.keys(e).length) return;
    onSave(f);
  }
  return (
    <Sheet title={`${row.name} · ${row.id}`} sub={`${day} · ${tr(`r_${row.role}`)}`} onClose={onClose} onSubmit={submit} closeLabel={tr('close')}>
      <div className="ad-form">
        <div className="sv-seg" role="radiogroup" aria-label={tr('att_status')}>
          <button type="button" role="radio" aria-checked={f.present} className={f.present ? 'on' : ''} onClick={() => set({ present: true, in: f.in || '09:00' })}>{tr('att_present')}</button>
          <button type="button" role="radio" aria-checked={!f.present} className={!f.present ? 'on' : ''} onClick={() => set({ present: false })}>{tr('att_absent')}</button>
        </div>
        {f.present && (
          <div className="ad-fields ad-fields2">
            <label>{tr('att_in')}
              <input type="time" value={f.in} onChange={(e) => set({ in: e.target.value })} aria-invalid={!!errors.in} />
              {errors.in && <span className="tp-error">{tr(`e_${errors.in}`)}</span>}
            </label>
            <label>{tr('att_out')} <small>({tr('att_outHelp')})</small>
              <input type="time" value={f.out} onChange={(e) => set({ out: e.target.value })} aria-invalid={!!errors.out} />
              {errors.out && <span className="tp-error">{tr(`e_${errors.out}`)}</span>}
            </label>
          </div>
        )}
        {row.outAuto && <p className="sv-waiting">{tr('att_autoHelp')}</p>}
        <label>{tr('att_note')} <small>({tr('optional')})</small>
          <input value={f.note} onChange={(e) => set({ note: e.target.value.slice(0, 120) })} placeholder={tr('att_notePh')} />
        </label>
        {history.length > 0 && (
          <>
            <h3 className="sv-h3">{tr('att_history')}</h3>
            <ul className="sv-hist">
              {history.map((h, i) => (
                <li key={i}><span className="sv-hist-when">{h.by ? tr('att_correctedBy', { by: h.by, t: formatTime(h.at) }) : tr('att_original')}</span>
                  <span>{h.present ? `${h.in ?? '—'} – ${h.out ?? '—'}` : tr('att_absent')}</span></li>
              ))}
            </ul>
          </>
        )}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('att_save')}</button>
        </div>
      </div>
    </Sheet>
  );
}
