// Xeno: what the things in his bunk do to the room: lamp light, the sky outside, music, chimes, fireflies and flowers. Anything that is off
// draws nothing.
//   const fx = createBunkFx({ scene, ship, motes, snd })
//   fx.lamp('emberlamp' | 'tidelamp' | null)    the whole room follows within two seconds;  fx.lampAt  a Vector3: where the lamp stands
//   fx.sky('comets' | 'icemoon' | null)         fx.comet()  one burst now
//   fx.chime(at, power)                         a few notes, power 0..1
//   fx.tunes.play(i, at) .stop() .playing .beat  TUNES[i], round and round;  playing: -1 = none;  beat: 1 on the beat, then falling to 0
//   fx.flies(on, at)                            out of the jar at 'at' and home again;  fx.flies.list  [{ p }], fx.flies.out  are any out?
//   fx.fly(p, out)                              the one nearest to p that is free: its place goes into out, returns its number or -1
//   fx.catchFly(i)                              it slips away in a puff and turns up again further off. Nobody is ever eaten
//   fx.flower(k, spots)                         k 0..1 opens a flower at each spot (world positions, a new array when they move)
//   fx.update(dt, time)
import * as THREE from 'three';
import { canvas, clamp, D2R, fbm, noise, smooth } from './shipkit.js';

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

function iceTexture() { // pale ice, blue cracks that run into each other, frost thicker toward the poles
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 8, v = y / H * 4, w = fbm(u * 2, v * 2, 4, 16), a = abs(fbm(u + w * 1.2, v + w * 1.2, 4, 8) - 0.47), b = abs(fbm(u * 3 + 5, v * 3 + w, 3, 24) - 0.44), crack = smooth(0.022, 0, a) * 0.85 + smooth(0.012, 0, b) * 0.45, plain = smooth(0.4, 0.62, fbm(u + 3, v + 9, 4, 8)), pole = smooth(0.55, 0.95, abs(y / H - 0.5) * 2 + (w - 0.5) * 0.5), k = (y * W + x) * 4, n = 0.9 + 0.2 * noise(x / 3, y / 3);
    const lit = [[196, 222, 240], [112, 164, 208], [30, 92, 160], [246, 252, 255]], at = (i) => { let q = lit[0][i] + (lit[1][i] - lit[0][i]) * plain; q += (lit[2][i] - q) * min(1, crack); return (q + (lit[3][i] - q) * pole * 0.9) * n; };
    for (let i = 0; i < 3; i++) im.data[k + i] = clamp(at(i), 0, 255); im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

const COMETS = 12, FLIES = 14, OUT = 45, FLOWERS = 48;
export function createBunkFx({ scene, ship, motes, snd }) {
  const a = V(), b = V(), mood = ship.mood; let T = 0;

  // ---------------- lamps
  let lampOn = null; const ease = (v, to, dt) => { const d = to - v; return abs(d) < 0.002 ? to : v + d * (1 - Math.exp(-dt * 2)); };
  function lamps(dt) { mood.ember = ease(mood.ember, lampOn === 'emberlamp' ? 1 : 0, dt); mood.tide = ease(mood.tide, lampOn === 'tidelamp' ? 1 : 0, dt); mood.flicker = 0.07 * sin(T * 7.3) * sin(T * 2.1 + 1) + 0.05 * sin(T * 13.7 + 2) * sin(T * 3.3); }

  // ---------------- the sky
  let skyOn = null, comets = null, nextComet = 9, skyT = 0, cometEnd = 0, ice = null, old = null, worldK = 1, world = 'own'; const P = ship.planet.material.uniforms;
  const turnTo = (w) => { if (w === world) return; world = w; worldK = 0; if (w === 'ice') ice ||= iceTexture(); };
  function build() { // one flat streak each, stretched from its head back along the way it came. All the moving is done on the graphics chip
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [n, s] of [['aFrom', 3], ['aTo', 3], ['aWhen', 4], ['aTint', 3]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(COMETS * s), s));
    comets = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: `attribute vec3 aFrom, aTo, aTint; attribute vec4 aWhen; uniform float uT; varying vec2 vU; varying vec3 vC; // aWhen: starts, lasts, width, length of the tail
        void main() { float k = (uT - aWhen.x) / aWhen.y, on = step(0., k) * step(k, 1.); vU = position.xy; vC = aTint * on * smoothstep(0., .12, k) * smoothstep(1., .7, k); vec3 way = normalize(aTo - aFrom), head = mix(aFrom, aTo, k);
          vec4 h = viewMatrix * vec4(head, 1.), t = viewMatrix * vec4(head - way * aWhen.w * min(1., k * 4.), 1.); vec3 side = normalize(cross(t.xyz - h.xyz + vec3(1e-4, 0., 0.), h.xyz)); float w = aWhen.z * on; vec3 back = normalize(t.xyz - h.xyz) * -w; gl_Position = projectionMatrix * vec4(mix(h.xyz + back, t.xyz, position.x) + side * position.y * w, 1.); }`,
      fragmentShader: `varying vec2 vU; varying vec3 vC; void main() { float w = mix(.32, 1., pow(1. - vU.x, 2.)) , y = abs(vU.y), tail = pow(max(0., 1. - vU.x), 2.4) * pow(max(0., 1. - y / mix(.22, .75, vU.x)), 1.6), d = length(vec2((vU.x - .05) * 14., vU.y * 1.6)), head = pow(max(0., 1. - d), 2.);
        gl_FragColor = vec4(vC * tail * 1.8 + (vC * .5 + .8) * head * 1.7 * step(.001, vC.r + vC.b), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); comets.frustumCulled = false; comets.renderOrder = 11; comets.name = 'comets'; comets.visible = false; scene.add(comets);
  }
  const dir = (yaw, el, far) => V(sin(yaw * D2R) * cos(el * D2R), sin(el * D2R), -cos(yaw * D2R) * cos(el * D2R)).multiplyScalar(far).add(V(0, 1.4, 0)); let slot = 0;
  function burst(n) {
    if (!comets) build(); const g = comets.geometry.attributes, way = Math.random() < 0.7 ? 1 : -1; for (let i = 0; i < n; i++) { const j = slot = (slot + 1) % COMETS, far = R(42, 56), y0 = R(-34, 14) * way, el = R(13, 34), len = R(34, 58) * way, last = R(2.6, 5), w = R(0.7, 1.4), at = skyT + i * R(0.25, 0.75); g.aFrom.setXYZ(j, ...dir(y0, el, far).toArray()); g.aTo.setXYZ(j, ...dir(y0 + len, el - R(12, 22), far).toArray()); g.aWhen.setXYZW(j, at, last, w, R(9, 19)); g.aTint.setXYZ(j, ...[[0.35, 0.75, 1], [0.55, 0.95, 0.9], [1, 0.72, 0.42], [0.75, 0.6, 1]][Math.random() * 4 | 0]); cometEnd = max(cometEnd, at + last); }
    for (const k of ['aFrom', 'aTo', 'aWhen', 'aTint']) g[k].needsUpdate = true; nextComet = skyT + R(16, 24);
  }
  function sky(dt) {
    skyT += dt; if (skyOn === 'comets' && skyT > nextComet) burst(2 + (Math.random() * 3 | 0)); if (comets) { comets.visible = skyT < cometEnd; comets.material.uniforms.uT.value = skyT; }
    if (worldK < 1) { const was = worldK; worldK = min(1, worldK + dt / 1.8); if (was < 0.45 && worldK >= 0.45) { old ||= { map: P.map.value, rim: P.uRim.value }; P.map.value = world === 'ice' ? ice : old.map; P.uRim.value = world === 'ice' ? new THREE.Color(0.55, 1.05, 1.7) : old.rim; } P.uFlash.value = worldK < 0.45 ? smooth(0, 0.42, worldK) : smooth(1, 0.5, worldK); }
  }

  // ---------------- sound
  const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]; // A B C# E F#: always fits the ship's chords
  function chime(at, power = 0.6) { const n = 3 + (Math.random() * 3 | 0); let w = 0, last = -1; for (let i = 0; i < n; i++) { let k; do k = Math.random() * PENTA.length | 0; while (k === last); last = k; snd.play('chime', { at, pitch: PENTA[k], power: power * R(0.6, 1), wait: w }); w += R(0.06, 0.26) * (1.3 - 0.5 * power); } }
  let song = null; const clock = () => snd.ctx?.currentTime ?? T, tunes = { // timed by the sound card's own clock, which also stands still while the game is paused
    get playing() { return song ? song.i : -1; }, get beat() { if (!song) return 0; const t = clock() - song.t0; if (t < 0) return 0; const l = song.s.step * song.s.beat / 2; return (1 - (t % l) / l) ** 2; }, stop() { song = null; },
    play(i, at) { i = ((i % TUNES.length) + TUNES.length) % TUNES.length; song = { i, at, s: score(TUNES[i]), n: 0, t0: clock() + 0.25 }; },
  };
  function sing() { if (!song) return; const now = clock(); for (let guard = 0; guard < 400; guard++) { const s = song.s, x = s.notes[song.n], wait = song.t0 + x.at - now; if (wait > 0.12) break; if (wait > -0.15) snd.play('tooth', { at: song.at, pitch: x.p, power: x.v, wait: max(0, wait), vol: 0.8 }); /* one it slept through is left out, not played late */ if (++song.n === s.notes.length) { song.n = 0; song.t0 += s.len; if (now - song.t0 > s.len) song.t0 = now; } } }

  // ---------------- fireflies
  let bugs = null, bugM = null, bugT = 0, bugOn = false; const jar = V(), list = Array.from({ length: FLIES }, (_, i) => ({ p: V(), k: 0, q: i * 2.4, hid: 0, off: V(), s: 0.8 + (i * 0.37) % 0.5, wait: i * 0.35 }));
  function buildBugs() { // plain soft dots; their blinking is their colour
    const c = canvas(32, 32), g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.16, 'rgba(255,255,255,.95)'); r.addColorStop(0.34, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    bugs = new THREE.BufferGeometry(); for (const n of ['position', 'color']) bugs.setAttribute(n, new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3)); bugM = new THREE.Points(bugs, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.26, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); bugM.frustumCulled = false; bugM.renderOrder = 6; bugM.name = 'flies'; bugM.visible = false; scene.add(bugM);
  }
  const flies = (on, at) => { if (at) jar.copy(at); if (on === bugOn) return; bugOn = on; bugT = 0; if (on && !bugM) buildBugs(); }; flies.list = list; Object.defineProperty(flies, 'out', { get: () => list.some(f => f.k > 0.02) });
  const roam = (f, t, o) => { const q = f.q, s = f.s * 0.24; return o.set(0.1 + 2.6 * sin(t * s + q * 3.1) + 0.6 * sin(t * s * 2.7 + q), 1.45 + 0.62 * sin(t * s * 1.6 + q * 5) + 0.16 * sin(t * 1.7 + q), -3.1 + 1.75 * cos(t * s * 0.83 + q * 1.7) + 0.4 * sin(t * s * 3.1 + q * 2)).add(f.off); };
  function swarm(dt) {
    if (!bugM || (!bugOn && !bugM.visible)) return; bugT += dt; if (bugOn && bugT > OUT) { bugOn = false; bugT = 0; } let any = false; const p = bugs.attributes.position, c = bugs.attributes.color;
    list.forEach((f, i) => { f.k = clamp(f.k + (bugOn ? (bugT > f.wait ? dt / 3.2 : 0) : bugT > f.wait * 0.6 ? -dt / 3.6 : 0)); f.off.multiplyScalar(Math.exp(-dt * 0.5)); f.hid = max(0, f.hid - dt); any ||= f.k > 0; const e = f.k * f.k * (3 - 2 * f.k); roam(f, T, a); f.p.lerpVectors(jar, a, e); f.p.y += sin(e * PI) * 0.35; const l = f.k <= 0 ? 0 : min(1, f.k * 8) * (f.hid > 0 ? 0 : 0.35 + 0.65 * max(0, sin(T * 1.9 * f.s + f.q * 4)) ** 0.7); p.setXYZ(i, f.p.x, f.p.y, f.p.z); c.setXYZ(i, 1.25 * l, 0.72 * l, 0.05 * l); });
    p.needsUpdate = c.needsUpdate = true; bugM.visible = any;
  }
  function fly(p, out) { let best = -1, bd = 1e9; list.forEach((f, i) => { if (f.k < 0.6 || f.hid > 0) return; const d = f.p.distanceToSquared(p); if (d < bd) { bd = d; best = i; } }); if (best >= 0) out?.copy(list[best].p); return best; }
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
    lampAt: mood.at, lamp(id) { lampOn = id; }, sky(id) { if (id === skyOn) return; skyOn = id; turnTo(id === 'icemoon' ? 'ice' : 'own'); if (id === 'comets') burst(8); }, comet: () => burst(6), chime, tunes, flies, fly, catchFly, flower,
    update(dt) { T += dt; lamps(dt); sky(dt); sing(); swarm(dt); bloom(dt); },
  };
}
