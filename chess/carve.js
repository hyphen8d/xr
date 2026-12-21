// Chess Quest: shaping tools. Turned shapes (like on a lathe), carved shapes (a solid described by "how far is this
// point from the surface", skinned with a mesh), gears and tapered tubes. All give plain geometries for finish.js.
import * as THREE from 'three';

// ---- turned: a list of runs from the bottom up, each a list of [radius, height]. A sharp edge sits between two runs.
export const bead = (r, y, t, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * Math.PI; return [r + Math.cos(a) * t, y + Math.sin(a) * t]; }); // a round ring
export const curve = (n, ...p) => new THREE.SplineCurve(p.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map(q => [Math.max(0, q.x), q.y]);
export function turned(runs, seg = 24) {
  const all = runs.flat(), gs = runs.map(r => {
    const g = new THREE.LatheGeometry(r.map(([x, y]) => new THREE.Vector2(x, y)), seg), P = g.attributes.position, ao = new Float32Array(P.count);
    const shade = r.map(([x, y]) => { let s = 0; for (const [a, b] of all) { const d = Math.abs(b - y); if (d < 0.16 && a > x) s = Math.max(s, Math.atan2(a - x, d + 0.015) / 1.57 * Math.min(1, (a - x) / 0.05)); } return 1 - 0.55 * Math.max(0, s - 0.25) / 0.75; }); // grooves are darker
    for (let i = 0; i < ao.length; i++) ao[i] = shade[i % r.length]; g.userData.ao = ao; return g;
  });
  return gs;
}

// ---- carved: f(x, y, z) is below zero inside. box = [x0, y0, z0, x1, y1, z1], cell = size of the steps. Mirrored front to back if f is.
export function carve(f, box, cell) {
  const [x0, y0, z0] = box, nx = Math.ceil((box[3] - x0) / cell) + 1, ny = Math.ceil((box[4] - y0) / cell) + 1, nz = Math.ceil((box[5] - z0) / cell) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[id(i, j, k)] = f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
  const pos = [], idx = [], V = new Int32Array(D.length).fill(-1), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m++; } if (!m || m === 8) continue;
    let n = 0, X = 0, Y = 0, Z = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); X += (a & 1) + ((b & 1) - (a & 1)) * t; Y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; Z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    V[id(i, j, k)] = pos.length / 3; pos.push(x0 + (i + X / n) * cell, y0 + (j + Y / n) * cell, z0 + (k + Z / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], !s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], !s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], !s); }
  // settle every point onto the true surface, then read its slope and how deep in a groove it sits
  const n = pos.length / 3, nor = new Float32Array(n * 3), ao = new Float32Array(n), h = cell * 0.35;
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = 0, b = 0, c = 0, L = 1;
    for (let r = 0; r < 3; r++) { const d = f(x, y, z); a = f(x + h, y, z) - f(x - h, y, z); b = f(x, y + h, z) - f(x, y - h, z); c = f(x, y, z + h) - f(x, y, z - h); L = Math.hypot(a, b, c) || 1; if (r < 2) { const s = Math.max(-cell * 0.4, Math.min(cell * 0.4, d * 2 * h / L)); x -= a / L * s; y -= b / L * s; z -= c / L * s; } }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = a / L; nor[i * 3 + 1] = b / L; nor[i * 3 + 2] = c / L;
    let s = 0; for (const e of [0.03, 0.07]) s += Math.max(0, e - f(x + a / L * e, y + b / L * e, z + c / L * e)) / e; ao[i] = Math.max(0.4, 1 - 0.55 * s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); g.userData.ao = ao; return g;
}
export const melt = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; }; // join two solids with a soft seam
export const cut = (a, b, k) => -melt(-a, b, k);                                                                  // take solid b out of a
export const egg = (x, y, z, rx, ry, rz) => (Math.hypot(x / rx, y / ry, z / rz) - 1) * Math.min(rx, ry, rz);
export function rod(x, y, z, a, b, ra, rb) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz))); return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t; }

// ---- a tapered tube along a path: radius(t) and ribs (carved strands) are optional
export function sweep(path, radius, seg = 20, round = 10, { flat = 1, ribs = 0, twist = 0 } = {}) {
  const c = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), fr = c.computeFrenetFrames(seg), pos = [], idx = [], uv = [], p = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const t = i / seg, r = radius(t); c.getPointAt(t, p); const T = fr.tangents[i]; b.copy(z).addScaledVector(T, -z.dot(T)); if (b.lengthSq() < 0.01) b.copy(fr.binormals[i]); b.normalize(); n.crossVectors(b, T).normalize();
    for (let j = 0; j <= round; j++) { const a = j / round * Math.PI * 2, q = r * (1 + (ribs ? 0.13 * Math.cos(a * ribs + t * twist) : 0)); pos.push(p.x + (n.x * Math.cos(a) + b.x * Math.sin(a) * flat) * q, p.y + (n.y * Math.cos(a) + b.y * Math.sin(a) * flat) * q, p.z + (n.z * Math.cos(a) + b.z * Math.sin(a) * flat) * q); uv.push(j / round, t); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < round; j++) { const a = i * (round + 1) + j, d = a + round + 1; idx.push(a, a + 1, d, d, a + 1, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * (round + 1), e = a + round; for (const q of ['X', 'Y', 'Z']) { const m = (N['get' + q](a) + N['get' + q](e)) / 2; N['set' + q](a, m); N['set' + q](e, m); } } return g;
}
// ---- a gear wheel lying in the x-y plane, facing +z
export function gear(r, teeth, thick, { spokes = 5, hub = 0.22, tooth = 0.13 } = {}) {
  const s = new THREE.Shape(), n = teeth, R = r * (1 + tooth / 2), q = r * (1 - tooth / 2), p = (a, d, o = s, first) => o[first ? 'moveTo' : 'lineTo'](Math.cos(a) * d, Math.sin(a) * d);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, w = Math.PI * 2 / n; p(a, q, s, !i); p(a + w * 0.28, q); p(a + w * 0.4, R); p(a + w * 0.72, R); p(a + w * 0.84, q); }
  if (spokes) for (let i = 0; i < spokes; i++) { const h = new THREE.Path(), a = i / spokes * Math.PI * 2, w = Math.PI * 2 / spokes, i0 = r * (hub + 0.1), o0 = r * 0.76, d = 0.09 * r; const A = (rad) => d / rad; p(a + A(i0), i0, h, true); for (let k = 0; k <= 3; k++) p(a + A(o0) + (w - 2 * A(o0)) * k / 3, o0, h); p(a + w - A(i0), i0, h); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -thick / 2); return g;
}
