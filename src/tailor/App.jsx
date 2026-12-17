import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { House, ClipboardList, LogOut, Languages } from 'lucide-react';
import { reducer, loadState, saveState, clockNow } from './state.js';
import { dueSlots, runningSlot, formatTime } from './rules.js';
import { t } from './i18n.js';
import { SUPERVISOR_KEY, TAILOR_KEY, readJSON, subscribe } from '../shared/bus.js';
import { SAMPLE_TAILORS, ACTIVE_JOB_ORDER } from './sampleData.js';
import SignIn from './SignIn.jsx';
import Home from './Home.jsx';
import MyWork from './MyWork.jsx';
import SlotSheet from './SlotSheet.jsx';
import DemoPanel from './DemoPanel.jsx';

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35].forEach((delay, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 880 : 660;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + delay);
      o.stop(ctx.currentTime + delay + 0.55);
    });
  } catch { /* sound not available */ }
}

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
  const ctx = useMemo(() => ({ lang, tr: (k, v) => t(lang, k, v) }), [lang]);
  const { tr } = ctx;

  useEffect(() => { saveState(state); }, [state]);

  // Approvals and repair fixes from supervisor mode on this device.
  useEffect(() => {
    const apply = (sup) => { if (sup) rawDispatch({ type: 'APPLY_SUPERVISOR', overlay: sup, now: clockNow(readJSON(TAILOR_KEY)?.clock ?? null) }); };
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

  // When a slot becomes due: chime (not for a slot ended by "End shift") and open the sheet.
  const due = dueSlots(shift);
  const oldestDue = due[0];
  useEffect(() => {
    const fresh = due.filter((d) => !seenDue.current.has(d.id));
    if (fresh.length) {
      fresh.forEach((d) => seenDue.current.add(d.id));
      if (fresh.some((d) => !d.partial)) chime();
      setSheetOpen(true);
    }
  }, [due]);

  if (!tailor) {
    return <SignIn tr={tr} lang={lang} onLang={(l) => dispatch({ type: 'SET_LANG', lang: l })}
      onSignIn={(id) => dispatch({ type: 'SIGN_IN', tailorId: id })} />;
  }

  return (
    <div className="tp-app">
      <header className="tp-top">
        <div className="tp-who">
          <strong>{tailor.name}</strong>
          <span>{tr('machine')} {tailor.machine} · {tr('bill')} {ACTIVE_JOB_ORDER.billNo}</span>
        </div>
        {clock && <span className="tp-demo-time" title={tr('demoTime')}>{formatTime(now)}</span>}
        <button className="tp-ghost" onClick={() => dispatch({ type: 'SET_LANG', lang: lang === 'en' ? 'ta' : 'en' })}
          aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {lang === 'en' ? 'தமிழ்' : 'English'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => dispatch({ type: 'SIGN_OUT' })} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <main className="tp-main">
        {tab === 'home'
          ? <Home ctx={ctx} state={state} now={now} dispatch={dispatch} job={ACTIVE_JOB_ORDER}
              onOpenSheet={() => setSheetOpen(true)} />
          : <MyWork ctx={ctx} state={state} now={now} job={ACTIVE_JOB_ORDER} />}
        <DemoPanel ctx={ctx} state={state} dispatch={rawDispatch} now={now} />
      </main>

      <nav className="tp-tabs" aria-label="Tabs">
        <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')} aria-current={tab === 'home'}>
          <House size={22} aria-hidden="true" /> {tr('home')}
        </button>
        <button className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')} aria-current={tab === 'work'}>
          <ClipboardList size={22} aria-hidden="true" /> {tr('myWork')}
        </button>
      </nav>

      {sheetOpen && oldestDue && (
        <SlotSheet key={oldestDue.id} ctx={ctx} slot={oldestDue} job={ACTIVE_JOB_ORDER} allSlots={shift.slots}
          remaining={due.length - 1} ending={shift.ending}
          onSubmit={(lines) => { dispatch({ type: 'SUBMIT_SLOT', slotId: oldestDue.id, lines }); if (due.length <= 1) setSheetOpen(false); }}
          onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
