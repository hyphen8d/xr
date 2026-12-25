// Xeno: the rose crystal. Every day another spot is its favorite. Stroke it there and a rose blush spreads through its body while a
// rose crystal fills up on its tail: one a day, for finding the spot and taking the time.
//   const rose = createRose({ data, day, bud, rest })     rest(): puts the tail's own crystal back as it was
//   rose.open     today's has not been made yet;  rose.k   how full it is, 0..1
//   rose.stroke(dt, strength)   he strokes the right spot;  rose.update(dt)   every frame, true once when it is full
//   rose.blush    how pink the body is, 0..0.6;  rose.drop()   forget about it: something else is happening on the tail
import * as THREE from 'three';
import { FOOD } from './things.js';
import { PER_CRYSTAL } from './care.js';

export const ROSE = 0xff5a70;
const SECONDS = 7, HOLD = 2.5, FADE = 14; // steady stroking to fill it; how long it waits for him; and how slowly it fades after that

export function createRose({ data, day, bud, rest }) {
  const color = new THREE.Color(), pink = new THREE.Color(ROSE); let k = 0, idle = 0, blush = 0, on = false;
  return {
    get open() { return data.roseOn !== day(); }, get k() { return k; }, get blush() { return blush; },
    stroke(dt, s) { if (data.roseOn === day()) return; if (!k) bud.pulse(); on = true; idle = 0; k = Math.min(1, k + dt * Math.min(1, 0.35 + s) / SECONDS); },
    update(dt) {
      blush += (Math.min(0.6, k * 0.9) - blush) * Math.min(1, dt * 2.5); if (!on) return false; idle += dt; if (idle > HOLD) k -= dt / FADE;
      if (k <= 0) { k = 0; on = false; rest(); return false; } if (k >= 1) { k = 0; on = false; data.roseOn = day(); return true; }
      const had = (data.bud || 0) / PER_CRYSTAL; bud.set(had + (1 - had) * k, had ? color.set(FOOD[data.budOf]).lerp(pink, Math.min(1, k * 4)) : pink); return false;
    },
    drop() { k = 0; on = false; },
  };
}
