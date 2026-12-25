// Xeno's room, painted surfaces for the soft and growing things: one picture of leaves, one of quilts and cushions, and the moon.
//   leafTexture(aniso)     left half: a leaf cut out by its alpha. Right half: a broad leaf with veins. LEAF says where each one is
//   quiltTextures(aniso)   { map, normal }: the pad, the nest's fleece and two cushion covers. QUILT.pad(x, z) ... give the place in the picture
import * as THREE from 'three';
import { canvas, clamp, fbm, fromHeight, mix, noise, rnd, rr, smooth, TAU } from './shipkit.js';

const { sin, cos, abs, min, max, pow, sqrt, PI, floor, hypot, atan2 } = Math;

export const LEAF = { plain: [0.75, 0.93], cut: [[0.24, 0], [0.01, 0.45], [0.47, 0.45], [0.24, 1]], broad: (u, v) => [0.52 + u * 0.46, 0.01 + clamp(v) * 0.8] };
export function leafTexture(aniso) {
  const N = 512, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, u = (x + 0.5) / N, v = (y + 0.5) / N; let l = 1, warm = 0, a = 1;
    if (u < 0.5) { // t along the leaf, q across it (-1..1 at its widest)
      const q = (u - 0.24) / 0.23, wob = 0.03 * sin(v * 7), w = 0.62 * pow(sin(PI * pow(clamp(v, 0.001, 0.999), 0.8)), 0.9) * (0.93 + 0.07 * abs(sin(v * 34))), side = abs(q - wob), vein = abs((v - side * 0.42) * 9 % 1 - 0.5);
      a = clamp((w - side) * N * 0.23 * 0.7 + 0.5); l = 0.92 + 0.3 * smooth(0, w, side) * 0.6 + 0.35 * smooth(0.045, 0.01, side) + 0.2 * smooth(0.12, 0.03, vein) * smooth(w, w * 0.4, side) - 0.22 * smooth(0.8, 1, side / w) + 0.3 * (noise(u * 60, v * 60) - 0.5); warm = smooth(0.6, 1, side / w);
    } else if (v < 0.83) { // the broad leaf: ribs running out from the middle, darker dimples between
      const q = abs((u - 0.75) / 0.23), t = v / 0.81, rib = abs((t - q * 0.16) * 13 % 1 - 0.5) * 2, spot = smooth(0.66, 0.74, fbm(u * 26, v * 26, 3));
      l = 0.92 + 0.2 * pow(rib, 0.6) * smooth(1.05, 0.3, q) + 0.45 * smooth(0.07, 0.015, q) - 0.12 * smooth(0.14, 0.05, rib) + 0.3 * (noise(u * 90, v * 30) - 0.5) + 0.35 * spot; l *= mix(1, 0.72, smooth(0.86, 1, q)); warm = smooth(0.75, 1, q) * 0.7;
    }
    d[k] = 255 * clamp(l * 0.93 * (1 + 0.2 * warm)); d[k + 1] = 255 * clamp(l * 0.93 * (1 - 0.12 * warm)); d[k + 2] = 255 * clamp(l * 0.9 * (1 - 0.1 * warm)); d[k + 3] = 255 * a;
    if (u > 0.5 && v >= 0.83) d[k] = d[k + 1] = d[k + 2] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

const PAD_R = 0.6, RUG_R = 1.2;
export const QUILT = { // places in the picture: four quarters, each with its middle at (.25 | .75, .25 | .75)
  pad: (x, z) => [0.25 + x / PAD_R * 0.245, 0.75 - z / PAD_R * 0.245], rug: (x, z) => [0.75 + x / RUG_R * 0.245, 0.75 - z / RUG_R * 0.245],
  star: (x, y) => [0.25 + x * 0.24, 0.25 + y * 0.24], stripe: (x, y) => [0.75 + x * 0.24, 0.25 + y * 0.24], // x, y from -1 to 1
};
export function quiltTextures(aniso) {
  const N = 1024, M = N / 2, c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), H = new Float32Array(N * N);
  const put = (ox, oy, f) => { for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const X = (x + 0.5 - M / 2) / (M / 2) / 0.98, Y = (y + 0.5 - M / 2) / (M / 2) / 0.98, [h, a] = f(X, Y, x, y), i = (oy + y) * N + ox + x; H[i] = h; im.data[i * 4] = clamp(a[0], 0, 255); im.data[i * 4 + 1] = clamp(a[1], 0, 255); im.data[i * 4 + 2] = clamp(a[2], 0, 255); im.data[i * 4 + 3] = 255; } };
  const to = (a, b, t) => { t = clamp(t); return t ? [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] : a; }, dash = (t) => smooth(0.22, 0.34, abs(t - floor(t) - 0.5));
  put(0, 0, (X, Y, x, y) => { // the pad: coral velvet quilted like a flower, a gold star sewn in the middle
    const r = hypot(X, Y) * PAD_R, a = atan2(Y, X), n = noise(x / 2, y / 2), m = fbm(x / 60, y / 60, 3), petal = 0.31 + 0.055 * abs(cos(a * 6)), inner = 0.17 + 0.03 * abs(sin(a * 6)), ray = abs(sin(a * 6)) * r / 6;
    const line = min(abs(r - petal), abs(r - inner), r > inner && r < petal ? ray : 9), sink = smooth(0.03, 0, line), sew = smooth(0.0045, 0.002, line) * dash(r > inner + 0.01 && r < petal - 0.01 ? r * 60 : a * 24), star = 0.075 + 0.045 * cos(a * 6), gold = smooth(0.004, -0.002, r - star), hem = smooth(0.006, 0.003, abs(r - 0.405)), ring = smooth(0.01, 0.007, hypot(abs((a / TAU * 24 % 1 + 1) % 1 - 0.5) * r * TAU / 24, r - 0.255));
    let q = to([214, 92, 70], [255, 158, 118], 0.5 + (m - 0.5) * 1.1 + (n - 0.5) * 0.35); q = to(q, [150, 44, 44], sink * 0.6 + smooth(0.42, 0.56, r) * 0.5); q = to(q, [255, 214, 140], sew * 0.9); q = to(q, [236, 176, 84], gold + hem * 0.9 + ring); q = to(q, [150, 60, 34], smooth(0.004, 0.002, abs(r - star)) * 0.7); q = to(q, [90, 30, 50], smooth(0.02, 0.016, r));
    return [pow(clamp(line / 0.05), 0.5) * 2.4 + n * 0.25 + gold * 0.8 + ring * 0.6 + hem * 0.8 + (gold ? 0.4 * abs(sin(r * 900)) : 0), q];
  });
  put(M, 0, (X, Y, x, y) => { // the nest: curly fleece, and a woven border with little peaks
    const r = hypot(X, Y) * RUG_R, a = atan2(Y, X), m = fbm(x / 70, y / 70, 4), wx = fbm(x / 9 + 5, y / 9, 3) * 7, wy = fbm(x / 9, y / 9 + 9, 3) * 7, curl = 0.5 + 0.5 * sin(x / 5 + wx) * sin(y / 5 + wy), edge = noise(x / 3 + wx, y / 3 + wy), border = smooth(0.8, 0.82, r) * smooth(1.06, 1.04, r), k = (a / TAU * 44 % 1 + 1) % 1, peak = abs(k - 0.5) * 2, up = (r - 0.84) / 0.17;
    let q = to([226, 198, 166], [255, 246, 228], 0.1 + edge * 0.35 + curl * 0.5 + (m - 0.5) * 0.9); if (border > 0) { const wv = 0.8 + 0.2 * sin(r * 520) * sin(a * 380); let b = up > 0 && up < 1 ? (up < 1 - peak ? [44, 112, 118] : [232, 168, 84]) : [150, 58, 62]; if (up > 0.12 && up < 0.42 && peak < 0.3) b = [246, 226, 190]; q = to(q, b.map(t => t * wv), border * 0.92); }
    return [mix(edge * 0.7 + curl * 1.1, 0.8 + 0.35 * sin(r * 520) * sin(a * 380), border), q];
  });
  put(0, M, (X, Y, x, y) => { // a cushion in one colour: diamonds, and a star in a ring
    const n = noise(x / 2, y / 2), m = fbm(x / 50, y / 50, 3), d = min(abs(((X + Y) * 3 % 1 + 1) % 1 - 0.5), abs(((X - Y) * 3 % 1 + 1) % 1 - 0.5)), r = hypot(X, Y), a = atan2(Y, X), off = smooth(0.5, 0.54, r), line = smooth(0.05, 0.02, d) * off, star = smooth(0.012, -0.012, r - 0.25 - 0.12 * cos(a * 7)), ring = smooth(0.03, 0.015, abs(r - 0.46)), hem = smooth(0.03, 0.015, abs(max(abs(X), abs(Y)) - 0.88));
    let q = to([150, 150, 150], [225, 225, 225], 0.4 + (m - 0.5) + (n - 0.5) * 0.5); q = to(q, [255, 236, 190], line * 0.35 + star * 0.9 + ring * 0.9 + hem * 0.8); return [n * 0.3 + (1 - line) * 0.9 * smooth(0, 0.2, d) * off + star + ring * 0.7 + hem, q];
  });
  put(M, M, (X, Y, x, y) => { // a woven one: stripes, zigzags, dots
    const row = (Y + 1) * 4.5, t = row - floor(row), i = floor(row) % 3, z = abs(((X * 7) % 1 + 1) % 1 - 0.5) * 2, wv = sin(x * 1.05) * sin(y * 1.05), n = noise(x / 3, y / 3); let q = [205, 205, 205], h = 0;
    if (i === 0) { const l = smooth(0.2, 0.08, abs(t - 0.2 - z * 0.6)); q = to(q, [255, 226, 170], l); h = l; } else if (i === 1) { const l = smooth(0.3, 0.22, hypot((z - 0.5) * 0.65, t - 0.5)); q = to([128, 128, 128], [255, 240, 205], l); h = l; } if (t < 0.07 || t > 0.93) q = [100, 96, 96];
    return [h * 0.8 + 0.5 * wv + n * 0.2, q.map(v => v * (0.84 + 0.12 * wv + 0.16 * n))];
  });
  g.putImageData(im, 0, 0); const map = new THREE.CanvasTexture(c); map.anisotropy = aniso; map.colorSpace = THREE.SRGBColorSpace; return { map, normal: fromHeight(N, H, 0.55, aniso) };
}

export function moonTexture() {
  const W = 256, Ht = 128, c = canvas(W, Ht), g = c.getContext('2d'); g.fillStyle = '#b9b0c4'; g.fillRect(0, 0, W, Ht);
  for (let i = 0; i < 90; i++) { const x = rnd() * W, y = rnd() * Ht, r = i < 14 ? rr(6, 16) : rr(1, 5); for (const o of [-W, 0, W]) { g.fillStyle = 'rgba(70,56,96,.32)'; g.beginPath(); g.arc(x + o, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,246,255,.35)'; g.lineWidth = max(0.6, r * 0.14); g.beginPath(); g.arc(x + o, y, r, 0.4, 3.4); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
