import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { House, ClipboardList, LogOut, Languages } from 'lucide-react';
import { reducer, loadState, saveState } from './state.js';
import { isHourDue } from './rules.js';
import { t } from './i18n.js';
import { SAMPLE_TAILORS, ACTIVE_JOB_ORDER } from './sampleData.js';
import SignIn from './SignIn.jsx';
import Home from './Home.jsx';
import MyWork from './MyWork.jsx';
import HourSheet from './HourSheet.jsx';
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
  const dispatch = (a) => rawDispatch({ now: Date.now(), ...a });
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState('home');
  const [sheetOpen, setSheetOpen] = useState(false);
  const lastDue = useRef(null);
  const { lang, shift } = state;
  const tailor = SAMPLE_TAILORS.find((x) => x.id === state.tailorId);
  const tr = (k, v) => t(lang, k, v);

  useEffect(() => { saveState(state); }, [state]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const hour = shift?.hours.at(-1);
    if (hour && isHourDue(hour, now, state.hourMs)) rawDispatch({ type: 'TICK', now });
  }, [now, shift, state.hourMs]);

  const current = shift?.hours.at(-1);
  const dueKey = current?.status === 'due' ? `${current.n}-${current.dueAt}` : null;
  useEffect(() => {
    if (dueKey && dueKey !== lastDue.current) {
      lastDue.current = dueKey;
      if (!current.partial) chime();
      setSheetOpen(true);
    }
  }, [dueKey, current]);

  const items = ACTIVE_JOB_ORDER.items;
  const ctx = useMemo(() => ({ lang, tr }), [lang]);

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
          ? <Home ctx={ctx} state={state} now={now} dispatch={dispatch} items={items}
              onOpenSheet={() => setSheetOpen(true)} />
          : <MyWork ctx={ctx} state={state} now={now} items={items} />}
        <DemoPanel ctx={ctx} state={state} dispatch={dispatch} />
      </main>

      <nav className="tp-tabs" aria-label="Tabs">
        <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')} aria-current={tab === 'home'}>
          <House size={22} aria-hidden="true" /> {tr('home')}
        </button>
        <button className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')} aria-current={tab === 'work'}>
          <ClipboardList size={22} aria-hidden="true" /> {tr('myWork')}
        </button>
      </nav>

      {sheetOpen && current?.status === 'due' && (
        <HourSheet ctx={ctx} hour={current} items={items} allHours={shift.hours} ending={shift.ending}
          onSubmit={(lines) => { dispatch({ type: 'SUBMIT_HOUR', lines }); setSheetOpen(false); }}
          onClose={() => setSheetOpen(false)} />
      )}
    </div>
  );
}
