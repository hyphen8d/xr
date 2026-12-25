// Xeno: what the things in his bunk do to the room: lamp light, music, chimes, fireflies and flowers. Anything that is off
// draws nothing.
//   const fx = createBunkFx({ scene, ship, motes, snd })
//   fx.lamp('tidelamp' | null)                  the whole room follows within two seconds
//   fx.chime(at, power)                         a few notes, power 0..1
//   fx.tunes.play(i, at) .stop() .playing .beat  TUNES[i], round and round;  playing: -1 = none;  beat: 1 on the beat, then falling to 0
//   fx.flies(on, at)                            out of the jar at 'at' and home again;  fx.flies.list  [{ p }], fx.flies.out  are any out?
//   fx.fly(p, out)                              the one nearest to p that is free: its place goes into out, returns its number or -1
//   fx.catchFly(i)                              it slips away in a puff and turns up again further off. Nobody is ever eaten
//   fx.flies.hold(i, at) .free(i) .has(i) .loose(i)   one rests at 'at' until it is let go (flycatch.js);  .near(at, wide)  some of them stay about there
//   fx.flower(k, spots)                         k 0..1 opens a flower at each spot (world positions, a new array when they move)
//   fx.update(dt, time)
import * as THREE from 'three';
import { canvas, clamp, smooth } from './shipkit.js';

const { sin, cos, min, max, abs, PI } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a);

// ---------------- the music box: note:length in steps, r = rest; under it, broken chords
export const TUNES = [
  { name: 'Moss And Moonlight', step: 0.31, bar: 6, beat: 6, tune: 'F#5:2 A5:3 G5:1 F#5:2 E5:4 G5:2 B5:3 A5:1 F#5:6 E5:2 G5:3 F#5:1 D5:2 B4:4 C#5:2 E5:2 G5:2 A5:6 B5:2 D6:3 C#6:1 A5:2 F#5:4 G5:2 E5:2 C#5:2 D5:6',
    under: 'D4 A4 F#4,A3 E4 C#4,G3 D4 B4,D4 A4 F#4,E4 B4 G4,B3 F#4 D4,A3 E4 G4,A3 E4 C#4,G3 D4 B4,D4 A4 F#4,A3 E4 G4,D4 A4 D4' },
  { name: 'Cricket Hop', step: 0.2, bar: 8, beat: 4, tune: 'A5:1 r:1 C#6:1 E6:1 r:1 C#6:1 A5:2 F#5:1 r:1 A5:1 C#6:1 B5:2 r:2 E5:1 r:1 G#5:1 B5:1 r:1 D6:1 B5:2 C#6:1 B5:1 A5:1 G#5:1 A5:2 r:2 A5:1 r:1 C#6:1 E6:1 r:1 C#6:1 A5:2 F#6:1 r:1 E6:1 C#6:1 D6:2 r:2 B5:1 C#6:1 D6:1 B5:1 G#5:1 r:1 E5:2 A5:1 r:1 A5:1 r:1 A5:2 r:2 D6:1 r:1 D6:1 C#6:1 B5:1 r:1 F#5:2 C#6:1 r:1 C#6:1 B5:1 A5:1 r:1 E5:2 B5:1 A5:1 G#5:1 A5:1 B5:1 C#6:1 D6:1 B5:1 A5:2 E6:1 r:1 A5:2 r:2',
    under: 'A3 E4 C#4 E4,F#4 C#4 A4 C#4,E4 B3 G#4 B3,A3 E4 C#4 E4,A3 E4 C#4 E4,D4 A4 F#4 A4,E4 B4 G#4 B4,A3 E4 C#4 E4,B3 F#4 D4 F#4,A3 E4 C#4 E4,E4 B4 G#4 D4,A3 E4 A4 r' },
  { name: 'Far Side Of The Moon', step: 0.32, bar: 8, beat: 8, tune: 'F#5:3 C#6:3 B5:2 A5:6 E5:2 D5:3 B5:3 A5:2 F#5:8 E5:3 B5:3 C#6:2 D6:6 A5:2 G5:3 F#5:3 E5:2 A5:4 r:4',
    under: 'D4 A4 C#5 F#4,C#4 A4 E4 A4,G3 D4 F#4 B4,D4 A4 F#4 A4,A3 E4 B4 E4,B3 F#4 D4 F#4,G3 D4 B3 D4,A3 E4 G4 C#4' },
];
const SEMI = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 }, pitch = (n) => 2 ** ((SEMI[n.slice(0, -1)] + (n.at(-1) - 5) * 12) / 12); // 1 = A5
function score(t) { // [{ at: seconds, p: pitch, v: how loud }] in order, and how long it is
  if (t.notes) return t; const out = []; let s = 0; for (const w of t.tune.split(' ')) { const [n, l] = w.split(':'); if (n !== 'r') out.push({ at: s * t.step, p: pitch(n), v: 0.8 }); s += +l; }
  t.under.split(',').forEach((b, i) => b.split(' ').forEach((n, j) => { if (n !== 'r') out.push({ at: (i * t.bar + j * 2) * t.step, p: pitch(n), v: 0.4 }); })); t.notes = out.sort((a, b) => a.at - b.at); t.len = s * t.step; return t;
}

const FLIES = 14, OUT = 45, FLOWERS = 48;
export function createBunkFx({ scene, ship, motes, snd }) {
  const a = V(), b = V(), mood = ship.mood; let T = 0;

  // ---------------- lamps
  let lampOn = null; const ease = (v, to, dt) => { const d = to - v; return abs(d) < 0.002 ? to : v + d * (1 - Math.exp(-dt * 2)); };
  function lamps(dt) { mood.tide = ease(mood.tide, lampOn === 'tidelamp' ? 1 : 0, dt); }

  // ---------------- sound
  const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]; // A B C# E F#: always fits the ship's chords
  function chime(at, power = 0.6) { const n = 3 + (Math.random() * 3 | 0); let w = 0, last = -1; for (let i = 0; i < n; i++) { let k; do k = Math.random() * PENTA.length | 0; while (k === last); last = k; snd.play('chime', { at, pitch: PENTA[k], power: power * R(0.6, 1), wait: w }); w += R(0.06, 0.26) * (1.3 - 0.5 * power); } }
  let song = null; const clock = () => snd.ctx?.currentTime ?? T, tunes = { // timed by the sound card's own clock, which also stands still while the game is paused
    get playing() { return song ? song.i : -1; }, get beat() { if (!song) return 0; const t = clock() - song.t0; if (t < 0) return 0; const l = song.s.step * song.s.beat / 2; return (1 - (t % l) / l) ** 2; }, stop() { song = null; },
    play(i, at) { i = ((i % TUNES.length) + TUNES.length) % TUNES.length; song = { i, at, s: score(TUNES[i]), n: 0, t0: clock() + 0.25 }; },
  };
  function sing() { if (!song) return; const now = clock(); for (let guard = 0; guard < 400; guard++) { const s = song.s, x = s.notes[song.n], wait = song.t0 + x.at - now; if (wait > 0.12) break; if (wait > -0.15) snd.play('tooth', { at: song.at, pitch: x.p, power: x.v, wait: max(0, wait), vol: 0.8 }); /* one it slept through is left out, not played late */ if (++song.n === s.notes.length) { song.n = 0; song.t0 += s.len; if (now - song.t0 > s.len) song.t0 = now; } } }

  // ---------------- fireflies
  let bugs = null, bugM = null, bugT = 0, bugOn = false; const jar = V(), list = Array.from({ length: FLIES }, (_, i) => ({ p: V(), k: 0, q: i * 2.4, hid: 0, off: V(), s: 0.8 + (i * 0.37) % 0.5, wait: i * 0.35, at: V(), held: false, h: 0 })), nook = V(0, 1.2, -0.6); let wide = 1;
  function buildBugs() { // plain soft dots; their blinking is their colour
    const c = canvas(32, 32), g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.16, 'rgba(255,255,255,.95)'); r.addColorStop(0.34, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    bugs = new THREE.BufferGeometry(); for (const n of ['position', 'color']) bugs.setAttribute(n, new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3)); bugM = new THREE.Points(bugs, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.26, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); bugM.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize *= mix(.5, 1., smoothstep(.3, 2., -mvPosition.z));\n#include <logdepthbuf_vertex>'); }; /* small up close */ bugM.frustumCulled = false; bugM.renderOrder = 6; bugM.name = 'flies'; bugM.visible = false; scene.add(bugM);
  }
  const flies = (on, at) => { if (at) jar.copy(at); if (on === bugOn) return; bugOn = on; bugT = 0; if (on && !bugM) buildBugs(); }; flies.list = list; Object.defineProperty(flies, 'out', { get: () => list.some(f => f.k > 0.02) });
  Object.assign(flies, { hold(i, at) { list[i].held = true; list[i].at.copy(at); }, free(i) { const f = list[i]; if (!f.held) return; f.held = false; f.h = 0; f.off.set(0, 0, 0); f.off.copy(f.p).sub(roam(f, T, a)); }, has: (i) => list[i].held && bugOn, loose: (i) => bugOn && !list[i].held && list[i].k > 0.5 && list[i].hid <= 0, near(at, w) { nook.copy(at); wide = w; } });
  const roam = (f, t, o) => { const q = f.q, s = f.s * 0.24; if (list.indexOf(f) % 3 === 1) return o.set(0.42 * wide * sin(t * s * 1.9 + q * 3), -0.22 + 0.2 * sin(t * s * 2.3 + q * 5), 0.2 * cos(t * s * 1.6 + q)).add(nook).add(f.off); return o.set(0.1 + 2.6 * sin(t * s + q * 3.1) + 0.6 * sin(t * s * 2.7 + q), 1.45 + 0.62 * sin(t * s * 1.6 + q * 5) + 0.16 * sin(t * 1.7 + q), -3.1 + 1.75 * cos(t * s * 0.83 + q * 1.7) + 0.4 * sin(t * s * 3.1 + q * 2)).add(f.off); };
  function swarm(dt) {
    if (!bugM || (!bugOn && !bugM.visible)) return; bugT += dt; if (bugOn && bugT > OUT) { bugOn = false; bugT = 0; } let any = false; const p = bugs.attributes.position, c = bugs.attributes.color;
    list.forEach((f, i) => { f.k = clamp(f.k + (bugOn ? (bugT > f.wait ? dt / 3.2 : 0) : bugT > f.wait * 0.6 ? -dt / 3.6 : 0)); f.off.multiplyScalar(Math.exp(-dt * 0.5)); f.hid = max(0, f.hid - dt); any ||= f.k > 0; const e = f.k * f.k * (3 - 2 * f.k); roam(f, T, a); f.p.lerpVectors(jar, a, e); f.p.y += sin(e * PI) * 0.35; if (f.held) { f.h = min(1, f.h + dt / 0.9); f.p.lerpVectors(f.from ||= f.p.clone(), f.at, smooth(0, 1, f.h)); f.p.y += 0.006 * sin(T * 3 + f.q); } else f.from = null; const l = f.k <= 0 ? 0 : min(1, f.k * 8) * (f.hid > 0 ? 0 : f.held ? 1.9 + 0.35 * sin(T * 4 + f.q) : 0.35 + 0.65 * max(0, sin(T * 1.9 * f.s + f.q * 4)) ** 0.7); p.setXYZ(i, f.p.x, f.p.y, f.p.z); c.setXYZ(i, 1.25 * l, 0.72 * l, 0.05 * l); });
    p.needsUpdate = c.needsUpdate = true; bugM.visible = any;
  }
  function fly(p, out) { let best = -1, bd = 1e9; list.forEach((f, i) => { if (f.k < 0.6 || f.hid > 0 || f.held) return; const d = f.p.distanceToSquared(p); if (d < bd) { bd = d; best = i; } }); if (best >= 0) out?.copy(list[best].p); return best; }
  function catchFly(i) { const f = list[i]; if (!f || f.hid > 0) return; motes.puff(f.p, { n: 12, color: 0xffd84a, speed: 0.4, size: 0.02, life: 0.8 }); f.hid = 0.7; f.off.set(R(-1, 1), R(0.3, 0.7), R(-1, 0.4)); snd.play('chime', { at: f.p, pitch: 2, power: 0.35 }); }

  // ---------------- flowers on the moss blanket
  let bed = null, spots = null, open = 0, wantK = 0; const M = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = V(0, 1), s3 = V(), TINTS = [0xffb3c8, 0xfff0b0, 0xb9c8ff, 0xffffff];
  function buildBed() { // five round petals lying nearly flat round a yellow button, 19 triangles
    const p = [], c = []; const put = (col3, ...v) => { for (const x of v) { p.push(...x); c.push(...col3); } }; for (let i = 0; i < 5; i++) { const t = i / 5 * TAU, r = (n, w, y) => [cos(t + w) * n, y, sin(t + w) * n], a = r(0.12, 0, 0.14); put([1, 1, 1], a, r(0.95, 0.2, 0.2), r(0.72, 0.5, 0.18), a, r(0.95, -0.2, 0.2), r(0.95, 0.2, 0.2), a, r(0.72, -0.5, 0.18), r(0.95, -0.2, 0.2)); } for (let i = 0; i < 4; i++) { const t = i / 4 * TAU, n = t + TAU / 4; put([1, 0.62, 0.1], [cos(t) * 0.26, 0.16, sin(t) * 0.26], [0, 0.26, 0], [cos(n) * 0.26, 0.16, sin(n) * 0.26]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); bed = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), FLOWERS); bed.frustumCulled = false; bed.name = 'bunk-flowers'; bed.visible = false; scene.add(bed);
  }
  function flower(k, at) { wantK = clamp(k); if (at && at !== spots) { spots = at; if (bed) bed.count = min(FLOWERS, at.length); } }
  function bloom(dt) {
    if (!spots || (open === wantK && !open)) { if (bed) bed.visible = false; return; } if (!bed) buildBed(); open += clamp(wantK - open, -dt / 2.5, dt / 2.5); bed.visible = open > 0.001; const n = bed.count = min(FLOWERS, spots.length);
    for (let i = 0; i < n; i++) { const r = (i * 0.618) % 1, k = smooth(r * 0.55, r * 0.55 + 0.45, open), s = 0.019 + 0.011 * ((i * 0.37) % 1); q4.setFromAxisAngle(UP, i * 2.4 + 0.12 * sin(T * 1.1 + i)); s3.set(s * (0.2 + 0.8 * k), s * (k ? 1.7 - 0.8 * k : 0) * min(1, k * 5), s * (0.2 + 0.8 * k)); if (k <= 0) s3.setScalar(0); bed.setMatrixAt(i, M.compose(spots[i], q4, s3)); bed.setColorAt(i, new THREE.Color(TINTS[i % 4])); } bed.instanceMatrix.needsUpdate = true; bed.instanceColor.needsUpdate = true;
  }

  return {
    lamp(id) { lampOn = id; }, chime, tunes, flies, fly, catchFly, flower,
    update(dt) { T += dt; lamps(dt); sing(); swarm(dt); bloom(dt); },
  };
}
