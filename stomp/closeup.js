// Kaiju Stomp close-up effects: little things that happen right next to you. The camera never moves.
//  - knuckle crumbs: smash a building and a few chunky blocks from it land on the back of your claw with a little
//    bounce, ride along for a second or two, then tumble off (or fly off when you swing the claw hard)
//  - wisps: after a collapse near you, a few soft smoke wisps roll slowly past (never through) your face
//  - embers: little glowing bits float up past you near a fire
// Three draw calls at most (chips, wisps, embers), and none at all while nothing is alive. No lights.
// Comfort and Quest overdraw caps, all in eye metres (the view matrix carries the monster scale, so the shader
// works in real headset metres; the CPU side divides world distances by the scale S):
//  - every sprite fades out between 0.35 m and 0.15 m from the eye and is gone inside that (vertex shader);
//  - no sprite covers more than MAX_ANG (0.35 rad) of the view; wisps spawn no closer than 0.45 m; 8 wisps at most;
//  - a loose chip never comes within 0.32 m of the eye and shrinks away between 0.5 m and 0.32 m.
import * as THREE from 'three';

let seed = 777; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // its own stream: the game's randoms stay the same with ?closeup=0
const rnd = (a = 0, b = 1) => a + rand() * (b - a);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

const NEAR = 0.15, FAR = 0.35, MAX_ANG = 0.35; // sprite fade band and size cap (eye metres, radians)
const WISP_MIN = 0.45, WISP_N = 8, EMBER_N = 24;
const CHIP_NEAR = 0.32, CHIP_FADE = 0.5;
// where crumbs sit on the back of a claw (claw-local x, z; fingers point -z): the knuckle plates first, then the mitt
const SPOTS = [[-0.03, -0.056], [0.03, -0.054], [0, -0.03], [-0.034, -0.008], [0.034, -0.006], [0, 0.014]];
const CHIP_N = 40, CRUMB_MAX = 14, CRUMB_PER_CLAW = 8; // pool; crumbs riding at once (both claws); per claw

const VERT = /* glsl */`
attribute vec4 iPS; attribute vec4 iCA;
uniform float uNear, uFar, uMaxAng;
varying vec2 vUv; varying vec4 vC; varying float vSeed;
void main() {
  vSeed = fract(sin(dot(iPS.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vec4 mv = viewMatrix * vec4(iPS.xyz, 1.0);
  float d = length(mv.xyz);
  float fade = smoothstep(uNear, uFar, d);
  float s = min(iPS.w, d * uMaxAng) * step(0.01, fade * iCA.a); // never bigger than MAX_ANG of the view; nothing at all near the eye
  mv.xy += position.xy * s;
  vUv = uv; vC = vec4(iCA.rgb, iCA.a * fade);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
varying vec2 vUv; varying vec4 vC; varying float vSeed; uniform float uHard;
void main() {
  vec2 p = (vUv - 0.5) * 2.0; float r = length(p);
  float a = 1.0 - smoothstep(uHard, 1.0, r);
  if (uHard > 0.4) { // smoke: three soft lumps filling the quad, turned a different way for each wisp, so it reads as a puff, not a disc
    float t = vSeed * 6.2832, m = 0.0;
    for (int i = 0; i < 3; i++) { float u = t + float(i) * 2.094; vec2 c = vec2(cos(u), sin(u)) * (0.3 + 0.08 * float(i)); m = max(m, 1.0 - smoothstep(0.2, 0.7 - 0.08 * float(i), length(p - c))); }
    a = min(a, m) * (0.8 + 0.2 * smoothstep(0.6, 0.0, r)); // a bit denser in the middle
  }
  if (a * vC.a < 0.01) discard;
  gl_FragColor = vec4(vC.rgb, a * vC.a);
  #include <colorspace_fragment>
}`;

// camera-facing soft quads: position + size, colour + alpha per instance; sizes are eye metres
function quadPool(scene, n, additive, hard) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const ps = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const ca = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPS', ps); g.setAttribute('iCA', ca); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uNear: { value: NEAR }, uFar: { value: FAR }, uMaxAng: { value: MAX_ANG }, uHard: { value: hard } },
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; scene.add(mesh);
  return { mesh, g, ps, ca, n, live: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), a: new Float32Array(n), col: new Float32Array(n * 3), up: new Float32Array(n), drag: new Float32Array(n) };
}
function qEmit(P, x, y, z, vx, vy, vz, life, s0, s1, alpha, color, up = 0, drag = 0) {
  let i = -1; for (let j = 0; j < P.n; j++) if (P.life[j] <= 0) { i = j; break; }
  if (i < 0) return false; // full: a hard cap, nothing live is ever replaced (no popping)
  const k = i * 3;
  P.p[k] = x; P.p[k + 1] = y; P.p[k + 2] = z; P.v[k] = vx; P.v[k + 1] = vy; P.v[k + 2] = vz;
  P.life[i] = P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a[i] = alpha; P.up[i] = up; P.drag[i] = drag;
  _c.set(color); P.col[k] = _c.r; P.col[k + 1] = _c.g; P.col[k + 2] = _c.b;
  P.live++;
  return true;
}
function qStep(P, dt) {
  if (!P.live && !P.mesh.visible) return;
  let hi = -1, live = 0;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    P.life[i] -= dt; const k = i * 3, j = i * 4;
    if (P.life[i] <= 0) { P.ca.array[j + 3] = 0; P.ps.array[j + 3] = 0; continue; }
    const d = Math.max(0, 1 - P.drag[i] * dt);
    P.v[k] *= d; P.v[k + 2] *= d; P.v[k + 1] = P.v[k + 1] * d + P.up[i] * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.005) { P.p[k + 1] = 0.005; P.v[k + 1] = 0; }
    const t = 1 - P.life[i] / P.max[i];
    const env = Math.min(1, t / 0.15) * Math.min(1, P.life[i] / (P.max[i] * 0.4)); // fade in, fade out
    P.ps.array[j] = P.p[k]; P.ps.array[j + 1] = P.p[k + 1]; P.ps.array[j + 2] = P.p[k + 2]; P.ps.array[j + 3] = P.s0[i] + (P.s1[i] - P.s0[i]) * t;
    P.ca.array[j] = P.col[k]; P.ca.array[j + 1] = P.col[k + 1]; P.ca.array[j + 2] = P.col[k + 2]; P.ca.array[j + 3] = P.a[i] * env;
    hi = i; live++;
  }
  P.live = live;
  P.g.instanceCount = hi + 1; P.mesh.visible = hi >= 0;
  if (hi >= 0) { P.ps.needsUpdate = true; P.ca.needsUpdate = true; }
}

// api: { scene, CS, eye() (world position of the eye), cellColor(b, i, out) }
export function createCloseup(api) {
  const { scene, CS } = api;

  // ---- chips: chunky boxes, either stuck to a claw (crumbs) or loose (tumbling off, bouncing on the street)
  const chipMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), CHIP_N);
  chipMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); chipMesh.frustumCulled = false; chipMesh.count = 0; chipMesh.visible = false;
  for (let i = 0; i < CHIP_N; i++) { chipMesh.setMatrixAt(i, ZERO); chipMesh.setColorAt(i, _c.set(0xffffff)); }
  scene.add(chipMesh);
  const C = {
    life: new Float32Array(CHIP_N), age: new Float32Array(CHIP_N), size: new Float32Array(CHIP_N), sz: new Float32Array(CHIP_N * 3),
    p: new Float32Array(CHIP_N * 3), v: new Float32Array(CHIP_N * 3), r: new Float32Array(CHIP_N * 3), w: new Float32Array(CHIP_N * 3),
    claw: new Array(CHIP_N).fill(null), // the claw a crumb rides on (null: loose)
    off: new Float32Array(CHIP_N * 3), h: new Float32Array(CHIP_N), hv: new Float32Array(CHIP_N), slide: new Float32Array(CHIP_N * 2), delay: new Float32Array(CHIP_N), flick: new Float32Array(CHIP_N),
    wv: new Float32Array(CHIP_N * 3), // a riding crumb's world velocity, smoothed (what it flies off with)
  };
  let chipsLive = 0;
  const lastStick = new Map(); // claw -> time of its last crumb landing
  let clock = 0;
  const freeChip = () => { for (let i = 0; i < CHIP_N; i++) if (C.life[i] <= 0) return i; return -1; };
  const riding = (claw) => { let n = 0; for (let i = 0; i < CHIP_N; i++) if (C.life[i] > 0 && (claw ? C.claw[i] === claw : C.claw[i])) n++; return n; };

  function crumbColor(b, out) { // the smashed building's own colours: mostly its walls, some trim, a few darker insides
    const u = rand();
    if (u < 0.45 && api.cellColor && b.n) api.cellColor(b, (rand() * b.n) | 0, out); else out.copy(b.color); // walls, trim, lit windows' frames...
    if (u > 0.8) out.multiplyScalar(0.6); // broken insides
    return out.offsetHSL(0, 0, rnd(-0.05, 0.05));
  }

  // A claw smashed building b (n blocks). claw: the claw Object3D (its back is +y, its fingers point -z).
  function smash(claw, b, n, S = 1) {
    if (!claw || !b || n <= 0) return;
    if (clock - (lastStick.get(claw) ?? -9) < 0.35) return; // a swipe through a wall lands one batch, not ten
    let room = Math.min(CRUMB_MAX - riding(null), CRUMB_PER_CLAW - riding(claw));
    if (room <= 0) return;
    lastStick.set(claw, clock);
    const k = Math.min(room, 3 + (n >= 4) + (n >= 8) + (n >= 14)); // 3-6, more for a bigger bite
    const ls = 1 / S; // world size -> claw-local size
    const s0 = (rand() * 2) | 0;
    for (let j = 0; j < k; j++) {
      const i = freeChip(); if (i < 0) break;
      const t3 = i * 3;
      const size = CS * (j < 2 ? rnd(0.34, 0.4) : rnd(0.25, 0.31)); // about a third of a block, a couple bigger
      C.size[i] = size;
      C.sz[t3] = rnd(0.85, 1.15); C.sz[t3 + 1] = rnd(0.55, 0.8); C.sz[t3 + 2] = rnd(0.85, 1.2); // a bit flat, so it sits
      // where it sits on the back of the hand: spread over the mitt and knuckle plates
      const spot = SPOTS[(j + s0) % SPOTS.length], x = spot[0] + rnd(-0.006, 0.006), z = spot[1] + rnd(-0.006, 0.006);
      const e = Math.max(0, 1 - (x / 0.07) ** 2 - ((z + 0.02) / 0.068) ** 2);
      const hl = size * ls * C.sz[t3 + 1] * 0.5;
      C.off[t3] = x; C.off[t3 + 1] = 0.046 * Math.sqrt(e) + 0.006 + hl * 0.75; C.off[t3 + 2] = z;
      C.h[i] = rnd(0.045, 0.075); C.hv[i] = rnd(-0.1, 0); // drops in from above the claw...
      C.slide[i * 2] = rnd(-0.015, 0.015); C.slide[i * 2 + 1] = -rnd(0.03, 0.06); // ...from the knuckle side, where it hit
      C.delay[i] = j * 0.045 + rnd(0, 0.03); // pitter-patter, not all at once
      C.r[t3] = rnd(-0.5, 0.5); C.r[t3 + 1] = rnd(0, 6.3); C.r[t3 + 2] = rnd(-0.5, 0.5); // tipped at odd angles: a little heap of rubble, not a slab
      C.w[t3] = rnd(-5, 5); C.w[t3 + 1] = rnd(-4, 4); C.w[t3 + 2] = rnd(-5, 5); // wobbles while landing, settles flat
      C.life[i] = rnd(2.0, 2.9) + C.delay[i]; C.age[i] = 0; C.claw[i] = claw; C.flick[i] = rnd(1.7, 2.5); // rides 1.1-2 s, then 0.9 s left to tumble off
      C.wv[t3] = C.wv[t3 + 1] = C.wv[t3 + 2] = 0; C.p[t3] = NaN;
      chipMesh.setColorAt(i, crumbColor(b, _c));
    }
    chipMesh.instanceColor.needsUpdate = true;
    chipsLive = 2;
  }
  function drop(i, push, S) { // a riding crumb comes off: it keeps the claw's motion and gets a little push off the hand
    const k = i * 3, claw = C.claw[i]; C.claw[i] = null;
    _w.set(0, 1, 0).transformDirection(claw.matrixWorld); // the back of the hand
    C.v[k] = C.wv[k] * 0.9 + _w.x * push + rnd(-0.15, 0.15) * S; C.v[k + 1] = C.wv[k + 1] * 0.9 + _w.y * push + rnd(0, 0.25) * S; C.v[k + 2] = C.wv[k + 2] * 0.9 + _w.z * push + rnd(-0.15, 0.15) * S;
    _m.decompose(_v, _q, _s); _e.setFromQuaternion(_q); C.r[k] = _e.x; C.r[k + 1] = _e.y; C.r[k + 2] = _e.z; // _m: its last world matrix, so it comes off looking as it sat
    C.w[k] = rnd(-9, 9); C.w[k + 1] = rnd(-6, 6); C.w[k + 2] = rnd(-9, 9);
    C.life[i] = Math.min(C.life[i], rnd(0.9, 1.2)); // falls, bounces once or twice, shrinks away
  }

  function stepChips(dt, eye, S) {
    if (!chipsLive) return;
    let hi = -1, any = false;
    for (let i = 0; i < CHIP_N; i++) {
      if (C.life[i] <= 0) continue;
      C.life[i] -= dt; C.age[i] += dt;
      const k = i * 3, claw = C.claw[i];
      if (C.life[i] <= 0) { chipMesh.setMatrixAt(i, ZERO); C.claw[i] = null; hi = Math.max(hi, i); continue; }
      any = true; hi = i;
      if (claw) {
        if (!claw.parent) { C.life[i] = 0; C.claw[i] = null; chipMesh.setMatrixAt(i, ZERO); continue; } // the claw was rebuilt (new monster, new skin)
        if (C.age[i] < C.delay[i]) { chipMesh.setMatrixAt(i, ZERO); continue; }
        claw.updateWorldMatrix(true, false);
        // landing: falls along the claw's own "up", bounces twice, then sits
        if (C.h[i] > 0 || C.hv[i] > 0) {
          C.hv[i] -= 2.6 * dt; C.h[i] += C.hv[i] * dt;
          if (C.h[i] <= 0) { C.h[i] = 0; C.hv[i] = C.hv[i] < -0.12 ? -C.hv[i] * 0.4 : 0; C.w[k] *= 0.5; C.w[k + 1] *= 0.5; C.w[k + 2] *= 0.5; }
        }
        const fall = Math.min(1, (C.age[i] - C.delay[i]) / 0.22);
        for (let a = 0; a < 3; a++) { C.r[k + a] += C.w[k + a] * dt; }
        C.w[k] *= Math.max(0, 1 - 3 * dt); C.w[k + 1] *= Math.max(0, 1 - 3 * dt); C.w[k + 2] *= Math.max(0, 1 - 3 * dt);
        const ls = 1 / S, sc = C.size[i] * ls;
        _l.compose(_v.set(C.off[k] + C.slide[i * 2] * (1 - fall), C.off[k + 1] + C.h[i], C.off[k + 2] + C.slide[i * 2 + 1] * (1 - fall)), _q.setFromEuler(_e.set(C.r[k], C.r[k + 1], C.r[k + 2])), _s.set(sc * C.sz[k], sc * C.sz[k + 1], sc * C.sz[k + 2]));
        _m.copy(claw.matrixWorld); if (_m.determinant() < 0) _m.multiply(FLIP); // the left claw is mirrored: keep the box right side out
        _m.multiply(_l);
        _w.setFromMatrixPosition(_m);
        if (C.p[k] === C.p[k]) { // a smoothed world velocity of the crumb (= of that spot on the claw)
          const f = Math.min(1, dt * 20), idt = 1 / Math.max(dt, 1e-3);
          C.wv[k] += ((_w.x - C.p[k]) * idt - C.wv[k]) * f; C.wv[k + 1] += ((_w.y - C.p[k + 1]) * idt - C.wv[k + 1]) * f; C.wv[k + 2] += ((_w.z - C.p[k + 2]) * idt - C.wv[k + 2]) * f;
        }
        C.p[k] = _w.x; C.p[k + 1] = _w.y; C.p[k + 2] = _w.z;
        const speed = Math.hypot(C.wv[k], C.wv[k + 1], C.wv[k + 2]) / S; // eye metres per second
        if ((C.age[i] - C.delay[i] > 0.4 && speed > C.flick[i]) || C.life[i] < 0.9) { // a hard swing flicks it off; otherwise it slides off in the end
          drop(i, speed > C.flick[i] ? 0.25 * S : 0.35 * S, S);
        } else { chipMesh.setMatrixAt(i, _m); continue; }
      }
      // loose: tumbling, bouncing on the street, never at your face
      C.v[k + 1] -= 4 * S * dt;
      C.p[k] += C.v[k] * dt; C.p[k + 1] += C.v[k + 1] * dt; C.p[k + 2] += C.v[k + 2] * dt;
      const h = C.size[i] * 0.4;
      if (C.p[k + 1] < h) { C.p[k + 1] = h; if (C.v[k + 1] < -0.3 * S) C.v[k + 1] *= -0.3; else C.v[k + 1] = 0; C.v[k] *= 0.6; C.v[k + 2] *= 0.6; C.w[k] *= 0.5; C.w[k + 1] *= 0.5; C.w[k + 2] *= 0.5; }
      let sc = C.size[i] * Math.min(1, C.life[i] / 0.35);
      if (eye) { // comfort bubble: a chip heading for the face slides round it, and shrinks away before it gets big
        _v.set(C.p[k] - eye.x, C.p[k + 1] - eye.y, C.p[k + 2] - eye.z); const d = _v.length(), near = CHIP_NEAR * S;
        if (d < near && d > 1e-5) { _v.multiplyScalar(1 / d); C.p[k] = eye.x + _v.x * near; C.p[k + 1] = eye.y + _v.y * near; C.p[k + 2] = eye.z + _v.z * near; const vn = C.v[k] * _v.x + C.v[k + 1] * _v.y + C.v[k + 2] * _v.z; if (vn < 0) { C.v[k] -= vn * _v.x; C.v[k + 1] -= vn * _v.y; C.v[k + 2] -= vn * _v.z; } }
        sc *= THREE.MathUtils.smoothstep(Math.max(d, near) / S, CHIP_NEAR, CHIP_FADE);
      }
      for (let a = 0; a < 3; a++) C.r[k + a] += C.w[k + a] * dt;
      _q.setFromEuler(_e.set(C.r[k], C.r[k + 1], C.r[k + 2]));
      chipMesh.setMatrixAt(i, _m.compose(_v.set(C.p[k], C.p[k + 1], C.p[k + 2]), _q, _s.set(sc * C.sz[k], sc * C.sz[k + 1], sc * C.sz[k + 2])));
    }
    chipMesh.count = hi + 1; chipMesh.visible = any;
    if (hi >= 0) chipMesh.instanceMatrix.needsUpdate = true;
    if (!any) chipsLive--;
  }

  // ---- wisps and embers
  const wisps = quadPool(scene, WISP_N, false, 0.5);
  const glow = quadPool(scene, EMBER_N, true, 0.0);

  // A building fell at `from` (world); if that's near you, a few wisps roll past your face from its side.
  let S = 1; // the monster scale, as of the last update()
  function drift(from, color = null, hot = false) {
    const eye = api.eye();
    const dx = eye.x - from.x, dz = eye.z - from.z, d = Math.hypot(dx, dz) || 1;
    if (d > 2.5) return 0; // only when it fell near you (2.5 m of city, from its middle)
    const ux = dx / d, uz = dz / d;
    const k = d < 1.5 ? 5 : 3;
    let made = 0;
    for (let i = 0; i < k; i++) {
      const side = rnd(-0.7, 0.7), off = rnd(WISP_MIN + 0.05, 0.85); // between the rubble and you, offset sideways, never on the eye
      let x = -ux * off - uz * side * 0.5, z = -uz * off + ux * side * 0.5, y = -rnd(0.1, 0.35);
      const r = Math.hypot(x, y, z); if (r < WISP_MIN) { const f = WISP_MIN / r; x *= f; y *= f; z *= f; }
      _c.set(0xaaa094); if (color) _c.lerp(color, 0.2); // dusty, a touch of the building
      if (qEmit(wisps, eye.x + x * S, eye.y + y * S, eye.z + z * S, (ux * rnd(0.05, 0.1) - uz * side * 0.04) * S, rnd(0.0, 0.03) * S, (uz * rnd(0.05, 0.1) + ux * side * 0.04) * S, rnd(3.5, 5), rnd(0.16, 0.22), rnd(0.32, 0.42), 0.75, _c.getHex(), 0.005 * S, 0.1)) made++;
    }
    // a few embers float up from the rubble's near side, between it and you (more if it was burning)
    const ed = Math.min(d * 0.55, d - 0.6 * S);
    if (ed > 0) embers(_v.set(eye.x - ux * ed, Math.max(0.05 * S, eye.y - 0.7 * S), eye.z - uz * ed), hot ? 12 : 6);
    return made;
  }
  function embers(p, n = 6) { // little glowing bits floating up from p (world)
    for (let i = 0; i < n; i++) qEmit(glow, p.x + rnd(-0.1, 0.1) * S, p.y + rnd(0, 0.1) * S, p.z + rnd(-0.1, 0.1) * S, rnd(-0.05, 0.05) * S, rnd(0.1, 0.25) * S, rnd(-0.05, 0.05) * S, rnd(1.5, 2.5), 0.012, 0.006, 0.9, rand() < 0.5 ? 0xffab40 : 0xffe082, 0.05 * S, 0.3);
  }

  // rdt: real time (crumbs ride your claws); dt: world time (smoke slows down with the big-topple slow motion)
  function update(rdt, dt = rdt, scale = 1) {
    clock += rdt; S = scale;
    stepChips(rdt, api.eye(), S);
    qStep(wisps, dt); qStep(glow, dt);
  }
  function coverage(eye) { // rough fraction of one eye's view covered by live quads (overdraw, in eye-screens)
    let sum = 0, n = 0;
    for (const P of [wisps, glow]) for (let i = 0; i < P.g.instanceCount; i++) {
      const j = i * 4, a = P.ca.array[j + 3]; if (a <= 0.005) continue;
      const d = Math.hypot(P.ps.array[j] - eye.x, P.ps.array[j + 1] - eye.y, P.ps.array[j + 2] - eye.z);
      if (d < NEAR) continue;
      const s = Math.min(P.ps.array[j + 3], d * MAX_ANG), f = s / (2 * d);
      sum += f * f; n++;
    }
    return { quads: n, screens: +sum.toFixed(3) };
  }
  function reset() {
    C.life.fill(0); C.claw.fill(null); lastStick.clear();
    for (let i = 0; i < CHIP_N; i++) chipMesh.setMatrixAt(i, ZERO);
    chipMesh.count = 0; chipMesh.visible = false; chipMesh.instanceMatrix.needsUpdate = true; chipsLive = 0;
    for (const P of [wisps, glow]) { P.life.fill(0); P.live = 0; P.g.instanceCount = 0; P.mesh.visible = false; }
  }
  return { smash, drift, embers, update, reset, coverage, wisps, glow, chipMesh, get riding() { return riding(null); } };
}

// ?closeup=0 switches it all off: the same calls, doing nothing
export const NO_CLOSEUP = { smash() {}, drift() { return 0; }, embers() {}, update() {}, reset() {}, coverage() { return { quads: 0, screens: 0 }; }, riding: 0 };
