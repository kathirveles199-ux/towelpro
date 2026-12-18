import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, Factory, LogOut, Languages, Bell, Cog, Users, Truck } from 'lucide-react';
import { t } from './i18n.js';
import { buildFloor, openAlerts, approveBatch, fixAlert, changeMachine, movesFor, emptyOverlay } from './floor.js';
import { useAdminData } from '../shared/adminData.js';
import { withStatus } from './stage2.js';
import { clockNow } from '../tailor/state.js';
import { formatTime } from '../tailor/rules.js';
import { TAILOR_KEY, SUPERVISOR_KEY, readJSON, writeJSON, subscribe } from '../shared/bus.js';
import { play } from '../shared/sounds.js';
import Dashboard from './Dashboard.jsx';
import Floor from './Floor.jsx';
import TailorSheet from './TailorSheet.jsx';
import MachinePicker from './MachinePicker.jsx';
import Machines from './Machines.jsx';
import Team from './Team.jsx';
import Handover from './Handover.jsx';
import FixSheet from './FixSheet.jsx';
import { addConsumable, editConsumable, recordReady, recordDispatch, emptyHandover } from './stage2.js';
import SoundPicker from '../shared/SoundPicker.jsx';
import ShiftInfo from '../shared/ShiftInfo.jsx';
import Brand, { BrandMark, Wordmark } from '../shared/Brand.jsx';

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
  const [fixFor, setFixFor] = useState(null);
  const [toast, setToast] = useState('');
  const ctx = useMemo(() => ({ lang: sv.lang, tr: (k, v) => t(sv.lang, k, v) }), [sv.lang]);
  // Job orders, the active one and prices come from the admin and update live.
  const admin = useAdminData();
  const job = admin.activeJob;
  const jobs = withStatus(admin.jobs, admin.activeBill);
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
  const overlay = { approvals: sv.approvals, fixedAlerts: sv.fixedAlerts, moves: sv.moves ?? [], consumableAdds: sv.consumableAdds ?? [], consumableEdits: sv.consumableEdits ?? {} };
  const handover = sv.handover ?? emptyHandover();
  const floor = useMemo(() => buildFloor(now, overlay, tailorState, job),
    // Rebuild once a minute for sample tailors, or when anything real changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(now / 60000), sv.approvals, sv.fixedAlerts, sv.moves, sv.consumableAdds, sv.consumableEdits, tailorState, job]);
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
    // Needle changes are marked done at once; a repair asks for the service cost first (S-08).
    fix: (alertId, extra) => setSv((s) => ({ ...s, ...fixAlert(s, alertId, now, s.supervisorId, extra) })),
    askFix: (alert) => setFixFor(alert),
    addConsumable: (machine, kind, amount) => setSv((s) => ({ ...s, ...addConsumable({ ...emptyOverlay(), ...s }, machine, kind, amount, now, s.supervisorId) })),
    editConsumable: (log, amount) => setSv((s) => ({ ...s, ...editConsumable({ ...emptyOverlay(), ...s }, log, amount, now, s.supervisorId) })),
    markReady: (flow, entries) => {
      setSv((s) => ({ ...s, handover: recordReady(s.handover ?? emptyHandover(), flow, entries, now, s.supervisorId) }));
      play('saved');
      setToast(tr('readyToast', { n: Object.values(entries).reduce((a, v) => a + (Number(v) || 0), 0) }));
    },
    dispatch: (flow, form) => {
      setSv((s) => ({ ...s, handover: recordDispatch(s.handover ?? emptyHandover(), flow, form, now, s.supervisorId) }));
      play('approved');
      setToast(tr('dispatchToast', { n: Object.values(form.items).reduce((a, v) => a + (Number(v) || 0), 0) }));
    },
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
        <Brand className="sv-brand" />
        <div className="tp-who">
          <strong>{tr('supervisor')}</strong>
          <span>{tr('bill')} {job.billNo} · {formatTime(now)}</span>
        </div>
        <ShiftInfo tr={tr} lang={sv.lang} now={now} />
        <button className="tp-ghost sv-bell" onClick={() => setTab('dashboard')} aria-label={`${tr('alerts')}: ${alerts.length}`}>
          <Bell size={20} aria-hidden="true" />{alerts.length > 0 && <span className="sv-badge">{alerts.length}</span>}
        </button>
        <button className="tp-ghost" onClick={() => setSv({ ...sv, lang: sv.lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {sv.lang === 'en' ? 'தமிழ்' : 'EN'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => setSv({ ...sv, supervisorId: null })} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <main className="tp-main sv-main">
        {tab === 'dashboard' && <Dashboard ctx={ctx} floor={floor} alerts={alerts} now={now} actions={actions} job={job} />}
        {tab === 'floor' && <Floor ctx={ctx} floor={floor} now={now} actions={actions} />}
        {tab === 'machines' && <Machines ctx={ctx} floor={floor} now={now} overlay={overlay} alerts={alerts} actions={actions} prices={admin.prices} />}
        {tab === 'team' && <Team ctx={ctx} floor={floor} now={now} jobs={jobs} />}
        {tab === 'handover' && <Handover ctx={ctx} floor={floor} now={now} handover={handover} actions={actions} jobs={jobs} />}
        <SoundPicker lang={sv.lang} />
        <p className="tp-muted sv-note">{tr('sampleNote')}</p>
      </main>

      <nav className="tp-tabs" aria-label="Tabs">
        <button className={tab === 'dashboard' ? 'on' : ''} onClick={() => setTab('dashboard')} aria-current={tab === 'dashboard'}>
          <LayoutDashboard size={22} aria-hidden="true" /> {tr('dashboard')}
        </button>
        <button className={tab === 'floor' ? 'on' : ''} onClick={() => setTab('floor')} aria-current={tab === 'floor'}>
          <Factory size={22} aria-hidden="true" /> {tr('floorShort')}
        </button>
        <button className={tab === 'machines' ? 'on' : ''} onClick={() => setTab('machines')} aria-current={tab === 'machines'}>
          <Cog size={22} aria-hidden="true" /> {tr('machinesTab')}
        </button>
        <button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')} aria-current={tab === 'team'}>
          <Users size={22} aria-hidden="true" /> {tr('teamTab')}
        </button>
        <button className={tab === 'handover' ? 'on' : ''} onClick={() => setTab('handover')} aria-current={tab === 'handover'}>
          <Truck size={22} aria-hidden="true" /> {tr('handoverTab')}
        </button>
      </nav>

      {openTailor && (
        <TailorSheet key={openTailor.id} ctx={ctx} tailor={openTailor} approveMode={approveMode} jobs={admin.jobs}
          onApprove={(entries) => actions.approve(openTailor, entries)} onClose={() => setOpenId(null)}
          moves={movesFor(overlay, openTailor.id, now)} nameOf={nameOf}
          onChangeMachine={brokenMachines.has(openTailor.machine) && openTailor.status === 'repair' ? () => setPickFor(openTailor.id) : null} />
      )}
      {pickTailor && (
        <MachinePicker ctx={ctx} tailor={pickTailor} floor={floor} brokenMachines={brokenMachines}
          onConfirm={(id, to) => { actions.changeMachine(id, to); setOpenId(null); }} onClose={() => setPickFor(null)} />
      )}
      {fixFor && (
        <FixSheet ctx={ctx} alert={fixFor} onClose={() => setFixFor(null)}
          onSave={(extra) => { actions.fix(fixFor.id, extra); play('repairFixed'); setToast(tr('fixedToast', { m: fixFor.machine })); setFixFor(null); }} />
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
        <BrandMark size={64} onDark={false} />
        <h1 aria-label="TOWEL PRO"><Wordmark height={22} color="var(--tp-navy)" /></h1>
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

