// Chess With Old Tock: Checkers in the Hologram style (checkers.js), used when Hologram is the piece set picked in Settings.
// Discs of light float over small brass projectors, in the same colors and shader as the chess pieces (holo.js). A king wears a
// big crown of gold light. Sizes are in squares, like the chess pieces, because the shader's stripes and flicker count in those.
//   holoDisc('w')   holoCrown()   their shapes      HIGH   how tall a disc is, for stacking      holoLook('w' | 'b' | 'gold')   the material
import * as THREE from 'three';
import { TOP } from './room.js';
import { gear, turned } from './carve.js';
import { fin, fuse } from './finish.js';
import { holoKit, holoMaterial } from './holo.js';
import { star } from './kit.js';

export const HIGH = 0.32;
const CLEAR = fin(0xffffff, { glow: 0.3 }); // the middle of a disc: mostly the board below, with rings of light running through it
const R = 0.395, up = (y) => new THREE.Matrix4().makeTranslation(0, y, 0), flat = (g) => g.rotateX(-Math.PI / 2);
export const holoLook = (side) => holoMaterial(side, 0.06, TOP + 0.034);

export function holoDisc(side) { // its foot at 0
  const F = holoKit(side), out = [], put = (f, runs, seg = 28) => turned(runs, seg).forEach(g => out.push({ g, fin: f }));
  put(F.brass, [[[0.3, 0], [0.315, 0.012], [0.315, 0.04]], [[0.315, 0.04], [0.28, 0.06], [0.25, 0.06]]], 20); put(F.trim, [[[0.25, 0.058], [0, 0.05]]], 20); // the projector and its lens
  put(F.main, [[[0, 0.15], [R - 0.025, 0.19]], [[R - 0.025, 0.19], [R, 0.21], [R, 0.29], [R - 0.025, HIGH - 0.005]], [[R - 0.025, HIGH - 0.005], [R * 0.9, HIGH - 0.005]]]); put(CLEAR, [[[R * 0.9, HIGH - 0.005], [0, 0.17]]]); // a shallow dish, so the shader's stripes become rings and the star floats over them
  out.push({ g: flat(new THREE.RingGeometry(R * 0.83, R * 0.89, 28)), fin: F.trim, matrix: up(HIGH) }, { g: side === 'w' ? flat(new THREE.ShapeGeometry(star(R * 0.56))) : flat(gear(R * 0.44, 9, 0.01, { spokes: 0 })), fin: F.trim, matrix: up(HIGH) });
  return fuse(out);
}
export function holoCrown() { // drawn at the same spot as its disc, so they flicker together; it floats a little above
  const F = holoKit('gold'), Y = HIGH + 0.07, out = [], put = (f, runs) => turned(runs, 24).forEach(g => out.push({ g, fin: f }));
  put(F.main, [[[0.2, Y], [0.23, Y]], [[0.23, Y], [0.29, Y + 0.17]], [[0.29, Y + 0.17], [0.25, Y + 0.17]], [[0.25, Y + 0.17], [0.2, Y]]]); put(F.trim, [[[0.236, Y + 0.004], [0.248, Y + 0.02], [0.254, Y + 0.036], [0.243, Y + 0.04]]]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); out.push({ g: new THREE.ConeGeometry(0.075, 0.15, 6), fin: F.main, matrix: new THREE.Matrix4().makeTranslation(x * 0.272, Y + 0.23, z * 0.272) }, { g: new THREE.SphereGeometry(0.048, 8, 6), fin: F.trim, matrix: new THREE.Matrix4().makeTranslation(x * 0.275, Y + 0.32, z * 0.275) }); }
  return fuse(out);
}
