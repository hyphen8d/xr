// Xeno: the seven things for his bunk, as small made models (craft.js), in metres, standing at their place in the bunk (bunkplaces.js).
//   partsOf(id)     craft() parts of one of the GOODS (own.js);  partsOf('tidelamp', lit, still), seaOf(lit): its water by itself
//   piecesOf(id)    the moving pieces of the ones in MOVING, each round its own bone (bunkmoves.js)
//   emptyOf(slot)   craft() parts for a place with nothing in it, [] when bare furniture says it all
//   keepsake(job)   craft() parts of the little reminder of a finished Mission, about 8 cm, standing on y = 0
//   shopOf(it)      one geometry round its own middle, 1 = its longest half, for the Maker's picture of light
//   FLOWERS         [x, y, z] of the blossoms on top of the Moss Blanket, where its flowers open
// The material can't be seen through, so glass is only its far half and its rims: every one of these is seen from the front.
import * as THREE from 'three';
import { at, craft, lathe } from './craft.js';
import { KIND } from './finish.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, abs, min, max, floor, PI } = Math, TAU = PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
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
const TIP = [1, 0.59, 0.45, 0.59], cloth = (P, N, tris) => { const g = new THREE.BufferGeometry(), I = tris.flat(), use = [...new Set(I)], to = new Map(use.map((v, i) => [v, i])); g.setAttribute('position', new THREE.Float32BufferAttribute(use.flatMap(i => P[i].toArray()), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(use.flatMap(i => N[i].toArray()), 3)); g.setIndex(I.map(i => to.get(i))); return g; }; // some triangles of a cloth, as a part of their own
const SEAM = 0xc8902f, stars = (body, gold, seam) => [[gold, STAR, 0.22, KIND.cloth], [seam, SEAM, 0.1, KIND.cloth], ...body]; // a star is a piece of the cloth itself, with a darker seam round it, so it can't float or stick out
function pillow(color, trim, star = 0) { // it lies on the mattress: its edge goes down to it, a little way in, and is darker where the two meet;  star: how big the one in its middle is
  const n = 40, c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.35), P = [V(PIL.x, pillowTop(PIL.x, PIL.z), PIL.z)], T = [], rings = 11, S = star || 0.075;
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { const q = i / n * TAU, C = cos(q), Z = sin(q), edge = Math.pow(Math.pow(abs(C) / PIL.w, 4) + Math.pow(abs(Z) / PIL.l, 4), -0.25), j = i / 2 % 4, t = TIP[floor(j)] + (TIP[(floor(j) + 1) % 4] - TIP[floor(j)]) * (j % 1), out = S * (star ? t : 0.6), r = k < 3 ? out * [0.45, 0.8, 1][k] : k < 10 ? out + (edge - out) * sin((k - 2) / 7 * PI / 2) : edge * 0.95, x = PIL.x + C * r, z = PIL.z + Z * r; P.push(V(x, k < 10 ? pillowTop(x, z) : bedAt(x, z) - 0.008, z)); }
  for (let i = 0; i < n; i++) { const b = (i + 1) % n; T.push([0, 1 + b, 1 + i]); for (let k = 0; k < rings - 1; k++) { const o = 1 + k * n; T.push([o + i, o + b, o + n + i], [o + b, o + n + b, o + n + i]); } }
  const N = P.map(() => V()), e = V(), f = V(); for (const [i, j, k] of T) { e.subVectors(P[j], P[i]).cross(f.subVectors(P[k], P[i])); N[i].add(e); N[j].add(e); N[k].add(e); } N.forEach(v => v.normalize());
  const ring = (t) => (max(...t) <= n ? 0 : max(...t) <= n * 2 ? 1 : max(...t) <= n * 3 ? 2 : 3), pick = (f) => cloth(P, N, T.filter(t => f(ring(t)))), shade = (x, y, z) => dark.clone().lerp(c, smooth(y - bedAt(x, z), -0.004, 0.04));
  return [...(star ? stars([[pick(k => k > 2), shade, 0, KIND.cloth]], pick(k => k < 2), pick(k => k === 2)) : [[pick(() => true), shade, 0, KIND.cloth]]), ...trim];
}
function starPatch(f, u0, u1, v0, v1, w, h, r, turn) { // one patch of a quilt with a star let into it;  w, h: how big it is in metres
  const P = [], N = [], T = [], e = 0.004, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, put = (u, v) => { P.push(f(u, v)); N.push(f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize()); return new THREE.Vector2(u, v); };
  const box = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]].map(([i, j]) => put(u0 + (u1 - u0) * i / 2, v0 + (v1 - v0) * j / 2)), ring = (k) => Array.from({ length: 20 }, (_, i) => { const q = i / 20 * TAU + turn, R = r * k * TIP[i % 4]; return put(um + cos(q) * R / w * (u1 - u0), vm + sin(q) * R / h * (v1 - v0)); });
  const outer = ring(1); ring(0.8); ring(0.4); put(um, vm); T.push(...THREE.ShapeUtils.triangulateShape(box, [[...outer].reverse()]).map(t => t.map(i => (i < 8 ? i : 35 - i)))); const n = T.length, m = n + 40; // the hole runs the other way round
  for (const o of [8, 28]) for (let i = 0; i < 20; i++) { const b = (i + 1) % 20; T.push([o + i, o + b, o + 20 + i], [o + b, o + 20 + b, o + 20 + i]); } for (let i = 0; i < 20; i++) T.push([48 + i, 48 + (i + 1) % 20, 68]);
  return [T.slice(0, n), T.slice(m), T.slice(n, m)].map(t => cloth(P, N, t)); // the cloth, the star, its seam
}

const FOOT = 0.87, HEAD = -0.42, mossY = (x, s) => 0.022 + 0.018 * sin(x * 19 + s * 7) * sin(s * 16 + 1) + 0.012 * sin(x * 37 + 2) * sin(s * 29), mossAt = (x, s) => over(x, s, max(0.006, mossY(x, s) * smooth(min(x - HEAD, FOOT - x), -0.01, 0.07)) - 0.026 * (1 - smooth(min(x - HEAD, FOOT - x), 0, 0.03))); // its ends lie down on the mattress
const BUDS = [[-0.33, 0.13], [-0.35, 0.36], [-0.31, 0.66], [-0.14, 0.09], [0.12, 0.07], [0.35, 0.12], [0.42, 0.36], [0.37, 0.6], [0.58, 0.2], [0.61, 0.5], [0.74, 0.34], [0.75, 0.67]], HANG = [[-0.24, 0.96], [0.04, 0.93], [0.3, 1], [0.6, 0.94]], PETALS = [0xffb0cf, 0xffe08a, 0xc9b2ff]; // round the edges, where nobody lies
export const FLOWERS = BUDS.map(([x, s]) => mossAt(x, s).toArray());
function blossom(f, r, turn, color) { // five round petals lying flat;  f(a, b, lift): the ground a and b metres from its middle
  const n = 25, P = [], I = [], c = new THREE.Color(color), gold = new THREE.Color(0xffc23d), mid = f(0, 0, 0.009); P.push(...mid.toArray()); for (const k of [0.55, 1]) for (let i = 0; i < n; i++) { const q = i / n * TAU, R = r * k * (0.62 + 0.38 * Math.pow(abs(sin(q * 2.5)), 0.6)); P.push(...f(cos(q + turn) * R, sin(q + turn) * R, k < 1 ? 0.01 : 0.006).toArray()); }
  for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; I.push(0, b, a, a, b, b + n, a, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return [g, (x, y, z) => gold.clone().lerp(c, smooth(mid.distanceTo(V(x, y, z)), r * 0.1, r * 0.45)), 0.25];
}
const lying = (x, s, h) => { const p = mossAt(x, s); p.y = max(p.y, s < 0.8 ? bedAt(x, p.z) + 0.004 : -9); return s < 0.84 ? p.add(V(0, h, 0)) : p.add(V(0, 0, h)); }; // on the moss, or on the mattress just past its ends
const leaf = (x, s, dx, ds, l) => { const W = [0.45, 0.88, 1, 0.8, 0.12], T = [0, 0.3, 0.6, 0.86, 1], g = sheet(2, 4, (u, v) => { const k = Math.round(clamp(v, 0, 1) * 4), w = (u - 0.5) * l * 0.8 * W[k], t = T[k] * l; return lying(x + dx * t + ds * w, s + ds * t - dx * w, 0.005 + 0.006 * sin(T[k] * PI) - 0.004 * abs(u * 2 - 1)); }), n = g.attributes.normal, y = s < 0.84 ? 0.95 : 0.3; for (let i = 0; i < n.count; i++) n.setXYZ(i, -dx * 0.25, -y, -Math.sqrt(1 - y * y)); return g; }; // small and round-ended, lit like the moss it grows from (sheets face down, and are seen from behind)

const SEA = { y: 0.15, r: 0.092 }, seaBlue = (lit, y) => (lit ? new THREE.Color(0x0d4fae).lerp(new THREE.Color(0x35c8ea), clamp((y + 0.06) * 12, 0, 1)) : new THREE.Color(0x0a1226).lerp(new THREE.Color(0x1b2c4a), clamp((y + 0.06) * 12, 0, 1)));
export const SEA_AT = SEA.y; // the middle of the Tide Lamp's ball above its foot
export function seaOf(lit = true) { // the water in it, round the middle of the ball
  const R = SEA.r, top = (x) => (lit ? 0.012 + 0.02 * sin(x * 42 - 0.6) : 0.004), sea = lathe([[0, -0.9], [0.44, -0.89], [0.75, -0.66], [0.94, -0.33], [0.99, 0]].map(([r, y]) => [r * R * 0.96, y * R * 0.96]), 16), p = sea.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > -0.001) p.setY(i, top(p.getX(i))); sea.computeVertexNormals();
  const water = sheet(8, 4, (u, v) => { const x = (u * 2 - 1) * R * 0.94, d = Math.sqrt(max(0, R * R * 0.88 - x * x)); return V(x, top(x), d * (1 - v * 2)); }), up = water.attributes.normal; for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0); // the sheet pinches shut at both ends
  const parts = [[sea, (x, y) => seaBlue(lit, y), lit ? 0.6 : 0], [water, lit ? 0x7fe9ff : 0x2a3f5e, lit ? 0.65 : 0]]; if (lit) parts.push([at(tube([[-0.032, 0, 0], [-0.012, 0.03, 0], [0.016, 0.044, 0], [0.034, 0.03, 0], [0.026, 0.016, 0], [0.014, 0.022, 0]], 0.0095, 9, 4), [0.006, 0.012, 0.038]), 0xe8fbff, 0.8]); return parts; // and the foam
}

// ---- the two with moving pieces (bunkmoves.js): each piece is modelled round the point it hangs from or turns about
export const PIPES = [0.13, 0.17, 0.21, 0.185, 0.15].map((l, i) => { const q = i / 5 * TAU + 0.3; return { l, x: sin(q) * 0.066, z: cos(q) * 0.066, c: [0xffb23f, 0x4fd8c0, 0x8f6cf0, 0x4a9cf0, 0xf0709c][i] }; });
const PIECES = {
  musicbox() { // a lid with a night sky in it, a small young Xeno that dances on the stage, a drum of pins and a crank
    const lid = [[at(new THREE.BoxGeometry(0.17, 0.115, 0.012), [0, 0.0575, -0.006]), PLUM, 0.03, KIND.lacquer], [at(new THREE.BoxGeometry(0.148, 0.093, 0.004), [0, 0.0575, 0.001]), NAVY, 0.12], [at(star(0.024), [0.036, 0.078, 0.0045], [0, 0, 0.2]), STAR, 0.8], [at(star(0.013), [-0.034, 0.088, 0.0045]), STAR, 0.8], [at(star(0.011), [-0.054, 0.05, 0.0045], [0, 0, 0.5]), STAR, 0.8], [at(star(0.03), [0, 0.0575, -0.0128], [0, PI, 0]), BRASS, 0.2], [at(hoop(0.04, 0.0016, 20, 3), [0, 0.0575, -0.0125]), BRASS, 0.2]];
    const body = [[at(new THREE.BoxGeometry(0.17, 0.066, 0.115), [0, 0.045, 0.012]), PLUM, 0.03, KIND.lacquer], [at(new THREE.BoxGeometry(0.182, 0.01, 0.127), [0, 0.08, 0.012]), BRASS, 0.12], [at(new THREE.BoxGeometry(0.182, 0.01, 0.127), [0, 0.014, 0.012]), BRASS, 0.12]]; for (const x of [-0.074, 0.074]) for (const z of [-0.035, 0.059]) body.push([at(ball(0.012, 6, 4), [x, 0.008, z]), HORN]);
    const drum = [[cone(0.015, 0.015, 0.1, 10).rotateZ(PI / 2), BRASS, 0.2]]; for (let i = 0; i < 18; i++) drum.push([at(gem(0.0035), [-0.044 + (i * 7 % 18) * 0.0052, sin(i * 2.4) * 0.0155, cos(i * 2.4) * 0.0155]), GOLD, 0.9]);
    const crank = [[rod([-0.017, 0, 0], [0.002, 0, 0], 0.005, 5), BRASS, 0.12], [rod([0, 0, 0], [0, 0.036, 0], 0.004, 4), BRASS, 0.12], [at(ball(0.009, 7, 5), [0.006, 0.04, 0]), 0xe2705a, 0.2]];
    const stage = [[at(cone(0.042, 0.046, 0.01, 16), [0, 0, 0]), HORN], ...[0, 1, 2, 3, 4, 5].map(i => [at(gem(0.004), [sin(i / 6 * TAU) * 0.036, 0.006, cos(i / 6 * TAU) * 0.036]), GOLD, 0.9])], SKIN = 0x43a5ab, tone = (x, y, z) => new THREE.Color(SKIN).lerp(new THREE.Color(0xd8fff0), smooth(z, 0.008, 0.017) * (1 - smooth(y, 0.03, 0.036)));
    const dancer = [[at(ball(0.018, 10, 8), [0, 0.022, 0], [0, 0, 0], [1, 1.12, 0.95]), tone, 0.25], [at(ball(0.0195, 11, 8), [0, 0.056, 0.002], [0, 0, 0], [1.08, 0.9, 1]), SKIN, 0.25], [at(ball(0.0095, 8, 6), [0, 0.0515, 0.0185], [0, 0, 0], [1.25, 0.8, 0.9]), 0x7fd6cf, 0.25], [at(hoop(0.02, 0.0055, 9, 5, 2.3), [0.002, 0.012, -0.016], [PI / 2, 0, 2.2]), SKIN, 0.25]];
    for (const s of [-1, 1]) dancer.push([at(cone(0.001, 0.0095, 0.032, 5), [s * 0.022, 0.074, -0.002], [-0.2, 0, -s * 0.65], [1, 1, 0.45]), TEAL, 0.7], [at(ball(0.0042, 7, 5), [s * 0.0095, 0.0605, 0.0195]), 0x10142e, 0], [at(ball(0.0015, 4, 3), [s * 0.0083, 0.0622, 0.0234]), 0xffffff, 0.9], [at(cone(0.0045, 0.006, 0.024, 6), [s * 0.022, 0.036, 0.005], [0.5, 0, -s * 1.05]), SKIN, 0.25], [at(ball(0.0085, 7, 5), [s * 0.0105, 0.006, 0.005], [0, 0, 0], [1, 0.75, 1.3]), SKIN, 0.25]);
    return [{ name: 'body', at: [0, 0, 0], parts: body }, { name: 'lid', at: [0, 0.086, -0.046], turn: [-0.24, 0, 0], parts: lid }, { name: 'drum', at: [0, 0.046, 0.071], parts: drum }, { name: 'crank', at: [0.102, 0.046, 0.012], parts: crank }, { name: 'stage', at: [0, 0.09, 0.012], parts: stage }, { name: 'dancer', at: [0, 0.095, 0.012], turn: [0, 0.4, 0], parts: dancer }];
  },
  chime() { // five tubes of light under a horn disc, a wooden heart to strike them, a star to catch the draught
    const body = [[flat(0.01, 0.0025, 9, 4).rotateX(PI / 2).translate(0, -0.008, 0), BRASS, 0.2], [lathe([[0, -0.052], [0.03, -0.054], [0.082, -0.066], [0.086, -0.074], [0.08, -0.079], [0, -0.079]], 16), HORN], [flat(0.084, 0.004, 16, 3).translate(0, -0.072, 0), BRASS, 0.25]]; for (let i = 0; i < 3; i++) { const q = i * TAU / 3; body.push([rod([0, -0.016, 0], [sin(q) * 0.05, -0.058, cos(q) * 0.05], 0.0016), CREAM]); }
    return [{ name: 'body', at: [0, 0, 0], parts: body }, ...PIPES.map(({ l, x, z, c }, i) => ({ name: `pipe${i}`, at: [x, -0.079, z], parts: [[rod([0, 0, 0], [0, -0.027, 0], 0.0016), CREAM], [cone(0.0115, 0.0115, l, 7).translate(0, -0.025 - l / 2, 0), c, 0.5], [flat(0.012, 0.0028, 7, 3).translate(0, -0.033, 0), BRASS, 0.2]] })),
      { name: 'heart', at: [0, -0.079, 0], parts: [[rod([0, 0, 0], [0, -0.276, 0], 0.0016), CREAM], [at(ball(0.026, 10, 6), [0, -0.121, 0], [0, 0, 0], [1, 0.55, 1]), 0x6b3a2a], [at(star(0.034), [0, -0.296, 0.003]), STAR, 0.7]] }];
  },
};
export const piecesOf = (id) => PIECES[id](), MOVING = Object.keys(PIECES); // [{ name, at, turn, parts }]
const whole = (id) => piecesOf(id).flatMap(({ at: p, turn, parts }) => parts.map(([g, ...c]) => { const y0 = typeof c[0] === 'function' ? c[0] : null; if (y0) { const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn || [0, 0, 0]))), V(1, 1, 1)).invert(), q = V(); c[0] = (x, y, z) => { q.set(x, y, z).applyMatrix4(m); return y0(q.x, q.y, q.z); }; } return [at(g, p, turn), ...c]; })); // the same thing, standing still

const MODELS = {
  quilt() { // patches of night and plum, puffed between the seams, gold stars let in; its corners sink with the mattress
    const NX = 9, NS = 7, LEN = 1.12, X = (u) => HEAD + FOLD + u * (FOOT - HEAD - FOLD), f = (u, v) => { const px = u * NX % 1, py = v * NS % 1, puff = Math.pow(max(0, sin(clamp(px, 0, 1) * PI) * sin(clamp(py, 0, 1) * PI)), 0.5); const x = X(u), c = v * LEN, p = over(x, c, 0.008 + 0.024 * puff * smooth(u, 0.03, 0.14) - 0.028 * smooth(u, 0.96, 1)); p.y += bedAt(x, p.z) * (1 - smooth(c, 0.6, 0.76)); return p; }, parts = [], tones = [NAVY, PLUM, 0x3a4c96, ROSE];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NS; j++) { const e = 0.0015, q = [(i + e) / NX, (i + 1 - e) / NX, (j + e) / NS, (j + 1 - e) / NS], tone = tones[(i + j) % 2 + (i % 4 > 1 && j % 2 ? 2 : 0)], w = (g) => [g, tone, 0.04, KIND.cloth]; if (i && j !== 5 && (i * 2 + j) % 5 === 1) { const [g, gold, seam] = starPatch(f, ...q, (FOOT - HEAD - FOLD) / NX, LEN / NS, 0.054, i * 2.1 + j); parts.push(...stars([w(g)], gold, seam)); } else parts.push(w(sheet(2, 2, f, ...q))); } // none on the bend over the edge
    const HEM = [[0, -0.022], [-0.004, 0.012], [0.02, 0.036], [0.05, 0.043], [0.085, 0.044], [0.118, 0.042], [0.138, 0.036], [0.146, 0.022], [0.146, 0.002]], hem = (u) => { const q = clamp(u, 0, 1) * 8, i = min(7, Math.floor(q)), k = q - i; return [0, 1].map(c => HEM[i][c] + (HEM[i + 1][c] - HEM[i][c]) * k); };
    parts.push([sheet(8, 12, (u, v) => { const [x, l] = hem(u); return over(HEAD + FOLD - 0.01 + x, v * (LEN + 0.004), l); }), CREAM, 0, KIND.cloth]); // the end by the pillow, turned back: a soft roll, down to the cloth on both sides
    return [...parts, ...pillow(CREAM, [], 0.075)];
  },
  moss() { // a throw of living moss: fuzzy, edged with small round leaves, with blossoms lying flat in it
    const LEN = 1.0, low = new THREE.Color(0x35692f), high = new THREE.Color(0x93b94a), tone = (x, y, z) => low.clone().lerp(high, clamp(0.45 + 0.3 * sin(x * 11 + z * 5) * sin(z * 9 - x * 4 + y * 6) + 0.22 * sin(x * 27 + 1) * sin((z + y) * 23), 0, 1)), hem = (x) => LEN + 0.02 * sin(x * 13) + 0.012 * sin(x * 31), LEAVES = [0x5f8f3c, 0x76a344, 0x4f8038, 0x86b04a];
    const parts = [[sheet(30, 20, (u, v) => { const x = HEAD + u * (FOOT - HEAD); return mossAt(x, v * hem(x)); }), tone, 0.1, KIND.moss]], put = (n, ...a) => parts.push([leaf(...a), LEAVES[(n * 7 + (n >> 2)) % 4], 0.1, KIND.moss]);
    for (let i = 0; i < 44; i++) { const x = HEAD + 0.015 + i / 43 * (FOOT - HEAD - 0.03), back = i % 2; put(i, x, hem(x) - (back ? 0.05 : 0.036), 0.25 * sin(i * 2.3), 1, 0.05 + 0.008 * sin(i * 5)); }
    for (const [x, d] of [[HEAD, -1], [FOOT, 1]]) for (let i = 0; i < 24; i++) put(i + 3, x - d * (i % 2 ? 0.03 : 0.012), 0.03 + i / 23 * (LEN - 0.05), d, 0.3 * sin(i * 2.7), 0.05 + 0.008 * sin(i * 4));
    [...BUDS, ...HANG].forEach(([x, s], i) => parts.push(blossom((a, b, h) => lying(x + a, s + b, h), 0.026 + 0.007 * sin(i * 3), i * 1.9, PETALS[i % 3])));
    const soft = pillow(0x6f9a48, [[-0.09, 0.13, 0.034, 0], [-0.045, 0.19, 0.024, 2], [-0.1, 0.215, 0.02, 1]].map(([x, z, r, c]) => blossom((a, b, h) => V(PIL.x + x + a, pillowTop(PIL.x + x + a, PIL.z + z + b) + h * 0.7, PIL.z + z + b), r, z * 30, PETALS[c]))); soft[0][3] = KIND.moss; return [...parts, ...soft];
  },
  tidelamp(lit = true, still = true) { // a small sea in a glass ball. Off: dark, flat water. On: one wave always about to break. still: false leaves the sea out, for one that moves (seaOf)
    const Y = SEA.y, R = SEA.r, k = lit ? 1 : 0.05, glass = lit ? 0xa8e6ff : 0x5b6f86;
    const parts = [[lathe([[0, 0], [0.066, 0], [0.074, 0.012], [0.045, 0.026], [0.036, 0.046], [0.052, 0.07], [0.046, 0.072], [0, 0.05]], 14), BRASS, 0.12], [at(half(R, 10, 7), [0, Y, 0]), lit ? 0x1f5fb8 : 0x141b33, 0.45 * k], ...(still ? seaOf(lit).map(([g, ...c]) => [at(g, [0, Y, 0]), typeof c[0] === 'function' ? (x, y) => seaBlue(lit, y - Y) : c[0], c[1]]) : [])];
    parts.push([at(hoop(R, 0.0035, 24, 3), [0, Y, 0.004]), glass, 0.7 * k], [at(hoop(R * 0.78, 0.003, 7, 3, 0.9), [0, Y, 0.052], [0, 0, 2]), lit ? 0xffffff : 0x8fa3ba, 0.9 * k]); // the rim of the glass, a glint
    parts.push([lathe([[0.03, 0.234], [0.034, 0.244], [0.02, 0.254], [0, 0.257]], 12), BRASS, 0.15], [at(new THREE.SphereGeometry(0.019, 8, 4, 0, PI).scale(1.15, 1, 0.45), [0.001, 0.068, 0.058], [-0.35, 0, 0]), 0xffc9b0, 0.4]); for (let i = -2; i < 3; i++) parts.push([rod([0, 0.052, 0.068], [i * 0.0095, 0.083 - abs(i) * 0.003, 0.062], 0.0016), 0xfff0e0, 0.4]); return parts;
  },

  jar() { // lights asleep among the leaves
    const R = 0.078, parts = [[tube([[-0.05, -0.115, 0], [-0.052, -0.06, 0], [0, -0.012, 0], [0.052, -0.06, 0], [0.05, -0.115, 0]], 0.0035, 10, 4), BRASS, 0.15], [lathe([[0.056, -0.142], [0.06, -0.128], [0.056, -0.108], [0.02, -0.1], [0, -0.1]], 14), 0x9a6a42, 0.02, KIND.horn], [flat(0.058, 0.0055, 16, 3).translate(0, -0.145, 0), BRASS, 0.2]];
    const glass = new THREE.LatheGeometry([[0.055, -0.147], [0.057, -0.16], [R, -0.19], [R, -0.35], [0.066, -0.372]].map(p => new THREE.Vector2(...p)), 12, PI / 2, PI); parts.push([glass, 0x244f5c, 0.5], [lathe([[R, -0.345], [0.07, -0.372], [0.03, -0.378], [0, -0.376]], 16), 0x9fd8e0, 0.25], [flat(R, 0.003, 16, 3).translate(0, -0.19, 0), 0xbdf3ff, 0.55], [flat(R, 0.003, 16, 3).translate(0, -0.35, 0), 0xbdf3ff, 0.45]); for (const s of [-1, 1]) parts.push([rod([s * R, -0.19, 0], [s * R, -0.35, 0], 0.0028), 0xbdf3ff, 0.55]);
    parts.push([rod([0.034, -0.2, 0.066], [0.034, -0.29, 0.066], 0.0026), 0xffffff, 0.8], [at(new THREE.SphereGeometry(0.068, 12, 4, 0, TAU, 0, PI / 2).scale(1, 0.38, 1), [0, -0.366, 0]), 0x4d7a35, 0.1, KIND.leaf]);
    for (let i = 0; i < 6; i++) { const q = i * 2.4, l = 0.06 + 0.02 * (i % 3), g = sheet(1, 4, (u, v) => V((u - 0.5) * 0.03 * sin(clamp(v, 0, 1) * PI), v * l, v * v * 0.022)); parts.push([at(g, [sin(q) * 0.03, -0.35, cos(q) * 0.026], [0, q, 0]), i % 2 ? 0x6fae48 : 0x3f8a4a, 0.18, KIND.leaf]); }
    [[-0.035, -0.22, 0.03], [0.03, -0.25, 0.04], [0.004, -0.205, 0.01], [-0.045, -0.29, 0.034], [0.046, -0.31, 0.03], [-0.008, -0.275, 0.052], [0.02, -0.325, 0.058]].forEach(([x, y, z], i) => parts.push([gem(i % 2 ? 0.0085 : 0.011).translate(x, y, z), i % 3 ? 0xffc02a : 0xffdc50, 1])); return parts;
  },
  lens() { // clipped to the top of the frame, bending down to look at whoever stands before it
    const W = 0.656, H = 0.496, UP = H / 2 - 0.128, parts = [[at(new THREE.PlaneGeometry(0.66, 0.5), [0, 0, 0.006]), 0x1d1a3a, 0.02, KIND.leather]]; for (const s of [-1, 1]) parts.push([at(new THREE.BoxGeometry(W + 0.008, 0.007, 0.01), [0, s * H / 2, 0.016]), STAR, 0.3], [at(new THREE.BoxGeometry(0.007, H, 0.01), [s * W / 2, 0, 0.016]), STAR, 0.3]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) parts.push([at(gem(0.012), [x * W / 2, y * H / 2, 0.02]), TEAL, 0.7]);
    const L = [0.0, 0.178 + UP, 0.05], tip = [0.32, 0, 0], put = (g) => at(g.rotateX(PI / 2), L, tip); parts.push([at(new THREE.BoxGeometry(0.05, 0.028, 0.036), [0, 0.158 + UP, 0.018]), BRASS, 0.12], [tube([[0, 0.17 + UP, 0.02], [0, 0.2 + UP, 0.012], [0, 0.198 + UP, 0.03]], 0.007, 6, 5), BRASS, 0.12]);
    parts.push([put(lathe([[0, -0.03], [0.03, -0.03], [0.034, -0.012], [0.03, -0.006], [0.036, 0.018], [0.046, 0.024], [0.046, 0.033], [0.038, 0.034], [0.036, 0.024]], 18)), BRASS, 0.12], [put(new THREE.SphereGeometry(0.05, 14, 3, 0, TAU, 0, 0.8).translate(0, -0.013, 0)), 0x2f7fb0, 0.55], [at(ball(0.006, 6, 4), [-0.014, 0.182 + UP, 0.088]), 0xffffff, 1], [put(flat(0.0325, 0.0035, 18, 4).translate(0, -0.009, 0)), PLUM, 0.05]); parts.push([at(ball(0.009, 7, 5), [0.036, 0.208 + UP, 0.036]), 0xe2705a, 0.6]); return parts;
  },
};
export const partsOf = (id, ...how) => (PIECES[id] ? whole(id) : MODELS[id](...how));

const EMPTY = {
  bed() { // three straps, undone: one end lies on the mattress, the other hangs over the edge
    const parts = []; [-0.5, 0.1, 0.62].forEach((x, i) => { for (const front of [1, 0]) { const l = front ? 0.36 + 0.05 * (i % 2) : 0.26 + 0.06 * (i % 2), turn = 0.3 * sin(i * 3 + front), f = (u, v) => { const p = over(x + (u - 0.5) * 0.07 + (front ? 0 : turn * v * l), front ? 0.62 + v * l : v * l, -0.012 + (front ? 0.014 * sin(min(1, v * 2.4) * PI) : 0.007 * abs(sin(v * 6 + i)))); if (!front) p.y += bedAt(p.x, p.z) - 0.025 * (1 - smooth(v, 0, 0.2)); /* it follows the mattress, and comes up from behind it */ if (front) p.x += turn * v * v * 0.1; return p; }, end = f(0.5, 1); parts.push([sheet(1, front ? 8 : 5, f), 0x6b3a2a], [at(new THREE.BoxGeometry(0.086, 0.04, 0.01), [end.x, end.y, end.z], [front ? 0 : PI / 2, 0, front ? turn * 0.3 : -turn]), BRASS, 0.12]); } }); return parts;
  },
  lamp() { // two bare contacts waiting in a brass collar
    const parts = [[lathe([[0.03, 0], [0.036, 0.012], [0.03, 0.02], [0.024, 0.008], [0, 0.008]], 12), BRASS, 0.12]]; for (const s of [-1, 1]) parts.push([tube([[s * 0.012, 0.006, 0], [s * 0.015, 0.03, 0], [s * 0.006, 0.048, 0]], 0.0028, 4, 4), 0xc9784a, 0.15, KIND.brass]); return parts;
  },
  shelf() { // dust, and a clean round where something stood
    const cx = 0.03, cz = 0.005, r = 0.052, W = 0.115, D = 0.078; return [[sheet(20, 2, (u, v) => { const q = -u * TAU, c = cos(q), s = sin(q), edge = min(W / (abs(c) || 1e-6), D / (abs(s) || 1e-6)) * (0.95 + 0.05 * sin(q * 9)); const k = clamp(v, 0, 1), ox = cx * (1 - k), oz = cz * (1 - k), R = r + (edge - r) * k; return V(ox + c * R, 0.0025, oz + s * R); }), (x, y, z) => new THREE.Color(0xb7a9b8).lerp(new THREE.Color(0x7d6c80), clamp(Math.hypot(x / W, z / D) * 0.9 - 0.2, 0, 1)), 0.05]];
  },
  hook: () => [[at(hoop(0.011, 0.0025, 10, 4), [0, -0.011, 0]), BRASS, 0.15]],
  frame() { // the dark board, with corners that would hold a picture
    const parts = [[at(new THREE.PlaneGeometry(0.66, 0.5), [0, 0, 0.006]), 0x1d1a3a, 0.02, KIND.leather]]; for (const x of [-1, 1]) for (const y of [-1, 1]) { const g = new THREE.BufferGeometry(), t = 0.06; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -x * t, 0, 0, 0, -y * t, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); parts.push([g.translate(x * 0.312, y * 0.232, 0.012), CREAM, 0.05]); } return parts;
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
