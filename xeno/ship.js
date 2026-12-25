// Xeno's room: a round, grown-not-built alien bay with a wide window on space.
//
//   import { createShip } from './ship.js'
//   const ship = createShip({ scene, renderer });      // builds everything and adds it to the scene
//   ship.update(dt, time)                              // every frame (seconds)
//   ship.growth(0..1)                                  // lights the ring in the floor around the dais
//   ship.stage(1..4)                                   // lights that many lamps over the sealed door
//   ship.dais.setHeight(0..0.75)                       // top of the round pad, in metres
//   ship.dais.{x,z,r} · ship.nest.{x,z,r,y} · ship.door.{x,y,z} · ship.lights · ship.env (reflections)
//
// Metres, floor at y = 0, the player stands at (0,0,0) facing -z. The camera needs far >= 110.
//
// How it stays cheap: everything solid is merged into a few vertex-coloured meshes. Only three real
// lights exist; all the pools of light from plants, tanks, window and ceiling ring are worked out once
// per vertex at load (bake) and stored in the aGlow attribute. Everything that glows is one mesh, with
// a channel number per vertex, so lamps and rings switch on through uniforms.
import * as THREE from 'three';

const CX = 0, CZ = -2.5, R = 7.5, H = 5.5;       // the bay
const DAIS = { x: 0, z: -0.85, r: 0.5 };
const NEST = { x: -2.8, z: -3.6, r: 0.85, y: 0.07 };
const DOOR_A = 73 * Math.PI / 180, DOOR_Y = 1.55; // angle from the window, to the right
const TANK_A = -73 * Math.PI / 180;
const D2R = Math.PI / 180, TAU = Math.PI * 2;
const CH = { on: 0, breathe: 1, growth: 2, lamp: 3, glyph: 7, flow: 8 };

const { sin, cos, abs, min, max, pow, sqrt, PI, floor } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const col = (h) => new THREE.Color(h);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rr = (a, b) => a + (b - a) * rnd();

/* ---------- geometry builder ---------- */

class Build {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.emit = []; this.sway = []; this.chan = []; this.idx = []; this.m = null; }
  // A grid over f(u,v) -> Vector3. The front faces along du x dv. o: c colour or fn(u,v), e emitted light (same),
  // sway fn(u,v) -> weight, ph sway phase, ch channel, p channel parameter, uvs texture scale, flip.
  surf(nu, nv, f, o = {}) {
    const base = this.pos.length / 3, e = 0.004, s = o.flip ? -1 : 1, uvs = o.uvs || [1, 1];
    const at = (u, v) => { const p = f(u, v); return this.m ? p.applyMatrix4(this.m) : p; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), cu = clamp(u, 0.01, 0.99), cv = clamp(v, 0.01, 0.99);
      const n = at(cu + e, cv).sub(at(cu - e, cv)).cross(at(cu, cv + e).sub(at(cu, cv - e))).normalize().multiplyScalar(s);
      const c = typeof o.c === 'function' ? o.c(u, v, p) : o.c || WHITE;
      const g = typeof o.e === 'function' ? o.e(u, v, p) : o.e || BLACK;
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u * uvs[0], v * uvs[1]);
      this.col.push(c.r, c.g, c.b); this.emit.push(g.r, g.g, g.b);
      this.sway.push(o.sway ? o.sway(u, v) : 0, o.ph || 0);
      this.chan.push(o.ch || 0, typeof o.p === 'function' ? o.p(u, v) : o.p || 0);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * w + i, b = a + 1, c = a + w + 1, d = a + w;
      if (o.flip) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d);
    }
    return this;
  }
  tube(path, rad, nu, nv, o = {}) { // path(v) -> Vector3, rad(v, angle) -> metres (or [across, out])
    const ref = o.ref || V(0.13, 0.21, 0.97);
    return this.surf(nu, nv, (u, v) => {
      const p = path(v), t = path(v + 0.01).sub(path(v - 0.01)).normalize();
      const n = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), b = t.cross(n);
      const a = u * TAU; let r = rad(v, a); if (!Array.isArray(r)) r = [r, r];
      return p.addScaledVector(n, cos(a) * r[0]).addScaledVector(b, sin(a) * r[1]);
    }, o);
  }
  ball(c, rx, ry, rz, nu, nv, o = {}) {
    return this.surf(nu, nv, (u, v) => { const a = u * TAU, q = v * PI; return V(c.x + cos(a) * sin(q) * rx, c.y - cos(q) * ry, c.z - sin(a) * sin(q) * rz); }, o);
  }
  // spin a profile (v -> [radius, height]) listed bottom to top around a vertical line
  lathe(cx, cz, prof, nu, nv, o = {}) {
    return this.surf(nu, nv, (u, v) => { const a = u * TAU, [r, y] = prof(v); return V(cx + cos(a) * r, y, cz - sin(a) * r); }, o);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('uv', F(this.uv, 2));
    g.setAttribute('color', F(this.col, 3)); g.setAttribute('aGlow', F(this.emit, 3));
    g.setAttribute('aSway', F(this.sway, 2)); g.setAttribute('aChan', F(this.chan, 2));
    g.setIndex(this.idx); return g;
  }
}
const WHITE = col(0xffffff), BLACK = col(0x000000);

/* ---------- the wall's shape ---------- */

const ARC = (() => { // a squarish dome, resampled so equal steps are equal metres
  const pts = []; let len = 0;
  for (let i = 0; i <= 600; i++) {
    const a = pow(i / 600, 2) * PI / 2, q = [R * sqrt(max(0, cos(a))), H * sqrt(sin(a))];
    if (i) len += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]);
    pts.push([q[0], q[1], len]);
  }
  return { pts, len };
})();
function prof(s) { // s metres up the wall from the floor -> [radius, height]
  const p = ARC.pts; s = clamp(s, 0, ARC.len);
  let a = 0, b = p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (p[m][2] <= s) a = m; else b = m; }
  const t = (s - p[a][2]) / (p[b][2] - p[a][2] || 1);
  return [mix(p[a][0], p[b][0], t), mix(p[a][1], p[b][1], t)];
}
function wall(th, s, inset = 0) {
  const [r, y] = prof(s), [r2, y2] = prof(s + 0.05), [r1, y1] = prof(s - 0.05), L = Math.hypot(r2 - r1, y2 - y1) || 1;
  const rr2 = r - inset * (y2 - y1) / L, yy = y + inset * (r2 - r1) / L;
  return V(CX + sin(th) * rr2, yy, CZ - cos(th) * rr2);
}
const S_TOP = 6.0;                                   // the band where wall becomes ceiling
const WIN = { half: 47 * D2R, edge: 54 * D2R, s: 2.92, h: 2.3 };
const RIBS = [54, 92, 116, 138, 159, 180, -159, -138, -116, -92, -54].map((d) => d * D2R);

/* ---------- textures ---------- */

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function noiseGrid(n) { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; }
const NG = noiseGrid(64);
function noise(x, y, per = 64) { // tiles every `per` cells
  const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const g = (a, b) => NG[(((b % per) + per) % per) * 64 + (((a % per) + per) % per)];
  return mix(mix(g(xi, yi), g(xi + 1, yi), ux), mix(g(xi, yi + 1), g(xi + 1, yi + 1), ux), uy);
}
function fbm(x, y, oct, per = 64) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f, min(64, per * f)); a *= 0.5; f *= 2; } return s; }

function hideTextures(aniso) { // soft scaly skin: a normal map and a matching grey map, both tile
  const N = 512, G = 7, h = new Float32Array(N * N), px = [], py = [];
  for (let i = 0; i < G * G; i++) { px.push(rnd()); py.push(rnd()); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wx = x / N * G + noise(x / 32, y / 32, 16) * 0.5, wy = y / N * G + noise(x / 32 + 9, y / 32 + 5, 16) * 0.5, cx = floor(wx), cy = floor(wy);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((cy + j + G) % G) * G + ((cx + i + G) % G), dx = cx + i + px[k] - wx, dy = cy + j + py[k] - wy, d = sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    h[y * N + x] = smooth(0, 0.42, d2 - d1) * 0.85 + fbm(x / 16, y / 16, 3, 32) * 0.3;
  }
  const nc = canvas(N, N), gc = canvas(N, N), nx = nc.getContext('2d'), gx = gc.getContext('2d');
  const ni = nx.createImageData(N, N), gi = gx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => h[((b + N) % N) * N + ((a + N) % N)], k = (y * N + x) * 4;
    const dx = (at(x - 1, y) - at(x + 1, y)) * 3.2, dy = (at(x, y + 1) - at(x, y - 1)) * 3.2, l = 1 / sqrt(dx * dx + dy * dy + 1);
    ni.data[k] = (dx * l * 0.5 + 0.5) * 255; ni.data[k + 1] = (dy * l * 0.5 + 0.5) * 255; ni.data[k + 2] = (l * 0.5 + 0.5) * 255; ni.data[k + 3] = 255;
    const g = clamp(0.76 + 0.22 * h[y * N + x]) * 255; gi.data[k] = gi.data[k + 1] = gi.data[k + 2] = g; gi.data[k + 3] = 255;
  }
  nx.putImageData(ni, 0, 0); gx.putImageData(gi, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { normal: T(nc), grey: T(gc, true) };
}

function floorTexture(aniso) { // sunflower-spiral plates, with soft contact shadows painted in
  const N = 1024, c = canvas(N, N), g = c.getContext('2d'), K = N / 15, X = (x) => (x + 7.5) * K, Z = (z) => (z + 10) * K;
  g.fillStyle = '#7d6c98'; g.fillRect(0, 0, N, N);
  const ox = X(CX), oz = Z(CZ), rad = (r0, r1, stops, x = ox, z = oz) => {
    const q = g.createRadialGradient(x, z, r0 * K, x, z, r1 * K); stops.forEach(([t, s]) => q.addColorStop(t, s));
    g.fillStyle = q; g.fillRect(0, 0, N, N);
  };
  rad(0, 7.5, [[0, 'rgba(176,150,190,.5)'], [0.55, 'rgba(110,88,150,.25)'], [0.8, 'rgba(30,18,52,.45)'], [1, 'rgba(8,4,18,.9)']]);
  const spiral = (n, dir, w, style, off) => {
    g.strokeStyle = style; g.lineWidth = w; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      g.beginPath();
      for (let r = 0.3; r <= 5.9; r += 0.1) { const a = i / n * TAU + dir * Math.log(r) * 0.95; g[r === 0.3 ? 'moveTo' : 'lineTo'](ox + cos(a) * r * K + off, oz + sin(a) * r * K + off); }
      g.stroke();
    }
  };
  for (const [n, d] of [[21, 1], [13, -1.35]]) { spiral(n, d, 4, 'rgba(18,8,34,.42)', 0); spiral(n, d, 1.5, 'rgba(226,196,230,.28)', 3); }
  for (const r of [0.3, 5.9, 6.25]) { g.beginPath(); g.arc(ox, oz, r * K, 0, TAU); g.lineWidth = 7; g.strokeStyle = 'rgba(16,8,30,.7)'; g.stroke(); g.beginPath(); g.arc(ox, oz, (r + 0.06) * K, 0, TAU); g.lineWidth = 2; g.strokeStyle = 'rgba(230,200,230,.3)'; g.stroke(); }
  const shadow = (x, z, r0, r1, a) => rad(r0, r1, [[0, `rgba(6,2,14,${a})`], [0.35, `rgba(6,2,14,${a * 0.55})`], [1, 'rgba(6,2,14,0)']], X(x), Z(z));
  shadow(DAIS.x, DAIS.z, 0.5, 1.05, 0.75); shadow(NEST.x, NEST.z, 1.05, 2.0, 0.85);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}

function skyTexture() {
  const W = 768, Ht = 384, c = canvas(W, Ht), g = c.getContext('2d'), im = g.createImageData(W, Ht);
  const a = [10, 5, 26], b = [112, 40, 128], d = [255, 138, 72], e = [36, 58, 150];
  for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 9, v = y / Ht * 4.5, wx = fbm(u + 3, v + 7, 4) * 2.4, wy = fbm(u + 11, v + 2, 4) * 2.4;
    const n = fbm(u + wx, v + wy, 5), m = fbm(u * 1.6 + wy + 20, v * 1.6 + wx, 5), band = Math.exp(-pow((y / Ht - 0.44 - (x / W - 0.5) * 0.5) * 4.2, 2));
    const p = smooth(0.42, 0.8, n) * (0.15 + 0.75 * band), q = pow(smooth(0.45, 0.8, m), 1.6) * band * 1.1, s = smooth(0.35, 0.8, 1 - n) * 0.3, dark = 1 - 0.75 * smooth(0.5, 0.66, m) * smooth(0.52, 0.4, n);
    const k = (y * W + x) * 4, dz = (rnd() - 0.5) * 3;
    for (let i = 0; i < 3; i++) im.data[k + i] = clamp((a[i] + b[i] * p + d[i] * q + e[i] * s) * dark + dz, 0, 255);
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function planetTexture() {
  const W = 512, Ht = 256, c = canvas(W, Ht), g = c.getContext('2d'), im = g.createImageData(W, Ht);
  const pal = ['#5a2348', '#a8485a', '#e9935e', '#f7d3a0', '#d97a5c', '#8a3560', '#f0b27c', '#fbe6c4', '#b4546a', '#4b2150'].map((h) => new THREE.Color(h).convertLinearToSRGB());
  for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 8, v = y / Ht, w = (fbm(u, v * 14, 4, 8) - 0.5) * 0.09 + (fbm(u * 2, v * 40, 3, 16) - 0.5) * 0.035;
    const s = clamp(v + w) * (pal.length - 1), i = min(pal.length - 2, floor(s)), f = smooth(0.15, 0.85, s - i), st = 0.86 + 0.28 * noise(3, (v + w) * 60);
    const k = (y * W + x) * 4;
    im.data[k] = clamp(mix(pal[i].r, pal[i + 1].r, f) * st) * 255; im.data[k + 1] = clamp(mix(pal[i].g, pal[i + 1].g, f) * st) * 255;
    im.data[k + 2] = clamp(mix(pal[i].b, pal[i + 1].b, f) * st) * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

/* ---------- materials ---------- */

const SWAY = `
  float sw = aSway.x * aSway.x;
  SWAYPOS.x += sw * (sin(uTime * .7 + aSway.y) * .05 + sin(uTime * 1.7 + aSway.y * 2.3) * .012);
  SWAYPOS.z += sw * cos(uTime * .55 + aSway.y * 1.7) * .045;`;
const LEVEL = ` // how bright a channel is right now
  uniform float uTime, uGrow, uGlyph, uLamp[4];
  float level(vec2 c) {
    if (c.x < .5) return 1.;
    if (c.x < 1.5) return .8 + .2 * sin(uTime * .9 + c.y);
    if (c.x < 2.5) return .1 + smoothstep(c.y - .083, c.y, uGrow + .0001) * (.95 + .2 * sin(uTime * 2. - c.y * 9.));
    if (c.x < 6.5) return uLamp[int(c.x - 2.5)];
    if (c.x < 7.5) return uGlyph * (.75 + .25 * sin(uTime * .8 + c.y));
    return .35 + .9 * pow(.5 + .5 * sin(c.y * 9. - uTime * 1.1), 8.);
  }`;

function litMaterial(U, opts) { // standard material + baked light (aGlow) + optional sway
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'attribute vec3 aGlow; attribute vec2 aSway; varying vec3 vGlow; uniform float uTime;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow;' + SWAY.replaceAll('SWAYPOS', 'transformed'));
    sh.fragmentShader = 'varying vec3 vGlow;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vGlow * diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => 'xeno-lit';
  return m;
}
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/* ---------- plants ---------- */

const PLUM = col(0x3a1c5c), VIOLET = col(0x6a3d9c), ROSE = col(0xc2457e), AMBER = col(0xffa03c), HONEY = col(0xffc46b), LILAC = col(0xb58cff), MINTY = col(0x6fd8c0);
const lerpC = (a, b, t) => a.clone().lerp(b, clamp(t));

function lanternPlant(P, G, L, x, z, s, n, tint) { // arching stems with glowing hanging bulbs
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rr(-0.4, 0.4), h = s * rr(0.7, 1.25), out = s * rr(0.22, 0.42), ph = rnd() * TAU, bx = cos(a), bz = sin(a);
    const path = (v) => V(x + bx * out * v * v, h * (v * 1.35 - 0.38 * v * v * v), z + bz * out * v * v);
    const tip = path(1), br = s * rr(0.075, 0.12);
    P.tube(path, (v) => s * mix(0.035, 0.012, v), 4, 6, { c: (u, v) => lerpC(PLUM, ROSE, v), sway: (u, v) => max(0, v) * h, ph });
    P.lathe(tip.x, tip.z, (v) => [br * 0.62 * sqrt(max(0, 1 - v * v)) + 0.002, tip.y - br * 0.3 + v * br * 0.8], 7, 3, { c: ROSE, sway: () => h, ph });
    G.ball(V(tip.x, tip.y - br * 0.75, tip.z), br * 0.85, br * 1.15, br * 0.85, 7, 5, { c: (u, v) => tint.clone().multiplyScalar(mix(1.35, 0.95, v)), ch: CH.breathe, p: ph, sway: () => h, ph });
    L.halo(V(tip.x, tip.y - br * 0.75, tip.z), br * 5, tint, 0.3, CH.breathe, ph, h);
  }
  L.light(V(x, s * 1.0, z), tint, 0.5 * s);
}
function frondPlant(P, x, z, s, n, cA, cB, tip) { // broad curling leaves with bright tips
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rr(-0.25, 0.25), h = s * rr(0.75, 1.2), out = s * rr(0.45, 0.75), w = s * rr(0.1, 0.16), ph = rnd() * TAU, bx = cos(a), bz = sin(a);
    P.surf(2, 6, (u, v) => {
      const k = (u - 0.5) * 2, wd = w * pow(sin(PI * clamp(0.06 + v * 0.94)), 0.7), r = out * pow(max(v, 0), 1.5) * 1.1, y = h * (v * 1.7 - 0.95 * v * v);
      return V(x + bx * r - bz * wd * k, y + abs(k) * wd * 0.45, z + bz * r + bx * wd * k);
    }, { c: (u, v) => lerpC(cA, cB, v * 1.1 - abs(u - 0.5) * 0.7), e: (u, v) => tip.clone().multiplyScalar(pow(v, 3) * 1.6 + (u === 0.5 ? 0.35 * v : 0)), sway: (u, v) => max(0, v) * h, ph });
  }
}
function capPlant(P, G, L, x, z, s, n, tint) { // stubby mushrooms with lit gills
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = i ? s * rr(0.25, 0.5) : 0, h = s * rr(0.3, 0.85) * (i ? 0.7 : 1), r = h * rr(0.42, 0.55), px = x + cos(a) * d, pz = z + sin(a) * d, ph = rnd() * TAU;
    P.tube((v) => V(px, h * v, pz), (v) => r * mix(0.3, 0.16, v), 6, 3, { c: (u, v) => lerpC(PLUM, LILAC, v * 0.6) });
    P.lathe(px, pz, (v) => [r * cos(v * PI / 2) * (1 + 0.06 * sin(v * 9)), h * 0.92 + sin(v * PI / 2) * r * 0.62], 10, 4, { c: (u, v) => lerpC(ROSE, VIOLET, v + 0.25 * sin(u * TAU * 3) * (1 - v)) });
    G.lathe(px, pz, (v) => [r * mix(0.15, 0.97, v), h * mix(1.0, 0.915, v)], 10, 1, { c: (u, v) => tint.clone().multiplyScalar(mix(1.3, 0.5, v)), ch: CH.breathe, p: ph });
    L.halo(V(px, h * 0.8, pz), r * 2.6, tint, 0.22, CH.breathe, ph, 0);
  }
  L.light(V(x, 0.35 * s, z), tint, 0.3 * s);
}

/* ---------- the ship ---------- */

export function createShip({ scene, renderer }) {
  seed = 7;
  const group = new THREE.Group(); group.name = 'xeno-ship';
  const U = { uTime: { value: 0 }, uGrow: { value: 0 }, uGlyph: { value: 0.55 }, uLamp: { value: [0.14, 0.14, 0.14, 0.14] } };
  const aniso = min(4, renderer.capabilities.getMaxAnisotropy());
  const hide = hideTextures(aniso);

  const S = new Build(), F = new Build(), P = new Build(), G = new Build(), D = new Build(), DG = new Build();
  const halos = [], baked = [];
  const L = {
    halo: (p, size, c, a, ch = 0, prm = 0, sway = 0) => halos.push({ p, size, c: c.clone().multiplyScalar(a), ch, prm, sway }),
    light: (p, c, i) => baked.push({ p, c, i }),
  };

  // floor
  F.surf(56, 15, (u, v) => { const r = max(v, 0) * 7.5, a = u * TAU; return V(CX + sin(a) * r, 0, CZ - cos(a) * r); });
  for (let i = 0; i < F.pos.length / 3; i++) { F.uv[i * 2] = (F.pos[i * 3] + 7.5) / 15; F.uv[i * 2 + 1] = 1 - (F.pos[i * 3 + 2] + 10) / 15; }

  // walls: padded rings between the ribs, plain around the window
  const wallC = (th, s, pad) => lerpC(lerpC(col(0x4d3f86), col(0x3c3078), smooth(1, 6, s)), col(0x7a62a8), pad * 0.4);
  const PAD = S_TOP / 6;
  const span = TAU - 2 * WIN.edge;
  S.surf(60, 24, (u, v) => {
    const s = v * S_TOP; return wall(WIN.edge + u * span, s, 0.13 * pow(abs(sin(PI * s / PAD)), 0.55));
  }, { c: (u, v) => wallC(0, v * S_TOP, pow(abs(sin(PI * v * 6)), 0.7)), uvs: [22, 5] });
  // the window's surround: from the opening out to the edges of its section
  const psi = []; for (let i = 0; i <= 64; i++) psi.push(i / 64 * TAU);
  const rim = (a, grow = 1) => { const c = abs(cos(a)) / (WIN.half * grow), s = abs(sin(a)) / (WIN.h * grow); return pow(pow(c, 2.8) + pow(s, 2.8), -1 / 2.8); };
  const box = (a) => { const c = cos(a), s = sin(a); return min(c ? WIN.edge / abs(c) : 1e9, s > 0 ? (S_TOP - WIN.s) / s : s < 0 ? WIN.s / -s : 1e9); };
  S.surf(64, 5, (u, v) => { const a = u * TAU, r = mix(rim(a), box(a) * 1.01, v); return wall(cos(a) * r, max(0, WIN.s + sin(a) * r)); }, { flip: true, c: (u, v) => wallC(0, 3, 0.1 + 0.5 * (1 - v)), uvs: [18, 2] });
  // ceiling
  S.surf(54, 6, (u, v) => { const s = mix(S_TOP, ARC.len - 0.02, v); return wall(u * TAU, s, 0.12 * abs(sin(v * PI * 3)) * abs(cos(u * TAU * 9 / 2))); }, { c: (u, v) => lerpC(col(0x3c3078), col(0x5f4c8a), v), uvs: [26, 5] });
  // band between wall and ceiling
  S.tube((v) => wall(v * TAU, S_TOP, 0.05), () => [0.17, 0.17], 6, 64, { ref: V(0, 1, 0), c: col(0x7560a0), uvs: [1, 40] });
  // skirting root around the floor, with an amber line of light in front of it
  S.lathe(CX, CZ, (v) => [7.02 + 0.5 * v, 0.24 * sin(v * PI / 2)], 60, 2, { flip: true, c: col(0x6a4a80), uvs: [40, 1] });
  G.lathe(CX, CZ, (v) => [6.94 + v * 0.07, 0.01 + v * 0.02], 60, 1, { flip: true, c: AMBER.clone().multiplyScalar(0.75) });

  // ribs, like the inside of a great shell
  const ribC = (v) => lerpC(col(0xa892b8), col(0x8673a6), v * 1.3);
  const rib = (th, s0, k) => {
    const out = V(sin(th), 0, -cos(th));
    S.tube((v) => wall(th, mix(s0, ARC.len - 0.35, v), 0.06), (v) => {
      const b = k * (mix(0.32, 0.17, clamp(v * 1.4)) + (s0 ? 0 : 0.16 * pow(1 - clamp(v * 5), 2))) * (1 + 0.13 * sin(v * 17 * PI)); return [b * 0.72, b * 1.25];
    }, 6, 24, { ref: V(cos(th), 0, sin(th)), c: (u, v) => ribC(v).multiplyScalar(0.75 + 0.35 * sin(v * 17 * PI)), uvs: [1, 16] });
    if (!s0) for (const s of [1.35, 2.9]) {
      const p = wall(th, s, 0.4);
      G.ball(p, 0.05, 0.085, 0.05, 6, 5, { c: AMBER.clone().multiplyScalar(1.15), ch: CH.breathe, p: s + th * 3 });
      L.halo(p.clone().addScaledVector(out, -0.06), 0.3, AMBER, 0.22, CH.breathe, s + th * 3);
    }
  };
  RIBS.forEach((th) => rib(th, 0, 1));
  [-27, 0, 27].forEach((d) => rib(d * D2R, WIN.s + WIN.h + 0.1, 0.75));

  // window lip, a thin glowing seam inside it, and two slim struts
  const lip = (a, g, inset) => { const r = rim(a, g); return wall(cos(a) * r, WIN.s + sin(a) * r, inset); };
  S.tube((v) => lip(v * TAU, 1.03, 0.04), (v, a) => 0.2 * (1 + 0.09 * sin(v * TAU * 24)), 8, 72, { ref: V(0, 0.05, 1), c: (u, v) => lerpC(col(0x9a80b4), col(0x5a4488), 0.5 + 0.5 * sin(v * TAU * 24)), uvs: [1, 34] });
  G.tube((v) => lip(v * TAU, 0.965, 0.13), () => 0.018, 3, 72, { ref: V(0, 0.05, 1), c: HONEY.clone().multiplyScalar(1.1) });
  for (const sg of [-1, 1]) S.tube((v) => {
    const y = v * 2 - 1, th = sg * (0.36 + 0.1 * y * y); return wall(th, WIN.s + y * WIN.h * 0.98, 0.02);
  }, (v) => 0.055 + 0.1 * pow(abs(v * 2 - 1), 4), 6, 14, { c: col(0x6e4482), uvs: [1, 8] });

  // ceiling light ring on three arms, and the knot where the ribs meet
  const RY = 4.72, RR = 2.1;
  S.tube((v) => V(CX + cos(v * TAU) * RR, RY + 0.07, CZ - sin(v * TAU) * RR), () => [0.13, 0.2], 7, 40, { ref: V(0, 1, 0), c: col(0x6e4482), uvs: [1, 24] });
  G.lathe(CX, CZ, (v) => [RR - 0.13 + 0.26 * v, RY - 0.05 + 0.03 * cos(v * TAU)], 48, 3, { c: (u, v) => col(0xffc88a).multiplyScalar(0.8 + 1.1 * sin(v * PI)) });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; S.tube((v) => V(CX + cos(a) * RR * (1 - v * 0.75), RY + 0.1 + v * 0.75 - 0.18 * sin(v * PI), CZ + sin(a) * RR * (1 - v * 0.75)), (v) => 0.05 + 0.05 * v, 6, 8, { c: col(0x6e4482) }); }
  S.ball(V(CX, H - 0.02, CZ), 0.75, 0.42, 0.75, 16, 8, { c: (u, v) => lerpC(col(0x8a5a8e), col(0x3a2058), v * 2), uvs: [6, 3] });
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; G.ball(V(CX + cos(a) * 0.42, H - 0.36, CZ + sin(a) * 0.42), 0.055, 0.055, 0.055, 6, 4, { c: LILAC, ch: CH.breathe, p: a }); }

  // sealed door
  const dn = V(-sin(DOOR_A), 0, cos(DOOR_A)), dr = V(0, 1, 0).cross(dn), dp = wall(DOOR_A, DOOR_Y).addScaledVector(dn, 0.24);
  const DM = new THREE.Matrix4().makeBasis(dr, V(0, 1, 0), dn).setPosition(dp);
  S.m = G.m = DM;
  const ring = (r, z, rad, o, n = 40) => S.surf(7, n, (u, v) => { const a = v * TAU, b = u * TAU, q = r + cos(b) * rad[0]; return V(cos(a) * q, sin(a) * q, z + sin(b) * rad[1]); }, { flip: true, ...o });
  ring(1.36, 0, [0.21, 0.24], { c: (u, v) => col(0x9a628e).multiplyScalar(0.8 + 0.2 * sin(v * TAU * 24)), uvs: [1, 14] });
  ring(1.13, 0.05, [0.05, 0.06], { c: col(0xb07848) }, 36);
  for (let i = 0; i < 8; i++) S.surf(4, 6, (u, v) => { // eye-shaped blades, each riding over the next
    const r = mix(0.3, 1.12, u), a = (i + v) / 8 * TAU + (1 - u) * 0.95; return V(cos(a) * r, sin(a) * r, -0.02 + 0.075 * (v < 0.9 ? v / 0.9 : (1 - v) * 10) + 0.07 * (1 - u));
  }, { c: (u, v) => lerpC(col(0x3c2260), col(0x7a4a8c), v * 0.9), uvs: [2, 1] });
  S.surf(16, 5, (u, v) => { const a = u * TAU, r = 0.36 * cos(v * PI / 2); return V(cos(a) * r, sin(a) * r, 0.06 + 0.13 * sin(v * PI / 2)); }, { c: col(0x35205c), uvs: [3, 1] });
  const arc = (x, y, r, w, a0, a1, z, o) => G.surf(1, max(2, Math.ceil(abs(a1 - a0) * 4)), (u, v) => { const a = mix(a0, a1, v), q = r + (u - 0.5) * w; return V(x + cos(a) * q, y + sin(a) * q, z); }, o);
  const gl = (p) => ({ c: AMBER.clone().multiplyScalar(2.2), ch: CH.glyph, p });
  // the big glyph: a little creature curled round a star
  arc(0, 0, 0.2, 0.035, 0.5, 5.3, 0.2, gl(0)); arc(0.03, 0.02, 0.1, 0.03, 2.4, 6.6, 0.2, gl(1)); arc(0.03, 0.02, 0.022, 0.044, 0, TAU, 0.205, gl(2)); arc(0.2, -0.02, 0.018, 0.036, 0, TAU, 0.2, gl(3));
  for (let i = 0; i < 12; i++) { // twelve small ones round the frame
    const a = i / 12 * TAU + 0.26, x = cos(a) * 1.36, y = sin(a) * 1.36, t = rnd() * TAU;
    arc(x, y, 0.07, 0.02, t, t + rr(2.2, 4.8), 0.262, gl(i)); arc(x, y, 0.012, 0.024, 0, TAU, 0.262, gl(i));
    if (i % 2) arc(x, y, 0.04, 0.016, t + 3, t + 4.6, 0.262, gl(i));
  }
  const lampP = [];
  for (let i = 0; i < 4; i++) { // the four lamps
    const a = (132 - i * 28) * D2R, x = cos(a) * 1.83, y = sin(a) * 1.83, z = 0.12 + 0.05 * sin(a);
    S.ball(V(x, y, z - 0.06), 0.19, 0.19, 0.15, 10, 6, { c: col(0x8a5a8e), uvs: [2, 1] });
    G.ball(V(x, y, z + 0.06), 0.12, 0.12, 0.1, 12, 8, { c: AMBER.clone().multiplyScalar(1.7), ch: CH.lamp + i });
    const w = V(x, y, z + 0.18).applyMatrix4(DM); lampP.push(w); L.halo(w, 0.75, AMBER, 0.55, CH.lamp + i);
  }
  S.m = G.m = null;
  L.light(dp.clone().addScaledVector(dn, 0.6), HONEY, 0.35);

  // glowing veins under the floor skin: dais to door, dais to nest
  const vein = (x1, z1, bend, len) => G.surf(1, 26, (u, v) => {
    const a = V(DAIS.x, 0.006, DAIS.z), b = V(x1, 0.006, z1), d = b.clone().sub(a), n = V(-d.z, 0, d.x).normalize(), t = mix(0.8 / d.length(), 1, v);
    return a.addScaledVector(d, t).addScaledVector(n, bend * sin(t * PI) + 0.12 * sin(t * 11) + (0.5 - u) * 0.035);
  }, { flip: true, c: AMBER.clone().multiplyScalar(0.6), ch: CH.flow, p: (u, v) => v * len });
  const df = dp.clone().addScaledVector(dn, 0.35); vein(df.x, df.z, 0.6, 2); vein(NEST.x + 0.85, NEST.z + 0.75, -0.25, 0.9);

  // sleeping nest: plump petals round a soft bowl, lowest on the side he climbs in
  const open = Math.atan2(DAIS.z - NEST.z, DAIS.x - NEST.x);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 11 - k * 2; i++) {
    const n = 11 - k * 2, a = open + (i + 0.5 * k) / n * TAU, low = 0.55 + 0.45 * smooth(0.2, 1.4, abs(((a - open + PI * 3) % TAU) - PI)), rad = 1.12 - k * 0.2;
    S.m = new THREE.Matrix4().makeRotationY(-a).setPosition(NEST.x + cos(a) * rad, 0.06 + (k ? 0.06 : 0.05) * low, NEST.z + sin(a) * rad);
    S.ball(V(0, 0, 0), 0.22 - k * 0.03, (k ? 0.2 : 0.33) * low, 0.42 - k * 0.04, 9, 6, { c: (u, v) => k ? lerpC(col(0xb0603e), col(0xf0b070), v) : lerpC(col(0x4a2460), col(0xa85a80), v), uvs: [3, 2] });
  }
  S.m = null;
  S.lathe(NEST.x, NEST.z, (v) => { const r = 1.0 * (1 - v); return [r, NEST.y + 0.1 * pow(r, 4)]; }, 24, 4, { c: (u, v) => lerpC(col(0xe09a62), col(0xffd9a0), v), uvs: [8, 3] });
  L.light(V(NEST.x, 0.7, NEST.z), AMBER, 0.22);

  // three warm growing tanks on the left wall
  for (let i = -1; i <= 1; i++) {
    const th = TANK_A + i * 0.155, b = wall(th, 0, 0.45), h = i ? 1.55 : 2.05, r = i ? 0.24 : 0.29;
    S.lathe(b.x, b.z, (v) => [r * mix(1.75, 1.08, sin(v * PI / 2)), v * 0.42], 14, 5, { c: (u, v) => lerpC(PLUM, col(0x9a628e), v), uvs: [4, 1] });
    S.lathe(b.x, b.z, (v) => [r * (0.12 + 1.0 * cos(v * PI / 2)), 0.42 + h + 0.32 * sin(v * PI / 2)], 14, 5, { c: (u, v) => lerpC(col(0x9a628e), PLUM, v), uvs: [4, 1] });
    S.tube((v) => { const q = wall(th, 0.7 + h + 1.1 * v, -0.1), k = pow(max(v, 0), 2.5); return V(mix(b.x, q.x, k), q.y, mix(b.z, q.z, k)); }, () => 0.055, 6, 7, { c: PLUM });
    G.lathe(b.x, b.z, (v) => [r * (0.94 + 0.05 * sin(v * PI)), 0.4 + v * (h + 0.04)], 16, 8, { c: (u, v) => lerpC(col(0xff6a20), col(0xffd27a), v * v).multiplyScalar(0.42 + 0.35 * v), ch: CH.breathe, p: i * 2 });
    for (let k = 0; k < 6; k++) { const a = rnd() * TAU, y = rr(0.6, h + 0.2); G.ball(V(b.x + cos(a) * r * 0.93, y, b.z + sin(a) * r * 0.93), 0.035, 0.035, 0.035, 5, 4, { c: col(0xfff0c8).multiplyScalar(1.3) }); }
    L.light(V(b.x, 1.3, b.z).lerp(V(CX, 1.3, CZ), 0.12), AMBER, 0.6); L.halo(V(b.x, 0.4 + h / 2, b.z).lerp(V(CX, 1.2, CZ), 0.05), 1.7, AMBER, 0.13, CH.breathe, i * 2);
  }

  // plants round the wall: [degrees from the window, metres in from the wall, kind, size]
  for (const [d, inn, k, s] of [
    [-47, 0.75, 'lantern', 1.25], [-38, 0.65, 'frond', 0.75], [-28, 0.6, 'cap', 0.8], [-17, 0.7, 'frond', 0.5], [19, 0.6, 'cap', 0.7], [28, 0.65, 'frond', 0.6], [40, 0.65, 'cap', 0.95], [48, 0.8, 'lantern', 1.35],
    [95, 0.75, 'frond', 1.15], [103, 0.85, 'lantern', 1.55], [113, 0.7, 'cap', 1.0], [128, 0.75, 'frond', 1.25], [149, 0.8, 'lantern', 1.6], [168, 0.7, 'cap', 1.0],
    [-94, 0.8, 'frond', 1.2], [-105, 0.8, 'lantern', 1.5], [-126, 0.75, 'cap', 1.1], [-137, 0.8, 'frond', 1.2], [-150, 0.8, 'lantern', 1.5], [-170, 0.7, 'frond', 1.1],
  ]) {
    const p = wall(d * D2R, 0, inn);
    if (k === 'lantern') { lanternPlant(P, G, L, p.x, p.z, s, 5, d % 2 ? AMBER : col(0xff7f9e)); frondPlant(P, p.x, p.z, s * 0.4, 6, PLUM, ROSE, ROSE); }
    if (k === 'frond') frondPlant(P, p.x, p.z, s, 9, d % 2 ? PLUM : col(0x2c2a68), d % 2 ? ROSE : VIOLET, d % 2 ? AMBER : LILAC);
    if (k === 'cap') capPlant(P, G, L, p.x, p.z, s, 5, d % 2 ? HONEY : LILAC);
  }

  // dais: a rim in the floor, the growth ring, and the padded top that rises
  S.lathe(DAIS.x, DAIS.z, (v) => { const a = (1 - v) * PI; return [0.565 + 0.035 * cos(a) * -1, 0.028 * sin(a)]; }, 40, 4, { flip: true, c: col(0xb07848) });
  S.lathe(DAIS.x, DAIS.z, (v) => { const a = (1 - v) * PI; return [0.755 + 0.025 * cos(a) * -1, 0.022 * sin(a)]; }, 44, 4, { flip: true, c: col(0x8a5a8e) });
  for (const sg of [-1, 1]) for (let i = 0; i < 12; i++) G.surf(1, 3, (u, v) => { // fills from the player's side round to the back
    const a = sg * (i + 0.07 + v * 0.86) / 12 * PI, r = 0.625 + u * 0.085; return V(DAIS.x + sin(a) * r, 0.012, DAIS.z + cos(a) * r);
  }, { flip: sg < 0, c: col(0xff9a2c).multiplyScalar(1.1), ch: CH.growth, p: (i + 1) / 12 });
  D.lathe(0, 0, (v) => { // skirt, then cushion edge, then the flat top at y = 0
    if (v < 0.35) return [0.4 + 0.012 * sin(v * 90), mix(-0.95, -0.13, v / 0.35)];
    if (v < 0.8) { const a = (v - 0.35) / 0.45 * PI - PI / 2; return [mix(0.4, 0.42, clamp(a + 1.57)) + 0.08 * cos(a), -0.065 + 0.065 * sin(a)]; }
    return [0.42 * (1 - (v - 0.8) / 0.2), 0];
  }, 32, 20, { c: (u, v) => v < 0.33 ? col(0x3c2260) : lerpC(col(0x7a3f78), col(0xc07a8c), (v - 0.35) * 1.8).multiplyScalar(0.93 + 0.07 * sin(u * TAU * 12)), uvs: [8, 4] });
  for (let i = 0; i < D.pos.length / 3; i++) { D.uv[i * 2] = D.pos[i * 3] * 2.6; D.uv[i * 2 + 1] = (D.pos[i * 3 + 2] + D.pos[i * 3 + 1]) * 2.6; }
  for (const y of [-0.17, -0.4, -0.63]) DG.lathe(0, 0, (v) => [0.418, y + v * 0.025], 36, 1, { c: AMBER.clone().multiplyScalar(1.1) });

  /* bake the soft light */
  for (let i = -2; i <= 2; i++) L.light(wall(i * 0.32, WIN.s, 0.9), col(0x9a70ff), 1.0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; L.light(V(CX + cos(a) * RR, RY - 0.25, CZ + sin(a) * RR), col(0xffbe80), 1.25); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; L.light(V(CX + cos(a) * 1.6, RY + 0.35 - 0.3, CZ + sin(a) * 1.6), col(0xffb070), 0.35); }
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, p = V(CX + sin(a) * 6.75, 0.12, CZ - cos(a) * 6.75); L.light(p, AMBER, 0.09); }
  function bake(B, wrap, gain) {
    for (let i = 0; i < B.pos.length; i += 3) {
      const x = B.pos[i], y = B.pos[i + 1], z = B.pos[i + 2]; let r = 0, g = 0, b = 0;
      for (const l of baked) {
        const dx = l.p.x - x, dy = l.p.y - y, dz = l.p.z - z, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2) || 1;
        const k = max(0, ((dx * B.nor[i] + dy * B.nor[i + 1] + dz * B.nor[i + 2]) / d + wrap) / (1 + wrap)) * l.i / (d2 + 0.12);
        r += l.c.r * k; g += l.c.g * k; b += l.c.b * k;
      }
      B.emit[i] += r * gain; B.emit[i + 1] += g * gain; B.emit[i + 2] += b * gain;
      const ao = mix(0.5, 1, smooth(-0.05, 0.6, y)) * (B === S ? mix(1, 0.8, smooth(4.6, 5.5, y)) : 1); // darker into corners
      if (B !== F) { B.col[i] *= ao; B.col[i + 1] *= ao; B.col[i + 2] *= ao; }
    }
  }
  bake(S, 0.25, 1.5); bake(F, 0.1, 1.5); bake(P, 0.6, 1.2);

  /* meshes */
  const add = (geo, mat, name, order = 0, parent = group) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.renderOrder = order; parent.add(m); return m; };
  const nrm = hide.normal.clone(); nrm.repeat.set(13, 13); nrm.needsUpdate = true;
  const mShell = litMaterial(U, { map: hide.grey, normalMap: hide.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.55, metalness: 0 });
  const mFloor = litMaterial(U, { map: floorTexture(aniso), normalMap: nrm, normalScale: new THREE.Vector2(0.09, 0.09), roughness: 0.6, metalness: 0 });
  mFloor.color.set(0xa58fae);
  const mPlant = litMaterial(U, { roughness: 0.6, side: THREE.DoubleSide });
  const mGlow = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute vec3 color; attribute vec2 aSway, aChan; varying vec3 vC; ${LEVEL}
      void main() { vec3 p = position; ${SWAY.replaceAll('SWAYPOS', 'p')}
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec3 n = normalize(normalMatrix * normal);
        vC = color * level(aChan) * (.6 + .5 * abs(dot(n, normalize(mv.xyz)))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); ${OUT} }`,
  });
  add(S.geometry(), mShell, 'ship-shell', 2); add(F.geometry(), mFloor, 'ship-floor', 3); add(P.geometry(), mPlant, 'ship-plants', 1); add(G.geometry(), mGlow, 'ship-glow', 1);
  const pad = new THREE.Group(); pad.position.set(DAIS.x, 0.012, DAIS.z); group.add(pad);
  add(D.geometry(), mShell, 'dais', 0, pad); add(DG.geometry(), mGlow, 'dais-glow', 0, pad);

  // halos and drifting motes: camera-facing soft dots, one draw
  for (let i = 0; i < 80; i++) { const a = rnd() * TAU, r = sqrt(rnd()) * 6; halos.push({ p: V(CX + cos(a) * r, rr(0.4, 4), CZ + sin(a) * r), size: rr(0.012, 0.03), c: (i % 3 ? HONEY : LILAC).clone().multiplyScalar(0.7), ch: 0, prm: rnd() * TAU, sway: -1 }); }
  {
    const n = halos.length, p = [], c = [], q = [], h = [], idx = [];
    halos.forEach((o, i) => {
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(o.p.x, o.p.y, o.p.z); c.push(o.c.r, o.c.g, o.c.b); q.push(a, b, o.size); h.push(o.ch, o.prm, o.sway); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry(), At = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', At(p, 3)); g.setAttribute('color', At(c, 3)); g.setAttribute('aQuad', At(q, 3)); g.setAttribute('aInfo', At(h, 3)); g.setIndex(idx);
    const m = add(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color, aQuad, aInfo; varying vec3 vC; varying vec2 vQ; ${LEVEL}
        void main() { vec3 p = position; float k = 1.; vQ = aQuad.xy;
          if (aInfo.z < 0.) { float f = aInfo.y; p += vec3(sin(uTime * .11 + f * 5.), sin(uTime * .16 + f * 3.) * .5, cos(uTime * .09 + f * 7.)) * .6; k = .5 + .5 * sin(uTime * .7 + f * 11.); }
          else { vec2 aSway = vec2(aInfo.z, aInfo.y); ${SWAY.replaceAll('SWAYPOS', 'p')} k = level(aInfo.xy); if (aInfo.x > 2.5) k = max(0., k - .15); }
          vC = color * k; vec4 mv = modelViewMatrix * vec4(p, 1.); mv.xyz *= 1. - min(.5, aQuad.z * .3 / length(mv.xyz)); mv.xy += aQuad.xy * aQuad.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying vec2 vQ; void main() { float d = max(0., 1. - length(vQ)); gl_FragColor = vec4(vC * d * d * d, 1.); ${OUT} }`,
    }), 'ship-halos', 20);
    m.frustumCulled = false;
  }

  /* outside the window */
  const space = new THREE.Group(); group.add(space);
  const eye = V(0, 1.4, 0), dirOf = (yaw, el) => V(sin(yaw * D2R) * cos(el * D2R), sin(el * D2R), -cos(yaw * D2R) * cos(el * D2R));
  const sky = add(new THREE.SphereGeometry(95, 16, 10, PI, PI, 0.2, PI - 0.4), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }), 'space-sky', 9, space);
  sky.material.color.setScalar(1.05);
  const sun = V(-0.75, 0.5, 0.42).normalize();
  const pr = 10.5, pp = dirOf(8, 11).multiplyScalar(62).add(eye);
  const planetMat = (map, rimC, spin) => new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, map: { value: map }, uSun: { value: sun }, uRim: { value: rimC }, uSpin: { value: spin } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vW; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform vec3 uSun, uRim; uniform float uTime, uSpin; varying vec2 vU; varying vec3 vN, vW;
      void main() { vec3 n = normalize(vN); float l = dot(n, uSun), f = 1. - max(0., dot(n, normalize(cameraPosition - vW)));
        vec3 c = texture2D(map, vec2(vU.x + uTime * uSpin, vU.y)).rgb * (.02 + 1.5 * smoothstep(-.12, .9, l)) + uRim * pow(f, 3.) * smoothstep(-.35, .5, l) * 1.3;
        gl_FragColor = vec4(c, 1.); ${OUT} }`,
  });
  const ptex = planetTexture();
  const planet = add(new THREE.SphereGeometry(pr, 36, 20), planetMat(ptex, col(0xff9a70), 0.0012), 'planet', 7, space);
  planet.position.copy(pp); planet.rotation.set(0.32, 0, 0.36);
  const moon = add(new THREE.SphereGeometry(1.7, 14, 9), planetMat(hide.grey, col(0x8a70ff), 0.0004), 'moon', 7, space);
  moon.position.copy(dirOf(-17, 15).multiplyScalar(66).add(eye));
  const rg = new Build(); rg.surf(72, 1, (u, v) => { const r = pr * mix(1.35, 2.15, v), a = u * TAU; return V(cos(a) * r, 0, -sin(a) * r); });
  const rings = add(rg.geometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: sun }, uC: { value: pp }, uR: { value: pr } },
    vertexShader: 'varying float vR; varying vec3 vW; void main() { vR = uv.y; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uSun, uC; uniform float uR; varying float vR; varying vec3 vW;
      void main() { float b = .55 + .25 * sin(vR * 41.) + .2 * sin(vR * 97. + 1.); b *= smoothstep(0., .06, vR) * smoothstep(1., .9, vR) * (1. - .9 * smoothstep(.02, .0, abs(vR - .62) - .02));
        vec3 d = vW - uC; float t = dot(d, uSun), h = length(d - uSun * t); float sh = t < 0. ? smoothstep(uR * .93, uR * 1.03, h) : 1.;
        gl_FragColor = vec4(mix(vec3(.95, .55, .42), vec3(1., .84, .66), vR) * (.06 + .8 * sh), b * .8); ${OUT} }`,
  }), 'planet-rings', 10, space);
  rings.position.copy(pp); rings.rotation.copy(planet.rotation);
  {
    const p = [], a = [];
    for (let i = 0; i < 650; i++) { const d = dirOf(rr(-78, 78), rr(-35, 55)).multiplyScalar(92).add(V(0, 1.4, 0)); p.push(d.x, d.y, d.z); a.push(1.6 + pow(rnd(), 6) * 3.6, rnd() * TAU, rnd()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aStar', new THREE.Float32BufferAttribute(a, 3));
    const st = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aStar; uniform float uTime; varying vec3 vC; void main() { vC = mix(vec3(1., .75, .55), vec3(.7, .8, 1.), aStar.z) * (.75 + .25 * sin(uTime * (1. + aStar.z) + aStar.y)); gl_PointSize = aStar.x * 1.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vC; void main() { float d = max(0., 1. - 2. * length(gl_PointCoord - .5)); gl_FragColor = vec4(vC * d * 1.6, 1.); ${OUT} }`,
    })); st.name = 'stars'; st.renderOrder = 8; space.add(st);
  }

  /* the three real lights: soft fill, a warm key from over the player's shoulder, a violet rim from the window */
  const hemi = new THREE.HemisphereLight(0xb7a4ff, 0x5a3020, 1.0);
  const key = new THREE.DirectionalLight(0xffe0bc, 1.7); key.position.set(1.6, 4.2, 2.6); key.target.position.set(0, 0.4, -1.4);
  const rimL = new THREE.PointLight(0xa884ff, 22, 11, 2); rimL.position.set(-0.6, 3.0, -5.4);
  group.add(hemi, key, key.target, rimL);

  // reflections: photograph the finished room once
  const tmp = new THREE.Scene(); tmp.add(group); group.updateMatrixWorld(true);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(tmp, 0.02, 0.05, 120, { size: 128, position: V(0, 1.6, -2.2) }).texture; pm.dispose();
  for (const m of [mShell, mFloor]) { m.envMap = env; m.envMapIntensity = m === mFloor ? 0.9 : 0.8; m.needsUpdate = true; }
  scene.add(group);

  /* controls */
  let growT = 0, stageN = 0, flash = 0;
  const lampLv = U.uLamp.value;
  return {
    group, env,
    lights: { hemi, key, rim: rimL },
    dais: { ...DAIS, setHeight(y) { pad.position.y = clamp(y, 0.012, 0.75); } },
    nest: { ...NEST }, door: { x: dp.x, y: dp.y, z: dp.z },
    growth(v) { growT = clamp(+v || 0); },
    stage(n) { n = clamp(Math.round(n) || 0, 0, 4); if (n > stageN && stageN) flash = 1; stageN = n; },
    update(dt, time) {
      U.uTime.value = time; dt = min(dt || 0, 0.1);
      U.uGrow.value += (growT - U.uGrow.value) * (1 - Math.exp(-dt * 3));
      for (let i = 0; i < 4; i++) lampLv[i] += ((i < stageN ? 1 : 0.14) - lampLv[i]) * (1 - Math.exp(-dt * 2.5));
      flash = max(0, flash - dt / 4); // a new lamp also wakes the door's glyphs for a moment
      U.uGlyph.value = 0.55 + 1.1 * flash * flash;
    },
  };
}
