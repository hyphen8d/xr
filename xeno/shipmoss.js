// Xeno's room: the moss. A soft carpet of low cushions that lies on the planks, starry sprigs standing out of it, and tiny spore
// lamps that brighten as Xeno walks by. Its richness is in the picture (mossTextures), a hand's width of moss drawn leaf by leaf and
// repeated; the shape is only a few low swells, and it flattens under Xeno, so its paws never sink out of sight.
//   growCarpet(B, open)      B: a builder of its own.  open(x, z): metres to the nearest thing it must leave room for, below 0 inside
//   growSprigs(B, L, open)   into the shared B.leaf and B.glow
//   mossMaterial(U, aniso, gaps)   gaps [[x, z, r], ...] round holes, cut leaf by leaf so no edge is straight
import * as THREE from 'three';
import { CH, TAU, V, canvas, clamp, col, fromHeight, lerpC, mix, mossAt, noise, rnd, roomMaterial, rr, smooth } from './shipkit.js';
import { LEAF } from './shippaint.js';

const { sin, cos, abs, max, min, floor } = Math;
const TILE = 0.62, MID = [0, -0.85], INNER = 0.76; // metres the picture covers; the carpet is a ring round the pad
const DEEP = col(0x46b0a0), FRESH = col(0x9ad468), GOLD = col(0xf0d868), PLUM = new THREE.Color(0.95, 0.42, 1.8);

const swell = (x, z) => { const a = noise(x * 3.1 + 20, z * 3.1 + 20), b = noise(x * 6.5 + 40, z * 6.5 + 7); return smooth(0.15, 0.85, a) * 0.65 + b * 0.35; }; // 0..1, cushions a hand or two wide
const tint = (x, z) => { const a = noise(x * 1.3 + 9, z * 1.3 + 31), b = noise(x * 1.9 + 50, z * 1.9 + 3), c = lerpC(DEEP, FRESH, smooth(0.2, 0.75, a)); return c.lerp(PLUM, 0.8 * smooth(0.52, 0.8, b)); };
export const mossTop = (x, z, open) => 0.005 + 0.044 * swell(x, z) * smooth(0, 0.3, mossAt(x, z)) * smooth(0.02, 0.3, open(x, z)); // how high it stands here

export function growCarpet(B, open) {
  const nu = 112, nv = 13, at = (u, v) => { // from the ring round the pad out to its own ragged edge
    const a = u * TAU, dx = cos(a), dz = sin(a); let r = INNER, q = 0; while (q++ < 60 && mossAt(MID[0] + dx * r, MID[1] + dz * r) > -0.05) r += 0.04;
    r = mix(INNER, r, v); return [MID[0] + dx * r, MID[1] + dz * r];
  };
  B.surf(nu, nv, (u, v) => { const [x, z] = at(u, v); return V(x, mossTop(x, z, open), z); }, { uvf: (u, v, p) => [p.x / TILE, -p.z / TILE],
    c: (u, v, p) => { const h = swell(p.x, p.z), o = open(p.x, p.z); return tint(p.x, p.z).lerp(GOLD, 0.3 * smooth(0.55, 0.95, h)).multiplyScalar(mix(0.68, 1.12, h) * mix(0.62, 1, smooth(0, 0.22, o))); }, sway: () => 0.001 }); // hardly any sway: just enough to know who is near
  B.edge = []; for (let i = 0; i < B.pos.length; i += 3) B.edge.push(mossAt(B.pos[i], B.pos[i + 2]));
  const keep = []; for (let i = 0; i < B.idx.length; i += 3) { const t = B.idx.slice(i, i + 3); if (t.some(k => open(B.pos[k * 3], B.pos[k * 3 + 2]) > -0.1)) keep.push(...t); } B.idx = keep;
}
export function carpetGeometry(B) { const g = B.geometry(); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(B.edge, 1)); return g; }

function sprig(B, x, y, z, s, c, ph) { // a star of folded leaves, the outer ones lying low
  const n = 5, turn = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + i * TAU / n + rr(-0.25, 0.25), up = i % 2 ? 1.1 : 0.62, l = s * rr(0.8, 1.15), d = V(cos(a), up, sin(a)).normalize(), side = V(-sin(a), 0, cos(a)), nrm = V(-cos(a) * 0.35, 1, -sin(a) * 0.35).normalize(), w = l * 0.3, base = B.pos.length / 3, p = V(x, y, z);
    [p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(side, w).setY(y + d.y * l * 0.62), p.clone().addScaledVector(d, l * 0.5).addScaledVector(side, -w).setY(y + d.y * l * 0.62), p.clone().addScaledVector(d, l).setY(y + d.y * l * 0.86)].forEach((q, k) => {
      const t = k === 0 ? 0.45 : k === 3 ? 1.5 : 1; B.pos.push(q.x, q.y, q.z); B.nor.push(nrm.x, nrm.y, nrm.z); B.uv.push(...LEAF.cut[k]); B.col.push(c.r * t, c.g * t, c.b * t); B.emit.push(0, 0, 0); B.sway.push(k ? 0.2 : 0, ph); B.chan.push(0, 0); });
    B.idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
}
export function growSprigs(B, L, open) {
  const spot = (m0, m1) => { for (let i = 0; i < 80; i++) { const x = rr(-2.7, 2.7), z = rr(-3.5, 1.3), m = mossAt(x, z); if (m > m0 && m < m1 && open(x, z) > 0.03) return [x, z]; } return null; };
  for (let i = 0; i < 46; i++) { // in little families: a big one and its young, more of them along the edge
    const p = spot(0.03, i % 3 ? 0.4 : 3); if (!p) continue; const c = tint(...p).lerp(GOLD, rr(0, 0.3)).multiplyScalar(0.36);
    for (let k = 0, n = 2 + floor(rnd() * 3); k < n; k++) { const a = rnd() * TAU, r = k ? rr(0.04, 0.08) : 0, x = p[0] + cos(a) * r, z = p[1] + sin(a) * r; if (mossAt(x, z) > 0 && open(x, z) > 0.03) sprig(B.leaf, x, mossTop(x, z, open) - 0.004, z, k ? rr(0.025, 0.04) : rr(0.045, 0.065), c, rnd() * TAU); }
  }
  for (let i = 0; i < 17; i++) { // spore lamps: hair-thin stalks with a bead of light
    const p = spot(0.12, 3), t = i % 3 ? col(0xffc27c) : col(0xb58cff); if (!p) continue;
    for (let k = 0; k < 4; k++) {
      const x = p[0] + rr(-0.05, 0.05), z = p[1] + rr(-0.05, 0.05), h = rr(0.035, 0.075), y = mossTop(x, z, open), ph = rnd() * TAU, r = rr(0.0045, 0.007), lx = rr(-0.012, 0.012), lz = rr(-0.012, 0.012); if (open(x, z) < 0.03) continue;
      B.leaf.tube((v) => V(x + lx * v * v, y - 0.004 + h * v, z + lz * v * v), () => 0.0013, 3, 1, { c: lerpC(DEEP, PLUM, 0.6), sway: (u, v) => max(0, v) * 0.3, ph });
      B.glow.ball(V(x + lx, y + h, z + lz), r, r * 1.35, r, 5, 3, { c: t.clone().multiplyScalar(1.15), ch: CH.breathe, p: ph, sway: () => 0.3, ph });
    }
    L.halo(V(p[0], mossTop(...p, open) + 0.055, p[1]), 0.17, t, 0.13, CH.breathe, i, 0.3);
  }
}

/* ---------- the picture ---------- */

// First the lie of the land: soft lumps of all sizes. Then thousands of little tufts, stamped from the hollows up to the tops, each
// as light as the ground it grows on, twice in the same places: once in colour, once as height. The height is also the map's alpha,
// which is what frays the edge. The picture is nearly grey: which green it is comes from tint().
export function mossTextures(aniso) {
  const N = 1024, S = 48, LEVELS = 6, HUES = 3, Q = 128, pic = () => { const c = canvas(N, N); return c.getContext('2d', { willReadFrequently: true }); }, g = pic(), k = pic();
  const lumps = []; for (let i = 0; i < 70; i++) lumps.push([rnd(), rnd(), i < 16 ? rr(0.15, 0.21) : rr(0.06, 0.13), rr(0.6, 1)]);
  const land = new Float32Array(Q * Q); for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) { let sum = 0; for (const [a, b, r, t] of lumps) { let dx = abs(x / Q - a), dy = abs(y / Q - b); dx = min(dx, 1 - dx); dy = min(dy, 1 - dy); const d = 1 - (dx * dx + dy * dy) / (r * r); if (d > 0) sum += Math.exp(9 * t * Math.sqrt(d)); } land[y * Q + x] = clamp(Math.log(1 + sum) / 9.6); }
  const lie = (x, y) => { x = x / N * Q - 0.5; y = y / N * Q - 0.5; const i = floor(x), j = floor(y), u = x - i, v = y - j, at = (a, b) => land[((b + Q) % Q) * Q + (a + Q) % Q]; return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v); };
  const stamp = (level, hue) => { // a tuft seen from above: fine round-tipped leaves, the inner ones a little higher
    const p = canvas(S, S).getContext('2d'), q = canvas(S, S).getContext('2d'), M = S / 2, lit = mix(0.42, 1, level); p.lineCap = q.lineCap = 'round';
    for (let ring = 0; ring < 3; ring++) { const n = 13 - ring * 3, v = lit * (0.78 + ring * 0.1); for (let i = 0; i < n; i++) { const t = i / n * TAU + ring * 0.9 + rr(-0.2, 0.2), e = (21 - ring * 6.5) * rr(0.72, 1.08), w = v * rr(0.82, 1.1), x = M + cos(t) * e, y = M + sin(t) * e, h = floor(clamp(w) * 235);
      for (const [o, wide, st] of [[p, 5, 'rgba(16,44,44,.34)'], [q, 5, 'rgba(0,0,0,.25)'], [p, 3.3, `rgb(${floor(mix(150, 214, hue) * w)},${floor(232 * w)},${floor(mix(196, 150, hue) * w)})`], [q, 3.3, `rgb(${h},${h},${h})`]]) { o.lineWidth = wide; o.strokeStyle = st; o.beginPath(); o.moveTo(mix(M, x, 0.25), mix(M, y, 0.25)); o.lineTo(x, y); o.stroke(); } } }
    return [p.canvas, q.canvas]; };
  const stamps = []; for (let l = 0; l < LEVELS; l++) for (let h = 0; h < HUES * 2; h++) stamps.push(stamp(l / (LEVELS - 1), floor(h / 2) / (HUES - 1)));
  g.fillStyle = '#34524c'; g.fillRect(0, 0, N, N); k.fillStyle = '#383838'; k.fillRect(0, 0, N, N);
  const tufts = []; for (let i = 0; i < 4200; i++) { const x = rnd() * N, y = rnd() * N; tufts.push([x, y, lie(x, y) + rr(-0.12, 0.12)]); } tufts.sort((a, b) => a[2] - b[2]);
  for (const [x, y, l] of tufts) { const s = rr(0.7, 1.15), r = S * 0.5 * s, t = rnd() * TAU, [a, b] = stamps[floor(clamp(l * 1.25 - 0.2, 0, 0.999) * LEVELS) * HUES * 2 + floor(clamp(noise(x / 64, y / 64, 16) + rr(-0.3, 0.3), 0, 0.999) * HUES) * 2 + (rnd() < 0.5 ? 1 : 0)];
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -r && x + ox < N + r && y + oy > -r && y + oy < N + r) for (const [o, what] of [[g, a], [k, b]]) { o.setTransform(cos(t) * s, sin(t) * s, -sin(t) * s, cos(t) * s, x + ox, y + oy); o.drawImage(what, -S / 2, -S / 2); } }
  const im = g.getImageData(0, 0, N, N).data, hd = k.getImageData(0, 0, N, N).data, h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, o = ((N - 1 - y) * N + x) * 4, v = hd[i * 4] / 255, m = lie(x, y); h[i] = v * 0.9 + m * 5; for (let q = 0; q < 3; q++) out[o + q] = im[i * 4 + q]; out[o + 3] = 255 * clamp(0.1 + v * 0.8); }
  const map = new THREE.DataTexture(out, N, N); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = aniso; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  return { map, normal: fromHeight(N, h, 2.4, aniso) };
}

export function mossMaterial(U, aniso, gaps) {
  const t = mossTextures(aniso), m = roomMaterial(U, { map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, alphaTest: 0.5, alphaToCoverage: true }, { sun: 1.9, wrap: 0.9, key: 'moss' }), base = m.onBeforeCompile, f = (v) => v.toFixed(3);
  m.onBeforeCompile = (s) => {
    base(s); s.vertexShader = 'attribute float aEdge; varying float vEdge;\n' + s.vertexShader.replace(' vGlow *= 1. + 1.6 * near;', ' vEdge = aEdge; transformed.y = mix(transformed.y, .006, min(1., near * 1.15)); vGlow *= 1. + 1.2 * near;'); // it gives way under Xeno
    s.fragmentShader = 'varying float vEdge;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', `{ float e = vEdge; ${gaps.map(([x, z, r]) => `e = min(e, length(vAt.xz - vec2(${f(x)}, ${f(z)})) - ${f(r)});`).join(' ')} diffuseColor.a = e * 14. + (diffuseColor.a - .55) * .9; }\n#include <alphatest_fragment>`);
  };
  return m;
}
