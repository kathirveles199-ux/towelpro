// The factory build's job orders and assignments live on the server, so every phone sees the same ones.
// Read every few seconds and after each save. The public demo does not use this.
import { useEffect, useState } from 'react';
import { api, USES_SERVER } from './api.js';
import { goToSignIn } from './session.js';
import { setLiveStore } from './settings.js';
import { setServerDays, setServerPieces, setServerWork, setServerSignIns, serverWork } from './serverDays.js';
import { readJSON } from './bus.js';
import { ADMIN_KEY } from './adminData.js';

const EVERY_MS = 10000;
let data = null;                 // { jobOrders, activeBills, assignments, myBill } once read
const listeners = new Set();
let signedOut = () => {};        // each screen clears its own sign-in here
let screen = null;               // which screen is open: 'admin' | 'supervisor' | 'tailor'
export const onSignedOut = (role, fn) => { screen = role; signedOut = fn; };
let timer = null;
let setup = null;               // people and settings; they change rarely, so they are read less often
let polls = 0;
let records = null;             // attendance (and, for the admin, expenses)
let work = null;                // stock, parts, machine entries, delivery, earlier days

// Settings and people from the server replace whatever this browser has saved.
export const withSetup = (store, s) => ({
  ...store, fromServer: true, people: s?.people ?? [], employees: [],
  settings: { ...(store?.settings ?? {}), users: {}, assign: {}, ...(s?.settings ?? {}) },
  stock: { min: s?.stock?.min ?? {}, receipts: serverWork.receipts },
});

export async function refreshOrders({ settings = false } = {}) {
  if (settings || !setup || polls++ % 6 === 0) {
    const s = await api('GET', '/api/setup');
    if (s.ok) { setup = s.data; setLiveStore(withSetup(readJSON(ADMIN_KEY) ?? {}, setup)); }
  }
  // Attendance and expenses: supervisor and admin screens, about once a minute and after each save.
  if (screen !== 'tailor' && (settings || !records || polls % 6 === 1)) {
    const x = await api('GET', '/api/records');
    if (x.ok) { records = x.data; setServerDays(records.tailorDays); setServerPieces(records.pieces); setServerSignIns(records.signIns); }
    const w = await api('GET', '/api/work');
    if (w.ok) {
      work = w.data; setServerWork(work);
      if (setup) setLiveStore(withSetup(readJSON(ADMIN_KEY) ?? {}, setup)); // prices come from the receipts
    }
  }
  const r = await api('GET', '/api/job-orders');
  // One sign-in per device: if someone else has signed in here since, this screen is no longer theirs.
  if (r.status === 401 || (r.ok && screen && r.data.mode !== screen)) { signedOut(); goToSignIn(); return; }
  if (!r.ok) return; // weak Wi-Fi: keep showing what was last read
  data = { jobOrders: r.data.jobs, activeBills: r.data.activeBills, assignments: r.data.assignments ?? [], myBill: r.data.myBill ?? null, setup, records, work };
  listeners.forEach((l) => l(data));
}

export function useServerData() {
  const [value, setValue] = useState(data);
  useEffect(() => {
    if (!USES_SERVER) return undefined;
    listeners.add(setValue);
    if (!timer) { refreshOrders(); timer = setInterval(() => refreshOrders(), EVERY_MS); }
    return () => { listeners.delete(setValue); if (!listeners.size) { clearInterval(timer); timer = null; } };
  }, []);
  return value;
}

// A save carries an id made here, so a repeat on weak Wi-Fi is not saved twice.
const requestId = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));
export async function send(method, url, body) {
  const r = await api(method, url, body, { 'X-Request-Id': requestId() });
  if (r.status === 401) { signedOut(); goToSignIn(); }
  else await refreshOrders({ settings: true });
  return r;
}
