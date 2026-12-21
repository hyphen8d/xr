// Runaway Robot chase music: an original, upbeat synthwave chase made live with Web Audio (no files).
// The faster you pump your arms, the faster and fuller it gets: tempo glides from 100 to 150 BPM (tunable),
// and kick, clap, hats, the bass filter, a lead tune and a sprint arpeggio come in as you speed up.
// Standing still it drops back to a soft pad and ticking hats. Notes stay low and middle (no shrill
// highs, like Kaiju Stomp); intensity comes from drums, bass drive, filters and tempo.
// Stings: 'start' (drum fill and crash on the first step), 'finish' (fanfare at the Escape Gate).
//
// API (every call is safe before the AudioContext exists):
//   const music = createMusic(() => sfx.ctx)
//   music.update(dt, { state: 'menu'|'run'|'done', started, speed })   every frame (speed in m/s)
//   music.sting('start' | 'finish')
//   music.duck(amount = 0.6, secs = 0.5)     dip under a big sound (BONK)
//   music.enabled (get/set), music.toggle(), music.volume (get/set, 0..1), music.bpm
//   music.tune = { on, volume, bpmLo, bpmHi }: live knobs, shared as window.__robot.tune.music
// Test flag: ?music=0 starts with it off. M key toggles it on a computer.
import { MAX } from './swing.js';

const LOOK = 0.15;                 // seconds of notes scheduled ahead
const hz = (s) => 220 * Math.pow(2, s / 12); // semitones from A3
// Dm  Bb  F  C : bold and bouncy, one chord per bar. tones are voiced low and warm.
const PROG = [
  { root: -7, tones: [-7, -4, 0] }, { root: -11, tones: [-7, -3, 1] },
  { root: -4, tones: [-4, 0, 3] }, { root: -9, tones: [-5, -2, 3] },
];
// done: D major lift for the victory loop
const WIN = [
  { root: -7, tones: [-7, -3, 0] }, { root: -2, tones: [-7, -2, 2] },
  { root: -11, tones: [-7, -3, 1] }, { root: -9, tones: [-5, -2, 3] },
];
// the lead tune, mid register: per bar [16th step, semitone, length in 16ths]
const MELODY = [
  [[0, 5, 2], [2, 8, 2], [4, 12, 3], [7, 10, 1], [8, 8, 2], [10, 5, 2], [12, 8, 4]],
  [[0, 10, 2], [2, 8, 2], [4, 5, 3], [7, 3, 1], [8, 5, 4], [12, 1, 4]],
  [[0, 3, 2], [2, 5, 2], [4, 8, 3], [7, 12, 1], [8, 10, 2], [10, 8, 2], [12, 5, 4]],
  [[0, 7, 3], [3, 5, 3], [6, 3, 2], [8, 7, 6], [14, 10, 2]],
];
const LAYERS = ['pad', 'bass', 'kick', 'clap', 'hats', 'lead', 'arp'];

export function createMusic(getCtx) {
  let ctx = null, bus = null, duckG = null, tone = null, delay = null, noise = null, timer = null;
  const L = {}, target = {};
  const Q = new URLSearchParams(location.search);
  // live knobs for the in-headset dev panel (window.__robot.tune.music), read every frame
  const tune = { on: Q.get('music') !== '0', volume: 0.4, bpmLo: 100, bpmHi: 150 };
  let bpm = tune.bpmLo, nextT = 0, step = 0, bar = 0, section = 'menu', energy = 0, fill = -1;

  function init() {
    const c = getCtx?.(); if (!c || ctx) return !!ctx;
    try {
      ctx = c;
      tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 9000; tone.Q.value = 0.4;
      duckG = ctx.createGain(); bus = ctx.createGain(); bus.gain.value = 0;
      tone.connect(duckG).connect(bus).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // a dotted-eighth echo for the lead and arp, darkening as it repeats
      delay = ctx.createDelay(2); delay.delayTime.value = 60 / bpm * 0.75;
      const fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
      fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 1800; wet.gain.value = 0.3;
      delay.connect(lp).connect(fb).connect(delay); lp.connect(wet).connect(tone);
      for (const k of LAYERS) { L[k] = ctx.createGain(); L[k].gain.value = 0; target[k] = 0; L[k].connect(tone); }
      for (const k of ['lead', 'arp']) { const s = ctx.createGain(); s.gain.value = 0.4; L[k].connect(s).connect(delay); }
      nextT = ctx.currentTime + 0.1;
      timer = setInterval(schedule, 25); // keeps time in the headset, where window frames stop
    } catch (e) { ctx = null; }
    return !!ctx;
  }
  function setLayer(k, v, tau = 0.5) { if (Math.abs(target[k] - v) < 0.01) return; target[k] = v; L[k].gain.setTargetAtTime(v, ctx.currentTime, tau); }
  const live = (k) => target[k] > 0.01 || L[k].gain.value > 0.01;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  // ---------------------------------------------------------------- instruments
  function osc(type, f, t, dur, vol, dest, { cut = 0, q = 1, a = 0.005, det = 0 } = {}) {
    if (vol <= 0) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cut) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = cut; f2.Q.value = q; o.connect(f2).connect(g); } else o.connect(g);
    g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function hit(t, dur, freq, vol, dest, type = 'highpass') {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = 0.9 + Math.random() * 0.2; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function kick(t, dest = L.kick, vol = 0.9) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.35);
  }
  function clap(t, dest = L.clap, vol = 0.5) { for (let i = 0; i < 3; i++) hit(t + i * 0.011, 0.16, 1400, vol * (i === 2 ? 1 : 0.6), dest, 'bandpass'); osc('triangle', 190, t, 0.08, vol * 0.4, dest); }
  function crash(t, vol = 0.25) { hit(t, 1.4, 5000, vol, tone); }

  // ---------------------------------------------------------------- the sequencer
  function schedule() {
    if (!ctx) return;
    if (ctx.currentTime > nextT + 1) nextT = ctx.currentTime + 0.05; // came back from a pause: don't play catch-up
    while (nextT < ctx.currentTime + LOOK) { play(step, nextT); const s16 = 60 / bpm / 4; nextT += s16; step = (step + 1) % 16; if (step === 0) bar = (bar + 1) % 4; }
  }
  function play(s, t) {
    if (section === 'menu' && !live('pad')) return;
    const ch = (section === 'done' ? WIN : PROG)[bar], b16 = 60 / bpm / 4, e = energy;
    if (s === 0 && live('pad')) for (const n of ch.tones) for (const det of [-9, 9]) osc('sawtooth', hz(n), t, b16 * 16, 0.05, L.pad, { cut: 650 + e * 900, a: 0.2, det });
    // driving octave bass on 8ths, the filter opening up as you speed up
    if (s % 2 === 0 && live('bass')) {
      const up = s % 4 === 2, f = hz(ch.root - 12 + (up ? 12 : 0));
      osc('sawtooth', f, t, b16 * 1.8, up ? 0.22 : 0.3, L.bass, { cut: 280 + e * 1100, q: 4 });
      osc('sine', hz(ch.root - 24), t, b16 * 1.8, up ? 0 : 0.25, L.bass);
    }
    if (fill >= 0) { // the start sting's drum fill, then a crash on the next downbeat
      if (s === 0 && fill > 0) { crash(t); kick(t, tone); fill = -1; }
      else if (s >= 8) { (s % 2 ? clap : kick)(t, tone, 0.35 + (s - 8) * 0.06); if (s === 15) fill = 1; }
    }
    if (s % 4 === 0 && live('kick')) kick(t);
    if ((s === 4 || s === 12) && live('clap')) clap(t);
    if (live('hats')) { const open = s % 4 === 2; if (open || e > 0.45) hit(t, open ? 0.09 : 0.03, 7000, open ? 0.12 : 0.06, L.hats); }
    if (live('lead')) for (const [st, n, len] of MELODY[bar]) if (st === s) {
      osc('square', hz(n), t, b16 * len * 0.95, 0.09, L.lead, { cut: 1600 + e * 800, a: 0.01 });
      osc('sawtooth', hz(n), t, b16 * len * 0.95, 0.06, L.lead, { cut: 1400, det: 7 });
    }
    if (live('arp')) { const n = ch.tones[s % 3] + (s % 6 < 3 ? 12 : 0); osc('square', hz(n), t, b16 * 0.8, 0.06, L.arp, { cut: 1300, q: 6 }); }
  }

  // ---------------------------------------------------------------- per frame
  function update(dt, { state = 'menu', started = false, speed = 0 } = {}) {
    if (!ctx && !(state !== 'menu' && init())) return;
    const goal = state === 'run' ? (started ? clamp01(speed / MAX) : 0) : 0;
    energy += (goal - energy) * (1 - Math.exp(-dt / (goal > energy ? 0.6 : 1.8))); // rise fast, settle slowly
    const sec = state === 'menu' ? 'menu' : state === 'done' ? 'done' : 'run';
    if (sec !== section) { section = sec; if (sec === 'run') { bar = 0; } }
    const bpmGoal = section === 'done' ? 108 : tune.bpmLo + (tune.bpmHi - tune.bpmLo) * energy;
    bpm += (bpmGoal - bpm) * (1 - Math.exp(-dt / 1.2));
    delay.delayTime.setTargetAtTime(60 / bpm * 0.75, ctx.currentTime, 0.3);
    bus.gain.setTargetAtTime(tune.on && section !== 'menu' ? tune.volume : 0, ctx.currentTime, section === 'menu' ? 0.6 : 0.2);
    if (section === 'run') {
      const go = started ? 1 : 0;
      setLayer('pad', 0.9 - energy * 0.3); setLayer('bass', go * (0.5 + energy * 0.5)); setLayer('hats', 0.5 + energy * 0.5);
      setLayer('kick', go * clamp01(energy * 6) * 0.9, 0.3); setLayer('clap', clamp01((energy - 0.25) * 4) * 0.8, 0.3);
      setLayer('lead', clamp01((energy - 0.45) * 3) * 0.8, 0.6); setLayer('arp', clamp01((energy - 0.78) * 5) * 0.7, 0.4);
    } else if (section === 'done') {
      setLayer('pad', 0.9, 0.3); setLayer('bass', 0.6, 0.3); setLayer('kick', 0.6, 0.3); setLayer('clap', 0.5, 0.3);
      setLayer('hats', 0.5, 0.3); setLayer('lead', 0.6, 0.3); setLayer('arp', 0, 0.3);
    } else for (const k of LAYERS) setLayer(k, 0, 0.6);
    schedule();
  }

  return {
    update,
    sting(name) {
      if (!ctx || !tune.on) return;
      const t = ctx.currentTime + 0.02;
      if (name === 'start') { fill = 0; bar = 3; crash(t, 0.15); }
      if (name === 'finish') { // big D major stab, a climbing tag, then the victory groove
        const b = 60 / Math.max(bpm, 120) / 2;
        [[-7, -3, 0, 5], [-5, -2, 3, 7], [-3, 0, 5, 9]].forEach((c, i) => c.forEach(n => osc('sawtooth', hz(n), t + i * b, i === 2 ? 1.6 : b * 0.9, 0.07, tone, { cut: 2200, det: i * 3 })));
        kick(t, tone); kick(t + b, tone); kick(t + 2 * b, tone); crash(t + 2 * b, 0.3);
        osc('sine', hz(-31), t + 2 * b, 1.5, 0.4, tone);
        bar = 0; step = 0; nextT = t + 3 * b + 0.6;
      }
    },
    duck(amount = 0.6, secs = 0.5) { if (!ctx) return; const t = ctx.currentTime; duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(1 - amount, t, 0.02); duckG.gain.setTargetAtTime(1, t + secs, 0.25); },
    tune,
    toggle() { tune.on = !tune.on; return tune.on; },
    get enabled() { return tune.on; }, set enabled(v) { tune.on = !!v; },
    get volume() { return tune.volume; }, set volume(v) { tune.volume = clamp01(+v); },
    get bpm() { return bpm; }, get energy() { return energy; }, get ready() { return !!ctx; },
    stop() { clearInterval(timer); },
  };
}
