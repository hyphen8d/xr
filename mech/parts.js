// Mech Garage: every mech part, as data plus a builder that makes its mesh.
//
//   makePart(slot, id, paint)  -> Group (userData { slot, id, sockets? }), one mesh per material
//   assembleMech(parts)        -> Group of the whole mech at full scale (about 2.2 units tall, feet at y=0, facing +z),
//                                 children named 'legs', 'core', 'head', 'armL', 'armR', 'pack'
//   socketsFor(coreId)         -> where each slot attaches, in mech units (legs at the origin)
//   SLOTS, PARTS, DEFAULT_PARTS, DEFAULT_PAINT
//
// The look is a real machine, not a toy: armour plates with panel seams (one shared canvas texture), dark
// frame metal, steel joints and pistons, glowing visors and thrusters. Each part is merged into at most four
// meshes (armour, metal, glow, hazard stripes), so a whole mech costs about 20 draw calls.
// The mech faces +z, so its right arm (armR) is on the -x side.
import * as THREE from 'three';

export const SLOTS = ['legs', 'core', 'head', 'armL', 'armR', 'pack'];
export const PARTS = {
  head: [{ id: 'sentry', name: 'Sentry' }, { id: 'hunter', name: 'Hunter' }],
  core: [{ id: 'bulwark', name: 'Bulwark' }, { id: 'strider', name: 'Strider' }],
  arm: [{ id: 'fist', name: 'Fist' }, { id: 'claw', name: 'Claw' }],
  legs: [{ id: 'walker', name: 'Walker' }, { id: 'treads', name: 'Treads' }],
  pack: [{ id: 'none', name: 'None' }, { id: 'jetPack', name: 'Jet Pack' }],
};
export const kindOf = (slot) => (slot === 'armL' || slot === 'armR' ? 'arm' : slot);
export const DEFAULT_PARTS = { head: 'sentry', core: 'bulwark', armL: 'fist', armR: 'fist', legs: 'walker', pack: 'none' };
export const DEFAULT_PAINT = { main: 0x8c939a, trim: 0xe0702a };

const DARK = 0x2a2e34, STEEL = 0x858c94, GLOW = 0x6fe6ff, RED = 0xff3b30, JET = 0x7fb8ff, GLASS = 0x16303c, RUBBER = 0x1c1d20;

// ---------------------------------------------------------------- shared materials and textures
function panelCanvas() { // armour plate: light base, a dark seam round the edge, a bevel highlight, rivets, wear
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const v = 200 + r() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(r() * 256, r() * 256, 2 + r() * 6, 2 + r() * 6); }
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(120,120,120,${0.15 + r() * 0.2})`; g.lineWidth = 1; g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 12); g.stroke(); }
  g.strokeStyle = '#4a4a4a'; g.lineWidth = 7; g.strokeRect(3.5, 3.5, 249, 249);
  g.strokeStyle = '#fafafa'; g.lineWidth = 3; g.strokeRect(10, 10, 236, 236);
  g.fillStyle = '#8a8a8a'; for (const [x, y] of [[22, 22], [234, 22], [22, 234], [234, 234]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(90,80,70,.25)'; g.fillRect(0, 210, 256, 46); // grime collects at the bottom of each plate
  return c;
}
function stripeCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1e1e1e';
  for (let i = -128; i < 256; i += 40) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 20, 0); g.lineTo(i + 148, 128); g.lineTo(i + 128, 128); g.fill(); }
  return c;
}
let MATS = null;
export function materials() {
  if (MATS) return MATS;
  const pc = panelCanvas();
  const map = new THREE.CanvasTexture(pc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(pc);
  const st = new THREE.CanvasTexture(stripeCanvas()); st.colorSpace = THREE.SRGBColorSpace; st.wrapS = st.wrapT = THREE.RepeatWrapping;
  MATS = {
    armor: new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: bump, bumpScale: 1.2, metalness: 0.45, roughness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, map, metalness: 0.85, roughness: 0.38 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    stripe: new THREE.MeshStandardMaterial({ map: st, metalness: 0.3, roughness: 0.6 }),
  };
  return MATS;
}

// ---------------------------------------------------------------- builder: shapes go into buckets, then merge
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.CylinderGeometry(0.62, 1, 1, 16, 1, true),
  sph: new THREE.SphereGeometry(1, 14, 10),
};
class Builder {
  constructor(paint) { this.paint = paint; this.buckets = { armor: [], metal: [], glow: [], stripe: [] }; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, 1, 1));
    this.stack.push(this.top.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  color(c) { return c === 'main' ? this.paint.main : c === 'trim' ? this.paint.trim : c; }
  role(c) { return c === 'main' || c === 'trim' ? 'armor' : c === GLOW || c === RED || c === JET ? 'glow' : c === 'stripe' ? 'stripe' : 'metal'; }
  add(geo, c, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    this.buckets[this.role(c)].push([geo, this.top.clone().multiply(m), new THREE.Color(c === 'stripe' ? 0xffffff : this.color(c))]);
    return this;
  }
  box(c, w, h, d, x = 0, y = 0, z = 0, rx, ry, rz) { return this.add(GEO.box, c, w, h, d, x, y, z, rx, ry, rz); }
  cyl(c, r, h, x = 0, y = 0, z = 0, rx, ry, rz, lo = false) { return this.add(lo ? GEO.cyl8 : GEO.cyl, c, r, h, r, x, y, z, rx, ry, rz); }
  cylX(c, r, len, x, y, z) { return this.cyl(c, r, len, x, y, z, 0, 0, Math.PI / 2); }
  cylZ(c, r, len, x, y, z) { return this.cyl(c, r, len, x, y, z, Math.PI / 2, 0, 0); }
  cone(c, r, h, x, y, z, rx, ry, rz) { return this.add(GEO.cone, c, r, h, r, x, y, z, rx, ry, rz); }
  sph(c, r, x = 0, y = 0, z = 0, sy = 1) { return this.add(GEO.sph, c, r, r * sy, r, x, y, z); }
  build(slot, id) {
    const g = new THREE.Group(); g.name = slot; g.userData = { slot, id };
    const M = materials();
    for (const [k, list] of Object.entries(this.buckets)) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(merge(list), M[k]); mesh.castShadow = k !== 'glow'; mesh.receiveShadow = false;
      mesh.userData.part = g; g.add(mesh);
    }
    return g;
  }
}
// merge [geometry, matrix, colour] into one indexed geometry (position, normal, uv, color). Mirrored pieces get their winding flipped.
export function merge(parts) {
  let n = 0, idx = 0;
  for (const [g] of parts) { n += g.attributes.position.count; idx += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), ind = new Uint32Array(idx);
  let o = 0, io = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [g, m, c] of parts) {
    const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos[(o + i) * 3] = v.x; pos[(o + i) * 3 + 1] = v.y; pos[(o + i) * 3 + 2] = v.z;
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); nor[(o + i) * 3] = v.x; nor[(o + i) * 3 + 1] = v.y; nor[(o + i) * 3 + 2] = v.z;
      uv[(o + i) * 2] = u.getX(i); uv[(o + i) * 2 + 1] = u.getY(i);
      col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b;
    }
    const flip = m.determinant() < 0;
    for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i) + o, b = g.index.getX(i + 1) + o, d = g.index.getX(i + 2) + o;
      ind[io++] = a; ind[io++] = flip ? d : b; ind[io++] = flip ? b : d;
    }
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(ind, 1)); out.computeBoundingSphere();
  return out;
}

// ---------------------------------------------------------------- legs (hip socket at y = 1.0)
function pelvis(b) {
  b.box(DARK, 0.46, 0.16, 0.3, 0, 1.0, 0);
  b.box('main', 0.36, 0.16, 0.05, 0, 0.96, 0.17, -0.22).box('trim', 0.36, 0.03, 0.055, 0, 1.045, 0.185, -0.22);
  b.box('main', 0.3, 0.12, 0.05, 0, 0.98, -0.17, 0.2);
  b.cyl(STEEL, 0.12, 0.08, 0, 1.08, 0);
}
function walker(b) {
  pelvis(b);
  for (const s of [-1, 1]) {
    b.push(0, 0, 0, 0, 0, 0, s);
    b.box('trim', 0.05, 0.22, 0.26, 0.29, 1.0, 0);
    b.cylX(STEEL, 0.085, 0.14, 0.25, 0.98, 0);
    // thigh, hip (0.98) to knee (0.56), leaning forward
    b.push(0.26, 0.98, 0, -0.17);
    b.box(DARK, 0.12, 0.42, 0.12, 0, -0.21, 0);
    b.box('main', 0.18, 0.3, 0.07, 0, -0.19, 0.075).box('main', 0.16, 0.22, 0.16, 0, -0.14, 0);
    b.box('trim', 0.035, 0.26, 0.15, 0.1, -0.2, 0);
    b.cyl(STEEL, 0.022, 0.3, 0, -0.22, -0.085).cyl(DARK, 0.032, 0.14, 0, -0.14, -0.085);
    b.pop();
    // knee
    b.cylX(STEEL, 0.075, 0.17, 0.27, 0.565, 0.07);
    b.box('main', 0.15, 0.13, 0.08, 0.27, 0.57, 0.14, 0.35).box('trim', 0.12, 0.03, 0.085, 0.27, 0.625, 0.15, 0.35);
    // shin, knee (0.56) to ankle (0.13), leaning back
    b.push(0.27, 0.56, 0.07, 0.2);
    b.box(DARK, 0.13, 0.42, 0.13, 0, -0.21, 0);
    b.box('main', 0.2, 0.2, 0.18, 0, -0.12, -0.02).box('main', 0.17, 0.3, 0.06, 0, -0.2, 0.09);
    b.box('stripe', 0.12, 0.05, 0.01, 0, -0.08, 0.125);
    b.box('trim', 0.035, 0.24, 0.17, 0.11, -0.16, -0.01);
    for (const x of [-0.04, 0.04]) b.cyl(STEEL, 0.018, 0.26, x, -0.22, -0.09).cyl(DARK, 0.026, 0.12, x, -0.14, -0.09);
    b.pop();
    // ankle and foot
    b.sph(STEEL, 0.06, 0.27, 0.13, -0.015);
    b.box(DARK, 0.22, 0.06, 0.38, 0.27, 0.04, 0.05);
    b.box('main', 0.23, 0.07, 0.13, 0.27, 0.065, 0.2, 0.18).box('main', 0.2, 0.08, 0.14, 0.27, 0.09, 0.02);
    b.box('trim', 0.03, 0.06, 0.3, 0.385, 0.05, 0.05);
    b.box(DARK, 0.1, 0.06, 0.1, 0.27, 0.04, -0.16);
    for (const x of [-0.07, 0, 0.07]) b.box(DARK, 0.06, 0.04, 0.06, 0.27 + x, 0.025, 0.28);
    b.pop();
  }
}
function treads(b) {
  pelvis(b);
  b.cyl(DARK, 0.15, 0.5, 0, 0.72, 0).cyl(STEEL, 0.18, 0.06, 0, 0.5, 0).box('main', 0.34, 0.26, 0.3, 0, 0.68, 0).box('trim', 0.35, 0.04, 0.31, 0, 0.8, 0).box('stripe', 0.2, 0.05, 0.012, 0, 0.62, 0.152).box(DARK, 0.48, 0.18, 0.5, 0, 0.36, 0);
  b.box('main', 0.5, 0.08, 0.32, 0, 0.46, 0.17, -0.45).box('stripe', 0.3, 0.04, 0.012, 0, 0.47, 0.32, -0.45);
  for (const s of [-1, 1]) {
    b.push(0, 0, 0, 0, 0, 0, s);
    b.box(RUBBER, 0.2, 0.3, 0.86, 0.32, 0.2, 0);
    b.cylX(RUBBER, 0.15, 0.2, 0.32, 0.2, 0.43).cylX(RUBBER, 0.15, 0.2, 0.32, 0.2, -0.43);
    for (let i = 0; i < 11; i++) { const z = -0.4 + i * 0.08; b.box(DARK, 0.21, 0.03, 0.035, 0.32, 0.36, z).box(DARK, 0.21, 0.03, 0.035, 0.32, 0.04, z); }
    for (const z of [-0.43, -0.15, 0.15, 0.43]) b.cylX(STEEL, z === 0.43 ? 0.13 : 0.1, 0.22, 0.32, 0.2, z);
    b.box('main', 0.04, 0.22, 0.8, 0.44, 0.27, 0).box('trim', 0.045, 0.04, 0.8, 0.445, 0.4, 0);
    b.cyl(STEEL, 0.025, 0.42, 0.14, 0.62, 0.08, 0, 0, 0.35).cyl(STEEL, 0.025, 0.42, 0.14, 0.62, -0.08, 0, 0, 0.35);
    b.pop();
  }
}

// ---------------------------------------------------------------- cores (origin at the hip socket)
const CORE_SOCKETS = {
  bulwark: { head: [0, 0.68, 0.02], armL: [0.41, 0.5, 0], armR: [-0.41, 0.5, 0], pack: [0, 0.42, -0.27] },
  strider: { head: [0, 0.7, 0.04], armL: [0.37, 0.52, -0.02], armR: [-0.37, 0.52, -0.02], pack: [0, 0.44, -0.22] },
};
function bulwark(b) {
  b.cyl(STEEL, 0.14, 0.14, 0, 0.07, 0).box(DARK, 0.3, 0.16, 0.22, 0, 0.18, 0);
  for (const y of [0.13, 0.2]) b.box('trim', 0.24, 0.05, 0.04, 0, y, 0.12);
  b.box('main', 0.62, 0.36, 0.42, 0, 0.44, 0);
  b.box('main', 0.56, 0.2, 0.08, 0, 0.53, 0.21, -0.38).box('main', 0.5, 0.14, 0.06, 0, 0.33, 0.215, 0.25);
  b.box('trim', 0.36, 0.2, 0.03, 0, 0.47, 0.25, -0.38).box(GLASS, 0.3, 0.15, 0.03, 0, 0.47, 0.262, -0.38);
  b.box(GLOW, 0.16, 0.015, 0.01, 0, 0.385, 0.29, -0.38);
  for (const s of [-1, 1]) {
    b.box('trim', 0.05, 0.3, 0.38, s * 0.315, 0.44, 0);
    for (const y of [0.36, 0.42, 0.48]) b.box(DARK, 0.02, 0.025, 0.2, s * 0.343, y, -0.02);
    b.box(DARK, 0.12, 0.15, 0.22, s * 0.34, 0.5, 0);
    b.box('stripe', 0.1, 0.04, 0.012, s * 0.18, 0.24, 0.21);
  }
  b.cyl(STEEL, 0.1, 0.06, 0, 0.64, 0.02).box(DARK, 0.4, 0.3, 0.12, 0, 0.44, -0.24);
  b.cylZ(DARK, 0.08, 0.04, 0, 0.46, -0.3).cylZ(GLOW, 0.05, 0.045, 0, 0.46, -0.3);
}
function strider(b) {
  b.cyl(STEEL, 0.12, 0.14, 0, 0.07, 0);
  for (let i = 0; i < 4; i++) b.box(DARK, 0.12, 0.04, 0.1, 0, 0.16 + i * 0.05, -0.05); // exposed spine
  b.box('trim', 0.22, 0.14, 0.05, 0, 0.2, 0.1, 0.15);
  for (const s of [-1, 1]) {
    b.box('main', 0.26, 0.34, 0.34, s * 0.11, 0.47, 0.02, 0, s * 0.32, s * -0.08);
    b.box('trim', 0.03, 0.3, 0.3, s * 0.24, 0.47, -0.02, 0, s * 0.32, s * -0.08);
    b.box(DARK, 0.12, 0.14, 0.18, s * 0.3, 0.53, -0.02);
  }
  b.box('main', 0.3, 0.12, 0.3, 0, 0.62, -0.02);
  b.cylZ(DARK, 0.06, 0.06, 0, 0.46, 0.2).cylZ(GLOW, 0.04, 0.065, 0, 0.46, 0.2);
  b.box('stripe', 0.16, 0.035, 0.01, 0, 0.32, 0.17);
  b.cyl(STEEL, 0.085, 0.06, 0, 0.67, 0.04).box(DARK, 0.3, 0.28, 0.1, 0, 0.45, -0.18);
}

// ---------------------------------------------------------------- heads (origin at the neck socket)
function sentry(b) {
  b.cyl(DARK, 0.07, 0.08, 0, 0.03, 0);
  b.box('main', 0.26, 0.13, 0.26, 0, 0.12, 0).box('main', 0.22, 0.06, 0.22, 0, 0.2, -0.01);
  b.box('trim', 0.28, 0.04, 0.12, 0, 0.17, 0.08, -0.3);
  b.box(DARK, 0.24, 0.05, 0.04, 0, 0.11, 0.13).box(GLOW, 0.2, 0.026, 0.01, 0, 0.112, 0.152);
  b.box(DARK, 0.16, 0.05, 0.06, 0, 0.05, 0.11);
  for (const s of [-1, 1]) b.box('trim', 0.03, 0.1, 0.14, s * 0.14, 0.11, -0.02);
  b.cyl(STEEL, 0.006, 0.18, 0.09, 0.28, -0.08).sph(RED, 0.012, 0.09, 0.37, -0.08);
}
function hunter(b) {
  b.cyl(DARK, 0.07, 0.08, 0, 0.03, 0);
  b.box('main', 0.22, 0.12, 0.3, 0, 0.12, 0, 0.12).box('main', 0.18, 0.05, 0.24, 0, 0.19, -0.03, 0.12);
  for (const s of [-1, 1]) {
    b.cylZ(DARK, 0.045, 0.08, s * 0.055, 0.115, 0.15).cylZ(GLOW, 0.032, 0.082, s * 0.055, 0.115, 0.152);
    b.box('trim', 0.02, 0.08, 0.22, s * 0.125, 0.16, -0.05, 0.4, 0, s * -0.4);
  }
  b.box(DARK, 0.12, 0.04, 0.1, 0, 0.05, 0.08).sph(GLOW, 0.01, 0, 0.17, 0.14);
}

// ---------------------------------------------------------------- arms (origin at the shoulder; built for the +x side, armR is mirrored)
function arm(b, hand) {
  b.sph(STEEL, 0.085);
  b.box('main', 0.2, 0.13, 0.26, 0.06, 0.04, 0, 0, 0, -0.42).box('trim', 0.21, 0.03, 0.27, 0.075, 0.105, 0, 0, 0, -0.42).box('main', 0.06, 0.16, 0.24, 0.135, -0.06, 0);
  b.box('stripe', 0.012, 0.05, 0.14, 0.167, -0.04, 0);
  b.box(DARK, 0.1, 0.26, 0.1, 0.06, -0.18, 0).box('main', 0.15, 0.18, 0.15, 0.065, -0.15, 0);
  b.cylX(STEEL, 0.065, 0.15, 0.06, -0.33, 0);
  b.push(0.06, -0.33, 0, -0.35);
  b.box(DARK, 0.11, 0.3, 0.11, 0, -0.15, 0).box('main', 0.17, 0.26, 0.18, 0, -0.15, 0.01);
  b.box('trim', 0.03, 0.22, 0.14, 0.095, -0.15, 0.01).box(DARK, 0.18, 0.03, 0.19, 0, -0.04, 0.01);
  b.cyl(STEEL, 0.018, 0.2, 0, -0.14, -0.1).cyl(DARK, 0.026, 0.1, 0, -0.08, -0.1);
  b.cylX(STEEL, 0.05, 0.12, 0, -0.31, 0);
  b.push(0, -0.31, 0); b.stack[b.stack.length - 1].multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)); b.push(0, 0.31, 0);
  if (hand === 'fist') {
    b.box(DARK, 0.14, 0.1, 0.14, 0, -0.38, 0);
    b.box('main', 0.15, 0.07, 0.07, 0, -0.43, 0.06).box('trim', 0.15, 0.02, 0.075, 0, -0.395, 0.065);
    for (let i = 0; i < 4; i++) b.box(STEEL, 0.03, 0.075, 0.06, -0.05 + i * 0.033, -0.455, 0.015);
    b.box('main', 0.04, 0.08, 0.06, -0.085, -0.41, 0.03, 0, 0, 0.3);
  } else {
    b.cyl(DARK, 0.075, 0.08, 0, -0.37, 0).cyl(STEEL, 0.05, 0.03, 0, -0.42, 0);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3;
      b.push(Math.sin(a) * 0.045, -0.42, Math.cos(a) * 0.045, 0, a, 0);
      b.box('main', 0.04, 0.12, 0.045, 0, -0.05, 0.02, 0.35).box(STEEL, 0.03, 0.1, 0.035, 0, -0.13, 0.025, -0.45).box('trim', 0.042, 0.03, 0.05, 0, -0.03, 0.035, 0.35);
      b.pop();
    }
  }
  b.pop().pop();
  b.pop();
}

// ---------------------------------------------------------------- backpacks (origin at the back socket)
function jetPack(b) {
  b.box(DARK, 0.3, 0.3, 0.1, 0, 0, -0.04).box('trim', 0.32, 0.04, 0.11, 0, 0.13, -0.04);
  for (const s of [-1, 1]) {
    b.cyl('main', 0.07, 0.3, s * 0.11, 0, -0.14).cyl(DARK, 0.075, 0.04, s * 0.11, 0.1, -0.14);
    b.cone(STEEL, 0.075, 0.1, s * 0.11, -0.2, -0.14).cyl(JET, 0.052, 0.012, s * 0.11, -0.25, -0.14);
    b.cyl(STEEL, 0.03, 0.22, s * 0.04, 0.02, -0.11);
  }
  b.box('stripe', 0.14, 0.04, 0.01, 0, -0.08, -0.091);
}

const BUILDERS = {
  legs: { walker, treads }, core: { bulwark, strider }, head: { sentry, hunter },
  arm: { fist: (b) => arm(b, 'fist'), claw: (b) => arm(b, 'claw') }, pack: { none: () => {}, jetPack },
};

export function makePart(slot, id, paint = DEFAULT_PAINT) {
  const kind = kindOf(slot), f = BUILDERS[kind] && BUILDERS[kind][id];
  if (!f) throw new Error(`mech parts.js: no part "${id}" for slot "${slot}"`);
  const b = new Builder(paint);
  if (slot === 'armR') b.push(0, 0, 0, 0, 0, 0, -1);
  f(b);
  const g = b.build(slot, id);
  if (kind === 'core') g.userData.sockets = CORE_SOCKETS[id];
  return g;
}
// where each slot sits on the whole mech, in mech units (feet at y=0)
export function socketsFor(coreId) {
  const s = CORE_SOCKETS[coreId] || CORE_SOCKETS.bulwark, hip = 1.0, at = (p) => new THREE.Vector3(p[0], p[1] + hip, p[2]);
  return { legs: new THREE.Vector3(), core: new THREE.Vector3(0, hip, 0), head: at(s.head), armL: at(s.armL), armR: at(s.armR), pack: at(s.pack) };
}
export function assembleMech(parts = DEFAULT_PARTS, paint = DEFAULT_PAINT) {
  const g = new THREE.Group(); g.name = 'mech';
  const so = socketsFor(parts.core);
  for (const slot of SLOTS) { const p = makePart(slot, parts[slot] || DEFAULT_PARTS[slot], paint); p.position.copy(so[slot]); g.add(p); }
  g.userData.parts = { ...parts };
  return g;
}
