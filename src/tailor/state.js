// Tailor-mode state as a reducer: every change the tailor makes is one named action.
// In production each action becomes an API call; the server is the source of truth.
// Every action carries `now`, the factory clock time, so the rules stay testable.
import { scheduleOn, firstSlotWindow, nextStandardWindow, overtimeWindow, dueSlots, runningSlot, occurrenceFor } from './rules.js';
import { TAILOR_KEY } from '../shared/bus.js';

let seq = 0;
export const newId = (p) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export const initialState = {
  lang: 'en',
  tailorId: null,
  // Demo clock: null = real time. Otherwise simulated time runs `speed` times faster.
  clock: null,
  shift: null,
  alerts: [],
};

export function clockNow(clock, realNow = Date.now()) {
  if (!clock) return realNow;
  return clock.simAt + (realNow - clock.realAt) * clock.speed;
}

function newSlot(window, overtime = false) {
  return { id: newId('SL'), ...window, overtime, status: 'running', lines: [], maint: [] };
}

function withShift(state, patch) {
  return { ...state, shift: { ...state.shift, ...patch } };
}

function mapSlot(state, id, fn) {
  return withShift(state, { slots: state.shift.slots.map((s) => (s.id === id ? fn(s) : s)) });
}

// Close any slot whose clock hour has passed and open the next one (T-05, T-06).
// Loops, so a phone that slept through several hours catches up correctly.
export function advance(state, now) {
  const { shift } = state;
  if (!shift || shift.endedAt || shift.ending) return state;
  let slots = shift.slots;
  let afterHours = shift.afterHours;
  let changed = false;
  for (;;) {
    const cur = slots.find((s) => s.status === 'running');
    if (!cur || now < cur.endsAt) break;
    changed = true;
    slots = slots.map((s) => (s.id === cur.id ? { ...s, status: 'due', closedAt: s.endsAt } : s));
    const next = cur.overtime ? null : nextStandardWindow(cur.endsAt, shift.schedule ?? state.schedule ?? scheduleOn(cur.endsAt));
    if (next) slots = [...slots, newSlot(next)];
    else { afterHours = true; break; }
  }
  return changed ? withShift(state, { slots, afterHours }) : state;
}

const capOvertime = (w, otEnd) => (otEnd && w.endsAt > otEnd ? { ...w, endsAt: otEnd } : w);

function finishIfDone(state, now) {
  const s = state.shift;
  if (s.ending && dueSlots(s).length === 0 && !runningSlot(s)) {
    return withShift(state, { endedAt: s.endRequestedAt ?? now, ending: false });
  }
  return state;
}

export function reducer(state, action) {
  const { now } = action;
  switch (action.type) {
    case 'SET_LANG':
      return { ...state, lang: action.lang };
    case 'SIGN_IN':
      return { ...state, tailorId: action.tailorId, signedInAt: now };
    case 'SIGN_OUT':
      return { ...initialState, lang: state.lang, clock: state.clock };

    // Demo only: switching the clock starts a fresh day so timestamps stay consistent.
    case 'SET_CLOCK':
      return { ...state, clock: action.clock, shift: null, alerts: [], machine: undefined, machineNotice: null };
    case 'SKIP_CLOCK':
      return state.clock ? { ...state, clock: { ...state.clock, simAt: state.clock.simAt + action.ms } } : state;

    // The tailor's shift (client's decisions 20 Dec 2026): its timings are kept on the shift, the work
    // belongs to the date the shift started (a night shift that crosses midnight stays on its start date),
    // and overtime is possible until 2 hours before the next start of the same shift.
    case 'START_SHIFT': {
      const schedule = action.schedule ?? state.schedule ?? scheduleOn(now);
      const w = firstSlotWindow(now, schedule);
      const occ = occurrenceFor(now, schedule);
      const d = new Date(occ.day);
      const shift = {
        date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        startedAt: now, endedAt: null, ending: false, shiftId: action.shiftId ?? 'D', schedule,
        shiftStart: occ.start, shiftEnd: occ.end, otEnd: occ.otEnd,
        pause: null, pauses: [], afterHours: !w, slots: w ? [newSlot(w)] : [],
      };
      return { ...state, shift };
    }

    case 'TICK':
      return advance(state, now);

    // T-20: after the last standard hour the tailor may add an overtime hour.
    case 'ADD_OVERTIME': {
      const s = advance(state, now);
      if (!s.shift.afterHours || runningSlot(s.shift) || s.shift.ending) return s;
      const otEnd = action.otEnd ?? s.shift.otEnd;
      if (otEnd && now >= otEnd) return s; // too close to the next start of this shift
      return withShift(s, { afterHours: false, slots: [...s.shift.slots, newSlot(capOvertime(overtimeWindow(now), otEnd), true)] });
    }

    // T-08: pausing does not stop the clock slot; it only reduces working hours.
    case 'PAUSE': {
      if (!state.shift || state.shift.pause || !runningSlot(state.shift)) return state;
      return withShift(state, { pause: { since: now, reason: action.reason } });
    }
    case 'RESUME': {
      const { pause } = state.shift ?? {};
      if (!pause) return state;
      return withShift(state, { pause: null, pauses: [...state.shift.pauses, { ...pause, until: now }] });
    }

    // T-18 / T-09: machine repair alerts the supervisor and admin and pauses work time.
    case 'RAISE_ALERT': {
      const slot = runningSlot(state.shift);
      const alert = { id: newId('AL'), kind: action.kind, at: now, status: 'open', slotId: slot?.id };
      let s = { ...state, alerts: [alert, ...state.alerts] };
      if (action.kind === 'repair') s = reducer(s, { type: 'PAUSE', reason: 'repair', now });
      return s;
    }

    // Done by the supervisor in production (BR-05); simulated here for the demo.
    case 'SUPERVISOR_FIXED': {
      const alerts = state.alerts.map((a) => (a.status === 'open' ? { ...a, status: 'closed', closedAt: now } : a));
      let s = { ...state, alerts };
      if (s.shift?.pause?.reason === 'repair') s = reducer(s, { type: 'RESUME', now });
      return s;
    }

    case 'LOG_MAINT': {
      const slot = runningSlot(state.shift) ?? state.shift.slots.at(-1);
      if (!slot) return state;
      return mapSlot(state, slot.id, (s) => ({ ...s, maint: [...s.maint, { id: newId('MT'), kind: action.kind, amount: action.amount, ...(action.unit ? { unit: action.unit } : {}), at: now }] }));
    }

    // T-10: ending early closes the running slot now, as a part slot to be entered.
    case 'END_SHIFT': {
      let s = advance(state, now);
      if (s.shift.pause) s = reducer(s, { type: 'RESUME', now });
      const cur = runningSlot(s.shift);
      if (cur) s = mapSlot(s, cur.id, (x) => ({ ...x, status: 'due', closedAt: now, partial: true }));
      s = withShift(s, { ending: true, afterHours: false, endRequestedAt: now });
      return finishIfDone(s, now);
    }

    case 'SUBMIT_SLOT': {
      const lines = action.lines.map((l) => ({ ...l, id: newId('PE'), qty: Number(l.qty), approved: null, returned: null }));
      const s = mapSlot(state, action.slotId, (x) => ({ ...x, lines, status: 'submitted', submittedAt: now }));
      return finishIfDone(s, now);
    }

    // Demo only: imitates the supervisor's batch approval after physical counting (BR-08).
    case 'SUPERVISOR_REVIEW': {
      const slots = state.shift.slots.map((sl) => ({
        ...sl,
        lines: sl.lines.map((l) => {
          if (l.approved != null) return l;
          const returned = l.qty >= 20 ? Math.round(l.qty * 0.04) : 0;
          return { ...l, approved: l.qty - returned, returned };
        }),
      }));
      return withShift(state, { slots });
    }

    // The supervisor's decisions arriving from supervisor mode (BR-05, BR-08).
    // In production these come from the server.
    case 'APPLY_SUPERVISOR': {
      const { approvals = {}, fixedAlerts = {} } = action.overlay ?? {};
      let s = state;
      if (s.shift) {
        let changed = false;
        const slots = s.shift.slots.map((sl) => ({
          ...sl,
          lines: sl.lines.map((l) => {
            const a = approvals[l.id];
            if (!a || l.approved != null) return l;
            changed = true;
            return { ...l, approved: a.approved, returned: a.returned, approvedBy: a.by };
          }),
        }));
        if (changed) s = withShift(s, { slots });
      }
      const fixedRepair = s.alerts.some((a) => a.status === 'open' && a.kind === 'repair' && fixedAlerts[a.id]);
      if (s.alerts.some((a) => a.status === 'open' && fixedAlerts[a.id])) {
        s = { ...s, alerts: s.alerts.map((a) => (a.status === 'open' && fixedAlerts[a.id] ? { ...a, status: 'closed', closedAt: fixedAlerts[a.id].at } : a)) };
      }
      if (fixedRepair && s.shift?.pause?.reason === 'repair' && !s.alerts.some((a) => a.status === 'open' && a.kind === 'repair' && !a.leftMachine)) {
        s = reducer(s, { type: 'RESUME', now });
      }
      // BR-05a: the supervisor moved this tailor to another machine (a swap).
      // Leaving a broken machine ends the repair wait; the repair alert stays with that machine.
      if (action.machine && action.machine !== (s.machine ?? action.homeMachine)) {
        const from = s.machine ?? action.homeMachine;
        s = { ...s, machine: action.machine, machineNotice: { from, to: action.machine, at: now } };
        s = { ...s, alerts: s.alerts.map((a) => (a.status === 'open' && a.kind === 'repair' ? { ...a, leftMachine: true } : a)) };
        if (s.shift?.pause?.reason === 'repair') s = reducer(s, { type: 'RESUME', now });
      }
      // Moved onto a machine that is under repair: waiting, not working, until it is fixed.
      if (action.broken && s.shift && !s.shift.endedAt && !s.shift.pause) s = reducer(s, { type: 'PAUSE', reason: 'repair', now });
      if (action.broken === false && s.shift?.pause?.reason === 'repair' && !s.alerts.some((a) => a.status === 'open' && a.kind === 'repair' && !a.leftMachine)) s = reducer(s, { type: 'RESUME', now });
      return s;
    }

    // Factory build: the day as the server has it. `me` is the signed-in tailor; `skew` puts the phone's
    // clock in step with the factory PC's.
    case 'SERVER': {
      const { me, machine, shift, alerts, skew, unlocked } = action;
      const from = state.machine ?? me.machine;
      const moved = machine && from && machine !== from;
      return { ...state, me, skew, shift, alerts, unlocked, machine: machine ?? me.machine, machineNotice: moved ? { from, to: machine, at: now } : state.machineNotice };
    }

    case 'DISMISS_MACHINE_NOTICE':
      return { ...state, machineNotice: null };

    case 'CLOSE_DAY':
      return { ...state, shift: null, alerts: [] };

    default:
      return state;
  }
}

const KEY = TAILOR_KEY;

// Browser storage is used only so the demo survives a refresh. Not a system of record.
export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...initialState, ...JSON.parse(raw) } : initialState;
  } catch {
    return initialState;
  }
}

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
}
