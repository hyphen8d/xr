// Chess With Old Tock: what makes the hall feel lit and solid. Soft shadows under everything that stands on the floor, the
// glow the fire and the two green lamps throw round them (all one draw call), and wood grain for whatever is brown.
//   mood.glow(k)   how strong the fire's glow is now (hall.js, each frame)      mood.day(k)   less of it when the sun is on the floor
import * as THREE from 'three';
import { at } from './room.js';

const FLOOR = 0.023, FIRE = [1, 0.42, 0.13], LAMP = [1, 0.7, 0.35];
const facing = (p) => Math.atan2(-p.x, -p.z); // turned to the middle of the hall

export function createMood() {
  const pos = [], uv = [], kind = [], tint = [], index = [];
  // a flat patch, w and d from its middle to its edges. how: 0 round shadow, 1 square shadow, 2 firelight, 3 lamplight
  const patch = (x, y, z, w, d, turn, how, strength, color = [0, 0, 0]) => {
    const o = pos.length / 3, c = Math.cos(turn), s = Math.sin(turn);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + u * w * c + v * d * s, y, z - u * w * s + v * d * c); uv.push(u, v); kind.push(how, strength); tint.push(...color); }
    index.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  const shadow = (deg, r, w, d, strength, square = 1) => { const p = at(deg, r); patch(p.x, FLOOR, p.z, w, d, facing(p), square, strength); };

  // along the wall: bookshelves, clocks and cabinets, then the pillars
  for (const d of [-12.6, 27.4, -52.6, -107.4, 111.2, 120, 128.8]) shadow(d, 6.5, 0.72, 0.5, 0.75);
  shadow(12.6, 6.5, 0.76, 0.5, 0.75); shadow(52.6, 6.45, 0.8, 0.55, 0.65); shadow(-27.4, 6.5, 0.74, 0.5, 0.8); shadow(-132.6, 6.45, 0.8, 0.52, 0.75); shadow(92.6, 6.5, 0.74, 0.5, 0.8); shadow(67.4, 6.5, 0.55, 0.5, 0.75); shadow(-146, 6.5, 0.55, 0.5, 0.75); shadow(160, 6.7, 1, 0.4, 0.6);
  for (let i = 0; i < 9; i++) shadow(i * 40 + 20, 6.6, 0.58, 0.58, 0.7);
  // on the floor: armchairs, globe, telescope, reading table and chair, stool, hat stand, log basket, plants
  const hearth = at(-80, 6.3); for (const d of [-60, -100]) { const p = at(d, 4.9); patch(p.x, FLOOR, p.z, 0.68, 0.64, Math.atan2(hearth.x * 0.93 - p.x, hearth.z - p.z), 1, 0.85); }
  for (const [d, r, w, s] of [[-65.5, 5.6, 0.52, 0.6], [-119, 5.5, 0.55, 0.5], [122, 4.75, 0.68, 0.7], [50.5, 5.72, 0.34, 0.6], [172, 6.3, 0.36, 0.6], [-95.5, 6.2, 0.32, 0.75], [104.5, 6.2, 0.34, 0.75], [189, 6.4, 0.34, 0.75], [147.6, 6.2, 0.42, 0.75], [-41, 6.25, 0.34, 0.7], [80, 6.3, 0.33, 0.75]]) shadow(d, r, w, w, s, 0);
  const table = at(122, 4.75), a = facing(table), side = (p, t, x, z) => [p.x + x * Math.cos(t) + z * Math.sin(t), p.z - x * Math.sin(t) + z * Math.cos(t)];
  { const [x, z] = side(table, a, -0.72, 0.25); patch(x, FLOOR, z, 0.36, 0.36, a + 1.25, 1, 0.65); }
  // the playing table and Old Tock's stool
  patch(0, FLOOR, 0, 0.95, 0.95, 0, 0, 0.92); patch(0, FLOOR + 0.001, -0.86, 0.42, 0.42, 0, 0, 0.7);
  // the cat (cat.js)
  { const p = at(-72, 4.75); patch(p.x, FLOOR + 0.001, p.z, 0.36, 0.33, 0, 0, 0.9); }
  // light: the fire on the hearth rug, each green lamp on the table top under it and on the floor round it
  { const p = at(-80, 5); patch(p.x, FLOOR + 0.002, p.z, 2.6, 2.1, facing(p), 2, 0.42, FIRE); }
  { const [x, z] = side(table, a, -0.18, -0.1); patch(x, 0.7425, z, 0.34, 0.34, 0, 3, 1.1, LAMP); patch(table.x, FLOOR + 0.002, table.z, 1.5, 1.5, 0, 3, 0.4, LAMP); }
  { const p = at(52.6, 6.6), t = facing(p), [x, z] = side(p, t, 0.25, 0.07), q = at(52.6, 5.9); patch(x, 0.892, z, 0.24, 0.2, t, 3, 1.2, LAMP); patch(q.x, FLOOR + 0.002, q.z, 1.3, 1.1, t, 3, 0.42, LAMP); }

  const g = new THREE.BufferGeometry(), set = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); set('position', pos, 3); set('uv', uv, 2); set('kind', kind, 2); set('tint', tint, 3); g.setIndex(index);
  const u = { uFire: { value: 1 }, uDay: { value: 1 } };
  // one blend for both: a shadow takes light away (alpha), a glow adds it (no alpha)
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec2 kind; attribute vec3 tint; varying vec2 vU, vK; varying vec3 vC; void main() { vU = uv; vK = kind; vC = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uFire, uDay; varying vec2 vU, vK; varying vec3 vC;
      void main() { float r = length(vU); vec2 e = 1. - smoothstep(.45, 1., abs(vU));
        if (vK.x < 1.5) gl_FragColor = vec4(0., 0., 0., vK.y * (vK.x < .5 ? 1. - smoothstep(.15, 1., r) : e.x * e.y));
        else gl_FragColor = vec4(vC * pow(max(0., 1. - r), 1.6) * vK.y * (vK.x < 2.5 ? uFire * uDay : 1.), 0.); }` }));
  mesh.renderOrder = 1.5; mesh.name = 'mood';
  return { mesh, glow(k) { u.uFire.value = k; }, day(k) { u.uDay.value = k; } };
}

// wood grain on everything brown in a baked mesh: along the wall it runs up and down, on table tops it runs across
export function woody(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt, vUp;
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 k = vColor.rgb; float g = k.g / k.r, wood = smoothstep(.24, .3, g) * smoothstep(.62, .5, g) * smoothstep(.85, .65, k.b / k.g);
        vec2 q = abs(vUp.y) > .7 ? vAt.xz * vec2(9., 70.) : vec2(atan(vAt.x, vAt.z) * 455., vAt.y * 5.);
        diffuseColor.rgb *= mix(1., .62 + .76 * (noise2(q) * .6 + noise2(q * vec2(2.3, 2.1)) * .4), wood); }`);
  };
  return material;
}
