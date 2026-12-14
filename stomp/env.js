// Kaiju Stomp environment: sky dome, clouds, mountain backdrop, countryside trees,
// a time-of-day theme per level, and the rooftop/facade decorations that dress up buildings.
// Everything here is cheap for Quest: one shader sphere, a few merged meshes and instanced meshes.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- time of day, one per level (cycles)
const THEMES = [
  { name: 'morning', top: 0x3f9cff, horizon: 0xc7ecff, ground: 0x7cc46a, sun: 0xfff4e0, sunI: 1.7, sunDir: [0.45, 0.75, 0.35], hemiSky: 0xffffff, hemiGround: 0x7a8f5a, hemiI: 1.8, cloud: 0xffffff, haze: 0xbfe3f5, glow: 0xfff3c4, stars: 0 },
  { name: 'noon', top: 0x2a7fea, horizon: 0xa9dcff, ground: 0x78c25e, sun: 0xffffff, sunI: 1.9, sunDir: [-0.3, 0.9, 0.25], hemiSky: 0xffffff, hemiGround: 0x7a8f5a, hemiI: 1.8, cloud: 0xffffff, haze: 0xb4dcf2, glow: 0xffffff, stars: 0 },
  { name: 'golden', top: 0x5486d8, horizon: 0xffdca6, ground: 0x8cbf5a, sun: 0xffd08a, sunI: 1.9, sunDir: [-0.6, 0.38, -0.55], hemiSky: 0xffe9c4, hemiGround: 0x7a7a4a, hemiI: 1.7, cloud: 0xfff0d8, haze: 0xf3d9b0, glow: 0xffc46b, stars: 0 },
  { name: 'sunset', top: 0x3a4a9e, horizon: 0xff9d6e, ground: 0x7aa85a, sun: 0xffa060, sunI: 1.8, sunDir: [0.75, 0.16, -0.5], hemiSky: 0xffc0a8, hemiGround: 0x6a5a6a, hemiI: 1.8, cloud: 0xffb8a0, haze: 0xe8a088, glow: 0xff7a3d, stars: 0.25 },
  { name: 'twilight', top: 0x1a2260, horizon: 0xb76a9e, ground: 0x5c8a60, sun: 0xd8b0ff, sunI: 1.3, sunDir: [-0.4, 0.5, 0.6], hemiSky: 0xc8b8ff, hemiGround: 0x4a4a6a, hemiI: 2.2, cloud: 0xd8b0e0, haze: 0x9a6a9e, glow: 0xff8ad8, stars: 1 },
];

// ---------------------------------------------------------------- helpers
function mergeGeos(list) { // non-indexed merge of position/normal/uv, enough for our little props
  const parts = list.map(g => g.index ? g.toNonIndexed() : g);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    if (!parts.every(g => g.attributes[name])) continue;
    const size = parts[0].attributes[name].itemSize;
    const arr = new Float32Array(parts.reduce((a, g) => a + g.attributes[name].array.length, 0));
    let o = 0; for (const g of parts) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- sky dome
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uTop, uHorizon, uGround, uGlow, uSunDir; uniform float uStars; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizon, uGround, clamp(-h * 6.0, 0.0, 1.0));
        float s = max(dot(d, uSunDir), 0.0);
        col += uGlow * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.6);
        col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.9975, 0.9985, s)); // cartoon sun disc
        if (uStars > 0.0 && h > 0.05) {
          vec3 p = floor(d * 180.0);
          float r = fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
          col += step(0.9965, r) * uStars * smoothstep(0.05, 0.4, h) * vec3(1.0);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), mat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

// ---------------------------------------------------------------- mountains: three layered low-poly ridges
function makeRidge(R, radius, height, peaks, segs, depth, snowLine, baseColor, peakColor, haze) {
  const ridge = new Float32Array(segs);
  const ps = []; for (let i = 0; i < peaks; i++) ps.push([R() * Math.PI * 2, height * (0.45 + R() * 0.55), 0.22 + R() * 0.3]);
  for (let i = 0; i < segs; i++) {
    const a = i / segs * Math.PI * 2;
    let y = height * 0.18;
    for (const [pa, ph, pw] of ps) { let da = Math.abs(a - pa); da = Math.min(da, Math.PI * 2 - da); y = Math.max(y, ph * (1 - da / pw)); }
    ridge[i] = y * (0.92 + R() * 0.16);
  }
  const jits = new Float32Array(segs); for (let i = 0; i < segs; i++) jits[i] = (R() - 0.5) * 0.5 / segs * Math.PI * 2;
  const pos = [], base = [], hz = [];
  const pt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const colorAt = (y, top) => {
    if (top && y > snowLine) return _c.set(0xf4f8ff);
    return _c.copy(baseColor).lerp(peakColor, Math.min(1, y / height));
  };
  for (let i = 0; i < segs; i++) {
    const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, j = (i + 1) % segs;
    const t0 = pt(a0, radius, ridge[i]), t1 = pt(a1, radius, ridge[j]);
    const m0 = pt(a0 + jits[i], radius + depth * 0.45, ridge[i] * 0.5), m1 = pt(a1 + jits[j], radius + depth * 0.45, ridge[j] * 0.5);
    const b0 = pt(a0, radius + depth, -0.3), b1 = pt(a1, radius + depth, -0.3);
    const quad = (A, B, C, D, ha, hb, fl) => { // A,B upper; C,D lower; facing the centre
      for (const [v, y, top, f] of [[A, A[1], ha, 0], [C, C[1], hb, fl], [B, B[1], ha, 0], [B, B[1], ha, 0], [C, C[1], hb, fl], [D, D[1], hb, fl]]) {
        pos.push(...v); const k = colorAt(y, top); base.push(k.r, k.g, k.b); hz.push(Math.min(1, haze + f * 0.35));
      }
    };
    quad(t0, t1, m0, m1, true, false, 0);
    quad(m0, m1, b0, b1, false, false, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(base.slice(), 3));
  g.computeVertexNormals();
  g.userData = { base: new Float32Array(base), haze: new Float32Array(hz) };
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}
function tintRidge(mesh, hazeColor) {
  const { base, haze } = mesh.geometry.userData, col = mesh.geometry.attributes.color;
  for (let i = 0; i < haze.length; i++) {
    _c.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]).lerp(hazeColor, haze[i]);
    col.setXYZ(i, _c.r, _c.g, _c.b);
  }
  col.needsUpdate = true;
}

// ---------------------------------------------------------------- the environment object main.js uses
export function createEnvironment(scene, { sun, hemi }) {
  const group = new THREE.Group();
  scene.add(group);
  const R = mulberry32(4242);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ color: 0x7cc46a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
  group.add(ground);

  const sky = makeSky(); group.add(sky);

  const ridges = [
    makeRidge(R, 92, 24, 14, 150, 16, 12, new THREE.Color(0x6a88b0), new THREE.Color(0x98aecb), 0.5),
    makeRidge(R, 66, 11, 18, 130, 12, 99, new THREE.Color(0x3f7f6a), new THREE.Color(0x5f9a78), 0.3),
    makeRidge(R, 42, 3.5, 24, 110, 8, 99, new THREE.Color(0x58a84f), new THREE.Color(0x7cc46a), 0.1),
  ];
  for (const r of ridges) group.add(r);

  // countryside trees between the city and the hills: one instanced mesh, baked two-tone colour
  const treeGeo = (() => {
    const top = new THREE.ConeGeometry(0.3, 0.75, 6).translate(0, 0.62, 0);
    const trunk = new THREE.CylinderGeometry(0.05, 0.06, 0.3, 5).translate(0, 0.15, 0);
    const g = mergeGeos([top, trunk]);
    const n = g.attributes.position.count, nTop = top.toNonIndexed().attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { (i < nTop ? _c.set(0x3f9b4a) : _c.set(0x8d5a3b)).toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  })();
  const TREES = 220;
  const forest = new THREE.InstancedMesh(treeGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), TREES);
  forest.frustumCulled = false;
  group.add(forest);
  const treeSpots = []; for (let i = 0; i < TREES; i++) treeSpots.push([R() * Math.PI * 2, R(), 0.7 + R() * 0.8, R()]);
  function placeForest(cityHalf) {
    const r0 = cityHalf * Math.SQRT2 + 1.2, r1 = 30;
    treeSpots.forEach(([a, u, s, tint], i) => {
      const r = r0 + Math.pow(u, 0.8) * (r1 - r0);
      _m.compose(_p.set(Math.cos(a) * r, 0, Math.sin(a) * r), _q.setFromAxisAngle(UP, a * 7), _s.setScalar(s));
      forest.setMatrixAt(i, _m);
      forest.setColorAt(i, _c.setHSL(0.27 + tint * 0.1, 0.35, 0.75 + tint * 0.25));
    });
    forest.instanceMatrix.needsUpdate = true; forest.instanceColor.needsUpdate = true;
  }

  // clouds: one instanced mesh of puffs, slowly turning as a whole
  const clouds = new THREE.Group(); group.add(clouds);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false, emissive: 0xffffff, emissiveIntensity: 0.35 });
  const puffs = [];
  for (let i = 0; i < 18; i++) {
    const a = R() * Math.PI * 2, r = 14 + R() * 34, y = 8 + R() * 9, n = 3 + ((R() * 4) | 0), big = 0.8 + R() * 1.2;
    for (let j = 0; j < n; j++) {
      const s = big * (0.7 + R() * 0.7) * (j === 0 || j === n - 1 ? 0.75 : 1);
      const off = (j - (n - 1) / 2) * big * 1.1;
      puffs.push([Math.cos(a) * r - Math.sin(a) * off, y + (R() - 0.3) * 0.5 * big, Math.sin(a) * r + Math.cos(a) * off + (R() - 0.5) * big * 0.6, s]);
    }
  }
  const cloudMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cloudMat, puffs.length);
  puffs.forEach(([x, y, z, s], i) => { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(s * 1.3, s * 0.75, s)); cloudMesh.setMatrixAt(i, _m); });
  cloudMesh.frustumCulled = false;
  clouds.add(cloudMesh);

  let theme = THEMES[0], ar = false;
  const fog = new THREE.Fog(0xffffff, 18, 55);

  function setLevel(level, cityHalf = 6) {
    theme = THEMES[(Math.max(1, level) - 1) % THEMES.length];
    const u = sky.material.uniforms;
    u.uTop.value.set(theme.top); u.uHorizon.value.set(theme.horizon); u.uGround.value.set(theme.haze);
    u.uGlow.value.set(theme.glow); u.uSunDir.value.set(...theme.sunDir).normalize(); u.uStars.value = theme.stars;
    sun.color.set(theme.sun); sun.intensity = theme.sunI; sun.position.copy(u.uSunDir.value).multiplyScalar(10);
    hemi.color.set(theme.hemiSky); hemi.groundColor.set(theme.hemiGround); hemi.intensity = theme.hemiI;
    ground.material.color.set(theme.ground);
    cloudMat.color.set(theme.cloud); cloudMat.emissive.set(theme.cloud);
    fog.color.set(theme.haze);
    tintRidge(ridges[0], _c2.set(theme.haze)); tintRidge(ridges[1], _c2.set(theme.haze)); tintRidge(ridges[2], _c2.set(theme.haze));
    placeForest(cityHalf);
    setAR(ar);
  }
  function setAR(on) {
    ar = on;
    group.visible = !on;
    scene.background = on ? null : new THREE.Color(theme.horizon);
    scene.fog = on ? null : fog;
  }
  function update(dt, camWorld) {
    clouds.rotation.y += dt * 0.006;
    if (camWorld) sky.position.copy(camWorld);
  }
  setLevel(1);
  return { group, setLevel, setAR, update, get theme() { return theme.name; } };
}

// ---------------------------------------------------------------- building decorations
// Extra "cap" kinds. Each sits on supporting blocks and falls (via main.js dropCap) when they break.
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const signGeo = (() => {
  const panel = new THREE.BoxGeometry(1, 0.62, 0.12).translate(0, 0.69, 0);
  const legs = [new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(-0.33, 0.2, 0), new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(0.33, 0.2, 0)];
  for (const l of legs) { const uv = l.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.03, 0.5); }
  return mergeGeos([panel, ...legs]);
})();
const awningGeo = (() => { // a sloped canopy sticking out along +z from the wall
  const g = new THREE.BufferGeometry();
  const A = [-0.5, 1, 0], B = [0.5, 1, 0], C = [-0.5, 0.55, 1], D = [0.5, 0.55, 1], E = [-0.5, 0.4, 1], F = [0.5, 0.4, 1];
  const tri = [A, C, B, B, C, D, C, E, D, D, E, F, A, E, C, B, D, F];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
})();
const balconyGeo = mergeGeos([
  new THREE.BoxGeometry(1, 0.1, 1).translate(0, 0.05, 0.5),
  new THREE.BoxGeometry(1, 0.42, 0.1).translate(0, 0.31, 0.95),
]);
const dishGeo = (() => {
  const dish = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.25, 0.04), new THREE.Vector2(0.45, 0.14), new THREE.Vector2(0.5, 0.2)], 10);
  dish.rotateX(-0.9).translate(0, 0.62, 0);
  return mergeGeos([new THREE.CylinderGeometry(0.06, 0.1, 0.55, 6).translate(0, 0.27, 0), dish]);
})();

const SIGN_WORDS = [
  ['PIZZA', '#e53935'], ['BURGER', '#fb8c00'], ['TOYS', '#8e24aa'], ['HOTEL', '#1e88e5'],
  ['DONUTS', '#ec407a'], ['TACOS', '#43a047'], ['SUSHI', '#00897b'], ['ARCADE', '#3949ab'],
  ['COMICS', '#fdd835'], ['ICE CREAM', '#f06292'], ['ROBOTS', '#546e7a'], ['CANDY', '#ab47bc'],
  ['MOVIES', '#c62828'], ['BANK', '#2e7d32'], ['ZOO', '#ef6c00'], ['ROAR!', '#d81b60'],
];
const signTex = canvasTex(512, 256, (g) => {
  SIGN_WORDS.forEach(([word, bg], i) => {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 64;
    g.fillStyle = '#ffffff'; g.fillRect(x, y, 128, 64);
    g.fillStyle = bg; g.fillRect(x + 4, y + 4, 120, 56);
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.strokeRect(x + 8, y + 8, 112, 48);
    g.font = `900 ${word.length > 6 ? 20 : 28}px "Arial Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeText(word, x + 64, y + 34);
    g.fillStyle = bg === '#fdd835' ? '#3e2723' : '#ffffff'; g.fillText(word, x + 64, y + 34);
  });
});
function signMaterial() {
  const m = new THREE.MeshBasicMaterial({ map: signTex });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aSign;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv = (vec2(mod(aSign, 4.0), 3.0 - floor(aSign / 4.0 + 0.01)) + 0.02 + uv * 0.96) / 4.0;
#endif`);
  };
  m.customProgramCacheKey = () => 'kaiju-sign';
  return m;
}

export const DECO_GEO = { box, sign: signGeo, awning: awningGeo, balcony: balconyGeo, dish: dishGeo };
export function decoMaterial(kind) {
  if (kind === 'sign') return signMaterial();
  return new THREE.MeshLambertMaterial({ flatShading: true });
}
// called by main.js after it fills an InstancedMesh for a deco kind
export function finishDecoMesh(kind, mesh, list) {
  if (kind !== 'sign') return;
  const arr = new Float32Array(mesh.count);
  list.forEach((c, i) => { arr[i] = c.sign || 0; });
  mesh.geometry = mesh.geometry.clone();
  mesh.geometry.setAttribute('aSign', new THREE.InstancedBufferAttribute(arr, 1));
}

// Facade style variants (atlas ids 8+, drawn in main.js) per building type
const STYLE_VARIANTS = { apt: [0, 0, 8, 12], office: [1, 9, 13], brick: [2, 2, 10], house: [3, 11], factory: [6] };
const TRIMS = [0xffffff, 0xfff3e0, 0xffffff, 0x37474f, 0xb0bec5, 0x8d6e63, 0xffe082, 0xf8bbd0, 0xb2dfdb];
const AWNINGS = [0xe53935, 0x43a047, 0x1e88e5, 0xfdd835, 0x8e24aa, 0xff7043, 0x00acc1];

// Give every building its own look: facade variant, trim colours and props.
// api = { addCap, topCell, CS, ST }
export function decorateCity(buildings, level, api) {
  const R = mulberry32(level * 7919 + 101);
  const { addCap, topCell, CS } = api;
  for (const b of buildings) {
    const { nx, nz, ny } = b, layer = nx * nz;
    const idx = (x, y, z) => (y * nz + z) * nx + x;
    const ok = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < nx && z < nz && y < ny && b.alive[idx(x, y, z)];
    const vars = STYLE_VARIANTS[b.type]; if (vars) b.style = vars[(R() * vars.length) | 0];
    if (b.type !== 'house') {
      b.trim = new THREE.Color(TRIMS[(R() * TRIMS.length) | 0]);
      b.trimTop = R() < 0.8; b.pilaster = b.type !== 'office' && R() < 0.45;
      b.band = b.type === 'apt' && R() < 0.5 ? 3 + ((R() * 2) | 0) : 0;
      b.baseTrim = !b.shop && R() < 0.6;
    }
    const used = b.caps.map(c => [Math.floor((c.p.x - b.x0) / CS), Math.floor((c.p.z - b.z0) / CS)]);
    const free = (x, z) => used.every(([ux, uz]) => Math.abs(ux - x) > 1 || Math.abs(uz - z) > 1);
    const roofY = (ti) => (Math.floor(ti / layer) + 1) * CS;
    const cx = (x) => b.x0 + (x + 0.5) * CS, cz = (z) => b.z0 + (z + 0.5) * CS;

    if (b.type === 'house') {
      const x = R() < 0.5 ? 0 : nx - 1, z = R() < 0.5 ? 0 : nz - 1, ti = topCell(b, x, z);
      if (ti >= 0 && R() < 0.75) addCap('box', b, cx(x) + (x ? -1 : 1) * CS * 0.15, roofY(ti), cz(z) + (z ? -1 : 1) * CS * 0.15, 0.03, 0.1, 0.03, 0xa0522d, [ti]);
      continue;
    }

    // rooftop billboard on low/mid buildings
    if (ny <= 11 && nx >= 3 && R() < 0.4) {
      const alongX = R() < 0.5, edge = R() < 0.5 ? 0 : (alongX ? nz : nx) - 1;
      const m = Math.floor((alongX ? nx : nz) / 2);
      const c0 = alongX ? [m - 1, edge] : [edge, m - 1], c1 = alongX ? [m, edge] : [edge, m];
      const t0 = topCell(b, ...c0), t1 = topCell(b, ...c1);
      if (t0 >= 0 && t1 >= 0 && Math.floor(t0 / layer) === Math.floor(t1 / layer) && free(...c0) && free(...c1)) {
        const w = Math.min((alongX ? nx : nz) * CS * 0.85, 0.42);
        const px = alongX ? b.x0 + m * CS : cx(edge), pz = alongX ? cz(edge) : b.z0 + m * CS;
        const cap = addCap('sign', b, px, roofY(t0), pz, w, w * 0.55, w, 0xffffff, [t0, t1]);
        cap.rot = alongX ? 0 : Math.PI / 2; cap.sign = (R() * SIGN_WORDS.length) | 0;
        used.push(c0, c1);
      }
    }
    // satellite dish on offices
    if (b.type === 'office' && R() < 0.5) {
      const x = 1 + ((R() * (nx - 2)) | 0), z = R() < 0.5 ? 0 : nz - 1, ti = topCell(b, x, z);
      if (ti >= 0 && free(x, z)) { const cap = addCap('dish', b, cx(x), roofY(ti), cz(z), 0.09, 0.09, 0.09, 0xeceff1, [ti]); cap.rot = R() * Math.PI * 2; used.push([x, z]); }
    }
    // rooftop AC units, vents and a stair hut
    const nAC = 1 + ((R() * Math.min(4, layer / 5)) | 0);
    for (let k = 0; k < nAC * 2 && k < 12; k++) {
      const x = (R() * nx) | 0, z = (R() * nz) | 0, ti = topCell(b, x, z);
      if (ti < 0 || !free(x, z)) continue;
      const hut = k === 0 && ny >= 4 && R() < 0.4;
      if (hut) addCap('box', b, cx(x), roofY(ti), cz(z), CS * 0.95, CS * 0.75, CS * 0.95, b.trim.getHex(), [ti]);
      else addCap('box', b, cx(x) + (R() - 0.5) * CS * 0.3, roofY(ti), cz(z) + (R() - 0.5) * CS * 0.3, CS * (0.45 + R() * 0.25), CS * (0.3 + R() * 0.2), CS * (0.4 + R() * 0.3), R() < 0.7 ? 0xb0bec5 : 0x90a4ae, [ti]);
      used.push([x, z]);
    }
    // walls: awnings over shop fronts, balconies on apartments
    const balconies = (b.type === 'apt' || b.type === 'brick') && ny >= 4 && R() < 0.6;
    const balStep = R() < 0.5 ? 2 : 1, balColor = R() < 0.5 ? b.trim.getHex() : 0xffffff;
    const awnColor = AWNINGS[(R() * AWNINGS.length) | 0];
    const faces = [ // [axis along, fixed coord, rotation, outward step]
      { n: nx, cell: (i) => [i, nz - 1], rot: 0, out: (i) => [cx(i), b.z0 + nz * CS] },
      { n: nx, cell: (i) => [i, 0], rot: Math.PI, out: (i) => [cx(i), b.z0] },
      { n: nz, cell: (i) => [nx - 1, i], rot: Math.PI / 2, out: (i) => [b.x0 + nx * CS, cz(i)] },
      { n: nz, cell: (i) => [0, i], rot: -Math.PI / 2, out: (i) => [b.x0, cz(i)] },
    ];
    const balFaces = new Set(); if (balconies) { balFaces.add((R() * 4) | 0); if (R() < 0.6) balFaces.add((R() * 4) | 0); }
    faces.forEach((f, fi) => {
      for (let i = 0; i < f.n; i++) {
        const [x, z] = f.cell(i), [px, pz] = f.out(i);
        if (b.shop && ok(x, 0, z)) {
          const cap = addCap('awning', b, px, CS * 0.45, pz, CS, CS * 0.5, CS * 0.32, awnColor, [idx(x, 0, z)]);
          cap.rot = f.rot;
        }
        if (balFaces.has(fi) && i % 2 === 1 && i < f.n - 1) {
          for (let y = 1; y < ny - 1; y += balStep) {
            if (!ok(x, y, z)) continue;
            const cap = addCap('balcony', b, px, y * CS, pz, CS * 0.8, CS * 0.75, CS * 0.32, balColor, [idx(x, y, z)]);
            cap.rot = f.rot;
          }
        }
      }
    });
  }
}

// trim colours for blocks (called from main.js cellColor before ice/scorch)
export function trimColor(b, x, y, z, out) {
  if (!b.trim) return false;
  const edgeX = x === 0 || x === b.nx - 1, edgeZ = z === 0 || z === b.nz - 1;
  if (b.trimTop && y === b.ny - 1) { out.copy(b.trim); return true; }
  if (b.pilaster && edgeX && edgeZ) { out.copy(b.trim); return true; }
  if (b.baseTrim && y === 0) { out.copy(b.trim).multiplyScalar(0.85); return true; }
  if (b.band && y % b.band === 0 && y > 0) { out.copy(b.color).lerp(b.trim, 0.45); return true; }
  return false;
}
