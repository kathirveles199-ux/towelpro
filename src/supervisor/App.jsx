import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, Factory, LogOut, Languages, Bell, Cog, Users, Truck, Flag, UserCheck, Menu as MenuIcon } from 'lucide-react';
import SideMenu from '../shared/SideMenu.jsx';
import { t } from './i18n.js';
import { buildFloor, openAlerts, movesFor, emptyOverlay } from './floor.js';
import { floorActions, pickOverlay, withOverlayDefaults, machineRecords } from './actions.js';
import { signInCheck, liveStore, people } from '../shared/settings.js';
import { staffShiftKey, staffShiftOf, startStaffShift, endStaffShift } from '../shared/staffShift.js';
import StartScreen from './StartScreen.jsx';
import Sheet from './Sheet.jsx';
import { goToSignIn, logSignOut } from '../shared/session.js';
import { USES_SERVER, serverSignOut } from '../shared/api.js';

import { attendanceDay } from '../shared/attendance.js';
import AttendanceTab from './Register.jsx';
import { useAdminData } from '../shared/adminData.js';
import { useServerData, onSignedOut, refreshOrders, send } from '../shared/serverData.js';
import { useServerFloor } from '../shared/serverFloor.js';
import EarlierPending from './EarlierPending.jsx';
import { stockPrices, partStock } from '../shared/stock.js';
import { withStatus, jobsOnDay } from './stage2.js';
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
import { emptyHandover } from './stage2.js';
import SoundPicker from '../shared/SoundPicker.jsx';
import ShiftInfo from '../shared/ShiftInfo.jsx';
import Brand, { BrandMark, Wordmark } from '../shared/Brand.jsx';

// SAMPLE ACCOUNT ONLY. In production the server checks the PIN.
// The sections, listed in the side menu (client's request 23 Dec 2026; they were tabs at the bottom).
const SECTIONS = [
  { id: 'dashboard', Icon: LayoutDashboard, label: 'dashboard' },
  { id: 'floor', Icon: Factory, label: 'floorShort' },
  { id: 'attendance', Icon: UserCheck, label: 'attTab' },
  { id: 'machines', Icon: Cog, label: 'machinesTab' },
  { id: 'team', Icon: Users, label: 'teamTab' },
  { id: 'handover', Icon: Truck, label: 'handoverTab' },
];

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
  const [endAsk, setEndAsk] = useState(false);
  const [toast, setToast] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const ctx = useMemo(() => ({ lang: sv.lang, tr: (k, v) => t(sv.lang, k, v) }), [sv.lang]);
  // Job orders and which are active come from the admin and update live. Several orders can be
  // active at once (20 Dec 2026); each tailor works on the order assigned here.
  const admin = useAdminData();
  const server = useServerData();
  const serverFloor = useServerFloor();
  const active = admin.activeJobs;
  const activeKey = admin.activeBills.join();
  const jobs = withStatus(admin.jobs, admin.activeBills).filter((j) => !j.cancelled);
  const jobsOn = (n) => (n === 0 ? active : jobsOnDay(n, admin.jobs));
  const { tr } = ctx;

  useEffect(() => { writeJSON(SUPERVISOR_KEY, sv); }, [sv]);
  onSignedOut('supervisor', () => writeJSON(SUPERVISOR_KEY, { ...readJSON(SUPERVISOR_KEY, {}), supervisorId: null }));
  useEffect(() => { document.documentElement.lang = sv.lang; }, [sv.lang]);
  // Factory build: opening a tab reads stock, costs and attendance again at once, not at the next minute.
  useEffect(() => { if (USES_SERVER && sv.supervisorId) refreshOrders({ settings: true }); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribe(TAILOR_KEY, setTailorState), []);
  // The owner (admin mode) can approve, fix and record too: take in floor changes made in another tab,
  // keeping this supervisor's own sign-in and language.
  useEffect(() => subscribe(SUPERVISOR_KEY, (v) => setSv((s) => ({ ...s, ...pickOverlay(v ?? {}) }))), []);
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
  const now = USES_SERVER ? realNow : clockNow(tailorState?.clock ?? null, realNow);
  const overlay = { approvals: USES_SERVER ? {} : sv.approvals, fixedAlerts: USES_SERVER ? serverFloor.fixedAlerts : sv.fixedAlerts, moves: (USES_SERVER ? serverFloor.moves : sv.moves) ?? [], consumableAdds: sv.consumableAdds ?? [], consumableEdits: sv.consumableEdits ?? {}, attendance: (USES_SERVER ? server?.records?.attendance : sv.attendance) ?? {}, partChanges: sv.partChanges ?? [], stockIns: sv.stockIns ?? [], assignments: (USES_SERVER ? server?.assignments : sv.assignments) ?? [], staffShifts: (USES_SERVER ? server?.records?.staffShifts : sv.staffShifts) ?? {}, register: (USES_SERVER ? server?.records?.register : sv.register) ?? {}, stockOuts: sv.stockOuts ?? [], ...(USES_SERVER ? machineRecords(server?.work) : {}) };
  // Material cost uses the prices paid in Inventory (client's decision 19 Dec 2026).
  const prices = stockPrices(liveStore(), overlay, now);
  const handover = USES_SERVER ? { ...emptyHandover(), ...server?.work?.handover } : sv.handover ?? emptyHandover();
  const floor = useMemo(() => (USES_SERVER ? serverFloor.tailors : buildFloor(now, overlay, tailorState, active)),
    // Rebuild once a minute for sample tailors, or when anything real changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Math.floor(now / 60000), sv.approvals, sv.fixedAlerts, sv.moves, sv.consumableAdds, sv.consumableEdits, sv.assignments, server?.assignments, serverFloor, tailorState, activeKey, admin.jobs]);
  const alerts = openAlerts(floor);
  // Everyone present today (tailors by sign-in, helpers and supervisors as marked).
  const todayAtt = useMemo(() => attendanceDay(now, { now, floor, tailorState, corrections: overlay.attendance, moves: sv.moves ?? [], staffShifts: overlay.staffShifts, register: overlay.register }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, sv.attendance, sv.staffShifts, sv.register, server?.records]);
  const peopleNow = { present: todayAtt.filter((r) => r.present).length, total: todayAtt.length };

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

  // One sign-in page for everyone (21 Dec 2026): without a session, go back to it.
  if (!sv.supervisorId) { goToSignIn(); return null; }

  // The supervisor's own shift (21 Dec 2026): a clock screen with Start before work; End shift on the dashboard.
  const me = people().find((p) => p.id === sv.supervisorId);
  const shiftKey = staffShiftKey(now, me?.shiftId ?? 'D');
  const own = staffShiftOf(overlay.staffShifts, shiftKey, sv.supervisorId);
  const working = !!own && !own.out;
  // Factory build: the server records Start and End at its own time.
  const ownShift = async (action) => {
    const r = await send('POST', '/api/records', { action, args: {} });
    if (!r.ok) setToast(tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
    return r.ok;
  };
  const startShift = async () => {
    if (USES_SERVER) { if (!await ownShift('startShift')) return; }
    else setSv((s) => ({ ...s, staffShifts: startStaffShift(s.staffShifts ?? {}, shiftKey, s.supervisorId, now) }));
    play('saved'); setToast(tr('st_startedToast', { t: formatTime(now) }));
  };
  const endShift = async () => {
    if (USES_SERVER) { if (!await ownShift('endShift')) return; }
    else setSv((s) => ({ ...s, staffShifts: endStaffShift(s.staffShifts ?? {}, shiftKey, s.supervisorId, now) }));
    setEndAsk(false); play('saved'); setToast(tr('st_endedToast', { t: formatTime(now) }));
  };

  const actions = floorActions({
    floor, now, by: sv.supervisorId, tr, toast: setToast,
    update: (fn) => setSv((s) => ({ ...s, ...fn(withOverlayDefaults(s)) })),
    ui: {
      open: (id, approve = false) => { setOpenId(id); setApproveMode(approve); },
      pick: setPickFor,
      askFix: setFixFor,
    },
  });

  return (
    <div className={`tp-app sv-app${working ? ' ad-app sv-menu' : ''}`}>
      <header className="tp-top">
        {working && <button className="tp-ghost tp-icon ad-menu-btn" onClick={() => setMenuOpen(true)} aria-label={tr('openMenu')} aria-expanded={menuOpen} aria-controls="side-menu">
          <MenuIcon size={22} aria-hidden="true" />
        </button>}
        <Brand onDark={false} className="sv-brand" />
        <div className="tp-who">
          <strong>{tr('supervisor')}</strong>
          <span>{active.length > 2 ? tr('nOrders', { n: active.length }) : active.length ? `${tr('bill')} ${active.map((j) => j.billNo).join(', ')}` : tr('noOrder')} · {formatTime(now)}</span>
        </div>
        <ShiftInfo tr={tr} lang={sv.lang} now={now} />
        <button className="tp-ghost sv-bell" onClick={() => setTab('dashboard')} aria-label={`${tr('alerts')}: ${alerts.length}`}>
          <Bell size={20} aria-hidden="true" />{alerts.length > 0 && <span className="sv-badge">{alerts.length}</span>}
        </button>
        <button className="tp-ghost" onClick={() => setSv({ ...sv, lang: sv.lang === 'en' ? 'ta' : 'en' })} aria-label="Language / மொழி">
          <Languages size={18} aria-hidden="true" /> {sv.lang === 'en' ? 'தமிழ்' : 'EN'}
        </button>
        <button className="tp-ghost tp-icon" onClick={() => { if (USES_SERVER) serverSignOut(); else logSignOut(sv.supervisorId); setSv({ ...sv, supervisorId: null }); }} aria-label={tr('signOut')}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <div className={working ? 'ad-body' : undefined}>
      {working && <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current={tab} onSelect={setTab}
        items={SECTIONS.map((x) => ({ ...x, label: tr(x.label) }))} title={tr('menu')} closeLabel={tr('closeMenu')} />}
      <main className="tp-main sv-main">
        {working && <h1 className="ad-title">{tr(SECTIONS.find((x) => x.id === tab).label)}</h1>}
        {!working && (!USES_SERVER || server?.records) && <StartScreen ctx={ctx} now={now} name={me?.name ?? sv.supervisorId} shiftId={me?.shiftId ?? 'D'} own={own} onStart={startShift} />}
        {working && tab === 'dashboard' && (
          <div className="sv-shiftbar">
            <span>{tr('st_started', { t: formatTime(own.in) })}</span>
            <button className="tp-outline" onClick={() => setEndAsk(true)}><Flag size={16} aria-hidden="true" /> {tr('st_end')}</button>
          </div>
        )}
        {working && tab === 'dashboard' && USES_SERVER && <EarlierPending ctx={ctx} data={serverFloor} jobs={admin.jobs} onApprove={actions.approveEarlier} />}
        {working && tab === 'dashboard' && <Dashboard ctx={ctx} floor={floor} alerts={alerts} now={now} actions={{ ...actions, openAttendance: () => setTab('attendance') }} jobs={active} people={peopleNow} />}
        {working && tab === 'floor' && <Floor ctx={ctx} floor={floor} now={now} actions={actions} />}
        {working && tab === 'machines' && <Machines ctx={ctx} floor={floor} now={now} overlay={overlay} alerts={alerts} actions={actions} prices={prices} />}
        {working && tab === 'attendance' && <AttendanceTab ctx={ctx} now={now} floor={floor} tailorState={tailorState} overlay={overlay} jobsOn={jobsOn} actions={actions} selfId={sv.supervisorId} />}
        {working && tab === 'team' && <Team ctx={ctx} floor={floor} now={now} jobs={jobs} />}
        {working && tab === 'handover' && <Handover ctx={ctx} floor={floor} now={now} handover={handover} actions={actions} jobs={jobs} by={sv.supervisorId} />}
        <SoundPicker lang={sv.lang} />
        <p className="tp-muted sv-note">{tr(USES_SERVER ? 'serverNote' : 'sampleNote')}</p>
      </main>
      </div>

      {endAsk && (
        <Sheet title={tr('st_end')} onClose={() => setEndAsk(false)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('st_endConfirm', { t: formatTime(now) })}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setEndAsk(false)}>{tr('cancel')}</button>
            <button className="tp-primary" onClick={endShift}>{tr('st_end')}</button>
          </div>
        </Sheet>
      )}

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
        <FixSheet ctx={ctx} alert={fixFor} onClose={() => setFixFor(null)} stock={partStock(liveStore(), overlay, floor, now)} onReceive={actions.receiveStock}
          onSave={async (extra) => { if (await actions.fix(fixFor.id, extra) === false) return; play('repairFixed'); setToast(tr('fixedToast', { m: fixFor.machine })); setFixFor(null); }} />
      )}
      {toast && <div className="sv-toast" role="status">{toast}</div>}
    </div>
  );
}


