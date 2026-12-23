import { useState } from 'react';
import { readJSON, writeJSON } from '../shared/bus.js';
import { OWNER_KEY, newRecoveryCode, withNewRecovery, recoveryState, recoveryOf } from '../shared/ownerRecovery.js';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Plus, X, Archive, Pencil, KeyRound, UserX, UserCheck, Printer, ShieldCheck } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import StockSettings from './StockSettings.jsx';
import PhotoPicker, { Avatar } from './PhotoPicker.jsx';
import { floorColumns, people, roster, lists, LIST_KEYS, scheduleOn, overtimeLimitOn, shiftList, shiftHours } from '../shared/settings.js';
import { formatRupees } from '../tailor/rules.js';
import { pinProblem } from '../shared/pin.js';
import { payOf } from './rules.js';
import { payText } from './Employees.jsx';
import { afterPinReset } from '../shared/session.js';
import { validateListValue, validateUserEdit, validateShift, tailorsOnShift } from './settingsRules.js';
import { applySetup } from './setupActions.js';
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';

const PARTS = ['shift', 'floor', 'people', 'stock', 'lists', 'recovery'];
const DAY = 24 * 3600000;

// A-15: Settings & Masters. Every change applies to all three modes and is logged (BR-13).
export default function AdminSettings({ ctx, store, save, now, by, initialPart = 'shift', onRecoveryChange, onToast, serverRecovery }) {
  const { tr } = ctx;
  const [part, setPart] = useState(initialPart);
  // A change by name (setupActions.js). Answers true when saved.
  const run = async (action, args, msg) => {
    if (USES_SERVER) {
      const r = await send('POST', '/api/setup', { action, args });
      onToast(r.ok ? msg : tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
      return r.ok;
    }
    try { save(applySetup(store, action, args, now, by), msg); return true; }
    catch (e) { save(store, tr(e.message === 'Assign the tailor to another machine first' ? 'retireBlocked' : 'notSaved'), null); return false; }
  };
  const parts = PARTS;
  return (
    <>
      <section className="tp-section">
        <h2>{tr('entryLock')}</h2>
        <div className="sv-seg" role="radiogroup" aria-label={tr('entryLock')}>
          {[false, true].map((on) => (
            <button key={String(on)} type="button" role="radio" aria-checked={!!store.settings?.unlockEntries === on} className={!!store.settings?.unlockEntries === on ? 'on' : ''}
              onClick={() => { if (!!store.settings?.unlockEntries !== on) run('setUnlockEntries', { on }, tr(on ? 'entriesUnlocked' : 'entriesLocked')); }}>{tr(on ? 'unlocked' : 'locked')}</button>
          ))}
        </div>
        <p className="tp-muted sv-small">{tr('entryLockHelp')}</p>
      </section>
      <div className="sv-seg ad-parts" role="tablist" aria-label={tr('tab_settings')}>
        {parts.map((p) => <button key={p} role="tab" aria-selected={part === p} className={part === p ? 'on' : ''} onClick={() => setPart(p)}>{tr(`set_${p}`)}</button>)}
      </div>
      {part === 'shift' && <ShiftPart ctx={ctx} store={store} now={now} run={run} by={by} />}
      {part === 'floor' && <FloorPart ctx={ctx} store={store} run={run} now={now} by={by} />}
      {part === 'people' && <PeoplePart ctx={ctx} store={store} run={run} now={now} by={by} />}
      {part === 'stock' && <StockSettings ctx={ctx} store={store} run={run} />}
      {part === 'lists' && <ListsPart ctx={ctx} store={store} run={run} now={now} by={by} />}
      {part === 'recovery' && <RecoveryPart ctx={ctx} by={by} onChange={onRecoveryChange} serverRecovery={serverRecovery} />}
    </>
  );
}

const hourLabel = (h, lang) => new Date(2026, 0, 1, h).toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', { hour: 'numeric', hour12: true });

// Named shifts (client's decisions, 20 Dec 2026): Day and Night to start with; the owner edits each one's
// name and timings (from the next day), adds shifts, and removes one nobody works on. A shift may cross
// midnight; its work belongs to the date it started. Which shift each tailor works: Settings → People.
function ShiftPart({ ctx, store, now, run, by }) {
  const { tr } = ctx;
  const shifts = shiftList(store);
  const [adding, setAdding] = useState(false);
  return (
    <section className="tp-section ad-set">
      <div className="ad-sec-head">
        <h2>{tr('set_shift')}</h2>
        <button className="tp-outline" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" /> {tr('addShift')}</button>
      </div>
      <p className="tp-muted sv-small">{tr('shiftsHelp')}</p>
      <ul className="ad-shifts">
        {shifts.map((x) => (
          <ShiftRow key={x.id} ctx={ctx} store={store} now={now} shift={x} canRemove={shifts.length > 1 && tailorsOnShift(store, x.id) === 0}
            onSave={(f) => run('setShift', { form: f, shiftId: x.id }, tr('shiftSaved'))}
            onLimit={(v) => run('setOvertimeLimit', { value: v, shiftId: x.id }, tr('otLimitSaved'))}
            onRemove={() => run('removeShift', { shiftId: x.id }, tr('shiftRemoved', { name: x.name }))} />
        ))}
      </ul>
      {adding && (
        <Sheet title={tr('addShift')} onClose={() => setAdding(false)} closeLabel={tr('close')}>
          <ShiftForm ctx={ctx} init={{ name: '', startHour: '14', endHour: '22' }} submitLabel={tr('addShift')}
            onCancel={() => setAdding(false)} onSave={(f) => { run('addShift', { form: f }, tr('shiftAdded', { name: f.name.trim() })); setAdding(false); }} />
        </Sheet>
      )}
    </section>
  );
}

function ShiftRow({ ctx, store, now, shift, canRemove, onSave, onLimit, onRemove }) {
  const { tr, lang } = ctx;
  const today = scheduleOn(now, store, shift.id);
  const tomorrow = scheduleOn(now + DAY, store, shift.id);
  const n = tailorsOnShift(store, shift.id);
  const limit = overtimeLimitOn(now, store, shift.id);
  const otHoursAllowed = Array.from({ length: 23 - shiftHours(today) }, (_, i) => (today.endHour + i) % 24);
  const span = (x) => `${hourLabel(x.startHour, lang)} – ${hourLabel(x.endHour, lang)}${x.endHour <= x.startHour ? ` ${tr('shiftNextDay')}` : ''}`;
  return (
    <li className="ad-shift-row">
      <div className="ad-shift-info">
        <b>{shift.name}</b>
        <span>{span(today)} · {tr('hoursN', { n: shiftHours(today) })} · {tr('tailorsN', { n })}</span>
        {(tomorrow.startHour !== today.startHour || tomorrow.endHour !== today.endHour) && <small><b>{tr('shiftTomorrow', { from: hourLabel(tomorrow.startHour, lang), to: hourLabel(tomorrow.endHour, lang) })}</b></small>}
      </div>
      <ShiftForm ctx={ctx} init={{ name: shift.name, startHour: String(tomorrow.startHour), endHour: String(tomorrow.endHour) }} submitLabel={tr('saveShift')} onSave={onSave} compact />
      <label className="ad-ot-limit">{tr('otLimit')}
        <select value={limit ?? ''} onChange={(e) => onLimit(e.target.value)}>
          <option value="">{tr('otNoLimit')}</option>
          {otHoursAllowed.map((h, i) => <option key={h} value={h}>{i === 0 ? tr('otNone') : `${hourLabel(h, lang)}${h < today.endHour ? ` ${tr('shiftNextDay')}` : ''}`}</option>)}
        </select>
      </label>
      {canRemove && <button className="tp-link ad-danger-link" onClick={onRemove}><X size={14} aria-hidden="true" /> {tr('removeShift')}</button>}
    </li>
  );
}

function ShiftForm({ ctx, init, submitLabel, onSave, onCancel = null, compact = false }) {
  const { tr, lang } = ctx;
  const [f, setF] = useState(init);
  const errors = validateShift(f);
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const err = (k) => errors[k] && f[k] !== '' && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>;
  return (
    <form className={`ad-form ad-shift${compact ? ' is-compact' : ''}`} noValidate onSubmit={(e) => { e.preventDefault(); if (!Object.keys(errors).length) onSave(f); }}>
      <div className="ad-fields ad-fields3">
        <label>{tr('shiftName')}<input value={f.name} maxLength={20} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!errors.name} />{err('name')}</label>
        <label>{tr('shiftStart')}
          <select value={f.startHour} onChange={(e) => setF({ ...f, startHour: e.target.value })} aria-invalid={!!errors.startHour}>
            {hours.map((h) => <option key={h} value={h}>{hourLabel(h, lang)}</option>)}
          </select>
        </label>
        <label>{tr('shiftEnd')}
          <select value={f.endHour} onChange={(e) => setF({ ...f, endHour: e.target.value })} aria-invalid={!!errors.endHour}>
            {hours.map((h) => <option key={h} value={h}>{hourLabel(h, lang)}{h <= Number(f.startHour) ? ` ${tr('shiftNextDay')}` : ''}</option>)}
          </select>
          {err('endHour')}
        </label>
      </div>
      {!compact && <p className="tp-muted sv-small">{tr('shiftHelp')}</p>}
      <div className="sv-sheet-actions">
        {onCancel && <button type="button" className="tp-outline" onClick={onCancel}>{tr('cancel')}</button>}
        <button className="tp-primary" type="submit" disabled={!!Object.keys(errors).length}>{submitLabel}</button>
      </div>
    </form>
  );
}

function FloorPart({ ctx, store, run, now, by }) {
  const { tr } = ctx;
  const cols = floorColumns(store);
  const team = roster(store);
  const tailors = people(store).filter((p) => p.role === 'tailor' && p.active);
  const machineOf = (id) => team.find((t) => t.id === id)?.machine ?? null;
  const unassigned = tailors.filter((p) => !machineOf(p.id));
  return (
    <section className="tp-section ad-set">
      <div className="ad-sec-head">
        <h2>{tr('set_floor')}</h2>
        <button className="tp-outline" onClick={() => run('addColumn', {}, tr('columnAdded'))} disabled={cols.length >= 6}><Plus size={16} aria-hidden="true" /> {tr('addColumn')}</button>
      </div>
      <p className="tp-muted sv-small">{tr('floorHelp')}</p>
      {unassigned.length > 0 && <p className="sv-waiting">{tr('noMachineYet', { names: unassigned.map((p) => `${p.name} (${p.id})`).join(', ') })}</p>}
      <div className="ad-layout" style={{ '--cols': cols.length }}>
        {cols.map((col, ci) => (
          <div key={ci} className="ad-lcol">
            <div className="ad-lcol-head">
              <b>{tr('column', { n: ci + 1 })}</b>
              {col.length === 0 && cols.length > 1 && <button className="tp-link" onClick={() => run('removeColumn', { col: ci }, tr('columnRemoved'))}>{tr('removeColumn')}</button>}
            </div>
            <ol>
              {col.map((m, ri) => {
                const t = team.find((x) => x.machine === m);
                return (
                  <li key={m} className="ad-mrow">
                    <b className="ad-mno">{m}</b>
                    <select value={t?.id ?? ''} aria-label={tr('tailorOn', { m })}
                      onChange={(e) => run('assignMachine', e.target.value ? { tailorId: e.target.value, machine: m } : { tailorId: t.id, machine: null }, tr('assignSaved', { m }))}>
                      <option value="">{tr('noTailor')}</option>
                      {tailors.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.id}{machineOf(p.id) && machineOf(p.id) !== m ? ` (${machineOf(p.id)})` : ''}</option>)}
                    </select>
                    <span className="ad-mbtns">
                      <button className="tp-ghost tp-icon" disabled={ri === 0} onClick={() => run('moveMachine', { machine: m, dir: 'up' })} aria-label={tr('moveUp', { m })}><ArrowUp size={16} aria-hidden="true" /></button>
                      <button className="tp-ghost tp-icon" disabled={ri === col.length - 1} onClick={() => run('moveMachine', { machine: m, dir: 'down' })} aria-label={tr('moveDown', { m })}><ArrowDown size={16} aria-hidden="true" /></button>
                      <button className="tp-ghost tp-icon" disabled={ci === 0} onClick={() => run('moveMachine', { machine: m, dir: 'left' })} aria-label={tr('moveLeft', { m })}><ArrowLeft size={16} aria-hidden="true" /></button>
                      <button className="tp-ghost tp-icon" disabled={ci === cols.length - 1} onClick={() => run('moveMachine', { machine: m, dir: 'right' })} aria-label={tr('moveRight', { m })}><ArrowRight size={16} aria-hidden="true" /></button>
                      <button className="tp-ghost tp-icon ad-retire" disabled={!!t} title={t ? tr('retireBlocked') : undefined}
                        onClick={() => run('retireMachine', { machine: m }, tr('machineRetired', { m }))} aria-label={tr('retireMachine', { m })}><Archive size={16} aria-hidden="true" /></button>
                    </span>
                  </li>
                );
              })}
            </ol>
            <button className="tp-outline ad-addm" onClick={() => run('addMachine', { col: ci }, tr('machineAdded'))}><Plus size={16} aria-hidden="true" /> {tr('addMachine')}</button>
          </div>
        ))}
      </div>
    </section>
  );
}

function PeoplePart({ ctx, store, run, now, by }) {
  const { tr, lang } = ctx;
  const [edit, setEdit] = useState(null);
  const [pinFor, setPinFor] = useState(null);
  const [offFor, setOffFor] = useState(null);
  const all = people(store).sort((a, b) => (a.active === b.active ? a.id.localeCompare(b.id) : a.active ? -1 : 1));
  const team = roster(store);
  const shifts = shiftList(store);
  const shiftName = (p) => shifts.find((x) => x.id === (p.shiftId ?? 'D'))?.name ?? '—';
  return (
    <section className="tp-section ad-set">
      <h2>{tr('set_people')}</h2>
      <p className="tp-muted sv-small">{tr('peopleHelp')}</p>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead><tr><th scope="col">{tr('name')}</th><th scope="col">{tr('role')}</th><th scope="col">{tr('phone')}</th><th scope="col">{tr('machineCol')}</th>{shifts.length > 1 && <th scope="col">{tr('shiftCol')}</th>}
            <th scope="col" className="num">{tr('payCol')}</th><th scope="col">{tr('pinState')}</th><th scope="col"><span className="sr-only">{tr('edit')}</span></th></tr></thead>
          <tbody>
            {all.map((p) => (
              <tr key={p.id} className={p.active ? '' : 'is-off'}>
                <th scope="row"><span className="ad-pwho"><Avatar name={p.name} photo={p.photo} size={32} /><span><b>{p.name}</b><small>{p.id} · {p.designation || tr(`r_${p.role}`)}{!p.active && ` · ${tr('inactive')}`}</small></span></span></th>
                <td>{tr(`r_${p.role}`)}</td>
                <td>{p.phone ?? '—'}</td>
                <td>{p.role === 'tailor' ? (team.find((t) => t.id === p.id)?.machine ?? '—') : ''}</td>
                {shifts.length > 1 && <td>{shiftName(p)}</td>}
                <td className="num">{p.role === 'tailor' ? '—' : payText(tr, (x) => formatRupees(x, lang), payOf(p))}</td>
                <td>{p.pin ? tr('pinSet') : tr('pinNone')}</td>
                <td className="ad-pactions">
                  <button className="tp-link" onClick={() => setEdit(p)} aria-label={`${tr('edit')}: ${p.name}`}><Pencil size={14} aria-hidden="true" /> {tr('edit')}</button>
                  <button className="tp-link" onClick={() => setPinFor(p)} disabled={!p.active} aria-label={`${tr('resetPin')}: ${p.name}`}><KeyRound size={14} aria-hidden="true" /> {tr('resetPin')}</button>
                  {p.active
                    ? <button className="tp-link ad-danger-link" onClick={() => setOffFor(p)} aria-label={`${tr('deactivate')}: ${p.name}`}><UserX size={14} aria-hidden="true" /> {tr('deactivate')}</button>
                    : <button className="tp-link" onClick={() => run('setActive', { id: p.id, active: true }, tr('reactivated', { name: p.name }))}><UserCheck size={14} aria-hidden="true" /> {tr('reactivate')}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <EditPerson ctx={ctx} p={edit} shifts={shifts} onClose={() => setEdit(null)} onSave={async (f) => { if (await run('updateUser', { id: edit.id, form: f }, tr('personSaved', { name: f.name.trim() }))) setEdit(null); }} />}
      {pinFor && <PinSheet ctx={ctx} p={pinFor} onClose={() => setPinFor(null)} onSave={async (pin) => { if (!await run('resetPin', { id: pinFor.id, pin }, tr('pinSaved', { name: pinFor.name }))) return; if (!USES_SERVER) afterPinReset(pinFor.id, now, by); setPinFor(null); }} />}
      {offFor && (
        <Sheet title={tr('deactivateTitle', { name: offFor.name })} onClose={() => setOffFor(null)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr(offFor.role === 'tailor' ? 'deactivateBodyTailor' : 'deactivateBody')}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setOffFor(null)}>{tr('cancel')}</button>
            <button className="tp-primary ad-danger-solid" onClick={() => { run('setActive', { id: offFor.id, active: false }, tr('deactivated', { name: offFor.name })); setOffFor(null); }}>{tr('deactivate')}</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function EditPerson({ ctx, p, shifts = [], onClose, onSave }) {
  const { tr } = ctx;
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ name: p.name, phone: p.phone ?? '', salary: payOf(p)?.paise ? String(payOf(p).paise / 100) : '', joinedOn: p.joinedOn ?? '', designation: p.designation ?? '', photo: p.photo ?? '', shiftId: p.shiftId ?? 'D', today });
  const [errors, setErrors] = useState({});
  const submit = () => { const e = validateUserEdit(p, f); setErrors(e); if (!Object.keys(e).length) onSave(f); };
  const err = (k) => errors[k] && <span className="tp-error">{tr(`e_${errors[k]}`)}</span>;
  return (
    <Sheet title={`${tr('edit')} · ${p.id}`} sub={tr(`r_${p.role}`)} onClose={onClose} onSubmit={submit} closeLabel={tr('close')}>
      <div className="ad-form">
        <PhotoPicker ctx={ctx} value={f.photo} name={f.name} onChange={(photo) => setF({ ...f, photo })} />{err('photo')}
        <label>{tr('name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!errors.name} />{err('name')}</label>
        <label>{tr('designation')} <small>({tr('optional')})</small><input value={f.designation} maxLength={30} onChange={(e) => setF({ ...f, designation: e.target.value })} aria-invalid={!!errors.designation} />{err('designation')}</label>
        <label>{tr('joiningDate')}<input type="date" value={f.joinedOn} max={today} onChange={(e) => setF({ ...f, joinedOn: e.target.value })} aria-invalid={!!errors.joinedOn} />{err('joinedOn')}</label>
        {shifts.length > 1 && (
          <label>{tr('shiftCol')}
            <select value={f.shiftId} onChange={(e) => setF({ ...f, shiftId: e.target.value })}>
              {shifts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <small className="tp-muted">{tr('shiftPersonHelp')}</small>
          </label>
        )}
        <label>{tr('phone')} <small>({tr('optional')})</small><input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/[^\d+\s-]/g, '') })} aria-invalid={!!errors.phone} />{err('phone')}</label>
        {p.role !== 'tailor' && <label>{tr(p.role === 'helper' ? 'payDaily' : 'payMonthly')}{p.role === 'supervisor' && <small> ({tr('optional')})</small>}<span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value.replace(/[^\d.]/g, '') })} aria-invalid={!!errors.salary} /></span>{err('salary')}</label>}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('saveChanges')}</button>
        </div>
      </div>
    </Sheet>
  );
}

export function PinSheet({ ctx, p, onClose, onSave }) {
  const { tr } = ctx;
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  return (
    <Sheet title={`${tr('resetPin')} · ${p.name}`} sub={p.id} onClose={onClose} closeLabel={tr('close')}
      onSubmit={() => { const bad = pinProblem(pin); if (bad) setErr(tr(`e_${bad}`)); else onSave(pin); }}>
      <div className="ad-form">
        <label>{tr('pinLabel')}
          <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }} aria-invalid={!!err} />
          {err && <span className="tp-error">{err}</span>}
        </label>
        <p className="tp-muted sv-small">{tr('pinHelp')}</p>
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('savePin')}</button>
        </div>
      </div>
    </Sheet>
  );
}

function ListsPart({ ctx, store, run, now, by }) {
  const { tr } = ctx;
  const all = lists(store);
  const [drafts, setDrafts] = useState({});
  const [errs, setErrs] = useState({});
  return (
    <div className="ad-lists">
      {LIST_KEYS.map((k) => (
        <section key={k} className="tp-section ad-set">
          <h2>{tr(`list_${k}`)}</h2>
          <ul className="ad-chips">
            {all[k].map((v) => (
              <li key={v}>{v}<button className="tp-ghost" onClick={() => run('removeListValue', { key: k, value: v }, tr('listRemoved', { v }))} aria-label={tr('removeValue', { v })}><X size={14} aria-hidden="true" /></button></li>
            ))}
          </ul>
          <form className="ad-addrow" noValidate onSubmit={(e) => {
            e.preventDefault();
            const v = drafts[k] ?? '';
            const er = validateListValue(store, k, v);
            if (er) { setErrs({ ...errs, [k]: er }); return; }
            run('addListValue', { key: k, value: v }, tr('listAdded', { v: v.trim() }));
            setDrafts({ ...drafts, [k]: '' });
          }}>
            <input value={drafts[k] ?? ''} onChange={(e) => { setDrafts({ ...drafts, [k]: e.target.value }); setErrs({ ...errs, [k]: null }); }} aria-label={tr('addTo', { list: tr(`list_${k}`) })} placeholder={tr(`listPh_${k}`)} aria-invalid={!!errs[k]} />
            <button className="tp-outline" type="submit"><Plus size={16} aria-hidden="true" /> {tr('add')}</button>
          </form>
          {errs[k] && <p className="tp-error">{tr(`e_${errs[k]}`)}</p>}
        </section>
      ))}
      <p className="tp-muted sv-small">{tr('listsHelp')}</p>
    </div>
  );
}

// Owner recovery code (client's decision 21 Dec 2026): made here, shown once to print, kept in the office
// safe. It lets the owner set a new PIN from "Forgot PIN?" on the sign-in page. Works once.
const fmtDay = (t, lang) => new Date(t).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
function RecoveryPart({ ctx, by, onChange, serverRecovery }) {
  const { tr, lang } = ctx;
  const [local, setOwner] = useState(() => readJSON(OWNER_KEY, {}));
  // Factory build: the server keeps the code (scrambled) and says whether one is ready.
  const owner = USES_SERVER ? { recovery: serverRecovery ? { [by]: serverRecovery } : {} } : local;
  const [confirmNew, setConfirmNew] = useState(false);
  const [shown, setShown] = useState(null); // the new code, shown once
  const state = recoveryState(owner, by);
  const r = recoveryOf(owner, by);
  async function create() {
    if (USES_SERVER) {
      const r = await send('POST', '/api/admin-recovery/make');
      setConfirmNew(false);
      if (r.ok) setShown({ code: r.data.code, at: r.data.createdAt });
      return;
    }
    const code = newRecoveryCode();
    const next = await withNewRecovery(readJSON(OWNER_KEY, {}), by, code, Date.now());
    writeJSON(OWNER_KEY, next);
    setOwner(next); setConfirmNew(false); setShown({ code, at: Date.now() });
    onChange?.();
  }
  return (
    <section className="tp-section ad-set ad-recovery">
      <h2>{tr('set_recovery')}</h2>
      <p className="tp-muted sv-small">{tr('recHelp')}</p>
      <p className={`ad-rec-state is-${state}`}>
        <ShieldCheck size={18} aria-hidden="true" />
        <span>{state === 'none' ? tr('recNone') : state === 'used' ? tr('recUsed', { at: fmtDay(r.usedAt, lang) }) : tr('recReady', { at: fmtDay(r.createdAt, lang), by: r.createdBy })}</span>
      </p>
      <button className={state === 'ready' ? 'tp-outline' : 'tp-primary'} onClick={() => (state === 'ready' ? setConfirmNew(true) : create())}>
        <KeyRound size={16} aria-hidden="true" /> {tr(state === 'ready' ? 'recMakeNew' : 'recCreate')}
      </button>
      {confirmNew && (
        <Sheet title={tr('recMakeNew')} onClose={() => setConfirmNew(false)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('recReplaceBody')}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setConfirmNew(false)}>{tr('cancel')}</button>
            <button className="tp-primary" onClick={create}>{tr('recMakeNew')}</button>
          </div>
        </Sheet>
      )}
      {shown && (
        <Sheet title={tr('recShownTitle')} onClose={() => setShown(null)} closeLabel={tr('close')}>
          <p className="ad-rec-code" aria-label={shown.code.split('').join(' ')}>{shown.code}</p>
          <p className="tp-muted sv-small">{tr('recShownHelp')}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> {tr('recPrint')}</button>
            <button className="tp-primary" onClick={() => setShown(null)}>{tr('recDone')}</button>
          </div>
          <div className="tp-print-only" aria-hidden="true">
            <h1>TOWEL PRO</h1>
            <h2>{tr('recSheetTitle')}</h2>
            <p className="ad-rec-code">{shown.code}</p>
            <p>{tr('recSheetFor', { id: by, at: fmtDay(shown.at, lang) })}</p>
            <ol>
              <li>{tr('recStep1')}</li>
              <li>{tr('recStep2', { id: by })}</li>
              <li>{tr('recStep3')}</li>
            </ol>
            <p><b>{tr('recSheetWarn')}</b></p>
          </div>
        </Sheet>
      )}
    </section>
  );
}
