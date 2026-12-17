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

// ---- Fresh sound packs: designed sounds, not note patterns ----
// Each event is a small "scene" of voices:
//  tone:  { f, to, glide, at, d, attack, hold, vol, partials, wave, lp, vib: [Hz, depthHz], trem: [Hz, depth], pan, panTo }
//  clicks: { clicks: [rate from, rate to per second], f, fTo, q, at, d, vol, fade, env: [loudness from, to] }  (needle, clock, pen)
//  noise: { noise: true, f, to, q, at, d, attack, vol, pan, panTo }  (a filtered whoosh)
// f/to = start/end frequency (Hz); at = start (s); d = how long it rings (s).
function seeded(n) { let a = n; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const PENTA = [1568, 1760, 2093, 2349, 2637, 3136, 3520];
function chimes(seed, count, span, vol = 0.5, d = 2.2) { // a wind-chime cluster: random but the same every time
  const r = seeded(seed);
  return Array.from({ length: count }, (_, i) => ({ f: PENTA[Math.floor(r() * PENTA.length)], at: (i / count) * span + r() * 0.05, d, vol: vol * (0.6 + r() * 0.4), partials: [[1, 1], [2.76, 0.2]], pan: r() * 1.6 - 0.8 }));
}
function glitter(seed, count, span, lo, hi, vol = 0.35) { // tiny bright grains, like sparkle
  const r = seeded(seed);
  return Array.from({ length: count }, (_, i) => ({ f: lo + r() * (hi - lo), at: (i / count) * span, d: 0.5, vol, pan: r() * 2 - 1 }));
}
const pad = (fs, at, d, vol, extra = {}) => fs.map((f) => ({ f, at, d, attack: 0.25, vol, ...extra }));

export const DESIGNS = {
  modern: {
    hourEnd: [...pad([1047, 1319, 1568, 1976], 0, 2.4, 0.45, { attack: 0.12 }), { f: 2000, to: 3200, glide: 0.35, at: 0, d: 0.9, vol: 0.25 }], // chord bloom
    saved: [{ noise: true, f: 800, to: 5000, q: 2, at: 0, d: 0.3, vol: 1.3 }, { f: 2600, to: 1900, glide: 0.06, at: 0.2, d: 1.1, vol: 1.0 }], // whoosh + pop
    repairSent: [{ f: 1500, to: 850, glide: 0.9, at: 0, d: 1.4, attack: 0.03, vol: 1.1, vib: [7, 60], partials: [[1, 1], [2, 0.3], [3, 0.15]] }], // falling wobble
    needleSent: [{ noise: true, f: 2500, to: 9000, q: 4, at: 0, d: 0.22, vol: 1.4 }, { f: 3100, at: 0.15, d: 1.0, vol: 1.0 }], // zip + ping
    repairFixed: [{ f: 900, to: 2350, glide: 0.5, at: 0, d: 0.9, attack: 0.02, vol: 0.5 }, ...pad([1568, 2349, 3136], 0.42, 2.0, 0.35, { attack: 0.05 })], // rise into shimmer
    approved: [...pad([1047, 1319, 1568], 0, 2.0, 0.3, { attack: 0.08 }), ...glitter(7, 14, 0.7, 2600, 4600)], // sparkle cascade
    returned: [{ f: 1800, to: 1100, glide: 0.7, at: 0, d: 1.2, attack: 0.03, vol: 0.5 }, ...pad([880, 1047, 1319], 0.1, 1.8, 0.3)], // soft fall
    machineChanged: [{ noise: true, f: 1200, to: 3000, q: 3, at: 0, d: 0.7, attack: 0.15, vol: 1.5, pan: -1, panTo: 1 }, { f: 1200, to: 1600, glide: 0.4, at: 0.1, d: 1.3, attack: 0.1, vol: 0.9, pan: -0.6, panTo: 0.6 }], // swoosh across
    afterHours: pad([1319, 1568, 1976, 2349], 0, 3.2, 0.35, { attack: 0.6, trem: [4, 0.4] }), // evening pad
    shiftEnded: [1568, 1976, 2349].map((f) => ({ f, to: f * 0.67, glide: 1.6, at: 0, d: 3.0, attack: 0.3, vol: 0.4 })), // sunset glide
    newRepair: [{ f: 1450, at: 0, d: 1.8, attack: 0.05, vol: 1.2, vib: [3, 260], trem: [6, 0.5], partials: [[1, 1], [2, 0.25]] }], // siren pulse
    newNeedle: [{ f: 1200, to: 2700, glide: 0.04, at: 0, d: 1.2, attack: 0.003, vol: 1.3 }], // droplet
  },
  nature: {
    hourEnd: chimes(11, 9, 1.2), // wind chimes
    saved: [{ f: 900, to: 2300, glide: 0.05, at: 0, d: 1.0, attack: 0.003, vol: 1.3 }], // water drop
    repairSent: [0, 0.14, 0.28, 0.42, 0.56].map((at, i) => ({ f: 3200 - i * 150, to: 1500, glide: 0.1, at, d: 0.16, attack: 0.005, vol: 0.55 })), // alarm-call trill
    needleSent: [{ f: 4300, at: 0, d: 0.8, attack: 0.01, vol: 1.4, trem: [32, 1] }], // cricket
    repairFixed: [{ f: 1800, to: 3200, glide: 0.45, at: 0, d: 0.8, attack: 0.02, vol: 0.55, vib: [9, 80] }, ...chimes(3, 4, 0.5, 0.35)], // songbird rise
    approved: [{ f: 2400, to: 3600, glide: 0.12, at: 0, d: 0.2, vol: 0.45 }, { f: 2800, to: 4000, glide: 0.1, at: 0.16, d: 0.2, vol: 0.45 }, { f: 3000, to: 2200, glide: 0.25, at: 0.32, d: 0.5, vol: 0.45, vib: [14, 120] }, ...chimes(5, 5, 0.6, 0.3)], // happy bird + chimes
    returned: [{ f: 950, to: 680, glide: 0.6, at: 0, d: 1.3, attack: 0.08, vol: 1.0, partials: [[1, 1], [2, 0.15]] }], // dove coo
    machineChanged: [{ noise: true, f: 600, to: 2400, q: 1.5, at: 0, d: 1.2, attack: 0.3, vol: 1.6, pan: -1, panTo: 1 }, { f: 1400, to: 2100, glide: 0.8, at: 0.2, d: 1.2, attack: 0.2, vol: 0.5, vib: [9, 60] }], // breeze with a bird
    afterHours: [{ f: 4300, at: 0, d: 1.8, attack: 0.3, vol: 0.6, trem: [28, 1] }, ...chimes(17, 5, 1.4, 0.3, 3)], // evening crickets
    shiftEnded: [...chimes(23, 12, 2.0, 0.4, 3), { noise: true, f: 500, to: 1500, q: 1, at: 0, d: 2.2, attack: 0.6, vol: 0.3 }], // chimes in the breeze
    newRepair: Array.from({ length: 10 }, (_, i) => ({ f: 3300 - (i % 5) * 180, to: 1600, glide: 0.09, at: i * 0.13 + (i >= 5 ? 0.3 : 0), d: 0.14, attack: 0.005, vol: 0.6 })), // urgent trill
    newNeedle: [{ f: 1300, to: 3000, glide: 0.04, at: 0, d: 1.2, attack: 0.003, vol: 1.3 }], // high drop
  },
};


// Factory floor: each event sounds like its own object (the client's idea).
const METAL = [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.1]];
const ping = (f, at, vol, d = 0.6) => ({ f, at, d, vol, partials: METAL });
const thud = (at, vol = 1.4) => [{ f: 160, to: 55, glide: 0.09, at, d: 0.3, vol, attack: 0.002 }, { noise: true, ft: 'lowpass', f: 500, q: 0.7, at, d: 0.12, vol: vol * 0.8, attack: 0.002 }];
// A lockstitch machine: a sharp needle/hook rattle plus a lower thump, at the stitch rate (about 55 a second at full speed).
const needleRun = (from, to, at, d, v0, v1) => [
  { clicks: [from, to], f: 2400, q: 6, at, d, vol: 0.45, click: 0.012, env: [v0, v1] },
  { clicks: [from, to], f: 380, q: 2, at, d, vol: 0.5, click: 0.02, env: [v0, v1] },
];
// Stitching cloth: each stitch is a sharp needle tick, a hook click and a soft thup as it pierces the fabric.
const stitching = (from, to, at, d, v0, v1) => [
  { clicks: [from, to], f: 2600, q: 7, at, d, vol: 0.6, click: 0.01, env: [v0, v1] },
  { clicks: [from, to], f: 1200, q: 3, at, d, vol: 0.55, click: 0.015, env: [v0, v1] },
  { clicks: [from, to], f: 260, q: 1, at, d, vol: 1.0, click: 0.035, env: [v0, v1] },
];
// Electric buzzer: a harsh square tone, two slightly out-of-tune voices beating against each other,
// a fast rasp (the striker hitting the plate ~55 times a second) and a metallic resonance. Stops dead, like a real buzzer.
const buzzer = (f, at, d, vol) => [
  { f, at, d: d + 0.06, hold: d, attack: 0.008, vol: vol * 0.7, wave: 'square', lp: 3800, partials: [[1, 1], [1.012, 0.7]], trem: [55, 0.6] },
  { noise: true, f: 2800, q: 6, at, d: d + 0.06, hold: d, attack: 0.008, vol: vol * 0.9, trem: [55, 0.7] },
];
// Sewing-machine motor, built from three parts:
//  rotor: the spinning armature's whine (pitch follows speed, with a slight wobble from the rotation),
//  mains: the 100 Hz electrical hum while power is on, whir: air from the fan and pulley.
const rotor = (from, to, at, d, vol, hold, attack = 0.015) => ({ f: from, to, glide: d, at, d, hold: d * hold, attack, vol: vol * 0.9,
  wave: 'sawtooth', lp: 1900, partials: [[1, 1], [2, 0.45], [3, 0.25], [4, 0.12]], trem: [19, 0.18] });
const mains = (at, d, fade = 0.02) => ({ f: 100, at, d: d + fade, hold: d, attack: 0.01, vol: 0.55, wave: 'square', lp: 450 });
const whir = (from, to, at, d, vol, attack = 0.02) => ({ noise: true, f: from, to, q: 3, at, d, attack, hold: d * 0.5, vol: vol * 1.4 });
// A chain's metal links rattling as it falls off the sprocket: many small, quickly fading metal taps.
function chainLinks(seed, count, at, span) {
  const r = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const t = at + span * (i / count) ** 0.7 + r() * 0.03;
    return { f: 1500 + r() * 1700, at: t, d: 0.12 + r() * 0.08, vol: 0.9 * (1 - i / count * 0.6), partials: [[1, 1], [2.4, 0.5], [4.1, 0.2]], attack: 0.001, pan: r() * 1.2 - 0.6 };
  });
}
// The servo motor's whine; the pitch follows the speed.
const whine = (from, to, at, d, vol, { hold = d * 0.9, attack = 0.04 } = {}) => ({ f: from, to, glide: d, at, d: d + 0.05, hold, attack, vol, wave: 'sawtooth', lp: 1500, partials: [[1, 1], [2, 0.3]] });
const motor = (from, to, at, d, vol) => ({ f: from, to, glide: d, at, d, vol, wave: 'sawtooth', lp: 900, attack: 0.05 });
DESIGNS.factory = {
  // Electric alarm buzzer: the hour is over, enter your pieces
  hourEnd: buzzer(330, 0, 1.15, 1.0),
  // A short, higher buzz: entry saved
  saved: buzzer(620, 0, 0.26, 0.75),
  // Motor failing: it runs, cuts out twice (sputter), loses power and winds down to silence
  repairSent: [
    rotor(240, 240, 0, 0.58, 1, 0.95, 0.08), mains(0, 0.56),
    rotor(238, 222, 0.6, 0.12, 0.9, 0.1), mains(0.6, 0.12),
    rotor(222, 205, 0.76, 0.12, 0.85, 0.1), mains(0.76, 0.1),
    rotor(205, 30, 0.92, 1.3, 0.85, 0.15),
    whir(960, 120, 0.92, 1.3, 0.9),
  ],
  // A needle dropping on the table and bouncing
  needleSent: [0, 0.22, 0.38, 0.49, 0.56].map((at, i) => ping(4200, at, 0.9 * 0.7 ** i, 0.5)),
  // Motor starting: the switch clicks, the motor hums and spins up to full running speed
  repairFixed: [
    { clicks: [1, 1], f: 2600, q: 4, at: 0, d: 0.05, vol: 1.2, click: 0.01 },
    mains(0.03, 1.6, 0.6),
    { ...rotor(35, 240, 0.06, 1.0, 0.9, 1.0, 0.95), linear: true },
    { ...whir(140, 960, 0.06, 1.0, 0.9, 0.9), linear: true },
    rotor(240, 240, 1.0, 1.3, 0.95, 0.45, 0.06),
    whir(960, 960, 1.0, 1.3, 0.9),
  ],
  // Ka-ching: money earned (cash bell, coins, drawer)
  approved: [ping(2637, 0, 1.0, 1.6), ping(3520, 0.02, 0.6, 1.4), ...glitter(31, 9, 0.35, 4200, 6400, 0.5).map((g) => ({ ...g, at: g.at + 0.12, d: 0.25, partials: METAL })), ...thud(0.05, 0.6)],
  // Rework: the machine stitching through cloth (needle, fabric, motor), slowing as the pedal is let go
  returned: [
    ...stitching(26, 34, 0, 0.25, 0.5, 1), ...stitching(34, 34, 0.25, 0.75, 1, 1), ...stitching(34, 12, 1.0, 0.4, 1, 0.3),
    { ...rotor(150, 190, 0, 0.3, 0.6, 1, 0.2), linear: true }, rotor(190, 190, 0.3, 0.7, 0.6, 1, 0.02), rotor(190, 90, 1.0, 0.5, 0.6, 0.3, 0.02),
  ],
  // Stool rolling across, then the other machine switching on
  machineChanged: [{ noise: true, ft: 'lowpass', f: 380, q: 1, at: 0, d: 0.7, attack: 0.08, vol: 2.0, trem: [14, 0.8], pan: -1, panTo: 1 }, motor(50, 150, 0.7, 0.6, 0.8), { clicks: [5, 22], f: 2600, q: 4, at: 0.7, d: 0.7, vol: 0.5, fade: true }],
  // The mill hooter at 6 PM
  afterHours: [{ f: 440, to: 523, glide: 0.35, at: 0, d: 2.6, hold: 1.6, attack: 0.25, vol: 0.8, wave: 'sawtooth', lp: 1600, vib: [5, 4], partials: [[1, 1], [1.5, 0.4]] }],
  // Light switch off and the floor going quiet
  shiftEnded: [{ clicks: [12, 12], f: 2200, q: 6, at: 0, d: 0.16, vol: 0.9, click: 0.012 }, motor(220, 40, 0.15, 1.6, 0.7), { f: 784, at: 0.3, d: 2.4, vol: 0.4, partials: [[1, 1], [2, 0.4], [2.76, 0.25]] }],
  // Supervisor: a jammed machine grinding, and spanners clanking
  newRepair: [motor(95, 85, 0, 1.6, 1.0), { f: 95, at: 0, d: 1.6, vol: 0.4, wave: 'square', lp: 700, vib: [11, 18] }, { clicks: [38, 30], f: 3600, q: 2, at: 0, d: 1.4, vol: 0.35, fade: true },
    ping(1250, 0.15, 1.0, 0.5), ping(1180, 0.55, 0.9, 0.5), ping(1320, 0.95, 1.0, 0.6)],
  // Supervisor: a needle snapping
  newNeedle: [{ clicks: [1, 1], f: 6000, q: 1, at: 0, d: 0.05, vol: 1.6, click: 0.006 }, ping(4600, 0.03, 0.9, 0.9), ping(4600, 0.25, 0.4, 0.4)],
};

export const STYLE_NAMES = ['factory', 'modern', 'nature', 'bell', 'glass', 'musicbox', 'temple', 'vibraphone', 'kalimba', 'marimba', 'steeldrum', 'off'];
export const SOUND_KEY = 'towelpro.sound.v1';

// The chosen style is kept on this device (shared by tailor and supervisor modes).
export function getStyle() {
  try { const v = JSON.parse(localStorage.getItem(SOUND_KEY))?.style; return STYLE_NAMES.includes(v) ? v : 'factory'; } catch { return 'factory'; }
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

let noiseBuf = null;
function noise(ac) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function playDesign(ac, voices) {
  const wet = ac.createGain(); wet.gain.value = 0.32; wet.connect(room(ac, 2.4));
  const t0 = ac.currentTime + 0.03;
  for (const v of voices) {
    const start = t0 + v.at;
    const end = start + v.d;
    const attack = v.attack ?? 0.006;
    const amp = ac.createGain();
    const peak = 0.14 * (v.vol ?? 0.5);
    amp.gain.setValueAtTime(0.0001, start);
    if (v.linear) amp.gain.linearRampToValueAtTime(peak, start + attack); // steady build-up, like a motor gaining speed
    else amp.gain.exponentialRampToValueAtTime(peak, start + attack);
    if (v.hold) amp.gain.setValueAtTime(peak, start + v.hold); // stays loud, like a hooter, then fades
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    let node = amp;
    if (ac.createStereoPanner && (v.pan != null)) {
      const p = ac.createStereoPanner();
      p.pan.setValueAtTime(v.pan, start);
      if (v.panTo != null) p.pan.linearRampToValueAtTime(v.panTo, end);
      amp.connect(p); node = p;
    }
    if (v.trem) { // tremolo: a slow wobble in loudness
      const tg = ac.createGain(); tg.gain.value = 1 - v.trem[1] / 2;
      const lfo = ac.createOscillator(); const amt = ac.createGain();
      lfo.frequency.value = v.trem[0]; amt.gain.value = v.trem[1] / 2;
      lfo.connect(amt).connect(tg.gain); lfo.start(start); lfo.stop(end + 0.05);
      node.connect(tg); node = tg;
    }
    node.connect(out); node.connect(wet);
    const stopAt = end + 0.05;
    if (v.clicks) { // a train of short clicks whose speed changes: a sewing machine's needle, a clock, a pen
      amp.gain.cancelScheduledValues(start); amp.gain.setValueAtTime(1, start);
      let t = 0;
      while (t < v.d) {
        const k = t / v.d;
        const rate = v.clicks[0] + (v.clicks[1] - v.clicks[0]) * k;
        const shape = v.env ? v.env[0] + (v.env[1] - v.env[0]) * k : v.fade ? 1 - k * 0.8 : 1;
        const vol = peak * shape * 4;
        const src = ac.createBufferSource(); src.buffer = noise(ac);
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = v.fTo ? v.f + (v.fTo - v.f) * k : v.f; bp.Q.value = v.q ?? 3;
        const g = ac.createGain();
        const at = start + t;
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, at + (v.click ?? 0.025));
        src.connect(bp).connect(g).connect(amp); src.start(at, Math.random() * 0.5); src.stop(at + 0.06);
        t += 1 / Math.max(rate, 0.5);
      }
      continue;
    }
    if (v.noise) {
      const src = ac.createBufferSource(); src.buffer = noise(ac); src.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = v.ft ?? 'bandpass'; bp.Q.value = v.q ?? 2;
      bp.frequency.setValueAtTime(v.f, start);
      if (v.to) bp.frequency.exponentialRampToValueAtTime(v.to, end);
      src.connect(bp).connect(amp); src.start(start); src.stop(stopAt);
      continue;
    }
    let into = amp;
    if (v.lp) { // muffle: a motor or hooter heard across the floor
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = v.lp; lp.Q.value = 0.8;
      lp.connect(amp); into = lp;
    }
    for (const [ratio, a] of v.partials ?? [[1, 1]]) {
      const o = ac.createOscillator(); const g = ac.createGain();
      if (v.wave) o.type = v.wave;
      g.gain.value = a;
      o.frequency.setValueAtTime(v.f * ratio, start);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to * ratio, start + (v.glide ?? v.d));
      if (v.vib) { // vibrato: a wobble in pitch
        const lfo = ac.createOscillator(); const depth = ac.createGain();
        lfo.frequency.value = v.vib[0]; depth.gain.value = v.vib[1] * ratio;
        lfo.connect(depth).connect(o.frequency); lfo.start(start); lfo.stop(stopAt);
      }
      o.connect(g).connect(into); o.start(start); o.stop(stopAt);
    }
  }
}

export function play(name, style = getStyle()) {
  if (DESIGNS[style]) {
    const voices = DESIGNS[style][name];
    const ac = voices && audio();
    if (!ac) return;
    try { if (ac.state === 'suspended') ac.resume(); playDesign(ac, voices); } catch { /* sound not available */ }
    return;
  }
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
