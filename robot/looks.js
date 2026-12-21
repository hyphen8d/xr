// Robot looks for the Garage: every paint, trim colour, antenna, sticker and part Colson can buy with
// bolts, and dress(), which adds the worn ones to a robot hand before body.js bakes it into one mesh
// (so a fancy hand costs no extra draw calls). Hand space: fingers point -z, the back of the hand is +y,
// the forearm runs back along +z; s = -1 for the left hand, so "outside" is x * s > 0.
import * as THREE from 'three';

// id, name, price in bolts; colours carry hex, the rest are built in dress()
export const SLOTS = [
  { id: 'paint', name: 'Paint', items: [
    { id: 'p-white', name: 'Snow White', price: 0, hex: 0xeef2f6 },
    { id: 'p-sky', name: 'Sky Blue', price: 40, hex: 0x5ab4ff },
    { id: 'p-red', name: 'Fire Red', price: 40, hex: 0xe8392f },
    { id: 'p-lime', name: 'Lime', price: 50, hex: 0x8fe04a },
    { id: 'p-purple', name: 'Grape', price: 60, hex: 0x8a5cf0 },
    { id: 'p-black', name: 'Midnight', price: 70, hex: 0x30343c },
    { id: 'p-chrome', name: 'Chrome', price: 90, hex: 0xc4ccd6 },
    { id: 'p-gold', name: 'Gold', price: 150, hex: 0xffc531 },
  ] },
  { id: 'trim', name: 'Stripes', items: [
    { id: 't-orange', name: 'Orange', price: 0, hex: 0xff7a1a },
    { id: 't-cyan', name: 'Cyan', price: 30, hex: 0x2fe0ff },
    { id: 't-yellow', name: 'Yellow', price: 30, hex: 0xffe23a },
    { id: 't-green', name: 'Green', price: 40, hex: 0x3ad06a },
    { id: 't-pink', name: 'Hot Pink', price: 40, hex: 0xff4fa8 },
    { id: 't-red', name: 'Red', price: 40, hex: 0xe8392f },
    { id: 't-blue', name: 'Blue', price: 50, hex: 0x2f6bff },
    { id: 't-black', name: 'Black', price: 60, hex: 0x22262e },
  ] },
  { id: 'antenna', name: 'Antenna', items: [
    { id: 'a-none', name: 'None', price: 0 },
    { id: 'a-ball', name: 'Ball Top', price: 80 },
    { id: 'a-zap', name: 'Lightning', price: 120 },
    { id: 'a-spring', name: 'Springy', price: 100 },
    { id: 'a-dish', name: 'Radar Dish', price: 150 },
    { id: 'a-twin', name: 'Twin Lights', price: 140 },
  ] },
  { id: 'sticker', name: 'Sticker', items: [
    { id: 's-none', name: 'None', price: 0 },
    { id: 's-star', name: 'Star', price: 60 },
    { id: 's-zap', name: 'Lightning', price: 60 },
    { id: 's-flame', name: 'Flame', price: 80 },
    { id: 's-heart', name: 'Heart', price: 60 },
    { id: 's-crown', name: 'Crown', price: 100 },
    { id: 's-smile', name: 'Smiley', price: 70 },
  ] },
  { id: 'part', name: 'Parts', items: [
    { id: 'x-none', name: 'None', price: 0 },
    { id: 'x-fins', name: 'Speed Fins', price: 150 },
    { id: 'x-spikes', name: 'Spikes', price: 180 },
    { id: 'x-armor', name: 'Armor Plates', price: 160 },
    { id: 'x-jets', name: 'Jet Cuffs', price: 220 },
  ] },
];
export const ITEMS = Object.fromEntries(SLOTS.flatMap(s => s.items.map(it => [it.id, { ...it, slot: s.id }])));
export const DEFAULT_WEAR = Object.fromEntries(SLOTS.map(s => [s.id, s.items[0].id]));
export const FREE = SLOTS.map(s => s.items[0].id);

// colours for a wear set: { paint, trim } as hex numbers
export function colours(wear) {
  return { paint: ITEMS[wear?.paint]?.hex ?? 0xeef2f6, trim: ITEMS[wear?.trim]?.hex ?? 0xff7a1a };
}

const STEEL = 0xa9b4c0, DARK = 0x1b2230, YELLOW = 0xffd34a, RED = 0xff3b30;

// 2D outlines for the stickers, about 1 unit across, centred
export function stickerShape(id) {
  const sh = new THREE.Shape();
  if (id === 's-star') { for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.22 : 0.5, a = Math.PI / 2 + k * Math.PI / 5; k ? sh.lineTo(r * Math.cos(a), r * Math.sin(a)) : sh.moveTo(r * Math.cos(a), r * Math.sin(a)); } }
  else if (id === 's-zap') { [[0.12, 0.5], [-0.3, -0.05], [-0.02, -0.05], [-0.14, -0.5], [0.3, 0.08], [0.02, 0.08]].forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); }
  else if (id === 's-flame') { sh.moveTo(0, -0.5); sh.bezierCurveTo(0.42, -0.5, 0.45, -0.05, 0.18, 0.18); sh.bezierCurveTo(0.2, 0.0, 0.08, -0.05, 0.08, -0.05); sh.bezierCurveTo(0.12, 0.25, 0.0, 0.4, -0.06, 0.52); sh.bezierCurveTo(-0.1, 0.3, -0.45, 0.1, -0.4, -0.2); sh.bezierCurveTo(-0.36, -0.42, -0.2, -0.5, 0, -0.5); }
  else if (id === 's-heart') { sh.moveTo(0, -0.45); sh.bezierCurveTo(-0.6, -0.05, -0.45, 0.5, 0, 0.22); sh.bezierCurveTo(0.45, 0.5, 0.6, -0.05, 0, -0.45); }
  else if (id === 's-crown') { [[-0.45, -0.35], [0.45, -0.35], [0.5, 0.35], [0.25, 0.05], [0, 0.42], [-0.25, 0.05], [-0.5, 0.35]].forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); }
  else sh.absarc(0, 0, 0.48, 0, Math.PI * 2, false); // smiley face
  return sh;
}
const STICKER_COL = { 's-star': YELLOW, 's-zap': 0x5ff2ff, 's-flame': 0xff6a1a, 's-heart': RED, 's-crown': YELLOW, 's-smile': YELLOW };

// add the worn antenna, sticker and part to one hand group (before it is baked)
export function dress(g, left, wear, { paint, trim } = colours(wear)) {
  const s = left ? -1 : 1;
  const add = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), S = (r) => new THREE.SphereGeometry(r, 8, 6), C = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);

  // sticker: flat on the back of the hand, with a dark border so it reads on any paint
  const st = wear?.sticker;
  if (st && st !== 's-none') {
    const sz = 0.044, shape = stickerShape(st);
    const back = new THREE.ShapeGeometry(shape, 6); back.scale(sz * 1.2, sz * 1.2, 1); back.rotateX(-Math.PI / 2);
    const face = new THREE.ShapeGeometry(shape, 6); face.scale(sz, sz, 1); face.rotateX(-Math.PI / 2);
    add(back, DARK, -s * 0.004, 0.0292, -0.004); add(face, STICKER_COL[st], -s * 0.004, 0.0298, -0.004);
    if (st === 's-smile') { add(S(0.0035), DARK, -s * 0.004 - 0.007, 0.0302, -0.011); add(S(0.0035), DARK, -s * 0.004 + 0.007, 0.0302, -0.011); add(new THREE.TorusGeometry(0.009, 0.0018, 3, 10, Math.PI), DARK, -s * 0.004, 0.0302, -0.001, Math.PI / 2); }
  }

  // antenna: rises from the outer back corner of the hand, tipped a little outward
  const an = wear?.antenna;
  if (an && an !== 'a-none') {
    const base = new THREE.Group(); base.position.set(s * 0.036, 0.02, 0.038); base.rotation.z = -s * 0.25; g.add(base);
    add(C(0.008, 0.01, 0.012), DARK, 0, 0.006, 0, 0, 0, 0, base);
    if (an === 'a-ball') { add(C(0.003, 0.003, 0.09, 6), STEEL, 0, 0.055, 0, 0, 0, 0, base); add(S(0.014), RED, 0, 0.104, 0, 0, 0, 0, base); }
    else if (an === 'a-zap') { add(C(0.003, 0.003, 0.03, 6), STEEL, 0, 0.025, 0, 0, 0, 0, base); const z = new THREE.ShapeGeometry(stickerShape('s-zap')); z.scale(0.06, 0.09, 1); add(z, YELLOW, 0, 0.08, 0, 0, Math.PI / 2, 0, base); const z2 = z.clone(); add(z2, YELLOW, 0, 0.08, 0, 0, 0, 0, base); }
    else if (an === 'a-spring') {
      const pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 12; pts.push(new THREE.Vector3(Math.cos(a) * 0.008, 0.012 + i / 48 * 0.075, Math.sin(a) * 0.008)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.0022, 4), STEEL, 0, 0, 0, 0, 0, 0, base);
      add(S(0.013), trim, 0, 0.1, 0, 0, 0, 0, base);
    }
    else if (an === 'a-dish') { add(C(0.003, 0.003, 0.06, 6), STEEL, 0, 0.04, 0, 0, 0, 0, base); add(new THREE.SphereGeometry(0.03, 12, 6, 0, Math.PI * 2, 0, 1.0), paint, 0, 0.075, 0, -0.9, 0, 0, base).material.side = THREE.DoubleSide; add(C(0.002, 0.002, 0.03, 4), STEEL, 0, 0.085, -0.012, -0.9, 0, 0, base); add(S(0.006), RED, 0, 0.096, -0.023, 0, 0, 0, base); }
    else if (an === 'a-twin') { for (const k of [-1, 1]) { add(C(0.0028, 0.0028, 0.08, 6), STEEL, k * 0.012, 0.045, 0, 0, 0, -k * 0.25, base); add(S(0.011), k < 0 ? 0x5ff2ff : 0x5aff8a, k * 0.023, 0.088, 0, 0, 0, 0, base); } }
  }

  // parts: bolted to the outer side of the forearm (the top of the left arm holds the gauge)
  const pt = wear?.part;
  if (pt === 'x-fins') {
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.15, 0); fin.lineTo(0.12, 0.06); fin.lineTo(0.03, 0.035); fin.lineTo(0, 0);
    for (const [y, k] of [[0.018, 1], [-0.018, 0.75]]) { const geo = new THREE.ExtrudeGeometry(fin, { depth: 0.006, bevelEnabled: false }); geo.scale(k, k, 1); geo.rotateY(-Math.PI / 2); geo.rotateZ(-s * Math.PI / 2); add(geo, trim, s * 0.045, y, 0.15, 0, 0, 0); }
  } else if (pt === 'x-spikes') {
    for (let i = 0; i < 3; i++) add(C(0, 0.014, 0.045, 6), STEEL, s * 0.062, 0.01, 0.13 + i * 0.07, 0, 0, -s * Math.PI / 2 + s * 0.35);
    add(B(0.012, 0.03, 0.2), DARK, s * 0.046, 0.008, 0.2, 0, 0, s * 0.35);
  } else if (pt === 'x-armor') {
    for (let i = 0; i < 3; i++) { add(B(0.014, 0.06, 0.06), i % 2 ? trim : paint, s * 0.05, 0.004, 0.12 + i * 0.075, 0, 0, s * 0.3); add(S(0.006), STEEL, s * 0.058, 0.02, 0.12 + i * 0.075); }
  } else if (pt === 'x-jets') {
    add(C(0.054, 0.054, 0.03, 14), DARK, 0, 0, 0.345, Math.PI / 2);
    for (const k of [-1, 1]) { add(C(0.016, 0.02, 0.07, 10), STEEL, s * 0.055, k * 0.022, 0.33, Math.PI / 2); add(C(0.012, 0.012, 0.01, 10), 0x5ff2ff, s * 0.055, k * 0.022, 0.368, Math.PI / 2); }
    add(B(0.018, 0.012, 0.05), trim, s * 0.055, 0, 0.32);
  }
}
