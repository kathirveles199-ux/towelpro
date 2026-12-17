// Which machine a tailor is on (BR-05a, machine change during a repair).
// A machine change is a swap: the tailor whose machine broke takes another machine,
// and the tailor on that machine moves to the broken one. One machine per tailor.
// moves: [{ id, at, by, a: { tailorId, from, to }, b: { tailorId, from, to } }]

export function machineAt(tailorId, defaultMachine, moves = [], t = Infinity) {
  let m = defaultMachine;
  for (const mv of [...moves].sort((x, y) => x.at - y.at)) {
    if (mv.at > t) break;
    if (mv.a.tailorId === tailorId) m = mv.a.to;
    else if (mv.b?.tailorId === tailorId) m = mv.b.to;
  }
  return m;
}

// The machines a tailor used today, as time segments: [{ machine, from, to }].
export function machineTimeline(tailorId, defaultMachine, moves = [], from, to) {
  const segs = [];
  let cur = machineAt(tailorId, defaultMachine, moves, from);
  let start = from;
  for (const mv of [...moves].sort((x, y) => x.at - y.at)) {
    if (mv.at <= from || mv.at > to) continue;
    const next = mv.a.tailorId === tailorId ? mv.a.to : mv.b?.tailorId === tailorId ? mv.b.to : null;
    if (next && next !== cur) { segs.push({ machine: cur, from: start, to: mv.at }); cur = next; start = mv.at; }
  }
  segs.push({ machine: cur, from: start, to });
  return segs;
}

const day = (t) => new Date(t).toDateString();
// Only changes made earlier today count (the demo clock can jump to another day).
export const todaysMoves = (moves = [], now) => moves.filter((m) => m.at <= now && day(m.at) === day(now));
