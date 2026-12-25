// Xeno: your hands. In the headset: bare hands (every finger follows yours) or controllers (the glove closes as you squeeze).
// On a screen: the pointer is one hand that reaches to whatever you point at.
//   const hands = createHands({ renderer, scene, dolly, camera })
//   hands.update(dt, mode)
//   hands.list -> two (or one) of { on, tip (where thumb and finger meet), palm, vel, grab (0..1 squeezed), closed, dir, points: [world points that can touch], src }
//   hands.buzz(h, strength, ms)
// The hand shape is the headset's own (lib/hand.js), so its bones sit where your real joints are.
import * as THREE from 'three';
import { HAND } from './lib/hand.js';

const JOINTS = HAND.names, j = (n) => JOINTS.indexOf(n), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const open = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const pos = Float32Array.from(open(HAND.pos, Int16Array), x => x / 2e5), nor = Float32Array.from(open(HAND.nor, Int8Array), x => x / 127);
const unbind = JOINTS.map((_, i) => new THREE.Matrix4().fromArray(HAND.unbind, i * 16)), bind = unbind.map(m => m.clone().invert());

// a slim space glove: dark suit, soft light on the fingertips and a glowing band at the wrist
function build() {
  const g = new THREE.BufferGeometry(), n = pos.length / 3, w = open(HAND.weight, Uint8Array), jt = open(HAND.joint, Uint8Array), glow = new Float32Array(n), P = new Float32Array(pos.length), v = V(), tips = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].map(f => V().setFromMatrixPosition(bind[j(`${f}-tip`)])), wrist = unbind[0];
  for (let i = 0; i < n; i++) { v.fromArray(pos, i * 3); let d = 9; for (const t of tips) d = Math.min(d, v.distanceTo(t)); glow[i] = THREE.MathUtils.smoothstep(0.022 - d, 0, 0.012); for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[i * 3 + k] + nor[i * 3 + k] * 0.0006; v.applyMatrix4(wrist); if (Math.abs(v.z - 0.0) < 0.012) glow[i] = Math.max(glow[i], 1 - Math.abs(v.z) / 0.012); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(jt), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); g.setIndex(new THREE.BufferAttribute(open(HAND.index, Uint16Array), 1)); return g;
}
function mirror(g) { const m = g.clone(); for (const k of ['position', 'normal']) { const a = m.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const I = m.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } return m; }
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1), right = build(), GLOVES = [{ geometry: mirror(right), unbind: unbind.map(m => FLIP.clone().multiply(m).multiply(FLIP)) }, { geometry: right, unbind }];
const REACH = V().setFromMatrixPosition(bind[j('middle-finger-phalanx-proximal')]).distanceTo(V().setFromMatrixPosition(bind[0]));

// how far each joint bends with a controller in the hand (radians: down, sideways), relaxed and closed
const PARENT = JOINTS.map((q, i) => /metacarpal/.test(q) ? 0 : i ? i - 1 : -1), LINK = JOINTS.map((_, i) => i ? unbind[PARENT[i]].clone().multiply(bind[i]) : new THREE.Matrix4()), BEND = { 'thumb-metacarpal': [[0.1, -0.2], [0.5, 0.15]], 'thumb-phalanx-proximal': [[0.12, 0], [0.24, 0]], 'thumb-phalanx-distal': [[0.1, 0], [0.05, 0]] };
for (const [f, a] of [['index', 0], ['middle', 0.05], ['ring', 0.1], ['pinky', 0.15]]) { BEND[`${f}-finger-phalanx-proximal`] = [[0.18 + a, 0.03], [0.85 + a, 0]]; BEND[`${f}-finger-phalanx-intermediate`] = [[0.25 + a, 0], [1.05, 0]]; BEND[`${f}-finger-phalanx-distal`] = [[0.12 + a, 0], [0.5, 0]]; }
const eu = new THREE.Euler(), rm = new THREE.Matrix4(), SEAT = new THREE.Matrix4();
function pose(k, out) { JOINTS.forEach((q, i) => { const B = BEND[q], m = out[i].copy(LINK[i]); if (B) m.multiply(rm.makeRotationFromEuler(eu.set(-(B[0][0] + (B[1][0] - B[0][0]) * k), B[0][1] + (B[1][1] - B[0][1]) * k, 0))); m.premultiply(i ? out[PARENT[i]] : SEAT); }); return out; }
{ const o = JOINTS.map(() => new THREE.Matrix4()); SEAT.makeRotationFromEuler(new THREE.Euler(0.3, 0.2, 0, 'YXZ')); pose(1, o); SEAT.setPosition(V().setFromMatrixPosition(o[j('thumb-tip')]).lerp(V().setFromMatrixPosition(o[j('index-finger-tip')]), 0.5).negate()); }

export function createHands({ renderer, scene, dolly, camera }) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x8d84d6, roughness: 0.55 }), glowU = { uGlow: { value: new THREE.Color(0x4dffd2) } };
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, glowU); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * (vGlow * 0.8 + 0.22 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5));'); };
  const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), flip = new THREE.Matrix4().makeScale(-1, 1, 1);
  const list = [0, 1].map(i => {
    const hand = renderer.xr.getHand(i), aim = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); dolly.add(hand, aim, grip);
    const bones = JOINTS.map(() => new THREE.Bone()), skel = GLOVES.map(g => new THREE.Skeleton(bones, g.unbind)), still = new THREE.Matrix4(), mesh = new THREE.SkinnedMesh(GLOVES[1].geometry, mat);
    mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skel[1], still); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
    const h = { i, on: false, src: null, tip: V(), palm: V(), vel: V(), last: V(), grab: 0, closed: false, dir: V(0, 0, -1), points: [V(), V(), V(), V()], mesh, shut: 0, size: 1, trail: [], bare: false, hot: 0 };
    aim.addEventListener('connected', (e) => { h.src = e.data; h.side = -1; }); aim.addEventListener('disconnected', () => { h.src = null; });
    const held = JOINTS.map(() => new THREE.Matrix4()), seat = new THREE.Object3D();
    const wear = (left) => { const s = left ? 0 : 1; if (s !== h.side) { h.side = s; mesh.geometry = GLOVES[s].geometry; mesh.bind(skel[s], still); } };
    const at = (n, o) => o.setFromMatrixPosition(bones[j(n)].matrixWorld);
    h.see = (dt) => { // headset
      const left = h.src?.handedness === 'left', J = hand.joints; h.bare = !!h.src?.hand;
      if (h.bare) {
        const on = !!J.wrist?.visible && !!J['thumb-tip']?.visible && !!J['index-finger-tip']?.visible; h.on = mesh.visible = on; if (!on) return; wear(left);
        const k = J['middle-finger-phalanx-proximal']; if (k) h.size += (THREE.MathUtils.clamp(a.setFromMatrixPosition(k.matrixWorld).distanceTo(b.setFromMatrixPosition(J.wrist.matrixWorld)) / REACH, 0.65, 1.2) - h.size) * 0.1;
        JOINTS.forEach((n, x) => { if (J[n]) bones[x].matrixWorld.copy(J[n].matrixWorld).scale(a.setScalar(h.size)); });
        const pinch = at('thumb-tip', a).distanceTo(at('index-finger-tip', b)), curl = at('middle-finger-tip', c).distanceTo(at('middle-finger-metacarpal', new THREE.Vector3())); h.tip.copy(a).lerp(b, 0.5);
        h.grab = Math.max(THREE.MathUtils.smoothstep(0.055 - pinch, 0, 0.035), THREE.MathUtils.smoothstep(0.085 - curl, 0, 0.03));
      } else {
        h.on = mesh.visible = !!h.src && (aim.visible || grip.visible); if (!h.on) return; wear(left); aim.getWorldQuaternion(q); (grip.visible ? grip : aim).getWorldPosition(h.tip); h.tip.addScaledVector(a.set(0, 0, -1).applyQuaternion(q), 0.075);
        const B = h.src.gamepad?.buttons; h.grab = Math.max(B?.[0]?.value || 0, B?.[1]?.value || 0); seat.position.copy(h.tip); seat.quaternion.copy(q); seat.updateMatrixWorld();
        h.shut += (Math.max(h.grab, h.holding ? 0.8 : 0) - h.shut) * Math.min(1, dt * 18); pose(h.shut, held); held.forEach((m, x) => { if (left) m.premultiply(flip).multiply(flip); bones[x].matrixWorld.copy(seat.matrixWorld).scale(a.setScalar(0.92)).multiply(m); });
      }
      at('wrist', a); at('middle-finger-phalanx-proximal', b); h.palm.copy(a).lerp(b, 0.62); h.dir.copy(b).sub(a).normalize();
      h.points[0].copy(h.palm); at('index-finger-tip', h.points[1]); at('middle-finger-tip', h.points[2]); at('thumb-tip', h.points[3]);
    };
    // screen: the glove floats where you point, palm down, fingers away from you
    h.reach = (p, squeeze, dt) => {
      h.on = mesh.visible = true; h.bare = false; wear(false); h.tip.lerp(p, Math.min(1, dt * 22)); h.grab = squeeze; h.shut += ((h.holding ? 0.8 : squeeze * 0.25) - h.shut) * Math.min(1, dt * 14);
      seat.position.copy(h.tip); camera.getWorldQuaternion(q); seat.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(eu.set(-0.35, 0.25, 0))); seat.updateMatrixWorld(); pose(h.shut, held); held.forEach((m, x) => bones[x].matrixWorld.copy(seat.matrixWorld).multiply(m));
      h.palm.copy(h.tip); h.points.forEach((o, k) => at(['middle-finger-phalanx-proximal', 'index-finger-tip', 'middle-finger-tip', 'thumb-tip'][k], o)); h.points[0].copy(h.tip);
    };
    return h;
  });
  function settle(dt) { for (const h of list) { if (!h.on) { h.closed = false; h.vel.set(0, 0, 0); h.seen = false; h.trail.length = 0; continue; } if (!h.seen) { h.last.copy(h.palm); h.seen = true; } a.copy(h.palm).sub(h.last).divideScalar(Math.max(dt, 1e-3)); h.vel.lerp(a, Math.min(1, dt * 25)); h.last.copy(h.palm); h.trail.push(h.vel.clone()); if (h.trail.length > 6) h.trail.shift(); const was = h.closed; h.closed = was ? h.grab > 0.35 : h.grab > 0.6; h.pressed = h.closed && !was; h.released = !h.closed && was; } }
  return {
    list, glow: glowU.uGlow.value,
    update(dt, mode) { if (mode === 'vr') { dolly.updateMatrixWorld(true); for (const h of list) h.see(dt); } settle(dt); },
    hide() { for (const h of list) { h.on = h.mesh.visible = false; h.holding = null; } },
    buzz(h, s, ms) { try { h.src?.gamepad?.hapticActuators?.[0]?.pulse(s, ms); } catch (e) {} },
    fling(h, out) { out.set(0, 0, 0); let best = 0; for (const v of h.trail) if (v.length() > best) { best = v.length(); out.copy(v); } return out; }, // the fastest moment of the swing just before letting go
  };
}
