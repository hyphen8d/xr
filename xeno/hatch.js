// Xeno: the round hatch in the floor that the Maker lives under, let into the moss and kept plain while shut, so Xeno and the growth ring stand out. Its blades spiral open like the ship's door, onto a pool of light
// that things rise out of (the floor itself has no hole). While it is shut, light leaks through its seams, so he can tell something is
// down there; until the Maker has been woken it shines brighter and now and then something knocks.
//   const hatch = createHatch({ scene, snd, motes, x, z })
//   hatch.open        0 shut .. 1 open (set by stations.js)
//   hatch.update(dt, { calling, live })   calling: the Maker still sleeps down there;  live: he is playing (not on the menu)
import * as THREE from 'three';

const R = 0.2, BLADES = 8, KNOCK = 13; // seconds between knocks
export function createHatch({ scene, snd, motes, x, z }) {
  const U = { uOpen: { value: 0 }, uLeak: { value: 0.4 }, uT: { value: 0 } }, m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; uniform float uOpen, uLeak, uT; vec3 light;
      vec3 hatch() {
        light = vec3(0.0); float r = length(vAt.xz), q = atan(vAt.z, vAt.x);
        if (r > ${R.toFixed(3)}) { // let into the moss: a thin horn rim like the growth ring's, then bare earth with a ragged edge
          float t = r - ${R.toFixed(3)}, rag = 0.034 + 0.006 * sin(q * 23.0) + 0.005 * sin(q * 41.0 + 1.7) + 0.003 * sin(q * 97.0); if (t > rag) discard;
          vec3 horn = mix(vec3(0.2, 0.1, 0.075), vec3(0.34, 0.2, 0.14), 0.5 + 0.5 * sin(q * 38.0 + sin(q * 9.0) * 2.0)) * smoothstep(0.0, 0.005, t); return mix(horn, vec3(0.022, 0.012, 0.01), smoothstep(0.019, 0.023, t)); }
        float A = uOpen * ${(R + 0.012).toFixed(3)};
        if (r < A) { // the pool of light it rises out of
          float w = sin(q * 3.0 + r * 26.0 - uT * 1.6) * 0.5 + 0.5, d = smoothstep(A, 0.0, r); light = mix(vec3(0.02, 0.34, 0.36), vec3(0.09, 0.03, 0.26), smoothstep(0.1, 0.9, d)) * (0.45 + 0.6 * w) + vec3(0.3, 0.9, 0.7) * smoothstep(0.018, 0.0, A - r) * 0.7; return vec3(0.004, 0.004, 0.01); }
        float k = ${BLADES}.0 / 6.28318, seam = (q - acos(clamp(A / max(r, 1e-4), 0.0, 1.0)) - r * 3.4 + uOpen * 1.2) * k, f = fract(seam), side = min(f, 1.0 - f) / k * r, rib = 0.5 + 0.5 * cos((r - f * 0.05) * 150.0);
        light = mix(vec3(1.0, 0.55, 0.2), vec3(0.25, 1.0, 0.85), 0.5 + 0.5 * sin(uT * 0.7)) * smoothstep(0.0075, 0.001, side) * uLeak * (1.0 - uOpen);
        vec3 c = mix(vec3(0.045, 0.014, 0.013), vec3(0.135, 0.05, 0.04), smoothstep(0.0, 0.7, f)) * (0.72 + 0.28 * rib) * smoothstep(0.0, 0.006, side); c += vec3(0.05, 0.022, 0.014) * smoothstep(0.86, 0.97, f); c *= mix(0.3, 1.0, smoothstep(0.0, 0.035, ${R.toFixed(3)} - r)); // the rim's shadow: they lie a little lower
        float hub = smoothstep(0.062, 0.058, r) * (1.0 - smoothstep(0.0, 0.12, uOpen)); if (hub > 0.0) { float swirl = smoothstep(0.35, 0.6, abs(fract(q / 6.28318 + r * 26.0) - 0.5) * 2.0) * step(r, 0.046), rim = step(0.052, r); c = mix(c, mix(vec3(0.03, 0.02, 0.05), vec3(0.34, 0.2, 0.09), max(swirl, rim)), hub); light = mix(light, vec3(1.0, 0.6, 0.22) * swirl * (0.08 + uLeak * 0.6), hub); }
        return c;
      }`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = hatch();').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += light;');
  };
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 44), mesh = new THREE.Mesh(lathe([[R + 0.05, 0.004], [R + 0.022, 0.006], [R + 0.016, 0.012], [R + 0.005, 0.012], [R, 0.006], [0.0001, 0.006]]), m); mesh.position.set(x, 0, z); mesh.receiveShadow = true; scene.add(mesh);
  let t = 0, knock = 5, tap = 0, flare = 0; const p = new THREE.Vector3(x, 0.03, z);
  const api = { mesh, open: 0, update(dt, { calling, live }) {
    t += dt; U.uT.value = t; U.uOpen.value = api.open; flare = Math.max(0, flare - dt * 1.8);
    if (calling && live && !api.open) { if ((knock -= dt) < 0) { knock = tap ? KNOCK : 0.3; tap = tap ? 0 : 1; flare = 1; snd.play('knock', { at: p }); motes.puff(p, { n: 10, color: 0xffb066, speed: 0.35, size: 0.016, up: 0.5, spread: 0.2 }); } } else { knock = Math.max(knock, 4); tap = 0; }
    U.uLeak.value += ((calling ? 0.8 + 0.4 * Math.sin(t * 2.2) : 0.1 + 0.05 * Math.sin(t * 1.3)) + flare * 2.5 - U.uLeak.value) * Math.min(1, dt * 9); mesh.position.y = calling ? flare * flare * 0.006 : 0;
    if (live && Math.random() < dt * (calling ? 5 : api.open > 0.1 ? 16 : 0.4)) { const q = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R * 0.9; motes.puff(p.clone().add(new THREE.Vector3(Math.sin(q) * r, 0, Math.cos(q) * r)), { n: 1, color: calling ? 0xffb066 : 0x7dffe0, speed: 0.04, size: 0.014, up: 0.35, life: 1.6, spread: 0.01 }); }
  } }; return api;
}
