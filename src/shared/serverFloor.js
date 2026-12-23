// Factory build: the floor is what the server has recorded, read every few seconds and after each save.
import { useEffect, useState } from 'react';
import { api, USES_SERVER } from './api.js';
import { send } from './serverData.js';

const EVERY_MS = 10000;
const EMPTY = { tailors: [], pending: [], moves: [], fixedAlerts: {} };
let data = EMPTY;
const listeners = new Set();
let timer = null;

export async function refreshFloor() {
  const r = await api('GET', '/api/floor');
  if (!r.ok) return; // weak Wi-Fi: keep showing what was last read (a lost sign-in is handled by serverData)
  data = r.data;
  listeners.forEach((l) => l(data));
}

export function useServerFloor() {
  const [value, setValue] = useState(data);
  useEffect(() => {
    if (!USES_SERVER) return undefined;
    listeners.add(setValue);
    if (!timer) { refreshFloor(); timer = setInterval(refreshFloor, EVERY_MS); }
    return () => { listeners.delete(setValue); if (!listeners.size) { clearInterval(timer); timer = null; } };
  }, []);
  return value;
}

let saving = false;
// Send one change. Answers { ok, code }; the floor is read again either way.
export async function sendFloor(url, body) {
  if (saving) return { ok: false, code: 'busy' }; // a second tap while the first is still on its way
  saving = true;
  const r = await send('POST', url, body);
  await refreshFloor();
  saving = false;
  return { ok: r.ok, code: r.data?.code };
}

// Lines still to be counted that are not on today's floor (entered on an earlier day).
export function earlierPending(floorData) {
  const today = new Set(floorData.tailors.flatMap((t) => t.slots.flatMap((s) => s.lines.map((l) => l.id))));
  const groups = new Map();
  for (const l of floorData.pending) {
    if (today.has(l.lineId)) continue;
    const key = `${l.tailorId} ${l.date}`;
    if (!groups.has(key)) groups.set(key, { key, tailorId: l.tailorId, date: l.date, lines: [] });
    groups.get(key).lines.push(l);
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.tailorId.localeCompare(b.tailorId));
}
