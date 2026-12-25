// Xeno: a crystal is a present. It sails over Xeno's head and floats in front of him, nearer than Xeno's face and to one side, so nothing
// can hide it. There it shines and chimes until he takes it: it never leaves by itself. Taken, it bursts into sparks and flies to
// where crystals are counted: the jar in the headset, the counter on a screen.
//   const present = createPresent({ things, rig, motes, snd, buzz, viewer, screen, still, goal })
//     viewer() his eyes;  screen() playing on a screen?;  still() true: stay put (the Maker's close-up);  goal(out) where a taken one flies;  front(out) where Xeno sits when it is home, so a present doesn't swing about while it walks
//   things.shed(from, color, size)   makes one;  things.take(crystal, hand)   he takes it
//   things.waiting                   the one that has waited longest, or null;  things.nudge()   Xeno pushes it a little closer (mind.js)
//   things.bury(from, color)         one in a clump of moss (moss.js), to brush clean first;  things.rub(crystal, ray)   he rubs it on a screen
import * as THREE from 'three';
import { createMoss } from './moss.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, SMALL = 0.036, MOST = 3; // SMALL: metres, in the jar. More than MOST waiting: the oldest goes on its own

export function createPresent({ things, rig, motes, snd, buzz, viewer, screen, still, goal, hint, front }) {
  const moss = createMoss({ motes, snd, buzz }); moss.onBare = () => hint.done('moss');
  const a = V(), b = V(), c = V(), dir = V(0, 0, -1), side = V(), mine = () => things.items.filter(o => o.kind === 'crystal' && o.state !== 'home'), chime = (o, vol) => snd.play('crystal', { at: o.pos, vol });
  function spot(o, out) { // in front of him, toward Xeno but always short of its mouth, a little to the left
    const eye = viewer(); if (o.place === undefined) { const used = mine().map(q => q.place); o.place = 0; while (used.includes(o.place)) o.place++; } const i = o.place; front(a).sub(eye).setY(0); if (a.lengthSq() > 0.01) dir.copy(a).normalize(); side.set(dir.z, 0, -dir.x);
    const gap = b.copy(rig.mouth).sub(eye).setY(0).dot(dir), d = clamp(gap - 0.12, 0.24, screen() ? 0.75 : 0.42) * (1 - 0.09 * (o.near || 0));
    return out.copy(eye).addScaledVector(dir, d).addScaledVector(side, 0.17 + 0.1 * i + (o.moss ? 0.03 * Math.sign(i) : 0)).setY(eye.y - 0.17 + 0.03 * i);
  }
  const faceHim = (o, turn) => { o.mesh.lookAt(viewer()); o.mesh.rotateY(turn); }; // a heart (o.faces) only sways, so he never sees it edge on
  function take(o, h, all) { // all: whatever is still on it
    if (o.state !== 'hover') return; if (all) moss.strip(o); else if (o.moss) { if (h) moss.touch(o, h.points?.length ? [h.tip, h.palm, ...h.points] : [h.tip, h.palm], h); return; } o.state = 'home'; o.t = 0; o.from.copy(o.pos); snd.play('crystalGet', { at: o.pos }); if (h) buzz(h, 0.8, 70);
    motes.puff(o.pos, { n: 26, color: o.color, speed: 0.7, size: 0.02 }); motes.puff(o.pos, { n: 10, color: 0xffffff, speed: 0.35, size: 0.026 });
  }
  things.take = take; things.rub = (o, ray, n) => moss.rub(o, ray, n);
  things.bury = (from, color) => moss.wrap(things.shed(from, color, 0.02));
  things.nudge = () => { for (const o of mine()) if (o.state === 'hover') { o.near = Math.min(3, (o.near || 0) + 1); o.hop = 1; chime(o, 0.8); motes.puff(o.pos, { n: 12, color: o.color, speed: 0.3, size: 0.018 }); } };
  things.guide = (o, dt, clock, hands) => { // one crystal, every frame
    const SIZE = (screen() ? 0.072 : 0.05) * (o.moss ? 1.25 : 1); let size = SIZE; if (o.moss) moss.update(o, dt); o.spark = (o.spark || 0) - dt;
    if (o.state === 'pop') { // up from the tail, over Xeno's head, down to him
      const t = Math.min(1, o.t / 1.5), k = t * t * (3 - 2 * t); spot(o, o.at ||= V()); c.copy(rig.head).setY(Math.min(2.9, Math.max(rig.head.y + rig.size * 0.75, o.from.y + 0.15))); c.multiplyScalar(2).addScaledVector(o.from, -0.5).addScaledVector(o.at, -0.5); // the curve passes right over its head
      o.pos.copy(o.from).multiplyScalar((1 - k) ** 2).addScaledVector(c, 2 * k * (1 - k)).addScaledVector(o.at, k * k); size = THREE.MathUtils.lerp(o.size0 || 0.001, SIZE, Math.min(1, o.t)); if (o.faces) faceHim(o, (1 - t) ** 2 * 12.57); else o.mesh.rotation.y += dt * (3 + 9 * (1 - t));
      if (o.spark < 0) { o.spark = 0.04; motes.puff(o.pos, { n: 2, color: o.color, speed: 0.06, size: 0.02 }); } if (t >= 1) { o.state = 'hover'; o.t = o.wait = 0; o.ring = 2.5; chime(o); }
      if (mine().length > MOST) { const old = mine().find(q => q.state === 'hover'); if (old) take(old, null, true); }
    } else if (o.state === 'hover') {
      o.wait += dt; spot(o, a); if (!still() && !hands.some(h => h.on && h.tip.distanceTo(o.pos) < 0.25) && a.distanceTo(o.at) > (o.move ? 0.02 : 0.14 - 0.03 * (o.near || 0))) o.move = true; else o.move = false; if (o.move) o.at.lerp(a, Math.min(1, dt * 3)); // it follows him if he moves, but holds still when he reaches for it
      o.hop = Math.max(0, (o.hop || 0) - dt * 1.8); o.pos.lerp(a.copy(o.at).setY(o.at.y + Math.sin(clock * 2) * 0.012 + Math.sin(o.hop * Math.PI) * 0.05), Math.min(1, dt * 8)); if (o.faces) faceHim(o, Math.sin(o.wait * 1.8) * 0.3 + o.hop * 6.283); else o.mesh.rotation.y += dt * (1.2 + 8 * o.hop); size = SIZE * (1 + 0.1 * Math.sin(clock * 4) + 0.3 * o.hop);
      if (o.spark < 0) { o.spark = 0.13; motes.puff(o.pos, { n: 1, color: o.color, speed: 0.05, size: 0.022, spread: 0.05, up: 0.12 }); motes.puff(b.copy(o.pos).setY(o.pos.y + size * 0.5), { n: 1, color: 0xfff2d8, speed: 0, size: size * 4, life: 0.7, spread: 0, up: 0 }); } // sparks, and a soft halo
      if (o.wait > o.ring) { o.ring = o.wait + 3.5; chime(o, 0.35); }
    } else { // taken
      const t = Math.min(1, o.t / 0.7), k = t * t; goal(b); o.pos.lerpVectors(o.from, b, k); o.pos.y += Math.sin(k * Math.PI) * 0.08; o.mesh.rotation.y += dt * 14; size = THREE.MathUtils.lerp(SIZE * 1.25, SMALL * 0.7, t); if (o.spark < 0) { o.spark = 0.03; motes.puff(o.pos, { n: 1, color: o.color, speed: 0.04, size: 0.018 }); }
      if (t >= 1) { motes.puff(o.pos, { n: 10, color: o.color, speed: 0.25, size: 0.016 }); things.collect(o); return; }
    }
    o.mesh.material.emissiveIntensity = o.state === 'hover' ? 0.7 + 0.3 * Math.sin(clock * 4) : 0.6; o.mesh.scale.setScalar(Math.max(0.0001, size));
  };
}
