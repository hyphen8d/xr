// Xeno's voice and every sound on the ship, all made with Web Audio (no sound files, no imports, nothing saved).
// The voice is a small throat: a buzzing tone shaped by two moving "mouth" filters. As the beast grows
// the tone drops, the throat gets longer and everything it says gets slower.
//
//   import { XenoAudio as Snd } from './audio.js';
//   Snd.init(camera)         inside the Start / Enter VR click; safe to call again
//   Snd.update(dt)           every frame
//   Snd.follow(headObject)   the voice and purr come from there
//   Snd.setGrowth(0..1)      0 hatchling .. 1 giant
//   Snd.say(mood)            the keys of MOODS below; returns how many seconds it lasts. A new one replaces the old
//   Snd.mouth                how open its mouth is right now, 0..1
//   Snd.pet(speed 0..1)      each frame while a hand strokes it: purr and brushing, which fade by themselves
//   Snd.play(name, { at, vol, pitch, power })   the keys of SOUNDS below. at = Object3D or Vector3, power 0..1
//   Snd.ship(0..1)  Snd.setLevels({ voice, sfx, ship })  Snd.getLevels()  Snd.pause(bool)
// Everything is silent and safe before init(), and unknown names do nothing.

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, +v || 0));
const mix = (a, b, t) => a + (b - a) * t;
const geo = (a, b, t) => a * Math.pow(b / a, t); // like mix, but even steps in pitch

// the voice: p = pitch, o = mouth open, a = loudness, each a list of [time 0..1, value].
// d seconds, vib = [wobbles per second, depth], rough = growl, air = breathiness, twin = its second, higher throat
const SAY = {
  happy:     { d: 0.24, times: 2, p: [[0, 0.95], [0.25, 1.5], [1, 1]], o: [[0, 0.3], [0.3, 1], [1, 0.4]], a: [[0, 0], [0.07, 1], [0.45, 0.7], [1, 0]], rough: 0.25, air: 0.3, twin: 0.2, vol: 1.7 },
  excited:   { d: 0.17, times: 4, p: [[0, 1.2], [0.4, 1.75], [1, 1.4]], o: [[0, 0.3], [0.4, 0.9], [1, 0.4]], a: [[0, 0], [0.12, 1], [0.6, 0.7], [1, 0]], twin: 0.25, vol: 1.4 },
  greet:     { d: 0.8,  p: [[0, 1.1], [0.2, 0.95], [0.55, 1.6], [0.85, 2], [1, 1.75]], o: [[0, 0.2], [0.6, 0.9], [1, 0.5]], a: [[0, 0], [0.08, 0.9], [0.25, 0.5], [0.8, 1], [1, 0]], vib: [15, 0.08], twin: 0.35, vol: 1.15 },
  curious:   { d: 0.55, p: [[0, 1.05], [0.35, 0.95], [1, 1.9]], o: [[0, 0.15], [0.5, 0.35], [1, 0.85]], a: [[0, 0], [0.15, 0.8], [0.8, 1], [1, 0]], twin: 0.2, vol: 1.2 },
  surprised: { d: 0.3,  p: [[0, 1.1], [0.3, 2.1], [1, 1.9]], o: [[0, 0.1], [0.3, 1], [1, 0.8]], a: [[0, 0], [0.1, 1], [0.6, 0.6], [1, 0]], air: 0.3, twin: 0.2, vol: 1.3 },
  sulky:     { d: 1,    p: [[0, 1.1], [0.2, 1.35], [0.6, 1.05], [1, 0.75]], o: [[0, 0.05], [0.3, 0.35], [1, 0.05]], a: [[0, 0], [0.15, 0.9], [0.6, 0.8], [1, 0]], vib: [6, 0.02], air: 0.35, vol: 1 },
  call:      { d: 0.45, times: 2, p: [[0, 1], [0.4, 1.7], [1, 1.35]], o: [[0, 0.2], [0.4, 1], [1, 0.5]], a: [[0, 0], [0.15, 1], [0.7, 0.8], [1, 0]], twin: 0.3, vol: 1.25 },
  yum:       { d: 0.6,  p: [[0, 1], [0.3, 1.3], [0.55, 1.1], [1, 1.45]], o: [[0, 0.02], [0.5, 0.25], [0.8, 0.6], [1, 0.1]], a: [[0, 0], [0.2, 1], [0.55, 0.6], [0.8, 1], [1, 0]], vib: [9, 0.02], vol: 0.95 },
  love:      { d: 1.1,  p: [[0, 0.95], [0.3, 1.25], [0.6, 1.15], [1, 0.85]], o: [[0, 0.03], [0.4, 0.35], [1, 0.03]], a: [[0, 0], [0.25, 1], [0.6, 0.8], [1, 0]], vib: [22, 0.03], air: 0.25, twin: 0.12, vol: 0.9 },
  proud:     { d: 0.7,  p: [[0, 0.9], [0.25, 1.3], [0.5, 1.2], [1, 1.6]], o: [[0, 0.2], [0.3, 0.8], [1, 0.9]], a: [[0, 0], [0.1, 1], [0.4, 0.6], [0.7, 1], [1, 0]], rough: 0.15, twin: 0.45, vol: 1.2 },
  sleepy:    { d: 0.95, p: [[0, 0.95], [0.4, 1.05], [1, 0.7]], o: [[0, 0.02], [0.4, 0.15], [1, 0.02]], a: [[0, 0], [0.3, 1], [1, 0]], air: 0.5, vol: 0.75 },
  murmur:    { d: 0.3,  times: 2, p: [[0, 1], [0.5, 1.15], [1, 0.95]], o: [[0, 0.03], [0.5, 0.15], [1, 0.03]], a: [[0, 0], [0.3, 1], [1, 0]], air: 0.2, vol: 0.55 },
  yawn:      { d: 1.5,  p: [[0, 0.9], [0.35, 1.5], [0.6, 1.3], [1, 0.65]], o: [[0, 0.1], [0.35, 1], [0.65, 0.9], [1, 0.05]], a: [[0, 0], [0.3, 0.8], [0.6, 0.9], [1, 0]], air: 0.9, vol: 1.1 },
  growl:     { d: 0.75, p: [[0, 0.7], [0.3, 0.85], [0.7, 0.78], [1, 0.95]], o: [[0, 0.1], [0.5, 0.3], [1, 0.15]], a: [[0, 0], [0.15, 0.9], [0.8, 0.8], [1, 0]], vib: [11, 0.03], rough: 0.9, air: 0.35, twin: 0.2, vol: 1.1 },
  roar:      { d: 1.25, p: [[0, 0.85], [0.2, 1.35], [0.6, 1.2], [0.85, 1.05], [1, 1.3]], o: [[0, 0.2], [0.2, 0.9], [0.6, 1], [1, 0.4]], a: [[0, 0], [0.12, 0.9], [0.6, 1], [1, 0]], vib: [6, 0.02], rough: 0.5, air: 0.6, twin: 0.4, vol: 1.7 },
};

// the ship's slow chords (Hz), kept low and soft
const CHORDS = [[73.4, 146.8, 220, 277.2, 329.6], [61.7, 123.5, 185, 220, 293.7], [98, 146.8, 196, 246.9, 277.2], [82.4, 123.5, 164.8, 246.9, 293.7]];
const BELLS = [440, 554.4, 659.3, 740, 880, 1108.7]; // rewards ring in the same key as the chords

function createAudio() {
  let ctx = null, master, room, deck, noiseBuf, brownBuf, purr, rub, hum, throat, throatOut;
  let size = 0, talk = null, head = null, cam = null, stroke = 0, purring = 0, nextChord = 0, chord = 0, nextBlip = 0, paused = false, shipLevel = 1;
  let tune = 1; // the pitch asked for in play(), used by note() and puff()
  const levels = { voice: 0.9, sfx: 0.8, ship: 0.8 }, bus = {}, live = [];

  // ---------------- small parts
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  function filter(type, freq, q, to) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; if (to) f.connect(to); return f; }
  function osc(type, freq, to) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(to); return o; }
  function hiss(to, buf = noiseBuf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); return s; }
  const ease = (param, v, tc = 0.08) => param.setTargetAtTime(v, ctx.currentTime, tc);
  function panner(to, model) {
    const p = ctx.createPanner(); p.panningModel = model; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = 0.8; p.connect(to); return p;
  }
  function place(p, v) {
    if (v?.matrixWorld) { const m = v.matrixWorld.elements; v = { x: m[12], y: m[13], z: m[14] }; } // an object in the scene
    if (!v || !Number.isFinite(v.x + v.y + v.z)) return;
    if (p.positionX) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; } else p.setPosition(v.x, v.y, v.z);
  }
  // where a one-off sound goes: its place in the room (or straight to the ears), tidied away after dur seconds
  function spot(o, dur, to = bus.sfx) {
    let out = to;
    if (o.at && to === bus.sfx) { out = panner(to, 'equalpower'); place(out, o.at); }
    const g = gain((o.vol ?? 1) * (to === bus.sfx ? 1.8 : 1), out);
    live.push({ end: ctx.currentTime + dur + 0.3, nodes: out === to ? [g] : [g, out] });
    return g;
  }
  function tidy() {
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end < ctx.currentTime) { for (const n of live[i].nodes) n.disconnect(); live.splice(i, 1); }
  }
  // a note: quick start, then dies away. f1 = the pitch it slides to
  function note(to, type, f0, f1, dur, vol, wait = 0, attack = 0.006) {
    f0 *= tune; f1 *= tune;
    const t = ctx.currentTime + wait, g = gain(0, to), o = osc(type, f0, g);
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    o.start(t); o.stop(t + attack + dur + 0.02);
  }
  // a puff of noise through a filter that slides from f0 to f1
  function puff(to, type, f0, f1, dur, vol, wait = 0, q = 1, attack = 0.004) {
    f0 *= tune; f1 *= tune;
    const t = ctx.currentTime + wait, g = gain(0, to), f = filter(type, f0, q, g), s = hiss(f);
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    s.start(t, rnd(0, 1.5)); s.stop(t + attack + dur + 0.02);
  }
  // a glassy bell: crystals and rewards
  function bell(to, f, dur, vol, wait = 0) {
    note(to, 'sine', f, f, dur, vol, wait); note(to, 'sine', f * 2.01, f * 2.01, dur * 0.6, vol * 0.35, wait); note(to, 'sine', f * 3.93, f * 3.93, dur * 0.25, vol * 0.15, wait);
  }

  // ---------------- the voice
  function at(points, t) {
    for (let i = 1; i < points.length; i++) if (t <= points[i][0]) {
      const [t0, v0] = points[i - 1], [t1, v1] = points[i], k = (t - t0) / (t1 - t0); return mix(v0, v1, k * k * (3 - 2 * k));
    }
    return points[points.length - 1][1];
  }
  function hush() { // one mouth, so a new word cuts off the old one (softly)
    if (!talk) return;
    const now = ctx.currentTime;
    if (now < talk.end) { talk.gate.gain.setTargetAtTime(0, now, 0.02); for (const s of talk.src) s.stop(now + 0.15); }
    talk = null;
  }
  function speak(w, o) {
    const sz = size, times = w.times || 1, lift = rnd(0.94, 1.07), slow = 1 + sz * 0.8;
    const one = w.d * slow * rnd(0.93, 1.08), step = one * 1.12, dur = step * (times - 1) + one, n = Math.max(8, Math.ceil(dur * 200));
    const base = geo(350, 78, sz) * lift * o.pitch, reach = geo(1.3, 0.55, sz), vib = w.vib || [0, 0], rough = (w.rough || 0) * (0.3 + 0.7 * sz);
    const pitch = new Float32Array(n), hi = new Float32Array(n), loud = new Float32Array(n), f1 = new Float32Array(n), f2 = new Float32Array(n), growlHz = geo(42, 23, sz);
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1) * dur, k = Math.min(times - 1, Math.floor(s / step)), t = Math.min(1, (s - k * step) / one), open = at(w.o, t);
      pitch[i] = base * at(w.p, t) * (1 + k * 0.09) * (1 + vib[1] * Math.sin(6.283 * vib[0] / slow * s)) * (1 + rnd(-0.004, 0.004));
      hi[i] = pitch[i] * 1.5;
      loud[i] = at(w.a, t) * (1 - rough * (0.5 + 0.5 * Math.sin(6.283 * growlHz * s)));
      f1[i] = mix(320, 900, open) * reach; f2[i] = mix(950, 2100, open) * reach;
    }
    loud[n - 1] = 0;
    hush();
    const t0 = ctx.currentTime + 0.01, gate = gain(w.vol * o.vol * geo(0.8, 1.25, sz), throat), amp = gain(0, gate);
    const a = filter('bandpass', 500, 2.2, gain(1.5, amp)), b = filter('bandpass', 1500, 3, gain(0.9, amp)), body = filter('lowpass', geo(900, 420, sz), 0.5, gain(0.4, amp));
    const src = [], tone = gain(0.5);
    for (const f of [a, b, body]) tone.connect(f);
    const add = (type, level, curve, cents) => { const s = osc(type, base, gain(level, tone)); s.detune.value = cents; s.frequency.setValueCurveAtTime(curve, t0, dur); src.push(s); };
    add('sawtooth', 0.5, pitch, 0); add('triangle', 0.6, pitch, 9);
    if (w.twin) add('sawtooth', 0.4 * w.twin, hi, -5);
    if (w.air) { const g = gain(w.air * 0.45); g.connect(a); g.connect(b); src.push(hiss(g)); }
    a.frequency.setValueCurveAtTime(f1, t0, dur); b.frequency.setValueCurveAtTime(f2, t0, dur); amp.gain.setValueCurveAtTime(loud, t0, dur);
    for (const s of src) { s.start(t0); s.stop(t0 + dur + 0.02); }
    live.push({ end: t0 + dur + 0.3, nodes: [gate] });
    talk = { gate, src, start: t0, end: t0 + dur, loud };
    return dur;
  }

  // mouth noises that are not a tone: keeps snd.mouth moving, shape(0..1) = how open
  function mouthing(dur, shape) {
    hush();
    const loud = Float32Array.from({ length: 64 }, (_, i) => shape(i / 64));
    talk = { gate: gain(1, throat), src: [], start: ctx.currentTime, end: ctx.currentTime + dur, loud };
    live.push({ end: talk.end + 0.3, nodes: [talk.gate] });
    return talk.gate;
  }
  const deep = (small, big) => geo(small, big, size) * rnd(0.94, 1.06); // a number that shrinks as it grows
  function munch(g) { // juicy crunch, then a chew or two
    const k = deep(1.25, 0.6), gap = mix(0.17, 0.3, size);
    for (let i = 0; i < 3; i++) {
      const v = i ? 0.8 : 1.5;
      note(g, 'sine', 260 * k, 110 * k, 0.09, v * 0.5, i * gap); puff(g, 'bandpass', 1500 * k, 700 * k, 0.07, v, i * gap, 1.2);
      for (let c = 0; c < 4; c++) puff(g, 'bandpass', rnd(1800, 3400) * k, 1500 * k, 0.018, v * 0.6, i * gap + rnd(0.01, 0.08), 3);
    }
    return gap * 3;
  }
  // everything it can say: the tones in SAY, plus these
  const MOODS = {
    ...Object.fromEntries(Object.entries(SAY).map(([k, w]) => [k, (o) => speak(w, o)])),
    eat: () => { const d = mix(0.17, 0.3, size) * 3; munch(mouthing(d, (t) => Math.abs(Math.cos(t * 3 * Math.PI)) * 0.8)); return d; },
    snore: () => { // in through the nose, then a soft flutter out
      const k = deep(1.2, 0.55), d = mix(0.6, 1.1, size), n = Math.round(d * 20), g = mouthing(d * 2, (t) => (t > 0.5 ? 0.3 * Math.sin(Math.PI * (t - 0.5) * 2) : 0));
      puff(g, 'bandpass', 420 * k, 640 * k, d * 0.5, 0.6, 0, 3, d * 0.4);
      for (let i = 0; i < n; i++) puff(g, 'bandpass', 300 * k, 240 * k, 0.045, 0.9 * Math.sin(Math.PI * (i + 1) / (n + 1)), d + i * d / n, 3);
      note(g, 'triangle', 190 * k, 150 * k, d * 0.7, 0.2, d, d * 0.3);
      return d * 2;
    },
    roar: (o) => {
      if (size > 0.4) { const g = spot({ vol: o.vol }, 2.4, throat); note(g, 'sine', 62, 44, 1.6, 0.35 * size, 0.1, 0.3); } // a big chest you can feel
      return speak(SAY.roar, o);
    },
  };

  // ---------------- every other sound by name. o = { at, vol, power }
  const SOUNDS = {
    eggTap(o) { const g = spot(o, 0.7); note(g, 'triangle', 520, 380, 0.05, 0.5); puff(g, 'bandpass', 1900, 1200, 0.02, 0.6, 0, 2); note(g, 'sine', 210, 190, 0.25, 0.4); note(g, 'triangle', 460, 420, 0.04, 0.2 * o.power, 0.28); }, // something taps back
    eggWobble(o) { const g = spot(o, 1.4), k = 1 + o.power * 0.5, v = mix(0.35, 0.8, o.power); for (const [w, b] of [[0, 1], [0.2, 0.7]]) { note(g, 'sine', 95 * k, 62 * k, 0.24, v * b * 0.7, w, 0.02); note(g, 'triangle', 190 * k, 125 * k, 0.16, v * b * 0.4, w, 0.02); } note(g, 'sine', 330 * k, 330 * k, 0.8, 0.12 * o.power, 0.05, 0.2); },
    eggCrack(o) { const g = spot(o, 0.6), n = 5 + Math.round(o.power * 6); puff(g, 'bandpass', 2400, 900, 0.05, 1.8, 0, 1.5); note(g, 'triangle', 420, 180, 0.06, 0.4); for (let i = 0; i < n; i++) puff(g, 'bandpass', rnd(1800, 4200), 1600, 0.014, rnd(0.5, 1.2), rnd(0.02, 0.28), 4); },
    hatch(o) {
      const g = spot(o, 3.5);
      puff(g, 'bandpass', 1900, 500, 0.18, 0.9, 0, 0.9); note(g, 'sine', 180, 70, 0.3, 0.6);
      for (let i = 0; i < 14; i++) puff(g, 'bandpass', rnd(1500, 4000), 1300, 0.02, rnd(0.2, 0.5), rnd(0.03, 0.6), 4);
      BELLS.forEach((f, i) => bell(g, f, 1.3, 0.13, 0.25 + i * 0.09)); puff(g, 'bandpass', 700, 2600, 1, 0.12, 0.2, 0.8, 0.4);
    },

    foodPop(o) { const g = spot(o, 0.5); note(g, 'sine', 260, 620, 0.07, 0.6); puff(g, 'bandpass', 1500, 2600, 0.04, 0.5, 0.05, 1.5); note(g, 'triangle', 620, 540, 0.12, 0.3, 0.06); },
    stretch(o) { const g = spot(o, 0.7); note(g, 'triangle', 170, 330, 0.3, 0.2, 0, 0.05); for (let i = 0; i < 5; i++) puff(g, 'bandpass', 700 + i * 130, 900 + i * 130, 0.02, 0.22, i * 0.055, 5); }, // a stem that doesn't want to let go
    crunch(o) { const g = spot(o, 0.6), k = deep(1.2, 0.65), v = mix(0.6, 1.3, o.power); puff(g, 'bandpass', 2600 * k, 900 * k, 0.05, v * 1.2, 0, 1); note(g, 'sine', 300 * k, 95 * k, 0.1, v * 0.5); for (let i = 0; i < 8; i++) puff(g, 'bandpass', rnd(1700, 4200) * k, 1500 * k, 0.014, v * rnd(0.4, 0.9), rnd(0.01, 0.15), 4); for (let i = 0; i < 4; i++) bell(g, BELLS[2 + i] * 2, 0.25, 0.035 * v, 0.06 + i * 0.045); }, // the shell of a fruit, and drops of light
    lick(o) { const g = spot(o, 0.7), k = deep(1.2, 0.6); puff(g, 'bandpass', 600 * k, 1500 * k, 0.24, 0.4, 0, 2.2, 0.06); note(g, 'sine', 240 * k, 480 * k, 0.07, 0.2, 0.26); puff(g, 'bandpass', 1800 * k, 1100 * k, 0.02, 0.4, 0.3, 2); },
    munch(o) { munch(spot(o, 1.2)); },
    gulp(o) { const g = spot(o, 0.7), k = deep(1.2, 0.55); note(g, 'sine', 330 * k, 130 * k, 0.12, 0.4); note(g, 'sine', 150 * k, 420 * k, 0.13, 0.35, 0.13); puff(g, 'lowpass', 500 * k, 250 * k, 0.1, 0.2, 0.1); },
    glow(o) { const g = spot(o, 2.6); [220, 277.2, 329.6, 440].forEach((f, i) => note(g, 'triangle', f, f, 1.1, 0.1, i * 0.12, 0.45)); bell(g, 880, 1, 0.05, 0.7); }, // its dinner turns into light
    crystal(o) { const g = spot(o, 1.6), f = BELLS[Math.floor(rnd(0, 5))]; note(g, 'sine', f * 0.5, f, 0.05, 0.2); bell(g, f, 1.1, 0.22, 0.04); bell(g, f * 1.5, 0.8, 0.08, 0.12); },
    crystalGet(o) { const g = spot(o, 1.4); puff(g, 'bandpass', 2600, 2200, 0.015, 0.3, 0, 3); bell(g, 659.3, 0.5, 0.2); bell(g, 880, 0.9, 0.2, 0.09); },

    step(o) { const g = spot(o, 0.5), v = mix(0.35, 0.9, size) * mix(0.5, 1, o.power); note(g, 'sine', deep(210, 85), deep(120, 42), mix(0.05, 0.2, size), v); puff(g, 'lowpass', deep(1600, 480), deep(700, 180), mix(0.03, 0.12, size), v * 0.7); if (size < 0.6) puff(g, 'highpass', 3200, 2600, 0.012, 0.05, 0.01); },
    land(o) { const g = spot(o, 0.8), v = mix(0.35, 1, size); note(g, 'sine', deep(190, 90), deep(90, 36), mix(0.12, 0.4, size), v); puff(g, 'lowpass', deep(1300, 600), 160, mix(0.08, 0.3, size), v * 0.7); },
    dig(o) { const g = spot(o, 0.6), k = deep(1.2, 0.6); for (let i = 0; i < 3; i++) puff(g, 'bandpass', rnd(700, 1100) * k, 420 * k, 0.09, 0.55 * o.power, i * 0.05, 0.9, 0.02); },
    brush(o) { const g = spot(o, 0.4); puff(g, 'bandpass', rnd(1500, 2400), 900, 0.08, 0.35, 0, 0.8, 0.02); },
    clap(o) { const g = spot(o, 1.3), k = deep(1.1, 0.8); for (const w of [0, 0.011, 0.02]) puff(g, 'bandpass', 1500 * k, 1000 * k, 0.03, 1.8, w, 0.9); puff(g, 'highpass', 2600, 2000, 0.05, 0.5, 0.02); note(g, 'sine', 230 * k, 110 * k, 0.08, 0.7); bell(g, 1318.5, 0.8, 0.12, 0.05); bell(g, 1760, 0.9, 0.1, 0.12); }, // a high five that lands
    grab(o) { const g = spot(o, 0.4); puff(g, 'bandpass', 900, 1500, 0.05, 0.4, 0, 1.2); note(g, 'triangle', 330, 440, 0.09, 0.35); },
    throw(o) { const g = spot(o, 0.7); puff(g, 'bandpass', 500, mix(1100, 2200, o.power), 0.26, mix(0.4, 0.8, o.power), 0, 1.4, 0.06); note(g, 'sine', 300, 520, 0.25, 0.16, 0.02, 0.05); },
    bounce(o) { const g = spot(o, 0.6), v = mix(0.12, 0.75, o.power), k = rnd(0.96, 1.05); note(g, 'sine', 330 * k, 210 * k, 0.16, v); note(g, 'triangle', 660 * k, 590 * k, 0.1, v * 0.35); puff(g, 'lowpass', 1400, 400, 0.03, v * 0.6); },
    catch(o) { const g = spot(o, 0.7); puff(g, 'lowpass', 1200, 300, 0.06, 0.7); note(g, 'triangle', 440, 440, 0.1, 0.35); note(g, 'triangle', 659, 659, 0.22, 0.35, 0.07); },
    tug(o) { const g = spot(o, 0.4), v = mix(0.05, 0.28, o.power); note(g, 'sine', 147, 150, 0.24, v, 0, 0.06); note(g, 'triangle', 220, 224, 0.24, v * 0.5, 0, 0.06); note(g, 'sine', 441, 446, 0.2, v * 0.25 * o.power, 0, 0.05); }, // the ribbon hums
    tugEnd(o) { const g = spot(o, 1.6); note(g, 'triangle', 220, 880, 0.12, 0.45); puff(g, 'bandpass', 900, 3200, 0.16, 0.6, 0, 1); BELLS.slice(0, 3 + Math.round(o.power * 3)).forEach((f, i) => bell(g, f, 0.7, 0.14, 0.08 + i * 0.05)); }, // and one of them loses hold
    glint(o) { const g = spot(o, 1.3); puff(g, 'bandpass', 3000, 1800, 0.05, 0.35, 0, 2); bell(g, 554.4, 0.9, 0.26); bell(g, 831.6, 0.6, 0.1, 0.05); }, // light under a paw
    fizzle(o) { const g = spot(o, 0.9); note(g, 'triangle', 620, 170, 0.45, 0.22); for (let i = 0; i < 4; i++) puff(g, 'bandpass', rnd(1800, 3200), 700, 0.05, 0.3, 0.05 + i * 0.09, 2); },
    drop(o) { const g = spot(o, 0.5); note(g, 'sine', 240, 150, 0.12, 0.5); puff(g, 'lowpass', 1000, 300, 0.05, 0.5); },
    hop(o) { const g = spot(o, 0.5); note(g, 'sine', deep(240, 90), deep(420, 150), 0.14, mix(0.25, 0.5, size), 0, 0.03); puff(g, 'bandpass', deep(1200, 500), deep(1800, 800), 0.12, 0.2, 0, 1, 0.03); },
    sniff(o) { const g = spot(o, 1), k = deep(1.3, 0.6), n = 2 + Math.floor(rnd(0, 2)); for (let i = 0; i < n; i++) puff(g, 'bandpass', 1300 * k, 2300 * k, 0.07, 0.8, i * rnd(0.13, 0.17), 1.6, 0.035); },
    shake(o) { const g = spot(o, 1.2), gap = mix(0.06, 0.11, size); for (let i = 0; i < 8; i++) puff(g, 'bandpass', deep(1700, 700), deep(1100, 450), gap * 0.7, 0.7 * Math.sin(Math.PI * (i + 1) / 9), i * gap, 1, gap * 0.3); },

    // the stations on their way (moves.js): roots tugged out and dug in, little root steps, the toy stand's drift, the Maker's lift and landing
    uproot(o) { const g = spot(o, 0.6); puff(g, 'lowpass', 900, 260, 0.14, 0.5, 0, 0.8, 0.02); for (let i = 0; i < 4; i++) puff(g, 'bandpass', rnd(700, 1500), 500, 0.03, 0.35, 0.03 + i * rnd(0.025, 0.05), 2); note(g, 'sine', 150, 290, 0.1, 0.35, 0.08); },
    patter(o) { const g = spot(o, 0.3), k = rnd(0.85, 1.2); note(g, 'triangle', 300 * k, 190 * k, 0.045, 0.22); puff(g, 'bandpass', 1300 * k, 700, 0.025, 0.25, 0, 1.5); },
    waft(o) { const g = spot(o, 2); puff(g, 'bandpass', 380, 1000, 1.2, 0.2, 0, 1.2, 0.3); note(g, 'sine', 220, 330, 1.3, 0.1, 0, 0.3); note(g, 'triangle', 440, 554.4, 1.2, 0.04, 0.15, 0.4); },
    heave(o) { const g = spot(o, 2.4); note(g, 'triangle', 55, 98, 1.7, 0.45, 0, 0.35); note(g, 'sine', 110, 196, 1.7, 0.3, 0, 0.4); note(g, 'triangle', 220.5, 293.7, 1.5, 0.06, 0.2, 0.4); puff(g, 'lowpass', 300, 700, 1.4, 0.16, 0, 0.8, 0.4); },
    knock(o) { const g = spot(o, 0.5); for (const w of [0, 0.17]) { note(g, 'sine', 190, 120, 0.09, 0.4, w); puff(g, 'lowpass', 900, 300, 0.04, 0.35, w); } }, // someone under the hatch
    thump(o) { const g = spot(o, 1); note(g, 'sine', 105, 38, 0.34, 0.95); puff(g, 'lowpass', 700, 130, 0.16, 0.7); note(g, 'triangle', 392, 370, 0.22, 0.09, 0.02); note(g, 'triangle', 587, 560, 0.16, 0.05, 0.05); },
    unlock(o) { const g = spot(o, 2.2); [440, 554.4, 659.3, 880].forEach((f, i) => bell(g, f, i === 3 ? 1.4 : 0.5, 0.17, i * 0.1)); note(g, 'triangle', 220, 220, 1.2, 0.15, 0.3, 0.05); },
    gift(o) { const g = spot(o, 2); puff(g, 'bandpass', 600, 2400, 0.3, 0.3, 0, 1, 0.1); note(g, 'sine', 180, 520, 0.12, 0.35, 0.36); BELLS.forEach((f, i) => bell(g, f, 0.7, 0.11, 0.45 + i * 0.055)); },
    // his bunk (bunkfx.js): one tube of the wind chime, and one tooth of the music box. pitch 1 = A5; wait: so many seconds from now
    chime(o) { const g = spot(o, 3 + o.wait), v = 0.05 + 0.09 * o.power; note(g, 'sine', 880, 880, 2.4, v, o.wait); note(g, 'sine', 880 * 2.76, 880 * 2.75, 0.9, v * 0.4, o.wait); note(g, 'sine', 880 * 5.4, 880 * 5.4, 0.25, v * 0.15, o.wait); },
    tooth(o) { const g = spot(o, 1.7 + o.wait), v = 0.16 * o.power; note(g, 'sine', 880, 880, 1.4, v, o.wait, 0.003); note(g, 'triangle', 1760, 1760, 0.5, v * 0.22, o.wait, 0.002); note(g, 'sine', 880 * 4.1, 880 * 4.1, 0.09, v * 0.25, o.wait, 0.001); },
    button(o) { const g = spot(o, 0.4); note(g, 'triangle', 440, 440, 0.05, 0.25); note(g, 'sine', 659.3, 659.3, 0.12, 0.25, 0.04); },
    door(o) { const g = spot(o, 1.6); puff(g, 'bandpass', 2200, 700, 0.5, 0.35, 0, 0.8, 0.05); note(g, 'triangle', 90, 140, 0.6, 0.18, 0.05, 0.15); note(g, 'sine', 130, 65, 0.18, 0.35, 0.75); },
    ring(o) { const g = spot(o, 1.4), f = 392 * 2 ** (Math.round((o.power || 0) * 7) / 7); bell(g, f, 0.7, 0.16); bell(g, f * 1.5, 0.9, 0.1, 0.09); }, // a piece of the floor ring lights up, higher as it fills
    ringup(o) { const g = spot(o, 2.8); note(g, 'sine', 196, 784, 2.4, 0.14, 0, 0.5); note(g, 'triangle', 294, 1176, 2.4, 0.05, 0.2, 0.6); }, // the light of the whole ring lifts off
    sealed(o) { const g = spot(o, 3); [98, 146.8, 196, 293.7].forEach((f, i) => note(g, i ? 'sine' : 'triangle', f, f * 1.006, 2.8, 0.2 - i * 0.035, i * 0.22, 0.7)); }, // the door hums, and stays shut
    scan(o) { const g = spot(o, 1.6); note(g, 'sine', 330, 880, 0.5, 0.15, 0, 0.1); note(g, 'sine', 880, 330, 0.5, 0.15, 0.5, 0.1); for (let i = 0; i < 5; i++) note(g, 'triangle', 660, 660, 0.03, 0.12, 0.1 + i * 0.18); },
    grow(o) { // 3 seconds of rising, then it blooms
      const g = spot({ ...o, vol: o.vol * 0.45 }, 6.5), t = ctx.currentTime, f = filter('lowpass', 300, 0.8, g);
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3200, t + 3); f.frequency.exponentialRampToValueAtTime(700, t + 5.5);
      for (const n of [73.4, 110, 146.8, 220]) for (const c of [-7, 7]) {
        const e = gain(0, f), s = osc('sawtooth', n, e); s.detune.value = c;
        s.frequency.setValueAtTime(n, t); s.frequency.exponentialRampToValueAtTime(n * 2, t + 3);
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.12, t + 3); e.gain.exponentialRampToValueAtTime(0.0001, t + 5.5); s.start(t); s.stop(t + 5.6);
      }
      puff(g, 'bandpass', 300, 2400, 0.4, 0.3, 0, 1, 2.9);
      for (let i = 0; i < 12; i++) bell(g, BELLS[i % 6] * (i > 5 ? 1.5 : 1), 0.4, 0.05 + i * 0.006, 0.4 + 2.5 * Math.sqrt(i / 12));
      note(g, 'sine', 110, 42, 1.3, 0.8, 3); puff(g, 'lowpass', 1800, 200, 0.9, 0.4, 3);
      [293.7, 440, 554.4, 659.3, 880].forEach((n, i) => bell(g, n, 2.4, 0.2, 3 + i * 0.04));
    },
  };

  // ---------------- things that never stop: purr, breath, stroking, the ship
  function buildLoops() {
    // purr: a low buzz chopped into fast soft beats
    purr = { out: gain(0, throat), tone: filter('lowpass', 520, 0.7), chop: gain(0.5) };
    purr.tone.connect(purr.chop); purr.chop.connect(purr.out);
    purr.osc = osc('sawtooth', 110, gain(0.5, purr.tone)); const n = hiss(gain(0.9, purr.tone), brownBuf);
    purr.beat = osc('sine', 25, gain(0.5, purr.chop.gain));
    purr.swell = osc('sine', 0.45, gain(70, purr.tone.frequency)); // in, out, in, out
    // stroking: a soft brush, opened from update()
    rub = { out: gain(0, throat) }; rub.tone = filter('bandpass', 1500, 0.6, rub.out); const r = hiss(rub.tone);
    // ship: engine hum far below, air vents, and the slow chords (chordAt)
    hum = { tone: filter('lowpass', 900, 0.5, deck) };
    const h = [[55, 0.16], [110.3, 0.1], [164.6, 0.04], [220.5, 0.018]].map(([f, v]) => osc('triangle', f, gain(v, hum.tone)));
    const beat = gain(0.05, hum.tone), slow = osc('sine', 0.11, gain(0.03, beat.gain)); h.push(osc('sine', 82.6, beat), slow);
    const vent = hiss(filter('bandpass', 420, 0.5, gain(0.12, deck)), brownBuf);
    for (const s of [purr.osc, purr.beat, purr.swell, ...h]) s.start();
    for (const s of [n, r, vent]) s.start(0, rnd(0, 1.5));
  }
  function chordAt() {
    const t = ctx.currentTime, len = 15, f = filter('lowpass', 800, 0.4, deck);
    CHORDS[chord++ % CHORDS.length].forEach((n, i) => {
      const g = gain(0, f), peak = [0.1, 0.075, 0.06, 0.045, 0.04][i], on = t + i * 0.7;
      g.gain.setValueAtTime(0.0001, on); g.gain.linearRampToValueAtTime(peak, on + 5); g.gain.setValueAtTime(peak, on + 8); g.gain.linearRampToValueAtTime(0.0001, on + len);
      for (const c of [-5, 5]) { const s = osc('triangle', n, g); s.detune.value = c; s.start(on); s.stop(on + len + 0.1); }
    });
    live.push({ end: t + 19, nodes: [f] }); nextChord = t + 12;
  }

  function build(given) {
    ctx = given || new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
    master = gain(0.8, comp);
    const sr = ctx.sampleRate, buf = (sec, ch = 1) => ctx.createBuffer(ch, Math.floor(sr * sec), sr);
    noiseBuf = buf(2); brownBuf = buf(4);
    const w = noiseBuf.getChannelData(0), d = brownBuf.getChannelData(0); let last = 0;
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    for (let i = 0, n = Math.floor(sr * 0.05); i < n; i++) { const k = i / n, j = d.length - n + i; d[j] = d[j] * (1 - k) + d[0] * k; } // no click where it loops
    // the room: a short, soft echo off curved walls
    room = ctx.createConvolver(); const imp = buf(1.5, 2);
    for (let c = 0; c < 2; c++) { const x = imp.getChannelData(c); let lp = 0; for (let i = Math.floor(sr * 0.012); i < x.length; i++) { const k = i / x.length; lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.45 * k); x[i] = lp * Math.pow(1 - k, 3); } }
    room.buffer = imp; room.connect(gain(0.5, master));
    for (const [k, wet] of [['voice', 0.22], ['sfx', 0.25], ['ship', 0]]) { bus[k] = gain(levels[k], master); if (wet) bus[k].connect(gain(wet, room)); }
    throatOut = panner(bus.voice, 'HRTF'); place(throatOut, { x: 0, y: 0.9, z: -1.5 }); throat = gain(1, throatOut);
    deck = gain(shipLevel * 0.3, bus.ship); buildLoops();
    nextChord = ctx.currentTime + 0.5; nextBlip = ctx.currentTime + 20;
  }

  function listen() {
    const m = cam?.matrixWorld?.elements, l = ctx.listener; if (!m) return;
    if (l.positionX) {
      l.positionX.value = m[12]; l.positionY.value = m[13]; l.positionZ.value = m[14];
      l.forwardX.value = -m[8]; l.forwardY.value = -m[9]; l.forwardZ.value = -m[10]; l.upX.value = m[4]; l.upY.value = m[5]; l.upZ.value = m[6];
    } else { l.setPosition(m[12], m[13], m[14]); l.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6]); }
  }

  const wake = () => { if (ctx.state !== 'running') ctx.resume?.()?.catch?.(() => {}); };
  const opts = (o) => ({ at: o?.at, vol: clamp(o?.vol ?? 1, 0, 2), pitch: clamp(o?.pitch ?? 1, 0.25, 4), power: clamp(o?.power ?? 1), wait: clamp(o?.wait ?? 0) });
  return {
    moods: Object.keys(MOODS), sounds: Object.keys(SOUNDS),
    // given = an audio context to use instead of a new one (for tests)
    init(camera, given) {
      cam = camera || cam;
      if (ctx) { if (!given && !paused) wake(); return; }
      try { build(given); if (!given) wake(); } catch (e) { ctx = null; console.warn('Xeno sound is off:', e); }
    },
    follow(obj) { head = obj; },
    setGrowth(v) { size = clamp(v); },
    say(mood, o) { if (!ctx || !Object.hasOwn(MOODS, mood)) return 0; tidy(); tune = 1; return MOODS[mood](opts(o)); },
    get mouth() { // follows the word it is saying
      if (!ctx || !talk || ctx.currentTime < talk.start || ctx.currentTime >= talk.end) return 0;
      return clamp(talk.loud[Math.floor((ctx.currentTime - talk.start) / (talk.end - talk.start) * talk.loud.length)]);
    },
    pet(speed) { stroke = Math.max(stroke, clamp(speed)); },
    play(name, o) {
      if (!ctx || !Object.hasOwn(SOUNDS, name)) return;
      tidy(); if (live.length > 40) return; // plenty going on already
      const v = opts(o); tune = v.pitch; SOUNDS[name](v); tune = 1;
    },
    ship(v) { shipLevel = clamp(v); if (ctx) ease(deck.gain, shipLevel * 0.3, 0.4); },
    setLevels(v = {}) { for (const k in levels) if (v[k] !== undefined) { levels[k] = clamp(v[k]); if (ctx) ease(bus[k].gain, levels[k]); } },
    getLevels: () => ({ ...levels }),
    pause(v) { paused = !!v; if (!ctx) return; if (paused) ctx.suspend?.()?.catch?.(() => {}); else wake(); },
    get ctx() { return ctx; },
    update(dt) {
      if (!ctx || paused) return;
      tidy(); listen(); if (head) place(throatOut, head);
      // the purr builds over a second of stroking and lingers after; the brush follows the hand
      const step = clamp(dt, 0, 0.1), on = stroke > 0.02;
      purring += ((on ? 0.55 + 0.45 * stroke : 0) - purring) * (1 - Math.exp(-step / (on ? 0.6 : 1.1)));
      ease(purr.out.gain, purring * mix(0.4, 0.5, size), 0.1);
      ease(purr.osc.frequency, geo(125, 58, size)); ease(purr.beat.frequency, geo(27, 17, size) * (1 + purring * 0.12)); ease(purr.tone.frequency, geo(800, 380, size) * (0.75 + 0.4 * purring));
      ease(rub.out.gain, stroke * 0.14, 0.06); ease(rub.tone.frequency, 900 + stroke * 1100, 0.06);
      stroke = 0; // pet() fills it again next frame
      // the ship: chords roll on, with a tiny far-off computer blip now and then
      if (ctx.currentTime >= nextChord) chordAt();
      if (ctx.currentTime >= nextBlip) { nextBlip = ctx.currentTime + rnd(18, 40); const g = spot({ vol: 0.1 }, 1, deck); note(g, 'sine', 660, 660, 0.08, 1); note(g, 'sine', 880, 880, 0.12, 0.8, 0.13); }
    },
  };
}

export const XenoAudio = createAudio();
export { createAudio }; // a separate copy, for tests
