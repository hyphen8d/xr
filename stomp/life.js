// Kaiju Stomp "living city": an elevated train loop, boats in the harbor, a blimp, streetlights,
// traffic signals, fire hydrants, birds, and smoke / sparks / water spray from the damage.
// Things react to the monster: lights get knocked over and flicker, birds flee, the train derails,
// boats flip, the blimp gets bopped and hydrants burst. Everything is instanced to stay cheap on Quest.
import * as THREE from 'three';
import { nightUniform } from './env.js?v=8';
import { createSites } from './sites.js?v=2';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(), _a = new THREE.Vector3();
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function merge(list) {
  const parts = list.map(g => g.index ? g.toNonIndexed() : g);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const arr = new Float32Array(parts.reduce((a, g) => a + g.attributes[name].array.length, 0));
    let o = 0; for (const g of parts) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  return out;
}
function inst(geo, mat, n, parent) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
  for (let i = 0; i < m.count; i++) m.setMatrixAt(i, ZERO);
  parent.add(m);
  return m;
}
const lambert = (color, flat = true) => new THREE.MeshLambertMaterial({ color, flatShading: flat });

// ---------------------------------------------------------------- particle pools (sparks, smoke, water)
// Draw a particle pool only up to its last live slot (nothing at all when it's empty), and upload only that much.
// Slots past the drawn count are always zero on the GPU: a slot is uploaded while it lives and on the frame it dies.
function drawUpTo(mesh, hi, upload = true) {
  const n = hi + 1, prev = mesh.count;
  mesh.count = n; mesh.visible = n > 0;
  if (upload && Math.max(n, prev)) { mesh.instanceMatrix.addUpdateRange(0, Math.max(n, prev) * 16); mesh.instanceMatrix.needsUpdate = true; }
}
function makePool(parent, n, geo, mat) {
  const mesh = inst(geo, mat, n, parent);
  mesh.setColorAt(0, _c.set(0xffffff));
  mesh.count = 0; mesh.visible = false; // drawUpTo() grows it as particles appear
  return { mesh, n, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), g: new Float32Array(n), live: 0 };
}
function emit(P, x, y, z, vx, vy, vz, life, s0, s1, g, color) {
  const i = P.next; P.next = (P.next + 1) % P.n; const k = i * 3;
  P.p[k] = x; P.p[k + 1] = y; P.p[k + 2] = z; P.v[k] = vx; P.v[k + 1] = vy; P.v[k + 2] = vz;
  P.life[i] = life; P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.g[i] = g;
  P.mesh.setColorAt(i, _c.set(color)); P.mesh.instanceColor.needsUpdate = true;
  P.live = Math.max(P.live, 1);
}
function stepPool(P, dt) {
  if (!P.live) return;
  let any = 0, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    any++; hi = i;
    P.v[k + 1] += P.g[i] * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.005 && P.g[i] < 0) { P.life[i] = Math.min(P.life[i], 0.08); P.p[k + 1] = 0.005; }
    const u = 1 - P.life[i] / P.max[i];
    const sc = P.s0[i] + (P.s1[i] - P.s0[i]) * u;
    _m.makeScale(sc, sc, sc).setPosition(P.p[k], P.p[k + 1], P.p[k + 2]);
    P.mesh.setMatrixAt(i, _m);
  }
  drawUpTo(P.mesh, hi);
  if (!any) { P.live = 0; P.next = 0; }
}

// ---------------------------------------------------------------- geometry
const poleGeo = merge([
  new THREE.CylinderGeometry(0.0045, 0.006, 0.17, 5).translate(0, 0.085, 0),
  new THREE.BoxGeometry(0.004, 0.004, 0.045).translate(0, 0.168, 0.02),
]);
const bulbGeo = new THREE.BoxGeometry(0.014, 0.007, 0.018).translate(0, 0.163, 0.04);
const signalGeo = merge([
  new THREE.CylinderGeometry(0.004, 0.005, 0.15, 5).translate(0, 0.075, 0),
  new THREE.BoxGeometry(0.003, 0.003, 0.06).translate(0, 0.145, 0.03),
  new THREE.BoxGeometry(0.016, 0.04, 0.012).translate(0, 0.125, 0.058),
]);
const signalLampGeo = new THREE.SphereGeometry(0.005, 6, 4);
const hydrantGeo = merge([
  new THREE.CylinderGeometry(0.008, 0.009, 0.022, 6).translate(0, 0.011, 0),
  new THREE.SphereGeometry(0.008, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.022, 0),
  new THREE.BoxGeometry(0.024, 0.005, 0.005).translate(0, 0.014, 0),
]);
const birdGeo = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.012, -0.03, 0.006, -0.004, 0, 0, -0.012, 0, 0, 0.012, 0, 0, -0.012, 0.03, 0.006, -0.004], 3));
  g.computeVertexNormals();
  return g;
})();
const trainCarGeo = new THREE.BoxGeometry(0.3, 0.085, 0.1).translate(0, 0.0425, 0);
const trainWinGeo = merge([new THREE.BoxGeometry(0.26, 0.026, 0.104).translate(0, 0.058, 0), new THREE.BoxGeometry(0.31, 0.012, 0.106).translate(0, 0.012, 0)]);
const hullGeo = (() => { // a little boat hull, pointy at +x
  const s = new THREE.Shape(); s.moveTo(-0.13, -0.045); s.lineTo(0.08, -0.045); s.lineTo(0.15, 0); s.lineTo(0.08, 0.045); s.lineTo(-0.13, 0.045); s.lineTo(-0.13, -0.045);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, -0.012, 0);
  return g;
})();
const cabinGeo = merge([new THREE.BoxGeometry(0.09, 0.04, 0.07).translate(-0.04, 0.048, 0), new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).translate(-0.06, 0.09, 0)]);

// ---------------------------------------------------------------- the living city
// api: { scene, world, score(pos, pts, word), sound(name, arg) }
export function createLife(api) {
  const root = new THREE.Group(); api.scene.add(root);
  const city = new THREE.Group(); root.add(city);

  const sparks = makePool(root, 160, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const smoke = makePool(root, 220, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  const water = makePool(root, 420, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x2a6fa8, emissiveIntensity: 0.4 }));

  // ---- street furniture
  const poleMesh = inst(poleGeo, lambert(0x455a64), 320, city);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bulbMesh = inst(bulbGeo, bulbMat, 320, city);
  const sigMesh = inst(signalGeo, lambert(0x37474f), 80, city);
  const lampMesh = inst(signalLampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 80, city);
  const hydMesh = inst(hydrantGeo, lambert(0xe53935), 80, city);
  let lights = [], signals = [], hydrants = [];

  // ---- elevated train
  // The track is built from spans (a pillar plus the deck to the next pillar). It's the edge of the play space:
  // the monster's body can't pass it, but a fast claw, a blast or a breath smashes the span it touches.
  // The deck drops, the pillar topples, and a train that reaches the gap flies off the end.
  const SPAN_MAX = 140;
  const trackMesh = inst(new THREE.BoxGeometry(1, 1, 1), lambert(0xa1a9b0), SPAN_MAX * 2, city);
  const track = { n: 0, seg: 0.55, spans: [], moving: [], broken: 0 };
  const carMesh = inst(trainCarGeo, lambert(0xffffff), 4, root);
  const winMesh = inst(trainWinGeo, lambert(0x263b55), 4, root);
  const TRAIN_COLORS = [0xe53935, 0xfdd835, 0xfdd835, 0xfdd835];
  const train = { s: 0, speed: 0.55, wreck: 0, cars: [], H: 6, rc: 0.45, y: 0.42, gone: false };
  for (let i = 0; i < 4; i++) { train.cars.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), yaw: 0 }); carMesh.setColorAt(i, _c.set(TRAIN_COLORS[i])); }
  const CAR_GAP = 0.34;
  function pathLen() { const L = 2 * train.H - 2 * train.rc; return 4 * L + 2 * Math.PI * train.rc; }
  function pathAt(s, out) { // rounded square, counter-clockwise; returns heading in out.w-like via return
    const { H, rc } = train, L = 2 * H - 2 * rc, arc = Math.PI * rc / 2, side = L + arc;
    s = ((s % (4 * side)) + 4 * side) % (4 * side);
    const k = Math.floor(s / side), u = s - k * side;
    let x, z, yaw;
    if (u < L) { x = -H + rc + u; z = H; yaw = 0; }
    else { const a = (u - L) / rc; x = H - rc + Math.sin(a) * rc; z = H - rc + Math.cos(a) * rc; yaw = a; }
    // rotate the first side's frame by k quarter turns
    const ang = k * Math.PI / 2, c = Math.cos(ang), sn = Math.sin(ang);
    out.set(x * c + z * sn, train.y, -x * sn + z * c);
    return yaw + ang;
  }

  // ---- harbor boats
  const hullMesh = inst(hullGeo.clone().scale(1.8, 1.8, 1.8), lambert(0xffffff), 6, root);
  const cabMesh = inst(cabinGeo.clone().scale(1.8, 1.8, 1.8), lambert(0xffffff), 6, root);
  const BOAT_COLORS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xff7043, 0x8e24aa];
  const boats = [];
  for (let i = 0; i < 6; i++) { boats.push({ x: 0, z: 0, dir: 1, speed: 0, bob: rnd(0, 6), flip: 0, sink: 0, respawn: 0, p: new THREE.Vector3() }); hullMesh.setColorAt(i, _c.set(BOAT_COLORS[i])); cabMesh.setColorAt(i, _c.set(0xffffff)); }

  // ---- blimp
  const blimp = new THREE.Group();
  {
    const stripe = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#e53935'; g.fillRect(0, 20, 128, 10); g.fillStyle = '#fdd835'; g.fillRect(0, 34, 128, 8);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const bodyGeo = new THREE.SphereGeometry(0.5, 20, 12); bodyGeo.rotateZ(Math.PI / 2); bodyGeo.scale(1, 0.36, 0.36);
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ map: stripe }));
    const fin = lambert(0xe53935);
    for (const [ry, rx] of [[0, 0], [0, Math.PI / 2]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.015), fin); f.position.x = -0.43; f.rotation.set(rx, ry, 0); blimp.add(f); }
    const gond = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), lambert(0x455a64)); gond.position.y = -0.19;
    blimp.add(body, gond);
  }
  root.add(blimp);
  const bl = { a: 0, r: 5, y: 1.25, bop: 0, vel: new THREE.Vector3(), spin: 0, home: new THREE.Vector3(), hp: 3, cd: 0, down: 0, respawn: 0, squash: 1 };

  // ---- birds
  const BIRDS = 27;
  const birdMesh = inst(birdGeo, new THREE.MeshLambertMaterial({ color: 0x37474f, side: THREE.DoubleSide, flatShading: true }), BIRDS, root);
  const flocks = [];
  for (let f = 0; f < 3; f++) {
    const fl = { a: rnd(0, 6), r: rnd(1.5, 4), y: rnd(1.6, 2.4), spd: rnd(0.12, 0.2) * (f % 2 ? 1 : -1), flee: 0, c: new THREE.Vector3(), off: new THREE.Vector3(), birds: [] };
    for (let i = 0; i < 9; i++) fl.birds.push({ o: new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.1, 0.1), rnd(-0.3, 0.3)), ph: rnd(0, 6), sp: new THREE.Vector3(rnd(-1, 1), rnd(0.4, 1), rnd(-1, 1)).normalize() });
    flocks.push(fl);
  }

  // ---- smoke columns from damaged spots
  const smokers = [];

  // ---- fireworks factory, water towers / pools, construction site (sites.js)
  const sites = createSites({
    root, score: api.score, sound: api.sound,
    water: (x, y, z, vx, vy, vz, life, s0, s1) => emit(water, x, y, z, vx, vy, vz, life, s0, s1, -4, 0xd6f1ff),
    burst: (x, y, z, n) => burst(x, y, z, n),
    smoke: (x, y, z, n) => { for (let i = 0; i < n; i++) emit(smoke, x + rnd(-0.05, 0.05), y, z + rnd(-0.05, 0.05), rnd(-0.1, 0.1), rnd(0.1, 0.25), rnd(-0.1, 0.1), rnd(1.5, 2.5), 0.05, 0.16, 0.02, 0xbdbdbd); },
  });

  let cityHalf = 6, harbor = null;
  function setLevel(level, opts) {
    cityHalf = opts.cityHalf; harbor = api.world.harbor;
    sites.setLevel(opts.buildings || [], opts.CELL);
    const { CELL } = opts, N = Math.round(cityHalf * 2 / CELL);
    const R = mulberry32(level * 3571 + 9);
    lights = []; signals = []; hydrants = [];
    const off = 0.082; // corner of the sidewalk
    for (let gx = 1; gx < N; gx++) for (let gz = 1; gz < N; gz++) {
      const x = -cityHalf + gx * CELL, z = -cityHalf + gz * CELL;
      const sx = R() < 0.5 ? -1 : 1, sz = R() < 0.5 ? -1 : 1;
      const central = Math.hypot(x, z) < cityHalf * 0.75;
      if (central && R() < 0.35 && signals.length < 80) signals.push({ x: x + sx * off, z: z + sz * off, yaw: Math.atan2(-sx, -sz), ph: (gx + gz) % 2 ? 0 : 3, state: 0, fall: 0, ax: 0, az: 0, i: signals.length });
      if (lights.length < 320) lights.push({ x: x - sx * off, z: z - sz * off, yaw: Math.atan2(sx, sz), state: 0, fall: 0, ax: 0, az: 0, flick: 0, i: lights.length });
      if (R() < 0.18 && hydrants.length < 80) hydrants.push({ x: x + sx * off, z: z - sz * off, state: 0, spray: 0, i: hydrants.length });
    }
    for (const L of lights) placeUpright(poleMesh, L, 1, bulbMesh);
    for (let i = lights.length; i < 320; i++) { poleMesh.setMatrixAt(i, ZERO); bulbMesh.setMatrixAt(i, ZERO); }
    for (const S of signals) placeUpright(sigMesh, S, 1);
    for (let i = signals.length; i < 80; i++) { sigMesh.setMatrixAt(i, ZERO); lampMesh.setMatrixAt(i, ZERO); }
    for (const Hd of hydrants) { _m.makeTranslation(Hd.x, 0, Hd.z); hydMesh.setMatrixAt(Hd.i, _m); }
    for (let i = hydrants.length; i < 80; i++) hydMesh.setMatrixAt(i, ZERO);
    for (const m of [poleMesh, bulbMesh, sigMesh, lampMesh, hydMesh]) m.instanceMatrix.needsUpdate = true;
    const night = nightUniform.value;
    bulbMat.color.setRGB(1, 0.93, 0.7).lerp(_c.set(0xb0bec5), 1 - night);

    // elevated track just outside the city edge
    train.H = cityHalf + 0.32; train.wreck = 0; train.s = 0;
    train.gone = false; buildTrack();

    // boats
    boats.forEach((b, i) => resetBoat(b, i));
    bl.r = cityHalf + 1.1; bl.bop = 0; bl.hp = 3; bl.down = 0; bl.respawn = 0; bl.squash = 1; blimp.scale.set(1, 1, 1); blimp.visible = true; blimp.rotation.set(0, 0, 0);
    smokers.length = 0;
    for (const fl of flocks) { fl.flee = 0; fl.r = rnd(1.5, cityHalf * 0.7); }
  }
  function resetBoat(b, i) {
    if (!harbor) return;
    const lanes = 3, lane = i % lanes;
    // lanes sit 0.35 to 1.55 m off the shore so every breath can reach every boat at play scale
    b.z = harbor.z0 + 0.35 + lane * (harbor.z1 - harbor.z0 - 1.15) / (lanes - 1);
    b.dir = lane % 2 ? 1 : -1; b.x = rnd(harbor.x0, harbor.x1); b.speed = rnd(0.12, 0.22);
    b.flip = 0; b.sink = 0; b.respawn = 0;
  }
  function placeUpright(mesh, o, alive, bulb) {
    if (o.state === 2 && o.fall >= 1) { // lying on the ground
      _q.setFromAxisAngle(UP, o.yaw); _q2.setFromAxisAngle(_a.set(o.ax, 0, o.az), Math.PI / 2 * 0.97); _q.premultiply(_q2);
    } else if (o.state === 2) { _q.setFromAxisAngle(UP, o.yaw); _q2.setFromAxisAngle(_a.set(o.ax, 0, o.az), Math.PI / 2 * o.fall * o.fall); _q.premultiply(_q2); }
    else _q.setFromAxisAngle(UP, o.yaw);
    _m.compose(_p.set(o.x, 0, o.z), _q, _s.set(1, 1, 1));
    mesh.setMatrixAt(o.i, _m);
    if (bulb) bulb.setMatrixAt(o.i, (o.state === 2 || o.dark || (o.flick > 0 && Math.random() < 0.5)) ? ZERO : _m);
  }
  function knock(o, dx, dz) { // tip over away from the push
    if (o.state === 2) return false;
    const len = Math.hypot(dx, dz) || 1;
    o.state = 2; o.fall = 0; o.ax = dz / len; o.az = -dx / len;
    return true;
  }

  // ---- reactions
  function burst(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) emit(sparks, x, y, z, rnd(-1, 1), rnd(0.3, 1.6), rnd(-1, 1), rnd(0.25, 0.5), 0.012, 0.002, -4, Math.random() < 0.5 ? 0xffe082 : 0xffab40);
  }
  // ---- track spans
  const DECK_H = 0.024, DECK_W = 0.12, PIL_W = 0.035;
  function buildTrack() {
    const total = pathLen(), n = Math.min(SPAN_MAX, Math.floor(total / 0.55)), seg = total / n;
    track.n = n; track.seg = seg; track.spans.length = 0; track.moving.length = 0; track.broken = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      pathAt(k * seg, a); pathAt((k + 1) * seg, b);
      track.spans.push({
        k, ax: a.x, az: a.z, bx: b.x, bz: b.z, broken: false,
        len: Math.hypot(b.x - a.x, b.z - a.z) + 0.03, yaw: Math.atan2(-(b.z - a.z), b.x - a.x),
        deck: { p: new THREE.Vector3((a.x + b.x) / 2, train.y - 0.012, (a.z + b.z) / 2), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), rest: true },
        pil: { fall: 0, ax: 0, az: 0 },
      });
    }
    for (const sp of track.spans) { sp.deck.rot.set(0, sp.yaw, 0); writeSpan(sp); }
    for (let i = n; i < SPAN_MAX; i++) { trackMesh.setMatrixAt(i, ZERO); trackMesh.setMatrixAt(SPAN_MAX + i, ZERO); }
    trackMesh.instanceMatrix.needsUpdate = true;
  }
  function writeSpan(sp) {
    const h = train.y - DECK_H, P = sp.pil;
    if (P.fall > 0) _q.setFromAxisAngle(_a.set(P.ax, 0, P.az), Math.PI / 2 * 0.96 * Math.min(1, P.fall * P.fall));
    else _q.identity();
    _p.set(0, h / 2, 0).applyQuaternion(_q).add(_a.set(sp.ax, 0, sp.az));
    _m.compose(_p, _q, _s.set(PIL_W, h, PIL_W)); trackMesh.setMatrixAt(sp.k, _m);
    _m.compose(sp.deck.p, _q.setFromEuler(sp.deck.rot), _s.set(sp.len, DECK_H, DECK_W)); trackMesh.setMatrixAt(SPAN_MAX + sp.k, _m);
  }
  // squared distance in the ground plane from (x, z) to a span's deck
  function spanDist2(sp, x, z) {
    const dx = sp.bx - sp.ax, dz = sp.bz - sp.az, l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - sp.ax) * dx + (z - sp.az) * dz) / l2));
    const ex = sp.ax + dx * u - x, ez = sp.az + dz * u - z;
    return ex * ex + ez * ez;
  }
  // is (x, z) anywhere near the loop? (cheap test before looking at spans)
  const nearTrack = (x, z, r) => Math.abs(Math.max(Math.abs(x), Math.abs(z)) - train.H) < r + 0.3;
  function smashSpan(sp, vx, vz, quiet) {
    if (sp.broken || !trackMesh.visible) return false;
    sp.broken = true; track.broken++;
    let l = Math.hypot(vx, vz);
    if (l < 0.05) { vx = sp.deck.p.x; vz = sp.deck.p.z; l = Math.hypot(vx, vz) || 1; } // no push: fall away from the city
    const ux = vx / l, uz = vz / l, D = sp.deck;
    D.rest = false; D.v.set(ux * rnd(0.4, 0.8), rnd(0.3, 0.7), uz * rnd(0.4, 0.8)); D.spin.set(rnd(-3, 3), rnd(-1.5, 1.5), rnd(-3, 3));
    sp.pil.fall = 0.001; sp.pil.ax = uz; sp.pil.az = -ux; // tip over away from the push
    track.moving.push(sp);
    const P = D.p;
    burst(P.x, P.y, P.z, 10);
    for (let i = 0; i < 4; i++) emit(smoke, P.x + rnd(-0.1, 0.1), P.y, P.z + rnd(-0.1, 0.1), rnd(-0.1, 0.1), rnd(0.05, 0.2), rnd(-0.1, 0.1), rnd(1, 1.8), 0.04, 0.13, 0.02, 0xb0b0b0);
    if (!quiet) { api.sound?.('bang'); api.sound?.('clang'); api.rumble?.('topple'); api.score(P.clone(), 60, 'RAIL SMASH!'); }
    // a train on this span comes off with it
    if (train.wreck <= 0 && !train.gone) for (const c of train.cars) if (spanDist2(sp, c.p.x, c.p.z) < 0.04) { derail(ux * 1.2, 0.6, uz * 1.2, c.p); break; }
    return true;
  }
  let bumpCd = 0, leaning = false;
  function bumpTrack(p) {
    bumpCd = 0.7;
    api.sound?.('clang'); api.rumble?.('wobble');
    burst(p.x, train.y, p.z, 4);
  }
  // smash every span within r of (x, z), at most `max` of them
  function hitTrack(x, z, r, vx, vz, max = 2) {
    if (!track.n || !nearTrack(x, z, r)) return 0;
    let n = 0;
    for (const sp of track.spans) if (!sp.broken && spanDist2(sp, x, z) < r * r && smashSpan(sp, vx, vz, n > 0) && ++n >= max) break;
    return n;
  }
  function updateTrack(dt) {
    if (!track.moving.length) return;
    for (let i = track.moving.length - 1; i >= 0; i--) {
      const sp = track.moving[i], D = sp.deck, P = sp.pil;
      if (P.fall < 1) P.fall = Math.min(1, P.fall + dt * 2.4);
      if (!D.rest) {
        D.v.y -= 4 * dt; D.p.addScaledVector(D.v, dt);
        D.rot.x += D.spin.x * dt; D.rot.y += D.spin.y * dt; D.rot.z += D.spin.z * dt;
        if (D.p.y <= DECK_H / 2) { // lands flat in the rubble
          D.p.y = DECK_H / 2; D.rest = true; D.rot.x = rnd(-0.08, 0.08); D.rot.z = rnd(-0.08, 0.08);
          burst(D.p.x, 0.02, D.p.z, 4);
          emit(smoke, D.p.x, 0.02, D.p.z, 0, 0.12, 0, rnd(1, 1.6), 0.05, 0.16, 0.02, 0xa0a0a0);
        }
      }
      writeSpan(sp);
      if (D.rest && P.fall >= 1) track.moving.splice(i, 1);
    }
    trackMesh.instanceMatrix.needsUpdate = true;
  }
  const spanAt = (s) => track.spans[Math.floor((((s % pathLen()) + pathLen()) % pathLen()) / track.seg) % track.n];
  function trainFits(s) { for (let i = 0; i < 4; i++) if (spanAt(s - i * CAR_GAP)?.broken) return false; return true; }

  function splash(x, z, n = 18) {
    for (let i = 0; i < n; i++) emit(water, x + rnd(-0.05, 0.05), 0.01, z + rnd(-0.05, 0.05), rnd(-0.5, 0.5), rnd(0.8, 1.6), rnd(-0.5, 0.5), rnd(0.5, 0.9), 0.02, 0.008, -4, 0xbfe7ff);
  }
  function scareBirds(p, r) { for (const fl of flocks) if (fl.flee <= 0 && fl.c.distanceTo(p) < r) { fl.flee = 5; api.sound?.('tweet'); } }
  function derail(vx, vy, vz, at) {
    if (train.wreck > 0) return;
    train.wreck = 7;
    api.sound?.('crash');
    for (let i = 0; i < 10; i++) emit(smoke, at.x + rnd(-0.2, 0.2), at.y, at.z + rnd(-0.2, 0.2), rnd(-0.1, 0.1), rnd(0.1, 0.3), rnd(-0.1, 0.1), rnd(1.5, 2.5), 0.05, 0.16, 0.02, 0x9e9e9e);
    train.cars.forEach((c, i) => { c.v.set(vx * (1 - i * 0.15) + rnd(-0.3, 0.3), Math.max(vy, 0.6) + rnd(0, 0.6), vz * (1 - i * 0.15) + rnd(-0.3, 0.3)); c.spin.set(rnd(-6, 6), rnd(-4, 4), rnd(-6, 6)); });
    burst(at.x, at.y, at.z, 12);
    api.score(at.clone(), 250, 'CHOO CHOO CRASH!'); api.event?.('train');
  }
  // the blimp takes 3 hits: two bops that knock it around and tear a leak, then it deflates and spirals down
  function hitBlimp(vx, vz, how) {
    if (bl.cd > 0 || bl.down > 0 || bl.respawn > 0) return;
    bl.cd = 0.45; bl.hp--;
    const P = blimp.position;
    burst(P.x, P.y, P.z, 14);
    for (let i = 0; i < 6; i++) emit(smoke, P.x + rnd(-0.2, 0.2), P.y, P.z + rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(0, 0.15), rnd(-0.2, 0.2), rnd(1, 1.6), 0.05, 0.14, 0.02, 0xdddddd);
    api.sound?.('pop');
    if (bl.hp > 0) {
      bl.bop = 2.5; const l = Math.hypot(vx, vz) || 1; bl.vel.set(vx / l * 0.6, 0.15, vz / l * 0.6); bl.spin = rnd(-3, 3);
      api.score(P.clone(), 100, how === 'breath' ? (api.breathWord?.() || 'DIRECT HIT!') : 'BOP!');
    } else {
      bl.down = 1; bl.bop = 0; bl.vel.set(vx * 0.2, 0.1, vz * 0.2); bl.spin = rnd(2.5, 4) * (Math.random() < 0.5 ? -1 : 1);
      api.score(P.clone(), 300, 'BLIMP DOWN!'); api.event?.('blimp');
    }
  }
  function breathAt(p, r) {
    sites.breathAt(p, r);
    if (blimp.position.distanceTo(p) < r + 0.4) hitBlimp(blimp.position.x - p.x, blimp.position.z - p.z, 'breath');
    if (train.wreck <= 0) for (const c of train.cars) if (c.p.distanceTo(p) < r + 0.12) { derail(c.p.x - p.x, 0.8, c.p.z - p.z, c.p); break; }
    if (p.y < train.y + r + 0.05) hitTrack(p.x, p.z, r + 0.05, p.x, p.z, 3);
    if (harbor) for (const b of boats) if (!b.flip && b.p.distanceTo(p) < r + 0.2) flipBoat(b, b.x - p.x);
  }
  const _seg = new THREE.Vector3();
  function distToRay(pt, o, d, len) { const t = Math.max(0, Math.min(len, _seg.copy(pt).sub(o).dot(d))); return _seg.copy(o).addScaledVector(d, t).distanceTo(pt); }
  // Called every frame while a breath (fire, ice, laser) is on.
  function breathRay(o, d, len) {
    sites.breathRay(o, d, len);
    if (distToRay(blimp.position, o, d, len) < 0.42) hitBlimp(d.x, d.z, 'breath');
    if (train.wreck <= 0) for (const c of train.cars) if (distToRay(_a.copy(c.p).setY(c.p.y + 0.045), o, d, len) < 0.12) { derail(d.x * 1.5, 1.0, d.z * 1.5, c.p); break; }
    // a breath that sweeps across the track breaks it where it touches the deck
    if (track.n && track.broken < track.n) {
      const ey = o.y + d.y * len;
      if (Math.min(o.y, ey) < train.y + 0.06) {
        // where the ray reaches deck height (or its far end)
        const t = Math.abs(d.y) > 1e-3 ? Math.max(0, Math.min(len, (train.y - o.y) / d.y)) : len;
        _a.copy(o).addScaledVector(d, t);
        if (Math.abs(_a.y - train.y) < 0.08) hitTrack(_a.x, _a.z, 0.08, d.x, d.z, 1);
      }
    }
    if (harbor) for (const b of boats) if (!b.flip && !b.respawn && distToRay(b.p, o, d, len) < 0.2) flipBoat(b, d.x);
  }
  function flipBoat(b, vx) {
    if (b.flip > 0 || b.respawn > 0) return;
    b.flip = 0.001; b.flipDir = vx >= 0 ? 1 : -1;
    splash(b.x, b.z, 24);
    api.score(b.p.clone().setY(0.2), 120, 'SPLASH!'); api.event?.('boat', b);
  }
  function breakHydrant(Hd) {
    if (Hd.state) return;
    Hd.state = 1; Hd.spray = 6;
    hydMesh.setMatrixAt(Hd.i, ZERO); hydMesh.instanceMatrix.needsUpdate = true;
    api.score(new THREE.Vector3(Hd.x, 0.15, Hd.z), 40, 'SPLOOSH!');
  }

  // Called from main.js afterDamage: anything that broke nearby reacts.
  function onDamage(pos, n, b) {
    sites.onDamage(pos, n, b);
    burst(pos.x, pos.y, pos.z, Math.min(8, 2 + n));
    scareBirds(pos, 2.2);
    for (const L of lights) { const d = Math.hypot(L.x - pos.x, L.z - pos.z); if (d < 1.4) L.flick = Math.max(L.flick, 1.2 - d * 0.5); if (d < 0.14 && pos.y < 0.25) knock(L, L.x - pos.x, L.z - pos.z); }
    for (const S of signals) if (Math.hypot(S.x - pos.x, S.z - pos.z) < 0.14 && pos.y < 0.25) knock(S, S.x - pos.x, S.z - pos.z);
    for (const Hd of hydrants) if (Math.hypot(Hd.x - pos.x, Hd.z - pos.z) < 0.16 && pos.y < 0.2) breakHydrant(Hd);
    if (train.wreck <= 0) for (const c of train.cars) if (c.p.distanceTo(pos) < 0.22) { derail(c.p.x - pos.x, 0.8, c.p.z - pos.z, c.p); break; }
    if (b && b.aliveCount < b.n0 * 0.92) {
      let near = smokers.find(s => Math.hypot(s.x - pos.x, s.z - pos.z) < 0.35);
      if (!near) { if (smokers.length >= 10) smokers.shift(); near = { x: pos.x, y: pos.y, z: pos.z, t: 0, life: 0 }; smokers.push(near); }
      near.life = 14; near.y = Math.max(near.y, pos.y);
    }
  }

  // ---- per frame
  let sigT = 0;
  function update(dt, t, ctx) {
    const night = nightUniform.value;
    const s = ctx.scale;
    // hands and the monster's body
    const hits = [];
    if (ctx.play) {
      for (const h of ctx.hands) if (h.active) hits.push({ p: h.world, v: h.vel, fast: h.speed > 0.8, r: 0.07 * s });
      hits.push({ p: ctx.body, v: ctx.bodyVel || _a.set(0, 0, 0), fast: true, r: 0.16 * s, body: true });
    }
    let furnDirty = false;
    for (const H of hits) {
      if (!H.fast) continue;
      const low = H.body || H.p.y < 0.3 * s;
      if (low) {
        for (const L of lights) if (L.state !== 2 && Math.abs(L.x - H.p.x) < H.r + 0.02 && Math.abs(L.z - H.p.z) < H.r + 0.02 && Math.hypot(L.x - H.p.x, L.z - H.p.z) < H.r + 0.02) { knock(L, H.v.x || L.x - H.p.x, H.v.z || L.z - H.p.z); burst(L.x, 0.15, L.z, 4); api.sound?.('clang'); if (!H.body) api.score(new THREE.Vector3(L.x, 0.2, L.z), 15, 'CLANG!'); }
        for (const S of signals) if (S.state !== 2 && Math.hypot(S.x - H.p.x, S.z - H.p.z) < H.r + 0.02) { knock(S, H.v.x || S.x - H.p.x, H.v.z || S.z - H.p.z); burst(S.x, 0.13, S.z, 4); api.sound?.('clang'); }
        for (const Hd of hydrants) if (!Hd.state && Math.hypot(Hd.x - H.p.x, Hd.z - H.p.z) < H.r + 0.02) breakHydrant(Hd);
        if (harbor) for (const b of boats) if (!b.flip && Math.hypot(b.x - H.p.x, b.z - H.p.z) < H.r + 0.2) flipBoat(b, H.v.x);
      }
      if (train.wreck <= 0) for (const c of train.cars) if (Math.hypot(c.p.x - H.p.x, c.p.z - H.p.z) < H.r + 0.1 && (H.body ? true : Math.abs(c.p.y + 0.04 - H.p.y) < H.r + 0.08)) { derail(H.v.x, H.v.y + 0.5, H.v.z, c.p); break; }
      // the elevated track: the monster's body or a claw at deck height or below smashes through it
      // the body can't pass it (main.js stops you at the track): leaning on it gives a clang and a shake
      if (H.body) {
        const lean = track.n > 0 && nearTrack(H.p.x, H.p.z, 0) && track.spans.some(sp => spanDist2(sp, H.p.x, H.p.z) < (H.r + 0.1) ** 2);
        if (lean && !leaning && bumpCd <= 0) bumpTrack(H.p);
        leaning = lean;
      }
      else if (H.p.y < train.y + 0.03 + H.r) hitTrack(H.p.x, H.p.z, H.r + 0.05, H.v.x, H.v.z, 1);
      if (!H.body && blimp.position.distanceTo(H.p) < 0.42 + H.r) hitBlimp(H.v.x, H.v.z, 'claw');
      if (!H.body) for (const fl of flocks) if (fl.flee <= 0 && fl.c.distanceTo(H.p) < 0.6) { fl.flee = 5; api.sound?.('tweet'); }
    }
    if (ctx.play) scareBirds(ctx.body.clone().setY(ctx.body.y), 0.9 * s);
    if (ctx.play && ctx.blobs) for (const L of ctx.blobs) if (L.life > 0) breathAt(L.m.position, 0.06);

    // street furniture animation
    for (const L of lights) {
      let ch = false;
      if (L.state === 2 && L.fall < 1) { L.fall = Math.min(1, L.fall + dt * 2.5); ch = true; }
      if (L.flick > 0) { L.flick -= dt; ch = true; }
      if (ch) { placeUpright(poleMesh, L, 1, bulbMesh); furnDirty = true; }
    }
    for (const S of signals) if (S.state === 2 && S.fall < 1) { S.fall = Math.min(1, S.fall + dt * 2.5); placeUpright(sigMesh, S, 1); furnDirty = true; }
    if (furnDirty) { poleMesh.instanceMatrix.needsUpdate = true; bulbMesh.instanceMatrix.needsUpdate = true; sigMesh.instanceMatrix.needsUpdate = true; }
    bulbMat.color.setRGB(1, 0.93, 0.7).lerp(_c.set(0xb0bec5), 1 - night);
    // traffic signal lamps: green 3 s, yellow 1 s, red 4 s
    sigT += dt;
    for (const S of signals) {
      if (S.state === 2 || S.dark) { lampMesh.setMatrixAt(S.i, ZERO); continue; }
      const c = (sigT + S.ph) % 8, slot = c < 3 ? 2 : c < 4 ? 1 : 0;
      lampMesh.setColorAt(S.i, _c.set(slot === 2 ? 0x00e676 : slot === 1 ? 0xffd600 : 0xff1744));
      _p.set(0.0, 0.138 - slot * 0.013, 0.0665).applyAxisAngle(UP, S.yaw);
      _m.makeTranslation(S.x + _p.x, _p.y, S.z + _p.z); lampMesh.setMatrixAt(S.i, _m);
    }
    lampMesh.instanceMatrix.needsUpdate = true; if (lampMesh.instanceColor) lampMesh.instanceColor.needsUpdate = true;
    // hydrant fountains
    for (const Hd of hydrants) if (Hd.spray > 0) {
      Hd.spray -= dt;
      for (let k = 0; k < 3; k++) emit(water, Hd.x, 0.02, Hd.z, rnd(-0.12, 0.12), rnd(1.0, 1.35), rnd(-0.12, 0.12), rnd(0.5, 0.7), 0.012, 0.007, -4, 0xd6f1ff);
    }

    // train
    const total = pathLen();
    if (train.wreck > 0) {
      train.wreck -= dt;
      for (const c of train.cars) {
        c.v.y -= 4 * dt; c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0) { c.p.y = 0; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; c.spin.multiplyScalar(0.6); }
        c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      }
      if (train.wreck <= 0) { // back on an unbroken stretch; if the track is mostly rubble, the trains stop running
        let ok = false;
        for (let k = 0; k < 30 && !ok; k++) { train.s = Math.random() * total; ok = trainFits(train.s); }
        train.gone = !ok || track.broken > track.n * 0.6;
        for (const c of train.cars) c.rot.set(0, 0, 0);
      }
    } else if (!train.gone) {
      train.s += train.speed * dt;
      train.cars.forEach((c, i) => { c.yaw = pathAt(train.s - i * CAR_GAP, c.p); c.rot.set(0, c.yaw, 0); });
      // runs off the end of a smashed span and dives into the gap
      if (track.broken && spanAt(train.s + 0.12)?.broken) { const y = train.cars[0].yaw; derail(Math.cos(y) * 1.3, 0.3, -Math.sin(y) * 1.3, train.cars[0].p); }
    }
    updateTrack(dt); if (bumpCd > 0) bumpCd -= dt;
    train.cars.forEach((c, i) => {
      const fade = train.gone && train.wreck <= 0 ? 0 : train.wreck > 0 && train.wreck < 0.6 ? train.wreck / 0.6 : 1;
      _m.compose(c.p, _q.setFromEuler(c.rot), _s.setScalar(fade));
      carMesh.setMatrixAt(i, _m); winMesh.setMatrixAt(i, _m);
    });
    carMesh.instanceMatrix.needsUpdate = true; winMesh.instanceMatrix.needsUpdate = true;

    // boats
    if (harbor) {
      boats.forEach((b, i) => {
        if (b.respawn > 0) { b.respawn -= dt; if (b.respawn <= 0) resetBoat(b, i); hullMesh.setMatrixAt(i, ZERO); cabMesh.setMatrixAt(i, ZERO); return; }
        let roll = Math.sin(t * 1.7 + b.bob) * 0.06, y = 0.014 + Math.sin(t * 2.1 + b.bob) * 0.004;
        if (b.flip > 0) {
          b.flip = Math.min(1, b.flip + dt * 1.6); roll = b.flipDir * Math.PI * b.flip;
          if (b.flip >= 1) { b.sink += dt; y -= b.sink * 0.04; if (b.sink > 2.5) { b.respawn = 5; } }
        } else {
          b.x += b.dir * b.speed * dt;
          if (b.x > harbor.x1 - 0.2) b.dir = -1; if (b.x < harbor.x0 + 0.2) b.dir = 1;
        }
        b.p.set(b.x, y, b.z);
        _q.setFromEuler(_e.set(roll, b.dir > 0 ? 0 : Math.PI, 0, 'YXZ'));
        _m.compose(b.p, _q, _s.set(1, 1, 1));
        hullMesh.setMatrixAt(i, _m); cabMesh.setMatrixAt(i, _m);
      });
      hullMesh.instanceMatrix.needsUpdate = true; cabMesh.instanceMatrix.needsUpdate = true;
      // foam rings in the water shader follow the boats and fade as a boat sinks
      api.world.setBoatFoam?.(boats.map(b => ({ x: b.x, z: b.z, on: b.respawn > 0 ? 0 : Math.max(0, 1 - b.sink * 0.4) })));
    }

    // blimp: a slow lazy circle; bops knock it around, the last hit deflates it and it spirals down
    bl.cd -= dt;
    if (bl.respawn > 0) {
      bl.respawn -= dt;
      if (bl.respawn <= 0) { bl.hp = 3; bl.squash = 1; blimp.visible = true; blimp.scale.set(1, 1, 1); blimp.rotation.set(0, 0, 0); bl.a += Math.PI; blimp.position.set(Math.cos(bl.a) * bl.r, bl.y + 3, Math.sin(bl.a) * bl.r); }
    } else if (bl.down > 0) {
      bl.down += dt;
      bl.squash = Math.max(0.35, bl.squash - dt * 0.25);
      blimp.scale.set(0.6 + bl.squash * 0.4, bl.squash, bl.squash);
      blimp.rotation.y += bl.spin * dt; blimp.rotation.z = Math.sin(bl.down * 9) * 0.35;
      bl.vel.y = Math.max(bl.vel.y - dt * 0.6, -0.55);
      blimp.position.addScaledVector(bl.vel, dt);
      _a.set(-0.5, 0, 0).applyQuaternion(blimp.quaternion).multiplyScalar(blimp.scale.x).add(blimp.position);
      if (Math.random() < 0.6) emit(smoke, _a.x, _a.y, _a.z, rnd(-0.05, 0.05), rnd(0, 0.05), rnd(-0.05, 0.05), rnd(1, 1.5), 0.03, 0.09, 0.03, 0xe0e0e0);
      if (blimp.position.y < 0.12) { // landed in a heap
        burst(blimp.position.x, 0.1, blimp.position.z, 16);
        for (let i = 0; i < 14; i++) emit(smoke, blimp.position.x + rnd(-0.3, 0.3), 0.05, blimp.position.z + rnd(-0.3, 0.3), rnd(-0.2, 0.2), rnd(0.1, 0.3), rnd(-0.2, 0.2), rnd(1.5, 2.5), 0.06, 0.18, 0.02, 0xbdbdbd);
        api.sound?.('crash');
        blimp.visible = false; bl.down = 0; bl.respawn = 10;
      }
    } else if (bl.bop > 0) {
      bl.bop -= dt;
      blimp.position.addScaledVector(bl.vel, dt); bl.vel.multiplyScalar(1 - dt * 0.8);
      blimp.rotation.y += bl.spin * dt; bl.spin *= 1 - dt * 0.8;
      blimp.rotation.z = Math.sin(t * 8) * 0.3 * Math.min(1, bl.bop);
      if (bl.hp < 3 && Math.random() < 0.4) emit(smoke, blimp.position.x, blimp.position.y, blimp.position.z, rnd(-0.05, 0.05), rnd(0, 0.05), rnd(-0.05, 0.05), rnd(0.8, 1.2), 0.03, 0.07, 0.03, 0xeeeeee);
      if (bl.bop <= 0) blimp.rotation.z = 0;
    } else {
      bl.a += dt * 0.03;
      bl.home.set(Math.cos(bl.a) * bl.r, bl.y + Math.sin(t * 0.4) * 0.08 - (3 - bl.hp) * 0.15, Math.sin(bl.a) * bl.r);
      blimp.position.lerp(bl.home, Math.min(1, dt * 0.6));
      const want = -bl.a - Math.PI / 2;
      let d = want - blimp.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      blimp.rotation.y += d * Math.min(1, dt * 1.5);
      if (bl.hp < 3 && Math.random() < 0.15 * (3 - bl.hp)) { _a.set(-0.45, 0, 0).applyQuaternion(blimp.quaternion).add(blimp.position); emit(smoke, _a.x, _a.y, _a.z, 0, 0.03, 0, 1.2, 0.02, 0.07, 0.02, 0xeeeeee); }
    }

    // birds
    let bi = 0;
    for (const fl of flocks) {
      fl.a += fl.spd * dt * (fl.flee > 0 ? 2.5 : 1);
      if (fl.flee > 0) { fl.flee -= dt; fl.off.y = Math.min(fl.off.y + dt * 0.8, 2.5); } else fl.off.y = Math.max(fl.off.y - dt * 0.3, 0);
      fl.c.set(Math.cos(fl.a) * fl.r, fl.y + fl.off.y, Math.sin(fl.a) * fl.r);
      const spread = 1 + Math.min(fl.flee, 2) * 1.5;
      for (const b of fl.birds) {
        const flap = Math.sin(t * (fl.flee > 0 ? 28 : 14) + b.ph);
        _p.copy(b.o).multiplyScalar(spread).add(fl.c);
        if (fl.flee > 0) _p.addScaledVector(b.sp, (5 - fl.flee) * 0.25);
        _q.setFromEuler(_e.set(0, -fl.a + (fl.spd > 0 ? Math.PI : 0), 0));
        _m.compose(_p, _q, _s.set(1.4, 1 + flap * 1.6, 1.4));
        birdMesh.setMatrixAt(bi++, _m);
      }
    }
    birdMesh.instanceMatrix.needsUpdate = true;

    // smoke columns
    for (let i = smokers.length - 1; i >= 0; i--) {
      const sm = smokers[i]; sm.life -= dt; sm.t -= dt;
      if (sm.life <= 0) { smokers.splice(i, 1); continue; }
      if (sm.t <= 0) {
        sm.t = 0.16;
        const g = 0.35 + Math.random() * 0.25;
        emit(smoke, sm.x + rnd(-0.04, 0.04), sm.y + 0.03, sm.z + rnd(-0.04, 0.04), rnd(-0.03, 0.03) + 0.03, rnd(0.12, 0.2), rnd(-0.03, 0.03), rnd(3.0, 4.0), 0.04, 0.2, 0.01, _c.setRGB(g, g, g * 1.04).getHex());
      }
    }
    sites.update(dt, t, hits);
    stepPool(sparks, dt); stepPool(smoke, dt); stepPool(water, dt);
  }
  // power cut (fx.js blackouts): lights and signals within r of (x, z) go dark until power comes back
  function setPower(x, z, r, on) {
    for (const L of lights) if (Math.hypot(L.x - x, L.z - z) < r && !!L.dark === on) { L.dark = !on; placeUpright(poleMesh, L, 1, bulbMesh); }
    for (const S of signals) if (Math.hypot(S.x - x, S.z - z) < r) S.dark = !on;
    poleMesh.instanceMatrix.needsUpdate = true; bulbMesh.instanceMatrix.needsUpdate = true;
  }
  function setAR(on) { root.visible = true; city.visible = true; trackMesh.visible = !on; hullMesh.visible = cabMesh.visible = !on; }
  const api2 = { group: root, setLevel, onDamage, update, setAR, setPower, breathRay, breathAt, bl, sites, onCapDrop: (cap) => sites.onCapDrop(cap), train, track, hitTrack, boats, flocks, smokers, blimp, get lights() { return lights; }, get hydrants() { return hydrants; } };
  window.__life = api2; // for tests
  return api2;
}
