// Factory build: tailors' days as the server recorded them, { date: { tailorId: { present, in, out, ... } } }.
// Kept apart from attendance.js so the server poller can fill it without importing the screens' rules.
export let serverDays = {};
export const setServerDays = (d) => { serverDays = d ?? {}; };
