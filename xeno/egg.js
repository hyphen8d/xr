// Xeno: the egg. Warm it with your hands and it wakes up: light grows in its veins, it wobbles, cracks, and opens.
//   const egg = createEgg({ scene, U, motes, snd, onHatch })
//   egg.at(x, y, z)   egg.update(dt, time, hands, buzz)   egg.warm 0..1   egg.done
import * as THREE from 'three';
export const EGG_R = 0.16;
export function createEgg({ scene, U, motes, snd, onHatch }) {
  // the shell is cut into pieces ahead of time: every triangle belongs to the nearest of 16 seeds
  let g = new THREE.SphereGeometry(1, 40, 30); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y > 0 ? 1 - y * 0.2 : 1; p.setXYZ(i, p.getX(i) * EGG_R * k, y * EGG_R * 1.32, p.getZ(i) * EGG_R * k); } } g.computeVertexNormals(); g = g.toNonIndexed();
  const seeds = Array.from({ length: 16 }, (_, i) => { const y = 1 - (i + 0.5) / 8, r = Math.sqrt(1 - y * y), a = i * 2.4 + Math.sin(i * 9) * 0.5; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
  const P = g.attributes.position, n = P.count, S = new Float32Array(n * 3), E = new Float32Array(n), v = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) { const c = new THREE.Vector3(); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, i + k)); c.y /= 1.3; c.normalize(); const own = seeds.reduce((b, s) => s.dot(c) > b.dot(c) ? s : b); for (let k = 0; k < 3; k++) S.set([own.x, own.y, own.z], (i + k) * 3); }
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); v.y /= 1.3; v.normalize(); const d = seeds.map(s => s.dot(v)).sort((a, b) => b - a); E[i] = THREE.MathUtils.clamp(1 - (d[0] - d[1]) * 14, 0, 1); }
  g.setAttribute('seed', new THREE.BufferAttribute(S, 3)); g.setAttribute('edge', new THREE.BufferAttribute(E, 1));
  const u = { uWarm: { value: 0 }, uOpen: { value: 0 }, uCrack: { value: 0 }, uGlow: U.uGlow, uTime: U.uTime };
  const m = new THREE.MeshStandardMaterial({ color: 0x3b2f78, roughness: 0.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 seed; attribute float edge; varying float vE; varying vec3 vO; varying float vK; uniform float uOpen;').replace('#include <begin_vertex>', `float k = fract(sin(dot(seed, vec3(12.9, 78.2, 37.7))) * 43758.5); vec3 mid = seed * vec3(${EGG_R}, ${EGG_R * 1.3}, ${EGG_R}); float t = uOpen; vec3 transformed = mid + (position - mid) * max(0.0, 1.0 - t * 0.75) + seed * t * (0.5 + k * 0.5) + vec3(0.0, t * 0.5 - t * t * 0.9, 0.0); vE = edge; vO = position; vK = k;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vE; varying vec3 vO; varying float vK; uniform float uWarm, uCrack, uTime, uOpen; uniform vec3 uGlow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uOpen > 0.0 && uOpen > 0.75 + vK * 0.25) discard; vec3 pp = vO * 26.0; float sp = sin(pp.x + sin(pp.y * 1.3)) * sin(pp.y * 1.1 + sin(pp.z)) * sin(pp.z + sin(pp.x * 0.7)); float dots = smoothstep(0.25, 0.4, sp); diffuseColor.rgb = mix(mix(vec3(0.05, 0.05, 0.2), vec3(0.16, 0.42, 0.55), smoothstep(-0.2, 0.22, vO.y)), vec3(0.35, 0.95, 0.85), dots * 0.55);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float vein = pow(1.0 - abs(sin(pp.x * 0.35 + sin(pp.y * 0.5 + uTime * 0.2) * 1.4 + sin(pp.z * 0.6))), 9.0); float beat = 0.6 + 0.4 * pow(0.5 + 0.5 * sin(uTime * (2.4 + uWarm * 5.0)), 3.0);
        totalEmissiveRadiance += uGlow * (dots * 0.25 + vein * (0.25 + 1.1 * uWarm)) * beat + uGlow * uWarm * uWarm * 0.35 * beat; float line = smoothstep(0.55, 0.95, vE) * step(vK, uCrack); totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.9, 1.0, 0.95) + uGlow, line); if (!gl_FrontFacing) totalEmissiveRadiance = uGlow * 0.7;`); };
  const mesh = new THREE.Mesh(g, m), root = new THREE.Group(); mesh.position.y = EGG_R * 1.25; root.add(mesh); scene.add(root); const mid = new THREE.Vector3(); let open = -1, shake = 0, step = 0, beat = 0;
  const api = { root, warm: 0, done: false, touching: false, mid, at(x, y, z) { root.position.set(x, y, z); }, remove() { scene.remove(root); g.dispose(); m.dispose(); },
    update(dt, time, hands, buzz) {
      mid.copy(root.position); mid.y += EGG_R * 1.25;
      if (open >= 0) { open += dt / 1.3; u.uOpen.value = open; if (open >= 1) api.done = true; return; }
      let heat = 0; for (const h of hands) { if (!h.on) continue; const d = Math.min(...h.points.map(p => p.distanceTo(mid))); const k = THREE.MathUtils.smoothstep(EGG_R + 0.17 - d, 0, 0.12); heat += k; if (k > 0.3) { buzz(h, 0.08 + api.warm * 0.25, 20); if (Math.random() < dt * 14 * k) motes.puff(h.points[1 + (Math.random() * 3 | 0)], { n: 1, speed: 0.12, size: 0.014, life: 0.9, color: U.uGlow.value }); } }
      api.touching = heat > 0.2; api.warm = Math.min(1, api.warm + dt * Math.min(heat, 1.5) * 0.085); u.uWarm.value += (Math.max(api.warm, api.touching ? 0.25 : 0) - u.uWarm.value) * Math.min(1, dt * 3);
      beat -= dt * (0.5 + api.warm * 1.6); if (beat < 0) { beat = 1; shake = 0.25 + api.warm; snd.play(api.warm > 0.15 ? 'eggWobble' : 'eggTap', { at: mid, power: 0.3 + api.warm * 0.6 }); }
      const s = api.warm > 0.85 ? 3 : api.warm > 0.6 ? 2 : api.warm > 0.35 ? 1 : 0; if (s > step) { step = s; u.uCrack.value = [0, 0.3, 0.65, 1][s]; shake = 1.6; snd.play('eggCrack', { at: mid, power: 0.4 + s * 0.2 }); motes.puff(mid, { n: 14, speed: 0.5, spread: EGG_R, size: 0.016, color: U.uGlow.value }); for (const h of hands) buzz(h, 0.7, 60); }
      shake *= Math.exp(-dt * 3); root.rotation.set(Math.sin(time * 23) * 0.05 * shake, 0, Math.sin(time * 19 + 1) * 0.09 * shake);
      if (api.warm >= 1) { open = 0; root.rotation.set(0, 0, 0); snd.play('hatch', { at: mid }); motes.puff(mid, { n: 70, speed: 1.1, spread: 0.1, size: 0.03, life: 1.6, color: U.uGlow.value }); for (const h of hands) buzz(h, 1, 250); onHatch(); }
    } };
  return api;
}
