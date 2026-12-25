// Xeno: small made things (the Maker, hats, collars, the disc), each one mesh and one draw. A part is a plain geometry with a colour
// and a glow: 0 = matt, up to 1 = lit in its own colour, 2 = lit in the colour of Xeno's light.
//   const g = craft([[geometry, 0xff0000, 0.5], ...])     put parts together
//   const m = craftMaterial(U)                            one material for all of them
//   at(geometry, [x, y, z], [rx, ry, rz], scale | [sx, sy, sz])     place a part
import * as THREE from 'three';

export function at(g, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const k = Array.isArray(s) ? s : [s, s, s];
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k)));
}
export const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);

export function craft(parts) {
  const P = [], N = [], C = [], G = [];
  for (const [geo, color, glow = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count;
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) { C.push(c.r, c.g, c.b); G.push(glow); }
  }
  const o = new THREE.BufferGeometry(), set = (k, a, s) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
  set('position', P, 3); set('normal', N, 3); set('color', C, 3); set('glow', G, 1); return o;
}

export function craftMaterial(U, wake = { value: 1 }) { // wake 0 puts its lights out
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = U.uGlow; s.uniforms.uWake = wake;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uGlow; uniform float uWake;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vGlow > 1.5 ? uGlow : diffuseColor.rgb * vGlow) * uWake;');
  };
  return m;
}
