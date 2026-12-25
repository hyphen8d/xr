// Xeno: what the creature is made of, at any age. a = 0 is just hatched (big head, short legs, stubby crystals),
// a = 1 is a full-grown beast. Everything is in body units: the shoulders are about 1 unit up, +z is forward, +x its left.
//   const A = anatomy(a)     bones (rest positions), shapes for sculpt.js, eyes, touch balls, limb lengths
//   const job = grow(A)      a generator that makes the finished BufferGeometry (sculpt.js + crystals, horns, claws, teeth)
import * as THREE from 'three';
import { sculpt } from './sculpt.js';

export const BONES = ['hips', 'spine', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'finL', 'finR', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5',
  'FL1', 'FL2', 'FL3', 'FR1', 'FR2', 'FR3', 'HL1', 'HL2', 'HL3', 'HR1', 'HR2', 'HR3', 'lipL', 'lipR'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), arr = (v) => [v.x, v.y, v.z];

export function anatomy(a) {
  const L = (b, c) => b + (c - b) * a, P = {};
  P.hips = V(0, L(0.62, 0.88), L(-0.24, -0.44)); P.spine = V(0, L(0.65, 0.92), L(0, -0.02)); P.chest = V(0, L(0.68, 0.94), L(0.2, 0.36));
  P.neck1 = V(0, L(0.82, 1.1), L(0.32, 0.58)); P.neck2 = V(0, L(0.93, 1.34), L(0.4, 0.8)); P.head = V(0, L(1.02, 1.54), L(0.46, 0.94));
  const R = L(0.4, 0.27), H = P.head.clone().add(V(0, L(0.13, 0.05), L(0.17, 0.12))); // the skull
  const muz = H.clone().add(V(0, L(-0.13, -0.06), L(0.31, 0.36))); // tip of the snout
  P.jaw = H.clone().add(V(0, L(-0.2, -0.13), L(0.02, 0.02)));
  P.finL = H.clone().add(V(R * 0.72, R * 0.42, -R * 0.32)); P.finR = P.finL.clone().setX(-P.finL.x);
  const tl = L(0.17, 0.27); P.tail1 = P.hips.clone().add(V(0, 0.06, L(-0.2, -0.24))); for (let i = 2; i <= 5; i++) P[`tail${i}`] = P[`tail${i - 1}`].clone().add(V(0, i < 4 ? -0.02 : 0.02, -tl));
  const tip = P.tail5.clone().add(V(0, 0.05, -tl * 0.8));
  const legs = {};
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? 1 : -1;
    P[`F${s}1`] = V(x * L(0.23, 0.25), L(0.56, 0.82), L(0.25, 0.42)); P[`F${s}2`] = V(x * L(0.27, 0.28), L(0.33, 0.47), L(0.2, 0.31)); P[`F${s}3`] = V(x * L(0.27, 0.27), 0.1, L(0.28, 0.42));
    P[`H${s}1`] = V(x * L(0.22, 0.22), L(0.54, 0.8), L(-0.26, -0.44)); P[`H${s}2`] = V(x * L(0.29, 0.3), L(0.35, 0.49), L(-0.14, -0.26)); P[`H${s}3`] = V(x * L(0.28, 0.28), 0.1, L(-0.28, -0.5));
  }
  const col = (p, q, ra, rb, k, bone) => ({ a: arr(p), b: arr(q), ra, rb, k, ...(Array.isArray(bone) ? { bones: bone.map(n => B[n]) } : { bone: B[bone] }) });
  const egg = (c, r, k, bone, q) => ({ c: arr(c), r, k, q, bone: B[bone] });
  const k = 0.16, body = [
    egg(P.chest.clone().add(V(0, L(0.01, 0.0), 0.02)), [L(0.29, 0.29), L(0.29, 0.34), L(0.29, 0.34)], k, 'chest'),
    col(P.hips, P.spine, L(0.27, 0.25), L(0.29, 0.26), k, ['hips', 'spine']), col(P.spine, P.chest, L(0.29, 0.26), L(0.28, 0.29), k, ['spine', 'chest']),
    egg(P.hips.clone().add(V(0, 0, -0.03)), [L(0.27, 0.26), L(0.26, 0.27), L(0.27, 0.3)], k, 'hips'),
    col(P.chest.clone().add(V(0, 0.08, 0.06)), P.neck2, L(0.24, 0.23), L(0.2, 0.155), k, ['neck1', 'neck2']), col(P.neck2, P.head.clone().add(V(0, 0, 0.03)), L(0.2, 0.15), L(0.22, 0.15), 0.1, ['neck2', 'head']),
    // the head: a wide skull, heavy cheeks, a short snout with a soft brow
    egg(H, [R, R * L(0.97, 0.9), R * L(0.92, 1.12)], 0.12, 'head'),
    ...[1, -1].map(x => egg(H.clone().add(V(x * R * 0.55, -R * 0.36, R * 0.3)), [R * 0.5, R * 0.42, R * 0.52], 0.1, 'head')),
    col(H.clone().add(V(0, -R * 0.16, R * 0.5)), muz, R * 0.52, R * L(0.36, 0.42), 0.12, 'head'),
    ...[1, -1].map(x => egg(muz.clone().add(V(x * R * 0.18, R * 0.02, R * 0.12)), [R * 0.25, R * 0.24, R * 0.24], 0.06, 'head')),
    ...[1, -1].map(x => col(H.clone().add(V(x * R * 0.36, R * L(0.36, 0.36), R * 0.76)), H.clone().add(V(x * R * 0.74, R * L(0.32, 0.46), R * 0.36)), R * L(0.12, 0.13), R * L(0.1, 0.16), 0.12, 'head')),
    egg(muz.clone().add(V(0, R * 0.17, R * 0.24)), [R * 0.2, R * 0.12, R * 0.12], 0.05, 'head'),
  ];
  for (let i = 1; i <= 5; i++) { const w = (t) => L(0.17, 0.2) * (1 - t * 0.135), p = P[`tail${i}`], q = i < 5 ? P[`tail${i + 1}`] : tip; body.push(col(i === 1 ? P.hips.clone().add(V(0, 0.04, -0.08)) : p, q, w(i - 1), w(i) * (i === 5 ? 0.8 : 1), 0.08, i < 5 ? [`tail${i}`, `tail${i + 1}`] : 'tail5')); }
  // a leaf-shaped fan at the end of the tail
  body.push(egg(tip.clone().add(V(0, 0.03, -0.07)), [0.035, L(0.13, 0.17), L(0.16, 0.24)], 0.06, 'tail5', new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0, 0))));
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? 1 : -1, f = [1, 2, 3].map(i => P[`F${s}${i}`]), h = [1, 2, 3].map(i => P[`H${s}${i}`]);
    body.push(col(f[0].clone().add(V(-x * 0.03, 0, 0)), f[1], L(0.165, 0.17), L(0.125, 0.115), 0.1, `F${s}1`), col(f[1], f[2], L(0.125, 0.115), L(0.115, 0.1), 0.06, `F${s}2`));
    body.push(col(h[0], h[1], L(0.19, 0.23), L(0.135, 0.135), 0.1, `H${s}1`), col(h[1], h[2], L(0.13, 0.13), L(0.11, 0.095), 0.06, `H${s}2`));
    for (const [n, p] of [['F', f[2]], ['H', h[2]]]) { // big soft paws with three round toes
      body.push(egg(p.clone().add(V(0, -0.015, 0.05)), [0.135, 0.095, 0.15], 0.06, `${n}${s}3`));
      for (const t of [-1, 0, 1]) body.push(egg(p.clone().add(V(t * 0.082, -0.04, t ? 0.15 : 0.18)), [0.056, 0.056, 0.075], 0.03, `${n}${s}3`));
    }
    // three fin fronds on each side of the head: how it feels shows here
    for (const [i, [up, back, len, w]] of [[0.85, -0.5, 0.98, 0.2], [0.25, -0.72, 0.84, 0.17], [-0.3, -0.75, 0.62, 0.14]].entries()) {
      const d = V(x * 0.85, up, back).normalize(), l = R * len * L(1, 1.15), o = P[`fin${s}`].clone().add(V(-x * R * (0.04 + i * 0.02), -R * 0.24 * i, -R * 0.05 * i)), c = o.clone().addScaledVector(d, l * 0.5);
      const n = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d.clone().cross(n), d, n)); // thin front to back
      body.push({ ...egg(c, [w * R * 1.5, l * 0.62, Math.max(0.034, R * 0.08)], 0.05, `fin${s}`, q.clone()), fin: true });
    }
  }
  // the mouth: a wedge-shaped hollow that opens from the hinge, modelled a little open; the jaw closes it. mid = the height of the line between the lips,
  // plan = how far outside the mouth a point is seen from above, d = distance to the hollow
  const lips = { w: R * L(0.5, 0.56), gape: 0.2, hinge: P.jaw.z - R * 0.1, back: muz.z - R * 0.22 };
  lips.mid = (x) => muz.y - R * 0.2 + R * 0.12 * Math.min(1.6, (x / lips.w) ** 2);
  lips.plan = (x, z) => z > lips.back ? Math.abs(x) - lips.w : (Math.hypot(x / lips.w, (z - lips.back) / (R * 0.45)) - 1) * R * 0.45;
  lips.d = (x, y, z) => { const u = Math.abs(y - lips.mid(x)) - Math.max(0, z - lips.hinge) * lips.gape * 0.5 * Math.sqrt(Math.max(0, Math.min(1, -lips.plan(x, z) / (R * 0.22)))), v = lips.plan(x, z), k = R * 0.06, h = Math.max(k - Math.abs(u - v), 0) / k; return Math.max(u, v) + h * h * k * 0.25; };
  for (const [n, x] of [['lipL', 1], ['lipR', -1]]) P[n] = V(x * lips.w, lips.mid(lips.w), muz.z + R * 0.02);
  const J = P.jaw, jt = muz.clone().add(V(0, -R * 0.28, -R * 0.02));
  const jaw = [col(J.clone().add(V(0, -R * 0.02, R * 0.1)), jt, R * 0.36, R * 0.25, 0.05, 'jaw'), ...[1, -1].map(x => egg(J.clone().add(V(x * R * 0.3, -R * 0.02, R * 0.42)), [R * 0.3, R * 0.22, R * 0.5], 0.08, 'jaw'))];
  body.push(...jaw);
  const er = R * L(0.33, 0.29), eye = V(R * L(0.53, 0.6), R * L(0.06, 0.14), R * L(0.62, 0.66)), dir = V(L(0.42, 0.6), L(0.04, 0.08), 1).normalize();
  const eyes = [1, -1].map(x => ({ x, r: er, p: H.clone().add(V(x * eye.x, eye.y, eye.z)), dir: V(x * dir.x, dir.y, dir.z) }));
  // round places a hand can stroke: [name, bone, centre, radius]
  const touch = [['top', 'head', H.clone().add(V(0, R * 0.3, -R * 0.05)), R * 0.72], ['nose', 'head', muz, R * 0.42], ['chin', 'jaw', jt.clone().lerp(J, 0.4), R * 0.4], ['cheek', 'head', H.clone().add(V(R * 0.55, -R * 0.2, 0)), R * 0.55], ['cheek', 'head', H.clone().add(V(-R * 0.55, -R * 0.2, 0)), R * 0.55],
    ['neck', 'neck1', P.neck1.clone().lerp(P.neck2, 0.4), L(0.23, 0.2)], ['back', 'chest', P.chest.clone(), 0.31], ['back', 'spine', P.spine.clone(), 0.28], ['rump', 'hips', P.hips.clone(), 0.28], ['tail', 'tail2', P.tail2.clone(), 0.16], ['tail', 'tail4', P.tail4.clone(), 0.13], ['fin', 'finL', P.finL.clone().add(V(R * 0.4, R * 0.1, -R * 0.2)), R * 0.4], ['fin', 'finR', P.finR.clone().add(V(-R * 0.4, R * 0.1, -R * 0.2)), R * 0.4]].map(([zone, bone, c, r]) => ({ zone, bone, c, r }));
  return { a, P, R, H, muz, jt, tip, body, lips, eyes, touch, mouth: muz.clone().add(V(0, -R * 0.3, R * 0.12)), bud: tip.clone().add(V(0, 0.07, -L(0.19, 0.27))), gem: H.clone().add(V(0, R * L(0.74, 0.7), R * L(0.56, 0.66))) };
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const lin = (hex) => new THREE.Color(hex).toArray();

export function* grow(A, cell) {
  const { a, P, R, H, muz } = A, L = (b, c) => b + (c - b) * a, spots = [];
  const spot = (x, y, z, r) => spots.push([x, y, z, r, y > H.y + R * 0.6], [-x, y, z, r, y > H.y + R * 0.6]);
  // glowing marks: a line of dots down each side that gets busier with age, dots on the cheeks and thighs, rings on the tail
  const n = Math.round(L(5, 7)); for (let i = 0; i < n; i++) { const t = i / (n - 1), z = P.chest.z + 0.14 + (P.hips.z - 0.16 - P.chest.z - 0.14) * t, y = P.chest.y + (P.hips.y - P.chest.y) * t; spot(0.25, y + 0.14 + Math.sin(t * 6.3) * 0.02, z, L(0.052, 0.04) * (1 - Math.abs(t - 0.4) * 0.5)); if (a > 0.3 && i % 2) spot(0.27, y + 0.0, z + 0.03, 0.036); }
  for (const [x, y, z, r] of [[0.8, -0.3, 0.36, 0.055], [0.86, -0.04, 0.08, 0.042], [0.74, -0.54, 0.06, 0.036], [0.3, 0.8, 0.1, 0.06], [0.36, 0.78, -0.18, 0.045]]) spot(x * R, H.y + y * R, H.z + z * R, r * R * 2);
  spot(P.HL1.x + 0.19, P.HL1.y - 0.02, P.HL1.z + 0.02, 0.05); spot(P.HL1.x + 0.19, P.HL1.y - 0.16, P.HL1.z + 0.06, 0.036); spot(P.FL1.x + 0.15, P.FL1.y - 0.06, P.FL1.z, 0.045); spot(P.FL1.x + 0.15, P.FL1.y - 0.19, P.FL1.z - 0.03, 0.034);
  const top = mix(lin(0x1f9aa8), lin(0x1b4f86), a), deep = mix(lin(0x2a63b8), lin(0x1a1f55), a), belly = mix(lin(0xc9f2e4), lin(0x9fd0d8), a), paw = mix(lin(0x2b57a6), lin(0x161a44), a);
  // marks and mouth are stored so that skin.js can draw their edges sharp at any size: a round mark as the way to its middle (in radii, so 1 = the rim;
  // the third number is there to keep two marks from mixing), the tail's rings and the mouth as distances from their rims
  const marks = (x, y, z, name) => {
    let near = 9, o = [0, 0, 9]; for (const [sx, sy, sz, r, top] of spots) { if (sx * x < 0) continue; const u = (top ? x - sx : y - sy) / r, v = (z - sz) / r, d = Math.hypot(u, v, (top ? y - sy : x - sx) / r * 0.3); if (d < near) { near = d; o = d < 3 ? [u, v, Math.max(0, d - 1.3) * 16] : [0, 0, 9]; } }
    let ring = -1; if (name.startsWith('tail')) { const t = (P.tail1.z - z) / (P.tail1.z - A.tip.z); ring = Math.max(Math.min((Math.cos(t * L(16, 24)) - 0.78) * 1.4, (t - 0.24) * 8, (0.9 - t) * 8), (t - 1.1) * 3); }
    const d = z > P.head.z ? A.lips.d(x, y, z) : 9;
    return [...o, ring, Math.max(-1, 1 - d / (R * 0.09)) + (d < R * 0.05 ? Math.max(0, muz.z + R * 0.2 - z) / R : 0)];
  };
  const paint = (...a) => { const c = colour(...a); return [...c, ...marks(a[0], a[1], a[2], BONES[a[7]])]; };
  const colour = (x, y, z, nx, ny, nz, g, bone) => {
    const name = BONES[bone]; let c, glow = 0, kind = 0;
    const line = z > P.chest.z ? P.chest.y + (z - P.chest.z) * 0.35 : P.chest.y, isHead = /^head|^jaw|^lip|^fin/.test(name) || (/^neck2/.test(name) && z > P.head.z + 0.04 && y > P.head.y);
    if (name.startsWith('fin') && Math.hypot(x - P[name].x, y - P[name].y, z - P[name].z) > R * 0.3) { // fins: dark at the root, glowing toward the rim
      const o = P[name], d = Math.hypot(x - o.x, y - o.y, z - o.z) / (R * L(1, 1.15)), rib = 0.75 + 0.25 * Math.cos(Math.atan2(y - o.y, Math.abs(x - o.x)) * 26); return [...mix(mix(top, deep, 0.35), mix(top, lin(0x7a4fd0), 0.55), ss(0.25, 0.8, d)), ss(0.5, 1.0, d) * 0.62 * rib, 0]; }
    if (isHead) { const t = ss(-0.15, -0.5, (y - H.y) / R) * ss(-0.1, 0.6, (z - H.z) / R); c = mix(mix(top, deep, ss(0.35, 0.85, (y - H.y) / R)), belly, t); }
    else if (/^[FH][LR]/.test(name) && y < P.FL1.y - 0.12) { c = mix(paw, top, ss(0.12, 0.42, y)); if (y < 0.035) c = mix(c, lin(0xe07aa8), 0.7); }
    else if (name.startsWith('tail')) { const t = (P.tail1.z - z) / (P.tail1.z - A.tip.z); c = mix(mix(top, deep, ss(-0.2, 0.9, ny)), belly, ss(-0.2, -0.8, ny) * (1 - ss(0.7, 1, t))); c = mix(c, deep, ss(0.6, 1.1, t)); }
    else { c = mix(top, deep, ss(0.05, 0.75, ny)); c = mix(c, belly, ss(0.02, -0.16, y - line + 0.05) * ss(0.35, -0.35, ny) * ss(0.24, 0.17, Math.abs(x))); }
    if (!isHead && z > P.chest.z) c = mix(c, belly, ss(0.0, 0.55, nz) * ss(0.45, -0.05, ny) * ss(0.2, 0.13, Math.abs(x)) * ss(P.FL1.y - 0.2, P.FL1.y - 0.06, y));
    return [...c, glow, kind];
  };
  // below the line between the lips the jaw moves the skin, above it the skull; past the corners one melts into the other. The corners follow the smile
  const weigh = (x, y, z, W) => {
    const h = W[B.head] + W[B.jaw]; if (h <= 0) return; const l = A.lips, e = 0.006 + Math.max(0, l.plan(x, z)) * 0.8, u = y - l.mid(Math.min(Math.abs(x), l.w)), j = ss(e, -e, u) * ss(l.hinge - R * 0.1, l.hinge + R * 0.4, z);
    const c = P.lipL, q = 0.8 * ss(R * 0.42, R * 0.04, Math.hypot(Math.abs(x) - c.x, (y - c.y) * 1.2, (z - c.z) * 0.8)); W[B.head] = h * (1 - j) * (1 - q); W[B.jaw] = h * j * (1 - q); W[x > 0 ? B.lipL : B.lipR] = h * q;
  };
  const m = yield* sculpt({ groups: [A.body], weigh, cut: [...A.eyes.map(e => ({ d: (x, y, z) => Math.hypot(x - e.p.x, y - e.p.y, z - e.p.z) - e.r * 0.8, k: 0.04 })), { d: A.lips.d, k: R * 0.07 }], cell: cell || 0.024, bones: BONES, paint, blend: 0.045 });

  // hard parts: crystals down the back, a gem on the brow, horns, claws and little fangs
  const tri = (A1, B1, C1, bone, col, glow, kind, N) => { const i = m.position.length / 3, nn = N || B1.clone().sub(A1).cross(C1.clone().sub(A1)).normalize(); for (const v of [A1, B1, C1]) { m.position.push(v.x, v.y, v.z); m.normal.push(nn.x, nn.y, nn.z); m.color.push(...col); m.info.push(glow, kind); m.spot.push(0, 0, 9); m.mark.push(-1, -1); m.skinIndex.push(B[bone], 0, 0, 0); m.skinWeight.push(1, 0, 0, 0); } m.index.push(i, i + 1, i + 2); };
  const frame = (d) => { const s = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), u = s.clone().cross(d).normalize(); return [u, d.clone().cross(u)]; };
  function crystal(bone, p, d, len, r, sides = 6) {
    d = d.clone().normalize(); const [u, w] = frame(d), ring = (t, k) => Array.from({ length: sides }, (_, i) => { const q = i / sides * 6.283 + 0.4; return p.clone().addScaledVector(d, len * t).addScaledVector(u, Math.cos(q) * r * k).addScaledVector(w, Math.sin(q) * r * k); });
    const lo = ring(-0.25, 0.75), mid = ring(0.62, 1), tip = p.clone().addScaledVector(d, len).addScaledVector(u, r * 0.2), c0 = lin(0x2476b8), c1 = lin(0x8fe6ff);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; tri(lo[i], lo[j], mid[j], bone, c0, 0.16, 1); tri(lo[i], mid[j], mid[i], bone, c0, 0.24, 1); tri(mid[i], mid[j], tip, bone, c1, 0.55, 1); }
  }
  function spike(bone, pts, r, col, kind = 2) { // a smooth curved cone through pts
    const N = 7, rows = pts.map((p, i) => { const d = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(), [u, w] = frame(d), k = r * (1 - i / (pts.length - 1)); return Array.from({ length: N }, (_, q) => { const t = q / N * 6.283, o = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); return [p.clone().addScaledVector(o, k), o]; }); });
    const base = m.position.length / 3; rows.forEach((row, i) => row.forEach(([p, o]) => { m.position.push(...arr(p)); m.normal.push(...arr(o)); m.color.push(...mix(col, lin(0xf6f2e0), i / rows.length)); m.info.push(0, kind); m.spot.push(0, 0, 9); m.mark.push(-1, -1); m.skinIndex.push(B[bone], 0, 0, 0); m.skinWeight.push(1, 0, 0, 0); }));
    for (let i = 0; i < rows.length - 1; i++) for (let q = 0; q < N; q++) { const x = base + i * N + q, y = base + i * N + (q + 1) % N; m.index.push(x, y, y + N, x, y + N, x + N); }
  }
  const back = [['neck2', P.neck2, 0.6, 0.2, 0.16], ['neck1', P.neck1, 0.8, 0.0, 0.2], ['chest', P.chest.clone().add(V(0, 0, 0.0)), 1, -0.25, L(0.26, 0.32)], ['spine', P.spine.clone().add(V(0, 0, 0.06)), 0.9, -0.3, L(0.26, 0.24)], ['spine', P.spine.clone().add(V(0, 0, -0.14)), 0.8, -0.4, L(0.26, 0.23)], ['hips', P.hips.clone().add(V(0, 0, -0.08)), 0.66, -0.5, L(0.24, 0.24)], ['tail1', P.tail2.clone().add(V(0, 0, 0.08)), 0.45, -0.6, L(0.14, 0.17)], ['tail3', P.tail3.clone().add(V(0, 0, -0.02)), 0.34, -0.7, L(0.12, 0.13)]];
  for (const [bone, p, s, tilt, up] of back) { const len = L(0.1, 0.6) * s, r = L(0.036, 0.085) * (0.5 + s * 0.5), b = p.clone().add(V(0, up, 0)); crystal(bone, b, V(0, 1, tilt - 0.15), len, r); if (a > 0.25 && s > 0.6) for (const x of [1, -1]) crystal(bone, b.clone().add(V(x * r * 1.5, -0.04, 0.03)), V(x * 0.55, 1, tilt), len * 0.55, r * 0.66, 5); }
  crystal('head', A.gem.clone().add(V(0, -0.012, 0)), V(0, 0.72, 0.7), R * 0.2, R * 0.1);
  if (a > 0.2) for (const x of [1, -1]) { const h = L(-0.08, 0.5), p = H.clone().add(V(x * R * 0.42, R * 0.6, R * 0.05)); spike('head', [0, 0.3, 0.6, 0.85, 1].map(t => p.clone().add(V(x * h * 0.34 * t, h * (0.5 * t + 0.35 * t * t), -h * (0.95 * t - 0.45 * t * t)))), L(0.02, 0.07), lin(0x3a4a86)); }
  for (const l of ['FL3', 'FR3', 'HL3', 'HR3']) for (const t of [-1, 0, 1]) { const p = P[l].clone().add(V(t * 0.082, -0.045, (t ? 0.15 : 0.18) + 0.052)); spike(l, [p, p.clone().add(V(t * 0.004, -0.008, L(0.02, 0.045))), p.clone().add(V(t * 0.006, -0.03, L(0.036, 0.075)))], L(0.019, 0.025), lin(0xbfc7d8)); }
  for (const x of [1, -1]) { // nostrils: dark dimples laid on the skin at the tip of the snout
    let k = 0, best = 9; const n = m.position.length / 3, w = V(x * R * 0.17, muz.y + R * L(0.14, 0.16), muz.z + R * 0.45); for (let i = 0; i < n; i++) { const d = Math.hypot(m.position[i * 3] - w.x, m.position[i * 3 + 1] - w.y, m.position[i * 3 + 2] - w.z); if (d < best) { best = d; k = i; } }
    const p = V().fromArray(m.position, k * 3).setX(w.x), N = V().fromArray(m.normal, k * 3), [u, v] = frame(N), base = m.position.length / 3, r = R * L(0.075, 0.1), S = 12;
    for (const [q, h] of [[0, 0.12], [0.6, 0.1], [1, -0.1]]) for (let i = 0; i < S; i++) { const t = i / S * 6.283, o = p.clone().addScaledVector(u, Math.cos(t) * r * q).addScaledVector(v, Math.sin(t) * r * q * 0.72).addScaledVector(N, r * h); m.position.push(...arr(o)); m.normal.push(...arr(N)); m.color.push(0.008, 0.035, 0.06); m.info.push(0, 4); m.spot.push(0, 0, 9); m.mark.push(-1, -1); m.skinIndex.push(B.head, 0, 0, 0); m.skinWeight.push(1, 0, 0, 0); }
    for (let q = 0; q < 2; q++) for (let i = 0; i < S; i++) { const a0 = base + q * S + i, b0 = base + q * S + (i + 1) % S; m.index.push(a0, a0 + S, b0 + S, a0, b0 + S, b0); }
  }
  for (const x of [1, -1]) { const p = V(x * R * 0.27, A.lips.mid(R * 0.27) + R * 0.16, muz.z + R * 0.26); spike('head', [p, p.clone().add(V(0, -R * 0.12, 0.004)), p.clone().add(V(0, -R * L(0.18, 0.28), -0.004))], R * 0.045, lin(0xf2f6ee)); }

  const g = new THREE.BufferGeometry(), set = (n, T, s, src) => g.setAttribute(n, new THREE.BufferAttribute(new T(src), s));
  set('position', Float32Array, 3, m.position); set('normal', Float32Array, 3, m.normal); set('color', Float32Array, 3, m.color); set('info', Float32Array, 2, m.info); set('spot', Float32Array, 3, m.spot); set('mark', Float32Array, 2, m.mark); set('skinIndex', Uint16Array, 4, m.skinIndex); set('skinWeight', Float32Array, 4, m.skinWeight); g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.index), 1));
  return g;
}
