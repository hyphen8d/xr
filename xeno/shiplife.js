// Xeno's room: what lives in it besides Xeno.
//   drifters  six little sky jellies. They wander under the roof, come down to a happy Xeno, dart off when it charges about,
//             and one of them likes to float over to Colson's raised hand
//   blooms    rings of light where Xeno puts its feet down
//   petals    now and then a leaf comes loose from the tree
//   giant     every couple of minutes something very big and very gentle swims past the window
import * as THREE from 'three';
import { Build, CX, CZ, TAU, V, col, mix, clamp, smooth, rr, rnd, LEVEL, OUT, SUNHOLE } from './shipkit.js';

const { sin, cos, max, min, PI, exp } = Math;
const add = (g, m, name, order, parent) => { const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = order; o.frustumCulled = false; parent.add(o); return o; };

export function createDrifters(U, parent) {
  const N = 6, b = new Build();
  b.lathe(0, 0, (v) => { const a = v * PI / 2; return [cos(a) * (1 - 0.12 * (1 - v)), sin(a) * 0.85]; }, 14, 7); b.lathe(0, 0, (v) => [0.88 * (1 - v), 0.06 + 0.1 * sin(v * PI / 2)], 14, 2, { flip: true });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.surf(1, 7, (u, v) => { const w = 0.12 * (1 - v * 0.85) * (u - 0.5) * 2, r = 0.45 - v * 0.12; return V(cos(a) * r - sin(a) * w, 0.1 - v * 2.3, sin(a) * r + cos(a) * w); }); }
  const g = b.geometry(), seedA = new Float32Array(N).map((_, i) => i / N); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedA, 1));
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `attribute float aSeed; varying vec3 vN, vE; varying float vY, vS; ${LEVEL}
      void main() { vec3 p = position; float t = uTime * (2.2 + aSeed) + aSeed * 20., k = sin(t), y = max(0., -p.y); vY = p.y; vS = aSeed;
        p.xz *= 1. + (p.y < .7 ? .12 : .0) * k; p.x += y * .16 * sin(t * .7 - y * 2.4); p.z += y * .16 * cos(t * .6 - y * 2.1); p.y *= 1. - .07 * k;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vE = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uCalm; varying vec3 vN, vE; varying float vY, vS; void main() { float f = 1. - abs(dot(normalize(vN), normalize(vE))); vec3 c = mix(vec3(1., .5, .16), vec3(.95, .2, .42), fract(vS * 3.)); float k = vY > .02 ? .42 + .58 * f * f : .6 * smoothstep(-2.4, 0., vY); c *= vY > .02 ? .5 + .6 * smoothstep(.7, 0., vY) : 1.; gl_FragColor = vec4(c * (1. + .9 * f) * (1. - .45 * uCalm) * (1.05 + .2 * sin(uTime * 1.3 + vS * 9.)), k); ${OUT} }`,
  }), N); m.name = 'drifters'; m.frustumCulled = false; m.renderOrder = 21; parent.add(m);
  const D = Array.from({ length: N }, (_, i) => ({ p: V(rr(-3.5, 3.5), rr(2.4, 3.8), rr(-6, 0)), v: V(), to: V(), t: 0, r: rr(0.055, 0.1), i })), o = new THREE.Object3D(), a = V();
  return { list: D, update(dt, time, w) { // w: { pos, size, speed, joy, asleep, hand }
    for (const d of D) {
      if ((d.t -= dt) < 0) { d.t = rr(5, 11); const q = rr(0, TAU), r = rr(1.2, 5.2); d.to.set(CX + cos(q) * r, rr(2.1, 3.7), CZ + sin(q) * r); }
      a.copy(d.to); const q = time * 0.5 + d.i * TAU / N;
      if (w.asleep && d.i < 4) a.set(w.pos.x + cos(q * 0.4) * (0.7 + w.size * 0.5), w.pos.y + 0.75 + w.size * 0.7 + 0.12 * d.i, w.pos.z + sin(q * 0.4) * (0.7 + w.size * 0.5)); // a night light
      else if (w.joy > 0.55 && w.speed < 1 && d.i < 4) a.set(w.pos.x + cos(q) * (0.45 + w.size * 0.75), w.pos.y + 0.45 + w.size * 1.15 + 0.1 * sin(time + d.i), w.pos.z + sin(q) * (0.45 + w.size * 0.75) - 0.15);
      else if (d.i === 5 && w.hand) a.set(w.hand.x + sin(time * 0.6) * 0.1, w.hand.y + 0.2, w.hand.z - 0.12);
      a.sub(d.p); const far = a.length(); a.multiplyScalar(min(1, 0.55 / (far + 0.05))); // keep to a slow drift
      const kick = 0.55 + 0.45 * sin(time * (2.2 + d.i / N) + d.i * 20 / N); d.v.addScaledVector(a, dt * 1.5 * (0.4 + kick)); d.v.y += dt * 0.05 * sin(time * 0.9 + d.i * 2);
      a.copy(d.p).sub(w.pos).setY(d.p.y - w.pos.y - w.size * 0.5); const near = a.length() / (0.6 + w.size); if (w.speed > 1.6 && near < 1.5) { d.v.addScaledVector(a.normalize(), dt * 5 * (1.5 - near)); d.v.y += dt * 1.2; d.t = min(d.t, 2); }
      for (const h of w.fast) { a.copy(d.p).sub(h); const l = a.length(); if (l < 0.3) d.v.addScaledVector(a, dt * 14); } // a quick swipe pushes one away
      d.v.multiplyScalar(exp(-dt * 0.9)); d.p.addScaledVector(d.v, dt); d.p.y = clamp(d.p.y, 0.3, 4.1); const rx = d.p.x - CX, rz = d.p.z - CZ, l = Math.hypot(rx, rz); if (l > 6) { d.p.x = CX + rx / l * 6; d.p.z = CZ + rz / l * 6; }
      a.copy(w.head).sub(d.p); const hl = a.length(); if (hl < 0.75) d.p.addScaledVector(a, -(0.75 - hl) / (hl + 0.01)); // never in anyone's face
      o.position.copy(d.p); o.rotation.set(clamp(d.v.z * 1.4, -0.7, 0.7), d.i, clamp(-d.v.x * 1.4, -0.7, 0.7)); o.scale.setScalar(d.r * 0.8); o.updateMatrix(); m.setMatrixAt(d.i, o.matrix);
    } m.instanceMatrix.needsUpdate = true;
  } };
}

export function createBlooms(parent) { // light under Xeno's feet
  const N = 20, g = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), life = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(9), 1); g.setAttribute('aLife', life);
  const u = { uColor: { value: col(0xffc070) } }, m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'attribute float aLife; varying vec2 vQ; varying float vL; void main() { vQ = uv * 2. - 1.; vL = aLife; gl_Position = aLife >= 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uColor; varying vec2 vQ; varying float vL; void main() { float d = length(vQ), r = mix(.15, .9, 1. - (1. - vL) * (1. - vL)), k = exp(-pow((d - r) * 7., 2.)) + .7 * exp(-d * d * 14.); gl_FragColor = vec4(uColor * k * (1. - vL) * (1. - vL) * smoothstep(1., .85, d) * .5, 1.); ${OUT} }` }), N); m.name = 'blooms'; m.frustumCulled = false; m.renderOrder = 6; parent.add(m);
  const o = new THREE.Object3D(), last = V(9, 0, 9); let n = 0, foot = 1;
  return { update(dt, w) {
    for (let i = 0; i < N; i++) life.array[i] += dt / 1.9; life.needsUpdate = true; if (w.glow) u.uColor.value.copy(w.glow).lerp(new THREE.Color(1, 0.8, 0.5), 0.35);
    const d = Math.hypot(w.pos.x - last.x, w.pos.z - last.z), step = 0.24 + w.size * 0.42; if (w.pos.y > 0.04 || d < step) return; const s = (0.1 + 0.2 * w.size) * foot, dx = (w.pos.x - last.x) / d, dz = (w.pos.z - last.z) / d; last.copy(w.pos); foot = -foot; if (d > 2) return;
    o.position.set(w.pos.x - dz * s, 0.014, w.pos.z + dx * s); o.scale.setScalar(0.13 + 0.34 * w.size); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.instanceMatrix.needsUpdate = true; life.array[n] = 0; n = (n + 1) % N;
  } };
}

export function createPetals(U, parent) { // all in the shader: each leaf falls, rests on the floor a while, and starts again
  const N = 26, p = [], q = [], s = [], idx = []; for (let i = 0; i < N; i++) { const x = rr(-5, 0.6), z = rr(-6.4, -0.9), a = rnd(), b = rnd(); for (const [u, v] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) { p.push(x, 4, z); q.push(u, v); s.push(a, b); } const k = i * 4; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2)); g.setIndex(idx);
  add(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 aQ, aS; uniform float uTime; varying vec3 vC; varying vec2 vQ; ${SUNHOLE}
      void main() { vQ = aQ; float t = uTime * .03 + aS.x * 7.3, c = floor(t), f = fract(t), fall = min(1., f / .3), h = 1. - fall; float r = fract(sin(c * 12.9 + aS.y * 78.) * 43758.); vec3 o = position; o.x += (r - .5) * 1.6; o.y = mix(.03, 3.9, h);
        float a = uTime * (1.2 + aS.y) + aS.x * 9., flat_ = step(.999, fall); o.x += sin(a) * .28 * h + r * .5; o.z += cos(a * .8) * .22 * h; float tilt = (1. - flat_) * sin(a * 1.4) * 1.1, sz = .055 * smoothstep(1., .9, f) * smoothstep(0., .02, f);
        float y = r * 6.3 + a * .4 * (1. - flat_); vec2 d = vec2(aQ.x * cos(tilt), aQ.y); vec3 w = o + vec3(d.x * cos(y) - d.y * sin(y), aQ.x * sin(tilt), d.x * sin(y) + d.y * cos(y)) * sz;
        vC = mix(vec3(.62, .14, .16), vec3(.85, .4, .1), aS.y) * (.35 + .8 * sunHole(w)); gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 vC; varying vec2 vQ; void main() { float y = vQ.y * .5 + .5, w = .5 * sin(3.1416 * pow(y, .7)) * (1. - .25 * y), x = abs(vQ.x); if (x > w && x > .035) discard; /* a small leaf: pointed, with a stem and a vein */ gl_FragColor = vec4(vC * (x < .035 ? .55 : .8 + .4 * x), 1.); ${OUT} }` }), 'petals', 5, parent);
}

export function createGiant(U, parent) {
  const b = new Build(), L = 9, rad = (v) => 1.5 * Math.pow(max(0, sin(PI * Math.pow(clamp(v), 0.62))), 0.8) * mix(1, 0.55, v) + 0.03;
  b.tube((v) => V((0.5 - v) * L, 0.35 * sin(v * 3), 0), (v, a) => [rad(v) * 0.85, rad(v)], 14, 22, { ref: V(0, 1, 0), c: (u, v) => col(0x20305c).lerp(col(0xd8a890), smooth(0.35, -0.6, sin(u * TAU + PI / 2)) * 0.75) });
  for (const s of [-1, 1]) { b.surf(6, 4, (u, v) => V(1.8 - u * 1.3 - v * 1.7, -0.3 - v * 0.9 + 0.25 * sin(u * PI), s * (0.9 + v * 2.6) * 1).add(V(v * (u - 0.5) * 0.8, 0, 0)), { c: col(0x2a3c70) }); b.surf(4, 4, (u, v) => V(-L / 2 + 0.3 - v * 1.3 - u * 0.7 * (1 - v), 0.05 + 0.2 * v, s * (0.05 + v * 1.7)), { c: col(0x2a3c70) }); }
  const u = { uTime: U.uTime, uBeat: { value: 0 } }, m = add(b.geometry(), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 color; uniform float uTime; varying vec3 vC, vN, vE, vP; void main() { vec3 p = position; vP = p; float k = (4.5 - p.x) / 9.; p.y += sin(uTime * .9 - k * 3.2) * k * k * .9; p.y += (abs(p.z) > 1.2 && k < .8) ? sin(uTime * .9 + .8) * (abs(p.z) - 1.2) * .35 : 0.; vC = color; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vC, vN, vE, vP; void main() { vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); float l = max(0., dot(n, normalize(vec3(.7, .6, .2)))), f = pow(1. - max(0., dot(n, normalize(vE))), 3.); vec2 g = vec2(vP.x * 1.3, vP.y * 1.6 + 6.); vec2 q = fract(g) - .5; float spot = smoothstep(.2, .08, length(q)) * step(.45, fract(sin(dot(floor(g), vec2(12.9, 78.2))) * 43758.)) * step(abs(vP.z), 1.6);
      gl_FragColor = vec4(vC * (.16 + 1.1 * l) + vec3(1., .6, .4) * f * .7 + vec3(.5, 1., .85) * spot * (.5 + .5 * sin(uTime * 1.2 - vP.x * .9)), 1.); ${OUT} }` }), 'giant', 7, parent);
  m.visible = false; let wait = 22, t = -1, dir = 1;
  return { mesh: m, soon() { wait = 0; }, get here() { return t >= 0; }, update(dt) {
    if (t < 0) { if ((wait -= dt) > 0) return; t = 0; dir = -dir; m.visible = true; m.rotation.set(0, dir > 0 ? 0.25 : PI - 0.25, 0); }
    t += dt / 46; if (t >= 1) { t = -1; m.visible = false; wait = rr(80, 160); return; } m.position.set(dir * mix(-36, 36, t), 5.5 + 2.2 * sin(t * PI) - t, -30 + 5 * sin(t * PI)); m.rotation.z = dir * 0.08 * cos(t * PI);
  } };
}
