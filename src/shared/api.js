// Talking to the TOWEL PRO server (factory build only).
// The public demo (GitHub Pages) is built without it and keeps everything in the browser with sample data;
// `npm run build:factory` sets VITE_BACKEND=api (see .env.factory), so the factory build uses the server.
// The server answers codes (wrongPin, locked, ...) that the app translates; a network failure is 'offline'.

// The server sets the second flag (server/factory.js), so the rules it shares behave the same way there.
export const USES_SERVER = import.meta.env?.VITE_BACKEND === 'api' || !!globalThis.__TOWELPRO_FACTORY__;

export async function api(method, url, body, headers = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, data: { code: 'offline' } };
  }
  let data = {};
  try { data = await res.json(); } catch { data = { code: res.ok ? 'badAnswer' : 'serverError' }; }
  return { ok: res.ok, status: res.status, data };
}

// Sign-in page calls, answering the same shapes as the browser-only versions in session.js.
export async function serverSignIn(id, pin) {
  const r = await api('POST', '/api/session', { id: String(id ?? '').trim(), pin: String(pin ?? '') });
  if (r.ok) return { role: r.data.mode, id: r.data.person.id, name: r.data.person.name };
  return { error: r.data.code ?? 'serverError', until: r.data.until, left: r.data.left };
}
export async function serverAskPinReset(id) {
  if (!String(id ?? '').trim()) return 'needId';
  const r = await api('POST', '/api/pin-requests', { id: String(id).trim() });
  return r.ok ? r.data.result : r.data.code ?? 'serverError';
}
export async function serverRecoverAdmin(id, code, pin, again) {
  const r = await api('POST', '/api/admin-recovery/use', { id: String(id ?? '').trim(), code: String(code ?? ''), pin: String(pin ?? ''), again: String(again ?? '') });
  return r.ok ? 'done' : { error: r.data.code ?? 'serverError', until: r.data.until };
}
export const serverSignOut = () => api('DELETE', '/api/session');
