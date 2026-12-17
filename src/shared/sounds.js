// TOWEL PRO event sounds: "Factory floor" set, locked by the client (Dec 2026).
// Each event sounds like its own object on the floor, made with the Web Audio API (no sound files).
// Earlier styles (note tunes, Modern, Nature) were removed when this set was chosen; see git history.
// Each event is a small "scene" of voices:
//  tone:  { f, to, glide, at, d, attack, hold, vol, partials, wave, lp, vib: [Hz, depthHz], trem: [Hz, depth], pan, panTo }
//  clicks: { clicks: [rate from, rate to per second], f, fTo, q, at, d, vol, fade, env: [loudness from, to] }  (needle, clock, pen)
//  noise: { noise: true, f, to, q, at, d, attack, vol, pan, panTo }  (a filtered whoosh)
// f/to = start/end frequency (Hz); at = start (s); d = how long it rings (s).
function seeded(n) { let a = n; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
function glitter(seed, count, span, lo, hi, vol = 0.35) { // tiny bright grains, like sparkle
  const r = seeded(seed);
  return Array.from({ length: count }, (_, i) => ({ f: lo + r() * (hi - lo), at: (i / count) * span, d: 0.5, vol, pan: r() * 2 - 1 }));
}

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
  { clicks: [from, to], f: 3000, q: 1.5, at, d, vol: 0.8, click: 0.008, env: [v0, v1] },
  { clicks: [from, to], f: 1200, q: 1.5, at, d, vol: 0.7, click: 0.012, env: [v0, v1] },
  { clicks: [from, to], f: 300, q: 0.8, at, d, vol: 1.3, click: 0.03, env: [v0, v1] },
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
const motor = (from, to, at, d, vol) => ({ f: from, to, glide: d, at, d, vol, wave: 'sawtooth', lp: 900, attack: 0.05 });

export const SOUNDS = {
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
  // Rework: just the stitching through cloth (needle and fabric, no motor tone), slowing as the pedal is let go
  returned: [
    ...stitching(26, 34, 0, 0.25, 0.5, 1), ...stitching(34, 34, 0.25, 0.75, 1, 1), ...stitching(34, 12, 1.0, 0.4, 1, 0.3),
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

// Sound on/off is kept on this device (shared by tailor and supervisor modes).
export const SOUND_KEY = 'towelpro.sound.v1';
export function soundOn() {
  try { const v = JSON.parse(localStorage.getItem(SOUND_KEY)); return v?.on ?? v?.style !== 'off'; } catch { return true; }
}
export function setSoundOn(on) {
  try { localStorage.setItem(SOUND_KEY, JSON.stringify({ on })); } catch { /* storage blocked */ }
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

export function play(name, force = false) {
  const voices = SOUNDS[name];
  if (!voices || (!force && !soundOn())) return;
  const ac = audio();
  if (!ac) return;
  try { if (ac.state === 'suspended') ac.resume(); playDesign(ac, voices); } catch { /* sound not available */ }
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
