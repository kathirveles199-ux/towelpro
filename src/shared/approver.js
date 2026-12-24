// Who approved a line of pieces, as name and designation (owner, 24 Dec 2026).
// The server sends the person; the demo keeps their ID. Without a designation, their role is shown.
import { people } from './settings.js';

export function approverText(tr, by) {
  const p = typeof by === 'object' ? by : people().find((x) => x.id === by) ?? { id: by, role: by.startsWith('A') ? 'admin' : 'supervisor' };
  return `${p.name ?? p.id}, ${p.designation || tr(`r_${p.role}`)}`;
}

// The approvers of an hour's lines, each named once. Empty when nothing is approved, or it was not recorded.
export const approversOf = (tr, lines) => [...new Set(lines.filter((l) => l.approved != null && l.approvedBy).map((l) => approverText(tr, l.approvedBy)))].join(' · ');
