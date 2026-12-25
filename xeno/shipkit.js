// Xeno's room, the shared parts: a small geometry builder, the shape of the wall, painted textures, and the room's materials.
//
// How the light works. The sun is a real light and Xeno casts a real shadow, but the room itself is too big for a shadow
// map, so every room material works out for itself whether the sun reaches it: follow the ray back to the window and see
// if it passes the opening, the struts and the hanging vines (sunHole). Lanterns, plants and bounced light are worked out once
// per vertex when the room is built (bake, kept in aGlow). Everything that shines is one mesh, with a channel number
// per vertex, so it can breathe, dim or light up through uniforms.
import * as THREE from 'three';

export const CX = 0, CZ = -2.5, R = 7.5, H = 5.5; // the bay
export const D2R = Math.PI / 180, TAU = Math.PI * 2;
export const CH = { on: 0, breathe: 1, growth: 2, lamp: 3, glyph: 7, flow: 8 };

const { sin, cos, abs, min, max, pow, sqrt, PI, floor } = Math;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const col = (h) => new THREE.Color(h);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerpC = (a, b, t) => a.clone().lerp(b, clamp(t));

let seed = 7;
export const reseed = (n) => { seed = n; };
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const rr = (a, b) => a + (b - a) * rnd();

/* ---------- geometry builder ---------- */

export class Build {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.emit = []; this.sway = []; this.chan = []; this.idx = []; this.m = null; this.plain = null; }
  // A grid over f(u,v) -> Vector3. The front faces along du x dv. o: c colour or fn(u,v), e emitted light (same),
  // sway fn(u,v) -> weight, ph sway phase, ch channel, p channel parameter, uvs texture scale, uvf fn(u,v,p) -> place in the
  // texture, flip. plain: the place used when a surface gives neither.
  surf(nu, nv, f, o = {}) {
    const base = this.pos.length / 3, e = 0.004, s = o.flip ? -1 : 1, uvs = o.uvs || [1, 1];
    const at = (u, v) => { const p = f(u, v); return this.m ? p.applyMatrix4(this.m) : p; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), cu = clamp(u, 0.01, 0.99), cv = clamp(v, 0.01, 0.99);
      const n = at(cu + e, cv).sub(at(cu - e, cv)).cross(at(cu, cv + e).sub(at(cu, cv - e))).normalize().multiplyScalar(s); if (n.lengthSq() < 0.5) n.set(0, 0, 1); // where the grid folds to a point: a normal of zero would turn the reflections black
      const c = typeof o.c === 'function' ? o.c(u, v, p) : o.c || WHITE;
      const g = typeof o.e === 'function' ? o.e(u, v, p) : o.e || BLACK;
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(...(o.uvf ? o.uvf(u, v, p) : this.plain && !o.uvs ? this.plain : [u * uvs[0], v * uvs[1]]));
      this.col.push(c.r, c.g, c.b); this.emit.push(g.r, g.g, g.b);
      this.sway.push(o.sway ? o.sway(u, v) : 0, o.ph || 0);
      this.chan.push(o.ch || 0, typeof o.p === 'function' ? o.p(u, v) : o.p || 0);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * w + i, b = a + 1, c = a + w + 1, d = a + w;
      if (o.flip) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d);
    }
    return this;
  }
  tube(path, rad, nu, nv, o = {}) { // path(v) -> Vector3, rad(v, angle) -> metres (or [across, out])
    const ref = o.ref || V(0.13, 0.21, 0.97);
    return this.surf(nu, nv, (u, v) => {
      const p = path(v), t = path(v + 0.01).sub(path(v - 0.01)).normalize();
      const n = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), b = t.cross(n);
      const a = u * TAU; let r = rad(v, a); if (!Array.isArray(r)) r = [r, r];
      return p.addScaledVector(n, cos(a) * r[0]).addScaledVector(b, sin(a) * r[1]);
    }, o);
  }
  ball(c, rx, ry, rz, nu, nv, o = {}) {
    return this.surf(nu, nv, (u, v) => { const a = u * TAU, q = v * PI; return V(c.x + cos(a) * sin(q) * rx, c.y - cos(q) * ry, c.z - sin(a) * sin(q) * rz); }, o);
  }
  // spin a profile (v -> [radius, height]) listed bottom to top around a vertical line
  lathe(cx, cz, prof, nu, nv, o = {}) {
    return this.surf(nu, nv, (u, v) => { const a = u * TAU, [r, y] = prof(v); return V(cx + cos(a) * r, y, cz - sin(a) * r); }, o);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('uv', F(this.uv, 2));
    g.setAttribute('color', F(this.col, 3)); g.setAttribute('aGlow', F(this.emit, 3));
    g.setAttribute('aSway', F(this.sway, 2)); g.setAttribute('aChan', F(this.chan, 2));
    g.setIndex(this.idx); return g;
  }
}
export const WHITE = col(0xffffff), BLACK = col(0x000000);

/* ---------- the shape of the wall ---------- */

export const ARC = (() => { // a squarish dome, resampled so equal steps are equal metres
  const pts = []; let len = 0;
  for (let i = 0; i <= 600; i++) {
    const a = pow(i / 600, 2) * PI / 2, q = [R * sqrt(max(0, cos(a))), H * sqrt(sin(a))];
    if (i) len += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]);
    pts.push([q[0], q[1], len]);
  }
  return { pts, len };
})();
export function prof(s) { // s metres up the wall from the floor -> [radius, height]
  const p = ARC.pts; s = clamp(s, 0, ARC.len);
  let a = 0, b = p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (p[m][2] <= s) a = m; else b = m; }
  const t = (s - p[a][2]) / (p[b][2] - p[a][2] || 1);
  return [mix(p[a][0], p[b][0], t), mix(p[a][1], p[b][1], t)];
}
export function wall(th, s, inset = 0) {
  const [r, y] = prof(s), [r2, y2] = prof(s + 0.05), [r1, y1] = prof(s - 0.05), L = Math.hypot(r2 - r1, y2 - y1) || 1;
  const rr2 = r - inset * (y2 - y1) / L, yy = y + inset * (r2 - r1) / L;
  return V(CX + sin(th) * rr2, yy, CZ - cos(th) * rr2);
}

/* ---------- noise ---------- */

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function noiseGrid(n) { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; }
export const NG = noiseGrid(64);
export function noise(x, y, per = 64) { // tiles every `per` cells
  const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const g = (a, b) => NG[(((b % per) + per) % per) * 64 + (((a % per) + per) % per)];
  return mix(mix(g(xi, yi), g(xi + 1, yi), ux), mix(g(xi, yi + 1), g(xi + 1, yi + 1), ux), uy);
}
export function fbm(x, y, oct, per = 64) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f, min(64, per * f)); a *= 0.5; f *= 2; } return s; }

/* ---------- the sun and the window ---------- */

export const WIN = { half: 47 * D2R, edge: 54 * D2R, s: 2.92, h: 2.3 };                     // the opening, in angle and metres up the wall
export const strut = (y) => 0.36 + 0.1 * y * y;                                             // the two struts' angle at height y (-1..1)
const az = 25 * D2R, el = 21 * D2R;
export const SUN = V(sin(az) * cos(el), sin(el), -cos(az) * cos(el));                       // points toward the sun
const Y0 = prof(WIN.s - WIN.h)[1], Y1 = prof(WIN.s + WIN.h)[1];
const f = (x) => x.toFixed(4);
export const SUNHOLE = `
  uniform sampler2D uLeaves; uniform float uSunK;
  float sunHole(vec3 p) { // 1 where sunlight reaches this point, 0 in the shade of the wall
    const vec3 S = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)}); vec2 o = p.xz - vec2(${f(CX)}, ${f(CZ)}); float a = dot(S.xz, S.xz), b = dot(o, S.xz), c = dot(o, o) - 53.3;
    float t = (-b + sqrt(max(0., b * b - a * c))) / a; vec3 q = p + S * t; float th = atan(q.x - ${f(CX)}, ${f(CZ)} - q.z), y = (q.y - ${f((Y0 + Y1) / 2)}) * ${f(2 / (Y1 - Y0))}, x = th * ${f(1 / WIN.half)};
    float s = .005 + .0028 * t, x2 = x * x, y2 = y * y, w = smoothstep(1. + s * 3., 1. - s * 3., x2 * x2 + y2 * y2);
    w *= smoothstep(.014, .014 + s, abs(abs(th) - .36 - .1 * y2));
    vec2 lv = vec2(th * 1.1 + sin(uTime * .5 + q.y) * .012, q.y * .32 + sin(uTime * .37 + th * 4.) * .01);
    float cover = smoothstep(-.35, 1.05, y) * .75 + smoothstep(-.25, -1., x) * .5;
    w *= 1. - .85 * smoothstep(1.02 - cover - s, 1.08 - cover + s * 2., texture2D(uLeaves, lv).r + .06);
    return w * uSunK;
  }`;

/* ---------- materials ---------- */

export const ACTORS = 4;
export const SWAY = ` // plants drift by themselves, and lean away from whoever comes close (uAct: xyz, reach)
  float sw = aSway.x * aSway.x, near = 0.;
  if (aSway.x > 0.) {
    SWAYPOS.x += sw * (sin(uTime * .7 + aSway.y) * .05 + sin(uTime * 1.7 + aSway.y * 2.3) * .012);
    SWAYPOS.z += sw * cos(uTime * .55 + aSway.y * 1.7) * .045;
    for (int i = 0; i < ${ACTORS}; i++) { vec3 d = SWAYPOS - uAct[i].xyz; float r = max(.01, uAct[i].w), k = exp(-dot(d, d) / (r * r)) * step(.02, uAct[i].w);
      near += k; vec2 h = d.xz / (length(d.xz) + .05); float push = k * min(aSway.x, .7); SWAYPOS.xz += h * push * r * .55; SWAYPOS.y -= push * r * .3 * min(1., aSway.x); }
  }`;
export const LEVEL = ` // how bright a channel is right now
  uniform float uTime, uGrow, uFlare, uGlyph, uTouch, uLamp[4], uCalm, uJoy; uniform vec4 uAct[${ACTORS}];
  float level(vec2 c) {
    float dim = 1. - .6 * uCalm;
    if (c.x < .5) return dim;
    if (c.x < 1.5) return dim * (.8 + .2 * sin(uTime * mix(.9, .4, uCalm) + c.y) + uJoy * (.25 + .35 * sin(uTime * 5. + c.y * 2.)));
    if (c.x < 2.5) return .1 + smoothstep(c.y - .083, c.y, uGrow + .0001) * (.95 + .2 * sin(uTime * 2. - c.y * 9.)) * mix(1., .5, uCalm) * (1. + uFlare * exp(-pow((c.y - uGrow) * 7., 2.))); // uFlare: the piece that was just lit
    if (c.x < 6.5) return uLamp[int(c.x - 2.5)];
    if (c.x < 7.5) return uGlyph * (.75 + .25 * sin(uTime * .8 + c.y)) + uTouch * 2.2 * pow(.5 + .5 * sin(uTime * 4. - c.y * .5236), 5.); // touched: the signs light up one after another
    return .35 + .9 * pow(.5 + .5 * sin(c.y * 9. - uTime * 1.1), 8.);
  }`;
export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// the lamp in his bunk (bunkfx.js), standing at uMoodAt. uMood.x: a pool of ember light around it, .y: blue ripples that it throws over the whole room
export const MOOD = `
  uniform vec2 uMood; uniform vec3 uMoodAt;
  vec3 mood(vec3 p) {
    vec3 d = p - uMoodAt; float r2 = dot(d, d); vec3 c = vec3(1., .4, .12) * uMood.x * 3.4 / (1. + .42 * r2);
    if (uMood.y > .001) { vec2 o = p.xz - vec2(${f(CX)}, ${f(CZ)}), q = (p.y < .15 || p.y > ${f(prof(6)[1])} ? p.xz * 2.1 : vec2(atan(o.x, -o.y) * 13., p.y * 2.1)) - 250., i = q; float t = uTime * .45, w = 1.;
      for (int n = 1; n < 5; n++) { float a = t * (1. - 3.5 / float(n)); i = q + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x)); w += 1. / length(vec2(q.x / (sin(i.x + a) * 200.), q.y / (cos(i.y + a) * 200.))); }
      w = pow(abs(1.17 - pow(w * .2, 1.4)), 8.);
      c += (vec3(.03, .12, .2) + vec3(.3, 1.15, 1.6) * w) * uMood.y; }
    return c;
  }`;

// Standard material + baked light + the sun through the window + sway. sun: how strongly the sun shows, wrap: leaves glow when lit from behind
export function roomMaterial(U, opts, { sun = 1.9, wrap = 0, key = '' } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...opts });
  m.onBeforeCompile = (sh) => {
    for (const k of ['uTime', 'uAct', 'uLeaves', 'uSunK', 'uBake', 'uMood', 'uMoodAt']) sh.uniforms[k] = U[k];
    sh.vertexShader = `attribute vec3 aGlow; attribute vec2 aSway; varying vec3 vGlow, vAt; uniform float uTime; uniform vec4 uAct[${ACTORS}];\n` + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow;' + SWAY.replaceAll('SWAYPOS', 'transformed') + ' vGlow *= 1. + 1.6 * near; vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    const lights = THREE.ShaderChunk.lights_fragment_begin
      .replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color *= UNROLLED_LOOP_INDEX == 0 ? ${wrap ? 'sunHere' : '(dot(geometryNormal, directLight.direction) > 0. ? sunHole(vAt) : 0.)'} * ${f(sun)} : .4; // surfaces facing away skip the work`)
      .replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * .8');
    sh.fragmentShader = 'varying vec3 vGlow, vAt; uniform float uTime, uBake;' + MOOD + SUNHOLE + '\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vGlow * mix(vec3(1.), vec3(1.15, .62, .38), min(1., uMood.x)) * uBake * diffuseColor.rgb;\n if (uMood.x + uMood.y > .001) totalEmissiveRadiance += mood(vAt) * diffuseColor.rgb;')
      .replace('#include <lights_fragment_begin>', `${wrap ? 'float sunHere = sunHole(vAt);' : ''}\n${lights}\n${wrap ? `reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .72, .42) * sunHere * ${f(wrap)};` : ''}`);
  };
  m.customProgramCacheKey = () => `xeno-room-${sun}-${wrap}-${key}`;
  return m;
}
export function glowMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute vec3 color; attribute vec2 aSway, aChan; varying vec3 vC; ${LEVEL}
      void main() { vec3 p = position; ${SWAY.replaceAll('SWAYPOS', 'p')}
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec3 n = normalize(normalMatrix * normal);
        vC = color * level(aChan) * (1. + near) * (.6 + .5 * abs(dot(n, normalize(mv.xyz)))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); ${OUT} }`,
  });
}

/* ---------- painted surfaces: each kind of thing has its own ---------- */

const tex = (c, aniso, srgb = true, repeat = true) => { const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export function fromHeight(N, h, k, aniso) { // normal map from a height field that tiles
  const c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), at = (a, b) => h[((b + N) % N) * N + ((a + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / sqrt(dx * dx + dy * dy + 1); im.data[i] = (dx * l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy * l * 0.5 + 0.5) * 255; im.data[i + 2] = (l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return tex(c, aniso, false);
}
export function wallTexture(aniso) { // smooth hide pressed with curling ferns, and leaf veins drawn faintly under the skin
  const N = 1024, c = canvas(N, N), g = c.getContext('2d'); g.fillStyle = '#d2cad6'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 70; i++) { const x = rnd() * N, y = rnd() * N, r = rr(60, 200); for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); const a = i % 2 ? '255,240,250' : '120,100,140'; q.addColorStop(0, `rgba(${a},.13)`); q.addColorStop(1, `rgba(${a},0)`); g.fillStyle = q; g.fillRect(0, 0, N, N); } }
  g.lineCap = 'round';
  const fern = (x, y, s, f) => { // drawn twice, a dark one a little lower, so it looks pressed in
    for (const [d, c1] of [[3, 'rgba(38,8,58,.34)'], [0, 'rgba(255,226,240,.5)']]) { g.save(); g.translate(x, y + d); g.scale(f * s, s); g.strokeStyle = g.fillStyle = c1; g.lineWidth = 3.4; g.beginPath(); for (let i = 0; i <= 44; i++) { const t = i / 44, a = 4.7 - t * 9.2, r = 36 * pow(1 - t, 0.8) + 2; g.lineTo(-4 + cos(a) * r, -30 + sin(a) * r); } g.stroke(); g.beginPath(); g.moveTo(-4, 6); g.quadraticCurveTo(-2, 46, 26, 74); g.stroke();
      for (let i = 0; i < 9; i++) { const t = i / 9, a = 4.7 - t * 4.6, r = 36 * pow(1 - t * 0.5, 0.8) + 6; g.save(); g.translate(-4 + cos(a + 3.14) * -r, -30 + sin(a + 3.14) * -r); g.rotate(a); g.beginPath(); g.ellipse(9, 0, 10 - t * 5, 3.6, 0.35, 0, TAU); g.fill(); g.restore(); } for (const [px, py, pr] of [[4, 34, 0.9], [15, 56, 0.6], [-9, 26, 2.4]]) { g.beginPath(); g.ellipse(px + cos(pr) * 11, py + sin(pr) * 11, 11, 4, pr, 0, TAU); g.fill(); } g.restore(); } };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const oy of [-N, 0]) { const x = (i + 0.5) * 256, y = (j + 0.5) * 256 + (i % 2) * 128 + oy; fern(x - 40, y, 1, 1); fern(x + 40, y, 1, -1); g.fillStyle = 'rgba(255,214,170,.5)'; g.beginPath(); g.arc(x, y - 78, 5, 0, TAU); g.arc(x, y + 92, 3.5, 0, TAU); g.fill(); }
  const vein = (x, y, a, w, len, d) => { for (let i = 0; i < len; i++) { const x2 = x + cos(a) * 14, y2 = y + sin(a) * 14; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.lineWidth = w; g.strokeStyle = 'rgba(255,214,214,.2)'; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x2 + ox, y2 + oy); g.stroke(); } x = x2; y = y2; a += rr(-0.16, 0.16); w *= 0.975; if (d < 3 && i % 6 === 4) vein(x, y, a + (rnd() < 0.5 ? -1 : 1) * rr(0.5, 0.9), w * 0.6, len * 0.5, d + 1); } };
  for (let i = 0; i < 4; i++) vein(N * (i + 0.5) / 4, N, -PI / 2 + rr(-0.15, 0.15), 7, 62, 0);
  return tex(c, aniso);
}
export function hornTextures(aniso) { // polished horn: long soft streaks
  const N = 256, c = canvas(N, N), g = c.getContext('2d'), h = new Float32Array(N * N), im = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const yy = abs(y - N / 2) / 40, n = fbm(x / 8 + noise(x / 32, yy + 3, 8) * 1.5, yy, 4, 32), k = (y * N + x) * 4, v = clamp(0.82 + (n - 0.47) * 0.42); h[y * N + x] = n; im.data[k] = v * 255; im.data[k + 1] = v * 247; im.data[k + 2] = v * 236; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return { map: tex(c, aniso), normal: fromHeight(N, h, 1.6, aniso) };
}
export function weaveTextures(aniso) { // thick twisted rope
  const N = 256, c = canvas(N, N), g = c.getContext('2d'), h = new Float32Array(N * N), im = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x + y) / N * 4 % 1, r = sqrt(max(0, 1 - pow(a * 2 - 1, 2))), n = noise((x + y) / 4, (x - y) / 32 + 32, 64), k = (y * N + x) * 4, v = clamp(0.42 + r * 0.5 + (n - 0.5) * 0.2); h[y * N + x] = r * 1.6 + n * 0.22; im.data[k] = v * 255; im.data[k + 1] = v * 250; im.data[k + 2] = v * 242; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return { map: tex(c, aniso), normal: fromHeight(N, h, 5, aniso) };
}
export function leafShade() { // blurry leaves, for the shadow of the vines on the window
  const N = 256, c = canvas(N, N), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.filter = 'blur(2px)';
  for (let i = 0; i < 90; i++) { const x = rnd() * N, y = rnd() * N, a = rnd() * TAU, r = rr(9, 20), v = floor(rr(110, 255)); for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.42, a, 0, TAU); g.fill(); } }
  return tex(c, 1, false);
}
export function floorTexture(aniso, soft) { // curved planks with gold inlay, the bed of the moss, and soft contact shadows
  const N = 2048, c = canvas(N, N), g = c.getContext('2d'), K = N / 15, ox = (CX + 7.5) * K, oz = (CZ + 10) * K, spin = 0.5;
  g.fillStyle = '#3a2430'; g.fillRect(0, 0, N, N);
  const pt = (r, a) => [ox + cos(a + spin * Math.log(r + 0.4)) * r * K, oz + sin(a + spin * Math.log(r + 0.4)) * r * K];
  const edges = [0.2, 2.6, 4.7, 6.25, 7.5], n = [12, 24, 36, 48], tones = ['#8d7064', '#7e6459', '#9c7d6a', '#735953', '#88695f'];
  for (let k = 0; k < 4; k++) for (let i = 0; i < n[k]; i++) {
    const a0 = (i + (k % 2) * 0.5) / n[k] * TAU, a1 = a0 + TAU / n[k]; g.beginPath(); for (let j = 0; j <= 10; j++) g.lineTo(...pt(mix(edges[k], edges[k + 1], j / 10), a0)); for (let j = 0; j <= 8; j++) g.lineTo(...pt(edges[k + 1], mix(a0, a1, j / 8))); for (let j = 10; j >= 0; j--) g.lineTo(...pt(mix(edges[k], edges[k + 1], j / 10), a1)); g.closePath();
    g.fillStyle = tones[floor(rnd() * 5)]; g.fill(); g.save(); g.clip(); { const sh = g.createLinearGradient(...pt(edges[k], a0), ...pt(edges[k], a1)), hue = rnd() < 0.5 ? '255,190,130' : '40,10,40'; sh.addColorStop(0, `rgba(${hue},.16)`); sh.addColorStop(1, `rgba(${hue},0)`); g.fillStyle = sh; g.fill(); } g.lineWidth = 13; g.strokeStyle = 'rgba(255,214,170,.17)'; g.stroke(); g.lineWidth = 7; g.strokeStyle = 'rgba(24,8,18,.9)'; g.stroke();
    const kr = mix(edges[k], edges[k + 1], rr(0.25, 0.75)), ka = mix(a0, a1, rr(0.3, 0.7)), knot = rnd() < 0.4, [kx, ky] = pt(kr, ka); if (knot) for (let q = 0; q < 5; q++) { g.lineWidth = 1.6; g.strokeStyle = `rgba(36,12,16,${0.5 - q * 0.08})`; g.beginPath(); g.ellipse(kx, ky, 3 + q * 4, 2 + q * 2.4, ka, 0, TAU); g.stroke(); }
    for (let q = 0; q < 26; q++) { const b = mix(a0, a1, rnd()); g.beginPath(); for (let j = 0; j <= 10; j++) { const r = mix(edges[k], edges[k + 1], j / 10); g.lineTo(...pt(r, b + 0.008 * sin(j * 0.8 + i) + (knot ? 0.16 / r * Math.sign(b - ka) * Math.exp(-pow((r - kr) * 5, 2)) * Math.exp(-abs(b - ka) * r * 6) : 0))); } g.lineWidth = q < 7 ? rr(3, 8) : rr(0.8, 2.4); g.strokeStyle = q % 2 ? 'rgba(40,14,20,.2)' : 'rgba(255,204,156,.13)'; g.stroke(); } g.restore();
    for (const r of [edges[k] + 0.13, edges[k + 1] - 0.13]) if (r > 0.5) for (const f of [0.18, 0.82]) { const [px, py] = pt(r, mix(a0, a1, f)); g.fillStyle = 'rgba(24,8,18,.8)'; g.beginPath(); g.arc(px, py + 1, 4.6, 0, TAU); g.fill(); g.fillStyle = '#d9a558'; g.beginPath(); g.arc(px, py, 3.2, 0, TAU); g.fill(); g.fillStyle = '#ffe2a8'; g.beginPath(); g.arc(px - 1, py - 1, 1.1, 0, TAU); g.fill(); } // brass pegs
  }
  for (const r of [4.7, 6.25]) { g.beginPath(); g.arc(ox, oz, r * K, 0, TAU); g.lineWidth = 15; g.strokeStyle = '#24101c'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#c98d42'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffdc9a'; g.stroke(); }
  const mx = floor(4.8 * K), my = floor(6.4 * K), mw = floor(5.4 * K), mh = floor(5.4 * K), im = g.getImageData(mx, my, mw, mh); // dark earth under the moss (shipmoss.js), and its shade on the planks around it
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const X = (x + mx) / K - 7.5, Z = (y + my) / K - 10, m = mossAt(X, Z); if (m <= -0.12) continue; const q = noise(x / 2.2, y / 2.2) * 0.5 + noise(x / 9, y / 9) * 0.5, s = 0.55 * smooth(-0.12, 0.02, m) + 0.45 * smooth(0, 0.05, m + (q - 0.5) * 0.06), k = (y * mw + x) * 4, v = 0.6 + q * 0.8; im.data[k] = mix(im.data[k], 34 * v, s); im.data[k + 1] = mix(im.data[k + 1], 38 * v, s); im.data[k + 2] = mix(im.data[k + 2], 38 * v, s); }
  g.putImageData(im, mx, my);
  for (const [x, z, r0, r1, a] of soft) { const X = (x + 7.5) * K, Z = (z + 10) * K, q = g.createRadialGradient(X, Z, r0 * K, X, Z, r1 * K); q.addColorStop(0, `rgba(10,3,16,${a})`); q.addColorStop(0.4, `rgba(10,3,16,${a * 0.5})`); q.addColorStop(1, 'rgba(10,3,16,0)'); g.fillStyle = q; g.fillRect(0, 0, N, N); }
  return tex(c, aniso, true, false);
}
export const mossAt = (x, z) => { const X = x * 0.92, Z = z + 1.15, a = Math.atan2(Z, X); return 1.95 + 0.22 * sin(a * 3 + 1) + 0.13 * sin(a * 7 + 2) + 0.08 * sin(a * 13) - Math.hypot(X, Z); }; // above 0 inside the patch

/* ---------- outside ---------- */

export function skyTexture() {
  const W = 768, Ht = 384, c = canvas(W, Ht), g = c.getContext('2d'), im = g.createImageData(W, Ht);
  const a = [10, 5, 26], b = [112, 40, 128], d = [255, 138, 72], e = [36, 58, 150];
  for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 9, v = y / Ht * 4.5, wx = fbm(u + 3, v + 7, 4) * 2.4, wy = fbm(u + 11, v + 2, 4) * 2.4;
    const n = fbm(u + wx, v + wy, 5), m = fbm(u * 1.6 + wy + 20, v * 1.6 + wx, 5), band = Math.exp(-pow((y / Ht - 0.44 - (x / W - 0.5) * 0.5) * 4.2, 2));
    const p = smooth(0.42, 0.8, n) * (0.15 + 0.75 * band), q = pow(smooth(0.45, 0.8, m), 1.6) * band * 1.1, s = smooth(0.35, 0.8, 1 - n) * 0.3, dark = 1 - 0.75 * smooth(0.5, 0.66, m) * smooth(0.52, 0.4, n);
    const k = (y * W + x) * 4, dz = (rnd() - 0.5) * 3;
    for (let i = 0; i < 3; i++) im.data[k + i] = clamp((a[i] + b[i] * p + d[i] * q + e[i] * s) * dark + dz, 0, 255);
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function planetTexture() {
  const W = 512, Ht = 256, c = canvas(W, Ht), g = c.getContext('2d'), im = g.createImageData(W, Ht);
  const pal = ['#5a2348', '#a8485a', '#e9935e', '#f7d3a0', '#d97a5c', '#8a3560', '#f0b27c', '#fbe6c4', '#b4546a', '#4b2150'].map((h) => new THREE.Color(h).convertLinearToSRGB());
  for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 8, v = y / Ht, w = (fbm(u, v * 14, 4, 8) - 0.5) * 0.09 + (fbm(u * 2, v * 40, 3, 16) - 0.5) * 0.035;
    const s = clamp(v + w) * (pal.length - 1), i = min(pal.length - 2, floor(s)), f = smooth(0.15, 0.85, s - i), st = 0.86 + 0.28 * noise(3, (v + w) * 60);
    const k = (y * W + x) * 4;
    im.data[k] = clamp(mix(pal[i].r, pal[i + 1].r, f) * st) * 255; im.data[k + 1] = clamp(mix(pal[i].g, pal[i + 1].g, f) * st) * 255;
    im.data[k + 2] = clamp(mix(pal[i].b, pal[i + 1].b, f) * st) * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

