// Kaiju Stomp environment: sky dome, clouds, mountain backdrop, countryside trees,
// a time-of-day theme per level, and the rooftop/facade decorations that dress up buildings.
// Everything here is cheap for Quest: one shader sphere, a few merged meshes and instanced meshes.
import * as THREE from 'three';
import { vehicleMaterial } from './vehicles.js';
import { acGeo, hutGeo, chimneyGeo, gardenGeo } from './props.js';
import { createCountry } from './country.js';

const UP = new THREE.Vector3(0, 1, 0);
// 0 in daytime, 1 at twilight: drives lit windows (main.js atlas shader) and streetlights (life.js)
export const nightUniform = { value: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- time of day, one per level (cycles)
const THEMES = [
  { name: 'morning', night: 0, top: 0x3f9cff, horizon: 0xc7ecff, ground: 0x7cc46a, sun: 0xfff4e0, sunI: 1.7, sunDir: [0.45, 0.75, 0.35], hemiSky: 0xffffff, hemiGround: 0x7a8f5a, hemiI: 1.8, cloud: 0xffffff, haze: 0xbfe3f5, glow: 0xfff3c4, stars: 0 },
  { name: 'noon', night: 0, top: 0x2a7fea, horizon: 0xa9dcff, ground: 0x78c25e, sun: 0xffffff, sunI: 1.9, sunDir: [-0.3, 0.9, 0.25], hemiSky: 0xffffff, hemiGround: 0x7a8f5a, hemiI: 1.8, cloud: 0xffffff, haze: 0xb4dcf2, glow: 0xffffff, stars: 0 },
  { name: 'golden', night: 0.15, top: 0x5486d8, horizon: 0xffdca6, ground: 0x8cbf5a, sun: 0xffd08a, sunI: 1.9, sunDir: [-0.6, 0.38, -0.55], hemiSky: 0xffe9c4, hemiGround: 0x7a7a4a, hemiI: 1.7, cloud: 0xfff0d8, haze: 0xf3d9b0, glow: 0xffc46b, stars: 0 },
  { name: 'sunset', night: 0.6, top: 0x3a4a9e, horizon: 0xff9d6e, ground: 0x7aa85a, sun: 0xffa060, sunI: 1.8, sunDir: [0.75, 0.16, -0.5], hemiSky: 0xffc0a8, hemiGround: 0x6a5a6a, hemiI: 1.8, cloud: 0xffb8a0, haze: 0xe8a088, glow: 0xff7a3d, stars: 0.25 },
  // blue dusk: navy sky, a warm low sun and a cooler, dimmer fill so the lit windows pop (country.js follows ground/haze)
  { name: 'twilight', night: 1, top: 0x0d1b4a, horizon: 0x4a6aa8, ground: 0x5c8a60, sun: 0xffc890, sunI: 2.1, sunDir: [-0.4, 0.5, 0.6], hemiSky: 0x9fb4e0, hemiGround: 0x34384e, hemiI: 1.25, cloud: 0x8a98c4, haze: 0x34507f, glow: 0xffa860, stars: 1 },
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
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04;
  group.add(ground);

  const sky = makeSky(); group.add(sky);

  const ridges = [
    makeRidge(R, 92, 24, 14, 150, 16, 12, new THREE.Color(0x6a88b0), new THREE.Color(0x98aecb), 0.5),
    makeRidge(R, 66, 11, 18, 130, 12, 99, new THREE.Color(0x3f7f6a), new THREE.Color(0x5f9a78), 0.3),
    makeRidge(R, 42, 3.5, 24, 110, 8, 99, new THREE.Color(0x58a84f), new THREE.Color(0x7cc46a), 0.1),
  ];
  for (const r of ridges) group.add(r);

  // countryside trees between the city and the hills: pines and round trees, greens mixed with autumn colours.
  // Canopies are white in the vertex colours so each tree's instance colour paints them; trunks stay brown.
  function treeGeoOf(canopy) {
    const trunk = new THREE.CylinderGeometry(0.05, 0.06, 0.3, 5, 1, true).translate(0, 0.15, 0); // open ends: never seen
    const g = mergeGeos([canopy, trunk]);
    const n = g.attributes.position.count, nTop = canopy.toNonIndexed().attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { (i < nTop ? _c.set(0xffffff) : _c.set(0x6d4c41)).toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  const pineGeo = treeGeoOf(new THREE.ConeGeometry(0.3, 0.75, 6, 1, true).translate(0, 0.62, 0));
  const roundGeo = treeGeoOf(mergeGeos([new THREE.IcosahedronGeometry(0.3, 0).translate(0, 0.55, 0), new THREE.IcosahedronGeometry(0.2, 0).translate(0.12, 0.72, 0.05)]));
  const TREES = 240;
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const forests = [new THREE.InstancedMesh(pineGeo, treeMat, TREES / 2), new THREE.InstancedMesh(roundGeo, treeMat, TREES / 2)];
  for (const f of forests) { f.frustumCulled = false; group.add(f); }
  const TREE_COLORS = [0x2e7d32, 0x388e3c, 0x43a047, 0x558b2f, 0x1b5e20, 0x7cb342, 0x00796b, // greens
    0xef6c00, 0xf57c00, 0xd84315, 0xc62828, 0xfbc02d, 0xffb300, 0xad1457]; // autumn oranges, reds, yellows, a berry pink
  const treeSpots = []; for (let i = 0; i < TREES; i++) treeSpots.push([R() * Math.PI * 2, R(), 0.7 + R() * 0.8, R()]);
  function placeForest(cityHalf) {
    const r0 = cityHalf * Math.SQRT2 + 1.2, r1 = 30;
    treeSpots.forEach(([a, u, s, tint], i) => {
      const f = forests[i & 1], k = i >> 1;
      // keep trees off the fields, roads, water and landmarks: nudge round the circle until a free spot turns up
      let x = 0, z = 0, ok = false;
      for (let tr = 0; tr < 8 && !ok; tr++) {
        const aa = a + tr * 0.37, r = r0 + Math.pow((u + tr * 0.29) % 1, 0.8) * (r1 - r0);
        x = Math.cos(aa) * r; z = Math.sin(aa) * r; ok = !country.blocked(x, z);
      }
      _m.compose(_p.set(x, country.heightAt(x, z) - 0.02, z), _q.setFromAxisAngle(UP, a * 7), _s.setScalar(ok ? s * (i & 1 ? 1.1 : 1) : 0));
      f.setMatrixAt(k, _m);
      // mostly greens, about two in five trees in autumn colours
      const c = tint < 0.6 ? TREE_COLORS[(tint / 0.6 * 7) | 0] : TREE_COLORS[7 + (((tint - 0.6) / 0.4 * 7) | 0)];
      f.setColorAt(k, _c.set(c).offsetHSL(0, 0, (R() - 0.5) * 0.06));
    });
    for (const f of forests) { f.instanceMatrix.needsUpdate = true; f.instanceColor.needsUpdate = true; }
  }

  const country = createCountry(group, nightUniform);

  // harbor: a bay of water just past the south edge of the city (boats live in life.js)
  const harbor = { x0: -5, x1: 5, z0: 6, z1: 10 };
  // Cartoon water: gentle vertex waves, a deep-to-shallow gradient, sky-tinted sheen toward the horizon,
  // sparkly sun glints, and foam along the shore and around each boat. One draw call, no textures.
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: new THREE.Vector2(10, 4) },
      uDeep: { value: new THREE.Color(0x1565c0) }, uShallow: { value: new THREE.Color(0x4fc3f7) }, uSky: { value: new THREE.Color(0xc7ecff) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(0xffffff) }, uDim: { value: 1 },
      uBoats: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 0)) },
    },
    vertexShader: `uniform float uTime; varying vec3 vW; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        float edge = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x) * smoothstep(0.0, 0.08, uv.y) * smoothstep(0.0, 0.08, 1.0 - uv.y);
        w.y += (sin(w.x * 5.0 + uTime * 1.6) * 0.5 + sin(w.z * 7.0 - uTime * 1.2 + w.x * 1.3) * 0.5) * 0.005 * edge;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float uTime, uDim; uniform vec2 uSize; uniform vec3 uDeep, uShallow, uSky, uSunDir, uSun; uniform vec3 uBoats[6]; varying vec3 vW; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        // distance to the shore in metres
        vec2 d2 = min(vUv, 1.0 - vUv) * uSize;
        float shore = min(d2.x, d2.y);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.6, shore));
        // wave bands and sheen
        float n1 = noise(vW.xz * 3.0 + vec2(uTime * 0.25, uTime * 0.1));
        float n2 = noise(vW.xz * 7.0 - vec2(uTime * 0.18, -uTime * 0.3));
        float waves = n1 * 0.6 + n2 * 0.4;
        col = mix(col, col * 1.18, smoothstep(0.45, 0.75, waves));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(V.y, 0.0), 3.0);
        col = mix(col, uSky, fres * 0.55);
        // sun glints: a reflected-sun lobe broken up by the ripples
        vec3 N = normalize(vec3((n1 - 0.5) * 0.5, 1.0, (n2 - 0.5) * 0.5));
        float spec = pow(max(dot(reflect(-uSunDir, N), V), 0.0), 60.0);
        float glint = step(0.82, noise(vW.xz * 22.0 + uTime * 0.8)) * 0.6;
        col += uSun * (spec * 0.9 + glint * spec * 3.0 + glint * 0.12);
        // foam: a wobbly band along the shore and rings around the boats
        float foamN = noise(vW.xz * 14.0 + vec2(uTime * 0.6, 0.0));
        float foam = 1.0 - smoothstep(0.03, 0.12 + foamN * 0.08, shore);
        for (int i = 0; i < 6; i++) {
          vec3 b = uBoats[i];
          if (b.z <= 0.0) continue;
          float db = length(vW.xz - b.xy);
          foam = max(foam, (1.0 - smoothstep(0.1, 0.24 + foamN * 0.06, db)) * b.z);
        }
        col = mix(col, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(col * uDim, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 64, 24), waterMat);
  water.rotation.x = -Math.PI / 2;
  const shore = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xe8d6a0 }));
  const piers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x9c6b43, flatShading: true }), 4);
  group.add(shore, water, piers);
  function placeHarbor(cityHalf) {
    const hw = Math.min(cityHalf - 0.4, 6);
    // kept narrow so a monster standing on the shore can breathe on every boat
    Object.assign(harbor, { x0: -hw, x1: hw, z0: cityHalf + 0.95, z1: cityHalf + 3.3 });
    const w = harbor.x1 - harbor.x0, d = harbor.z1 - harbor.z0;
    water.scale.set(w, d, 1); water.position.set(0, 0.011, (harbor.z0 + harbor.z1) / 2);
    waterMat.uniforms.uSize.value.set(w, d);
    shore.scale.set(w + 0.5, 0.01, d + 0.5); shore.position.set(0, -0.004, water.position.z);
    for (let i = 0; i < 4; i++) {
      _m.compose(_p.set(harbor.x0 + (i + 0.5) * w / 4, 0.012, harbor.z0 + 0.35), _q.identity(), _s.set(0.12, 0.018, 0.7));
      piers.setMatrixAt(i, _m);
    }
    piers.instanceMatrix.needsUpdate = true;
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

  // layout (optional, from main.js buildCity): { river: { pts: [[x, z], ...], width } } for the river through the city
  function setLevel(level, cityHalf = 6, layout = null) {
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
    nightUniform.value = theme.night;
    { const wu = waterMat.uniforms; wu.uSky.value.set(theme.horizon); wu.uSunDir.value.set(...theme.sunDir).normalize(); wu.uSun.value.set(theme.glow); wu.uDim.value = 1 - theme.night * 0.4; }
    placeHarbor(cityHalf);
    country.place(cityHalf, harbor, layout);
    country.setTheme(theme);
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
    waterMat.uniforms.uTime.value += dt;
    country.update(dt);
    if (camWorld) sky.position.copy(camWorld);
  }
  setLevel(1);
  // life.js passes boat positions every frame for the foam rings: [{x, z, on}]
  function setBoatFoam(list) { list.forEach((b, i) => { if (i < 6) waterMat.uniforms.uBoats.value[i].set(b.x, b.z, b.on); }); }
  // world.river: where the countryside river meets the city ({ x, z, width, pts, mouth }); world.heightAt(x, z): ground height outside the city
  return { group, harbor, setLevel, setAR, update, setBoatFoam, river: country.river, heightAt: country.heightAt, get theme() { return theme.name; } };
}

// ---------------------------------------------------------------- building decorations
// Extra "cap" kinds. Each sits on supporting blocks and falls (via main.js dropCap) when they break.
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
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

function colorParts(parts) { // merge [geometry, hex] pairs with baked vertex colours
  const g = mergeGeos(parts.map(p => p[0]));
  const col = [];
  for (const [geo, c] of parts) { const n = (geo.index ? geo.toNonIndexed() : geo).attributes.position.count; _c.set(c); for (let i = 0; i < n; i++) col.push(_c.r, _c.g, _c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// fireworks rockets standing on the fireworks factory roof (banded body, cone nose, dark fins)
const rocketGeo = colorParts([
  [new THREE.CylinderGeometry(0.18, 0.18, 0.25, 8).translate(0, 0.125, 0), 0xffffff],
  [new THREE.CylinderGeometry(0.185, 0.185, 0.2, 8).translate(0, 0.35, 0), 0xfff176],
  [new THREE.CylinderGeometry(0.18, 0.18, 0.25, 8).translate(0, 0.575, 0), 0xffffff],
  [new THREE.ConeGeometry(0.22, 0.3, 8).translate(0, 0.85, 0), 0xfff176],
  [new THREE.BoxGeometry(0.6, 0.18, 0.06).translate(0, 0.09, 0), 0x37474f],
]);
// rooftop swimming pool: white deck rim around blue water
const poolGeo = colorParts([
  [new THREE.BoxGeometry(1, 0.3, 0.12).translate(0, 0.15, 0.44), 0xf5f5f5], [new THREE.BoxGeometry(1, 0.3, 0.12).translate(0, 0.15, -0.44), 0xf5f5f5],
  [new THREE.BoxGeometry(0.12, 0.3, 0.76).translate(0.44, 0.15, 0), 0xf5f5f5], [new THREE.BoxGeometry(0.12, 0.3, 0.76).translate(-0.44, 0.15, 0), 0xf5f5f5],
  [new THREE.BoxGeometry(0.76, 0.22, 0.76).translate(0, 0.11, 0), 0x29b6f6],
]);
// props.js: AC units, stair huts, chimneys and rooftop gardens (vertex-coloured, paint takes the cap colour)
export const DECO_GEO = { box, awning: awningGeo, balcony: balconyGeo, dish: dishGeo, rocket: rocketGeo, pool: poolGeo, ac: acGeo, hut: hutGeo, chimney: chimneyGeo, garden: gardenGeo };
export function decoMaterial(kind) {
  if (DECO_GEO[kind]?.attributes.vfx) return vehicleMaterial();
  return new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: kind === 'rocket' || kind === 'pool' });
}
// hook main.js calls after filling a deco InstancedMesh (nothing needed now that signs are gone)
export function finishDecoMesh() {}

// Facade style variants (atlas ids 8+, drawn in main.js) per building type
const STYLE_VARIANTS = { apt: [0, 0, 8, 12], office: [1, 9, 13], brick: [2, 2, 10], house: [3, 11], factory: [6] };
// Curated wall + trim pairs per building type, so colours always go together.
// Trim is either a soft white or a deeper shade of the wall's own hue.
const SCHEMES = {
  apt: [[0xf4c27a, 0xfff6e5], [0xf7d9a8, 0xc98b4a], [0xf6b8c8, 0xfff0f4], [0xcdb4db, 0xf5eefa], [0xa8dadc, 0x3d7f86], [0xe9c46a, 0xfff7dd],
    [0xffd6a5, 0xd98a4a], [0xc9e4b4, 0xf3faee], [0xfff1b8, 0xc9a24a], [0xf2a38f, 0xfff1ea], [0xb9d8f0, 0x40709a]],
  brick: [[0xc0583c, 0xf3e6d8], [0xb5523b, 0xeadbc8], [0xa0522d, 0xf5e9da], [0xcd7f5a, 0x7a3e26], [0x9c4a3a, 0xe8d8c4]],
  office: [[0x9ecbff, 0xeef5ff], [0xa7e3e0, 0xf0fbfa], [0xc3c8ff, 0xf2f3ff], [0xb8f2e6, 0x4a8f82], [0xd0e1f9, 0x5a7aa6]],
  factory: [[0xb0bec5, 0x607d8b], [0xcfd8dc, 0x78909c], [0xbcaaa4, 0x6d5a52], [0xd7ccc8, 0x8d7b72]],
};
const AWNINGS = [0xe53935, 0x43a047, 0x1e88e5, 0xfdd835, 0x8e24aa, 0xff7043, 0x00acc1];

// Give every building its own look: facade variant, trim colours and props.
// api = { addCap, topCell, CS, ST, schemes } (schemes: the themed city's [wall, trim] colours by type, citythemes.js)
export function decorateCity(buildings, level, api) {
  const { addCap, topCell, CS } = api;
  // one fireworks factory and one construction site per city
  const dist = (b) => Math.hypot(b.x, b.z);
  const fw = buildings.filter(b => b.type === 'factory' && !b.plant && dist(b) > 1.6).sort((a, b) => dist(a) - dist(b))[0];
  if (fw) fw.fireworks = true;
  // construction site: the tallest apt/office that has room for the crane, i.e. no neighbour within the jib's
  // reach rising more than 4 floors above its finished part (so the jib never swings through a tower or the
  // star over the tallest one). If none has room, take the tallest anyway and keep the jib's swing away from
  // the tall neighbour.
  const cands = buildings.filter(b => (b.type === 'apt' || b.type === 'office') && b.nx >= 4 && b.nz >= 4 && b.ny >= 6 && !b.plant && dist(b) > 1.8).sort((a, b) => b.ny - a.ny);
  const topNy = Math.max(0, ...buildings.filter(b => b.type !== 'house').map(b => b.ny));
  const blocker = (s) => { // the tallest too-tall neighbour within reach, or null
    const done = Math.max(3, Math.ceil(s.ny * 0.5));
    let worst = null;
    for (const o of buildings) if (o !== s && o.ny > done + 4 && Math.hypot(o.x - s.x, o.z - s.z) < 1.45 && (!worst || o.ny > worst.ny)) worst = o;
    return worst;
  };
  const unique = (b) => b.ny === topNy && buildings.filter(o => o.type !== 'house' && o.ny === topNy).length === 1; // keep the star tower whole
  const site = cands.find(b => !unique(b) && !blocker(b)) || cands.find(b => !unique(b)) || cands[0];
  if (site) {
    makeConstruction(site, CS);
    const CR = mulberry32(level * 4421 + 77);
    site.construction.yaw0 = CR() * Math.PI * 2;
    const w = blocker(site);
    if (w) site.construction.avoid = Math.atan2(-(w.z - site.z), w.x - site.x); // jib yaw that points at it
  }
  for (const b of buildings) {
    // each building gets its own random stream from where it stands, so one building's height (or a cleared lot) can't reshuffle the rest
    const R = mulberry32((level * 7919 + 101) ^ Math.imul(Math.round(b.x * 100) + 5000, 73856093) ^ Math.imul(Math.round(b.z * 100) + 5000, 19349663));
    const { nx, nz, ny } = b, layer = nx * nz;
    const idx = (x, y, z) => (y * nz + z) * nx + x;
    const ok = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < nx && z < nz && y < ny && b.alive[idx(x, y, z)];
    const vars = STYLE_VARIANTS[b.type]; if (vars) b.style = vars[(R() * vars.length) | 0];
    if (b.type !== 'house') {
      const sc = b.fireworks ? [[0xff7043, 0xffee58]] : b.construction ? [[0xc9cdd1, 0xffc107]] : api.schemes?.[b.type] || SCHEMES[b.type] || SCHEMES.apt, [wall, trim] = sc[(R() * sc.length) | 0];
      b.color.set(wall);
      if (b.construction) b.style = 12;
      b.trim = new THREE.Color(trim);
      b.trimTop = R() < 0.8; b.pilaster = b.type !== 'office' && R() < 0.45;
      b.band = b.type === 'apt' && R() < 0.5 ? 3 + ((R() * 2) | 0) : 0;
      b.baseTrim = !b.shop && R() < 0.6;
    }
    const used = b.caps.map(c => [Math.floor((c.p.x - b.x0) / CS), Math.floor((c.p.z - b.z0) / CS)]);
    const free = (x, z) => used.every(([ux, uz]) => Math.abs(ux - x) > 1 || Math.abs(uz - z) > 1);
    const roofY = (ti) => (Math.floor(ti / layer) + 1) * CS;
    const cx = (x) => b.x0 + (x + 0.5) * CS, cz = (z) => b.z0 + (z + 0.5) * CS;

    if (b.fireworks) { // a row of giant rockets on the roof, ready to launch
      const RC = [0xe53935, 0x1e88e5, 0x43a047, 0x8e24aa, 0xff9800];
      for (let x = 0; x < nx; x++) for (const z of [0, nz - 1]) {
        if ((x + z) % 2) continue;
        const ti = topCell(b, x, z); if (ti < 0 || !free(x, z)) continue;
        const cap = addCap('rocket', b, cx(x), roofY(ti), cz(z), 0.075, 0.16, 0.075, RC[(R() * RC.length) | 0], [ti]);
        cap.rocket = true;
      }
      continue;
    }
    if (b.construction) continue; // life.js puts the crane on it

    if (b.type === 'house') {
      const x = R() < 0.5 ? 0 : nx - 1, z = R() < 0.5 ? 0 : nz - 1, ti = topCell(b, x, z);
      if (ti >= 0 && R() < 0.75) addCap('chimney', b, cx(x) + (x ? -1 : 1) * CS * 0.15, roofY(ti), cz(z) + (z ? -1 : 1) * CS * 0.15, 0.03, 0.1, 0.03, 0xa0522d, [ti]);
      continue;
    }

    // rooftop swimming pool on some flat roofs
    if ((b.type === 'apt' || b.type === 'office') && nx >= 4 && nz >= 4 && R() < 0.3) {
      const x0 = 1, z0 = 1, t0 = topCell(b, x0, z0), t1 = topCell(b, x0 + 1, z0 + 1), t2 = topCell(b, x0 + 1, z0), t3 = topCell(b, x0, z0 + 1);
      const lv = Math.floor(t0 / layer);
      if (t0 >= 0 && [t1, t2, t3].every(t => t >= 0 && Math.floor(t / layer) === lv) && free(x0, z0) && free(x0 + 1, z0 + 1)) {
        const cap = addCap('pool', b, b.x0 + (x0 + 1) * CS, roofY(t0), b.z0 + (z0 + 1) * CS, CS * 1.8, CS * 0.22, CS * 1.8, 0xffffff, [t0, t1, t2, t3]);
        cap.water = 1.6;
        used.push([x0, z0], [x0 + 1, z0 + 1]);
      }
    }
    // rooftop garden on some apartment and brick roofs that didn't get a pool
    if ((b.type === 'apt' || b.type === 'brick') && nx >= 3 && nz >= 3 && R() < 0.25) {
      const x0 = (R() * (nx - 1)) | 0, z0 = (R() * (nz - 1)) | 0;
      const ts = [topCell(b, x0, z0), topCell(b, x0 + 1, z0), topCell(b, x0, z0 + 1), topCell(b, x0 + 1, z0 + 1)];
      const lv = Math.floor(ts[0] / layer);
      if (ts.every(t => t >= 0 && Math.floor(t / layer) === lv) && free(x0, z0) && free(x0 + 1, z0 + 1)) {
        addCap('garden', b, b.x0 + (x0 + 1) * CS, roofY(ts[0]), b.z0 + (z0 + 1) * CS, CS * 1.8, CS * 0.45, CS * 1.8, 0xffffff, ts);
        used.push([x0, z0], [x0 + 1, z0 + 1]);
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
      if (hut) addCap('hut', b, cx(x), roofY(ti), cz(z), CS * 0.95, CS * 0.75, CS * 0.95, b.trim.getHex(), [ti]);
      else addCap('ac', b, cx(x) + (R() - 0.5) * CS * 0.3, roofY(ti), cz(z) + (R() - 0.5) * CS * 0.3, CS * (0.45 + R() * 0.25), CS * (0.3 + R() * 0.2), CS * (0.4 + R() * 0.3), R() < 0.7 ? 0xb0bec5 : 0x90a4ae, [ti]);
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

// An unfinished tower: solid lower floors, then only the corner columns and two bare slabs.
function makeConstruction(b, CS) {
  const { nx, ny, nz } = b, layer = nx * nz;
  const done = Math.max(3, Math.ceil(ny * 0.5));
  for (let y = done; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const i = (y * nz + z) * nx + x;
    const corner = (x === 0 || x === nx - 1) && (z === 0 || z === nz - 1);
    const slab = (y === done + 2 || y === done + 5) && y < ny;
    if (!corner && !slab) b.alive[i] = 0;
  }
  b.n0 = b.aliveCount = b.alive.reduce((a, v) => a + v, 0);
  for (const c of b.caps) { c.alive = false; c.s.set(0, 0, 0); } // its roof props would float over the gap
  b.construction = { done, top: ny * CS };
  b.shop = false;
}
