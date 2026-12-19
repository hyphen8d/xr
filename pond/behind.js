// Blossom Pond: the garden behind you (Matthew plays seated and looks around, 2026-12-17).
//   - an old clay garden wall with a tiled roof cap and a stone base, with a roofed gate in the middle
//   - a bamboo grove rising behind the wall
//   - a raked gravel bed with three rocks, edged with stones, and a stone bench by the wall
//   - a five-storey pagoda far off in the haze
//   - a tatami mat and a round sitting cushion at each place you sit (Matthew's idea)
// Built cheap for the Quest: each material is one merged mesh (8 draw calls, about 15k triangles).
//
//   buildBehind(root)
import * as THREE from 'three';
import * as TX from './textures.js';
import { merge, cardMat, lam, foliageGeo, R, V } from './scene.js';
import { SPOTS } from './spots.js';
import { plasterTex } from './surfaces.js';

const WALL = { z: 8.6, x: 10.5, sideZ: 1.5, h: 1.9, gate: 2.2 }; // back run at z, side runs come forward to sideZ
const GRAVEL = { x0: -5.6, x1: 2.2, z0: 3.2, z1: 6.9 };

// keep bushes and grass off the gravel bed and out of the wall
export function behindBlocked(x, z, pad = 0) {
  if (x > GRAVEL.x0 - 0.3 - pad && x < GRAVEL.x1 + 0.3 + pad && z > GRAVEL.z0 - 0.3 - pad && z < GRAVEL.z1 + 0.3 + pad) return true;
  if (Math.abs(x) < WALL.x + 0.6 + pad && Math.abs(z - WALL.z) < 0.6 + pad) return true;
  return Math.abs(Math.abs(x) - WALL.x) < 0.6 + pad && z > WALL.sideZ - 0.6 - pad && z < WALL.z + 0.6 + pad;
}

// a tatami mat: woven rush in fine lines, a dark cloth border on the long sides
function tatamiTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#c9c08a'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 4) { g.fillStyle = `rgba(${y % 8 ? '120,110,60' : '240,235,190'},${0.25 + Math.random() * 0.15})`; g.fillRect(0, y, 256, 2); }
  for (let i = 0; i < 3000; i++) { g.fillStyle = 'rgba(90,100,40,.12)'; g.fillRect(Math.random() * 256, Math.random() * 512, 1 + Math.random() * 6, 1); }
  g.fillStyle = '#2c3a2e'; g.fillRect(0, 0, 22, 512); g.fillRect(234, 0, 22, 512);
  g.fillStyle = 'rgba(200,190,140,.35)'; for (let y = 6; y < 512; y += 14) { g.fillRect(9, y, 4, 6); g.fillRect(243, y, 4, 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// raked gravel: pale sand with long raked lines, rings round each rock
// (2026-12-19 texture pass: a grain of tiny stones in a few tones, and a height map (bump) so the
// grooves catch the light as real ridges and furrows)
function gravelTex(rocks) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = 1024; hc.height = 512; const h = hc.getContext('2d');
  g.fillStyle = '#d9d3c4'; g.fillRect(0, 0, 1024, 512); h.fillStyle = '#808080'; h.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,250' : '120,112,100'},${0.15 + Math.random() * 0.2})`; g.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2); }
  const tones = ['236,232,222', '200,192,178', '170,164,152', '226,214,196', '150,146,140'];
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 1024, y = Math.random() * 512, r = 0.8 + Math.random() * 1.6;
    g.fillStyle = `rgba(${tones[i % tones.length]},${0.35 + Math.random() * 0.4})`; g.beginPath(); g.ellipse(x, y, r, r * 0.75, Math.random() * 3, 0, 7); g.fill();
    h.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.2})`; h.beginPath(); h.arc(x, y, r, 0, 7); h.fill();
  }
  const toPx = (x, z) => [(x - GRAVEL.x0) / (GRAVEL.x1 - GRAVEL.x0) * 1024, (z - GRAVEL.z0) / (GRAVEL.z1 - GRAVEL.z0) * 512];
  const groove = (path) => {
    g.lineWidth = 5; g.strokeStyle = 'rgba(110,100,86,.45)'; path(); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,248,.55)'; g.save(); g.translate(0, -4); path(); g.stroke(); g.restore();
    h.lineWidth = 7; h.strokeStyle = 'rgba(0,0,0,.55)'; path(h); h.stroke(); h.lineWidth = 5; h.strokeStyle = 'rgba(255,255,255,.5)'; h.save(); h.translate(0, -8); path(h); h.stroke(); h.restore();
  };
  const near = (x, y) => rocks.some(([rx, rz, s]) => { const [px, py] = toPx(rx, rz); return Math.hypot(x - px, y - py) < s * 150 + 70; });
  for (let y = 16; y < 512; y += 16) {
    g.beginPath(); let down = false;
    const segs = [];
    for (let x = 0; x <= 1024; x += 8) { const n = near(x, y); if (!n && !down) { segs.push([x]); down = true; } else if (n && down) { segs[segs.length - 1].push(x); down = false; } }
    if (down) segs[segs.length - 1].push(1024);
    for (const [a, b] of segs) groove((k = g) => { k.beginPath(); k.moveTo(a, y); k.lineTo(b, y); });
  }
  for (const [rx, rz, s] of rocks) { const [px, py] = toPx(rx, rz); for (let k = 0; k < 4; k++) groove((q = g) => { q.beginPath(); q.ellipse(px, py, s * 120 + 14 + k * 16, (s * 120 + 14 + k * 16) * 0.98, 0, 0, Math.PI * 2); }); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const bump = new THREE.CanvasTexture(hc); bump.anisotropy = 4;
  return { map: t, bump };
}

export function buildBehind(root) {
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), M = (p, q, s) => new THREE.Matrix4().compose(p, q, s);
  const col = (h) => new THREE.Color(h), box = new THREE.BoxGeometry(1, 1, 1), ONE = V(1, 1, 1);
  const plaster = [], stone = [], wood = [], roof = [], green = [], lamp = [];

  // ---------------- the wall: runs of plaster between dark posts, on a stone base, under a tiled cap
  // a roof cap: a low gable (triangular prism) along x, length 1
  const cap = new THREE.BufferGeometry();
  {
    const p = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0];
    const uv = [0, 0, 4, 0, 4, 1, 0, 1, 0, 0, 4, 0, 4, 1, 0, 1];
    cap.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    cap.setIndex([0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7]); cap.computeVertexNormals();
  }
  function run(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.6)), ry = -Math.atan2(bz - az, bx - ax), q = new THREE.Quaternion().setFromEuler(E.set(0, ry, 0));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, x = ax + (bx - ax) * (t0 + t1) / 2, z = az + (bz - az) * (t0 + t1) / 2, l = len / n;
      plaster.push([box, M(V(x, 0.35 + (WALL.h - 0.35) / 2, z), q, V(l, WALL.h - 0.35, 0.32)), col(0xf3e9d6).multiplyScalar(R(0.94, 1.02))]);
      stone.push([box, M(V(x, 0.18, z), q, V(l + 0.02, 0.38, 0.42)), col(0xc9c3b6).multiplyScalar(R(0.9, 1.05))]);
      wood.push([box, M(V(x, WALL.h - 0.08, z), q, V(l + 0.02, 0.12, 0.36)), col(0x4a3426)]); // top beam
      wood.push([box, M(V(x, WALL.h * 0.62, z), q, V(l + 0.02, 0.06, 0.34)), col(0x5a4030)]); // middle band
      roof.push([cap, M(V(x, WALL.h, z), q, V(l + 0.04, 0.34, 0.86)), col(0x8a929a)]);
    }
    for (let i = 0; i <= n; i++) { const t = i / n; wood.push([box, M(V(ax + (bx - ax) * t, WALL.h / 2, az + (bz - az) * t), q, V(0.16, WALL.h, 0.38)), col(0x3e2c20)]); }
  }
  const g2 = WALL.gate / 2;
  run(-WALL.x, WALL.z, -g2 - 0.35, WALL.z); run(g2 + 0.35, WALL.z, WALL.x, WALL.z);
  run(-WALL.x, WALL.sideZ, -WALL.x, WALL.z); run(WALL.x, WALL.z, WALL.x, WALL.sideZ);
  // the gate: two thick posts, a beam and a bigger roof; the gap shows the bamboo beyond
  for (const s of [-1, 1]) wood.push([box, M(V(s * (g2 + 0.18), 1.35, WALL.z), Q.identity(), V(0.26, 2.7, 0.3)), col(0x3a2a1e)]);
  wood.push([box, M(V(0, 2.55, WALL.z), Q.identity(), V(WALL.gate + 0.9, 0.2, 0.34)), col(0x3a2a1e)]);
  wood.push([box, M(V(0, 2.25, WALL.z), Q.identity(), V(WALL.gate + 0.4, 0.1, 0.26)), col(0x4a3426)]);
  roof.push([cap, M(V(0, 2.66, WALL.z), Q.identity(), V(WALL.gate + 1.6, 0.55, 1.5)), col(0x7a828a)]);
  wood.push([box, M(V(0, 3.2, WALL.z), Q.identity(), V(WALL.gate + 1.7, 0.1, 0.12)), col(0x2e2a28)]); // ridge
  stone.push([box, M(V(0, 0.05, WALL.z), Q.identity(), V(WALL.gate + 0.4, 0.1, 0.9)), col(0xb8b2a6)]); // threshold
  // a squat stone lantern either side of the gate
  for (const s of [-1, 1]) {
    const x = s * (g2 + 1.0), z = WALL.z - 0.9, c = col(0xc8c2b4);
    stone.push([box, M(V(x, 0.08, z), Q.identity(), V(0.5, 0.16, 0.5)), c]);
    stone.push([box, M(V(x, 0.45, z), Q.identity(), V(0.16, 0.6, 0.16)), c]);
    stone.push([box, M(V(x, 0.8, z), Q.identity(), V(0.38, 0.1, 0.38)), c]);
    stone.push([box, M(V(x, 1.12, z), Q.identity(), V(0.3, 0.06, 0.3)), c]);
    roof.push([cap, M(V(x, 1.15, z), Q.identity(), V(0.62, 0.26, 0.62)), col(0xb0aaa0)]);
    lamp.push([box, M(V(x, 0.98, z), Q.identity(), V(0.26, 0.28, 0.26)), col(0xffd08a)]);
  }

  // ---------------- raked gravel bed with three rocks, stone kerb, and a stone bench by the wall
  const rocks = [[-3.9, 4.6, 0.55], [-1.2, 5.5, 0.4], [0.9, 4.3, 0.3]];
  const gw = GRAVEL.x1 - GRAVEL.x0, gd = GRAVEL.z1 - GRAVEL.z0;
  const gt = gravelTex(rocks);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gt.map, bumpMap: gt.bump, bumpScale: 2 }));
  bed.position.set((GRAVEL.x0 + GRAVEL.x1) / 2, 0.035, (GRAVEL.z0 + GRAVEL.z1) / 2); bed.rotation.y = Math.PI; bed.scale.set(-1, 1, -1); root.add(bed);
  const kerb = (x, z, w, d) => stone.push([box, M(V(x, 0.05, z), Q.setFromEuler(E.set(0, R(-0.02, 0.02), 0)), V(w, 0.12, d)), col(0xb0aa9c).multiplyScalar(R(0.85, 1.05))]);
  for (let x = GRAVEL.x0; x < GRAVEL.x1 - 0.1; x += 0.5) { kerb(x + 0.25, GRAVEL.z0, 0.48, 0.16); kerb(x + 0.25, GRAVEL.z1, 0.48, 0.16); }
  for (let z = GRAVEL.z0; z < GRAVEL.z1 - 0.1; z += 0.5) { kerb(GRAVEL.x0, z + 0.25, 0.16, 0.48); kerb(GRAVEL.x1, z + 0.25, 0.16, 0.48); }
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  { const p = rockGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 4.1 + p.getZ(i) * 2.3) * 0.12; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } rockGeo.computeVertexNormals(); }
  const rockParts = rocks.map(([x, z, s], i) => [rockGeo, M(V(x, s * 0.25, z), Q.setFromEuler(E.set(R(-0.2, 0.2), R(0, 6), 0)), V(s * 1.2, s * (i === 0 ? 1.2 : 0.8), s)), col(0xb4b8a8)]);
  // bench: a thick slab on two blocks, against the wall to the right
  stone.push([box, M(V(5.6, 0.46, WALL.z - 1.0), Q.identity(), V(1.8, 0.12, 0.5)), col(0xc2bcb0)]);
  for (const s of [-1, 1]) stone.push([box, M(V(5.6 + s * 0.65, 0.2, WALL.z - 1.0), Q.identity(), V(0.26, 0.4, 0.4)), col(0xa8a296)]);

  // ---------------- bamboo grove behind the wall: tall culms with nodes, leafy tops leaning a little
  const culm = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); culm.translate(0, 0.5, 0);
  const node = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const leaves = [];
  for (let i = 0; i < 115; i++) {
    const x = R(-WALL.x - 3, WALL.x + 3), z = R(WALL.z + 0.8, WALL.z + 7), h = R(5.5, 8.5), r = R(0.045, 0.075), lean = V(R(-0.08, 0.08), 1, R(-0.02, 0.1)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), lean), c = col(0x9cc060).multiplyScalar(R(0.8, 1.1));
    green.push([culm, M(V(x, 0, z), q, V(r, h, r)), c]);
    for (let y = 1.1; y < h * 0.7; y += R(1.1, 1.4)) green.push([node, M(V(x, 0, z).addScaledVector(lean, y), q, V(r * 1.12, 0.035, r * 1.12)), c.clone().multiplyScalar(0.7)]);
    for (let k = 0; k < 2; k++) leaves.push({ c: V(x, 0, z).addScaledVector(lean, h * R(0.7, 0.98)).add(V(R(-0.4, 0.4), 0, R(-0.4, 0.4))), r: R(0.7, 1.1), cards: 11, tint: R(0.8, 1.05) });
  }

  // ---------------- a five-storey pagoda far off in the haze, above the trees
  {
    const P = V(-62, 0, 68), parts = []; // far enough that the haze softens it
    for (let k = 0; k < 5; k++) {
      const w = (5 - k * 0.7) * 1.5, y = k * 5.1;
      parts.push([box, M(V(P.x, y + 2.25, P.z), Q.identity(), V(w * 0.62, 4.5, w * 0.62)), col(0xa86050)]);
      const r4 = new THREE.ConeGeometry(w * 0.82, 1.1, 4, 1, true); r4.rotateY(Math.PI / 4);
      parts.push([r4, M(V(P.x, y + 4.9, P.z), Q.identity(), V(1, 1.5, 1)), col(0x4a5058)]);
    }
    parts.push([new THREE.CylinderGeometry(0.12, 0.2, 5, 6), M(V(P.x, 25.5 + 3.7, P.z), Q.identity(), V(1.5, 1.5, 1.5)), col(0x6a6050)]);
    root.add(new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  const pl = plasterTex(); // trowelled clay plaster, rain streaks, a splash band, hairline cracks (surfaces.js)
  root.add(new THREE.Mesh(merge(plaster), new THREE.MeshLambertMaterial({ map: pl.map, bumpMap: pl.bump, bumpScale: 1.5, vertexColors: true, emissive: 0x6a6252, emissiveMap: pl.map })));
  root.add(new THREE.Mesh(merge([...stone, ...rockParts]), lam('rock', 0.8, 0.8, { vertexColors: true, color: 0xffffff, emissive: 0x3a3830 })));
  root.add(new THREE.Mesh(merge(wood), lam('wood', 1, 1, { vertexColors: true, color: 0xffffff, emissive: 0x1c140e })));
  root.add(new THREE.Mesh(merge(roof), lam('roof', 1, 1, { vertexColors: true, color: 0xffffff, emissive: 0x2a2e32, side: THREE.DoubleSide })));
  root.add(new THREE.Mesh(merge([...green]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x24341a })));
  root.add(new THREE.Mesh(merge(lamp), new THREE.MeshBasicMaterial({ vertexColors: true })));
  root.add(new THREE.Mesh(foliageGeo(leaves, { size: [0.5, 0.8], flat: 0.6 }), cardMat(TX.leafTex(), 0xa8d070, 0.8)));
  // ---------------- a mat and a cushion where you sit, so looking down feels like a place
  {
    const mats = [], cush = [];
    const matGeo = new THREE.BoxGeometry(0.95, 0.035, 1.35), zafu = new THREE.SphereGeometry(0.24, 16, 8);
    // laid square to the boards they sit on (not turned with the view), flat on the wood, inside its edges.
    // top = height of the deck or dock top there; ry = mat turn (long side along the deck or across the dock)
    const PLACE = { path: { x: 0, z: -0.1, top: 0.08, ry: 0 }, pond: { x: 4.55, z: -2.4, top: 0.11, ry: Math.PI / 2 } };
    for (const sp of SPOTS) {
      const m = PLACE[sp.id]; if (!m) continue;
      const q = new THREE.Quaternion().setFromEuler(E.set(0, m.ry, 0));
      mats.push([matGeo, M(V(m.x, m.top + 0.018, m.z), q, ONE), col(0xffffff)]);
      cush.push([zafu, M(V(sp.pos[0], m.top + 0.035 + 0.085, sp.pos[2]), q, V(1, 0.42, 1)), col(0x34406a)]);
    }
    root.add(new THREE.Mesh(merge(mats), new THREE.MeshLambertMaterial({ map: tatamiTex(), vertexColors: true, emissive: 0x2a2818 })));
    root.add(new THREE.Mesh(merge(cush), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x10141f })));
  }
  return { wall: WALL, gravel: GRAVEL };
}
