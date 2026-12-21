// Sound effects, all made with Web Audio (no files): hits, collapses, each monster's roar and breath.
// The soundtrack is music.js.
import { Music } from './music.js';
import { rnd } from './util.js';

// main.js connects these once: the current monster (its roar and breath), and what to do when audio first starts
let monster = () => null, onReady = () => {};
export function connectSound(o) { ({ monster, onReady } = o); }

export let actx = null, master = null, noiseBuf = null, distCurve = null;
export function initAudio() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = actx.createDynamicsCompressor();
    master = actx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(actx.destination);
    Music.init(actx, comp); // adaptive soundtrack, its own bus
    onReady(actx, master);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    distCurve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; distCurve[i] = Math.tanh(x * 3.5); }
  } catch (e) { actx = null; }
}
function noiseSrc(loop = false) { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
export function noiseHit(dur, type, f0, f1, gain, q = 1, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const src = noiseSrc(); src.playbackRate.value = rnd(0.8, 1.2);
  const f = actx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, rnd(0, 1)); src.stop(t + dur + 0.05);
}
export function tone(type, f0, f1, dur, gain, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function env(g, t, a, hold, rel, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.001, t + a + hold + rel); return t + a + hold + rel + 0.1; }
let lastCrash = 0, lastCollapse = 0;
// glass shards: little bright pings scattered over a moment, falling in pitch as they land
function tinkle(n, spread, gain = 0.05, delay = 0) {
  if (!actx) return;
  for (let i = 0; i < n; i++) { const f = rnd(2600, 5200), d = delay + Math.pow(Math.random(), 0.7) * spread; tone('sine', f, f * rnd(0.85, 0.97), rnd(0.06, 0.16), gain * rnd(0.5, 1), d); }
  if (n > 3) noiseHit(Math.min(0.6, spread), 'highpass', 6000, 3500, gain * 1.6, 0.7, delay);
}

// Each monster has its own roar.
const ROARS = {
  growl() { // GRONK: deep, rough reptile growl
    const t = actx.currentTime, base = 95;
    const g = actx.createGain(); const end = env(g, t, 0.12, 0.8, 0.7, 0.5);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1500, t + 0.3); lp.frequency.linearRampToValueAtTime(450, end);
    const ws = actx.createWaveShaper(); ws.curve = distCurve;
    lp.connect(ws); ws.connect(g); g.connect(master);
    for (const det of [0, 7, -5]) {
      const o = actx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 1.1 + det, t); o.frequency.linearRampToValueAtTime(base * 1.4 + det, t + 0.25); o.frequency.exponentialRampToValueAtTime(base * 0.6, end);
      const lfo = actx.createOscillator(); lfo.frequency.value = 11 + det; const lg = actx.createGain(); lg.gain.value = base * 0.08;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end);
      o.connect(lp); o.start(t); o.stop(end);
    }
    noiseHit(1.4, 'bandpass', 900, 400, 0.3);
  },
  screech() { // ZAZZRA: alien screech with a warbling ring-mod shimmer
    const t = actx.currentTime;
    const g = actx.createGain(); const end = env(g, t, 0.05, 0.7, 0.6, 0.32);
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(1200, t); bp.frequency.linearRampToValueAtTime(2600, t + 0.4); bp.frequency.linearRampToValueAtTime(900, end);
    const ring = actx.createGain(); ring.gain.value = 0;
    const carrier = actx.createOscillator(); carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(420, t); carrier.frequency.linearRampToValueAtTime(980, t + 0.3); carrier.frequency.exponentialRampToValueAtTime(260, end);
    const vib = actx.createOscillator(); vib.frequency.value = 23; const vg = actx.createGain(); vg.gain.value = 60; vib.connect(vg); vg.connect(carrier.frequency);
    const mod = actx.createOscillator(); mod.type = 'sine'; mod.frequency.setValueAtTime(330, t); mod.frequency.linearRampToValueAtTime(140, end);
    mod.connect(ring.gain); carrier.connect(ring); ring.connect(bp); bp.connect(g); g.connect(master);
    const dry = actx.createGain(); dry.gain.value = 0.35; carrier.connect(dry); dry.connect(bp);
    for (const o of [carrier, vib, mod]) { o.start(t); o.stop(end); }
    tone('square', 1800, 300, 0.5, 0.06, 0.9);
  },
  howl() { // BLIZZORAK: icy wolf-like howl over a gust of wind
    const t = actx.currentTime;
    const g = actx.createGain(); const end = env(g, t, 0.25, 0.9, 0.8, 0.3);
    const o = actx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.5); o.frequency.setValueAtTime(520, t + 1.0); o.frequency.exponentialRampToValueAtTime(260, end);
    const o2 = actx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(120, t); o2.frequency.exponentialRampToValueAtTime(262, t + 0.5); o2.frequency.exponentialRampToValueAtTime(130, end);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
    const vib = actx.createOscillator(); vib.frequency.value = 5.5; const vg = actx.createGain(); vg.gain.value = 14; vib.connect(vg); vg.connect(o.frequency);
    o.connect(g); o2.connect(lp); lp.connect(g); g.connect(master);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(end); }
    noiseHit(2.0, 'highpass', 900, 4000, 0.25, 0.7);
    [2093, 2637, 3136, 2349].forEach((f, i) => tone('sine', f, f, 0.5, 0.05, 0.4 + i * 0.18));
  },
};
export const sfx = {
  crash(power = 1, glassy = false) {
    if (!actx || actx.currentTime - lastCrash < 0.05) return; lastCrash = actx.currentTime;
    noiseHit(0.3 + power * 0.15, 'lowpass', 2400, 300, 0.4 * Math.min(power, 2));
    tone('sine', 120, 40, 0.25, 0.45 * Math.min(power, 1.5));
    noiseHit(0.14 + power * 0.05, 'bandpass', 1300, 500, 0.12 * Math.min(power, 2), 2.5); // concrete crunch
    if (glassy || Math.random() < 0.5) tinkle(glassy ? 3 + Math.round(power * 2) : 2, 0.35, glassy ? 0.05 : 0.03);
  },
  // A building section coming down: the bigger it is, the more layers. size = blocks that fell.
  collapse(size) {
    if (!actx || actx.currentTime - lastCollapse < 0.15) return; lastCollapse = actx.currentTime;
    const k = Math.min(1, size / 160);
    Music.duck(0.6, 1.2 + k);
    tone('sine', 75, 26, 0.8 + k * 0.8, 0.5 + k * 0.4);                 // deep thud
    noiseHit(1.2 + k * 1.4, 'lowpass', 520, 45, 0.55 + k * 0.25);        // rolling rumble
    const crunches = 3 + Math.round(k * 6);                             // concrete crunching apart
    for (let i = 0; i < crunches; i++) noiseHit(rnd(0.12, 0.3), 'bandpass', rnd(900, 1700), rnd(250, 500), rnd(0.18, 0.3) * (1 - i / crunches * 0.5), 2, i * rnd(0.06, 0.14));
    tinkle(5 + Math.round(k * 14), 0.5 + k * 1.1, 0.05, 0.15);          // glass raining down
  },
  creak() { // a steel tower groaning as it starts to go
    if (!actx) return;
    const t = actx.currentTime, end = t + 0.9;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7; bp.frequency.setValueAtTime(380, t); bp.frequency.linearRampToValueAtTime(240, end);
    const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, end);
    bp.connect(g); g.connect(master);
    for (const [f0, f1] of [[118, 72], [173, 101]]) {
      const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const lfo = actx.createOscillator(); lfo.frequency.value = rnd(13, 19); const lg = actx.createGain(); lg.gain.value = f0 * 0.06;
      lfo.connect(lg); lg.connect(o.frequency); o.connect(bp); for (const x of [o, lfo]) { x.start(t); x.stop(end + 0.05); }
    }
    noiseHit(0.5, 'bandpass', 700, 300, 0.12, 3, 0.25); // grinding
  },
  rumble() { Music.duck(0.6, 1.2); noiseHit(1.6, 'lowpass', 600, 60, 0.7); tone('sine', 60, 30, 1.2, 0.6); },
  shatter() { if (!actx) return; noiseHit(0.3, 'highpass', 5000, 2500, 0.25); [2500, 3200, 4100].forEach((f, i) => tone('sine', f * rnd(0.9, 1.1), f, 0.25, 0.05, i * 0.04)); },
  boom() { Music.duck(0.5, 1.0); noiseHit(1.3, 'lowpass', 900, 60, 0.9); tone('sine', 70, 28, 1.0, 0.9); },
  step() { tone('sine', 70, 35, 0.18, 0.5); noiseHit(0.12, 'lowpass', 400, 100, 0.2); },
  pop() { tone('sine', 500, 1300, 0.12, 0.3); },
  blorp() { tone('sine', 180, 60, 0.25, 0.4); noiseHit(0.2, 'lowpass', 800, 200, 0.2); },
  splat() { noiseHit(0.25, 'bandpass', 1400, 400, 0.6, 2); tone('sine', 300, 90, 0.25, 0.3); },
  power() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.16, 0.25, i * 0.07)); },
  fanfare() { [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone('square', f, f, i === 5 ? 0.6 : 0.14, 0.12, [0, 0.12, 0.24, 0.36, 0.56, 0.72][i])); },
  heli() { tone('sawtooth', 300, 60, 0.6, 0.15); noiseHit(0.4, 'bandpass', 2000, 300, 0.3, 3); },
  goal() { [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.22, 0.28, i * 0.09)); tone('sine', 2093, 2093, 0.5, 0.12, 0.36); },
  star(n) { const f = [880, 1109, 1319][n - 1] || 1319; tone('triangle', f, f, 0.35, 0.35); tone('sine', f * 2, f * 2, 0.5, 0.15, 0.05); tone('sine', f * 1.5, f * 1.5, 0.4, 0.1, 0.12); },
  zap() { noiseHit(0.15, 'highpass', 4000, 1500, 0.25); tone('square', 1200, 200, 0.12, 0.08); },
  roar() { if (actx) { Music.duck(0.4, 1.4); ROARS[monster().roar](); } },
};
// continuous breath sound, different per monster
let breathSound = null;
export function breathSoundOn(on) {
  if (!actx) return;
  if (on && !breathSound) {
    const g = actx.createGain(); g.gain.value = 0; g.connect(master);
    const nodes = [];
    const add = (n) => { nodes.push(n); n.start(); return n; };
    const kind = monster().breath;
    if (kind === 'fire') {
      const s = add(noiseSrc(true)); const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; s.connect(f); f.connect(g);
    } else if (kind === 'ice') {
      const s = add(noiseSrc(true)); const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; s.connect(f); f.connect(g);
      const o = add(actx.createOscillator()); o.frequency.value = 1760; const og = actx.createGain(); og.gain.value = 0.12; o.connect(og); og.connect(g);
    } else { // laser
      const o = add(actx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = 210;
      const o2 = add(actx.createOscillator()); o2.type = 'square'; o2.frequency.value = 316;
      const lfo = add(actx.createOscillator()); lfo.frequency.value = 28; const lg = actx.createGain(); lg.gain.value = 40; lfo.connect(lg); lg.connect(o.frequency);
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; o.connect(f); o2.connect(f);
      const fg = actx.createGain(); fg.gain.value = 0.35; f.connect(fg); fg.connect(g);
    }
    g.gain.setTargetAtTime(kind === 'laser' ? 0.25 : 0.35, actx.currentTime, 0.04);
    breathSound = { g, nodes };
  } else if (!on && breathSound) {
    const b = breathSound; breathSound = null;
    b.g.gain.setTargetAtTime(0, actx.currentTime, 0.05);
    setTimeout(() => { for (const n of b.nodes) try { n.stop(); } catch (e) {} b.g.disconnect(); }, 400);
  }
}
