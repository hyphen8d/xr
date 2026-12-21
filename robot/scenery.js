// Junkyard scenery: the detail around the chase track, on top of the junk piles in yard.js.
//  - along the track: cones, tyre stacks, drums, old TVs and washing machines, bent signs, lamp posts,
//    weeds with little flowers, oil puddles and scrap; gears, girders, pipes, springs and cars stuck in the piles
//  - behind the piles: car towers, shipping containers, floodlight towers, steam stacks, giant tyres, welding robots
//  - far away (always on the horizon): junk mountains, cranes, smokestacks and the city you're escaping to; clouds
//  - moving: birds circling, steam puffing from the stacks, sparks from the welding robots, dust drifting past
// Each 40 m chunk of track gets two merged meshes (lit props, and glowing bulbs and screens), added to the
// chunk's group in yard.js so they hide with it. Everything else is one draw each. Purely for looks: nothing
// here collides or changes the game. Seeded from the run's seed, like the yard.
import * as THREE from 'three';

const M4 = () => new THREE.Matrix4();
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
export const T = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => M4().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
const at = (B, ...a) => B.clone().multiply(T(...a));

// non-indexed copies of the building blocks, made once
const G = {};
const geo = (k, make) => G[k] ||= (g => (g.index ? g.toNonIndexed() : g))(make());
const box = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const cyl = (n = 8) => geo('cyl' + n, () => new THREE.CylinderGeometry(0.5, 0.5, 1, n));
const cone = (n = 8) => geo('cone' + n, () => new THREE.ConeGeometry(0.5, 1, n));
const ball = () => geo('ball', () => new THREE.IcosahedronGeometry(0.5, 1));
const ring = () => geo('ring', () => new THREE.TorusGeometry(0.5, 0.2, 5, 10));
const coil = () => geo('coil', () => new THREE.TorusGeometry(0.5, 0.06, 4, 10));
const disc = () => geo('disc', () => new THREE.CircleGeometry(0.5, 14));
const gear = () => geo('gear', () => {
  const s = new THREE.Shape(), n = 10;
  for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, r = (i % 4 < 2) ? 0.5 : 0.4; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
  const h = new THREE.Path(); h.absarc(0, 0, 0.14, 0, Math.PI * 2, true); s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.1);
});

// a bag of triangles with a colour per piece, merged into one mesh at the end
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }
  add(g, m, color, shade) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(m), c = new THREE.Color(color), v = new THREE.Vector3(), o = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      o.copy(c); if (shade) shade(v, o); this.col.push(o.r, o.g, o.b);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere(); return g;
  }
  mesh(mat) { return this.pos.length ? new THREE.Mesh(this.geometry(), mat) : null; }
}

// a cartoon car in one piece, 104 triangles (white body so the instance colour paints it; dark wheels, tinted windows)
export function carGeometry() {
  const k = new Kit();
  k.add(box(), T(0, 0, 0, 0, 0, 0, 1.9, 0.45, 0.95), 0xffffff);
  k.add(box(), T(0.15, 0.38, 0, 0, 0, 0, 1.0, 0.34, 0.86), 0x8ab0d0);
  const wheel = cyl(5);
  for (const x of [-0.6, 0.6]) for (const z of [-0.47, 0.47]) k.add(wheel, T(x, -0.2, z, Math.PI / 2, 0, 0, 0.42, 0.12, 0.42), 0x1a1a1a);
  return k.geometry();
}

// textures: worn paint (dark edges, rust specks, drips) for junk, and pebbly dirt for the mounds
let grimeCanvas, moundCanvas;
function grimeTexture() {
  if (!grimeCanvas) {
    const c = grimeCanvas = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const [x0, y0, x1, y1] of [[0, 0, 14, 0], [128, 0, 114, 0], [0, 0, 0, 14], [0, 128, 0, 114]]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(70,50,35,.45)'); gr.addColorStop(1, 'rgba(70,50,35,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(110,80,55,${0.1 + r() * 0.15})`; g.fillRect(r() * 128, r() * 40, 1 + r() * 2, 10 + r() * 40); } // drips
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${150 + r() * 40 | 0},${80 + r() * 30 | 0},40,${0.12 + r() * 0.3})`; const z = 1 + r() * 3; g.fillRect(r() * 128, r() * 128, z, z); } // rust
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 10); g.stroke(); } // scratches
  }
  const t = new THREE.CanvasTexture(grimeCanvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function moundTexture() {
  if (!moundCanvas) {
    const c = moundCanvas = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#e2dcd2'; g.fillRect(0, 0, 128, 128);
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 700; i++) { const v = 150 + r() * 80 | 0; g.fillStyle = `rgba(${v},${v * 0.9 | 0},${v * 0.8 | 0},.5)`; const z = 1 + r() * 2; g.fillRect(r() * 128, r() * 128, z, z); }
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? '#ffffff' : '#b0a290'; g.beginPath(); g.arc(r() * 128, r() * 128, 1 + r() * 2.5, 0, 7); g.fill(); } // pebbles
  }
  const t = new THREE.CanvasTexture(moundCanvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
export { grimeTexture, moundTexture };
function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function cloudTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  for (const [x, y, r, col] of [[70, 86, 34, '#f3d9c8'], [128, 82, 44, '#f3d9c8'], [186, 88, 32, '#f3d9c8'], [66, 76, 32, '#fff'], [104, 62, 38, '#fff'], [150, 56, 44, '#fff'], [192, 76, 30, '#fff']]) {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const PAINT = [0xd24a3a, 0x3a7ad2, 0x4aa65a, 0xe8b23a, 0x8a5ad2, 0x2ab8b0, 0xe8743a];
const RUST = [0xb8643a, 0xa86a4a, 0x8a8a92, 0xc8843a];

export function addScenery(root, { track, rnd, chunks, CHUNK, grime }) {
  const length = track.length, F = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() };
  const pick = (a) => a[rnd() * a.length | 0];
  const yawOf = (d) => Math.atan2(-d.x, -d.z);
  const steam = [], sparks = [];
  // keep clear of the things you do on the track (pipes and crate walls poke out past the edges), the start and the gate
  const busy = track.events.map(e => e.kind === 'slide' ? [e.s - 3, e.s + 31] : e.kind === 'jump' ? [e.s - 3, e.s + 10] : [e.s - 3.5, e.s + 3.5]);
  const free = (s) => s > 4 && s < length - 9 && !busy.some(([a, b]) => s > a && s < b);
  const kits = [];
  const kitFor = (s) => { const ci = Math.max(0, Math.min(chunks.length - 1, Math.floor((s + 10) / CHUNK))); return kits[ci] ||= { lit: new Kit(), glow: new Kit() }; };
  // the spot at s, off metres out on side k, turned to face along the track
  const base = (s, k, off, y = 0, spin = 0) => { track.frame(s, F); return T(F.m.x + F.n.x * off * k, y, F.m.z + F.n.z * off * k, 0, yawOf(F.d) + spin, 0); };
  const toWorld = (B, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(B);

  // ---------------------------------------------------------------- small props at the foot of the walls
  const SMALL = {
    cones(k, B) { for (let i = 0, n = 2 + (rnd() * 2 | 0); i < n; i++) { const C = at(B, (rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 1.2, 0, rnd() * 6, i === 2 ? 1.4 : 0); k.lit.add(box(), at(C, 0, 0.02, 0, 0, 0, 0, 0.36, 0.04, 0.36), 0xf26a1a); k.lit.add(cone(8), at(C, 0, 0.27, 0, 0, 0, 0, 0.32, 0.5, 0.32), 0xf26a1a); k.lit.add(cyl(8), at(C, 0, 0.26, 0, 0, 0, 0, 0.21, 0.08, 0.21), 0xffffff); } },
    tyres(k, B) { const n = 2 + (rnd() * 3 | 0); for (let i = 0; i < n; i++) k.lit.add(ring(), at(B, (rnd() - 0.5) * 0.08, 0.13 + i * 0.25, (rnd() - 0.5) * 0.08, Math.PI / 2, 0, 0, 0.66, 0.66, 0.66), 0x26262c); },
    drums(k, B) {
      const c = pick([0x2a6ad2, 0xd24a3a, 0x3a9a5a, 0xe8b23a]);
      k.lit.add(cyl(10), at(B, -0.2, 0.42, 0, 0, 0, 0, 0.6, 0.85, 0.6), c);
      for (const y of [0.15, 0.7]) k.lit.add(cyl(10), at(B, -0.2, y, 0, 0, 0, 0, 0.63, 0.05, 0.63), 0x444444);
      k.lit.add(cyl(10), at(B, 0.45, 0.3, 0.2, Math.PI / 2, rnd(), 0, 0.6, 0.85, 0.6), pick([0x2a6ad2, 0xd24a3a, 0xe8b23a]));
    },
    tv(k, B) {
      const C = at(B, 0, 0, 0, 0, Math.PI / 2 + (rnd() - 0.5), (rnd() - 0.5) * 0.3);
      k.lit.add(box(), at(C, 0, 0.26, 0, 0, 0, 0, 0.66, 0.52, 0.5), pick([0x8a5a3a, 0x6a6a72, 0xd8c8a8]));
      k.glow.add(box(), at(C, -0.06, 0.27, 0.251, 0, 0, 0, 0.44, 0.34, 0.01), pick([0x7ae8ff, 0x9affc8, 0xc8d8ff]));
      for (const s of [-1, 1]) k.lit.add(cyl(4), at(C, 0, 0.7, 0, 0, 0, s * 0.5, 0.02, 0.5, 0.02), 0x333333);
      k.lit.add(cyl(8), at(C, 0.23, 0.36, 0.26, Math.PI / 2, 0, 0, 0.07, 0.03, 0.07), 0xdddddd);
    },
    washer(k, B) {
      const C = at(B, 0, 0, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.8, 0);
      k.lit.add(box(), at(C, 0, 0.4, 0, 0, 0, 0, 0.62, 0.8, 0.6), 0xf0f2f4);
      k.lit.add(cyl(14), at(C, 0, 0.36, 0.3, Math.PI / 2, 0, 0, 0.42, 0.04, 0.42), 0x8a9aa8);
      k.lit.add(cyl(14), at(C, 0, 0.36, 0.31, Math.PI / 2, 0, 0, 0.3, 0.04, 0.3), 0x5a8ab8);
      k.lit.add(box(), at(C, 0, 0.75, 0.3, 0, 0, 0, 0.5, 0.06, 0.02), 0x3aa0d8);
    },
    sign(k, B) {
      const C = at(B, 0, 0, 0, (rnd() - 0.5) * 0.4, Math.PI / 2, (rnd() - 0.5) * 0.5);
      k.lit.add(cyl(6), at(C, 0, 0.8, 0, 0, 0, 0, 0.07, 1.6, 0.07), 0x9a9aa2);
      const c = pick([0xe83a3a, 0x3a7ae8, 0xf2c21a, 0x3ab85a]), sq = rnd() < 0.4;
      k.lit.add(sq ? box() : cyl(14), sq ? at(C, 0, 1.55, 0.05, 0, 0, Math.PI / 4, 0.5, 0.5, 0.03) : at(C, 0, 1.55, 0.05, Math.PI / 2, 0, 0, 0.6, 0.03, 0.6), c);
      k.lit.add(box(), at(C, 0, 1.55, 0.075, 0, 0, 0, 0.36, 0.08, 0.01), 0xffffff);
    },
    scrap(k, B) {
      for (let i = 0; i < 5; i++) k.lit.add(cyl(6), at(B, (rnd() - 0.5) * 1.2, 0.03, (rnd() - 0.5) * 1.4, 0, rnd() * 6, 0, 0.2, 0.06, 0.2), pick([0xb8b8c0, 0xd8a83a, 0x8a8a92]));
      k.lit.add(cyl(8), at(B, 0.1, 0.12, 0, 0, rnd() * 6, Math.PI / 2, 0.24, 1.3, 0.24), pick([0x6a8a6a, 0x8a8a92]));
      for (let i = 0; i < 4; i++) k.lit.add(ring(), at(B, -0.3, 0.05, 0.3 + i * 0.09, 0, 0, 0, 0.22, 0.22, 0.2), 0xa8a8b0); // a spring, lying down
    },
    weeds(k, B) {
      for (let i = 0, n = 3 + (rnd() * 3 | 0); i < n; i++) {
        const x = (rnd() - 0.5) * 0.8, z = (rnd() - 0.5) * 1.2, h = 0.3 + rnd() * 0.35;
        for (let j = 0; j < 3; j++) k.lit.add(cone(3), at(B, x, h / 2, z, (rnd() - 0.5) * 0.7, j * 2.1, (rnd() - 0.5) * 0.7, 0.07, h, 0.07), pick([0x5a8a3a, 0x6a9a3a, 0x7a8a3a]));
        if (rnd() < 0.5) k.lit.add(ball(), at(B, x, h + 0.02, z, 0, 0, 0, 0.09), pick([0xffe05a, 0xffffff, 0xff8ab8]));
      }
    },
    lamp(k, B) {
      k.lit.add(cyl(8), at(B, 0, 2.1, 0, 0, 0, 0, 0.14, 4.2, 0.14), 0x4a4e58);
      k.lit.add(box(), at(B, 0, 4.15, -0.45, 0, 0, 0, 0.08, 0.08, 1.0), 0x4a4e58);
      k.lit.add(box(), at(B, 0, 4.1, -0.95, 0, 0, 0, 0.36, 0.14, 0.5), 0x3a3e48);
      k.glow.add(box(), at(B, 0, 4.02, -0.95, 0, 0, 0, 0.28, 0.03, 0.42), 0xfff0b0);
    },
  };
  const smallKinds = ['cones', 'tyres', 'drums', 'tv', 'washer', 'sign', 'scrap', 'weeds', 'weeds', 'drums', 'tyres'];
  // the prop's local -x points at the track (B is turned so +x points away from it on that side)
  const facing = (s, side, off, y = 0) => at(base(s, side, off, y), 0, 0, 0, 0, side > 0 ? 0 : Math.PI, 0);
  for (const side of [-1, 1]) {
    for (let s = 3 + rnd() * 4; s < length; s += 4.5 + rnd() * 5) {
      if (!free(s)) continue;
      const w = track.half(s), B = facing(s, side, w + 0.55 + rnd() * 0.35), k = kitFor(s);
      SMALL[pick(smallKinds)](k, B);
      if (rnd() < 0.22) { // an oil puddle on the track's edge
        const D = facing(s + 1.5, side, w - 0.5 - rnd() * 0.4, 0.012); k.lit.add(disc(), at(D, 0, 0, 0, -Math.PI / 2, 0, rnd(), 0.9 + rnd() * 0.6, 1.4 + rnd(), 1), 0x2e3048);
        k.lit.add(disc(), at(D, 0.05, 0.002, 0.1, -Math.PI / 2, 0, 0, 0.45, 0.7, 1), 0x5a5a8a);
      }
    }
    // lamp posts every ~24 m, alternating sides
    for (let s = side > 0 ? 18 : 30; s < length - 10; s += 24) if (free(s)) SMALL.lamp(kitFor(s), facing(s, side, track.half(s) + 0.5));
  }

  // ---------------------------------------------------------------- big junk stuck in the piles
  const carG = carGeometry();
  const TOP = {
    gear(k, B) { k.lit.add(gear(), at(B, 0, 0, 0, rnd() * 0.5, rnd() * 6, rnd() * 6, 1.6 + rnd() * 1.2, 1.6 + rnd() * 1.2, 1.5), pick(RUST)); },
    girder(k, B) {
      const G2 = at(B, 0, 0, 0, 0, rnd() * 6, 0.5 + rnd() * 0.6), c = pick([0xc8443a, 0xe8a23a, 0x8a8a92]);
      for (const z of [-0.18, 0.18]) k.lit.add(box(), at(G2, 0, 1.6, z, 0, 0, 0, 0.12, 3.6, 0.06), c);
      k.lit.add(box(), at(G2, 0, 1.6, 0, 0, 0, 0, 0.04, 3.6, 0.36), c);
      for (let y = 0.3; y < 3.4; y += 0.6) k.glow.add(cyl(6), at(G2, 0.07, y, 0, 0, 0, Math.PI / 2, 0.06, 0.01, 0.06), 0x333333);
    },
    pipe(k, B) { const G2 = at(B, 0, 0, 0, 0, rnd() * 6, 0.4 + rnd() * 0.5), c = pick([0x6a8a6a, 0x8a8a92, 0x5a7aa8]); k.lit.add(cyl(10), at(G2, 0, 1.2, 0, 0, 0, 0, 0.5, 2.6, 0.5), c); k.lit.add(ring(), at(G2, 0, 2.5, 0, Math.PI / 2, 0, 0, 0.62, 0.62, 0.5), 0x555555); },
    spring(k, B) { const C = at(B, 0, 0, 0, (rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6); for (let i = 0; i < 7; i++) k.lit.add(coil(), at(C, 0, 0.2 + i * 0.22, 0, Math.PI / 2 + 0.12, 0, 0, 1.1), 0xd8dce8); },
    carEnd(k, B) { k.lit.add(carG, at(B, 0, 0.6, 0, 0, rnd() * 6, Math.PI / 2 - 0.25 + rnd() * 0.5), pick(PAINT)); },
  };
  // ---------------------------------------------------------------- behind the piles: tall stuff above the walls
  const BACK = {
    carTower(k, B) { for (let i = 0, n = 2 + (rnd() * 3 | 0); i < n; i++) k.lit.add(carG, at(B, (rnd() - 0.5) * 0.3, 0.3 + i * 0.62, (rnd() - 0.5) * 0.3, 0, rnd() * 0.6 - 0.3 + Math.PI / 2, 0, 1.3, 1.1, 1.3), pick(PAINT)); },
    container(k, B) {
      const C = at(B, 0, 0, 0, 0, rnd() * 0.6 - 0.3, 0), c = pick([0x2a6ad2, 0xc8443a, 0x3a9a5a, 0xe8a23a, 0x8a5ad2]), n = rnd() < 0.4 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const D = at(C, 0, j * 2.6, 0, 0, j * 0.3, 0);
        k.lit.add(box(), at(D, 0, 1.3, 0, 0, 0, 0, 2.4, 2.6, 6), j ? pick([0x2a6ad2, 0xc8443a, 0xe8a23a]) : c);
        for (let z = -2.6; z <= 2.6; z += 0.65) for (const x of [-1.22, 1.22]) k.lit.add(box(), at(D, x, 1.3, z, 0, 0, 0, 0.06, 2.4, 0.18), 0x000000, (v, o) => o.setRGB(0.12, 0.12, 0.14));
      }
    },
    flood(k, B) {
      k.lit.add(box(), at(B, 0, 5, 0, 0, 0, 0, 0.3, 10, 0.3), 0x6a6e78);
      for (let y = 0.5; y < 10; y += 1) k.lit.add(box(), at(B, 0, y, 0, 0, 0, 0.7, 0.04, 0.5, 0.36), 0x6a6e78);
      k.lit.add(box(), at(B, 0, 10.2, 0, 0, 0, 0, 0.3, 1.4, 2.4), 0x3a3e48);
      for (const y of [9.8, 10.6]) for (const z of [-0.6, 0.6]) k.glow.add(box(), at(B, -0.16, y, z, 0, 0, 0, 0.02, 0.5, 0.7), 0xfff6c8);
      k.glow.add(ball(), at(B, 0, 11.05, 0, 0, 0, 0, 0.22), 0xff3a2a);
    },
    stack(k, B, s) {
      const h = 6 + rnd() * 3;
      k.lit.add(cyl(12), at(B, 0, h / 2, 0, 0, 0, 0, 1.1, h, 1.1), 0x9a9aa2);
      for (let y = h - 0.4; y > h - 2; y -= 0.8) k.lit.add(cyl(12), at(B, 0, y, 0, 0, 0, 0, 1.16, 0.35, 1.16), 0xd83a2a);
      k.lit.add(cyl(12), at(B, 0, h + 0.1, 0, 0, 0, 0, 1.3, 0.2, 1.3), 0x55555a);
      steam.push({ s, p: toWorld(B, 0, h + 0.3, 0), next: rnd() });
    },
    bigTyre(k, B) { k.lit.add(ring(), at(B, 0, 1.5, 0, 0, rnd() * 3, (rnd() - 0.5) * 0.3, 3.4, 3.4, 3.2), 0x222228); k.lit.add(cyl(12), at(B, 0, 1.5, 0, Math.PI / 2, 0, 0, 1.4, 0.5, 1.4), 0xd8b23a); },
    welder(k, B, s) {
      // a big yellow factory robot arm on a crushed car, up on a pile, welding it, with sparks flying
      k.lit.add(carG, at(B, 0.6, 0.35, 0, 0, Math.PI / 2, 0.1, 1.2), pick(PAINT));
      k.lit.add(cyl(10), at(B, -1.4, 0.3, 0, 0, 0, 0, 0.9, 0.6, 0.9), 0x3a3e48);
      k.lit.add(box(), at(B, -1.4, 1.5, 0, 0, 0, -0.35, 0.36, 2.2, 0.36), 0xf2b21a);
      k.lit.add(ball(), at(B, -1.0, 2.5, 0, 0, 0, 0, 0.5), 0x3a3e48);
      k.lit.add(box(), at(B, -0.3, 2.1, 0, 0, 0, 1.0, 0.3, 1.8, 0.3), 0xf2b21a);
      k.lit.add(cone(8), at(B, 0.35, 1.5, 0, 0, 0, 2.2, 0.2, 0.5, 0.2), 0x55555a);
      k.glow.add(ball(), at(B, 0.5, 1.28, 0, 0, 0, 0, 0.14), 0xbfe8ff);
      sparks.push({ s, p: toWorld(B, 0.5, 1.28, 0), next: rnd() * 2 });
    },
  };
  const topKinds = ['gear', 'gear', 'girder', 'pipe', 'spring', 'carEnd', 'girder', 'carEnd', 'welder'];
  for (const side of [-1, 1]) {
    for (let s = 2 + rnd() * 5; s < length + 10; s += 5 + rnd() * 5) {
      const w = track.half(s); if (s > length - 4) break;
      const k = kitFor(s), B = base(s, side, w + 2.2 + rnd() * 0.6, 1.2 + rnd() * 0.9);
      const kind = pick(topKinds); (TOP[kind] || BACK[kind])(k, B, s);
    }
  }

  const backKinds = ['carTower', 'carTower', 'container', 'flood', 'stack', 'bigTyre', 'container', 'stack'];
  for (const side of [-1, 1]) {
    for (let s = 6 + rnd() * 8; s < length - 6; s += 9 + rnd() * 8) {
      const kind = pick(backKinds), B = base(s, side, track.half(s) + 5.5 + rnd() * 3.5, 0, (rnd() - 0.5) * 0.4);
      BACK[kind](kitFor(s), at(B, 0, 0, 0, 0, side > 0 ? 0 : Math.PI, 0), s);
    }
  }
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, map: grime }), glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  kits.forEach((k, i) => { if (!k || !chunks[i]) return; for (const [kit, mat] of [[k.lit, lit], [k.glow, glow]]) { const m = kit.mesh(mat); if (m) chunks[i].group.add(m); } });

  // ---------------------------------------------------------------- the far horizon (moves with you, like the sky)
  const far = new THREE.Group(); root.add(far);
  {
    const k = new Kit(), FOG = new THREE.Color(0xf2c6a0), haze = (a) => (v, o) => o.lerp(FOG, Math.min(1, a + Math.max(0, 1 - v.y / 30) * 0.35));
    const end = track.frame(length, { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() }).m;
    const cityA = Math.atan2(end.x, -end.z); // the city lies the way the track goes
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * Math.PI * 2 + rnd() * 0.1, r = 175 + rnd() * 30, nearCity = Math.abs(((a - cityA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.35;
      const h = nearCity ? 8 + rnd() * 6 : 18 + rnd() * 22, x = Math.sin(a) * r, z = -Math.cos(a) * r;
      k.add(ball(), T(x, -3, z, 0, rnd() * 6, 0, 50 + rnd() * 30, h * 2, 40 + rnd() * 20), pick([0x7a6050, 0x6e5a52, 0x80684e]), haze(0.45));
      for (let j = 0; j < 4; j++) k.add(box(), T(x + (rnd() - 0.5) * 24, h * 0.75 + rnd() * h * 0.15, z + (rnd() - 0.5) * 24, rnd(), rnd() * 6, rnd(), 4 + rnd() * 4, 2 + rnd() * 2, 3 + rnd() * 3), pick(PAINT), haze(0.55));
    }
    // cranes and smokestacks on the skyline
    for (let i = 0; i < 6; i++) {
      const a = cityA + 0.7 + i * 0.85 + rnd() * 0.3, r = 160 + rnd() * 20, x = Math.sin(a) * r, z = -Math.cos(a) * r, B = T(x, 0, z, 0, rnd() * 6, 0);
      if (i % 2 === 0) {
        k.add(box(), at(B, 0, 28, 0, 0, 0, 0, 2, 56, 2), 0xe8a23a, haze(0.5)); k.add(box(), at(B, 10, 56, 0, 0, 0, 0, 40, 1.6, 1.6), 0xe8a23a, haze(0.5));
        k.add(box(), at(B, -8, 54.5, 0, 0, 0, 0, 5, 3, 3), 0x55555a, haze(0.5)); k.add(box(), at(B, 26, 46, 0, 0, 0, 0, 0.3, 20, 0.3), 0x333333, haze(0.5)); k.add(cyl(10), at(B, 26, 35.5, 0, 0, 0, 0, 5, 1.2, 5), 0xc8443a, haze(0.5));
      } else {
        for (let j = 0; j < 2; j++) { k.add(cyl(10), at(B, j * 9, 22, 0, 0, 0, 0, 4, 44, 4), 0x9a8a88, haze(0.5)); k.add(cyl(10), at(B, j * 9, 40, 0, 0, 0, 0, 4.3, 3, 4.3), 0xd83a2a, haze(0.5)); }
      }
    }
    // the city you're running to: towers with lit windows, just over the horizon where the track goes
    for (let i = 0; i < 16; i++) {
      const a = cityA + (rnd() - 0.5) * 0.55, r = 215 + rnd() * 25, x = Math.sin(a) * r, z = -Math.cos(a) * r, h = 18 + rnd() * 40, w = 8 + rnd() * 8;
      k.add(box(), T(x, h / 2, z, 0, a, 0, w, h, w), pick([0x6a7a9a, 0x7a8aaa, 0x5a6a8a, 0x8a8aa8]), haze(0.42));
      if (rnd() < 0.4) k.add(cyl(6), T(x, h + 4, z, 0, 0, 0, 0.5, 8, 0.5), 0x5a6a8a, haze(0.42));
    }
    const mesh = new THREE.Mesh(k.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    mesh.renderOrder = -0.5; far.add(mesh);
    // clouds
    const cl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0.92 }), 14);
    const o = new THREE.Object3D();
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + rnd() * 0.3, r = 150 + rnd() * 60, y = 55 + rnd() * 55; o.position.set(Math.sin(a) * r, y, -Math.cos(a) * r); o.lookAt(0, y * 0.6, 0); o.scale.setScalar(60 + rnd() * 50); o.updateMatrix(); cl.setMatrixAt(i, o.matrix); }
    cl.renderOrder = -0.8; far.add(cl); far.userData.clouds = cl;
  }

  // ---------------------------------------------------------------- moving bits
  const dot = softDot();
  function pool(n, mat) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3).fill(-999), col = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; root.add(pts);
    return { pts, pos, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), n, i: 0 };
  }
  const steamP = pool(90, new THREE.PointsMaterial({ size: 2.4, map: dot, vertexColors: true, transparent: true, depthWrite: false }));
  const sparkP = pool(90, new THREE.PointsMaterial({ size: 0.16, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const dustP = pool(140, new THREE.PointsMaterial({ size: 0.05, map: dot, vertexColors: true, transparent: true, depthWrite: false }));
  const emit = (pl, p, vx, vy, vz, life) => { const i = pl.i = (pl.i + 1) % pl.n; pl.pos.set([p.x, p.y, p.z], i * 3); pl.vel.set([vx, vy, vz], i * 3); pl.life[i] = pl.max[i] = life; };
  const center = new THREE.Vector3();
  for (let i = 0; i < dustP.n; i++) { dustP.pos.set([(rnd() - 0.5) * 24, 0.2 + rnd() * 4, (rnd() - 0.5) * 24], i * 3); dustP.vel.set([(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.3], i * 3); dustP.col.set([1, 0.95, 0.82, 0.25 + rnd() * 0.35], i * 4); }
  let dustInit = false;

  // birds: two flocks circling over the yard ahead of you; wings flap by flipping the V
  const birdGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.3, -1, 0.45, 0.05, 0, 0, -0.25, 1, 0.45, 0.05, 0, 0, 0.3], 3)); g.computeVertexNormals(); return g; })();
  const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x3a3440, side: THREE.DoubleSide }), 10);
  birds.frustumCulled = false; root.add(birds);
  const flocks = [0, 1].map(i => ({ s: 30 + i * 40, c: new THREE.Vector3(), r: [], a: [], h: [], w: [] }));
  const placeFlock = (f, s) => { f.s = s; track.frame(Math.min(s, length + 40), F); f.c.copy(F.m).addScaledVector(F.n, (rnd() - 0.5) * 16); for (let j = 0; j < 5; j++) { f.r[j] = 5 + rnd() * 7; f.a[j] = rnd() * 6.28; f.h[j] = 11 + rnd() * 8; f.w[j] = 0.35 + rnd() * 0.25; } };
  flocks.forEach((f, i) => placeFlock(f, 30 + i * 45));
  const BO = new THREE.Object3D();

  let last = -1;
  return {
    far, steam, sparks, birds,
    update(t, s, sky) {
      const dt = last < 0 ? 0.016 : Math.min(0.1, Math.max(0, t - last)); last = t;
      track.frame(Math.max(0, Math.min(length, s)), F); center.copy(F.m);
      far.position.set(center.x, 0, center.z); if (sky) sky.position.set(center.x, 0, center.z);
      far.userData.clouds.rotation.y = t * 0.004;
      // steam from the stacks, sparks from the welders: only the ones near you
      for (const v of steam) if (Math.abs(v.s - s) < 60 && (v.next -= dt) < 0) { v.next = 0.22 + Math.random() * 0.15; emit(steamP, v.p, (Math.random() - 0.5) * 0.4, 1.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4, 2.6); }
      for (const v of sparks) if (Math.abs(v.s - s) < 45 && (v.next -= dt) < 0) { v.next = 0.5 + Math.random() * 1.6; for (let j = 0; j < 12; j++) emit(sparkP, v.p, (Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.4 + Math.random() * 0.4); }
      for (const [pl, g, tint] of [[steamP, -0.15, [0.97, 0.95, 0.94]], [sparkP, 7, null]]) {
        for (let i = 0; i < pl.n; i++) {
          if (pl.life[i] <= 0) { pl.col[i * 4 + 3] = 0; continue; }
          pl.life[i] -= dt; const k = Math.max(0, pl.life[i] / pl.max[i]);
          pl.vel[i * 3 + 1] -= g * dt; for (let a = 0; a < 3; a++) pl.pos[i * 3 + a] += pl.vel[i * 3 + a] * dt;
          if (tint) { pl.vel[i * 3] *= 0.99; pl.col.set([tint[0], tint[1], tint[2], 0.85 * k * Math.min(1, (1 - k) * 6)], i * 4); }
          else pl.col.set([1, 0.6 + k * 0.4, 0.2 + k * 0.5, k], i * 4);
        }
        pl.pts.geometry.attributes.position.needsUpdate = pl.pts.geometry.attributes.color.needsUpdate = true;
      }
      // dust drifting around you: wraps around a 24 m box that follows you, so there's always some
      for (let i = 0; i < dustP.n; i++) {
        const j = i * 3; if (!dustInit) { dustP.pos[j] += center.x; dustP.pos[j + 2] += center.z; }
        for (let a = 0; a < 3; a++) dustP.pos[j + a] += dustP.vel[j + a] * dt;
        for (const a of [0, 2]) { const c = a ? center.z : center.x, d = dustP.pos[j + a] - c; if (d > 12) dustP.pos[j + a] -= 24; else if (d < -12) dustP.pos[j + a] += 24; }
        if (dustP.pos[j + 1] < 0.1 || dustP.pos[j + 1] > 4.5) dustP.vel[j + 1] *= -1;
      }
      if (!dustInit) dustP.pts.geometry.attributes.color.needsUpdate = true;
      dustInit = true; dustP.pts.geometry.attributes.position.needsUpdate = true;
      // birds
      for (const [fi, f] of flocks.entries()) {
        if (f.s < s - 15) placeFlock(f, s + 55 + Math.random() * 25);
        for (let j = 0; j < 5; j++) {
          const a = f.a[j] + t * f.w[j], x = f.c.x + Math.cos(a) * f.r[j], z = f.c.z + Math.sin(a) * f.r[j], y = f.h[j] + Math.sin(t * 0.7 + j) * 0.6;
          BO.position.set(x, y, z); BO.rotation.set(0, -a, Math.sin(t * 0.9 + j) * 0.25); const fl = Math.sin(t * 9 + j * 1.7 + fi);
          BO.scale.set(0.55, 0.55 * (fl > -0.3 ? 1 : -0.6), 0.55); BO.updateMatrix(); birds.setMatrixAt(fi * 5 + j, BO.matrix);
        }
      }
      birds.instanceMatrix.needsUpdate = true;
    },
  };
}
