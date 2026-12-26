import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, Factory, ClipboardList, Cog, Package, Truck, Users, CalendarClock, BarChart3, Settings,
  LogOut, Languages, Bell, Clock,
  Menu as MenuIcon, X as CloseIcon,
  KeyRound, ReceiptIndianRupee, Calculator as CalculatorIcon,
} from 'lucide-react';
import { t } from './i18n.js';
import { buildFloor, openAlerts, emptyOverlay, movesFor } from '../supervisor/floor.js';
import { withStatus, jobsOnDay, emptyHandover } from '../supervisor/stage2.js';
import { clockNow } from '../tailor/state.js';
import { formatTime } from '../tailor/rules.js';
import { TAILOR_KEY, SUPERVISOR_KEY, readJSON, writeJSON, subscribe } from '../shared/bus.js';
import { ADMIN_KEY, adminData, withServerOrders } from '../shared/adminData.js';
import { emptyStore } from './rules.js';
import { play } from '../shared/sounds.js';
import Dashboard from '../supervisor/Dashboard.jsx';
import TailorSheet from '../supervisor/TailorSheet.jsx';
import MachinePicker from '../supervisor/MachinePicker.jsx';
import FixSheet from '../supervisor/FixSheet.jsx';
import Handover from '../supervisor/Handover.jsx';
import { floorActions, pickOverlay, withOverlayDefaults, machineRecords } from '../supervisor/actions.js';
import ShiftInfo from '../shared/ShiftInfo.jsx';
import SoundPicker from '../shared/SoundPicker.jsx';
import Brand, { BrandMark, Wordmark } from '../shared/Brand.jsx';
import CostStrip from './CostStrip.jsx';
import FloorHistory from './FloorHistory.jsx';
import JobOrders from './JobOrders.jsx';
import AdminMachines from './AdminMachines.jsx';
import Employees from './Employees.jsx';
import AdminAttendance from './AdminAttendance.jsx';
import AdminSettings, { PinSheet } from './AdminSettings.jsx';
import { resetPin } from './settingsRules.js';
import { PIN_REQUESTS_KEY, openRequests } from '../shared/pin.js';
import { OWNER_KEY, recoveryState } from '../shared/ownerRecovery.js';
import { afterPinReset, declinePinReset } from '../shared/session.js';
import { people as allPeople } from '../shared/settings.js';
import AdminInventory from './AdminInventory.jsx';
import AdminExpenses from './AdminExpenses.jsx';
import Calculator from './Calculator.jsx';
import { stockSummary, stockPrices, partStock } from '../shared/stock.js';
import { setLiveStore } from '../shared/settings.js';
import { attendanceDay } from '../shared/attendance.js';

// SAMPLE ACCOUNT ONLY. In production the server checks the PIN.
import { ADMIN_SESSION_KEY as SESSION_KEY, goToSignIn } from '../shared/session.js';
import { USES_SERVER, serverSignOut } from '../shared/api.js';
import { useServerData, onSignedOut, refreshOrders, send } from '../shared/serverData.js';
import { useServerFloor } from '../shared/serverFloor.js';
import EarlierPending from '../supervisor/EarlierPending.jsx';
import { jobActions } from './jobActions.js';


// The 10 tabs agreed in the requirements, plus Expenses (22 Dec 2026) and Calculator (23 Dec 2026). Stage 1 builds 1–4 and 7.
const TABS = [
  { id: 'dashboard', Icon: LayoutDashboard },
  { id: 'floor', Icon: Factory },
  { id: 'jobs', Icon: ClipboardList },
  { id: 'machines', Icon: Cog },
  { id: 'inventory', Icon: Package },
  { id: 'expenses', Icon: ReceiptIndianRupee },
  { id: 'calculator', Icon: CalculatorIcon },
  { id: 'delivery', Icon: Truck },
  { id: 'employees', Icon: Users },
  { id: 'attendance', Icon: CalendarClock },
  { id: 'reports', Icon: BarChart3, later: 'stage2' },
  { id: 'settings', Icon: Settings },
];

export default function App() {
  const [session, setSession] = useState(() => readJSON(SESSION_KEY, { lang: 'en', adminId: null }));
  const [saved, setStore] = useState(() => ({ ...emptyStore(), ...(readJSON(ADMIN_KEY) ?? {}) }));
  const [sv, setSv] = useState(() => readJSON(SUPERVISOR_KEY, {}));
  const [tailorState, setTailorState] = useState(() => readJSON(TAILOR_KEY));
  const [realNow, setRealNow] = useState(Date.now());
  // Phones and tablets: the sections open as a side menu from the Menu button (client's request 21 Dec 2026).
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWasOpen = useRef(false);
  useEffect(() => {
    // Focus moves into the menu when it opens and back to the Menu button when it closes; the page behind does not scroll.
    if (menuOpen) document.querySelector('.ad-nav button.on, .ad-nav li button')?.focus();
    else if (menuWasOpen.current) document.querySelector('.ad-menu-btn')?.focus();
    menuWasOpen.current = menuOpen;
    document.body.style.overflow = menuOpen ? 'hidden' : '';
  }, [menuOpen]);
  const [tab, setTab] = useState(() => (location.hash.slice(1) && TABS.some((x) => x.id === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard'));
  const [openId, setOpenId] = useState(null);
  const [approveMode, setApproveMode] = useState(false);
  const [pickFor, setPickFor] = useState(null);
  const [fixFor, setFixFor] = useState(null);
  const [toast, setToast] = useState('');
  // Forgot-PIN requests from the sign-in page (21 Dec 2026): the owner decides.
  const [, setPinTick] = useState(0);
  const [pinFor, setPinFor] = useState(null);
  const [settingsPart, setSettingsPart] = useState('shift');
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
  onSignedOut('admin', () => writeJSON(SESSION_KEY, { ...readJSON(SESSION_KEY, {}), adminId: null }));
  useEffect(() => { document.documentElement.lang = session.lang; }, [session.lang]);
  // Factory build: opening a tab reads stock, costs and attendance again at once, not at the next minute.
  useEffect(() => { if (USES_SERVER && session.adminId) refreshOrders({ settings: true }); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribe(TAILOR_KEY, setTailorState), []);
  useEffect(() => subscribe(PIN_REQUESTS_KEY, () => setPinTick((n) => n + 1)), []);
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
    // Factory build: staff details stay on the server, not in this browser's storage.
    writeJSON(ADMIN_KEY, USES_SERVER ? { ...next, people: undefined } : next);
    setLiveStore(next); // this tab follows its own settings at once
    if (message) setToast(message);
    if (sound) play(sound);
  };

  // Job orders: from the server in the factory build.
  const server = useServerData();
  const serverFloor = useServerFloor();
  const store = useMemo(() => withServerOrders(saved, server), [saved, server]);
  const admin = adminData(store);
  // Several orders active at once (20 Dec 2026).
  const active = admin.activeJobs;
  const jobs = withStatus(admin.jobs, admin.activeBills);
  const jobsOn = (n) => (n === 0 ? active : jobsOnDay(n, admin.jobs));
  const now = USES_SERVER ? realNow : clockNow(tailorState?.clock ?? null, realNow);
  const overlay = { ...emptyOverlay(), ...sv, ...(USES_SERVER ? { assignments: server?.assignments ?? [], approvals: {}, moves: serverFloor.moves, fixedAlerts: serverFloor.fixedAlerts,
    ...machineRecords(server?.work), attendance: server?.records?.attendance ?? {}, staffShifts: server?.records?.staffShifts ?? {}, register: server?.records?.register ?? {} } : {}) };
  const handover = USES_SERVER ? { ...emptyHandover(), ...server?.work?.handover } : sv.handover ?? emptyHandover();
  const floor = useMemo(() => (USES_SERVER ? serverFloor.tailors : buildFloor(now, overlay, tailorState, active)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(now / 60000), sv, tailorState, admin.activeBills.join(), store.jobOrders, store.settings, server?.assignments, serverFloor]);
  const alerts = openAlerts(floor);
  const pinReqs = openRequests(USES_SERVER ? server?.setup?.pinRequests ?? [] : readJSON(PIN_REQUESTS_KEY, [])).map((r) => ({ ...r, person: allPeople(store).find((p) => p.id === r.id) })).filter((r) => r.person);
  const bellCount = alerts.length + pinReqs.length;
  // Owner recovery code (21 Dec 2026): remind until a working one is in the safe.
  const recState = !USES_SERVER ? recoveryState(readJSON(OWNER_KEY, {}), session.adminId)
    : !server?.setup ? 'ready' : !server.setup.recovery ? 'none' : server.setup.recovery.usedAt ? 'used' : 'ready';
  const todayAtt = useMemo(() => attendanceDay(now, { now, floor, tailorState, corrections: overlay.attendance ?? {}, moves: sv.moves ?? [], staffShifts: overlay.staffShifts ?? {}, register: overlay.register ?? {} }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, sv.attendance, sv.staffShifts, sv.register, server?.records]);
  const peopleNow = { present: todayAtt.filter((r) => r.present).length, total: todayAtt.length };
  const lowStock = useMemo(() => stockSummary(store, overlay, floor, now).filter((r) => r.low).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.stock, store.settings, sv.partChanges, sv.consumableAdds, sv.consumableEdits, sv.stockOuts, sv.stockIns, floor]);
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

  // One sign-in page for everyone (21 Dec 2026): without a session, go back to it.
  if (!session.adminId) { goToSignIn(); return null; }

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
  const jobsDo = jobActions({ store, save, now, by: session.adminId, tr, toast: setToast });
  const shared = { ctx, floor, now, overlay, alerts, actions, store, save, admin, jobs, handover, prices, by: session.adminId, jobsDo };

  return (
    <div className="tp-app sv-app ad-app">
      <header className="tp-top ad-top" ref={topRef}>
        <button className="tp-ghost tp-icon ad-menu-btn" onClick={() => setMenuOpen(true)} aria-label={tr('openMenu')} aria-expanded={menuOpen} aria-controls="ad-nav">
          <MenuIcon size={22} aria-hidden="true" />
        </button>
        <Brand onDark={false} className="sv-brand ad-brand" />
        <div className="tp-who">
          <strong>{tr('admin')}</strong>
          <span>{active.length > 2 ? tr('nOrders', { n: active.length }) : active.length ? `${tr('bill')} ${active.map((j) => j.billNo).join(', ')}` : '—'} · {formatTime(now)}</span>
        </div>
        <ShiftInfo tr={tr} lang={session.lang} now={now} />
        <button className="tp-ghost sv-bell" onClick={() => setTab('dashboard')} aria-label={`${tr('alerts')}: ${bellCount}`}>
          <Bell size={20} aria-hidden="true" />{bellCount > 0 && <span className="sv-badge">{bellCount}</span>}
        </button>
        <button className="tp-ghost" onClick={() => setSession({ ...session, lang: session.lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {session.lang === 'en' ? 'தமிழ்' : 'EN'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => { if (USES_SERVER) serverSignOut(); setSession({ ...session, adminId: null }); }} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="ad-body">
        {menuOpen && <div className="ad-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <nav id="ad-nav" className={`ad-nav${menuOpen ? ' is-open' : ''}`} aria-label={tr('menu')}
          onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false); }}>
          <div className="ad-nav-head">
            <span>{tr('menu')}</span>
            <button className="tp-ghost tp-icon" onClick={() => setMenuOpen(false)} aria-label={tr('closeMenu')}><CloseIcon size={20} aria-hidden="true" /></button>
          </div>
          <ul>
            {TABS.map(({ id, Icon, later }) => (
              <li key={id}>
                <button className={`${tab === id ? 'on' : ''}${later ? ' is-later' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setMenuOpen(false); if (id === 'settings') setSettingsPart('shift'); }}>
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
              {recState !== 'ready' && (
                <p className="ad-rec-remind" role="status">
                  <KeyRound size={18} aria-hidden="true" /><span>{tr('recRemind')}</span>
                  <button className="tp-outline" onClick={() => { setSettingsPart('recovery'); setTab('settings'); }}>{tr('recRemindGo')}</button>
                </p>
              )}
              {pinReqs.length > 0 && (
                <section className="tp-section ad-pinreq" aria-labelledby="pinreq-h">
                  <h2 id="pinreq-h"><KeyRound size={18} aria-hidden="true" /> {tr('pinReqTitle')} <span className="sv-badge">{pinReqs.length}</span></h2>
                  <p className="tp-muted sv-small">{tr('pinReqHelp')}</p>
                  <ul>
                    {pinReqs.map((r) => (
                      <li key={r.id}>
                        <span>{tr('pinReqLine', { name: r.person.name, id: r.id, time: formatTime(r.at) })}</span>
                        <span className="ad-pinreq-actions">
                          <button className="tp-primary" onClick={() => setPinFor(r.person)}>{tr('resetPin')}</button>
                          <button className="tp-outline" onClick={async () => {
                            if (USES_SERVER) { if (!(await send('POST', '/api/setup', { action: 'declinePinReset', args: { id: r.id } })).ok) { setToast(tr('notSaved')); return; } }
                            else declinePinReset(r.id, Date.now(), session.adminId);
                            setPinTick((n) => n + 1); setToast(tr('pinReqClosed', { name: r.person.name }));
                          }}>{tr('pinReqNotNow')}</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <Dashboard ctx={ctx} floor={floor} alerts={alerts} now={now} actions={{ ...actions, openAttendance: () => setTab('attendance') }} jobs={active} people={peopleNow}
                extra={<CostStrip ctx={ctx} floor={floor} now={now} overlay={overlay} prices={prices} store={store} jobs={admin.jobs} />} />
            </>
          )}
          {tab === 'floor' && USES_SERVER && <EarlierPending ctx={ctx} data={serverFloor} jobs={admin.jobs} onApprove={actions.approveEarlier} />}
          {tab === 'floor' && <FloorHistory {...shared} jobsOn={jobsOn} />}
          {tab === 'jobs' && <JobOrders {...shared} onToast={setToast} />}
          {tab === 'machines' && <AdminMachines {...shared} />}
          {tab === 'delivery' && <>
            <p className="tp-muted ad-note ad-note-top">{tr('deliveryNote')}</p>
            <Handover ctx={ctx} floor={floor} now={now} handover={handover} actions={actions} jobs={jobs.filter((j) => !j.cancelled)} by={session.adminId} />
          </>}
          {tab === 'employees' && <Employees {...shared} onToast={setToast} />}
          {tab === 'calculator' && <Calculator ctx={ctx} floor={floor} now={now} overlay={overlay} prices={prices} store={store} jobs={admin.jobs} />}
          {tab === 'expenses' && <AdminExpenses ctx={ctx} store={store} save={save} now={now} by={session.adminId} onToast={setToast} />}
          {tab === 'inventory' && <AdminInventory actions={actions} ctx={ctx} store={store} save={save} overlay={overlay} floor={floor} now={now} by={session.adminId} onToast={setToast} />}
          {tab === 'settings' && <AdminSettings key={settingsPart} ctx={ctx} store={store} save={save} now={now} by={session.adminId} initialPart={settingsPart} onRecoveryChange={() => setPinTick((n) => n + 1)} onToast={setToast} serverRecovery={server?.setup?.recovery} />}
          {tab === 'attendance' && <AdminAttendance ctx={ctx} now={now} floor={floor} overlay={overlay} tailorState={tailorState} actions={actions} jobsOn={jobsOn} />}
          {current.later && <Later ctx={ctx} tab={tab} kind={current.later} Icon={current.Icon} />}
          <SoundPicker lang={session.lang} />
          <p className="tp-muted sv-note">{tr(USES_SERVER ? 'serverNote' : 'sampleNote')}</p>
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
          onSave={async (extra) => { if (await actions.fix(fixFor.id, extra) === false) return; play('repairFixed'); setToast(tr('fixedToast', { m: fixFor.machine })); setFixFor(null); }} />
      )}
      {pinFor && <PinSheet ctx={ctx} p={pinFor} onClose={() => setPinFor(null)} onSave={async (pin) => {
        if (USES_SERVER) {
          const r = await send('POST', '/api/setup', { action: 'resetPin', args: { id: pinFor.id, pin } });
          setToast(r.ok ? tr('pinSaved', { name: pinFor.name }) : tr('notSaved'));
          if (r.ok) setPinFor(null);
          return;
        }
        try { save(resetPin(store, pinFor.id, pin, Date.now(), session.adminId), tr('pinSaved', { name: pinFor.name })); afterPinReset(pinFor.id, Date.now(), session.adminId); } catch { setToast(tr('notSaved')); }
        setPinFor(null); setPinTick((n) => n + 1);
      }} />}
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

