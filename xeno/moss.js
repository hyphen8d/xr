// Xeno: a clump of moss around something it dug up. He brushes it off, tuft by tuft, with a hand, a fingertip or a rub on the screen,
// and the crystal's light leaks out through the gaps until the last tufts let go by themselves.
//   const moss = createMoss({ motes, snd, buzz })
//   moss.wrap(crystal)               covers a crystal from things.shed(); crystal.moss is there while it is covered
//   moss.touch(crystal, points, hand)   tufts under these points come off;  moss.rub(crystal, ray, n)   the n tufts nearest to the pointer
//   moss.update(crystal, dt)         every frame;  moss.strip(crystal)   all of it off at once, without a word
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 15, LAST = 3, GAP = 0.055; // GAP: seconds between two tufts, so one swipe isn't all of it
export const MOSS = 0x8cc65a;

function tuft() { // a cushion of short, soft leaves around a dark middle
  const pos = [], nor = [], col = [], n = V(), side = V(), out = V(), p = V(), c = new THREE.Color(), dark = new THREE.Color(0x1d5a4c), mid = new THREE.Color(0x4fc05c), light = new THREE.Color(0xc8f58c), put = (q, m, k) => { pos.push(q.x, q.y, q.z); nor.push(m.x, m.y, m.z); c.copy(dark).lerp(mid, Math.min(1, k * 2)).lerp(light, Math.max(0, k * 2 - 1)); col.push(c.r, c.g, c.b); };
  const P = new THREE.IcosahedronGeometry(0.8, 0).attributes.position; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); put(p, n.copy(p).normalize(), 0.12); }
  for (let i = 0; i < 88; i++) { const y = 1 - (i + 0.5) / 88 * 2, q = i * 2.4, r = Math.sqrt(1 - y * y), w = 0.12 + (i % 4) * 0.025, l = 0.95 + (i * 5 % 7) * 0.05; n.set(Math.cos(q) * r, y, Math.sin(q) * r); side.set(Math.sin(i * 1.7), Math.cos(i * 2.3), Math.sin(i * 3.1)).cross(n).normalize(); out.copy(n).cross(side).multiplyScalar(0.32); // each leaf leans over its neighbour
    put(p.copy(n).multiplyScalar(0.68).addScaledVector(side, -w), n, 0.3); put(p.copy(n).multiplyScalar(0.68).addScaledVector(side, w), n, 0.36); put(p.copy(n).multiplyScalar(l).add(out), n, 0.75 + (i % 3) * 0.12); }
  const g = new THREE.BufferGeometry(); for (const [k, l] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, 3)); return g;
}

export function createMoss({ motes, snd, buzz }) {
  const geo = tuft(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), d = new THREE.Object3D(), a = V(), b = V();
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); }; // leaves are lit the same from both sides
  function wrap(o) {
    const m = new THREE.InstancedMesh(geo, mat, N), list = []; m.frustumCulled = false; o.mesh.add(m); o.r = 0.05; o.bare = 0;
    for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, q = i * 2.4, r = Math.sqrt(1 - y * y); list.push({ p: V(Math.cos(q) * r * 0.6, 0.32 + y * 0.72, Math.sin(q) * r * 0.6), v: V(), s: 0.36 + (i * 7 % 5) * 0.035, turn: i * 1.7, off: 0 }); m.setColorAt(i, new THREE.Color().setHSL(i % 5 === 3 ? 0.78 : 0.22 + (i * 3 % 7) * 0.03, 0.4, 0.8 + (i % 4) * 0.06)); }
    o.moss = { m, list, wait: 0, left: N }; draw(o); return o;
  }
  function draw(o) { o.moss.list.forEach((t, i) => { d.position.copy(t.p); d.rotation.set(t.turn, t.turn * 2 + t.off * 3, t.off * 4); d.scale.setScalar(Math.max(0.0001, t.s * (1 - t.off))); d.updateMatrix(); o.moss.m.setMatrixAt(i, d.matrix); }); o.moss.m.instanceMatrix.needsUpdate = true; }
  function drop(o, t, h) { // this one comes off and drifts down
    if (t.off) return; t.off = 0.001; t.v.copy(t.p).setY(0).multiplyScalar(1.6).setY(0.9); o.moss.left--; o.hop = Math.max(o.hop || 0, 0.35); motes.puff(o.mesh.localToWorld(a.copy(t.p)), { n: 3, color: MOSS, speed: 0.25, size: 0.014, up: -0.3 }); snd.play('brush', { at: a }); if (h) buzz(h, 0.35, 25);
    if (o.moss.left > LAST) return; for (const q of o.moss.list) if (!q.off) { q.off = 0.001; q.v.copy(q.p).setY(0).multiplyScalar(2.6).setY(1.2); } o.moss.left = 0; o.bare = 0.7; // the last few let go together, and there it is
    snd.play('unlock', { at: o.pos }); motes.puff(o.pos, { n: 30, color: o.color, speed: 0.6, size: 0.02 }); motes.puff(o.pos, { n: 14, color: MOSS, speed: 0.5, size: 0.016, up: -0.4 }); if (h) buzz(h, 0.7, 70); api.onBare?.(o);
  }
  const at = (o, t) => o.mesh.localToWorld(b.copy(t.p));
  function touch(o, points, h) { const M = o.moss; if (!M.left || M.wait > 0) return; let best = null, bd = 0.045; for (const t of M.list) if (!t.off) for (const p of points) { const k = at(o, t).distanceTo(p); if (k < bd) { bd = k; best = t; } } if (best) { M.wait = GAP; drop(o, best, h); } }
  function rub(o, ray, n = 1) { const M = o.moss; if (!M?.left || (n === 1 && M.wait > 0)) return; M.wait = GAP; const near = M.list.filter(t => !t.off).map(t => [ray.distanceToPoint(at(o, t)), t]).sort((x, y) => x[0] - y[0]).slice(0, n); for (const [k, t] of near) if (n > 1 || k < 0.05) drop(o, t); }
  function update(o, dt) {
    const M = o.moss; M.wait -= dt; let moving = false; for (const t of M.list) if (t.off && t.off < 1) { moving = true; t.off = Math.min(1, t.off + dt * 1.5); t.v.y -= dt * 5; t.p.addScaledVector(t.v, dt); } if (moving) draw(o); if (o.bare > 0) o.bare -= dt; else if (!M.left && !moving) strip(o);
  }
  function strip(o) { if (!o.moss) return; o.mesh.remove(o.moss.m); o.moss.m.dispose(); o.moss = null; o.bare = 0; o.r = 0.03; }
  const api = { wrap, touch, rub, update, strip, onBare: null }; return api;
}
