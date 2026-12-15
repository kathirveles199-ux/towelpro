// Tailor-mode state as a reducer: every change the tailor makes is one action.
// In production each action becomes an API call; the server is the source of truth.
import { HOUR_MS, hourElapsed } from './rules.js';

let seq = 0;
export const newId = (p) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export const initialState = {
  lang: 'en',
  tailorId: null,
  hourMs: HOUR_MS,
  shift: null,
  alerts: [],
};

const current = (shift) => shift.hours[shift.hours.length - 1];

function newHour(n, now) {
  return { n, startedAt: now, resumedAt: now, activeMs: 0, status: 'running', lines: [], maint: [] };
}

function updateCurrent(state, fn) {
  const hours = state.shift.hours.slice();
  hours[hours.length - 1] = fn(hours[hours.length - 1]);
  return { ...state, shift: { ...state.shift, hours } };
}

function stopClock(hour, now) {
  return { ...hour, activeMs: hourElapsed(hour, now), resumedAt: null };
}

export function reducer(state, action) {
  const { now } = action;
  switch (action.type) {
    case 'SET_LANG':
      return { ...state, lang: action.lang };
    case 'SET_SPEED':
      return { ...state, hourMs: action.hourMs };
    case 'SIGN_IN':
      return { ...state, tailorId: action.tailorId, signedInAt: now };
    case 'SIGN_OUT':
      return { ...initialState, lang: state.lang, hourMs: state.hourMs };

    case 'START_SHIFT':
      return { ...state, shift: { date: action.date, startedAt: now, endedAt: null, ending: false, pause: null, pauses: [], hours: [newHour(1, now)] } };

    case 'TICK': {
      const hour = state.shift && current(state.shift);
      if (!hour || hour.status !== 'running') return state;
      if (hourElapsed(hour, now) < state.hourMs) return state;
      return updateCurrent(state, (h) => ({ ...h, activeMs: state.hourMs, resumedAt: null, status: 'due', dueAt: now }));
    }

    case 'PAUSE': {
      const hour = current(state.shift);
      if (hour.status !== 'running') return state;
      const s = updateCurrent(state, (h) => ({ ...stopClock(h, now), status: 'paused' }));
      return { ...s, shift: { ...s.shift, pause: { since: now, reason: action.reason } } };
    }

    case 'RESUME': {
      const { pause } = state.shift;
      if (!pause) return state;
      const s = updateCurrent(state, (h) => ({ ...h, status: 'running', resumedAt: now }));
      return { ...s, shift: { ...s.shift, pause: null, pauses: [...s.shift.pauses, { ...pause, until: now }] } };
    }

    // T-18 / T-09: machine repair alerts the supervisor and admin and pauses the timer.
    case 'RAISE_ALERT': {
      const alert = { id: newId('AL'), kind: action.kind, at: now, status: 'open', hour: current(state.shift).n };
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

    case 'LOG_MAINT':
      return updateCurrent(state, (h) => ({ ...h, maint: [...h.maint, { id: newId('MT'), kind: action.kind, amount: action.amount, at: now }] }));

    // T-10: at shift end the running hour becomes due immediately, as a partial hour.
    case 'END_SHIFT': {
      let s = state;
      if (s.shift.pause) s = reducer(s, { type: 'RESUME', now });
      s = updateCurrent(s, (h) => (h.status === 'submitted' ? h : { ...stopClock(h, now), status: 'due', dueAt: now, partial: true }));
      return { ...s, shift: { ...s.shift, ending: true } };
    }

    case 'SUBMIT_HOUR': {
      const lines = action.lines.map((l) => ({ ...l, id: newId('PE'), qty: Number(l.qty), approved: null, returned: null }));
      let s = updateCurrent(state, (h) => ({ ...h, lines, status: 'submitted', submittedAt: now }));
      if (s.shift.ending) return { ...s, shift: { ...s.shift, endedAt: now } };
      const hours = [...s.shift.hours, newHour(s.shift.hours.length + 1, now)];
      return { ...s, shift: { ...s.shift, hours } };
    }

    // Demo only: imitates the supervisor's batch approval after physical counting (BR-08).
    case 'SUPERVISOR_REVIEW': {
      const hours = state.shift.hours.map((h) => ({
        ...h,
        lines: h.lines.map((l) => {
          if (l.approved != null) return l;
          const returned = l.qty >= 20 ? Math.round(l.qty * 0.04) : 0;
          return { ...l, approved: l.qty - returned, returned };
        }),
      }));
      return { ...state, shift: { ...state.shift, hours } };
    }

    case 'CLOSE_DAY':
      return { ...state, shift: null };

    default:
      return state;
  }
}

const KEY = 'towelpro.tailor.demo.v1';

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
