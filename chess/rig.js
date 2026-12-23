// Chess Quest: the bones of a clockwork robot. A robot is one skinned mesh (1 draw call): every part rides on one
// bone, so gears, lids and fingers all move on their own. Old Tock (tock.js) is built on this; later opponents can be too.
//   const rig = createRig(); const head = rig.bone(parent, x, y, z); rig.add(head, geometry, BRASS, matrix); rig.build(scene, material)
//   const arm = createArm(rig, root, side, look)   arm.pose(shoulder, grip, { turn, curl })  the hand's grip point goes to `grip`
import * as THREE from 'three';
import { fuse } from './finish.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), clamp = THREE.MathUtils.clamp;
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
export const pipe = (r0, r1, len, n = 14, open = false) => { const g = new THREE.CylinderGeometry(r1, r0, len, n, 1, open); g.rotateX(Math.PI / 2); g.translate(0, 0, len / 2); return g; }; // from the origin along +z
export const ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.max(4, Math.round(n * 0.6)));
export const hoop = (r, t, n = 22, tn = 5) => new THREE.TorusGeometry(r, t, tn, n); // facing +z

export function createRig(uv) {
  const bones = [], parts = [];
  return { bones,
    bone(parent, x = 0, y = 0, z = 0) { const b = new THREE.Group(); b.position.set(x, y, z); parent.add(b); b.userData.n = bones.push(b) - 1; return b; },
    add(b, g, f, matrix, own) { parts.push({ g, fin: f, matrix, uv: own, bone: b.userData.n }); },
    build(scene, material, centre, radius) { // parts are modelled around their own bone, so there is nothing to un-bend
      const m = new THREE.SkinnedMesh(fuse(parts, uv), material); m.bindMode = THREE.DetachedBindMode; m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(centre, radius); m.userData.spans = parts.map(p => ({ fin: p.fin, n: p.g.attributes.position.count })); scene.add(m); return m; // spans: which finish each run of points has, so a robot can be repainted
    } };
}

const UP = 0.27, FORE = 0.3, STAGE = 0.25, MAX = 0.72, GRIP = 0.064;
// an arm with a forearm that slides out like a telescope, and a hand with three fingers and a thumb. Lives in `root`'s space.
export function createArm(rig, root, s, { body, trim, dark }) {
  const upper = rig.bone(root), fore = rig.bone(root), mid = rig.bone(root), rod = rig.bone(root), hand = rig.bone(root), add = rig.add;
  add(upper, pipe(0.03, 0.027, UP), dark); add(upper, pipe(0.043, 0.036, 0.09), body, at(0, 0, 0.055)); add(upper, hoop(0.04, 0.006, 18), trim, at(0, 0, 0.058)); add(upper, hoop(0.036, 0.006, 18), trim, at(0, 0, 0.145)); add(upper, pipe(0.009, 0.009, 0.17, 8), trim, at(0, 0.036, 0.075));
  add(fore, ball(0.05, 16), trim); add(fore, pipe(0.02, 0.02, 0.115, 12), body, at(-0.0575, 0, 0, 0, Math.PI / 2)); add(fore, pipe(0.036, 0.041, 0.2, 18), body, at(0, 0, 0.03)); for (const z of [0.06, 0.14, 0.226]) add(fore, hoop(0.0405, 0.006, 20), trim, at(0, 0, z));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(fore, ball(0.0045, 5), trim, at(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.183)); }
  add(mid, pipe(0.027, 0.027, STAGE, 14), dark); add(mid, hoop(0.027, 0.005, 16), trim, at(0, 0, STAGE - 0.004)); add(rod, pipe(0.019, 0.019, STAGE, 12), trim, at(0, 0, -STAGE));
  add(hand, ball(0.029, 14), dark, at(0, 0.02, -0.045)); add(hand, pipe(0.03, 0.036, 0.03, 16), body, at(0, 0.014, -0.034, 0.25)); // wrist and cuff
  add(hand, ball(0.04, 18), body, at(0, 0.008, 0.004, 0, 0, 0, 1.05, 0.55, 1.05)); add(hand, hoop(0.026, 0.005, 18), trim, at(0, 0.026, 0.004, Math.PI / 2)); add(hand, ball(0.012, 10), trim, at(0, 0.03, 0.004));
  const digits = [[-0.026, 0.02, -0.16], [0, 0.026, 0], [0.026, 0.02, 0.16], [-0.016 * s, -0.022, 0]].map(([x, z, yaw], i) => {
    const a = rig.bone(hand, x, -0.004, z), b = rig.bone(a, 0, -0.034, 0); a.rotation.y = yaw; const d = Math.PI / 2;
    add(a, ball(0.0125, 8), trim); add(a, pipe(0.0095, 0.0085, 0.034, 8), body, at(0, 0, 0, d)); add(b, ball(0.0105, 8), trim); add(b, pipe(0.0085, 0.0075, 0.026, 8), dark, at(0, 0, 0, d)); add(b, ball(0.0095, 8), trim, at(0, -0.028, 0, 0, 0, 0, 1, 1.15, 1)); return { a, b, thumb: i === 3 };
  });
  const w = V(), d = V(), e = V(), pole = V(), f = V(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), p = V();
  const aim = (b, from, dir, along = 0) => { b.position.copy(from).addScaledVector(dir, along); b.quaternion.copy(q); };
  return { hand, digits, side: s, elbow: e, wrist: w,
    // turn: which way the hand faces (a quaternion; none = palm down, fingers toward you). bend: how far the wrist may fold, in radians: the hand gives way before it goes further
    // curl: 0 = resting flat, 1 = open above a piece, 2 = closed on it. tap: small lifts of each finger (0..1). fist: 1 = closed, knuckles first. over: 1 = elbow up, to reach past the other arm
    pose(shoulder, grip, { turn = null, bend = 0.8, curl = 0, tap = null, fist = 0, over: high = 0 } = {}) {
      turn ? hand.quaternion.copy(turn) : hand.quaternion.identity();
      for (let n = 0; n < 6; n++) { // the arm follows the hand and the hand follows the arm, so settle them together
        p.set(0, GRIP, 0).applyQuaternion(hand.quaternion).add(grip); hand.position.copy(p); w.set(0, 0.02, -0.045).applyQuaternion(hand.quaternion).add(p);
        d.copy(w).sub(shoulder); const D = d.length(); d.divideScalar(D); const L2 = clamp(D * 1.015 - UP, FORE, MAX), c = clamp((UP * UP + D * D - L2 * L2) / (2 * UP * D), -1, 1);
        pole.set(s * (1 - high * 0.5), -0.55 + high * 2, -0.25); pole.addScaledVector(d, -pole.dot(d)).normalize(); e.copy(shoulder).addScaledVector(d, UP * c).addScaledVector(pole, UP * Math.sqrt(1 - c * c)); // where the elbow goes
        p.copy(w).sub(e).normalize(); f.copy(Z).applyQuaternion(hand.quaternion); const over = f.angleTo(p) - bend; if (over < 0.01) break;
        q.setFromUnitVectors(f, p); hand.quaternion.premultiply(r.identity().slerp(q, over / (over + bend)));
      }
      p.copy(e).sub(shoulder).normalize(); q.setFromUnitVectors(Z, p); aim(upper, shoulder, p); p.copy(w).sub(e); const len = p.length(); p.divideScalar(len); q.setFromUnitVectors(Z, p);
      aim(fore, e, p); aim(rod, w, p); aim(mid, e, p, Math.max(0, 0.035 + Math.max(0, len - 0.29) * 0.5));
      const k = Math.min(1, curl), g = Math.max(0, curl - 1); digits.forEach((f, i) => { const t = tap ? tap[i] * 0.35 : 0; f.a.rotation.x = f.thumb ? -1.1 + k * 1.75 - g * 0.3 : -1.32 + k * 0.42 + g * 0.42 - t; f.b.rotation.x = f.thumb ? 0.3 - k * 1.0 - g * 0.1 : 0.55 + k * 0.1 + g * 0.18; if (fist) { f.a.rotation.x += ((f.thumb ? -0.35 : -1.42) - f.a.rotation.x) * fist; f.b.rotation.x += ((f.thumb ? -0.7 : 2.75) - f.b.rotation.x) * fist; } });
    } };
}
