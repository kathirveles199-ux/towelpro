// The supervisor's manual attendance (owner's change, 22 Dec 2026). The supervisor marks everyone present or
// absent by looking at the floor; tailors and supervisors also press Start. The two records are kept apart
// and compared, so a difference shows up: someone marked present who never pressed Start, or the reverse.
// - Helpers do not use the app: the supervisor's mark IS their attendance.
// - For tailors and supervisors the app's record counts until someone corrects it (Times and hours).
// - Nobody marks themselves: the admin marks the supervisor.
// Kept in the shared floor record as register[date][id] = { present, at, by, history }.
export function markRegister(reg = {}, key, id, present, now, by) {
  if (by === id) throw new Error('Own attendance');
  const old = reg[key]?.[id];
  if (old?.present === present) return reg;
  const history = old ? [...(old.history ?? []), { present: old.present, at: old.at, by: old.by }] : [];
  return { ...reg, [key]: { ...(reg[key] ?? {}), [id]: { present, at: now, by, history } } };
}

// 'noStart' = marked present, no Start in the app. 'markedAbsent' = marked absent, but the app has a Start.
export function registerMismatch(row) {
  if (!row.register || row.role === 'helper' || row.register.present === row.present) return null;
  return row.register.present ? 'noStart' : 'markedAbsent';
}

// Present people by role for the calendar: T18 S1 H2.
export function roleCounts(rows) {
  const n = (role) => rows.filter((r) => r.role === role && r.present).length;
  return { T: n('tailor'), S: n('supervisor'), H: n('helper') };
}
