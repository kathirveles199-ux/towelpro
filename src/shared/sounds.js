// A distinct sound for each event, made with the Web Audio API (no sound files to download).
// Each event has its own short TUNE (PATTERNS). The chosen STYLE is the instrument that plays it:
// bell, glass chime or music box. Notes ring on and fade slowly, with a little room echo.

// Note frequencies (Hz), mostly the high register so they carry over machine noise.
const N = { A5: 880, C6: 1047, D6: 1175, E6: 1319, F6: 1397, G6: 1568, A6: 1760, B6: 1976, C7: 2093, D7: 2349, E7: 2637, G7: 3136 };

// [note, start time in seconds, loudness 0–1]
export const PATTERNS = {
  hourEnd: [['E6', 0, 1], ['G6', 0.16, 0.9], ['C7', 0.32, 1]],          // rising: the hour is over
  saved: [['D7', 0, 0.8]],                                              // one clear note
  repairSent: [['A6', 0, 1], ['F6', 0.2, 1], ['A6', 0.4, 1], ['F6', 0.6, 1]], // falling twice: trouble
  needleSent: [['E7', 0, 0.8], ['E7', 0.14, 0.8]],                      // two quick high notes
  repairFixed: [['G6', 0, 0.9], ['B6', 0.12, 0.9], ['D7', 0.24, 0.9], ['G7', 0.4, 1]], // rising: all good
  approved: [['C6', 0, 0.8], ['E6', 0.08, 0.8], ['G6', 0.16, 0.9], ['C7', 0.24, 1]],  // quick sparkle
  returned: [['E6', 0, 1], ['C6', 0.25, 0.9], ['A5', 0.5, 0.9]],        // falling: some came back
  afterHours: [['G6', 0, 0.7], ['E6', 0.35, 0.7], ['C6', 0.7, 0.7]],    // slow, soft: 6 PM
  shiftEnded: [['C7', 0, 0.8], ['G6', 0.3, 0.8], ['E6', 0.6, 0.8], ['C6', 0.9, 0.9]], // goodbye
  machineChanged: [['D6', 0, 0.9], ['A6', 0.18, 0.9], ['D6', 0.36, 0.9]], // back and forth: swapped
  // Supervisor
  newRepair: [0, 0.5, 1.0].flatMap((t) => [['A6', t, 1], ['E6', t + 0.18, 1]]), // repeats: urgent
  newNeedle: [['B6', 0, 1]],                                            // single ping
};

// Instruments. partials: [frequency ratio, loudness]; decay: seconds to fade; echo: room amount.
// Optional: detune (cents of a second voice, gives shimmer or a bell's slow "wah"), tremolo [speed Hz, depth],
// pitch (shift every note, 0.5 = one octave lower).
export const STYLES = {
  bell: { partials: [[1, 1], [2, 0.5], [2.76, 0.35], [5.4, 0.18], [8.93, 0.07]], decay: 2.6, echo: 0.3 },
  glass: { partials: [[1, 1], [3, 0.12], [4.2, 0.06]], decay: 2.0, echo: 0.38, detune: 4 },
  musicbox: { partials: [[1, 1], [2, 0.35], [3, 0.15], [4, 0.08]], decay: 1.2, echo: 0.22 },
  temple: { partials: [[0.5, 0.6], [1, 1], [1.5, 0.3], [2.42, 0.4], [3.9, 0.15]], decay: 4.0, echo: 0.4, detune: 6, pitch: 0.75 },
  vibraphone: { partials: [[1, 1], [4, 0.2], [10, 0.04]], decay: 2.8, echo: 0.3, tremolo: [5.5, 0.5] },
  kalimba: { partials: [[1, 1], [3.1, 0.1], [5.4, 0.16]], decay: 1.5, echo: 0.25, pitch: 0.75 },
  marimba: { partials: [[1, 1], [4, 0.3], [10, 0.05]], decay: 1.0, echo: 0.28 },
  steeldrum: { partials: [[1, 1], [2, 0.55], [3, 0.3], [4.1, 0.18], [5.2, 0.08]], decay: 1.6, echo: 0.3, detune: 3 },
};
export const STYLE_NAMES = ['bell', 'glass', 'musicbox', 'temple', 'vibraphone', 'kalimba', 'marimba', 'steeldrum', 'off'];
export const SOUND_KEY = 'towelpro.sound.v1';

// The chosen style is kept on this device (shared by tailor and supervisor modes).
export function getStyle() {
  try { const v = JSON.parse(localStorage.getItem(SOUND_KEY))?.style; return STYLE_NAMES.includes(v) ? v : 'bell'; } catch { return 'bell'; }
}
export function setStyle(style) {
  try { localStorage.setItem(SOUND_KEY, JSON.stringify({ style })); } catch { /* storage blocked */ }
}

let ctx = null; let out = null; const rooms = {};
function audio() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    out = ctx.createDynamicsCompressor(); // keeps chords from crackling on phone speakers
    out.connect(ctx.destination);
  }
  return ctx;
}

// A small "room": a short fading echo so notes linger instead of stopping dead.
function room(ac, seconds) {
  if (rooms[seconds]) return rooms[seconds];
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = ac.createConvolver();
  conv.buffer = buf;
  conv.connect(out);
  rooms[seconds] = conv;
  return conv;
}

// Phones block sound until the page has been tapped once; unlock on the first tap.
if (typeof window !== 'undefined') {
  const unlock = () => { try { audio()?.resume(); } catch { /* ignore */ } };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export function play(name, style = getStyle()) {
  const notes = PATTERNS[name];
  const inst = STYLES[style];
  if (!notes || !inst) return; // unknown event, or sound switched off
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') ac.resume();
    const wet = ac.createGain(); wet.gain.value = inst.echo; wet.connect(room(ac, 2.4));
    const dry = ac.createGain(); dry.gain.value = 1; dry.connect(out);
    const t0 = ac.currentTime + 0.03;
    for (const [note, at, loud] of notes) {
      const f = N[note] * (inst.pitch ?? 1);
      const start = t0 + at;
      let bus = ac.createGain(); // one per note, so tremolo can wobble the whole note
      bus.connect(dry); bus.connect(wet);
      if (inst.tremolo) {
        const [speed, depth] = inst.tremolo;
        bus.gain.value = 1 - depth / 2;
        const lfo = ac.createOscillator(); const amt = ac.createGain();
        lfo.frequency.value = speed; amt.gain.value = depth / 2;
        lfo.connect(amt).connect(bus.gain);
        lfo.start(start); lfo.stop(start + inst.decay + 0.1);
      }
      inst.partials.forEach(([ratio, amp], i) => {
        const copies = inst.detune && i <= 1 ? [0, inst.detune] : [0];
        for (const cents of copies) {
          const o = ac.createOscillator();
          const g = ac.createGain();
          o.type = 'sine';
          o.frequency.value = f * ratio * 2 ** (cents / 1200);
          const decay = inst.decay / (1 + i * 0.7); // high overtones fade first, like a real bell
          const vol = 0.16 * loud * amp / copies.length;
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(vol, start + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
          o.connect(g).connect(bus);
          o.start(start);
          o.stop(start + decay + 0.05);
        }
      });
    }
  } catch { /* sound not available */ }
}

// Which sound a change in the tailor's day should make. Pure, so it can be tested.
export function tailorEventSounds(prev, next) {
  if (!prev?.shift || !next?.shift) return [];
  const out = [];
  const lines = (s) => s.shift.slots.flatMap((x) => x.lines);
  const sum = (s, k) => lines(s).reduce((a, l) => a + (l[k] ?? 0), 0);
  const open = (s, kind) => s.alerts.filter((a) => a.kind === kind && a.status === 'open' && !a.leftMachine).length;
  if (prev.machine !== next.machine && next.machine) out.push('machineChanged');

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
