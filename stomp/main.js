// KAIJU STOMP: an original WebXR kaiju demolition game.
// Built for Meta Quest (immersive VR + mixed reality), with a mouse/keyboard fallback.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const v3 = () => new THREE.Vector3();
const _v = v3(), _v2 = v3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color();

// ---------------------------------------------------------------- monsters
const MONSTERS = [
  { id: 'gronk', name: 'GRONK', skin: 0x5cb85c, belly: 0xd9f99d, claw: 0xfff8e1, spike: 0x2e7d32, roar: 100 },
  { id: 'zazzra', name: 'ZAZZRA', skin: 0x9b59b6, belly: 0xf5c2ff, claw: 0xfff8e1, spike: 0x5b2c6f, roar: 140 },
  { id: 'blizzorak', name: 'BLIZZORAK', skin: 0x4fc3f7, belly: 0xe1f5fe, claw: 0xffffff, spike: 0x0277bd, roar: 120 },
  { id: 'lavazor', name: 'LAVAZOR', skin: 0xef5350, belly: 0xffcc80, claw: 0x3e2723, spike: 0xffa000, roar: 80 },
];
let monster = MONSTERS[0];
try { const saved = localStorage.getItem('kaiju:monster'); const m = MONSTERS.find(x => x.id === saved); if (m) monster = m; } catch (e) {}

const POWERS = {
  fire: { name: 'FIRE BREATH', emoji: '🔥', color: 0xff7b00, dur: 14, hint: 'Hold the TRIGGER to breathe fire!', deskHint: 'Hold F to breathe fire!' },
  grow: { name: 'MEGA GROW', emoji: '⭐', color: 0xffd600, dur: 16, hint: 'You are ENORMOUS!', deskHint: 'You are ENORMOUS!' },
  thunder: { name: 'THUNDER FISTS', emoji: '⚡', color: 0x40c4ff, dur: 14, hint: 'One punch knocks down a whole building!', deskHint: 'One punch knocks down a whole building!' },
  meteor: { name: 'METEOR STORM', emoji: '☄️', color: 0xff3d00, dur: 7, hint: 'Look out below!', deskHint: 'Look out below!' },
};
const POWER_KEYS = Object.keys(POWERS);

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = 0x9ad7ff;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 16, 45);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 150);
camera.rotation.order = 'YXZ';
const dolly = new THREE.Group();
scene.add(dolly);
dolly.add(camera);
const DESK_EYE = 1.25;
camera.position.set(0, DESK_EYE, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8f5a, 1.8));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(4, 8, 3);
scene.add(sun);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const windowTex = canvasTex(64, 32, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e6e6e6'; g.fillRect(0, h - 4, w, 4);
  for (let i = 0; i < 3; i++) {
    g.fillStyle = '#3d4b6e'; g.fillRect(6 + i * 20, 7, 13, 15);
    g.fillStyle = '#8fb3e8'; g.fillRect(7 + i * 20, 8, 4, 6);
  }
});
const CELL = 0.8;
const roadTex = canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#4b5059'; g.fillRect(0, 0, w, w);
  g.fillStyle = '#d0c9bc'; g.fillRect(22, 22, w - 44, w - 44);
  g.fillStyle = '#bdb5a6'; g.fillRect(30, 30, w - 60, w - 60);
  g.fillStyle = '#ffd54f';
  for (let i = 0; i < w; i += 32) { g.fillRect(i + 4, 0, 16, 2); g.fillRect(i + 4, w - 2, 16, 2); g.fillRect(0, i + 4, 2, 16); g.fillRect(w - 2, i + 4, 2, 16); }
});
roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
const LOT = CELL * (1 - 60 / 256);

const textCache = new Map();
function textTex(text, color = '#ffffff', big = false) {
  const key = text + color + big;
  if (textCache.has(key)) return textCache.get(key);
  const W = big ? 1024 : 512, H = big ? 256 : 128;
  const t = canvasTex(W, H, (g) => {
    let size = big ? 150 : 84;
    g.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`;
    while (g.measureText(text).width > W - 40 && size > 20) { size -= 6; g.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = '#1a1a1a';
    g.strokeText(text, W / 2, H / 2 + 4);
    g.fillStyle = color; g.fillText(text, W / 2, H / 2 + 4);
  });
  textCache.set(key, t);
  return t;
}
function emojiTex(emoji) {
  return canvasTex(128, 128, (g) => { g.font = '96px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 72); });
}

// ---------------------------------------------------------------- scenery (hidden in mixed reality)
const scenery = new THREE.Group();
scene.add(scenery);
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ color: 0x7cc46a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
  scenery.add(ground);
  const hillMat = new THREE.MeshLambertMaterial({ color: 0x5aa65a, flatShading: true });
  const snowMat = new THREE.MeshLambertMaterial({ color: 0x9db8c9, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd(-0.1, 0.1), r = rnd(30, 42), h = rnd(4, 11);
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rnd(5, 9), h, 6), i % 3 ? hillMat : snowMat);
    hill.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
    scenery.add(hill);
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 4; j++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(0.8, 1.6), 0), cloudMat); p.position.set(j * 1.2 - 1.8, rnd(-0.3, 0.3), rnd(-0.5, 0.5)); cl.add(p); }
    const a = rnd(0, Math.PI * 2), r = rnd(12, 30);
    cl.position.set(Math.cos(a) * r, rnd(7, 13), Math.sin(a) * r);
    cl.userData.spin = rnd(0.004, 0.01);
    scenery.add(cl);
  }
}

// ---------------------------------------------------------------- city
const city = new THREE.Group();
scene.add(city);
const COLORS = ['#f4a259', '#f7d6a0', '#8ecae6', '#bde0fe', '#ffafcc', '#cdb4db', '#a8dadc', '#e9c46a', '#f1faee', '#ffd6a5', '#caffbf', '#fdffb6', '#90be6d', '#f28482'];
const FH = 0.11; // floor height (meters)
let buildings = [], trees = [];
let floorMesh, roofMesh, treeTop, treeTrunk, plate;
let totalFloors = 1, destroyedFloors = 0, citySize = 10, cityHalf = 5;
const dirty = new Set();
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const floorMat = new THREE.MeshLambertMaterial({ map: windowTex });
const roofMat = new THREE.MeshLambertMaterial({});
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function clearCity() {
  for (const o of [floorMesh, roofMesh, treeTop, treeTrunk, plate]) { if (o) { city.remove(o); o.dispose?.(); } }
  buildings = []; trees = []; dirty.clear();
}

function buildCity(level) {
  clearCity();
  const R = mulberry32(level * 9973 + 17);
  const N = Math.min(12 + level * 2, 18);
  citySize = N * CELL; cityHalf = citySize / 2;
  const maxF = Math.min(8 + level * 2, 16);
  plate = new THREE.Mesh(new THREE.PlaneGeometry(citySize, citySize), new THREE.MeshLambertMaterial({ map: roadTex }));
  roadTex.repeat.set(N, N);
  plate.rotation.x = -Math.PI / 2; plate.position.y = 0.002;
  city.add(plate);

  const treeSpots = [];
  for (let gx = 0; gx < N; gx++) for (let gz = 0; gz < N; gz++) {
    const cx = -cityHalf + (gx + 0.5) * CELL, cz = -cityHalf + (gz + 0.5) * CELL;
    const dist = Math.hypot(cx, cz);
    if (dist < 1.1) continue; // spawn plaza
    const r = R();
    const downtown = 1 - clamp(Math.abs(dist - cityHalf * 0.5) / (cityHalf * 0.6), 0, 1);
    const floorsFor = (bonus) => clamp(Math.round(2 + Math.pow(R(), 1.4) * (maxF - 3) * (0.45 + downtown * 0.75) + bonus), 2, maxF);
    const addB = (x, z, w, d, f) => buildings.push({ x, z, w, d, max: f, floors: f, fh: FH, color: COLORS[(R() * COLORS.length) | 0], sag: 0, sagFrom: 0, sagV: 0, hitT: [0, 0], walkT: 0, setback: f >= 9 && R() < 0.6 });
    if (r < 0.1) {
      const n = 2 + ((R() * 3) | 0);
      for (let i = 0; i < n; i++) treeSpots.push([cx + (R() - 0.5) * LOT * 0.8, cz + (R() - 0.5) * LOT * 0.8, 0.8 + R() * 0.6]);
    } else if (r < 0.5) {
      const w = LOT * (0.7 + R() * 0.28), d = LOT * (0.7 + R() * 0.28);
      addB(cx, cz, w, d, floorsFor(2));
    } else {
      const q = LOT / 2;
      for (let i = 0; i < 4; i++) {
        const ox = (i % 2 ? 0.5 : -0.5) * q, oz = (i < 2 ? 0.5 : -0.5) * q;
        if (R() < 0.85) addB(cx + ox, cz + oz, q * (0.75 + R() * 0.2), q * (0.75 + R() * 0.2), floorsFor(0));
        else treeSpots.push([cx + ox, cz + oz, 0.7 + R() * 0.5]);
      }
    }
  }
  let count = 0;
  for (const b of buildings) { b.base = count; count += b.max; }
  totalFloors = count; destroyedFloors = 0;
  floorMesh = new THREE.InstancedMesh(unitBox, floorMat, count);
  roofMesh = new THREE.InstancedMesh(unitBox, roofMat, buildings.length);
  for (const m of [floorMesh, roofMesh]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; city.add(m); }
  buildings.forEach((b, i) => {
    b.i = i;
    _c.set(b.color);
    for (let j = 0; j < b.max; j++) { _c.set(b.color).offsetHSL(0, 0, (j % 2) * -0.025); floorMesh.setColorAt(b.base + j, _c); }
    _c.set(b.color).multiplyScalar(0.55); roofMesh.setColorAt(i, _c);
    writeBuilding(b);
  });
  floorMesh.instanceColor.needsUpdate = true; roofMesh.instanceColor.needsUpdate = true;

  // trees
  treeTop = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.18, 6).translate(0, 0.17, 0), new THREE.MeshLambertMaterial({ color: 0x3f9b4a, flatShading: true }), Math.max(treeSpots.length, 1));
  treeTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.015, 0.08, 5).translate(0, 0.04, 0), new THREE.MeshLambertMaterial({ color: 0x8d5a3b }), Math.max(treeSpots.length, 1));
  treeSpots.forEach(([x, z, s], i) => {
    trees.push({ x, z, s, alive: true, i });
    _m.makeScale(s, s, s).setPosition(x, 0, z);
    treeTop.setMatrixAt(i, _m); treeTrunk.setMatrixAt(i, _m);
  });
  if (!treeSpots.length) { treeTop.setMatrixAt(0, ZERO); treeTrunk.setMatrixAt(0, ZERO); }
  for (const m of [treeTop, treeTrunk]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); city.add(m); }
}

function writeBuilding(b) {
  for (let j = 0; j < b.max; j++) {
    if (j < b.floors) {
      let s = 1;
      if (b.setback) s = j >= b.max * 0.85 ? 0.62 : j >= b.max * 0.6 ? 0.82 : 1;
      const y = j * b.fh + (j >= b.sagFrom ? b.sag : 0);
      _m.makeScale(b.w * s, b.fh * 0.985, b.d * s).setPosition(b.x, y, b.z);
      floorMesh.setMatrixAt(b.base + j, _m);
    } else floorMesh.setMatrixAt(b.base + j, ZERO);
  }
  if (b.floors > 0) {
    const top = b.floors * b.fh + (b.floors > b.sagFrom ? b.sag : 0);
    const j = b.floors - 1;
    const s = b.setback ? (j >= b.max * 0.85 ? 0.62 : j >= b.max * 0.6 ? 0.82 : 1) : 1;
    _m.makeScale(b.w * s * 1.06, 0.022, b.d * s * 1.06).setPosition(b.x, top, b.z);
  } else {
    _m.makeScale(b.w * 1.15, 0.035, b.d * 1.15).setPosition(b.x, 0, b.z);
  }
  roofMesh.setMatrixAt(b.i, _m);
}

function buildingHeight(b) { return b.floors * b.fh; }

// ---------------------------------------------------------------- particles
function makePool(n, geo, mat) {
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, ZERO); mesh.setColorAt(i, _c.set(0xffffff)); }
  scene.add(mesh);
  return { mesh, n, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), r: new Float32Array(n * 3), w: new Float32Array(n * 3), s: new Float32Array(n), life: new Float32Array(n), max: new Float32Array(n), alive: 0 };
}
const debris = makePool(900, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: windowTex }));
const dust = makePool(260, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true }));
const fire = makePool(360, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
const GRAV = -4.0; // a little floaty, so things look BIG

function emit(pool, x, y, z, vx, vy, vz, size, life, color) {
  const i = pool.next; pool.next = (pool.next + 1) % pool.n;
  const k = i * 3;
  pool.p[k] = x; pool.p[k + 1] = y; pool.p[k + 2] = z;
  pool.v[k] = vx; pool.v[k + 1] = vy; pool.v[k + 2] = vz;
  pool.r[k] = rnd(0, 6); pool.r[k + 1] = rnd(0, 6); pool.r[k + 2] = rnd(0, 6);
  pool.w[k] = rnd(-8, 8); pool.w[k + 1] = rnd(-8, 8); pool.w[k + 2] = rnd(-8, 8);
  pool.s[i] = size; pool.life[i] = life; pool.max[i] = life;
  pool.mesh.setColorAt(i, _c.set(color));
  pool.mesh.instanceColor.needsUpdate = true;
}

function updateDebris(dt) {
  const P = debris;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += GRAV * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    const half = P.s[i] * 0.4;
    if (P.p[k + 1] < half) {
      P.p[k + 1] = half;
      if (P.v[k + 1] < -0.3) P.v[k + 1] *= -0.35; else P.v[k + 1] = 0;
      P.v[k] *= 0.7; P.v[k + 2] *= 0.7; P.w[k] *= 0.6; P.w[k + 1] *= 0.6; P.w[k + 2] *= 0.6;
    }
    P.r[k] += P.w[k] * dt; P.r[k + 1] += P.w[k + 1] * dt; P.r[k + 2] += P.w[k + 2] * dt;
    const sc = P.s[i] * Math.min(1, P.life[i] / 0.5);
    _q.setFromEuler(_e.set(P.r[k], P.r[k + 1], P.r[k + 2]));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc * 0.8, sc));
    P.mesh.setMatrixAt(i, _m);
  }
  P.mesh.instanceMatrix.needsUpdate = true;
}
function updateDust(dt) {
  const P = dust;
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
    P.mesh.setMatrixAt(i, _m);
  }
  P.mesh.instanceMatrix.needsUpdate = true;
}
const FIRE_A = new THREE.Color(0xfff59d), FIRE_B = new THREE.Color(0xff6d00), FIRE_C = new THREE.Color(0xd50000);
function updateFire(dt) {
  const P = fire;
  let colorDirty = false;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += 0.8 * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.02) { P.p[k + 1] = 0.02; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.3; }
    const t = 1 - P.life[i] / P.max[i];
    if (P.max[i] < 5) { // fire (confetti uses long lives and keeps its color)
      if (t < 0.4) _c.copy(FIRE_A).lerp(FIRE_B, t / 0.4); else _c.copy(FIRE_B).lerp(FIRE_C, (t - 0.4) / 0.6);
      P.mesh.setColorAt(i, _c); colorDirty = true;
    }
    const sc = P.s[i] * (0.6 + t * 1.4) * Math.min(1, P.life[i] / 0.2);
    _q.setFromEuler(_e.set(P.r[k] + t * 3, P.r[k + 1], 0));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m);
  }
  P.mesh.instanceMatrix.needsUpdate = true;
  if (colorDirty) P.mesh.instanceColor.needsUpdate = true;
}

function puff(x, y, z, size, n = 4, color = 0xe8e2d6) {
  for (let i = 0; i < n; i++) emit(dust, x + rnd(-size, size), y + rnd(0, size), z + rnd(-size, size), rnd(-0.3, 0.3), rnd(0.1, 0.35), rnd(-0.3, 0.3), size * rnd(0.6, 1.1), rnd(0.8, 1.4), color);
}
function confetti(x, y, z, n = 30, spread = 1.5) {
  const cols = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xd500f9, 0xff9100];
  for (let i = 0; i < n; i++) emit(debris, x, y, z, rnd(-spread, spread), rnd(0.5, spread * 1.6), rnd(-spread, spread), rnd(0.015, 0.03), rnd(1.5, 2.5), pick(cols));
}

// ---------------------------------------------------------------- popups & banners
const popups = [];
for (let i = 0; i < 14; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  sp.renderOrder = 999; sp.visible = false; scene.add(sp);
  popups.push({ sp, life: 0, max: 1, base: 1 });
}
let popIdx = 0;
function popup(text, pos, size = 0.3, color = '#ffffff', life = 1.0) {
  const p = popups[popIdx]; popIdx = (popIdx + 1) % popups.length;
  p.sp.material.map = textTex(text, color); p.sp.material.needsUpdate = true;
  p.sp.position.copy(pos); p.sp.visible = true; p.life = life; p.max = life; p.base = size;
  p.sp.scale.set(size, size / 4, 1);
}
const banner = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
banner.renderOrder = 1000; banner.visible = false; scene.add(banner);
const subBanner = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
subBanner.renderOrder = 1000; subBanner.visible = false; scene.add(subBanner);
let bannerLife = 0;
function showBanner(text, color = '#ffd600', sub = '', subColor = '#ffffff', life = 2.6) {
  const s = scale();
  camera.getWorldPosition(_v); camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
  banner.position.copy(_v).addScaledVector(_v2, 1.6 * s); banner.position.y = _v.y + 0.18 * s;
  banner.material.map = textTex(text, color, true); banner.material.needsUpdate = true;
  banner.scale.set(1.3 * s, 0.325 * s, 1); banner.visible = true;
  subBanner.visible = !!sub;
  if (sub) {
    subBanner.position.copy(banner.position); subBanner.position.y -= 0.25 * s;
    subBanner.material.map = textTex(sub, subColor, true); subBanner.material.needsUpdate = true;
    subBanner.scale.set(1.1 * s, 0.275 * s, 1);
  }
  bannerLife = life;
}
function updatePopups(dt) {
  for (const p of popups) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; continue; }
    const t = 1 - p.life / p.max;
    p.sp.position.y += dt * 0.25 * scale();
    const pop = t < 0.15 ? 0.6 + t / 0.15 * 0.5 : 1.1 - Math.min(0.1, (t - 0.15));
    p.sp.scale.set(p.base * pop, p.base * pop / 4, 1);
    p.sp.material.opacity = Math.min(1, p.life / 0.3);
  }
  if (bannerLife > 0) {
    bannerLife -= dt;
    const o = Math.min(1, bannerLife / 0.4);
    banner.material.opacity = o; subBanner.material.opacity = o;
    if (bannerLife <= 0) { banner.visible = false; subBanner.visible = false; }
  }
}

// ---------------------------------------------------------------- audio
let actx = null, master = null, noiseBuf = null, fireGain = null;
function initAudio() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = actx.createDynamicsCompressor();
    master = actx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // looping fire whoosh, silent until used
    const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.7;
    fireGain = actx.createGain(); fireGain.gain.value = 0;
    src.connect(bp); bp.connect(fireGain); fireGain.connect(master); src.start();
  } catch (e) { actx = null; }
}
function noiseHit(dur, type, f0, f1, gain, q = 1) {
  if (!actx) return;
  const t = actx.currentTime;
  const src = actx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = rnd(0.8, 1.2);
  const f = actx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, rnd(0, 1)); src.stop(t + dur + 0.05);
}
function tone(type, f0, f1, dur, gain, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
let lastCrash = 0;
const sfx = {
  crash(power = 1) {
    if (!actx || actx.currentTime - lastCrash < 0.045) return; lastCrash = actx.currentTime;
    noiseHit(0.35 + power * 0.15, 'lowpass', 2400, 300, 0.45 * Math.min(power, 2));
    tone('sine', 120, 40, 0.25, 0.5 * Math.min(power, 1.5));
    if (Math.random() < 0.5) noiseHit(0.12, 'highpass', 3000, 2000, 0.12); // glassy tinkle
  },
  boom() { noiseHit(1.3, 'lowpass', 900, 60, 0.9); tone('sine', 70, 28, 1.0, 0.9); },
  step() { tone('sine', 70, 35, 0.18, 0.5); noiseHit(0.12, 'lowpass', 400, 100, 0.2); },
  pop() { tone('sine', 500, 1300, 0.12, 0.3); },
  splat() { noiseHit(0.25, 'bandpass', 1400, 400, 0.6, 2); tone('sine', 300, 90, 0.25, 0.3); },
  power() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.16, 0.25, i * 0.07)); },
  fanfare() { [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone('square', f, f, i === 5 ? 0.6 : 0.14, 0.12, [0, 0.12, 0.24, 0.36, 0.56, 0.72][i])); },
  heli() { tone('sawtooth', 300, 60, 0.6, 0.15); noiseHit(0.4, 'bandpass', 2000, 300, 0.3, 3); },
  zap() { noiseHit(0.15, 'highpass', 4000, 1500, 0.25); tone('square', 1200, 200, 0.12, 0.08); },
  roar() {
    if (!actx) return;
    const t = actx.currentTime, base = monster.roar;
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.12); g.gain.setValueAtTime(0.5, t + 0.9); g.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1600, t + 0.3); lp.frequency.linearRampToValueAtTime(450, t + 1.6);
    const ws = actx.createWaveShaper(); const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3); } ws.curve = curve;
    lp.connect(ws); ws.connect(g); g.connect(master);
    for (const det of [0, 7, -5]) {
      const o = actx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 1.1 + det, t); o.frequency.linearRampToValueAtTime(base * 1.4 + det, t + 0.25); o.frequency.exponentialRampToValueAtTime(base * 0.6, t + 1.6);
      const lfo = actx.createOscillator(); lfo.frequency.value = 11 + det; const lg = actx.createGain(); lg.gain.value = base * 0.08;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 1.8);
      o.connect(lp); o.start(t); o.stop(t + 1.8);
    }
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 1;
    const ng = actx.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.35, t + 0.1); ng.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    src.connect(bp); bp.connect(ng); ng.connect(master); src.start(t); src.stop(t + 1.6);
  },
};

// ---------------------------------------------------------------- monster body: claws, feet, tail
function lambert(color) { return new THREE.MeshLambertMaterial({ color, flatShading: true }); }
function makeClaw(left) {
  const g = new THREE.Group();
  const skin = lambert(monster.skin), claw = lambert(monster.claw), spike = lambert(monster.spike);
  const fist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), skin); fist.scale.set(1.05, 0.85, 1.2); fist.position.z = -0.01; g.add(fist);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.24, 7), skin); arm.rotation.x = Math.PI / 2; arm.position.z = 0.13; g.add(arm);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.075, 5), claw);
    c.rotation.x = -Math.PI / 2 - 0.35; c.position.set((i - 1) * 0.03, -0.015, -0.075); g.add(c);
  }
  const th = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.06, 5), claw); th.rotation.set(-Math.PI / 2, 0, 0.9); th.position.set(-0.055, -0.01, -0.035); g.add(th);
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 4), spike); s.position.set(0, 0.05 - i * 0.002, -0.005 + i * 0.065); s.rotation.x = 0.4; g.add(s); }
  const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.visible = false; g.add(glow); g.userData.glow = glow;
  const tip = new THREE.Object3D(); tip.position.set(0, -0.005, -0.055); g.add(tip); g.userData.tip = tip;
  if (left) g.scale.x = -1;
  return g;
}
function makeFoot() {
  const g = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), lambert(monster.skin)); sole.scale.set(1, 0.45, 1.45); sole.position.y = 0.04; g.add(sole);
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 5), lambert(monster.claw)); c.rotation.x = -Math.PI / 2; c.position.set((i - 1) * 0.05, 0.03, -0.14); g.add(c); }
  return g;
}
function makeTail() {
  const g = new THREE.Group(); const segs = [];
  let parent = g;
  for (let i = 0; i < 6; i++) {
    const r = 0.11 - i * 0.016;
    const seg = new THREE.Group();
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), lambert(monster.skin)); m.scale.set(1, 0.9, 1.6); seg.add(m);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 0.4, r * 0.9, 4), lambert(monster.spike)); sp.position.y = r * 0.8; seg.add(sp);
    seg.position.set(0, i ? -0.01 : 0, i ? r * 2.1 : 0);
    parent.add(seg); segs.push(seg); parent = seg;
  }
  g.userData.segs = segs;
  return g;
}
const body = new THREE.Group(); dolly.add(body);
let feet = [], tail = null;
const hands = [];
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i);
  dolly.add(grip);
  const h = { i, grip, src: null, side: i ? 'left' : 'right', xrClaw: null, deskClaw: null, local: v3(), prevLocal: v3(), vel: v3(), world: v3(), speed: 0, ready: false, btn: [], punch: -1, downT: -10 };
  grip.addEventListener('connected', (e) => { h.src = e.data; h.side = e.data.handedness || h.side; h.ready = true; rebuildMonster(); });
  grip.addEventListener('disconnected', () => { h.src = null; h.ready = false; });
  hands.push(h);
}
const deskRig = new THREE.Group(); camera.add(deskRig);

function rebuildMonster() {
  for (const h of hands) {
    if (h.xrClaw) h.grip.remove(h.xrClaw);
    if (h.deskClaw) deskRig.remove(h.deskClaw);
    const left = h.side === 'left';
    h.xrClaw = makeClaw(left); h.grip.add(h.xrClaw);
    h.deskClaw = makeClaw(left); deskRig.add(h.deskClaw);
    h.deskClaw.position.set(left ? -0.2 : 0.2, -0.2, -0.38);
    h.deskClaw.rotation.set(0.15, left ? -0.25 : 0.25, 0);
  }
  for (const f of feet) body.remove(f);
  if (tail) body.remove(tail);
  feet = [makeFoot(), makeFoot()];
  feet[0].position.set(-0.11, 0, -0.02); feet[1].position.set(0.11, 0, -0.02);
  feet.forEach(f => body.add(f));
  tail = makeTail(); tail.position.set(0, 0.3, 0.22); body.add(tail);
}
rebuildMonster();

// splat overlay (camera-locked, used in VR and desktop)
const splatTex = canvasTex(256, 256, (g) => {
  g.fillStyle = '#ff6fb5';
  for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(rnd(30, 226), rnd(30, 226), rnd(14, 46), 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#ffffff'; g.globalAlpha = 0.5;
  for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(rnd(40, 216), rnd(40, 216), rnd(4, 10), 0, Math.PI * 2); g.fill(); }
});
const splat = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: splatTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
splat.position.z = -0.22; splat.renderOrder = 1001; splat.visible = false; camera.add(splat);
let splatT = 0;

// wrist HUD
const wristCanvas = document.createElement('canvas'); wristCanvas.width = 512; wristCanvas.height = 256;
const wristTex = new THREE.CanvasTexture(wristCanvas); wristTex.colorSpace = THREE.SRGBColorSpace;
const wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ map: wristTex, transparent: true }));
wrist.position.set(0, 0.055, 0.13); wrist.rotation.x = -1.0;
let wristT = 0;
function drawWrist() {
  const g = wristCanvas.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(20,20,30,0.85)'; g.beginPath(); g.roundRect(4, 4, 504, 248, 30); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#' + new THREE.Color(monster.skin).getHexString(); g.stroke();
  g.fillStyle = '#fff'; g.font = '900 40px system-ui, sans-serif'; g.textBaseline = 'top';
  g.fillText(`${monster.name}  ·  LV ${level}`, 26, 20);
  g.font = '900 54px system-ui, sans-serif'; g.fillStyle = '#ffd600'; g.fillText(score.toLocaleString(), 26, 68);
  const pct = destroyedFloors / totalFloors;
  g.fillStyle = '#444'; g.fillRect(26, 140, 460, 30);
  g.fillStyle = '#ff6d00'; g.fillRect(26, 140, 460 * Math.min(1, pct / WIN_PCT), 30);
  g.fillStyle = '#fff'; g.font = '800 24px system-ui, sans-serif'; g.fillText(`CITY SMASHED ${Math.round(Math.min(1, pct / WIN_PCT) * 100)}%`, 34, 143);
  g.font = '800 34px system-ui, sans-serif'; let x = 26;
  for (const k of POWER_KEYS) if (active[k] > 0) { g.fillText(`${POWERS[k].emoji}${Math.ceil(active[k])}`, x, 192); x += 120; }
  wristTex.needsUpdate = true;
}

// ---------------------------------------------------------------- game state
const WIN_PCT = 0.6;
let state = 'menu'; // menu | play | celebrate
let mode = 'desk'; // desk | vr | ar
let level = 1, score = 0, combo = 0, comboT = 0, lastMult = 1, popT = 0, celebrateT = 0;
const active = { fire: 0, grow: 0, thunder: 0, meteor: 0 };
let targetScale = 1;
const scale = () => dolly.scale.x;

function addScore(pts, pos, word) {
  combo++; comboT = 2.0;
  const mult = Math.min(1 + Math.floor(combo / 6), 9);
  score += pts * mult;
  if (mult > lastMult) { popup(`COMBO x${mult}!`, _v.copy(pos).add(_v2.set(0, 0.25 * scale(), 0)), 0.45 * scale(), '#ffea00', 1.2); }
  lastMult = mult;
  if (word && popT <= 0) { popup(word, pos, 0.32 * scale(), pick(['#ffffff', '#ffea00', '#ff9100', '#80d8ff']), 0.9); popT = 0.22; }
}

// ---------------------------------------------------------------- smashing
function smashFloors(b, k, n, dir, power) {
  if (b.floors <= 0) return 0;
  k = clamp(k, 0, b.floors - 1);
  n = Math.min(n, b.floors - k);
  if (n <= 0) return 0;
  for (let j = 0; j < n; j++) {
    const y = (k + j) * b.fh + b.fh * 0.5;
    const chunks = power > 1.5 ? 4 : 3;
    for (let c = 0; c < chunks; c++) {
      const sz = Math.min(b.w, b.d) * rnd(0.25, 0.42);
      emit(debris, b.x + rnd(-b.w, b.w) * 0.35, y, b.z + rnd(-b.d, b.d) * 0.35,
        dir.x * rnd(0.4, 1.3) * power + rnd(-0.6, 0.6), rnd(0.6, 1.8) * Math.min(power, 1.8), dir.z * rnd(0.4, 1.3) * power + rnd(-0.6, 0.6),
        sz, rnd(2.2, 3.4), _c.set(b.color).offsetHSL(0, 0, rnd(-0.08, 0.05)).getHex());
    }
    puff(b.x, y, b.z, Math.min(b.w, b.d) * 0.35, 1);
  }
  const above = b.floors - (k + n);
  b.floors -= n;
  if (above > 0) { b.sagFrom = b.sag > 0 ? Math.min(b.sagFrom, k) : k; b.sag += n * b.fh; b.sagV = 0; }
  destroyedFloors += n;
  dirty.add(b);
  const pos = _v.set(b.x, (k + 0.5) * b.fh, b.z).clone();
  addScore(10 * n, pos, pick(['SMASH!', 'CRASH!', 'BAM!', 'KABLAM!', 'CRUNCH!', 'POW!', 'WHAM!', 'BOOM!']));
  sfx.crash(power);
  if (b.floors === 0) {
    puff(b.x, 0.05, b.z, Math.max(b.w, b.d) * 0.5, 7);
    addScore(100, _v.set(b.x, 0.3, b.z).clone(), null);
    _c.set(0x9e9384); roofMesh.setColorAt(b.i, _c); roofMesh.instanceColor.needsUpdate = true;
  }
  return n;
}
function demolish(b, dir, power = 2.2) {
  if (b.floors <= 0) return;
  smashFloors(b, 0, b.floors, dir, power);
  popup(pick(['KA-BOOM!', 'TIMBER!', 'MEGA SMASH!', 'KERRUNCH!']), _v.set(b.x, 0.5 * scale(), b.z).clone(), 0.5 * scale(), '#ff9100', 1.1);
}

function sphereHitsBuilding(x, y, z, r, b) {
  if (b.floors <= 0) return false;
  const hx = b.w / 2, hz = b.d / 2;
  const dx = Math.max(b.x - hx - x, 0, x - (b.x + hx));
  const dz = Math.max(b.z - hz - z, 0, z - (b.z + hz));
  if (dx > r || dz > r) return false;
  const dy = Math.max(-y, 0, y - buildingHeight(b) - (b.sag > 0 ? b.sag : 0));
  return dx * dx + dy * dy + dz * dz < r * r;
}
function pointInBuilding(p) {
  for (const b of buildings) {
    if (b.floors <= 0) continue;
    if (Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2 && p.y >= 0 && p.y < buildingHeight(b)) return b;
  }
  return null;
}

// ---------------------------------------------------------------- helicopters & foam balls
const helis = [];
function makeHeli() {
  const g = new THREE.Group();
  const col = pick([0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb, 0xff9100]);
  const bodyM = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), lambert(col)); bodyM.scale.set(1, 0.9, 1.5); g.add(bodyM);
  const glass = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 1), lambert(0xb3e5fc)); glass.position.set(0, 0.012, -0.05); g.add(glass);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.13), lambert(col)); boom.position.set(0, 0.01, 0.11); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.04, 0.025), lambert(0xffffff)); fin.position.set(0, 0.03, 0.17); g.add(fin);
  const rotor = new THREE.Group(); rotor.position.y = 0.06; g.add(rotor);
  for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.016), lambert(0x333333)); bl.rotation.y = i * Math.PI / 2; rotor.add(bl); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03), lambert(0x333333)); mast.position.y = 0.045; g.add(mast);
  for (const sx of [-1, 1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.11), lambert(0x333333)); sk.position.set(sx * 0.035, -0.055, 0); g.add(sk); }
  scene.add(g);
  return { g, rotor, ang: rnd(0, Math.PI * 2), rad: rnd(1.4, 2.6), hgt: rnd(0.95, 1.35), spd: rnd(0.25, 0.45) * (Math.random() < 0.5 ? 1 : -1), shootT: rnd(3, 6), alive: true, falling: false, vel: v3(), spin: 0, stun: 0, respawn: 0, bob: rnd(0, 6) };
}
function resetHeli(h, far = true) {
  h.alive = true; h.falling = false; h.stun = 0; h.g.visible = true; h.g.rotation.set(0, 0, 0);
  h.ang = rnd(0, Math.PI * 2); h.rad = rnd(1.4, 2.6); h.hgt = rnd(0.95, 1.35);
  camera.getWorldPosition(_v);
  const r = far ? 7 : h.rad;
  h.g.position.set(_v.x + Math.cos(h.ang) * r, h.hgt * 1.5, _v.z + Math.sin(h.ang) * r);
  h.shootT = rnd(4, 7);
}
const balls = [];
const ballMat = new THREE.MeshLambertMaterial({ color: 0xff6fb5, emissive: 0x551133 });
for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 1), ballMat); m.visible = false; scene.add(m); balls.push({ m, vel: v3(), life: 0 }); }
function shootBall(from, to) {
  const b = balls.find(x => x.life <= 0); if (!b) return;
  b.m.position.copy(from); b.vel.copy(to).sub(from).normalize().multiplyScalar(1.0 + level * 0.08);
  b.life = 6; b.m.visible = true;
  tone('square', 900, 500, 0.08, 0.05);
}
function knockHeli(h, vel) {
  if (!h.alive || h.falling) return;
  h.falling = true; h.vel.copy(vel).multiplyScalar(0.6); h.vel.y = Math.max(h.vel.y, 0.6); h.spin = rnd(8, 14);
  sfx.heli(); addScore(300, h.g.position.clone(), 'SWAT!');
}

// ---------------------------------------------------------------- power-up orbs & meteors
const orbs = [];
function spawnOrb() {
  const key = pick(POWER_KEYS), P = POWERS[key];
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 2), new THREE.MeshBasicMaterial({ color: P.color, transparent: true, opacity: 0.45, depthWrite: false }));
  g.add(shell);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  g.add(ring);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(P.emoji), transparent: true, depthWrite: false })); icon.scale.set(0.12, 0.12, 1); g.add(icon);
  const s = scale();
  camera.getWorldPosition(_v); camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
  const a = Math.atan2(_v2.z, _v2.x) + rnd(-1.1, 1.1), r = rnd(0.9, 1.8) * s;
  const eye = mode === 'desk' ? DESK_EYE : Math.max(0.9, (_v.y - dolly.position.y) / s);
  g.position.set(_v.x + Math.cos(a) * r, eye * 0.8 * s, _v.z + Math.sin(a) * r);
  g.scale.setScalar(s);
  g.userData = { key, ring, t: 0, baseY: g.position.y, life: 25 };
  scene.add(g); orbs.push(g);
  tone('sine', 1200, 1800, 0.2, 0.08);
}
function collectOrb(o) {
  const { key } = o.userData; const P = POWERS[key];
  scene.remove(o); orbs.splice(orbs.indexOf(o), 1);
  sfx.power();
  confetti(o.position.x, o.position.y, o.position.z, 25, 0.8);
  active[key] = P.dur;
  showBanner(P.name + '!', '#' + new THREE.Color(P.color).getHexString(), mode === 'desk' ? P.deskHint : P.hint);
  if (key === 'grow') targetScale = 2.2;
  if (key === 'meteor') meteorTimer = 0;
  for (const h of hands) buzz(h, 0.8, 120);
}
const meteors = [];
const meteorRock = lambert(0x5d4037);
const meteorGlow = new THREE.MeshBasicMaterial({ color: 0xff6d00, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
let meteorTimer = 0;
function spawnMeteor() {
  camera.getWorldPosition(_v);
  const near = buildings.filter(b => b.floors > 0 && Math.hypot(b.x - _v.x, b.z - _v.z) < 5 * scale() && Math.hypot(b.x - _v.x, b.z - _v.z) > 0.6);
  if (!near.length) return;
  const b = pick(near);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), meteorRock));
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), meteorGlow));
  const from = new THREE.Vector3(b.x + rnd(-3, 3), 9, b.z + rnd(-3, 3));
  g.position.copy(from); scene.add(g);
  meteors.push({ g, from, to: new THREE.Vector3(b.x, buildingHeight(b), b.z), t: 0, dur: rnd(1.0, 1.5) });
  tone('sawtooth', 1600, 200, 1.1, 0.05);
}
function meteorImpact(p) {
  sfx.boom();
  const dir = v3();
  for (const b of buildings) {
    if (b.floors <= 0) continue;
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d < 0.6) { dir.set(b.x - p.x, 0, b.z - p.z).normalize(); demolish(b, dir, 2.5); }
  }
  for (let i = 0; i < 14; i++) emit(fire, p.x, p.y + 0.05, p.z, rnd(-1.5, 1.5), rnd(0.5, 2), rnd(-1.5, 1.5), rnd(0.04, 0.08), rnd(0.4, 0.8), 0xffffff);
  puff(p.x, 0.1, p.z, 0.25, 6, 0x8d8d8d);
  shockwave(p.x, p.z, 0.9, 0xff9100);
}

// shockwave rings (ground pound, meteors, roar)
const rings = [];
function shockwave(x, z, radius, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.scale.setScalar(0.05);
  scene.add(m); rings.push({ m, t: 0, radius });
}
function groundPound() {
  const s = scale();
  const c = camera.getWorldPosition(v3());
  const R = 1.8 * s;
  shockwave(c.x, c.z, R, 0xfff3c4);
  sfx.boom();
  const dir = v3();
  for (const b of buildings) {
    if (b.floors <= 0) continue;
    const d = Math.hypot(b.x - c.x, b.z - c.z);
    if (d < R) {
      dir.set(b.x - c.x, 0, b.z - c.z).normalize();
      const n = Math.ceil((1 - d / R) * 4 * (s > 1.5 ? 2 : 1));
      smashFloors(b, 0, n, dir, 1.6);
    }
  }
  popup('GROUND POUND!', c.clone().add(v3().set(0, -0.3 * s, 0)).addScaledVector(camDir(), 0.8 * s), 0.6 * s, '#ffea00', 1.3);
  for (const h of hands) buzz(h, 1, 200);
}
let roarCD = 0;
function roar() {
  if (roarCD > 0) return; roarCD = 1.8;
  sfx.roar();
  const s = scale();
  const c = camera.getWorldPosition(v3()); const fwd = camDir();
  popup('ROOOAAARRR!', c.clone().addScaledVector(fwd, 0.9 * s), 0.6 * s, '#' + new THREE.Color(monster.skin).getHexString(), 1.4);
  shockwave(c.x + fwd.x * 0.3, c.z + fwd.z * 0.3, 1.6 * s, monster.skin);
  for (const h of helis) if (h.alive && !h.falling && h.g.position.distanceTo(c) < 3 * s) { h.stun = 3; }
  const dir = v3();
  for (const b of buildings) {
    if (b.floors <= 0) continue;
    dir.set(b.x - c.x, 0, b.z - c.z); const d = dir.length(); dir.normalize();
    if (d < 1.5 * s && dir.dot(fwd) > 0.5) smashFloors(b, b.floors - 1, 1, dir, 1.2);
  }
  for (const h of hands) buzz(h, 0.6, 400);
}
function camDir() { camera.getWorldDirection(_v2); _v2.y = 0; return _v2.normalize().clone(); }
function buzz(h, intensity, ms) { try { const a = h.src?.gamepad?.hapticActuators?.[0]; if (a?.pulse) a.pulse(intensity, ms); } catch (e) {} }

// ---------------------------------------------------------------- level flow
function startLevel(lv) {
  level = lv;
  buildCity(level);
  for (const h of helis) scene.remove(h.g);
  helis.length = 0;
  for (let i = 0; i < Math.min(1 + level, 6); i++) { const h = makeHeli(); helis.push(h); resetHeli(h, true); }
  for (const o of orbs) scene.remove(o); orbs.length = 0;
  for (const m of meteors) scene.remove(m.g); meteors.length = 0;
  for (const b of balls) { b.life = 0; b.m.visible = false; }
  dolly.position.set(0, 0, 0);
  orbTimer = 4;
  updateHud(true);
}
let orbTimer = 4;

// ---------------------------------------------------------------- input: desktop
const keys = {};
let yaw = 0, pitch = -0.25, locked = false;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state === 'menu' || mode !== 'desk') return;
  if (e.code === 'Space') { e.preventDefault(); if (poundCD <= 0) { poundCD = 1; deskPound = 0.25; } }
  if (e.code === 'KeyR') roar();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
renderer.domElement.addEventListener('mousedown', (e) => {
  if (mode !== 'desk' || state === 'menu') return;
  if (!locked) { renderer.domElement.requestPointerLock?.(); return; }
  const h = hands.find(x => x.side === (e.button === 2 ? 'left' : 'right'));
  if (h && h.punch < 0) h.punch = 0;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!locked || mode !== 'desk') return;
  yaw -= e.movementX * 0.0025; pitch = clamp(pitch - e.movementY * 0.0025, -1.3, 1.2);
});
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (mode === 'desk' && state !== 'menu') $('pause').style.display = locked ? 'none' : 'flex';
});
let deskPound = -1, poundCD = 0;

// ---------------------------------------------------------------- menu
const monBox = $('monsters');
for (const m of MONSTERS) {
  const d = document.createElement('div'); d.className = 'mon' + (m === monster ? ' sel' : '');
  const hex = '#' + new THREE.Color(m.skin).getHexString(), spk = '#' + new THREE.Color(m.spike).getHexString();
  d.innerHTML = `<div class="face" style="background:${hex}"><b style="left:10px;border-bottom-color:${spk}"></b><b style="left:25px;border-bottom-color:${spk}"></b><b style="right:10px;border-bottom-color:${spk}"></b><i></i></div>${m.name}`;
  d.style.background = new THREE.Color(m.belly).getStyle();
  d.onclick = () => {
    monster = m; try { localStorage.setItem('kaiju:monster', m.id); } catch (e) {}
    [...monBox.children].forEach(c => c.classList.remove('sel')); d.classList.add('sel');
    rebuildMonster(); initAudio(); sfx.roar();
  };
  monBox.appendChild(d);
}
async function checkXR() {
  const note = $('xrnote');
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Open this page in the Quest browser to play in VR.' : 'VR needs an https:// address.'; return; }
  try {
    if (await navigator.xr.isSessionSupported('immersive-vr')) $('btnVR').disabled = false;
    if (await navigator.xr.isSessionSupported('immersive-ar')) $('btnAR').disabled = false;
    if ($('btnVR').disabled) note.textContent = 'No VR headset found. Open this page in the Quest browser to play in VR.';
  } catch (e) { note.textContent = 'VR is not available here.'; }
}
checkXR();

let gameStarted = false;
function beginPlay(m) {
  mode = m;
  initAudio();
  if (!gameStarted) { gameStarted = true; score = 0; startLevel(1); }
  state = 'play';
  $('menu').style.display = 'none';
  const desk = m === 'desk';
  $('hud').style.display = desk ? 'block' : 'none';
  $('cross').style.display = desk ? 'block' : 'none';
  $('keys').style.display = desk ? 'block' : 'none';
  deskRig.visible = desk;
  const ar = m === 'ar';
  scenery.visible = !ar;
  scene.background = ar ? null : new THREE.Color(SKY);
  scene.fog = ar ? null : new THREE.Fog(SKY, 16, 45);
  for (const h of hands) { if (h.side === 'left' || h.i === 1) { /* wrist attaches below */ } }
  setTimeout(() => showBanner(`LEVEL ${level}`, '#ffd600', `Smash ${Math.round(WIN_PCT * 100)}% of the city!`), 400);
}
function backToMenu() {
  state = 'menu';
  $('menu').style.display = 'flex'; $('pause').style.display = 'none';
  $('hud').style.display = 'none'; $('cross').style.display = 'none'; $('keys').style.display = 'none';
  if (fireGain) fireGain.gain.value = 0;
  if (document.pointerLockElement) document.exitPointerLock();
}
async function startXR(type) {
  initAudio();
  try {
    const session = await navigator.xr.requestSession(type, { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => {
      camera.position.set(0, DESK_EYE, 0); camera.quaternion.identity();
      scene.background = new THREE.Color(SKY); scenery.visible = true;
      backToMenu(); mode = 'desk';
    });
    await renderer.xr.setSession(session);
    beginPlay(type === 'immersive-ar' ? 'ar' : 'vr');
  } catch (e) { $('xrnote').textContent = 'Could not start: ' + e.message; }
}
$('btnVR').onclick = () => startXR('immersive-vr');
$('btnAR').onclick = () => startXR('immersive-ar');
$('btnDesk').onclick = () => { beginPlay('desk'); renderer.domElement.requestPointerLock?.(); };
$('btnResume').onclick = () => { renderer.domElement.requestPointerLock?.(); $('pause').style.display = 'none'; };
$('btnMenu').onclick = () => backToMenu();

// ---------------------------------------------------------------- HUD (desktop)
let hudT = 0;
function updateHud(force) {
  $('hudName').textContent = monster.name;
  $('hudScore').textContent = score.toLocaleString();
  $('hudLevel').textContent = level;
  $('hudBar').style.width = Math.min(100, destroyedFloors / totalFloors / WIN_PCT * 100) + '%';
  $('powers').textContent = POWER_KEYS.filter(k => active[k] > 0).map(k => `${POWERS[k].emoji} ${POWERS[k].name} ${Math.ceil(active[k])}`).join('   ');
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Timer();
let menuT = 0, stepDist = 0, stepSide = 0, lastCam = v3(), turnLatch = false, fireTick = 0;
const camW = v3(), tmp = v3(), dir = v3();

function readXRInput(dt) {
  let move = null;
  for (const h of hands) {
    const gp = h.src?.gamepad; if (!gp) continue;
    const b = gp.buttons.map(x => x.pressed);
    const just = (i) => b[i] && !h.btn[i];
    const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
    if (h.side === 'left') { if (Math.hypot(ax[0], ax[1]) > 0.15) move = ax; }
    else {
      if (!turnLatch && Math.abs(ax[0]) > 0.65) { snapTurn(ax[0] > 0 ? -Math.PI / 6 : Math.PI / 6); turnLatch = true; }
      if (Math.abs(ax[0]) < 0.3) turnLatch = false;
      if (Math.abs(ax[0]) < 0.4 && Math.hypot(ax[0], ax[1]) > 0.15 && !move) move = [0, ax[1]];
    }
    if (just(4) || just(5)) roar();
    h.trigger = !!b[0];
    h.btn = b;
  }
  return move;
}
function snapTurn(a) {
  camera.getWorldPosition(camW);
  dolly.position.sub(camW).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(camW);
  dolly.rotateY(a);
}

function loop() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsed();
  const xr = renderer.xr.isPresenting;

  for (const c of scenery.children) if (c.userData.spin) { const a = c.userData.spin * dt; c.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, a); }

  if (state === 'menu' && !xr) {
    menuT += dt * 0.12;
    if (buildings.length === 0) startLevel(1);
    dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
    camera.position.set(Math.cos(menuT) * 6, 3.2, Math.sin(menuT) * 6);
    camera.lookAt(0, 0.3, 0);
    deskRig.visible = false; body.visible = false;
    updateCommon(dt, t);
    renderer.render(scene, camera);
    return;
  }
  body.visible = true;
  if (state === 'menu') { updateCommon(dt, t); renderer.render(scene, camera); return; }

  // ---- input & locomotion
  let move = null;
  const s = scale();
  if (xr) move = readXRInput(dt);
  else {
    camera.position.set(0, DESK_EYE, 0); camera.rotation.set(pitch, yaw, 0);
    const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx || mz) move = [mx, mz];
    for (const h of hands) h.trigger = !!keys.KeyF;
  }
  if (move && state !== 'celebrate') {
    const fwd = camDir();
    const right = tmp.set(-fwd.z, 0, fwd.x);
    const sp = 1.3 * s * dt;
    dolly.position.addScaledVector(fwd, -move[1] * sp).addScaledVector(right, move[0] * sp);
  }
  // keep inside the city (plus a little grass)
  camera.getWorldPosition(camW);
  const lim = cityHalf + 1.2;
  if (Math.abs(camW.x) > lim) dolly.position.x -= camW.x - Math.sign(camW.x) * lim;
  if (Math.abs(camW.z) > lim) dolly.position.z -= camW.z - Math.sign(camW.z) * lim;

  // ---- grow / shrink (keep the head where it is while scaling)
  if (active.grow <= 0) targetScale = 1;
  if (Math.abs(s - targetScale) > 0.001) {
    const ns = s + clamp(targetScale - s, -dt * 1.5, dt * 1.5);
    camera.getWorldPosition(camW);
    dolly.scale.setScalar(ns); dolly.updateMatrixWorld(true);
    camera.getWorldPosition(tmp);
    dolly.position.x += camW.x - tmp.x; dolly.position.z += camW.z - tmp.z;
  }

  // ---- hands
  const S = scale();
  dolly.updateMatrixWorld(true);
  for (const h of hands) {
    const claw = xr ? h.xrClaw : h.deskClaw;
    if (!claw) continue;
    if (!xr) { // desktop punch animation
      const left = h.side === 'left';
      if (h.punch >= 0) {
        h.punch += dt;
        const p = Math.sin(Math.min(h.punch / 0.28, 1) * Math.PI);
        claw.position.set((left ? -0.2 : 0.2) * (1 - p * 0.75), -0.2 + p * 0.14, -0.38 - p * 0.62);
        if (h.punch > 0.28) h.punch = -1;
      } else claw.position.set(left ? -0.2 : 0.2, -0.2 + Math.sin(t * 3 + h.i) * 0.006, -0.38);
      if (deskPound >= 0) claw.position.y = -0.2 - Math.sin(Math.min(deskPound / 0.25, 1) * Math.PI) * 0.15;
    }
    const tracked = xr ? (h.grip.visible && h.ready) : true;
    h.active = tracked;
    if (!tracked) continue;
    claw.userData.tip.getWorldPosition(h.world);
    h.local.copy(h.world); dolly.worldToLocal(h.local);
    if (!h.init) { h.prevLocal.copy(h.local); h.init = true; }
    tmp.copy(h.local).sub(h.prevLocal).divideScalar(Math.max(dt, 0.001));
    h.prevLocal.copy(h.local);
    h.speed = h.speed * 0.4 + tmp.length() * 0.6; // m/s in "body" units
    h.vel.copy(tmp).applyQuaternion(dolly.quaternion).multiplyScalar(S);
    const thunder = active.thunder > 0;
    claw.userData.glow.visible = thunder;
    if (thunder) { claw.userData.glow.scale.setScalar(1 + Math.sin(t * 40 + h.i) * 0.15); if (Math.random() < 0.05) sfx.zap(); }
    claw.scale.y = thunder ? 1.35 : 1; claw.scale.z = thunder ? 1.35 : 1; claw.scale.x = (h.side === 'left' ? -1 : 1) * (thunder ? 1.35 : 1);
  }
  if (deskPound >= 0) { deskPound += dt; if (deskPound > 0.25) { deskPound = -1; groundPound(); } }
  poundCD -= dt; roarCD -= dt;

  // wrist HUD on the left hand
  const lh = hands.find(h => h.side === 'left');
  if (lh && xr && lh.xrClaw && wrist.parent !== lh.xrClaw) { lh.xrClaw.add(wrist); wrist.scale.x = -1; }
  wrist.visible = xr;

  if (state === 'play') playUpdate(dt, t, xr);
  else if (state === 'celebrate') {
    celebrateT -= dt;
    if (Math.random() < dt * 4) { camera.getWorldPosition(camW); confetti(camW.x + rnd(-3, 3), rnd(2, 3.5), camW.z + rnd(-3, 3), 40, 1.2); tone('sine', rnd(300, 900), 100, 0.4, 0.1); }
    if (celebrateT <= 0) { startLevel(level + 1); state = 'play'; showBanner(`LEVEL ${level}`, '#ffd600', 'A BIGGER city! Smash it!'); }
  }

  updateBody(dt, t);
  updateCommon(dt, t);
  if (xr) { wristT -= dt; if (wristT <= 0) { wristT = 0.25; drawWrist(); } }
  else { hudT -= dt; if (hudT <= 0) { hudT = 0.15; updateHud(); } }
  renderer.render(scene, camera);
}

function playUpdate(dt, t, xr) {
  const s = scale();
  camera.getWorldPosition(camW);
  comboT -= dt; if (comboT <= 0) { combo = 0; lastMult = 1; }
  popT -= dt;

  // ---- claws vs buildings, helis, balls, orbs
  for (const h of hands) {
    if (!h.active) continue;
    const r = (active.thunder > 0 ? 0.1 : 0.065) * s;
    const fast = h.speed > 0.9;
    if (fast) {
      dir.copy(h.vel).normalize();
      for (const b of buildings) {
        if (!sphereHitsBuilding(h.world.x, h.world.y, h.world.z, r, b)) continue;
        if (t - b.hitT[h.i] < 0.18) continue;
        b.hitT[h.i] = t;
        const power = clamp(h.speed / 2, 0.7, 2.2);
        if (active.thunder > 0) { demolish(b, dir, 2.4); sfx.zap(); }
        else {
          const n = (h.speed < 1.8 ? 1 : h.speed < 3 ? 2 : 3) * (s > 1.5 ? 2 : 1);
          const k = Math.floor((h.world.y - (b.sag || 0)) / b.fh);
          smashFloors(b, k, n, dir, power);
        }
        buzz(h, Math.min(1, 0.3 + h.speed * 0.2), 60);
      }
      for (const hl of helis) if (hl.alive && !hl.falling && hl.g.position.distanceTo(h.world) < 0.13 * s) { knockHeli(hl, h.vel); buzz(h, 1, 120); }
      for (const tr of trees) if (tr.alive && Math.hypot(tr.x - h.world.x, tr.z - h.world.z) < 0.08 * s + 0.05 && h.world.y < 0.3 * tr.s) knockTree(tr, dir);
    }
    for (const bl of balls) if (bl.life > 0 && bl.m.position.distanceTo(h.world) < 0.1 * s) { bl.life = 0; bl.m.visible = false; sfx.pop(); confetti(bl.m.position.x, bl.m.position.y, bl.m.position.z, 8, 0.6); addScore(25, bl.m.position.clone(), 'BLOCKED!'); buzz(h, 0.4, 40); }
    for (const o of [...orbs]) if (o.position.distanceTo(h.world) < 0.16 * s) collectOrb(o);
  }
  // walk into orbs too
  for (const o of [...orbs]) if (Math.hypot(o.position.x - camW.x, o.position.z - camW.z) < 0.28 * s) collectOrb(o);

  // ---- ground pound (VR): both fists slammed downward low
  if (xr) {
    const head = (camW.y - dolly.position.y);
    for (const h of hands) if (h.active && h.vel.y < -2.0 * s && (h.world.y - dolly.position.y) < head * 0.55) h.downT = t;
    if (poundCD <= 0 && hands.every(h => t - h.downT < 0.25)) { poundCD = 1.2; groundPound(); hands.forEach(h => h.downT = -10); }
  }

  // ---- body trampling: walking through buildings and trees
  const bodyR = 0.2 * s;
  for (const b of buildings) {
    if (b.floors <= 0) continue;
    if (Math.abs(b.x - camW.x) > b.w / 2 + bodyR || Math.abs(b.z - camW.z) > b.d / 2 + bodyR) continue;
    if (t - b.walkT < 0.14) continue;
    b.walkT = t;
    dir.set(b.x - camW.x, 0, b.z - camW.z).normalize();
    smashFloors(b, 0, s > 1.5 ? 3 : 1, dir, 1.1);
  }
  for (const tr of trees) if (tr.alive && Math.hypot(tr.x - camW.x, tr.z - camW.z) < bodyR + 0.05) knockTree(tr, dir.set(tr.x - camW.x, 0, tr.z - camW.z).normalize());

  // ---- fire breath
  const breathing = active.fire > 0 && hands.some(h => h.trigger);
  if (fireGain) fireGain.gain.value = breathing ? 0.35 : 0;
  if (breathing) {
    const fwd = v3(); camera.getWorldDirection(fwd);
    const origin = camW.clone().addScaledVector(fwd, 0.12 * s); origin.y -= 0.08 * s;
    for (let i = 0; i < 5; i++) emit(fire, origin.x, origin.y, origin.z, fwd.x * 3.5 * s + rnd(-0.4, 0.4) * s, fwd.y * 3.5 * s + rnd(-0.3, 0.4) * s, fwd.z * 3.5 * s + rnd(-0.4, 0.4) * s, rnd(0.03, 0.05) * s, rnd(0.45, 0.7), 0xffffff);
    fireTick -= dt;
    if (fireTick <= 0) {
      fireTick = 0.08;
      const p = v3();
      for (let d = 0.15 * s; d < 2.6 * s; d += 0.08) {
        p.copy(origin).addScaledVector(fwd, d);
        if (p.y < 0) { puff(p.x, 0.02, p.z, 0.05, 1, 0x555555); break; }
        let hit = false;
        for (const hl of helis) if (hl.alive && !hl.falling && hl.g.position.distanceTo(p) < 0.15 * s) { knockHeli(hl, fwd.clone().multiplyScalar(1.5)); hit = true; }
        const b = pointInBuilding(p);
        if (b) { smashFloors(b, Math.floor(p.y / b.fh), 1, fwd, 1); puff(p.x, p.y, p.z, 0.05, 1, 0x444444); hit = true; }
        if (hit) break;
      }
    }
  }

  // ---- meteors
  if (active.meteor > 0) { meteorTimer -= dt; if (meteorTimer <= 0) { meteorTimer = 0.45; spawnMeteor(); } }
  for (const m of [...meteors]) {
    m.t += dt / m.dur;
    m.g.position.lerpVectors(m.from, m.to, Math.min(m.t, 1));
    emit(fire, m.g.position.x, m.g.position.y, m.g.position.z, rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2), rnd(0.05, 0.09), 0.5, 0xffffff);
    if (m.t >= 1) { meteorImpact(m.g.position); scene.remove(m.g); meteors.splice(meteors.indexOf(m), 1); }
  }

  // ---- power timers
  for (const k of POWER_KEYS) if (active[k] > 0) { active[k] -= dt; if (active[k] <= 0) { active[k] = 0; if (k !== 'meteor') popup(`${POWERS[k].name} OVER`, camW.clone().addScaledVector(camDir(), 1.0 * s), 0.5 * s, '#cccccc', 1.2); } }

  // ---- orb spawning
  orbTimer -= dt;
  if (orbTimer <= 0) { orbTimer = rnd(9, 15); if (orbs.length < 2) spawnOrb(); }
  for (const o of [...orbs]) {
    const u = o.userData; u.t += dt; u.life -= dt;
    o.position.y = u.baseY + Math.sin(u.t * 2) * 0.04 * s;
    u.ring.rotation.x = u.t * 1.5; u.ring.rotation.y = u.t;
    if (u.life <= 0) { scene.remove(o); orbs.splice(orbs.indexOf(o), 1); }
  }

  // ---- helicopters
  for (const h of helis) {
    if (!h.alive) { h.respawn -= dt; if (h.respawn <= 0) resetHeli(h, true); continue; }
    h.rotor.rotation.y += dt * 40;
    if (h.falling) {
      h.vel.y += GRAV * 0.6 * dt; h.g.position.addScaledVector(h.vel, dt);
      h.g.rotation.y += h.spin * dt; h.g.rotation.z += dt * 3;
      if (Math.random() < 0.5) emit(dust, h.g.position.x, h.g.position.y, h.g.position.z, 0, 0.1, 0, 0.04, 0.8, 0x666666);
      if (h.g.position.y < 0.05) {
        confetti(h.g.position.x, 0.1, h.g.position.z, 40, 1.4); puff(h.g.position.x, 0.05, h.g.position.z, 0.12, 5);
        sfx.pop(); sfx.crash(1.2); popup('+300', h.g.position.clone().setY(0.3), 0.3 * scale(), '#69f0ae');
        h.alive = false; h.g.visible = false; h.respawn = rnd(5, 9);
      }
      continue;
    }
    h.ang += h.spd * dt * (h.stun > 0 ? 3 : 1);
    const tx = camW.x + Math.cos(h.ang) * h.rad * s, tz = camW.z + Math.sin(h.ang) * h.rad * s;
    const eye = Math.max(0.9, (camW.y - dolly.position.y) / s);
    const ty = (h.hgt * eye * 0.95 + Math.sin(t * 1.3 + h.bob) * 0.06) * s;
    const p = h.g.position;
    const ox = p.x, oz = p.z;
    p.x += (tx - p.x) * Math.min(1, dt * 0.9); p.y += (ty - p.y) * Math.min(1, dt * 1.2); p.z += (tz - p.z) * Math.min(1, dt * 0.9);
    h.g.scale.setScalar(1);
    if (h.stun > 0) { h.stun -= dt; h.g.rotation.y += dt * 12; h.g.rotation.z = Math.sin(t * 20) * 0.3; }
    else {
      // face the monster, lean into travel
      h.g.rotation.y = Math.atan2(p.x - camW.x, p.z - camW.z);
      h.g.rotation.z = clamp((p.x - ox) * 10, -0.3, 0.3); h.g.rotation.x = clamp((p.z - oz) * 10, -0.3, 0.3) * 0.5;
      h.shootT -= dt;
      if (h.shootT <= 0) { h.shootT = rnd(5, 8) - Math.min(level, 4) * 0.5; if (p.distanceTo(camW) < 4 * s) shootBall(p.clone(), camW.clone().add(tmp.set(0, -0.05, 0))); }
    }
  }
  for (const b of balls) {
    if (b.life <= 0) continue;
    b.life -= dt; b.m.position.addScaledVector(b.vel, dt); b.m.rotation.x += dt * 5;
    if (b.m.position.distanceTo(camW) < 0.17 * s) {
      b.life = 0; sfx.splat(); splatT = 1.2; combo = 0; lastMult = 1;
      for (const h of hands) buzz(h, 0.5, 100);
    }
    if (b.life <= 0 || b.m.position.y < 0) { b.life = 0; b.m.visible = false; }
  }

  // ---- win check
  if (destroyedFloors / totalFloors >= WIN_PCT) {
    state = 'celebrate'; celebrateT = 6;
    sfx.fanfare(); sfx.roar();
    showBanner('CITY CRUSHED!', '#ff9100', `Score ${score.toLocaleString()}`, '#ffffff', 4.5);
    for (const k of POWER_KEYS) active[k] = 0;
  }
}

function knockTree(tr, d) {
  tr.alive = false;
  treeTop.setMatrixAt(tr.i, ZERO); treeTrunk.setMatrixAt(tr.i, ZERO);
  treeTop.instanceMatrix.needsUpdate = true; treeTrunk.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < 4; i++) emit(debris, tr.x, 0.12 * tr.s, tr.z, d.x * rnd(0.3, 1) + rnd(-0.4, 0.4), rnd(0.6, 1.4), d.z * rnd(0.3, 1) + rnd(-0.4, 0.4), 0.035 * tr.s, 2.5, pick([0x3f9b4a, 0x4caf50, 0x2e7d32]));
  addScore(5, v3(tr.x, 0.2, tr.z), null);
}

function updateBody(dt, t) {
  // place feet + tail under the head, facing where you look
  const cp = camera.position; // local to dolly
  body.position.set(cp.x, 0, cp.z);
  _e.setFromQuaternion(camera.quaternion, 'YXZ');
  body.rotation.y = _e.y;
  camera.getWorldPosition(tmp);
  const moved = Math.hypot(tmp.x - lastCam.x, tmp.z - lastCam.z);
  lastCam.copy(tmp);
  const sp = moved / Math.max(dt, 0.001) / scale();
  if (sp > 0.25 && sp < 8) {
    stepDist += moved / scale();
    if (stepDist > 0.28) { stepDist = 0; stepSide ^= 1; if (state !== 'menu') sfx.step(); const f = feet[stepSide]; f.getWorldPosition(_v); puff(_v.x, 0.02, _v.z, 0.05 * scale(), 2); }
  }
  feet.forEach((f, i) => {
    const lift = i === stepSide ? Math.sin(Math.min(stepDist / 0.28, 1) * Math.PI) * 0.06 * (sp > 0.25 ? 1 : 0) : 0;
    f.position.y += (lift - f.position.y) * Math.min(1, dt * 20);
  });
  if (tail) tail.userData.segs.forEach((sg, i) => { sg.rotation.y = Math.sin(t * 2.2 - i * 0.6) * 0.18; sg.rotation.x = 0.12; });
}

function updateCommon(dt, t) {
  // sagging floors fall into place
  for (const b of buildings) {
    if (b.sag > 0) {
      b.sagV += 5 * dt; b.sag -= b.sagV * dt;
      if (b.sag <= 0) { b.sag = 0; b.sagV = 0; if (b.floors > 0) puff(b.x, 0.03, b.z, Math.min(b.w, b.d) * 0.35, 2); }
      dirty.add(b);
    }
  }
  if (dirty.size) {
    for (const b of dirty) writeBuilding(b);
    dirty.clear();
    floorMesh.instanceMatrix.needsUpdate = true; roofMesh.instanceMatrix.needsUpdate = true;
  }
  updateDebris(dt); updateDust(dt); updateFire(dt); updatePopups(dt);
  for (const r of [...rings]) {
    r.t += dt / 0.6;
    r.m.scale.setScalar(0.05 + r.t * r.radius);
    r.m.material.opacity = 0.8 * (1 - r.t);
    if (r.t >= 1) { scene.remove(r.m); rings.splice(rings.indexOf(r), 1); }
  }
  if (splatT > 0) { splatT -= dt; splat.visible = true; splat.material.opacity = Math.min(0.9, splatT); } else splat.visible = false;
}

startLevel(1);
renderer.setAnimationLoop(loop);
window.__kaiju = { hands, get state() { return state; }, get score() { return score; }, get pct() { return destroyedFloors / totalFloors; }, buildings: () => buildings, smashFloors, groundPound, roar, collectOrb, spawnOrb, orbs, active, helis, startLevel, POWERS, renderer, scene, camera, dolly };
