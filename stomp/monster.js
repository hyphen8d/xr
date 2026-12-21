// KAIJU STOMP: the monster's own body. Model and animation for the kaiju.
//  - makeClaw(M, left): the claws you see on your hands (VR controllers or the desktop rig)
//  - MonsterRig: the body you see when you look down (belly, chunky legs, big feet, tail),
//    with planted feet that step, weight shift, a hip dip on every stomp and idle breathing.
//    With { head, arms } it is the full monster (head, jaw that opens on a roar, arms).
//  - ArmSwing: walk in VR by pumping your arms like running.
// Every rigid part is merged into one vertex-coloured mesh to keep Quest draw calls low.
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const _v = v3(), _v2 = v3(), _v3 = v3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _c = new THREE.Color();
const DOWN = v3(0, -1, 0), UP = v3(0, 1, 0);

// one opaque material and one glowing material for every monster part
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

const mix = (a, b, t) => _c.setHex(a).lerp(new THREE.Color(b), t).getHex();
function palette(M) {
  return {
    skin: M.skin, belly: M.belly, bellyDark: mix(M.belly, M.skin, 0.3), claw: M.claw, spike: M.spike,
    sole: mix(M.skin, 0x000000, 0.35), dark: mix(M.skin, 0x000000, 0.2),
  };
}

// T(x, y, z, rx, ry, rz, sx, sy, sz): a transform matrix
const _e = new THREE.Euler(), _s = v3(), _p = v3(), _qq = new THREE.Quaternion();
function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _qq.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}

// Collects triangles with a colour each, then builds one mesh (plus one glow mesh).
class Builder {
  constructor() { this.p = []; this.c = []; this.gp = []; this.gc = []; }
  // paint(centroid in the geometry's own space) -> colour, for two-tone parts
  add(geo, color, m, { glow = false, paint = null, then = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (then) m = then.clone().multiply(m);
    const pos = g.attributes.position, P = glow ? this.gp : this.p, C = glow ? this.gc : this.c;
    const a = v3(), b = v3(), c = v3(), cen = v3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      cen.copy(a).add(b).add(c).divideScalar(3);
      _c.setHex(paint ? paint(cen) : color);
      for (const v of [a, b, c]) { v.applyMatrix4(m); P.push(v.x, v.y, v.z); C.push(_c.r, _c.g, _c.b); }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }
  mesh(renderOrder = 0) {
    const g = new THREE.Group();
    for (const [P, C, mat] of [[this.p, this.c, MAT], [this.gp, this.gc, GLOW]]) {
      if (!P.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = renderOrder; g.add(mesh);
    }
    return g;
  }
}
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);

// Per-monster spikes: Gronk spikes, Zazzra glowing crystals, Blizzorak icicles.
function deco(b, M, size, m) {
  const P = palette(M);
  if (M.deco === 'crystals') {
    b.add(new THREE.OctahedronGeometry(size * 0.6, 0), P.spike, T(0, size * 0.5, 0, 0, 0.4, 0, 0.6, 1.6, 0.6), { glow: true, then: m });
    b.add(new THREE.OctahedronGeometry(size * 0.35, 0), M.glow, T(size * 0.3, size * 0.25, 0, 0, 0, -0.5, 0.6, 1.5, 0.6), { glow: true, then: m });
  } else if (M.deco === 'icicles') {
    b.add(new THREE.ConeGeometry(size * 0.3, size * 1.5, 4), 0xe0f7fa, T(0, size * 0.7, 0, 0, 0.78), { then: m });
    b.add(new THREE.ConeGeometry(size * 0.12, size * 0.5, 4), 0xffffff, T(0, size * 1.35, 0), { glow: true, then: m });
  } else if (M.deco === 'rocks') {
    b.add(new THREE.DodecahedronGeometry(size * 0.55, 0), P.spike, T(0, size * 0.3, 0, 0.3, 0.5), { then: m });
    b.add(new THREE.DodecahedronGeometry(size * 0.28, 0), 0xff6d00, T(size * 0.22, size * 0.42, -size * 0.12), { glow: true, then: m });
  } else {
    b.add(new THREE.ConeGeometry(size * 0.34, size * 1.1, 4), P.spike, T(0, size * 0.5, 0, 0, 0.78, 0, 1, 1, 0.55), { then: m });
  }
}

// A smooth round limb along -y from 0 to -len. r0 at the top, r1 at the bottom, with a bulge.
function limbGeo(len, r0, r1, bulge = 1.08) {
  const pts = [], n = 8;
  pts.push(new THREE.Vector2(0, -len - r1 * 0.7));
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -len + t * len;
    const r = THREE.MathUtils.lerp(r1, r0, t) * (1 + (bulge - 1) * Math.sin(t * Math.PI));
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0, r0 * 0.7));
  return new THREE.LatheGeometry(pts, 9);
}

// ---------------------------------------------------------------- claws (your hands)
// Same layout as before so the game code still works: fist at the origin, arm toward +z,
// userData.tip near the knuckles, userData.glow for Thunder Fists.
// In VR you see these up close all the time (Colson: "the claws are just cones"), so each hand
// has a plated back, knuckles, a palm pad, jointed fingers and hooked talons, per monster:
//   Gronk: 3 thick hooked talons, dark scutes.  Zazzra: 3 long blades, a glowing gem.
//   Blizzorak: 4 stubby icy talons, frosty plates and ice spurs.
// It is still one mesh (one draw call): the finger poses are morph targets.
// userData.pose(dt, grip, fist): grip 0..1 curls the fingers round a car, fist 0..1 clenches for a punch.

// a hooked talon along -z, curling down (-y): tapered rings along an arc, flattened sideways
function talonGeo(len, r, bend, sides = 6, rings = 6) {
  const pos = [], idx = [], R = len / Math.max(bend, 1e-3);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, a = bend * t, rr = r * Math.pow(1 - t, 0.85) + (i === rings ? 0 : r * 0.04);
    const cy = -R * (1 - Math.cos(a)), cz = -R * Math.sin(a);
    const ny = Math.cos(a), nz = -Math.sin(a); // "up" across the talon, perpendicular to its direction
    for (let k = 0; k < sides; k++) {
      const th = (k / sides) * Math.PI * 2, x = Math.cos(th) * rr * 0.72, u = Math.sin(th) * rr;
      pos.push(x, cy + ny * u, cz + nz * u);
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
    const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides;
    idx.push(a, c, b, b, c, d);
  }
  const base = pos.length / 3; pos.push(0, 0, 0); // cap the root
  for (let k = 0; k < sides; k++) idx.push(base, k, (k + 1) % sides);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}

// Kaiju King (monster level 10): M.king makes the armour plates gold, and M.claw (the talons) is gold too
export const KING_GOLD = 0xffb300, KING_TALON = 0xffca28;
const HAND = {
  spikes:   { n: 3, spread: 0.042, seg: 0.03, fr: 0.019, tal: 0.072, tr: 0.019, bend: 1.05, plate: 'scute' },
  crystals: { n: 3, spread: 0.038, seg: 0.032, fr: 0.016, tal: 0.095, tr: 0.014, bend: 0.5, plate: 'gem' },
  icicles:  { n: 4, spread: 0.024, seg: 0.026, fr: 0.016, tal: 0.06, tr: 0.016, bend: 0.8, plate: 'frost' },
  rocks:    { n: 3, spread: 0.042, seg: 0.028, fr: 0.02, tal: 0.065, tr: 0.021, bend: 0.85, plate: 'scute' },
};
// finger curl (radians) per pose: [knuckle, middle joint] for open, grip and fist
const CURL = { open: [-0.12, 0.22], grip: [0.95, 0.85], fist: [1.55, 1.45] }; // open: fingers raised, talons ready to swipe
const _rx = (a) => new THREE.Matrix4().makeRotationX(a);

function buildHand(b, M, pose) {
  const P = palette(M), H = HAND[M.deco] || HAND.spikes, [c1, c2] = CURL[pose];
  const plate = M.king ? KING_GOLD : H.plate === 'frost' ? mix(M.spike, M.skin, 0.35) : mix(M.skin, 0x000000, 0.28);
  const talonPaint = (len) => (c) => mix(mix(M.claw, M.skin, 0.25), M.claw, clamp(-c.z / (len * 0.6), 0, 1)); // darker at the root
  const under = (c) => (c.y < -0.35 ? P.belly : P.skin);
  // the hand: a broad, flat-topped mitt with a palm pad underneath
  b.add(ball(2), 0, T(0, 0, -0.02, 0, 0, 0, 0.066, 0.044, 0.062), { paint: under });
  b.add(ball(1), P.belly, T(0, -0.03, -0.028, 0, 0, 0, 0.048, 0.02, 0.042));
  // armour on the back of the hand: two rows of overlapping plates (or a glowing gem)
  for (let row = 0; row < 2; row++) for (let i = -1; i <= 1; i++) {
    if (row === 1 && i) continue;
    b.add(new THREE.DodecahedronGeometry(1, 0), plate, T(i * 0.032, 0.038 - row * 0.002, -0.042 + row * 0.034, -0.25, i * 0.3, 0, 0.022, 0.01, 0.026));
  }
  if (H.plate === 'gem') b.add(new THREE.OctahedronGeometry(1, 0), M.glow || M.spike, T(0, 0.046, -0.005, 0, 0.8, 0, 0.016, 0.02, 0.022), { glow: true });
  // fingers: a knuckle, a thick first segment, then the hooked talon, all curling together
  const n = H.n;
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) - 0.5 : 0, x = f * H.spread * (n - 1), splay = -f * 0.22;
    const knuckle = T(x, 0.006, -0.066, 0, splay).multiply(_rx(-c1));
    b.add(ball(1), P.skin, new THREE.Matrix4().copy(knuckle).multiply(T(0, 0.002, 0, 0, 0, 0, H.fr * 1.25, H.fr * 1.1, H.fr * 1.2)));
    b.add(new THREE.DodecahedronGeometry(1, 0), plate, new THREE.Matrix4().copy(knuckle).multiply(T(0, H.fr * 0.95, -0.004, -0.2, 0, 0, H.fr * 0.9, H.fr * 0.4, H.fr * 1.0)));
    b.add(limbGeo(H.seg, H.fr, H.fr * 0.85, 1.05), 0, new THREE.Matrix4().copy(knuckle).multiply(T(0, 0, 0, -Math.PI / 2)), { paint: (c) => (c.z < -H.fr * 0.35 ? P.belly : P.skin) });
    const mid = new THREE.Matrix4().copy(knuckle).multiply(T(0, 0, -H.seg)).multiply(_rx(-c2));
    b.add(ball(1), P.skin, new THREE.Matrix4().copy(mid).multiply(T(0, 0, 0, 0, 0, 0, H.fr * 0.95)));
    b.add(talonGeo(H.tal, H.tr, H.bend), 0, new THREE.Matrix4().copy(mid).multiply(T(0, H.tr * 0.15, -H.fr * 0.4)), { paint: talonPaint(H.tal) });
    if (H.plate === 'frost') b.add(new THREE.ConeGeometry(0.006, 0.02, 4), 0xffffff, new THREE.Matrix4().copy(knuckle).multiply(T(0, H.fr * 1.3, 0.004, -0.5)));
  }
  // thumb on the inside, folding across the palm when you grip
  const tc = pose === 'open' ? 0 : pose === 'grip' ? 0.6 : 1;
  const thumb = T(-0.058, -0.012, -0.03, 0, 0.55 - tc * 0.6, 0.5 + tc * 0.5).multiply(_rx(-0.2 - tc * 0.5));
  b.add(ball(1), P.skin, new THREE.Matrix4().copy(thumb).multiply(T(0, 0, 0, 0, 0, 0, 0.02, 0.019, 0.024)));
  b.add(limbGeo(0.022, H.fr * 0.95, H.fr * 0.8, 1.05), P.skin, new THREE.Matrix4().copy(thumb).multiply(T(0, 0, 0, -Math.PI / 2)));
  b.add(talonGeo(H.tal * 0.75, H.tr * 0.9, H.bend), 0, new THREE.Matrix4().copy(thumb).multiply(T(0, 0, -0.022).multiply(_rx(-0.2 - tc * 0.4))), { paint: talonPaint(H.tal * 0.75) });
}

export function makeClaw(M, left, renderOrder = 60) {
  const P = palette(M);
  // the same hand three times (open, grip, fist): identical triangles, so grip and fist become morph targets
  const hands = ['open', 'grip', 'fist'].map((pose) => { const b = new Builder(); buildHand(b, M, pose); return b; });
  const b = hands[0];
  const handCount = b.p.length, glowCount = b.gp.length;
  // chunky forearm: belly-coloured underside, plates and deco on the outside (the watch sits on top)
  b.add(limbGeo(0.23, 0.046, 0.058, 1.12), 0, T(0, 0, 0.02, -Math.PI / 2), { paint: (c) => (c.z < -0.025 ? P.belly : P.skin) }); // narrow wrist, thick near the elbow
  const plate = M.king ? KING_GOLD : M.deco === 'icicles' ? mix(M.spike, M.skin, 0.35) : mix(M.skin, 0x000000, 0.28);
  for (let i = 0; i < 4; i++) b.add(new THREE.DodecahedronGeometry(1, 0), plate, T(0, 0.046 + i * 0.004, 0.06 + i * 0.045, -0.15, 0, 0, 0.026 + i * 0.002, 0.011, 0.03)); // armour down the top
  b.add(new THREE.TorusGeometry(0.052, 0.012, 5, 10), P.dark, T(0, 0, 0.03));
  for (let i = 0; i < 3; i++) deco(b, M, 0.04 - i * 0.004, T(0.052, 0.018, 0.08 + i * 0.06, 0, 0, -1.05));
  deco(b, M, 0.03, T(0, 0.05, 0.2, -0.6));
  const g = b.mesh(renderOrder);
  // morph targets: the hand part of each pose, the forearm unchanged
  const meshes = [...g.children];
  for (const mesh of meshes) {
    const glow = mesh.material === GLOW, base = mesh.geometry.attributes.position.array;
    const n = glow ? glowCount : handCount;
    if (!n) continue;
    mesh.geometry.morphAttributes.position = hands.slice(1).map((h) => {
      const a = Float32Array.from(base), src = glow ? h.gp : h.p;
      for (let i = 0; i < n; i++) a[i] = src[i];
      return new THREE.Float32BufferAttribute(a, 3);
    });
    mesh.updateMorphTargets();
  }
  let grip = 0, fist = 0;
  g.userData.pose = (dt, gTarget, fTarget) => {
    const k = Math.min(1, dt * 14);
    grip += (gTarget - grip) * k; fist += (fTarget - fist) * k;
    const fw = Math.min(fist, 1), gw = Math.min(grip, 1) * (1 - fw);
    for (const mesh of meshes) if (mesh.morphTargetInfluences) { mesh.morphTargetInfluences[0] = gw; mesh.morphTargetInfluences[1] = fw; }
  };
  const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.visible = false; g.add(glow); g.userData.glow = glow;
  const tip = new THREE.Object3D(); tip.position.set(0, -0.005, -0.055); g.add(tip); g.userData.tip = tip;
  if (left) g.scale.x = -1;
  return g;
}

// ---------------------------------------------------------------- body parts (rig units: a 1.6 m tall monster)
const L1 = 0.36, L2 = 0.35;            // thigh, shin: legs almost straight when standing
const HIP_Y = 0.8, PELVIS_Z = 0.16;    // pelvis height and how far behind your eyes it sits
const HIP_X = 0.145;
const FOOT_REST = [v3(-0.16, 0, 0.04), v3(0.16, 0, 0.04)]; // under the hips
const ANKLE = v3(0, 0.1, 0.03);

function buildTorso(M, { shoulders = false } = {}) {
  const P = palette(M), b = new Builder();
  const bellyPaint = (lim, bands) => (c) => {
    if (c.z < lim && Math.abs(c.x) < 0.72) return Math.floor((c.y + 1) * bands) % 2 ? P.belly : P.bellyDark;
    return c.y < -0.7 ? P.dark : P.skin;
  };
  b.add(ball(2), 0, T(0, 0.0, 0.05, 0, 0, 0, 0.27, 0.21, 0.19), { paint: (c) => (c.z < -0.45 && Math.abs(c.x) < 0.6 ? P.bellyDark : P.skin) }); // hips
  b.add(ball(2), 0, T(0, 0.25, 0.05, 0.05, 0, 0, 0.235, 0.32, 0.14), { paint: bellyPaint(-0.3, 4.5) });            // belly
  b.add(ball(2), 0, T(0, 0.45, 0.09, -0.15, 0, 0, 0.23, 0.16, 0.14), { paint: bellyPaint(-0.25, 2.5) });           // chest
  if (shoulders) {
    for (const s of [-1, 1]) {
      b.add(ball(1), P.skin, T(s * 0.25, 0.5, 0.08, 0, 0, 0, 0.1, 0.09, 0.1));
      deco(b, M, 0.07, T(s * 0.27, 0.57, 0.1, 0, 0, -s * 0.6));
    }
  }
  // dorsal row down the back
  for (let i = 0; i < 5; i++) deco(b, M, 0.13 - i * 0.01, T(0, 0.58 - i * 0.14, 0.2 + Math.sin(i * 0.7) * 0.04, 0.9, 0, 0));
  return b.mesh();
}
function buildThigh(M) {
  const P = palette(M), b = new Builder();
  b.add(limbGeo(L1, 0.125, 0.092, 1.1), P.skin, T());
  deco(b, M, 0.065, T(0, -0.15, 0.11, 1.4));
  return b.mesh();
}
function buildShin(M) {
  const P = palette(M), b = new Builder();
  b.add(limbGeo(L2, 0.098, 0.082, 1.04), 0, T(), { paint: (c) => (c.z < -0.05 ? P.skin : P.dark) });
  b.add(ball(1), P.skin, T(0, 0, -0.012, 0, 0, 0, 0.1, 0.1, 0.1));          // knee
  deco(b, M, 0.07, T(0, 0.02, -0.08, -1.0));                               // knee spike points forward
  return b.mesh();
}
function buildFoot(M) {
  const P = palette(M), b = new Builder();
  const sole = (c) => (c.y < -0.55 ? P.sole : P.skin);
  b.add(ball(2), 0, T(0, 0.06, -0.03, 0, 0, 0, 0.115, 0.07, 0.16), { paint: sole });   // the foot
  b.add(ball(1), 0, T(0, 0.1, 0.03, 0, 0, 0, 0.095, 0.075, 0.095), { paint: sole });   // ankle
  const toes = clamp(M.claws, 3, 4);
  for (let i = 0; i < toes; i++) {
    const f = (i - (toes - 1) / 2) / ((toes - 1) / 2);
    const x = f * 0.075, z = -0.15 - (1 - Math.abs(f)) * 0.03, ry = -f * 0.25;
    b.add(ball(1), 0, T(x, 0.045, z, 0, ry, 0, 0.042, 0.038, 0.055), { paint: sole });
    b.add(new THREE.ConeGeometry(0.022, 0.075, 6), P.claw, T(x * 1.08, 0.04, z - 0.07, -Math.PI / 2 - 0.35, 0, 0), { then: T(0, 0, 0, 0, ry * 0.5) });
  }
  if (M.deco === 'rocks' || M.deco === 'crystals') deco(b, M, 0.05, T(0.06, 0.11, 0.02, 0, 0, -0.7));
  return b.mesh();
}
function buildTailSeg(M, i, n) {
  const P = palette(M), b = new Builder();
  const r = tailR(i), len = r * 1.55;
  b.add(ball(1), 0, T(0, 0, len * 0.5, 0, 0, 0, r, r * 0.88, len * 0.62), { paint: (c) => (c.y < -0.45 ? P.bellyDark : P.skin) });
  deco(b, M, r * 0.95, T(0, r * 0.72, len * 0.45, 0.55));
  if (i === n - 1) {
    if (M.glow) b.add(ball(1), M.glow, T(0, 0, len * 1.02, 0, 0, 0, r * 0.75), { glow: true });
    else deco(b, M, r * 1.4, T(0, 0, len, Math.PI / 2));
  }
  return b.mesh();
}
const TAIL_N = 8;
const tailR = (i) => 0.135 - i * 0.0125; // a longer tail, so it shows in your shadow

function buildHead(M) {
  const P = palette(M), b = new Builder(), jaw = new Builder();
  const under = (c) => (c.y < -0.35 ? P.belly : P.skin);
  b.add(ball(2), 0, T(0, 0.04, 0, 0, 0, 0, 0.1, 0.15, 0.12), { paint: under });               // neck
  b.add(ball(2), 0, T(0, 0.17, -0.03, 0, 0, 0, 0.17, 0.15, 0.17), { paint: under });         // skull
  b.add(ball(2), 0, T(0, 0.15, -0.17, -0.1, 0, 0, 0.13, 0.09, 0.13), { paint: under });      // snout
  for (const s of [-1, 1]) {
    b.add(ball(1), 0xffffff, T(s * 0.085, 0.23, -0.12, 0, 0, 0, 0.048), { glow: true });     // eyes
    b.add(ball(1), 0x101010, T(s * 0.088, 0.235, -0.162, 0, 0, 0, 0.024), { glow: true });   // pupils
    b.add(ball(1), 0xffffff, T(s * 0.08, 0.247, -0.178, 0, 0, 0, 0.008), { glow: true });    // shine
    b.add(new THREE.BoxGeometry(0.09, 0.022, 0.04), P.dark, T(s * 0.08, 0.282, -0.125, 0.2, 0, s * 0.3)); // brows
    b.add(ball(0), P.sole, T(s * 0.035, 0.2, -0.29, 0, 0, 0, 0.012));                        // nostrils
    b.add(new THREE.ConeGeometry(0.012, 0.03, 4), 0xffffff, T(s * 0.06, 0.09, -0.24, Math.PI)); // fangs
  }
  for (let i = 0; i < 3; i++) deco(b, M, 0.09 - i * 0.015, T(0, 0.3 - i * 0.025, -0.02 + i * 0.09, 0.4 + i * 0.25));
  // jaw (opens on a roar)
  jaw.add(ball(2), 0, T(0, -0.02, -0.1, 0, 0, 0, 0.11, 0.045, 0.14), { paint: (c) => (c.y > 0.2 ? 0xc62828 : P.belly) });
  for (const s of [-1, 1]) jaw.add(new THREE.ConeGeometry(0.011, 0.026, 4), 0xffffff, T(s * 0.055, 0.018, -0.19));
  const head = b.mesh(), j = jaw.mesh();
  j.position.set(0, 0.11, -0.02); head.add(j); head.userData.jaw = j;
  return head;
}
function buildUpperArm(M) {
  const b = new Builder();
  b.add(limbGeo(1, 0.09, 0.07, 1.05), palette(M).skin, T()); // unit length, scaled at runtime
  return b.mesh();
}

// two-bone IK: from root a to target c, with bone lengths l1/l2 and a pole direction for the middle joint
function solveIK(a, c, l1, l2, pole, outMid, outEnd) {
  const d = _v.subVectors(c, a); let dist = d.length();
  dist = clamp(dist, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pd = _v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  outMid.copy(a).addScaledVector(d, x).addScaledVector(pd, h);
  outEnd.copy(a).addScaledVector(d, dist);
}
function aim(obj, from, to) { // point a part's -y axis from `from` to `to`
  obj.position.copy(from);
  obj.quaternion.setFromUnitVectors(DOWN, _v3.subVectors(to, from).normalize());
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (p) => p * p * (3 - 2 * p);

// ---------------------------------------------------------------- the rig
export class MonsterRig {
  // parent: the scene. head/arms: also build a head and arms (the full monster, not used in play right now).
  constructor(parent, { head = false, arms = false, renderOrder = 60 } = {}) {
    this.root = new THREE.Group(); parent.add(this.root);
    this.opts = { head, arms, renderOrder };
    this.onStep = null; // (worldPos, footIndex, strength)
    this.vel = v3(); this.lastRoot = null; this.yaw = 0; this.yawVel = 0;
    this.dip = 0; this.dipV = 0; this.shift = 0; this.idle = 0; this.t = 0; this.roarT = 0;
    this.feet = [0, 1].map(() => ({ pos: v3(), yaw: 0, stepping: false, t: 0, dur: 0.3, from: v3(), fromYaw: 0, lift: 0.08, init: false }));
    this.k = 1; this.walk = 0;
  }
  build(M) {
    const ro = this.opts.renderOrder;
    if (this.parts) { this.root.remove(this.parts); this.parts.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
    const g = this.parts = new THREE.Group(); this.root.add(g);
    this.torso = buildTorso(M, { shoulders: this.opts.arms }); g.add(this.torso);
    this.thighs = [buildThigh(M), buildThigh(M)]; this.shins = [buildShin(M), buildShin(M)];
    this.footMeshes = [buildFoot(M), buildFoot(M)];
    g.add(...this.thighs, ...this.shins, ...this.footMeshes);
    this.tail = new THREE.Group(); this.torso.add(this.tail); this.tail.position.set(0, 0.02, 0.22);
    this.tailSegs = []; let parent = this.tail;
    for (let i = 0; i < TAIL_N; i++) {
      const s = buildTailSeg(M, i, TAIL_N); s.position.z = i ? tailR(i - 1) * 1.55 * 0.92 : 0;
      parent.add(s); this.tailSegs.push(s); parent = s;
    }
    this.head = null; this.arms = null;
    if (this.opts.head) { this.head = buildHead(M); g.add(this.head); }
    if (this.opts.arms) {
      this.arms = [0, 1].map((i) => { const up = buildUpperArm(M), claw = makeClaw(M, i === 0, ro); claw.userData.glow.removeFromParent(); g.add(up, claw); return { up, claw }; });
    }
    g.traverse((o) => { if (o.isMesh) o.renderOrder = ro; });
  }
  roar() { this.roarT = 1.3; }
  snapFeet() { for (const f of this.feet) f.init = false; }
  // inp: { head: world eye position, yaw: facing (radians, world), ground, unit (dolly scale),
  //        stand: standing eye height and eye: current eye height (both in dolly units),
  //        beat: -1 or a foot index to step now (arm-swing walking),
  //        headQuat (head rig only), hands: [{ pos, quat }, ...] in the rig's own left/right order (arms rig only) }
  update(dt, inp) {
    if (!this.parts) return;
    dt = Math.min(dt, 0.05); this.t += dt;
    const k = this.k = inp.unit * inp.stand / 1.6; // world metres per rig unit
    const root = this.root;
    // follow the eyes on a short leash: leaning or looking down moves your head, not your feet.
    // The body turns after the head, like a real turn.
    const prev = this.lastRoot;
    if (!prev) root.position.set(inp.head.x, inp.ground, inp.head.z);
    else {
      const dx = inp.head.x - root.position.x, dz = inp.head.z - root.position.z, d = Math.hypot(dx, dz), R = 0.14 * k;
      if (d > 30 * k) root.position.set(inp.head.x, inp.ground, inp.head.z);
      else if (d > R) { root.position.x += dx * (1 - R / d); root.position.z += dz * (1 - R / d); }
      root.position.y = inp.ground;
    }
    if (prev) {
      _v.subVectors(root.position, prev).divideScalar(Math.max(dt, 1e-3));
      if (_v.length() > 30 * k) { _v.set(0, 0, 0); this.snapFeet(); }
      this.vel.lerp(_v, Math.min(1, dt * 7));
    } else this.lastRoot = v3();
    this.lastRoot.copy(root.position);
    const speed = this.vel.length() / k; // rig units per second
    this.walk += ((speed > 0.25 ? Math.min(1, speed / 1.2) : 0) - this.walk) * Math.min(1, dt * 5);
    const dy = wrap(inp.yaw - this.yaw);
    const follow = speed > 0.3 ? 6 : Math.abs(dy) > 0.6 ? 4 : Math.abs(dy) > 0.15 ? 1.2 : 0;
    const yawStep = dy * Math.min(1, dt * follow);
    this.yaw += yawStep; this.yawVel += (yawStep / Math.max(dt, 1e-3) - this.yawVel) * Math.min(1, dt * 6);
    root.rotation.set(0, this.yaw, 0);
    root.scale.setScalar(k);
    root.updateMatrixWorld(true);

    // ---- feet: planted feet stay put in the world; a foot steps when it falls behind
    const dur = clamp(0.42 - speed * 0.13, 0.2, 0.42);
    this.idle = speed < 0.15 && Math.abs(this.yawVel) < 0.3 ? this.idle + dt : 0;
    const targets = this.feet.map((f, i) => {
      const t = root.localToWorld(_v.copy(FOOT_REST[i])).clone();
      t.addScaledVector(this.vel, dur * 0.6); t.y = inp.ground;
      return t;
    });
    this.feet.forEach((f, i) => {
      if (!f.init) { f.pos.copy(targets[i]); f.yaw = this.yaw; f.init = true; f.stepping = false; }
    });
    const other = (i) => this.feet[1 - i];
    let order = [0, 1].sort((a, b) => targets[b].distanceTo(this.feet[b].pos) - targets[a].distanceTo(this.feet[a].pos));
    if (inp.beat >= 0) order = [inp.beat, 1 - inp.beat];
    for (const i of order) {
      const f = this.feet[i], o = other(i);
      if (f.stepping) continue;
      const err = targets[i].distanceTo(f.pos) / k + Math.abs(wrap(this.yaw - f.yaw)) * 0.15;
      const busy = o.stepping && o.t / o.dur < 0.6;
      const thr = inp.beat === i ? 0.04 : speed > 0.2 || Math.abs(this.yawVel) > 0.5 ? 0.13 : this.idle > 1.0 ? 0.12 : 0.24;
      if (err > 2.5) { f.pos.copy(targets[i]); f.yaw = this.yaw; continue; }
      if (busy || err < thr) continue;
      f.stepping = true; f.t = 0; f.dur = dur; f.from.copy(f.pos); f.fromYaw = f.yaw;
      f.lift = (0.06 + Math.min(0.1, err * 0.22)) * k;
      break; // one new step per frame
    }
    const pitch = [0, 0];
    this.feet.forEach((f, i) => {
      if (!f.stepping) return;
      f.t += dt;
      const p = Math.min(1, f.t / f.dur), e = ease(p);
      f.pos.lerpVectors(f.from, targets[i], e);
      f.pos.y = inp.ground + Math.sin(p * Math.PI) * f.lift;
      f.yaw = f.fromYaw + wrap(this.yaw - f.fromYaw) * e;
      pitch[i] = Math.sin(p * Math.PI) * 0.45 - Math.max(0, p - 0.75) * 0.6;
      if (p >= 1) {
        f.stepping = false; f.pos.y = inp.ground;
        const strength = clamp(0.35 + speed * 0.4, 0.35, 1);
        this.dipV -= 0.55 * strength;
        if (this.onStep) this.onStep(f.pos.clone(), i, strength);
      }
    });

    // ---- pelvis: drop when crouching, dip on each landing, sway over the standing foot
    this.dipV += (-this.dip * 140 - this.dipV * 16) * dt; this.dip += this.dipV * dt;
    // only a real crouch bends the knees; looking down or leaning doesn't
    const crouch = clamp(((inp.stand - inp.eye) / inp.stand - 0.14) * 1.6, 0, 0.4);
    const lift = this.feet.reduce((a, f) => a + (f.stepping ? Math.sin(Math.min(1, f.t / f.dur) * Math.PI) : 0), 0);
    let pelvisY = HIP_Y - crouch + this.dip + lift * 0.012 * this.walk + Math.sin(this.t * 1.7) * 0.004;
    const local = this.feet.map((f) => root.worldToLocal(_v.copy(f.pos)).clone());
    // a long stride lowers the hips a little so the leg still reaches the foot
    const reach = (L1 + L2) * 0.985;
    local.forEach((p, i) => {
      const hd = Math.hypot(p.x - (i ? HIP_X : -HIP_X), p.z + ANKLE.z - PELVIS_Z - 0.05);
      if (hd < reach) pelvisY = Math.min(pelvisY, p.y + ANKLE.y + 0.02 + Math.sqrt(reach * reach - hd * hd));
    });
    const planted = this.feet.map((f) => !f.stepping);
    const shiftTarget = planted[0] && !planted[1] ? local[0].x : planted[1] && !planted[0] ? local[1].x : (local[0].x + local[1].x) / 2;
    this.shift += (shiftTarget * 0.28 - this.shift) * Math.min(1, dt * 7);
    const torso = this.torso;
    torso.position.set(this.shift, pelvisY, PELVIS_Z);
    const breathe = Math.sin(this.t * 1.6);
    torso.rotation.set(0.02 - this.walk * 0.08 - crouch * 0.3, -this.yawVel * 0.04, -this.shift * 1.6);
    torso.scale.set(1 + breathe * 0.012, 1 + breathe * 0.018, 1 + breathe * 0.02);
    torso.updateMatrix();

    // ---- legs
    const knee = v3(), ankle = v3(), hip = v3();
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      hip.set(side * HIP_X, -0.02, 0.05).applyMatrix4(torso.matrix);
      const fm = this.footMeshes[i];
      fm.position.copy(local[i]);
      fm.rotation.set(pitch[i], wrap(this.feet[i].yaw - this.yaw), 0, 'YXZ');
      fm.updateMatrix();
      const target = _v3.copy(ANKLE).applyMatrix4(fm.matrix);
      solveIK(hip, target.clone(), L1, L2, _v2.set(side * 0.3, 0.1, -1), knee, ankle);
      aim(this.thighs[i], hip, knee);
      aim(this.shins[i], knee, ankle);
    }

    // ---- tail: swishes, lags behind turns, bounces on steps
    const swish = Math.sin(this.t * 1.3) * 0.2; // a wider swish shows in your shadow
    this.tail.rotation.set(0.55 - this.dip * 2, -this.shift * 2.5 + swish * 0.5, 0);
    this.tailSegs.forEach((s, i) => {
      s.rotation.x = 0.06 + i * 0.02 + this.dip * 1.5 * (i / TAIL_N);
      s.rotation.y = Math.sin(this.t * (1.8 + this.walk * 2) - i * 0.7) * (0.06 + this.walk * 0.06) + clamp(this.yawVel * 0.06, -0.15, 0.15);
    });

    // ---- head and arms (full-monster rig)
    if (this.head) {
      const h = this.head;
      h.position.set(0, 0, 0).applyMatrix4(_m.makeTranslation(0, 0.56, 0.0).premultiply(torso.matrix));
      h.position.z -= 0.02;
      if (inp.headQuat) h.quaternion.copy(_q.setFromEuler(_e.set(0, this.yaw, 0)).invert().multiply(inp.headQuat));
      this.roarT = Math.max(0, this.roarT - dt);
      h.userData.jaw.rotation.x = Math.sin(Math.min(1, this.roarT / 1.3) * Math.PI) * 0.6;
    }
    if (this.arms && inp.hands) {
      for (let i = 0; i < 2; i++) {
        const a = this.arms[i], side = i ? 1 : -1, hd = inp.hands[i];
        const sh = v3(side * 0.25, 0.5, 0.08).applyMatrix4(torso.matrix);
        const claw = a.claw;
        if (hd) {
          root.worldToLocal(claw.position.copy(hd.pos));
          _q.setFromEuler(_e.set(0, this.yaw, 0)).invert();
          claw.quaternion.copy(_q).multiply(hd.quat);
        } else {
          claw.position.set(side * 0.3, pelvisY + 0.1, -0.25);
          claw.quaternion.setFromEuler(_e.set(0.3, 0, 0));
        }
        const cs = inp.unit / k;
        claw.scale.set((i === 0 ? -1 : 1) * cs, cs, cs);
        claw.updateMatrix();
        const elbow = v3(0, 0, 0.26).applyMatrix4(claw.matrix);
        aim(a.up, sh, elbow);
        a.up.scale.set(1, Math.max(0.05, sh.distanceTo(elbow)), 1);
      }
    }
  }
}

// ---------------------------------------------------------------- arm-swing walking
// Pump both controllers up and down like running and the monster walks where you look.
// Arms swinging in opposite directions count; a punch or a wave with one hand does not.
// Every time the left hand turns around at the top or bottom of a swing, a foot steps.
export class ArmSwing {
  constructor() { this.prev = [null, null]; this.vy = [0, 0]; this.speed = 0; this.beat = -1; this.sign = 0; this.rate = 0; }
  // ys: hand heights relative to the eyes [left, right] (dolly units), or null when not tracked
  update(dt, ys) {
    this.beat = -1;
    dt = Math.max(dt, 1e-3);
    let target = 0;
    if (ys[0] !== null && ys[1] !== null && this.prev[0] !== null && this.prev[1] !== null) {
      for (let i = 0; i < 2; i++) this.vy[i] += ((ys[i] - this.prev[i]) / dt - this.vy[i]) * Math.min(1, dt * 18);
      const [a, b] = this.vy, mag = (Math.abs(a) + Math.abs(b)) / 2;
      const opposite = a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > 0.25;
      if (opposite && mag > 0.45) target = clamp((mag - 0.45) / 1.1, 0.25, 1);
      const sg = Math.abs(a) > 0.2 ? Math.sign(a) : 0;
      if (sg && sg !== this.sign) { if (this.sign && this.speed > 0.1) this.beat = sg < 0 ? 0 : 1; this.sign = sg; }
    }
    this.prev = ys.slice();
    // speed up fast, slow down gently between swings so the walk doesn't stutter
    this.speed += (target - this.speed) * Math.min(1, dt * (target > this.speed ? 5 : 2.2));
    if (this.speed < 0.02) this.speed = 0;
    return this.speed;
  }
}
