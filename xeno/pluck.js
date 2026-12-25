// Xeno: picking a fruit. It doesn't come off at a touch: the stem stretches after the hand, the fruit is pulled long, then it pops free
// with a wobble and the stem springs back. Letting go too early puts it back where it hung.
//   const pluck = createPluck({ stems, slots, snd, buzz, motes })    stems = the plant's mesh, slots = where the fruit hangs in it
//   pluck.start(o)              a hand closed round a hanging fruit;  o.tug is set until it comes off
//   pluck.pull(o, seat, hand, dt)   while it is held and o.tug: puts it between its stem and the hand;  pluck.back(o) he let go too early
//   pluck.update(dt)            every frame: the stems swing back
//   pluck.shape(o, dt)          after its size is set: stretched on the stem, wobbling in the hand
import * as THREE from 'three';

const LONG = 0.075, WAIT = 0.8, NEAR = 0.15, WIDE = 0.36; // how far it stretches before it pops (metres), or after how many seconds; how much of the stem gives, and how much of the whole plant comes along

export function createPluck({ stems, slots, snd, buzz, motes }) {
  const at = stems.geometry.attributes.position, home = at.array.slice(), V = () => new THREE.Vector3(), a = V(), b = V(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(); at.setUsage(THREE.DynamicDrawUsage);
  const S = slots.map((s) => { const list = []; for (let i = 0; i < at.count; i++) { const d = Math.hypot(home[i * 3] - s.x, home[i * 3 + 1] - s.y - 0.05, home[i * 3 + 2] - s.z), k = 0.82 * (1 - THREE.MathUtils.smoothstep(d, 0.01, NEAR)) + 0.18 * (1 - THREE.MathUtils.smoothstep(d, 0, WIDE)); if (k > 0.002) list.push([i * 3, k]); } return { list, off: V(), vel: V(), held: false, still: true }; });
  function pop(o) { o.tug = false; o.wob = 0; S[o.slot].held = false; snd.play('foodPop', { at: o.pos }); if (o.hand) buzz(o.hand, 0.9, 50); motes.puff(o.pos, { n: 12, color: o.color, speed: 0.35, size: 0.014, spread: 0.03, life: 0.7 }); }
  return {
    start(o) { o.tug = true; o.tugT = 0; o.wob = null; S[o.slot].held = true; snd.play('stretch', { at: o.pos }); },
    back(o) { o.tug = false; o.wob = 0; S[o.slot].held = false; },
    pull(o, seat, hand, dt) {
      o.tugT += dt; a.copy(hand).sub(seat); const l = a.length(); if (l > LONG || o.tugT > WAIT) { pop(o); return; }
      const s = S[o.slot]; a.multiplyScalar(0.85); b.copy(seat).add(a); o.pos.lerp(b, Math.min(1, dt * 26)); if (o.hand && Math.random() < dt * 24) buzz(o.hand, 0.1 + 0.4 * l / LONG, 18);
      stems.getWorldQuaternion(q).invert(); s.off.copy(o.pos).sub(seat).applyQuaternion(q); s.vel.set(0, 0, 0); s.still = false;
    },
    update(dt) {
      let moved = false; dt = Math.min(dt, 0.03);
      for (const s of S) { if (s.still) continue; if (!s.held) { s.vel.addScaledVector(s.off, -420 * dt).multiplyScalar(Math.exp(-dt * 6)); s.off.addScaledVector(s.vel, dt); if (s.off.lengthSq() < 1e-7 && s.vel.lengthSq() < 1e-4) { s.off.set(0, 0, 0); s.vel.set(0, 0, 0); s.still = true; } } moved = true; }
      if (!moved) return; at.array.set(home); for (const s of S) if (!s.still) for (const [i, k] of s.list) { at.array[i] += s.off.x * k; at.array[i + 1] += s.off.y * k; at.array[i + 2] += s.off.z * k; } at.needsUpdate = true;
    },
    shape(o, dt) {
      if (o.tug && o.state !== 'held') this.back(o); const m = o.mesh; let y = 1;
      if (o.tug) { const s = S[o.slot], k = Math.min(1, s.off.length() / LONG); y = 1 + 0.32 * k; b.copy(s.off).multiplyScalar(-1 / LONG); stems.getWorldQuaternion(q); b.applyQuaternion(q).add(up).normalize(); m.quaternion.slerp(q.setFromUnitVectors(up, b), Math.min(1, dt * 20)); } // its stalk keeps pointing at the stem
      else if (o.wob != null) { o.wob += dt; if (o.wob > 1.1) o.wob = null; else y = 1 + 0.3 * Math.exp(-o.wob * 4.2) * Math.cos(o.wob * 26); }
      if (y !== 1) { m.scale.y *= y; m.scale.x /= Math.sqrt(y); m.scale.z /= Math.sqrt(y); }
    },
  };
}
