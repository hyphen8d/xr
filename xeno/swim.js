// Xeno: how it moves while it floats. It swims through the air like an otter: front paws pull in turn, hind paws kick, a slow wave runs down back and tail,
// it rolls into its turns, spreads out to drift down, and stretches its paws toward the floor before it touches it.
//   const swim = createSwim()                        one for the rig (rig.js), which adds all of this to its own pose
//   swim.update(dt, { on, big, speed, rate, vy, clear })   on: floating now; speed, vy and clear (how far the floor is) in body sizes; rate = how fast it turns
//   swim.k                                           0..1 how much it swims; the body and tail already fade with it
//   swim.pitch, swim.roll, swim.wave(lag)            the body, and the wave that travels down it
//   swim.knee(o, pole, q)                            turns the way a leg bends
//   swim.tail(i)                                     sideways turn of tail bone i (it steers); swim.paw(...) puts a paw where it belongs (o.x left/right, o.f front/hind)
import * as THREE from 'three';
const clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp, TAU = Math.PI * 2;

export function createSwim() {
  let phase = 0, work = 0, fall = 0, down = 0, steer = 0, up = 0; const at = new THREE.Vector3(), turn = new THREE.Quaternion();
  const swim = {
    k: 0, pitch: 0, roll: 0,
    update(dt, { on, big, speed, rate, vy, clear }) {
      const to = (v, x, r) => v + (x - v) * (1 - Math.exp(-dt * r)); swim.k = to(swim.k, on ? 1 : 0, on ? 6 : 9); if (swim.k < 0.002) { swim.k = 0; work = 1; return; }
      work = to(work, clamp(speed * 0.35 + Math.max(0, vy) * 0.5, 0, 1), 3); fall = to(fall, on ? ss(-vy, 0.25, 0.9) * (1 - work * 0.6) : 0, 4); down = to(down, on && vy < 0 ? 1 - ss(clear, 0.12, 0.75) : 0, 9); steer = to(steer, clamp(rate, -3, 3), 5);
      phase = (phase + dt * mix(0.6, 1.5, work) * (big ? 0.72 : 1) * (1 - fall * 0.35)) % 1000; up = to(up, Math.atan2(vy, Math.max(0.8, speed)), 6);
      swim.pitch = swim.k * (clamp(-up * 0.55, -0.55, 0.4) * (1 - down) - down * 0.12); swim.roll = swim.k * (clamp(-steer * 0.2, -0.45, 0.45) + Math.sin(phase * TAU) * 0.07 * (1 - down));
    },
    wave: (lag) => swim.k * Math.sin(phase * TAU - lag) * mix(0.07, 0.13, work) * (1 - down * 0.7),
    tail: (i) => swim.k * (Math.sin(phase * TAU - 0.9 - i * 0.75) * mix(0.1, 0.17, work) * (1 - down * 0.5) - steer * 0.075),
    // home: where the paw stands on the floor. hip: where its leg starts, q: how that part of the body is turned, rest: from hip to paw when it stands. All in body space
    paw(o, home, hip, q, rest) {
      const front = o.f > 0, w = phase * TAU + (o.x > 0 ? 0 : Math.PI) + (front ? 0 : 1.1), s = w + Math.sin(w) * 0.45, reach = Math.cos(s), lift = Math.sin(s), size = mix(0.7, 1, work) * (1 - fall * 0.4); // the pull is quicker than the way back
      if (front) at.set(o.x * (0.03 - reach * 0.02 + fall * 0.12), 0.25 - lift * 0.13 * size + fall * 0.05, 0.12 + reach * 0.25 * size); // out in front, down and back, folded up again
      else at.set(o.x * (0.02 + fall * 0.1), 0.17 + work * 0.08 + lift * 0.12 * size, -0.16 - work * 0.12 + reach * 0.18 * size); // trailing, and kicking
      at.add(rest).applyQuaternion(turn.identity().slerp(q, 0.85)).add(hip); home.y += 0.03 * down; home.z += (front ? 0.07 : 0.03) * down; return home.lerp(at, 1 - down); // near the floor the paws reach for it
    },
    knee(o, pole, q) { return swim.k ? pole.lerp(at.set(o.x * 0.35, o.f > 0 ? -0.3 : -0.6, o.f > 0 ? -1 : 0.8).applyQuaternion(q), swim.k * (1 - down)) : pole; }, // which way it bends: with the body, not with the floor
  };
  return swim;
}
