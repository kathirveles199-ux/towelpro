import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, Factory, ClipboardList, Cog, Package, Truck, Users, CalendarClock, BarChart3, Settings,
  LogOut, Languages, Bell, Clock,
} from 'lucide-react';
import { t } from './i18n.js';
import { buildFloor, openAlerts, emptyOverlay, movesFor } from '../supervisor/floor.js';
import { withStatus, jobsOnDay, emptyHandover } from '../supervisor/stage2.js';
import { clockNow } from '../tailor/state.js';
import { formatTime } from '../tailor/rules.js';
import { TAILOR_KEY, SUPERVISOR_KEY, readJSON, writeJSON, subscribe } from '../shared/bus.js';
import { ADMIN_KEY, adminData } from '../shared/adminData.js';
import { emptyStore } from './rules.js';
import { play } from '../shared/sounds.js';
import Dashboard from '../supervisor/Dashboard.jsx';
import TailorSheet from '../supervisor/TailorSheet.jsx';
import MachinePicker from '../supervisor/MachinePicker.jsx';
import FixSheet from '../supervisor/FixSheet.jsx';
import Handover from '../supervisor/Handover.jsx';
import { floorActions, pickOverlay, withOverlayDefaults } from '../supervisor/actions.js';
import ShiftInfo from '../shared/ShiftInfo.jsx';
import SoundPicker from '../shared/SoundPicker.jsx';
import Brand, { BrandMark, Wordmark } from '../shared/Brand.jsx';
import CostStrip from './CostStrip.jsx';
import FloorHistory from './FloorHistory.jsx';
import JobOrders from './JobOrders.jsx';
import AdminMachines from './AdminMachines.jsx';
import Employees from './Employees.jsx';
import AdminAttendance from './AdminAttendance.jsx';
import AdminSettings from './AdminSettings.jsx';
import AdminInventory from './AdminInventory.jsx';
import { stockSummary, stockPrices, partStock } from '../shared/stock.js';
import { setLiveStore } from '../shared/settings.js';
import { attendanceDay } from '../shared/attendance.js';

// SAMPLE ACCOUNT ONLY. In production the server checks the PIN.
const ADMINS = [{ id: 'A01', pin: '2580', name: 'Owner' }];
const SESSION_KEY = 'towelpro.admin.session.v1';

// The 10 tabs agreed in the requirements. Stage 1 builds 1–4 and 7.
const TABS = [
  { id: 'dashboard', Icon: LayoutDashboard },
  { id: 'floor', Icon: Factory },
  { id: 'jobs', Icon: ClipboardList },
  { id: 'machines', Icon: Cog },
  { id: 'inventory', Icon: Package },
  { id: 'delivery', Icon: Truck },
  { id: 'employees', Icon: Users },
  { id: 'attendance', Icon: CalendarClock },
  { id: 'reports', Icon: BarChart3, later: 'stage2' },
  { id: 'settings', Icon: Settings },
];

export default function App() {
  const [session, setSession] = useState(() => readJSON(SESSION_KEY, { lang: 'en', adminId: null }));
  const [store, setStore] = useState(() => ({ ...emptyStore(), ...(readJSON(ADMIN_KEY) ?? {}) }));
  const [sv, setSv] = useState(() => readJSON(SUPERVISOR_KEY, {}));
  const [tailorState, setTailorState] = useState(() => readJSON(TAILOR_KEY));
  const [realNow, setRealNow] = useState(Date.now());
  const [tab, setTab] = useState(() => (location.hash.slice(1) && TABS.some((x) => x.id === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard'));
  const [openId, setOpenId] = useState(null);
  const [approveMode, setApproveMode] = useState(false);
  const [pickFor, setPickFor] = useState(null);
  const [fixFor, setFixFor] = useState(null);
  const [toast, setToast] = useState('');
  const ctx = useMemo(() => ({ lang: session.lang, tr: (k, v) => t(session.lang, k, v) }), [session.lang]);
  const { tr } = ctx;
  const topRef = useRef(null);

  // The menu sticks just under the header, whose height changes with screen width and language.
  useEffect(() => {
    const el = topRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--ad-top', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, [session.adminId]);

  useEffect(() => { writeJSON(SESSION_KEY, session); }, [session]);
  useEffect(() => { document.documentElement.lang = session.lang; }, [session.lang]);
  useEffect(() => subscribe(TAILOR_KEY, setTailorState), []);
  useEffect(() => subscribe(SUPERVISOR_KEY, (v) => setSv(v ?? {})), []);
  // Another admin tab changed the data: take it.
  useEffect(() => subscribe(ADMIN_KEY, (v) => setStore({ ...emptyStore(), ...(v ?? {}) })), []);
  useEffect(() => {
    history.replaceState(null, '', `#${tab}`); window.scrollTo(0, 0);
    // On phones the menu is a strip: keep the open section in view.
    document.querySelector('.ad-nav button.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab, session.adminId]);
  useEffect(() => {
    const id = setInterval(() => setRealNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  // Every change the admin makes is saved, so tailor and supervisor screens pick it up at once.
  const save = (next, message, sound = 'saved') => {
    setStore(next);
    writeJSON(ADMIN_KEY, next);
    setLiveStore(next); // this tab follows its own settings at once
    if (message) setToast(message);
    if (sound) play(sound);
  };

  const admin = adminData(store);
  // Several orders active at once (20 Dec 2026).
  const active = admin.activeJobs;
  const jobs = withStatus(admin.jobs, admin.activeBills);
  const jobsOn = (n) => (n === 0 ? active : jobsOnDay(n, admin.jobs));
  const now = clockNow(tailorState?.clock ?? null, realNow);
  const overlay = { ...emptyOverlay(), ...sv };
  const handover = sv.handover ?? emptyHandover();
  const floor = useMemo(() => buildFloor(now, overlay, tailorState, active),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(now / 60000), sv, tailorState, admin.activeBills.join(), store.jobOrders, store.settings]);
  const alerts = openAlerts(floor);
  const todayAtt = useMemo(() => attendanceDay(now, { now, floor, tailorState, corrections: sv.attendance ?? {}, moves: sv.moves ?? [] }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, sv.attendance]);
  const peopleNow = { present: todayAtt.filter((r) => r.present).length, total: todayAtt.length };
  const lowStock = useMemo(() => stockSummary(store, overlay, floor, now).filter((r) => r.low).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.stock, store.settings, sv.partChanges, sv.consumableAdds, sv.consumableEdits, floor]);
  const openTailor = floor.find((x) => x.id === openId);
  const pickTailor = floor.find((x) => x.id === pickFor);
  const brokenMachines = new Set(alerts.filter((a) => a.kind === 'repair').map((a) => a.machine));
  const nameOf = (id) => floor.find((x) => x.id === id)?.name ?? id;

  // Alerts reach the admin too (T-18): the same sounds as the supervisor hears.
  const seenAlerts = useRef(null);
  useEffect(() => {
    if (!session.adminId) return;
    if (seenAlerts.current) {
      const fresh = alerts.filter((a) => !seenAlerts.current.has(a.id));
      if (fresh.some((a) => a.kind === 'repair')) play('newRepair');
      else if (fresh.length) play('newNeedle');
    }
    seenAlerts.current = new Set([...(seenAlerts.current ?? []), ...alerts.map((a) => a.id)]);
  }, [alerts.map((a) => a.id).join(), session.adminId]);

  if (!session.adminId) {
    return <SignIn tr={tr} lang={session.lang} onLang={(lang) => setSession({ ...session, lang })}
      onSignIn={(adminId) => setSession({ ...session, adminId })} />;
  }

  // The owner can do everything the supervisor can (client's decision, 18 Dec 2026).
  // Changes go into the shared floor record, signed with the admin's ID.
  const actions = floorActions({
    floor, now, by: session.adminId, tr, toast: setToast,
    update: (fn) => setSv((s) => {
      const changed = fn(withOverlayDefaults(s));
      writeJSON(SUPERVISOR_KEY, { ...readJSON(SUPERVISOR_KEY, {}), ...pickOverlay(changed) });
      return { ...s, ...changed };
    }),
    ui: {
      open: (id, approve = false) => { setOpenId(id); setApproveMode(approve); },
      pick: setPickFor,
      askFix: setFixFor,
    },
  });
  const current = TABS.find((x) => x.id === tab);
  // Material cost uses the prices paid in Inventory (client's decision 19 Dec 2026).
  const prices = stockPrices(store, overlay, now);
  const shared = { ctx, floor, now, overlay, alerts, actions, store, save, admin, jobs, handover, prices, by: session.adminId };

  return (
    <div className="tp-app sv-app ad-app">
      <header className="tp-top ad-top" ref={topRef}>
        <Brand className="sv-brand ad-brand" />
        <div className="tp-who">
          <strong>{tr('admin')}</strong>
          <span>{active.length > 2 ? tr('nOrders', { n: active.length }) : active.length ? `${tr('bill')} ${active.map((j) => j.billNo).join(', ')}` : '—'} · {formatTime(now)}</span>
        </div>
        <ShiftInfo tr={tr} lang={session.lang} now={now} />
        <button className="tp-ghost sv-bell" onClick={() => setTab('dashboard')} aria-label={`${tr('alerts')}: ${alerts.length}`}>
          <Bell size={20} aria-hidden="true" />{alerts.length > 0 && <span className="sv-badge">{alerts.length}</span>}
        </button>
        <button className="tp-ghost" onClick={() => setSession({ ...session, lang: session.lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {session.lang === 'en' ? 'தமிழ்' : 'EN'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => setSession({ ...session, adminId: null })} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="ad-body">
        <nav className="ad-nav" aria-label={tr('menu')}>
          <ul>
            {TABS.map(({ id, Icon, later }) => (
              <li key={id}>
                <button className={`${tab === id ? 'on' : ''}${later ? ' is-later' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
                  <Icon size={19} aria-hidden="true" />
                  <span>{tr(`tab_${id}`)}</span>
                  {later && <small>{later === 'wait' ? tr('pendingTag') : tr('stage2')}</small>}
                  {id === 'inventory' && lowStock > 0 && <small className="ad-navbad" aria-label={tr('inv_lowCount', { n: lowStock })}>{lowStock}</small>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="tp-main sv-main ad-main" id="main">
          <h1 className="ad-title">{tr(`tab_${tab}`)}</h1>
          {tab === 'dashboard' && (
            <>
              <Dashboard ctx={ctx} floor={floor} alerts={alerts} now={now} actions={{ ...actions, openAttendance: () => setTab('attendance') }} jobs={active} people={peopleNow}
                extra={<CostStrip ctx={ctx} floor={floor} now={now} overlay={overlay} prices={prices} />} />
            </>
          )}
          {tab === 'floor' && <FloorHistory {...shared} jobsOn={jobsOn} />}
          {tab === 'jobs' && <JobOrders {...shared} onToast={setToast} />}
          {tab === 'machines' && <AdminMachines {...shared} />}
          {tab === 'delivery' && <>
            <p className="tp-muted ad-note ad-note-top">{tr('deliveryNote')}</p>
            <Handover ctx={ctx} floor={floor} now={now} handover={handover} actions={actions} jobs={jobs.filter((j) => !j.cancelled)} />
          </>}
          {tab === 'employees' && <Employees {...shared} />}
          {tab === 'inventory' && <AdminInventory ctx={ctx} store={store} save={save} overlay={overlay} floor={floor} now={now} by={session.adminId} />}
          {tab === 'settings' && <AdminSettings ctx={ctx} store={store} save={save} now={now} by={session.adminId} />}
          {tab === 'attendance' && <AdminAttendance ctx={ctx} now={now} floor={floor} overlay={overlay} tailorState={tailorState} actions={actions} jobsOn={jobsOn} />}
          {current.later && <Later ctx={ctx} tab={tab} kind={current.later} Icon={current.Icon} />}
          <SoundPicker lang={session.lang} />
          <p className="tp-muted sv-note">{tr('sampleNote')}</p>
        </main>
      </div>

      {openTailor && (
        <TailorSheet key={openTailor.id} ctx={ctx} tailor={openTailor} approveMode={approveMode} jobs={admin.jobs}
          onApprove={(entries) => actions.approve(openTailor, entries)} onClose={() => setOpenId(null)}
          moves={movesFor(overlay, openTailor.id, now)} nameOf={nameOf}
          activeJobs={active} onAssign={(b) => actions.assignOrder(openTailor, b)}
          onChangeMachine={brokenMachines.has(openTailor.machine) && openTailor.status === 'repair' ? () => setPickFor(openTailor.id) : null} />
      )}
      {pickTailor && (
        <MachinePicker ctx={ctx} tailor={pickTailor} floor={floor} brokenMachines={brokenMachines}
          onConfirm={(id, to) => { actions.changeMachine(id, to); setOpenId(null); }} onClose={() => setPickFor(null)} />
      )}
      {fixFor && (
        <FixSheet ctx={ctx} alert={fixFor} onClose={() => setFixFor(null)} stock={partStock(store, overlay, floor, now)} onReceive={actions.receiveStock}
          onSave={(extra) => { actions.fix(fixFor.id, extra); play('repairFixed'); setToast(tr('fixedToast', { m: fixFor.machine })); setFixFor(null); }} />
      )}
      {toast && <div className="sv-toast" role="status">{toast}</div>}
    </div>
  );
}

// Tabs 5–6 wait for the owner's details; 8–10 come in stage 2.
function Later({ ctx, tab, kind, Icon }) {
  const { tr } = ctx;
  const name = tr(`tab_${tab}`);
  return (
    <section className="tp-section ad-later">
      <span className="ad-later-icon" aria-hidden="true">{kind === 'wait' ? <Icon size={28} /> : <Clock size={28} />}</span>
      <div>
        <h2>{kind === 'wait' ? tr('waitTitle', { tab: name }) : tr('soonTitle', { tab: name })}</h2>
        <p>{kind === 'wait' ? tr('waitBody') : tr(`soonBody_${tab}`)}</p>
      </div>
    </section>
  );
}

function SignIn({ tr, lang, onLang, onSignIn }) {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const a = ADMINS.find((x) => x.id === id.trim().toUpperCase() && x.pin === pin);
    if (!a) { setError(tr('wrongPin')); return; }
    onSignIn(a.id);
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
          <input value={id} onChange={(e) => { setId(e.target.value); setError(''); }} autoCapitalize="characters" autoComplete="username" placeholder="A01" />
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
