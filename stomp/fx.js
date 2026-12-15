// Kaiju Stomp damage & atmosphere effects: things your attacks leave behind.
//  - Gronk's fire keeps buildings burning, and the flames slowly creep to the building next door.
//  - Blizzorak's ice leaves slippery patches on the street (cars skid and spin out) and frost spikes on frozen walls.
//  - Zazzra's laser leaves glowing purple scorch lines that fade.
//  - Lava puddles (from the retired Lavazor; nothing calls lavaSplash now).
//  - Big collapses roll dust clouds down the streets and leave rubble piles behind.
//  - Smashing a power plant blacks out that part of the city, with sparking wires.
//  - Toppling the tallest tower: a big impact with a brief slow-motion of the WORLD (never the camera in VR).
// Everything is a small fixed pool of instanced meshes, no dynamic lights, so it stays cheap on Quest.
import * as THREE from 'three';
import { createCloseup, NO_CLOSEUP } from './closeup.js?v=1';

const UP = new THREE.Vector3(0, 1, 0);
const _c2 = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const TAU = Math.PI * 2;

const FIRE_A = new THREE.Color(0xfff59d), FIRE_B = new THREE.Color(0xff6d00), FIRE_C = new THREE.Color(0xc62828);
const LASER_HOT = new THREE.Color(0xf48fff), LASER = new THREE.Color(0xc000ff), LASER_DIM = new THREE.Color(0x5e00a8);
const LAVA_HOT = new THREE.Color(0xffc400), LAVA = new THREE.Color(0xff5722), CRUST = new THREE.Color(0x3e2723);
const SPARK_A = new THREE.Color(0xfff59d), SPARK_B = new THREE.Color(0x80d8ff);

function inst(geo, mat, n, parent) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
  for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _c.set(0xffffff)); }
  parent.add(m);
  return m;
}
// Draw a particle pool only up to its last live slot (nothing at all when it's empty), and upload only that much.
// Slots past the drawn count are always zero on the GPU: a slot is uploaded while it lives and on the frame it dies.
function drawUpTo(mesh, hi, upload = true) {
  const n = hi + 1, prev = mesh.count;
  mesh.count = n; mesh.visible = n > 0;
  if (upload && Math.max(n, prev)) { mesh.instanceMatrix.addUpdateRange(0, Math.max(n, prev) * 16); mesh.instanceMatrix.needsUpdate = true; }
}
// a little particle pool: position, velocity, life, start/end size, buoyancy, color
function makePool(parent, n, geo, mat) {
  const mesh = inst(geo, mat, n, parent); mesh.count = 0; mesh.visible = false; // drawUpTo() grows it as particles appear
  return { mesh, n, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), g: new Float32Array(n), drag: new Float32Array(n), kind: new Uint8Array(n), rot: new Float32Array(n), live: 0 };
}
function emit(P, x, y, z, vx, vy, vz, life, s0, s1, g, color, kind = 0, drag = 0) {
  const i = P.next; P.next = (P.next + 1) % P.n;
  const k = i * 3;
  P.p[k] = x; P.p[k + 1] = y; P.p[k + 2] = z; P.v[k] = vx; P.v[k + 1] = vy; P.v[k + 2] = vz;
  P.life[i] = life; P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.g[i] = g; P.kind[i] = kind; P.drag[i] = drag; P.rot[i] = rnd(0, 6);
  if (color !== null) { P.mesh.setColorAt(i, typeof color === 'number' ? _c.set(color) : color); P.mesh.instanceColor.needsUpdate = true; }
  P.live = 2;
  return i;
}
function stepPool(P, dt) {
  if (!P.live) return;
  let any = false, colorDirty = false, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    any = true; hi = i;
    const d = Math.max(0, 1 - P.drag[i] * dt);
    P.v[k] *= d; P.v[k + 2] *= d;
    P.v[k + 1] += P.g[i] * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.01) { P.p[k + 1] = 0.01; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.2; }
    const t = 1 - P.life[i] / P.max[i];
    if (P.kind[i] === 1) { // flame: yellow -> orange -> red
      if (t < 0.4) _c.copy(FIRE_A).lerp(FIRE_B, t / 0.4); else _c.copy(FIRE_B).lerp(FIRE_C, (t - 0.4) / 0.6);
      P.mesh.setColorAt(i, _c); colorDirty = true;
    }
    const sc = (P.s0[i] + (P.s1[i] - P.s0[i]) * t) * Math.min(1, P.life[i] / 0.3);
    _q.setFromEuler(_e.set(P.rot[i] + t * 2, P.rot[i] * 1.7 + t, 0));
    _m.compose(_p.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _s.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m);
  }
  drawUpTo(P.mesh, hi);
  if (colorDirty) P.mesh.instanceColor.needsUpdate = true;
  if (!any) { P.live--; P.next = 0; } // one more pass to clear the last ones, then idle
}
function clearPool(P) { // (an explicit full range: drawUpTo's ranges later this frame would otherwise shrink the upload)
  P.life.fill(0); for (let i = 0; i < P.n; i++) P.mesh.setMatrixAt(i, ZERO);
  P.mesh.instanceMatrix.addUpdateRange(0, P.n * 16); P.mesh.instanceMatrix.needsUpdate = true;
  P.live = 0; P.next = 0; P.mesh.count = 0; P.mesh.visible = false;
}

// api: see main.js (createFx call) for what each hook does
export function createFx(api) {
  const { CS } = api;
  const root = new THREE.Group(); api.scene.add(root);
  // close-up crumbs on your claws, wisps and embers past your face (closeup.js); ?closeup=0 turns them off
  const closeup = new URLSearchParams(location.search).get('closeup') === '0' ? NO_CLOSEUP : createCloseup({ scene: root, CS, eye: api.eye, cellColor: api.cellColor });

  // ---- pools
  const flames = makePool(root, 300, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  const smoke = makePool(root, 260, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, flatShading: true }));
  const RUBBLE_N = 700;
  const rubbleMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), RUBBLE_N, root);
  const rubble = []; let rubbleNext = 0; // {p, s, rot}
  const flatDisc = (segs) => new THREE.CircleGeometry(1, segs).rotateX(-Math.PI / 2);
  const ICE_N = 40;
  const iceMesh = inst(flatDisc(18), new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, shininess: 90, specular: 0xffffff, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), ICE_N, root);
  const ice = [];
  for (let i = 0; i < ICE_N; i++) iceMesh.setColorAt(i, _c.setHSL(0.53, 0.9, rnd(0.78, 0.86)));
  const FROST_N = 220;
  const frostMesh = inst(new THREE.OctahedronGeometry(1, 0).scale(0.45, 1, 0.45), new THREE.MeshLambertMaterial({ color: 0xe1f7ff, emissive: 0x4fc3f7, emissiveIntensity: 0.35, flatShading: true }), FROST_N, root);
  const frost = []; let frostNext = 0;
  const SEG_N = 240;
  const segMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), SEG_N, root);
  const segs = []; let segNext = 0;
  const LAVA_N = 24;
  const lavaMesh = inst(flatDisc(16), new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), LAVA_N, root);
  const lavaRim = inst(new THREE.TorusGeometry(1, 0.12, 4, 16).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4e342e, flatShading: true }), LAVA_N, root);
  const lava = [];
  const WIRE_N = 16;
  const wireMesh = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), new THREE.MeshLambertMaterial({ color: 0x212121 }), WIRE_N, root);
  const wires = [];

  const burning = [];
  const hot = []; const hotKeys = new Set();
  let lastSeg = null;
  let slowT = -1, timeScale = 1, shake = 0;
  let quakes = []; // rubble that jiggles from a big impact
  let skidWordT = 0, crackleT = 0, zapT = 0, sizzleT = 0, frostSoundT = 0;
  const blackouts = [];

  // ---------------------------------------------------------------- helpers
  const idx = (b, x, y, z) => (y * b.nz + z) * b.nx + x;
  function nearestAlive(b, p) {
    const cx = Math.max(0, Math.min(b.nx - 1, Math.floor((p.x - b.x0) / CS)));
    const cz = Math.max(0, Math.min(b.nz - 1, Math.floor((p.z - b.z0) / CS)));
    const cy = Math.max(0, Math.min(b.ny - 1, Math.floor(p.y / CS)));
    let best = -1, bd = 1e9;
    for (let r = 1; r <= 3 && best < 0; r++) {
      for (let y = Math.max(0, cy - r); y <= Math.min(b.ny - 1, cy + r); y++) for (let z = Math.max(0, cz - r); z <= Math.min(b.nz - 1, cz + r); z++) for (let x = Math.max(0, cx - r); x <= Math.min(b.nx - 1, cx + r); x++) {
        const i = idx(b, x, y, z);
        if (!b.alive[i]) continue;
        const d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }
  function outward(b, i, out) { // a point just outside the face of cell i that points away from the building's middle
    api.cellCenter(b, i, out);
    _a.set(out.x - b.x, 0, out.z - b.z);
    if (_a.lengthSq() < 1e-6) _a.set(rnd(-1, 1), 0, rnd(-1, 1));
    _a.normalize();
    const y = Math.floor(i / (b.nx * b.nz));
    const top = y === b.ny - 1 || !b.alive[i + b.nx * b.nz];
    out.addScaledVector(_a, CS * 0.45);
    if (top) out.y += CS * 0.45;
    return out;
  }
  function gap(a, b) { // horizontal distance between two building footprints
    const dx = Math.max(a.x0 - (b.x0 + b.nx * CS), b.x0 - (a.x0 + a.nx * CS), 0);
    const dz = Math.max(a.z0 - (b.z0 + b.nz * CS), b.z0 - (a.z0 + a.nz * CS), 0);
    return Math.hypot(dx, dz);
  }
  const near = (p) => Math.hypot(p.x - api.eye().x, p.z - api.eye().z);

  // ---------------------------------------------------------------- 1. fire that spreads
  const MAX_BURN = 8, BURN_LIFE = 20, MAX_GEN = 3;
  function ignite(b, p, gen = 0) {
    if (!b || b.aliveCount <= 0 || b.plant) return;
    let rec = burning.find(r => r.b === b);
    if (!rec) {
      if (burning.length >= MAX_BURN) return;
      if (gen > 0 && b.burned) return; // fire never spreads back into something that already burned
      rec = { b, spots: [], anchor: new THREE.Vector3(), t: 0, life: BURN_LIFE, emitAcc: 0, smokeAcc: 0, creepT: 1.2, eatT: 2.5, spreadT: 5, gen, eaten: 0 };
      burning.push(rec); b.burned = true;
    }
    rec.life = Math.max(rec.life, gen ? BURN_LIFE * 0.8 : BURN_LIFE);
    rec.anchor.copy(p);
    // light the blocks around the hit (the breath itself carves the middle one away)
    const i = nearestAlive(b, p);
    if (i < 0) return;
    const L = b.nx * b.nz;
    for (const j of [i, i + L, i - 1, i + 1, i - b.nx, i + b.nx]) {
      if (rec.spots.length >= 22) break;
      if (j >= 0 && j < b.n && b.alive[j] && !rec.spots.includes(j) && Math.abs((j % b.nx) - (i % b.nx)) <= 1) { rec.spots.push(j); api.scorchCell(b, j); }
    }
  }
  function extinguish(p, r) {
    for (let k = burning.length - 1; k >= 0; k--) {
      const b = burning[k].b;
      if (gap(b, { x0: p.x - r, z0: p.z - r, nx: (2 * r) / CS, nz: (2 * r) / CS }) > 0) continue;
      burning.splice(k, 1);
      for (let n = 0; n < 8; n++) emit(smoke, b.x + rnd(-0.15, 0.15), rnd(0.05, b.ny * CS), b.z + rnd(-0.15, 0.15), rnd(-0.05, 0.05), rnd(0.15, 0.3), rnd(-0.05, 0.05), rnd(1.4, 2.2), 0.04, 0.14, 0.02, 0xf5f5f5);
      api.popup('FSSST!', _p.set(b.x, b.ny * CS * 0.7, b.z), '#b3e5fc');
      api.noise(0.6, 'highpass', 5000, 1500, 0.12);
    }
  }
  function updateFire(dt) {
    for (let k = burning.length - 1; k >= 0; k--) {
      const r = burning[k], b = r.b;
      r.t += dt; r.life -= dt;
      for (let j = r.spots.length - 1; j >= 0; j--) if (!b.alive[r.spots[j]]) r.spots.splice(j, 1);
      if (!r.spots.length && b.aliveCount > 0) { const j = nearestAlive(b, r.anchor); if (j >= 0) r.spots.push(j); } // keep burning what's left
      if (r.life <= 0 || !r.spots.length || b.aliveCount <= 0) {
        for (let n = 0; n < 4; n++) emit(smoke, b.x + rnd(-0.1, 0.1), rnd(0.1, b.ny * CS * 0.6), b.z + rnd(-0.1, 0.1), 0.02, rnd(0.1, 0.2), 0, rnd(1.5, 2.5), 0.05, 0.15, 0.015, 0x616161);
        burning.splice(k, 1); continue;
      }
      const fade = Math.min(1, r.life / 3);
      // flames licking out of the burning windows
      r.emitAcc += dt * Math.min(48, 14 + r.spots.length * 2.4) * fade;
      while (r.emitAcc >= 1) {
        r.emitAcc--;
        outward(b, pick(r.spots), _p);
        emit(flames, _p.x + rnd(-0.025, 0.025), _p.y + rnd(-0.02, 0.03), _p.z + rnd(-0.025, 0.025), rnd(-0.03, 0.03), rnd(0.15, 0.32), rnd(-0.03, 0.03), rnd(0.5, 0.85), rnd(0.05, 0.07), 0.012, 0.35, null, 1);
      }
      r.glowT = (r.glowT || 0) - dt;
      if (r.glowT <= 0) { r.glowT = rnd(0.15, 0.3); outward(b, pick(r.spots), _p); api.flash(_p, Math.random() < 0.5 ? 0xff6d00 : 0xffab40, rnd(0.12, 0.2) * fade, 0.35); } // warm glow, no real lights
      r.smokeAcc += dt * 2.5 * fade;
      while (r.smokeAcc >= 1) {
        r.smokeAcc--;
        outward(b, pick(r.spots), _p);
        const g = rnd(0.22, 0.4);
        emit(smoke, _p.x, _p.y + 0.04, _p.z, rnd(-0.02, 0.02) + 0.03, rnd(0.14, 0.24), rnd(-0.02, 0.02), rnd(2.4, 3.4), 0.025, 0.1, 0.012, _c.setRGB(g, g, g));
      }
      // creep: fire climbs and wanders to the next block
      r.creepT -= dt;
      if (r.creepT <= 0 && r.spots.length < 22) {
        r.creepT = rnd(0.9, 1.6);
        const i = pick(r.spots), L = b.nx * b.nz, x = i % b.nx, z = Math.floor(i / b.nx) % b.nz, y = Math.floor(i / L);
        const opts = [];
        if (y < b.ny - 1) opts.push(i + L, i + L); // fire likes to climb
        if (x > 0) opts.push(i - 1); if (x < b.nx - 1) opts.push(i + 1);
        if (z > 0) opts.push(i - b.nx); if (z < b.nz - 1) opts.push(i + b.nx);
        if (y > 0) opts.push(i - L);
        const j = pick(opts);
        if (b.alive[j] && !r.spots.includes(j)) { r.spots.push(j); api.scorchCell(b, j); }
      }
      // the fire slowly eats a block now and then (bounded)
      r.eatT -= dt;
      if (r.eatT <= 0 && r.eaten < 12) {
        r.eatT = rnd(1.8, 2.8);
        const i = pick(r.spots);
        r.eaten++;
        api.burnCell(b, i);
      }
      // spread to the building next door
      r.spreadT -= dt;
      if (r.spreadT <= 0) {
        r.spreadT = rnd(2.5, 4);
        if (r.gen < MAX_GEN && burning.length < MAX_BURN && Math.random() < 0.6) {
          let best = null, bd = 0.42;
          for (const o of api.buildings()) {
            if (o === b || o.burned || o.plant || o.aliveCount <= 0) continue;
            const d = gap(b, o);
            if (d < bd) { bd = d; best = o; }
          }
          if (best) {
            _b.set(b.x, 0, b.z);
            const sp = pick(r.spots); api.cellCenter(b, sp, _p);
            _a.set(Math.max(best.x0, Math.min(best.x0 + best.nx * CS, _p.x)), Math.min(_p.y, best.ny * CS - CS * 0.5), Math.max(best.z0, Math.min(best.z0 + best.nz * CS, _p.z)));
            ignite(best, _a, r.gen + 1);
            // a little arc of embers jumping the gap
            for (let n = 0; n < 8; n++) api.streak(_p.x, _p.y, _p.z, (_a.x - _p.x) * rnd(1.5, 2.5), rnd(0.4, 1), (_a.z - _p.z) * rnd(1.5, 2.5), 0.006, 0.03, rnd(0.4, 0.7), FIRE_B, -2, 0.5);
            if (near(_a) < 4) api.popup('WHOOSH!', _a.clone().setY(_a.y + 0.15), '#ff9100');
          }
        }
      }
    }
    crackleT -= dt;
    if (burning.length && crackleT <= 0) { // fire crackle, quieter when far away
      crackleT = rnd(0.12, 0.35);
      let d = 1e9; for (const r of burning) d = Math.min(d, Math.hypot(r.b.x - api.eye().x, r.b.z - api.eye().z));
      if (d < 3) api.noise(0.05, 'bandpass', rnd(1500, 4000), 800, 0.05 * (1 - d / 3), 3);
    }
  }

  // ---------------------------------------------------------------- 2. ice that stays
  function iceAt(p, big = 1) {
    const r0 = 0.09 * big;
    extinguish(p, 0.25);
    let pt = ice.find(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r * 0.7);
    if (pt) { pt.r = Math.min(0.32, pt.r + 0.012 * big); pt.life = Math.max(pt.life, 30); pt.dirty = true; return; }
    if (ice.length >= ICE_N) ice.shift();
    pt = { x: p.x + rnd(-0.02, 0.02), z: p.z + rnd(-0.02, 0.02), r: r0, life: 30, grow: 0, rot: rnd(0, TAU), dirty: true };
    ice.push(pt);
  }
  function writeIce() {
    for (let i = 0; i < ICE_N; i++) {
      const q = ice[i];
      if (!q) { iceMesh.setMatrixAt(i, ZERO); continue; }
      const k = Math.min(1, q.grow) * Math.min(1, q.life / 2);
      _m.compose(_p.set(q.x, 0.006, q.z), _q.setFromAxisAngle(UP, q.rot), _s.set(q.r * k, 1, q.r * k * 0.85));
      iceMesh.setMatrixAt(i, _m);
    }
    iceMesh.instanceMatrix.needsUpdate = true;
  }
  function updateIce(dt) {
    let dirty = false;
    for (let i = ice.length - 1; i >= 0; i--) {
      const q = ice[i];
      q.life -= dt;
      if (q.grow < 1) { q.grow = Math.min(1, q.grow + dt * 5); dirty = true; }
      if (q.life < 2) dirty = true;
      if (q.dirty) { dirty = true; q.dirty = false; }
      if (q.life <= 0) { ice.splice(i, 1); dirty = true; }
    }
    if (dirty) writeIce();
    // cars that hit an ice patch skid and spin out
    skidWordT -= dt;
    for (const c of api.cars()) {
      if (c.skidT >= 0) {
        c.skidT += dt;
        const u = Math.min(1, c.skidT / c.skidDur);
        c.skidYaw = c.skidTurns * (1 - (1 - u) * (1 - u) * (1 - u));
        if (Math.random() < 0.5) emit(smoke, c.p.x, 0.02, c.p.z, 0, 0.05, 0, 0.6, 0.012, 0.03, 0, 0xe3f2fd);
        if (u >= 1) { c.skidT = -1; c.skidYaw = 0; c.skidCD = 2; c.speed = c.skidSpeed; }
        continue;
      }
      if (c.skidCD > 0) { c.skidCD -= dt; continue; }
      if (!ice.length || !c.alive || c.flying || c.frozen || c.stuck) continue;
      for (const q of ice) {
        if (q.grow < 1 || Math.abs(c.p.x - q.x) > q.r || Math.abs(c.p.z - q.z) > q.r || Math.hypot(c.p.x - q.x, c.p.z - q.z) > q.r) continue;
        c.skidT = 0; c.skidDur = rnd(1.0, 1.6); c.skidTurns = (Math.random() < 0.5 ? -1 : 1) * TAU * (Math.random() < 0.4 ? 2 : 1);
        c.skidSpeed = c.speed; c.speed *= 0.55;
        if (near(c.p) < 3.5) {
          api.tone('sawtooth', rnd(1300, 1700), 700, 0.35, 0.03);
          if (skidWordT <= 0) { skidWordT = 1.2; api.score(20, _p.set(c.p.x, 0.15, c.p.z), pick(['SKID!', 'WHEEE!', 'SPIN OUT!', 'SCREECH!'])); }
        }
        break;
      }
    }
  }
  // frost spikes crack out of frozen walls
  function frostAt(p, big = 1, b = null) {
    if (!b) return;
    const n = Math.random() < 0.5 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const i = nearestAlive(b, _a.set(p.x + rnd(-0.08, 0.08), p.y + rnd(-0.08, 0.08), p.z + rnd(-0.08, 0.08)));
      if (i < 0 || !(b.flags[i] & 1)) continue;
      outward(b, i, _p);
      const slot = frostNext; frostNext = (frostNext + 1) % FROST_N;
      _a.set(_p.x - b.x, 0, _p.z - b.z).normalize();
      _q.setFromUnitVectors(UP, _a.set(_a.x * 0.8, rnd(0.3, 0.9), _a.z * 0.8).normalize());
      frost[slot] = { b, i, p: _p.clone(), q: _q.clone(), s: rnd(0.025, 0.05) * big, t: 0 };
    }
    frostSoundT -= 0.07;
    if (frostSoundT <= 0) { frostSoundT = 0.35; if (near(p) < 4) api.tone('sine', rnd(2600, 3600), rnd(1800, 2400), 0.06, 0.03); }
  }
  let frostCheck = 0, glintT = 0;
  function updateFrost(dt) {
    let dirty = false;
    frostCheck -= dt;
    const check = frostCheck <= 0; if (check) frostCheck = 0.3;
    for (let i = 0; i < FROST_N; i++) {
      const f = frost[i]; if (!f) continue;
      if (check && (!f.b.alive[f.i] || !(f.b.flags[f.i] & 1))) { // the wall broke: the spike shatters
        api.streak(f.p.x, f.p.y, f.p.z, rnd(-0.6, 0.6), rnd(0.2, 0.8), rnd(-0.6, 0.6), 0.004, 0.02, 0.4, SPARK_B, -3, 0.5);
        frost[i] = null; frostMesh.setMatrixAt(i, ZERO); dirty = true; continue;
      }
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt * 4);
        const k = 1 - (1 - f.t) * (1 - f.t);
        _m.compose(f.p, f.q, _s.set(f.s * k, f.s * k * 1.6, f.s * k)); frostMesh.setMatrixAt(i, _m); dirty = true;
      }
    }
    if (dirty) frostMesh.instanceMatrix.needsUpdate = true;
    glintT -= dt;
    if (glintT <= 0) { glintT = rnd(0.15, 0.4); const f = frost[(Math.random() * FROST_N) | 0]; if (f && f.t >= 1) api.flash(f.p, 0xe1f5fe, 0.05, 0.25); }
  }

  // ---------------------------------------------------------------- 3. laser scorch lines (purple, fading)
  const SEG_LIFE = 7;
  function addSeg(a, b, w) {
    const slot = segNext; segNext = (segNext + 1) % SEG_N;
    const len = Math.max(a.distanceTo(b), w * 1.5);
    _p.copy(a).add(b).multiplyScalar(0.5);
    _a.copy(b).sub(a); if (_a.lengthSq() < 1e-8) _a.set(1, 0, 0); _a.normalize();
    _q.setFromUnitVectors(_b.set(0, 0, 1), _a);
    segs[slot] = { pos: _p.clone(), q: _q.clone(), len, w, t: 0 };
  }
  function laserMark(p, b, ground = false) {
    const now = api.now();
    const at = ground ? _b.set(p.x, 0.008, p.z).clone() : p.clone();
    if (lastSeg && now - lastSeg.t < 0.15 && lastSeg.ground === ground && lastSeg.p.distanceTo(at) < 0.18) addSeg(lastSeg.p, at, ground ? 0.024 : 0.016);
    else addSeg(at, at, ground ? 0.024 : 0.016);
    lastSeg = { p: at, t: now, ground };
    if (!b) return;
    // the walls around the cut glow hot purple, then cool down
    const r2 = (CS * 1.1) ** 2;
    const cx = Math.floor((p.x - b.x0) / CS), cz = Math.floor((p.z - b.z0) / CS), cy = Math.floor(p.y / CS);
    for (let y = Math.max(0, cy - 1); y <= Math.min(b.ny - 1, cy + 1); y++) for (let z = Math.max(0, cz - 1); z <= Math.min(b.nz - 1, cz + 1); z++) for (let x = Math.max(0, cx - 1); x <= Math.min(b.nx - 1, cx + 1); x++) {
      const i = idx(b, x, y, z);
      if (!b.alive[i]) continue;
      api.cellCenter(b, i, _p);
      if (_p.distanceToSquared(p) > r2) continue;
      const key = b.i * 65536 + i;
      if (hotKeys.has(key)) { const h = hot.find(e => e.key === key); if (h) h.t = 0; continue; }
      if (hot.length >= 260) { const old = hot.shift(); hotKeys.delete(old.key); if (old.b.alive[old.i]) api.restoreCell(old.b, old.i); }
      hot.push({ b, i, key, t: 0 }); hotKeys.add(key);
      api.scorchCell(b, i, true);
    }
  }
  let hotTick = 0;
  function updateLaser(dt) {
    let any = false;
    for (let i = 0; i < SEG_N; i++) {
      const s = segs[i]; if (!s) continue;
      s.t += dt; any = true;
      if (s.t >= SEG_LIFE) { segs[i] = null; segMesh.setMatrixAt(i, ZERO); continue; }
      const u = s.t / SEG_LIFE;
      if (u < 0.08) _c.copy(LASER_HOT); else if (u < 0.4) _c.copy(LASER_HOT).lerp(LASER, (u - 0.08) / 0.32); else _c.copy(LASER).lerp(LASER_DIM, (u - 0.4) / 0.6).multiplyScalar(1 - (u - 0.4) / 0.6);
      _c.multiplyScalar(0.85 + Math.sin(s.t * 9 + i) * 0.15);
      segMesh.setColorAt(i, _c);
      const w = s.w * (1 - u * 0.5);
      _m.compose(s.pos, s.q, _s.set(w, w * 0.5, s.len)); segMesh.setMatrixAt(i, _m);
    }
    if (any) { segMesh.instanceMatrix.needsUpdate = true; segMesh.instanceColor.needsUpdate = true; }
    hotTick -= dt;
    if (hotTick > 0 || !hot.length) return;
    const step = 0.1 - hotTick; hotTick = 0.1;
    for (let k = hot.length - 1; k >= 0; k--) {
      const h = hot[k]; h.t += step;
      if (!h.b.alive[h.i]) { hot.splice(k, 1); hotKeys.delete(h.key); continue; }
      if (h.t >= 5) { api.restoreCell(h.b, h.i); hot.splice(k, 1); hotKeys.delete(h.key); continue; }
      const u = h.t / 5;
      if (u < 0.15) _c.copy(LASER_HOT); else _c.copy(LASER_HOT).lerp(LASER, Math.min(1, (u - 0.15) / 0.35));
      if (u > 0.5) _c.lerp(api.cellColor(h.b, h.i, _c2), (u - 0.5) * 2); // cool back to the (scorched) wall color
      api.setCellColor(h.b, h.i, _c);
    }
  }

  // ---------------------------------------------------------------- 4. lava puddles
  const LAVA_LIFE = 16, LAVA_HOT_T = 11;
  function lavaSplash(p, big, b) {
    if (b) ignite(b, p); // lava sets buildings on fire too
    if (p.y > 0.25) return;
    let q = lava.find(l => Math.hypot(l.x - p.x, l.z - p.z) < l.r);
    if (q) { q.r = Math.min(0.3, q.r + 0.03 * big); q.life = LAVA_LIFE; return; }
    if (lava.length >= LAVA_N) lava.shift();
    lava.push({ x: p.x, z: p.z, r: 0.07 * big + 0.03, life: LAVA_LIFE, grow: 0, bub: 0, rot: rnd(0, TAU), seed: Math.random() * 10 });
  }
  function updateLava(dt, t) {
    for (let i = lava.length - 1; i >= 0; i--) {
      const l = lava[i];
      l.life -= dt; l.grow = Math.min(1, l.grow + dt * 4);
      if (l.life <= 0) { lava.splice(i, 1); continue; }
      const age = LAVA_LIFE - l.life, hotNow = age < LAVA_HOT_T;
      // bubbles pop and glow; cooled puddles just steam a little
      l.bub -= dt;
      if (l.bub <= 0) {
        l.bub = hotNow ? rnd(0.06, 0.16) : rnd(0.5, 1.0);
        const a = rnd(0, TAU), rr = Math.sqrt(Math.random()) * l.r * 0.8;
        const x = l.x + Math.cos(a) * rr, z = l.z + Math.sin(a) * rr;
        if (hotNow) {
          emit(flames, x, 0.012, z, 0, rnd(0.08, 0.2), 0, rnd(0.3, 0.5), rnd(0.012, 0.022), 0.003, 0, null, 1);
          if (Math.random() < 0.3) api.streak(x, 0.015, z, rnd(-0.3, 0.3), rnd(0.4, 0.9), rnd(-0.3, 0.3), 0.004, 0.02, rnd(0.3, 0.5), FIRE_B, -3, 0.3);
        }
        if (Math.random() < (hotNow ? 0.25 : 0.6)) emit(smoke, x, 0.02, z, 0.02, rnd(0.08, 0.15), 0, rnd(1.2, 2), 0.02, 0.08, 0.01, hotNow ? 0x5d4037 : 0x9e9e9e);
      }
      // melt cars that drive in
      if (hotNow) for (const c of api.cars()) {
        if (!c.alive || c.flying || c.stuck || Math.abs(c.p.x - l.x) > l.r + 0.03 || Math.abs(c.p.z - l.z) > l.r + 0.03) continue;
        if (Math.hypot(c.p.x - l.x, c.p.z - l.z) > l.r + 0.02) continue;
        c.stuck = true; c.meltT = 0; c.skidT = -1; c.skidYaw = 0;
      }
    }
    // cars melting into the lava: sink, glow, then pop
    sizzleT -= dt;
    for (const c of api.cars()) {
      if (!c.stuck || !c.alive) continue;
      if (c.flying) { c.stuck = false; continue; } // knocked out of the lava just in time
      c.meltT += dt;
      c.p.y = -c.meltT * 0.03;
      api.tintCar(c, _c.copy(c.color).lerp(LAVA, Math.min(1, c.meltT * 1.2)));
      if (Math.random() < 0.6) emit(flames, c.p.x + rnd(-0.02, 0.02), 0.03, c.p.z + rnd(-0.02, 0.02), 0, rnd(0.15, 0.3), 0, rnd(0.3, 0.5), 0.02, 0.004, 0.2, null, 1);
      if (sizzleT <= 0 && near(c.p) < 4) { sizzleT = 0.3; api.noise(0.4, 'highpass', 3500, 1200, 0.1); }
      if (c.meltT > 0.9) {
        for (let n = 0; n < 6; n++) emit(smoke, c.p.x, 0.04, c.p.z, rnd(-0.05, 0.05), rnd(0.2, 0.35), rnd(-0.05, 0.05), rnd(1.4, 2), 0.03, 0.1, 0.01, 0x4e342e);
        api.meltCar(c);
      }
    }
    for (let i = 0; i < LAVA_N; i++) {
      const l = lava[i];
      if (!l) { lavaMesh.setMatrixAt(i, ZERO); lavaRim.setMatrixAt(i, ZERO); continue; }
      const age = LAVA_LIFE - l.life;
      const k = (1 - (1 - l.grow) ** 3) * Math.min(1, l.life / 1.5);
      const wob = 1 + Math.sin(t * 3 + l.seed) * 0.04;
      _m.compose(_p.set(l.x, 0.007, l.z), _q.setFromAxisAngle(UP, l.rot + t * 0.1), _s.set(l.r * k * wob, 1, l.r * k * 0.88 / wob));
      lavaMesh.setMatrixAt(i, _m);
      _m.compose(_p.set(l.x, 0.006, l.z), _q.setFromAxisAngle(UP, l.rot), _s.set(l.r * k * 1.02, 0.25, l.r * k * 0.9));
      lavaRim.setMatrixAt(i, _m);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5 + l.seed * 3);
      if (age < LAVA_HOT_T - 3) _c.copy(LAVA).lerp(LAVA_HOT, pulse * 0.6);
      else if (age < LAVA_HOT_T) _c.copy(LAVA).lerp(CRUST, (age - (LAVA_HOT_T - 3)) / 3 * 0.7);
      else _c.copy(LAVA).lerp(CRUST, 0.7 + Math.min(0.3, (age - LAVA_HOT_T) / 2 * 0.3));
      lavaMesh.setColorAt(i, _c);
    }
    lavaMesh.instanceMatrix.needsUpdate = true; lavaRim.instanceMatrix.needsUpdate = true; lavaMesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 5. rolling dust and rubble piles
  function collapse(b, n, big = false) {
    const cnt = Math.min(big ? 30 : 20, 5 + Math.round(n / 7));
    const hx = b.nx * CS / 2, hz = b.nz * CS / 2;
    for (let k = 0; k < cnt; k++) {
      // start around the base and roll outward, mostly down the streets
      const a = rnd(0, TAU);
      let dx = Math.cos(a), dz = Math.sin(a);
      if (Math.random() < 0.65) { if (Math.abs(dx) > Math.abs(dz)) { dx = Math.sign(dx); dz *= 0.2; } else { dz = Math.sign(dz); dx *= 0.2; } }
      const sp = rnd(0.35, 0.8) * (big ? 1.3 : 1);
      const x = b.x + dx * hx, z = b.z + dz * hz;
      const g = rnd(0.72, 0.88);
      emit(smoke, x, rnd(0.02, 0.1), z, dx * sp, rnd(0.02, 0.1), dz * sp, rnd(2.8, 4.5), rnd(0.045, 0.07), rnd(0.13, 0.21) * (big ? 1.2 : 1), 0.005, _c.setRGB(g, g * 0.95, g * 0.88), 0, 0.7);
    }
    // a rubble pile stays where it fell
    const pieces = Math.min(big ? 40 : 18, Math.ceil(n / (big ? 4 : 6)));
    const h = Math.min(0.16, 0.03 + n * 0.0011);
    for (let k = 0; k < pieces; k++) {
      const u = rnd(-1, 1), v = rnd(-1, 1), d = Math.min(1, Math.hypot(u, v));
      const s = CS * rnd(0.35, 0.8);
      const p = new THREE.Vector3(b.x + u * hx * 1.05, Math.max(s * 0.3, h * (1 - d * d) * rnd(0.4, 1)), b.z + v * hz * 1.05);
      _c.copy(b.color).multiplyScalar(rnd(0.6, 0.95));
      if (Math.random() < 0.35) _c.setRGB(0.55, 0.53, 0.5).multiplyScalar(rnd(0.8, 1.1));
      const slot = rubbleNext; rubbleNext = (rubbleNext + 1) % RUBBLE_N;
      rubble[slot] = { p, s: new THREE.Vector3(s, s * rnd(0.5, 0.9), s * rnd(0.7, 1.1)), q: new THREE.Quaternion().setFromEuler(_e.set(rnd(-0.6, 0.6), rnd(0, TAU), rnd(-0.6, 0.6))), hop: 0, t: 0, grow: 0 };
      rubbleMesh.setColorAt(slot, _c);
    }
    rubbleMesh.instanceColor.needsUpdate = true;
    rubbleDirty = true;
    closeup.drift(_p.set(b.x, 0, b.z), b.color, burning.some((r) => r.b === b)); // if it fell near you: wisps and embers roll past your face
  }
  let rubbleDirty = false;
  function updateRubble(dt) {
    let any = rubbleDirty; rubbleDirty = false;
    for (let i = 0; i < RUBBLE_N; i++) {
      const r = rubble[i]; if (!r) continue;
      const growing = r.grow < 1, hopping = r.hop > 0;
      if (!growing && !hopping && !any) continue;
      if (growing) r.grow = Math.min(1, r.grow + dt * 1.5); // piles build up as the chunks land
      if (hopping) r.hop = Math.max(0, r.hop - dt);
      const g = r.grow < 1 ? Math.max(0, (r.grow - 0.3) / 0.7) : 1;
      const yo = hopping ? Math.abs(Math.sin(r.hop * 26)) * r.hop * 0.06 : 0;
      _m.compose(_p.copy(r.p).setY(r.p.y + yo), r.q, _s.copy(r.s).multiplyScalar(g));
      rubbleMesh.setMatrixAt(i, _m);
      any = true;
    }
    if (any) rubbleMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 6. power outages with sparking wires
  const BLACKOUT_R = 1.9;
  function blackout(plant) {
    const district = api.buildings().filter(o => o !== plant && o.aliveCount > 0 && Math.hypot(o.x - plant.x, o.z - plant.z) < BLACKOUT_R);
    blackouts.push({ x: plant.x, z: plant.z, list: district, t: 0, done: false });
    api.life?.setPower?.(plant.x, plant.z, BLACKOUT_R, false);
    api.popup('BLACKOUT!', _p.set(plant.x, 0.75, plant.z), '#ffd600', 0.6);
    // broken power lines dangle from a few rooftops and the plant itself
    const anchors = [plant, ...district.sort(() => Math.random() - 0.5).slice(0, 4)];
    for (const b of anchors) {
      if (wires.length >= WIRE_N) wires.shift();
      const cx = Math.random() < 0.5 ? 0 : b.nx - 1, cz = Math.random() < 0.5 ? 0 : b.nz - 1;
      let y = b.ny - 1; while (y > 0 && !b.alive[idx(b, cx, y, cz)]) y--;
      const ai = idx(b, cx, y, cz);
      if (!b.alive[ai]) continue;
      const p = new THREE.Vector3(b.x0 + (cx + (cx ? 1.05 : -0.05)) * CS, (y + 1) * CS, b.z0 + (cz + (cz ? 1.05 : -0.05)) * CS);
      wires.push({ b, ai, p, len: Math.min((y + 1) * CS * 0.7, rnd(0.18, 0.32)), ph: rnd(0, TAU), sparkT: rnd(0.2, 1), sw: rnd(0.25, 0.5) });
    }
  }
  function updatePower(dt, t) {
    for (const bo of blackouts) {
      if (bo.done) continue;
      bo.t += dt;
      // the lights flicker... flicker... then go out
      const on = bo.t < 1.4 && Math.sin(bo.t * 38 + Math.sin(bo.t * 11) * 3) > 0.2 - bo.t * 0.4;
      for (const b of bo.list) if (!!b.dark === on) api.setDark(b, !on);
      if (bo.t >= 1.4) { bo.done = true; for (const b of bo.list) api.setDark(b, true); }
    }
    for (let i = 0; i < WIRE_N; i++) {
      const w = wires[i];
      if (!w) { wireMesh.setMatrixAt(i, ZERO); continue; }
      if (!w.b.alive[w.ai]) { wires.splice(i, 1); i--; continue; }
      const sw = Math.sin(t * 2.2 + w.ph) * w.sw;
      _q.setFromEuler(_e.set(sw, 0, Math.cos(t * 1.7 + w.ph) * w.sw * 0.6));
      _m.compose(w.p, _q, _s.set(0.005, w.len, 0.005)); wireMesh.setMatrixAt(i, _m);
      w.sparkT -= dt;
      if (w.sparkT <= 0) {
        w.sparkT = rnd(0.3, 1.3);
        _p.set(0, -w.len, 0).applyQuaternion(_q).add(w.p);
        for (let n = 0; n < 7; n++) api.streak(_p.x, _p.y, _p.z, rnd(-0.9, 0.9), rnd(-0.2, 1.0), rnd(-0.9, 0.9), 0.004, 0.025, rnd(0.25, 0.5), Math.random() < 0.6 ? SPARK_A : SPARK_B, -4, 0.4);
        api.flash(_p, 0x80d8ff, 0.12, 0.12);
        zapT -= 1;
        if (near(_p) < 2.5 && zapT <= 0) { zapT = 2; api.tone('square', rnd(1500, 2200), 300, 0.06, 0.03); api.noise(0.08, 'highpass', 5000, 3000, 0.06); }
      }
    }
    if (zapT < 0) zapT = 0;
    wireMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 7. the tallest tower: big impact + slow motion
  function bigMoment(b) {
    slowT = 0; shake = 1;
    collapse(b, 220, true);
    api.shockwave(b.x, b.z, 2.6, 0xffe0b2);
    api.kickDebris(b.x, b.z, 2.4);
    for (const r of rubble) if (r && Math.hypot(r.p.x - b.x, r.p.z - b.z) < 2.4) r.hop = 0.7;
    api.sfx.boom(); setTimeout(() => api.sfx.rumble(), 250);
    api.banner('TIMBER!!!');
    // rumbling haptics instead of camera shake (VR): strong, then fading pulses
    if (api.rumble) api.rumble('tower'); // a long rolling rumble (haptics.js)
    else { api.buzz(1, 300); [0.25, 0.45, 0.7, 0.95].forEach((d, k) => setTimeout(() => api.buzz(0.8 - k * 0.18, 120), d * 1000)); }
  }
  function updateSlow(rdt) {
    if (slowT < 0) { timeScale = 1; shake = Math.max(0, shake - rdt * 2); return; }
    slowT += rdt;
    // ease into slow motion, hold, ease back out (about 2.2 real seconds)
    if (slowT < 0.15) timeScale = 1 - slowT / 0.15 * 0.75;
    else if (slowT < 1.3) timeScale = 0.25;
    else if (slowT < 2.2) timeScale = 0.25 + (slowT - 1.3) / 0.9 * 0.75;
    else { timeScale = 1; slowT = -1; }
    shake = Math.max(0, shake - rdt * 1.3);
  }

  // ---------------------------------------------------------------- lifecycle
  function update(dt, t, rdt) {
    updateSlow(rdt);
    updateFire(dt); updateIce(dt); updateFrost(dt); updateLaser(dt); updateLava(dt, t); updateRubble(dt); updatePower(dt, t);
    stepPool(flames, dt); stepPool(smoke, dt);
  }
  function reset() {
    burning.length = 0; ice.length = 0; lava.length = 0; wires.length = 0; blackouts.length = 0; hot.length = 0; hotKeys.clear(); lastSeg = null;
    frost.fill(null); segs.fill(null); rubble.fill(null); rubbleNext = frostNext = segNext = 0;
    for (const m of [rubbleMesh, iceMesh, frostMesh, segMesh, lavaMesh, lavaRim, wireMesh]) { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; }
    clearPool(flames); clearPool(smoke); closeup.reset();
    slowT = -1; timeScale = 1; shake = 0;
  }
  return {
    group: root, closeup, update, reset, ignite, extinguish, iceAt, frostAt, laserMark, lavaSplash, collapse, blackout, bigMoment,
    get timeScale() { return timeScale; }, get shake() { return shake; },
    burning, ice, lava, wires, rubble, segs, hot, blackouts,
  };
}
