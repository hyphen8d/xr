// Xeno: what small things are made of. One little picture holds four grains (cloth weave, leather pebbles, wood streaks, soft blotches),
// and a shader lays it over a thing from three sides, so nothing needs its own picture or any extra triangles.
//   KIND.brass ...                     the finishes
//   finishOf(color)                    the finish a colour usually means, so a brass-coloured part just comes out as brass
//   wearFinish(shader, grain)          add it to a standard material. The geometry needs a 'fin' attribute (one KIND per vertex);
//                                      grain = how many repeats of the picture per unit
//   grain(x, y, z)                     the same four grains for code that paints its own pictures, 0..1 each
import * as THREE from 'three';
import { fbm, noise } from './shipkit.js';

export const KIND = { plain: 0, horn: 1, brass: 2, cloth: 3, leather: 4, lacquer: 5, leaf: 6, moss: 7 };
const BY_COLOR = { 0xd9a441: 'brass', 0xffb066: 'brass', 0x6b3a2a: 'leather', 0x141a3c: 'leather', 0x2b2458: 'leather', 0x27346e: 'cloth', 0xf3e7cf: 'cloth', 0x8a2f6b: 'cloth', 0x9d3a7b: 'cloth', 0x8d6f86: 'horn', 0x2a2550: 'lacquer', 0x5b4aa8: 'lacquer', 0x3a2f8a: 'lacquer' };
export const finishOf = (color) => KIND[BY_COLOR[color]] || 0;

const N = 256, { min, max, sqrt, abs, sin, PI } = Math; let grains = null;
export function cells(x, y, n, seed = 0) { // distance to the nearest of n x n scattered points, and to the runner-up; tiles
  let a = 9, b = 9; const X = Math.floor(x), Y = Math.floor(y);
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = X + i, cy = Y + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n, h = sin(wx * 127.1 + wy * 311.7 + seed) * 43758.5453, k = h - Math.floor(h), k2 = (h * 7.3) - Math.floor(h * 7.3), d = Math.hypot(cx + 0.15 + 0.7 * k - x, cy + 0.15 + 0.7 * k2 - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return [a, b];
}
export function grainTexture() {
  if (grains) return grains; const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * 16, v = y / N * 16, over = (Math.floor(u) + Math.floor(v)) % 2, t = (over ? v : u) % 1, s = (over ? u : v) % 1, k = (y * N + x) * 4;
    const [a, b] = cells(x / N * 10, y / N * 10, 10);
    d[k] = 255 * sqrt(max(0, sin(t * PI))) * (0.45 + 0.55 * sin(s * PI)) * (0.85 + 0.3 * (noise(x / 2, y / 2) - 0.5));
    d[k + 1] = 255 * min(1, (b - a) * 1.9);
    d[k + 2] = 255 * min(1, max(0, 0.5 + 1.5 * (fbm(x / 8 + noise(x / 32, abs(y - N / 2) / 40, 8) * 1.5, abs(y - N / 2) / 40, 4, 32) - 0.47)));
    d[k + 3] = 255 * min(1, max(0, 0.5 + 1.6 * (fbm(x / 32, y / 32, 5, 8) - 0.48)));
  }
  grains = new THREE.DataTexture(d, N, N); grains.wrapS = grains.wrapT = THREE.RepeatWrapping; grains.magFilter = THREE.LinearFilter; grains.minFilter = THREE.LinearMipmapLinearFilter; grains.generateMipmaps = true; grains.anisotropy = 2; grains.needsUpdate = true; return grains;
}

export function grain(x, y, z, out = [0, 0, 0, 0]) {
  const d = grainTexture().image.data, a = x * x * x * x, b = y * y * y * y, c = z * z * z * z, l = a + b + c || 1, X = Math.floor(x * N) & 255, Y = Math.floor(y * N) & 255, Z = Math.floor(z * N) & 255, i = (Y * N + Z) * 4, j = (Z * N + X) * 4, k = (Y * N + X) * 4;
  for (let q = 0; q < 4; q++) out[q] = (d[i + q] * a + d[j + q] * b + d[k + q] * c) / (255 * l); return out;
}

export function wearFinish(s, grain = 1) {
  s.uniforms.uGrain = { value: grainTexture() };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fin; varying float vFin; varying vec3 vP, vPn;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFin = fin; vP = position * ${grain.toFixed(3)}; vPn = normal;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uGrain; uniform mat3 normalMatrix; varying float vFin; varying vec3 vP, vPn;`)
    .replace('void main() {', `void main() { vec3 w = abs(normalize(vPn)); w = pow(w, vec3(4.)); w /= w.x + w.y + w.z; vec4 gr = texture2D(uGrain, vP.zy) * w.x + texture2D(uGrain, vP.xz) * w.y + texture2D(uGrain, vP.xy) * w.z; float grR = 1., grM = -1.; vec4 grH = vec4(0.); // grH: how deep each grain goes`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float f = floor(vFin + .5); vec3 c = diffuseColor.rgb; float m = gr.a - .5;
        if (f < .5) { c *= 1. + .35 * m; grH.a = .25; }
        else if (f < 1.5) { c *= .62 + .72 * gr.b; c = mix(c, c * vec3(1.15, .95, .8), gr.a); grH.b = .3; grR = .8 + .5 * (1. - gr.b); }
        else if (f < 2.5) { c *= 1.15 + .25 * gr.g; c = mix(c, c * vec3(.6, .48, .45), smoothstep(0., -.4, m) * .8); grH.g = .1; grM = .7; grR = .7 + .5 * gr.a; }
        else if (f < 3.5) { c *= .5 + .75 * gr.r; c *= 1. + .25 * m; grH.r = .35; grR = 2.2; grM = 0.; }
        else if (f < 4.5) { c *= .65 + .42 * gr.g; c *= 1. + .5 * m; grH.g = .3; grR = 1.5; grM = 0.; }
        else if (f < 5.5) { c = mix(c * (.6 + .8 * gr.a), c * vec3(1.9, 1.1, 1.5), smoothstep(.5, .85, gr.a) * .7); float ln = smoothstep(.13, .03, gr.g) * smoothstep(.5, .62, gr.a); c = mix(c, vec3(.95, .6, .26), ln * .8); grR = .55 + .3 * gr.a; }
        else if (f > 6.5) { vec4 fz = texture2D(uGrain, vP.zy * 3.) * w.x + texture2D(uGrain, vP.xz * 3.) * w.y + texture2D(uGrain, vP.xy * 3.) * w.z; c *= .55 + .9 * fz.a; c *= 1. + .5 * m; grH.a = .3; grR = 3.; grM = 0.; }
        else { c *= .8 + .4 * gr.b; c *= 1. + .3 * m; grH.b = .2; }
        diffuseColor.rgb = c; }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * grR, .12, 1.);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (grM >= 0.) metalnessFactor = grM;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { bool ax = w.x > w.y && w.x > w.z, ay = !ax && w.y > w.z; vec2 q = ax ? vP.zy : ay ? vP.xz : vP.xy; if (vFin > 6.5) q *= 3.; const float E = 1.5 / 256.; // the slope of the grain on the side that faces us most
        float h0 = dot(texture2D(uGrain, q), grH); vec2 g = vec2(dot(texture2D(uGrain, q + vec2(E, 0.)), grH), dot(texture2D(uGrain, q + vec2(0., E)), grH)) - h0; g *= 5. * clamp(max(w.x, max(w.y, w.z)) * 2. - .8, 0., 1.);
        vec3 t = normalMatrix * (ax ? vec3(0., g.y, g.x) : ay ? vec3(g.x, 0., g.y) : vec3(g.x, g.y, 0.)); t *= 1. / max(1e-6, length(normalMatrix * vec3(.577))); normal = normalize(normal - t + normal * dot(t, normal));
        if (vFin > 6.5) { float rim = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.); diffuseColor.rgb *= 1. + .9 * rim * rim; } } // moss is fuzzy: its edges catch the light`);
}
