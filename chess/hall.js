// Chess Quest: the hall as one thing. Builds it, runs what moves (fire, dust, clouds, clocks), and keeps the player's
// choices: the time of day and how loud each background sound is. Nothing here moves the camera.
//   hall.TIMES, hall.time ('auto', 'day' or 'night', what was picked), hall.shown ('day' or 'night'), hall.setTime('night')      hall.SOUNDS, hall.volume('music'), hall.setVolume('music', 0..4)
import * as THREE from 'three';
import { buildRoom, LANTERNS, at } from './room.js';
import { furnish } from './furnish.js';
import { createOutside, noiseTexture, SKIES } from './outside.js';
import { createSkylight } from './skylight.js';
import { createAmbience } from './ambience.js';
import { createMood } from './mood.js';
import { createCat } from './cat.js';
import { canvasTexture, merge, seeded } from './kit.js';
import { Save } from './save.js';
import { isNight } from '../pond/daynight.js'; // Auto: day or night by this device's own clock, the same way as Blossom Pond

const TIMES = [['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']], SOUNDS = [['clocks', 'Clocks'], ['music', 'Music']];
const FIRST = { time: 'auto', clocks: 1, music: 2 };

function flames(noise) { // two flat sheets of fire, one behind the other
  const o = new THREE.Object3D(), parts = [[0.12, 0.92, 0], [-0.06, 0.8, 0.5]].map(([z, w, c]) => { o.position.copy(at(-80, 6.62 - z, 0.47)); o.lookAt(0, 0.47, 0); o.updateMatrix(); return { g: new THREE.PlaneGeometry(w, 0.78), color: new THREE.Color(c, 0, 0), matrix: o.matrix.clone() }; });
  const u = { uTime: { value: 0 }, uNoise: { value: noise }, uFlare: { value: 0 } };
  const m = new THREE.Mesh(merge(parts), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 color; varying vec2 vU; varying float vS; void main() { vU = uv; vS = color.r; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uFlare; uniform sampler2D uNoise; varying vec2 vU; varying float vS;
      void main() { float t = uTime * 0.42 + vS * 5.; float n = texture2D(uNoise, vec2(vU.x * 0.55 + vS, vU.y * 0.34 - t)).r * 0.6 + texture2D(uNoise, vec2(vU.x * 1.3 - vS, vU.y * 0.8 - t * 1.7)).r * 0.4; float x = abs(vU.x - 0.5 + (n - 0.5) * 0.3 * vU.y) * 2.;
        float f = n * 1.5 + 0.28 + uFlare * 0.55 - vU.y * 1.25 - x * x * 0.95; f *= smoothstep(0., 0.08, vU.y); float a = smoothstep(0.06, 0.5, f); gl_FragColor = vec4(mix(vec3(0.9, 0.12, 0.01), vec3(1.6, 0.85, 0.22), smoothstep(0.2, 0.8, f)) * a * (1. + uFlare * 0.8), a);
        #include <colorspace_fragment>
      }` })); m.renderOrder = 2; return { m, u };
}
function motes() { // dust drifting in the lamplight: never between you and the board
  const n = 170, r = seeded(9), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const v = at(r() * 360, 1.7 + r() * 3.9, 0.4 + r() * 3.2); v.toArray(p, i * 3); s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const u = { uTime: { value: 0 }, uH: { value: 900 }, uAmt: { value: 1 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime, uH; varying float vA; void main() { vec3 p = position; float t = uTime * 0.12 + seed * 60.; p += vec3(sin(t), sin(t * 0.7 + 2.) * 0.6, cos(t * 0.8)) * 0.28; vec4 v = modelViewMatrix * vec4(p, 1.); vA = 0.35 + 0.35 * sin(uTime * 0.5 + seed * 40.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((0.005 + 0.006 * seed) * projectionMatrix[1][1] * uH * 0.5 / -v.z, 1.5, 9.); }`,
    fragmentShader: 'uniform float uAmt; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1., 0.82, 0.55) * vA * uAmt * smoothstep(0.5, 0.1, d), 1.); }' })); m.frustumCulled = false; m.renderOrder = 3; return { m, u };
}
function halos() { // soft glows round the lanterns and the fire, one draw call
  const tex = canvasTexture(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.12, 'rgba(255,255,255,.55)'); k.addColorStop(0.4, 'rgba(255,255,255,.14)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = k; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), LANTERNS.length + 1), o = new THREE.Object3D();
  LANTERNS.forEach((p, i) => { o.position.copy(p).multiplyScalar(0.975); o.position.y = p.y; o.lookAt(0, 1.4, 0); o.scale.setScalar(1.15); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); o.position.copy(at(-80, 5.95, 0.5)); o.lookAt(0, 0.8, 0); o.scale.set(3, 2, 1); o.updateMatrix(); m.setMatrixAt(LANTERNS.length, o.matrix); m.frustumCulled = false; m.renderOrder = 4; return m;
}

export function createHall({ scene, renderer, time = null, often = false }) {
  const root = new THREE.Group(); scene.add(root); scene.background = new THREE.Color(0x1a1730); scene.fog = new THREE.Fog(0x2a2038, 6, 26);
  const hemi = new THREE.HemisphereLight(0xdcd4ff, 0x5c4a44, 1.6), key = new THREE.DirectionalLight(0xffecd2, 2.0), rim = new THREE.DirectionalLight(0xff9a62, 0.9); key.position.set(-1.2, 3.2, 1.6); rim.position.set(2, 1.4, -2.4); scene.add(hemi, key, rim);
  const things = furnish(buildRoom(scene, root), root), noise = noiseTexture(), out = createOutside(noise), fire = flames(noise), dust = motes(), glows = halos(), mood = createMood(), cat = createCat(); root.add(out.mesh, out.roof, fire.m, dust.m, glows, mood.mesh, cat.mesh);
  const sound = createAmbience({ clock: things.clock }), saved = Save.json('hall', null), set = { ...FIRST, ...(saved && typeof saved === 'object' ? saved : {}) }; if (time) set.time = time; if (!TIMES.some(([id]) => id === set.time)) set.time = 'auto';
  const wanted = () => (isNight(set.time) ? 'night' : 'day'); let shown = wanted(), look = 0; // look: seconds until Auto checks the clock again
  const sky = createSkylight({ uniforms: out.uniforms, often }); root.add(...sky.meshes);
  for (const [k] of SOUNDS) set[k] = Math.max(0, Math.min(4, Math.round(+set[k]) || 0)); // whatever was saved, stay in range

  // the time of day: every colour and number slides from where it is to where it should be
  const now = {}; for (const [k, v] of Object.entries(SKIES[shown])) now[k] = v.isColor ? v.clone() : v; let left = 1, pace = 2.2, t = 0, dim = 0, lift = 0, flare = 0, staged = false; const c = new THREE.Color(), head = new THREE.Vector3();
  function paint(k) {
    const to = SKIES[shown]; for (const n in to) { if (to[n].isColor) now[n].lerp(to[n], k); else now[n] += (to[n] - now[n]) * k; const u = out.uniforms[n]; if (u) { if (to[n].isColor) u.value.copy(now[n]); else u.value = now[n]; } }
    hemi.color.copy(now.hemiSky); hemi.groundColor.copy(now.hemiGround); hemi.intensity = now.hemi; rim.color.copy(now.rim); rim.intensity = now.rimI; key.intensity = now.key; dust.u.uAmt.value = 0.35 + now.lamp * 0.35;
    for (let i = 0; i < LANTERNS.length; i++) glows.setColorAt(i, c.setRGB(1, 0.62, 0.27).multiplyScalar(now.lamp)); glows.instanceColor.needsUpdate = true;
  }
  function play() { // the lights during a celebration, on top of the time of day
    const k = 1 - 0.86 * dim, b = 1 + 0.22 * lift; hemi.intensity = now.hemi * k * b; key.intensity = now.key * (1 - 0.5 * dim) * b; rim.intensity = now.rimI * k; scene.environmentIntensity = 0.55 * (1 - 0.5 * dim); dust.u.uAmt.value = (0.35 + now.lamp * 0.35) * k;
    for (let i = 0; i < LANTERNS.length; i++) glows.setColorAt(i, c.setRGB(1, 0.62, 0.27).multiplyScalar(now.lamp * (1 - 0.8 * dim) * (1 + 0.9 * lift))); fire.u.uFlare.value = flare; for (const n of ['patch_', 'shaft']) out.uniforms[n].value = now[n] * (1 - 0.8 * dim); staged = dim + lift + flare > 0;
  }
  paint(1); left = 0; for (const [k] of SOUNDS) sound.level(k, set[k]); sound.time(shown);
  function turn(secs, k) { const to = wanted(); if (to === shown) return; shown = to; left = secs; pace = k; sound.time(shown); }
  return {
    // celebrate.js: dim 0..1 darkens the hall, lift 0..1 brightens it, flare 0..1 makes the fire leap. All 0 = as usual. pop(0..1): the cuckoo
    stage(d, l, f) { dim = d; lift = l; flare = f; staged ||= d + l + f > 0; }, pop: things.pop, clocks: things.clocks, cuckoo: things.cuckoo,
    root, TIMES, SOUNDS, sound, sky,
    get time() { return set.time; }, get shown() { return shown; },
    setTime(id) { if (!TIMES.some(t => t[0] === id) || id === set.time) return; set.time = id; turn(3, 2.2); Save.set('hall', set); },
    volume: (k) => set[k],
    setVolume(k, n) { if (!SOUNDS.some(s => s[0] === k)) return; set[k] = Math.max(0, Math.min(4, Math.round(n))); sound.level(k, set[k]); Save.set('hall', set); },
    update(dt, camera) {
      t += dt; if (set.time === 'auto' && (look -= dt) < 0) { look = 20; turn(45, 0.1); } // dusk or dawn while you play: the light changes slowly
      if (left > 0) { left -= dt; paint(left <= 0 ? 1 : Math.min(1, dt * pace)); } if (staged) play();
      out.uniforms.uTime.value = fire.u.uTime.value = dust.u.uTime.value = t; dust.u.uH.value = renderer.xr.isPresenting ? 1760 : renderer.domElement.height; things.update(); sky.update(dt, shown); cat.update(t); things.plants.update(t);
      const f = 0.42 + 0.05 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 11.9 + 1) + 0.03 * Math.sin(t * 3.1); glows.setColorAt(LANTERNS.length, c.setRGB(1, 0.42, 0.12).multiplyScalar(f * (1 + flare * 1.6))); mood.glow(f / 0.42 * (1 + flare)); mood.day(1 - 0.65 * Math.max(0, Math.min(1, (now.patch_ - 0.15) / 0.05))); // less glow when the sunset is on the rug already glows.instanceColor.needsUpdate = true;
      sound.update(camera, camera.getWorldPosition(head));
    },
  };
}
