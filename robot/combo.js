// The combo meter: keep your speed up and the bolts you grab count more. Run faster than COMBO.speed
// without stopping and every COMBO.every seconds the multiplier goes up (x2, x3 ... up to COMBO.max).
// Slow right down for more than COMBO.drop seconds, or get caught by a drone, and it drops back to x1.
// It only ever adds: nothing is taken away.

import { tune } from './tune.js';
// tuning (read every frame, so the dev mode can change it)
export const COMBO = tune('combo', {
  on: true,
  speed: 4.5,   // m/s you need to keep above
  every: 6,     // s of keeping it up for each step
  max: 5,
  drop: 1.2,    // s of going slow before it's lost
}, {
  on: [0, 1, 1, 'Combo Meter'], speed: [1, 12, 0.5, 'Keep Above (m/s)'], every: [1, 20, 0.5, 'Seconds Per Step'], max: [2, 10, 1, 'Top Combo (x)'], drop: [0.2, 5, 0.1, 'Slow Before Lost (s)'],
});

export function createCombo() {
  let mult = 1, best = 1, fill = 0, slow = 0;
  return {
    get mult() { return COMBO.on ? mult : 1; },
    get best() { return best; },
    get fill() { return fill; }, // 0..1 towards the next step
    // returns 'up' when the multiplier goes up, 'lost' when it drops back to x1, otherwise ''
    update(dt, speed) {
      if (!COMBO.on) return '';
      if (speed >= COMBO.speed) {
        slow = 0;
        if (mult < COMBO.max) { fill += dt / COMBO.every; if (fill >= 1) { fill = 0; mult++; best = Math.max(best, mult); return 'up'; } }
        else fill = 1;
      } else if (speed < 2) {
        slow += dt;
        if (slow > COMBO.drop && (mult > 1 || fill > 0)) { const was = mult; mult = 1; fill = 0; if (was > 1) return 'lost'; }
      }
      return '';
    },
    lose() { const was = mult; mult = 1; fill = 0; return was > 1; },
    reset() { mult = 1; best = 1; fill = 0; slow = 0; },
  };
}
