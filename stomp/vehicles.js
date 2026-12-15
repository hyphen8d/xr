// Kaiju Stomp vehicles: chunky cartoon cars, school buses, box trucks, helicopters and the elevated train.
//
// Every street vehicle kind is ONE merged geometry drawn with ONE InstancedMesh, so detail costs triangles
// but no extra draw calls. Each part carries two flags in the `vfx` attribute:
//   x = paint: 1 takes the instance colour (body paint), 0 keeps its own colour (glass, tyres, chrome)
//   y = glow:  lights, a little in daylight and bright at night (follows env.js nightUniform)
// So setColorAt still repaints a car (ice, lava melt) without turning its tyres blue.
import * as THREE from 'three';
import { nightUniform } from './env.js?v=9';

const _c = new THREE.Color();

// [geometry, hex, paint?, glow?] parts -> one non-indexed geometry with position, normal, color, vfx
export function vehicleGeo(parts) {
  const geos = parts.map(([g]) => g.index ? g.toNonIndexed() : g);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const arr = new Float32Array(geos.reduce((a, g) => a + g.attributes[name].array.length, 0));
    let o = 0; for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  const col = [], fx = [];
  geos.forEach((g, i) => {
    const [, hex, paint = 0, glow = 0] = parts[i];
    _c.set(hex);
    for (let k = 0; k < g.attributes.position.count; k++) { col.push(_c.r, _c.g, _c.b); fx.push(paint, glow); }
  });
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('vfx', new THREE.Float32BufferAttribute(fx, 2));
  out.computeBoundingSphere();
  return out;
}

// Lambert with vertex colours; instance colour only tints the painted parts; lights glow at night.
export function vehicleMaterial(night = nightUniform) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 vfx;\nvarying float vGlow;')
      .replace('#include <color_vertex>', `
        vColor = vec4(1.0);
        vColor.rgb *= color.rgb;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, vfx.x);
        #endif
        vGlow = vfx.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.35 + 1.1 * uNight);');
  };
  m.customProgramCacheKey = () => 'kaiju-vehicle';
  return m;
}

// ---------------------------------------------------------------- little shape helpers
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// a side profile (z, y points) pushed out to width w across x: windscreens that slope, bus noses, cab roofs
function prism(pts, w, x = 0) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); // shape x -> world z, extrude -> world x
  if (x) g.translate(x, 0, 0);
  return g;
}
// a tyre with its hubcap, axle across x
function wheel(x, y, z, r, w, list, tyre = 0x22282c, hub = 0xd5dde2) {
  list.push([new THREE.CylinderGeometry(r, r, w, 7).rotateZ(Math.PI / 2).translate(x, y, z), tyre]);
  list.push([new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.0012, 5).rotateZ(Math.PI / 2).translate(x, y, z), hub]);
}
const GLASS = 0x6fa8cf, GLASS_D = 0x3d6a8a, TRIM = 0x3a4247, CHROME = 0xc9d3d9, HEAD = 0xfff1b8, TAIL = 0xff3020, AMBER = 0xffa000;

// ---------------------------------------------------------------- cars (local +z is forward, origin on the road)
export const carGeo = (() => {
  const P = [];
  // body: lower tub with a slightly narrower hood/trunk shoulder line
  P.push([box(0.036, 0.013, 0.07, 0, 0.0155, 0), 0xffffff, 1]);
  P.push([box(0.034, 0.004, 0.066, 0, 0.024, 0), 0xf0f0f0, 1]);
  // side skirts / rocker trim
  P.push([box(0.0365, 0.003, 0.04, 0, 0.0095, 0), TRIM]);
  // greenhouse: sloped windscreen and rear window
  P.push([prism([[-0.021, 0.026], [0.017, 0.026], [0.008, 0.039], [-0.015, 0.039]], 0.03), GLASS]);
  // roof and the pillars between the windows
  P.push([box(0.031, 0.0035, 0.024, 0, 0.0405, -0.0035), 0xffffff, 1]);
  P.push([box(0.0312, 0.012, 0.003, 0, 0.0325, -0.003), 0xffffff, 1]);
  P.push([box(0.016, 0.0012, 0.011, 0, 0.0428, 0.0), GLASS_D]);                    // sunroof (seen a lot from up high)
  for (const sx of [-1, 1]) P.push([box(0.002, 0.0016, 0.02, sx * 0.0125, 0.0428, -0.0035), TRIM]); // roof rails
  // bumpers, grille, plates
  P.push([box(0.038, 0.005, 0.005, 0, 0.0115, 0.0355), CHROME]);
  P.push([box(0.038, 0.005, 0.005, 0, 0.0115, -0.0355), CHROME]);
  P.push([box(0.015, 0.005, 0.0015, 0, 0.018, 0.0352), TRIM]);
  P.push([box(0.01, 0.004, 0.0012, 0, 0.0175, -0.0357), 0xfafafa]);
  // lights
  for (const sx of [-1, 1]) {
    P.push([box(0.008, 0.0045, 0.002, sx * 0.0125, 0.019, 0.0352), HEAD, 0, 1]);
    P.push([box(0.008, 0.004, 0.002, sx * 0.013, 0.019, -0.0352), TAIL, 0, 1]);
    P.push([box(0.0045, 0.003, 0.004, sx * 0.0195, 0.028, 0.012), 0xffffff, 1]); // mirrors
    P.push([box(0.003, 0.0015, 0.0015, sx * 0.0182, 0.022, 0.004), CHROME]);       // door handles
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(sx * 0.0165, 0.0078, sz * 0.022, 0.0078, 0.0065, P);
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- school bus
export const busGeo = (() => {
  const P = [], L = 0.13, W = 0.042, back = -L / 2, front = L / 2;
  const cabin0 = back, cabin1 = front - 0.02; // passenger box, then the nose
  const cz = (cabin0 + cabin1) / 2, cl = cabin1 - cabin0;
  P.push([box(W, 0.03, cl, 0, 0.024, cz), 0xffffff, 1]);                       // lower body
  P.push([box(W - 0.002, 0.007, cl, 0, 0.0545, cz), 0xffffff, 1]);             // roof
  P.push([box(W - 0.006, 0.003, cl - 0.01, 0, 0.0595, cz), 0xf2f2f2, 1]);      // roof cap
  for (const z of [cz - 0.03, cz + 0.022]) P.push([box(0.016, 0.0016, 0.014, 0, 0.0615, z), 0xc9cfd3]); // roof hatches
  P.push([box(0.01, 0.0025, 0.008, 0, 0.062, cz - 0.004), 0x9aa3a8]);         // vent
  for (const sx of [-1, 1]) P.push([box(0.0016, 0.0012, cl - 0.012, sx * (W / 2 - 0.004), 0.0612, cz), 0x1a1a1a]); // roof edge lines
  P.push([box(W + 0.0006, 0.012, cl - 0.008, 0, 0.045, cz - 0.001), GLASS_D]); // window band
  for (let i = 0; i <= 6; i++) {                                                 // window posts
    const z = cabin0 + 0.006 + i * (cl - 0.014) / 6;
    P.push([box(W + 0.001, 0.012, 0.0025, 0, 0.045, z), 0xffffff, 1]);
  }
  for (const y of [0.030, 0.019]) P.push([box(W + 0.001, 0.0022, cl - 0.004, 0, y, cz), 0x1a1a1a]); // black rub rails
  // windscreen + nose (hood) with its grille
  P.push([box(W - 0.004, 0.015, 0.0015, 0, 0.044, cabin1 + 0.0004), GLASS]);
  P.push([prism([[cabin1, 0.009], [front - 0.001, 0.009], [front, 0.024], [front - 0.004, 0.031], [cabin1, 0.034]], W - 0.008), 0xffffff, 1]);
  P.push([box(0.02, 0.011, 0.0015, 0, 0.019, front + 0.0004), TRIM]);
  P.push([box(W + 0.002, 0.006, 0.005, 0, 0.011, front + 0.0015), 0x1a1a1a]);  // bumpers
  P.push([box(W + 0.002, 0.006, 0.005, 0, 0.011, back - 0.0015), 0x1a1a1a]);
  P.push([box(W - 0.008, 0.014, 0.0012, 0, 0.044, back - 0.0004), GLASS_D]);   // back window
  P.push([box(0.0012, 0.022, 0.012, -W / 2 - 0.0004, 0.033, cabin1 - 0.01), GLASS_D]); // door (kerb side, -x)
  for (const sx of [-1, 1]) {
    P.push([box(0.007, 0.006, 0.002, sx * 0.012, 0.024, front + 0.0004), HEAD, 0, 1]);
    P.push([box(0.006, 0.006, 0.002, sx * 0.016, 0.022, back - 0.0004), TAIL, 0, 1]);
    P.push([box(0.006, 0.004, 0.002, sx * 0.013, 0.057, front - 0.0197), AMBER, 0, 1]); // flashers up top
    P.push([box(0.006, 0.004, 0.002, sx * 0.013, 0.057, back - 0.0004), TAIL, 0, 1]);
    P.push([box(0.005, 0.009, 0.003, sx * (W / 2 + 0.003), 0.04, front - 0.012), 0x1a1a1a]); // mirrors
  }
  P.push([box(0.0015, 0.009, 0.009, -W / 2 - 0.002, 0.033, cabin1 - 0.024), 0xd32f2f]); // folded STOP arm
  for (const sx of [-1, 1]) for (const z of [front - 0.026, back + 0.022]) wheel(sx * 0.0185, 0.0092, z, 0.0092, 0.0075, P);
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- box truck (painted cab, white cargo box)
export const truckGeo = (() => {
  const P = [], L = 0.13, W = 0.04, back = -L / 2, front = L / 2;
  const cab0 = front - 0.036;
  P.push([box(W - 0.002, 0.016, front - cab0, 0, 0.018, (cab0 + front) / 2), 0xffffff, 1]); // cab lower
  P.push([prism([[cab0, 0.026], [front - 0.004, 0.026], [front - 0.009, 0.046], [cab0, 0.047]], W - 0.004), 0xffffff, 1]);
  P.push([prism([[front - 0.0035, 0.028], [front - 0.0025, 0.028], [front - 0.0075, 0.043], [front - 0.0085, 0.043]], W - 0.009), GLASS]); // windscreen
  for (const sx of [-1, 1]) P.push([box(0.0012, 0.011, 0.014, sx * (W / 2 - 0.0016), 0.036, front - 0.019), GLASS]); // side windows
  P.push([box(W - 0.008, 0.004, 0.012, 0, 0.049, cab0 + 0.008), 0xffffff, 1]); // wind deflector
  P.push([box(W, 0.046, cab0 - back - 0.004, 0, 0.036, (back + cab0 - 0.004) / 2), 0xf7f7f2]); // cargo box
  P.push([box(W + 0.0008, 0.008, cab0 - back - 0.008, 0, 0.044, (back + cab0 - 0.004) / 2), 0xffffff, 1]); // painted stripe
  for (let i = 0; i < 6; i++) P.push([box(W - 0.002, 0.0018, 0.003, 0, 0.0595, back + 0.008 + i * 0.016), 0xc9c9c0]); // roof ribs
  P.push([box(W - 0.01, 0.0012, 0.03, 0, 0.0594, back + 0.06), 0xffffff, 1]);  // painted roof panel (logo spot)
  P.push([box(0.0008, 0.04, 0.002, 0, 0.036, back - 0.0006), 0xb0b0a8]); // roll-up door seam
  P.push([box(W - 0.002, 0.006, 0.006, 0, 0.0095, (back + cab0) / 2), 0x2b2b2b]); // chassis rail
  P.push([box(W + 0.002, 0.005, 0.005, 0, 0.011, front + 0.0012), CHROME]);
  P.push([box(W - 0.004, 0.004, 0.004, 0, 0.0105, back - 0.001), 0x2b2b2b]);
  P.push([box(0.022, 0.008, 0.0015, 0, 0.019, front + 0.0004), TRIM]); // grille
  for (const sx of [-1, 1]) {
    P.push([box(0.007, 0.005, 0.002, sx * 0.0145, 0.02, front + 0.0004), HEAD, 0, 1]);
    P.push([box(0.005, 0.007, 0.002, sx * 0.016, 0.017, back - 0.0012), TAIL, 0, 1]);
    P.push([box(0.004, 0.003, 0.002, sx * 0.012, 0.059, back - 0.0006), AMBER, 0, 1]);
    P.push([box(0.004, 0.009, 0.003, sx * (W / 2 + 0.002), 0.036, front - 0.008), 0x2b2b2b]); // mirrors
  }
  for (const sx of [-1, 1]) for (const z of [front - 0.018, back + 0.03, back + 0.014]) wheel(sx * 0.0175, 0.0085, z, 0.0085, 0.007, P);
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- elevated train car (local +x is along the track)
// 0.3 long, 0.1 wide, 0.085 tall, origin under the middle like the old box.
export const trainGeo = (() => {
  const P = [], L = 0.3, W = 0.1, H = 0.085;
  const along = (len, h, w, x, y, z = 0) => new THREE.BoxGeometry(len, h, w).translate(x, y, z);
  P.push([along(L - 0.02, 0.05, W, 0, 0.033), 0xffffff, 1]);                 // body
  P.push([along(L - 0.02, 0.012, W - 0.004, 0, 0.083), 0xffffff, 1]);        // roof
  P.push([along(L - 0.06, 0.006, W - 0.04, 0, 0.092), 0xc4ccd2]);            // roof walkway
  for (const x of [-0.08, 0.08]) P.push([along(0.05, 0.012, 0.05, x, 0.095), 0xb0bac1]); // AC units
  P.push([along(L - 0.02, 0.022, W + 0.0008, 0, 0.065), 0x263b55]);         // window band
  for (let i = 0; i < 9; i++) P.push([along(0.006, 0.022, W + 0.0012, -0.12 + i * 0.03, 0.065), 0xffffff, 1]); // posts
  P.push([along(L - 0.02, 0.004, W + 0.0012, 0, 0.051), 0xf5f5f5]);         // white belt line
  for (const x of [-0.06, 0.06]) for (const sz of [-1, 1]) P.push([along(0.03, 0.044, 0.0012, x, 0.048, sz * (W / 2 + 0.0006)), 0xdfe6ea]); // sliding doors
  for (const x of [-0.06, 0.06]) for (const sz of [-1, 1]) P.push([along(0.001, 0.04, 0.0014, x, 0.048, sz * (W / 2 + 0.0008)), 0x8a959c]); // door seams
  // rounded cab ends with a big windscreen and lights on both ends
  for (const sx of [-1, 1]) {
    P.push([along(0.01, 0.07, W - 0.006, sx * (L / 2 - 0.005), 0.047), 0xffffff, 1]);
    P.push([along(0.0016, 0.024, W - 0.03, sx * (L / 2 + 0.0002), 0.064), GLASS]);
    for (const sz of [-1, 1]) P.push([along(0.002, 0.008, 0.014, sx * (L / 2 + 0.0002), 0.03, sz * 0.03), sx > 0 ? HEAD : TAIL, 0, 1]);
    P.push([along(0.008, 0.006, 0.012, sx * (L / 2 + 0.003), 0.016), 0x2b2b2b]); // coupler
  }
  // bogies and wheels under each end
  for (const x of [-0.09, 0.09]) {
    P.push([along(0.07, 0.014, W - 0.03, x, 0.004), 0x2b2f33]);
    for (const dx of [-0.022, 0.022]) for (const sz of [-1, 1]) P.push([new THREE.CylinderGeometry(0.009, 0.009, 0.006, 8).rotateX(Math.PI / 2).translate(x + dx, 0.004, sz * (W / 2 - 0.016)), 0x4a5056]);
  }
  P.push([along(L - 0.06, 0.012, W - 0.02, 0, 0.004), 0x3a3f44]);           // underframe
  return vehicleGeo(P);
})();

// ---------------------------------------------------------------- helicopters
// Body is one mesh with its colours baked in (helis are few, each with its own colour), the main rotor and the
// tail rotor are one mesh each so they can spin: 3 draw calls a heli instead of 9-13.
export function heliParts(col, gun) {
  const B = [], DARK = 0x2e3438, stripe = gun ? 0xffd600 : 0xffffff;
  B.push([new THREE.IcosahedronGeometry(0.05, 1).scale(1, 0.85, 1.45), col]);                       // cabin pod
  B.push([new THREE.IcosahedronGeometry(0.035, 1).scale(1.05, 0.95, 1.1).translate(0, 0.01, -0.047), gun ? 0x1b2a1b : 0x9fd8f5]); // bubble canopy
  B.push([new THREE.CylinderGeometry(0.006, 0.011, 0.13, 6).rotateX(Math.PI / 2).translate(0, 0.014, 0.115), col]); // tail boom
  B.push([prism([[0.15, 0.012], [0.185, 0.012], [0.19, 0.06], [0.175, 0.06]], 0.005), col]);         // tail fin
  B.push([box(0.06, 0.004, 0.016, 0, 0.016, 0.16), stripe]);                                         // tail plane
  B.push([box(0.052, 0.008, 0.07, 0, 0.038, 0.008), col]);                                            // engine hump
  B.push([box(0.03, 0.006, 0.02, 0, 0.044, 0.04), DARK]);                                             // exhaust
  B.push([new THREE.CylinderGeometry(0.007, 0.007, 0.03, 6).translate(0, 0.055, 0), DARK]);         // mast
  B.push([box(0.102, 0.012, 0.012, 0, -0.004, 0.02), stripe]);                                        // belly stripe
  B.push([box(0.006, 0.004, 0.004, 0, -0.03, -0.06), HEAD, 0, 1]);                                          // nose light
  for (const sx of [-1, 1]) {
    B.push([box(0.006, 0.006, 0.12, sx * 0.036, -0.058, -0.004), DARK]);                              // skids
    B.push([box(0.006, 0.006, 0.014, sx * 0.036, -0.054, -0.066).rotateX(0), DARK]);
    for (const z of [-0.03, 0.03]) B.push([box(0.004, 0.026, 0.004, sx * 0.03, -0.044, z).rotateZ(sx * 0.25), DARK]); // struts
    B.push([box(0.0015, 0.014, 0.03, sx * 0.0495, 0.006, -0.01), gun ? 0x1b2a1b : 0x9fd8f5]);        // side windows
    B.push([box(0.006, 0.004, 0.004, sx * 0.05, 0.005, 0.04), sx > 0 ? 0x00e676 : 0xff1744, 0, 1]);         // nav lights
  }
  if (gun) { // attack helicopter: stub wings with cannons and rocket pods
    B.push([box(0.15, 0.008, 0.03, 0, -0.01, 0.01), 0x3e4a22]);
    for (const sx of [-1, 1]) {
      B.push([new THREE.CylinderGeometry(0.009, 0.009, 0.07, 8).rotateX(Math.PI / 2).translate(sx * 0.07, -0.02, -0.015), 0x222222]);
      B.push([new THREE.CylinderGeometry(0.003, 0.003, 0.02, 5).rotateX(Math.PI / 2).translate(sx * 0.07, -0.02, -0.058), 0x111111]);
      B.push([new THREE.CylinderGeometry(0.008, 0.008, 0.04, 6).rotateX(Math.PI / 2).translate(sx * 0.045, -0.022, 0.006), 0x556b2f]);
    }
    B.push([new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5).rotateX(Math.PI / 2).translate(0, -0.038, -0.06), 0x111111]); // chin gun
  }
  const R = [];
  for (let i = 0; i < 4; i++) R.push([box(0.12, 0.003, 0.014, 0.065, 0, 0).rotateY(i * Math.PI / 2), 0x30363a]);
  for (let i = 0; i < 4; i++) R.push([box(0.012, 0.0032, 0.0142, 0.119, 0, 0).rotateY(i * Math.PI / 2), 0xffd600]); // tip stripes
  R.push([new THREE.CylinderGeometry(0.012, 0.012, 0.008, 8), 0x555b60]);
  const T = [];
  for (let i = 0; i < 2; i++) T.push([box(0.002, 0.045, 0.007, 0, 0, 0).rotateX(i * Math.PI / 2), 0x30363a]);
  return { body: vehicleGeo(B), rotor: vehicleGeo(R), tail: vehicleGeo(T), tailAt: new THREE.Vector3(0.006, 0.042, 0.182), rotorY: 0.07 };
}
