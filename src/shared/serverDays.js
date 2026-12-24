// Factory build: tailors' days as the server recorded them, { date: { tailorId: { present, in, out, ... } } }.
// Kept apart from attendance.js so the server poller can fill it without importing the screens' rules.
export let serverDays = {};
export const setServerDays = (d) => { serverDays = d ?? {}; };
// Entry lines by day and tailor, for the admin's pay figures: { date: { tailorId: [lines] } }.
export let serverPieces = {};
export const setServerPieces = (p) => { serverPieces = p ?? {}; };
// When people signed in and out of the app, for the admin's attendance: [{ id, in, out }].
export let serverSignIns = null;
export const setServerSignIns = (s) => { serverSignIns = s ?? null; };
// Machine entries, repairs, stock, delivery and earlier days on the floor (see server/work.js).
export const noWork = { material: [], repairs: [], consumableAdds: [], consumableEdits: {}, partChanges: [], stockIns: [], receipts: [], stockOuts: [], floorDays: {} };
export let serverWork = noWork;
export const setServerWork = (w) => { serverWork = { ...noWork, ...(w ?? {}) }; };
