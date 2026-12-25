// Xeno's room: everything that grows. The great lantern tree over the nest, vines on the window, moss tufts, plants at the walls.
// Each function adds to shared builders: B.bark (wood), B.leaf (leaves, swaying), B.glow (what shines), and L (halos and baked light).
import * as THREE from 'three';
import { CX, CZ, R, H, D2R, TAU, CH, WIN, V, col, lerpC, mix, clamp, smooth, rnd, rr, wall, mossAt } from './shipkit.js';
import { LEAF } from './shippaint.js';

const { sin, cos, abs, max, min, pow, sqrt, PI } = Math;
export const C = { plum: col(0x3a1c4c), rose: col(0xd0506e), coral: col(0xff7a58), gold: col(0xf2b04a), honey: col(0xffc27c), amber: col(0xff9a38), lilac: col(0xb58cff), moss: col(0x7f9440), sprout: col(0xc9cf6a), deep: col(0x2c4a4a), bark: col(0xb7a3b4), barkDark: col(0x5b4766), ivory: col(0xffe6c4) };
const curve = (pts) => { const k = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); return (v) => { const t = clamp(v), p = k.getPoint(t); if (v !== t) p.addScaledVector(k.getTangent(t), (v - t) * 2); return p; }; };

function leaf(B, p, dir, len, wide, c, sway, ph, emit = 0) { // one folded leaf: four points, two triangles, and the picture cuts out its shape
  wide *= 1.55; len *= 1.1;
  const side = V(-dir.z, 0.15, dir.x).normalize(), up = side.clone().cross(dir).normalize(), base = B.pos.length / 3;
  const pts = [p, p.clone().addScaledVector(dir, len * 0.45).addScaledVector(side, wide).addScaledVector(up, wide * 0.5), p.clone().addScaledVector(dir, len * 0.45).addScaledVector(side, -wide).addScaledVector(up, wide * 0.5), p.clone().addScaledVector(dir, len)];
  pts.forEach((q, i) => { const t = i === 0 ? 0.62 : i === 3 ? 1.18 : 1, n = up.clone().addScaledVector(side, i === 1 ? -0.5 : i === 2 ? 0.5 : 0).normalize(); B.pos.push(q.x, q.y, q.z); B.nor.push(n.x, n.y, n.z); B.uv.push(...LEAF.cut[i]); B.col.push(c.r * t, c.g * t, c.b * t); B.emit.push(emit, emit * 0.8, emit * 0.6); B.sway.push(sway + (i ? 0.12 : 0), ph); B.chan.push(0, 0); });
  B.idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
}
function lantern(B, L, from, drop, r, tint, ph, sway) { // a seed lantern on a thread
  const y = from.y - drop, at = V(from.x, y, from.z), h = (v) => sway + drop * v * 0.6;
  B.bark.tube((v) => V(from.x, from.y - drop * v * 0.98 + 0.02, from.z), () => 0.006, 3, 3, { c: C.barkDark, sway: (u, v) => h(v), ph });
  B.bark.lathe(at.x, at.z, (v) => [r * 0.7 * cos(v * PI / 2) + 0.004, y + r * 0.62 + v * r * 0.7], 8, 3, { c: (u, v) => lerpC(C.gold, C.barkDark, v), sway: () => h(1), ph });
  B.glow.ball(V(at.x, y, at.z), r * 0.8, r, r * 0.8, 10, 7, { c: (u, v) => lerpC(tint, C.ivory, 0.1 + 0.3 * sin(v * PI)).multiplyScalar(mix(1.25, 0.7, v) * (Math.round(u * 10) % 2 ? 0.42 : 1)), ch: CH.breathe, p: ph, sway: () => h(1), ph });
  L.halo(at, r * 6.5, tint, 0.3, CH.breathe, ph, h(1));
  return at;
}

export function growTree(B, L, open) { // behind the nest, reaching out over it
  const root = wall(-51 * D2R, 0, 1.15), T = curve([root.clone().setY(-0.2), root.clone().add(V(0.05, 0.7, 0.1)), root.clone().add(V(0.38, 1.6, 0.28)), root.clone().add(V(0.2, 2.5, 0.75)), root.clone().add(V(0.62, 3.3, 1.2))]);
  const bark = (dark = 0) => ({ c: (u, v) => lerpC(C.barkDark, C.bark, 0.35 + 0.5 * v - dark + 0.18 * sin(u * TAU * 4)) });
  B.bark.tube(T, (v, a) => (0.2 + 0.24 * pow(1 - clamp(v), 3)) * (1 + 0.13 * sin(a * 4 + v * 5) + 0.06 * sin(a * 9 - v * 8)), 16, 16, { ...bark(), uvs: [3, 5] });
  for (let i = 0; i < 6; i++) { // roots gripping the floor
    const a = -0.6 + i * 0.75 + rr(-0.15, 0.15), l = rr(0.7, 1.25), q = (r, y, w = 0) => root.clone().add(V(cos(a + w) * r, y, sin(a + w) * r));
    B.bark.tube(curve([q(0.12, 0.75), q(0.34, 0.24), q(l * 0.65, 0.07, 0.15), q(l, -0.05, -0.1)]), (v) => mix(0.17, 0.035, pow(clamp(v), 0.7)), 7, 8, { ...bark(0.1), uvs: [1.5, 3] });
  }
  const top = T(1), clusters = [];
  const bough = (from, pts, r0, n = 9) => { const P = curve([from, ...pts]); B.bark.tube(P, (v) => mix(r0, r0 * 0.28, clamp(v)), 8, 10, { ...bark(), uvs: [2, 6] }); for (let i = 0; i < n; i++) { const v = mix(0.35, 1, i / (n - 1)); clusters.push([P(v).add(V(rr(-0.35, 0.35), rr(-0.05, 0.28), rr(-0.35, 0.35))), rr(0.3, 0.5) * mix(0.75, 1.1, v)]); } return P; };
  const O = V(NESTX, 0, NESTZ);
  const b1 = bough(top, [V(-3.3, 4.15, -3.9), V(-2.0, 4.25, -3.0), V(-0.9, 3.95, -2.6)], 0.17, 10);          // out over the nest toward the pad
  const b2 = bough(T(0.86), [V(-3.4, 3.9, -6.4), V(-1.8, 4.6, -7.1), V(0.3, 4.75, -7.2), V(1.7, 4.45, -7.3)], 0.15, 10); // along the top of the window
  const b3 = bough(T(0.92), [V(-5.0, 3.9, -3.2), V(-5.3, 4.1, -1.8), V(-5.0, 3.8, -0.6)], 0.14, 8);         // along the left wall
  const b4 = bough(b1(0.35), [V(-2.6, 4.7, -2.4), V(-2.7, 4.6, -1.2)], 0.09, 5);
  bough(b2(0.3), [V(-2.6, 4.1, -5.4), V(-1.8, 3.9, -4.9)], 0.08, 5);
  const inside = (p) => pow(Math.hypot(p.x - CX, p.z - CZ) / (R - 0.4), 4) + pow(max(0, p.y) / (H - 0.35), 4) < 1; // clear of the walls, the roof and their ribs
  for (const [p, r] of clusters) { // leaves: coral outside, gold where the light comes through
    const ph = rnd() * TAU, warm = rnd(); for (let i = 0; i < 32; i++) {
      const a = rnd() * TAU, u = rr(-0.75, 1), q = sqrt(1 - u * u), d = V(cos(a) * q, u * 0.7, sin(a) * q), at = p.clone().addScaledVector(d, r * rr(0.55, 1)); d.y -= 0.55; d.normalize(); const len = rr(0.16, 0.27), wide = rr(0.05, 0.075), c = lerpC(lerpC(col(0xd64a7a), col(0xff8f7a), warm), col(0xffcf8a), rnd() * 0.6 + (u < -0.2 ? 0.15 : 0)), sway = 0.8 + rr(0, 0.35), f = ph + rnd();
      if (inside(at) && inside(at.clone().addScaledVector(d, len * 1.1))) leaf(B.leaf, at, d, len, wide, c, sway, f, 0.05); } }
  // lanterns: the biggest one right over the nest
  const hang = (P, v, drop, r, t = C.honey) => { const at = lantern(B, L, P(v), drop, r, t, rnd() * TAU, 0.35); L.light(at, t, r * 4.6); return at; };
  hang(b1, 0.52, 1.35, 0.17); hang(b1, 0.7, 0.75, 0.1); hang(b1, 0.86, 1.05, 0.12, C.amber); hang(b1, 0.98, 0.6, 0.085); hang(b1, 0.3, 0.9, 0.11, C.amber);
  hang(b2, 0.35, 1.0, 0.11); hang(b2, 0.62, 0.55, 0.09); hang(b2, 0.95, 0.7, 0.1, C.amber); hang(b3, 0.45, 1.1, 0.13, C.amber); hang(b3, 0.8, 0.8, 0.11); hang(b4, 0.75, 1.1, 0.12); hang(b4, 1, 0.6, 0.08, C.amber);
  { const at = lantern(B, L, wall(170 * D2R, 4.6, 0.75), 1.9, 0.14, C.honey, 1, 0.2); L.light(at, C.honey, 0.8); } // over the caretaker's cushions
  return { hook: b1(0.6), top, root };
}
export const NESTX = -2.8, NESTZ = -3.6;

export function growVines(B) { // leaves trailing down over the top of the window: they throw the moving shade on the floor
  for (const [x, len] of [[-0.86, 1.9], [-0.74, 1.3], [-0.6, 0.85], [-0.46, 1.15], [-0.2, 0.55], [0.08, 0.7], [0.27, 0.45], [0.56, 0.6], [0.72, 0.9], [0.86, 1.3]]) {
    const th = x * WIN.half, r = pow(1 - pow(abs(x), 2.8), 1 / 2.8), s = WIN.s + r * WIN.h + 0.05, ph = rnd() * TAU, p0 = wall(th, s, 0.3), n = Math.round(len * 13);
    const at = (v) => V(p0.x + 0.05 * sin(v * 5 + ph), p0.y - v * len, p0.z + 0.04 * cos(v * 4 + ph));
    B.leaf.tube(at, (v) => 0.011 * (1.2 - v * 0.7), 3, 6, { c: C.moss, sway: (u, v) => v * len * 0.7, ph });
    for (let i = 0; i < n; i++) { const v = (i + 0.6) / n, a = i * 2.4 + ph; leaf(B.leaf, at(v), V(cos(a) * 0.8, -0.55, sin(a) * 0.8).normalize(), rr(0.11, 0.17) * (1.15 - v * 0.4), rr(0.032, 0.045), lerpC(C.moss, C.sprout, rnd()), v * len * 0.7, ph, 0.02); }
  }
}
export function growMoss(B, keep) { // tufts that bend under Xeno's feet
  let cx = 0, cz = 0, m = 0, ok = false;
  for (let i = 0; i < 9000; i++) { // four blades to a tuft
    if (i % 4 === 0) { cx = rr(-2.6, 2.6); cz = rr(-3.4, 1.2); m = mossAt(cx, cz); ok = m > 0.02 && rnd() < 0.35 + 0.65 * smooth(1.1, 0.1, m) && !keep(cx, cz); } if (!ok) continue;
    const x = cx + rr(-0.016, 0.016), z = cz + rr(-0.016, 0.016), h = rr(0.03, 0.075) * (m < 0.3 ? 1.35 : 1), a = rnd() * TAU, c = lerpC(col(0x5f6b33), C.sprout, rnd() * 0.45), ph = rnd() * TAU, base = B.pos.length / 3, w = 0.009, l = rr(0.015, 0.045), b = a + rr(-1, 1);
    for (const [dx, y, dz, t] of [[cos(a) * w, 0, sin(a) * w, 0.45], [-cos(a) * w, 0, -sin(a) * w, 0.45], [cos(b) * l, h, sin(b) * l, 1.25]]) { B.pos.push(x + dx, y, z + dz); B.nor.push(0, 1, 0); B.uv.push(...LEAF.plain); B.col.push(c.r * t, c.g * t, c.b * t); B.emit.push(0, 0, 0); B.sway.push(y ? 0.24 : 0, ph); B.chan.push(0, 0); }
    B.idx.push(base, base + 1, base + 2);
  }
}

function bells(B, L, x, z, s, n, tint) { // arching stems with glowing bells
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rr(-0.4, 0.4), h = s * rr(0.7, 1.25), out = s * rr(0.22, 0.42), ph = rnd() * TAU, path = (v) => V(x + cos(a) * out * v * v, h * (v * 1.35 - 0.38 * v * v * v), z + sin(a) * out * v * v), tip = path(1), br = s * rr(0.075, 0.12);
    B.leaf.tube(path, (v) => s * mix(0.03, 0.01, v), 4, 6, { c: (u, v) => lerpC(C.deep, C.moss, v), sway: (u, v) => max(0, v) * h, ph });
    B.glow.lathe(tip.x, tip.z, (v) => [br * (0.25 + 0.85 * pow(1 - v, 0.6)), tip.y - br * 1.5 * (1 - v) + 0.01], 8, 4, { c: (u, v) => lerpC(C.ivory, tint, v * 1.6).multiplyScalar(mix(1.25, 0.6, v)), ch: CH.breathe, p: ph, sway: () => h, ph });
    B.glow.lathe(tip.x, tip.z, (v) => [br * 1.1 * v, tip.y - br * 1.5 + 0.01], 8, 1, { c: C.ivory, ch: CH.breathe, p: ph, sway: () => h, ph, });
    L.halo(V(tip.x, tip.y - br, tip.z), br * 5, tint, 0.26, CH.breathe, ph, h);
  }
  L.light(V(x, s, z), tint, 0.4 * s);
}
function fronds(B, x, z, s, n, cA, cB) { // broad curling leaves
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rr(-0.25, 0.25), h = s * rr(0.75, 1.2), out = s * rr(0.45, 0.75), w = s * rr(0.1, 0.16), ph = rnd() * TAU, bx = cos(a), bz = sin(a);
    B.leaf.surf(2, 6, (u, v) => { const k = (u - 0.5) * 2, wd = w * pow(sin(PI * clamp(0.06 + v * 0.94)), 0.7), r = out * pow(max(v, 0), 1.5) * 1.1, y = h * (v * 1.7 - 0.95 * v * v); return V(x + bx * r - bz * wd * k, y + abs(k) * wd * 0.45, z + bz * r + bx * wd * k); },
      { c: (u, v) => lerpC(cA, cB, v * 1.1 - abs(u - 0.5) * 0.7), sway: (u, v) => max(0, v) * h, ph, uvf: LEAF.broad });
  }
}
function caps(B, L, x, z, s, n, tint) { // mushrooms with lit gills
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = i ? s * rr(0.25, 0.5) : 0, h = s * rr(0.3, 0.85) * (i ? 0.7 : 1), r = h * rr(0.42, 0.55), px = x + cos(a) * d, pz = z + sin(a) * d, ph = rnd() * TAU;
    B.bark.tube((v) => V(px, h * v, pz), (v) => r * mix(0.3, 0.16, v), 6, 3, { c: (u, v) => lerpC(C.bark, C.ivory, v * 0.6) });
    B.bark.lathe(px, pz, (v) => [r * cos(v * PI / 2) * (1 + 0.06 * sin(v * 9)), h * 0.92 + sin(v * PI / 2) * r * 0.62], 12, 5, { c: (u, v) => lerpC(C.coral, C.rose, v) });
    for (let k = 0; k < 5; k++) { const q0 = k * 2.4 + a, e = k ? 0.55 + 0.35 * (k % 3) : 1.35, s0 = 0.085 + 0.03 * (k % 2), on = (q, l) => V(px + cos(q) * cos(l) * r * 1.015, h * 0.92 + sin(l) * r * 0.635, pz + sin(q) * cos(l) * r * 1.015); B.bark.surf(5, 1, (u, v) => on(q0 + cos(u * TAU) * s0 * 1.5 * v / max(0.3, cos(e)), e + sin(u * TAU) * s0 * 1.6 * v), { c: C.ivory, uvs: [0.1, 0.1] }); } // pale spots
    B.glow.lathe(px, pz, (v) => [r * mix(0.15, 0.97, v), h * mix(1, 0.915, v)], 12, 1, { c: (u, v) => tint.clone().multiplyScalar(mix(1.2, 0.5, v)), ch: CH.breathe, p: ph });
    L.halo(V(px, h * 0.8, pz), r * 2.6, tint, 0.18, CH.breathe, ph, 0);
  }
  L.light(V(x, 0.35 * s, z), tint, 0.25 * s);
}
export function growPlants(B, L) { // [degrees from the window, metres in from the wall, kind, size]; the wall at 95..116 stays free. Keep leaves off walls, ribs and each other: node tools/xenoplants.cjs
  for (const [d, inn, k, s] of [
    [-33, 0.75, 'cap', 0.8], [-24, 0.65, 'frond', 0.55], [-12, 0.85, 'cap', 0.5], [14, 0.6, 'frond', 0.5], [26, 0.9, 'cap', 0.7], [37, 1.0, 'frond', 0.8], [48, 0.8, 'bell', 1.3],
    [90, 1.15, 'bell', 1.05], [122, 1.15, 'frond', 1.2], [133, 0.8, 'bell', 1.5], [-76, 1.05, 'frond', 1.0], [-84, 1.05, 'cap', 1.0], [-103, 0.8, 'bell', 1.45], [-113, 1.1, 'frond', 1.1], [-131, 0.75, 'cap', 1.1], [-144, 1.1, 'frond', 1.2], [150, 0.8, 'frond', 1.0], [-169, 1.1, 'bell', 1.35],
  ]) {
    const p = wall(d * D2R, 0, inn);
    if (k === 'bell') { bells(B, L, p.x, p.z, s, 5, d % 2 ? col(0xffc48e) : C.lilac); fronds(B, p.x, p.z, s * 0.4, 6, C.deep, C.moss); }
    if (k === 'frond') fronds(B, p.x, p.z, s, 9, C.deep, d % 2 ? C.sprout : C.moss);
    if (k === 'cap') caps(B, L, p.x, p.z, s, 4, C.honey);
  }
}
