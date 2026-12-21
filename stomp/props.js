// Kaiju Stomp close-up props: the things you see up close from monster height, or pick up and smash.
// Rooftops (water tanks, antennas, smokestacks, AC units, stair huts, chimneys, rooftop gardens), street life
// (trees, streetlights, traffic signals, benches with bins), and the square (statue, pedestal, fountain), pylons.
//
// Every prop is one merged geometry with baked vertex colours, drawn by the same InstancedMesh (or Mesh) it
// replaced, so detail costs triangles but no extra draw calls. Built with vehicles.js vehicleGeo:
// paint=1 parts take the instance colour, glow=1 parts light up at night (vehicleMaterial).
import * as THREE from 'three';
import { vehicleGeo } from './vehicles.js';

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// a box without its top and bottom (sides), or without its bottom (lid): for faces something else always hides
const cut = (g, from, to) => { const i = [...g.index.array]; i.splice(from, to - from); g.setIndex(i); return g; };
const sides = (...a) => cut(box(...a), 12, 24), lid = (...a) => cut(box(...a), 18, 24);
const cyl = (rt, rb, h, seg, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z);
const ico = (r, d, x = 0, y = 0, z = 0) => new THREE.IcosahedronGeometry(r, d).translate(x, y, z);
const oct = (r, x = 0, y = 0, z = 0) => new THREE.OctahedronGeometry(r, 0).translate(x, y, z);
// open tube (no end caps): bands and hoops that wrap something solid
const tube = (r, h, seg, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r, r, h, seg, 1, true).translate(x, y, z);
// flat quad facing +z (rotate as needed): grilles, louvres, signs
const quad = (w, h) => new THREE.PlaneGeometry(w, h);
const DARK = 0x3a3f44, STEEL = 0x90a4ae, GLOW_W = 0xfff3c4;

// ---------------------------------------------------------------- rooftop caps (unit size: 1 wide, 1 tall, origin on the roof)
// wooden water tank on a steel stand: legs, platform, banded barrel, pointy roof, ladder
export const tankGeo = (() => {
  const P = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push([new THREE.CylinderGeometry(0.035, 0.035, 0.27, 3, 1, true).translate(sx * 0.3, 0.135, sz * 0.3), DARK]); // legs
  P.push([tube(0.5, 0.05, 10, 0, 0.27, 0), 0x5d4037]);                               // platform rim
  P.push([new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2).translate(0, 0.295, 0), 0x6d4c41]);
  P.push([tube(0.44, 0.42, 10, 0, 0.5, 0), 0xffffff, 1]);                           // barrel (instance colour)
  P.push([tube(0.455, 0.035, 10, 0, 0.5, 0), 0x37474f]);                            // hoop
  P.push([new THREE.ConeGeometry(0.5, 0.26, 10, 1, true).translate(0, 0.84, 0), 0xe0d6cf, 1]); // roof (shaded instance colour)
  for (const sx of [-1, 1]) P.push([quad(0.03, 0.62).translate(sx * 0.07, 0.5, 0.48), DARK]); // ladder
  for (let k = 0; k < 4; k++) P.push([quad(0.14, 0.025).translate(0, 0.28 + k * 0.14, 0.481), DARK]);
  return vehicleGeo(P);
})();
// radio mast: lattice-ish tapered sections, two arms with panels, a dish, red aircraft light on top
export const antennaGeo = (() => {
  const P = [];
  P.push([box(0.5, 0.06, 0.5, 0, 0.03, 0), 0x78909c]);                             // base plate
  P.push([cyl(0.07, 0.11, 0.4, 6, 0, 0.26, 0), 0xffffff, 1]);
  P.push([cyl(0.045, 0.07, 0.3, 6, 0, 0.61, 0), 0xe53935]);                          // red/white sections
  P.push([cyl(0.025, 0.045, 0.22, 6, 0, 0.87, 0), 0xffffff, 1]);
  for (const [y, w] of [[0.42, 0.5], [0.66, 0.38]]) {
    P.push([box(w, 0.025, 0.025, 0, y, 0), STEEL]);
    for (const s of [-1, 1]) P.push([box(0.05, 0.12, 0.03, s * w / 2, y, 0), 0xeceff1]); // panel antennas
  }
  P.push([new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.08, 0.015), new THREE.Vector2(0.13, 0.05)], 8).rotateX(-1.2).translate(0, 0.52, 0.1), 0xeceff1]);
  P.push([ico(0.045, 0, 0, 0.99, 0), 0xff1744, 0, 1]);                              // blinking-red light
  return vehicleGeo(P);
})();
// factory smokestack: painted shaft, white bands, dark sooty lip
export const stackGeo = (() => {
  const P = [];
  P.push([new THREE.CylinderGeometry(0.38, 0.5, 1, 10, 1, true).translate(0, 0.5, 0), 0xffffff, 1]);
  for (const y of [0.62, 0.8]) P.push([new THREE.CylinderGeometry(0.405, 0.415, 0.06, 10, 1, true).translate(0, y, 0), 0xf5f5f5]);
  P.push([new THREE.CylinderGeometry(0.42, 0.4, 0.06, 10, 1, true).translate(0, 0.97, 0), 0x37474f]);
  P.push([new THREE.CircleGeometry(0.4, 10).rotateX(-Math.PI / 2).translate(0, 0.995, 0), 0x111111]);
  P.push([new THREE.CylinderGeometry(0.52, 0.55, 0.06, 10, 1, true).translate(0, 0.03, 0), 0x78909c]);
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- env.js rooftop decorations (unit size, origin at the base)
// AC unit: painted cabinet, big round fan on top, side louvres, feet
export const acGeo = (() => {
  const P = [];
  P.push([lid(1, 0.8, 1, 0, 0.48, 0), 0xffffff, 1]);
  P.push([sides(0.9, 0.08, 0.9, 0, 0.04, 0), DARK]);                                  // base rail
  P.push([new THREE.CircleGeometry(0.36, 8).rotateX(-Math.PI / 2).translate(0, 0.885, 0), 0x2b3035]); // fan well
  for (let i = 0; i < 2; i++) P.push([quad(0.6, 0.11).rotateX(-Math.PI / 2).rotateY(i * Math.PI / 2 + 0.4).translate(0, 0.89, 0), 0x78909c]); // blades
  for (const s of [-1, 1]) P.push([quad(0.8, 0.5).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0.45, s * 0.502), 0x607d8b]); // louvre panels
  return vehicleGeo(P);
})();
// stair hut: painted box, door and a lit lamp above it, roof slab with a lip, a little vent pipe
export const hutGeo = (() => {
  const P = [];
  P.push([box(1, 0.9, 1, 0, 0.45, 0), 0xffffff, 1]);
  P.push([box(1.08, 0.1, 1.08, 0, 0.95, 0), 0xcfd8dc]);
  P.push([box(0.36, 0.62, 0.04, 0, 0.31, 0.5), 0x4e342e]);
  P.push([box(0.05, 0.05, 0.03, 0.12, 0.33, 0.525), 0xffd54f]);                     // knob
  P.push([box(0.14, 0.07, 0.06, 0, 0.72, 0.52), GLOW_W, 0, 1]);                     // lamp
  P.push([cyl(0.06, 0.06, 0.25, 6, -0.28, 1.1, -0.25), 0x78909c]);
  return vehicleGeo(P);
})();
// house chimney: brick (instance colour), light cap, dark flue
export const chimneyGeo = (() => {
  const P = [];
  P.push([sides(1, 0.9, 1, 0, 0.45, 0), 0xffffff, 1]);
  for (const y of [0.25, 0.5, 0.75]) P.push([sides(1.02, 0.03, 1.02, 0, y, 0), 0xd8c8b8, 1]); // mortar lines
  P.push([box(1.25, 0.12, 1.25, 0, 0.94, 0), 0xd7ccc8]);
  P.push([quad(0.6, 0.6).rotateX(-Math.PI / 2).translate(0, 1.005, 0), 0x1b1b1b]);
  return vehicleGeo(P);
})();
// rooftop garden: deck, planter boxes with bushes and flowers, a little tree, a bench (unit 1 x 1 footprint)
export const gardenGeo = (() => {
  const P = [], WOOD = 0xa1683c, DECK = 0xc8a27a, LEAF = [0x43a047, 0x66bb6a, 0x2e7d32], FLOW = [0xff4081, 0xffeb3b, 0xffffff, 0xff7043, 0xba68c8];
  P.push([box(0.96, 0.06, 0.96, 0, 0.03, 0), DECK]);
  for (let k = -2; k <= 2; k++) P.push([quad(0.012, 0.94).rotateX(-Math.PI / 2).translate(k * 0.18, 0.0605, 0), 0xa98563]); // deck gaps
  let f = 0;
  for (const [x, z, w, d] of [[-0.3, -0.38, 0.3, 0.14], [0.3, -0.38, 0.3, 0.14], [-0.38, 0.18, 0.14, 0.4], [0.38, 0.18, 0.14, 0.4]]) {
    P.push([box(w, 0.2, d, x, 0.16, z), WOOD]);
    P.push([quad(w - 0.03, d - 0.03).rotateX(-Math.PI / 2).translate(x, 0.262, z), 0x5d4037]); // soil
    const n = Math.round(Math.max(w, d) / 0.1);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, bx = x + (w > d ? t * w : 0), bz = z + (w > d ? 0 : t * d);
      P.push([ico(0.07, 0, bx, 0.32, bz), LEAF[(i + f) % 3]]);
      P.push([oct(0.03, bx + 0.03, 0.39, bz - 0.02), FLOW[f++ % FLOW.length]]);
    }
  }
  P.push([box(0.04, 0.3, 0.04, 0.12, 0.2, 0.1), 0x6d4c41]);                    // little tree
  P.push([ico(0.16, 1, 0.12, 0.45, 0.1), 0x4caf50]);
  P.push([box(0.3, 0.04, 0.1, -0.12, 0.16, 0.32), WOOD], [box(0.3, 0.1, 0.03, -0.12, 0.2, 0.37), WOOD]); // bench
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- trees (main.js): same sizes as before
// pine: three stacked cones in two greens (trunk is its own mesh)
export const pineGeo = vehicleGeo([
  [new THREE.ConeGeometry(0.075, 0.1, 7).translate(0, 0.12, 0), 0x2f7d3b],
  [new THREE.ConeGeometry(0.062, 0.09, 7).rotateY(0.4).translate(0, 0.17, 0), 0x3f9b4a],
  [new THREE.ConeGeometry(0.045, 0.08, 7).rotateY(0.8).translate(0, 0.22, 0), 0x52b05c],
]);
// round tree: a big ball with smaller clumps, in shades of the instance green
export const ballTreeGeo = vehicleGeo([
  [ico(0.062, 1, 0, 0.15, 0), 0xffffff, 1],
  [ico(0.038, 0, 0.042, 0.135, 0.02), 0xd8e8d0, 1],
  [ico(0.036, 0, -0.035, 0.14, -0.03), 0xd8e8d0, 1],
  [ico(0.034, 0, 0.0, 0.2, -0.015), 0xf2fff0, 1],
  [ico(0.03, 0, -0.01, 0.12, 0.045), 0xc8dcc0, 1],
]);
export const trunkGeo = vehicleGeo([
  [new THREE.CylinderGeometry(0.011, 0.015, 0.08, 5, 1, true).translate(0, 0.04, 0), 0x8d5a3b],
  [new THREE.CylinderGeometry(0.014, 0.021, 0.012, 5, 1, true).translate(0, 0.006, 0), 0x6d4c41], // root flare
]);

// ---------------------------------------------------------------- street life (life.js)
// streetlight: base, tapered pole with a collar, curved arm, lamp hood (the glowing bulb is life.js's own mesh)
export const streetlightGeo = vehicleGeo([
  [new THREE.CylinderGeometry(0.008, 0.009, 0.012, 5, 1, true).translate(0, 0.006, 0), 0x37474f], // base
  [new THREE.CylinderGeometry(0.0042, 0.0062, 0.162, 5, 1, true).translate(0, 0.087, 0), 0x455a64],
  [box(0.004, 0.004, 0.04, 0, 0.167, 0.02), 0x455a64],                              // arm
  [box(0.018, 0.005, 0.024, 0, 0.169, 0.04), 0x37474f],                             // hood over the bulb
  [quad(0.012, 0.016).translate(0, 0.1, 0.0065), 0x1e88e5], [quad(0.012, 0.016).rotateY(Math.PI).translate(0, 0.1, -0.0065), 0x1e88e5], // street sign
]);
// traffic signal: base, pole, arm, housing with a yellow backplate and visors over the 3 lamps
export const signalGeo = vehicleGeo([
  [new THREE.CylinderGeometry(0.007, 0.008, 0.01, 5, 1, true).translate(0, 0.005, 0), 0x263238],
  [new THREE.CylinderGeometry(0.004, 0.005, 0.15, 5, 1, true).translate(0, 0.075, 0), 0x37474f],
  [box(0.003, 0.003, 0.06, 0, 0.145, 0.03), 0x37474f],
  [box(0.016, 0.04, 0.012, 0, 0.125, 0.058), 0x263238],
  [quad(0.024, 0.048).translate(0, 0.125, 0.0515), 0xfdd835], [quad(0.024, 0.048).rotateY(Math.PI).translate(0, 0.125, 0.0505), 0xfdd835], // backplate
  ...[0.138, 0.125, 0.112].map((y) => [quad(0.013, 0.007).rotateX(-Math.PI / 2).translate(0, y + 0.0062, 0.0665), 0x1b1b1b]), // visors (seen from above)
  [quad(0.01, 0.014).rotateY(Math.PI).translate(0, 0.06, -0.0052), 0x43a047],          // walk button sign
]);

// ---------------------------------------------------------------- park and square (cityplan.js)
const WOOD = 0xa1683c, IRON = 0x37474f;
// bench with slats, armrests and iron legs, plus a green litter bin at its right end
export const benchGeo = vehicleGeo([
  ...[-0.006, 0.0, 0.006].map((z) => [box(0.06, 0.003, 0.005, 0, 0.017, z), WOOD]),
  ...[0.022, 0.03].map((y) => [box(0.06, 0.005, 0.003, 0, y, -0.009), WOOD]),
  ...[-0.027, 0.027].flatMap((x) => [[box(0.004, 0.016, 0.018, x, 0.008, 0), IRON], [box(0.004, 0.003, 0.016, x, 0.022, 0.001), IRON]]),
  [cyl(0.006, 0.0055, 0.022, 7, 0.042, 0.011, 0.002), 0x2e7d32],
  [cyl(0.0068, 0.0068, 0.003, 7, 0.042, 0.0225, 0.002), 0x1b5e20],
]);
const BRONZE = 0xb5874f, BRONZE_D = 0x8a6338, BRONZE_L = 0xd4a86a;
// the town founder: shoes, trousers, long coat with buttons and lapels, hands, face, hat band, cane, scroll
export const statueGeo = vehicleGeo([
  [box(0.012, 0.046, 0.014, -0.009, 0.027, 0), BRONZE_D], [box(0.012, 0.046, 0.014, 0.009, 0.027, 0), BRONZE_D],
  [box(0.014, 0.006, 0.02, -0.009, 0.003, 0.003), 0x6b4a2a], [box(0.014, 0.006, 0.02, 0.009, 0.003, 0.003), 0x6b4a2a],
  [box(0.038, 0.05, 0.024, 0, 0.074, 0), BRONZE],
  [box(0.04, 0.016, 0.026, 0, 0.05, 0.002), BRONZE_D],                                // coat tails
  [box(0.01, 0.028, 0.003, -0.007, 0.085, 0.0125).rotateZ(0.15), BRONZE_L],          // lapels
  [box(0.01, 0.028, 0.003, 0.007, 0.085, 0.0125).rotateZ(-0.15), BRONZE_L],
  ...[0.078, 0.067, 0.056].map((y) => [box(0.004, 0.004, 0.003, 0, y, 0.0125), BRONZE_L]), // buttons
  [box(0.028, 0.006, 0.02, 0, 0.1, 0), BRONZE_D],                                     // collar
  [new THREE.SphereGeometry(0.015, 10, 8).translate(0, 0.114, 0), BRONZE],
  [box(0.004, 0.006, 0.006, 0, 0.113, 0.015), BRONZE_L],                               // nose
  [box(0.018, 0.005, 0.006, 0, 0.106, 0.012), BRONZE_D],                               // moustache
  [cyl(0.021, 0.021, 0.003, 12, 0, 0.126, 0), BRONZE_D],
  [cyl(0.012, 0.013, 0.024, 12, 0, 0.139, 0), BRONZE_D],
  [cyl(0.0132, 0.0132, 0.004, 12, 0, 0.13, 0), BRONZE_L],                              // hat band
  [box(0.008, 0.008, 0.045, 0.022, 0.09, 0.02), BRONZE],                               // pointing arm
  [box(0.006, 0.006, 0.01, 0.022, 0.09, 0.047), BRONZE_L],                             // pointing hand
  [box(0.008, 0.035, 0.008, -0.024, 0.07, 0.004), BRONZE],
  [box(0.007, 0.007, 0.007, -0.025, 0.05, 0.006), BRONZE_L],                           // hand on cane
  [cyl(0.0025, 0.0025, 0.06, 5, -0.026, 0.03, 0.006), BRONZE_D],
  [cyl(0.004, 0.004, 0.02, 6, -0.018, 0.075, -0.012).rotateZ(0.0), BRONZE_L],          // scroll under the arm
]);
export const pedestalGeo = vehicleGeo([
  [box(0.09, 0.006, 0.09, 0, 0.003, 0), 0xbdb3a3],                                     // step
  [box(0.075, 0.012, 0.075, 0, 0.012, 0), 0xcfc6b8],
  [box(0.06, 0.05, 0.06, 0, 0.043, 0), 0xe6dccb],
  [box(0.064, 0.004, 0.064, 0, 0.022, 0), 0xcfc6b8],
  [box(0.07, 0.01, 0.07, 0, 0.073, 0), 0xcfc6b8],
  [box(0.034, 0.016, 0.002, 0, 0.044, 0.031), BRONZE],                                // plaque
  [box(0.028, 0.002, 0.0022, 0, 0.047, 0.031), BRONZE_D], [box(0.022, 0.002, 0.0022, 0, 0.042, 0.031), BRONZE_D],
]);
// fountain: wide basin with a rim lip, a fluted column, two bowls and a finial that spouts
export const basinGeo = vehicleGeo([
  [new THREE.LatheGeometry([new THREE.Vector2(0.16, 0), new THREE.Vector2(0.172, 0.004), new THREE.Vector2(0.172, 0.026), new THREE.Vector2(0.178, 0.028), new THREE.Vector2(0.178, 0.034), new THREE.Vector2(0.155, 0.034), new THREE.Vector2(0.155, 0.01), new THREE.Vector2(0.001, 0.01)], 24), 0xe6dccb],
  ...Array.from({ length: 12 }, (_, i) => [box(0.012, 0.016, 0.006, 0, 0.016, 0.174).rotateY(i * Math.PI / 6), 0xd0c4b2]), // rim panels
  [cyl(0.018, 0.026, 0.07, 10, 0, 0.045, 0), 0xe6dccb],
  ...Array.from({ length: 6 }, (_, i) => [box(0.004, 0.066, 0.004, 0, 0.045, 0.021).rotateY(i * Math.PI / 3), 0xd0c4b2]), // flutes
  [new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.07), new THREE.Vector2(0.06, 0.075), new THREE.Vector2(0.067, 0.09), new THREE.Vector2(0.057, 0.088), new THREE.Vector2(0.001, 0.08)], 18), 0xd7ccc8],
  [new THREE.CircleGeometry(0.056, 16).rotateX(-Math.PI / 2).translate(0, 0.086, 0), 0x6ec6f0],     // water in the bowl
  [cyl(0.008, 0.012, 0.03, 8, 0, 0.1, 0), 0xe6dccb],
  [new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.112), new THREE.Vector2(0.028, 0.116), new THREE.Vector2(0.03, 0.124), new THREE.Vector2(0.001, 0.12)], 14), 0xd7ccc8],
  [ico(0.008, 0, 0, 0.132, 0), 0xd7ccc8],
  [cyl(0.003, 0.006, 0.03, 6, 0, 0.15, 0), 0x9fd8f5],                                // spout of water
]);

// ---------------------------------------------------------------- power pylon (cityplan.js): adds concrete footings, a top peak,
// a red-white warning band and danger signs to the original lattice
export function pylonExtras(H = 0.42, B = 0.022) {
  const P = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push([box(0.012, 0.012, 0.012, sx * B, 0.006, sz * B), 0xbdbdbd]);
  P.push([new THREE.ConeGeometry(0.009, 0.04, 4).rotateY(Math.PI / 4).translate(0, H + 0.02, 0), 0x90a4ae]);
  P.push([box(0.02, 0.012, 0.02, 0, 0.12, 0), 0xe53935], [box(0.019, 0.012, 0.019, 0, 0.132, 0), 0xffffff]);
  for (const s of [-1, 1]) P.push([new THREE.CylinderGeometry(0.007, 0.007, 0.001, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 0.07, s * (B - 0.002)), 0xffd600]);
  return P;
}
