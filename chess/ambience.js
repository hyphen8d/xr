// Chess Quest: the hall's background sound, all made in the browser. The fire crackles from the fireplace and the
// clock ticks from the grandfather clock (3D sound), rain is all round, and the music is a slow music box that
// makes itself up as it goes. sfx.js owns the audio context and the sounds of the game itself.
import * as THREE from 'three';

const LOUD = { fire: 3, clocks: 2.5, music: 0.75, rain: 0.5 };          // at full volume (4)
const CHORDS = { // [bass, three soft notes] as semitones from D3, one a bar
  bright: [[0, 7, 14, 16], [-3, 7, 12, 16], [-7, 9, 12, 16], [-5, 7, 9, 16], [4, 11, 14, 19], [-3, 9, 12, 16], [2, 9, 12, 17], [-5, 5, 9, 14]],
  low: [[-3, 4, 12, 16], [-7, 4, 9, 16], [2, 9, 12, 17], [-5, 5, 9, 14], [-3, 7, 12, 16], [-7, 5, 12, 16], [0, 7, 14, 16], [-5, 4, 9, 14]],
};
const SCALE = [0, 2, 4, 7, 9]; // the tune only uses these five notes, so nothing ever clashes
const MOOD = { sunset: { beat: 0.95, key: 0, chords: 'bright', busy: 0.62 }, night: { beat: 1.1, key: -2, chords: 'bright', busy: 0.42 }, rain: { beat: 1.02, key: 0, chords: 'low', busy: 0.5 } };
const RHYTHM = [[0, 1, 2], [0, 1.5, 2], [0, 2], [0, 1], [0.5, 1, 2], [0]];

export function createAmbience(spots) {
  let ctx = null, main = null, on = false, bus = {}, mood = MOOD.sunset, when = 'sunset', nextBar = 0, bar = 0, tune = [], step = 7, nextTick = 0, wet = null; const level = {}, f = new THREE.Vector3(), up = new THREE.Vector3();
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, R = () => Math.random() * 2 - 1;
  const loud = (k) => (level[k] / 4) ** 1.4 * LOUD[k] * (k === 'rain' && when !== 'rain' ? 0 : 1);
  const glide = (g, v, s) => g.gain.setTargetAtTime(v, ctx.currentTime, s);
  function place(p, to, ref) { const n = ctx.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = 0.8; if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z); n.connect(to); return n; }
  function loop(secs, ch, fill, to) { // a sound that repeats: the end is faded into the start so there is no click
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), x = Math.floor(sr * 0.4), b = ctx.createBuffer(ch, n, sr); for (let c = 0; c < ch; c++) { const a = new Float32Array(n + x), d = b.getChannelData(c); fill(a, sr); for (let i = 0; i < n; i++) d[i] = i < x ? a[i] * Math.sqrt(i / x) + a[n + i] * Math.sqrt(1 - i / x) : a[i]; }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); return s;
  }
  function build() {
    main = gain(0, ctx.destination); for (const k in LOUD) bus[k] = gain(loud(k), main);
    loop(19, 1, (a, sr) => { // burning wood: nothing but crackles, snaps and pops. No steady noise underneath, because that sounds like wind
      const snap = (t, v, ms, hz, ring) => { // one split in the wood: a sharp edge, then a short woody ring at hz
        const at = Math.floor(t * sr), len = ms / 1000 * sr, w = hz * Math.PI * 2 / sr, p = Math.random() * 6; let y = 0;
        for (let i = 0; i < len * 6 && at + i < a.length; i++) { const r = R(); y += (r - y) * 0.3; a[at + i] += ((r - y) * (1 - ring) + Math.sin(i * w + p) * ring) * v * Math.min(1, (i + 1) / 6) * Math.exp(-i / len); }
      };
      const secs = a.length / sr, any = (lo, hi) => lo + Math.random() * (hi - lo);
      for (let k = 0; k < secs * 75; k++) snap(any(0, secs), 0.02 + Math.random() ** 3 * 0.13, any(0.4, 2.2), any(2500, 6000), 0.3);                          // the fine crackle that never stops
      for (let k = 0; k < secs * 2; k++) { let t = any(0, secs); for (let n = any(4, 16); n > 0; n--) { snap(t, any(0.08, 0.3), any(0.6, 2.5), any(1400, 4200), 0.4); t += Math.random() ** 2 * 0.11 + 0.004; } } // little runs of it
      for (let k = 0; k < secs * 1.6; k++) snap(any(0, secs), any(0.25, 0.55), any(1.5, 4), any(800, 2200), 0.55);                         // snaps
      for (let k = 0; k < secs * 0.35; k++) { const t = any(0, secs), v = any(0.3, 0.5); snap(t, v, any(3, 6), any(500, 1000), 0.6); snap(t, v * 0.3, 9, any(130, 200), 0.97); } // a log pops
    }, place(spots.fire, bus.fire, 3));
    loop(7, 2, (a, sr) => { // steady rain with single drops on the sill
      let l = 0, h = 0; for (let i = 0; i < a.length; i++) { const r = R(); l += (r - l) * 0.35; h += (l - h) * 0.03; a[i] = (l - h) * 0.4; }
      for (let k = 0; k < 90; k++) { const at = Math.floor(Math.random() * (a.length - 3000)), w = (900 + Math.random() * 1700) * Math.PI * 2 / sr, v = 0.02 + Math.random() * 0.07; for (let i = 0; i < 1400; i++) a[at + i] += Math.sin(i * w * (1 + i / 9000)) * v * Math.exp(-i / 260); }
    }, bus.rain);
    bus.tick = place(spots.clock, bus.clocks, 3);
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate), nd = n.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R(); bus.noise = n;
    // thunder: a long low roll, far away (made here once, so nothing stutters when it comes)
    const sr = ctx.sampleRate, roll = [[0, 1], [0.7, 0.7], [1.5, 0.85], [2.6, 0.5], [3.7, 0.35]]; bus.rumble = ctx.createBuffer(2, sr * 7, sr);
    for (let c = 0; c < 2; c++) { const d = bus.rumble.getChannelData(c); let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { if (i % 256 === 0) { const t = i / sr; e = 0; for (const [at, v] of roll) if (t > at) e += v * (1 - Math.exp(-(t - at) * 5)) * Math.exp(-(t - at) * 1.3); e *= Math.min(1, (7 - t) * 0.7); } a += (R() - a) * 0.03; b += (a - b) * 0.06; d[i] = b * e * 9; } }
    // a hall's echo for the music box
    const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < len; i++) { y += (R() - y) * 0.35; d[i] = y * (1 - i / len) ** 3; } } const cv = ctx.createConvolver(); cv.buffer = ir; cv.connect(gain(0.5, bus.music)); wet = cv;
  }
  function tick(t, tock) { // the escapement: a tiny knock with a wooden ring, lower on the tock
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = gain(0, bus.tick); s.buffer = bus.noise; b.type = 'bandpass'; b.frequency.value = tock ? 1250 : 1700; b.Q.value = 5; g.gain.setValueAtTime(1.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(b).connect(g); s.start(t); s.stop(t + 0.06);
  }
  function thunder(wait) { // heard on the rain's volume
    if (!on || !ctx || !loud('rain')) return; const s = ctx.createBufferSource(); s.buffer = bus.rumble; s.playbackRate.value = 0.85 + Math.random() * 0.3; s.connect(gain(0.8 + Math.random() * 0.5, bus.rain)); s.start(ctx.currentTime + wait);
  }
  const hz = (n) => 146.83 * 2 ** ((n + mood.key) / 12);
  function osc(type, fr, t, len, to, env) { const o = ctx.createOscillator(), g = gain(0, to); o.type = type; o.frequency.value = fr; env(g.gain); o.connect(g); o.start(t); o.stop(t + len); return o; }
  function chime(n, t, v) { for (const [m, a, d] of [[1, 1, 2.6], [2, 0.22, 1.3], [5.4, 0.05, 0.25]]) for (const to of m > 5 ? [bus.music] : [bus.music, wet]) osc('sine', hz(n) * m, t, d, to, (g) => { g.setValueAtTime(0, t); g.linearRampToValueAtTime(v * a, t + 0.008); g.exponentialRampToValueAtTime(0.0001, t + d); }); }
  function pad(n, t, len, v) { osc('triangle', hz(n), t, len + 2.2, wet, (g) => { g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + len * 0.45); g.setValueAtTime(v, t + len * 0.8); g.linearRampToValueAtTime(0, t + len + 2); }); }
  function playBar(t) {
    const b = mood.beat, c = CHORDS[mood.chords][bar % 8], len = b * 3, i = bar % 4; if (bar % 16 === 0) tune = []; // a new tune every 16 bars; each 4-bar line comes back
    pad(c[0], t, len, 0.17); pad(c[1], t, len, 0.07); pad(c[2], t, len, 0.055); if (bar % 2 === 0) chime(c[1], t, 0.1);
    if (!tune[i]) tune[i] = Math.random() < mood.busy + (i === 0 ? 0.3 : 0) ? RHYTHM[Math.floor(Math.random() * RHYTHM.length)].map(at => ({ at, move: Math.floor(Math.random() * 5) - 2 })) : [];
    for (const { at, move } of tune[i]) { step = Math.max(5, Math.min(13, step + move)); if (at === 0) { const near = SCALE.map((s, k) => k).filter(k => c.slice(1).some(n => (n - SCALE[k]) % 12 === 0)); if (near.length) { const o = Math.floor(step / 5); step = o * 5 + near[Math.floor(Math.random() * near.length)]; } } chime(SCALE[step % 5] + 12 * Math.floor(step / 5), t + at * b + Math.random() * 0.02, 0.17 + Math.random() * 0.07); }
    bar++;
  }
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  return {
    thunder,
    get playing() { return on; }, get levels() { return Object.fromEntries(Object.keys(LOUD).map(k => [k, loud(k)])); },
    start(context) { if (!context) return; if (!ctx) { ctx = context; build(); } on = true; nextBar = ctx.currentTime + 1.5; nextTick = 0; glide(main, 1, 0.8); },
    stop() { on = false; if (ctx) glide(main, 0, 0.15); },
    level(k, n) { level[k] = n; if (ctx) glide(bus[k], loud(k), 0.15); },
    time(id) { when = id; mood = MOOD[id]; if (ctx) glide(bus.rain, loud('rain'), 1); },
    update(camera, head) {
      if (!on || ctx.state !== 'running') return; const t = ctx.currentTime, l = ctx.listener; f.set(0, 0, -1).transformDirection(camera.matrixWorld); up.set(0, 1, 0).transformDirection(camera.matrixWorld);
      if (l.positionX) { l.positionX.value = head.x; l.positionY.value = head.y; l.positionZ.value = head.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; } else { l.setPosition(head.x, head.y, head.z); l.setOrientation(f.x, f.y, f.z, up.x, up.y, up.z); }
      if (nextTick < t) nextTick = t + 1 - Date.now() / 1000 % 1; if (nextTick < t + 0.15) { if (level.clocks) tick(nextTick, Math.round(Date.now() / 1000 + nextTick - t) % 2); nextTick += 1; }
      if (nextBar < t - 1) nextBar = t + 0.1; if (nextBar < t + 0.4) { if (level.music) playBar(nextBar); nextBar += mood.beat * 3; }
    },
  };
}
