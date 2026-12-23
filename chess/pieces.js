// Chess Quest: the chess sets. Classic Wood, Marble and Hologram (holo.js) share the carved tournament shapes, Robot has its own.
// In every set a kind keeps its height and its hat (ball, battlements, horse, slit, points, cross), so a piece you
// learned in one set is easy to spot in the others. Sizes are in squares; board.js scales them to the board.
//   makePiece('n', 'w')   a stand-in you place in the scene like any object. createFlock(scene) draws all of them:
//                         one draw call for each kind and colour, however many pieces there are, always in the chosen set.
//   SETS.LIST  SETS.id  SETS.use('marble')
import * as THREE from 'three';
import { matte, any, group, merge, roundedBox } from './kit.js';
import { fin, finishMaterial, fuse, noiseField, pixels, picture } from './finish.js';
import { turned, bead, curve, carve, melt, cut, egg, rod } from './carve.js';
import { Save } from './save.js';
import { holoKit, holoShape, holoMaterial } from './holo.js';
import { TOP } from './room.js';

export const HEIGHT = { p: 1.02, r: 1.15, n: 1.27, b: 1.46, q: 1.63, k: 1.95, m: 0.2, M: 0.65 }; // in squares. m and M: a checkers man and king (checkers.js)
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
const TURN = { w: 0.3, b: -0.45 }; // knights stand nearly side-on to you: that is the view everyone knows them by
const once = (f) => { let v; return () => v ||= f(); };

// ---------------------------------------------------------------- the carved shapes
// the knight, facing +x: neck, bowed head, cheeks, brow, open mouth, ears and a mane cut in locks
const horse = once(() => {
  const f = (x, y, z) => {
    z = Math.abs(z); const n = z * 1.18; // a little slimmer than round
    let d = melt(rod(x, y, n, [0.0, 0.26, 0], [-0.075, 0.6, 0], 0.235, 0.19), rod(x, y, n, [-0.075, 0.6, 0], [0.0, 0.95, 0], 0.19, 0.135), 0.1);
    d = melt(d, egg(x - 0.1, y - 0.42, z, 0.17, 0.2, 0.165), 0.12);                                    // chest
    let h = rod(x, y, z * 1.12, [0.03, 0.99, 0], [0.31, 0.745, 0], 0.135, 0.078);                        // skull to muzzle
    h = melt(h, egg(x - 0.075, y - 0.9, z, 0.125, 0.13, 0.112), 0.05); h = melt(h, egg(x - 0.335, y - 0.71, z, 0.078, 0.07, 0.072), 0.05); // cheek, muzzle
    h = melt(h, rod(x, y, z, [0.2, 0.76, 0], [0.315, 0.645, 0], 0.05, 0.034), 0.03);                     // lower jaw
    h = melt(h, egg(x - 0.12, y - 1.0, z - 0.075, 0.07, 0.034, 0.036), 0.035);                           // brow
    h = cut(h, egg(x - 0.14, y - 0.955, z - 0.112, 0.042, 0.032, 0.03), 0.02);                           // eye socket
    h = cut(h, rod(x, y, z, [0.43, 0.632, 0], [0.255, 0.722, 0], 0.021, 0.014), 0.012);                  // mouth, right through
    h = cut(h, Math.hypot(x - 0.385, y - 0.735, z - 0.052) - 0.02, 0.015);                               // nostril
    d = melt(d, h, 0.06);
    // mane: a crest down the back of the neck, scalloped into locks
    const a = (Math.PI * 2 + Math.atan2(y - 0.62, x - 0.32)) % (Math.PI * 2), r = Math.hypot(x - 0.32, y - 0.62), t = (a - 1.95) / 1.95, lock = Math.abs(Math.sin((a + r * 2.2) * 5.2)), out = 0.565 + 0.085 * Math.sin(Math.min(1, Math.max(0, t) * 1.5) * 1.57);
    const crest = Math.max(z - 0.04 - 0.036 * lock, r - out - 0.035 * lock, out - 0.17 - r, -t * 0.9, (t - 1) * 0.9); d = melt(d, crest, 0.03);
    const locks = egg(x - 0.085, y - 1.105, z, 0.075, 0.05, 0.05); d = melt(d, locks, 0.03);              // forelock
    const ear = rod(x, y, z, [-0.01, 1.07, 0.062], [0.012, 1.24, 0.078], 0.05, 0.02); d = melt(d, ear, 0.025); d = cut(d, rod(x, y, z, [0.035, 1.12, 0.075], [0.03, 1.2, 0.083], 0.016, 0.004), 0.01);
    return Math.max(d, 0.25 - y);
  };
  return carve(f, [-0.33, 0.2, -0.3, 0.47, 1.3, 0.3], 0.033);
});
// the bishop's pointed hat, with its slit cut right into it
const SLIT = [0.075, 1.17, -0.82]; // where it is and how it leans
const mitre = once(() => carve((x, y, z) => { const d = rod(x, y, z, [0, 1.09, 0], [0, 1.335, 0], 0.18, 0.04), c = Math.cos(SLIT[2]), s = Math.sin(SLIT[2]), u = (x - SLIT[0]) * c + (y - SLIT[1]) * s, w = -(x - SLIT[0]) * s + (y - SLIT[1]) * c; return cut(d, Math.max(Math.abs(w) - 0.027, -u - 0.075), 0.02); }, [-0.24, 0.88, -0.24, 0.24, 1.42, 0.24], 0.0285));

// a crown's ring of points: r0 at the bottom, r1 at the tips
function points(r0, y0, r1, h, n, thick, dip = 0.12) {
  const pos = [], idx = [], N = n * 4, top = (i) => { const t = Math.abs((i / 4 % 1) - 0.5) * 2; return y0 + h * (dip + (1 - dip) * (1 - t) ** 1.3); }, wall = (R0, R1, out) => { const a = pos.length / 3; for (let i = 0; i <= N; i++) { const q = i / N * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), y = top(i), R = R0 + (R1 - R0) * (y - y0) / h; pos.push(c * R0, y0, s * R0, c * R, y, s * R); } for (let i = 0; i < N; i++) { const k = a + i * 2; out ? idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } return a; };
  const o = wall(r0, r1, true), i = wall(r0 - thick, r1 - thick * 0.5, false), a = pos.length / 3; for (const w of [o, i]) for (let k = 0; k <= N; k++) pos.push(...pos.slice((w + k * 2 + 1) * 3, (w + k * 2 + 2) * 3)); for (let k = 0; k < N; k++) idx.push(a + k, a + N + 1 + k, a + k + 1, a + k + 1, a + N + 1 + k, a + N + 2 + k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const block = (r0, r1, h, w) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, -w, w, false); s.absarc(0, 0, r0, w, -w, true); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, bevelOffset: -0.01, curveSegments: 2 }); g.rotateX(-Math.PI / 2); g.translate(0, 0.01, 0); return g; }; // one battlement
const cross = (w, h, flare, d) => { const s = new THREE.Shape(), a = w * 0.17, m = h * 0.57, P = [[-a * 1.5, 0], [a * 1.5, 0], [a, m - a], [w / 2, m - a * flare], [w / 2, m + a * flare], [a, m + a], [a * flare, h], [-a * flare, h], [-a, m + a], [-w / 2, m + a * flare], [-w / 2, m - a * flare], [-a, m - a]]; P.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.024, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + 0.012); return g; };
const orb = (r, n = 14) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));
const round = (r, t, n = 22) => { const g = new THREE.TorusGeometry(r, t, 5, n); g.rotateX(Math.PI / 2); return g; };

// ---------------------------------------------------------------- Classic Wood and Marble: tournament shapes
function classic(t, F, side) {
  const out = [], add = (g, f = F.main, matrix) => out.push(...[g].flat().map(g => ({ g, fin: f, matrix })));
  const R = { p: 0.31, r: 0.345, n: 0.345, b: 0.33, q: 0.365, k: 0.375 }[t], collar = (y, r, neck) => [[[neck, y - 0.045], [r - 0.012, y - 0.014]], bead(r - 0.012, y, 0.015, 3), [[r - 0.012, y + 0.014], [neck + 0.015, y + 0.04]]];
  add(turned([[[0, 0], [R - 0.03, 0], [R - 0.022, 0.014]]], 16), F.felt);
  add(turned([[[R - 0.022, 0.014], [R, 0.03], [R, 0.055]], bead(R - 0.04, 0.09, 0.036, 4), [[R - 0.04, 0.126], [R - 0.07, 0.132]]], 22));
  add(round(R - 0.062, 0.011, 22), F.trim, M4(0, 0.133, 0)); const c = R - 0.075;
  if (t === 'p') { add(turned([curve(6, [c, 0.135], [c - 0.03, 0.2], [0.135, 0.36], [0.105, 0.56], [0.11, 0.625]), ...collar(0.665, 0.205, 0.105), Array.from({ length: 9 }, (_, i) => { const a = -1.05 + i / 8 * (Math.PI / 2 + 1.05); return [Math.cos(a) * 0.168, 0.85 + Math.sin(a) * 0.168]; })], 20)); }
  if (t === 'r') {
    add(turned([curve(7, [c, 0.135], [c - 0.035, 0.21], [0.195, 0.42], [0.178, 0.66], [0.195, 0.765]), ...collar(0.8, 0.235, 0.185), curve(4, [0.2, 0.84], [0.235, 0.87], [0.272, 0.9]), [[0.272, 0.9], [0.276, 1.02]], [[0.276, 1.02], [0.2, 1.02]], [[0.2, 1.02], [0.196, 0.96]], [[0.196, 0.96], [0, 0.95]]], 22));
    for (let i = 0; i < 6; i++) add(block(0.2, 0.276, 0.13, 0.33), F.main, M4(0, 1.015, 0, 0, i / 6 * Math.PI * 2)); add(round(0.275, 0.008, 22), F.trim, M4(0, 0.925, 0));
  }
  if (t === 'b') {
    add(turned([curve(7, [c, 0.135], [c - 0.035, 0.21], [0.145, 0.42], [0.11, 0.68], [0.115, 0.785]), ...collar(0.825, 0.205, 0.11), bead(0.115, 0.9, 0.03, 4)], 24)); add(mitre()); add(orb(0.048, 10), F.trim, M4(0, 1.412, 0));
  }
  if (t === 'q') {
    add(turned([curve(8, [c, 0.135], [c - 0.04, 0.22], [0.165, 0.5], [0.125, 0.86], [0.132, 0.975]), ...collar(1.015, 0.24, 0.125), bead(0.13, 1.095, 0.03, 4), curve(7, [0.135, 1.125], [0.15, 1.24], [0.195, 1.35], [0.25, 1.41])], 22));
    add(points(0.25, 1.408, 0.292, 0.135, 9, 0.045)); add(turned([curve(5, [0.21, 1.41], [0.16, 1.47], [0.07, 1.505], [0, 1.515])], 20)); add(orb(0.058, 12), F.trim, M4(0, 1.565, 0));
    for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI * 2; add(orb(0.022, 6), F.trim, M4(Math.cos(a) * 0.283, 1.55, Math.sin(a) * 0.283)); }
  }
  if (t === 'k') {
    add(turned([curve(8, [c, 0.135], [c - 0.04, 0.23], [0.18, 0.55], [0.14, 0.95], [0.148, 1.075]), ...collar(1.115, 0.255, 0.14), bead(0.145, 1.2, 0.032, 4), curve(7, [0.15, 1.232], [0.165, 1.35], [0.205, 1.47], [0.245, 1.55]), bead(0.24, 1.566, 0.018, 4), curve(6, [0.235, 1.584], [0.19, 1.64], [0.1, 1.675], [0, 1.69])], 22));
    add(round(0.246, 0.009, 22), F.trim, M4(0, 1.535, 0)); add(cross(0.22, 0.27, 1.9, 0.075), F.cross, M4(0, 1.68, 0)); // flat to the front: a cross from where you sit
  }
  if (t === 'n') {
    add(turned([curve(6, [c, 0.135], [c - 0.005, 0.2], [0.25, 0.265]), [[0.25, 0.265], [0, 0.275]]], 22)); const y = TURN[side]; add(horse(), F.main, M4(0, 0, 0, 0, y));
    for (const s of [-1, 1]) add(orb(0.024, 8), F.eye, new THREE.Matrix4().multiplyMatrices(M4(0, 0, 0, 0, y), M4(0.137, 0.955, s * 0.09)));
  }
  return out;
}

// ---------------------------------------------------------------- Robot: enamel panels, dark joints and lamps
function robot(t, F, side) {
  const out = [], add = (g, f = F.main, matrix) => out.push(...[g].flat().map(g => ({ g, fin: f, matrix }))), box = (w, h, d, r, f, m) => add(roundedBox(w, h, d, r), f, m);
  const R = { p: 0.31, r: 0.345, n: 0.345, b: 0.33, q: 0.365, k: 0.375 }[t];
  add(turned([[[0, 0], [R - 0.03, 0], [R - 0.02, 0.014], [R - 0.02, 0.03]]], 24), F.dark);
  add(turned([[[R - 0.02, 0.03], [R, 0.045], [R, 0.1]], [[R, 0.1], [R - 0.02, 0.115]]], 24)); add(turned([[[R - 0.03, 0.112], [R - 0.03, 0.14]]], 24), F.lamp); add(turned([[[R - 0.015, 0.138], [R - 0.05, 0.175]], [[R - 0.05, 0.175], [0.14, 0.2]]], 24));
  const stem = (r, y0, y1) => { const n = Math.max(2, Math.round((y1 - y0) / 0.075)), h = (y1 - y0) / n; add(turned(Array.from({ length: n }, (_, i) => bead(r - h * 0.35, y0 + h * (i + 0.5), h * 0.5, 4)), 16), F.dark); }; // a bellows
  const plate = (r0, y0, r1, y1, b = 0.018) => add(turned([[[r0 - b, y0 - b], [r0, y0]], [[r0, y0], [r1, y1]], [[r1, y1], [r1 - b, y1 + b], [0, y1 + b]]], 24));
  if (t === 'p') { stem(0.13, 0.19, 0.34); plate(0.2, 0.36, 0.175, 0.56); stem(0.09, 0.57, 0.66); add(turned([[[0.05, 0.655], [0.15, 0.69], [0.18, 0.78]], [[0.168, 0.782], [0.168, 0.87]], curve(7, [0.18, 0.87], [0.155, 0.96], [0.09, 1.01], [0, 1.025])], 22)); add(turned([[[0.1715, 0.805], [0.1715, 0.848]]], 22), F.lamp); }
  if (t === 'r') {
    stem(0.17, 0.19, 0.3); plate(0.235, 0.32, 0.2, 0.7); add(turned([[[0.19, 0.715], [0.19, 0.77]]], 24), F.lamp); add(turned([[[0.19, 0.765], [0.28, 0.82]], [[0.28, 0.82], [0.28, 0.99]], [[0.28, 0.99], [0.195, 0.99]], [[0.195, 0.99], [0.195, 0.93]], [[0.195, 0.93], [0, 0.93]]], 24));
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; add(block(0.195, 0.285, 0.16, 0.46), F.main, M4(0, 0.985, 0, 0, a)); add(roundedBox(0.012, 0.05, 0.11, 0.004, 0), F.lamp, new THREE.Matrix4().multiplyMatrices(M4(0, 0, 0, 0, a), M4(0.281, 0.905, 0))); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(roundedBox(0.03, 0.3, 0.06, 0.012, 0), F.trim, new THREE.Matrix4().multiplyMatrices(M4(0, 0, 0, 0, a), M4(0.219, 0.51, 0, 0, 0, 0.09))); }
  }
  if (t === 'b') { stem(0.12, 0.19, 0.42); plate(0.17, 0.44, 0.12, 0.72); stem(0.09, 0.74, 0.84); add(turned([[[0.08, 0.84], [0.21, 0.865]], [[0.21, 0.865], [0.21, 0.895]], [[0.21, 0.895], [0.12, 0.93]]], 24), F.trim); add(mitre()); add(roundedBox(0.25, 0.018, 0.21, 0.008, 0), F.lamp, M4(0.075, 1.17, 0, 0, 0, SLIT[2])); add(orb(0.045, 10), F.lamp, M4(0, 1.41, 0)); }
  if (t === 'q') {
    stem(0.15, 0.19, 0.38); plate(0.205, 0.4, 0.13, 0.86); add(turned([[[0.12, 0.875], [0.12, 0.92]]], 24), F.lamp); add(turned([[[0.1, 0.915], [0.24, 0.95]], [[0.24, 0.95], [0.24, 0.985]], [[0.24, 0.985], [0.13, 1.03]], curve(6, [0.13, 1.03], [0.15, 1.18], [0.2, 1.29], [0.245, 1.335]), [[0.245, 1.335], [0, 1.36]]], 24));
    for (let i = 0; i < 8; i++) { const m = M4(0, 0, 0, 0, i / 8 * Math.PI * 2); add(new THREE.ConeGeometry(0.075, 0.22, 4), F.main, new THREE.Matrix4().multiplyMatrices(m, M4(0.222, 1.42, 0, 0, 0, -0.2)).scale(new THREE.Vector3(0.45, 1, 1))); add(orb(0.027, 6), F.lamp, new THREE.Matrix4().multiplyMatrices(m, M4(0.266, 1.535, 0))); } add(turned([curve(5, [0.15, 1.35], [0.12, 1.44], [0.05, 1.49], [0, 1.5])], 16), F.dark); add(orb(0.07, 12), F.lamp, M4(0, 1.56, 0));
  }
  if (t === 'k') {
    stem(0.16, 0.19, 0.4); plate(0.22, 0.42, 0.14, 0.94); add(turned([[[0.13, 0.955], [0.13, 1.0]]], 24), F.lamp); add(turned([[[0.1, 0.995], [0.255, 1.04]], [[0.255, 1.04], [0.255, 1.08]], [[0.255, 1.08], [0.14, 1.13]], curve(6, [0.14, 1.13], [0.16, 1.3], [0.21, 1.44], [0.25, 1.5]), [[0.25, 1.5], [0.25, 1.545]], curve(5, [0.25, 1.545], [0.17, 1.62], [0.06, 1.66], [0, 1.665])], 24));
    for (let i = 0; i < 6; i++) add(roundedBox(0.02, 0.24, 0.05, 0.008, 0), F.trim, new THREE.Matrix4().multiplyMatrices(M4(0, 0, 0, 0, i / 6 * Math.PI * 2), M4(0.2, 1.33, 0, 0, 0, -0.25))); add(cross(0.24, 0.29, 1.2, 0.07), F.main, M4(0, 1.655, 0)); add(cross(0.17, 0.21, 0.8, 0.1), F.lamp, M4(0, 1.7, 0));
  }
  if (t === 'n') {
    const y = TURN[side], T = (...a) => new THREE.Matrix4().multiplyMatrices(M4(0, 0, 0, 0, y), M4(...a)); plate(0.25, 0.21, 0.22, 0.27);
    [[-0.02, 0.36, 0.2, 0.4, 0.3], [-0.065, 0.5, 0.08, 0.36, 0.28], [-0.075, 0.64, -0.06, 0.33, 0.26], [-0.055, 0.78, -0.2, 0.3, 0.24]].forEach(([x, h, r, w, d]) => box(w, 0.15, d, 0.04, F.main, T(x, h, 0, 0, 0, r))); add(roundedBox(0.2, 0.56, 0.18, 0.05), F.dark, T(-0.05, 0.6, 0, 0, 0, 0.02)); // neck plates over a dark core
    box(0.3, 0.24, 0.25, 0.05, F.main, T(0.03, 0.97, 0, 0, 0, -0.55)); box(0.27, 0.15, 0.19, 0.035, F.main, T(0.245, 0.81, 0, 0, 0, -0.7)); box(0.24, 0.05, 0.15, 0.018, F.trim, T(0.185, 0.72, 0, 0, 0, -0.62)); box(0.05, 0.13, 0.16, 0.02, F.dark, T(0.345, 0.715, 0, 0, 0, -0.7)); // head, muzzle, jaw, nose
    for (const s of [-1, 1]) { box(0.09, 0.035, 0.02, 0.008, F.lamp, T(0.1, 0.985, s * 0.124, 0, 0, -0.35)); add(new THREE.ConeGeometry(0.045, 0.2, 4), F.main, T(-0.02, 1.17, s * 0.075, s * 0.12, 0, 0.12)); add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), F.trim, T(0.02, 0.88, s * 0.125, Math.PI / 2)); }
    for (let i = 0; i < 6; i++) { const a = 1.95 + i * 0.33; box(0.1, 0.1, 0.045, 0.015, i % 2 ? F.lamp : F.trim, T(0.28 + Math.cos(a) * 0.5, 0.62 + Math.sin(a) * 0.52, 0, 0, 0, a + 0.4)); } // mane fins
  }
  return out;
}

// ---------------------------------------------------------------- what they are made of
const hex = (c) => [c >> 16, c >> 8 & 255, c & 255], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const wood = (a, b, seed, rings = 17) => pixels(512, 512, ((N, A, B) => (x, y) => { // rings from the heart of the tree outward (x), stretched along the grain (y)
  const u = x / 512, v = y / 512, w = u * rings + N(u * 7, v * 3) * 1.5 + N(u * 21, v * 5) * 0.35, r = w % 1, ring = r < 0.75 ? (r / 0.75) ** 2 : 1 - (r - 0.75) / 0.25, fine = N(u * 190, v * 7), pore = N(u * 230 + 9, v * 22) > 0.86 ? 0.35 : 0; return mix(A, B, Math.min(1, ring * 0.62 + fine * 0.22 + pore * 0.5)); })(noiseField(seed, 256), hex(a), hex(b)));
const marble = (a, b, vein, seed) => pixels(384, 384, ((N, A, B, C) => (x, y) => {
  const u = x / 384 * 4, v = y / 384 * 4, f = (s) => N(u * s, v * s) * 0.5 + N(u * s * 2.1 + 5, v * s * 2.1) * 0.27 + N(u * s * 4.3, v * s * 4.3 + 8) * 0.15 + N(u * s * 9, v * s * 9) * 0.08, q = f(1.1), w = f(0.9 + 0.02 * q);
  const line = (k) => 1 - Math.min(1, Math.abs(Math.sin(k)) * 5.5), big = Math.max(0, line(u * 0.9 + v * 0.7 + q * 7)) ** 1.5, thin = Math.max(0, line(u * 1.6 - v * 1.1 + w * 9 + 2)) ** 3 * 0.6; return mix(mix(A, B, Math.min(1, Math.max(0, w * 1.7 - 0.5))), C, Math.min(1, big * 0.85 * (0.35 + q) + thin)); })(noiseField(seed, 64), hex(a), hex(b), hex(vein)));
const enamel = (a, b, seed) => pixels(256, 256, ((N, A, B) => (x, y) => { const d = N(x / 9, y / 9) * 0.5 + N(x / 3, y / 3) * 0.3 + N(x / 30, y / 30) * 0.5, s = N(x / 40 + y / 3, y / 60) > 0.93 ? 0.5 : 0; return mix(A, B, Math.min(1, Math.max(0, d - 0.62) * 1.6 + s)); })(noiseField(seed, 256), hex(a), hex(b)));
const GOLD = fin(0xe0ab4c, { rough: 0.24, metal: 0.95 }), CROSS = fin(0xe8b04a, { rough: 0.38, metal: 0.45 }), FELT = (c) => fin(c, { rough: 1 });
const woodUV = (x, y, z) => [Math.hypot(x - 0.55, z + 0.3) * 0.95, y * 0.42], stoneUV = (x, y, z) => [x * 0.75 + y * 0.34 + 0.2, z * 0.75 + y * 0.47 + 0.1], plainUV = (x, y, z) => [x + z * 0.7, y];
const KIT = {
  wood: { shape: classic, uv: woodUV, w: { pic: () => wood(0xd6b07a, 0xb48549, 3), main: fin(0xffffff, { rough: 0.3, grain: 1 }), trim: GOLD, cross: CROSS, felt: FELT(0x2f6b4a), eye: fin(0x2a160c, { rough: 0.12 }) }, b: { pic: () => wood(0x573020, 0x24100a, 9), main: fin(0xffffff, { rough: 0.26, grain: 1 }), trim: GOLD, cross: CROSS, felt: FELT(0x2f6b4a), eye: fin(0xf2d9a0, { rough: 0.15 }) } },
  marble: { shape: classic, uv: stoneUV, w: { pic: () => marble(0xcfccc6, 0xb9b8b8, 0x6d727c, 5), main: fin(0xffffff, { rough: 0.13, grain: 1 }), trim: GOLD, cross: CROSS, felt: FELT(0x7a2436), eye: fin(0x3a3f4a, { rough: 0.1 }) }, b: { pic: () => marble(0x1c2a28, 0x0e1517, 0xb9a878, 8), main: fin(0xffffff, { rough: 0.1, grain: 1 }), trim: GOLD, cross: CROSS, felt: FELT(0x7a2436), eye: fin(0xe8d9ae, { rough: 0.1 }) } },
  holo: { shape: holoShape(classic), uv: plainUV, w: holoKit('w'), b: holoKit('b') },
  robot: { shape: robot, uv: plainUV, w: { pic: () => enamel(0xcfcfcd, 0xb2b1ad, 4), main: fin(0xf4f3ee, { rough: 0.3, metal: 0.15, grain: 1 }), trim: fin(0xd9963c, { rough: 0.35, metal: 0.55 }), dark: fin(0x59606e, { rough: 0.45, metal: 0.7 }), lamp: fin(0x00a8ff, { rough: 0.4, glow: 0.4 }) }, b: { pic: () => enamel(0xc8c8c8, 0x7d7d80, 6), main: fin(0x2b3040, { rough: 0.32, metal: 0.45, grain: 1 }), trim: fin(0xa8462a, { rough: 0.35, metal: 0.55 }), dark: fin(0x14161d, { rough: 0.5, metal: 0.6 }), lamp: fin(0xff4208, { rough: 0.4, glow: 0.45 }) } },
};

// ---------------------------------------------------------------- the chosen set, and drawing every piece in the scene
const heard = new Set(); let now = null;
export const SETS = {
  LIST: [['wood', 'Classic Wood'], ['marble', 'Marble'], ['robot', 'Robot'], ['holo', 'Hologram']],
  get id() { if (!now) { const s = new URLSearchParams(location.search).get('set') || Save.json('set', 'wood'); now = KIT[s] ? s : 'wood'; } return now; }, // ?set=marble looks at a set without saving it
  use(id) { if (!KIT[id]) return; now = id; Save.set('set', id); for (const f of heard) f(id); },
  onChange(f) { heard.add(f); f(SETS.id); },
};
const made = {}, stuff = {};
const look = (set, side) => stuff[set + side] ||= set === 'holo' ? holoMaterial(side, 0.06, TOP + 0.034) : finishMaterial({ map: picture(KIT[set][side].pic()) }), shapeOf = (set, side, t) => made[set + side + t] ||= fuse(KIT[set].shape(t, KIT[set][side], side), KIT[set].uv);

const live = new Set(); let count = 0;
export function makePiece(type, color) {
  const o = new THREE.Object3D(); o.userData = { type, color, turn: 'prq'.includes(type) ? count++ * 2.4 : 0 }; // round pieces are turned a little, so no two show the same grain
  o.addEventListener('added', () => live.add(o)); o.addEventListener('removed', () => live.delete(o)); return o;
}
export function createFlock(scene) {
  const MAX = 24, kinds = {}, m = new THREE.Matrix4(), r = new THREE.Matrix4(), all = [];
  for (const c of 'wb') for (const t of 'prnbqk') { const i = kinds[c + t] = new THREE.InstancedMesh(new THREE.BufferGeometry(), undefined, MAX); i.frustumCulled = false; i.count = 0; i.visible = false; scene.add(i); all.push(i); }
  SETS.onChange((id) => { for (const k in kinds) { kinds[k].geometry = shapeOf(id, k[0], k[1]); kinds[k].material = look(id, k[0]); } });
  return { kinds,
    update() {
      for (const i of all) i.count = 0;
      for (const o of live) {
        let p = o, seen = true; while (p) { seen &&= p.visible; if (!p.parent) break; p = p.parent; } if (!seen || p !== scene) continue;
        const u = o.userData, i = kinds[u.color + (u.shown || u.type)]; if (i.count >= MAX) continue; o.updateWorldMatrix(true, false); m.copy(o.matrixWorld); if (u.turn) m.multiply(r.makeRotationY(u.turn)); i.setMatrixAt(i.count++, m);
      }
      for (const i of all) { i.visible = i.count > 0; i.instanceMatrix.needsUpdate = true; }
    } };
}

let coinGeo;
const COIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: 0xb87400, emissiveIntensity: 0.6 });
export function makeCoin() {
  if (!coinGeo) {
    const g = group(), c = matte(0xffc93a), d = matte(0xfff0b0), s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.08 : 0.17; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    any(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 24), c, 0, 0, 0, g).rotation.x = Math.PI / 2; any(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), d, 0, 0, -0.05, g);
    g.updateMatrixWorld(true); coinGeo = merge(g.children.map(o => ({ g: o.userData.part.g, color: o.userData.part.m.color, matrix: o.matrixWorld })));
  }
  return new THREE.Mesh(coinGeo, COIN);
}
