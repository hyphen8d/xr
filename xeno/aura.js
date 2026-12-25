// Xeno: the light that spills out of things. A pool of it on the ground under Xeno, a soft haze round its body, and small ones
// round ripe fruit and the crystal on its tail. All of them in one draw call: flat quads that only add light.
//   const aura = createAura({ scene, U, rig, things, ground, pad })    pad() = { x, z, r, y } the cushion it sits on
//   aura.update(time, on)      on: false while Xeno isn't there (the fruit still glows)
//   aura.lit                   0..1 how full of light its body is right now;  ship.react() dims the room by it
import * as THREE from 'three';

const N = 9, POOL = 0, HAZE = 1; // POOL lies flat, HAZE turns to face him
export function createAura({ scene, U, rig, things, ground, pad }) {
  const g = new THREE.InstancedBufferGeometry(), attr = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = attr(), tint = attr(), edge = attr(); g.setAttribute('aAt', at); g.setAttribute('aTint', tint); g.setAttribute('aEdge', edge); // where and how big; colour and kind; the circle a pool stays inside, or the floor a haze fades out at
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: `attribute vec4 aAt, aTint, aEdge; varying vec2 vQ; varying vec3 vC, vW; varying vec4 vE; varying float vK;
      void main() { vQ = position.xy; vC = aTint.rgb; vK = aTint.w; vE = aEdge; vec3 w = aAt.xyz;
        if (vK < .5) w.xz += vQ * aAt.w; else { vec3 z = normalize(cameraPosition - w), x = normalize(vec3(z.z, 0., -z.x)); w += (x * vQ.x + cross(z, x) * vQ.y - z * .38) * aAt.w; } // a haze sits just behind what it belongs to, so nothing is cut in half by it
       
        vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        if (vK < .5 && w.y < .03) { vec4 q = projectionMatrix * viewMatrix * vec4(w + normalize(cameraPosition - w) * .07, 1.); gl_Position.z = q.z / q.w * gl_Position.w; } } // on the floor it also lights the tops of the moss`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC, vW; varying vec4 vE; varying float vK;
      void main() { float d = length(vQ); if (d > 1.) discard; float f = 1. - d, k = vK < .5 ? f * f * (3. - 2. * f) : f * f * f;
        if (vK < .5) { if (vE.z > 0.) k *= smoothstep(vE.z, vE.z * .9, length(vW.xz - vE.xy)); } else k *= smoothstep(vE.x, vE.x + vE.y, vW.y);
        gl_FragColor = vec4(vC * k, 1.);
        #include <colorspace_fragment>
      }` })); m.name = 'aura'; m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
  const c = new THREE.Color(), b = new THREE.Vector3(); let n = 0;
  const put = (kind, x, y, z, size, k, e0 = 0, e1 = 0, e2 = 0) => { if (n >= N || k < 0.01) return; at.setXYZW(n, x, y, z, size); tint.setXYZW(n, c.r * k, c.g * k, c.b * k, kind); edge.setXYZW(n, e0, e1, e2, 0); n++; };
  const api = { mesh: m, lit: 0, update(time, on) {
    n = 0; const L = U.uLit.value, S = U.uSpread.value; api.lit = on ? Math.min(1, Math.max(L.x, L.y, S.z * Math.min(1, S.y / 1.6))) : 0;
    if (on) {
      const s = rig.size, p = rig.pos, y = ground(p.x, p.z), up = Math.max(0, p.y - y), beat = 0.92 + 0.08 * Math.sin(time * 2.2), k = (0.1 + 0.9 * api.lit) * beat, P = pad(), onPad = y > 0.02; c.copy(U.uGlow.value).lerp(U.uLitColor.value, api.lit > 0.02 ? 0.5 : 0);
      const far = 1 / (1 + up * 1.5); if (onPad) put(POOL, p.x, y + 0.02, p.z, s * 1.5 * (1 + up), 0.5 * k * far, P.x, P.z, P.r);
      put(POOL, p.x, 0.016, p.z, (onPad ? 0.75 : 0.35) + s * 1.9 + up * 0.5, (onPad ? 0.2 : 0.38) * api.lit * beat * far); // and on down to the floor
      b.copy(rig.head).lerp(p, 0.45); put(HAZE, b.x, b.y, b.z, 0.12 + s * 1.7, 0.3 * k, y, s * 0.6);
      const bud = rig.bud; if (bud?.mesh.visible) { bud.pos(b); c.copy(bud.mesh.material.color); put(HAZE, b.x, b.y, b.z, 0.05 + bud.size * 3, 0.42 * beat, -9, 1); }
    }
    for (const o of things.items) if (o.kind === 'fruit' && o.scale > 0.05) { c.set(o.color); put(HAZE, o.pos.x, o.pos.y, o.pos.z, o.r * 3.4 * o.scale, 0.5 + 0.12 * Math.sin(time * 1.8 + o.slot * 2), -9, 1); }
    g.instanceCount = n; m.visible = n > 0; at.needsUpdate = tint.needsUpdate = edge.needsUpdate = true;
  } };
  return api;
}
