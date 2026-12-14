// KAIJU STOMP adaptive music.
// An original score, synthesized live with Web Audio (no audio files). Instrument layers fade
// in and out smoothly as the game changes: calm exploring, smashing streaks, power ups,
// helicopter attacks, and a victory fanfare when the city falls.
//
// API (all calls are safe before init and when audio is unavailable):
//   Music.init(ctx, out)      call from a user gesture, after the AudioContext exists
//   Music.update(dt, info)    every frame. info = { state: 'menu'|'play'|'celebrate', paused,
//                             combo, powers: { super: secsLeft, ... }, helis, shots, hit, level }
//   Music.stinger(name, arg)  one-shot musical accents: 'power' (arg = power key), 'win', 'level'
//   Music.duck(amount, secs)  dip the music briefly under a big sound effect (roar, boom)
//   Music.setEnabled(bool), Music.toggle(), Music.enabled

const LOOK = 0.14; // seconds of notes scheduled ahead
const hz = (semi) => 220 * Math.pow(2, semi / 12); // semitones from A3

// Chords: root and chord tones in semitones from A3. Four bars per phrase.
const PROG = {
  calm: [ // Am F C G: a stompy, heroic minor loop
    { root: 0, tones: [0, 3, 7] }, { root: -4, tones: [-4, 0, 3] },
    { root: 3, tones: [3, 7, 10] }, { root: -2, tones: [-2, 2, 5] },
  ],
  danger: [ // Am Bb Am E: tense, the helicopters are coming
    { root: 0, tones: [0, 3, 7] }, { root: 1, tones: [1, 5, 8] },
    { root: 0, tones: [0, 3, 7] }, { root: -5, tones: [-5, -1, 2] },
  ],
  victory: [ // C F G C: bright major fanfare
    { root: 3, tones: [3, 7, 10] }, { root: 8, tones: [8, 12, 15] },
    { root: 10, tones: [10, 14, 17] }, { root: 3, tones: [3, 7, 10] },
  ],
};
// Lead melodies: per bar, [step (16ths), semitone, length in 16ths]
const MOTIF = {
  calm: [
    [[0, 12, 2], [3, 12, 1], [4, 15, 2], [6, 19, 2], [8, 17, 4], [12, 15, 2], [14, 12, 2]],
    [[0, 12, 2], [2, 15, 2], [4, 20, 4], [8, 19, 2], [10, 17, 2], [12, 15, 4]],
    [[0, 19, 2], [2, 19, 1], [3, 19, 1], [4, 22, 2], [6, 19, 2], [8, 15, 4], [12, 14, 2], [14, 15, 2]],
    [[0, 14, 4], [4, 17, 2], [6, 14, 2], [8, 10, 4], [12, 14, 2], [14, 10, 2]],
  ],
  danger: [
    [[0, 12, 2], [2, 13, 2], [4, 12, 2], [6, 13, 2], [8, 15, 4], [12, 13, 4]],
    [[0, 13, 2], [2, 17, 2], [4, 20, 4], [8, 17, 2], [10, 13, 2], [12, 12, 4]],
    [[0, 12, 2], [2, 13, 2], [4, 12, 2], [6, 13, 2], [8, 15, 4], [12, 13, 4]],
    [[0, 11, 2], [2, 14, 2], [4, 19, 4], [8, 14, 2], [10, 11, 2], [12, 7, 4]],
  ],
  victory: [
    [[0, 15, 2], [2, 19, 2], [4, 22, 2], [6, 27, 6], [12, 22, 2], [14, 27, 2]],
    [[0, 24, 4], [4, 20, 2], [6, 24, 2], [8, 27, 8]],
    [[0, 26, 2], [2, 22, 2], [4, 26, 2], [6, 29, 4], [10, 26, 2], [12, 22, 4]],
    [[0, 27, 8], [8, 22, 2], [10, 19, 2], [12, 15, 4]],
  ],
};
// Arpeggio voice for each power up
const ARP = {
  super: { type: 'sawtooth', rate: 1, oct: 12, cut: 2600 },
  thunder: { type: 'square', rate: 1, oct: 24, cut: 3800 },
  grow: { type: 'triangle', rate: 2, oct: 0, cut: 1800 },
  meteor: { type: 'sine', rate: 1, oct: 24, cut: 6000, sparkle: true },
};
const LAYERS = ['pad', 'bells', 'bass', 'drumsLo', 'drumsHi', 'lead', 'arp', 'danger'];

let resuming = false;
let ctx = null, bus = null, tone = null, duckG = null, verb = null, noise = null;
const L = {}; // layer gain nodes
const target = {}; // last target sent per layer
let enabled = true;
try { enabled = localStorage.getItem('kaiju:music') !== 'off'; } catch (e) {}

// musical state
let bpm = 92, bpmTarget = 92, nextT = 0, step = 0, bar = 0, prog = 'calm', jump = false, timer = null;
let section = 'menu'; // menu | play | victory
let energy = 0, threat = 0, powerAmt = 0, powerKey = 'super', paused = false;

function makeNoise() {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function makeVerb() {
  const len = Math.floor(ctx.sampleRate * 1.8);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const cv = ctx.createConvolver(); cv.buffer = b;
  const g = ctx.createGain(); g.gain.value = 0.22;
  cv.connect(g); g.connect(tone);
  return cv;
}

function init(audioCtx, out) {
  if (ctx || !audioCtx) return;
  try {
    ctx = audioCtx;
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.5;
    duckG = ctx.createGain();
    bus = ctx.createGain(); bus.gain.value = enabled ? 0.55 : 0;
    tone.connect(duckG); duckG.connect(bus); bus.connect(out);
    noise = makeNoise();
    verb = makeVerb();
    for (const k of LAYERS) { const g = ctx.createGain(); g.gain.value = 0; g.connect(tone); L[k] = g; target[k] = 0; }
    for (const k of ['pad', 'bells', 'lead', 'arp']) { const s = ctx.createGain(); s.gain.value = 0.6; L[k].connect(s); s.connect(verb); }
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 25); // keeps time even if frames hitch
  } catch (e) { ctx = null; }
}

function setLayer(k, v, tau = 0.6) {
  if (Math.abs(target[k] - v) < 0.01) return;
  target[k] = v;
  L[k].gain.setTargetAtTime(v, ctx.currentTime, tau);
}
const live = (k) => target[k] > 0.01 || L[k].gain.value > 0.01;
const smooth = (cur, tgt, dt, up, down) => cur + (tgt - cur) * (1 - Math.exp(-dt / (tgt > cur ? up : down)));
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function update(dt, info = {}) {
  if (!ctx) return;
  const st = info.state || 'menu';
  // intensities, smoothed so changes always glide
  const comboE = clamp01(((info.combo || 0) - 1) / 10);
  const pw = info.powers || {};
  let best = 0, bestKey = null;
  for (const k in pw) if (pw[k] > best) { best = pw[k]; bestKey = k; }
  if (bestKey) powerKey = bestKey;
  const boost = (pw.grow > 0 || pw.thunder > 0) ? 0.25 : 0;
  energy = smooth(energy, st === 'play' ? clamp01(comboE + boost) : 0, dt, 0.4, 4);
  const thr = st === 'play' ? clamp01((info.shots || 0) * 0.35 + (info.helis || 0) * 0.08 + (info.hit ? 1 : 0)) : 0;
  threat = smooth(threat, thr, dt, 0.5, 3);
  powerAmt = smooth(powerAmt, st === 'play' && best > 1.2 ? 1 : 0, dt, 0.25, 1.2);

  // section changes
  if (st === 'menu' && section !== 'menu') { section = 'menu'; jump = true; }
  if (st === 'play' && section !== 'play') { section = 'play'; jump = true; }
  if (st === 'celebrate' && section !== 'victory') { section = 'victory'; jump = true; }

  // tempo glides with the action
  bpmTarget = section === 'menu' ? 92 : section === 'victory' ? 126 : 112 + energy * 14 + threat * 6;

  // the mix
  const P = info.paused || false;
  if (P !== paused) {
    paused = P;
    tone.frequency.setTargetAtTime(P ? 700 : 18000, ctx.currentTime, 0.25);
  }
  if (section === 'menu') {
    setLayer('pad', 0.8); setLayer('bells', 0.7); setLayer('bass', 0); setLayer('drumsLo', 0);
    setLayer('drumsHi', 0); setLayer('lead', 0); setLayer('arp', 0); setLayer('danger', 0);
  } else if (section === 'victory') {
    setLayer('pad', 0.45, 0.2); setLayer('bells', 0.3, 0.2); setLayer('bass', 0.75, 0.2); setLayer('drumsLo', 0.8, 0.2);
    setLayer('drumsHi', 0.8, 0.2); setLayer('lead', 0.8, 0.2); setLayer('arp', 0, 0.3); setLayer('danger', 0, 0.3);
  } else {
    setLayer('pad', 0.4 - energy * 0.1);
    setLayer('bells', 0.12 * (1 - energy));
    setLayer('bass', 0.6 + energy * 0.25);
    setLayer('drumsLo', 0.7);
    setLayer('drumsHi', clamp01((energy - 0.15) * 1.6) * 0.85, 0.4);
    setLayer('lead', clamp01((energy - 0.4) * 2) * 0.6, 0.8);
    setLayer('arp', powerAmt * 0.55, 0.3);
    setLayer('danger', clamp01((threat - 0.2) * 1.4) * 0.7, 0.5);
  }
  schedule();
}

// ------------------------------------------------------------------ scheduler
function schedule() {
  if (!ctx || !enabled) return;
  if (ctx.state === 'suspended' && !resuming) { resuming = true; ctx.resume().catch(() => {}).finally(() => { resuming = false; }); }
  const now = ctx.currentTime;
  if (nextT < now - 0.05) nextT = now + 0.03; // resync after the page stalled
  while (nextT < now + LOOK) {
    if (jump && step % 4 === 0) { step = 0; bar = 0; jump = false; if (section !== 'menu') crash(nextT, 0.5); }
    playStep(nextT);
    bpm += (bpmTarget - bpm) * 0.05;
    nextT += 60 / bpm / 4;
    if (++step >= 16) { step = 0; bar = (bar + 1) % 4; }
  }
}

function pickProg() {
  if (section === 'victory') return 'victory';
  if (section === 'play' && threat > 0.72) return 'danger';
  if (section === 'play' && threat < 0.55) return 'calm';
  return prog === 'victory' ? 'calm' : prog; // in between: keep what is playing
}

function playStep(t) {
  if (step === 0) {
    const np = pickProg();
    if (np !== prog && bar !== 0 && section !== 'victory') bar = 0; // new harmony starts its phrase
    prog = np;
  }
  const ch = PROG[prog][bar];
  const sd = 60 / bpm / 4; // one 16th
  const phraseEnd = bar === 3;

  // pad: one chord per bar
  if (step === 0 && live('pad')) {
    const cut = 700 + energy * 1400 + (section === 'victory' ? 1200 : 0);
    for (const s of ch.tones) for (const det of [-8, 8]) voice('pad', 'sawtooth', hz(s), t, sd * 16 + 0.35, 0.05, { a: 0.35, r: 0.5, cut, det });
  }
  // bells: gentle music box in the menu and calm moments
  if (live('bells') && step % 4 === 0) {
    const seq = [0, 2, 1, 2];
    const s = ch.tones[seq[step / 4]] + 24;
    voice('bells', 'triangle', hz(s), t, 0.6, 0.12, { a: 0.005, r: 0.5 });
  }
  // bass: stomping roots, driving eighths when smashing
  if (live('bass')) {
    const root = ch.root - 24;
    const hits = energy > 0.45 || section === 'victory' ? [0, 2, 4, 6, 8, 10, 12, 14] : energy > 0.15 ? [0, 3, 6, 8, 11, 14] : [0, 8];
    if (hits.includes(step)) {
      const n = step === 14 && phraseEnd ? root + 7 : (step % 4 === 2 && energy > 0.6 ? root + 12 : root);
      voice('bass', 'sawtooth', hz(n), t, sd * (hits.length > 2 ? 1.7 : 6), 0.32, { a: 0.008, r: 0.08, cut: 380 + energy * 900, q: 6, env: 3 });
    }
  }
  // drums
  if (live('drumsLo')) {
    if (step === 0 || step === 8) kick(t, 'drumsLo', 0.9);
    if (step % 2 === 0) hat(t, 'drumsLo', step % 4 === 2 ? 0.08 : 0.04);
  }
  if (live('drumsHi')) {
    if (step === 4 || step === 12) snare(t, 0.5);
    if (step === 6 || step === 10) kick(t, 'drumsHi', 0.7);
    if (step % 2 === 1) hat(t, 'drumsHi', 0.035);
    if (phraseEnd && step >= 12) tom(t, 0.45, [220, 180, 150, 110][step - 12]);
  }
  // lead melody
  if (live('lead')) {
    for (const [s, n, len] of MOTIF[prog][bar]) if (s === step) {
      voice('lead', 'square', hz(n), t, sd * len * 0.9, 0.07, { a: 0.01, r: 0.12, cut: 2600, vib: true });
      voice('lead', 'sawtooth', hz(n), t, sd * len * 0.9, 0.04, { a: 0.01, r: 0.12, cut: 2000, det: 6 });
    }
  }
  // power up arpeggio
  if (live('arp')) {
    const A = ARP[powerKey] || ARP.super;
    if (step % A.rate === 0) {
      const seq = [0, 1, 2, 3, 2, 1, 0, 1];
      const i = seq[(step / A.rate) % 8];
      let n = (i === 3 ? ch.tones[0] + 12 : ch.tones[i]) + A.oct;
      if (A.sparkle) n += [0, 12, 7, 19][(Math.random() * 4) | 0];
      voice('arp', A.type, hz(n), t, sd * A.rate * 0.85, 0.09, { a: 0.004, r: 0.05, cut: A.cut });
    }
  }
  // helicopter danger: low staccato brass stabs and a siren-ish ping
  if (live('danger')) {
    if ([0, 3, 6, 8, 11, 14].includes(step)) {
      const n = ch.root - 12;
      voice('danger', 'sawtooth', hz(n), t, sd * 0.9, 0.18, { a: 0.005, r: 0.06, cut: 1400, q: 3, env: 2 });
      voice('danger', 'sawtooth', hz(n + 7), t, sd * 0.9, 0.12, { a: 0.005, r: 0.06, cut: 1400, q: 3, env: 2 });
    }
    if (step === 0 && bar % 2 === 0) voice('danger', 'square', hz(ch.root + 24), t, sd * 6, 0.035, { a: 0.02, r: 0.2, cut: 3000, slide: 1.06 });
  }
}

// ------------------------------------------------------------------ instruments
function voice(layer, type, freq, t, dur, vol, o = {}) {
  const osc = ctx.createOscillator(); osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (o.det) osc.detune.value = o.det;
  if (o.slide) osc.frequency.linearRampToValueAtTime(freq * o.slide, t + dur);
  if (o.vib) {
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * 0.012, t + Math.min(dur, 0.4));
    lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + (o.r || 0.1) + 0.05);
  }
  const g = ctx.createGain();
  const a = o.a || 0.01, r = o.r || 0.1;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.setValueAtTime(vol, t + Math.max(a, dur - 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
  let node = osc;
  if (o.cut) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.7;
    if (o.env) { f.frequency.setValueAtTime(o.cut * o.env, t); f.frequency.exponentialRampToValueAtTime(o.cut, t + Math.min(0.2, dur)); }
    else f.frequency.value = o.cut;
    node.connect(f); node = f;
  }
  node.connect(g); g.connect(L[layer]);
  osc.start(t); osc.stop(t + dur + r + 0.05);
}
function noiseHit(layer, t, dur, type, freq, vol, q = 0.8) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(L[layer]);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function kick(t, layer, vol) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g); g.connect(L[layer]); o.start(t); o.stop(t + 0.35);
}
function snare(t, vol) {
  noiseHit('drumsHi', t, 0.18, 'highpass', 1500, vol);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g); g.connect(L.drumsHi); o.start(t); o.stop(t + 0.12);
}
function hat(t, layer, vol) { noiseHit(layer, t, 0.045, 'highpass', 7500, vol); }
function tom(t, vol, f0) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.2);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  o.connect(g); g.connect(L.drumsHi); o.start(t); o.stop(t + 0.28);
}
function crash(t, vol) {
  // routed past the layer mix so accents play even when drums are faded out
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  s.connect(f); f.connect(g); g.connect(tone); s.start(t); s.stop(t + 1.65);
}

// ------------------------------------------------------------------ events
function stinger(name) {
  if (!ctx || !enabled) return;
  const t = Math.max(ctx.currentTime + 0.02, nextT);
  if (name === 'power') {
    // rising whoosh into a crash; the arp layer takes over from here
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(6000, t + 0.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    s.connect(f); f.connect(g); g.connect(tone); s.start(t); s.stop(t + 0.65);
    crash(t + 0.5, 0.6);
    energy = Math.max(energy, 0.35);
  } else if (name === 'level') {
    crash(t, 0.7); jump = true;
  } else if (name === 'win') {
    section = 'victory'; jump = true;
  }
}

function duck(amount = 0.45, secs = 0.9) {
  if (!ctx) return;
  const t = ctx.currentTime;
  duckG.gain.cancelScheduledValues(t);
  duckG.gain.setTargetAtTime(amount, t, 0.04);
  duckG.gain.setTargetAtTime(1, t + secs, 0.35);
}

function setEnabled(on) {
  enabled = !!on;
  try { localStorage.setItem('kaiju:music', enabled ? 'on' : 'off'); } catch (e) {}
  if (!ctx) return;
  bus.gain.setTargetAtTime(enabled ? 0.55 : 0, ctx.currentTime, 0.3);
  if (enabled) nextT = ctx.currentTime + 0.05;
}

export const Music = {
  init, update, stinger, duck, setEnabled,
  toggle() { setEnabled(!enabled); return enabled; },
  get enabled() { return enabled; },
};
