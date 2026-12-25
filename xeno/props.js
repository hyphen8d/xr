// Xeno: the look of the things you can pick up and what they stand on. things.js decides what they do.
//   fruit(food)       -> { geometry, material }   gold: a ribbed sunfruit with light in its seams; blue: a moonberry made of beads
//   orbMaterial(time), gemGeometry(), gemMaterial()
//   standMaterial()   and the shapes that wear it: potGeometry(), orbStandGeometry(), jarFootGeometry(), plantGeometry(slots)
//   standCup()        a mesh: the orb stand's ring and button;  jarGlass() -> { geometry, material }
import * as THREE from 'three';
import { at, craft, craftMaterial, lathe } from './craft.js';
import { cells, grain, KIND } from './finish.js';
import { clamp, fbm, mix, noise, smooth } from './shipkit.js';

const { sin, cos, abs, max, min, pow, sqrt, PI, exp } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rgb = (h) => { h = parseInt(h, 16); return [h >> 16, h >> 8 & 255, h & 255]; };
const blend = (a, b, t) => { t = clamp(t); return t ? [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] : a; };

/* ---------- fruit ---------- */

const BEADS = Array.from({ length: 74 }, (_, i) => { const y = 1 - (i + 0.5) / 37, r = sqrt(1 - y * y), a = i * 2.39996; return [cos(a) * r, y, sin(a) * r]; });
const near = (x, y, z) => { let a = -1, b = -1; for (const s of BEADS) { const d = s[0] * x + s[1] * y + s[2] * z; if (d > a) { b = a; a = d; } else if (d > b) b = d; } return [a, b]; };
// each one says, for a point on the unit ball: how far it sticks out, its colour, and how much light comes through
const LOOK = {
  gold(x, y, z, u, v) {
    const a = Math.atan2(z, x), rib = abs(cos(a * 4 + sin(y * 2.2) * 0.35)), edge = 1 - y * y, seam = exp(-pow(rib * 5.2, 2)) * smooth(0, 0.35, edge), [p, q] = cells(u * 44, v * 24, 44, 3), pore = smooth(0.24, 0.1, p), m = fbm(u * 24, v * 12, 4, 24), fleck = smooth(0.66, 0.8, noise(u * 60, v * 30, 60)) * smooth(0.2, 0.9, rib);
    let c = blend(rgb('f08a1c'), rgb('ffd257'), rib * 0.75 + (m - 0.45) * 1.2); c = blend(c, rgb('e2453a'), smooth(-0.15, -0.95, y) * 0.75); c = blend(c, rgb('fff0b8'), smooth(0.45, 0.95, y) * 0.5); c = blend(c, rgb('a5411a'), fleck * 0.6 + pore * 0.18); c = blend(c, rgb('b8431a'), seam * 0.7);
    return [0.13 * edge * (rib - 0.6) - 0.018 * pore, c, 0.28 + 0.95 * seam + 0.1 * rib];
  },
  blue(x, y, z, u, v) {
    const [a, b] = near(x, y, z), r = Math.acos(min(1, a)), gap = Math.acos(min(1, b)) - r, dome = smooth(0, 0.2, gap), m = noise(u * 40, v * 20, 40);
    let c = blend(rgb('10184f'), rgb('2f6df0'), dome); c = blend(c, rgb('9be4ff'), smooth(0.17, 0.03, r) * 0.55); c = blend(c, rgb('7a4ff0'), smooth(0.1, -0.9, y) * 0.5 * dome); c = blend(c, rgb('cfeaff'), (m - 0.6) * 0.5);
    return [0.12 * sqrt(max(0, 1 - pow(min(1, r / 0.24), 2))) - 0.05, c, 0.1 + 0.95 * smooth(0.2, 0.02, r)];
  },
};
function bake(on, W, Ht, bumpy) { // paint a ball: on(u, v) -> [height, colour, light], v from the top; light goes in the picture's alpha
  const H = new Float32Array(W * Ht), C = new Uint8Array(W * Ht * 4), D = new Uint8Array(W * Ht * 4);
  for (let j = 0; j < Ht; j++) for (let i = 0; i < W; i++) { const k = j * W + i, [h, c, e] = on((i + 0.5) / W, 1 - (j + 0.5) / Ht); H[k] = h; for (let q = 0; q < 3; q++) C[k * 4 + q] = clamp(c[q], 0, 255); C[k * 4 + 3] = 255 * clamp(e); }
  for (let j = 0; j < Ht; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, s = max(0.12, sin((j + 0.5) / Ht * PI)), g = (a, b) => H[clamp(b, 0, Ht - 1) * W + (a + W) % W], dx = (g(i - 1, j) - g(i + 1, j)) * W / (4 * PI * s) * bumpy, dy = (g(i, j - 1) - g(i, j + 1)) * Ht / TAU * bumpy, l = 1 / Math.hypot(dx, dy, 1); D[k] = (dx * l * 0.5 + 0.5) * 255; D[k + 1] = (dy * l * 0.5 + 0.5) * 255; D[k + 2] = (l * 0.5 + 0.5) * 255; D[k + 3] = 255; }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, W, Ht); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(C, true), normalMap: tex(D) };
}
const point = (u, v) => { const p = u * TAU, q = v * PI; return [-cos(p) * sin(q), cos(q), sin(p) * sin(q)]; }; // the same way round as SphereGeometry
const made = {};
export function fruit(food) {
  if (made[food]) return made[food]; const look = LOOK[food], on = (u, v) => look(...point(u, v), u, v);
  // the body, then a collar of leaves and a stub of stalk
  const ball = new THREE.SphereGeometry(1, 24, 16), P = ball.attributes.position, U = ball.attributes.uv, crown = (y) => food === 'gold' ? 1 - 0.2 * smooth(0.72, 1, y) : 1 + 0.06 * y;
  for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = U.getY(i), k = 1 + on(u, 1 - v)[0], x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * k, y * k * crown(y) * (food === 'gold' ? 1.02 : 1.08), z * k); } ball.computeVertexNormals();
  { const n = ball.attributes.normal, w = 25; for (let j = 0; j < 17; j++) { const a = j * w, b = a + 24, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } } // no line where the picture meets itself
  const pos = [], nor = [], uv = [], leaf = [], put = (g, l, off) => { g = g.toNonIndexed(); for (let i = 0; i < g.attributes.position.count; i++) { leaf.push(l ? l(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 0); uv.push(off ? 0.5 : g.attributes.uv.getX(i), off ? 0.5 : g.attributes.uv.getY(i)); } pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); };
  put(ball); const top = food === 'gold' ? 0.8 : 1.02;
  for (let i = 0; i < 6; i++) put(blade({ len: food === 'gold' ? 0.62 : 0.5, wide: 0.17, rise: 0.12, droop: food === 'gold' ? 0.75 : 0.95, nv: 3 }).rotateY(i / 6 * TAU).translate(0, top, 0), (x, y, z) => 0.35 + 0.65 * min(1, Math.hypot(x, z) / 0.55), 1);
  put(new THREE.CylinderGeometry(0.07, 0.11, 0.3, 6, 1, true).translate(0, top + 0.12, 0), () => 0.3, 1);
  const geometry = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aLeaf', leaf, 1]]) geometry.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  const material = new THREE.MeshStandardMaterial({ ...bake(on, 512, 256, 0.9), roughness: food === 'gold' ? 0.42 : 0.32, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLeaf; varying float vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = aLeaf;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vLeaf > .01) diffuseColor.rgb = mix(vec3(.03, .16, .1), vec3(.32, .5, .12), vLeaf);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLeaf < .01) { float core = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); totalEmissiveRadiance += diffuseColor.rgb * sampledDiffuseColor.a * (.55 + 1.1 * core); }');
  };
  return made[food] = { geometry, material };
}

/* ---------- leaves, stalks, stands ---------- */

export function blade({ len, wide, rise = 0.3, droop = 1, fold = 0.3, nv = 6 }) { // one leaf along +z, folded down the middle, with a pointed tip
  const g = new THREE.PlaneGeometry(1, 1, 2, nv), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) * 2, v = p.getY(i) + 0.5, w = wide * pow(sin(PI * (0.08 + 0.92 * v)), 0.8) * (v > 0.99 ? 0 : 1); p.setXYZ(i, k * w, len * (rise * v * 2 - droop * v * v) + abs(k) * w * fold, len * v * (1 - 0.18 * v)); }
  g.computeVertexNormals(); return g;
}
function turned(pts, seg, flute = 0, n = 8, twist = 0) { // a lathed post with carved flutes that can twist as they climb
  const g = lathe(pts, seg), p = g.attributes.position; if (flute) for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + flute * smooth(0.02, 0.1, y) * cos(Math.atan2(z, x) * n + y * twist); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g;
}
const HORN_D = new THREE.Color(0x6e4a58), HORN_L = new THREE.Color(0xe9c8a6), BRASS = 0xd9a441, hornUp = (h) => (x, y, z) => HORN_D.clone().lerp(HORN_L, clamp(y / h) * 0.85 + 0.1);
const band = (r, y, t = 0.007) => [at(new THREE.TorusGeometry(r, t, 4, 20).rotateX(PI / 2), [0, y, 0]), BRASS], shine = (r, y, c, t = 0.004) => [at(new THREE.TorusGeometry(r, t, 4, 24).rotateX(PI / 2), [0, y, 0]), c, 1];
const studs = (n, r, y, s, color, glow = 0) => Array.from({ length: n }, (_, i) => { const q = i / n * TAU; return [at(new THREE.OctahedronGeometry(s), [sin(q) * r, y, cos(q) * r], [0, q, 0], [1, 1.35, 0.6]), color, glow, KIND.plain]; });
export const standMaterial = () => craftMaterial({ uGlow: { value: new THREE.Color(1, 1, 1) } }, { value: 1 }, 7);

export function potGeometry() { // 0.545 high, its lip where the stems come out
  const glaze = (x, y, z) => { const q = Math.atan2(z, x), w = smooth(0.4, 0.425, y + 0.014 * sin(q * 7)); return new THREE.Color(0x1f5a63).lerp(new THREE.Color(0xe08a5c), w * 0.9).lerp(new THREE.Color(0x133a48), smooth(0.38, 0.3, y)); };
  const parts = [[turned([[0.15, 0], [0.145, 0.025], [0.075, 0.09], [0.05, 0.17], [0.052, 0.3], [0.08, 0.35]], 24, 0.09, 6, 9), hornUp(0.4), 0, KIND.horn], [turned([[0.075, 0.335], [0.125, 0.385], [0.152, 0.45], [0.15, 0.51], [0.158, 0.535], [0.15, 0.545], [0.135, 0.53]], 28), glaze, 0, KIND.plain], band(0.082, 0.342), band(0.147, 0.02, 0.006), shine(0.1535, 0.512, 0xffb87a), ...studs(12, 0.1525, 0.46, 0.015, 0xffe0b0), ...studs(12, 0.139, 0.412, 0.008, 0x59b8b0)];
  parts.push([at(new THREE.SphereGeometry(0.138, 18, 4, 0, TAU, 0, PI / 2), [0, 0.5, 0], [0, 0, 0], [1, 0.22, 1]), (x, y, z) => new THREE.Color(0x3a2620).lerp(new THREE.Color(0x7f9440), smooth(0.4, 0.62, noise(x * 60 + 9, z * 60 + 9))), 0, KIND.leather]); // soil going mossy
  for (let i = 0; i < 9; i++) { const q = i * 2.4 + 0.5, r = 0.05 + 0.055 * (i * 0.37 % 1); parts.push([at(new THREE.IcosahedronGeometry(0.012 + 0.006 * (i % 3), 0), [cos(q) * r, 0.522, sin(q) * r], [i, i * 2, 0]), i % 3 ? 0x9a8a92 : 0xe6cfae]); } return craft(parts);
}
export function plantGeometry(slots) {
  const parts = [], stalk = (h) => (x, y, z) => new THREE.Color(0x2c5a3c).lerp(new THREE.Color(0x9a4a78), smooth(0.02, h, y)), leafC = (x, y, z) => { const r = Math.hypot(x, z); return new THREE.Color(0x1f5f4a).lerp(new THREE.Color(0x9ccf6a), smooth(0.05, 0.19, r) * 0.85); };
  for (const s of slots) {
    const top = s.clone().add(V(0, 0.09)), c = new THREE.CatmullRomCurve3([V(s.x * 0.1, -0.04, s.z * 0.1), V(s.x * 0.1, s.y * 0.7, s.z * 0.1), V(s.x * 0.55, s.y + 0.15, s.z * 0.55), top.clone().add(V(0, 0.02)), top.clone().add(V(0, -0.045))]), N = 26, g = new THREE.TubeGeometry(c, N, 0.008, 5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 6) / N, m = c.getPointAt(t), k = mix(1.35, 0.55, t) * (1 + 0.45 * exp(-pow((t * 5 % 1 - 0.5) * 9, 2)) * (t < 0.85 ? 1 : 0)); p.setXYZ(i, m.x + (p.getX(i) - m.x) * k, m.y + (p.getY(i) - m.y) * k, m.z + (p.getZ(i) - m.z) * k); } g.computeVertexNormals(); parts.push([g, stalk(s.y + 0.1), 0, KIND.leaf]);
    for (const [t, side] of [[0.3, 1], [0.52, -1]]) { const m = c.getPointAt(t); parts.push([blade({ len: 0.055, wide: 0.012, rise: 0.4, nv: 3 }).rotateY(Math.atan2(s.x, s.z) + side * 1.4).translate(m.x, m.y, m.z), 0x86b85a, 0, KIND.leaf]); }
  }
  for (let i = 0; i < 11; i++) { const q = i * 2.4; parts.push([blade({ len: 0.17 + 0.035 * (i % 3), wide: 0.031, rise: 0.42 + (i % 3) * 0.2, droop: 1 }).rotateY(q).translate(sin(q) * 0.012, (i % 3) * 0.02 - 0.01, cos(q) * 0.012), leafC, 0, KIND.leaf]); }
  const b = slots[2]; // the bud that isn't ripe yet: rosy petals folded shut
  for (let i = 0; i < 5; i++) parts.push([at(blade({ len: 0.052, wide: 0.014, rise: 0.12, droop: 0.12, fold: -0.5, nv: 4 }), [b.x, b.y + 0.05, b.z], [PI / 2 + 0.1, 0, 0]).applyMatrix4(new THREE.Matrix4().makeTranslation(b.x, 0, b.z).multiply(new THREE.Matrix4().makeRotationY(i / 5 * TAU)).multiply(new THREE.Matrix4().makeTranslation(-b.x, 0, -b.z + 0.009))), (x, y) => new THREE.Color(0xff6fae).lerp(new THREE.Color(0x4d7a48), smooth(b.y + 0.015, b.y + 0.05, y)), 0.15, KIND.leaf]);
  return craft(parts);
}
export function orbStandGeometry() { // 0.67 high, and it hangs in the air: a pearly spinning top that never touches the floor (its rings of light are in moves.js); three brass claws hold the ring the orb floats over
  const TEAL = 0x59e8d0, pearl = (x, y, z) => new THREE.Color(0x1f8f96).lerp(new THREE.Color(0xf1e2cf), smooth(0.24, 0.36, y + 0.012 * sin(Math.atan2(z, x) * 5 + y * 30))).lerp(new THREE.Color(0xc9a8d8), smooth(0.47, 0.56, y) * 0.7);
  const parts = [[turned([[0, 0.17], [0.012, 0.176], [0.022, 0.2], [0.03, 0.24], [0.05, 0.3], [0.078, 0.36], [0.09, 0.41], [0.084, 0.455], [0.058, 0.5], [0.045, 0.54], [0.052, 0.575], [0.078, 0.6]], 30), pearl, 0, KIND.lacquer], [turned([[0.07, 0.59], [0.1, 0.625], [0.104, 0.655], [0.092, 0.665], [0.075, 0.645], [0.03, 0.622], [0, 0.618]], 26), 0x17596a], band(0.074, 0.592), band(0.046, 0.54, 0.005), band(0.031, 0.24, 0.005), shine(0.0915, 0.41, TEAL, 0.006), shine(0.066, 0.334, TEAL)];
  parts.push([at(new THREE.TorusGeometry(0.128, 0.0065, 5, 36).rotateX(PI / 2), [0, 0.41, 0], [0.16, 0, 0.1]), BRASS], ...studs(3, 0.128, 0.41, 0.012, TEAL, 0.9)); // a loose brass ring round its middle
  for (let i = 0; i < 3; i++) { const c = new THREE.CatmullRomCurve3([V(0, 0.52, 0.05), V(0, 0.575, 0.104), V(0, 0.64, 0.118), V(0, 0.69, 0.104)]); const g = new THREE.TubeGeometry(c, 7, 0.009, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = Math.floor(k / 6) / 7, m = c.getPointAt(t), s = 1.2 - 0.9 * t; p.setXYZ(k, p.getX(k) * s, m.y + (p.getY(k) - m.y) * s, m.z + (p.getZ(k) - m.z) * s); } g.computeVertexNormals(); parts.push([g.rotateY(i / 3 * TAU + 0.5), BRASS]); }
  return craft(parts);
}
export function standCup() { // the lit ring round the orb stand's bowl, and a button in it. One mesh of its own, so its colour can change
  const parts = [new THREE.TorusGeometry(0.0985, 0.0055, 4, 24).rotateX(PI / 2), new THREE.SphereGeometry(0.036, 16, 5, 0, TAU, 0, PI / 2).scale(1, 0.55, 1).translate(0, -0.042, 0), new THREE.TorusGeometry(0.043, 0.004, 4, 18).rotateX(PI / 2).translate(0, -0.04, 0)], g = craft(parts.map((q) => [q, 0xffffff])), n = g.attributes.normal, l = g.attributes.color;
  for (let i = 0; i < n.count; i++) { const k = 0.3 + 0.75 * pow(max(0, n.getX(i) * -0.45 + n.getY(i) * 0.7 + n.getZ(i) * 0.55), 1.5); l.setXYZ(i, k, k, k); } // lit from his side, so it looks round
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8f7bff, vertexColors: true }));
}
export function jarFootGeometry() { // 0.55 high
  return craft([[turned([[0.13, 0], [0.126, 0.025], [0.065, 0.08], [0.045, 0.16], [0.05, 0.36], [0.085, 0.47], [0.104, 0.505]], 24, 0.08, 7, -8), hornUp(0.5), 0, KIND.horn], [turned([[0.1, 0.495], [0.112, 0.515], [0.11, 0.545], [0.1, 0.55], [0, 0.55]], 26), BRASS], band(0.127, 0.02, 0.006), band(0.048, 0.16, 0.005), ...studs(8, 0.112, 0.53, 0.0085, 0x7fe8ff, 0.8)]);
}
export function jarGlass() { // blown glass with a thick lip: clear when you look through it, bright at its edges
  const geometry = lathe([[0.088, 0], [0.101, 0.02], [0.107, 0.075], [0.1, 0.15], [0.084, 0.19], [0.082, 0.205], [0.094, 0.222], [0.097, 0.23], [0.09, 0.235], [0.08, 0.225]], 28);
  const material = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 1, roughness: 0.06, side: THREE.DoubleSide, depthWrite: false });
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <opaque_fragment>', `float rimG = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2), lipG = smoothstep(.2, .222, vG.y), swirl = smoothstep(.0035, .0015, abs(fract(atan(vG.z, vG.x) / 1.5708 + vG.y * 5.) - .5) * .03) * .1;
      vec2 bub = fract(vec2(atan(vG.z, vG.x) * 3.2, vG.y * 34.)) - .5; float id = floor(atan(vG.z, vG.x) * 3.2) * 7. + floor(vG.y * 34.) * 3.; swirl += step(.8, fract(sin(id) * 91.7)) * smoothstep(.03, .0, abs(length(bub) - .16)) * .35;
      diffuseColor.a = clamp(.07 + .62 * rimG + .3 * lipG + swirl + .5 * dot(reflectedLight.directSpecular, vec3(.33)), 0., .92); outgoingLight = mix(outgoingLight, outgoingLight + vec3(.25, .45, .6) * (rimG + lipG * .5), .6);\n#include <opaque_fragment>`);
  };
  return { geometry, material };
}

/* ---------- the orb and the crystals ---------- */

export function orbMaterial(time) { // stitched panels round a lit core: pebbled hide, sunk seams of light, a star at each end
  const [hideA, hideB, gold, dark, thread, violet] = ['c4470f', 'ff8a2e', 'ffcf7a', '7a2208', 'ffe9c0', '3a2a86'].map(rgb), g4 = [0, 0, 0, 0];
  const maps = bake((u, v) => {
    const [x, y, z] = point(u, v), gr = grain(x * 0.8 + 3, y * 0.8 + 3, z * 0.8 + 3, g4), ay = abs(y), belt = ay < 0.42, ring = abs(ay - 0.42), mer = min(abs(x), abs(z)), seam = belt ? min(ring, mer) : ring, a = Math.atan2(z, x), r = Math.hypot(x, z);
    const line = smooth(0.036, 0.024, seam), lip = smooth(0.11, 0.045, seam) * (1 - line), along = belt && mer < ring ? y * 26 : a * 11, stitch = smooth(0.013, 0.005, abs(seam - 0.08)) * smooth(0.18, 0.32, abs(along - Math.floor(along) - 0.5));
    const sr = 0.29 + 0.12 * cos(a * 5) * smooth(0, 0.3, r), star = belt ? 0 : smooth(0.015, -0.015, r - sr), hem = belt ? 0 : smooth(0.02, 0.008, abs(r - sr - 0.03)), hole = belt ? 0 : smooth(0.022, 0.01, abs(r - 0.12));
    const f = a / (PI / 2), disc = Math.hypot((f - Math.floor(f) - 0.5) * PI / 2, y), eye = belt ? max(smooth(0.026, 0.014, abs(disc - 0.19)), smooth(0.075, 0.06, disc)) : 0, lit = clamp(line + hole + eye * 0.8);
    let c = blend(hideA, hideB, 0.25 + gr[1] * 0.35 + gr[3] * 0.55); c = blend(c, gold, star * 0.9); c = blend(c, dark, lip * 0.5 + hem * 0.7); c = blend(c, thread, stitch); c = blend(c, violet, lit);
    return [0.02 * gr[1] * (1 - lit) - 0.05 * line + 0.02 * lip + 0.02 * stitch + 0.02 * star - 0.015 * eye, c, lit];
  }, 640, 320, 0.8);
  const m = new THREE.MeshStandardMaterial({ ...maps, roughness: 0.55 });
  m.onBeforeCompile = (s) => { s.uniforms.uT = time; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(diffuseColor.rgb * .16, vec3(.5, .36, 1.) * (.85 + .25 * sin(uT * 3. + vMapUv.y * 9.)), sampledDiffuseColor.a);'); };
  return m;
}

export function gemGeometry() { // a six-sided crystal, a little lopsided, with two small ones grown out of its foot
  const parts = [], one = (r, h, tip, m) => { for (const g of [new THREE.CylinderGeometry(r * 0.72, r, h, 6, 1, true).translate(0, h / 2, 0), new THREE.ConeGeometry(r * 0.72, tip, 6, 1, true).translate(0, h + tip / 2, 0), new THREE.ConeGeometry(r, r * 0.5, 6, 1, true).rotateX(PI).translate(0, -r * 0.25, 0)]) parts.push(g.toNonIndexed().applyMatrix4(m)); };
  const M = (x, y, z, rx, rz) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);
  one(0.56, 0.95, 0.62, M(0, -0.14, 0, 0, 0)); one(0.27, 0.5, 0.34, M(0.36, -0.2, 0.16, 0.2, -0.55)); one(0.22, 0.36, 0.28, M(-0.32, -0.2, 0.24, 0.5, 0.5));
  const o = new THREE.BufferGeometry(), all = []; for (const g of parts) all.push(...g.attributes.position.array); o.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); o.computeVertexNormals(); return o;
}
export function gemMaterial() { // clear at the edges, deep in the middle, with veins of light inside; the light it gives off follows emissiveIntensity
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, emissive: 0xffffff, emissiveIntensity: 0.35 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position; vOn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vOn;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 gemC = diffuseColor.rgb; float up = smoothstep(-.4, 1.45, vO.y), face = fract(sin(dot(floor(vOn * 9.), vec3(12.9, 78.2, 37.7))) * 43.7); diffuseColor.rgb = gemC * gemC * mix(.18, .6, up) * (.6 + .7 * face);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gz = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), deep = sin(vO.y * 7. + sin(vO.x * 9. + vO.z * 5.) * 1.6 + face * 6.), veinG = smoothstep(.93, 1., deep) + .5 * smoothstep(.95, 1., sin(vO.x * 11. - vO.y * 5. + face * 9.));
        totalEmissiveRadiance *= gemC * (.35 + 1.5 * up * up + 1.3 * pow(1. - gz, 2.) + .9 * veinG) + vec3(.7) * pow(up, 5.);`);
  }; return m;
}
