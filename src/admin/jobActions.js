// What the admin can do with a job order. The demo changes the browser's copy; the factory build asks the
// server, which checks the same rules again.
import { createJobOrder, updateQueuedJob, setCustomerPrices, makeActive, moveBackToQueue, finishStitching, cancelJob, restoreJob } from './rules.js';
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';

let saving = false;

// Each answers true when saved. `message` is shown once the save has happened.
export function jobActions({ store, save, now, by, tr, toast }) {
  if (!USES_SERVER) {
    const keep = (next, message, sound) => { save(next, message, sound); return true; };
    return {
      create: async (draft, message) => keep(createJobOrder(store, draft, now, by), message),
      update: async (bill, draft, message) => keep(updateQueuedJob(store, bill, draft, now, by), message),
      prices: async (bill, prices, message) => keep(setCustomerPrices(store, bill, prices, now, by), message),
      event: async (bill, event, message, reason = '') => {
        const fn = { makeActive, moveBack: moveBackToQueue, finishStitching, restore: restoreJob }[event];
        const next = event === 'cancel' ? cancelJob(store, bill, reason, now, by) : fn(store, bill, now, by);
        return keep(next, message, event === 'makeActive' ? 'approved' : 'saved');
      },
    };
  }
  const ask = async (method, url, body, message) => {
    if (saving) return false; // a second tap while the first save is still on its way
    saving = true;
    const r = await send(method, url, body);
    saving = false;
    if (r.ok) { if (message) toast(message); return true; }
    toast(tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
    return false;
  };
  const bill = (b) => `/api/job-orders/${encodeURIComponent(b)}`;
  return {
    create: (draft, message) => ask('POST', '/api/job-orders', draft, message),
    update: (b, draft, message) => ask('PUT', bill(b), draft, message),
    prices: (b, prices, message) => ask('PUT', `${bill(b)}/prices`, prices, message),
    event: (b, event, message, reason = '') => ask('POST', `${bill(b)}/events`, event === 'cancel' ? { event, reason: reason.trim() } : { event }, message),
  };
}
