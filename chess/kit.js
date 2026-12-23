// Chess Quest building kit: small helpers to model things out of simple shapes, then bake() them into
// at most three meshes (matte, metal, glow) with the colours stored on the vertices. The Quest draws every
// view twice, so one figure = 1 to 3 draw calls instead of one per shape.
import * as THREE from 'three';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const MATS = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const paint = (color, kind = 'matte') => ({ color, kind });
export const matte = (c) => paint(c), metal = (c) => paint(c, 'metal'), glow = (c) => paint(c, 'glow');

// a shape waiting to be baked: a plain Object3D that carries its geometry and paint
function shape(g, m, x = 0, y = 0, z = 0, parent) { const o = new THREE.Object3D(); o.userData.part = { g, m }; o.position.set(x, y, z); parent.add(o); return o; }
export function roundedBox(w, h, d, r, n = 1) { // corners get n rings of smoothing
  const g = new THREE.BoxGeometry(1, 1, 1, 2 * n + 1, 2 * n + 1, 2 * n + 1), p = g.attributes.position, q = g.attributes.normal, v = V(0, 0, 0);
  r = Math.min(r, w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const sx = Math.sign(v.x), sy = Math.sign(v.y), sz = Math.sign(v.z); v.normalize(); q.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, sx * (w / 2 - r) + v.x * r, sy * (h / 2 - r) + v.y * r, sz * (d / 2 - r) + v.z * r); }
  return g;
}
export function star(r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return s; } // five points, one up
export const group = (x = 0, y = 0, z = 0, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };
export const rbox = (w, h, d, r, m, x, y, z, p, n) => shape(roundedBox(w, h, d, r, n), m, x, y, z, p);
export const ball = (r, m, x, y, z, p, n = 16) => shape(new THREE.SphereGeometry(r, n, Math.max(n < 8 ? 4 : 6, Math.round(n * 0.7))), m, x, y, z, p);
export const tube = (rt, rb, h, m, x, y, z, p, n = 20) => shape(new THREE.CylinderGeometry(rt, rb, h, n), m, x, y, z, p);
export const ring = (r, t, m, x, y, z, p, arc = Math.PI * 2, n = 24) => shape(new THREE.TorusGeometry(r, t, 7, n, arc), m, x, y, z, p);
export const any = shape;
export function limb(a, b, r, m, p, r2 = r, n = 10) { // a rod with round ends from a to b
  const d = b.clone().sub(a), o = shape(new THREE.CylinderGeometry(r2, r, d.length(), n), m, 0, 0, 0, p);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  ball(r, m, a.x, a.y, a.z, p, n); ball(r2, m, b.x, b.y, b.z, p, n); return o;
}

// join geometries into one: [{ g, color, matrix }]
export function merge(parts) {
  let nv = 0, ni = 0;
  for (const { g } of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  const v = V(0, 0, 0), nm = new THREE.Matrix3(), c = new THREE.Color(); let o = 0, k = 0;
  for (const { g, color = 0xffffff, matrix } of parts) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, flip = matrix && matrix.determinant() < 0; c.set(color); if (matrix) nm.getNormalMatrix(matrix);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i); if (matrix) v.applyMatrix4(matrix); v.toArray(pos, (o + i) * 3);
      v.fromBufferAttribute(N, i); if (matrix) v.applyMatrix3(nm).normalize(); v.toArray(nor, (o + i) * 3);
      c.toArray(col, (o + i) * 3); if (U) { uv[(o + i) * 2] = U.getX(i); uv[(o + i) * 2 + 1] = U.getY(i); }
    }
    const m = g.index ? g.index.count : n, at = (i) => o + (g.index ? g.index.getX(i) : i);
    for (let i = 0; i < m; i += 3) { idx[k++] = at(i); idx[k++] = at(flip ? i + 2 : i + 1); idx[k++] = at(flip ? i + 1 : i + 2); }
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
// bake everything under `root` (a group of shapes) into a new group of 1 to 3 meshes
export function bake(root, mats = MATS) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = {};
  root.traverse(o => { const p = o.userData.part; if (p) (by[p.m.kind] ||= []).push({ g: p.g, color: p.m.color, matrix: inv.clone().multiply(o.matrixWorld) }); });
  const out = new THREE.Group(); out.position.copy(root.position); out.quaternion.copy(root.quaternion);
  for (const k in by) out.add(new THREE.Mesh(merge(by[k]), mats[k]));
  return out;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function grain(g, x, y, w, h, base, dark, rnd, n = 24) { // wood grain in a rectangle
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = base; g.fillRect(x, y, w, h); g.strokeStyle = dark;
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.05 + rnd() * 0.16; g.lineWidth = 1 + rnd() * h / 90; const v = y + rnd() * h, b = h / 14; g.beginPath(); g.moveTo(x, v); g.bezierCurveTo(x + w / 3, v + (rnd() - 0.5) * b, x + w * 2 / 3, v + (rnd() - 0.5) * b, x + w, v); g.stroke(); }
  g.restore();
}
