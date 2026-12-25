// Xeno: where a ray of light really lands on the things in the room. Their triangles are sorted into boxes once, so that asking is quick
// enough to do every frame, and a thing that gets a new shape (his bunk, when something is put on it) is sorted again by itself.
//   const surface = createSurface(() => [mesh, ...])     meshes that stand still
//   surface.hit(ray, far, normal)     how far along the ray it lands, up to far, or null;  normal is turned toward the light
import * as THREE from 'three';

const CELL = 0.2;
function sort(mesh) {
  const W = new THREE.Matrix4(); for (let o = mesh; o; o = o.parent) { if (o.matrixAutoUpdate) o.updateMatrix(); W.premultiply(o.matrix); } // it may not have been drawn yet, so its matrixWorld can be out of date
  const g = mesh.geometry, P = g.attributes.position, I = g.index, n = (I ? I.count : P.count) / 3 | 0, T = new Float32Array(n * 9), v = new THREE.Vector3(), box = new THREE.Box3();
  for (let i = 0; i < n * 3; i++) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(W).toArray(T, i * 3); box.expandByPoint(v); } if (!n) return null; box.expandByScalar(0.01);
  const o = box.min.toArray(), N = box.max.toArray().map((m, k) => Math.max(1, Math.ceil((m - o[k]) / CELL))), cells = new Map();
  for (let i = 0; i < n; i++) { const lo = [0, 0, 0], hi = [0, 0, 0]; for (let k = 0; k < 3; k++) { const a = T[i * 9 + k], b = T[i * 9 + 3 + k], c = T[i * 9 + 6 + k]; lo[k] = (Math.min(a, b, c) - o[k]) / CELL | 0; hi[k] = (Math.max(a, b, c) - o[k]) / CELL | 0; } for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const key = x + N[0] * (y + N[1] * z), l = cells.get(key); if (l) l.push(i); else cells.set(key, [i]); } }
  return { T, box, o, N, cells };
}
export function createSurface(meshes) {
  const known = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), cell = [0, 0, 0], step = [0, 0, 0], next = [0, 0, 0], jump = [0, 0, 0];
  const of = (m) => { let k = known.get(m); if (!k || k.g !== m.geometry) known.set(m, k = { g: m.geometry, s: sort(m) }); return k.s; };
  function walk(s, ray, far, normal) { // from box to box along the ray, until one holds a triangle that it hits
    if (!s) return far; let t = 0; if (!s.box.containsPoint(ray.origin)) { if (!ray.intersectBox(s.box, p)) return far; t = p.distanceTo(ray.origin); } if (t > far) return far; ray.at(t + 1e-4, p);
    const O = ray.origin.toArray(), D = ray.direction.toArray(), at = p.toArray(); let best = far, tri = -1;
    for (let k = 0; k < 3; k++) { cell[k] = Math.min(s.N[k] - 1, Math.max(0, (at[k] - s.o[k]) / CELL | 0)); step[k] = Math.sign(D[k]); jump[k] = step[k] ? CELL / Math.abs(D[k]) : Infinity; next[k] = step[k] ? (s.o[k] + (cell[k] + (step[k] > 0 ? 1 : 0)) * CELL - O[k]) / D[k] : Infinity; }
    for (;;) {
      const l = s.cells.get(cell[0] + s.N[0] * (cell[1] + s.N[1] * cell[2])); if (l) for (const i of l) { a.fromArray(s.T, i * 9); b.fromArray(s.T, i * 9 + 3); c.fromArray(s.T, i * 9 + 6); if (ray.intersectTriangle(a, b, c, false, q)) { const d = q.distanceTo(ray.origin); if (d < best) { best = d; tri = i; } } }
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2; if (best <= next[k]) break; cell[k] += step[k]; if (cell[k] < 0 || cell[k] >= s.N[k]) break; next[k] += jump[k];
    }
    if (tri >= 0) { a.fromArray(s.T, tri * 9); b.fromArray(s.T, tri * 9 + 3); c.fromArray(s.T, tri * 9 + 6); normal.crossVectors(b.sub(a), c.sub(a)).normalize(); if (normal.dot(ray.direction) > 0) normal.negate(); }
    return best;
  }
  return { hit(ray, far, normal) { let d = far; for (const m of meshes()) if (m.visible) d = walk(of(m), ray, d, normal); return d < far ? d : null; }, warm() { for (const m of meshes()) of(m); } };
}
