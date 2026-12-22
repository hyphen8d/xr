// Chess Quest: what comes in through the glass roof. Sunset beams with dust in them, pale moonlight, or the shadows of
// rain running down the glass, all with the roof's ribs drawn on the floor (2 draw calls). And what happens in the sky
// now and then: a shooting star at night, a soft flash and distant thunder in the rain.
// Calm rules: nothing moves near the board, the light on the board never changes, and a flash is one slow swell, never a flicker.
// The colours and the way the light leans are in SKIES (outside.js); they are shared uniforms, so they slide with the time of day.
import * as THREE from 'three';
import { ROOF } from './room.js';

const WAIT = { night: [[25, 60], [120, 260]], rain: [[35, 70], [80, 170]] }; // seconds: [until the first one, between the others]
const between = ([a, b]) => a + Math.random() * (b - a);

function floorLight(uniforms) {
  const g = new THREE.RingGeometry(0.6, 6.85, 48, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0.018, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: `
      uniform sampler2D uNoise; uniform float uTime, rain, beamX, beamZ, patch_; uniform vec3 beam; varying vec3 vP;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      void main() {
        vec2 q = vP.xz + vec2(beamX, beamZ) * 6.6; float r = length(q), a = atan(q.x, q.y) * 2.8648, soft = 0.13 + 0.12 * rain; // q: where this bit of light came through the glass
        float rib = abs(fract(a + 0.5) - 0.5) / 2.8648 * r, big = step(0.5, mod(floor(a + 0.5), 2.)), l = smoothstep(${ROOF.r.toFixed(2)}, 6.3, r) * smoothstep(0.35, 0.65, r);
        l *= smoothstep(0.02, soft, rib - 0.05 * big) * smoothstep(0.02, soft, abs(r - ${(ROOF.r * 0.64).toFixed(2)})) * smoothstep(0.02, soft, abs(r - ${(ROOF.r * 0.32).toFixed(2)}));
        l *= 0.7 + 0.6 * texture2D(uNoise, q * 0.05 + uTime * 0.0015).r; // clouds passing
        if (rain > 0.01) { // the shadows of the streams on the glass, sliding outward
          float s = a * 9., h = hash(vec2(floor(s), 5.)), f = fract(r * 0.34 - uTime * (0.045 + 0.05 * h) + h * 9.); s = abs(fract(s) - 0.5 + 0.12 * sin(r * 2.3 + h * 30.));
          l *= 1. - rain * 0.45 * smoothstep(0.36, 0.06, s) * smoothstep(0., 0.7, f) * smoothstep(1., 0.9, f);
        }
        l *= smoothstep(1., 2.3, length(vP.xz - vec2(0., -0.2))); gl_FragColor = vec4(beam * l * patch_, 1.); // fades out before the table
        #include <colorspace_fragment>
      }` })); m.renderOrder = 1; return m;
}

function shafts(uniforms) { // beams from single panes down to the floor, wide sheets that always face the chair
  const panes = [[-1.5, -4.6, 0.5], [-0.5, -3.1, 0.38], [0.7, -4.9, 0.55], [1.6, -3.4, 0.42], [0.2, -5.7, 0.36]], P = [], U = [], S = [], I = []; // where on the roof (x, z) and half the width
  panes.forEach(([x, z, w], i) => { const y = ROOF.y + ROOF.h * (1 - Math.hypot(x, z) / ROOF.r), o = P.length / 3; for (const v of [0, 1]) for (const u of [-1, 1]) { P.push(x, y, z); U.push(u, v); S.push(w, i / panes.length); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('shape', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 shape; uniform float beamX, beamZ; varying vec2 vU; varying float vS; varying vec3 vW;
      void main() { vU = uv; vS = shape.y; vec3 down = vec3(beamX, 1., beamZ), p = position - down * position.y * uv.y; p += normalize(cross(down, vec3(0., 1.2, 0.5) - p)) * uv.x * shape.x * (1. + 0.35 * uv.y); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, shaft; uniform vec3 beam; varying vec2 vU; varying float vS; varying vec3 vW;
      void main() { float e = 1. - vU.x * vU.x; e *= e; float d = texture2D(uNoise, vec2(vU.x * 0.16 + vS + uTime * 0.002, vU.y * 0.8 - uTime * 0.004)).r, k = texture2D(uNoise, vec2(vS * 3.7, uTime * 0.006)).r; // d: dust hanging in the light, k: each beam slowly comes and goes
        gl_FragColor = vec4(beam * shaft * e * (0.45 + 0.9 * d) * smoothstep(0.25, 0.65, k) * smoothstep(0., 0.12, vU.y) * smoothstep(1., 0.55, vU.y) * smoothstep(0.4, 1.4, distance(vW, cameraPosition)), 1.); // thins out right in front of a camera flying through (flyby.js); every beam is further than that from the chair
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 2; return m;
}

export function createSkylight({ uniforms, sound, often = false }) { // often: ?sky=1, something every few seconds
  const star = uniforms.star.value, glare = uniforms.flashAt.value; let time = null, wait = 0, starT = -1, flashT = -1;
  const api = {
    meshes: [floorLight(uniforms), shafts(uniforms)], get busy() { return starT >= 0 || flashT >= 0; },
    now(kind) { // the test link and tools/smoke.cjs call this too
      const a = Math.random() * 1.6 - 0.8; // somewhere ahead of the chair, not behind it
      if (kind === 'star') { const s = Math.random() < 0.5 ? -1 : 1, L = 0.8 + Math.random() * 0.4; star.set(Math.sin(a) * 0.9 - s * L * 0.4, -Math.cos(a) * 0.85, s * L * 0.92, (Math.random() - 0.15) * L * 0.5); starT = 0; }
      if (kind === 'thunder') { glare.set(Math.sin(a * 1.6) * 1.1, -Math.cos(a * 1.6) * 0.9); flashT = 0; sound.thunder(2.5 + Math.random() * 2.5); }
    },
    update(dt, when) {
      if (when !== time) { time = when; if (WAIT[time]) wait = often ? 3 : between(WAIT[time][0]); }
      if (WAIT[time] && (wait -= dt) < 0) { api.now(time === 'night' ? 'star' : 'thunder'); wait = often ? 9 : between(WAIT[time][1]); }
      if (starT >= 0 && (starT += dt / 1.3) > 1) starT = -1; uniforms.starT.value = starT;
      if (flashT >= 0 && (flashT += dt) > 2.2) flashT = -1; uniforms.flash.value = flashT < 0 ? 0 : THREE.MathUtils.smoothstep(flashT, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(flashT, 0.35, 2.2));
    },
  };
  return api;
}
