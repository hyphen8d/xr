// KAIJU STOMP: the monster's own body. Model and animation for the four kaiju.
//  - makeClaw(M, left): the claws you see on your hands (VR controllers or the desktop rig)
//  - MonsterRig: the body you see when you look down (belly, chunky legs, big feet, tail),
//    with planted feet that step, weight shift, a hip dip on every stomp and idle breathing.
//    With { head, arms } it is the full monster, used by the magic mirror.
//  - MagicMirror: a portal at level start that shows your whole monster copying you.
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

// Per-monster spikes: Gronk spikes, Zazzra glowing crystals, Blizzorak icicles, Lavazor lava rocks.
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
export function makeClaw(M, left, renderOrder = 60) {
  const P = palette(M), b = new Builder();
  const under = (lim) => (c) => (c.y < lim ? P.belly : P.skin);
  // fist and knuckles
  b.add(ball(1), 0, T(0, 0, -0.01, 0, 0, 0, 0.06, 0.05, 0.068), { paint: under(-0.45) });
  const n = M.claws;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (0.085 / Math.max(n - 1, 1));
    b.add(ball(1), P.skin, T(x, 0.004, -0.058, 0, 0, 0, 0.024, 0.022, 0.026));
    const len = M.clawLen, thick = M.deco === 'rocks' ? 0.021 : M.deco === 'crystals' ? 0.013 : 0.017;
    b.add(new THREE.ConeGeometry(thick, len * 0.6, 6), P.claw, T(x, -0.004, -0.075 - len * 0.22, -Math.PI / 2 - 0.15));
    b.add(new THREE.ConeGeometry(thick * 0.62, len * 0.55, 6), P.claw, T(x, -0.02 - len * 0.12, -0.08 - len * 0.48, -Math.PI / 2 - 0.75));
  }
  b.add(ball(1), P.skin, T(-0.058, -0.006, -0.03, 0, 0, 0, 0.022, 0.02, 0.026));
  b.add(new THREE.ConeGeometry(0.014, 0.06, 6), P.claw, T(-0.07, -0.012, -0.06, -Math.PI / 2, 0, 0.6));
  // chunky forearm: belly-coloured underside, cuff of deco on the outside (the watch sits on top)
  b.add(limbGeo(0.25, 0.062, 0.05, 1.12), 0, T(0, 0, 0.02, -Math.PI / 2), { paint: (c) => (c.z < -0.025 ? P.belly : P.skin) });
  b.add(new THREE.TorusGeometry(0.058, 0.012, 5, 10), P.dark, T(0, 0, 0.035));
  for (let i = 0; i < 3; i++) deco(b, M, 0.042 - i * 0.004, T(0.05, 0.02, 0.07 + i * 0.065, 0, 0, -1.05));
  deco(b, M, 0.03, T(0, 0.05, 0.215, -0.6));
  const g = b.mesh(renderOrder);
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
const TAIL_N = 6;
const tailR = (i) => 0.13 - i * 0.017;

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
  // parent: the scene. head/arms: also build a head and arms (the mirror monster).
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
    if (this.parts) this.root.remove(this.parts);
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
    const swish = Math.sin(this.t * 1.3) * 0.12;
    this.tail.rotation.set(0.55 - this.dip * 2, -this.shift * 2.5 + swish * 0.5, 0);
    this.tailSegs.forEach((s, i) => {
      s.rotation.x = 0.08 + i * 0.035 + this.dip * 1.5 * (i / TAIL_N);
      s.rotation.y = Math.sin(this.t * (1.8 + this.walk * 2) - i * 0.7) * (0.06 + this.walk * 0.06) + clamp(this.yawVel * 0.06, -0.15, 0.15);
    });

    // ---- head and arms (mirror monster)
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

// ---------------------------------------------------------------- magic mirror
// A portal opens in front of you and your whole monster stands in it, copying every move
// like a mirror. It hides the city inside its oval, so the monster always stands out.
function portalTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, '#3f51b5'); gr.addColorStop(0.7, '#1a237e'); gr.addColorStop(1, '#0d0b33');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`;
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 1.8 + 0.4, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTexture(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 200;
  const g = c.getContext('2d');
  g.font = '900 120px "Lilita One", "Arial Black", Impact, system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 22; g.strokeStyle = '#1a1a2e'; g.strokeText(text, 512, 104);
  g.fillStyle = '#ffd600'; g.fillText(text, 512, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class MagicMirror {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: portalTexture(), depthFunc: THREE.AlwaysDepth }));
    disc.renderOrder = 50; disc.scale.set(0.9, 1.2, 1); disc.position.y = 1.15; this.group.add(disc); this.disc = disc;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffd600 }));
    ring.scale.set(0.9, 1.2, 1); ring.position.y = 1.15; ring.renderOrder = 51; this.group.add(ring); this.ring = ring;
    this.gems = [];
    for (let i = 0; i < 10; i++) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: [0xff4081, 0x40c4ff, 0x76ff03, 0xffffff][i % 4] }));
      gem.renderOrder = 51; this.group.add(gem); this.gems.push(gem);
    }
    this.labelMat = new THREE.SpriteMaterial({ map: labelTexture("THAT'S YOU!"), transparent: true, depthTest: false });
    const label = new THREE.Sprite(this.labelMat); label.scale.set(1.3, 0.254, 1); label.position.y = 2.5; label.renderOrder = 52;
    this.group.add(label);
    this.rig = new MonsterRig(scene, { head: true, arms: true, renderOrder: 55 });
    this.rig.root.visible = false;
    this.active = false; this.t = 0; this.open01 = 0;
    this.n = v3(); this.p0 = v3(); this.start = v3(); this.unit = 1;
    this._M = new THREE.Matrix4(); this._S = new THREE.Matrix4().makeScale(-1, 1, 1);
  }
  get busy() { return this.active || this.open01 > 0; }
  // eye: player eye (world), fwd: flat facing direction, unit: dolly scale
  open(M, eye, fwd, ground, unit, life = 11) {
    this.rig.build(M); this.rig.snapFeet(); this.rig.lastRoot = null;
    const d = 1.35 * unit;
    this.n.copy(fwd).setY(0).normalize().negate();          // mirror normal faces the player
    this.p0.set(eye.x, ground, eye.z).addScaledVector(this.n, -d);
    this.start.set(eye.x, ground, eye.z); this.unit = unit;
    // the portal stands behind the mirror monster
    this.group.position.copy(this.p0).addScaledVector(this.n, -(d + 0.8 * unit));
    this.group.lookAt(_v.copy(this.group.position).add(this.n));
    this.group.scale.setScalar(unit);
    const n = this.n;
    this._M.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0,
      -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0,
      -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 0, 0, 0, 0, 1);
    this.active = true; this.t = life; this.ground = ground;
  }
  close() { this.active = false; }
  roar() { if (this.active) this.rig.roar(); }
  reflect(p, out) { return out.copy(p).addScaledVector(this.n, -2 * _v3.subVectors(p, this.p0).dot(this.n)); }
  reflectQuat(q, out) { // image orientation for an x-symmetric part: M R Sx
    _m.makeRotationFromQuaternion(q); _m.premultiply(this._M).multiply(this._S);
    return out.setFromRotationMatrix(_m);
  }
  // player: { eye, quat, stand, eyeH, unit, hands: [{ pos, quat } | null for left, right] }
  update(dt, player) {
    if (!player) { this.active = false; this.open01 = 0; this.group.visible = false; this.rig.root.visible = false; return; }
    if (this.active) {
      this.t -= dt;
      const away = Math.hypot(player.eye.x - this.start.x, player.eye.z - this.start.z) > 2.2 * this.unit;
      if (this.t <= 0 || away) this.active = false;
    }
    this.open01 = clamp(this.open01 + (this.active ? dt * 2.5 : -dt * 3), 0, 1);
    const vis = this.open01 > 0;
    this.group.visible = vis; this.rig.root.visible = vis;
    if (!vis) return;
    const e = ease(this.open01);
    const pop = this.open01 < 1 && this.active ? 1 + Math.sin(this.open01 * Math.PI) * 0.12 : 1;
    this.disc.scale.set(0.9 * e * pop, 1.2 * e * pop, 1);
    this.ring.scale.copy(this.disc.scale);
    this.gems.forEach((g, i) => {
      const a = i / this.gems.length * Math.PI * 2 + performance.now() * 0.0006;
      g.position.set(Math.cos(a) * 0.9 * e, 1.15 + Math.sin(a) * 1.2 * e, 0.05); g.rotation.y += dt * 3;
    });
    this.labelMat.opacity = e;
    const eye = this.reflect(player.eye, v3());
    const q = this.reflectQuat(player.quat, new THREE.Quaternion());
    const f = v3(0, 0, -1).applyQuaternion(q);
    // the image's right hand copies your left hand, and the other way round
    const hands = [1, 0].map((j) => {
      const h = player.hands[j]; if (!h) return null;
      return { pos: this.reflect(h.pos, v3()), quat: this.reflectQuat(h.quat, new THREE.Quaternion()) };
    });
    this.rig.update(dt, {
      head: eye, yaw: Math.atan2(-f.x, -f.z), ground: this.ground, unit: player.unit * e,
      stand: player.stand, eye: player.eyeH, beat: -1, headQuat: q, hands,
    });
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
