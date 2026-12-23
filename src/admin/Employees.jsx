import { useMemo, useState } from 'react';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodText } from '../shared/period.js';
import { Plus, LayoutGrid, List, Search, Phone } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import PhotoPicker, { Avatar } from './PhotoPicker.jsx';
import { formatRupees, formatRate, stitchLabel } from '../tailor/rules.js';
import { staffList, employeeCard, nextId, validateEmployee, addEmployee, ROLE_PREFIX } from './rules.js';

// Helpers: daily wage; supervisors: monthly salary; tailors: per piece (21 Dec 2026).
export function payText(tr, money, pay) {
  if (!pay) return tr('notHelper');
  if (!pay.paise) return tr('wageNotSet');
  return tr(pay.per === 'day' ? 'perDay' : 'perMonth', { a: money(pay.paise) });
}
const earnedText = (tr, money, c) => (c.role === 'tailor' ? money(c.earningsPaise) : c.wageEarnedPaise != null ? tr('wageEarned', { a: money(c.wageEarnedPaise), n: c.presentDays }) : '—');

const PERIODS = ['today', 'd7', 'd30'];
const isoDay = (t) => { const x = new Date(t); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';

const ROLES = ['all', 'tailor', 'helper', 'supervisor'];

// A-09 + A-10: everyone on the payroll, one card each with the 9 agreed items for the chosen period.
export default function Employees({ ctx, floor, now, overlay, store, save, by, admin, onToast }) {
  const { tr, lang } = ctx;
  const [view, setView] = useState('grid');
  // Factory build: earlier days are not read from the server yet, so only today is shown.
  const [period, setPeriod] = useState(USES_SERVER ? 'today' : 'd7');
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const staff = staffList(store);
  const activeStaff = staff.filter((e) => e.active !== false); // deactivated people are listed in Settings → People
  const cards = useMemo(() => activeStaff.map((e) => employeeCard(e, floor, now, period, overlay, admin.jobs)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.employees, store.settings, floor, period, Math.floor(now / 60000)]);
  const needle = q.trim().toLowerCase();
  const shown = cards.filter((c) => (role === 'all' || c.role === role) && (!needle || c.name.toLowerCase().includes(needle) || c.id.toLowerCase().includes(needle)));
  const open = cards.find((c) => c.id === openId);
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const money = (p) => formatRupees(p, lang);

  return (
    <>
      <section className="tp-section ad-toolbar ad-emp-bar">
        <div className="ad-bar-row">
          <div className="sv-seg ad-view" role="radiogroup" aria-label={`${tr('grid')} / ${tr('list')}`}>
            <button type="button" role="radio" aria-checked={view === 'grid'} className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}><LayoutGrid size={16} aria-hidden="true" /> {tr('grid')}</button>
            <button type="button" role="radio" aria-checked={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}><List size={16} aria-hidden="true" /> {tr('list')}</button>
          </div>
          {!USES_SERVER && <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={PERIODS} now={now} />}
          <button className="tp-primary ad-push" onClick={() => setCreating(true)}><Plus size={18} aria-hidden="true" /> {tr('createEmployee')}</button>
        </div>
        <div className="ad-bar-row">
          <label className="ad-search"><Search size={16} aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('search')} aria-label={tr('search')} />
          </label>
          <div className="sv-chips" role="group" aria-label={tr('role')}>
            {ROLES.map((r) => (
              <button key={r} className={role === r ? 'on' : ''} aria-pressed={role === r} onClick={() => setRole(r)}>
                {tr(`r_${r}`)} <span className="ad-n">{r === 'all' ? cards.length : cards.filter((c) => c.role === r).length}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {shown.length === 0 ? <p className="tp-section tp-muted">{tr('noEmployees')}</p> : view === 'grid' ? (
        <ul className="ad-emps">
          {shown.map((c) => <EmpCard key={c.id} ctx={ctx} c={c} fmt={fmt} money={money} onDetails={() => setOpenId(c.id)} />)}
        </ul>
      ) : (
        <section className="tp-section">
          <div className="ad-table-wrap">
            <table className="ad-table ad-elist">
              <thead>
                <tr>
                  <th scope="col">{tr('name')}</th><th scope="col">{tr('role')}</th><th scope="col">{tr('phone')}</th>
                  <th scope="col" className="num">{tr('presentDays')}</th><th scope="col" className="num">{tr('submitted')}</th>
                  <th scope="col" className="num">{tr('approved')}</th><th scope="col" className="num">{tr('earnings')}</th>
                  <th scope="col">{tr('machinesWorked')}</th><th scope="col" className="num">{tr('repairs')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <th scope="row"><button type="button" className="ad-mbtn" onClick={() => setOpenId(c.id)}><b>{c.name}</b><small>{c.id}</small></button></th>
                    <td>{tr(`r_${c.role}`)}</td>
                    <td>{c.phone ?? tr('noPhone')}</td>
                    <td className="num">{c.role === 'helper' ? <>{fmt(c.presentDays)}<sup title={tr('attendanceBySupervisor')}>*</sup></> : fmt(c.presentDays)}</td>
                    <td className="num">{c.role === 'tailor' ? fmt(c.submitted) : '—'}</td>
                    <td className="num">{c.role === 'tailor' ? fmt(c.approved) : '—'}</td>
                    <td className="num">{c.role === 'helper' ? earnedText(tr, money, c) : c.role === 'tailor' ? money(c.earningsPaise) : payText(tr, money, c.pay)}</td>
                    <td>{c.machines.join(', ') || '—'}</td>
                    <td className="num">{c.repairs.length || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tp-muted sv-small">* {tr('attendanceBySupervisor')}</p>
        </section>
      )}

      {open && <EmpDetail ctx={ctx} c={open} period={period} fmt={fmt} money={money} onClose={() => setOpenId(null)} />}
      {creating && (
        <CreateEmployee ctx={ctx} staff={staff} onClose={() => setCreating(false)}
          onSave={async (d) => {
            const name = d.name.trim(), id = d.id.trim().toUpperCase();
            if (USES_SERVER) {
              const r = await send('POST', '/api/setup', { action: 'addEmployee', args: { d } });
              if (!r.ok) { onToast(tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved')); return; }
              onToast(tr('employeeSaved', { name, id }));
            } else save(addEmployee(store, d, staff, now, by), tr('employeeSaved', { name, id }));
            setCreating(false); setRole('all'); setQ('');
          }} />
      )}
    </>
  );
}

// The 9 items (A-10). Bonus is a later phase, so it is shown as such rather than hidden.
function EmpCard({ ctx, c, fmt, money, onDetails }) {
  const { tr, lang } = ctx;
  const tailor = c.role === 'tailor';
  const rates = uniqueRates(c);
  const repairCost = c.repairs.reduce((a, r) => a + (r.costPaise ?? 0), 0);
  return (
    <li className={`ad-emp is-${c.role}`}>
      <div className="ad-emp-head">
        <Avatar name={c.name} photo={c.photo} size={48} />
        <div className="ad-emp-who">
          <h2>{c.name}</h2>
          <p>{c.id} · {c.designation || tr(`r_${c.role}`)}{c.phone && <> · <Phone size={12} aria-hidden="true" /> {c.phone}</>}</p>
          {c.joinedOn && <p>{tr('joinedOn', { d: new Date(`${c.joinedOn}T00:00`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>}
        </div>
        <span className={`ad-tag${c.sample ? '' : ' is-new'}`}>{c.sample ? tr('sampleEmployee') : tr('newTag')}</span>
      </div>
      <dl className="ad-emp-items">
        <div><dt>{tr('presentDays')}</dt><dd>{fmt(c.presentDays)}{c.role === 'helper' && <small>{tr('attendanceBySupervisor')}</small>}{c.role === 'supervisor' && <small>{tr('attendanceOwnStart')}</small>}</dd></div>
        <div><dt>{tr('piecesStitched')}</dt><dd>{tailor ? (c.submitted ? tr('submittedApproved', { s: fmt(c.submitted), a: fmt(c.approved) }) : tr('noWorkYet')) : '—'}</dd></div>
        <div><dt>{tr('ratesWorked')}</dt><dd>{tailor && rates.length ? (
          <ul className="ad-rgroup">{rates.map((g) => <li key={g.stitch}><span>{stitchLabel(g.stitch, lang)}</span> {g.rates.map((p) => formatRate(p, lang)).join(', ')}</li>)}</ul>
        ) : '—'}</dd></div>
        <div className="is-later"><dt>{tr('bonus')}</dt><dd>{tr('laterPhase')}</dd></div>
        <div><dt>{tr('helperSalary')}</dt><dd>{payText(tr, money, c.pay)}</dd></div>
        <div className="is-strong"><dt>{tr('earnings')}</dt><dd>{earnedText(tr, money, c)}{c.role === 'helper' && c.wageEarnedPaise != null && <small>{tr('wageNote')}</small>}</dd></div>
        <div><dt>{tr('machinesWorked')}</dt><dd>{c.machines.join(', ') || '—'}</dd></div>
        <div><dt>{tr('repairsInfo')}</dt><dd>{c.repairs.length ? tr('repairsN', { n: c.repairs.length, c: money(repairCost) }) : tr('noRepairs')}</dd></div>
      </dl>
      {tailor && c.perDay.length > 0 && <button type="button" className="tp-outline ad-emp-more" onClick={onDetails}>{tr('details')}</button>}
    </li>
  );
}

// Rates worked in the period, grouped by stitch size (a size can carry different rates on different orders).
function uniqueRates(c) {
  const m = new Map();
  for (const d of c.perDay) for (const r of d.rates) m.set(r.stitch, new Set([...(m.get(r.stitch) ?? []), r.ratePaise]));
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([stitch, set]) => ({ stitch, rates: [...set].sort((x, y) => x - y) }));
}

// "with Details" / "details by date" for items 3, 4 and 7.
function EmpDetail({ ctx, c, period, fmt, money, onClose }) {
  const { tr, lang } = ctx;
  const day = (t) => new Date(t).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <Sheet title={`${c.name} · ${c.id}`} sub={`${tr(`r_${c.role}`)} · ${periodText(tr, lang, period)}`} onClose={onClose} closeLabel={tr('close')} wide>
      <dl className="sv-sum sv-sum4">
        <div><dt>{tr('presentDays')}</dt><dd>{fmt(c.presentDays)}</dd></div>
        <div><dt>{tr('submitted')}</dt><dd>{fmt(c.submitted)}</dd></div>
        <div className="ok"><dt>{tr('approved')}</dt><dd>{fmt(c.approved)}</dd></div>
        <div><dt>{tr('earnings')}</dt><dd>{money(c.earningsPaise)}</dd></div>
      </dl>
      <h3 className="sv-h3">{tr('dayByDay')}</h3>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr><th scope="col">{tr('date')}</th><th scope="col" className="num">{tr('submitted')}</th><th scope="col" className="num">{tr('approved')}</th>
              <th scope="col" className="num">{tr('returned')}</th><th scope="col">{tr('ratesWorked')}</th><th scope="col" className="num">{tr('earnings')}</th></tr>
          </thead>
          <tbody>
            {c.perDay.map((d) => (
              <tr key={d.date}>
                <th scope="row">{day(d.date)}</th>
                <td className="num">{fmt(d.submitted)}</td><td className="num">{fmt(d.approved)}</td><td className="num">{fmt(d.returned)}</td>
                <td>{d.rates.map((r) => `${stitchLabel(r.stitch, lang)} ${formatRate(r.ratePaise, lang)} × ${fmt(r.pieces)}`).join(' · ')}</td>
                <td className="num">{money(d.earningsPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="sv-h3">{tr('repairsInfo')}</h3>
      {c.repairs.length === 0 ? <p className="tp-muted">{tr('noRepairs')}</p> : (
        <ul className="sv-hist">
          {c.repairs.map((r) => (
            <li key={r.id ?? `${r.machine}-${r.at}`} className="is-repair">
              <span className="sv-hist-when">{day(r.at)}</span>
              <span>{r.machine} · {r.status === 'open' ? tr('stillOpen') : r.costPaise ? money(r.costPaise) : tr('noCharge')}{r.note && <small> · {r.note}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function CreateEmployee({ ctx, staff, onClose, onSave }) {
  const { tr } = ctx;
  const today = isoDay(Date.now());
  const [d, setD] = useState(() => ({ name: '', role: 'tailor', id: nextId(staff, 'tailor'), pin: '', phone: '', salary: '', joinedOn: today, designation: '', photo: '', today }));
  const [idTouched, setIdTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [tried, setTried] = useState(false);
  const set = (patch) => { const next = { ...d, ...patch }; setD(next); if (tried) setErrors(validateEmployee(next, staff)); };
  const err = (k) => errors[k] && <span className="tp-error" id={`ee-${k}`}>{tr(`e_${errors[k]}`, { p: ROLE_PREFIX[d.role] })}</span>;
  const inv = (k) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `ee-${k}` : undefined });

  function submit() {
    const e = validateEmployee(d, staff);
    setTried(true); setErrors(e);
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('.ad-form [aria-invalid="true"]')?.focus(), 0); return; }
    onSave(d);
  }

  return (
    <Sheet title={tr('createEmployee')} onClose={onClose} onSubmit={submit} closeLabel={tr('close')}>
      <div className="ad-form">
        <div className="sv-seg sv-seg3" role="radiogroup" aria-label={tr('role')}>
          {['tailor', 'helper', 'supervisor'].map((r) => (
            <button key={r} type="button" role="radio" aria-checked={d.role === r} className={d.role === r ? 'on' : ''}
              onClick={() => set({ role: r, ...(idTouched ? {} : { id: nextId(staff, r) }) })}>{tr(`r_${r}`)}</button>
          ))}
        </div>
        <div className="ad-fields ad-fields2">
          <label className="ad-span2">{tr('name')}
            <input value={d.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" {...inv('name')} />
            {err('name')}
          </label>
          <div className="ad-span2"><PhotoPicker ctx={ctx} value={d.photo} name={d.name} onChange={(photo) => set({ photo })} />{err('photo')}</div>
          <label>{tr('designation')} <small>({tr('optional')})</small>
            <input value={d.designation} maxLength={30} placeholder={tr(`desigPh_${d.role}`)} onChange={(e) => set({ designation: e.target.value })} {...inv('designation')} />
            {err('designation')}
          </label>
          <label>{tr('joiningDate')}
            <input type="date" value={d.joinedOn} max={today} onChange={(e) => set({ joinedOn: e.target.value })} {...inv('joinedOn')} />
            {err('joinedOn')}
          </label>
          <label>{tr('idLabel')} <small>({tr('idHelp')})</small>
            <input value={d.id} onChange={(e) => { setIdTouched(true); set({ id: e.target.value.toUpperCase() }); }} autoCapitalize="characters" autoComplete="off" {...inv('id')} />
            {err('id')}
          </label>
          <label>{tr('phone')}
            <input type="tel" inputMode="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value.replace(/[^\d+\s-]/g, '') })} placeholder="98765 43210" autoComplete="off" {...inv('phone')} />
            {err('phone')}
          </label>
          <label>{tr('pinLabel')}
            <input type="password" inputMode="numeric" value={d.pin} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} autoComplete="new-password" {...inv('pin')} />
            {err('pin')}
          </label>
          {d.role !== 'tailor' && (
            <label>{tr(d.role === 'helper' ? 'payDaily' : 'payMonthly')}
              <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={d.salary} onChange={(e) => set({ salary: e.target.value.replace(/[^\d.]/g, '') })} placeholder={d.role === 'helper' ? '500' : '20000'} {...inv('salary')} /></span>
              {err('salary')}
            </label>
          )}
        </div>
        <p className="tp-muted sv-small">{tr('pinHelp')}</p>
        <p className="tp-muted sv-small">{tr('newEmployeeNote')}</p>
        {tried && Object.keys(errors).length > 0 && <p className="tp-error" role="alert">{tr('fixErrors')}</p>}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('saveEmployee')}</button>
        </div>
      </div>
    </Sheet>
  );
}
