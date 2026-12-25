// Xeno: digging. Now and then it smells something in the moss, trots over, digs with its front paws, and tosses up a clump of moss
// with a crystal inside (moss.js). The clump floats to him like any present (present.js), because he shouldn't have to bend down to the floor.
//   const digging = createDig({ rig, things, motes, snd, data, day, save, player, move: { go, slow, faceTo, lend } })
//   digging.due(dt)     true when it is time to go and dig: twice a day at most (DIGS), a little while into the visit
//   digging.begin()     then digging.run(dt) every frame, until it returns true: done, go back to him
import * as THREE from 'three';
import { MOSS } from './moss.js';
import { mossAt } from './shipkit.js';

export const DIGS = [40, 200]; // seconds into a visit (and since the last one) before each of today's finds
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, COLORS = [0xffb52e, 0x3f8cff, 0xff4fa8, 0x8f7bff], SNIFF = 1.1, DIG = 3.2, LOOK = 1.1;
const SPOTS = [[-0.95, -2.05], [0.8, -2.2], [-0.7, -2.45]]; // open moss he can see past the dais, clear of the plant, the stand and the nest

export function createDig({ rig, things, motes, snd, data, day, save, player, move }) {
  const want = rig.want, to = V(), look = V(), paw = V(), hole = V(); let clock = 0, t = 0, there = false, beat = -1, found = false, walk = 0;
  const today = () => (data.digOn === day() ? data.digs : 0), ahead = (d, y = 0) => look.set(rig.pos.x + Math.sin(rig.yaw) * d * rig.size, rig.pos.y + y * rig.size, rig.pos.z + Math.cos(rig.yaw) * d * rig.size);
  function begin() {
    t = walk = 0; there = found = false; beat = -1; rig.pose({ fins: 0.9, pupil: 1, neck: 0.3 }); snd.say('curious'); snd.play('sniff', { at: rig.mouth });
    const far = data.stage >= 3 ? 0.35 * rig.size : 0, list = SPOTS.filter(([x, z]) => mossAt(x, z) > 0.1), s = list[Math.random() * list.length | 0]; to.set(s[0] * (far ? 0.35 : 1), 0, s[1] - far); // a big one stands further back and in the middle, between the plant and the toy stand
  }
  function run(dt) {
    if (!there) { walk += dt; want.look = ahead(1.6, 0.05); want.neck = 0.7; want.wag = 0.6; want.wagSpeed = 11; if (walk < 0.5) { move.slow(dt); want.neck = 1; return false; } if (move.go(to, 1 + rig.size * 0.8, dt, 0.12) && move.faceTo(player.head, dt, 4) < 0.3) { there = true; rig.pose({}); } return walk > 14; }
    move.slow(dt); t += dt; move.faceTo(player.head, dt, 2); const o = rig.anatomy;
    if (t < SNIFF) { want.look = ahead(1.15, 0); want.neck = 1; want.pitch = 0.2; want.wag = 0.5; want.fins = 0.6; if (beat < 0) { beat = 0; snd.play('sniff', { at: rig.mouth }); } return false; }
    if (t < SNIFF + DIG) { // bottom up, front paws flying, moss everywhere
      const k = (t - SNIFF) / DIG, q = (t - SNIFF) * 4.2, n = Math.floor(q), u = q - n, s = n % 2 ? 1 : -1; Object.assign(want, { pitch: 0.42, neck: 0.55, tail: 1, wag: 1.2, wagSpeed: 17, fins: 0.5, lids: 0.75, pupil: 1, headRoll: s * 0.1, roll: s * 0.04 }); want.look = ahead(1.1, 0);
      const p = move.lend('F', s), z0 = o.P.FL1.z; p.set(s * 0.11, 0.03 + 0.17 * Math.max(0, Math.cos(u * Math.PI)), z0 + 0.42 - 0.36 * u); // reach out, scoop back
      if (n !== beat) { beat = n; ahead(z0 + 0.25, 0.02); hole.copy(look); paw.copy(look); motes.puff(paw, { n: 9, color: MOSS, speed: 0.55 + rig.size * 0.3, size: 0.016 + rig.size * 0.012, spread: 0.06 * rig.size, up: -0.2, life: 0.9 }); snd.play('dig', { at: paw, power: clamp(rig.size, 0.3, 1) }); }
      if (k > 0.72) { want.lids = 1.1; if (Math.random() < dt * 14) motes.puff(hole, { n: 1, color: 0xfff2b0, speed: 0.15, size: 0.03, up: 0.5 }); } return false; // something is shining down there
    }
    if (!found) { // a toss of the head, and up it goes
      found = true; want.paw = null; rig.pose({ neck: -0.5, fins: 1, pupil: 1, wag: 1.3, wagSpeed: 15 }); snd.say('proud'); data.digs = today() + 1; data.digOn = day(); clock = 0; motes.puff(hole, { n: 26, color: MOSS, speed: 0.9, size: 0.024, spread: 0.08, up: -0.3 });
      things.bury(hole, COLORS[Math.random() * COLORS.length | 0]); save();
    }
    want.look = look.lerp(things.waiting?.pos || player.head, Math.min(1, dt * 6)); return t > SNIFF + DIG + LOOK;
  }
  return { begin, run, due(dt) { clock += dt; const n = today(); return n < DIGS.length && clock > DIGS[n]; }, visit() { clock = 0; } };
}
