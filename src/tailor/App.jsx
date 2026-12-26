import { ADMIN_KEY } from '../shared/adminData.js';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { House, ClipboardList, LogOut, Languages } from 'lucide-react';
import { reducer, loadState, saveState, clockNow } from './state.js';
import { dueSlots, runningSlot, formatTime, atHour, scheduleOn, canCorrect } from './rules.js';
import { t } from './i18n.js';
import { SUPERVISOR_KEY, TAILOR_KEY, readJSON, writeJSON, subscribe } from '../shared/bus.js';
import { play, tailorEventSounds } from '../shared/sounds.js';
import { machineAt, todaysMoves } from '../shared/machines.js';
import SoundPicker from '../shared/SoundPicker.jsx';
import Brand from '../shared/Brand.jsx';
import { tailorById, shiftAt, shiftList, shiftOnDay } from '../shared/settings.js';
import { useAdminData } from '../shared/adminData.js';
import { useServerData, onSignedOut } from '../shared/serverData.js';
import { billAt, jobsForSlot } from '../shared/orders.js';
import { buildFloor, openAlerts, emptyOverlay } from '../supervisor/floor.js';
import { goToSignIn, logSignOut } from '../shared/session.js';
import { USES_SERVER, serverSignOut } from '../shared/api.js';

import Home from './Home.jsx';
import MyWork from './MyWork.jsx';
import SlotSheet from './SlotSheet.jsx';
import DemoPanel from './DemoPanel.jsx';
import { useServerDay } from './serverDay.js';

export default function App() {
  const [state, rawDispatch] = useReducer(reducer, undefined, loadState);
  const [realNow, setRealNow] = useState(Date.now());
  const [tab, setTab] = useState('home');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [fixId, setFixId] = useState(null); // a saved hour being corrected
  const seenDue = useRef(new Set());
  const { lang, shift, clock } = state;
  const now = USES_SERVER ? realNow + (state.skew ?? 0) : clockNow(clock, realNow);
  const signedOut = () => writeJSON(TAILOR_KEY, { ...readJSON(TAILOR_KEY, {}), tailorId: null });
  const [problem, setProblem] = useState('');
  const dayServer = useServerDay(
    (day) => rawDispatch({ type: 'SERVER', ...day, skew: day.now - Date.now(), now: day.now }),
    signedOut,
  );
  // Factory build: send the tap to the server. Answers true when it is saved.
  const sendToServer = async (a) => {
    const r = await dayServer.act(a);
    if (r.ok) setProblem('');
    else if (r.code !== 'busy') setProblem(r.code === 'offline' ? 'offlineNotSaved' : 'notSaved');
    return r.ok;
  };
  // Starting a shift takes this tailor's own shift (Day, Night …) with the timings in force that day.
  const dispatch = (a) => {
    if (USES_SERVER && !['SET_LANG', 'SIGN_OUT', 'DISMISS_MACHINE_NOTICE'].includes(a.type)) return sendToServer(a);
    const at = clockNow(clock);
    if (a.type === 'ADD_OVERTIME' && state.shift) return rawDispatch({ now: at, otEnd: liveOtEnd(state.shift), ...a });
    if (a.type !== 'START_SHIFT') return rawDispatch({ now: at, ...a });
    const sid = tailorById(state.tailorId)?.shiftId ?? 'D';
    const occ = shiftAt(at, sid);
    return rawDispatch({ now: at, schedule: { startHour: occ.startHour, endHour: occ.endHour }, shiftId: sid, ...a });
  };
  // Factory build: the server says who is signed in; the sample people are not used.
  const me = USES_SERVER && state.me?.id === state.tailorId ? state.me : null;
  const tailor = USES_SERVER ? me : tailorById(state.tailorId);
  // The last time overtime is allowed follows the owner's current timings (the next start may have changed since this shift began).
  const liveOtEnd = (sh) => (sh.endedAt || sh.shiftStart == null ? sh.otEnd : shiftOnDay(sh.shiftStart, sh.shiftId ?? 'D').otEnd);
  const shownState = shift && !USES_SERVER ? { ...state, shift: { ...shift, otEnd: liveOtEnd(shift) } } : state;
  // Job orders come from the admin and update live. Several can be active at once (20 Dec 2026); the
  // supervisor assigns this tailor to one (pre-selected on entry), and the tailor can pick another.
  const admin = useAdminData();
  const active = admin.activeJobs;
  const [local, setAssignments] = useState(() => readJSON(SUPERVISOR_KEY)?.assignments ?? []);
  // Factory build: the server says which order this tailor is on.
  const server = useServerData();
  const assignments = !USES_SERVER ? local : server?.myBill && tailor ? [{ tailorId: tailor.id, billNo: server.myBill, at: 0 }] : [];
  const myBill = tailor ? billAt(tailor, now, assignments, active) : null;
  const job = active.find((j) => j.billNo === myBill) ?? null;
  const multi = active.length > 1;
  const ctx = useMemo(() => ({ lang, tr: (k, v) => t(lang, k, v), multiOrder: multi }), [lang, multi]);
  const { tr } = ctx;

  useEffect(() => { saveState(state); }, [state]);
  onSignedOut('tailor', signedOut);

  // A different sound for each event (hour finished, saved, alert sent, approved, …).
  const prevState = useRef(null);
  useEffect(() => {
    const sounds = tailorEventSounds(prevState.current, state);
    if (sounds.length) play(sounds[0]);
    prevState.current = state;
  }, [state]);

  // Approvals and repair fixes from supervisor mode on this device.
  useEffect(() => {
    if (USES_SERVER) return undefined;
    const apply = (sup) => {
      if (!sup) return;
      const me = readJSON(TAILOR_KEY);
      const at = clockNow(me?.clock ?? null);
      const home = tailorById(me?.tailorId);
      const machine = home ? machineAt(home.id, home.machine, todaysMoves(sup.moves, at), at) : null;
      const floor = buildFloor(at, { ...emptyOverlay(), ...sup }, me?.shift ? me : null);
      const broken = !!machine && openAlerts(floor).some((a) => a.kind === 'repair' && a.machine === machine);
      rawDispatch({ type: 'APPLY_SUPERVISOR', overlay: sup, machine, homeMachine: home?.machine, broken, now: at });
      setAssignments(sup.assignments ?? []);
    };
    apply(readJSON(SUPERVISOR_KEY));
    return subscribe(SUPERVISOR_KEY, apply);
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const id = setInterval(() => setRealNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  // Close slots whose clock hour has passed.
  const running = runningSlot(shift);
  useEffect(() => {
    if (!running || now < running.endsAt) return;
    if (USES_SERVER) dayServer.load(); // the server closes the hour
    else rawDispatch({ type: 'TICK', now });
  }, [now, running]);

  // When a slot becomes due, open the entry sheet (the sound is played by the event-sound effect).
  const due = dueSlots(shift);
  const oldestDue = due[0];
  // Factory build: the server says whether entries are unlocked; the demo reads the admin's setting.
  const unlocked = USES_SERVER ? !!state.unlocked : !!readJSON(ADMIN_KEY)?.settings?.unlockEntries;
  const found = shift?.slots.find((s) => s.id === fixId);
  const fixSlot = found && canCorrect(found, shift, now, unlocked) ? found : null; // closes if locked or approved meanwhile
  useEffect(() => {
    const fresh = due.filter((d) => !seenDue.current.has(d.id));
    if (fresh.length) {
      fresh.forEach((d) => seenDue.current.add(d.id));
      setSheetOpen(true);
    }
  }, [due]);

  // One sign-in page for everyone (21 Dec 2026): without a session, go back to it.
  if (USES_SERVER && state.tailorId && !tailor) return <div className="tp-app tm"><p className="tm-note tm-connect" role="status">{tr('connecting')}</p></div>;
  if (!tailor) { goToSignIn(); return null; }

  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const hourTxt = (h) => new Date(atHour(now, h)).toLocaleTimeString(loc, { hour: 'numeric', hour12: true });
  // This tailor's shift (named shifts since 20 Dec 2026): the one started, or the one coming up.
  const mySid = state.shift?.shiftId ?? tailor?.shiftId ?? 'D';
  const myShift = USES_SERVER ? (me.shiftName ? { name: me.shiftName } : null)
    : shiftList().length > 1 ? shiftList().find((x) => x.id === mySid) : null;
  const myOcc = state.shift?.schedule && !state.shift.endedAt ? state.shift.schedule : USES_SERVER ? me.schedule : shiftAt(now, mySid);
  const dateTxt = new Date(now).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="tp-app tm">
      {/* A. Employee information: one compact sticky bar. */}
      <header className="tm-top">
        <div className="tm-top-in">
          <Brand onDark={false} className="tm-brand" />
          <div className="tm-who">
            <strong>{tailor.name} <span className="tm-emp" aria-label={`${tr('idLabel')} ${tailor.id}`}>{tailor.id}</span></strong>
            <span>{tr('machine')} <b>{state.machine ?? tailor.machine}</b> · {tr('bill')} <b>{job ? job.billNo : '—'}</b></span>
          </div>
          <div className="tm-now">
            <b>{formatTime(now)}{clock && <i className="tm-demo" title={tr('demoTime')}>demo</i>}</b>
            <span>{dateTxt} · {myShift ? `${myShift.name} · ` : ''}{tr('shift', { from: hourTxt(myOcc.startHour), to: hourTxt(myOcc.endHour) })}</span>
          </div>
          <div className="tm-top-btns">
            <button className="tm-top-btn" onClick={() => dispatch({ type: 'SET_LANG', lang: lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
              <Languages size={18} aria-hidden="true" /><span>{lang === 'en' ? 'தமிழ்' : 'EN'}</span>
            </button>
            <button className="tm-top-btn" onClick={() => { if (USES_SERVER) serverSignOut(); else logSignOut(state.tailorId); dispatch({ type: 'SIGN_OUT' }); }} aria-label={tr('signOut')}>
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="tp-main tm-main">
        {tab === 'home'
          ? <Home ctx={ctx} state={shownState} now={now} dispatch={dispatch} job={job} jobs={admin.jobs}
              onOpenSheet={() => setSheetOpen(true)} unlocked={unlocked} onCorrect={setFixId} />
          : <MyWork ctx={ctx} state={state} now={now} job={job} active={active} jobs={admin.jobs} onOpenSheet={() => setSheetOpen(true)} unlocked={unlocked} onCorrect={setFixId} />}
        <SoundPicker lang={lang} />
        {!USES_SERVER && <DemoPanel ctx={ctx} state={state} dispatch={rawDispatch} now={now} />}
        {problem && <p className="tm-problem" role="alert">{tr(problem)}</p>}
      </main>

      <nav className="tp-tabs tm-tabs" aria-label="Tabs">
        <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')} aria-current={tab === 'home'}>
          <House size={22} aria-hidden="true" /> {tr('home')}
        </button>
        <button className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')} aria-current={tab === 'work'}>
          <span className="tm-tab-ico"><ClipboardList size={22} aria-hidden="true" />{due.length > 0 && <i className="tm-badge">{due.length}</i>}</span> {tr('myWork')}
        </button>
      </nav>

      {fixSlot && (
        <SlotSheet key={`fix-${fixSlot.id}`} ctx={ctx} slot={fixSlot} jobs={jobsForSlot(admin.jobs, active, fixSlot)} correcting
          myBill={billAt(tailor, fixSlot.startsAt, assignments, jobsForSlot(admin.jobs, active, fixSlot))} allSlots={shift.slots.filter((s) => s.id !== fixSlot.id)}
          remaining={0} ending={false}
          onSubmit={async (lines) => { if (await dispatch({ type: 'SUBMIT_SLOT', slotId: fixSlot.id, lines }) !== false) setFixId(null); }}
          onClose={() => setFixId(null)} />
      )}
      {sheetOpen && oldestDue && !fixSlot && (
        <SlotSheet key={oldestDue.id} ctx={ctx} slot={oldestDue} jobs={jobsForSlot(admin.jobs, active, oldestDue)}
          myBill={billAt(tailor, oldestDue.startsAt, assignments, jobsForSlot(admin.jobs, active, oldestDue))} allSlots={shift.slots}
          remaining={due.length - 1} ending={shift.ending}
          onSubmit={async (lines) => {
            // The sheet stays open with what was typed until the hour is really saved.
            const saved = await dispatch({ type: 'SUBMIT_SLOT', slotId: oldestDue.id, lines });
            if (saved !== false && due.length <= 1) setSheetOpen(false);
          }}
          onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
