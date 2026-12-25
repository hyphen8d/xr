// Xeno's room: a living ship. Low sun comes through a great window and vines throw moving shade on the floor; a lantern tree
// leans over the nest; moss bends underfoot; and small sky jellies keep Xeno company.
//
//   import { createShip } from './ship.js'
//   const ship = createShip({ scene, renderer });      // builds everything and adds it to the scene
//   ship.update(dt, time)                              // every frame (seconds)
//   ship.react({ rig, joy, state, glow, hands, head }) // every frame: who is where, so the room can answer
//   ship.shade(object)                                 // this object (and all inside it) throws a shadow
//   ship.growth(0..1)                                  // lights the ring in the floor around the pad
//   ship.stage(0..4, lit)                              // lights that many lamps over the sealed door, one per size; lit: one was lit just now. ship.lamps: where they are
//   ship.flare()                                       // the newest piece of the ring flashes (signs.js)
//   ship.door.wake() .hover(on)                        // its signs answer;  .at .plane .spot(x, y, out)   where it is
//   ship.dais.setHeight(0..0.92)                       // top of the round pad, in metres
//   ship.dais.{x,z,r} · ship.nest.{x,z,r,y,gate} · ship.door.{x,y,z} · ship.lights · ship.env (reflections)
//
// Metres, floor at y = 0, the player stands at (0,0,0) facing -z. The camera needs far >= 110.
// shipkit.js builder, textures and materials (and how the light works), shiptree.js what grows, shipmoss.js the moss, shiplife.js what moves about.
import * as THREE from 'three';
import { Build, CX, CZ, R, H, D2R, TAU, CH, ACTORS, WIN, SUN, SUNHOLE, SWAY, LEVEL, OUT, V, col, WHITE, lerpC, mix, clamp, smooth, rnd, rr, reseed, prof, wall, ARC, strut,
  roomMaterial, glowMaterial, wallTexture, hornTextures, weaveTextures, leafShade, floorTexture, skyTexture, planetTexture } from './shipkit.js';
import { growTree, growVines, growPlants, C, NESTX, NESTZ } from './shiptree.js';
import { growCarpet, carpetGeometry, growSprigs, mossMaterial } from './shipmoss.js';
import { LEAF, leafTexture, moonTexture, QUILT, quiltTextures } from './shippaint.js';
import { HATCH, PLACES } from './stations.js';
import { TOP } from './care.js';
import { buildBunk } from './bunkframe.js';
import { BUNK } from './bunkplaces.js';
import { createDrifters, createBlooms, createPetals, createGiant } from './shiplife.js';

const { sin, cos, abs, min, max, pow, sqrt, PI } = Math;
const STANDS = Object.values(PLACES).flatMap(p => [p.rest, p.here]); // the moss lies flat under these
const DAIS = { x: 0, z: -0.85, r: 0.5 };
const OPEN = Math.atan2(DAIS.z - NESTZ, DAIS.x - NESTX), GAP = 0.4;                       // the nest's way in faces the pad
const NEST = { x: NESTX, z: NESTZ, r: 0.85, y: 0.07, gate: { x: NESTX + cos(OPEN) * 1.6, z: NESTZ + sin(OPEN) * 1.6 } };
const DOOR_A = 73 * D2R, DOOR_Y = 1.55;                                                    // angle from the window, to the right
const S_TOP = 6.0, RAIL = 0.95;                                                            // where wall becomes ceiling; the height of the rail
const RIBS = [54, 92, 117, 138, 159, 180, -159, -138, -116, -92, -54].map((d) => d * D2R);
const HORN = [col(0xf0d6b6), col(0xb58a78), col(0x5c3a4c)], AMBER = C.amber, HONEY = C.honey, LILAC = C.lilac;

export function createShip({ scene, renderer }) {
  reseed(7);
  const group = new THREE.Group(); group.name = 'xeno-ship';
  const aniso = min(4, renderer.capabilities.getMaxAnisotropy());
  const U = { uTime: { value: 0 }, uGrow: { value: 0 }, uFlare: { value: 0 }, uTouch: { value: 0 }, uGlyph: { value: 0.25 }, uLamp: { value: [0.14, 0.14, 0.14, 0.14] }, uCalm: { value: 0 }, uJoy: { value: 0 }, uSunK: { value: 1 }, uBake: { value: 1 }, uMood: { value: new THREE.Vector2() }, uMoodAt: { value: V(2.1, 1.3, -4.7) },
    uLeaves: { value: leafShade() }, uAct: { value: Array.from({ length: ACTORS }, () => new THREE.Vector4(0, -9, 0, 0)) } };
  const W = new Build(), H1 = new Build(), K = new Build(), P = new Build(), G = new Build(), F = new Build(), D = new Build(), DK = new Build(), DG = new Build(), T = new Build(), Q = new Build(); P.plain = LEAF.plain;
  const halos = [], baked = [], L = {
    halo: (p, size, c, a, ch = 0, prm = 0, sway = 0) => halos.push({ p, size, c: c.clone().multiplyScalar(a), ch, prm, sway }),
    light: (p, c, i) => baked.push({ p, c, i }),
  };

  /* the shell */
  F.surf(56, 15, (u, v) => { const r = max(v, 0) * 7.5, a = u * TAU; return V(CX + sin(a) * r, 0, CZ - cos(a) * r); });
  for (let i = 0; i < F.pos.length / 3; i++) { F.uv[i * 2] = (F.pos[i * 3] + 7.5) / 15; F.uv[i * 2 + 1] = 1 - (F.pos[i * 3 + 2] + 10) / 15; }
  // walls: warm russet panels below the rail, plum above, almost night under the roof
  const plaster = (s) => lerpC(lerpC(col(0x8f6aa0), col(0x5f56a0), smooth(0.9, 3.4, s)), col(0x363a80), smooth(3, 6.4, s)), span = TAU - 2 * WIN.edge;
  W.surf(72, 12, (u, v) => wall(WIN.edge + u * span, mix(RAIL, S_TOP, v)), { c: (u, v) => plaster(mix(RAIL, S_TOP, v)), uvs: [9, 1.6] });
  H1.surf(200, 3, (u, v) => wall(WIN.edge + u * span, v * RAIL, 0.05 + 0.05 * abs(sin(u * PI * 50))), { c: (u, v) => lerpC(col(0x4a2c48), col(0x7a4a62), v).multiplyScalar(0.7 + 0.4 * abs(sin(u * PI * 50))), uvs: [50, 1] });
  H1.tube((v) => wall(WIN.edge + v * span, RAIL, 0.08), () => 0.055, 6, 72, { ref: V(0, 1, 0), c: HORN[0], uvs: [1, 30] });
  // the window's surround: from the opening out to the edges of its section
  const rim = (a, grow = 1) => pow(pow(abs(cos(a)) / (WIN.half * grow), 2.8) + pow(abs(sin(a)) / (WIN.h * grow), 2.8), -1 / 2.8);
  const box = (a) => { const c = cos(a), s = sin(a); return min(c ? WIN.edge / abs(c) : 1e9, s > 0 ? (S_TOP - WIN.s) / s : s < 0 ? WIN.s / -s : 1e9); };
  W.surf(64, 4, (u, v) => { const a = u * TAU, r = mix(rim(a), box(a) * 1.01, v); return wall(cos(a) * r, max(0, WIN.s + sin(a) * r)); }, { flip: true, c: (u, v) => plaster(WIN.s + sin(u * TAU) * mix(rim(u * TAU), box(u * TAU), v)), uvs: [9, 0.5] });
  W.surf(54, 6, (u, v) => wall(u * TAU, mix(S_TOP, ARC.len - 0.02, v)), { c: (u, v) => lerpC(col(0x363a80), col(0x6a5080), v * v), uvs: [9, 2] });
  H1.tube((v) => wall(v * TAU, S_TOP, 0.05), () => 0.1, 6, 64, { ref: V(0, 1, 0), c: HORN[1], uvs: [1, 30] });
  H1.lathe(CX, CZ, (v) => [7.08 + 0.4 * v, 0.16 * sin(v * PI / 2)], 60, 2, { flip: true, c: HORN[2], uvs: [40, 1] });

  // ribs of polished horn that carry the roof
  const horn = (v) => lerpC(HORN[0], HORN[1], v * 1.5);
  const rib = (th, s0, k) => {
    H1.tube((v) => wall(th, mix(s0, ARC.len - 0.55, v), 0.08), (v) => { const c = clamp(v), b = k * (mix(0.21, 0.12, clamp(c * 1.3)) + (s0 ? 0 : 0.17 * pow(1 - clamp(c * 7), 2) + 0.07 * Math.exp(-pow((c * ARC.len - RAIL) * 6, 2)))); return [b * 0.8, b * 1.2]; }, 8, 20, { ref: V(cos(th), 0, sin(th)), c: (u, v) => horn(v), uvs: [1, 7] });
    if (!s0) for (const s of [1.75]) { const p = wall(th, s, 0.36); G.ball(p, 0.055, 0.1, 0.055, 7, 5, { c: AMBER.clone().multiplyScalar(1.1), ch: CH.breathe, p: th * 3 }); L.halo(p, 0.55, AMBER, 0.22, CH.breathe, th * 3); L.light(wall(th, s, 0.75), AMBER, 0.3); }
  };
  RIBS.forEach((th) => rib(th, 0, 1)); [-21, 21].forEach((d) => rib(d * D2R, WIN.s + WIN.h + 0.1, 0.75));
  // the eye of the roof, where they meet
  H1.tube((v) => V(CX + cos(v * TAU) * 0.62, H - 0.1, CZ - sin(v * TAU) * 0.62), () => [0.12, 0.13], 8, 30, { ref: V(0, 1, 0), c: HORN[0], uvs: [1, 9] });
  G.lathe(CX, CZ, (v) => [0.6 * cos(v * PI / 2), H - 0.1 - 0.22 * sin(v * PI / 2)], 20, 5, { flip: true, c: (u, v) => lerpC(AMBER, C.ivory, v).multiplyScalar(0.45 + 0.4 * v), ch: CH.breathe }); L.light(V(CX, H - 0.6, CZ), HONEY, 1.1); L.halo(V(CX, H - 0.4, CZ), 1.6, HONEY, 0.16, CH.breathe);

  // the window: a thick horn lip, a thread of light inside it, two struts and a crossbar grown like a leaf's veins
  const lip = (a, g, inset) => { const r = rim(a, g); return wall(cos(a) * r, WIN.s + sin(a) * r, inset); };
  H1.tube((v) => lip(v * TAU, 1.03, 0.06), () => 0.19, 9, 64, { ref: V(0, 0.05, 1), c: (u, v) => lerpC(HORN[1], HORN[0], 0.5 + 0.5 * cos(u * TAU)), uvs: [1.5, 22] });
  H1.tube((v) => lip(v * TAU, 1.13, 0.05), () => 0.06, 5, 72, { ref: V(0, 0.05, 1), c: HORN[2], uvs: [1, 20] });
  G.tube((v) => lip(v * TAU, 0.955, 0.12), () => 0.012, 3, 64, { ref: V(0, 0.05, 1), c: HONEY });
  for (const sg of [-1, 1]) H1.tube((v) => { const y = v * 2 - 1; return wall(sg * strut(y), WIN.s + y * WIN.h * 0.98, 0.04); }, (v) => 0.06 + 0.1 * pow(abs(v * 2 - 1), 4), 7, 16, { c: (u, v) => lerpC(HORN[0], HORN[1], abs(v * 2 - 1)), uvs: [1, 6] });

  // sealed door
  const dn = V(-sin(DOOR_A), 0, cos(DOOR_A)), dr = V(0, 1, 0).cross(dn), dp = wall(DOOR_A, DOOR_Y).addScaledVector(dn, 0.24);
  const DM = new THREE.Matrix4().makeBasis(dr, V(0, 1, 0), dn).setPosition(dp);
  H1.m = G.m = DM;
  const ring = (r, z, rad, o, n = 40) => H1.surf(7, n, (u, v) => { const a = v * TAU, b = u * TAU, q = r + cos(b) * rad[0]; return V(cos(a) * q, sin(a) * q, z + sin(b) * rad[1]); }, { flip: true, ...o });
  ring(1.36, 0, [0.21, 0.24], { c: (u, v) => lerpC(HORN[1], HORN[0], 0.55 + 0.3 * sin(v * TAU * 12)), uvs: [2, 9] });
  ring(1.13, 0.05, [0.05, 0.06], { c: col(0xf0c078) }, 36);
  for (let i = 0; i < 8; i++) H1.surf(4, 6, (u, v) => { // eye-shaped blades, each riding over the next; blue, so it is never mistaken for the Maker's red hatch
    const r = mix(0.3, 1.12, u), a = (i + v) / 8 * TAU + (1 - u) * 0.95; return V(cos(a) * r, sin(a) * r, -0.02 + 0.075 * (v < 0.9 ? v / 0.9 : (1 - v) * 10) + 0.07 * (1 - u));
  }, { c: (u, v) => lerpC(col(0x121640), col(0x4c62b8), v * 0.9), uvs: [2, 1] });
  H1.surf(16, 5, (u, v) => { const a = u * TAU, r = 0.36 * cos(v * PI / 2); return V(cos(a) * r, sin(a) * r, 0.06 + 0.13 * sin(v * PI / 2)); }, { c: col(0x2c1428), uvs: [3, 1] });
  const arc = (x, y, r, w, a0, a1, z, o) => G.surf(1, max(2, Math.ceil(abs(a1 - a0) * 4)), (u, v) => { const a = mix(a0, a1, v), q = r + (u - 0.5) * w; return V(x + cos(a) * q, y + sin(a) * q, z); }, o);
  const gl = (p) => ({ c: AMBER.clone().multiplyScalar(2.2), ch: CH.glyph, p });
  // the big glyph: a little creature curled round a star
  arc(0, 0, 0.2, 0.035, 0.5, 5.3, 0.2, gl(0)); arc(0.03, 0.02, 0.1, 0.03, 2.4, 6.6, 0.2, gl(1)); arc(0.03, 0.02, 0.022, 0.044, 0, TAU, 0.205, gl(2)); arc(0.2, -0.02, 0.018, 0.036, 0, TAU, 0.2, gl(3));
  for (let i = 0; i < 12; i++) { // twelve small ones round the frame
    const a = i / 12 * TAU + 0.26, x = cos(a) * 1.36, y = sin(a) * 1.36, t = rnd() * TAU;
    arc(x, y, 0.07, 0.02, t, t + rr(2.2, 4.8), 0.262, gl(i)); arc(x, y, 0.012, 0.024, 0, TAU, 0.262, gl(i));
    if (i % 2) arc(x, y, 0.04, 0.016, t + 3, t + 4.6, 0.262, gl(i));
  }
  const lampP = [];
  for (let i = 0; i < TOP; i++) { // the lamps, one for each size there is now (care.js), each bigger than the last
    const big = 0.6 + i * 0.42, a = (90 + (TOP - 1) * 15 - i * 30) * D2R, x = cos(a) * (1.72 + big * 0.12), y = sin(a) * (1.72 + big * 0.12), z = 0.12 + 0.05 * sin(a);
    H1.ball(V(x, y, z - 0.06), 0.19 * big, 0.19 * big, 0.15, 10, 6, { c: HORN[1], uvs: [2, 1] });
    G.ball(V(x, y, z + 0.06), 0.12 * big, 0.12 * big, 0.1, 12, 8, { c: AMBER.clone().multiplyScalar(1.7), ch: CH.lamp + i });
    const w = V(x, y, z + 0.18).applyMatrix4(DM); lampP.push(w); L.halo(w, 0.75 * big, AMBER, 0.55, CH.lamp + i);
  }
  H1.m = G.m = null;
  L.light(dp.clone().addScaledVector(dn, 0.6), HONEY, 0.35);


  /* what stands in the room */
  const tree = growTree({ bark: H1, leaf: P, glow: G }, L); growVines({ leaf: P }); growPlants({ bark: H1, leaf: P, glow: G }, L);
  // the moss: it leaves room for the ring round the pad, the nest, the hatch and whatever stands on it
  const GAPS = [[DAIS.x, DAIS.z, 0.765], [NEST.x, NEST.z, 1.33], [...HATCH, 0.205]], ROOM = [...GAPS, ...STANDS.map(([x, z]) => [x, z, 0.17])], open = (x, z) => min(...ROOM.map(([a, b, r]) => Math.hypot(x - a, z - b) - r)), M = new Build(); growCarpet(M, open); growSprigs({ leaf: P, glow: G }, L, open);

  // the nest: coils of rope with a gap to walk through, fleece inside, two pillows
  const coil = (r, y, t, c, gap) => K.tube((v) => { const e = 0.5 - 0.5 * cos(clamp(v) * PI), a = OPEN + gap + mix(v, e, 0.8) * (TAU - 2 * gap); return V(NEST.x + cos(a) * r, y + 0.012 * sin(a * 5 + r * 9), NEST.z + sin(a) * r); }, (v) => t * sqrt(max(0.004, 1 - pow(abs(clamp(v) * 2 - 1), 7))), 9, 46, { ref: V(0, 1, 0), c: (u, v) => c.clone().multiplyScalar(0.92 + 0.1 * sin(v * 40)), uvs: [2, 34] });
  coil(1.2, 0.1, 0.135, col(0xb9803f), GAP); coil(1.25, 0.29, 0.125, col(0xd6a05a), GAP + 0.03); coil(1.2, 0.46, 0.11, col(0xe6b870), GAP + 0.09); coil(1.08, 0.1, 0.09, col(0xe6b870), GAP);
  Q.lathe(NEST.x, NEST.z, (v) => { if (v < 0.15) return [1.17 - v * 0.2, v / 0.15 * 0.1]; const r = 1.14 * (1 - v) / 0.85; return [r, NEST.y + 0.03 * pow(r, 5)]; }, 28, 7, { uvf: (u, v, p) => QUILT.rug(p.x - NEST.x, p.z - NEST.z) });
  // a square cushion, plump in the middle: s wide, t thick, lying flat or leaning (tip, turn)
  const cushion = (x, y, z, s, t, tip, turn, c, look) => { Q.m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tip, turn, 0, 'YXZ')).setPosition(x, y, z); Q.surf(16, 8, (u, v) => { const a = u * TAU, q = v * PI, r = s * pow(sin(q), 0.7) / pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), 0.2), k = r / s; return V(cos(a) * r, -cos(q) * t * (1 - 0.35 * pow(min(1, k), 3)), -sin(a) * r); }, { c: col(c), uvf: (u, v) => { const a = u * TAU, k = min(0.98, pow(sin(v * PI), 0.7)) / pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), 0.2) * 0.86; return look(cos(a) * k, sin(a) * k); } }); Q.m = null; };
  for (const [a, r, s, c] of [[PI + 0.35, 0.84, 0.27, 0x3f98a4], [PI - 0.5, 0.88, 0.23, 0xf0708c]]) cushion(NEST.x + cos(OPEN + a) * r, 0.31, NEST.z + sin(OPEN + a) * r, s, 0.13, 0.75, PI / 2 - OPEN - a + PI, c, c === 0x3f98a4 ? QUILT.star : QUILT.stripe);
  // a caretaker's corner behind the player: someone sat here and watched, long before Colson
  { const p = wall(170 * D2R, 0, 1.0), q = (x, y, z, s, t, tip, turn, c, look) => cushion(p.x + x, y, p.z + z, s, t, tip, turn, c, look); q(0, 0.13, 0, 0.6, 0.14, 0, 0.15, 0xd8604a, QUILT.stripe); q(-0.28, 0.5, 0.3, 0.29, 0.12, -1.25, 0.2, 0xffc060, QUILT.star); q(0.32, 0.47, 0.32, 0.27, 0.12, -1.2, -0.25, 0x3f98a4, QUILT.stripe); q(0.72, 0.1, -0.42, 0.25, 0.1, 0, 0.7, 0xf0dcc0, QUILT.star); }

  buildBunk({ horn: H1, quilt: Q, light: L.light });

  // the pad: a carved horn stand and a coral cushion with gold piping; around it the growth ring
  H1.lathe(DAIS.x, DAIS.z, (v) => { const a = (1 - v) * PI; return [0.565 + 0.035 * cos(a) * -1, 0.034 * sin(a)]; }, 40, 4, { flip: true, c: HORN[0], uvs: [12, 1] });
  H1.lathe(DAIS.x, DAIS.z, (v) => { const a = (1 - v) * PI; return [0.765 + 0.032 * cos(a) * -1, 0.034 * sin(a)]; }, 44, 4, { flip: true, c: HORN[0], uvs: [14, 1] });
  H1.lathe(DAIS.x, DAIS.z, (v) => [mix(0.75, 0.59, v), 0.008], 40, 1, { c: col(0x2c1520) });
  for (const sg of [-1, 1]) for (let i = 0; i < 12; i++) G.surf(1, 3, (u, v) => { // fills from the player's side round to the back
    const a = sg * (i + 0.07 + v * 0.86) / 12 * PI, r = 0.625 + u * 0.085; return V(DAIS.x + sin(a) * r, 0.014, DAIS.z + cos(a) * r);
  }, { flip: sg < 0, c: col(0xff9a2c).multiplyScalar(1.1), ch: CH.growth, p: (i + 1) / 12 });
  D.lathe(0, 0, (v) => [0.4 + 0.05 * pow(v, 6) + 0.02 * cos(v * 3), mix(-0.95, -0.12, v)], 48, 8, { c: (u, v) => lerpC(HORN[2], HORN[1], v).multiplyScalar(0.75 + 0.35 * abs(sin(u * PI * 16))), uvs: [8, 2] });
  D.tube((v) => V(cos(v * TAU) * 0.465, -0.115, -sin(v * TAU) * 0.465), () => 0.026, 7, 40, { ref: V(0, 1, 0), c: HORN[0], uvs: [1, 8] });
  DK.lathe(0, 0, (v) => { if (v < 0.5) { const a = v * 2 * PI - PI / 2; return [0.42 + 0.08 * cos(a), -0.05 + 0.05 * sin(a)]; } return [0.42 * (1 - (v - 0.5) * 2), 0]; }, 36, 16, { c: (u, v) => WHITE.clone().multiplyScalar(0.55 + 0.45 * smooth(0.05, 0.5, v)), uvf: (u, v) => { const a = u * TAU, r = v < 0.5 ? 0.42 + (0.5 - v) * 0.32 : 0.42 * (1 - (v - 0.5) * 2); return QUILT.pad(cos(a) * r, -sin(a) * r); } });
  DG.lathe(0, 0, (v) => [0.452, -0.165 + v * 0.02], 36, 1, { c: AMBER });

  // a mobile over the nest, turning slowly: a small sun and the worlds around it
  { const s = (x, y, z, r, c) => T.ball(V(x, y, z), r, r, r, 10, 8, { c: col(c), uvs: [2, 1] }), rod = (a, b, r = 0.005) => T.tube((v) => a.clone().lerp(b, v), () => r, 4, 1, { c: HORN[0] });
    rod(V(0, 0.75, 0), V(0, 0, 0)); rod(V(-0.42, 0, 0), V(0.42, 0, 0), 0.008); rod(V(0, -0.02, -0.33), V(0, -0.02, 0.33), 0.008); for (const [x, z, d, r, c] of [[-0.42, 0, 0.3, 0.075, 0xe2705a], [0.42, 0, 0.2, 0.055, 0x3f8f98], [0, -0.33, 0.38, 0.045, 0xf0c078], [0, 0.33, 0.24, 0.06, 0x8a6ac0]]) { rod(V(x, 0, z), V(x, -d, z), 0.003); s(x, -d - r, z, r, c); }
    T.tube((v) => V(-0.42 + cos(v * TAU) * 0.13, -0.375 + 0.03 * cos(v * TAU), sin(v * TAU) * 0.13), () => [0.004, 0.018], 4, 18, { ref: V(0, 1, 0), c: HORN[0] }); s(0, -0.06, 0, 0.09, 0xffc45a); }

  /* light that stays: window glow, sun bouncing off the floor, and everything that shines */
  for (let i = -2; i <= 2; i++) L.light(wall(i * 0.32, WIN.s, 0.9), col(0x9a80e8), 1.2);
  for (const [x, z, k] of [[1.0, -6.2, 0.75], [0, -4.2, 0.9], [-1.0, -2.4, 0.9], [-1.8, -0.6, 0.7]]) L.light(V(x, 0.25, z), col(0xffb080), k * 0.8);
  L.light(V(0.4, 2.7, 0.9), HONEY, 0.55);
  function bake(B, wrap, gain) {
    for (let i = 0; i < B.pos.length; i += 3) {
      const x = B.pos[i], y = B.pos[i + 1], z = B.pos[i + 2]; let r = 0, g = 0, b = 0;
      for (const l of baked) { const dx = l.p.x - x, dy = l.p.y - y, dz = l.p.z - z, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2) || 1, k = max(0, ((dx * B.nor[i] + dy * B.nor[i + 1] + dz * B.nor[i + 2]) / d + wrap) / (1 + wrap)) * l.i / (d2 + 0.16); r += l.c.r * k; g += l.c.g * k; b += l.c.b * k; }
      B.emit[i] += r * gain; B.emit[i + 1] += g * gain; B.emit[i + 2] += b * gain; if (B === F || B === P || B === M) continue; const ao = mix(0.5, 1, smooth(-0.05, 0.5, y)); B.col[i] *= ao; B.col[i + 1] *= ao; B.col[i + 2] *= ao;
    }
  }
  bake(W, 0.25, 1.5); bake(H1, 0.25, 1.4); bake(K, 0.35, 1.4); bake(Q, 0.35, 1.4); bake(F, 0.1, 1.5); bake(P, 0.7, 1.2); bake(M, 0.4, 1.3);

  /* meshes: one for each kind of surface */
  const add = (geo, mat, name, order = 0, parent = group) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.renderOrder = order; parent.add(m); return m; };
  const tx = { horn: hornTextures(aniso), weave: weaveTextures(aniso) }, v2 = (k) => new THREE.Vector2(k, k);
  const mWall = roomMaterial(U, { map: wallTexture(aniso), roughness: 0.85 }), mHorn = roomMaterial(U, { map: tx.horn.map, normalMap: tx.horn.normal, normalScale: v2(0.35), roughness: 0.34 }, { key: 'n' });
  const mCloth = roomMaterial(U, { map: tx.weave.map, normalMap: tx.weave.normal, normalScale: v2(0.8), roughness: 0.9 }, { key: 'n' });
  const quilt = quiltTextures(aniso), mQuilt = roomMaterial(U, { map: quilt.map, normalMap: quilt.normal, normalScale: v2(0.9), roughness: 0.95 }, { key: 'n' });
  const mLeaf = roomMaterial(U, { map: leafTexture(aniso), alphaTest: 0.45, alphaToCoverage: true, roughness: 0.62, side: THREE.DoubleSide }, { sun: 1.5, wrap: 1.3 }), mFloor = roomMaterial(U, { map: floorTexture(aniso, [[DAIS.x, DAIS.z, 0.5, 1.0, 0.7], [NEST.x, NEST.z, 1.2, 1.9, 0.8], [tree.root.x, tree.root.z, 0.4, 1.7, 0.7], ...[-0.55, 0, 0.55].map(d => [BUNK.x + cos(BUNK.turn) * d, BUNK.z - sin(BUNK.turn) * d, 0.3, 0.95, 0.42])]), roughness: 0.6 }, { sun: 1.0 }), mMoss = mossMaterial(U, aniso, GAPS);
  const mGlow = glowMaterial(U);
  const mesh = { wall: add(W.geometry(), mWall, 'ship-wall', 3), horn: add(H1.geometry(), mHorn, 'ship-horn', 1), nest: add(K.geometry(), mCloth, 'ship-cloth', 0), quilt: add(Q.geometry(), mQuilt, 'ship-quilt', 0), floor: add(F.geometry(), mFloor, 'ship-floor', 4), leaf: add(P.geometry(), mLeaf, 'ship-leaves', 2), glow: add(G.geometry(), mGlow, 'ship-glow', 1), moss: add(carpetGeometry(M), mMoss, 'ship-moss', 3) };
  const pad = new THREE.Group(); pad.position.set(DAIS.x, 0.012, DAIS.z); group.add(pad);
  add(D.geometry(), mHorn, 'dais', 0, pad); add(DK.geometry(), mQuilt, 'dais-cushion', 0, pad); add(DG.geometry(), mGlow, 'dais-glow', 0, pad);
  const mobile = add(T.geometry(), mHorn, 'mobile', 0); mobile.position.copy(tree.hook).add(V(-0.35, -0.95, -0.5));
  for (const o of [mesh.floor, mesh.moss, mesh.nest, mesh.quilt, ...pad.children]) o.receiveShadow = true; for (const o of [mesh.nest, pad.children[0], pad.children[1]]) o.castShadow = true;

  // sunbeams: soft sheets from the window down along the light
  {
    const b = new Build(); for (const [th, y0, y1] of [[-0.62, 1.4, 3.6], [-0.2, 1.0, 4.3], [0.06, 0.9, 4.4], [0.24, 1.0, 4.4], [0.54, 1.0, 4.0], [0.72, 1.5, 3.5]]) b.surf(8, 1, (u, v) => { const p = wall(th, mix(y0, y1, v), 0.3); return p.addScaledVector(SUN, -u * 8.5); });
    const m = add(b.geometry(), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; varying vec3 vW, vN; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec2 vU; varying vec3 vW, vN; ${SUNHOLE} void main() { float e = smoothstep(0., .3, vU.y) * smoothstep(1., .7, vU.y) * smoothstep(.02, .3, vU.x) * pow(1. - vU.x, 1.4), st = .6 + .4 * sin(vU.y * 21. + sin(uTime * .23 + vU.y * 9.) * 1.5); vec3 toEye = cameraPosition - vW; float near = smoothstep(.3, 1.6, length(toEye)), side = smoothstep(.02, .3, abs(dot(normalize(toEye), vN)));
        gl_FragColor = vec4(vec3(1., .66, .38) * e * st * near * side * uSunK * .11, 1.); ${OUT} }` }), 'sunbeams', 19); m.frustumCulled = false;
  }

  // halos and drifting motes: camera-facing soft dots, one draw
  for (let i = 0; i < 130; i++) { const a = rnd() * TAU, r = sqrt(rnd()) * 6; halos.push({ p: V(CX + cos(a) * r, rr(0.4, 4), CZ + sin(a) * r), size: rr(0.009, 0.022), c: (i % 3 ? HONEY : LILAC).clone().multiplyScalar(0.7), ch: 0, prm: rnd() * TAU, sway: -1 }); }
  {
    const n = halos.length, p = [], c = [], q = [], h = [], idx = [];
    halos.forEach((o, i) => {
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(o.p.x, o.p.y, o.p.z); c.push(o.c.r, o.c.g, o.c.b); q.push(a, b, o.size); h.push(o.ch, o.prm, o.sway); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry(), At = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', At(p, 3)); g.setAttribute('color', At(c, 3)); g.setAttribute('aQuad', At(q, 3)); g.setAttribute('aInfo', At(h, 3)); g.setIndex(idx);
    const m = add(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color, aQuad, aInfo; varying vec3 vC; varying vec2 vQ; ${LEVEL} ${SUNHOLE}
        void main() { vec3 p = position; float k = 1.; vQ = aQuad.xy;
          if (aInfo.z < 0.) { float f = aInfo.y; p += vec3(sin(uTime * .11 + f * 5.), sin(uTime * .16 + f * 3.) * .5, cos(uTime * .09 + f * 7.)) * .6; k = (.5 + .5 * sin(uTime * .7 + f * 11.)) * (.12 + 2.6 * sunHole(p)); }
          else { vec2 aSway = vec2(aInfo.z, aInfo.y); ${SWAY.replaceAll('SWAYPOS', 'p')} k = level(aInfo.xy); if (aInfo.x > 2.5) k = max(0., k - .15); }
          vC = color * k; vec4 mv = modelViewMatrix * vec4(p, 1.); mv.xyz *= 1. - min(.5, aQuad.z * .3 / length(mv.xyz)); mv.xy += aQuad.xy * aQuad.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying vec2 vQ; void main() { float d = max(0., 1. - length(vQ)); gl_FragColor = vec4(vC * d * d * d, 1.); ${OUT} }`,
    }), 'ship-halos', 20);
    m.frustumCulled = false;
  }

  /* outside the window */
  const space = new THREE.Group(); group.add(space);
  const eye = V(0, 1.4, 0), dirOf = (yaw, el) => V(sin(yaw * D2R) * cos(el * D2R), sin(el * D2R), -cos(yaw * D2R) * cos(el * D2R));
  const sky = add(new THREE.SphereGeometry(95, 16, 10, PI, PI, 0.2, PI - 0.4), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }), 'space-sky', 9, space);
  sky.material.color.setScalar(1.05);
  const sun = V(0.78, 0.45, 0.4).normalize();
  const pr = 10.5, pp = dirOf(8, 11).multiplyScalar(62).add(eye);
  const planetMat = (map, rimC, spin) => new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, map: { value: map }, uSun: { value: sun }, uRim: { value: rimC }, uFlash: { value: 0 }, uSpin: { value: spin } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vW; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform vec3 uSun, uRim; uniform float uTime, uSpin, uFlash; varying vec2 vU; varying vec3 vN, vW;
      void main() { vec3 n = normalize(vN); float l = dot(n, uSun), f = 1. - max(0., dot(n, normalize(cameraPosition - vW)));
        vec3 c = texture2D(map, vec2(vU.x + uTime * uSpin, vU.y)).rgb * (.02 + 1.5 * smoothstep(-.12, .9, l)) + uRim * pow(f, 3.) * smoothstep(-.35, .5, l) * 1.3;
        c = mix(c, vec3(1.5, 1.7, 2.) * (.35 + .65 * smoothstep(-.6, .9, l)), uFlash);
        gl_FragColor = vec4(c, 1.); ${OUT} }`,
  });
  const ptex = planetTexture();
  const planet = add(new THREE.SphereGeometry(pr, 36, 20), planetMat(ptex, col(0xff9a70), 0.0012), 'planet', 7, space);
  planet.position.copy(pp); planet.rotation.set(0.32, 0, 0.36);
  const moon = add(new THREE.SphereGeometry(1.7, 14, 9), planetMat(moonTexture(), col(0x8a70ff), 0.0004), 'moon', 7, space);
  moon.position.copy(dirOf(-17, 15).multiplyScalar(66).add(eye));
  const rg = new Build(); rg.surf(72, 1, (u, v) => { const r = pr * mix(1.35, 2.15, v), a = u * TAU; return V(cos(a) * r, 0, -sin(a) * r); });
  const rings = add(rg.geometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: sun }, uC: { value: pp }, uR: { value: pr } },
    vertexShader: 'varying float vR; varying vec3 vW; void main() { vR = uv.y; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uSun, uC; uniform float uR; varying float vR; varying vec3 vW;
      void main() { float b = .55 + .25 * sin(vR * 41.) + .2 * sin(vR * 97. + 1.); b *= smoothstep(0., .06, vR) * smoothstep(1., .9, vR) * (1. - .9 * smoothstep(.02, .0, abs(vR - .62) - .02));
        vec3 d = vW - uC; float t = dot(d, uSun), h = length(d - uSun * t); float sh = t < 0. ? smoothstep(uR * .93, uR * 1.03, h) : 1.;
        gl_FragColor = vec4(mix(vec3(.95, .55, .42), vec3(1., .84, .66), vR) * (.06 + .8 * sh), b * .8); ${OUT} }`,
  }), 'planet-rings', 10, space);
  rings.position.copy(pp); rings.rotation.copy(planet.rotation);
  {
    const p = [], a = [];
    for (let i = 0; i < 650; i++) { const d = dirOf(rr(-78, 78), rr(-35, 55)).multiplyScalar(92).add(V(0, 1.4, 0)); p.push(d.x, d.y, d.z); a.push(1.6 + pow(rnd(), 6) * 3.6, rnd() * TAU, rnd()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aStar', new THREE.Float32BufferAttribute(a, 3));
    const st = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aStar; uniform float uTime; varying vec3 vC; void main() { vC = mix(vec3(1., .75, .55), vec3(.7, .8, 1.), aStar.z) * (.75 + .25 * sin(uTime * (1. + aStar.z) + aStar.y)); gl_PointSize = aStar.x * 1.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vC; void main() { float d = max(0., 1. - 2. * length(gl_PointCoord - .5)); gl_FragColor = vec4(vC * d * 1.6, 1.); ${OUT} }`,
    })); st.name = 'stars'; st.renderOrder = 8; space.add(st);
  }


  /* who lives here */
  const drifters = createDrifters(U, group), blooms = createBlooms(group), giant = createGiant(U, group); createPetals(U, group);

  /* the three real lights: low sun from the window (the one that throws shadows), a soft fill on Xeno's face, and the sky */
  const hemi = new THREE.HemisphereLight(0xb9a6ff, 0x8a4a30, 1.1), key = new THREE.DirectionalLight(0xffd9c0, 1.25), rimL = new THREE.DirectionalLight(0xffb070, 3.2);
  key.position.set(-1.4, 3.0, 3.4); key.target.position.set(0, 0.5, -1.2); rimL.target.position.set(0, 0.6, -2.2); rimL.position.copy(rimL.target.position).addScaledVector(SUN, 9); group.add(hemi, key, key.target, rimL, rimL.target);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; rimL.castShadow = true; rimL.shadow.mapSize.set(1024, 1024); rimL.shadow.radius = 1.6; rimL.shadow.bias = -0.0008; rimL.shadow.normalBias = 0.012;
  Object.assign(rimL.shadow.camera, { left: -4.4, right: 4.4, top: 3.2, bottom: -3.2, near: 2, far: 17 });

  // reflections: photograph the finished room once
  const tmp = new THREE.Scene(); tmp.add(group); group.updateMatrixWorld(true);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(tmp, 0.02, 0.05, 120, { size: 128, position: V(0, 1.6, -2.2) }).texture; pm.dispose();
  for (const [m, k] of [[mWall, 0.25], [mHorn, 1.0], [mCloth, 0.35], [mQuilt, 0.35], [mFloor, 0.7], [mLeaf, 0.3], [mMoss, 0.3]]) { m.envMap = env; m.envMapIntensity = k; m.needsUpdate = true; }
  scene.add(group);

  /* controls */
  let growT = 0, stageN = 0, flash = 0, flare = 0, touch = 0, hover = 0, over = 0, calm = 0, joy = 0, hush = 0; const lampLv = U.uLamp.value, sun0 = rimL.intensity, lastHand = [V(), V()];
  const now = { pos: V(0, -9, 0), size: 0.3, speed: 0, joy: 0, asleep: false, hand: null, fast: [], head: V(0, 1.4, 0), glow: null }, act = U.uAct.value, mood = { ember: 0, tide: 0, flicker: 0, at: U.uMoodAt.value }, hemi0 = hemi.color.clone(), key0 = key.color.clone(), WARM = col(0xff9a5c), DEEP = col(0x5aa0ff);
  return {
    group, env, giant, drifters,
    lights: { hemi, key, rim: rimL },
    dais: { ...DAIS, setHeight(y) { pad.position.y = clamp(y, 0.012, 0.92); } },
    nest: NEST, door: { x: dp.x, y: dp.y, z: dp.z, at: dp.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(dn, dp), wake() { touch = 1; }, hover(on) { over = on ? 1 : 0; }, spot: (x, y, out) => out.set(x, y, 0.3).applyMatrix4(DM) }, lamps: lampP,
    mood, planet, // mood: how far the bunk's lamps have taken over the light, 0..1 each, and where the lamp stands (bunkfx.js)
    flare() { flare = 1; },
    growth(v) { growT = clamp(+v || 0); },
    stage(n, lit) { n = clamp(Math.round(n) || 0, 0, 4); if (lit && n > stageN) flash = 1; stageN = n; },
    shade(o) { o.traverse((m) => { if (m.isMesh && !m.material.transparent && !m.userData.noShade) m.castShadow = true; }); },
    react({ rig, joy = 0, state = '', glow = null, hands = [], head, lit = 0 }) { // plants lean from Xeno and from hands; the light follows its mood
      const here = rig.group.visible; now.pos.copy(rig.pos); if (!here) now.pos.y = -9; now.size = rig.size; now.speed = here ? Math.hypot(rig.vel.x, rig.vel.z) : 0; now.joy = here ? joy : 0; now.asleep = here && (state === 'sleep' || state === 'nap'); now.glow = glow; now.lit = lit; if (head) now.head.copy(head);
      act[0].set(rig.pos.x, rig.pos.y + rig.size * 0.4, rig.pos.z, here ? 0.25 + rig.size * 0.75 : 0); now.hand = null; now.fast.length = 0;
      for (let i = 0; i < 2; i++) { const h = hands[i], a = act[i + 1]; if (!h?.on) { a.w = 0; continue; } a.set(h.palm.x, h.palm.y, h.palm.z, 0.26); const v = h.vel ? h.vel.length() : 0; if (v > 1.2) now.fast.push(h.palm); if (!h.holding && v < 0.35 && head && h.palm.y > head.y - 0.3) now.hand = h.palm; }
      const q = drifters.list[0].p; act[3].set(q.x, q.y, q.z, 0.3);
    },
    update(dt, time) {
      U.uTime.value = time; dt = min(dt || 0, 0.1); const ease = (k) => 1 - Math.exp(-dt * k);
      U.uGrow.value += (growT - U.uGrow.value) * ease(3); for (let i = 0; i < 4; i++) lampLv[i] += ((i < stageN ? 1 : 0.14) - lampLv[i]) * ease(2.5);
      flash = max(0, flash - dt / 4); flare = max(0, flare - dt / 1.6); U.uFlare.value = 2.5 * flare * flare; touch = max(0, touch - dt / 3); U.uTouch.value = smooth(0, 0.45, touch); hover += (over - hover) * ease(8); U.uGlyph.value = 0.25 + 1.4 * flash * flash + 0.5 * hover; // a new lamp also wakes the door's glyphs for a moment
      calm += ((now.asleep ? 1 : 0) - calm) * ease(0.6); joy += (now.joy - joy) * ease(1.5); U.uCalm.value = calm; U.uJoy.value = joy * (1 - calm); // when Xeno sleeps, the window dims itself
      hush += ((now.lit || 0) - hush) * ease(1.1); const cozy = 1 - 0.42 * mood.ember - 0.34 * mood.tide, low = (1 - 0.55 * calm) * (1 - 0.42 * hush) * cozy; U.uSunK.value = (1 - 0.5 * calm) * (1 - 0.6 * hush) * (1 - 0.5 * mood.ember - 0.62 * mood.tide); U.uMood.value.set(mood.ember * (1 + mood.flicker), mood.tide).multiplyScalar(1 - 0.35 * hush); U.uBake.value = low; rimL.intensity = sun0 * (1 - 0.7 * calm) * (1 - 0.55 * hush) * (1 - 0.45 * mood.ember - 0.55 * mood.tide); hemi.color.copy(hemi0).lerp(WARM, 0.75 * mood.ember).lerp(DEEP, 0.7 * mood.tide); key.color.copy(key0).lerp(WARM, 0.35 * mood.ember).lerp(DEEP, 0.4 * mood.tide); hemi.intensity = 1.1 * low; key.intensity = 1.25 * low * (1 + 0.45 * (1 - cozy)); /* its face stays clear */ sky.material.color.setScalar((1.05 - 0.55 * calm) * (1 - 0.25 * hush)); // and when it is full of light, the room makes way for it
      mobile.rotation.y = time * 0.16; mobile.rotation.z = 0.03 * sin(time * 0.7);
      drifters.update(dt, time, now); blooms.update(dt, now); giant.update(dt);
    },
  };
}
