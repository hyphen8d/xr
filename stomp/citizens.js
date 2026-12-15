// Kaiju Stomp tiny citizens ("Bean Peeps"): little people who run out of smashed buildings waving their arms,
// and fans who stand on the plazas and parks cheering for the monster. Kid-friendly: nobody ever gets hurt.
// They scatter from claws and feet, hop on hot feet (fire), get frozen in an ice cube and pop free (ice),
// get zapped purple frizzy hair (laser) and boing into the air (ground pound).
// Cartoon bounce-off: a claw swat, a close ground pound, a thrown car or a fireball sends them up with a
// "WHEE!", a tiny parachute pops open and they float down, land, shake it off and run (or cheer "AGAIN!").
// A claw on a frozen one pops it right out of the ice. They sidestep a claw coming down. Never any points.
//
// Cheap on Quest: every citizen is one merged ~190-triangle figure in ONE InstancedMesh (one draw call).
// Arm / leg / hop animation runs in the vertex shader from per-instance attributes, so the CPU only moves
// them around. Capped at MAX live, drawn only up to the last live slot. Ice cubes are a second tiny mesh
// that is hidden while nobody is frozen.
import * as THREE from 'three';

const MAX = 120;          // live citizens at once (fans + runners)
const FANS = 44;          // fans placed at the start of a city
const S = 1.6;            // figure scale: ~6.5 cm tall, about half a floor (readable from monster height)
const RUN = 0.3;          // running speed, m/s (the city doesn't scale with the monster)

// pose codes, mirrored in the shader
const P = { run: 0, flail: 1, cheer: 2, wave: 3, hop: 4, shiver: 5, frozen: 6, sign: 7, boing: 8, chute: 9 };
// citizen states
const FAN = 0, FLEE = 1, ICE = 2, LIFT = 3;
const CHUTES = 24;        // parachutes in the air at once (more than that just boing)
const G = 3.2;            // cartoon gravity for a WHEE launch, m/s^2 (floaty)
const DESCENT = 0.11;     // parachute sink speed, m/s
const CHUTE_COLS = [0xff5252, 0xffd740, 0x40c4ff, 0x69f0ae, 0xff80ab, 0xffffff, 0xff9100];

const SHIRTS = [0xff5252, 0x40c4ff, 0xffd740, 0x69f0ae, 0xe040fb, 0xff9100, 0xffffff, 0x536dfe, 0xff80ab];
const SKINS = [0xffdbac, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524];
const PANTS = [0x37474f, 0x1e3a5f, 0x5d4037, 0x263238, 0x455a64];
const HAIR = [0x3e2723, 0x212121, 0xffca28, 0xbf360c, 0x795548, 0xea80fc]; // last = zapped purple
const PURPLE = HAIR.length - 1;
const SIGNS = [0xffd600, 0xffffff, 0x69f0ae];
const YELPS = ['EEK!', 'RUN!', 'YIKES!', 'EEP!', 'HELP!', 'WAAH!'];
const CHEERS = ['YAAAY!', 'WOOHOO!', 'GO GO GO!', 'HOORAY!'];
const WHEES = ['WHEE!', 'WHEEEE!', 'YIPPEE!', 'WOO-HOO!', 'BOING!'];
const LANDS = ['AGAIN!', 'TA-DA!', 'NAILED IT!', 'DO IT AGAIN!', 'WHEW!'];

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pickI = (n) => (Math.random() * n) | 0;
const _m2 = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- the figure: one merged geometry, a 'part' id per vertex
// parts: 0 body, 1 head, 2 hair, 3 arm L, 4 arm R, 5 leg L, 6 leg R, 7 eyes, 8 sign board, 9 sign stick
const SH_Y = 0.027, SH_X = 0.0095, HIP_Y = 0.012, HIP_X = 0.0038;
function figureGeometry() {
  const pieces = [
    [new THREE.CapsuleGeometry(0.0075, 0.010, 1, 6).translate(0, 0.022, 0), 0],
    [new THREE.SphereGeometry(0.0095, 7, 5).translate(0, 0.0395, 0), 1],
    [new THREE.SphereGeometry(0.0099, 7, 2, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 0.0405, -0.0006), 2],
    [new THREE.BoxGeometry(0.0045, 0.012, 0.0045).translate(-SH_X, SH_Y - 0.006, 0), 3],
    [new THREE.BoxGeometry(0.0045, 0.012, 0.0045).translate(SH_X, SH_Y - 0.006, 0), 4],
    [new THREE.BoxGeometry(0.005, 0.011, 0.005).translate(-HIP_X, HIP_Y - 0.0055, 0), 5],
    [new THREE.BoxGeometry(0.005, 0.011, 0.005).translate(HIP_X, HIP_Y - 0.0055, 0), 6],
    [new THREE.OctahedronGeometry(0.0019).translate(-0.0035, 0.041, 0.0085), 7],
    [new THREE.OctahedronGeometry(0.0019).translate(0.0035, 0.041, 0.0085), 7],
    [new THREE.BoxGeometry(0.03, 0.018, 0.002).translate(0, 0.068, 0.012), 8],
    [new THREE.BoxGeometry(0.002, 0.026, 0.002).translate(0, 0.05, 0.010), 9],
  ];
  const parts = pieces.map(([g]) => (g.index ? g.toNonIndexed() : g));
  const total = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), part = new Float32Array(total), col = new Float32Array(total * 3).fill(1);
  let o = 0;
  parts.forEach((g, i) => {
    const a = g.attributes.position.array; pos.set(a, o * 3);
    part.fill(pieces[i][1], o, o + g.attributes.position.count); o += g.attributes.position.count;
  });
  for (let i = 0; i < pos.length; i++) pos[i] *= S;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); // flat shading works it out
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('part', new THREE.BufferAttribute(part, 1));
  return geo;
}

// a tiny parachute: striped canopy above the head and four strings down to the raised hands
function chuteGeometry() {
  const R = 0.024 * S, top = 0.078 * S;
  const pieces = [new THREE.SphereGeometry(R, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.75, 1).translate(0, top - R * 0.75 * Math.cos(Math.PI * 0.42), 0)];
  const rim = R * Math.sin(Math.PI * 0.42), hand = new THREE.Vector3();
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const a = new THREE.Vector3(sx * rim * 0.7, top, sz * rim * 0.7), b = hand.set(sx * 0.0115 * S, 0.043 * S, 0);
    const d = new THREE.Vector3().subVectors(a, b), L = d.length();
    const g = new THREE.CylinderGeometry(0.0005 * S, 0.0005 * S, L, 3);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    pieces.push(g);
  }
  const parts = pieces.map(g => (g.index ? g.toNonIndexed() : g));
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  parts.forEach((g, k) => {
    const a = g.attributes.position.array, n = g.attributes.position.count; pos.set(a, o * 3);
    for (let v = 0; v < n; v++) {
      col.fill(k === 0 ? 1 : 0.3, (o + v) * 3, (o + v) * 3 + 3); // canopy takes the instance colour, strings stay dark
    }
    o += n;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); // flat shading works it out
  return geo;
}

const glslColors = (name, list) => `uniform vec3 ${name}[${list.length}];`;
function citizenMaterial(uTime) {
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  const toV = (list) => list.map(c => new THREE.Color(c));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.cTime = uTime;
    sh.uniforms.cShirt = { value: toV(SHIRTS) }; sh.uniforms.cSkin = { value: toV(SKINS) };
    sh.uniforms.cPants = { value: toV(PANTS) }; sh.uniforms.cHair = { value: toV(HAIR) }; sh.uniforms.cSign = { value: toV(SIGNS) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float part;
attribute vec4 aAnim; // pose, phase, rate, flags (1 = sign, 2 = frizz)
attribute vec4 aPal;  // shirt, skin, pants, hair (palette indices)
uniform float cTime;
${glslColors('cShirt', SHIRTS)} ${glslColors('cSkin', SKINS)} ${glslColors('cPants', PANTS)} ${glslColors('cHair', HAIR)} ${glslColors('cSign', SIGNS)}
vec3 rotX(vec3 p, vec3 piv, float a) { p -= piv; float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z) + piv; }
vec3 rotZ(vec3 p, vec3 piv, float a) { p -= piv; float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) + piv; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float pose = aAnim.x, ph = cTime * aAnim.z + aAnim.y, w = sin(ph);
  float flags = aAnim.w, hasSign = mod(flags, 2.0), frizz = step(1.5, flags);
  float la = 0.0, ra = 0.0, lz = 0.0, rz = 0.0, ll = 0.0, rl = 0.0, lift = 0.0, lean = 0.0, wob = 0.0;
  if (pose < 0.5) { la = w * 1.1; ra = -w * 1.1; ll = -w * 0.9; rl = w * 0.9; lift = abs(w) * 0.004; lean = 0.2; }            // run
  else if (pose < 1.5) { lz = -2.5 - w * 0.5; rz = 2.5 - w * 0.5; ll = -w * 0.9; rl = w * 0.9; lift = abs(w) * 0.004; lean = 0.22; } // flail
  else if (pose < 2.5) { lz = -2.6 + w * 0.25; rz = 2.6 - w * 0.25; lift = max(0.0, w) * 0.006; }                               // cheer
  else if (pose < 3.5) { rz = 2.4 + w * 0.45; }                                                                                   // wave
  else if (pose < 4.5) { lz = -2.2; rz = 2.2; ll = 0.5 * w; rl = -0.5 * w; lift = abs(w) * 0.016; }                               // hop (hot feet)
  else if (pose < 5.5) { la = -0.6; ra = -0.6; lz = 0.7; rz = -0.7; wob = sin(cTime * 60.0 + aAnim.y) * 0.08; }                 // shiver
  else if (pose < 6.5) { lz = -2.4; rz = 2.4; ll = -0.5; rl = 0.5; }                                                              // frozen
  else if (pose < 7.5) { la = -1.4; ra = -1.4; lz = -0.2; rz = 0.2; lift = max(0.0, w) * 0.004; }                                 // sign
  else if (pose < 8.5) { lz = -2.7; rz = 2.7; ll = 0.6; rl = -0.6; lift = abs(sin(ph * 0.5)) * 0.05; }                           // boing
  else { lz = -2.75; rz = 2.75; la = -0.15; ra = -0.15; ll = w * 0.45; rl = -w * 0.45; }                                          // chute: hold the strings, legs kick
  vec3 shL = vec3(-${SH_X * S}, ${SH_Y * S}, 0.0), shR = vec3(${SH_X * S}, ${SH_Y * S}, 0.0);
  vec3 hpL = vec3(-${HIP_X * S}, ${HIP_Y * S}, 0.0), hpR = vec3(${HIP_X * S}, ${HIP_Y * S}, 0.0);
  if (part > 2.5 && part < 3.5) transformed = rotZ(rotX(transformed, shL, la), shL, lz);
  else if (part > 3.5 && part < 4.5) transformed = rotZ(rotX(transformed, shR, ra), shR, rz);
  else if (part > 4.5 && part < 5.5) transformed = rotX(transformed, hpL, ll);
  else if (part > 5.5 && part < 6.5) transformed = rotX(transformed, hpR, rl);
  else if (part > 1.5 && part < 2.5) transformed = (transformed - vec3(0.0, ${0.04 * S}, 0.0)) * (1.0 + frizz * vec3(0.35, 0.8, 0.35)) + vec3(0.0, ${0.04 * S}, 0.0);
  else if (part > 6.5 && part < 7.5 && (pose == 1.0 || pose == 6.0 || pose == 8.0)) transformed = (transformed - vec3(sign(transformed.x) * 0.0035 * ${S}, 0.041 * ${S}, 0.0085 * ${S})) * 1.4 + vec3(sign(transformed.x) * 0.0035 * ${S}, 0.041 * ${S}, 0.0085 * ${S}); // surprised eyes
  if (part > 7.5) transformed *= hasSign;
  transformed = rotX(transformed, vec3(0.0), lean);
  transformed.x += wob * 0.004;
  transformed.y += lift * ${S};
}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
{
  vec3 cc = cShirt[int(aPal.x)];
  if (part > 0.5 && part < 1.5) cc = cSkin[int(aPal.y)];
  else if (part > 1.5 && part < 2.5) cc = cHair[int(aPal.w)];
  else if (part > 4.5 && part < 6.5) cc = cPants[int(aPal.z)];
  else if (part > 6.5 && part < 7.5) cc = vec3(0.05);
  else if (part > 7.5 && part < 8.5) cc = cSign[int(mod(aPal.x, ${SIGNS.length}.0))];
  else if (part > 8.5) cc = vec3(0.55, 0.43, 0.39);
  vColor.rgb = cc;
}`);
  };
  mat.customProgramCacheKey = () => 'kaiju-citizens-1';
  return mat;
}

// api: { popup(text, pos, size, color, life) (only shows if there is room), sound(name), isWater(x, z) }
export function createCitizens(parent, api = {}) {
  const uTime = { value: 0 };
  const geo = figureGeometry();
  const aAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aPal = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAnim', aAnim); geo.setAttribute('aPal', aPal);
  const mesh = new THREE.InstancedMesh(geo, citizenMaterial(uTime), MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
  mesh.count = 0; mesh.visible = false;
  parent.add(mesh);
  const iceMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03 * S, 0.05 * S, 0.026 * S).translate(0, 0.025 * S, 0),
    new THREE.MeshLambertMaterial({ color: 0xb3e5fc, transparent: true, opacity: 0.55, depthWrite: false }), 24);
  iceMesh.frustumCulled = false; iceMesh.count = 0; iceMesh.visible = false; iceMesh.renderOrder = 2;
  parent.add(iceMesh);
  const chuteMesh = new THREE.InstancedMesh(chuteGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), CHUTES);
  chuteMesh.frustumCulled = false; chuteMesh.count = 0; chuteMesh.visible = false;
  for (let k = 0; k < CHUTES; k++) chuteMesh.setColorAt(k, new THREE.Color(CHUTE_COLS[k % CHUTE_COLS.length]));
  parent.add(chuteMesh);

  // per-citizen state (structure of arrays keeps it cheap)
  const live = new Uint8Array(MAX), st = new Uint8Array(MAX), pose = new Float32Array(MAX), flags = new Float32Array(MAX);
  const x = new Float32Array(MAX), z = new Float32Array(MAX), y = new Float32Array(MAX), yaw = new Float32Array(MAX);
  const axis = new Uint8Array(MAX), dir = new Float32Array(MAX), off = new Float32Array(MAX), spd = new Float32Array(MAX);
  const t1 = new Float32Array(MAX), t2 = new Float32Array(MAX), life = new Float32Array(MAX), grow = new Float32Array(MAX), die = new Float32Array(MAX);
  const homeX = new Float32Array(MAX), homeZ = new Float32Array(MAX);
  const vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX), chute = new Float32Array(MAX), dodgeT = new Float32Array(MAX);
  let lifting = 0;
  let hi = -1, plan = null, cityHalf = 5, CELL = 0.8, yelpT = 0, popT = 0, cheerT = 0, excite = 0, animDirty = false;
  const M = new THREE.Vector3(); // monster position (feet) from the last update
  let mScale = 0.75;

  const line = (k) => -cityHalf + k * CELL;
  const nearestLine = (v) => line(Math.round((v + cityHalf) / CELL));
  function setPose(i, p, rate) {
    pose[i] = p; const k = i * 4;
    aAnim.array[k] = p; aAnim.array[k + 2] = rate ?? (p === P.run || p === P.flail ? rnd(14, 18) : p === P.hop ? rnd(11, 14) : p === P.boing ? 6.5 : rnd(5, 8));
    aAnim.array[k + 3] = flags[i]; animDirty = true;
  }
  function alloc() {
    for (let i = 0; i < MAX; i++) if (!live[i]) return i;
    // full: recycle the runner that has been running longest (never a fan in view)
    let best = -1, bl = 1e9;
    for (let i = 0; i < MAX; i++) if (st[i] === FLEE && life[i] < bl) { bl = life[i]; best = i; }
    return best;
  }
  function spawn(px, pz, state, p) {
    const i = alloc(); if (i < 0) return -1;
    live[i] = 1; st[i] = state; x[i] = px; z[i] = pz; y[i] = 0; flags[i] = 0;
    grow[i] = 0; die[i] = 0; chute[i] = 0; dodgeT[i] = 0; t1[i] = 0; t2[i] = 0; life[i] = 0; spd[i] = RUN * rnd(0.8, 1.25); off[i] = rnd(0.035, 0.06) * (Math.random() < 0.5 ? -1 : 1);
    const k = i * 4;
    aAnim.array[k + 1] = rnd(0, 6.28);
    aPal.array[k] = pickI(SHIRTS.length); aPal.array[k + 1] = pickI(SKINS.length); aPal.array[k + 2] = pickI(PANTS.length); aPal.array[k + 3] = pickI(HAIR.length - 1);
    aPal.needsUpdate = true;
    setPose(i, p);
    if (i > hi) hi = i;
    return i;
  }
  function kill(i) { live[i] = 0; mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); }

  // turn a citizen into a runner on the nearest street, heading away from danger (dx, dz)
  function startFleeing(i, dx, dz, panic = true) {
    st[i] = FLEE; life[i] = rnd(6, 10); t1[i] = 0;
    const ax = Math.abs(dx) > Math.abs(dz) ? 0 : 1;
    axis[i] = ax; dir[i] = Math.sign(ax === 0 ? dx : dz) || 1;
    setPose(i, panic || Math.random() < 0.5 ? P.flail : P.run);
  }

  // cartoon bounce-off: up they go with a WHEE!, a parachute pops open at the top and they float down.
  // Harmless and worth nothing: no points, no XP. If too many are already in the air, they just boing.
  function launch(i, fx, fz, power = 1) {
    if (st[i] === LIFT) return false;
    if (lifting >= CHUTES) { startFleeing(i, x[i] - fx, z[i] - fz); t2[i] = 0.9; setPose(i, P.boing); return false; }
    const dx = x[i] - fx, dz = z[i] - fz, d = Math.hypot(dx, dz) || 1, h = rnd(0.22, 0.36) * power;
    st[i] = LIFT; lifting++;
    vy[i] = Math.sqrt(2 * G * h); const out = rnd(0.12, 0.25);
    vx[i] = (dx / d) * out; vz[i] = (dz / d) * out;
    chute[i] = 0; t1[i] = 0; y[i] = Math.max(y[i], 0.001);
    setPose(i, P.flail);
    if (yelpT <= 0) { api.sound?.('whee'); yelpT = 0.35; }
    if (popT <= 0 && Math.random() < 0.6) { api.popup?.(WHEES[pickI(WHEES.length)], _p.set(x[i], 0.16, z[i]), 0.16, '#fff176', 1.0); popT = rnd(2, 3.5); }
    return true;
  }
  // a frozen one gets tapped: the ice cube pops and out they hop
  function popIce(i) { if (st[i] !== ICE) return; t1[i] = 0; if (popT <= 0) { api.popup?.('POP!', _p.set(x[i], 0.14, z[i]), 0.15, '#80deea', 0.8); popT = rnd(2, 3); } }
  // a thrown car, bus or fireball lands near them (main.js blastAt)
  function bonk(p, r) {
    if (hi < 0 || p.y > 0.4) return;
    const R = r + 0.08;
    for (let i = 0; i <= hi; i++) {
      if (!live[i] || st[i] === LIFT || Math.abs(x[i] - p.x) > R || Math.abs(z[i] - p.z) > R) continue;
      if (Math.hypot(x[i] - p.x, z[i] - p.z) > R) continue;
      if (st[i] === ICE) { popIce(i); continue; }
      launch(i, p.x, p.z, 1);
    }
  }

  function clear() { lifting = 0; for (let i = 0; i <= hi; i++) if (live[i]) kill(i); hi = -1; mesh.count = 0; mesh.visible = false; iceMesh.count = 0; iceMesh.visible = false; excite = 0; }

  // a new city: fans on the plazas next to the monster, in the town square and in the parks
  function setLevel(opts) {
    clear();
    plan = opts.plan; cityHalf = opts.cityHalf; CELL = opts.CELL;
    const spots = [];
    const lot = CELL * (1 - 60 / 256) * 0.5 - 0.03;
    if (plan) {
      for (const c of plan.cells) if (c.kind === 'plaza' && c.d > 0.1) spots.push({ x: c.x, z: c.z, w: c.z < 0 && Math.abs(c.x) < 0.1 ? 16 : 5 }); // most in front of where you start
      if (plan.square) spots.push({ x: plan.square.x, z: plan.square.z, w: 2 });
      for (const pk of plan.parks || []) spots.push({ x: pk.x, z: pk.z, w: 1 });
    }
    if (!spots.length) return;
    const weights = spots.reduce((a, s) => a + s.w, 0);
    for (let n = 0; n < FANS; n++) {
      let r = Math.random() * weights, s = spots[0];
      for (const sp of spots) { r -= sp.w; if (r <= 0) { s = sp; break; } }
      let px = 0, pz = 0;
      for (let tries = 0; tries < 6; tries++) {
        px = s.x + rnd(-lot, lot); pz = s.z + rnd(-lot, lot);
        if (Math.hypot(px, pz) > 0.6 && !api.isWater?.(px, pz)) break;
      }
      const roll = Math.random();
      const i = spawn(px, pz, FAN, roll < 0.3 ? P.sign : roll < 0.7 ? P.cheer : P.wave);
      if (i < 0) break;
      if (roll < 0.3) { flags[i] = 1; setPose(i, P.sign); }
      homeX[i] = px; homeZ[i] = pz; grow[i] = 1;
    }
  }

  // a building got hit: people inside run out of the doors (a few per hit, until it's empty)
  function onDamage(pos, n, b) {
    if (!b || !plan) return;
    if (b.people === undefined) b.people = Math.max(2, Math.min(9, Math.round((b.n0 || 20) / 22)));
    let out = Math.min(b.people, 1 + (n >> 2));
    if (out <= 0) return;
    b.people -= out;
    // nearby fans and runners get a fright too
    for (let i = 0; i <= hi; i++) if (live[i] && st[i] === FAN && Math.hypot(x[i] - pos.x, z[i] - pos.z) < 0.35) startFleeing(i, x[i] - pos.x, z[i] - pos.z);
    const w = b.nx * 0.11, d = b.nz * 0.11;
    let first = -1;
    while (out-- > 0) {
      // out of the side that faces away from the monster, onto the street
      const ax = b.x - M.x, az = b.z - M.z;
      let px, pz;
      if (Math.abs(ax) > Math.abs(az)) { px = b.x + Math.sign(ax || 1) * (w / 2 + 0.03); pz = b.z + rnd(-d, d) * 0.4; }
      else { pz = b.z + Math.sign(az || 1) * (d / 2 + 0.03); px = b.x + rnd(-w, w) * 0.4; }
      const i = spawn(px, pz, FLEE, P.flail); if (i < 0) break;
      startFleeing(i, px - M.x, pz - M.z);
      if (first < 0) first = i;
    }
    if (first >= 0) {
      if (yelpT <= 0) { api.sound?.('yelp'); yelpT = rnd(0.25, 0.5); }
      if (popT <= 0 && Math.random() < 0.35) { api.popup?.(YELPS[pickI(YELPS.length)], _p.set(x[first], 0.13, z[first]), 0.16, '#ffffff', 0.9); popT = rnd(3, 5); }
    }
  }

  // breath reactions. kind: fire | ice | laser
  function breathAt(p, r, kind) {
    for (let i = 0; i <= hi; i++) {
      if (!live[i] || st[i] === ICE || st[i] === LIFT || Math.abs(x[i] - p.x) > r || Math.abs(z[i] - p.z) > r || p.y > 0.25) continue;
      if (Math.hypot(x[i] - p.x, z[i] - p.z) > r) continue;
      if (kind === 'ice') { st[i] = ICE; t1[i] = rnd(2.2, 3); setPose(i, P.frozen, 0); continue; }
      if (st[i] === FAN) startFleeing(i, x[i] - M.x, z[i] - M.z);
      if (kind === 'fire') { t2[i] = rnd(1.6, 2.4); setPose(i, P.hop); }
      else if (kind === 'laser') { flags[i] = flags[i] >= 2 ? flags[i] : flags[i] + 2; aPal.array[i * 4 + 3] = PURPLE; aPal.needsUpdate = true; setPose(i, P.flail); }
      if (yelpT <= 0) { api.sound?.(kind === 'laser' ? 'zapyelp' : 'yelp'); yelpT = 0.3; }
      if (popT <= 0 && Math.random() < 0.3) { api.popup?.(kind === 'fire' ? 'HOT HOT HOT!' : kind === 'laser' ? 'ZZZAP!' : 'BRRR!', _p.set(x[i], 0.14, z[i]), 0.16, kind === 'fire' ? '#ff7043' : kind === 'laser' ? '#ea80fc' : '#80deea', 1.0); popT = rnd(3, 5); }
    }
    if (kind === 'ice' && popT <= 0) { for (let i = 0; i <= hi; i++) if (live[i] && st[i] === ICE && t1[i] > 2) { api.popup?.('BRRR!', _p.set(x[i], 0.14, z[i]), 0.16, '#80deea', 1.0); popT = rnd(3, 5); break; } }
  }
  // breath ray from the monster's mouth: sample a few points where it is near the ground
  const _r = new THREE.Vector3();
  function breathRay(o, d, len, kind) {
    if (hi < 0) return;
    for (let t = 0.2; t < len; t += 0.12) {
      _r.copy(o).addScaledVector(d, t);
      if (_r.y < 0.2) { breathAt(_r, 0.12, kind); }
      if (_r.y < 0) break;
    }
  }
  // ground pound / roar: everyone nearby boings or panics
  function shockwave(cx, cz, R, kind = 'pound') {
    let any = false;
    for (let i = 0; i <= hi; i++) {
      if (!live[i] || st[i] === LIFT || Math.hypot(x[i] - cx, z[i] - cz) > R) continue;
      any = true;
      if (st[i] === ICE) { t1[i] = 0; continue; } // shakes them right out of the ice
      if (st[i] === FAN && kind === 'roar') { t2[i] = 1.2; setPose(i, P.flail); continue; } // fans love a roar
      startFleeing(i, x[i] - cx, z[i] - cz);
      if (kind === 'pound') { if (Math.hypot(x[i] - cx, z[i] - cz) < R * 0.5 && launch(i, cx, cz, 1.15)) continue; t2[i] = 0.9; setPose(i, P.boing); }
    }
    if (any && kind === 'pound') api.sound?.('boing');
    if (any && kind === 'roar') { cheer(1); }
  }
  // the crowd goes wild: combo multipliers, goals, a tower falling
  function cheer(amount = 1) {
    excite = Math.min(3, excite + amount * 1.5);
    if (cheerT <= 0) {
      cheerT = 1.2;
      let fan = -1, n = 0;
      for (let i = 0; i <= hi; i++) if (live[i] && st[i] === FAN) { n++; if (Math.random() < 1 / n) fan = i; }
      if (fan >= 0 && Math.hypot(x[fan] - M.x, z[fan] - M.z) < 2.5) {
        api.sound?.('cheer');
        if (Math.random() < 0.5) api.popup?.(CHEERS[pickI(CHEERS.length)], _p.set(x[fan], 0.16, z[fan]), 0.16, '#69f0ae', 1.0);
      }
    }
  }

  // ---------------------------------------------------------------- per frame
  function update(dt, t, ctx) {
    uTime.value = t;
    yelpT -= dt; popT -= dt; cheerT -= dt; excite = Math.max(0, excite - dt * 0.6);
    mScale = ctx.scale; M.set(ctx.body.x, 0, ctx.body.z);
    if (hi < 0) return;
    const play = ctx.play, footR = 0.22 * mScale;
    let newHi = -1, ice = 0, nChute = 0;
    for (let i = 0; i <= hi; i++) {
      if (!live[i]) continue;
      grow[i] = Math.min(1, grow[i] + dt * 6);
      const mx = x[i] - M.x, mz = z[i] - M.z, md = Math.hypot(mx, mz);
      if (dodgeT[i] > 0) dodgeT[i] -= dt;
      // claws: a swat sends them flying (WHEE!), a claw coming down gets a quick sidestep, a tap pops the ice
      if (play && st[i] !== LIFT) for (const h of ctx.hands) {
        if (!h.active || h.world.y > 0.3 * mScale) continue;
        const hx = x[i] - h.world.x, hz = z[i] - h.world.z, hd = Math.hypot(hx, hz);
        if (hd < 0.075 * mScale && h.world.y < 0.13 * mScale) {
          if (st[i] === ICE) popIce(i);
          else if (dodgeT[i] > 0.25 && Math.random() < 0.5) {} // still mid-dodge: slipped past this time
          else launch(i, h.world.x, h.world.z, 0.8 + Math.min(0.6, (h.speed || 0) * 0.25));
          break;
        }
        if (hd < 0.2 * mScale && dodgeT[i] <= 0 && st[i] !== ICE) { // dodge: jump to the other side of the street and leg it
          dodgeT[i] = 0.6; off[i] = -off[i]; startFleeing(i, hx, hz, false); t2[i] = 0.45; setPose(i, P.hop);
          break;
        }
      }
      if (st[i] === LIFT) {
        t1[i] += dt;
        x[i] += vx[i] * dt; z[i] += vz[i] * dt;
        if (chute[i] === 0 && vy[i] > 0) vy[i] -= G * dt;
        else { // parachute open: drift down with a gentle sway
          if (chute[i] === 0) { chute[i] = 0.01; setPose(i, P.chute, 7); api.sound?.('poof'); }
          chute[i] = Math.min(1, chute[i] + dt * 5);
          vy[i] += (-DESCENT - vy[i]) * Math.min(1, dt * 5);
          vx[i] *= 1 - Math.min(1, dt * 1.2); vz[i] *= 1 - Math.min(1, dt * 1.2);
        }
        y[i] += vy[i] * dt;
        if (y[i] <= 0) { // touchdown: shake it off, then run (or ask to go again)
          y[i] = 0; chute[i] = 0; lifting = Math.max(0, lifting - 1);
          st[i] = FLEE; life[i] = rnd(4, 7); startFleeing(i, mx, mz, false); t2[i] = 0.7; setPose(i, Math.random() < 0.5 ? P.shiver : P.cheer);
          if (popT <= 0 && Math.random() < 0.3) { api.popup?.(LANDS[pickI(LANDS.length)], _p.set(x[i], 0.14, z[i]), 0.15, '#69f0ae', 0.9); popT = rnd(3, 5); }
        }
      } else if (st[i] === ICE) {
        t1[i] -= dt;
        if (t1[i] <= 0) { st[i] = FLEE; life[i] = rnd(4, 7); t2[i] = 0.8; setPose(i, P.shiver); startFleeing(i, mx, mz, false); setPose(i, P.shiver); api.sound?.('pop'); }
      } else if (st[i] === FAN) {
        yaw[i] = Math.atan2(M.x - x[i], M.z - z[i]);
        if (play && md < footR + 0.15) startFleeing(i, mx, mz);
        else if (excite > 1 && pose[i] !== P.hop && pose[i] !== P.sign && Math.random() < dt * 2) { t2[i] = rnd(0.8, 1.6); setPose(i, P.hop); }
        if (t2[i] > 0 && (t2[i] -= dt) <= 0) setPose(i, flags[i] % 2 ? P.sign : Math.random() < 0.6 ? P.cheer : P.wave);
      } else { // FLEE: run along the streets, away from the monster
        if (t2[i] > 0 && (t2[i] -= dt) <= 0) setPose(i, Math.random() < 0.6 ? P.flail : P.run);
        life[i] -= dt;
        const sp = spd[i] * (pose[i] === P.hop ? 1.5 : pose[i] === P.shiver || pose[i] === P.boing ? 0.4 : 1) * dt;
        const ax = axis[i];
        const lineV = nearestLine(ax === 0 ? z[i] : x[i]) + off[i];
        if (ax === 0) {
          const before = x[i]; x[i] += dir[i] * sp; z[i] += (lineV - z[i]) * Math.min(1, dt * 4);
          crossing(i, before, x[i], mx, mz);
          yaw[i] = Math.atan2(dir[i], (lineV - z[i]) * 3);
        } else {
          const before = z[i]; z[i] += dir[i] * sp; x[i] += (lineV - x[i]) * Math.min(1, dt * 4);
          crossing(i, before, z[i], mx, mz);
          yaw[i] = Math.atan2((lineV - x[i]) * 3, dir[i]);
        }
        const far = Math.abs(x[i]) > cityHalf + 0.25 || Math.abs(z[i]) > cityHalf + 0.25;
        if ((life[i] <= 0 || far) && die[i] === 0) {
          // safe and far enough: some stop, turn round and cheer; the rest pop indoors
          if (!far && md > 1.2 && Math.random() < 0.5 && fans() < FANS) { st[i] = FAN; t2[i] = 0; setPose(i, Math.random() < 0.5 ? P.cheer : P.wave); }
          else die[i] = 0.001;
        }
      }
      let sc = grow[i];
      if (die[i] > 0) { die[i] += dt; sc = Math.max(0, 1 - die[i] / 0.25); if (sc <= 0) { kill(i); continue; } }
      if (st[i] === LIFT) {
        const sw = chute[i] * 0.22 * Math.sin(t * 2.6 + i);
        _q.setFromEuler(_e.set(sw * 0.6, yaw[i] + (chute[i] ? 0 : t1[i] * 9), sw));
      } else _q.setFromAxisAngle(_y, yaw[i]);
      mesh.setMatrixAt(i, _m.compose(_p.set(x[i], y[i], z[i]), _q, _s.setScalar(sc)));
      if (chute[i] > 0 && nChute < CHUTES) { const c = chute[i]; chuteMesh.setMatrixAt(nChute++, _m2.compose(_p, _q, _s.set(c, 0.4 + 0.6 * c, c))); }
      if (st[i] === ICE && ice < iceMesh.instanceMatrix.count) iceMesh.setMatrixAt(ice++, _m);
      newHi = i;
    }
    hi = newHi;
    const n = hi + 1;
    mesh.count = n; mesh.visible = n > 0;
    if (n) { mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true; }
    if (animDirty) { aAnim.needsUpdate = true; animDirty = false; }
    iceMesh.count = ice; iceMesh.visible = ice > 0;
    chuteMesh.count = nChute; chuteMesh.visible = nChute > 0;
    if (nChute) chuteMesh.instanceMatrix.needsUpdate = true;
    if (ice) iceMesh.instanceMatrix.needsUpdate = true;
  }
  function fans() { let n = 0; for (let i = 0; i <= hi; i++) if (live[i] && st[i] === FAN) n++; return n; }
  // reached a crossroads: keep going or turn, whichever leads further from the monster
  function crossing(i, a, b, mx, mz) {
    const ka = Math.floor((a + cityHalf) / CELL), kb = Math.floor((b + cityHalf) / CELL);
    if (ka === kb) return;
    const opts = [[axis[i], dir[i]], [1 - axis[i], 1], [1 - axis[i], -1]];
    let best = opts[0], bs = -1e9;
    for (const o of opts) {
      const s = (o[0] === 0 ? o[1] * mx : o[1] * mz) + rnd(-0.15, 0.15) + (o === opts[0] ? 0.1 : 0);
      if (s > bs) { bs = s; best = o; }
    }
    if (best[0] !== axis[i]) { // snap onto the crossing street
      const k = (axis[i] === 0 ? x[i] : z[i]);
      const snapped = nearestLine(k);
      if (axis[i] === 0) x[i] = snapped; else z[i] = snapped;
    }
    axis[i] = best[0]; dir[i] = best[1];
  }

  return {
    mesh, iceMesh, chuteMesh, setLevel, clear, onDamage, breathRay, breathAt, shockwave, cheer, update, bonk, launch,
    get lifting() { return lifting; },
    get count() { let n = 0; for (let i = 0; i <= hi; i++) n += live[i]; return n; },
    get fans() { return fans(); },
    MAX, P,
    // test hooks
    _state: { live, st, x, y, z, pose, flags, t1, t2, life, chute },
  };
}
