// Demo link between tailor mode and supervisor mode on the SAME device and browser.
// Each mode saves its state under its own key; the other mode listens for changes.
// This stands in for the backend: in production both read and write through the API,
// which is what makes it work across different phones and tablets.

export const TAILOR_KEY = 'towelpro.tailor.demo.v2';
export const SUPERVISOR_KEY = 'towelpro.supervisor.demo.v1';

export function readJSON(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

// Calls `cb` with the new value whenever ANOTHER tab or page changes `key`.
export function subscribe(key, cb) {
  const onStorage = (e) => { if (e.key === key) cb(readJSON(key)); };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
