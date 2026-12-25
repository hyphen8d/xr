// Xeno: turns a list of soft shapes into one smooth, skinned mesh, the way you'd press balls of clay together.
//   const job = sculpt({ groups, cut, cell, bones, paint })   a generator: run it a bit each frame (it yields often),
//   the last value is { position, normal, skinIndex, skinWeight, color, info, index } as typed arrays
// groups: lists of shapes; shapes in one group melt together (k = how softly), separate groups stay separate (the jaw).
//   cone { a, b, ra, rb, k, bone | bones: [from, to] }      ell { c, r: [x, y, z], q, k, bone }
// cut: [{ d(x, y, z), k }] hollows carved out of group 0 (d = distance, below zero inside)
// weigh(x, y, z, W): last say in how much each bone moves a point (the lips)
import * as THREE from 'three';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function prep(s) {
  if (s.b) { // a round cone from a to b
    const [ax, ay, az] = s.a, bx = s.b[0] - ax, by = s.b[1] - ay, bz = s.b[2] - az, l2 = bx * bx + by * by + bz * bz || 1e-9;
    s.t = (x, y, z) => Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / l2));
    s.d = (x, y, z) => { const t = s.t(x, y, z); return Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - (s.ra + (s.rb - s.ra) * t); };
    const R = Math.max(s.ra, s.rb); s.lo = [0, 1, 2].map(i => Math.min(s.a[i], s.b[i]) - R); s.hi = [0, 1, 2].map(i => Math.max(s.a[i], s.b[i]) + R);
  } else { // an egg shape, turned by q
    const m = new THREE.Matrix4().makeRotationFromQuaternion((s.q || new THREE.Quaternion()).clone().invert()).elements, [cx, cy, cz] = s.c, [rx, ry, rz] = s.r, small = Math.min(rx, ry, rz);
    s.t = () => 0;
    s.d = (x, y, z) => {
      x -= cx; y -= cy; z -= cz; const u = (m[0] * x + m[4] * y + m[8] * z) / rx, v = (m[1] * x + m[5] * y + m[9] * z) / ry, w = (m[2] * x + m[6] * y + m[10] * z) / rz;
      const a = Math.hypot(u, v, w), b = Math.hypot(u / rx, v / ry, w / rz); return b < 1e-6 ? -small : a * (a - 1) / b;
    };
    const R = Math.max(rx, ry, rz); s.lo = s.c.map(v => v - R); s.hi = s.c.map(v => v + R);
  }
  return s;
}

export function* sculpt({ groups, cut = [], cell = 0.018, bones, paint, weigh, blend = 0.05 }) {
  const out = { position: [], normal: [], skinIndex: [], skinWeight: [], color: [], info: [], spot: [], mark: [], index: [] };
  for (let g = 0; g < groups.length; g++) {
    const shapes = groups[g].map(prep), cuts = g ? [] : cut;
    const field = (list, x, y, z) => { let d = 9; for (const s of list) d = smin(d, s.d(x, y, z), s.k); for (const c of cuts) d = smax(d, -c.d(x, y, z), c.k); return d; };
    const pad = cell * 4, lo = [0, 1, 2].map(i => Math.min(...shapes.map(s => s.lo[i])) - pad), hi = [0, 1, 2].map(i => Math.max(...shapes.map(s => s.hi[i])) + pad);
    const B = 6, nb = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell / B)), n = nb.map(v => v * B + 1), F = new Float32Array(n[0] * n[1] * n[2]).fill(1), at = (i, j, k) => i + n[0] * (j + n[1] * k);
    const half = B * cell / 2, reach = half * 1.75 + cell * 2, live = [];
    // look at blocks first and skip the ones far from the surface
    for (let k = 0; k < nb[2]; k++) { yield; for (let j = 0; j < nb[1]; j++) for (let i = 0; i < nb[0]; i++) {
      const x = lo[0] + (i * B) * cell + half, y = lo[1] + (j * B) * cell + half, z = lo[2] + (k * B) * cell + half, near = shapes.filter(s => s.d(x, y, z) < reach * 1.5 + s.k * 0.5 + 0.02);
      if (!near.length) continue;
      const inside = field(near, x, y, z) < -reach * 1.7;
      for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) F[at(i * B + a, j * B + b, k * B + c)] = inside ? -1 : field(near, x - half + a * cell, y - half + b * cell, z - half + c * cell);
      if (!inside) live.push([i, j, k]);
    } }
    // surface nets: one point per cell the surface passes through
    const id = new Int32Array(F.length).fill(-1), base = out.position.length / 3, P = []; let count = 0, tick = 0;
    for (const [bi, bj, bk] of live) {
      if (!(tick++ & 7)) yield;
      for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) {
        const i = bi * B + a, j = bj * B + b, k = bk * B + c, v = []; let neg = 0;
        for (let q = 0; q < 8; q++) { const f = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; v.push(f); if (f < 0) neg++; }
        if (!neg || neg === 8) continue;
        let x = 0, y = 0, z = 0, m = 0;
        for (let q = 0; q < 8; q++) for (const e of [1, 2, 4]) if (!(q & e)) { const f0 = v[q], f1 = v[q | e]; if (f0 < 0 === f1 < 0) continue; const t = f0 / (f0 - f1); x += (q & 1) + (e === 1 ? t : 0); y += (q >> 1 & 1) + (e === 2 ? t : 0); z += (q >> 2) + (e === 4 ? t : 0); m++; }
        id[at(i, j, k)] = count++; P.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell);
      }
    }
    for (const [bi, bj, bk] of live) for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) {
      const i = bi * B + a, j = bj * B + b, k = bk * B + c, f = F[at(i, j, k)] < 0; if (!i || !j || !k) continue;
      const quad = (A, X, Y, Z, flip) => { if (A < 0 || X < 0 || Y < 0 || Z < 0) return; flip ? out.index.push(base + A, base + Y, base + X, base + A, base + Z, base + Y) : out.index.push(base + A, base + X, base + Y, base + A, base + Y, base + Z); };
      if (f !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !f);
      if (f !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !f);
      if (f !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !f);
    }
    // settle each point onto the surface, then find which bones move it and what colour it is
    const W = new Float32Array(bones.length), e = cell * 0.5;
    for (let i = 0; i < count; i++) {
      if (!(i & 255)) yield;
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = 0, ny = 0, nz = 0;
      const near = shapes.filter(s => s.d(x, y, z) < s.k * 0.6 + 0.16);
      for (let r = 0; r < 2; r++) {
        nx = field(near, x + e, y, z) - field(near, x - e, y, z); ny = field(near, x, y + e, z) - field(near, x, y - e, z); nz = field(near, x, y, z + e) - field(near, x, y, z - e);
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (!r) { const d = Math.max(-cell, Math.min(cell, field(near, x, y, z))) * 0.8; x -= nx * d; y -= ny * d; z -= nz * d; }
      }
      W.fill(0); let dm = 9; for (const s of near) dm = Math.min(dm, s.d(x, y, z));
      for (const s of near) { const w = Math.exp(-(s.d(x, y, z) - dm) / blend) * (s.w ?? 1); if (s.bones) { let t = s.t(x, y, z); t = t * t * (3 - 2 * t); W[s.bones[0]] += w * (1 - t); W[s.bones[1]] += w * t; } else W[s.bone] += w; }
      weigh?.(x, y, z, W);
      const top = [...W.keys()].sort((a, b) => W[b] - W[a]).slice(0, 4), sum = top.reduce((t, b) => t + W[b], 0) || 1;
      out.position.push(x, y, z); out.normal.push(nx, ny, nz); out.skinIndex.push(...top); out.skinWeight.push(...top.map(b => W[b] / sum));
      const c = paint(x, y, z, nx, ny, nz, g, top[0]); out.color.push(c[0], c[1], c[2]); out.info.push(c[3], c[4]); out.spot.push(c[5], c[6], c[7]); out.mark.push(c[8], c[9]);
    }
  }
  return out;
}
