// Xeno: how high his eyes are in the headset, standing or sitting, child or grown-up. Everything beside him is set to that height
// (setHeights in main.js). It is measured when he comes in and again whenever it changes for good: he stands up, sits down, or hands the
// headset to someone else. Bending down to pet Xeno or to look at something changes nothing.
//   const stature = createStature({ player, apply })     apply() after every change of player.eye
//   stature.start()             he just came in
//   stature.update(dt, y, busy) every frame: y how high the headset is over the floor;  busy: his hands are on something, so he may only be bending down
//   stature.ready               true once the first measure is done
import { MathUtils } from 'three';

const FIRST = 0.8, LOW = 0.8, HIGH = 1.9;   // seconds of the first measure; the heights it believes, in metres
const UP = { by: 0.1, secs: 1.2 }, DOWN = { by: 0.2, secs: 6 }; // this much higher or lower, for this long. Nobody stretches for a second, but one may well stoop for a few
const STILL = 0.06, SPEED = 0.35;           // metres his head may wander meanwhile; how fast things follow, metres a second
export const STANDING = 1.27;               // eyes above this: he is on his feet, or as high up as if he was (bunkview.js)

export function createStature({ player, apply }) {
  let first = 0, t = 0, from = 0, goal = 0, way = 0;
  return {
    get ready() { return first <= 0; },
    start() { first = FIRST; t = way = goal = 0; },
    update(dt, y, busy) {
      y = MathUtils.clamp(y, LOW, HIGH); if (first > 0) { first -= dt; player.eye = y; apply(); return; }
      const d = y - (goal || player.eye), w = d > UP.by ? 1 : d < -DOWN.by ? -1 : 0;
      if (!w || w !== way || Math.abs(y - from) > STILL || (w < 0 && busy)) { way = w; t = 0; from = y; } else if ((t += dt) > (w > 0 ? UP : DOWN).secs) { goal = y; t = way = 0; }
      if (goal) { const s = goal - player.eye, m = SPEED * dt; if (Math.abs(s) <= m) { player.eye = goal; goal = 0; } else player.eye += Math.sign(s) * m; apply(); }
    },
  };
}
