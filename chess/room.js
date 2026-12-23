// Chess Quest: the bare hall (round room, nine bays between pillars, window frames, roof) and the table.
// furnish.js fills the bays, outside.js is the view, hall.js puts it together and runs it.
import * as THREE from 'three';
import { matte, metal, group, any, tube, ring, rbox, bake, canvasTexture, seeded, grain } from './kit.js';

export const TOP = 0.78; // height of the table top, metres

// soft reflections for the pieces and Old Tock's brass: a tiny scene of bright boxes, drawn once
export function reflections(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x3a3048);
  const add = (c, i, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  add(0xffdcae, 9, 0, 6, 1, 4, 0.2, 4); add(0xff9a80, 4, -6, 1.5, -3, 0.2, 5, 3); add(0xff9a80, 4, 6, 1.5, -3, 0.2, 5, 3); add(0x8fa4ff, 3, 0, 2, 7, 6, 4, 0.2); add(0x5a3420, 1, 0, -4, 0, 14, 0.2, 14);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.05).texture; p.dispose(); return t;
}

// how bright and warm a spot in the hall is: lamplight and firelight, painted onto the vertices once
export const at = (deg, r, y = 0) => { const a = deg * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r); }; // 0 = straight ahead behind Old Tock, 90 = right
export const LANTERNS = Array.from({ length: 9 }, (_, i) => at(i * 40 + 20, 6.17, 2.42)), FIRE = at(-80, 6.5, 0.42);
const near = (p, x, y, z, s) => Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / (s * s));
export function lamplight(x, y, z, out) {
  let l = 0; for (const p of LANTERNS) l += near(p, x, y, z, 1.35); const f = near(FIRE, x, y, z, 1.9), d = 0.62 - 0.05 * Math.max(0, y - 2.5);
  return out.setRGB(d + l * 0.95 + f * 1.1, d + l * 0.68 + f * 0.55, d + l * 0.4 + f * 0.2);
}
const lc = new THREE.Color();
// and the fire warms whatever faces it
const hearth = at(-80, 6.1, 0.5);
function firelight(p, n, i, out) {
  const x = hearth.x - p.getX(i), y = hearth.y - p.getY(i), z = hearth.z - p.getZ(i), d = Math.hypot(x, y, z) + 1e-6, k = Math.max(0, x * n.getX(i) + y * n.getY(i) + z * n.getZ(i)) / d * 2.2 / (1 + d * d * 0.55) * Math.min(1, d);
  out.r += k; out.g += k * 0.42; out.b += k * 0.12;
}
export function light(g) { const p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { lamplight(p.getX(i), p.getY(i), p.getZ(i), lc); if (n) firelight(p, n, i, lc); c.setXYZ(i, c.getX(i) * lc.r, c.getY(i) * lc.g, c.getZ(i) * lc.b); } return g; }

// The bare hall (in `hall`: floor, walls, roof) and the table (straight in the scene, so it can stand without the hall).
// WINDOWS says which of the nine bays have a window; furnish.js fills the others.
export const ROOF = { r: 7.05, y: 6, h: 1.6 }; // the glass cone
export const WINDOWS = [0, 40, -40, 80, -120];
export function buildRoom(scene, hall) {
  const root = group(), table = group(), rnd = seeded(11), trim = metal(0xa8743a);

  const wood = canvasTexture(512, 512, (g, w, h) => { for (let i = 0; i < 4; i++) { grain(g, 0, i * h / 4, w, h / 4, ['#5a4638', '#62503f', '#544236', '#5e4a3b'][i], '#2a1c14', rnd, 16); g.fillStyle = 'rgba(20,8,4,.55)'; g.fillRect(0, i * h / 4, w, 2); } });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  // floor: lamplight pools round the table and fades to the walls (colours on the vertices)
  const fg = new THREE.RingGeometry(0.01, 7, 54, 12), fp = fg.attributes.position, fc = new Float32Array(fp.count * 3), uv = fg.attributes.uv;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), r = Math.hypot(x, y), l = 0.42 + 0.75 * Math.exp(-((r / 2.6) ** 2)) - 0.45 * Math.exp(-((r / 0.6) ** 2)); lamplight(x, 0.6, -y, lc); fc.set([l * 0.6 + lc.r * 0.45, l * 0.57 + lc.g * 0.42, l * 0.54 + lc.b * 0.38], i * 3); uv.setXY(i, x * 0.8, y * 0.8); }
  fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const floor = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: wood, vertexColors: true })); floor.rotation.x = -Math.PI / 2; hall.add(floor);
  // walls: wood panels below, plum plaster above, darker toward the ceiling
  const wall = (y0, y1, c0, c1, n) => { const g = new THREE.CylinderGeometry(7, 7, y1 - y0, 54, n, true), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(c0), b = new THREE.Color(c1); g.translate(0, (y0 + y1) / 2, 0); for (let i = 0; i < p.count; i++) lc.lerpColors(a, b, (p.getY(i) - y0) / (y1 - y0)).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return light(g); };
  const wm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide });
  for (const g of [wall(0, 0.92, 0x4a342b, 0x6d5143, 2), wall(0.92, 6, 0x6b5478, 0x2c2340, 10)]) hall.add(new THREE.Mesh(g, wm));
  for (const y of [0.92, 4.7]) { const t = any(new THREE.TorusGeometry(6.92, 0.05, 5, 54), trim, 0, y, 0, root); t.rotation.x = Math.PI / 2; }
  // glass roof: a rafter from every pillar, thinner ribs between them, two hoops and a brass boss (the glass itself is in outside.js)
  const iron = matte(0x7a6a5c), slope = (deg, f) => at(deg, ROOF.r * (1 - f), ROOF.y + ROOF.h * f - 0.06), bar = (a, b, w, h, m = iron) => { const o = rbox(w, h, a.distanceTo(b) + w * 0.4, 0.01, m, 0, 0, 0, root, 0); o.position.copy(a).lerp(b, 0.5); o.lookAt(b); };
  for (let i = 0; i < 18; i++) { const d = i * 20, big = i % 2; bar(slope(d, 0.02), slope(d, 0.94), big ? 0.13 : 0.06, big ? 0.2 : 0.09, big ? matte(0xa87850) : iron); for (const f of [0.36, 0.68]) bar(slope(d, f), slope(d + 20, f), 0.05, 0.07); }
  tube(0.5, 0.36, 0.2, trim, 0, ROOF.y + ROOF.h * 0.94 - 0.06, 0, root, 18); const eave = any(new THREE.TorusGeometry(6.93, 0.09, 5, 54), trim, 0, ROOF.y - 0.03, 0, root); eave.rotation.x = Math.PI / 2;
  for (const d of WINDOWS) {
    const w = group(0, 0, 0, root); w.position.copy(at(d, 6.8, 1.2)); w.lookAt(0, 1.2, 0);
    ring(0.72, 0.06, trim, 0, 2, 0.03, w, Math.PI, 14); for (const s of [-1, 1]) rbox(0.12, 2, 0.12, 0.02, trim, s * 0.72, 1, 0.03, w, 0);
    rbox(1.7, 0.1, 0.3, 0.02, trim, 0, 0, 0.09, w, 0); rbox(0.04, 2.7, 0.04, 0.01, trim, 0, 1.35, 0.03, w, 0); for (const y of [0.68, 1.36, 2.02]) rbox(1.4, 0.035, 0.034, 0.01, trim, 0, y, 0.03, w, 0);
  }
  // pillars: each stands under a big rafter and carries it, with a block on its head and a curved brass bracket reaching further in
  const under = (r) => ROOF.y + ROOF.h * (1 - r / ROOF.r) - 0.155, H = 5.6; // the underside of a big rafter, r metres from the middle
  const brace = new THREE.BoxGeometry(0.11, 0.06, 1, 1, 1, 6), bp = brace.attributes.position, foot = 6.44, tip = 5.55, low = 4.75; // from the shaft (foot, low) up and in to the rafter at tip
  for (let i = 0; i < bp.count; i++) { const a = (bp.getZ(i) + 0.5) * Math.PI / 2, rise = under(tip) - low - 0.02, q = bp.getY(i), n = Math.hypot(Math.cos(a) / (foot - tip), Math.sin(a) / rise); bp.setXYZ(i, bp.getX(i), low + Math.sin(a) * rise + q * Math.sin(a) / rise / n, 6.6 - (tip + Math.cos(a) * (foot - tip) + q * Math.cos(a) / (foot - tip) / n)); } brace.computeVertexNormals();
  for (let i = 0; i < 9; i++) {
    const c = group(0, 0, 0, root); c.position.copy(at(i * 40 + 20, 6.6)); c.lookAt(0, 0, 0); const m = matte(0x8a6c80), cap = matte(0x5a3d2c); // +z: into the room
    tube(0.17, 0.2, H, m, 0, H / 2, 0, c, 16); rbox(0.62, 0.18, 0.62, 0.03, matte(0x4a342b), 0, 0.09, 0, c, 0); tube(0.24, 0.28, 0.14, trim, 0, 0.25, 0, c, 16); any(new THREE.TorusGeometry(0.19, 0.03, 5, 14), trim, 0, 0.36, 0, c).rotation.x = Math.PI / 2;
    tube(0.27, 0.18, 0.26, trim, 0, H - 0.05, 0, c, 16); rbox(0.6, 0.1, 0.6, 0.02, cap, 0, H + 0.12, 0, c, 0); rbox(0.26, 0.24, 0.5, 0.02, cap, 0, under(6.6) - 0.06, 0.02, c, 0).rotation.x = -Math.atan(ROOF.h / ROOF.r);
    any(brace, trim, 0, 0, 0, c); rbox(0.17, 0.26, 0.07, 0.015, trim, 0, low + 0.02, 0.19, c, 0); rbox(0.17, 0.05, 0.3, 0.012, trim, 0, under(tip) - 0.005, 6.6 - tip, c, 0).rotation.x = -Math.atan(ROOF.h / ROOF.r);
  }
  // the table
  const top = canvasTexture(1024, 1024, (g, w, h) => { grain(g, 0, 0, w, h, '#7a5238', '#35200f', rnd, 90); const k = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.52); k.addColorStop(0, 'rgba(255,220,160,.16)'); k.addColorStop(0.7, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(20,6,0,.4)'); g.fillStyle = k; g.fillRect(0, 0, w, h); });
  const tt = new THREE.Mesh(new THREE.CircleGeometry(0.52, 64), new THREE.MeshStandardMaterial({ map: top, roughness: 0.45 })); tt.rotation.x = -Math.PI / 2; tt.position.y = TOP; scene.add(tt);
  const e = ring(0.52, 0.022, trim, 0, TOP - 0.021, 0, table, Math.PI * 2, 56); e.rotation.x = Math.PI / 2;
  tube(0.5, 0.42, 0.04, matte(0x4a2a18), 0, TOP - 0.05, 0, table, 40); tube(0.07, 0.1, 0.6, matte(0x5a3420), 0, 0.4, 0, table, 16); tube(0.12, 0.3, 0.1, matte(0x4a2a18), 0, 0.05, 0, table, 24);
  scene.add(bake(table)); return root; // furnish.js adds to this and bakes it
}
