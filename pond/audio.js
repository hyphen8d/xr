// Blossom Pond sound, all generated in the browser (no sound files):
//   Nature: water at the pond, a breeze in the leaves, birds in the trees, a wind chime at the
//           temple, and the temple bell that starts and ends a session. Placed in 3D, so in the
//           headset they come from where they are in the garden.
//   Music:  a slow melody (Koto, Flute or Bells) over a soft pad. It climbs while you breathe in
//           and settles while you breathe out.
// Two levels, Nature and Music, mix them (0..1 each).
//
//   const snd = createAudio(camera);  snd.start()  (needs a tap or click first)
//   snd.setMix(nature, music)  snd.setTrack('koto')  snd.phase(name)  snd.bell()  snd.update(dt, breath)
import * as THREE from 'three';

const SCALE = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24]; // a gentle pentatonic (yo scale) from D
const ROOT = 146.83; // D3
const hz = (step) => ROOT * Math.pow(2, step / 12);

export function createAudio(camera, scene) {
  let listener = null, ctx = null, natureBus = [], musicGain = null, started = false;
  let nature = 0.8, music = 0.6, track = 'koto';
  const plucks = new Map();

  function noise(sec, kind = 'brown') {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    return b;
  }
  // a sound placed in the garden
  function emitter(pos, refDist = 2, level = 1) {
    const a = new THREE.PositionalAudio(listener);
    a.setRefDistance(refDist); a.setRolloffFactor(1.2); a.setDistanceModel('inverse');
    a.panner.panningModel = 'HRTF';
    const g = ctx.createGain(); g.gain.value = nature * level;
    a.setNodeSource(g); a.position.copy(pos); scene.add(a);
    natureBus.push({ g, level }); return g;
  }
  function loopNoise(dest, kind, filterType, freq, q = 0.7) {
    const s = ctx.createBufferSource(); s.buffer = noise(5, kind); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(dest); s.start(); return f;
  }

  function start() {
    if (started) { listener.context.resume(); return; }
    started = true;
    listener = new THREE.AudioListener(); camera.add(listener);
    ctx = listener.context;
    // water: a trickle at the pond's edge (filtered noise that wobbles), and a low murmur
    const water = emitter(new THREE.Vector3(5.2, 0.2, -5.6), 2.5, 0.9);
    const trickle = loopNoise(water, 'white', 'bandpass', 1400, 1.4);
    const wob = ctx.createOscillator(); wob.frequency.value = 0.7; const wg = ctx.createGain(); wg.gain.value = 500; wob.connect(wg); wg.connect(trickle.frequency); wob.start();
    const wob2 = ctx.createOscillator(); wob2.frequency.value = 3.1; const wg2 = ctx.createGain(); wg2.gain.value = 260; wob2.connect(wg2); wg2.connect(trickle.frequency); wob2.start();
    const tg = ctx.createGain(); tg.gain.value = 0.18; trickle.disconnect(); trickle.connect(tg); tg.connect(water);
    loopNoise(water, 'brown', 'lowpass', 420);
    // breeze in the leaves: everywhere, swells slowly
    const breezeG = ctx.createGain(); breezeG.gain.value = 0;
    const wind = emitter(new THREE.Vector3(0, 6, -6), 30, 0.55);
    breezeG.connect(wind);
    loopNoise(breezeG, 'white', 'bandpass', 900, 0.5);
    const swell = ctx.createOscillator(); swell.frequency.value = 0.07; const sg = ctx.createGain(); sg.gain.value = 0.06; swell.connect(sg); sg.connect(breezeG.gain); swell.start();
    breezeG.gain.value = 0.08;
    // birds and chimes, scheduled at random
    birdSpots = [[-6.8, 5, -3.4], [6, 6, -11.8], [-8.4, 5, -16.5], [10, 5, -14.5]].map(p => emitter(new THREE.Vector3(...p), 4, 0.7));
    chimeOut = emitter(new THREE.Vector3(3.6, 4.6, -16.2), 4, 0.6);
    bellOut = emitter(new THREE.Vector3(0, 3, -19.6), 8, 1.4);
    musicGain = ctx.createGain(); musicGain.gain.value = music; musicGain.connect(listener.getInput());
    padStart();
  }
  let birdSpots = [], chimeOut = null, bellOut = null, birdT = 2, chimeT = 6, noteT = 0, padT = 0;

  function bird(out) {
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * (0.11 + Math.random() * 0.06);
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), s); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), s + 0.07);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.06, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(g); g.connect(out); o.start(s); o.stop(s + 0.1);
    }
  }
  function bellTone(out, f, vol, len, t = ctx.currentTime, partials = [[1, 1], [2.76, 0.4], [5.4, 0.2], [8.9, 0.08]]) {
    for (const [m, a] of partials) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len / Math.sqrt(m));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + len);
    }
  }
  function chime() { const notes = [24, 26, 29, 31, 33]; const t = ctx.currentTime; for (let i = 0; i < 3; i++) bellTone(chimeOut, hz(notes[Math.floor(Math.random() * 5)]) * 2, 0.025, 2.5, t + i * (0.15 + Math.random() * 0.3)); }
  // the temple bell: deep and long
  function bell() { if (ctx) bellTone(bellOut, 98, 0.35, 9, ctx.currentTime, [[1, 1], [2.0, 0.5], [2.98, 0.3], [4.1, 0.15], [5.2, 0.08]]); }
  // a soft singing-bowl note at the start of each breath in
  function bowl() { if (ctx) bellTone(musicGain, hz(12), 0.05, 4, ctx.currentTime, [[1, 1], [2.71, 0.25], [5.1, 0.08]]); }

  // ---------------- music
  function pluckBuffer(f) {
    const key = Math.round(f); if (plucks.has(key)) return plucks.get(key);
    const sr = ctx.sampleRate, len = Math.floor(sr * 2.6), N = Math.max(2, Math.round(sr / f));
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let p = 0;
    for (let i = 0; i < len; i++) { const nx = (p + 1) % N; const v = (ring[p] + ring[nx]) * 0.4985; d[i] = ring[p]; ring[p] = v; p = nx; }
    plucks.set(key, b); return b;
  }
  let padOsc = [], padGain = null, padFilter = null;
  function padStart() {
    padGain = ctx.createGain(); padGain.gain.value = 0.0; padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 700;
    padFilter.connect(padGain); padGain.connect(musicGain);
    padGain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 5);
    for (const [s, d] of [[0, 0], [7, 4], [12, -5], [16, 3]]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(s - 12); o.detune.value = d;
      const g = ctx.createGain(); g.gain.value = 0.22; o.connect(g); g.connect(padFilter); o.start(); padOsc.push(o);
    }
  }
  const CHORDS = [[0, 7, 12, 16], [-3, 4, 9, 12], [2, 9, 14, 17], [-5, 2, 7, 14]];
  let chord = 0, melody = 4, dir = 1;
  function note() {
    const t = ctx.currentTime;
    melody = Math.max(0, Math.min(SCALE.length - 1, melody + (Math.random() < 0.75 ? dir : -dir) * (Math.random() < 0.7 ? 1 : 2)));
    const f = hz(SCALE[melody] + 12);
    if (track === 'koto') {
      const s = ctx.createBufferSource(); s.buffer = pluckBuffer(f); const g = ctx.createGain(); g.gain.value = 0.16;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      s.connect(lp); lp.connect(g); g.connect(musicGain); s.start(t);
      if (Math.random() < 0.3) { const s2 = ctx.createBufferSource(); s2.buffer = pluckBuffer(f * 2); const g2 = ctx.createGain(); g2.gain.value = 0.05; s2.connect(g2); g2.connect(musicGain); s2.start(t + 0.18); }
    } else if (track === 'flute') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const vib = ctx.createOscillator(); vib.frequency.value = 5; const vg = ctx.createGain(); vg.gain.value = 0; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + 3.2);
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + 1.2);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.35); g.gain.setValueAtTime(0.07, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 3.1);
      const breath = ctx.createBufferSource(); breath.buffer = noise(3.2, 'white'); const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 3;
      const bg = ctx.createGain(); bg.gain.value = 0.04; breath.connect(bf); bf.connect(bg); bg.connect(g);
      o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 3.2); breath.start(t); breath.stop(t + 3.2);
    } else {
      bellTone(musicGain, f * 2, 0.05, 3.5, t, [[1, 1], [2.0, 0.3], [3.01, 0.12]]);
    }
  }

  // breath phase: 'Breathe In' | 'Breathe Out' | 'Hold'
  function phase(name) {
    if (!ctx) return;
    dir = name === 'Breathe In' ? 1 : name === 'Breathe Out' ? -1 : 0;
    if (name === 'Breathe In') bowl();
  }

  let breathLvl = 0;
  function update(dt, breath = 0) {
    if (!ctx) return;
    breathLvl = breath;
    birdT -= dt; if (birdT < 0) { birdT = 2 + Math.random() * 6; bird(birdSpots[Math.floor(Math.random() * birdSpots.length)]); }
    chimeT -= dt; if (chimeT < 0) { chimeT = 7 + Math.random() * 12; chime(); }
    const beat = track === 'flute' ? 3.2 : track === 'bells' ? 1.8 : 1.2;
    noteT -= dt; if (noteT < 0) { noteT = beat * (Math.random() < 0.3 ? 2 : 1); if (Math.random() < (track === 'koto' ? 0.8 : 0.9)) note(); }
    padT -= dt;
    if (padT < 0) { padT = 9.6; chord = (chord + 1) % CHORDS.length; padOsc.forEach((o, i) => o.frequency.setTargetAtTime(hz(CHORDS[chord][i] - 12), ctx.currentTime, 1.2)); }
    padFilter.frequency.setTargetAtTime(500 + breathLvl * 700, ctx.currentTime, 0.4);
    padGain.gain.setTargetAtTime(0.04 + breathLvl * 0.03, ctx.currentTime, 0.5);
  }

  function setMix(n, m) {
    nature = n; music = m;
    if (!ctx) return;
    for (const e of natureBus) e.g.gain.setTargetAtTime(n * e.level, ctx.currentTime, 0.1);
    musicGain.gain.setTargetAtTime(m, ctx.currentTime, 0.1);
  }
  return { start, update, setMix, setTrack: (t) => { track = t; }, phase, bell, get started() { return started; } };
}
