// Chess Quest: Old Tock, the clockwork coach. Sits across the board. Behind the glass in his chest the gears turn under a
// clock that shows the real time. He looks at what you're doing, his lids, brows and mustache show his mood, and he
// moves his own pieces by hand (carry). Two draw calls: him, and the glass.
import * as THREE from 'three';
import { roundedBox, seeded } from './kit.js';
import { fin, finishMaterial, noiseField, pixels, picture } from './finish.js';
import { gear, sweep } from './carve.js';
import { createRig, createArm, at, pipe, ball, hoop } from './rig.js';
import { HEIGHT } from './pieces.js';
import { ROBOTS } from './robots.js';

export const HAND = { wait: 0.55, secs: 0.6, done: 1.25 }; // seconds: his hand reaches a piece, carries it, and the move is over
// how his hand is turned: resting, waving, and at his chin (fingers up along the arm, palm to his face)
const facing = (z, back) => { const y = new THREE.Vector3(...back), Z = new THREE.Vector3(...z).normalize(); y.addScaledVector(Z, -y.dot(Z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(Z), y, Z)); };
const FLAT = new THREE.Quaternion(), WAVE = facing([0, 1, 0.12], [0, 0, -1]), CHIN = facing([-0.6, 0.8, 0], [0.25, 0, 1]);
const HEART = facing([-1, 0.25, 0.2], [0, 0, 1]), HOLD = [-1, 1].map(s => facing([0, 0.1, 1], [s, 0, 0])), TIP = facing([-0.75, 0.2, 0.4], [0, 1, 0]), POINT = facing([-1, 0.15, 0.1], [0, 1, 0.3]); // hand on heart, a trophy between both hands, at his key, showing you the fireplace
const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = THREE.MathUtils.clamp, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const BRASS = fin(0xdfaa50, { rough: 0.28, metal: 0.76, grain: 1 }), COPPER = fin(0xbd6a3e, { rough: 0.3, metal: 0.8, grain: 1 }), DARK = fin(0x2f3340, { rough: 0.5, metal: 0.5, grain: 0.5 }), PIT = fin(0x1a1512, { rough: 0.8 }), DIAL = fin(0xffffff, { rough: 0.4, grain: 1 });
const IVORY = fin(0xf3e8cf, { rough: 0.42 }), GOLD = fin(0xf0c468, { rough: 0.22, metal: 0.85 }), STEEL = fin(0x18264f, { rough: 0.25, metal: 0.4 }), RUBY = fin(0xc21f3f, { rough: 0.15, glow: 0.12 });
const WHEEL = [fin(0xe0ae58, { rough: 0.35, metal: 0.4, glow: 0.05 }), fin(0xc8703f, { rough: 0.35, metal: 0.4, glow: 0.05 })]; // the wheels sit in the dark, so they shine a little by themselves
const EYE = fin(0xfff0cc, { rough: 0.3, glow: 0.14 }), IRIS = fin(0xf07c08, { rough: 0.3, glow: 0.14 }), PUPIL = fin(0x120c08, { rough: 0.1 }), GLINT = fin(0xffffff, { glow: 0.5 });

// one picture for everything: worn brass on top, the clock's face and his engraved chest plate below, his name plate in the clock's empty middle
function drawSkin() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), N = noiseField(21, 256), rnd = seeded(33);
  g.drawImage(pixels(1024, 512, (x, y) => { const t = clamp(N(x / 60, y / 60) * 0.7 + N(x / 17, y / 17) * 0.45 + N(x / 4, y / 4) * 0.2 - 0.62, 0, 1) * 1.5, s = N(x / 90 + y / 2.5, y / 120) > 0.95 ? 14 : 0; return [212 - t * 74 + s, 208 - t * 92 + s, 204 - t * 104 + s]; }), 0, 0);
  const cut = (draw, w = 3) => { g.lineCap = 'round'; for (const [col, o, lw] of [['rgba(255,240,205,.75)', 1.8, w], ['rgba(48,24,8,.95)', 0, w]]) { g.save(); g.translate(o, o); g.strokeStyle = g.fillStyle = col; g.lineWidth = lw; draw(); g.restore(); } }; // a cut line with a lit edge
  // the clock's face: 512 px = 0.28 m
  g.save(); g.translate(256, 768); g.fillStyle = '#cfc5ac'; g.beginPath(); g.arc(0, 0, 256, 0, 7); g.fill(); g.strokeStyle = '#2a2018'; g.fillStyle = '#231a14';
  for (const [r, w] of [[247, 3], [226, 2], [178, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * PI / 30); g.fillRect(i % 5 ? -1.5 : -4, -246, i % 5 ? 3 : 8, 19); g.restore(); }
  g.font = '700 37px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; 'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((s, i) => { g.save(); g.rotate(i * PI / 6); g.translate(0, -201); if (i > 3 && i < 9) g.rotate(PI); g.scale(s.length > 3 ? 0.8 : 1, 1); g.fillText(s, 0, 2); g.restore(); }); g.restore();
  c.plate = (name) => { g.globalAlpha = 1; g.drawImage(c, 100, 100, 300, 72, 106, 732, 300, 72); cut(() => { g.strokeRect(116, 741, 280, 54); g.font = '700 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name.toUpperCase(), 256, 769); }, 2.5); }; c.plate('Old Tock'); // the name plate can be engraved again for another robot
  // the chest plate: 512 px = 0.44 m, scrollwork in the corners
  g.drawImage(c, 300, 0, 512, 512, 512, 512, 512, 512); g.save(); g.translate(768, 768);
  cut(() => { g.beginPath(); g.roundRect(-198, -231, 396, 462, 62); g.stroke(); g.beginPath(); g.roundRect(-188, -221, 376, 442, 54); g.stroke(); }, 2.5);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.save(); g.scale(sx, sy); cut(() => {
    const curl = (x, y, r, a, turns, dir) => { g.beginPath(); for (let i = 0; i <= 26; i++) { const t = i / 26, R = r * (1 - t * 0.86), q = a + dir * t * turns * 6.28; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * R, y + Math.sin(q) * R); } g.stroke(); };
    if (sy < 0) { curl(152, 184, 24, 2.4, 1.4, 1); curl(108, 206, 9, -0.4, 1.2, -1); return; } curl(138, 172, 30, 2.4, 1.4, 1); curl(166, 110, 17, 1.9, 1.3, -1); curl(82, 201, 15, -0.4, 1.3, -1); g.beginPath(); g.moveTo(178, 60); g.quadraticCurveTo(182, 90, 160, 124); g.moveTo(40, 208); g.quadraticCurveTo(72, 214, 112, 190); g.stroke();
    for (const [x, y, a] of [[172, 74, 1.9], [168, 146, 2.6], [104, 205, 0.4], [58, 206, 3.4]]) { g.beginPath(); g.ellipse(x, y, 9, 3.4, a, 0, 7); g.fill(); } }, 3); g.restore(); }
  g.restore(); for (let i = 0; i < 60; i++) { g.globalAlpha = 0.12; g.strokeStyle = '#fff6df'; g.lineWidth = 1; const x = rnd() * 1024, y = rnd() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 30); g.stroke(); } return c;
}
const skinUV = (x, y, z) => [clamp(0.5 + (x + z * 0.6) * 1.15, 0.01, 0.99), clamp(0.75 + (y * 0.62 + z * 0.5), 0.515, 0.99)], dialUV = (x, y) => [0.25 + x / 0.28 * 0.5, 0.25 + y / 0.28 * 0.5], chestUV = (x, y) => [0.75 + x / 0.44 * 0.5, 0.25 + y / 0.44 * 0.5];
const plan = (g, uv) => { const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, ...uv(P.getX(i), P.getY(i))); return g; }, own = (u, v) => [u, v];
const swell = (g, k) => { const P = g.attributes.position, N = g.attributes.normal, n = V(0, 0, 0); for (let i = 0; i < P.count; i++) if (N.getZ(i) > 0.95) { n.set(P.getX(i) * k, P.getY(i) * k, 1).normalize(); N.setXYZ(i, n.x, n.y, n.z); } return g; }; // a flat plate that catches the light like a gently domed one
function smoothCase(g, hw, hh, r, hy) { // round the case's edges with true curves, not facets
  const P = g.attributes.position, N = g.attributes.normal, n = V(0, 0, 0); for (let i = 0; i < P.count; i++) { if (Math.abs(N.getZ(i)) > 0.95) continue; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), in_ = Math.hypot(x, y - hy) < 0.17; in_ ? n.set(-x, hy - y, 0) : n.set(x - clamp(x, r - hw, hw - r), y - clamp(y, r - hh, hh - r), 0); const ez = clamp(z > 0.05 ? (z - 0.12) / 0.04 : (z + 0.08) / 0.04, -1, 1) * 0.97; n.normalize().multiplyScalar(Math.sqrt(1 - ez * ez)); N.setXYZ(i, n.x, n.y, ez); } }
const pill = (w, h, r, hole) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5); if (hole) { const h2 = new THREE.Path(); h2.absarc(0, hole[1], hole[0], 0, PI * 2, true); s.holes.push(h2); } return s; };

// how a mood looks: [upper lid, lower lid, lid slant, brow lift, brow slant]; the second row, if any, is for his other eye
const MOOD = { calm: [[-0.72, -0.95, 0, 0, 0]], happy: [[-0.7, -0.38, 0, 0.012, -0.12]], think: [[-0.06, -0.45, 0.05, -0.006, 0.12], [-0.72, -0.85, 0, 0.016, -0.1]], worry: [[-0.55, -0.9, -0.3, 0.008, -0.42]], wow: [[-1.05, -1.1, 0, 0.02, -0.05]], sly: [[-0.42, -0.5, 0.28, -0.007, 0.32]],
  grump: [[-0.36, -0.62, 0.3, -0.012, 0.42]], keen: [[-0.52, -0.6, 0.12, -0.005, 0.16]], curious: [[-0.86, -0.9, 0, 0.016, -0.08], [-0.6, -0.8, 0.06, 0, 0.08]] };
const FEEL = { nod: ['happy', 2], no: ['worry', 2.4], think: ['think', 5], cheer: ['happy', 3.2], reach: ['sly', 1.6], grumble: ['grump', 2.8], bow: ['happy', 2.6], tip: ['happy', 2.8], point: ['happy', 2.4] };

export function createTock(scene) {
  const root = new THREE.Group(); root.position.set(0, 0, -0.84); scene.add(root);
  const rig = createRig(skinUV), { add } = rig, rbox = (b, w, h, d, r, f, x, y, z, n = 2, m) => add(b, roundedBox(w, h, d, r, n), f, m || at(x, y, z));
  // ---- body: a brass case with a round window. It leans from the hips. y 0 here is 0.6 above the floor
  const torso = rig.bone(root, 0, 0.6, 0), CY = 0.27, case_ = new THREE.ExtrudeGeometry(pill(0.384, 0.444, 0.075, [0.163, CY - 0.22]), { depth: 0.2, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 9 }); case_.translate(0, 0, -0.08); smoothCase(case_, 0.192, 0.222, 0.075, CY - 0.22);
  add(torso, swell(case_, 2.2), BRASS, at(0, 0.22, 0)); add(torso, swell(plan(new THREE.ShapeGeometry(pill(0.36, 0.42, 0.065, [0.166, CY - 0.22]), 10), chestUV), 2.2), BRASS, at(0, 0.22, 0.1612), own);
  rbox(torso, 0.34, 0.4, 0.12, 0.05, BRASS, 0, 0.22, -0.15); add(torso, new THREE.CircleGeometry(0.15, 28), DARK, at(0, CY, 0.0)); add(torso, new THREE.CylinderGeometry(0.139, 0.139, 0.14, 28, 1, true), PIT, at(0, CY, 0.07, PI / 2, 0, 0, -1, 1, 1));
  add(torso, hoop(0.153, 0.013, 40, 7), COPPER, at(0, CY, 0.165)); add(torso, hoop(0.139, 0.004, 40, 6), GOLD, at(0, CY, 0.15)); add(torso, plan(new THREE.RingGeometry(0.094, 0.138, 44), dialUV), DIAL, at(0, CY, 0.128), own); add(torso, hoop(0.094, 0.0035, 36, 5), GOLD, at(0, CY, 0.129));
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * PI * 2; add(torso, ball(0.0052, 6), GOLD, at(Math.sin(a) * 0.153, CY + Math.cos(a) * 0.153, 0.177)); }
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) add(torso, ball(0.0075, 8), COPPER, at(s * 0.197, 0.08 + i * 0.058, 0.143)); add(torso, ball(0.083, 18), COPPER, at(s * 0.27, 0.4, 0)); add(torso, new THREE.SphereGeometry(0.095, 18, 6, 0, PI * 2, 0, PI * 0.42), BRASS, at(s * 0.272, 0.402, 0, 0, 0, -s * 0.55)); add(torso, hoop(0.0925, 0.005, 24, 6), GOLD, new THREE.Matrix4().multiplyMatrices(at(s * 0.272, 0.402, 0, 0, 0, -s * 0.55), at(0, 0.0235, 0, PI / 2))); add(torso, pipe(0.05, 0.05, 0.06, 16), DARK, at(s * 0.2, 0.4, 0, 0, s * PI / 2)); }
  add(torso, pipe(0.1, 0.075, 0.03, 24), COPPER, at(0, 0.462, 0, -PI / 2)); add(torso, pipe(0.047, 0.047, 0.12, 14), DARK, at(0, 0.47, 0, -PI / 2)); for (let i = 0; i < 4; i++) add(torso, hoop(0.052 - i * 0.002, 0.0095, 18, 7), i % 2 ? BRASS : COPPER, at(0, 0.5 + i * 0.022, 0, PI / 2));
  // ---- the works behind the glass: [x, y, z, radius, teeth, finish, turns a second]. Neighbours mesh, so small ones go faster, the other way
  const wheels = [[-0.03, 0.022, 0.03, 0.06, 24, WHEEL[0], 0.05], [0.052, -0.02, 0.03, 0.0325, 13, WHEEL[1], -0.0923], [0.012, -0.066, 0.045, 0.028, 12, WHEEL[0], 0.1], [-0.052, -0.05, 0.05, 0.03, 12, WHEEL[1], -0.1], [0.045, 0.052, 0.05, 0.036, 15, WHEEL[0], -0.08]].map(([x, y, z, r, n, f, v]) => { const b = rig.bone(torso, x, CY + y, z); add(b, gear(r, n, 0.012, { spokes: r > 0.03 ? 5 : 4 }), f); add(b, ball(0.006, 8), RUBY, at(0, 0, 0.008)); return { b, v }; });
  const balance = rig.bone(torso, 0.006, CY - 0.004, 0.068); add(balance, hoop(0.03, 0.0035, 24, 6), GOLD); add(balance, roundedBox(0.058, 0.005, 0.004, 0.001, 0), GOLD); for (let i = 0; i < 6; i++) add(balance, ball(0.0045, 6), COPPER, at(Math.cos(i * PI / 3) * 0.034, Math.sin(i * PI / 3) * 0.034, 0));
  // ---- the hands of the clock: dark steel edged with gold, so they stand out over the wheels
  const pointer = (len, w, z) => { const b = rig.bone(torso, 0, CY, z), leaf = (l, k, y0) => { const s = new THREE.Shape(); s.moveTo(-k * 0.35, -0.02 + y0); s.lineTo(k * 0.35, -0.02 + y0); s.lineTo(k * 0.4, l * 0.45); s.quadraticCurveTo(k * 1.5, l * 0.62, 0, l); s.quadraticCurveTo(-k * 1.5, l * 0.62, -k * 0.4, l * 0.45); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.0025, bevelEnabled: false, curveSegments: 4 }); }; add(b, leaf(len + 0.004, w + 0.0065, -0.003), GOLD); add(b, leaf(len, w, 0), STEEL, at(0, 0, 0.0016)); return b; };
  const hourHand = pointer(0.082, 0.011, 0.133), minHand = pointer(0.124, 0.008, 0.138), secHand = rig.bone(torso, 0, CY, 0.143); add(secHand, roundedBox(0.0025, 0.14, 0.002, 0.0005, 0), RUBY, at(0, 0.045, 0)); add(secHand, ball(0.0095, 10), GOLD); add(secHand, ball(0.006, 8), RUBY, at(0, -0.03, 0));
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 6, 0, PI * 2, 0, 0.5), new THREE.MeshStandardMaterial({ color: 0xeaf4ff, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 3 })); lens.rotation.x = PI / 2; lens.position.set(0, CY, 0.186 - 0.3); lens.renderOrder = 2; torso.add(lens);

  // ---- head
  const neck = rig.bone(torso, 0, 0.57, 0), H = 0.13; // the head's middle, above the neck joint
  rbox(neck, 0.36, 0.26, 0.28, 0.09, BRASS, 0, H, 0, 4); rbox(neck, 0.29, 0.135, 0.03, 0.05, DARK, 0, H + 0.018, 0.13);
  add(neck, new THREE.PlaneGeometry(0.076, 0.0182), BRASS, at(0, H + 0.1, 0.136, -0.38), (u, v) => [(106 + u * 300) / 1024, 1 - (804 - v * 72) / 1024]); for (const s of [-1, 1]) add(neck, ball(0.0045, 8), COPPER, at(s * 0.043, H + 0.1, 0.1345));
  add(neck, hoop(0.181, 0.005, 36, 6), COPPER, at(0, H, -0.02, 0, 0, 0, 1.005, 0.735, 1)); for (const s of [-1, 1]) for (const y of [-0.07, 0.075]) add(neck, ball(0.0065, 8), COPPER, at(s * 0.15, H + y, 0.108));
  const ears = [-1, 1].map(s => { add(neck, pipe(0.05, 0.045, 0.022, 18), DARK, at(s * 0.172, H, 0, 0, s * PI / 2)); const e = rig.bone(neck, s * 0.2, H, 0); add(e, gear(0.06, 14, 0.018, { spokes: 5 }), COPPER, at(0, 0, 0, 0, PI / 2)); add(e, ball(0.018, 12), GOLD, at(s * 0.008, 0, 0, 0, 0, 0, 0.7, 1, 1)); return e; });
  const eyes = [-1, 1].map(s => {
    const x = s * 0.074, y = H + 0.022, z = 0.126, r = 0.045, e = rig.bone(neck, x, y, z), cap = (R, a) => { const g = new THREE.SphereGeometry(R, 20, 4, 0, PI * 2, 0, a); g.rotateX(PI / 2); return g; };
    add(neck, hoop(0.053, 0.0085, 26, 8), COPPER, at(x, y, 0.148)); add(e, ball(r, 16), EYE); add(e, cap(r + 0.0006, 0.56), IRIS); add(e, cap(r + 0.0012, 0.3), PUPIL); add(e, ball(0.0048, 6), GLINT, at(0.012, 0.013, r - 0.0055)); // both glints on the same side: one lamp lights them
    const lid = () => rig.bone(neck, x, y, z), dome = (up) => new THREE.SphereGeometry(r + 0.004, 20, 7, 0, PI * 2, up ? 0 : PI / 2, PI / 2), up = lid(), lo = lid(); add(up, dome(true), BRASS); add(up, hoop(r + 0.004, 0.0022, 22, 5), COPPER, at(0, 0, 0, PI / 2)); add(lo, dome(false), BRASS); add(lo, hoop(r + 0.004, 0.0022, 22, 5), COPPER, at(0, 0, 0, PI / 2));
    const brow = rig.bone(neck, x, H + 0.093, 0.152); add(brow, sweep([[-0.024 * s, -0.004, 0.002], [-0.002 * s, 0.006, 0.006], [0.028 * s, 0.004, 0.0], [0.056 * s, -0.012, -0.012]], (t) => 0.0035 + 0.0085 * Math.sin(Math.min(1, t * 1.15 + 0.12) * PI), 12, 9, { ribs: 4, twist: 5 }), IVORY); return { s, e, up, lo, brow, v: [...MOOD.calm[0]] };
  });
  const jaw = rig.bone(neck, 0, H - 0.1, 0.1); rbox(jaw, 0.15, 0.035, 0.075, 0.016, COPPER, 0, -0.008, 0.008); rbox(neck, 0.12, 0.045, 0.02, 0.008, PIT, 0, H - 0.085, 0.132);
  const mustache = [-1, 1].map(s => { const b = rig.bone(neck, 0, H - 0.06, 0.158); add(b, sweep([[0, 0.002, 0.004], [0.042 * s, -0.004, 0.014], [0.09 * s, -0.022, 0.006], [0.135 * s, -0.012, -0.012], [0.158 * s, 0.018, -0.02], [0.144 * s, 0.036, -0.018]], (t) => 0.003 + 0.0215 * Math.sin(Math.min(1, 0.22 + t * 0.95) * PI) ** 0.8 * (1 - t * 0.35), 26, 12, { ribs: 5, twist: 7, flat: 0.8 }), IVORY); return b; });
  add(neck, ball(0.014, 12), COPPER, at(0, H - 0.045, 0.168)); // a rivet of a nose
  add(neck, pipe(0.035, 0.024, 0.045, 14), COPPER, at(0, H + 0.12, 0, -PI / 2)); const key = rig.bone(neck, 0, H + 0.165, 0); add(key, pipe(0.011, 0.011, 0.045, 10), GOLD, at(0, 0, 0, -PI / 2)); for (const s of [-1, 1]) add(key, hoop(0.031, 0.0095, 20, 8), BRASS, at(s * 0.034, 0.068, 0)); add(key, ball(0.013, 10), COPPER, at(0, 0.055, 0));

  const arms = [-1, 1].map(s => ({ ...createArm(rig, root, s, { body: BRASS, trim: COPPER, dark: DARK }), p: V(s * 0.31, 0.765, 0.43), turn: new THREE.Quaternion(), bend: 0.8, curl: 0, over: 0, job: null, goal: FLAT, since: 0 }));
  const skin = drawSkin(), mesh = rig.build(scene, finishMaterial({ map: picture(skin) }), V(0, 1, -0.6), 1.1);
  // ---- ON HOLD, nothing calls wear() now: other robots (robots.js) are the same machine in other metal: repainted, renamed, and with a head of another shape
  const paint0 = mesh.geometry.attributes.color.array.slice(), PAINT = new Map([[BRASS, 'body'], [COPPER, 'trim'], [DARK, 'dark'], [IRIS, 'eye'], [IVORY, 'hair'], [GOLD, 'gold'], [WHEEL[0], 'body'], [WHEEL[1], 'trim']]), tint = new THREE.Color(); let worn = 'tock';
  function wear(id) {
    if (id === worn || !ROBOTS[id]) return; worn = id; const L = ROBOTS[id].look || {}, col = mesh.geometry.attributes.color; let j = 0;
    for (const { fin: f, n } of mesh.userData.spans) { const to = L[PAINT.get(f)]; let r = 1, g = 1, b = 1; if (to != null) { tint.set(to); r = tint.r / f.color.r; g = tint.g / f.color.g; b = tint.b / f.color.b; } for (let e = j + n; j < e; j++) { col.array[j * 3] = paint0[j * 3] * r; col.array[j * 3 + 1] = paint0[j * 3 + 1] * g; col.array[j * 3 + 2] = paint0[j * 3 + 2] * b; } }
    col.needsUpdate = true; skin.plate(ROBOTS[id].name); mesh.material.map.needsUpdate = true;
    neck.scale.set(...(L.head || [1, 1, 1])); ears.forEach(e => e.scale.setScalar(L.ears ?? 1)); mustache.forEach(b => b.scale.setScalar(L.mustache === false ? 0.001 : 1)); key.scale.setScalar(L.key === false ? 0.001 : 1);
  }

  let t = 0, blink = 2, act = null, since = 9, yaw = 0, pitch = 0.18, lean = 0.02, talk = 0, bob = 0, sway = 1, feel = 'calm', feelFor = 0, wiggle = 0, drum = 6, lookFor = 0, spin = 0, tense = 0, roll = 0, slapped = true, whirl = 0, twirl = 0, fisted = 0, knock = 9; const look = V(0, 1.2, 0.5), tmp = V(0, 0, 0), S = V(0, 0, 0), G = V(0, 0, 0), np = V(0, 0, 0), taps = [0, 0, 0, 0], down = [true, true, true];
  const mood = (m, secs) => { feel = m; feelFor = secs; };
  const api = {
    root, neck, key, arms, mesh, mouth: V(0, 1.3, -0.6), mood, wear, get worn() { return worn; },
    // reactions.js: tense 0..1 leans him in over the board; pondering: he's thinking about his move until told otherwise, one hand drumming; onHand('tap' | 'slap'): a finger or his palm just hit the table
    // celebrate.js: offer = { p, w } he holds a trophy at p (world) between his hands, w either side. fist = true holds one out to you: ready when it's there, knuckles is where, bump() when you hit it
    // cups.js: both = [{ p, grip, over }, { p, grip, over }] takes over his two hands: p where each one is (world), grip 0 open to 1 holding, over 1 = elbow up, to reach past the other arm
    both: null, offer: null, fist: false, knuckles: V(0, 0, 0), get ready() { return fisted > 0.9; }, bump() { knock = 0; mood('happy', 3); wiggle = 1.6; }, whirl(secs) { whirl = secs; }, acting: (...k) => k.includes(act) && since < 3,
    tense: 0, pondering: false, onHand: null, curious() { if (feelFor <= 0) mood('curious', 0.9); },
    react(kind, sq) { act = kind; since = 0; api.pondering = false; slapped = kind !== 'grumble'; if (kind === 'cheer' || kind === 'nod') wiggle = kind === 'cheer' ? 2.2 : 0.8; if (FEEL[kind]) mood(...FEEL[kind]); }, // 'nod', 'think', 'no', 'cheer', 'reach', 'grumble', 'bow', 'tip' (his key, like a hat), 'point' (at the fireplace)
    lookAt(p, secs = 1.5) { look.copy(p); lookFor = secs; },   // world position; goes back to you after a while
    syllable(hard = 1) { talk = hard; if (hard === 1) sway = -sway; }, // one beat of his voice (voice.js): jaw, mustache and head go with it, then settle
    get feeling() { return feel; },
    // pick up piece o and go with it: his hand arrives after `wait` seconds and holds on for `secs`. board.move() slides the piece; he only follows it.
    carry(o, wait, secs) { if (!o) return; const a = arms[o.position.x > 0 ? 1 : 0], b = arms[o.position.x > 0 ? 0 : 1]; b.job = null; a.job = { o, t: 0, wait, secs, from: a.p.clone(), up: HEIGHT[o.userData.shown || o.userData.type] * o.scale.y * 0.74 }; act = 'carry'; since = 0; mood('sly', wait + secs); },
    update(dt, you) {
      t += dt; since += dt; talk *= Math.exp(-dt * 11); bob += (talk - bob) * (1 - Math.exp(-dt * 16)); wiggle = Math.max(0, wiggle - dt); if ((feelFor -= dt) < 0) feel = 'calm';
      tense += (api.tense - tense) * (1 - Math.exp(-dt * 2)); if (act === 'think' && api.pondering) { since = Math.min(since, 4); feelFor = Math.max(feelFor, 0.5); }
      const k = 1 - Math.exp(-dt * 7), d = new Date(), sec = d.getSeconds() + Math.min(1, d.getMilliseconds() / 120) - 1, m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60; secHand.rotation.z = -sec / 60 * PI * 2; minHand.rotation.z = -m / 60 * PI * 2; hourHand.rotation.z = -h / 12 * PI * 2;
      const busy = act === 'think' && since < 5, pace = busy ? 3.2 : 1; spin += dt * pace; for (const w of wheels) w.b.rotation.z = spin * w.v * PI * 2; balance.rotation.z = Math.sin(spin * PI * 2) * 1.1; ears.forEach((e, i) => { e.rotation.x += dt * (busy ? 2.4 : 0.25) * (i ? 1 : -1); });
      key.rotation.y = Math.floor(t * 2) * 0.26 + Math.min(1, (t * 2 % 1) * 5) * 0.26 + (twirl += dt * 15 * Math.min(1, whirl = Math.max(0, whirl - dt))); // turns a click at a time
      // where he looks: the piece in his hand, then whatever he was asked to look at, then you
      const held = arms.find(a => a.job)?.job.o; if (held) look.copy(held.position); lookFor -= dt; tmp.copy(held || lookFor > 0 || !you ? look : you); neck.getWorldPosition(np); tmp.sub(np);
      const ty = clamp(Math.atan2(tmp.x, tmp.z), -0.6, 0.6), tp = clamp(-Math.atan2(tmp.y - 0.13, Math.hypot(tmp.x, tmp.z)) - lean * 0.6, -0.15, 0.45), ey = clamp(ty - yaw, -0.4, 0.4), ep = clamp(-Math.atan2(tmp.y - 0.13, Math.hypot(tmp.x, tmp.z)) - pitch - lean, -0.35, 0.35); yaw += (ty * 0.85 - yaw) * k * 0.7; pitch += (tp - pitch) * k * 0.7;
      let nx = 0, ny = 0, nz = Math.sin(t * 0.6) * 0.025; const e = Math.max(0, 1 - since / 1.3);
      if (act === 'nod') nx = Math.sin(since * 11) * 0.16 * e; else if (act === 'no') ny = Math.sin(since * 10) * 0.22 * e; else if (busy) nz += ease(since / 0.5) * ease((5 - since) / 0.5) * 0.13; else if (act === 'cheer') nx = Math.sin(since * 12) * 0.1 * e;
      else if (act === 'grumble') { const g = ease(since / 0.3) * ease((2.7 - since) / 0.6); ny = (0.3 + Math.sin(since * 7) * 0.07) * g; nx = 0.1 * g; nz -= 0.07 * g; } // turns away in a huff, muttering
      else if (act === 'bow') nx = 0.3 * ease(since / 0.5) * ease((2.2 - since) / 0.6); else if (act === 'tip') { const g = ease((since - 0.35) / 0.4) * ease((2.3 - since) / 0.5); nx = 0.2 * g; nz += 0.09 * g; }
      nx += bob * 0.055; nz += bob * sway * 0.02; neck.rotation.set(pitch + nx, yaw + ny, nz, 'YXZ'); neck.position.y = 0.57 + Math.sin(t * 1.7) * 0.004;
      // face
      if ((blink -= dt) < 0) blink = 2.5 + Math.random() * 3.5; const shut = blink < 0.14 ? Math.sin(blink / 0.14 * PI) : 0, M = MOOD[feel === 'calm' && tense > 0.4 ? 'keen' : feel];
      eyes.forEach((q, i) => { const w = M[i] || M[0]; q.v.forEach((x, n) => { q.v[n] += (w[n] - x) * k * 1.6; }); const [u, l, sl, by, bs] = q.v; q.e.rotation.set(ep, ey + q.s * -0.03, 0, 'YXZ'); q.up.rotation.set(u + ep * 0.5 + (0.28 - u) * shut, 0, sl * q.s, 'ZXY'); q.lo.rotation.set(-l + (0.28 + l) * shut, 0, 0); q.brow.position.y = H + 0.093 + by - shut * 0.003; q.brow.rotation.z = bs * q.s; });
      const chat = Math.min(1, bob * 1.6); jaw.position.y = H - 0.1 - chat * 0.014; mustache.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * (Math.sin(t * 1.1) * 0.012 + chat * 0.09 + (feel === 'happy' ? 0.1 : feel === 'worry' ? -0.12 : feel === 'grump' ? -0.16 + Math.sin(t * 17 + i) * 0.035 : 0) + (wiggle > 0 ? Math.sin(t * 22 + i * 2) * 0.14 * Math.min(1, wiggle) : 0)); b.position.y = H - 0.06 + chat * 0.003; });
      // body and arms
      const reach = Math.max(0, ...arms.map(a => a.job || api.both ? a.p.z - 0.5 : 0)); lean += (0.02 + Math.min(0.34, Math.max(reach * 0.75, tense * 0.28)) - (act === 'grumble' && since < 2.2 ? 0.07 : 0) + (act === 'bow' && since < 1.8 ? 0.36 : 0) + (api.fist ? 0.1 : 0) + Math.sin(t * 1.7) * 0.004 - lean) * k; torso.rotation.x = lean;
      knock += dt; const punch = 0.13 * Math.sin(Math.min(1, knock / 0.35) * PI); fisted += ((api.fist ? 1 : 0) - fisted) * (1 - Math.exp(-dt * 6));
      if ((drum -= dt) < 0) drum = 7 + Math.random() * 9;
      arms.forEach((a, i) => {
        const s = a.side, j = a.job; S.set(s * 0.28, 0.38, 0.02).applyAxisAngle(X, lean).y += 0.6;
        if (j) {
          j.t += dt; if (!j.o.parent || j.t > j.wait + j.secs + 0.08) { a.job = null; } else {
            G.copy(j.o.position).sub(root.position); G.y += j.up; const q = ease(j.t / j.wait);
            if (j.t < j.wait) { a.p.lerpVectors(j.from, G, q); a.p.y += Math.sin(q * PI) * 0.09 + ease(q * 2) * ease(2 - q * 2) * 0.03; a.curl += (Math.min(1, q * 2) + ease((j.t - j.wait + 0.12) / 0.12) - a.curl) * Math.min(1, dt * 20); } else { a.p.copy(G); a.curl = j.t > j.wait + j.secs ? 1.3 : 2; }
            a.turn.slerp(FLAT, k); a.bend += (1.6 - a.bend) * k; a.goal = null; // a straight grip matters more than the wrist here
          }
        }
        const own = api.both?.[i]; a.over += ((own?.over || 0) - a.over) * (1 - Math.exp(-dt * 22)); if (own) { a.job = null; a.goal = null; a.p.copy(own.p).sub(root.position); a.curl += (1 + own.grip - a.curl) * Math.min(1, dt * 24); a.turn.slerp(FLAT, k); a.bend += (1.6 - a.bend) * k; }
        else if (!a.job) { // resting by the board, stroking his mustache, or both hands in the air
          let c = 0, goal = FLAT; G.set(s * 0.31, 0.767, 0.43);
          if (api.offer) { goal = HOLD[i]; const { p, w } = api.offer; G.set(p.x + s * w, p.y + 0.03, p.z).sub(root.position); c = 0.35; }
          else if (!i && (api.fist || knock < 0.4)) { G.set(-0.09, 1.02, 0.74 - punch); }
          else if (act === 'bow' && i && since < 1.9) { goal = HEART; G.set(0.06, 0.36, 0.235).applyAxisAngle(X, lean).y += 0.6; c = 0.3; }
          else if (act === 'tip' && i && since < 2.2) { goal = TIP; key.getWorldPosition(G).sub(root.position); G.y += 0.075; c = 1.2; }
          else if (act === 'point' && !i && since < 2.6) { goal = POINT; G.set(-0.78, 1.06, 0.2); }
          else if (busy && i && since > 0.15 && since < 4.6) { goal = CHIN; const rub = Math.sin(t * 4) * 0.012; G.set(0.112 - rub, 1.125 + rub * 0.8, 0.15); c = 0.75 + Math.sin(t * 4 + 1) * 0.2; }
          else if (act === 'cheer' && since < 2) { goal = WAVE; G.set(s * (0.4 + Math.sin(since * 13) * 0.03), 1.4 + Math.sin(since * 13 + i) * 0.05, 0.24); } else if (act === 'grumble' && i && since < 0.5) { G.y += 0.11 * ease(since / 0.22) * (1 - ease((since - 0.26) / 0.1)); } // up, and down flat on the table
          else G.y += Math.sin(t * 1.3 + i * 2) * 0.002;
          if (a.goal !== goal) { a.goal = goal; a.since = 0; } a.since += dt; const soft = 1 - Math.exp(-dt * (act === 'grumble' && since < 0.6 ? 28 : 7) * Math.min(1, a.since / 0.35)); // sets off gently
          const far = Math.hypot(G.x - a.p.x, G.z - a.p.z); a.p.lerp(G, soft); if (goal === FLAT && far > 0.06) a.p.y = Math.max(a.p.y, 0.83 + Math.min(0.06, far * 0.3)); a.turn.slerp(goal, soft); a.bend += (0.8 - a.bend) * k; a.curl += (c - a.curl) * soft; // his hand stays above the pieces on its way home
        }
        // while he thinks, his free hand drums: little finger first, a roll and a rest
        const rolls = !i && !a.job && busy && api.pondering && a.p.distanceTo(G) < 0.02; if (rolls) roll += dt; else if (!i) roll = 0;
        if (i && !slapped && since > 0.38) { slapped = true; api.onHand?.('slap'); }
        for (let n = 0; n < 4; n++) taps[n] = rolls ? n < 3 ? lifted(roll, n) : 0 : !a.job && i === (Math.floor(drum) & 1) && drum < 1.6 && n < 3 ? Math.max(0, Math.sin((1.6 - drum) * 11 - n * 0.9)) : 0; if (rolls) for (let n = 0; n < 3; n++) { const up = taps[n] > 0; if (!up && !down[n]) api.onHand?.('tap'); down[n] = !up; } else if (!i) down.fill(true);
        a.pose(S, a.p, { turn: a.turn, bend: a.bend, over: a.over, curl: a.curl, tap: taps, fist: i ? 0 : fisted }); if (!i && fisted > 0.01) api.knuckles.set(0, -0.004, 0.055).applyQuaternion(a.hand.quaternion).add(a.hand.position).add(root.position);
      });
    },
  };
  return api;
}
const X = new THREE.Vector3(1, 0, 0), lifted = (t, n) => { const q = (t % 0.62) - n * 0.085; return q > 0 && q < 0.2 ? Math.sin(q / 0.2 * PI) * 2 : 0; };
