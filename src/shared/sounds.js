// A distinct short sound for each event, made with the Web Audio API (no sound files to download).
// Each pattern is a list of notes: f = frequency (Hz), at = start (s), d = length (s), w = waveform, v = volume.

export const PATTERNS = {
  hourEnd: [{ f: 660, at: 0, d: 0.45 }, { f: 880, at: 0.35, d: 0.6 }],
  saved: [{ f: 1320, at: 0, d: 0.12, v: 0.2 }],
  repairSent: [{ f: 150, at: 0, d: 0.22, w: 'square', v: 0.18 }, { f: 150, at: 0.3, d: 0.22, w: 'square', v: 0.18 }],
  needleSent: [{ f: 740, at: 0, d: 0.1, w: 'triangle' }, { f: 740, at: 0.16, d: 0.1, w: 'triangle' }],
  repairFixed: [{ f: 392, at: 0, d: 0.18 }, { f: 523, at: 0.18, d: 0.18 }, { f: 784, at: 0.36, d: 0.5 }],
  approved: [{ f: 523, at: 0, d: 0.12 }, { f: 659, at: 0.1, d: 0.12 }, { f: 784, at: 0.2, d: 0.12 }, { f: 1047, at: 0.3, d: 0.35 }],
  returned: [{ f: 622, at: 0, d: 0.3, w: 'triangle' }, { f: 466, at: 0.28, d: 0.5, w: 'triangle' }],
  afterHours: [{ f: 784, at: 0, d: 0.35, v: 0.2 }, { f: 659, at: 0.3, d: 0.35, v: 0.2 }, { f: 523, at: 0.6, d: 0.6, v: 0.2 }],
  shiftEnded: [{ f: 330, at: 0, d: 0.4 }, { f: 262, at: 0.35, d: 1.1 }],
  // Supervisor
  newRepair: [0, 0.45, 0.9].flatMap((t) => [{ f: 880, at: t, d: 0.18, w: 'square', v: 0.14 }, { f: 660, at: t + 0.2, d: 0.18, w: 'square', v: 0.14 }]),
  newNeedle: [{ f: 988, at: 0, d: 0.35, w: 'triangle' }],
};

let ctx = null;
function audio() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}

// Phones block sound until the page has been tapped once; unlock on the first tap.
if (typeof window !== 'undefined') {
  const unlock = () => { try { audio()?.resume(); } catch { /* ignore */ } };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export function play(name) {
  const notes = PATTERNS[name];
  const ac = notes && audio();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + 0.02;
    for (const n of notes) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = n.w ?? 'sine';
      o.frequency.value = n.f;
      const vol = n.v ?? 0.3;
      g.gain.setValueAtTime(0.0001, t0 + n.at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + n.at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.d);
      o.connect(g).connect(ac.destination);
      o.start(t0 + n.at);
      o.stop(t0 + n.at + n.d + 0.05);
    }
  } catch { /* sound not available */ }
}

// Which sound a change in the tailor's day should make. Pure, so it can be tested.
export function tailorEventSounds(prev, next) {
  if (!prev?.shift || !next?.shift) return [];
  const out = [];
  const lines = (s) => s.shift.slots.flatMap((x) => x.lines);
  const sum = (s, k) => lines(s).reduce((a, l) => a + (l[k] ?? 0), 0);
  const open = (s, kind) => s.alerts.filter((a) => a.kind === kind && a.status === 'open').length;

  const dueIds = (s) => new Set(s.shift.slots.filter((x) => x.status === 'due' && !x.partial).map((x) => x.id));
  const before = dueIds(prev);
  if ([...dueIds(next)].some((id) => !before.has(id))) out.push('hourEnd');

  const submitted = (s) => s.shift.slots.filter((x) => x.status === 'submitted').length;
  if (!prev.shift.endedAt && next.shift.endedAt) out.push('shiftEnded');
  else if (submitted(next) > submitted(prev)) out.push('saved');

  if (open(next, 'repair') > open(prev, 'repair')) out.push('repairSent');
  if (open(next, 'needle') > open(prev, 'needle')) out.push('needleSent');
  if (open(next, 'repair') < open(prev, 'repair')) out.push('repairFixed');

  if (sum(next, 'approved') > sum(prev, 'approved') || sum(next, 'returned') > sum(prev, 'returned')) {
    out.push(sum(next, 'returned') > sum(prev, 'returned') ? 'returned' : 'approved');
  }
  if (!prev.shift.afterHours && next.shift.afterHours && !next.shift.ending) out.push('afterHours');
  return out;
}
