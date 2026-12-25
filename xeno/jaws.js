// Xeno: how it holds a toy, and how it lets go. Running back, the front teeth close just behind the middle of the orb, so most of it
// sticks out; the disc is bitten by its edge and hangs forward with its bright top toward him. Then the jaws open and the toy floats
// out by itself, clear of the face, and hovers in easy reach a little to his right (the crystal's present.js waits on his left).
//   const jaws = createJaws({ rig, things, motes, snd, viewer, screen })   viewer() his eyes;  screen() playing on a screen?
//   jaws.open()       before rig.update: how wide the mouth has to be for what it holds (rig.want.hold, rig.want.out)
//   jaws.carry(dt)    after rig.update: puts the toy between the teeth, or floats it out to him
//   things.letGo(o)   the jaws open (mind.js)
import * as THREE from 'three';

const BIG = 0.42, SMALL = 0.21; // the widest and the smallest ball a mouth holds well, as a share of the head: the orb shrinks a little for a hatchling and swells a little for a giant, whose nose would hide it
const BITE = 0.3, THICK = 0.14, HANG = 0.5; // the disc: how much of its radius is inside the mouth, half its thickness (in radii), how far it hangs down (radians)
const DRIFT = 1.3; // seconds from the teeth to the spot in front of him

export function createJaws({ rig, things, motes, snd, viewer, screen }) {
  const V = () => new THREE.Vector3(), from = V(), a = V(), b = V(), dir = V(), q = new THREE.Quaternion(), hang = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), HANG); let had = null, slip = 0, out = null, spark = 0, mine = false;
  const held = () => (things.orb.state === 'mouth' ? things.orb : null);
  function open() {
    const o = held(), want = rig.want, R = rig.anatomy.R * rig.size; if (!o) { if (mine) want.hold = want.out = 0; mine = false; return; } mine = true; // other things may use the grip too
    if (o.toy === 'disc') { o.fit = 1; want.hold = o.r * (THICK + BITE * Math.sin(HANG) * 0.5); want.out = 0; } else { o.fit = THREE.MathUtils.clamp(1, R * SMALL / o.r, R * BIG / o.r); want.hold = o.r * o.fit; want.out = rig.anatomy.a > 0.8 ? 0.95 : 0.7; }
  }
  function spot(o) { // toward Xeno but well short of its mouth, below his eyes
    const eye = viewer(); dir.copy(rig.head).sub(eye).setY(0).normalize(); const gap = a.copy(rig.grip).sub(eye).setY(0).dot(dir), d = THREE.MathUtils.clamp(gap - o.r - 0.14, 0.26, screen() ? 0.8 : 0.4);
    return V().copy(eye).addScaledVector(dir, d).add(b.set(-dir.z, 0, dir.x).multiplyScalar(0.07)).setY(eye.y - 0.36);
  }
  things.letGo = (o) => {
    rig.headBone.getWorldQuaternion(q); const to = spot(o), p0 = o.pos.clone(); o.state = 'hover'; o.t = 0; o.at = p0.clone(); had = null; spark = 0;
    out = { o, at: o.at, to, p0, p1: p0.clone().addScaledVector(b.set(0, 0.12, 1).applyQuaternion(q), 0.12 + o.r), q0: o.mesh.quaternion.clone(), t: 0 }; // first straight out between the teeth, then over to him
    snd.play('drop', { at: o.pos }); motes.puff(o.pos, { n: 16, color: o.color, speed: 0.25, size: 0.018 });
  };
  function carry(dt) {
    if (out) { const o = out.o; if (o.state !== 'hover' || o.at !== out.at) out = null; else {
      out.t = Math.min(1, out.t + dt / DRIFT); const k = out.t * out.t * (3 - 2 * out.t); o.pos.copy(out.p0).multiplyScalar((1 - k) ** 2).addScaledVector(out.p1, 2 * k * (1 - k)).addScaledVector(out.to, k * k); out.at.copy(o.pos); o.mesh.quaternion.slerp(out.q0, 1 - k);
      if ((spark -= dt) < 0) { spark = 0.05; motes.puff(o.pos, { n: 1, color: o.color, speed: 0.05, size: 0.02, spread: o.r * 0.7 }); }
      if (out.t >= 1) { motes.puff(o.pos, { n: 14, color: o.color, speed: 0.35, size: 0.016 }); out = null; } } }
    const o = held(); if (!o) { had = null; return; } if (o !== had) { had = o; from.copy(o.pos); slip = 1; } slip = Math.max(0, slip - dt * 7); // it slides in from where it was caught
    rig.headBone.getWorldQuaternion(q); a.copy(rig.grip); if (o.toy === 'disc') { q.multiply(hang); a.add(b.set(0, 0, o.r * (1 - BITE)).applyQuaternion(q)); }
    o.pos.copy(a).lerp(from, slip * slip); o.mesh.quaternion.copy(q);
  }
  return { open, carry };
}
