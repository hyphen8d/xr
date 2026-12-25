// Xeno: how the stations get about. Each has its own way: the plant pulls up its roots and scuttles, the toy stand floats with its toys
// bobbing round it on rings of light, and the Maker rises through its hatch in the floor (hatch.js) and unfolds its arms. stations.js says where to; this says how.
//   const moves = createMoves({ scene, things, maker, snd, motes })
//   moves.start(s)            a station's extra state: s.y how high, s.lean which way it tips, s.f 0 standing .. 1 on its way
//   moves.drive(s, dt, to)    one frame toward to = 1 (beside him) or 0 (home); false once it stands still
//   moves.set(s, to)          there at once
//   moves.way(s)              how far along the path it is, 0..1
//   moves.hover(s, dt)        the rings under the toy stand, every frame
//   moves.quat(lean, out)     a lean as a rotation;  moves.onThump = () => {} the Maker locked into place
import * as THREE from 'three';
import { at, craft } from './craft.js';
import { KIND } from './finish.js';
import { standMaterial } from './props.js';

// time: seconds for the whole move;  off, on: the part of it when it lifts off, and when it starts to come down;  up: how high;  tip: how far it leans into its speed;  stiff, damp: how that lean settles
const HOW = {
  feed: { time: 1.8, off: 0.14, on: 0.88, up: 0.07, tip: 0.13, stiff: 90, damp: 9 },
  play: { time: 1.7, off: 0.16, on: 0.8, up: 0.17, tip: 0.17, stiff: 38, damp: 5.5 },
};
const LIFT = { time: 2.6, lid: [0, 0.26], rise: [0.18, 0.72], arms: [0.68, 1], deep: 1.6 }; // the Maker's: which part of it the lid, the way up and the arms take, and how far down it goes
const ROOTS = 7, HIP = 0.05, REACH = 0.12, STEP = 0.17, clamp = THREE.MathUtils.clamp, smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const glide = (k) => { const r = 0.28, v = 1 / (1 - r); k = clamp(k, 0, 1); return k < r ? v * k * k / (2 * r) : k > 1 - r ? 1 - v * (1 - k) * (1 - k) / (2 * r) : v * (k - r / 2); }; // speeds up, runs, slows down

function rootGeometry() { // one root along +z: out over a knee, then down to a curled tip on the floor
  const c = new THREE.CatmullRomCurve3([[0, 0.02, 0.05], [0, 0.045, 0.13], [0, 0.005, 0.2], [0, -0.1, 0.232], [0, -REACH, 0.262], [0, -REACH + 0.012, 0.29]].map(p => new THREE.Vector3(...p))), N = 10, g = new THREE.TubeGeometry(c, N, 0.02, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 6) / N, m = c.getPointAt(t), k = 1.05 - 0.85 * t; p.setXYZ(i, m.x + (p.getX(i) - m.x) * k, m.y + (p.getY(i) - m.y) * k, m.z + (p.getZ(i) - m.z) * k); } g.computeVertexNormals();
  const dark = new THREE.Color(0x6b3f3a), pale = new THREE.Color(0xe0b08a); return craft([[g, (x, y, z) => dark.clone().lerp(pale, clamp((z - 0.08) / 0.2, 0, 1)), 0, KIND.leather], [at(new THREE.SphereGeometry(0.008, 6, 4), [0, -REACH + 0.014, 0.292]), 0x9ccf6a, 0.3, KIND.plain]]);
}

export function createMoves({ scene, things, snd, motes }) {
  const roots = new THREE.InstancedMesh(rootGeometry(), standMaterial(), ROOTS), m = new THREE.Matrix4(), p = new THREE.Vector3(), ax = new THREE.Vector3(); roots.count = 0; roots.frustumCulled = false; roots.castShadow = true; scene.add(roots); // none are drawn while it stands
  const quat = (l, out) => { const a = Math.hypot(l.x, l.z); return a < 1e-4 ? out.identity() : out.setFromAxisAngle(ax.set(l.z / a, 0, -l.x / a), a); };
  const way = (s) => s.name === 'make' ? 0 : glide((s.k - HOW[s.name].off) / (HOW[s.name].on - HOW[s.name].off)), far = (s) => Math.hypot(s.here[0] - s.rest[0], s.here[1] - s.rest[1]);
  const dust = (s, n, color, speed = 0.35) => { for (let i = 0; i < 4; i++) { const q = i * 1.571 + 0.6; motes.puff(p.set(s.x + Math.sin(q) * 0.14, 0.03, s.z + Math.cos(q) * 0.14), { n, color, speed, size: 0.016, up: 0.12, life: 0.7 }); } };
  const part = (k, [a, b]) => smooth((k - a) / (b - a)), pose = (s) => { s.lid = part(s.k, LIFT.lid); s.y = (part(s.k, LIFT.rise) - 1) * LIFT.deep; const u = clamp((s.k - LIFT.arms[0]) / (LIFT.arms[1] - LIFT.arms[0]), 0, 1) - 1; s.arms = 1 + 2.2 * u * u * u + 1.2 * u * u; }; // the arms swing a little past and settle
  const start = (s) => Object.assign(s, { lid: 0, arms: 0, y: 0, vy: 0, f: 0, clock: 0, foot: 0, lean: { x: 0, z: 0 }, tip: { x: 0, z: 0 }, sway: { x: 0, z: 0 }, wag: { x: 0, z: 0 }, going: false });
  function set(s, to) { s.k = to; start(s); if (s.name === 'feed') roots.count = 0; if (s.name === 'make') pose(s); }
  const spring = (o, v, x, z, w, c, dt) => { v.x += ((x - o.x) * w - v.x * c) * dt; v.z += ((z - o.z) * w - v.z * c) * dt; o.x += v.x * dt; o.z += v.z * dt; };

  function step(s, H, dt, dir) {
    const e0 = way(s); s.k = clamp(s.k + dir * dt / H.time, 0, 1); s.clock += dt;
    const v = (way(s) - e0) / dt, T = H.up * smooth(s.k / H.off) * smooth((1 - s.k) / (1 - H.on)); s.f = T / H.up;
    spring(s.lean, s.tip, v * (s.here[0] - s.rest[0]) * H.tip, v * (s.here[1] - s.rest[1]) * H.tip, H.stiff, H.damp, dt); spring(s.sway, s.wag, s.lean.x, s.lean.z, 45, 4, dt); // what stands on it follows late
    if (s.name === 'feed') { s.y = T + 0.012 * s.f * Math.abs(Math.sin(way(s) * far(s) / STEP * Math.PI)); return; }
    s.vy += ((T - s.y) * 42 - s.vy * 5) * dt; // the stand settles softly
    s.y += s.vy * dt; if (s.y <= 0 && s.vy < 0) { s.y = 0; s.vy = s.vy < -0.08 ? -s.vy * 0.45 : 0; }
  }
  function rise(s, dt, to) { // the Maker
    const was = s.k; if (s.k === to) { s.f = 0; if (s.going) { s.going = false; pose(s); } return false; } const up = to > s.k; if (!s.going) s.going = true; s.k = clamp(s.k + (up ? dt : -dt) / LIFT.time, 0, 1); pose(s); s.f = s.k > 0.1 && s.k < 0.95 ? 1 : 0;
    const past = (k) => (up ? was <= k && s.k > k : was >= k && s.k < k), at = () => p.set(s.x, 0.1, s.z).clone(); if (past(up ? 0 : LIFT.lid[1])) snd.play('door', { at: at(), vol: 0.8 }); if (past(up ? LIFT.rise[0] : LIFT.rise[1])) snd.play('heave', { at: at(), vol: 0.8, pitch: up ? 1 : 0.85 });
    if (up && past(LIFT.rise[1])) { snd.play('thump', { at: at(), vol: 0.6 }); dust(s, 5, 0x7dffe0, 0.4); api.onThump?.(s); } if (up && past(0.8)) snd.play('scan', { at: at(), vol: 0.3 }); if (!up && past(0.02)) snd.play('drop', { at: at() }); return true;
  }
  function drive(s, dt, to) {
    if (!(dt > 0)) return false; // two frames at the same instant
    if (s.name === 'make') return rise(s, dt, to); const H = HOW[s.name], moving = s.k !== to, live = moving || s.y > 0.0005 || Math.abs(s.vy) > 0.01 || Math.hypot(s.lean.x, s.lean.z) + Math.hypot(s.tip.x, s.tip.z) + Math.hypot(s.sway.x, s.sway.z) + Math.hypot(s.wag.x, s.wag.z) > 0.004; if (!live) { if (s.going) set(s, to); return false; }
    if (!s.going) { s.going = true; p.set(s.x, 0.4, s.z); snd.play(s.name === 'feed' ? 'uproot' : 'waft', { at: p.clone() }); if (s.name === 'feed') dust(s, 5, 0x86b85a); }
    const was = s.f, n = Math.max(1, Math.ceil(dt * 90)), dir = Math.sign(to - s.k); /* 0 once it is there and only its lean still settles */ for (let i = 0; i < n; i++) step(s, H, dt / n, dir);
    if (s.name === 'feed') { const paw = Math.floor(way(s) * far(s) / STEP); if (paw !== s.foot) { s.foot = paw; snd.play('patter', { at: p.set(s.x, 0.05, s.z).clone() }); motes.puff(p.setY(0.02), { n: 2, color: 0x86b85a, speed: 0.2, size: 0.012, life: 0.5 }); } if (was > 0.35 && s.f <= 0.35 && (s.k > 0.5) === (to > 0.5)) { snd.play('uproot', { at: p.set(s.x, 0.05, s.z).clone(), pitch: 0.75 }); dust(s, 6, 0x86b85a); } }
    if (s.name === 'play' && s.f > 0.3 && Math.random() < dt * 26) motes.puff(p.set(s.x, s.y, s.z), { n: 1, color: 0x8f7bff, speed: 0.12, size: 0.018, up: -0.1, spread: 0.1 }); return true;
  }
  // the roots: feet stay put on the floor while the pot runs over them, then swing on to the next step
  function walk(s, lift) {
    const grow = smooth(s.f * 1.6); roots.count = grow > 0.02 ? ROOTS : 0; if (!roots.count) return; const D = far(s), dx = (s.here[0] - s.rest[0]) / D, dz = (s.here[1] - s.rest[1]) / D, gone = way(s) * D / (STEP * 2), hip = s.y + lift + HIP, wide = 0.35 + 0.65 * grow;
    for (let i = 0; i < ROOTS; i++) {
      const q = (i + 0.5) / ROOTS * Math.PI * 2, h = THREE.MathUtils.euclideanModulo(gone + (i % 2) * 0.5 + i * 0.04, 1), swing = h > 0.5, u = swing ? smooth((h - 0.5) * 2) - 0.5 : 0.5 - h * 2, air = swing ? Math.sin((h - 0.5) * Math.PI * 2) : 0, sn = Math.sin(q), cs = Math.cos(q), g = STEP * u * s.f / (hip * grow || 1);
      const sy = hip / REACH * grow * (1 - 0.45 * air * s.f), t = Math.max(0.3, grow); m.set(cs * t, -dx * g * sy, sn * wide, s.x, 0, sy, 0, hip, -sn * t, -dz * g * sy, cs * wide, s.z, 0, 0, 0, 1); roots.setMatrixAt(i, m);
    } roots.instanceMatrix.needsUpdate = true;
  }
  // rings of light sink from the toy stand to the floor, faster and wider while it flies
  const RINGS = 4, VIOLET = new THREE.Color(0x8f6bff), rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.055, 4, 30).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), RINGS), hue = new THREE.Color(); rings.frustumCulled = false; rings.renderOrder = 3; things.stand.add(rings); let sink = 0;
  function hover(s, dt, lift) {
    sink += dt * (0.45 + 1.5 * s.f); const top = 0.17 + lift, low = -0.012 - s.y; for (let i = 0; i < RINGS; i++) { const k = (sink + i / RINGS) % 1, r = (0.012 + 0.12 * Math.sqrt(k)) * (1 + 0.45 * s.f); m.makeScale(r, r, r).setPosition(0, top + (low - top) * k, 0); rings.setMatrixAt(i, m); rings.setColorAt(i, hue.set(0x2ff5d2).lerp(VIOLET, k * k)); }
    rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
  }
  const api = { start, set, drive, way, quat, walk, hover, roots, onThump: null }; return api;
}
