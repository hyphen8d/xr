// Blossom Pond sound, all generated in the browser (no sound files). Everything in the garden has
// its own place in 3D, so in the headset each sound comes from where its thing is:
//   Nature: leaves rustling in each tree (gusts of wind travel through the garden, and every breath
//           out sends one down the path to you), water trickling into the pond and lapping at its
//           edge, a koi plop now and then, birds in the trees (chirps, a bush warbler, a dove),
//           crickets at night, a drip from the bamboo spout into the stone basin, a wind chime at the temple, the temple bell that starts and ends a
//           session, and a far-off bell from the hills. A soft garden echo ties it all together.
//   Music:  a slow melody (Koto, Flute or Bells) over a soft pad that climbs while you breathe in,
//           and a shakuhachi-style bamboo flute from the temple. The flute breathes with you: it
//           plays as you breathe out and rests as you breathe in. It swells in as your breathing
//           stays steady (several breaths in a row with your head calm) and fades if you stop.
// Two levels, Nature and Music, mix them (0..1 each).
//
//   const snd = createAudio(camera, scene);  snd.start()  (needs a tap or click first)
//   snd.setMix(nature, music)  snd.setTrack('koto')  snd.setSeason('night')  snd.phase(name)  snd.mark()  snd.gong()  snd.cue(phase)  snd.sleep(true | false)
//   snd.update(dt, breath, breathing)   breathing = a session is running
//   snd.setRain(0..1)   soft rain (rain.js): a gentle hiss all round, drops pattering on the leaves, plinks on the pond. Birds go quieter.
import * as THREE from 'three';

const SCALE = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24]; // a gentle pentatonic (yo scale) from D
const ROOT = 146.83; // D3
const hz = (step) => ROOT * Math.pow(2, step / 12);
// the bamboo flute layer over Koto is on hold for now (Matthew: Koto is the one music). true brings it back.
const FLUTE_LAYER = false;
const rnd = (a, b) => a + Math.random() * (b - a);

// where things are in the garden (metres; you stand at the origin looking north, -z)
const TREES = [[6.0, 4.5, -11.8], [-5.4, 3.8, -9.6], [-8.4, 4, -16.5], [10.2, 4, -14.5], [8.6, 3.6, -1.6], [-6.8, 4.2, -3.4], [-2.8, 2.4, -4.2]];
const TRICKLE = [7.8, 0.3, -8.2];   // water running in at the far side of the pond
const POND = [5.2, 0.1, -5.6];
const CHIME = [3.6, 4.6, -16.2];    // the temple eaves
const BELL = [0, 3, -19.6];         // the temple
const FAR_BELL = [-38, 14, -70];    // a temple far off in the hills
const FLUTE = [0.8, 1.6, -17];      // someone playing on the temple steps
const BASIN = [-1.9, 0.36, -3.4];   // the stone water basin (tsukubai) by the deck, BASIN in props.js
const DRIP = { every: 2.2, at: 0.47 }; // when the drop from its bamboo spout lands (matches props.js)
const GRASS = [[-3.5, 0.1, -2.5], [3.5, 0.1, -12]];

// what each place sounds like: birds by day, crickets by night, and the wind softer at night
const SEASON_SND = {
  spring: { wind: 1, birds: 1, warbler: 1, dove: 0.5, crickets: 0, leaves: 1, bright: 1 },
  summer: { wind: 1, birds: 1, warbler: 0.5, dove: 1, crickets: 0.15, leaves: 1.15, bright: 0.9 },
  autumn: { wind: 1, birds: 0.5, warbler: 0, dove: 0.6, crickets: 0.45, leaves: 1.1, bright: 1.25 },
  winter: { wind: 1, birds: 0.2, warbler: 0, dove: 0.2, crickets: 0, leaves: 0.55, bright: 0.8 },
  night:  { wind: 0.65, birds: 0, warbler: 0, dove: 0, crickets: 1, leaves: 0.75, bright: 0.85 },
};

// Test Tools > Sound Layers: switch each sound on or off to hear what is what (not saved)
const LAYERS = [['rustle', 'Leaves'], ['gusts', 'Gusts'], ['breeze', 'Breeze'], ['trickle', 'Trickle'], ['pond', 'Pond Water'], ['koi', 'Koi Plops'], ['drip', 'Basin Drip'], ['chirps', 'Bird Chirps'],
  ['warbler', 'Warbler'], ['dove', 'Dove'], ['crickets', 'Crickets'], ['chime', 'Wind Chime'], ['bell', 'Temple Bell'], ['farbell', 'Far Bell'], ['echo', 'Echo'], ['koto', 'Koto Music']];

// Matthew's mix (2026-12-16, picked in Sound Layers): these start off. The code stays; take one out of this list to bring it back.
const DEFAULT_OFF = ['rustle', 'trickle', 'pond', 'koi', 'drip', 'dove', 'bell', 'farbell', 'echo'];

export function createAudio(camera, scene) {
  const on = Object.fromEntries(LAYERS.map(([id]) => [id, !DEFAULT_OFF.includes(id)])), layerNodes = {};
  // a switch in front of dest for one sound layer. A layer that is off is unplugged, so the browser
  // doesn't work out sounds (or the echo) nobody can hear
  function lay(id, dest) { const g = ctx.createGain(); g.gain.value = on[id] ? 1 : 0; if (on[id]) g.connect(dest); (layerNodes[id] ||= []).push({ g, dest }); return g; }
  let listener = null, ctx = null, started = false, reverb = null;
  let nature = 0.8, music = 0.6, track = 'koto', season = 'spring';
  const buses = { nature: [], music: [] };
  const plucks = new Map();
  const S = () => SEASON_SND[season] || SEASON_SND.spring;

  // ---------------- sound sources made once, then looped
  function buffer(sec, fill) {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    fill(b.getChannelData(0), ctx.sampleRate); return b;
  }
  function normalize(d, peak = 0.8) { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m; }
  const noise = (sec, kind = 'brown') => buffer(sec, (d) => {
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } }
  });
  // trickling water: lots of tiny bubbles, each a short tone that rises in pitch as it pops
  const trickleBuf = (sec) => buffer(sec, (d, sr) => {
    const n = d.length; let t = 0;
    while (t < sec) {
      const rate = 30 + 90 * (0.5 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 0.43 + 1)); // bubbles come in little runs
      t += -Math.log(1 - Math.random()) / rate;
      const f = 380 * Math.pow(2, Math.random() * 2.6), dur = 0.004 + 22 / f, a = Math.pow(Math.random(), 2.2) * 0.35, rise = rnd(0.4, 1.6);
      const s0 = Math.floor(t * sr), len = Math.floor(dur * 1.4 * sr); let ph = 0;
      for (let k = 0; k < len; k++) {
        const tt = k / sr; ph += 2 * Math.PI * f * (1 + rise * tt / dur) / sr;
        d[(s0 + k) % n] += Math.sin(ph) * a * Math.exp(-4.5 * tt / dur) * Math.min(1, tt * 1500);
      }
    }
    normalize(d);
  });
  // leaves rustling: thousands of tiny clicks, thicker and thinner as the air moves, kept airy
  const leavesBuf = (sec) => buffer(sec, (d, sr) => {
    let env = 0, hp = 0, prev = 0, slow = 0.5, slowT = 0;
    for (let i = 0; i < d.length; i++) {
      if (i >= slowT) { slow = 0.25 + Math.random() * 0.75; slowT = i + sr * rnd(0.05, 0.3); }
      if (Math.random() < 0.0035 * slow) env = Math.max(env, Math.random());
      env *= 0.994;
      const w = (Math.random() * 2 - 1) * (env + 0.05 * slow);
      hp = 0.86 * (hp + w - prev); prev = w; // gentle high-pass: rustle, not rumble
      d[i] = hp;
    }
    normalize(d, 0.7);
  });
  // night crickets: soft bell-like trills (suzumushi), each a pulsed high tone
  const cricketBuf = (sec) => buffer(sec, (d, sr) => {
    for (const [f, gap, vol] of [[4300, 1.2, 1], [3700, 0.75, 0.5]]) {
      let t = Math.random() * gap;
      while (t < sec - 0.5) {
        const len = rnd(0.25, 0.45), s0 = Math.floor(t * sr);
        for (let k = 0; k < len * sr; k++) {
          const tt = k / sr, pulse = Math.max(0, Math.sin(2 * Math.PI * 38 * tt));
          d[s0 + k] += Math.sin(2 * Math.PI * f * tt) * pulse * Math.sin(Math.PI * tt / len) * vol;
        }
        t += gap * rnd(0.8, 1.4);
      }
    }
    normalize(d, 0.6);
  });
  // the garden's echo: a soft, slightly dark reverb
  function impulse(sec) {
    const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = Math.floor(sr * 0.015); i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t); d[i] = lp * Math.pow(1 - t, 3.2); }
    }
    return b;
  }

  // a sound placed in the garden. bus = which slider it follows; wet = how much garden echo
  function emitter(pos, refDist = 2, level = 1, { bus = 'nature', wet = 0.2, hrtf = true } = {}) {
    const a = new THREE.PositionalAudio(listener);
    a.setRefDistance(refDist); a.setRolloffFactor(1.2); a.setDistanceModel('inverse');
    a.panner.panningModel = hrtf ? 'HRTF' : 'equalpower';
    const g = ctx.createGain(); g.gain.value = (bus === 'nature' ? nature : music) * level;
    a.setNodeSource(g); a.position.set(...pos); scene.add(a);
    if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(reverb); }
    buses[bus].push({ g, level }); return g;
  }
  function loop(buf, dest, gain = 1, rate = 1) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(dest);
    s.start(ctx.currentTime, Math.random() * buf.duration); return g;
  }
  function filtered(buf, dest, type, freq, q = 0.7, gain = 1) {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; if (dest) f.connect(dest);
    loop(buf, f, gain); return f;
  }

  let basinOut = null, dropT = 0;
  let trees = [], leafGains = [], leafTone = [], breezeG = null, crickG = null, pondOut = null, trickleOut = null, chimeOut = null, bellOut = null, farOut = null, musicGain = null;
  function start() {
    if (started) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
    started = true;
    listener = new THREE.AudioListener(); camera.add(listener);
    ctx = listener.context;
    reverb = ctx.createConvolver(); reverb.buffer = impulse(3.2);
    const rv = ctx.createGain(); rv.gain.value = 0.55; reverb.connect(rv); rv.connect(lay('echo', listener.getInput()));

    // water: bubbles trickling in at the far side, a low murmur and lapping in the pond itself
    trickleOut = emitter(TRICKLE, 2.2, 0.75, { wet: 0.12 });
    const tb = trickleBuf(7.3);
    filtered(tb, lay('trickle', trickleOut), 'highpass', 300, 0.7, 0.55);
    filtered(noise(5), lay('trickle', trickleOut), 'lowpass', 520, 0.7, 0.35);
    pondOut = emitter(POND, 3, 0.7, { wet: 0.15 });
    const lap = filtered(noise(6), lay('pond', pondOut), 'lowpass', 380, 0.7, 0.5);
    const lapW = ctx.createOscillator(), lapWg = ctx.createGain(); lapW.frequency.value = 0.13; lapWg.gain.value = 120; lapW.connect(lapWg); lapWg.connect(lap.frequency); lapW.start();
    loop(trickleBuf(5.1), lay('pond', pondOut), 0.12, 0.8);

    // leaves: every tree rustles on its own, so the wind can move from tree to tree
    const lb = leavesBuf(8.2);
    trees = TREES.map((p, i) => emitter(p, 3.5, 0.8, { wet: 0.12 }));
    trees.forEach((out, i) => {
      const tone = ctx.createBiquadFilter(); tone.type = 'bandpass'; tone.frequency.value = 3200 * (0.85 + i * 0.05); tone.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0.08; tone.connect(g); g.connect(lay('rustle', out));
      loop(lb, tone, 1, rnd(0.85, 1.15)); leafGains.push(g); leafTone.push(tone);
    });
    // a soft breeze all around (not placed: it is everywhere)
    breezeG = ctx.createGain(); breezeG.gain.value = 0.05;
    const wind = emitter([0, 6, -6], 30, 0.55, { wet: 0, hrtf: false });
    breezeG.connect(lay('breeze', wind));
    filtered(noise(6, 'white'), breezeG, 'bandpass', 700, 0.5);
    // crickets in the grass (night, autumn)
    crickG = ctx.createGain(); crickG.gain.value = 0;
    const cb = cricketBuf(6.7);
    GRASS.forEach((p, i) => { const o = emitter(p, 2, 0.35, { wet: 0.25 }); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; crickG.connect(lay('crickets', lp)); lp.connect(o); });
    loop(cb, crickG, 1, 1); loop(cb, crickG, 0.6, 0.93);

    basinOut = emitter(BASIN, 1.5, 1.2, { wet: 0.3 }); dripNoise = noise(0.15, 'white');
    chimeOut = emitter(CHIME, 4, 0.6, { wet: 0.35 });
    bellOut = emitter(BELL, 8, 1.4, { wet: 0.5 });
    farOut = emitter(FAR_BELL, 30, 0.9, { wet: 1.2, hrtf: false });
    musicGain = ctx.createGain(); musicGain.gain.value = music; const mk = lay('koto', listener.getInput()); musicGain.connect(mk);
    const mw = ctx.createGain(); mw.gain.value = 0.35; mk.connect(mw); mw.connect(reverb);
    buses.music.push({ g: musicGain, level: 1 });
    padStart(); fluteStart();
    applySeason(); if (rainOn) setRain(rainOn);
  }

  // ---------------- wind: a gust travels through the trees, from dir (a flat unit vector)
  function gust(strength = 1, dx = Math.random() - 0.5, dz = 1) {
    if (!ctx || !on.gusts) return;
    const t = ctx.currentTime, len = Math.hypot(dx, dz) || 1, k = S().leaves;
    dx /= len; dz /= len;
    const along = TREES.map(p => p[0] * dx + p[2] * dz), first = Math.min(...along);
    TREES.forEach((p, i) => {
      const at = t + (along[i] - first) / 5 + Math.random() * 0.2, g = leafGains[i].gain, peak = (0.08 + 0.34 * strength) * k;
      g.cancelScheduledValues(at); g.setTargetAtTime(peak, at, 0.5); g.setTargetAtTime(0.07 * k, at + 1.4 + strength, 1.6);
    });
    breezeG.gain.cancelScheduledValues(t); breezeG.gain.setTargetAtTime((0.05 + 0.09 * strength) * S().wind, t + 0.3, 0.8); breezeG.gain.setTargetAtTime(0.05 * S().wind, t + 2.5, 2);
    if (Math.random() < (0.3 + 0.5 * strength) * S().wind) setTimeout(chime, 600 + 1500 * Math.random());
  }

  // ---------------- birds, bells and other happenings
  function chirp(out) {
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * (0.11 + Math.random() * 0.06), m = ctx.createOscillator(), mg = ctx.createGain();
      m.frequency.value = rnd(30, 70); mg.gain.value = base * 0.04; m.connect(mg); mg.connect(o.frequency);
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), s); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), s + 0.07);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.05, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(g); g.connect(out); o.start(s); o.stop(s + 0.1); m.start(s); m.stop(s + 0.1);
    }
  }
  function tone(out, s, f0, f1, len, vol, vib = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + len);
    if (vib) { const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = vib; vg.gain.value = f0 * 0.012; v.connect(vg); vg.connect(o.frequency); v.start(s); v.stop(s + len + 0.05); }
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + Math.min(0.06, len * 0.3)); g.gain.setTargetAtTime(0, s + len * 0.75, len * 0.12);
    o.connect(g); g.connect(out); o.start(s); o.stop(s + len + 0.3);
  }
  // the bush warbler's spring song: a long rising whistle, then a quick ho-ke-kyo
  function warbler(out) {
    const t = ctx.currentTime + 0.05, p = rnd(0.92, 1.08);
    tone(out, t, 1050 * p, 1250 * p, 1.1, 0.04);
    tone(out, t + 1.3, 2500 * p, 2050 * p, 0.13, 0.045);
    tone(out, t + 1.46, 2900 * p, 2800 * p, 0.1, 0.04);
    tone(out, t + 1.6, 2250 * p, 2750 * p, 0.32, 0.045, 18);
  }
  // a dove far off: hoo-hoo, hoo-hoo
  function dove(out) {
    const t = ctx.currentTime + 0.05, f = rnd(430, 500);
    [[0, 0.32], [0.45, 0.45], [1.25, 0.32], [1.7, 0.5]].forEach(([d, l], i) => tone(out, t + d, f * (i % 2 ? 0.94 : 1), f * (i % 2 ? 0.9 : 0.97), l, 0.05));
  }
  // a koi breaks the surface
  function plop() {
    if (!on.koi) return;
    const t = ctx.currentTime;
    tone(pondOut, t, 950, 260, 0.07, 0.12);
    const s = ctx.createBufferSource(); s.buffer = noise(0.4, 'white'); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    s.connect(f); f.connect(g); g.connect(pondOut); s.start(t + 0.02);
  }
  // a drop from the bamboo spout landing in the stone basin: a small bright plink, a little different each time
  function drip() {
    if (!on.drip) return;
    const t = ctx.currentTime, f = rnd(1150, 1650), v = rnd(0.07, 0.12);
    tone(basinOut, t, f, f * rnd(1.25, 1.5), 0.05, v);
    if (Math.random() < 0.4) tone(basinOut, t + rnd(0.05, 0.12), f * 1.6, f * 2.1, 0.03, v * 0.35);
    const s = ctx.createBufferSource(); s.buffer = dripNoise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.setValueAtTime(v * 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    s.connect(bp); bp.connect(g); g.connect(basinOut); s.start(t); s.stop(t + 0.1);
  }
  let dripNoise = null;
  // a breath out lapping at the pond's edge
  function lapSwell() {
    if (!on.pond) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(2.2); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.7); g.gain.linearRampToValueAtTime(0, t + 2.1);
    s.connect(f); f.connect(g); g.connect(pondOut); s.start(t);
  }
  function bellTone(out, f, vol, len, t = ctx.currentTime, partials = [[1, 1], [2.76, 0.4], [5.4, 0.2], [8.9, 0.08]]) {
    for (const [m, a, l = 1] of partials) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + l * len / Math.sqrt(m));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + l * len + 0.1);
    }
  }
  function chime() { if (!ctx || !on.chime) return; const notes = [24, 26, 29, 31, 33]; const t = ctx.currentTime; for (let i = 0; i < 3; i++) bellTone(chimeOut, hz(notes[Math.floor(Math.random() * 5)]) * 2, 0.022, 2.5, t + i * (0.15 + Math.random() * 0.3)); }
  // a big temple bell (bonsho): a soft wooden thump, a deep hum and close partials that beat slowly
  const BONSHO = [[0.5, 0.5, 1.3], [1, 1], [1.006, 0.7], [1.19, 0.35, 0.8], [1.51, 0.25, 0.7], [2.01, 0.3, 0.8], [2.41, 0.15, 0.6], [2.97, 0.1, 0.5], [4.1, 0.05, 0.4]];
  function bonsho(out, f, vol, len) {
    const t = ctx.currentTime;
    bellTone(out, f, vol, len, t, BONSHO);
    const s = ctx.createBufferSource(); s.buffer = noise(0.5); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol * 1.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    s.connect(lp); lp.connect(g); g.connect(out); s.start(t);
  }
  function bell() { if (ctx && on.bell) bonsho(bellOut, 98, 0.3, 10); }
  // the start and end of every session. The temple bell is off in the everyday mix, so the soft gong marks
  // them instead: it has its own level and rings even with Nature and Music turned off
  function mark() { if (on.bell && nature > 0) bell(); else gong(); }
  // a soft singing-bowl note at the start of each breath in
  function bowl() { if (ctx) bellTone(musicGain, hz(12), 0.045, 4, ctx.currentTime, [[1, 1], [1.004, 0.5], [2.71, 0.25], [5.1, 0.08]]); }
  // the minute gong (a menu switch): a big singing bowl struck with a soft felt mallet. A slow rounded
  // start (no click), a low warm note whose two close partials beat gently, and a long fade into the
  // garden echo. It has its own level, so it still rings with Nature or Music turned off.
  let gongOut = null;
  function gong() {
    if (!ctx) return;
    if (!gongOut) {
      gongOut = ctx.createGain(); gongOut.gain.value = 1; gongOut.connect(listener.getInput());
      const w = ctx.createGain(); w.gain.value = 0.45; gongOut.connect(w); w.connect(reverb);
    }
    const t = ctx.currentTime + 0.05, f = hz(7); // A3: in the koto's scale, and low notes get lost on Quest speakers
    for (const [m, a, len] of [[1, 1, 11], [1.0035, 0.6, 10], [2.72, 0.22, 6], [2.728, 0.14, 5.5], [4.95, 0.06, 3], [7.9, 0.02, 2]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * a, t + 0.06); // the felt mallet: a soft swell, no ping
      g.gain.setTargetAtTime(0, t + 0.06, len / 4.5);
      o.connect(g); g.connect(gongOut); o.start(t); o.stop(t + len * 1.3);
    }
    // the mallet touching the bowl: a short, dull thump
    const s = ctx.createBufferSource(); s.buffer = noise(0.3); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s.connect(lp); lp.connect(g); g.connect(gongOut); s.start(t);
  }

  // eyes-closed chimes (a menu switch, eyes.js): breathe in = two soft notes going up, breathe out = two
  // going down, hold = one quiet touch. Like the gong they have their own level, so they still sound with
  // Nature and Music turned off: you can follow the whole session with your eyes shut.
  let cueOut = null;
  function cue(name) {
    if (!ctx) return;
    if (!cueOut) {
      cueOut = ctx.createGain(); cueOut.gain.value = 1; cueOut.connect(listener.getInput());
      const w = ctx.createGain(); w.gain.value = 0.3; cueOut.connect(w); w.connect(reverb);
    }
    const t = ctx.currentTime + 0.02, P = [[1, 1], [2.0, 0.22], [3.01, 0.07]];
    if (name === 'Breathe In') { bellTone(cueOut, hz(19), 0.075, 2.4, t, P); bellTone(cueOut, hz(24), 0.065, 3, t + 0.34, P); } // A4 then D5
    else if (name === 'Breathe Out') { bellTone(cueOut, hz(19), 0.07, 2.4, t, P); bellTone(cueOut, hz(14), 0.075, 3.2, t + 0.34, P); } // A4 then E4
    else if (name === 'Hold') bellTone(cueOut, hz(24), 0.03, 1.2, t, P);
  }

  // ---------------- shakuhachi-style bamboo flute: one voice that slides between long notes
  let fl = null;
  function fluteStart() {
    const out = emitter(FLUTE, 14, 1, { bus: 'music', wet: 0.9 });
    const presence = ctx.createGain(); presence.gain.value = 0; // plugged into out only once the flute is wanted (update)
    const env = ctx.createGain(); env.gain.value = 0; env.connect(presence);
    const o = ctx.createOscillator();
    o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.14, 0.07, 0.025, 0.01])));
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; o.connect(lp); lp.connect(env);
    const vib = ctx.createOscillator(); vib.frequency.value = 4.6; const vibG = ctx.createGain(); vibG.gain.value = 0; vib.connect(vibG); vibG.connect(o.detune);
    // breath: noise around the note, plus a little air on top; louder at the start of each note
    const air = noise(4, 'white');
    const bp = filtered(air, null, 'bandpass', 600, 7, 1);
    const breath = ctx.createGain(); breath.gain.value = 0; bp.connect(breath); breath.connect(presence);
    const hiss = filtered(air, null, 'highpass', 3500, 0.7, 1);
    const hissG = ctx.createGain(); hissG.gain.value = 0; hiss.connect(hissG); hissG.connect(presence);
    o.start(); vib.start();
    fl = { o, env, vibG, bp, breath, hissG, presence, out, live: false, idx: 2 };
  }
  // one long note from t for len seconds; it bends up into the note and falls away at the end
  function fluteNote(f, len, t = ctx.currentTime + 0.05, vol = 0.085) {
    const { o, env, vibG, bp, breath, hissG } = fl;
    for (const p of [o.frequency, o.detune, env.gain, vibG.gain, bp.frequency, breath.gain, hissG.gain]) p.cancelScheduledValues(t);
    o.frequency.setTargetAtTime(f, t, 0.03); bp.frequency.setTargetAtTime(f, t, 0.03);
    o.detune.setValueAtTime(-60, t); o.detune.setTargetAtTime(0, t + 0.04, 0.12);
    o.detune.setTargetAtTime(-35, t + len - 0.45, 0.2);
    env.gain.setTargetAtTime(vol * 0.8, t, 0.12); env.gain.setTargetAtTime(vol, t + 0.5, len * 0.3); env.gain.setTargetAtTime(0, t + len - 0.5, 0.18);
    vibG.gain.setValueAtTime(0, t); vibG.gain.setTargetAtTime(14, t + Math.min(1.2, len * 0.4), 0.4); vibG.gain.setTargetAtTime(0, t + len - 0.4, 0.2);
    breath.gain.setTargetAtTime(vol * 0.9, t, 0.03); breath.gain.setTargetAtTime(vol * 0.3, t + 0.18, 0.15); breath.gain.setTargetAtTime(0, t + len - 0.4, 0.2);
    hissG.gain.setTargetAtTime(vol * 0.25, t, 0.03); hissG.gain.setTargetAtTime(vol * 0.06, t + 0.15, 0.2); hissG.gain.setTargetAtTime(0, t + len - 0.4, 0.2);
  }
  // the next flute note: a slow walk around the low notes, settling downward on a breath out
  function fluteStep(down) {
    const r = Math.random(), step = r < 0.5 ? (down ? -1 : 1) : r < 0.75 ? 0 : (down ? 1 : -1);
    fl.idx = Math.max(0, Math.min(5, fl.idx + step));
    return hz(SCALE[fl.idx] + 12);
  }

  // ---------------- music
  function pluckBuffer(f) {
    const key = Math.round(f); if (plucks.has(key)) return plucks.get(key);
    const sr = ctx.sampleRate, len = Math.floor(sr * 2.6), N = Math.max(2, Math.round(sr / f));
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let p = 0;
    for (let i = 0; i < len; i++) { const nx = (p + 1) % N; const v = (ring[p] + ring[nx]) * 0.4985; d[i] = ring[p]; ring[p] = v; p = nx; }
    // the string's own pitch is sr / (N - 0.5) with N a whole number, so high notes came out sharp (up to
    // 93 cents): playing the buffer a touch slower or faster puts each note exactly in tune
    const out = { b, rate: f * (N - 0.5) / sr }; plucks.set(key, out); return out;
  }
  function pluck(f) { const p = pluckBuffer(f), s = ctx.createBufferSource(); s.buffer = p.b; s.playbackRate.value = p.rate; return s; }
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
      const s = pluck(f), g = ctx.createGain(); g.gain.value = 0.16;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      s.connect(lp); lp.connect(g); g.connect(musicGain); s.start(t);
      if (Math.random() < 0.3) { const s2 = pluck(f * 2), g2 = ctx.createGain(); g2.gain.value = 0.05; s2.connect(g2); g2.connect(musicGain); s2.start(t + 0.18); }
    } else if (track === 'flute') {
      fluteNote(fluteStep(dir < 0), 2.9); // between sessions the flute plays on its own
    } else {
      bellTone(musicGain, f * 2, 0.05, 3.5, t, [[1, 1], [2.0, 0.3], [3.01, 0.12]]);
    }
  }

  // ---------------- breathing: phases, and how steady it is
  let breathing = false, inAt = -99, cycles = 0, steady = 0, headMove = 0, phaseAt = 0, phaseName = '';
  const lens = { 'Breathe In': 4, 'Breathe Out': 4, Hold: 4 };
  const lastQ = new THREE.Quaternion(), q = new THREE.Quaternion();
  // breath phase: 'intro' | 'Breathe In' | 'Hold' | 'Breathe Out' | 'done'
  function phase(name) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (lens[phaseName] !== undefined && t - phaseAt > 0.5) lens[phaseName] = Math.min(10, t - phaseAt); // learn this exercise's timing
    phaseAt = t; phaseName = name;
    dir = name === 'Breathe In' ? 1 : name === 'Breathe Out' ? -1 : 0;
    if (name === 'Breathe In') { bowl(); cycles = t - inAt < 30 ? cycles + 1 : 1; inAt = t; }
    if (name === 'Breathe Out') {
      gust(0.8, 0, 1); // down the path, with the petals
      if (Math.random() < 0.6) lapSwell();
      const len = lens['Breathe Out'];
      // the flute breathes out with you (and rests while you breathe in)
      if (steady > 0.65 && len >= 5) { fluteNote(fluteStep(true), len * 0.55); fluteNote(fluteStep(true), len * 0.45, t + len * 0.52); }
      else fluteNote(fluteStep(true), len * 0.95);
    }
  }

  let birdT = 3, chimeT = 9, noteT = 0, padT = 0, gustT = 4, plopT = 12, farT = 25;
  function update(dt, breath = 0, isBreathing = false) {
    // the basin's drop keeps the garden's own clock (same dt), so the plink lands with the ripple
    const was = dropT % DRIP.every; dropT += dt; const now0 = dropT % DRIP.every;
    const dripNow = (was < DRIP.at && now0 >= DRIP.at) || (now0 < was && (DRIP.at > was || DRIP.at <= now0));
    if (!ctx) return;
    if (dripNow) drip();
    breathing = isBreathing;
    const s = S(), now = ctx.currentTime;
    // steady: breaths keep coming in rhythm, and the head stays fairly calm
    camera.getWorldQuaternion(q);
    const turn = dt > 0 ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(lastQ)))) / dt : 0; lastQ.copy(q);
    headMove += (Math.min(turn, 3) - headMove) * Math.min(1, dt * 1.5);
    const calm = THREE.MathUtils.clamp(1 - (headMove - 0.2) / 0.8, 0, 1);
    if (!breathing || now - inAt > 30) cycles = 0;
    const target = breathing ? Math.min(1, cycles / 4) * (0.35 + 0.65 * calm) : 0;
    steady += (target - steady) * Math.min(1, dt / (target > steady ? 4 : 1.5));
    const pres = track === 'flute' ? 0.5 + 0.5 * steady : FLUTE_LAYER ? Math.pow(steady, 1.3) : 0;
    if (pres > 0 && !fl.live) { fl.live = true; fl.presence.connect(fl.out); }
    if (fl.live) fl.presence.gain.setTargetAtTime(pres, now, 0.3);

    birdT -= dt;
    if (birdT < 0) {
      birdT = (2 + Math.random() * 6) / Math.max(0.15, s.birds);
      const out = trees[Math.floor(Math.random() * trees.length)], r = Math.random();
      if (Math.random() < rainOn * 0.6) return; // most birds shelter while it rains
      if (r < s.warbler * 0.12) { if (on.warbler) warbler(out); } else if (r < s.warbler * 0.12 + s.dove * 0.1) { if (on.dove) dove(trees[2 + Math.floor(Math.random() * 2)]); } else if (Math.random() < s.birds && on.chirps) chirp(out);
    }
    chimeT -= dt; if (chimeT < 0) { chimeT = (12 + Math.random() * 16) / S().wind; chime(); }
    gustT -= dt; if (gustT < 0) { gustT = 6 + Math.random() * 12; gust(rnd(0.2, 0.7), rnd(-1, 1), rnd(-1, 1)); }
    plopT -= dt; if (plopT < 0) { plopT = 14 + Math.random() * 26; plop(); }
    farT -= dt; if (farT < 0) { farT = 45 + Math.random() * 50; if (on.farbell) bonsho(farOut, 73, 0.12, 12); }
    const beat = track === 'flute' ? 3.4 : track === 'bells' ? 1.8 : 1.2;
    noteT -= dt;
    if (noteT < 0) {
      noteT = beat * (Math.random() < 0.3 ? 2 : 1);
      if (track !== 'flute' || !breathing) { if (Math.random() < (track === 'koto' ? 0.8 : 0.9)) note(); }
    }
    padT -= dt;
    if (padT < 0) { padT = 9.6; chord = (chord + 1) % CHORDS.length; padOsc.forEach((o, i) => o.frequency.setTargetAtTime(hz(CHORDS[chord][i] - 12), now, 1.2)); }
    padFilter.frequency.setTargetAtTime(500 + breath * 700, now, 0.4);
    padGain.gain.setTargetAtTime(0.04 + breath * 0.03, now, 0.5);
  }

  // ---------------- soft rain: built the first time it is needed, then faded in and out
  let rainOn = 0, rainG = null; // rainG: one fader per rain emitter, all moved together
  // drops on leaves and the deck: lots of tiny soft taps, thicker and thinner in little waves
  const patterBuf = (sec) => buffer(sec, (d, sr) => {
    let t = 0;
    while (t < sec) {
      t += -Math.log(1 - Math.random()) / (140 + 120 * Math.sin(t * 0.9) * Math.sin(t * 0.31 + 2));
      const s0 = Math.floor(t * sr), len = Math.floor(sr * rnd(0.002, 0.007)), a = Math.pow(Math.random(), 2.5);
      let lp = 0; const k = rnd(0.2, 0.6);
      for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * k; d[(s0 + i) % d.length] += lp * a * Math.exp(-5 * i / len); }
    }
    normalize(d, 0.7);
  });
  // drops landing on the pond: a few small bubbles, each a quick tone that rises (quieter, sparser cousin of the trickle)
  const plinkBuf = (sec) => buffer(sec, (d, sr) => {
    let t = 0;
    while (t < sec) {
      t += -Math.log(1 - Math.random()) / 7;
      const f = 900 * Math.pow(2, Math.random() * 1.6), dur = 0.012 + 18 / f, a = 0.15 + Math.pow(Math.random(), 2) * 0.5;
      const s0 = Math.floor(t * sr), len = Math.floor(dur * 1.3 * sr); let ph = 0;
      for (let k = 0; k < len; k++) { const tt = k / sr; ph += 2 * Math.PI * f * (1 + 0.8 * tt / dur) / sr; d[(s0 + k) % d.length] += Math.sin(ph) * a * Math.exp(-5 * tt / dur) * Math.min(1, tt * 2000); }
    }
    normalize(d, 0.6);
  });
  function rainStart() {
    rainG = [];
    const fader = (out) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); rainG.push(g); return g; };
    const hiss = noise(6.3, 'white'), patter = patterBuf(7.1);
    // all round you, but kept in front and to the sides like the rest of the garden
    for (const [i, p] of [[-9, 3, -6], [9, 3, -6], [0, 4, -12]].entries()) {
      const out = emitter(p, 14, 0.5, { wet: 0.25, hrtf: false });
      const g = fader(out);
      const h = ctx.createBiquadFilter(); h.type = 'bandpass'; h.frequency.value = 2600 + i * 500; h.Q.value = 0.35; h.connect(g); loop(hiss, h, 0.07, 0.9 + i * 0.07);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(g); loop(patter, lp, 0.32, 0.85 + i * 0.12);
    }
    const pg = fader(emitter(POND, 3, 0.5, { wet: 0.3 }));
    loop(plinkBuf(9.7), pg, 0.5); loop(plinkBuf(8.3), pg, 0.35, 1.2);
  }
  function setRain(v) {
    rainOn = v;
    if (!ctx) return;
    if (!rainG) { if (!v) return; rainStart(); }
    for (const g of rainG) g.gain.setTargetAtTime(v, ctx.currentTime, v ? 1.6 : 1.1);
  }

  function applySeason() {
    if (!ctx) return;
    const s = S(), t = ctx.currentTime;
    crickG.gain.setTargetAtTime(0.5 * s.crickets, t, 1);
    breezeG.gain.setTargetAtTime(0.05 * s.wind, t, 1);
    leafGains.forEach(g => g.gain.setTargetAtTime(0.07 * s.leaves, t, 1));
    leafTone.forEach((f, i) => f.frequency.setTargetAtTime(3200 * (0.85 + i * 0.05) * s.bright, t, 1));
  }
  function setMix(n, m) {
    nature = n; music = m;
    if (!ctx) return;
    for (const e of buses.nature) e.g.gain.setTargetAtTime(n * e.level, ctx.currentTime, 0.1);
    for (const e of buses.music) e.g.gain.setTargetAtTime(m * e.level, ctx.currentTime, 0.1);
  }
  return {
    start, update, setMix, phase, bell, mark, gust, gong, setRain, cue,
    // the page is hidden or the headset is asleep: hold every sound, and pick it up again on return
    sleep(v) { if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    setTrack: (t) => { track = t; },
    setSeason: (s) => { season = s; applySeason(); },
    get started() { return started; }, get steady() { return steady; },
    // Test Tools > Sound Layers
    toggleLayer(id) {
      const many = id === 'all' || id === 'none' || id === 'default', ids = many ? LAYERS.map(l => l[0]) : [id];
      for (const k of ids) {
        if (!(k in on)) continue;
        on[k] = id === 'all' ? true : id === 'none' ? false : id === 'default' ? !DEFAULT_OFF.includes(k) : !on[k];
        for (const { g, dest } of layerNodes[k] || []) {
          if (on[k]) g.connect(dest); else setTimeout(() => { if (!on[k]) try { g.disconnect(dest); } catch (e) {} }, 400); // unplug once it has faded
          g.gain.setTargetAtTime(on[k] ? 1 : 0, ctx.currentTime, 0.05);
        }
      }
    },
    layersView() {
      const items = LAYERS.map(([id, name], i) => ({ id: 'snd:' + id, x: 32 + (i % 4) * 244, y: 150 + Math.floor(i / 4) * 88, w: 230, h: 72, label: name, sub: on[id] ? 'On' : 'Off', state: on[id] ? 'on' : 'off', big: 26 }));
      items.push({ id: 'snd:all', x: 32, y: 560, w: 190, h: 70, label: 'All On', state: 'off', big: 26 });
      items.push({ id: 'snd:none', x: 234, y: 560, w: 190, h: 70, label: 'All Off', state: 'off', big: 26 });
      items.push({ id: 'snd:default', x: 436, y: 560, w: 190, h: 70, label: 'Normal Mix', state: 'off', big: 24 });
      items.push({ id: 'snd:back', x: 642, y: 560, w: 350, h: 70, label: 'Back', state: 'go', big: 30 });
      return { title: 'Sound Layers', lines: [['Tap A Sound To Turn It On Or Off. Not Saved.', 118, 24]], items };
    },
  };
}
