// Xeno: the bunk itself, carved from the same horn as the ribs: a hull with a drawer, a mattress, a padded back between two posts, a shelf,
// a picture frame, an arm with a socket for a lamp and an arm with a hook. It is built into the room's own meshes, so it costs no extra draw.
// What goes on it is in bunkitems.js, and where in bunkplaces.js.
//   bunkBlock()     its rough shape in the room, a box and a board, only for the shadows (shade.js)
//   buildBunk({ horn, quilt, light })   (ship.js, before the light is baked)     horn, quilt: Build;  light(p, color, k)
import * as THREE from 'three';
import { V, col, lerpC, mix, TAU } from './shipkit.js';
import { QUILT } from './shippaint.js';
import { BUNK, SPOTS, bunkMatrix, toRoom } from './bunkplaces.js';

const { sin, cos, abs, sign, pow, PI } = Math, PALE = col(0xf0d6b6), MID = col(0xb58a78), DEEP = col(0x5c3a4c), GOLD = col(0xf0c078), PLUM = col(0x7a4a86);
export const RAIL = (x) => 1.6 + 0.12 * cos(x * PI / 2); // the arched rail along the top: how high it is at x
export function bunkBlock() { // closed all round: what is behind it throws no shadow in front of it
  const s = new THREE.Shape(); s.moveTo(-1, 0); s.lineTo(1, 0); for (let i = 0; i <= 6; i++) { const x = 1 - i / 3; s.lineTo(x, RAIL(x)); }
  const board = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.5), hull = new THREE.BoxGeometry(1.86, 0.43, 0.8).translate(0, 0.215, -0.05).toNonIndexed(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...board.attributes.position.array, ...hull.attributes.position.array], 3)); return g.applyMatrix4(bunkMatrix());
}
export function buildBunk({ horn: H, quilt: Q, light }) {
  H.m = Q.m = bunkMatrix(); const box = (a, x, z, n) => { const c = cos(a), s = sin(a); return [sign(c) * pow(abs(c), 2 / n) * x, sign(s) * pow(abs(s), 2 / n) * z]; }; // round-cornered outline
  const line = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))); return (v) => c.getPoint(Math.min(1, Math.max(0, v))).addScaledVector(c.getTangent(Math.min(1, Math.max(0, v))), v < 0 ? v : v > 1 ? v - 1 : 0); };
  // the hull, a little wider at the top and set back so that covers hang in front of it, its rim, and the drawer everything he puts away goes into
  H.surf(44, 5, (u, v) => { const k = 0.93 + 0.07 * sin(v * PI * 0.6), [x, z] = box(-u * TAU, 1.02 * k, 0.445 * k, 5); return V(x, mix(0, 0.42, v), z - 0.045); }, { c: (u, v) => lerpC(DEEP, MID, v * 0.9), uvs: [10, 1] });
  H.tube((v) => { const [x, z] = box(-v * TAU, 1.03, 0.455, 5); return V(x, 0.415, z - 0.045); }, () => [0.035, 0.03], 6, 44, { ref: V(0, 1, 0), c: PALE, uvs: [1, 12] });
  H.surf(36, 1, (u, v) => { const [x, z] = box(-u * TAU, 1.02 * (1 - v), 0.445 * (1 - v), 5); return V(x, 0.405, z - 0.045); }, { c: DEEP, uvs: [4, 1] }); // closed inside, so nobody looks through beside the mattress
  H.surf(10, 7, (u, v) => { const t = 0.985 * sin((v - 0.5) * PI), x = (u - 0.5) * 1.24 * pow(1 - pow(t, 6), 1 / 6), y = 0.23 + 0.112 * t; return V(x, y, 0.41 + 0.018 * sin(u * PI) * sin(v * PI)); }, { c: (u, v) => lerpC(MID, PALE, 0.25 + v * 0.3), uvs: [4, 1] });
  H.tube((v) => { const [x, y] = box(v * TAU, 0.62, 0.112, 6); return V(x, 0.23 + y, 0.411); }, () => 0.012, 4, 28, { ref: V(0, 0, 1), c: DEEP });
  for (const x of [-0.3, 0.3]) H.ball(V(x, 0.24, 0.43), 0.05, 0.022, 0.028, 8, 5, { c: GOLD });
  // the mattress
  Q.surf(36, 8, (u, v) => { const a = u * TAU, q = v * PI, k = pow(sin(q), 0.28), [x, z] = box(-a, 0.95 * k, 0.435 * k, 7); return V(x, 0.45 - cos(q) * 0.05, z); }, { c: col(0xe8dcc8), uvf: (u, v, p) => { const [x, z] = box(-u * TAU, 0.93, 0.8, 7), k = pow(sin(v * PI), 0.28); return QUILT.stripe(x * k, z * k); } });
  // the back: two posts, plump padding between them, and an arched rail on top where keepsakes stand
  for (const s of [-1, 1]) { H.tube(line([[s * 0.99, 0.3, -0.47], [s * 1.02, 0.9, -0.48], [s * 1.0, 1.42, -0.47], [s * 1.03, 1.72, -0.44]]), (v) => 0.055 - 0.02 * v, 7, 10, { c: (u, v) => lerpC(MID, PALE, v), uvs: [1, 3] }); H.ball(V(s * 1.035, 1.745, -0.435), 0.045, 0.045, 0.045, 9, 6, { c: GOLD }); H.tube(line([[s * 0.86, 0, 0.32], [s * 0.915, 0.3, 0.36], [s * 0.94, 0.52, 0.375], [s * 0.94, 0.61, 0.37]]), (v) => 0.05 - 0.012 * v, 7, 7, { c: (u, v) => lerpC(MID, PALE, v * 1.4), uvs: [1, 2] }); H.ball(V(s * 0.94, 0.62, 0.37), 0.045, 0.04, 0.045, 9, 6, { c: GOLD }); }
  const pads = 6, front = (u, v) => { const x = mix(-0.97, 0.97, u), f = u * pads % 1; return V(x, mix(0.44, RAIL(x), v), -0.475 + 0.045 * pow(sin(f * PI), 0.6) * pow(sin(Math.min(1, v * 1.02) * PI), 0.35)); };
  H.surf(pads * 5, 5, front, { c: (u, v) => { const f = abs(sin(u * pads * PI)); return lerpC(DEEP, PLUM, 0.35 + 0.65 * pow(f, 0.7)).multiplyScalar(0.85 + 0.25 * v); }, uvs: [3, 1] });
  H.surf(10, 3, (u, v) => { const x = mix(0.97, -0.97, u); return V(x, mix(0.42, RAIL(x), v), -0.5); }, { c: DEEP, uvs: [3, 1] });
  H.tube((v) => { const x = mix(-1.0, 1.0, v); return V(x, RAIL(x), -0.475); }, () => [0.035, 0.055], 7, 18, { ref: V(0, 1, 0), c: PALE, uvs: [1, 6] });
  // the shelf, on two little brackets
  { const [x, y, z] = SPOTS.shelf.p; H.surf(20, 4, (u, v) => { const k = v < 0.3 ? v / 0.3 : v > 0.7 ? (1 - v) / 0.3 : 1, [a, b] = box(-u * TAU, 0.18 * k, 0.105 * k, 6); return V(x + a, y - 0.028 + 0.028 * Math.min(1, Math.max(0, (v - 0.3) / 0.4)), z + (b < 0 ? b * 1.4 : b)); }, { c: PALE, uvs: [3, 1] }); for (const s of [-1, 1]) H.tube(line([[x + s * 0.12, y - 0.17, -0.5], [x + s * 0.12, y - 0.13, -0.42], [x + s * 0.12, y - 0.02, z + 0.05]]), () => 0.012, 5, 6, { c: GOLD }); }
  // the picture frame
  { const [x, y] = SPOTS.frame.p; H.tube((v) => { const [a, b] = box(v * TAU, 0.351, 0.271, 12); return V(x + a, y + b, -0.398); }, () => [0.026, 0.028], 6, 40, { ref: V(0, 0, 1), c: GOLD, uvs: [1, 6] }); // it stands on a block that reaches back into the padding
    H.surf(28, 1, (u, v) => { const [a, b] = box(u * TAU, 0.356, 0.276, 12); return V(x + a, y + b, mix(-0.5, -0.4, v)); }, { c: DEEP, uvs: [4, 1] }); }
  // the lamp's arm and cup, and the hook
  { const [x, y, z] = SPOTS.lamp.p; H.tube(line([[1.0, 0.86, -0.45], [0.97, 0.9, -0.3], [0.88, 0.98, -0.25], [x, y - 0.05, z]]), (v) => 0.03 - 0.012 * v, 6, 9, { c: PALE }); H.surf(12, 4, (u, v) => { const a = -u * TAU, r = [0.012, 0.05, 0.066, 0.056, 0.05][Math.round(v * 4)], h = [-0.06, -0.045, -0.004, -0.002, -0.012][Math.round(v * 4)]; return V(x + cos(a) * r, y + h, z + sin(a) * r); }, { c: GOLD }); }
  { const [x, y, z] = SPOTS.hook.p; H.tube(line([[-1.02, 1.62, -0.44], [-1.0, 1.77, -0.33], [-0.985, 1.79, -0.2], [x, 1.73, z + 0.015], [x, y - 0.005, z + 0.02], [x, y - 0.02, z - 0.005], [x, y, z - 0.03]]), (v) => 0.024 - 0.015 * v, 6, 14, { c: PALE }); }
  H.m = Q.m = null; light(toRoom(V(0, 1.55, 0.9)), col(0xffc070), 0.75); light(toRoom(V(0.3, 0.9, 1.3)), col(0xc09aff), 0.35);
}
