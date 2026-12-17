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
//  tone:  { f, to, glide, at, d, attack, vol, partials, vib: [Hz, depthHz], trem: [Hz, depth], pan, panTo }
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

export const STYLE_NAMES = ['modern', 'nature', 'bell', 'glass', 'musicbox', 'temple', 'vibraphone', 'kalimba', 'marimba', 'steeldrum', 'off'];
export const SOUND_KEY = 'towelpro.sound.v1';

// The chosen style is kept on this device (shared by tailor and supervisor modes).
export function getStyle() {
  try { const v = JSON.parse(localStorage.getItem(SOUND_KEY))?.style; return STYLE_NAMES.includes(v) ? v : 'modern'; } catch { return 'modern'; }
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
    amp.gain.exponentialRampToValueAtTime(peak, start + attack);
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
    if (v.noise) {
      const src = ac.createBufferSource(); src.buffer = noise(ac); src.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = v.q ?? 2;
      bp.frequency.setValueAtTime(v.f, start);
      if (v.to) bp.frequency.exponentialRampToValueAtTime(v.to, end);
      src.connect(bp).connect(amp); src.start(start); src.stop(stopAt);
      continue;
    }
    for (const [ratio, a] of v.partials ?? [[1, 1]]) {
      const o = ac.createOscillator(); const g = ac.createGain();
      g.gain.value = a;
      o.frequency.setValueAtTime(v.f * ratio, start);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to * ratio, start + (v.glide ?? v.d));
      if (v.vib) { // vibrato: a wobble in pitch
        const lfo = ac.createOscillator(); const depth = ac.createGain();
        lfo.frequency.value = v.vib[0]; depth.gain.value = v.vib[1] * ratio;
        lfo.connect(depth).connect(o.frequency); lfo.start(start); lfo.stop(stopAt);
      }
      o.connect(g).connect(amp); o.start(start); o.stop(stopAt);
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
