// Xeno's nest: a round bed as wide as the bunk across the room, made by the same hands: a low horn cradle with a pale rim and gold knobs,
// three thin coils of rope, fleece inside, and two pillows cut from the bunk's own cloth. A full-grown Prowler just fits, curled up nose to tail.
// Every size that has to do with it is here, so the room (ship.js), Xeno (mind.js, wand.js) and the toys (solids.js) agree.
//   NEST { x, z, angle: which way its opening faces, y: its floor, rim: how far out the rope and the cradle reach, high: the top of the rope }
//   PAWS { inside: how far from the middle a small Xeno's paws may go, edge: nearer than this counts as in it, outside: how close they come to the cradle, stand: where it stands before it hops in }
//   buildNest({ horn, rope, quilt, cushion })   (ship.js, before the light is baked)     horn, rope, quilt: Build;  cushion: from ship.js
import * as THREE from 'three';
import { V, col, lerpC, clamp, mix, TAU } from './shipkit.js';
import { QUILT } from './shippaint.js';

const { sin, cos, abs, pow, sqrt, PI } = Math, X = -2.8, Z = -3.6;
export const NEST = { x: X, z: Z, angle: Math.atan2(-0.85 - Z, 0 - X), y: 0.06, rim: 1.05, high: 0.38 }; // it opens toward the pad
export const PAWS = { inside: 0.62, edge: 0.88, outside: 1.17, stand: 1.3 };
const PALE = col(0xf0d6b6), MID = col(0xb58a78), DEEP = col(0x5c3a4c), GOLD = col(0xf0c078); // the bunk's (bunkframe.js)

export function buildNest({ horn: H, rope: K, quilt: Q, cushion }) {
  const GAP = 0.46, at = (a, r, y) => V(X + cos(a) * r, y, Z + sin(a) * r), round = (v, gap) => NEST.angle + gap + v * (TAU - 2 * gap);
  // the cradle: a low hull, its rim, and a post with a gold knob on each side of the way in
  H.surf(44, 2, (u, v) => at(round(1 - u, GAP), 0.975 + 0.045 * sin(v * PI * 0.6), v * 0.15), { c: (u, v) => lerpC(DEEP, MID, v * 0.9), uvs: [10, 0.5] });
  H.tube((v) => at(round(v, GAP), 1.015, 0.152), () => [0.03, 0.032], 6, 44, { ref: V(0, 1, 0), c: PALE, uvs: [1, 12] });
  for (const s of [-1, 1]) { const a = NEST.angle + s * (GAP - 0.02); H.tube((v) => at(a, 0.965 + 0.015 * sin(v * PI), v * 0.4), (v) => 0.052 - 0.014 * v, 8, 6, { c: (u, v) => lerpC(MID, PALE, v * 1.3), uvs: [1, 2] }); H.ball(at(a, 0.965, 0.415), 0.045, 0.04, 0.045, 9, 6, { c: GOLD }); }
  // the rope, each coil a little lighter than the one below
  const coil = (r, y, t, c, gap) => K.tube((v) => { const e = 0.5 - 0.5 * cos(clamp(v) * PI), a = round(mix(v, e, 0.8), gap); return at(a, r, y + 0.007 * sin(a * 5 + r * 9)); }, (v) => t * sqrt(Math.max(0.004, 1 - pow(abs(clamp(v) * 2 - 1), 7))), 9, 46, { ref: V(0, 1, 0), c: (u, v) => c.clone().multiplyScalar(0.92 + 0.1 * sin(v * 40)), uvs: [2, 52] });
  coil(0.925, 0.085, 0.07, col(0xb9803f), GAP); coil(0.945, 0.21, 0.068, col(0xd6a05a), GAP + 0.02); coil(0.925, 0.32, 0.058, col(0xe6b870), GAP + 0.06); coil(0.85, 0.075, 0.048, col(0xe6b870), GAP);
  // the fleece, and two pillows against the back: the bunk's mattress stripe, and the plum of its quilt with a gold star
  Q.lathe(X, Z, (v) => { if (v < 0.15) return [0.9 - v * 0.2, v / 0.15 * (NEST.y + 0.015)]; const r = 0.87 * (1 - v) / 0.85; return [r, NEST.y + 0.03 * pow(r / 0.87, 5)]; }, 28, 7, { uvf: (u, v, p) => QUILT.rug((p.x - X) * 1.3, (p.z - Z) * 1.3) });
  for (const [a, s, c, look] of [[PI + 0.24, 0.17, 0xe8dcc8, QUILT.stripe], [PI - 0.24, 0.15, 0x9a5fb0, QUILT.star]]) { const p = at(NEST.angle + a, 0.87, 0.34); cushion(p.x, p.y, p.z, s, 0.075, 1.05, PI / 2 - NEST.angle - a + PI, c, look); }
}
