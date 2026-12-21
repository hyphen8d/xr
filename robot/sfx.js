// Runaway Robot sounds, all made with WebAudio (no files): a metal clank on each arm pump,
// a ding for every bolt, drone horns and buzz, and a happy jingle at the Escape Gate. Starts on the first button press.
import { tune, onChange } from './tune.js';
const SOUND = tune('sound', { on: true, volume: 0.6 }, { on: [0, 1, 1, 'Sound Effects'], volume: [0, 1, 0.05, 'Effects Volume'] });

export function createSfx() {
  let ctx = null, out = null;
  onChange(() => { if (out) out.gain.value = SOUND.on ? SOUND.volume : 0; });
  function start() {
    if (ctx) { ctx.resume?.(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = SOUND.on ? SOUND.volume : 0; out.connect(ctx.destination); } catch (e) { ctx = null; }
  }
  function tone(freq, t0, dur, type = 'sine', vol = 0.3, slide = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  let noiseBuf = null, buzz = null;
  function noise(t0, dur, freq, vol) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out); s.start(t0); s.stop(t0 + dur + 0.02);
  }
  return {
    start,
    // one robot footstep: a low thump and a little metal clink, brighter when running faster
    step(speed = 1) { if (!ctx) return; const t = ctx.currentTime; tone(95, t, 0.09, 'sine', 0.35, 0.6); noise(t, 0.06, 1800 + speed * 300, 0.12); tone(620 + Math.random() * 80, t + 0.01, 0.07, 'triangle', 0.05); },
    bolt(k = 0) { if (!ctx) return; const t = ctx.currentTime, f = 1046 * Math.pow(2, [0, 4, 7, 12, 16][k % 5] / 12); /* climbs a chord along each row */ tone(f, t, 0.12, 'square', 0.06); tone(f * 1.5, t + 0.06, 0.22, 'sine', 0.12); },
    // a whole row of bolts: a quick rising arpeggio and a sparkly cash-register ding
    row() { if (!ctx) return; const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.06, 0.25, 'square', 0.07)); tone(2093, t + 0.26, 0.6, 'sine', 0.16); tone(2637, t + 0.32, 0.5, 'sine', 0.1); noise(t + 0.26, 0.25, 6000, 0.08); },
    escape() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.35, 'triangle', 0.16)); tone(1568, t + 0.5, 0.8, 'sine', 0.12); },
    go() { if (!ctx) return; const t = ctx.currentTime; tone(440, t, 0.15, 'square', 0.06); tone(660, t + 0.16, 0.15, 'square', 0.06); tone(880, t + 0.32, 0.3, 'square', 0.07); },
    // Crusher Drones: a goofy two-tone horn when one takes off, a slide-whistle BOING when it catches you,
    // and a propeller buzz that gets louder the closer the nearest drone is (0 = far away, 1 = right here)
    honk() { if (!ctx) return; const t = ctx.currentTime; tone(330, t, 0.16, 'sawtooth', 0.08); tone(262, t + 0.18, 0.24, 'sawtooth', 0.08); },
    boing() { if (!ctx) return; const t = ctx.currentTime; tone(900, t, 0.5, 'triangle', 0.2, 0.25); tone(180, t + 0.05, 0.25, 'sine', 0.3, 2.2); noise(t, 0.12, 900, 0.15); },
    hum(level) {
      if (!ctx) return;
      if (!buzz) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(); buzz = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = 95; f.type = 'lowpass'; f.frequency.value = 700; buzz.gain.value = 0; o.connect(f).connect(buzz).connect(out); o.start(); buzz.osc = o; }
      buzz.gain.setTargetAtTime(level * 0.09, ctx.currentTime, 0.1); buzz.osc.frequency.setTargetAtTime(90 + level * 40, ctx.currentTime, 0.1);
    },
    // pipes: a hollow metal BONK when you run into one standing up, and a WHOOSH when you duck under
    bonk() { if (!ctx) return; const t = ctx.currentTime; tone(210, t, 0.35, 'triangle', 0.25, 0.7); tone(317, t, 0.3, 'sine', 0.12, 0.8); noise(t, 0.08, 2400, 0.2); },
    whoosh() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.28, 700, 0.18); noise(t + 0.05, 0.22, 1600, 0.12); tone(1318, t + 0.12, 0.18, 'sine', 0.08); },
    get ctx() { return ctx; },
  };
}
