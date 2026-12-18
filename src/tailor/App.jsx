import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { House, ClipboardList, LogOut, Languages } from 'lucide-react';
import { reducer, loadState, saveState, clockNow } from './state.js';
import { dueSlots, runningSlot, formatTime, atHour, SCHEDULE } from './rules.js';
import { t } from './i18n.js';
import { SUPERVISOR_KEY, TAILOR_KEY, readJSON, subscribe } from '../shared/bus.js';
import { play, tailorEventSounds } from '../shared/sounds.js';
import { machineAt, todaysMoves } from '../shared/machines.js';
import SoundPicker from '../shared/SoundPicker.jsx';
import Brand from '../shared/Brand.jsx';
import { SAMPLE_TAILORS } from './sampleData.js';
import { useAdminData } from '../shared/adminData.js';
import SignIn from './SignIn.jsx';
import Home from './Home.jsx';
import MyWork from './MyWork.jsx';
import SlotSheet from './SlotSheet.jsx';
import DemoPanel from './DemoPanel.jsx';

export default function App() {
  const [state, rawDispatch] = useReducer(reducer, undefined, loadState);
  const [realNow, setRealNow] = useState(Date.now());
  const [tab, setTab] = useState('home');
  const [sheetOpen, setSheetOpen] = useState(false);
  const seenDue = useRef(new Set());
  const { lang, shift, clock } = state;
  const now = clockNow(clock, realNow);
  const dispatch = (a) => rawDispatch({ now: clockNow(clock), ...a });
  const tailor = SAMPLE_TAILORS.find((x) => x.id === state.tailorId);
  // The active job order (bill, items, rates) comes from the admin and updates live.
  const job = useAdminData().activeJob;
  const ctx = useMemo(() => ({ lang, tr: (k, v) => t(lang, k, v) }), [lang]);
  const { tr } = ctx;

  useEffect(() => { saveState(state); }, [state]);

  // A different sound for each event (hour finished, saved, alert sent, approved, …).
  const prevState = useRef(null);
  useEffect(() => {
    const sounds = tailorEventSounds(prevState.current, state);
    if (sounds.length) play(sounds[0]);
    prevState.current = state;
  }, [state]);

  // Approvals and repair fixes from supervisor mode on this device.
  useEffect(() => {
    const apply = (sup) => {
      if (!sup) return;
      const me = readJSON(TAILOR_KEY);
      const at = clockNow(me?.clock ?? null);
      const home = SAMPLE_TAILORS.find((x) => x.id === me?.tailorId);
      const machine = home ? machineAt(home.id, home.machine, todaysMoves(sup.moves, at), at) : null;
      rawDispatch({ type: 'APPLY_SUPERVISOR', overlay: sup, machine, homeMachine: home?.machine, now: at });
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
    if (running && now >= running.endsAt) rawDispatch({ type: 'TICK', now });
  }, [now, running]);

  // When a slot becomes due, open the entry sheet (the sound is played by the event-sound effect).
  const due = dueSlots(shift);
  const oldestDue = due[0];
  useEffect(() => {
    const fresh = due.filter((d) => !seenDue.current.has(d.id));
    if (fresh.length) {
      fresh.forEach((d) => seenDue.current.add(d.id));
      setSheetOpen(true);
    }
  }, [due]);

  if (!tailor) {
    return <SignIn tr={tr} lang={lang} onLang={(l) => dispatch({ type: 'SET_LANG', lang: l })}
      onSignIn={(id) => dispatch({ type: 'SIGN_IN', tailorId: id })} />;
  }

  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const hourTxt = (h) => new Date(atHour(now, h)).toLocaleTimeString(loc, { hour: 'numeric', hour12: true });
  const dateTxt = new Date(now).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="tp-app tm">
      {/* A. Employee information: one compact sticky bar. */}
      <header className="tm-top">
        <div className="tm-top-in">
          <Brand className="tm-brand" />
          <div className="tm-who">
            <strong>{tailor.name} <span className="tm-emp" aria-label={`${tr('idLabel')} ${tailor.id}`}>{tailor.id}</span></strong>
            <span>{tr('machine')} <b>{state.machine ?? tailor.machine}</b> · {tr('bill')} <b>{job.billNo}</b></span>
          </div>
          <div className="tm-now">
            <b>{formatTime(now)}{clock && <i className="tm-demo" title={tr('demoTime')}>demo</i>}</b>
            <span>{dateTxt} · {tr('shift', { from: hourTxt(SCHEDULE.startHour), to: hourTxt(SCHEDULE.endHour) })}</span>
          </div>
          <div className="tm-top-btns">
            <button className="tm-top-btn" onClick={() => dispatch({ type: 'SET_LANG', lang: lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
              <Languages size={18} aria-hidden="true" /><span>{lang === 'en' ? 'தமிழ்' : 'EN'}</span>
            </button>
            <button className="tm-top-btn" onClick={() => dispatch({ type: 'SIGN_OUT' })} aria-label={tr('signOut')}>
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="tp-main tm-main">
        {tab === 'home'
          ? <Home ctx={ctx} state={state} now={now} dispatch={dispatch} job={job}
              onOpenSheet={() => setSheetOpen(true)} />
          : <MyWork ctx={ctx} state={state} now={now} job={job} onOpenSheet={() => setSheetOpen(true)} />}
        <SoundPicker lang={lang} />
        <DemoPanel ctx={ctx} state={state} dispatch={rawDispatch} now={now} />
      </main>

      <nav className="tp-tabs tm-tabs" aria-label="Tabs">
        <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')} aria-current={tab === 'home'}>
          <House size={22} aria-hidden="true" /> {tr('home')}
        </button>
        <button className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')} aria-current={tab === 'work'}>
          <span className="tm-tab-ico"><ClipboardList size={22} aria-hidden="true" />{due.length > 0 && <i className="tm-badge">{due.length}</i>}</span> {tr('myWork')}
        </button>
      </nav>

      {sheetOpen && oldestDue && (
        <SlotSheet key={oldestDue.id} ctx={ctx} slot={oldestDue} job={job} allSlots={shift.slots}
          remaining={due.length - 1} ending={shift.ending}
          onSubmit={(lines) => { dispatch({ type: 'SUBMIT_SLOT', slotId: oldestDue.id, lines }); if (due.length <= 1) setSheetOpen(false); }}
          onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
