// Particles: flying blocks, dust, fire, streaks, glow flashes, puffs and confetti. Fixed pools, one draw call each.
import * as THREE from 'three';
import { rnd, pick, v3 } from './util.js';
import { canvasTex, blockMat, ST } from './textures.js';

const _v = v3(), _v2 = v3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const drawn = []; // every pool and sprite, added to the scene by initParticles()
export const initParticles = (scene) => scene.add(...drawn);

// Draw a particle pool only up to its last live slot (nothing at all when it's empty), and upload only that much.
// Slots past the drawn count are always zero on the GPU: a slot is uploaded while it lives and on the frame it dies.
function drawUpTo(mesh, hi, upload = true) {
  const n = hi + 1, prev = mesh.count;
  mesh.count = n; mesh.visible = n > 0;
  if (upload && Math.max(n, prev)) { mesh.instanceMatrix.addUpdateRange(0, Math.max(n, prev) * 16); mesh.instanceMatrix.needsUpdate = true; }
}
function makePool(n, geo, mat, styled = false) {
  if (styled) geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(ST.plain), 1));
  if (styled) geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); // lit-window pick per slot
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, ZERO); mesh.setColorAt(i, _c.set(0xffffff)); }
  mesh.count = 0; mesh.visible = false; // drawUpTo() grows it as particles appear
  drawn.push(mesh);
  return { mesh, n, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), r: new Float32Array(n * 3), w: new Float32Array(n * 3), s: new Float32Array(n), life: new Float32Array(n), max: new Float32Array(n), kind: new Uint8Array(n), bounced: new Uint8Array(n), styled };
}
export const debris = makePool(1400, new THREE.BoxGeometry(1, 1, 1), blockMat, true);
export const dust = makePool(260, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true }));
export const fire = makePool(420, new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
export const GRAV = -4.0; // a little floaty, so things look BIG
let styleDirty = false;

// when the picture is already full (last frame near the triangle budget), sparks, flames and dust thin out by half
let crowded = false, thin = 0;
export const setCrowded = (on) => { crowded = on; };
export function emit(pool, x, y, z, vx, vy, vz, size, life, color, style = ST.plain, kind = 0, spin = 8) {
  if (crowded && pool !== debris && (thin ^= 1)) return -1; // building chunks always fly
  const i = pool.next; pool.next = (pool.next + 1) % pool.n;
  const k = i * 3;
  pool.p[k] = x; pool.p[k + 1] = y; pool.p[k + 2] = z;
  pool.v[k] = vx; pool.v[k + 1] = vy; pool.v[k + 2] = vz;
  pool.r[k] = spin ? rnd(0, 6) : 0; pool.r[k + 1] = spin ? rnd(0, 6) : 0; pool.r[k + 2] = spin ? rnd(0, 6) : 0;
  pool.w[k] = rnd(-spin, spin); pool.w[k + 1] = rnd(-spin, spin); pool.w[k + 2] = rnd(-spin, spin);
  pool.s[i] = size; pool.life[i] = life; pool.max[i] = life; pool.kind[i] = kind; pool.bounced[i] = 0;
  pool.mesh.setColorAt(i, typeof color === 'number' ? _c.set(color) : color);
  pool.mesh.instanceColor.needsUpdate = true;
  if (pool.styled) { pool.mesh.geometry.attributes.aStyle.array[i] = style; styleDirty = true; }
  return i;
}

export function updateDebris(dt) {
  const P = debris; let hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += GRAV * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    const half = P.s[i] * 0.45;
    if (P.p[k + 1] < half) {
      P.p[k + 1] = half;
      const vy = P.v[k + 1];
      if (vy < -0.3) {
        P.v[k + 1] = -vy * 0.3;
        if (!P.bounced[i]) { // a falling chunk breaks loose on impact
          P.bounced[i] = 1;
          const kick = Math.min(-vy, 3) * 0.35;
          P.v[k] += rnd(-kick, kick); P.v[k + 2] += rnd(-kick, kick);
          P.w[k] = rnd(-6, 6); P.w[k + 1] = rnd(-6, 6); P.w[k + 2] = rnd(-6, 6);
        }
      } else P.v[k + 1] = 0;
      P.v[k] *= 0.7; P.v[k + 2] *= 0.7; P.w[k] *= 0.6; P.w[k + 1] *= 0.6; P.w[k + 2] *= 0.6;
    }
    P.r[k] += P.w[k] * dt; P.r[k + 1] += P.w[k + 1] * dt; P.r[k + 2] += P.w[k + 2] * dt;
    const sc = P.s[i] * Math.min(1, P.life[i] / 0.5);
    _q.setFromEuler(_e.set(P.r[k], P.r[k + 1], P.r[k + 2]));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
  if (styleDirty) { P.mesh.geometry.attributes.aStyle.needsUpdate = true; styleDirty = false; }
}
export function updateDust(dt) {
  const P = dust; let hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    P.v[k] *= 0.96; P.v[k + 2] *= 0.96;
    const t = 1 - P.life[i] / P.max[i];
    const sc = P.s[i] * (0.5 + t * 1.2) * Math.min(1, P.life[i] / 0.35);
    _q.setFromEuler(_e.set(P.r[k], P.r[k + 1] + t, 0));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
}
export const FIRE_A = new THREE.Color(0xfff59d), FIRE_B = new THREE.Color(0xff6d00), FIRE_C = new THREE.Color(0xd50000);
export function updateFire(dt) {
  const P = fire;
  let colorDirty = false, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += 0.8 * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.02) { P.p[k + 1] = 0.02; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.3; }
    const t = 1 - P.life[i] / P.max[i];
    if (P.kind[i] === 0) { // fire gradient; other kinds keep their color
      if (t < 0.4) _c.copy(FIRE_A).lerp(FIRE_B, t / 0.4); else _c.copy(FIRE_B).lerp(FIRE_C, (t - 0.4) / 0.6);
      P.mesh.setColorAt(i, _c); colorDirty = true;
    }
    const sc = P.s[i] * (0.6 + t * 1.4) * Math.min(1, P.life[i] / 0.2);
    _q.setFromEuler(_e.set(P.r[k] + t * 3, P.r[k + 1], 0));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
  if (colorDirty) P.mesh.instanceColor.needsUpdate = true;
}

// Streaks: fast, stretched-out additive sparks (breath sparks, embers, droplets). One pool for all breaths.
const streaks = makePool(700, new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
const ZAXIS = v3(0, 0, 1);
export function streak(x, y, z, vx, vy, vz, width, lenK, life, color, grav = 0, drag = 0) {
  const i = emit(streaks, x, y, z, vx, vy, vz, width, life, color, ST.plain, 0, 0); if (i < 0) return;
  const k = i * 3, c = typeof color === 'number' ? _c.set(color) : color;
  streaks.r[k] = c.r; streaks.r[k + 1] = c.g; streaks.r[k + 2] = c.b;
  streaks.w[k] = lenK; streaks.w[k + 1] = grav; streaks.w[k + 2] = drag;
}
export function updateStreaks(dt) {
  const P = streaks; let any = false, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); any = true; continue; }
    const drag = Math.max(0, 1 - P.w[k + 2] * dt);
    P.v[k] *= drag; P.v[k + 1] = P.v[k + 1] * drag + P.w[k + 1] * dt; P.v[k + 2] *= drag;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.01) { P.p[k + 1] = 0.01; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.25; P.v[k] *= 0.5; P.v[k + 2] *= 0.5; }
    const f = Math.min(1, P.life[i] / P.max[i] * 1.6);
    const sp = Math.hypot(P.v[k], P.v[k + 1], P.v[k + 2]) || 1e-4;
    _v2.set(P.v[k] / sp, P.v[k + 1] / sp, P.v[k + 2] / sp);
    _q.setFromUnitVectors(ZAXIS, _v2);
    const w = P.s[i] * (0.4 + 0.6 * f);
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(w, w, Math.max(w, sp * P.w[k])));
    P.mesh.setMatrixAt(i, _m);
    P.mesh.setColorAt(i, _c.setRGB(P.r[k] * f, P.r[k + 1] * f, P.r[k + 2] * f));
    any = true; hi = i;
  }
  drawUpTo(P.mesh, hi, any); if (hi < 0) P.next = 0;
  if (any) P.mesh.instanceColor.needsUpdate = true;
}
// Soft glow sprites: muzzle flare, impact flashes, lava blob halos
const glowTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
export const glowMat = (color, opacity = 1) => new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
const flashes = [];
for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(glowMat(0xffffff)); sp.visible = false; drawn.push(sp); flashes.push({ sp, life: 0, max: 1, size: 1 }); }
let flashIdx = 0;
export function flash(pos, color, size, life = 0.2) {
  const f = flashes[flashIdx]; flashIdx = (flashIdx + 1) % flashes.length;
  f.sp.position.copy(pos); f.sp.material.color.set(color); f.sp.visible = true;
  f.life = f.max = life; f.size = size; f.sp.scale.setScalar(size);
}
export function updateFlashes(dt) {
  for (const f of flashes) {
    if (f.life <= 0) continue;
    f.life -= dt;
    if (f.life <= 0) { f.sp.visible = false; continue; }
    const t = f.life / f.max;
    f.sp.material.opacity = t; f.sp.scale.setScalar(f.size * (1.25 - 0.25 * t));
  }
}
export const muzzle = new THREE.Sprite(glowMat(0xffffff, 0.9)); muzzle.visible = false; drawn.push(muzzle);

export function puff(x, y, z, size, n = 4, color = 0xe8e2d6) {
  for (let i = 0; i < n; i++) emit(dust, x + rnd(-size, size), y + rnd(0, size), z + rnd(-size, size), rnd(-0.3, 0.3), rnd(0.1, 0.35), rnd(-0.3, 0.3), size * rnd(0.6, 1.1), rnd(0.8, 1.4), color);
}
export function confetti(x, y, z, n = 30, spread = 1.5) {
  const cols = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xd500f9, 0xff9100];
  for (let i = 0; i < n; i++) emit(debris, x, y, z, rnd(-spread, spread), rnd(0.5, spread * 1.6), rnd(-spread, spread), rnd(0.015, 0.03), rnd(1.5, 2.5), pick(cols));
}
