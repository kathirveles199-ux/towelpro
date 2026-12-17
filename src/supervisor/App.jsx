import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, Factory, LogOut, Languages, Bell } from 'lucide-react';
import { t } from './i18n.js';
import { buildFloor, openAlerts, approveBatch, fixAlert, changeMachine, movesFor, emptyOverlay, JOB } from './floor.js';
import { clockNow } from '../tailor/state.js';
import { formatTime } from '../tailor/rules.js';
import { TAILOR_KEY, SUPERVISOR_KEY, readJSON, writeJSON, subscribe } from '../shared/bus.js';
import { play } from '../shared/sounds.js';
import Dashboard from './Dashboard.jsx';
import Floor from './Floor.jsx';
import TailorSheet from './TailorSheet.jsx';
import MachinePicker from './MachinePicker.jsx';
import SoundPicker from '../shared/SoundPicker.jsx';
import ShiftInfo from '../shared/ShiftInfo.jsx';

// SAMPLE ACCOUNT ONLY. In production the server checks the PIN.
const SUPERVISORS = [{ id: 'S01', pin: '5678', name: 'Supervisor 1' }];

function load() {
  const saved = readJSON(SUPERVISOR_KEY, {});
  return { lang: 'en', supervisorId: null, ...emptyOverlay(), ...saved };
}

export default function App() {
  const [sv, setSv] = useState(load);
  const [tailorState, setTailorState] = useState(() => readJSON(TAILOR_KEY));
  const [realNow, setRealNow] = useState(Date.now());
  const [tab, setTab] = useState('dashboard');
  const [openId, setOpenId] = useState(null);
  const [approveMode, setApproveMode] = useState(false);
  const [pickFor, setPickFor] = useState(null);
  const [toast, setToast] = useState('');
  const ctx = useMemo(() => ({ lang: sv.lang, tr: (k, v) => t(sv.lang, k, v) }), [sv.lang]);
  const { tr } = ctx;

  useEffect(() => { writeJSON(SUPERVISOR_KEY, sv); }, [sv]);
  useEffect(() => { document.documentElement.lang = sv.lang; }, [sv.lang]);
  useEffect(() => subscribe(TAILOR_KEY, setTailorState), []);
  useEffect(() => {
    const id = setInterval(() => setRealNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(id);
  }, [toast]);

  // The demo clock is shared with tailor mode, so both show the same time.
  const now = clockNow(tailorState?.clock ?? null, realNow);
  const overlay = { approvals: sv.approvals, fixedAlerts: sv.fixedAlerts, moves: sv.moves ?? [] };
  const floor = useMemo(() => buildFloor(now, overlay, tailorState),
    // Rebuild once a minute for sample tailors, or when anything real changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(now / 60000), sv.approvals, sv.fixedAlerts, sv.moves, tailorState]);
  const alerts = openAlerts(floor);

  // New alerts make a sound: urgent repeating tone for a repair, single ping for a needle.
  const seenAlerts = useRef(null);
  useEffect(() => {
    const ids = alerts.map((a) => a.id);
    if (seenAlerts.current) {
      const fresh = alerts.filter((a) => !seenAlerts.current.has(a.id));
      if (fresh.some((a) => a.kind === 'repair')) play('newRepair');
      else if (fresh.length) play('newNeedle');
    }
    seenAlerts.current = new Set([...(seenAlerts.current ?? []), ...ids]);
  }, [alerts.map((a) => a.id).join()]);
  const openTailor = floor.find((x) => x.id === openId);
  const pickTailor = floor.find((x) => x.id === pickFor);
  const brokenMachines = new Set(alerts.filter((a) => a.kind === 'repair').map((a) => a.machine));
  const nameOf = (id) => floor.find((x) => x.id === id)?.name ?? id;

  if (!sv.supervisorId) {
    return <SignIn tr={tr} lang={sv.lang} onLang={(lang) => setSv({ ...sv, lang })}
      onSignIn={(supervisorId) => setSv({ ...sv, supervisorId })} />;
  }

  const actions = {
    open: (id, approve = false) => { setOpenId(id); setApproveMode(approve); },
    pickMachine: (tailorId) => setPickFor(tailorId),
    changeMachine: (tailorId, to) => {
      const a = floor.find((x) => x.id === tailorId); const b = floor.find((x) => x.machine === to);
      setSv((s) => ({ ...s, ...changeMachine({ ...emptyOverlay(), ...s }, floor, tailorId, to, now, s.supervisorId) }));
      play('machineChanged');
      setToast(tr('swappedToast', { a: a.name, to, b: b.name, from: a.machine }));
      setPickFor(null);
    },
    fix: (alertId) => setSv((s) => ({ ...s, ...fixAlert(s, alertId, now, s.supervisorId) })),
    approve: (tailor, entries) => {
      setSv((s) => ({ ...s, ...approveBatch(s, entries, now, s.supervisorId) }));
      play('saved');
      const n = entries.reduce((a, e) => a + e.qty - Number(e.returned), 0);
      setToast(tr('approvedToast', { n, name: tailor.name }));
      setOpenId(null);
    },
  };

  return (
    <div className="tp-app sv-app">
      <header className="tp-top">
        <div className="tp-who">
          <strong>{tr('supervisor')}</strong>
          <span>{tr('bill')} {JOB.billNo} · {formatTime(now)}</span>
        </div>
        <ShiftInfo tr={tr} lang={sv.lang} now={now} />
        <button className="tp-ghost sv-bell" onClick={() => setTab('dashboard')} aria-label={`${tr('alerts')}: ${alerts.length}`}>
          <Bell size={20} aria-hidden="true" />{alerts.length > 0 && <span className="sv-badge">{alerts.length}</span>}
        </button>
        <button className="tp-ghost" onClick={() => setSv({ ...sv, lang: sv.lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {sv.lang === 'en' ? 'தமிழ்' : 'English'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => setSv({ ...sv, supervisorId: null })} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <main className="tp-main sv-main">
        {tab === 'dashboard'
          ? <Dashboard ctx={ctx} floor={floor} alerts={alerts} now={now} actions={actions} />
          : <Floor ctx={ctx} floor={floor} now={now} actions={actions} />}
        <SoundPicker lang={sv.lang} />
        <p className="tp-muted sv-note">{tr('sampleNote')} {tr('nextStage')}</p>
      </main>

      <nav className="tp-tabs" aria-label="Tabs">
        <button className={tab === 'dashboard' ? 'on' : ''} onClick={() => setTab('dashboard')} aria-current={tab === 'dashboard'}>
          <LayoutDashboard size={22} aria-hidden="true" /> {tr('dashboard')}
        </button>
        <button className={tab === 'floor' ? 'on' : ''} onClick={() => setTab('floor')} aria-current={tab === 'floor'}>
          <Factory size={22} aria-hidden="true" /> {tr('floorShort')}
        </button>
      </nav>

      {openTailor && (
        <TailorSheet key={openTailor.id} ctx={ctx} tailor={openTailor} approveMode={approveMode}
          onApprove={(entries) => actions.approve(openTailor, entries)} onClose={() => setOpenId(null)}
          moves={movesFor(overlay, openTailor.id, now)} nameOf={nameOf}
          onChangeMachine={brokenMachines.has(openTailor.machine) && openTailor.status === 'repair' ? () => setPickFor(openTailor.id) : null} />
      )}
      {pickTailor && (
        <MachinePicker ctx={ctx} tailor={pickTailor} floor={floor} brokenMachines={brokenMachines}
          onConfirm={(id, to) => { actions.changeMachine(id, to); setOpenId(null); }} onClose={() => setPickFor(null)} />
      )}
      {toast && <div className="sv-toast" role="status">{toast}</div>}
    </div>
  );
}

function SignIn({ tr, lang, onLang, onSignIn }) {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const s = SUPERVISORS.find((x) => x.id === id.trim().toUpperCase() && x.pin === pin);
    if (!s) { setError(tr('wrongPin')); return; }
    onSignIn(s.id);
  }
  return (
    <div className="tp-signin">
      <div className="tp-brand">
        <svg viewBox="0 0 120 12" aria-hidden="true" className="tp-seam"><line x1="0" y1="6" x2="120" y2="6" /></svg>
        <h1>TOWEL PRO</h1>
        <p>{tr('signInTitle')}</p>
      </div>
      <form onSubmit={submit} className="tp-form" noValidate>
        <label>{tr('employeeId')}
          <input value={id} onChange={(e) => { setId(e.target.value); setError(''); }} autoCapitalize="characters" autoComplete="username" placeholder="S01" />
        </label>
        <label>{tr('pin')}
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            type="password" inputMode="numeric" autoComplete="current-password" placeholder="••••" />
        </label>
        {error && <p className="tp-error" role="alert">{error}</p>}
        <button className="tp-primary tp-wide" type="submit">{tr('signIn')}</button>
        <p className="tp-hint">{tr('demoHint')}</p>
      </form>
      <button className="tp-link" onClick={() => onLang(lang === 'en' ? 'ta' : 'en')}>
        {lang === 'en' ? 'தமிழில் காட்டு' : 'Show in English'}
      </button>
    </div>
  );
}

