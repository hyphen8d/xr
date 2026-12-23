// Chess With Old Tock: the clockmaker's gloves you wear in the headset. Purple leather with gold stitches, brass studs on
// the knuckles, a little gear on the back and a buckled cuff. How they look is all here; hands.js makes them move.
//   GLOVES[side] -> { geometry, unbind }     side: 0 = left, 1 = right. One mesh, about 4k triangles, one draw call
//   gloveMaterial() -> its material;  .dress() paints the leather, the first time you go into the headset
//   pose(squeeze, out)                       bones for a hand with a controller in it: 0 = ready, 1 = thumb and finger together
// The hand shape is the headset's own (lib/hand.js), so its bones sit where your real joints are.
import * as THREE from 'three';
import { HAND } from './lib/hand.js';
import { fin, finishMaterial, fuse, noiseField } from './finish.js';
import { gear } from './carve.js';
import { at, ball, hoop, pipe } from './rig.js';

export const JOINTS = HAND.names, F = ['index', 'middle', 'ring', 'pinky'];
const LEATHER = '#6233ae', PALM = '#452484', TIPS = '#371b70', THREAD = '#ffbf45', SHINE = '#7846c4';
const BRASS = fin(0xe3ac4e, { rough: 0.27, metal: 0.8 }), GOLD = fin(0xf4c764, { rough: 0.34, metal: 0.8 }), LINING = fin(0x1b0d38, { rough: 0.9 }), BUCKLE = fin(0xe0a83f, { rough: 0.55, metal: 0.55 }), GEM = fin(0x7a35e8, { rough: 0.12, glow: 0.12 });
const HIDE = fin(0xffffff, { rough: 0.58, grain: 1 }); HIDE.color.setRGB(0.625, 0.625, 0.625); // finish.js brightens a picture by 1.6
const BAND = { x: 6, y: 6, w: 460, h: 110 }, FLAT = [0.02, 0.2]; // where the cuff is painted, and an empty spot for the brass (in the picture, see dress())

const open = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), j = (n) => JOINTS.indexOf(n), S = 1024;
const pos = Float32Array.from(open(HAND.pos, Int16Array), x => x / 2e5), nor = Float32Array.from(open(HAND.nor, Int8Array), x => x / 127), uv = Float32Array.from(open(HAND.uv, Uint16Array), x => x / 65535), tri = open(HAND.index, Uint16Array), joint = open(HAND.joint, Uint8Array), weight = open(HAND.weight, Uint8Array);
const unbind = JOINTS.map((_, i) => new THREE.Matrix4().fromArray(HAND.unbind, i * 16)), bind = unbind.map(m => m.clone().invert());
const p = new THREE.Vector3(), n = new THREE.Vector3();
function near(b, i) { p.fromArray(pos, i * 3).applyMatrix4(unbind[b]); n.fromArray(nor, i * 3).transformDirection(unbind[b]); return { x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z }; } // point i, seen from joint b
// the skin above joint b (or below it, up = -1), x and z metres away from it: its height, which way it faces, and its place in the picture
function skin(b, x = 0, z = 0, up = 1) { let W = 0, y = 0, u = 0, v = 0; const N = new THREE.Vector3(); for (let i = 0; i < pos.length / 3; i++) { const q = near(b, i); if (q.ny * up < 0.35 || Math.abs(q.y) > 0.035) continue; const w = Math.exp(-((q.x - x) ** 2 + (q.z - z) ** 2) / 1.8e-5); W += w; y += q.y * w; N.x += q.nx * w; N.y += q.ny * w; N.z += q.nz * w; u += uv[i * 2] * w; v += uv[i * 2 + 1] * w; } return { y: y / W, u: u / W * S, v: v / W * S, n: N.normalize() }; }

// the same place found exactly, triangle by triangle, for lines that must not wobble
function exact(b, x, z, up) { const L = Array.from({ length: pos.length / 3 }, (_, i) => near(b, i)); let best = null, by = 1; for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [0, 1, 2].map(k => L[tri[i + k]]); if ((A.ny + B.ny + C.ny) * up < 0) continue; const d = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z), s = ((B.z - C.z) * (x - C.x) + (C.x - B.x) * (z - C.z)) / d, t = ((C.z - A.z) * (x - C.x) + (A.x - C.x) * (z - C.z)) / d, w = 1 - s - t, y = Math.abs(A.y * s + B.y * t + C.y * w); if (s < 0 || t < 0 || w < 0 || y > by) continue; by = y; best = [0, 1].map(k => (uv[tri[i] * 2 + k] * s + uv[tri[i + 1] * 2 + k] * t + uv[tri[i + 2] * 2 + k] * w) * S); } return best; }

// ---------------------------------------------------------------- the shape
function build() {
  const parts = [], add = (b, g, f, m, own) => parts.push({ g, fin: f, matrix: bind[b].clone().multiply(m), bone: b, uv: own || (() => FLAT) });
  const on = (b, x = 0, z = 0, lift = 0) => { const k = skin(b, x, z), up = new THREE.Vector3(0, 1, 0); return new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, k.n)).setPosition(x, k.y + 0.0008, z).multiply(at(0, lift, 0, -Math.PI / 2)); }; // sits flat on the skin, facing +z
  const dome = (r, n, k) => new THREE.SphereGeometry(r, n, k, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  for (const [k, f] of F.entries()) { // a stud on every knuckle, and a small one on the next joint
    const b = j(`${f}-finger-phalanx-proximal`), c = j(`${f}-finger-phalanx-intermediate`), s = [1, 1.06, 1, 0.86][k];
    add(b, dome(0.0062 * s, 10, 3), GOLD, on(b).multiply(at(0, 0, 0, 0, 0, 0, 1, 1, 0.62))); add(b, hoop(0.0068 * s, 0.0014, 14, 4), BRASS, on(b, 0, 0, 0.0003)); add(c, dome(0.0036 * s, 8, 2), GOLD, on(c, 0, 0, -0.0004).multiply(at(0, 0, 0, 0, 0, 0, 1, 1, 0.65)));
  }
  const m = j('middle-finger-metacarpal'), disc = on(m, 0.002, -0.014, 0.0022); // the gear on the back of the hand
  add(m, gear(0.0125, 10, 0.0024, { spokes: 4 }), BRASS, disc); add(m, pipe(0.0112, 0.0102, 0.0022, 12), LINING, disc.clone().multiply(at(0, 0, -0.0026))); add(m, new THREE.CircleGeometry(0.0102, 12), LINING, disc.clone().multiply(at(0, 0, -0.0004))); add(m, ball(0.0042, 8), GEM, disc.clone().multiply(at(0, 0, 0.0008, 0, 0, 0, 1, 1, 0.7))); add(m, hoop(0.0044, 0.0009, 12, 4), GOLD, disc.clone().multiply(at(0, 0, 0.0014)));
  // the cuff: snug at the wrist, wider up the arm (+z), a rolled gold edge at both ends, and a strap with a buckle
  const SEG = 22, ring = (rows, f, own) => { const P = [], U = [], I = []; rows.forEach(([r, z, v], k) => { for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2; P.push(0.001 + Math.sin(a) * r * 1.0, -0.001 + Math.cos(a) * r * 0.8, z); U.push(1 - Math.abs(1 - i / SEG * 2), v ?? 0); if (k && i < SEG) { const q = k * (SEG + 1) + i, o = q - SEG - 1; I.push(o, q, o + 1, o + 1, q, q + 1); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal; for (let k = 0; k < rows.length; k++) { const a = k * (SEG + 1), e = a + SEG; n.fromBufferAttribute(N, a).add(p.fromBufferAttribute(N, e)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(e, n.x, n.y, n.z); } add(0, g, f, new THREE.Matrix4(), own); };
  const roll = (r, z, t) => [0, 1, 2, 3].map(i => { const a = -Math.PI * 0.5 - 0.3 + i / 3 * (Math.PI + 0.6); return [r + Math.cos(a) * t, z + Math.sin(a) * t]; });
  ring([[0.0318, 0.0, 0], [0.0312, 0.014, 0.25], [0.0335, 0.03, 0.55], [0.0385, 0.046, 0.82], [0.0425, 0.058, 1]], HIDE, (u, v) => [(BAND.x + u * BAND.w) / S, (BAND.y + v * BAND.h) / S]);
  ring(roll(0.0316, 0, 0.0021), GOLD); ring(roll(0.0425, 0.058, 0.0026), GOLD); ring([[0.0425, 0.0595], [0.034, 0.05], [0, 0.046]], LINING); ring([[0.0245, -0.002], [0.032, -0.0005]].reverse(), LINING);
  ring([[0.0318, 0.0085], [0.0333, 0.009], [0.0336, 0.0185], [0.0322, 0.019]], fin(0x2f1466, { rough: 0.45 }));
  const y = 0.0336 * 0.8 - 0.001, b = 0.0014; for (const [x, z, w, h] of [[0, 0.0065, 0.017, 0.0024], [0, 0.021, 0.017, 0.0024], [-0.0075, 0.0138, 0.0024, 0.0165], [0.0075, 0.0138, 0.0024, 0.0165], [0, 0.0138, 0.0018, 0.013]]) add(0, new THREE.BoxGeometry(w, 0.0026, h), BUCKLE, at(x + 0.001, y + b, z));
  for (const x of [-0.013, 0.015]) add(0, ball(0.0018, 5), GOLD, at(x, y - 0.0018, 0.0138));

  // the studs sit where a finger bends, so they follow half of each side of the joint
  // join the brass to the leather hand, a touch thicker than the bare one
  const extra = fuse(parts), A = extra.attributes, H = pos.length / 3, all = (own, arr, T) => { const o = new T(own.length + arr.length); o.set(own); o.set(arr, own.length); return o; }, rep = (a, k) => { const o = new Float32Array(H * a.length); for (let i = 0; i < o.length; i++) o[i] = a[i % a.length] * k; return o; };
  for (let i = 0; i < A.skinIndex.count; i++) { const b = A.skinIndex.getX(i); if (/finger-phalanx/.test(JOINTS[b])) { A.skinIndex.setY(i, b - 1); A.skinWeight.array.set([128, 127], i * 4); } }
  const g = new THREE.BufferGeometry(), set = (name, arr, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, size, norm));
  set('position', all(pos.map((v, i) => v + nor[i] * 0.0008), A.position.array, Float32Array), 3); set('normal', all(nor, A.normal.array, Float32Array), 3); set('uv', all(uv, A.uv.array, Float32Array), 2); set('color', all(rep(HIDE.color.toArray(), 1), A.color.array, Float32Array), 3);
  set('finish', all(rep(HIDE.f, 255), A.finish.array, Uint8Array), 4, true); set('skinIndex', all(joint, A.skinIndex.array, Uint16Array), 4); set('skinWeight', all(weight, A.skinWeight.array, Uint8Array), 4, true); g.setIndex([...tri, ...Array.from(extra.index.array, i => i + H)]);
  return g;
}
function mirror(g) { const m = g.clone(); for (const k of ['position', 'normal']) { const a = m.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const I = m.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return m; }
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1), right = build();
export const GLOVES = [{ geometry: mirror(right), unbind: unbind.map(m => FLIP.clone().multiply(m).multiply(FLIP)) }, { geometry: right, unbind }];
export const REACH = p.setFromMatrixPosition(bind[j('middle-finger-phalanx-proximal')]).distanceTo(n.setFromMatrixPosition(bind[0])); // wrist to middle knuckle: how big this hand is

// ---------------------------------------------------------------- the leather
// The picture is the glove laid out flat: the back at the bottom left, the palm at the top right. Painted twice, once in
// colour and once as height, so every stitch and crease also catches the light.
function paint() {
  const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = g.lineJoin = 'round'; return g; }, C = sheet(), H = sheet();
  const both = (f) => { f(C, true); f(H, false); }, line = (g, pts, col, w, dash = [], loop) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); if (loop) g.closePath(); g.stroke(); g.setLineDash([]); };
  const groove = (pts, w, loop, deep = 1) => { line(C, pts, `rgba(24,6,58,${0.3 * deep})`, w * 1.8, [], loop); line(C, pts, `rgba(24,6,58,${0.45 * deep})`, w * 0.8, [], loop); line(H, pts, `rgba(0,0,0,${0.22 * deep})`, w * 1.9, [], loop); line(H, pts, `rgba(0,0,0,${0.35 * deep})`, w, [], loop); };
  const stitch = (pts, loop) => { groove(pts, 6, loop); line(C, pts, '#5b2f12', 4.6, [8, 8], loop); line(C, pts, THREAD, 3.2, [8, 8], loop); line(H, pts, 'rgba(255,255,255,.55)', 4.4, [8, 8], loop); line(H, pts, 'rgba(255,255,255,.5)', 2, [8, 8], loop); };
  // the edges of the flat pieces: edges that only one triangle uses, joined into loops
  const key = (i) => `${Math.round(uv[i * 2] * S * 4)},${Math.round(uv[i * 2 + 1] * S * 4)}`, edges = new Map(), next = new Map(); for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = tri[i + k], b = tri[i + (k + 1) % 3], back = key(b) + '|' + key(a); edges.has(back) ? edges.delete(back) : edges.set(key(a) + '|' + key(b), [a, b]); }
  for (const [a, b] of edges.values()) next.set(key(a), b); const loops = []; while (next.size) { const L = []; let k = next.keys().next().value; while (next.has(k)) { const b = next.get(k); next.delete(k); L.push(b); k = key(b); } if (L.length > 40) loops.push(L); }
  C.fillStyle = LEATHER; C.fillRect(0, 0, S, S); H.fillStyle = '#808080'; H.fillRect(0, 0, S, S);
  const at2 = (b, x, z, up) => { const s = skin(b, x, z, up); return [s.u, s.v]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const L of loops) {
    const back = L.reduce((t, i) => t + uv[i * 2 + 1], 0) > L.length / 2, up = back ? 1 : -1, pts = L.map(i => [uv[i * 2] * S, uv[i * 2 + 1] * S]), N = pts.length; let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }); const s = Math.sign(area);
    const inset = (d) => pts.map((_, i) => { let x = 0, y = 0; for (let k = -1; k <= 1; k++) { const a = pts[(i + k - 1 + N) % N], b = pts[(i + k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; x -= (b[1] - a[1]) / l; y += (b[0] - a[0]) / l; } const l = Math.hypot(x, y) || 1; return [pts[i][0] + x / l * d * s, pts[i][1] + y / l * d * s]; });
    const shape = (g) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); }; both((g) => { g.save(); shape(g); g.clip(); }); if (!back) { C.fillStyle = PALM; C.fillRect(0, 0, S, S); }
    for (const f of ['thumb', ...F]) { // the fingers: dark caps on the tips, folds where they bend, a soft pad on each part
      const nm = (q) => j(f === 'thumb' ? `thumb-${q}` : `${f}-finger-${q}`), tip = at2(nm('tip'), 0, 0, up), d = at2(nm('phalanx-distal'), 0, 0, up), c = f === 'thumb' ? at2(nm('phalanx-proximal'), 0, 0, up) : at2(nm('phalanx-intermediate'), 0, 0, up), k = f === 'thumb' ? at2(nm('metacarpal'), 0, 0, up) : at2(nm('phalanx-proximal'), 0, 0, up);
      const across = (a, b, t, w, bow) => { const o = mix(a, b, t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l; return [-1, -0.6, -0.2, 0.2, 0.6, 1].map(q => [o[0] - y * q * w + x * (1 - q * q) * bow, o[1] + x * q * w + y * (1 - q * q) * bow]); };
      const cap = across(d, tip, 0.12, 60, 7), far = mix(d, tip, 4); C.fillStyle = TIPS; C.beginPath(); cap.forEach(([x, y], i) => C[i ? 'lineTo' : 'moveTo'](x, y)); C.lineTo(far[0] + (cap[5][0] - d[0]) * 2, far[1] + (cap[5][1] - d[1]) * 2); C.lineTo(far[0] + (cap[0][0] - d[0]) * 2, far[1] + (cap[0][1] - d[1]) * 2); C.fill(); stitch(cap);
      for (const [a, b, t] of f === 'thumb' ? [[c, d, 0]] : back ? [] : [[c, d, 0]]) for (const q of back ? [-0.16, 0, 0.16] : [-0.05, 0.07]) groove(across(a, b, t + q, back ? 21 : 30, back ? q * 40 : 0), 3.2, false, q ? 0.7 : 1);
      for (const [a, b] of f === 'thumb' ? [[c, d]] : [[k, c], [c, d]]) { const o = mix(a, b, 0.52), l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); both((g, col) => { g.save(); g.translate(...o); g.rotate(r); for (let q = 5; q > 0; q--) { g.fillStyle = col ? 'rgba(170,120,255,.05)' : 'rgba(255,255,255,.055)'; g.beginPath(); g.ellipse(0, 0, l * 0.3 * (q / 5 * 0.6 + 0.4), 19 * (q / 5 * 0.6 + 0.4), 0, 0, 7); g.fill(); } g.restore(); }); }
    }
    const K = F.map(f => j(`${f}-finger-phalanx-proximal`)), m = j('middle-finger-metacarpal');
    if (back) { // three raised ribs run from between the knuckles towards the gear, as on fine old gloves
      const hub = at2(m, 0.002, -0.014, 1); for (let q = 0; q < 3; q++) { const a = mix(at2(K[q], 0, 0.004, 1), at2(K[q + 1], 0, 0.004, 1), 0.5), b = mix(a, hub, 0.56), run = Array.from({ length: 9 }, (_, i) => mix(a, b, i / 8)); line(H, run, 'rgba(255,255,255,.16)', 20); line(H, run, 'rgba(255,255,255,.16)', 12); line(C, run, SHINE, 13); stitch(run); }
      stitch(Array.from({ length: 48 }, (_, i) => exact(m, 0.002 + Math.cos(i / 48 * 6.283) * 0.0172, -0.014 + Math.sin(i / 48 * 6.283) * 0.0172, 1)).filter(Boolean), true);
    } else { // the palm: a sewn-on patch
      const patch = Array.from({ length: 56 }, (_, i) => { const t = i / 56 * 6.283; return exact(m, 0.004 + Math.cos(t) * 0.0225, -0.03 + Math.sin(t) * 0.0225, -1); }).filter(Boolean);
      both((g, col) => { g.fillStyle = col ? TIPS : 'rgba(255,255,255,.14)'; g.beginPath(); patch.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); }); stitch(patch, true);
    }
    for (const [d, o] of [[0, 0.5], [0, 0.35]]) line(C, inset(d), `rgba(20,4,50,${o})`, o > 0.4 ? 9 : 18, [], true); line(H, inset(0), 'rgba(0,0,0,.5)', 7, [], true); stitch(inset(11), true); both((g) => g.restore());
  }
  // the cuff: a line of stitches near each edge and curling gold vines between them. Its two halves mirror each other
  const { x, y, w, h } = BAND; both((g) => { g.save(); g.beginPath(); g.rect(x - 6, y - 6, w + 12, h + 12); g.clip(); }); C.fillStyle = PALM; C.fillRect(0, 0, x + w + 6, y + h + 6); stitch([[x - 5, y + h - 13], [x + w + 5, y + h - 13]]);
  for (let i = 0; i < 5; i++) { const cx = x + w * (i + 0.5) / 5, cy = y + h * 0.61, d = i % 2 ? 1 : -1, vine = Array.from({ length: 26 }, (_, k) => { const t = k / 25, r = 17 * (1 - t * 0.85), a = d * (1.57 + t * 8.2); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }), link = Array.from({ length: 9 }, (_, k) => [cx + w / 5 * k / 8, cy + d * Math.cos(k / 8 * Math.PI) * 17]); for (const q of [vine, link]) { line(C, q, 'rgba(24,6,58,.6)', 7); line(C, q, THREAD, 3.2); line(H, q, 'rgba(255,255,255,.5)', 5); } }
  both((g) => g.restore());

  // height to slopes, with the leather's own fine grain on top
  const px = H.getImageData(0, 0, S, S).data, N = noiseField(5, 256), h2 = new Float32Array(S * S); for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const a = N(x / 5, y / 5), b = N(x / 9 + 40, y / 9); h2[i] = px[i * 4] / 255 * 3.4 + Math.abs(a - 0.5) * 0.5 + b * 0.35; }
  const out = H.createImageData(S, S), o = out.data; for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const dx = h2[y * S + Math.max(0, x - 1)] - h2[y * S + Math.min(S - 1, x + 1)], dy = h2[Math.max(0, y - 1) * S + x] - h2[Math.min(S - 1, y + 1) * S + x], l = 127 / Math.hypot(dx, dy, 1); o[i * 4] = 128 + dx * l; o[i * 4 + 1] = 128 + dy * l; o[i * 4 + 2] = 128 + l; o[i * 4 + 3] = 255; }
  H.putImageData(out, 0, 0); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { H.fillStyle = 'rgb(128,128,255)'; H.fillRect(FLAT[0] * S - 8, FLAT[1] * S - 8, 16, 16); }
  return [C.canvas, H.canvas];
}
export function gloveMaterial() {
  const m = finishMaterial(); m.dress = () => { m.dress = () => {}; const [c, h] = paint().map(x => { const t = new THREE.CanvasTexture(x); t.flipY = false; t.anisotropy = 4; return t; }); c.colorSpace = THREE.SRGBColorSpace; m.map = c; m.normalMap = h; m.normalScale.set(1, 1); m.needsUpdate = true; };
  return m;
}

// ---------------------------------------------------------------- holding a controller
// How far each joint bends (radians: down, sideways), ready and closed. The first joint of a finger is its knuckle.
const PARENT = JOINTS.map((q, i) => /metacarpal/.test(q) ? 0 : i ? i - 1 : -1), LINK = JOINTS.map((_, i) => i ? unbind[PARENT[i]].clone().multiply(bind[i]) : new THREE.Matrix4());
export const BEND = {
  'thumb-metacarpal': [[0.22, -0.16], [0.51, 0.15]], 'thumb-phalanx-proximal': [[0.24, 0], [0.24, 0]], 'thumb-phalanx-distal': [[0.21, 0], [0, 0]],
  'index-finger-phalanx-proximal': [[0.61, 0.05], [0.8, -0.04]], 'index-finger-phalanx-intermediate': [[0.57, 0], [1, 0]], 'index-finger-phalanx-distal': [[0.26, 0], [0.52, 0]],
  'middle-finger-phalanx-proximal': [[0.6, 0], [0.95, 0]], 'middle-finger-phalanx-intermediate': [[0.65, 0], [1.0, 0]], 'middle-finger-phalanx-distal': [[0.3, 0], [0.5, 0]],
  'ring-finger-phalanx-proximal': [[0.7, 0], [1.05, 0]], 'ring-finger-phalanx-intermediate': [[0.75, 0], [1.15, 0]], 'ring-finger-phalanx-distal': [[0.35, 0], [0.55, 0]],
  'pinky-finger-phalanx-proximal': [[0.75, 0], [1.1, 0]], 'pinky-finger-phalanx-intermediate': [[0.8, 0], [1.2, 0]], 'pinky-finger-phalanx-distal': [[0.4, 0], [0.6, 0]],
};
const e = new THREE.Euler(), r = new THREE.Matrix4(), SEAT = new THREE.Matrix4();
export function pose(squeeze, out) { // for the right hand; the pinch is at the middle of it all, -z is where it points
  JOINTS.forEach((q, i) => { const B = BEND[q], m = out[i].copy(LINK[i]); if (B) m.multiply(r.makeRotationFromEuler(e.set(-(B[0][0] + (B[1][0] - B[0][0]) * squeeze), B[0][1] + (B[1][1] - B[0][1]) * squeeze, 0))); m.premultiply(i ? out[PARENT[i]] : SEAT); }); return out;
}
{ // sit the hand so that, closed, thumb and finger meet at the middle
  const o = JOINTS.map(() => new THREE.Matrix4()); SEAT.makeRotationFromEuler(new THREE.Euler(0.3, 0.2, 0, 'YXZ')); pose(1, o); p.setFromMatrixPosition(o[j('thumb-tip')]).lerp(n.setFromMatrixPosition(o[j('index-finger-tip')]), 0.5); SEAT.setPosition(p.negate());
}
