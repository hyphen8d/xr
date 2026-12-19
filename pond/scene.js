// Blossom Pond: the garden. A sunlit shrine garden: a stone path covered in petals leads to a
// wooden temple, big gnarled cherry trees, stone lanterns, mossy rocks, lush bushes and flowers,
// a koi pond with a little dock, misty mountains and soft clouds. Everything is built from code
// and canvas-painted textures (textures.js), no model files. Foliage is lots of small textured
// cards merged into a few meshes, so the whole garden is a handful of draw calls.
//
//   const g = buildGarden(scene, { season });   g.update(dt)
//   g.setSeason('spring' | 'winter', night)   night is a toggle that works with either
//   g.setKoi(n, golden, celebrate, sizes, glowAt)   how many koi swim in the pond (progress), each koi's size
//   g.setRewards({ petals, festival })   streak rewards: heavier blossom rain, the lantern festival
//   g.setLanterns(n)      floating lanterns on the pond (the daily streak)
//   g.ripple(x, z)        a ring on the water
//   g.setRain(v)          0..1 soft rain (rain.js): grey sky, misty light, drops ringing the pond
// The player stands at the origin on a wooden deck, looking north (-z) up the path to the temple.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildProps, ISLAND, BASIN } from './props.js';
import { buildBehind, behindBlocked } from './behind.js';
import { buildDetail, templeDetail } from './detail.js';
import { dressWater, dressSky, deckTex } from './surfaces.js';

let seed = 7;
export const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const R = (a, b) => a + rand() * (b - a);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// photo textures (CC0, Poly Haven, see tex/README.md), 512 px so the Quest stays quick
const loader = new THREE.TextureLoader();
function tx(name, rx = 1, ry = rx, srgb = true) {
  const t = loader.load(new URL(`./tex/${name}.jpg`, import.meta.url).href);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; t.userData.key = name;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const lam = (name, rx, ry, opts = {}, normal = true) => new THREE.MeshLambertMaterial({ map: tx(name, rx, ry), ...(normal ? { normalMap: tx(name + '_n', rx, ry, false) } : {}), ...opts });

// a gentle breeze: foliage cards sway a little, more the higher they are
export const WIND = { value: 0 };
function sway(mat, amount = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.windT = WIND;
    sh.vertexShader = 'uniform float windT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hgt = smoothstep(0.4, 6.0, position.y) * ${amount.toFixed(2)};
      float ph = position.x * 0.45 + position.z * 0.35;
      transformed.x += (sin(windT * 1.3 + ph) * 0.05 + sin(windT * 3.7 + ph * 3.0) * 0.015) * hgt;
      transformed.z += (cos(windT * 1.1 + ph * 0.8) * 0.04) * hgt;
      transformed.y += sin(windT * 2.3 + ph * 2.0) * 0.012 * hgt;`);
  };
  return mat;
}

export const SEASONS = {
  spring: { top: 0x3f86d6, hor: 0xcfe4f2, fog: 0xc6dceb, sun: 0xfff4dc, grass: 0xffffff, bloom: 0xffffff, bloomMap: 'blossom', petal: 0xffffff, fall: 1, light: 1, water: 0x3f9aa0, clouds: 1, night: 0 },
  winter: { top: 0x7f9fcc, hor: 0xe8edf3, fog: 0xdfe5ec, sun: 0xffffff, grass: 0xffffff, bloom: 0xf4f7fb, bloomMap: 'blossom', petal: 0xffffff, fall: 1.4, light: 0.95, water: 0x6f8fa0, clouds: 1.2, night: 0, snow: 1 },
  night:  { top: 0x0e1430, hor: 0x2f3a66, fog: 0x232c52, sun: 0xcfd8ff, grass: 0x8fa0c0, bloom: 0xc8b8e0, bloomMap: 'blossom', petal: 0xd8c8f0, fall: 0.6, light: 0.38, water: 0x1d3350, clouds: 0.25, night: 1 },
};
// the Night toggle: the sky, light and water of night laid over Spring or Winter
const NIGHT = { top: 0x0e1430, hor: 0x2f3a66, fog: 0x232c52, sun: 0xcfd8ff, light: 0.38, water: 0x1d3350, clouds: 0.25, night: 1, fall: 0.6 };
const SEASON_NIGHT = {
  spring: { ...SEASONS.night },
  winter: { ...SEASONS.winter, ...NIGHT, bloom: 0xdde4f0, petal: 0xe8eef8, water: 0x2a3a52 },
};

// ---------------------------------------------------------------- layout (metres)
const pathX = (z) => 0.35 * Math.sin(z * 0.25);
const PATH = { z0: -0.6, z1: -14.4, w: 1.8 };
const POND = { x: 6.2, z: -5.8, rx: 4.8, rz: 4.2 }; // bigger, with an island the red bridge leads to
const TEMPLE = { x: 0, z: -19.6 };
const inPond = (x, z, pad = 0) => ((x - POND.x) / (POND.rx + pad)) ** 2 + ((z - POND.z) / (POND.rz + pad)) ** 2 < 1;
const onPath = (x, z, pad = 0) => z < PATH.z0 + 1.2 + pad && z > PATH.z1 - 0.5 && Math.abs(x - pathX(z)) < PATH.w / 2 + pad;
const inTemple = (x, z, pad = 0) => Math.abs(x - TEMPLE.x) < 5.8 + pad && z < TEMPLE.z + 5.6 + pad && z > TEMPLE.z - 4.6 - pad;
const nearYou = (x, z, pad = 0) => x * x + z * z < (1.2 + pad) ** 2;
const onDock = (x, z, pad = 0) => x > 0.9 - pad && x < 5.4 + pad && z < -1.7 + pad && z > -3.1 - pad;
// every rock in the garden [x, z, radius], so plants never grow up through one (filled as the rocks are placed)
const ROCKS = [];
const onRock = (x, z, pad = 0) => ROCKS.some(([rx, rz, r]) => (x - rx) ** 2 + (z - rz) ** 2 < (r + pad) ** 2);
const blocked = (x, z, pad = 0) => inPond(x, z, pad) || onPath(x, z, pad) || inTemple(x, z, pad) || nearYou(x, z, pad) || onDock(x, z, pad) || behindBlocked(x, z, pad) || onRock(x, z, pad);

// merge a list of [geometry, matrix, colour] into one BufferGeometry (position, normal, uv, color)
export function merge(parts) {
  let n = 0, idx = 0;
  for (const [g] of parts) { n += g.attributes.position.count; idx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), ind = new Uint32Array(idx);
  let o = 0, io = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [g, m, c] of parts) {
    const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, cc = g.attributes.color;
    nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos.set([v.x, v.y, v.z], (o + i) * 3);
      if (q) { v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (o + i) * 3); }
      if (u) uv.set([u.getX(i), u.getY(i)], (o + i) * 2);
      if (cc) col.set([cc.getX(i) * c.r, cc.getY(i) * c.g, cc.getZ(i) * c.b], (o + i) * 3);
      else col.set([c.r, c.g, c.b], (o + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) ind[io++] = g.index.getX(i) + o; else for (let i = 0; i < p.count; i++) ind[io++] = i + o;
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(ind, 1));
  return out;
}

// bake every plain-coloured Lambert mesh under a group into one vertex-coloured mesh (fewer draw calls)
function collapse(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), sets = new Map(), gone = [];
  group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.isMeshLambertMaterial || o.material.vertexColors) return;
    // meshes with the same photo texture (wood, rock, roof) share one mesh: their texture repeat goes into the UVs
    const map = o.material.map, key = map ? (map.userData.key ? 'tx:' + map.userData.key + (o.material.side === THREE.DoubleSide ? '2' : '') : o.material.uuid) : 'plain';
    if (!sets.has(key)) sets.set(key, { mat: o.material, parts: [] });
    let g = o.geometry;
    if (map && map.userData.key && g.attributes.uv && (map.repeat.x !== 1 || map.repeat.y !== 1)) {
      g = g.clone(); const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * map.repeat.x, uv.getY(i) * map.repeat.y);
    }
    sets.get(key).parts.push([g, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), o.material.color]); gone.push(o);
  });
  for (const o of gone) o.parent.remove(o);
  for (const [key, { mat, parts }] of sets) {
    const m = key === 'plain' ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : mat.clone();
    if (key !== 'plain') { m.vertexColors = true; m.color.set(0xffffff); }
    if (key.startsWith('tx:')) for (const t of [m.map, m.normalMap]) if (t) t.repeat.set(1, 1);
    group.add(new THREE.Mesh(merge(parts), m));
  }
}

// foliage cards: many small quads scattered through round clusters. Normals point out of the
// cluster (soft round shading, like a painted bush), and the colour darkens underneath.
export function foliageGeo(clusters, { cards = 14, size = [0.5, 0.8], flat = 0.85 } = {}) {
  const pos = [], nor = [], uv = [], col = [], ind = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  for (const { c, r, cards: cn, tint = 1, sz = 1 } of clusters) {
    for (let k = 0; k < (cn || cards); k++) {
      d.set(R(-1, 1), R(-1, 1), R(-1, 1)); if (d.lengthSq() > 1) d.normalize();
      d.multiplyScalar(r * Math.cbrt(R(0.15, 1))); d.y *= flat;
      const p = c.clone().add(d), s = R(size[0], size[1]) * sz;
      n.copy(d).normalize(); n.y += 0.35; n.normalize();
      q.setFromEuler(e.set(R(0, 6.3), R(0, 6.3), R(0, 6.3)));
      a.set(s / 2, 0, 0).applyQuaternion(q); b.set(0, s / 2, 0).applyQuaternion(q);
      const lit = 0.62 + 0.5 * Math.max(0, n.dot(SUN));
      const base = pos.length / 3, shade = (0.7 + 0.3 * THREE.MathUtils.clamp(d.y / r + 0.5, 0, 1)) * lit * tint * R(0.92, 1.05);
      for (const [sx, sy, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
        pos.push(p.x + a.x * sx + b.x * sy, p.y + a.y * sx + b.y * sy, p.z + a.z * sx + b.z * sy);
        nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(shade, shade, shade);
      }
      ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind); return g;
}
// foliage light is baked into the vertex colours (cheap on the Quest, and no dark card backs)
const SUN = new THREE.Vector3(-8, 14, 6).normalize();
export const cardMat = (map, color = 0xffffff, wind = 1) => sway(new THREE.MeshBasicMaterial({ map, color, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, alphaToCoverage: true }), wind);

export function buildGarden(scene, opts = {}) {
  const root = new THREE.Group(); scene.add(root);
  const hemi = new THREE.HemisphereLight(0xdff0ff, 0x5f7a3a, 1.0); root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.4); sun.position.set(-8, 14, 6); root.add(sun);
  scene.fog = new THREE.Fog(0xc6dceb, 22, 130);
  const tex = { blossom: TX.blossomTex(), leaf: TX.leafTex() };

  // ---------------- sky: blue dome, soft clouds, a bright sun glow up and to the left
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, sunDir: { value: V(-0.45, 0.55, -0.7).normalize() },
    clouds: { value: 1 }, night: { value: 0 }, rain: { value: 0 }, time: { value: 0 }, cloudMap: { value: TX.cloudTex() } };
  root.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, hor, sunCol, sunDir; uniform float clouds, night, rain, time; uniform sampler2D cloudMap; varying vec3 p;
      void main(){
        float y = max(p.y, 0.0);
        vec3 c = mix(hor, top, pow(smoothstep(0.0, 0.7, y), 0.65));
        // clouds: a painted cloud layer seen as a flat ceiling, sampled (no per-pixel noise, which banded on the Quest)
        vec2 uv = p.xz / (p.y + 0.12) * 0.11 + vec2(time * 0.0015, time * 0.0004);
        float d = texture2D(cloudMap, uv).r, d2 = texture2D(cloudMap, uv + sunDir.xz * 0.012).r;
        float cl = smoothstep(0.28, 0.75, d) * smoothstep(0.03, 0.22, y) * clouds;
        float s = max(dot(p, sunDir), 0.0);
        float shade = clamp((d - d2) * 2.5 + 0.35 * smoothstep(0.35, 0.9, d), 0.0, 1.0); // thick parts and the side away from the sun go grey
        vec3 cloudCol = mix(vec3(1.0), mix(hor, top, 0.45) * 0.92, shade * 0.6) + sunCol * pow(s, 5.0) * 0.4;
        c = mix(c, cloudCol * (1.0 - night * 0.75), cl * 0.9);
        c += sunCol * (pow(s, 400.0) * 1.5 + pow(s, 16.0) * 0.35 + pow(s, 3.0) * 0.12) * (1.0 - night * 0.7);
        vec3 g = floor(p * 280.0); c += vec3(step(0.996, fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 43758.5)) * smoothstep(0.05, 0.4, y) * night * (1.0 - cl) * (1.0 - rain));
        c = mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))) * mix(vec3(1.02, 1.04, 1.08), vec3(0.8, 0.9, 1.2), night), rain * mix(0.8, 0.45, night)); // soft rain: a soft grey sky
        gl_FragColor = vec4(c, 1.0); }`,
  })));
  dressSky(root.children.find(m => m.material?.uniforms === skyU).material); // high veil + horizon haze (surfaces.js)

  // ---------------- mountains: hazy blue ridges
  const mountains = [];
  for (const [dist, hgt, sd, mix] of [[200, 70, 1, 0.55], [150, 46, 4, 0.4], [105, 26, 9, 0.25]]) {
    const pos = [], idx = [], N = 120;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const k = Math.abs(Math.sin(a * 2.5 + sd)) * 0.5 + Math.sin(a * 7 + sd * 2) * 0.2 + Math.sin(a * 19 + sd * 3) * 0.07 + 0.35;
      pos.push(Math.cos(a) * dist, -3, Math.sin(a) * dist, Math.cos(a) * dist, hgt * k, Math.sin(a) * dist);
      if (i < N) { const j = i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x6f8fb8, side: THREE.DoubleSide, fog: false }));
    m.userData.mix = mix; root.add(m); mountains.push(m);
  }

  // ---------------- ground: bright grass, petal-pink under the cherry trees
  const cherries = [ // x, z, height, lean, big
    [6.0, -11.8, 8.0, 0.12, 1], [-5.4, -9.6, 6.2, 0.2, 0], [-8.4, -16.5, 6.8, 0.1, 0], [10.2, -14.5, 7.2, -0.2, 0],
    [8.6, -1.6, 6.0, -0.25, 0], [-3.6, -15.6, 4.2, 0.05, 0], [13.5, -6, 6.4, -0.1, 0], [-12.5, -9, 6.6, 0.1, 0],
    [6.5, -22, 6.5, 0, 0], [-6, -23, 6.2, 0, 0], [-2.8, -4.2, 3.2, 0.1, 0],
    // more blossom (Matthew, 2026-12-16)
    [8.15, -7.6, 3.8, 0.1, 0], // on the island
    [-9.2, -4.6, 6.0, 0.15, 0], [11.4, -2.6, 6.4, -0.18, 0], [-8.0, -12.6, 5.6, 0.08, 0], [-14.5, -15.5, 7.0, 0.05, 0],
    [16.5, -10.5, 7.0, -0.1, 0], [10.5, -24, 6.4, 0, 0], [-11, -25, 6.6, 0, 0], [-3.6, -10.8, 3.6, 0.1, 0],
  ];
  const groundGeo = new THREE.PlaneGeometry(170, 170, 110, 110); groundGeo.rotateX(-Math.PI / 2);
  {
    const p = groundGeo.attributes.position, col = [], c = new THREE.Color(), pink = new THREE.Color(0xf3c4d2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const nz = Math.sin(x * 0.31 + Math.cos(z * 0.23) * 2) * 0.5 + Math.sin(z * 0.41 + x * 0.13) * 0.35 + Math.sin(x * 1.7 + z * 1.3) * 0.15;
      c.setHSL(0.27 + nz * 0.02, 0.75, 0.5 + nz * 0.06);
      let petals = 0;
      for (const [tx, tz, th] of cherries) { const d = Math.hypot(x - tx, z - tz); petals = Math.max(petals, (1 - THREE.MathUtils.smoothstep(d, th * 0.15, th * 0.62)) * 0.75); }
      c.lerp(pink, petals * (0.6 + nz * 0.3));
      col.push(c.r, c.g, c.b);
    }
    groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  const grassMap = tx('grass', 28);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: grassMap });
  const ground = new THREE.Mesh(groundGeo, groundMat); root.add(ground);

  // soft contact shadows (one merged mesh)
  const shadowParts = [], shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), white = new THREE.Color(1, 1, 1);
  const addShadow = (x, z, sx, sz = sx) => shadowParts.push([shadowGeo, new THREE.Matrix4().compose(V(x, 0.012 + shadowParts.length * 0.0001, z), new THREE.Quaternion(), V(sx, 1, sz)), white]);

  // ---------------- the stone path, petals drifted along its edges
  {
    const pos = [], uv = [], idx = [], N = 60, len = PATH.z0 - PATH.z1;
    for (let i = 0; i <= N; i++) {
      const z = PATH.z0 - (i / N) * len, x = pathX(z);
      pos.push(x - PATH.w / 2, 0.02, z, x + PATH.w / 2, 0.02, z);
      const v = (i / N) * len / PATH.w; uv.push(0, v, 1, v);
      if (i < N) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const pm = lam('path', 1, 1, { color: 0xe8dcd4 });
    root.add(new THREE.Mesh(g, pm));
    // drawn with the solid objects (alpha test, not blending) so it never paints over the breathing light's words
    const petalsOver = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: TX.pathPetalsTex(), alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    root.add(petalsOver);
  }

  // ---------------- the deck you stand on, and a dock out over the pond
  {
    const parts = [], plank = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 9; i++) parts.push([plank, new THREE.Matrix4().compose(V(-0.85 + i * 0.21, 0.05, -0.1), new THREE.Quaternion(), V(0.19, 0.06, 1.9)), new THREE.Color().setHSL(0.08, 0.12, R(0.72, 0.86))]);
    for (let i = 0; i < 17; i++) parts.push([plank, new THREE.Matrix4().compose(V(1.15 + i * 0.25, 0.08, -2.4), new THREE.Quaternion(), V(0.22, 0.06, 1.1)), new THREE.Color().setHSL(0.08, 0.12, R(0.72, 0.86))]);
    const post = new THREE.CylinderGeometry(0.06, 0.06, 1, 8);
    for (const [x, z] of [[1.2, -1.9], [1.2, -2.9], [3.0, -1.9], [3.0, -2.9], [4.4, -1.9], [4.4, -2.9], [5.15, -1.9], [5.15, -2.9]]) parts.push([post, new THREE.Matrix4().compose(V(x, -0.2, z), new THREE.Quaternion(), V(1, 0.6, 1)), new THREE.Color(0x5a4030)]);
    // a darker rim board round the deck, and the dock's side beams and cross bearers showing under the boards
    const rim = new THREE.Color(0x6a5446), Qi = new THREE.Quaternion();
    for (const z of [0.86, -1.06]) parts.push([plank, new THREE.Matrix4().compose(V(0, 0.03, z), Qi, V(1.94, 0.1, 0.06)), rim]);
    for (const x of [-0.95, 0.95]) parts.push([plank, new THREE.Matrix4().compose(V(x, 0.03, -0.1), Qi, V(0.06, 0.1, 1.98)), rim]);
    for (const z of [-1.86, -2.94]) parts.push([plank, new THREE.Matrix4().compose(V(3.15, 0.0, z), Qi, V(4.2, 0.12, 0.07)), rim]);
    for (const x of [2.1, 3.7]) parts.push([plank, new THREE.Matrix4().compose(V(x, -0.02, -2.4), Qi, V(0.08, 0.08, 1.04)), rim]);
    root.add(new THREE.Mesh(merge(parts), lam('wood', 1, 1, { vertexColors: true, color: 0xfff4ea, map: deckTex() })));
  }

  // ---------------- pond
  const pondShape = (a) => 1 + Math.sin(a * 3 + 1) * 0.06 + Math.sin(a * 5) * 0.04;
  const waterU = { time: { value: 0 }, deep: { value: new THREE.Color() }, shallow: { value: new THREE.Color() }, skyc: { value: new THREE.Color() },
    skyTop: { value: new THREE.Color() }, bankCol: { value: new THREE.Color(0xe8a8bc) }, sunc: { value: new THREE.Color(0xfff4dc) }, sunDir: { value: V(-8, 14, 6).normalize() },
    ripples: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) }, rain: { value: 0 } };
  const waterGeo = new THREE.CircleGeometry(1, 64);
  { const p = waterGeo.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = pondShape(a); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } }
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), fog: true,
    vertexShader: `varying vec2 lp; varying vec3 wp;
#include <fog_pars_vertex>
      void main(){ lp = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); wp = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform vec3 deep, shallow, skyc, skyTop, bankCol, sunc, sunDir; uniform vec4 ripples[6]; uniform float rain; varying vec2 lp; varying vec3 wp;
#include <fog_pars_fragment>
      void main(){
        float r = length(lp);
        vec3 c = mix(deep, shallow, smoothstep(0.2, 1.0, r));
        vec3 v = normalize(cameraPosition - wp);
        // small moving waves tilt the surface a little
        vec2 g = vec2(cos(wp.x * 2.3 + time * 0.7) * sin(wp.z * 2.9 - time * 0.5) + cos((wp.x + wp.z) * 4.7 + time * 1.2) * 0.5,
                      sin(wp.x * 2.3 + time * 0.7) * cos(wp.z * 2.9 - time * 0.5) + cos((wp.x - wp.z) * 3.9 - time * 0.9) * 0.5);
        vec3 n = normalize(vec3(g.x * 0.04, 1.0, g.y * 0.04));
        vec3 rd = reflect(-v, n);
        float fres = 0.08 + 0.92 * pow(1.0 - max(dot(v, n), 0.0), 4.0);
        vec3 refl = mix(skyc, skyTop, smoothstep(0.0, 0.6, rd.y));
        // the trees' pink and green mirrored near the far bank (soft, no real reflection pass)
        float bank = smoothstep(0.35, 0.95, r) * smoothstep(0.0, -0.6, lp.y);
        refl = mix(refl, bankCol, bank * 0.55);
        c = mix(c, refl, clamp(fres * 1.2, 0.0, 0.85));
        c += sunc * pow(max(dot(rd, sunDir), 0.0), 220.0) * 1.6;
        for (int i = 0; i < 6; i++) { vec4 q = ripples[i]; float age = time - q.z; if (age < 0.0 || age > 4.0) continue;
          float d = length(wp.xz - q.xy); c += vec3(0.3) * smoothstep(0.05, 0.0, abs(d - age * 0.5)) * (1.0 - age / 4.0) * q.w; }
        // soft rain: little rings where drops land, one at a time in each patch of water (two offset grids)
        if (rain > 0.0) for (int k = 0; k < 2; k++) {
          vec2 q = wp.xz * 2.4 + float(k) * vec2(0.37, 0.71), id = floor(q), f = fract(q) - 0.5;
          float h = fract(sin(dot(id, vec2(127.1, 311.7)) + float(k) * 7.0) * 43758.5);
          float ph = fract(time * (0.45 + h * 0.3) + h), dd = length(f - (vec2(fract(h * 13.7), fract(h * 71.3)) - 0.5) * 0.4);
          float w = max(0.03, fwidth(dd) * 1.5);
          float ring = smoothstep(w, 0.0, abs(dd - ph * 0.28)) * (1.0 - ph) * (1.0 - ph) * step(h, rain * 0.85);
          c = mix(c, refl * 1.15 + 0.07, ring * 0.8);
        }
        c = mix(c, vec3(0.42, 0.38, 0.3), smoothstep(0.92, 1.0, r) * 0.6);
        gl_FragColor = vec4(c, 1.0);
#include <fog_fragment>
      }`,
  });
  Object.assign(waterMat.uniforms, waterU);
  dressWater(waterMat); // wind ripples, sandy shallows, lapping edge (surfaces.js)
  const water = new THREE.Mesh(waterGeo, waterMat); water.scale.set(POND.rx, 1, POND.rz); water.position.set(POND.x, 0.01, POND.z); root.add(water);
  let ripIdx = 0;
  const ripple = (x, z, s = 1) => waterU.ripples.value[ripIdx++ % 6].set(x, z, waterU.time.value, s);

  // ---------------- rocks: mossy, round-ish, around the pond and the path
  const rockParts = [], rockGeo = new THREE.DodecahedronGeometry(1, 1);
  {
    const p = rockGeo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y * 0.6); const moss = THREE.MathUtils.smoothstep(y, 0.2, 0.8); col.push(1 - moss * 0.15, 1 - moss * 0.02, 0.95 - moss * 0.2); }
    rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); rockGeo.computeVertexNormals();
  }
  ROCKS.push([BASIN.x - 0.2, BASIN.z, 0.6]); // the stone water basin counts as a rock
  const rock = (x, z, s, sy = 1) => {
    const sx = s * R(0.9, 1.3); ROCKS.push([x, z, Math.max(sx, s)]);
    rockParts.push([rockGeo, new THREE.Matrix4().compose(V(x, s * 0.12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R(0, 6), 0)), V(sx, s * sy, s)), new THREE.Color().setScalar(R(0.8, 1.05))]);
    addShadow(x + 0.1, z, s * 3);
  };
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, k = pondShape(a) * 1.03, x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + Math.sin(a) * POND.rz * k; if (!onDock(x, z, 0.2)) rock(x, z, R(0.16, 0.3), R(0.6, 1)); }
  for (let z = -1.5; z > PATH.z1; z -= R(0.9, 1.8)) for (const side of [-1, 1]) if (rand() < 0.6) { const x = pathX(z) + side * (PATH.w / 2 + R(0.15, 0.4)); if (!inPond(x, z, 0.3) && !onDock(x, z, 0.2)) rock(x, z, R(0.12, 0.24), R(0.5, 0.8)); }
  for (const [x, z, s] of [[-2.2, -7.2, 0.6], [2.4, -9.5, 0.5], [-1.6, -12.8, 0.45], [9.4, -6.6, 0.8], [-6.4, -12.4, 0.7], [2.2, -15.8, 0.5], [-9.5, -5.2, 0.9]]) rock(x, z, s, 0.8);
  // mossy boulders at the water's edge, and stepping stones from the path to the bridge
  for (const a of [0.5, 1.4, 2.3, 3.9, 4.6]) { const k = pondShape(a) * 1.12, x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + Math.sin(a) * POND.rz * k; if (!onDock(x, z, 0.4)) rock(x, z, R(0.5, 0.8), R(0.8, 1.1)); }
  // the island: a low grassy mound with rocks round its shore, a small cherry and a stone lantern
  {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ map: grassMap, color: 0x8ab858 }));
    mound.scale.set(ISLAND.r, 0.32, ISLAND.r * 0.85); mound.position.set(ISLAND.x, -0.06, ISLAND.z); root.add(mound);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + R(-0.1, 0.1); if (Math.abs(Math.cos(a) + 1) < 0.12) continue; rock(ISLAND.x + Math.cos(a) * ISLAND.r * 0.98, ISLAND.z + Math.sin(a) * ISLAND.r * 0.85 * 0.98, R(0.18, 0.32), R(0.6, 0.9)); }
    rock(ISLAND.x + 0.6, ISLAND.z - 0.5, 0.5, 0.9);
  }
  root.add(new THREE.Mesh(merge(rockParts), lam('rock', 1.5, 1.5, { vertexColors: true })));

  // ---------------- trees: gnarled trunks (instanced segments) + blossom cards
  const segs = [], blossomClusters = [], leafClusters = [];
  function tree(x, z, h, lean, big, leafy) {
    const clusters = leafy ? leafClusters : blossomClusters;
    function branch(p, dir, len, rad, depth) {
      // each branch bends a little as it goes: three short pieces
      let a = p.clone(); const d = dir.clone();
      for (let k = 0; k < 3; k++) {
        d.add(V(R(-0.25, 0.25), R(-0.05, 0.12), R(-0.25, 0.25))).normalize();
        const b = a.clone().addScaledVector(d, len / 3);
        segs.push([a, b, rad * (1 - k * 0.12), rad * (1 - (k + 1) * 0.12), depth >= 3, depth]);
        a = b;
      }
      if (depth === 0) {
        const r = (big ? 1.25 : 0.95) * (h / 6);
        clusters.push({ c: a.clone().add(V(0, r * 0.25, 0)), r, cards: big ? 44 : 32 });
        if (rand() < 0.7) clusters.push({ c: a.clone().add(V(R(-1, 1) * r, R(-0.3, 0.2) * r, R(-1, 1) * r)), r: r * 0.7, cards: 20 });
        return;
      }
      const kids = depth >= 3 ? 2 : (rand() < 0.5 ? 2 : 3);
      for (let i = 0; i < kids; i++) {
        const nd = d.clone().add(V(R(-1, 1), R(-0.05, 0.6), R(-1, 1)).multiplyScalar(depth >= 3 ? 0.8 : 1)).normalize();
        nd.y = Math.max(nd.y, 0.12); nd.normalize();
        branch(a, nd, len * R(0.6, 0.78), rad * 0.62, depth - 1);
      }
    }
    branch(V(x, -0.05, z), V(lean, 1, lean * 0.5).normalize(), h * 0.36, h * (big ? 0.075 : 0.05), big ? 4 : 3);
    addShadow(x + 0.6, z + 0.3, h * 1.1, h * 0.9);
  }
  for (const [x, z, h, l, big] of cherries) tree(x, z, h, l, big, false);
  tree(-6.8, -3.4, 7.2, 0.18, 1, true); // the green tree on the left
  tree(-11, -19, 7, 0, 0, true); tree(15, -18, 6.5, 0, 0, true);
  // trunks and branches: tapered pieces with knuckles at the joints, all one bark-textured mesh
  {
    const parts = [], Q2 = new THREE.Quaternion(), up = V(0, 1, 0), dir = V(0, 0, 0), C = new THREE.Color();
    const knob = new THREE.SphereGeometry(1, 7, 5);
    for (const [a, b, r0, r1, low, depth] of segs) {
      dir.subVectors(b, a); const len = dir.length(); dir.normalize();
      const g = new THREE.CylinderGeometry(r1, r0, len, Math.max(5, Math.min(9, Math.round(r0 * 40))), 1, true); g.translate(0, len / 2, 0);
      const uv = g.attributes.uv, around = Math.max(1, Math.round(r0 * 9));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * len * 1.4);
      C.setHSL(0.06, 0.15, low && rand() < 0.5 ? 0.85 : R(0.9, 1.0)); if (low && rand() < 0.5) C.lerp(new THREE.Color(0x8aa860), 0.35);
      parts.push([g, new THREE.Matrix4().compose(a, Q2.setFromUnitVectors(up, dir), V(1, 1, 1)), C.clone()]);
      if (depth > 1) parts.push([knob, new THREE.Matrix4().compose(b, Q2.identity(), V(r1, r1, r1)), C.clone()]); // the outer twigs are inside the blossom: no knuckles there (saves ~45k tris)
    }
    root.add(new THREE.Mesh(merge(parts), lam('bark', 1, 1, { vertexColors: true, color: 0xb09888 })));
  }
  const bloomMat = cardMat(tex.blossom);
  root.add(new THREE.Mesh(foliageGeo(blossomClusters, { size: [0.7, 1.05] }), bloomMat));
  const leafMat = cardMat(tex.leaf, 0xd8f0a0);
  let farMat;
  root.add(new THREE.Mesh(foliageGeo(leafClusters, { size: [0.7, 1.05] }), leafMat));

  // ---------------- a far ring of soft trees in the haze, so the garden feels closed in
  {
    const far = [];
    // two rows of crowns that reach down to the ground (nothing floats), and a low hedge row in front
    for (let i = 0; i < 150; i++) {
      const a = (i / 150) * Math.PI * 2 + R(-0.02, 0.02), d = R(36, 48), r = R(3.5, 5.5);
      far.push({ c: V(Math.cos(a) * d, r * R(0.7, 1.1), Math.sin(a) * d - 6), r, cards: 16, tint: R(0.7, 0.92) });
    }
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * Math.PI * 2 + R(-0.03, 0.03), d = R(30, 34), r = R(2.2, 3.2);
      far.push({ c: V(Math.cos(a) * d, r * 0.45, Math.sin(a) * d - 6), r, cards: 12, tint: R(0.62, 0.8) });
    }
    farMat = cardMat(tex.leaf, 0x7fae6a); farMat.fog = true;
    root.add(new THREE.Mesh(foliageGeo(far, { size: [3, 4.5], flat: 1 }), farMat));
  }

  // ---------------- bushes (leaf cards round a centre), some with flowers
  const bushClusters = [], flowerClusters = [];
  const bush = (x, z, s, flowers) => {
    bushClusters.push({ c: V(x, s * 0.55, z), r: s, cards: Math.round(60 * s + 22), tint: R(0.85, 1.05) });
    if (flowers) flowerClusters.push({ c: V(x, s * 0.6, z), r: s * 0.95, cards: Math.round(10 * s + 4) });
    addShadow(x, z, s * 2.6);
  };
  for (let z = -1.2; z > -15; z -= R(1.2, 2.2)) for (const side of [-1, 1]) {
    const x = pathX(z) + side * (PATH.w / 2 + R(1.0, 2.6));
    if (!blocked(x, z, 0.6)) bush(x, z, R(0.45, 0.85), rand() < 0.45);
  }
  for (const [x, z, s, f] of [[-3.8, 0.8, 0.8, 1], [-2.4, -2.4, 0.55, 1], [2.2, 0.6, 0.6, 0], [-5.4, -13.8, 0.9, 0], [4.8, -15.8, 0.9, 1], [-4.6, -18.4, 1.0, 0], [5.8, -19, 1.1, 1], [9.6, -9.6, 0.9, 1], [12.4, -3.0, 0.8, 0], [-7.8, -7.2, 1.0, 1], [-10, -13, 1.2, 0], [12, -10, 1.1, 0], [-1.9, -16.2, 0.6, 1], [2.4, -16.6, 0.6, 0]]) bush(x, z, s, !!f);
  // a looser ring of bigger shrubs further out, so the garden fills in toward the forest
  for (let i = 0; i < 70; i++) {
    const a = R(0, Math.PI * 2), d = R(14, 27), x = Math.cos(a) * d, z = Math.sin(a) * d - 8;
    if (!blocked(x, z, 1.5)) bush(x, z, R(0.9, 1.7), rand() < 0.3);
  }
  const bushMat = cardMat(tex.leaf, 0x8fd050);
  root.add(new THREE.Mesh(foliageGeo(bushClusters, { size: [0.4, 0.62], flat: 0.75 }), bushMat));
  root.add(new THREE.Mesh(foliageGeo(flowerClusters, { size: [0.26, 0.4], flat: 0.75 }), cardMat(TX.flowerTex())));

  // ---------------- grass tufts (two crossed cards each, one mesh)
  let grassMat;
  {
    const parts = [], cross = new THREE.PlaneGeometry(1, 1); cross.translate(0, 0.5, 0);
    const g2 = cross.clone().rotateY(Math.PI / 2), tuft = merge([[cross, new THREE.Matrix4(), white], [g2, new THREE.Matrix4(), white]]);
    for (let i = 0; i < 2600; i++) {
      const a = R(0, Math.PI * 2), d = Math.sqrt(rand()) * 16, x = Math.cos(a) * d, z = Math.sin(a) * d - 7;
      if (blocked(x, z, 0.05) || onPath(x, z, 0.2)) continue; // tufts stay off the path's edge stones
      const s = R(0.16, 0.3);
      parts.push([tuft, new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R(0, 3), 0)), V(s * 1.2, s, s * 1.2)), new THREE.Color().setScalar(R(0.75, 1))]);
    }
    const g = merge(parts); const na = g.attributes.normal.array; na.fill(0); for (let i = 1; i < na.length; i += 3) na[i] = 1;
    grassMat = cardMat(TX.grassTex(), 0x6a9444); root.add(new THREE.Mesh(g, grassMat));
  }

  // ---------------- stone lanterns with a warm glow, azaleas, path kerb, pebbles (detail.js: one mesh each)
  const detail = buildDetail(root, { addShadow, blocked, inPond, onDock, pathX, PATH, POND, TEMPLE: { ...TEMPLE, scale: 1.35 }, pondShape, stoneMap: tx('stone', 0.6) });
  const lampMats = [detail.lampMat], lampGlows = detail.glows;

  // ---------------- the temple
  buildTemple(root, TEMPLE.x, TEMPLE.z, addShadow, 1.35);

  // ---------------- koi and floating streak lanterns
  // koi are progress (one per finished session): bright, patterned (kohaku, sanke, showa, orange),
  // with a flowing tail and fins, swimming close to the dock. About 45 cm long.
  const koiGeo = new THREE.SphereGeometry(1, 16, 10);
  {
    const p = koiGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i), w = z > 0 ? 1 - 0.62 * z : 1 - 0.18 * z * z; p.setX(i, p.getX(i) * w); p.setY(i, p.getY(i) * (z > 0 ? 1 - 0.5 * z : 1) * (p.getY(i) < 0 ? 0.7 : 1)); }
    koiGeo.scale(0.075, 0.045, 0.22); koiGeo.computeVertexNormals();
  }
  const finGeo = (() => {
    const tail = new THREE.Shape(); tail.moveTo(-0.03, 0); tail.lineTo(0.03, 0); tail.quadraticCurveTo(0.06, 0.07, 0.09, 0.16); tail.quadraticCurveTo(0.03, 0.115, 0, 0.125); tail.quadraticCurveTo(-0.03, 0.115, -0.09, 0.16); tail.quadraticCurveTo(-0.06, 0.07, -0.03, 0);
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.quadraticCurveTo(0.07, 0.01, 0.075, 0.05); fin.quadraticCurveTo(0.03, 0.06, 0, 0);
    const dorsal = new THREE.Shape(); dorsal.moveTo(-0.06, 0); dorsal.quadraticCurveTo(-0.02, 0.035, 0.1, 0.012); dorsal.lineTo(0.1, 0); dorsal.lineTo(-0.06, 0);
    const flat = (g) => g.rotateX(Math.PI / 2);
    return merge([
      [flat(new THREE.ShapeGeometry(tail, 6)).scale(1.15, 1, 1.15).translate(0, 0.024, 0.13), new THREE.Matrix4(), white],
      [flat(new THREE.ShapeGeometry(fin, 4)).rotateY(0.5).translate(0.05, 0.02, -0.08), new THREE.Matrix4(), white],
      [flat(new THREE.ShapeGeometry(fin, 4)).scale(-1, 1, 1).rotateY(-0.5).translate(-0.05, 0.02, -0.08), new THREE.Matrix4(), white],
      [new THREE.ShapeGeometry(dorsal, 4).rotateY(-Math.PI / 2).translate(0, 0.04, 0), new THREE.Matrix4(), white],
    ]);
  })();
  const KOI_C = V(POND.x - 1.0, 0, POND.z + 1.0); // orbit centre, nudged toward you
  const FIN_COLS = [0xf6f2ea, 0xf6f2ea, 0x3a3a3a, 0xffb050];
  const MAXKOI = 26, koiMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: TX.koiTex(), emissive: 0x281810 });
  const pats = new Float32Array(MAXKOI);
  koiMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float pat;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.y = (vMapUv.y + 3.0 - pat) * 0.25;');
  };
  koiGeo.setAttribute('pat', new THREE.InstancedBufferAttribute(pats, 1));
  const finMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x201410 });
  const koiBody = new THREE.InstancedMesh(koiGeo, koiMat, MAXKOI), koiTail = new THREE.InstancedMesh(finGeo, finMat, MAXKOI);
  koiBody.frustumCulled = koiTail.frustumCulled = false; root.add(koiBody, koiTail);
  const koi = [];
  for (let i = 0; i < MAXKOI; i++) {
    const gold = i === MAXKOI - 1, pat = gold ? 3 : [0, 1, 2, 0, 3, 1][i % 6];
    pats[i] = pat;
    koiBody.setColorAt(i, new THREE.Color(gold ? 0xffe070 : 0xffffff)); koiTail.setColorAt(i, new THREE.Color(gold ? 0xffd040 : FIN_COLS[pat]));
    koi.push({ gold, on: false, a: R(0, 6.28), r: R(0.2, 0.45), sp: R(0.08, 0.15) * (rand() < 0.5 ? -1 : 1), wob: R(0, 6) });
  }
  // a glow that follows a newly arrived koi for a while, so you can see which one is new
  const newGlow = glowSprite(0xfff0c0, 1.4, 0); root.add(newGlow);
  let newKoi = -1, newT = 0;
  // sizes: a scale per koi (koi grow once the pond is full); a grown koi is also a little brighter.
  // glowAt: which koi to celebrate (default the newest)
  const KC = new THREE.Color();
  function setKoi(n, golden = false, celebrate = false, sizes = null, glowAt = -1) {
    n = Math.max(2, Math.min(MAXKOI - 1, n));
    koi.forEach((k, i) => {
      k.on = k.gold ? golden : i < n; k.s = k.gold ? 1.25 : (sizes && sizes[i]) || 1;
      if (!k.gold) koiBody.setColorAt(i, KC.setScalar(1 + (k.s - 1) * 0.5));
    });
    koiBody.instanceColor.needsUpdate = true;
    if (celebrate) { newKoi = glowAt >= 0 && glowAt < n ? glowAt : n - 1; newT = 12; koi[newKoi].a = Math.atan2(-2.4 - KOI_C.z, 3.6 - KOI_C.x) / 1; koi[newKoi].r = 0.35; }
  }
  const floatLanterns = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(); const a = (i / 7) * Math.PI * 2 + 0.4;
    let r = 0.55; if (Math.hypot(POND.x + Math.cos(a) * POND.rx * r - ISLAND.x, POND.z + Math.sin(a) * POND.rz * r - ISLAND.z) < ISLAND.r + 0.5) r = 0.25; // not on the island
    g.position.set(POND.x + Math.cos(a) * POND.rx * r, 0.08, POND.z + Math.sin(a) * POND.rz * r);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })));
    g.add(glowSprite(0xffa040, 0.8, 0.5)); g.visible = false; g.userData.p = R(0, 6); root.add(g); floatLanterns.push(g);
  }
  const setLanterns = (n) => floatLanterns.forEach((l, i) => { l.visible = i < n; });
  // the lantern festival (30 day streak reward): a drift of small paper lanterns all over the pond.
  // One instanced mesh (one draw), shown only once earned.
  const FEST = 24, festMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const fest = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 8).translate(0, 0.02, 0), festMat, FEST); fest.visible = false; fest.frustumCulled = false; root.add(fest);
  const festD = [];
  for (let i = 0; i < FEST; i++) {
    let x, z, tries = 0;
    do { const a = R(0, 6.28), r = Math.sqrt(R(0.04, 0.8)); x = POND.x + Math.cos(a) * POND.rx * r; z = POND.z + Math.sin(a) * POND.rz * r; }
    while (++tries < 20 && Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.r + 0.35);
    festD.push({ x, z, p: R(0, 6), sp: R(0.02, 0.05) * (rand() < 0.5 ? -1 : 1) });
    fest.setColorAt(i, new THREE.Color().setHSL(R(0.07, 0.11), 1, R(0.74, 0.82))); // warm paper, lit from inside
  }
  let extraPetals = 0;
  function setRewards({ petals = false, festival = false } = {}) { fest.visible = !!festival; extraPetals = petals ? 1 : 0; }

  const props = buildProps(root, { pond: POND, pondShape, onDock, addShadow, blocked, onPath, onRock });
  buildBehind(root); // the wall, bamboo, gravel bed and far pagoda behind you
  root.add(new THREE.Mesh(merge(shadowParts), new THREE.MeshBasicMaterial({ map: TX.shadowTex(), transparent: true, depthWrite: false, color: 0x5a6a40, opacity: 0.8 })));

  // ---------------- falling petals: one instanced mesh, they drift down and rest on the ground a while
  const PETALS = 620, BASE_PETALS = 420, tops = blossomClusters.filter(c => c.c.y > 2);
  const petalMat = new THREE.MeshLambertMaterial({ map: TX.petalTex(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0xffffff });
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.07), petalMat, PETALS); petals.frustumCulled = false; root.add(petals);
  const pd = [];
  const newPetal = (o, any) => { const c = tops[Math.floor(rand() * tops.length)]; o.x = c.c.x + R(-c.r, c.r); o.z = c.c.z + R(-c.r, c.r); o.y = any ? R(0.2, c.c.y) : c.c.y; o.vy = R(0.22, 0.4); o.sw = R(0, 6); o.spin = R(0.6, 2.2); o.rest = 0; o.drift = R(0.1, 0.35); return o; };
  for (let i = 0; i < PETALS; i++) pd.push(newPetal({}, true));
  let gust = 0; // a breeze: more petals and a push down the path (the out breath)

  // ---------------- update
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(0, 0, 0), S = V(1, 1, 1);
  let fall = 1, t = 0;
  function update(dt) {
    props.update(dt);
    t += dt; waterU.time.value = t; skyU.time.value = t; WIND.value = t;
    gust = Math.max(0, gust - dt * 0.4);
    const KM = new THREE.Matrix4(), KQ = new THREE.Quaternion(), KE = new THREE.Euler(), KP = V(0, 0, 0), K1 = V(1, 1, 1), K0 = V(0, 0, 0), TQ = new THREE.Quaternion();
    koi.forEach((k, i) => {
      if (!k.on) { KM.compose(KP, KQ, K0); koiBody.setMatrixAt(i, KM); koiTail.setMatrixAt(i, KM); return; }
      k.a += k.sp * dt; const rr = k.r + Math.sin(t * 0.3 + k.wob) * 0.08, sg = Math.sign(k.sp);
      KP.set(KOI_C.x + Math.cos(k.a) * POND.rx * rr, -0.004, KOI_C.z + Math.sin(k.a) * POND.rz * rr);
      if (i === newKoi && newT > 0) { newGlow.position.set(KP.x, 0.12, KP.z); newGlow.material.opacity = Math.min(1, newT / 3) * (0.6 + Math.sin(t * 3) * 0.25); }
      const ry = Math.atan2(-Math.sin(k.a) * POND.rx * sg, Math.cos(k.a) * POND.rz * sg) + Math.PI;
      K1.setScalar(k.s || 1);
      KQ.setFromEuler(KE.set(0, ry, 0)); KM.compose(KP, KQ, K1); koiBody.setMatrixAt(i, KM);
      TQ.setFromEuler(KE.set(0, ry + Math.sin(t * 5 + k.wob) * 0.12, 0)); KM.compose(KP, TQ, K1); koiTail.setMatrixAt(i, KM);
    });
    koiBody.instanceMatrix.needsUpdate = true; koiTail.instanceMatrix.needsUpdate = true;
    if (newT > 0) { newT -= dt; if (newT <= 0) newGlow.material.opacity = 0; }
    for (const l of floatLanterns) if (l.visible) { l.position.y = 0.08 + Math.sin(t * 0.9 + l.userData.p) * 0.012; l.rotation.y = t * 0.05 + l.userData.p; }
    if (fest.visible) {
      festD.forEach((f, i) => { E.set(0, t * f.sp * 4 + f.p, 0); M.compose(P.set(f.x + Math.sin(t * f.sp + f.p) * 0.15, 0.065 + Math.sin(t * 0.9 + f.p) * 0.01, f.z + Math.cos(t * f.sp + f.p) * 0.15), Q.setFromEuler(E), S); fest.setMatrixAt(i, M); });
      fest.instanceMatrix.needsUpdate = true;
    }
    const active = Math.floor((extraPetals ? PETALS : BASE_PETALS) * Math.min(1, fall));
    for (let i = 0; i < PETALS; i++) {
      const o = pd[i];
      if (i >= active) { M.makeScale(0, 0, 0); petals.setMatrixAt(i, M); continue; }
      if (o.y > 0.03) {
        o.y -= o.vy * (1 + gust * 0.5) * dt; o.x += (Math.sin(t * 0.8 + o.sw) * 0.3 + o.drift) * dt; o.z += (Math.cos(t * 0.6 + o.sw) * 0.25 + gust * 0.9) * dt;
        E.set(t * o.spin + o.sw, t * o.spin * 0.7, o.sw);
      } else { o.y = 0.03; o.rest += dt * (1 + gust * 3); E.set(-Math.PI / 2, 0, o.sw); if (o.rest > 10) newPetal(o, false); }
      M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E), S); petals.setMatrixAt(i, M);
    }
    petals.instanceMatrix.needsUpdate = true;
  }

  // breath-synced world: blossoms brighten a touch as you breathe in
  let bloomBase = new THREE.Color(1, 1, 1);
  function setBreath(v) { bloomMat.color.copy(bloomBase).multiplyScalar(1 + v * 0.12); }
  function breeze(strength = 1) { gust = Math.max(gust, strength); }

  function setSeason(name, night = false) {
    if (name === 'night') { name = 'spring'; night = true; }
    if (!SEASONS[name]) name = 'spring';
    const s = night ? SEASON_NIGHT[name] : SEASONS[name];
    skyU.top.value.setHex(s.top); skyU.hor.value.setHex(s.hor); skyU.sunCol.value.setHex(s.sun); skyU.clouds.value = s.clouds; skyU.night.value = s.night;
    scene.fog.color.setHex(s.fog);
    mountains.forEach(m => m.material.color.setHex(s.night ? 0x1c2648 : 0x5f82b0).lerp(new THREE.Color(s.fog), m.userData.mix));
    groundMat.map = s.snow ? null : grassMap; grassMat.visible = !s.snow;
    if (s.snow) { groundMat.vertexColors = false; groundMat.color.setHex(s.night ? 0x8090a8 : 0xeef2f7); } else { groundMat.vertexColors = true; groundMat.color.setHex(s.grass); }
    groundMat.needsUpdate = true;
    bloomMat.map = tex[s.bloomMap]; bloomMat.color.setHex(s.bloom); bloomMat.needsUpdate = true;
    leafMat.color.setHex(s.snow ? (s.night ? 0x8a94a8 : 0xe8eef4) : s.night ? 0x8090b0 : 0xd8f0a0);
    bushMat.color.setHex(s.snow ? (s.night ? 0x7a8494 : 0xdfe8e8) : s.night ? 0x6a8090 : 0x9fd860);
    grassMat.color.setHex(s.snow ? (s.night ? 0x7a8494 : 0xe6ecf0) : s.night ? 0x2e3c4a : 0x6a9444);
    farMat.color.setHex(s.snow ? (s.night ? 0x4a5468 : 0xc8d4dc) : s.night ? 0x34405a : 0x7fae6a);
    bloomMat.color.multiplyScalar(s.night ? 0.55 : 1); bloomBase = bloomMat.color.clone();
    petalMat.color.setHex(s.petal); fall = s.fall;
    hemi.intensity = 1.0 * s.light; sun.intensity = 1.4 * s.light; sun.color.setHex(s.sun);
    waterU.shallow.value.setHex(s.water); waterU.deep.value.setHex(s.water).multiplyScalar(0.62); waterU.skyc.value.setHex(s.hor); waterU.skyTop.value.setHex(s.top); waterU.sunc.value.setHex(s.sun).multiplyScalar(s.night ? 0.3 : 1);
    waterU.bankCol.value.setHex(s.night ? 0x403a60 : s.snow ? 0xdde4ec : 0xe8a8bc);
    for (const g of lampGlows) g.material.opacity = s.night ? 0.95 : 0.25;
    for (const m of lampMats) m.color.setHex(s.night ? 0xffe0a8 : 0xffd08a);
    detail.setNight(!!s.night);
    lastS = s; weather();
  }
  // soft rain (rain.js) laid over the time of day: greyer sky and fog, mistier distance, softer sun, no glint
  let lastS = null, rainV = 0;
  const GREY = new THREE.Color();
  function weather() {
    const s = lastS, k = rainV; if (!s) return;
    skyU.rain.value = k; waterU.rain.value = k;
    skyU.sunCol.value.setHex(s.sun).multiplyScalar(1 - k * 0.92);
    scene.fog.color.setHex(s.fog).lerp(GREY.setHex(s.night ? 0x1c2238 : 0xa9b4c0), k * 0.6); scene.fog.far = 130 - k * 45;
    hemi.intensity = 1.0 * s.light * (1 - k * 0.12); sun.intensity = 1.4 * s.light * (1 - k * 0.5);
    waterU.skyc.value.setHex(s.hor).lerp(GREY.setHex(s.night ? 0x262c44 : 0xb4bcc6), k * 0.6); waterU.skyTop.value.setHex(s.top).lerp(GREY, k * 0.6);
    waterU.sunc.value.setHex(s.sun).multiplyScalar((s.night ? 0.3 : 1) * (1 - k * 0.9));
  }
  function setRain(v) { if (v !== rainV) { rainV = v; weather(); } }
  setSeason(opts.season || 'spring', !!opts.night);
  setKoi(3);

  return { root, update, setSeason, setKoi, setLanterns, setRewards, ripple, setBreath, breeze, setRain, pond: POND, floatLanterns };
}

// ---------------------------------------------------------------- the temple: raised wooden hall, curved tiled roof, steps
function buildTemple(root, x, z, addShadow, scale = 1) {
  const T = new THREE.Group(); T.position.set(x, 0, z); T.scale.setScalar(scale); root.add(T);
  const dark = lam('wood', 1, 2, { color: 0x6a4a3c }), wood = lam('wood', 2, 1, { color: 0xa87a60 });
  const stone = lam('rock', 3, 0.4, { color: 0xb8b4ac });
  const box = (w, h, d, px, py, pz, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); T.add(o); return o; };
  box(8.2, 0.5, 6.4, 0, 0.25, 0, stone);                       // stone base
  box(7.6, 0.2, 5.8, 0, 1.0, 0, wood);                         // floor / veranda
  for (const px of [-3.6, -1.2, 1.2, 3.6]) for (const pz of [-2.7, 2.7]) box(0.24, 0.5, 0.24, px, 0.75, pz, dark); // short stilts
  const walls = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.7, 4.4), wood); // one material, so it merges; the front is a panel
  walls.position.set(0, 2.45, -0.2); T.add(walls);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.7), new THREE.MeshLambertMaterial({ map: TX.wallTex() })); front.position.set(0, 2.45, 2.006); T.add(front);
  for (const px of [-3.4, -1.15, 1.15, 3.4]) box(0.26, 2.9, 0.26, px, 2.55, 2.55, dark); // front pillars
  for (const px of [-3.4, 3.4]) box(0.26, 2.9, 0.26, px, 2.55, -2.6, dark);
  box(7.2, 0.3, 0.3, 0, 3.9, 2.55, dark);                      // beam over the pillars
  box(7.4, 0.1, 0.1, 0, 1.55, 2.9, dark);                      // railing
  for (let i = -3.4; i <= 3.4; i += 0.4) if (Math.abs(i) > 1.1) box(0.06, 0.45, 0.06, i, 1.32, 2.9, dark);
  for (let i = 0; i < 5; i++) box(2.2, 0.2, 0.35, 0, 0.1 + i * 0.2, 3.9 - i * 0.32, i % 2 ? wood : dark); // steps
  // roof: a four-sided lathe with a concave profile, so the eaves sweep out and up
  const prof = [];
  for (let i = 0; i <= 12; i++) { const k = i / 12; prof.push(new THREE.Vector2(0.6 + (1 - k) * 5.7, Math.pow(k, 1.7) * 3.4 + (k < 0.1 ? (0.1 - k) * 2.2 : 0))); }
  const roofM = lam('roof', 12, 4, { side: THREE.DoubleSide, color: 0x9aa4ae });
  const roof = new THREE.Mesh(new THREE.LatheGeometry(prof, 4, Math.PI / 4), roofM);
  roof.scale.set(0.9, 1, 0.68); roof.position.y = 3.95; T.add(roof);
  // a lower skirt roof around the walls makes it a two-tier hall
  const prof2 = [];
  for (let i = 0; i <= 6; i++) { const k = i / 6; prof2.push(new THREE.Vector2(3.0 + (1 - k) * 2.2, Math.pow(k, 1.6) * 0.9)); }
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(prof2, 4, Math.PI / 4), roofM);
  skirt.scale.set(0.98, 1, 0.74); skirt.position.set(0, 3.25, 0.05); T.add(skirt);
  // eave rafters and bracket blocks under the roof edge
  for (let i = -3.3; i <= 3.31; i += 0.55) box(0.09, 0.09, 0.9, i, 3.98, 2.95, dark);
  for (const px of [-3.4, -1.15, 1.15, 3.4]) { box(0.5, 0.16, 0.5, px, 4.12, 2.55, wood); box(0.32, 0.14, 0.32, px, 4.27, 2.55, dark); }
  box(1.5, 0.35, 0.5, 0, 7.4, 0, new THREE.MeshLambertMaterial({ color: 0x3a434c }));  // ridge
  for (const sx of [-1, 1]) { const fin = box(0.22, 0.5, 0.3, sx * 0.85, 7.62, 0, new THREE.MeshLambertMaterial({ color: 0x3a434c })); fin.rotation.z = -sx * 0.5; } // ridge ends
  const orn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshLambertMaterial({ color: 0x6a7480 })); orn.position.set(0, 7.75, 0); T.add(orn);
  const gable = new THREE.Shape(); gable.moveTo(-1.6, 0); gable.lineTo(1.6, 0); gable.lineTo(0, 1.6); gable.lineTo(-1.6, 0);
  const gm = new THREE.Mesh(new THREE.ShapeGeometry(gable), wood); gm.position.set(0, 5.75, 1.15); T.add(gm);
  // warm light from the doorway: a flat glow lying just in front of the wall. (It was a camera-facing sprite,
  // which tilted with your head and cut through the wall and pillars as a moving diagonal line.)
  const gs = glowSprite(0xffc080, 1, 0.35);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: gs.material.map, color: 0xffc080, opacity: 0.35, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.position.set(0, 2.35, 2.04); T.add(g);
  addShadow(x, z + 2.6, 9, 3);
  templeDetail(T);
  collapse(T);
}

// a soft round glow (additive sprite)
let glowTex = null;
export function glowSprite(color, size, opacity = 1) {
  if (!glowTex) {
    // a smooth falloff written pixel by pixel with a little noise (dither), so there are no rings
    // of 8-bit steps when the glow is big and bright (Matthew saw bands around the temple light)
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    const img = x.createImageData(N, N), d = img.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N * 2 - 1, v = (j + 0.5) / N * 2 - 1, r = Math.min(1, Math.hypot(u, v));
      const a = Math.exp(-r * r * 5.5) * (1 - r * r) * (1 - r * r);
      const k = (j * N + i) * 4;
      d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.max(0, Math.min(255, Math.round(a * 255 + (Math.random() - 0.5) * 2.2)));
    }
    x.putImageData(img, 0, 0); glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); return s;
}
