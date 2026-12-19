// Blossom Pond: surface detail (Matthew, 2026-12-19: "a pass of texture or detail on the water, sand,
// sky, decks, back panels ... maintain an overall vibe"). Same stylized "virtual world", just richer
// close up. Everything is painted on small canvases at load time or added to existing shaders, so
// there are no new draw calls and no new files to download.
//
//   dressWater(mat)   pond: small wind ripples (a tiling wave map), sand and pebbles on the shallow
//                     bed with soft sunlight lines, a wet bank and a thin lapping line at the edge
//   dressSky(mat)     sky: a high veil of thin streaky cloud and a warm haze along the horizon (day only)
//   deckTex()         one weathered plank: grain, knots, worn ends, a pair of pegs at each end
//   plasterTex()      the clay wall behind you: trowelled plaster, rain streaks under the beam, a
//                     darker splash band at the foot, a few hairline cracks. { map, bump }
import * as THREE from 'three';

let seed = 23;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);

function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// tiling value noise on a grid of `cells` (wraps at the edges), smooth
function noise2(cells) {
  const g = Array.from({ length: cells * cells }, rnd);
  const at = (i, j) => g[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
  const s = (t) => t * t * (3 - 2 * t);
  return (u, v) => { // u, v in 0..1
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// ---------------------------------------------------------------- water
// R,G = wave slope (0.5 = flat), B = caustic lines (sunlight focused by the ripples onto the bed)
function waveTex() {
  const N = 256, [c, x] = canvas(N, N), img = x.createImageData(N, N), h = new Float32Array(N * N);
  const o1 = noise2(8), o2 = noise2(16), o3 = noise2(32);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N; h[j * N + i] = o1(u, v) * 0.55 + o2(u, v) * 0.3 + o3(u, v) * 0.15; }
  const H = (i, j) => h[((j + N) % N) * N + ((i + N) % N)];
  const c2 = noise2(12), c3 = noise2(24);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * 6, dy = (H(i, j + 1) - H(i, j - 1)) * 6;
    const n = c2(i / N, j / N) * 0.6 + c3(i / N, j / N) * 0.4, cau = Math.pow(1 - Math.min(1, Math.abs(n - 0.5) * 7), 3);
    const k = (j * N + i) * 4;
    img.data[k] = Math.max(0, Math.min(255, 128 + dx * 127)); img.data[k + 1] = Math.max(0, Math.min(255, 128 + dy * 127));
    img.data[k + 2] = cau * 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, { srgb: false });
}

// the pond bed: pale sand with scattered pebbles and a few dark stones
function bedTex() {
  const N = 256, [c, x] = canvas(N, N);
  x.fillStyle = '#b8a888'; x.fillRect(0, 0, N, N);
  const n = noise2(6);
  for (let j = 0; j < N; j += 4) for (let i = 0; i < N; i += 4) { const k = n(i / N, j / N); x.fillStyle = `rgba(${k > 0.5 ? '235,225,200' : '90,80,60'},${Math.abs(k - 0.5) * 0.5})`; x.fillRect(i, j, 4, 4); }
  for (let k = 0; k < 2500; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '250,245,230' : '80,70,55'},${R(0.15, 0.35)})`; x.fillRect(R(0, N), R(0, N), 1.5, 1.5); }
  for (let k = 0; k < 90; k++) {
    const px = R(0, N), py = R(0, N), r = R(2, 6), l = R(35, 75);
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      x.fillStyle = `hsl(${R(20, 45)},${R(8, 20)}%,${l}%)`; x.beginPath(); x.ellipse(px + ox, py + oy, r, r * R(0.6, 0.9), R(0, 3), 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.ellipse(px + ox - r * 0.25, py + oy - r * 0.25, r * 0.4, r * 0.3, 0, 0, 7); x.fill();
    }
  }
  return tex(c);
}

export function dressWater(mat) {
  Object.assign(mat.uniforms, { waveMap: { value: waveTex() }, bedMap: { value: bedTex() } });
  let f = mat.fragmentShader;
  const swap = (a, b) => { if (!f.includes(a)) { console.warn('dressWater: shader changed, skipped', a.slice(0, 40)); return; } f = f.replace(a, b); };
  swap('uniform float time;', 'uniform sampler2D waveMap, bedMap;\n      uniform float time;');
  // wind ripples from two layers of the wave map drifting different ways, on top of the slow swell
  swap('vec3 n = normalize(vec3(g.x * 0.04, 1.0, g.y * 0.04));', `vec2 w1 = texture2D(waveMap, wp.xz * 0.32 + vec2(time * 0.016, time * 0.010)).xy - 0.5;
        vec2 w2 = texture2D(waveMap, vec2(wp.x * 0.62 - wp.z * 0.48, wp.x * 0.48 + wp.z * 0.62) * 1.3 - vec2(time * 0.022, -time * 0.015)).xy - 0.5;
        vec3 n = normalize(vec3(g.x * 0.03 + (w1.x + w2.x * 0.7) * 0.28, 1.0, g.y * 0.03 + (w1.y + w2.y * 0.7) * 0.28));
        // the shallow bed near the bank: sand and pebbles, wobbling with the ripples, lit by soft lines of sunlight
        float lit = clamp(dot(shallow, vec3(0.3, 0.5, 0.2)) / 0.25, 0.0, 1.2); // 1 by day, low at night
        vec3 bed = texture2D(bedMap, wp.xz * 0.42 + n.xz * 0.5).rgb;
        float cau = texture2D(waveMap, wp.xz * 0.55 + vec2(time * 0.021, time * 0.013)).z * texture2D(waveMap, wp.zx * 0.41 - vec2(time * 0.017, -time * 0.02)).z;
        bed = bed * mix(normalize(shallow + 0.001) * 1.7, vec3(1.0), 0.5) * lit * (0.95 + cau * 1.6 * lit) * (1.0 - rain * 0.4);
        c = mix(c, bed, smoothstep(0.5, 0.97, r) * 0.7);`);
  // a wet sandy bank and a thin line where the water laps it (was a flat brown band)
  swap('c = mix(c, vec3(0.42, 0.38, 0.3), smoothstep(0.92, 1.0, r) * 0.6);', `{ float lit2 = clamp(dot(shallow, vec3(0.3, 0.5, 0.2)) / 0.25, 0.0, 1.2);
          vec3 wet = texture2D(bedMap, wp.xz * 0.42).rgb * vec3(0.62, 0.58, 0.5) * lit2;
          c = mix(c, bed, smoothstep(0.62, 0.97, r) * 0.35); // the shallows still read as sandy through the sky's reflection
          c = mix(c, wet, smoothstep(0.93, 1.0, r) * 0.75);
          float lap = r - 0.945 - sin(time * 0.9 + atan(lp.y, lp.x) * 11.0) * 0.005;
          c += vec3(0.85, 0.9, 0.9) * smoothstep(0.009, 0.0, abs(lap)) * 0.28 * lit2; }`);
  mat.fragmentShader = f;
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- sky
export function dressSky(mat) {
  let f = mat.fragmentShader;
  const swap = (a, b) => { if (!f.includes(a)) { console.warn('dressSky: shader changed, skipped', a.slice(0, 40)); return; } f = f.replace(a, b); };
  // a high veil: the same cloud map stretched long and thin, higher and slower, very faint
  swap('float s = max(dot(p, sunDir), 0.0);', `float s = max(dot(p, sunDir), 0.0);
        vec2 uvh = p.xz / (p.y + 0.05) * vec2(0.035, 0.16) + vec2(time * 0.0007, 0.31);
        float veil = smoothstep(0.35, 0.8, texture2D(cloudMap, uvh).r) * smoothstep(0.08, 0.45, y) * (1.0 - night) * clouds;
        c = mix(c, vec3(1.0, 0.99, 0.97) + sunCol * pow(s, 6.0) * 0.25, veil * 0.5);
        // a warm, soft haze low on the horizon, a little stronger toward the sun
        c = mix(c, mix(hor, vec3(1.0, 0.93, 0.86), 0.45 + 0.3 * pow(s, 2.0)), (1.0 - smoothstep(0.0, 0.14, y)) * 0.5 * (1.0 - night) * (1.0 - rain));`);
  mat.fragmentShader = f;
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- deck planks
// one plank, grain running down its length (v). The boxes' faces each show the whole plank.
export function deckTex() {
  const [c, x] = canvas(64, 512);
  const base = x.createLinearGradient(0, 0, 64, 0);
  base.addColorStop(0, '#8a5f42'); base.addColorStop(0.5, '#a4795a'); base.addColorStop(1, '#875c40');
  x.fillStyle = base; x.fillRect(0, 0, 64, 512);
  // long grain lines, wavy, some darker
  for (let k = 0; k < 26; k++) {
    let gx = R(2, 62); const dark = rnd() < 0.5;
    x.strokeStyle = dark ? `rgba(70,52,38,${R(0.15, 0.35)})` : `rgba(230,215,190,${R(0.1, 0.22)})`; x.lineWidth = R(0.6, 1.8);
    x.beginPath(); x.moveTo(gx, 0);
    for (let y = 0; y <= 512; y += 16) { gx += R(-0.8, 0.8); x.lineTo(gx + Math.sin(y * 0.02 + k) * 1.2, y); }
    x.stroke();
  }
  // a knot or two, with grain curling round it
  for (let k = 0; k < 2; k++) {
    const kx = R(14, 50), ky = R(90, 420);
    for (let r = 9; r > 1; r -= 2) { x.strokeStyle = `rgba(60,42,30,${0.15 + (9 - r) * 0.04})`; x.lineWidth = 1; x.beginPath(); x.ellipse(kx, ky, r * 0.7, r * 1.8, 0, 0, 7); x.stroke(); }
    x.fillStyle = 'rgba(55,38,26,.7)'; x.beginPath(); x.ellipse(kx, ky, 2.5, 4, 0, 0, 7); x.fill();
  }
  // weathering: silvered blotches, darker worn ends and edges
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '200,190,175' : '60,40,28'},${R(0.03, 0.07)})`; x.fillRect(R(0, 64), R(0, 512), R(4, 20), R(20, 90)); }
  for (const [y0, y1] of [[0, 34], [512, 478]]) { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(50,36,26,.45)'); g.addColorStop(1, 'rgba(50,36,26,0)'); x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), 64, 34); }
  for (const [x0, x1] of [[0, 5], [64, 59]]) { const g = x.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(45,32,22,.5)'); g.addColorStop(1, 'rgba(45,32,22,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x1), 0, 5, 512); }
  // wooden pegs near each end
  for (const y of [18, 494]) for (const px of [18, 46]) {
    x.fillStyle = 'rgba(48,34,24,.85)'; x.beginPath(); x.arc(px, y, 2.6, 0, 7); x.fill();
    x.fillStyle = 'rgba(200,180,150,.35)'; x.beginPath(); x.arc(px - 0.7, y - 0.7, 1.1, 0, 7); x.fill();
  }
  return tex(c, { repeat: false });
}

// ---------------------------------------------------------------- clay wall
// one panel between two posts: warm trowelled plaster, faint rain streaks from under the top beam,
// a darker splash band at the foot, a few hairline cracks. The bump map is the same strokes in grey.
export function plasterTex() {
  const W = 512, H = 256, [c, x] = canvas(W, H), [b, y] = canvas(W, H);
  x.fillStyle = '#efe3cd'; x.fillRect(0, 0, W, H); y.fillStyle = '#808080'; y.fillRect(0, 0, W, H);
  const n = noise2(10);
  for (let j = 0; j < H; j += 4) for (let i = 0; i < W; i += 4) { const k = n(i / W, j / H * 0.5); x.fillStyle = `rgba(${k > 0.5 ? '255,250,238' : '170,150,120'},${Math.abs(k - 0.5) * 0.35})`; x.fillRect(i, j, 4, 4); }
  // trowel sweeps: soft overlapping arcs
  for (let k = 0; k < 70; k++) {
    const cx = R(0, W), cy = R(0, H), r = R(30, 70), a = R(0, 6.3), l = rnd() < 0.5;
    for (const [g, al] of [[x, R(0.04, 0.08)], [y, R(0.08, 0.16)]]) {
      g.strokeStyle = l ? `rgba(255,255,250,${al})` : `rgba(120,100,80,${al})`; g.lineWidth = R(6, 16);
      g.beginPath(); g.arc(cx, cy, r, a, a + R(0.4, 1.0)); g.stroke();
    }
  }
  // fine grit
  for (let k = 0; k < 4000; k++) { const px = R(0, W), py = R(0, H), d = rnd() < 0.5; x.fillStyle = `rgba(${d ? '120,100,80' : '255,255,245'},${R(0.08, 0.2)})`; x.fillRect(px, py, 1.5, 1.5); y.fillStyle = d ? 'rgba(40,40,40,.3)' : 'rgba(220,220,220,.3)'; y.fillRect(px, py, 1.5, 1.5); }
  // rain streaks running down from the top
  for (let k = 0; k < 22; k++) {
    const sx = R(0, W), len = R(30, 140), g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(110,95,75,${R(0.18, 0.32)})`); g.addColorStop(1, 'rgba(110,95,75,0)');
    x.fillStyle = g; x.fillRect(sx, 0, R(2, 7), len);
  }
  // splash band at the foot: darker, a little green
  const sp = x.createLinearGradient(0, H, 0, H - 60); sp.addColorStop(0, 'rgba(95,90,60,.38)'); sp.addColorStop(1, 'rgba(95,90,60,0)');
  x.fillStyle = sp; x.fillRect(0, H - 60, W, 60);
  // hairline cracks, branching a little
  for (let k = 0; k < 3; k++) {
    let px = R(40, W - 40), py = R(30, H - 60);
    for (const [g, s] of [[x, 'rgba(90,72,55,.5)'], [y, 'rgba(20,20,20,.8)']]) { g.strokeStyle = s; g.lineWidth = 1; }
    const pts = [[px, py]]; for (let i = 0; i < 9; i++) { px += R(-10, 10); py += R(3, 9); pts.push([px, py]); }
    for (const g of [x, y]) { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts) g.lineTo(...p); g.stroke(); }
  }
  return { map: tex(c, { repeat: false }), bump: tex(b, { srgb: false, repeat: false }) };
}
