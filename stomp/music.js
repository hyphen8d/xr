// KAIJU STOMP adaptive music: synthwave edition.
// An original score, synthesized live with Web Audio (no audio files). Warm detuned saw pads
// with chorus, a driving octave bassline, four-on-the-floor kick, gated-reverb snare, and a
// mid-register gliding lead through a dotted-eighth delay. Layers fade in and out smoothly as
// the game changes: calm exploring, smashing streaks, power ups, helicopter or boss attacks,
// and a victory section when the city falls. Intensity comes from drums, bass drive and
// filters opening, not from higher notes.
//
// API (all calls are safe before init and when audio is unavailable):
//   Music.init(ctx, out)      call from a user gesture, after the AudioContext exists
//   Music.update(dt, info)    every frame. info = { state: 'menu'|'play'|'celebrate', paused,
//                             combo, powers: { super: secsLeft, ... }, helis, shots, hit, level }
//   Music.stinger(name, arg)  one-shot musical accents: 'power' (arg = power key), 'win', 'level'
//   Music.duck(amount, secs)  dip the music briefly under a big sound effect (roar, boom)
//   Music.setEnabled(bool), Music.toggle(), Music.enabled

const LOOK = 0.14; // seconds of notes scheduled ahead
const VOL = 0.45; // overall music level
const hz = (semi) => 220 * Math.pow(2, semi / 12); // semitones from A3

// Chords: root and chord tones in semitones from A3, voiced low and warm. Four bars per phrase.
const PROG = {
  calm: [ // Am F C G
    { root: 0, tones: [0, 3, 7] }, { root: -4, tones: [-4, 0, 3] },
    { root: 3, tones: [-5, 3, 7] }, { root: -2, tones: [-2, 2, 5] },
  ],
  danger: [ // Am F Dm E: darker, driving
    { root: 0, tones: [0, 3, 7] }, { root: -4, tones: [-4, 0, 3] },
    { root: -7, tones: [-7, -4, 0] }, { root: -5, tones: [-5, -1, 2] },
  ],
  victory: [ // C G Am F: a big sunset anthem
    { root: 3, tones: [-5, 3, 7] }, { root: -2, tones: [-2, 2, 5] },
    { root: 0, tones: [0, 3, 7] }, { root: -4, tones: [-4, 0, 3] },
  ],
};
// Lead melodies in the middle register: per bar, [step (16ths), semitone, length in 16ths]
const MOTIF = {
  calm: [
    [[0, 0, 3], [3, 3, 3], [6, 7, 6], [12, 5, 2], [14, 3, 2]],
    [[0, 0, 3], [3, 3, 3], [6, 8, 4], [10, 7, 2], [12, 5, 4]],
    [[0, 7, 3], [3, 10, 3], [6, 12, 6], [12, 10, 2], [14, 7, 2]],
    [[0, 5, 6], [6, 2, 2], [8, -2, 4], [12, 2, 4]],
  ],
  danger: [
    [[0, 0, 3], [3, 3, 3], [6, 7, 2], [8, 8, 4], [12, 7, 4]],
    [[0, 5, 3], [3, 3, 3], [6, 0, 2], [8, -4, 4], [12, 0, 4]],
    [[0, 5, 3], [3, 8, 3], [6, 12, 2], [8, 10, 4], [12, 8, 4]],
    [[0, 7, 3], [3, 11, 3], [6, 14, 2], [8, 11, 4], [12, 7, 4]],
  ],
  victory: [
    [[0, 3, 3], [3, 7, 3], [6, 10, 2], [8, 15, 8]],
    [[0, 14, 3], [3, 10, 3], [6, 7, 2], [8, 10, 8]],
    [[0, 12, 3], [3, 15, 3], [6, 12, 2], [8, 7, 4], [12, 10, 4]],
    [[0, 8, 3], [3, 7, 3], [6, 5, 2], [8, 3, 8]],
  ],
};
// Arpeggio voice for each power up: all mid or low register, filtered, into the delay
const ARP = {
  super: { type: 'sawtooth', oct: 0, cut: 1500 },
  thunder: { type: 'square', oct: 0, cut: 1200 },
  grow: { type: 'sawtooth', oct: -12, cut: 1000 },
  meteor: { type: 'triangle', oct: 12, cut: 1800 },
};
const LAYERS = ['pad', 'bells', 'bass', 'drumsLo', 'drumsHi', 'lead', 'arp', 'danger'];

let resuming = false;
let ctx = null, bus = null, tone = null, duckG = null, verb = null, gated = null, delay = null, noise = null;
const L = {}; // layer gain nodes
const target = {}; // last target sent per layer
let enabled = true;
try { enabled = localStorage.getItem('kaiju:music') !== 'off'; } catch (e) {}

// musical state
let bpm = 96, bpmTarget = 96, nextT = 0, step = 0, bar = 0, prog = 'calm', jump = false, timer = null;
let section = 'menu'; // menu | play | victory
let energy = 0, threat = 0, powerAmt = 0, powerKey = 'super', paused = false, leadLast = 0;

function makeNoise() {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
// impulse response: plain decaying hall, or the 80s "gated" one that stops dead
function makeIR(secs, gate) {
  const len = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const x = i / len;
      d[i] = (Math.random() * 2 - 1) * (gate ? (x < 0.85 ? 1 - x * 0.4 : (1 - x) * 4) : Math.pow(1 - x, 3));
    }
  }
  const cv = ctx.createConvolver(); cv.buffer = b;
  return cv;
}
function sendTo(fx, src, amt) { const g = ctx.createGain(); g.gain.value = amt; src.connect(g); g.connect(fx); }

function init(audioCtx, out) {
  if (ctx || !audioCtx) return;
  try {
    ctx = audioCtx;
    // master chain: warm lowpass (closes right down when paused) -> duck -> volume -> game mix
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 9000; tone.Q.value = 0.5;
    duckG = ctx.createGain();
    bus = ctx.createGain(); bus.gain.value = enabled ? VOL : 0;
    tone.connect(duckG); duckG.connect(bus); bus.connect(out);
    noise = makeNoise();
    // hall reverb
    verb = makeIR(2.2, false);
    const vg = ctx.createGain(); vg.gain.value = 0.2; verb.connect(vg); vg.connect(tone);
    // gated reverb for the snare
    gated = makeIR(0.32, true);
    const gg = ctx.createGain(); gg.gain.value = 0.55; gated.connect(gg); gg.connect(tone);
    // dotted-eighth echo with a darkening feedback loop
    delay = ctx.createDelay(2); delay.delayTime.value = 60 / bpm * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2000;
    const dw = ctx.createGain(); dw.gain.value = 0.32;
    delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(dw); dw.connect(tone);

    for (const k of LAYERS) { const g = ctx.createGain(); g.gain.value = 0; L[k] = g; target[k] = 0; }
    for (const k of LAYERS) L[k].connect(tone);
    // pad also goes through a stereo chorus
    for (const [base, rate, pan] of [[0.014, 0.23, -0.7], [0.021, 0.31, 0.7]]) {
      const d = ctx.createDelay(0.1); d.delayTime.value = base;
      const lfo = ctx.createOscillator(); lfo.frequency.value = rate;
      const depth = ctx.createGain(); depth.gain.value = 0.004;
      lfo.connect(depth); depth.connect(d.delayTime); lfo.start();
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (p.pan) p.pan.value = pan;
      const g = ctx.createGain(); g.gain.value = 0.7;
      L.pad.connect(d); d.connect(p); p.connect(g); g.connect(tone);
    }
    sendTo(verb, L.pad, 0.5); sendTo(verb, L.lead, 0.35); sendTo(verb, L.bells, 0.5); sendTo(verb, L.arp, 0.3);
    sendTo(delay, L.lead, 0.45); sendTo(delay, L.arp, 0.4); sendTo(delay, L.bells, 0.5); sendTo(delay, L.pad, 0.08);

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
  bpmTarget = section === 'menu' ? 96 : section === 'victory' ? 112 : 104 + energy * 10 + threat * 4;

  const P = info.paused || false;
  if (P !== paused) {
    paused = P;
    tone.frequency.setTargetAtTime(P ? 600 : 9000, ctx.currentTime, 0.25);
  }
  // the mix
  if (section === 'menu') {
    setLayer('pad', 0.7); setLayer('bells', 0.45); setLayer('bass', 0.3); setLayer('drumsLo', 0);
    setLayer('drumsHi', 0); setLayer('lead', 0); setLayer('arp', 0); setLayer('danger', 0);
  } else if (section === 'victory') {
    setLayer('pad', 0.55, 0.2); setLayer('bells', 0.2, 0.2); setLayer('bass', 0.8, 0.2); setLayer('drumsLo', 0.8, 0.2);
    setLayer('drumsHi', 0.85, 0.2); setLayer('lead', 0.7, 0.2); setLayer('arp', 0, 0.3); setLayer('danger', 0, 0.3);
  } else {
    setLayer('pad', 0.5 - energy * 0.1);
    setLayer('bells', 0.25 * (1 - energy));
    setLayer('bass', 0.55 + energy * 0.3);
    setLayer('drumsLo', 0.65 + energy * 0.15);
    setLayer('drumsHi', clamp01((energy - 0.15) * 1.6) * 0.8, 0.4);
    setLayer('lead', clamp01((energy - 0.35) * 2) * 0.55, 0.8);
    setLayer('arp', powerAmt * 0.5, 0.3);
    setLayer('danger', clamp01((threat - 0.2) * 1.4) * 0.6, 0.5);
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
    if (++step >= 16) { step = 0; bar = (bar + 1) % 4; delay.delayTime.setTargetAtTime(60 / bpm * 0.75, nextT, 0.2); }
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
  const drive = section === 'victory' ? 1 : energy; // how hard the band is pushing
  const open = drive * 0.8 + threat * 0.3; // filters open up with the action

  // pad: warm detuned saws, one chord per bar
  if (step === 0 && live('pad')) {
    const cut = 550 + open * 900 + (section === 'victory' ? 500 : 0);
    for (const s of ch.tones) for (const det of [-11, 0, 11]) voice('pad', 'sawtooth', hz(s), t, sd * 16 + 0.3, 0.035, { a: 0.3, r: 0.6, cut, det });
    voice('pad', 'triangle', hz(ch.root - 12), t, sd * 16 + 0.3, 0.06, { a: 0.3, r: 0.6 });
  }
  // plucks: soft, delayed eighth-note arpeggio in the middle register
  if (live('bells') && step % 2 === 0) {
    const seq = [0, 1, 2, 1, 0, 2, 1, 2];
    const s = ch.tones[seq[step / 2]] + 12;
    voice('bells', 'triangle', hz(s), t, sd * 1.2, 0.08, { a: 0.004, r: 0.25, cut: 1400 });
    voice('bells', 'sawtooth', hz(s), t, sd * 0.8, 0.025, { a: 0.004, r: 0.15, cut: 1100 });
  }
  // bass: the synthwave engine. Pulsing eighths, octave jumps, galloping sixteenths when it's hot
  if (live('bass')) {
    const root = ch.root - 24;
    let n = null;
    if (drive > 0.6) n = [root, root, root + 12, root][step % 4];
    else if (step % 2 === 0) n = drive > 0.2 && step % 4 === 2 ? root + 12 : root;
    if (phraseEnd && step === 14) n = root + 7;
    if (n !== null) {
      const len = drive > 0.6 ? sd * 0.8 : sd * 1.6;
      voice('bass', 'sawtooth', hz(n), t, len, 0.22, { a: 0.005, r: 0.06, cut: 260 + open * 1300, q: 5, env: 2.5 });
      voice('bass', 'square', hz(n), t, len, 0.1, { a: 0.005, r: 0.06, cut: 200 + open * 700, det: -7 });
    }
  }
  // drums: four on the floor, then the big gated snare and sixteenth hats
  if (live('drumsLo')) {
    if (step % 4 === 0) kick(t, 'drumsLo', 0.95);
    if (step % 4 === 2) hat(t, 'drumsLo', 0.05, 0.05);
  }
  if (live('drumsHi')) {
    if (step === 4 || step === 12) snare(t, 0.5);
    if (step % 2 === 1) hat(t, 'drumsHi', 0.02, 0.03);
    if (step === 14) hat(t, 'drumsHi', 0.05, 0.22); // open hat into the next bar
    if (phraseEnd && step >= 12) tom(t, 0.5, [150, 125, 100, 80][step - 12]);
  }
  // lead: mid register, gliding between notes
  if (live('lead')) {
    for (const [s, n, len] of MOTIF[prog][bar]) if (s === step) {
      const f = hz(n);
      const from = leadLast || f;
      voice('lead', 'sawtooth', f, t, sd * len * 0.95, 0.06, { a: 0.02, r: 0.25, cut: 1300 + open * 700, vib: true, glide: from });
      voice('lead', 'sawtooth', f, t, sd * len * 0.95, 0.045, { a: 0.02, r: 0.25, cut: 1100 + open * 500, det: 9, glide: from });
      leadLast = f;
    }
  }
  // power up arpeggio: sixteenths through a resonant filter into the delay
  if (live('arp')) {
    const A = ARP[powerKey] || ARP.super;
    const seq = [0, 1, 2, 1, 0, 1, 2, 0];
    const n = ch.tones[seq[step % 8]] + A.oct;
    voice('arp', A.type, hz(n), t, sd * 0.8, 0.07, { a: 0.003, r: 0.05, cut: A.cut + open * 400, q: 6, env: 2 });
  }
  // danger: low pulsing stabs that chug harder as the threat rises
  if (live('danger')) {
    if ([0, 2, 3, 6, 8, 10, 11, 14].includes(step)) {
      const n = ch.root - 12;
      voice('danger', 'sawtooth', hz(n), t, sd * 0.85, 0.16, { a: 0.004, r: 0.05, cut: 500 + threat * 900, q: 4, env: 2 });
      voice('danger', 'sawtooth', hz(n + 7), t, sd * 0.85, 0.09, { a: 0.004, r: 0.05, cut: 500 + threat * 900, q: 4, env: 2 });
    }
    if (step === 0 && bar % 2 === 0) swell(t, sd * 16, 0.12); // rising tension sweep
  }
}

// ------------------------------------------------------------------ instruments
function voice(layer, type, freq, t, dur, vol, o = {}) {
  const osc = ctx.createOscillator(); osc.type = type;
  if (o.glide && Math.abs(o.glide - freq) > 0.5) { osc.frequency.setValueAtTime(o.glide, t); osc.frequency.setTargetAtTime(freq, t, 0.035); }
  else osc.frequency.setValueAtTime(freq, t);
  if (o.det) osc.detune.value = o.det;
  if (o.vib) {
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * 0.008, t + Math.min(dur, 0.5));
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
    if (o.env) { f.frequency.setValueAtTime(o.cut * o.env, t); f.frequency.exponentialRampToValueAtTime(o.cut, t + Math.min(0.15, dur)); }
    else f.frequency.value = o.cut;
    node.connect(f); node = f;
  }
  node.connect(g); g.connect(L[layer]);
  osc.start(t); osc.stop(t + dur + r + 0.05);
}
function noiseHit(dest, t, dur, type, freq, vol, q = 0.8) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  return g;
}
function kick(t, layer, vol) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
  o.connect(g); g.connect(L[layer]); o.start(t); o.stop(t + 0.4);
  noiseHit(L[layer], t, 0.02, 'lowpass', 1500, vol * 0.25); // soft click so it reads on small speakers
}
function snare(t, vol) {
  // big 80s snare: body + noise, with a gated reverb tail that cuts off dead
  const g = noiseHit(L.drumsHi, t, 0.2, 'bandpass', 1800, vol, 0.6);
  sendTo(gated, g, 1);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  const og = ctx.createGain(); og.gain.setValueAtTime(vol * 0.7, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o.connect(og); og.connect(L.drumsHi); sendTo(gated, og, 1); o.start(t); o.stop(t + 0.16);
}
function hat(t, layer, vol, dur) { noiseHit(L[layer], t, dur, 'bandpass', 8000, vol, 0.7); }
function tom(t, vol, f0) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.22);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g); g.connect(L.drumsHi); sendTo(gated, g, 0.6); o.start(t); o.stop(t + 0.32);
}
function swell(t, dur, vol) {
  // filtered noise rising under the danger layer
  const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
  f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1400, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(L.danger); s.start(t); s.stop(t + dur + 0.02);
}
function crash(t, vol) {
  // routed past the layer mix so accents play even when drums are faded out; darker than a real cymbal
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 4500; f.Q.value = 0.5;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  s.connect(f); f.connect(g); g.connect(tone); sendTo(verb, g, 0.4); s.start(t); s.stop(t + 1.55);
}

// ------------------------------------------------------------------ events
function stinger(name) {
  if (!ctx || !enabled) return;
  const t = Math.max(ctx.currentTime + 0.02, nextT);
  if (name === 'power') {
    // filter sweep up into a crash; the arp layer takes over from here
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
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
  bus.gain.setTargetAtTime(enabled ? VOL : 0, ctx.currentTime, 0.3);
  if (enabled) nextT = ctx.currentTime + 0.05;
}

export const Music = {
  init, update, stinger, duck, setEnabled,
  toggle() { setEnabled(!enabled); return enabled; },
  get enabled() { return enabled; },
};
