// KAIJU STOMP: your monster's shadow on the city .
// No shadow maps, no extra draw calls, no render targets: the body is described by a handful of
// spheres (hips, belly, chest, legs, feet, tail) and every city material gets a few lines of shader
// that ask "does the ray from this pixel towards the sun pass through one of those spheres?".
// Because it is a real ray test it lands correctly on the street, on rooftops and down building walls.
// Pixels far from the monster skip the loop after one bounding-sphere test.
import * as THREE from 'three';

const N = 16; // caster spheres
const U = {
  uBS: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // xyz centre (world), w radius
  uBSBound: { value: new THREE.Vector4(0, -999, 0, 0) },
  uBSSun: { value: new THREE.Vector3(0, 1, 0) },
  uBSDark: { value: 0.5 },
};

// world position from mvPosition, so it also works after other patches (wobble.js) rewrote project_vertex
const VERT = `
  vBSW = inverse(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);`;
const FRAG = `
{
  // soft shadow from the monster's spheres along the sun direction
  vec3 L = uBSSun; float sh = 0.0;
  vec3 cp = uBSBound.xyz - vBSW; float t = dot(cp, L);
  if (t > -uBSBound.w && length(cp - t * L) < uBSBound.w * 1.3) {
    for (int i = 0; i < ${N}; i++) {
      vec4 s = uBS[i]; if (s.w <= 0.0) continue;
      vec3 c = s.xyz - vBSW; float tt = dot(c, L);
      if (tt <= 0.0) continue;
      float d = length(c - tt * L);
      float soft = s.w * 0.3 + tt * 0.06; // further from the caster = blurrier
      sh = max(sh, 1.0 - smoothstep(s.w - soft, s.w + soft, d));
    }
  }
  outgoingLight *= 1.0 - uBSDark * sh;
}
#include <opaque_fragment>`;

function patch(mat) {
  if (mat.userData.bodyShadow || mat.transparent || !mat.isMeshLambertMaterial) return;
  mat.userData.bodyShadow = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vBSW;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>' + VERT);
    sh.fragmentShader = `uniform vec4 uBS[${N}];\nuniform vec4 uBSBound;\nuniform vec3 uBSSun;\nuniform float uBSDark;\nvarying vec3 vBSW;\n` +
      sh.fragmentShader.replace('#include <opaque_fragment>', FRAG);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '+bodyshadow';
  mat.needsUpdate = true;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export function createBodyShadow(scene, rig, { tilt = 0.6, behind = true } = {}) {
  const skip = new Set();
  let scanT = 0, sun = null;
  function scan() {
    skip.clear(); rig.root.traverse((o) => { if (o.material) skip.add(o.material); });
    scene.traverse((o) => {
      if (!sun && o.isDirectionalLight) sun = o;
      if (!o.isMesh || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!skip.has(m)) patch(m);
    });
  }
  const put = (i, obj, local, r) => {
    obj.localToWorld(_v.copy(local));
    U.uBS.value[i].set(_v.x, _v.y, _v.z, r);
  };
  return {
    update(dt, on = true) {
      scanT -= dt; if (scanT <= 0) { scan(); scanT = 2; }
      if (!on || !rig.parts) { U.uBSBound.value.w = 0; return; }
      // light: a 'sun' behind your shoulders, tilted from straight up, so your shadow always falls
      // in front of you where you can see it (or the real sun direction with behind: false)
      if (behind) {
        const y = rig.yaw; // the rig faces -z rotated by yaw; behind is +z
        U.uBSSun.value.set(Math.sin(y) * Math.sin(tilt), Math.cos(tilt), Math.cos(y) * Math.sin(tilt)).normalize();
      } else if (sun) U.uBSSun.value.subVectors(sun.position, sun.target.position).normalize();
      const k = rig.k, S = U.uBS.value; let i = 0;
      const t = rig.torso;
      put(i++, t, _w.set(0, 0, 0.05), 0.26 * k);
      put(i++, t, _w.set(0, 0.25, 0.05), 0.24 * k);
      put(i++, t, _w.set(0, 0.46, 0.09), 0.21 * k);
      for (const th of rig.thighs) put(i++, th, _w.set(0, -0.18, 0), 0.12 * k);
      for (const sn of rig.shins) put(i++, sn, _w.set(0, -0.18, 0), 0.095 * k);
      for (const f of rig.footMeshes) put(i++, f, _w.set(0, 0.07, -0.06), 0.13 * k);
      for (let j = 0; j < rig.tailSegs.length && i < N; j++) put(i++, rig.tailSegs[j], _w.set(0, 0, 0.1), (0.135 - j * 0.0125) * k * 1.05);
      while (i < N) S[i++].w = 0;
      rig.root.getWorldPosition(_v);
      U.uBSBound.value.set(_v.x, _v.y + 0.6 * k, _v.z, 1.3 * k);
    },
    uniforms: U,
  };
}
