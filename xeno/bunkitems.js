// Xeno: the ten things for his bunk, as small made models (craft.js), in metres, standing at their place in the bunk (bunkplaces.js).
//   partsOf(id)     craft() parts of one of the GOODS (own.js)
//   emptyOf(slot)   craft() parts for a place with nothing in it, [] when bare furniture says it all
//   keepsake(job)   craft() parts of the little reminder of a finished Mission, about 8 cm, standing on y = 0
//   shopOf(it)      one geometry round its own middle, 1 = its longest half, for the Maker's picture of light
//   FLOWERS         [x, y, z] of the blossoms on top of the Moss Blanket, where its flowers open
// The material can't be seen through, so glass is only its far half and its rims: every one of these is seen from the front.
import * as THREE from 'three';
import { at, craft, lathe } from './craft.js';
import { KIND } from './finish.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, abs, min, max, PI } = Math, TAU = PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const BRASS = 0xd9a441, GOLD = 0xffb066, HORN = 0x8d6f86, DARK = 0x2a2550, NAVY = 0x27346e, CREAM = 0xf3e7cf, PLUM = 0x8a2f6b, ROSE = 0x9d3a7b, STAR = 0xffd45e, TEAL = 0x7dffe0;
const cone = (r0, r1, h, seg = 8, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), ball = (r, a = 8, b = 6) => new THREE.SphereGeometry(r, a, b), hoop = (r, t, a = 20, b = 5, arc = TAU) => new THREE.TorusGeometry(r, t, b, a, arc), flat = (r, t, a, b) => hoop(r, t, a, b).rotateX(PI / 2), gem = (r) => new THREE.OctahedronGeometry(r);
const tube = (pts, r, n = 8, seg = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, seg), rod = (a, b, r, seg = 3) => { const d = V(...b).sub(V(...a)), g = cone(r, r, d.length(), seg, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1), d.clone().normalize())); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const star = (r) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i * PI / 5 + PI / 2, k = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](cos(q) * k, sin(q) * k); } return new THREE.ShapeGeometry(s); };
function sheet(nu, nv, f, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { // a cloth: f(u, v) -> Vector3, smooth, facing along du x dv
  const P = [], N = [], I = [], e = 0.004; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv, p = f(u, v), n = f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize(); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; I.push(a, b, c, b, c + 1, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
const half = (r, a, b, squash = 1) => new THREE.SphereGeometry(r, a, b, PI, PI).scale(1, squash, 1); // the far half of a glass ball

// ---- the bed: a cover from the wall over the front edge (v), from the pillow to the foot (u)
const FOLD = 0.055, over = (x, s, lift) => { // s: metres along the cloth from its back edge;  lift: thickness
  const EDGE = 0.8, Z = -0.4, r = 0.075; if (s < EDGE) return V(x, 0.02 + lift, Z + s); const q = min((s - EDGE) / r, PI / 2), rest = max(0, s - EDGE - r * PI / 2); return V(x, 0.02 - r + cos(q) * (r + lift) - rest, Z + EDGE + sin(q) * (r + lift) + 0.012 * sin(x * 17) * min(1, rest * 12)); };
const bedAt = (x, z) => { const s = min(1, Math.pow(Math.pow(abs(x) / 0.95, 7) + Math.pow(abs(z) / 0.435, 7), 1 / 7)); return 0.05 * Math.sqrt(max(0, 1 - Math.pow(s, 7.14))) - 0.05; }; // how high the mattress is (bunkframe.js)
const PIL = { x: -0.68, z: -0.02, w: 0.17, l: 0.29 }, puffed = (r) => 0.016 + 0.082 * Math.pow(max(0, 1 - r * r), 0.5) * (1 - 0.16 * Math.exp(-r * r * 9)), pillowTop = (x, z) => bedAt(x, z) + puffed(min(1, Math.pow(Math.pow(abs(x - PIL.x) / PIL.w, 4) + Math.pow(abs(z - PIL.z) / PIL.l, 4), 0.25)));
function pillow(color, trim) { // it lies on the mattress: its underside follows it, a little way in, and is darker where the two meet
  const g = new THREE.SphereGeometry(1, 28, 12), p = g.attributes.position, c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.35); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = min(1, Math.hypot(x, z)), k = r / (Math.pow(Math.pow(abs(x), 4) + Math.pow(abs(z), 4), 0.25) || 1), X = PIL.x + x * k * PIL.w, Z = PIL.z + z * k * PIL.l; if (p.getY(i) < -0.01) p.setXYZ(i, X + (PIL.x - X) * 0.06, bedAt(X, Z) - 0.008, Z + (PIL.z - Z) * 0.06); else p.setXYZ(i, X, bedAt(X, Z) + puffed(r), Z); } g.computeVertexNormals();
  return [[g, (x, y, z) => dark.clone().lerp(c, smooth(y - bedAt(x, z), -0.004, 0.04)), 0, KIND.cloth], ...trim];
}
const sewn = (f, r, turn) => { const n = 20, P = [], I = []; for (let i = 0; i < n; i++) for (const k of [0, 0.5, 1]) { const q = i / n * TAU, R = r * k * [1, 0.59, 0.45, 0.59][i % 4], p = f(cos(q + turn) * R, sin(q + turn) * R); P.push(p.x, p.y, p.z); } for (let i = 0; i < n; i++) { const a = i * 3, b = (i + 1) % n * 3; I.push(a, b + 1, a + 1, a + 1, b + 1, b + 2, a + 1, b + 2, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }; // a star that bends with what it's sewn to;  f(a, b): the cloth a and b metres from its middle

const FOOT = 0.87, HEAD = -0.42, mossY = (x, s) => 0.022 + 0.018 * sin(x * 19 + s * 7) * sin(s * 16 + 1) + 0.012 * sin(x * 37 + 2) * sin(s * 29), mossAt = (x, s) => over(x, s, max(0.006, mossY(x, s) * smooth(min(x - HEAD, FOOT - x), -0.01, 0.07)) - 0.026 * (1 - smooth(min(x - HEAD, FOOT - x), 0, 0.03))); // its ends lie down on the mattress
const BUDS = [[-0.33, 0.13], [-0.35, 0.36], [-0.31, 0.66], [-0.14, 0.09], [0.12, 0.07], [0.35, 0.12], [0.42, 0.36], [0.37, 0.6], [0.58, 0.2], [0.61, 0.5], [0.74, 0.34], [0.75, 0.67]], HANG = [[-0.24, 0.96], [0.04, 0.93], [0.3, 1], [0.6, 0.94]], PETALS = [0xffb0cf, 0xffe08a, 0xc9b2ff]; // round the edges, where nobody lies
export const FLOWERS = BUDS.map(([x, s]) => mossAt(x, s).toArray());
function blossom(f, r, turn, color) { // five round petals lying flat;  f(a, b, lift): the ground a and b metres from its middle
  const n = 25, P = [], I = [], c = new THREE.Color(color), gold = new THREE.Color(0xffc23d), mid = f(0, 0, 0.009); P.push(...mid.toArray()); for (const k of [0.55, 1]) for (let i = 0; i < n; i++) { const q = i / n * TAU, R = r * k * (0.62 + 0.38 * Math.pow(abs(sin(q * 2.5)), 0.6)); P.push(...f(cos(q + turn) * R, sin(q + turn) * R, k < 1 ? 0.01 : 0.006).toArray()); }
  for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; I.push(0, b, a, a, b, b + n, a, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return [g, (x, y, z) => gold.clone().lerp(c, smooth(mid.distanceTo(V(x, y, z)), r * 0.1, r * 0.45)), 0.25];
}
const lying = (x, s, h) => { const p = mossAt(x, s); p.y = max(p.y, s < 0.8 ? bedAt(x, p.z) + 0.004 : -9); return s < 0.84 ? p.add(V(0, h, 0)) : p.add(V(0, 0, h)); }; // on the moss, or on the mattress just past its ends
const leaf = (x, s, dx, ds, l) => { const W = [0.45, 0.88, 1, 0.8, 0.12], T = [0, 0.3, 0.6, 0.86, 1], g = sheet(2, 4, (u, v) => { const k = Math.round(clamp(v, 0, 1) * 4), w = (u - 0.5) * l * 0.8 * W[k], t = T[k] * l; return lying(x + dx * t + ds * w, s + ds * t - dx * w, 0.005 + 0.006 * sin(T[k] * PI) - 0.004 * abs(u * 2 - 1)); }), n = g.attributes.normal, y = s < 0.84 ? 0.95 : 0.3; for (let i = 0; i < n.count; i++) n.setXYZ(i, -dx * 0.25, -y, -Math.sqrt(1 - y * y)); return g; }; // small and round-ended, lit like the moss it grows from (sheets face down, and are seen from behind)

function dialFace(seg) { // brass round a dark face, notched like a clock
  const face = (g) => g.rotateX(PI / 2), parts = [[face(lathe([[0.128, 0], [0.148, 0.012], [0.142, 0.032], [0.124, 0.036], [0.118, 0.018]], seg)), BRASS, 0.12], [face(lathe([[0.122, 0.018], [0.07, 0.022], [0, 0.022]], seg)), DARK, 0.03]];
  for (let i = 0; i < 4; i++) { const q = i * PI / 2; parts.push([at(gem(0.012), [sin(q) * 0.133, cos(q) * 0.133, 0.038]), GOLD, 0.9]); } return parts;
}

const MODELS = {
  quilt() { // patches of night and plum, puffed between the seams, gold stars sewn on
    const NX = 9, NS = 7, LEN = 1.12, X = (u) => HEAD + FOLD + u * (FOOT - HEAD - FOLD), f = (u, v) => { const px = u * NX % 1, py = v * NS % 1, puff = Math.pow(max(0, sin(clamp(px, 0, 1) * PI) * sin(clamp(py, 0, 1) * PI)), 0.5); return over(X(u), v * LEN, 0.008 + 0.024 * puff * smooth(u, 0.03, 0.14) - 0.028 * smooth(u, 0.96, 1)); }, parts = [], tones = [NAVY, PLUM, 0x3a4c96, ROSE];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NS; j++) { const e = 0.0015; parts.push([sheet(2, 2, f, (i + e) / NX, (i + 1 - e) / NX, (j + e) / NS, (j + 1 - e) / NS), tones[(i + j) % 2 + (i % 4 > 1 && j % 2 ? 2 : 0)], 0.04, KIND.cloth]); }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NS; j++) if (i && (i * 2 + j) % 5 === 1) { const x = X((i + 0.5) / NX), c = (j + 0.5) / NS * LEN; parts.push([sewn((a, b) => over(x + a, c + b, 0.039 - 4 * (a * a + b * b)), 0.052, i * 2.1 + j), STAR, 0.4]); }
    const HEM = [[0, -0.022], [-0.004, 0.012], [0.02, 0.036], [0.05, 0.043], [0.085, 0.044], [0.118, 0.042], [0.138, 0.036], [0.146, 0.022], [0.146, 0.002]], hem = (u) => { const q = clamp(u, 0, 1) * 8, i = min(7, Math.floor(q)), k = q - i; return [0, 1].map(c => HEM[i][c] + (HEM[i + 1][c] - HEM[i][c]) * k); };
    parts.push([sheet(8, 12, (u, v) => { const [x, l] = hem(u); return over(HEAD + FOLD - 0.01 + x, v * (LEN + 0.004), l); }), CREAM, 0, KIND.cloth]); // the end by the pillow, turned back: a soft roll, down to the cloth on both sides
    return [...parts, ...pillow(CREAM, [[sewn((a, b) => V(PIL.x + a, pillowTop(PIL.x + a, PIL.z + b) + 0.003, PIL.z + b), 0.075, 0.4), STAR, 0.4]])];
  },
  moss() { // a throw of living moss: fuzzy, edged with small round leaves, with blossoms lying flat in it
    const LEN = 1.0, low = new THREE.Color(0x35692f), high = new THREE.Color(0x93b94a), tone = (x, y, z) => low.clone().lerp(high, clamp(0.45 + 0.3 * sin(x * 11 + z * 5) * sin(z * 9 - x * 4 + y * 6) + 0.22 * sin(x * 27 + 1) * sin((z + y) * 23), 0, 1)), hem = (x) => LEN + 0.02 * sin(x * 13) + 0.012 * sin(x * 31), LEAVES = [0x5f8f3c, 0x76a344, 0x4f8038, 0x86b04a];
    const parts = [[sheet(30, 20, (u, v) => { const x = HEAD + u * (FOOT - HEAD); return mossAt(x, v * hem(x)); }), tone, 0.1, KIND.moss]], put = (n, ...a) => parts.push([leaf(...a), LEAVES[(n * 7 + (n >> 2)) % 4], 0.1, KIND.moss]);
    for (let i = 0; i < 44; i++) { const x = HEAD + 0.015 + i / 43 * (FOOT - HEAD - 0.03), back = i % 2; put(i, x, hem(x) - (back ? 0.05 : 0.036), 0.25 * sin(i * 2.3), 1, 0.05 + 0.008 * sin(i * 5)); }
    for (const [x, d] of [[HEAD, -1], [FOOT, 1]]) for (let i = 0; i < 24; i++) put(i + 3, x - d * (i % 2 ? 0.03 : 0.012), 0.03 + i / 23 * (LEN - 0.05), d, 0.3 * sin(i * 2.7), 0.05 + 0.008 * sin(i * 4));
    [...BUDS, ...HANG].forEach(([x, s], i) => parts.push(blossom((a, b, h) => lying(x + a, s + b, h), 0.026 + 0.007 * sin(i * 3), i * 1.9, PETALS[i % 3])));
    const soft = pillow(0x6f9a48, [[-0.09, 0.13, 0.034, 0], [-0.045, 0.19, 0.024, 2], [-0.1, 0.215, 0.02, 1]].map(([x, z, r, c]) => blossom((a, b, h) => V(PIL.x + x + a, pillowTop(PIL.x + x + a, PIL.z + z + b) + h * 0.7, PIL.z + z + b), r, z * 30, PETALS[c]))); soft[0][3] = KIND.moss; return [...parts, ...soft];
  },
  emberlamp() { // a coal that never goes out, in a lantern of brass and amber glass
    const parts = [[lathe([[0, 0], [0.07, 0], [0.082, 0.014], [0.06, 0.03], [0.05, 0.045], [0.075, 0.056], [0, 0.058]], 16), BRASS, 0.12], [lathe([[0.076, 0.215], [0.082, 0.224], [0.05, 0.25], [0.024, 0.262], [0.02, 0.275], [0, 0.277]], 16), BRASS, 0.12], [at(hoop(0.016, 0.004, 12, 4), [0, 0.288, 0]), BRASS, 0.15], [new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12, 1, true, PI / 2, PI).translate(0, 0.137, 0), 0xe8641c, 0.45]];
    for (let i = 0; i < 6; i++) { const q = i / 6 * TAU + 0.52; parts.push([tube([[0.07, 0.055], [0.089, 0.1], [0.089, 0.165], [0.074, 0.218]].map(([r, y]) => [sin(q) * r, y, cos(q) * r]), 0.0045, 5, 4), BRASS, 0.15]); }
    const coal = new THREE.IcosahedronGeometry(0.04, 1), p = coal.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.18 * sin(p.getX(i) * 190 + 1) * cos(p.getY(i) * 160 + p.getZ(i) * 120); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); } coal.computeVertexNormals();
    parts.push([at(coal, [0, 0.105, 0]), (x, y) => new THREE.Color(0xd8330c).lerp(new THREE.Color(0xffd060), clamp((y - 0.08) * 13, 0, 1)), 1], [at(cone(0, 0.017, 0.055, 6), [0.004, 0.158, 0]), 0xffb52e, 0.9], [at(cone(0, 0.011, 0.034, 5), [-0.022, 0.145, 0.01], [0, 0, 0.25]), 0xff7a1a, 0.9]); return parts;
  },
  tidelamp() { // a small sea in a glass ball, one wave always about to break
    const R = 0.092, Y = 0.15, top = (x) => 0.012 + 0.02 * sin(x * 42 - 0.6), sea = lathe([[0, -0.9], [0.44, -0.89], [0.75, -0.66], [0.94, -0.33], [0.99, 0]].map(([r, y]) => [r * R * 0.96, y * R * 0.96]), 16), p = sea.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > -0.001) p.setY(i, top(p.getX(i))); sea.computeVertexNormals();
    const water = sheet(8, 4, (u, v) => { const x = (u * 2 - 1) * R * 0.94, d = Math.sqrt(max(0, R * R * 0.88 - x * x)); return V(x, top(x), d * (1 - v * 2)); }), up = water.attributes.normal; for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0); // the sheet pinches shut at both ends
    const parts = [[lathe([[0, 0], [0.066, 0], [0.074, 0.012], [0.045, 0.026], [0.036, 0.046], [0.052, 0.07], [0.046, 0.072], [0, 0.05]], 14), BRASS, 0.12], [at(half(R, 10, 7), [0, Y, 0]), 0x1f5fb8, 0.45], [at(sea, [0, Y, 0]), (x, y) => new THREE.Color(0x0d4fae).lerp(new THREE.Color(0x35c8ea), clamp((y - Y + 0.06) * 12, 0, 1)), 0.6], [at(water, [0, Y, 0]), 0x7fe9ff, 0.65]];
    parts.push([at(tube([[-0.032, 0, 0], [-0.012, 0.03, 0], [0.016, 0.044, 0], [0.034, 0.03, 0], [0.026, 0.016, 0], [0.014, 0.022, 0]], 0.0095, 9, 4), [0.006, Y + 0.012, 0.038]), 0xe8fbff, 0.8], [at(hoop(R, 0.0035, 24, 3), [0, Y, 0.004]), 0xa8e6ff, 0.7], [at(hoop(R * 0.78, 0.003, 7, 3, 0.9), [0, Y, 0.052], [0, 0, 2]), 0xffffff, 0.9]); // foam, the rim of the glass, a glint
    parts.push([lathe([[0.03, 0.234], [0.034, 0.244], [0.02, 0.254], [0, 0.257]], 12), BRASS, 0.15], [at(new THREE.SphereGeometry(0.019, 8, 4, 0, PI).scale(1.15, 1, 0.45), [0.001, 0.068, 0.058], [-0.35, 0, 0]), 0xffc9b0, 0.4]); for (let i = -2; i < 3; i++) parts.push([rod([0, 0.052, 0.068], [i * 0.0095, 0.083 - abs(i) * 0.003, 0.062], 0.0016), 0xfff0e0, 0.4]); return parts;
  },
  musicbox() { // open, its drum of pins showing, and somebody curled up asleep on the stage
    const parts = [[at(new THREE.BoxGeometry(0.17, 0.066, 0.115), [0, 0.045, 0.012]), PLUM, 0.03, KIND.lacquer], [at(new THREE.BoxGeometry(0.182, 0.01, 0.127), [0, 0.08, 0.012]), BRASS, 0.12], [at(new THREE.BoxGeometry(0.182, 0.01, 0.127), [0, 0.014, 0.012]), BRASS, 0.12], [at(new THREE.BoxGeometry(0.17, 0.115, 0.012), [0, 0.142, -0.062], [-0.24, 0, 0]), PLUM, 0.03, KIND.lacquer], [at(new THREE.BoxGeometry(0.148, 0.093, 0.004), [0, 0.142, -0.053], [-0.24, 0, 0]), NAVY, 0.12], [at(star(0.024), [0.036, 0.162, -0.054], [-0.24, 0, 0.2]), STAR, 0.8], [at(star(0.013), [-0.034, 0.172, -0.056], [-0.24, 0, 0]), STAR, 0.8], [at(star(0.011), [-0.054, 0.135, -0.047], [-0.24, 0, 0.5]), STAR, 0.8]];
    for (const x of [-0.074, 0.074]) for (const z of [-0.035, 0.059]) parts.push([at(ball(0.012, 6, 4), [x, 0.008, z]), HORN]);
    parts.push([at(cone(0.015, 0.015, 0.1, 10).rotateZ(PI / 2), [0, 0.046, 0.071]), BRASS, 0.2]); for (let i = 0; i < 12; i++) parts.push([at(gem(0.0035), [-0.042 + i * 0.0077, 0.046 + sin(i * 2.4) * 0.012, 0.071 + 0.0135 * abs(cos(i * 2.4))]), GOLD, 0.9]);
    parts.push([rod([0.085, 0.046, 0.012], [0.104, 0.046, 0.012], 0.005, 5), BRASS, 0.12], [rod([0.102, 0.046, 0.012], [0.102, 0.082, 0.012], 0.004, 4), BRASS, 0.12], [at(ball(0.009, 7, 5), [0.108, 0.086, 0.012]), 0xe2705a, 0.2]);
    parts.push([at(cone(0.042, 0.046, 0.01, 16), [0, 0.09, 0.012]), HORN], [at(hoop(0.022, 0.0125, 14, 6, 5).rotateX(-PI / 2).rotateY(0.6), [0, 0.106, 0.012]), 0x3f8f98, 0.2], [at(ball(0.0165, 9, 7), [0.017, 0.114, 0.031], [0, 0.5, 0], [1.15, 0.85, 1]), 0x4aa8a8, 0.25], [at(cone(0, 0.0095, 0.025, 6), [-0.017, 0.105, 0.034], [0, 0, 1.3]), TEAL, 0.8]); for (const s of [-1, 1]) parts.push([at(cone(0, 0.006, 0.018, 4), [0.017 + s * 0.011, 0.129, 0.026], [-0.3, 0, -s * 0.5]), TEAL, 0.7], [at(new THREE.BoxGeometry(0.006, 0.0015, 0.002), [0.0205 + s * 0.0065, 0.114, 0.0475]), 0x141a3c]); return parts;
  },
  chime() { // five tubes of light under a horn disc, a wooden heart to strike them, a star to catch the draught
    const parts = [[flat(0.01, 0.0025, 9, 4).rotateX(PI / 2).translate(0, -0.008, 0), BRASS, 0.2], [lathe([[0, -0.052], [0.03, -0.054], [0.082, -0.066], [0.086, -0.074], [0.08, -0.079], [0, -0.079]], 16), HORN], [flat(0.084, 0.004, 16, 3).translate(0, -0.072, 0), BRASS, 0.25]];
    for (let i = 0; i < 3; i++) { const q = i * TAU / 3; parts.push([rod([0, -0.016, 0], [sin(q) * 0.05, -0.058, cos(q) * 0.05], 0.0016), CREAM]); } [0.13, 0.17, 0.21, 0.185, 0.15].forEach((l, i) => { const q = i / 5 * TAU + 0.3, x = sin(q) * 0.066, z = cos(q) * 0.066, c = [0xffb23f, 0x4fd8c0, 0x8f6cf0, 0x4a9cf0, 0xf0709c][i]; parts.push([rod([x, -0.079, z], [x, -0.106, z], 0.0016), CREAM], [cone(0.0115, 0.0115, l, 7).translate(x, -0.104 - l / 2, z), c, 0.5], [flat(0.012, 0.0028, 7, 3).translate(x, -0.112, z), BRASS, 0.2]); });
    parts.push([rod([0, -0.079, 0], [0, -0.355, 0], 0.0016), CREAM], [at(ball(0.026, 10, 6), [0, -0.2, 0], [0, 0, 0], [1, 0.55, 1]), 0x6b3a2a]); const s = star(0.034); parts.push([at(s, [0, -0.375, 0.003]), STAR, 0.7]); return parts;
  },
  jar() { // lights asleep among the leaves
    const R = 0.078, parts = [[tube([[-0.05, -0.115, 0], [-0.052, -0.06, 0], [0, -0.012, 0], [0.052, -0.06, 0], [0.05, -0.115, 0]], 0.0035, 10, 4), BRASS, 0.15], [lathe([[0.056, -0.142], [0.06, -0.128], [0.056, -0.108], [0.02, -0.1], [0, -0.1]], 14), 0x9a6a42, 0.02, KIND.horn], [flat(0.058, 0.0055, 16, 3).translate(0, -0.145, 0), BRASS, 0.2]];
    const glass = new THREE.LatheGeometry([[0.055, -0.147], [0.057, -0.16], [R, -0.19], [R, -0.35], [0.066, -0.372]].map(p => new THREE.Vector2(...p)), 12, PI / 2, PI); parts.push([glass, 0x244f5c, 0.5], [lathe([[R, -0.345], [0.07, -0.372], [0.03, -0.378], [0, -0.376]], 16), 0x9fd8e0, 0.25], [flat(R, 0.003, 16, 3).translate(0, -0.19, 0), 0xbdf3ff, 0.55], [flat(R, 0.003, 16, 3).translate(0, -0.35, 0), 0xbdf3ff, 0.45]); for (const s of [-1, 1]) parts.push([rod([s * R, -0.19, 0], [s * R, -0.35, 0], 0.0028), 0xbdf3ff, 0.55]);
    parts.push([rod([0.034, -0.2, 0.066], [0.034, -0.29, 0.066], 0.0026), 0xffffff, 0.8], [at(new THREE.SphereGeometry(0.068, 12, 4, 0, TAU, 0, PI / 2).scale(1, 0.38, 1), [0, -0.366, 0]), 0x4d7a35, 0.1, KIND.leaf]);
    for (let i = 0; i < 6; i++) { const q = i * 2.4, l = 0.06 + 0.02 * (i % 3), g = sheet(1, 4, (u, v) => V((u - 0.5) * 0.03 * sin(clamp(v, 0, 1) * PI), v * l, v * v * 0.022)); parts.push([at(g, [sin(q) * 0.03, -0.35, cos(q) * 0.026], [0, q, 0]), i % 2 ? 0x6fae48 : 0x3f8a4a, 0.18, KIND.leaf]); }
    [[-0.035, -0.22, 0.03], [0.03, -0.25, 0.04], [0.004, -0.205, 0.01], [-0.045, -0.29, 0.034], [0.046, -0.31, 0.03], [-0.008, -0.275, 0.052], [0.02, -0.325, 0.058]].forEach(([x, y, z], i) => parts.push([gem(i % 2 ? 0.0085 : 0.011).translate(x, y, z), i % 3 ? 0xffc02a : 0xffdc50, 1])); return parts;
  },
  lens() { // clipped to the top of the frame, bending down to look at whoever stands before it
    const W = 0.336, H = 0.256, parts = [[at(new THREE.PlaneGeometry(0.34, 0.26), [0, 0, 0.006]), 0x1d1a3a, 0.02, KIND.leather]]; for (const s of [-1, 1]) parts.push([at(new THREE.BoxGeometry(W + 0.008, 0.007, 0.01), [0, s * H / 2, 0.016]), STAR, 0.3], [at(new THREE.BoxGeometry(0.007, H, 0.01), [s * W / 2, 0, 0.016]), STAR, 0.3]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) parts.push([at(gem(0.012), [x * W / 2, y * H / 2, 0.02]), TEAL, 0.7]);
    const L = [0.0, 0.178, 0.05], tip = [0.32, 0, 0], put = (g) => at(g.rotateX(PI / 2), L, tip); parts.push([at(new THREE.BoxGeometry(0.05, 0.028, 0.036), [0, 0.158, 0.018]), BRASS, 0.12], [tube([[0, 0.17, 0.02], [0, 0.2, 0.012], [0, 0.198, 0.03]], 0.007, 6, 5), BRASS, 0.12]);
    parts.push([put(lathe([[0, -0.03], [0.03, -0.03], [0.034, -0.012], [0.03, -0.006], [0.036, 0.018], [0.046, 0.024], [0.046, 0.033], [0.038, 0.034], [0.036, 0.024]], 18)), BRASS, 0.12], [put(new THREE.SphereGeometry(0.05, 14, 3, 0, TAU, 0, 0.8).translate(0, -0.013, 0)), 0x2f7fb0, 0.55], [at(ball(0.006, 6, 4), [-0.014, 0.182, 0.088]), 0xffffff, 1], [put(flat(0.0325, 0.0035, 18, 4).translate(0, -0.009, 0)), PLUM, 0.05]); parts.push([at(ball(0.009, 7, 5), [0.036, 0.208, 0.036]), 0xe2705a, 0.6]); return parts;
  },
  comets() { // a comet laid in gems, its tail sweeping round the face
    const parts = dialFace(24); parts.push([at(star(0.036), [0.045, 0.04, 0.032], [0, 0, 0.3]), 0xfff2b0, 1], [at(gem(0.019), [0.045, 0.04, 0.034], [0, 0, 0], [1, 1, 0.6]), 0xffffff, 1.2]);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7 - abs(row - 1) * 2; i++) { const q = 0.55 - (i + 0.8) * 0.4, r = 0.062 + (row - 1) * 0.021 * (0.6 + i * 0.12), s = 0.0115 - i * 0.0011; parts.push([at(gem(s), [cos(q + 0.17) * r - 0.004, sin(q + 0.17) * r - 0.002, 0.026], [0, 0, q], [0.8, 1.5, 0.6]), [0x9a7dff, 0x7fe8ff, 0xffb3d1][row], 0.9]); }
    for (const [x, y] of [[-0.05, 0.07], [-0.082, 0.03], [-0.03, 0.02], [0.005, 0.088]]) parts.push([at(gem(0.0045), [x, y, 0.025]), CREAM, 0.9]); return parts;
  },
  icemoon() { // a small frozen world, set in the middle
    const parts = dialFace(24), g = ball(0.06, 14, 9); parts.push([at(g, [0, 0, 0.03], [0.3, 0, 0.35], [1, 1, 0.85]), (x, y, z) => { const n = sin(x * 90 + y * 40) * sin(y * 120 - x * 30 + z * 60); return new THREE.Color(0x6fb4e6).lerp(new THREE.Color(0xf4fdff), clamp(0.55 + n * 0.45 + y * 5, 0, 1)); }, 0.25]);
    parts.push([at(hoop(0.088, 0.0045, 24, 3).scale(1, 0.34, 1), [0, 0, 0.05], [0.25, 0, 0.35]), 0xd8f4ff, 0.7]); for (let i = 0; i < 6; i++) { const q = i / 6 * TAU + 0.52; parts.push([at(gem(0.0085), [sin(q) * 0.1, cos(q) * 0.1, 0.026], [0, 0, -q], [0.6, 1.6, 0.6]), 0xa8e6ff, 0.8]); } return parts;
  },
};
export const partsOf = (id) => MODELS[id]();

const EMPTY = {
  bed() { // three straps, undone: one end lies on the mattress, the other hangs over the edge
    const parts = []; [-0.5, 0.1, 0.62].forEach((x, i) => { for (const front of [1, 0]) { const l = front ? 0.36 + 0.05 * (i % 2) : 0.26 + 0.06 * (i % 2), turn = 0.3 * sin(i * 3 + front), f = (u, v) => { const p = over(x + (u - 0.5) * 0.07 + (front ? 0 : turn * v * l), front ? 0.62 + v * l : v * l, -0.012 + (front ? 0.014 * sin(min(1, v * 2.4) * PI) : 0.012 * abs(sin(v * 6 + i)))); if (front) p.x += turn * v * v * 0.1; return p; }, end = f(0.5, 1); parts.push([sheet(1, front ? 8 : 5, f), 0x6b3a2a], [at(new THREE.BoxGeometry(0.086, 0.04, 0.01), [end.x, end.y, end.z], [front ? 0 : PI / 2, 0, front ? turn * 0.3 : -turn]), BRASS, 0.12]); } }); return parts;
  },
  lamp() { // two bare contacts waiting in a brass collar
    const parts = [[lathe([[0.03, 0], [0.036, 0.012], [0.03, 0.02], [0.024, 0.008], [0, 0.008]], 12), BRASS, 0.12]]; for (const s of [-1, 1]) parts.push([tube([[s * 0.012, 0.006, 0], [s * 0.015, 0.03, 0], [s * 0.006, 0.048, 0]], 0.0028, 4, 4), 0xc9784a, 0.15, KIND.brass]); return parts;
  },
  shelf() { // dust, and a clean round where something stood
    const cx = 0.03, cz = 0.005, r = 0.052, W = 0.115, D = 0.078; return [[sheet(20, 2, (u, v) => { const q = -u * TAU, c = cos(q), s = sin(q), edge = min(W / (abs(c) || 1e-6), D / (abs(s) || 1e-6)) * (0.95 + 0.05 * sin(q * 9)); const k = clamp(v, 0, 1), ox = cx * (1 - k), oz = cz * (1 - k), R = r + (edge - r) * k; return V(ox + c * R, 0.0025, oz + s * R); }), (x, y, z) => new THREE.Color(0xb7a9b8).lerp(new THREE.Color(0x7d6c80), clamp(Math.hypot(x / W, z / D) * 0.9 - 0.2, 0, 1)), 0.05]];
  },
  hook: () => [[at(hoop(0.011, 0.0025, 10, 4), [0, -0.011, 0]), BRASS, 0.15]],
  frame() { // the dark board, with corners that would hold a picture
    const parts = [[at(new THREE.PlaneGeometry(0.34, 0.26), [0, 0, 0.006]), 0x1d1a3a, 0.02, KIND.leather]]; for (const x of [-1, 1]) for (const y of [-1, 1]) { const g = new THREE.BufferGeometry(), t = 0.034; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -x * t, 0, 0, 0, -y * t, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); parts.push([g.translate(x * 0.152, y * 0.112, 0.012), CREAM, 0.05]); } return parts;
  },
  dial() { // a big slot in the middle and a ring of little ones, all empty
    const parts = [[lathe([[0.128, 0], [0.148, 0.02], [0.118, 0.026]], 16).rotateX(PI / 2), BRASS, 0.12], [at(new THREE.CircleGeometry(0.124, 16), [0, 0, 0.02]), DARK, 0.03]];
    for (let i = 0; i < 6; i++) { const q = (i - 1) / 5 * TAU, x = i ? sin(q) * 0.08 : 0, y = i ? cos(q) * 0.08 : 0, r = i ? 0.0165 : 0.034, n = i ? 7 : 14; parts.push([at(new THREE.RingGeometry(r, r * 1.25, n, 1), [x, y, 0.0225]), BRASS, 0.2], [at(new THREE.CircleGeometry(r, n), [x, y, 0.022]), 0x07051a]); } return parts;
  },
};
export const emptyOf = (slot) => EMPTY[slot]();

const base = (c = HORN) => [lathe([[0.034, 0], [0.036, 0.008], [0.02, 0.014], [0, 0.014]], 10), c];
const KEEP = {
  maker() { const s = new THREE.Shape(), n = 7; for (let i = 0; i < n; i++) for (const [d, r] of [[0.02, 0.021], [0.14, 0.029], [0.36, 0.029], [0.48, 0.021]]) { const q = (i + d) / n * TAU; s[i || d > 0.1 ? 'lineTo' : 'moveTo'](cos(q) * r, sin(q) * r); } return [base(), [new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }).translate(0, 0.044, -0.005), BRASS, 0.15], [at(ball(0.009, 6, 4), [0, 0.044, 0.006], [0, 0, 0], [1, 1, 0.6]), 0x59e8d0, 1]]; }, // a cog of the Maker, its light still on
  air() { return [base(BRASS), ...[[-0.018, 0.043, 0.016], [0.004, 0.052, 0.021], [0.023, 0.042, 0.014]].map(([x, y, r]) => [ball(r, 7, 5).translate(x, y, 0), 0xe9f4ff, 0.35]), [rod([0, 0.012, 0], [0, 0.036, 0], 0.003), BRASS, 0.12]]; }, // a little cloud
  loom() { return [[cone(0.026, 0.028, 0.009, 10).translate(0, 0.0045, 0), HORN], [cone(0.026, 0.026, 0.009, 10).translate(0, 0.068, 0), HORN], [lathe([[0.008, 0.009], [0.021, 0.016], [0.023, 0.036], [0.021, 0.056], [0.008, 0.063]], 10), 0x8f55f0, 0.5], [at(gem(0.007), [0, 0.079, 0]), BRASS, 0.2], ...[0.024, 0.038, 0.051].map(y => [rod([-0.022, y, 0.009], [0.022, y + 0.004, 0.009], 0.0016), 0xf0dcff, 1])]; }, // a spool of the light he petted into its marks
  corners() { return [base(BRASS), [rod([0, 0.012, 0], [0, 0.034, 0], 0.004, 5), BRASS, 0.12], ...[1, -1].map(k => [star(0.03).translate(0, 0.057, 0.001).rotateY(k > 0 ? 0 : PI), 0xffc83a, 0.7]), [at(gem(0.012), [0, 0.057, 0], [0, 0, 0], [1, 1, 1.3]), 0xffe9a0, 0.9]]; }, // a star that lights a corner
};
export const keepsake = (job) => KEEP[job]?.() || [];

const shop = {}; export function shopOf(it) {
  if (shop[it.id]) return shop[it.id]; const g = craft(partsOf(it.id)); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(V()), s = b.getSize(V());
  g.translate(-c.x, -c.y, -c.z); const k = 2 / max(s.x, s.y, s.z); g.scale(k, k, k); return (shop[it.id] = g);
}
