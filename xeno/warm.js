// Xeno: the Ship Job "Pet Xeno". While that job is on, every stroke fills its marks with violet light, the ribbon's colour, from its paws up
// to its ears, so it shows from every side. At the top that is one of the four: Xeno shines all over, and it starts again at the paws.
// The rose blush (rose.js) colours the whole skin pink. This one only lights the marks, one after another.
//   const warm = createWarm({ U, rig, snd, motes, on })     on(): is that job the one he is on?
//   warm.update(dt, k, stroking)   every frame: k = how far this one has come, 0..1 (mind.warmth)
//   warm.done()                    one is finished;  warm.k  how far the light has come, warm.shine  0..1 how bright
import * as THREE from 'three';

const LINGER = 5, SHINE = 1.8; // seconds it stays after he stops, and how long the full glow lasts. What he filled is kept, and shows again with the next stroke
export function createWarm({ U, rig, snd, motes, on }) {
  let k = 0, shine = 0, idle = 99, full = 0, body = null, low = 0, high = 1; const w = U.uWarm.value, p = new THREE.Vector3();
  return {
    get k() { return k; }, get shine() { return shine; },
    done() { full = SHINE; k = 1; idle = 0; snd.play('scan', { vol: 0.5 }); for (const b of [rig.head, rig.pos]) motes.puff(p.copy(b), { n: 18, color: 0xb98cff, speed: 0.45, size: 0.02, spread: rig.size * 0.3, up: 0.3 }); },
    update(dt, now, stroking) {
      if (body !== rig.anatomy) { body = rig.anatomy; const g = rig.group.children.find(o => o.isSkinnedMesh).geometry; g.computeBoundingBox(); low = g.boundingBox.min.y; high = g.boundingBox.max.y; } idle = stroking ? 0 : idle + dt; full = Math.max(0, full - dt);
      if (!full) k = now; // while it shines, the next one already counts, but shows when the shine is over
      const want = full ? 1 : on() && idle < LINGER ? 1 : 0; shine += (want - shine) * Math.min(1, dt * (want ? 5 : 1.6)); if (shine < 0.005) shine = 0;
      w.set(THREE.MathUtils.lerp(low, high, k), shine, Math.sin(Math.min(1, full / SHINE) * Math.PI));
    },
  };
}
