// Factory build: the tailor's day is kept by the server. Each tap is sent to it, and the screen shows what
// the server answers, so a phone never decides the time, the rate or what has been saved.
import { useEffect, useRef } from 'react';
import { api, USES_SERVER } from '../shared/api.js';
import { send, refreshOrders } from '../shared/serverData.js';
import { goToSignIn } from '../shared/session.js';

const EVERY_MS = 10000;

// The request for each action of the screen. null: nothing to send.
export function callFor(a) {
  const day = (step) => [`/api/my/day/${step}`];
  switch (a.type) {
    case 'START_SHIFT': return day('start');
    case 'ADD_OVERTIME': return day('overtime');
    case 'PAUSE': return day('pause');
    case 'RESUME': return day('resume');
    case 'END_SHIFT': return day('end');
    case 'CLOSE_DAY': return day('close');
    case 'RAISE_ALERT': return ['/api/my/alerts', { kind: a.kind }];
    // A needle alert already records the needle on the server.
    case 'LOG_MAINT': return a.kind === 'needle' ? null : ['/api/my/maint', { kind: a.kind, amount: a.amount, ...(a.unit ? { unit: a.unit } : {}) }];
    case 'SUBMIT_SLOT': return [`/api/my/slots/${encodeURIComponent(a.slotId)}/entry`,
      { lines: a.lines.map(({ billNo, itemId, stitch, colour, qty }) => ({ billNo, itemId, stitch, colour, qty: Number(qty) })) }];
    default: return null;
  }
}

// apply(day): put the server's day on the screen. signedOut(): clear this screen's sign-in.
// Answers act(action) -> { ok, code }.
export function useServerDay(apply, signedOut) {
  const busy = useRef(false);
  const fns = useRef({});
  fns.current = { apply, signedOut };
  const load = useRef(async () => {
    const r = await api('GET', '/api/my/day');
    if (r.status === 401 || r.status === 403) { fns.current.signedOut(); goToSignIn(); return; }
    if (r.ok) fns.current.apply(r.data); // weak Wi-Fi: keep showing what was last read
  }).current;

  useEffect(() => {
    if (!USES_SERVER) return undefined;
    load();
    const id = setInterval(load, EVERY_MS);
    return () => clearInterval(id);
  }, [load]);

  const act = async (action) => {
    const call = callFor(action);
    if (!call) return { ok: true };
    if (busy.current) return { ok: false, code: 'busy' }; // a second tap while the first is still on its way
    busy.current = true;
    const r = await send('POST', call[0], call[1]);
    busy.current = false;
    await load();
    if (action.type === 'CLOSE_DAY') refreshOrders();
    return { ok: r.ok, code: r.data?.code };
  };
  return { act, load };
}
