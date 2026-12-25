// Xeno: small made things (the Maker, hats, collars, the disc), each one mesh and one draw. A part is a plain geometry with a colour
// and a glow: 0 = matt, up to 1 = lit in its own colour, 2 = lit in the colour of Xeno's light.
//   const g = craft([[geometry, 0xff0000, 0.5], ...])     put parts together. The colour can be a function (x, y, z) -> THREE.Color,
//                                                         and a 4th entry picks the finish (KIND in finish.js), else the colour does
//   const m = craftMaterial(U, wake, grain)               one material for all of them; grain = how fine the finish is, per unit
//   at(geometry, [x, y, z], [rx, ry, rz], scale | [sx, sy, sz])     place a part
import * as THREE from 'three';
import { finishOf, wearFinish } from './finish.js';

export function at(g, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const k = Array.isArray(s) ? s : [s, s, s];
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k)));
}
export const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);

export function craft(parts) {
  const P = [], N = [], C = [], G = [], K = [];
  for (const [geo, color, glow = 0, kind = finishOf(color)] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, fn = typeof color === 'function' ? color : null, a = g.attributes.position.array, one = fn ? null : new THREE.Color(color), n = g.attributes.position.count;
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) { const c = one || fn(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); C.push(c.r, c.g, c.b); G.push(glow); K.push(kind); }
  }
  const o = new THREE.BufferGeometry(), set = (k, a, s) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
  set('position', P, 3); set('normal', N, 3); set('color', C, 3); set('glow', G, 1); set('fin', K, 1); return o;
}

export function craftMaterial(U, wake = { value: 1 }, grain = 1) { // wake 0 puts its lights out
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = U.uGlow; s.uniforms.uWake = wake; wearFinish(s, grain);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uGlow; uniform float uWake;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vGlow > 1.5 ? uGlow : diffuseColor.rgb * vGlow) * uWake;');
  };
  m.customProgramCacheKey = () => `xeno-craft-${grain}`; return m;
}
