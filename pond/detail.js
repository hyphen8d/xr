// Blossom Pond: prop detail pass (Matthew, 2026-12-18: "Anything we can add detail to? Density?").
//   - stone lanterns carved properly: Kasuga style (plinth, ringed post, six-post fire box, roof with
//     curled tips, jewel on top), plus a three-legged snow-viewing lantern (yukimi) on the pond bank
//   - two red paper lanterns (chochin) hanging at the temple front, a straw rope with paper zigzags,
//     an offering box and a bell rope (templeDetail, merged into the temple's own meshes)
//   - clipped azalea mounds (karikomi), round pruned shrubs in pink bloom along the path and the pond
//   - a kerb of small stones along both edges of the path, and a pebble beach round the pond
// Cheaper than before on draw calls: every lantern, kerb stone and pebble is one stone mesh, every lit
// window one glow mesh, every azalea one mesh (the old lanterns were three draws each).
//
//   const d = buildDetail(root, { addShadow, blocked, inPond, onDock, pathX, PATH, POND, TEMPLE, pondShape, stoneMap })
//   d.lampMat (colour set by Day/Night), d.glows (glow sprites, one per stone lantern), d.setNight(bool)
import * as THREE from 'three';
import { merge, glowSprite, V } from './scene.js';

// own random numbers, so adding detail never moves anything else in the garden
let seed = 23;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);

const Q = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const col = (h) => new THREE.Color(h);
const hex = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 6);

// clipped azalea: tiny leaves packed tight, pink and white flowers on the top half of the canvas,
// leaves only on the bottom half (for the plain green mounds)
function azaleaTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4a8a2c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const l = 32 + rnd() * 28, h = 92 + rnd() * 22;
    g.fillStyle = `hsl(${h},${58 + rnd() * 22}%,${l}%)`;
    g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 1.2 + rnd() * 1.6, rnd() * 3.14, 0, Math.PI * 2); g.fill();
  }
  const pinks = ['#f26fa4', '#ff8fbc', '#ffb3d0', '#e04a8a', '#ffe4ee'];
  for (let i = 0; i < 520; i++) {
    const x = rnd() * 256, y = 3 + rnd() * 120, r = 3.5 + rnd() * 3.5, p = pinks[Math.floor(rnd() * pinks.length)];
    g.fillStyle = p;
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + x; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.55, r * 0.4, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(255,240,200,.8)'; g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// a lumpy dome: a clipped shrub. Open at the bottom (it sits in the grass).
function moundGeo() {
  const g = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + Math.sin(v.x * 5.1 + v.z * 2.3) * 0.05 + Math.sin(v.z * 6.7 - v.y * 3.1) * 0.04 + Math.sin(v.x * 11 + v.y * 9) * 0.02;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals(); return g;
}

export function buildDetail(root, { addShadow, blocked, inPond, onDock, pathX, PATH, POND, TEMPLE, pondShape, stoneMap }) {
  const stone = [], lamp = [], glows = [];
  // place part (geo, local position/rotation/scale) inside an object at (x, z), turned ry, scaled s
  const outer = new THREE.Matrix4(), local = new THREE.Matrix4();
  const at = (x, y, z, ry, s) => outer.compose(V(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), V(s, s, s));
  const put = (list, geo, lx, ly, lz, c, sx = 1, sy = 1, sz = 1, q = new THREE.Quaternion()) =>
    list.push([geo, outer.clone().multiply(local.compose(V(lx, ly, lz), q, V(sx, sy, sz))), c]);
  const moss = () => col(0xe4e2dc).lerp(col(0xa8bc84), R(0, 0.35)).multiplyScalar(R(1.0, 1.15));

  // ---------------- Kasuga lantern: about 1.75 m tall at s = 1
  const post = new THREE.CylinderGeometry(0.085, 0.1, 1, 10), ball = new THREE.SphereGeometry(1, 10, 7), cone6 = new THREE.ConeGeometry(1, 1, 6), box = new THREE.BoxGeometry(1, 1, 1);
  const curl = new THREE.ConeGeometry(1, 1, 5);
  function kasuga(x, z, s, ry) {
    at(x, 0, z, ry, s); const c = moss(), c2 = c.clone().multiplyScalar(0.92);
    put(stone, hex(0.36, 0.4, 0.1), 0, 0.05, 0, c2);                 // plinth
    put(stone, hex(0.24, 0.33, 0.1), 0, 0.15, 0, c);                 // lotus base
    put(stone, post, 0, 0.51, 0, c, 1, 0.62, 1);                       // post
    for (const y of [0.42, 0.56]) put(stone, hex(0.112, 0.112, 0.03), 0, y, 0, c2); // carved rings
    put(stone, hex(0.3, 0.16, 0.12), 0, 0.88, 0, c);                   // platform
    put(stone, hex(0.31, 0.31, 0.03), 0, 0.955, 0, c2);
    put(stone, hex(0.23, 0.23, 0.04), 0, 0.99, 0, c);                  // fire box: sill, six posts, lintel
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; put(stone, box, Math.sin(a) * 0.2, 1.15, Math.cos(a) * 0.2, c, 0.05, 0.3, 0.05, Q.setFromEuler(E.set(0, a, 0)).clone()); }
    put(stone, hex(0.25, 0.23, 0.05), 0, 1.325, 0, c);
    put(lamp, hex(0.175, 0.175, 0.28), 0, 1.15, 0, col(0xffffff));
    put(stone, hex(0.5, 0.48, 0.05), 0, 1.375, 0, c2);                 // roof: underside slab, sloped top
    put(stone, cone6, 0, 1.52, 0, c, 0.5, 0.25, 0.5);
    for (let k = 0; k < 6; k++) {                                     // warabite: the curled-up roof tips
      const a = k * Math.PI / 3, q = new THREE.Quaternion().setFromEuler(E.set(-0.9, a, 0, 'YXZ'));
      put(stone, curl, Math.sin(a) * 0.5, 1.43, Math.cos(a) * 0.5, c, 0.04, 0.1, 0.04, q);
    }
    put(stone, ball, 0, 1.66, 0, c2, 0.1, 0.05, 0.1);                  // lotus collar and the jewel
    put(stone, ball, 0, 1.73, 0, c, 0.075, 0.075, 0.075);
    put(stone, cone6, 0, 1.81, 0, c, 0.045, 0.07, 0.045);
    const gl = glowSprite(0xffb060, 1.4 * s, 0.25); gl.position.set(x, 1.15 * s, z); root.add(gl); glows.push(gl);
    addShadow(x, z, 0.95 * s);
  }
  // ---------------- yukimi lantern: wide roof on three curved legs, for the water's edge
  function yukimi(x, z, s, ry) {
    at(x, 0, z, ry, s); const c = moss(), c2 = c.clone().multiplyScalar(0.9);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 + 0.5;
      const foot = V(Math.sin(a) * 0.46, 0, Math.cos(a) * 0.46), knee = V(Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.3), top = V(Math.sin(a) * 0.16, 0.52, Math.cos(a) * 0.16);
      for (const [p0, p1] of [[foot, knee], [knee, top]]) {
        const d = p1.clone().sub(p0), m = p0.clone().add(p1).multiplyScalar(0.5);
        put(stone, post, m.x, m.y, m.z, c2, 0.5, d.length(), 0.5, new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
      }
      put(stone, ball, foot.x, 0.02, foot.z, c2, 0.06, 0.04, 0.06);
    }
    put(stone, hex(0.24, 0.22, 0.06), 0, 0.55, 0, c);                  // tray
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; put(stone, box, Math.sin(a) * 0.17, 0.7, Math.cos(a) * 0.17, c, 0.045, 0.24, 0.045, Q.setFromEuler(E.set(0, a, 0)).clone()); }
    put(lamp, hex(0.15, 0.15, 0.22), 0, 0.7, 0, col(0xffffff));
    put(stone, hex(0.72, 0.7, 0.05), 0, 0.845, 0, c2);                 // the big umbrella roof
    put(stone, cone6, 0, 0.99, 0, c, 0.72, 0.24, 0.72);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, q = new THREE.Quaternion().setFromEuler(E.set(-1.0, a, 0, 'YXZ')); put(stone, curl, Math.sin(a) * 0.72, 0.9, Math.cos(a) * 0.72, c, 0.05, 0.12, 0.05, q); }
    put(stone, ball, 0, 1.13, 0, c2, 0.08, 0.05, 0.08);
    put(stone, ball, 0, 1.19, 0, c, 0.065, 0.065, 0.065);
    const gl = glowSprite(0xffb060, 1.2 * s, 0.25); gl.position.set(x, 0.7 * s, z); root.add(gl); glows.push(gl);
    addShadow(x, z, 1.3 * s);
  }
  // the four lanterns from before, in the same places, and a snow-viewing lantern at the water's edge
  const ISL = { x: 8.4, z: -7.4 };
  kasuga(-1.7, -4.6, 1.0, 0.3); kasuga(1.9, -13.8, 0.9, -0.2); kasuga(-2.2, -14.4, 0.9, 0.2); kasuga(ISL.x + 0.45, ISL.z + 0.25, 0.7, -0.9);
  yukimi(1.4, -5.0, 0.95, 0.4); // feet at the water's edge, between the dock and the bridge

  // ---------------- red paper lanterns hanging at the temple front (temple is scaled, so world coords here)
  {
    const S = TEMPLE.scale, body = new THREE.SphereGeometry(1, 12, 8), rim = new THREE.CylinderGeometry(1, 1, 1, 12);
    for (const sx of [-1, 1]) {
      const x = TEMPLE.x + sx * 2.3 * S, y = 3.15 * S, z = TEMPLE.z + 2.55 * S;
      at(x, y, z, 0, 1);
      put(lamp, body, 0, 0, 0, col(0xff6a3c), 0.26, 0.4, 0.26);
      for (const dy of [-0.37, 0.37]) put(stone, rim, 0, dy, 0, col(0x2a2420), 0.15, 0.06, 0.15); // black caps
      put(stone, rim, 0, 0.62, 0, col(0x3a3028), 0.012, 0.42, 0.012);  // cord up to the beam
    }
  }

  // ---------------- a kerb of small stones along both edges of the path
  const kerb = new THREE.DodecahedronGeometry(1, 0);
  for (let z = -1.15; z > PATH.z1; z -= R(0.22, 0.3)) for (const side of [-1, 1]) {
    const x = pathX(z) + side * (PATH.w / 2 + 0.03);
    if (onDock(x, z, 0.15) || inPond(x, z, 0.1)) continue;
    at(x, 0, z, R(0, 6.3), 1);
    put(stone, kerb, 0, 0.025, 0, col(0xe8e4da).lerp(col(0xa8b888), R(0, 0.4)).multiplyScalar(R(1.15, 1.4)), R(0.11, 0.15), R(0.05, 0.07), R(0.09, 0.12));
  }
  // ---------------- a pebble beach round the pond (not under the dock or the bridge)
  for (let i = 0; i < 150; i++) {
    const a = R(0, Math.PI * 2), k = pondShape(a) * R(0.95, 1.06), x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + Math.sin(a) * POND.rz * k;
    if (onDock(x, z, 0.25) || (x < 7.6 && Math.abs(z + 7.4) < 0.7)) continue;
    at(x, 0, z, R(0, 6.3), 1);
    put(stone, kerb, 0, 0.012, 0, col(0xf0ece2).multiplyScalar(R(1.0, 1.45)), R(0.04, 0.08), R(0.02, 0.035), R(0.035, 0.07));
  }

  const stoneMat = new THREE.MeshLambertMaterial({ map: stoneMap, vertexColors: true, emissive: 0x2e2c26 }); // a touch of lift: the stone photo is dark
  root.add(new THREE.Mesh(merge(stone), stoneMat));
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffd08a });
  root.add(new THREE.Mesh(merge(lamp), lampMat));

  // ---------------- clipped azalea mounds: two or three together, big to small
  const az = [], dome = moundGeo();
  const shrub = (x, z, s, bloom) => {
    if (blocked(x, z, s * 0.6)) return;
    const q = new THREE.Quaternion().setFromEuler(E.set(0, R(0, 6.3), 0));
    az.push([dome, new THREE.Matrix4().compose(V(x, -0.04, z), q, V(s, s * R(0.6, 0.72), s)), bloom ? col(0xffffff).multiplyScalar(R(0.9, 1.05)) : col(0xf0fff0).multiplyScalar(R(0.85, 1)), bloom]);
    addShadow(x, z, s * 2.4);
  };
  const group = (x, z, s, bloom) => {
    shrub(x, z, s, bloom);
    const a = R(0, 6.3);
    shrub(x + Math.cos(a) * s * 1.25, z + Math.sin(a) * s * 1.25, s * R(0.6, 0.75), bloom || rnd() < 0.5);
    if (rnd() < 0.6) shrub(x + Math.cos(a + 2.2) * s * 1.2, z + Math.sin(a + 2.2) * s * 1.2, s * R(0.45, 0.6), bloom);
  };
  for (let z = -2.4; z > PATH.z1 + 1; z -= R(2.0, 3.0)) for (const side of [-1, 1]) {
    if (rnd() < 0.35) continue;
    const s = R(0.4, 0.58);
    group(pathX(z) + side * (PATH.w / 2 + 0.45 + s * 0.7), z, s, rnd() < 0.7);
  }
  for (const [x, z, s, b] of [[-3.2, -15.9, 0.65, 1], [3.2, -15.6, 0.65, 1], [-2.8, -5.8, 0.5, 0], [11.8, -5.0, 0.7, 1], [10.8, -9.4, 0.6, 0], [-4.4, -1.4, 0.55, 1], [2.8, 0.9, 0.5, 1], [-1.0, -3.3, 0.32, 1], [1.4, -10.3, 0.42, 1], [5.2, -12.6, 0.6, 1], [-4.6, -8.2, 0.6, 1], [4.0, -17.6, 0.6, 0]]) group(x, z, s, !!b);
  // UVs: flowered mounds use the top half of the canvas, green ones the bottom half; three times round
  const parts = az.map(([g, m, c, bloom]) => {
    const gg = g.clone(), uv = gg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, bloom ? 0.52 + uv.getY(i) * 0.46 : 0.02 + uv.getY(i) * 0.46);
    // a little darker toward the ground
    const p = gg.attributes.position, sh = [];
    for (let i = 0; i < p.count; i++) { const k = 0.62 + 0.38 * Math.min(1, p.getY(i) / 0.55); sh.push(k, k, k); }
    gg.setAttribute('color', new THREE.Float32BufferAttribute(sh, 3));
    return [gg, m, c];
  });
  const azMat = new THREE.MeshLambertMaterial({ map: azaleaTex(), vertexColors: true });
  if (parts.length) root.add(new THREE.Mesh(merge(parts), azMat));

  // the lift is for daylight only: at night the stone would look lit from inside
  const setNight = (night) => stoneMat.emissive.setHex(night ? 0x0a0908 : 0x2e2c26);
  return { lampMat, glows, setNight };
}

// ---------------- small things at the temple front, added to the temple group before it is merged
// (plain colours, so they join the temple's one plain mesh: no extra draw calls). Temple local units.
export function templeDetail(T) {
  const add = (g, x, y, z, c, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c })); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); T.add(o); return o; };
  // offering box on the veranda, slatted top
  add(new THREE.BoxGeometry(1.1, 0.5, 0.5), 0, 1.35, 2.35, 0x5a3a28);
  for (let i = -0.45; i <= 0.46; i += 0.15) add(new THREE.BoxGeometry(0.06, 0.04, 0.5), i, 1.62, 2.35, 0x8a6040, 0, 0);
  // bell and its striped rope
  add(new THREE.SphereGeometry(0.15, 12, 8), 0, 3.55, 2.55, 0xd8b040);
  for (let y = 1.75; y < 3.45; y += 0.24) add(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6), 0, y + 0.12, 2.55, (Math.round((y - 1.75) / 0.24) % 2) ? 0xf4f0e8 : 0xc8302a);
  // straw rope (shimenawa) sagging between the two middle pillars, with white paper zigzags
  const N = 10, x0 = -1.15, x1 = 1.15, y0 = 3.62, z = 2.72;
  const pt = (t) => new THREE.Vector3(x0 + (x1 - x0) * t, y0 - Math.sin(Math.PI * t) * 0.28, z);
  for (let i = 0; i < N; i++) {
    const a = pt(i / N), b = pt((i + 1) / N), d = b.clone().sub(a), m = a.clone().add(b).multiplyScalar(0.5);
    const o = add(new THREE.CylinderGeometry(0.075, 0.075, d.length() + 0.02, 8), m.x, m.y, m.z, 0xd8c890);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    const p = pt(t);
    for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.1, 0.11, 0.01), p.x + (k % 2 ? 0.05 : -0.02), p.y - 0.13 - k * 0.1, p.z + 0.02, 0xffffff);
  }
}
