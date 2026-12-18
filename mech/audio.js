// MECH GARAGE sound and music, all generated in the browser with Web Audio (no sound files).
// Sound effects come from where they happen in 3D (HRTF panning), so in the headset a clank on the
// bench, a crate smashing to the left or a practice bot clattering over each come from their spot.
// Music: a laid-back synth groove for the workshop, and a driving synthwave track for the Test Yard
// that gets bigger (drums, bass drive, filters opening, not higher notes) as the action heats up.
//
// API (every call is safe before init and when audio is unavailable):
//   import { MechAudio } from './audio.js';
//   MechAudio.init(camera)            from a user gesture (Enter VR / Start). camera = the listener.
//                                     Optionally init(camera, existingAudioContext).
//   MechAudio.play(name, opts)        one-shot sound. opts = { at: Vector3|[x,y,z], vol: 0..2, pitch: 0.5..2 }
//                                     without `at` the sound plays in your head (cockpit, UI).
//   const h = MechAudio.loop(name, opts)   held sound; h.set({ vol, pitch, at }) while it runs, h.stop()
//   MechAudio.music(name)             'garage' | 'yard' | null (fades out). Crossfades between tracks.
//   MechAudio.intensity(x)            0..1 for the yard track: 0 roaming, 0.5 a challenge, 1 big finish.
//   MechAudio.stinger(name)           'star' | 'win' | 'unlock' | 'go' musical accents over the music.
//   MechAudio.duck(amount, secs)      dip the music under a big moment (Drop In plays this itself).
//   MechAudio.setLevels({ master, sfx, music })  0..1 each; getLevels() returns them. Saving them is the
//                                     caller's job (mech/save.js), this module never touches storage.
//   MechAudio.servo(side, speed)      every frame per arm ('left'|'right', hand speed m/s): arm whir.
//   Names used by pilot.js/yard.js also work: dropIn (hatch closing), hatch (opening), land, turn,
//   punch (swing), hit (fist lands), zapHit, crateBreak, crateLand, jet, tick, go, win, timeUp.
//   opts.pos works like opts.at, and opts.power (0..1) scales loudness.
//   The listener follows the camera you pass to init by itself (MechAudio.update() forces it now).
//
// One-shots (name: what it is):
//   Garage: pickup, snap, unsnap, servo, spin, button, can, undo, sticker, wheel, launch
//   Drop In: dropin (the whole grow + hatch + landing sequence, about 2.6 s), grow, dropIn (hatch
//           closes), hatch (hatch opens), land (big landing thud)
//   Yard:   step, stepHeavy, turn, punch (arm swing whoosh), hit (fist lands), clang, zap, zapHit, rocket,
//           boom, crateLand, crateBreak, target, botdown, botup, bolt, jet (hop), shield, tick, timeUp
//           go / win / star / unlock also work through play() and become stingers (win: power = stars/3)
// Loops: spray, drill, jet, magnet, walk (servo hum while walking), turntable
//
// To hear every sound in turn: window.__mechAudio.demo() in the console once audio has started.

const rnd = (a, b) => a + Math.random() * (b - a);
const hz = (semi) => 110 * Math.pow(2, semi / 12); // semitones from A2

let ctx = null, master = null, sfxBus = null, musicBus = null, duckG = null, comp = null, verbIn = null;
let camera = null;
const levels = { master: 0.9, sfx: 0.9, music: 0.55 };
const bufs = {};

// ---------------------------------------------------------------- setup
function init(cam, existing) {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); if (cam) camera = cam; return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC && !existing) return false;
  try { ctx = existing || new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = null; return false; }
  camera = cam || null;
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = levels.master;
  comp.connect(master); master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = levels.sfx; sfxBus.connect(comp);
  duckG = ctx.createGain(); duckG.connect(comp);
  musicBus = ctx.createGain(); musicBus.gain.value = levels.music; musicBus.connect(duckG);
  // a short metal-shed echo for the garage and a wide one for the yard, shared by every sound
  const verb = ctx.createConvolver(); verb.buffer = impulse(1.6, 2.6);
  verbIn = ctx.createGain(); verbIn.gain.value = 0.22; verbIn.connect(verb); verb.connect(comp);
  makeBuffers();
  setupMusic();
  if (ctx.state === 'suspended') ctx.resume();
  timer = setInterval(tick, 25);
  return true;
}

function impulse(sec, decay) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { lp += 0.35 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, decay); }
  }
  return b;
}
function buffer(sec, fill) {
  const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * sec)), ctx.sampleRate);
  fill(b.getChannelData(0), ctx.sampleRate); return b;
}
function makeBuffers() {
  bufs.white = buffer(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  bufs.brown = buffer(2, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
  // wood splinters: a crackle of tiny clicks that thins out
  bufs.crackle = buffer(0.7, (d, sr) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, rate = 0.05 * Math.exp(-t * 6);
      d[i] = Math.random() < rate ? (Math.random() * 2 - 1) : d[i - 1] * 0.6 || 0;
    }
  });
  // loose metal bits and bolts rattling down
  bufs.rattle = buffer(0.6, (d, sr) => {
    let t = 0;
    while (t < 0.55) {
      const f = rnd(1800, 5200), s0 = Math.floor(t * sr), a = rnd(0.2, 0.6) * (1 - t / 0.6);
      for (let k = 0; k < sr * 0.03 && s0 + k < d.length; k++) d[s0 + k] += Math.sin(2 * Math.PI * f * k / sr) * a * Math.exp(-k / (sr * 0.006));
      t += rnd(0.015, 0.07);
    }
  });
}

// ---------------------------------------------------------------- routing helpers
function v3(at) { return at ? (Array.isArray(at) ? at : [at.x, at.y, at.z]) : null; }
// a voice output: panned in 3D when `at` is given, else straight to the bus. Returns the input node.
function out(at, vol = 1, wet = 1) {
  const g = ctx.createGain(); g.gain.value = vol;
  const p = v3(at);
  if (p) {
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2; pan.rolloffFactor = 0.8; pan.maxDistance = 200;
    setPos(pan, p);
    g.connect(pan); pan.connect(sfxBus);
    g._pan = pan;
  } else g.connect(sfxBus);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(verbIn); }
  return g;
}
function setPos(pan, p) {
  if (pan.positionX) { pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; } else pan.setPosition(p[0], p[1], p[2]);
}
function done(node, t) { setTimeout(() => { try { node.disconnect(); } catch (e) {} }, (t - ctx.currentTime + 0.3) * 1000); }

// building blocks, each scheduled at time t into node `to`
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function tone(to, t, { type = 'sine', f = 220, f2 = null, a = 0.003, dec = 0.2, vol = 0.5, glide = null }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide || dec));
  const g = ctx.createGain(); env(g, t, a, vol, dec);
  o.connect(g); g.connect(to); o.start(t); o.stop(t + a + dec + 0.05);
  return o;
}
function noise(to, t, { kind = 'white', type = 'bandpass', f = 1000, f2 = null, q = 1, a = 0.002, dec = 0.2, vol = 0.5, rate = 1 }) {
  const s = ctx.createBufferSource(); s.buffer = bufs[kind]; s.playbackRate.value = rate;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
  const g = ctx.createGain(); env(g, t, a, vol, dec);
  s.connect(fl); fl.connect(g); g.connect(to);
  s.start(t, Math.random() * 1.2); s.stop(t + a + dec + 0.05);
}
// struck metal: a few inharmonic partials ringing out (plates, panels, crate bands)
function metal(to, t, f, vol, dec, partials = [1, 2.76, 5.4, 8.93]) {
  partials.forEach((m, i) => tone(to, t, { type: 'sine', f: f * m * rnd(0.99, 1.01), a: 0.001, dec: dec / (1 + i * 0.6), vol: vol / (1 + i * 0.8) }));
}
// a deep body thump with a pitch drop (impacts, landings, footsteps)
function thump(to, t, f, vol, dec) { tone(to, t, { type: 'sine', f: f * 2.2, f2: f, glide: 0.06, a: 0.002, dec, vol }); }

// ---------------------------------------------------------------- one-shots
const SFX = {
  // ---- garage
  pickup(o, t, p) { metal(o, t, 1400 * p, 0.12, 0.08); noise(o, t, { f: 3000 * p, q: 2, dec: 0.05, vol: 0.15 }); },
  snap(o, t, p) { // a heavy part locking on: click, clamp, ring and a hiss of hydraulics
    noise(o, t, { f: 4000, q: 1.5, dec: 0.02, vol: 0.5 });
    thump(o, t + 0.01, 70 * p, 0.7, 0.18);
    metal(o, t + 0.01, 420 * p, 0.35, 0.5);
    tone(o, t + 0.06, { type: 'square', f: 180 * p, dec: 0.03, vol: 0.12 });
    noise(o, t + 0.12, { kind: 'white', type: 'highpass', f: 5000, a: 0.02, dec: 0.25, vol: 0.12 });
  },
  unsnap(o, t, p) {
    noise(o, t, { kind: 'white', type: 'highpass', f: 4000, a: 0.01, dec: 0.15, vol: 0.15 });
    tone(o, t + 0.03, { type: 'square', f: 240 * p, dec: 0.03, vol: 0.1 });
    metal(o, t + 0.05, 600 * p, 0.2, 0.25);
  },
  servo(o, t, p) { // a short motor whir, up then settle
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 * p; f.Q.value = 3; f.connect(o);
    const s = tone(f, t, { type: 'sawtooth', f: 140 * p, f2: 260 * p, glide: 0.25, a: 0.03, dec: 0.32, vol: 0.35 });
    tone(f, t, { type: 'sawtooth', f: 282 * p, f2: 522 * p, glide: 0.25, a: 0.03, dec: 0.3, vol: 0.12 });
    return s;
  },
  spin(o, t, p) { SFX.servo(o, t, 0.7 * p); tone(o, t, { type: 'triangle', f: 90 * p, f2: 70 * p, a: 0.05, dec: 0.5, vol: 0.15 }); },
  button(o, t, p) { tone(o, t, { type: 'square', f: 1200 * p, dec: 0.02, vol: 0.12 }); tone(o, t + 0.035, { type: 'square', f: 900 * p, dec: 0.03, vol: 0.1 }); thump(o, t, 120, 0.2, 0.05); },
  can(o, t, p) { metal(o, t, 900 * p, 0.25, 0.4, [1, 2.4, 3.9]); noise(o, t, { kind: 'brown', type: 'lowpass', f: 600, dec: 0.15, vol: 0.4 }); },
  undo(o, t, p) { tone(o, t, { type: 'triangle', f: 660 * p, f2: 330 * p, dec: 0.18, vol: 0.2 }); SFX.unsnap(o, t + 0.05, p); },
  sticker(o, t, p) { noise(o, t, { type: 'highpass', f: 2500, a: 0.04, dec: 0.12, vol: 0.12, rate: 0.5 }); thump(o, t + 0.16, 160 * p, 0.25, 0.06); },
  wheel(o, t, p) { for (let i = 0; i < 4; i++) tone(o, t + i * 0.045, { type: 'square', f: 2000 * p, dec: 0.008, vol: 0.08 }); },
  launch(o, t, p) { // the big red button: chunky press, alarm chirps, reactor spin-up
    SFX.button(o, t, 0.7 * p);
    for (let i = 0; i < 3; i++) tone(o, t + 0.15 + i * 0.22, { type: 'sawtooth', f: 330, f2: 440, a: 0.01, dec: 0.16, vol: 0.12 });
    tone(o, t + 0.15, { type: 'sawtooth', f: 55, f2: 220, glide: 0.8, a: 0.3, dec: 0.6, vol: 0.25 });
  },
  // ---- Drop In
  grow(o, t, p) { // the mech swelling to full size around you: rising rumble and whoosh
    noise(o, t, { kind: 'brown', type: 'lowpass', f: 120, f2: 900, a: 0.6, dec: 0.5, vol: 0.9 });
    tone(o, t, { type: 'sawtooth', f: 40 * p, f2: 90 * p, glide: 1.1, a: 0.5, dec: 0.6, vol: 0.25 });
    noise(o, t + 0.3, { type: 'bandpass', f: 400, f2: 3000, q: 2, a: 0.7, dec: 0.2, vol: 0.25 });
  },
  hatch(o, t, p) { // hydraulic hiss, slide, then the canopy clamps shut
    noise(o, t, { type: 'highpass', f: 3500, a: 0.02, dec: 0.4, vol: 0.25 });
    SFX.servo(o, t + 0.05, 0.6 * p);
    thump(o, t + 0.42, 90 * p, 0.6, 0.2); metal(o, t + 0.42, 260 * p, 0.3, 0.6);
    tone(o, t + 0.55, { type: 'square', f: 1500, dec: 0.04, vol: 0.06 }); tone(o, t + 0.62, { type: 'square', f: 2000, dec: 0.05, vol: 0.06 });
  },
  thud(o, t, p) { // landing: huge low boom, dirt and a metal groan
    thump(o, t, 32 * p, 1.2, 0.9);
    noise(o, t, { kind: 'brown', type: 'lowpass', f: 300, f2: 80, dec: 1.1, vol: 1 });
    noise(o, t + 0.02, { type: 'bandpass', f: 1200, q: 0.7, dec: 0.35, vol: 0.35 });
    metal(o, t + 0.05, 110 * p, 0.25, 1.2);
    const r = ctx.createBufferSource(); r.buffer = bufs.rattle; const g = ctx.createGain(); g.gain.value = 0.35; r.connect(g); g.connect(o); r.start(t + 0.15);
  },
  // ---- Test Yard
  step(o, t, p) { thump(o, t, 45 * p, 0.55, 0.25); noise(o, t, { kind: 'brown', type: 'lowpass', f: 400, dec: 0.2, vol: 0.4 }); SFX.servo(o, t - 0.12, 0.55 * p); },
  stepHeavy(o, t, p) { thump(o, t, 35 * p, 0.9, 0.4); noise(o, t, { kind: 'brown', type: 'lowpass', f: 350, dec: 0.35, vol: 0.6 }); metal(o, t, 150 * p, 0.12, 0.5); },
  whoosh(o, t, p) { noise(o, t, { type: 'bandpass', f: 500 * p, f2: 1600 * p, q: 1.2, a: 0.08, dec: 0.18, vol: 0.4 }); },
  punch(o, t, p) { // a giant metal fist landing
    thump(o, t, 55 * p, 1, 0.3);
    noise(o, t, { type: 'lowpass', f: 2500, f2: 300, dec: 0.18, vol: 0.7 });
    metal(o, t, 230 * p, 0.3, 0.45);
  },
  hit(o, t, p) { metal(o, t, 520 * p, 0.35, 0.35); noise(o, t, { type: 'highpass', f: 2500, dec: 0.08, vol: 0.4 }); thump(o, t, 80 * p, 0.4, 0.12); },
  clang(o, t, p) { metal(o, t, 330 * p, 0.45, 1.2); thump(o, t, 70 * p, 0.4, 0.15); },
  zap(o, t, p) { // blaster bolt: bright laser chirp with a fizzy tail
    tone(o, t, { type: 'sawtooth', f: 1800 * p, f2: 160 * p, glide: 0.16, a: 0.002, dec: 0.2, vol: 0.28 });
    tone(o, t, { type: 'square', f: 900 * p, f2: 90 * p, glide: 0.18, a: 0.002, dec: 0.2, vol: 0.12 });
    noise(o, t, { type: 'highpass', f: 6000, dec: 0.1, vol: 0.15 });
  },
  rocket(o, t, p) { // foam rocket: a soft pop and a whooshing hiss away
    thump(o, t, 120 * p, 0.35, 0.08);
    noise(o, t, { type: 'bandpass', f: 2500 * p, f2: 900 * p, q: 0.8, a: 0.02, dec: 0.6, vol: 0.35 });
  },
  boom(o, t, p) { // foam rocket burst: big soft puff, not an explosion
    thump(o, t, 50 * p, 0.8, 0.5);
    noise(o, t, { kind: 'brown', type: 'lowpass', f: 900, f2: 150, dec: 0.7, vol: 0.9 });
    noise(o, t, { type: 'bandpass', f: 1500, q: 0.6, dec: 0.25, vol: 0.3 });
  },
  crate(o, t, p) { // a crate knocked about: wooden knock
    thump(o, t, 110 * p, 0.6, 0.12);
    tone(o, t, { type: 'triangle', f: 340 * p, dec: 0.08, vol: 0.3 }); tone(o, t, { type: 'triangle', f: 520 * p, dec: 0.05, vol: 0.18 });
  },
  smash(o, t, p) { // a crate breaking apart: crack, splinters, planks tumbling
    SFX.crate(o, t, 0.8 * p);
    noise(o, t, { type: 'bandpass', f: 1800, q: 0.8, dec: 0.12, vol: 0.7 });
    const s = ctx.createBufferSource(); s.buffer = bufs.crackle; s.playbackRate.value = p;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 1.2; s.connect(f); f.connect(g); g.connect(o); s.start(t + 0.01);
    for (let i = 0; i < 3; i++) { const tt = t + 0.12 + i * rnd(0.07, 0.13); tone(o, tt, { type: 'triangle', f: rnd(180, 300) * p, dec: 0.07, vol: 0.18 }); }
  },
  target(o, t, p) { tone(o, t, { type: 'triangle', f: 880 * p, dec: 0.12, vol: 0.25 }); tone(o, t + 0.08, { type: 'triangle', f: 1320 * p, dec: 0.25, vol: 0.22 }); metal(o, t, 700, 0.1, 0.3); },
  botdown(o, t, p) { // practice bot tips over: servo droop, clatter, a silly beep-boop
    SFX.servo(o, t, 0.5 * p);
    thump(o, t + 0.3, 70 * p, 0.7, 0.25); metal(o, t + 0.3, 300 * p, 0.25, 0.6);
    const r = ctx.createBufferSource(); r.buffer = bufs.rattle; const g = ctx.createGain(); g.gain.value = 0.4; r.connect(g); g.connect(o); r.start(t + 0.35);
    tone(o, t + 0.8, { type: 'square', f: 600, f2: 300, dec: 0.15, vol: 0.07 });
  },
  botup(o, t, p) { SFX.servo(o, t, 0.8 * p); tone(o, t + 0.35, { type: 'square', f: 500, dec: 0.06, vol: 0.07 }); tone(o, t + 0.43, { type: 'square', f: 750, dec: 0.08, vol: 0.07 }); },
  bolt(o, t, p) { metal(o, t, 1900 * p, 0.12, 0.25, [1, 2.7]); tone(o, t + 0.05, { type: 'triangle', f: 1400 * p, dec: 0.15, vol: 0.1 }); },
  hop(o, t, p) { noise(o, t, { type: 'bandpass', f: 600, f2: 2500, q: 0.7, a: 0.05, dec: 0.55, vol: 0.5 }); tone(o, t, { type: 'sawtooth', f: 60, f2: 110, a: 0.05, dec: 0.5, vol: 0.15 }); },
  land(o, t, p) { SFX.stepHeavy(o, t, 0.9 * p); },
  hatchOpen(o, t, p) { // canopy unlatching and sliding open
    tone(o, t, { type: 'square', f: 1200, dec: 0.04, vol: 0.06 });
    thump(o, t + 0.05, 110 * p, 0.35, 0.12); noise(o, t + 0.05, { type: 'highpass', f: 3000, a: 0.01, dec: 0.5, vol: 0.25 });
    SFX.servo(o, t + 0.1, 0.65 * p);
  },
  zapHit(o, t, p) { noise(o, t, { type: 'bandpass', f: 3500 * p, q: 1, dec: 0.12, vol: 0.4 }); tone(o, t, { type: 'square', f: 400 * p, f2: 120 * p, dec: 0.12, vol: 0.12 }); metal(o, t, 900 * p, 0.1, 0.2); },
  tick(o, t, p) { tone(o, t, { type: 'square', f: 880 * p, dec: 0.04, vol: 0.08 }); },
  timeUp(o, t, p) { tone(o, t, { type: 'sawtooth', f: 220 * p, dec: 0.5, a: 0.01, vol: 0.18 }); tone(o, t, { type: 'sawtooth', f: 233 * p, dec: 0.5, a: 0.01, vol: 0.14 }); },
  shield(o, t, p) { tone(o, t, { type: 'sine', f: 220 * p, f2: 440 * p, a: 0.02, dec: 0.4, vol: 0.25 }); tone(o, t, { type: 'sine', f: 223 * p, f2: 447 * p, a: 0.02, dec: 0.4, vol: 0.2 }); noise(o, t, { type: 'highpass', f: 5000, a: 0.05, dec: 0.3, vol: 0.06 }); },
};
const WET = { pickup: 0.3, button: 0, wheel: 0, sticker: 0.2, thud: 1.2, punch: 0.8, smash: 0.7, boom: 1, clang: 1, botdown: 0.8 };
// a little variety so repeated hits never sound copy-pasted
const VARY = { step: 0.06, stepHeavy: 0.05, punch: 0.08, hit: 0.1, crate: 0.12, smash: 0.1, zap: 0.06, bolt: 0.08, snap: 0.04, clang: 0.06, whoosh: 0.15 };

// names the cockpit and yard code (pilot.js, yard.js) fire, mapped onto the sounds above
const ALIAS = {
  dropIn: 'hatch', hatch: 'hatchOpen', land: 'thud', turn: 'servo', punch: 'whoosh', hit: 'punch',
  crateBreak: 'smash', crateLand: 'crate', jet: 'hop',
};
const STINGS = { go: 1, win: 1, star: 1, unlock: 1 };

function play(name, opts = {}) {
  if (!ctx || levels.sfx <= 0) return;
  if (name === 'dropin') return dropIn(opts);
  if (STINGS[name] && !SFX[name]) return stinger(name, opts.power);
  name = ALIAS[name] || name;
  const fn = SFX[name]; if (!fn) return;
  const t = ctx.currentTime + 0.005, vary = VARY[name] || 0;
  // opts.power (0..1, e.g. walking speed or punch strength) makes it louder and a touch lower
  const pw = opts.power == null ? 1 : Math.max(0, Math.min(1, opts.power));
  const p = (opts.pitch || 1) * (1 + rnd(-vary, vary)) * (opts.power == null ? 1 : 1.12 - 0.2 * pw);
  const o = out(opts.at || opts.pos, (opts.vol ?? 1) * (opts.power == null ? 1 : 0.35 + 0.65 * pw), WET[name] ?? 0.5);
  fn(o, t, p);
  done(o, t + 2.5);
}
function dropIn(opts) { // grow, hatch, land: the whole Drop In moment (about 2.6 seconds)
  duck(0.25, 2.8);
  const t = ctx.currentTime + 0.01;
  const a = out(null, opts.vol ?? 1, 0.6); SFX.grow(a, t, 1); SFX.hatch(a, t + 1.0, 1); done(a, t + 3);
  const b = out(null, opts.vol ?? 1, 1.2); SFX.thud(b, t + 2.2, 1); done(b, t + 4.5);
}

// ---------------------------------------------------------------- loops
// Each loop is a small node graph that runs until stop(); set() changes level, pitch and place.
const LOOPS = {
  spray(o) { // paint spray: airy hiss with a little valve flutter
    const s = src('white'); const f = filt('bandpass', 5000, 0.6); const lfo = osc('sine', 9); const lg = gain(600);
    lfo.connect(lg); lg.connect(f.frequency); s.connect(f); f.connect(o);
    return { nodes: [s, lfo], pitch: (p) => f.frequency.setTargetAtTime(5000 * p, ctx.currentTime, 0.05) };
  },
  drill(o) {
    const a = osc('sawtooth', 95), b = osc('square', 190.5); const f = filt('lowpass', 1400, 4);
    const ga = gain(0.5), gb = gain(0.15); a.connect(ga); b.connect(gb); ga.connect(f); gb.connect(f); f.connect(o);
    const n = src('white'); const nf = filt('bandpass', 3000, 1.5); const ng = gain(0.12); n.connect(nf); nf.connect(ng); ng.connect(o);
    return { nodes: [a, b, n], pitch: (p) => { a.frequency.setTargetAtTime(95 * p, ctx.currentTime, 0.08); b.frequency.setTargetAtTime(190.5 * p, ctx.currentTime, 0.08); } };
  },
  jet(o) { // jump jets: roaring burner
    const n = src('brown'); const f = filt('lowpass', 700, 0.7); const n2 = src('white'); const f2 = filt('bandpass', 1800, 0.8); const g2 = gain(0.25);
    n.connect(f); f.connect(o); n2.connect(f2); f2.connect(g2); g2.connect(o);
    return { nodes: [n, n2], pitch: (p) => { f.frequency.setTargetAtTime(700 * p, ctx.currentTime, 0.1); f2.frequency.setTargetAtTime(1800 * p, ctx.currentTime, 0.1); } };
  },
  magnet(o) { // magnet winch: a pulsing electric hum
    const a = osc('sawtooth', 60); const f = filt('lowpass', 500, 6); const am = gain(0.5); const lfo = osc('sine', 6); const lg = gain(0.4);
    lfo.connect(lg); lg.connect(am.gain); a.connect(f); f.connect(am); am.connect(o);
    const h = osc('sine', 120); const hg = gain(0.2); h.connect(hg); hg.connect(o);
    return { nodes: [a, lfo, h], pitch: (p) => { lfo.frequency.setTargetAtTime(6 * p, ctx.currentTime, 0.1); f.frequency.setTargetAtTime(500 * p, ctx.currentTime, 0.1); } };
  },
  walk(o) { // the mech's drive motors humming while it walks
    const a = osc('sawtooth', 70), b = osc('sawtooth', 70.6); const f = filt('bandpass', 380, 2); const g = gain(0.35);
    a.connect(f); b.connect(f); f.connect(g); g.connect(o);
    return { nodes: [a, b], pitch: (p) => { a.frequency.setTargetAtTime(70 * p, ctx.currentTime, 0.15); b.frequency.setTargetAtTime(70.6 * p, ctx.currentTime, 0.15); } };
  },
  arm(o) { // one arm's actuators: a thin servo whine
    const a = osc('sawtooth', 160), b = osc('sawtooth', 241); const f = filt('bandpass', 900, 3); const g = gain(0.3);
    a.connect(f); b.connect(f); f.connect(g); g.connect(o);
    return { nodes: [a, b], pitch: (p) => { a.frequency.setTargetAtTime(160 * p, ctx.currentTime, 0.05); b.frequency.setTargetAtTime(241 * p, ctx.currentTime, 0.05); f.frequency.setTargetAtTime(900 * p, ctx.currentTime, 0.05); } };
  },
  turntable(o) { // a slow geared rumble while the robot spins
    const a = osc('triangle', 48); const f = filt('lowpass', 300, 1); const lfo = osc('square', 14); const lg = gain(0.15); const am = gain(0.35);
    lfo.connect(lg); lg.connect(am.gain); a.connect(f); f.connect(am); am.connect(o);
    return { nodes: [a, lfo], pitch: (p) => { a.frequency.setTargetAtTime(48 * p, ctx.currentTime, 0.1); lfo.frequency.setTargetAtTime(14 * p, ctx.currentTime, 0.1); } };
  },
};
function src(kind) { const s = ctx.createBufferSource(); s.buffer = bufs[kind]; s.loop = true; s.start(ctx.currentTime, Math.random()); return s; }
function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
function filt(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }

const NOLOOP = { set() {}, stop() {}, playing: false };
function loop(name, opts = {}) {
  if (!ctx || !LOOPS[name]) return NOLOOP;
  const o = out(opts.at || [0, 0, 0], 1, 0.3); // always panned, so `at` can move it later
  if (!opts.at) { o.disconnect(); o.connect(sfxBus); o._pan = null; }
  o.gain.value = 0.0001;
  const g = LOOPS[name](o);
  const h = {
    playing: true,
    set({ vol, pitch, at } = {}) {
      if (!h.playing) return;
      if (vol != null) o.gain.setTargetAtTime(Math.max(0.0001, vol), ctx.currentTime, 0.05);
      if (pitch != null) g.pitch(pitch);
      if (at && o._pan) setPos(o._pan, v3(at));
    },
    stop() {
      if (!h.playing) return; h.playing = false;
      const t = ctx.currentTime; o.gain.setTargetAtTime(0.0001, t, 0.06);
      setTimeout(() => { g.nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); try { o.disconnect(); } catch (e) {} }, 400);
    },
  };
  h.set({ vol: opts.vol ?? 0.6, pitch: opts.pitch ?? 1 });
  return h;
}

// ---------------------------------------------------------------- music
// Two original tracks, scheduled a little ahead on a timer.
//  garage: 92 BPM, laid back. Warm electric-piano chords, round bass, soft kick and rim, and the odd
//          wrench-clink on the off-beat. Dm9 Bbmaj7 Gm9 A7sus.
//  yard:   118 BPM synthwave/industrial. Saw bass in octaves, pads, kick, gated snare, hats,
//          an anvil hit on the two and four. Intensity opens filters and adds drum layers.
// Notes stay in the low and middle register (Matthew prefers no high-pitched music).
const TRACKS = {
  garage: { bpm: 92, chords: [[-7, [5, 8, 12, 15]], [-11, [-2, 2, 5, 9]], [-2, [1, 5, 8, 12]], [0, [2, 7, 12, 14]]], swing: 0.12 },
  yard: { bpm: 118, chords: [[-7, [-7, -4, 0]], [-11, [-11, -7, -4]], [-14, [-14, -10, -7]], [-12, [-12, -8, -5]]], swing: 0 },
};
// yard lead motif per bar: [16th, semitone from A2, length]; mid register, enters at intensity > 0.45
const YARD_LEAD = [
  [[0, 17, 3], [3, 15, 3], [6, 12, 4], [12, 10, 2], [14, 12, 2]],
  [[0, 13, 3], [3, 12, 3], [6, 8, 6], [12, 5, 4]],
  [[0, 10, 3], [3, 12, 3], [6, 13, 4], [10, 15, 2], [12, 13, 4]],
  [[0, 12, 6], [6, 15, 4], [10, 17, 6]],
];
let timer = null, track = null, want = null, nextT = 0, step = 0, inten = 0, intenT = 0, fadeG = null;
let mOut = null, delay = null, padF = null, bassF = null;

function setupMusic() {
  mOut = ctx.createGain(); mOut.gain.value = 0; mOut.connect(musicBus);
  delay = ctx.createDelay(1); const fb = gain(0.32), dl = filt('lowpass', 2200, 0.5), dw = gain(0.3);
  delay.connect(dl); dl.connect(fb); fb.connect(delay); dl.connect(dw); dw.connect(mOut);
  const mv = gain(0.35); mOut.connect(mv); mv.connect(verbIn);
  padF = filt('lowpass', 900, 0.8); padF.connect(mOut);
  bassF = filt('lowpass', 300, 4); bassF.connect(mOut);
}
function music(name) {
  if (!ctx) { want = name; return; }
  want = name || null;
  if (want === track) { mOut.gain.setTargetAtTime(want ? 1 : 0, ctx.currentTime, 0.4); return; }
  // fade out what is playing, then start the new track on a fresh bar
  mOut.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  const next = want;
  setTimeout(() => {
    if (want !== next) return;
    track = next; step = 0; nextT = ctx.currentTime + 0.1;
    if (track) { delay.delayTime.value = (60 / TRACKS[track].bpm) * 0.75; mOut.gain.setTargetAtTime(1, ctx.currentTime, 0.5); }
  }, 900);
}
function tick() {
  if (!ctx || ctx.state !== 'running') return;
  update();
  inten += (intenT - inten) * 0.05;
  if (!track) return;
  const T = TRACKS[track], s16 = 60 / T.bpm / 4;
  if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05; // tab was asleep
  while (nextT < ctx.currentTime + 0.2) {
    const swing = step % 2 ? T.swing * s16 : 0;
    (track === 'garage' ? garageStep : yardStep)(nextT + swing, step, s16);
    nextT += s16; step++;
  }
  padF.frequency.setTargetAtTime(track === 'yard' ? 500 + inten * 2200 : 1100, ctx.currentTime, 0.3);
  bassF.frequency.setTargetAtTime(track === 'yard' ? 260 + inten * 900 : 420, ctx.currentTime, 0.3);
}
function chordAt(st) { const T = TRACKS[track]; return T.chords[Math.floor(st / 16) % T.chords.length]; }

function garageStep(t, st, s16) {
  const s = st % 16, [root, tones] = chordAt(st);
  if (s === 0 || s === 10) ePiano(t, tones, s === 0 ? 0.11 : 0.07, s16 * (s === 0 ? 9 : 5));
  if (s === 0 || s === 6 || s === 8 || s === 11) bassNote(t, root + (s === 6 ? 12 : 0) - 12, s16 * (s === 0 ? 5 : 2), 0.32, 'triangle');
  if (s === 0 || s === 7 || s === 10) kick(t, 0.5);
  if (s === 4 || s === 12) rim(t, 0.22);
  if (s % 2 === 0) hat(t, s % 4 === 2 ? 0.05 : 0.025, 0.03);
  if (s === 14 && Math.random() < 0.35) clink(t, 0.08);
}
function yardStep(t, st, s16) {
  const s = st % 16, [root, tones] = chordAt(st), I = inten, bar = Math.floor(st / 16) % 4;
  if (s === 0) pad(t, tones, 0.06 + I * 0.03, s16 * 16);
  // driving octave bass: eighths when calm, sixteenths when it heats up
  if (I > 0.35 || s % 2 === 0) bassNote(t, root - 12 + (s % 4 === 2 ? 12 : 0), s16 * 0.9, 0.22 + I * 0.08, 'sawtooth');
  if (s % 4 === 0) kick(t, 0.7);
  if (I > 0.6 && (s === 14 || s === 15)) kick(t, 0.35);
  if (s === 4 || s === 12) { snare(t, 0.25 + I * 0.2); if (I > 0.25) anvil(t, 0.06 + I * 0.05); }
  if (I > 0.15) hat(t, s % 4 === 2 ? 0.07 : 0.035, s % 4 === 2 ? 0.06 : 0.03);
  if (I > 0.45) for (const [ps, semi, len] of YARD_LEAD[bar]) if (ps === s) lead(t, semi, len * s16, 0.07 + I * 0.04);
  if (I > 0.8 && s === 0 && bar === 0) crash(t, 0.12);
}

// instruments
function ePiano(t, tones, vol, len) {
  for (const n of tones) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n + 12);
    const m = ctx.createOscillator(); m.frequency.value = hz(n + 12) * 2; const mg = gain(hz(n + 12) * 0.6);
    m.connect(mg); mg.connect(o.frequency); mg.gain.setValueAtTime(hz(n + 12) * 0.9, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.6);
    const g = ctx.createGain(); env(g, t, 0.005, vol, len);
    o.connect(g); g.connect(padF); const d = gain(0.25); g.connect(d); d.connect(delay);
    o.start(t); m.start(t); o.stop(t + len + 0.1); m.stop(t + len + 0.1);
  }
}
function pad(t, tones, vol, len) {
  for (const n of tones) for (const det of [-8, 8]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n + 12); o.detune.value = det;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.4); g.gain.setValueAtTime(vol, t + len - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(padF); o.start(t); o.stop(t + len + 0.05);
  }
}
function bassNote(t, semi, len, vol, type) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(semi);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(bassF); o.start(t); o.stop(t + len + 0.05);
}
function lead(t, semi, len, vol) {
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(semi);
  const f = filt('lowpass', 1300, 2); const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f); f.connect(g); g.connect(mOut); const d = gain(0.5); g.connect(d); d.connect(delay);
  o.start(t); o.stop(t + len + 0.05);
}
function kick(t, vol) { const g = gain(1); g.connect(mOut); tone(g, t, { f: 150, f2: 42, glide: 0.12, a: 0.002, dec: 0.32, vol }); }
function snare(t, vol) {
  const g = gain(1); g.connect(mOut); const w = gain(0.8); g.connect(w); w.connect(verbIn);
  noise(g, t, { type: 'bandpass', f: 1800, q: 0.7, dec: 0.16, vol }); tone(g, t, { type: 'triangle', f: 190, f2: 160, dec: 0.08, vol: vol * 0.6 });
}
function rim(t, vol) { const g = gain(1); g.connect(mOut); tone(g, t, { type: 'triangle', f: 820, dec: 0.03, vol }); noise(g, t, { type: 'bandpass', f: 2500, q: 3, dec: 0.02, vol: vol * 0.6 }); }
function hat(t, vol, dec) { const g = gain(1); g.connect(mOut); noise(g, t, { type: 'highpass', f: 7000, dec, vol }); }
function crash(t, vol) { const g = gain(1); g.connect(mOut); noise(g, t, { type: 'highpass', f: 4000, a: 0.005, dec: 1.4, vol }); }
function clink(t, vol) { const g = gain(1); g.connect(mOut); metal(g, t, 1250, vol, 0.25, [1, 2.76]); }
function anvil(t, vol) { const g = gain(1); g.connect(mOut); metal(g, t, 400, vol, 0.35, [1, 2.76, 5.4]); }

// arm servos: call every frame per arm with hand speed (m/s); the whir follows how fast the arm moves
const arms = {};
function servo(side, speed = 0) {
  if (!ctx) return;
  const k = side === 'left' ? 'left' : 'right', v = Math.max(0, Math.min(1, speed / 3));
  if (!arms[k]) arms[k] = loop('arm', { vol: 0.0001 });
  arms[k].set({ vol: 0.0001 + v * 0.35, pitch: 0.7 + v * 0.9 });
}

function intensity(x) { intenT = Math.max(0, Math.min(1, +x || 0)); }

function stinger(name, power) {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02, o = gain(1); o.connect(musicBus); const w = gain(0.5); o.connect(w); w.connect(verbIn);
  const chord = (tones, at, len, vol) => tones.forEach((n) => {
    for (const det of [-6, 6]) { const s = ctx.createOscillator(); s.type = 'sawtooth'; s.frequency.value = hz(n); s.detune.value = det; const f = filt('lowpass', 1800, 1); const g = ctx.createGain(); env(g, at, 0.02, vol, len); s.connect(f); f.connect(g); g.connect(o); s.start(at); s.stop(at + len + 0.1); }
  });
  if (name === 'star') { [12, 19, 24].forEach((n, i) => tone(o, t + i * 0.09, { type: 'triangle', f: hz(n), dec: 0.35, vol: 0.2 })); metal(o, t + 0.18, hz(36), 0.06, 0.6, [1, 2.76]); }
  else if (name === 'unlock') { SFX.snap(o, t, 1); chord([5, 9, 12, 17], t + 0.15, 0.9, 0.06); }
  else if (name === 'go') { tone(o, t, { type: 'square', f: hz(12), dec: 0.15, vol: 0.12 }); tone(o, t + 0.45, { type: 'square', f: hz(12), dec: 0.15, vol: 0.12 }); tone(o, t + 0.9, { type: 'square', f: hz(19), dec: 0.5, vol: 0.14 }); }
  else if (name === 'win') { if (power != null && power < 0.34) { stinger('star'); return; } duck(0.2, 2.2); chord([0, 7, 12, 16], t, 0.35, 0.06); chord([2, 9, 14, 17], t + 0.38, 0.35, 0.06); chord([4, 11, 16, 19], t + 0.76, 1.6, 0.07); kick(t, 0.6); kick(t + 0.38, 0.6); crash(t + 0.76, 0.18); }
  done(o, t + 3);
}

function duck(amount = 0.4, secs = 0.8) {
  if (!ctx) return;
  const t = ctx.currentTime;
  duckG.gain.cancelScheduledValues(t);
  duckG.gain.setTargetAtTime(amount, t, 0.04);
  duckG.gain.setTargetAtTime(1, t + secs, 0.35);
}

// ---------------------------------------------------------------- levels and listener
function setLevels(l = {}) {
  for (const k of ['master', 'sfx', 'music']) if (l[k] != null) levels[k] = Math.max(0, Math.min(1, +l[k]));
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(levels.master, t, 0.05);
  sfxBus.gain.setTargetAtTime(levels.sfx, t, 0.05);
  musicBus.gain.setTargetAtTime(levels.music, t, 0.05);
}
const _m = new Float32Array(16);
function update() {
  if (!ctx || !camera) return;
  camera.updateMatrixWorld?.();
  const e = camera.matrixWorld.elements, L = ctx.listener, t = ctx.currentTime;
  // position, forward (-z) and up (+y) of the camera in the world
  const px = e[12], py = e[13], pz = e[14], fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
  if (L.positionX) {
    L.positionX.setValueAtTime(px, t); L.positionY.setValueAtTime(py, t); L.positionZ.setValueAtTime(pz, t);
    L.forwardX.setValueAtTime(fx, t); L.forwardY.setValueAtTime(fy, t); L.forwardZ.setValueAtTime(fz, t);
    L.upX.setValueAtTime(ux, t); L.upY.setValueAtTime(uy, t); L.upZ.setValueAtTime(uz, t);
  } else { L.setPosition(px, py, pz); L.setOrientation(fx, fy, fz, ux, uy, uz); }
}

// hear every sound in turn (console: MechAudio.demo())
function demo(gap = 1.1) {
  const names = [...Object.keys(SFX), 'dropin'];
  names.forEach((n, i) => setTimeout(() => { console.log('[MechAudio]', n); play(n, { at: [Math.sin(i) * 3, 1.2, -3] }); }, i * gap * 1000));
  return names;
}

export const MechAudio = {
  init, play, loop, servo, music, intensity, stinger, duck, setLevels, update, demo,
  getLevels: () => ({ ...levels }),
  get ctx() { return ctx; },
  get track() { return track; },
  names: { alias: Object.keys(ALIAS), sfx: [...Object.keys(SFX), 'dropin'], loops: Object.keys(LOOPS), music: Object.keys(TRACKS), stingers: ['star', 'win', 'unlock', 'go'] },
};

if (typeof window !== 'undefined') window.__mechAudio = MechAudio;
