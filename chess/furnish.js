// Chess Quest: what stands in the hall. Bookshelves, fireplace, armchairs, trophies, clocks, lanterns, rugs and pictures (curios.js has the rest).
// Modelled from kit.js shapes into `root`, then baked with the hall into 3 draw calls, plus one for everything
// flat and drawn (rugs, clock faces, pictures) and two for the moving clock hands and pendulums.
// Places are in degrees round the room: 0 = behind Old Tock, 90 = your right, -90 = your left.
import * as THREE from 'three';
import { V, MATS, matte, metal, glow, group, any, rbox, ball, tube, ring, limb, bake, merge, canvasTexture, seeded, grain } from './kit.js';
import { at, light, LANTERNS } from './room.js';
import { curios } from './curios.js';
import { woody } from './mood.js';
import { plants } from './plants.js';

const OAK = matte(0x6b432b), DARK = matte(0x3a2419), BRASS = metal(0xb9823f), GOLD = metal(0xe8b44c), SILVER = metal(0xc4ccd8), INK = matte(0x1c1a24), STONE = matte(0x9a8a90), LEATHER = matte(0x7d3a34), EDGE = matte(0x8a5a38);
const BOOKS = [0x7a2f33, 0x2f4a6b, 0x35584a, 0x8a5a2c, 0x54365e, 0x2c3a4a, 0x9c7a45, 0x6b2a40, 0x3f6470, 0x85463a];
const rnd = seeded(77), pick = (a) => a[Math.floor(rnd() * a.length)];
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const BOOK = (() => { const g = new THREE.BufferGeometry(), P = [], N = [], I = []; const f = (a, b, c, d, n) => { const o = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }; // spine, top and sides only
  f([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], [0, 0, 1]); f([-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5], [0, 1, 0]); f([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], [1, 0, 0]); f([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], [-1, 0, 0]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; })();
const BAND = new THREE.PlaneGeometry(1, 1);
const place = (deg, r, y, root) => { const g = group(0, 0, 0, root); g.position.copy(at(deg, r, y)); g.lookAt(0, y, 0); return g; }; // +z faces the table

function cup(g, x, y, z, h, m) { // a trophy cup h metres tall
  const c = group(x, y, z, g); c.scale.setScalar(h); rbox(0.42, 0.18, 0.42, 0.02, INK, 0, 0.09, 0, c, 0); rbox(0.24, 0.07, 0.01, 0.002, m, 0, 0.09, 0.215, c, 0);
  any(lathe([[0, 0.18], [0.16, 0.18], [0.14, 0.23], [0.045, 0.3], [0.05, 0.42], [0.2, 0.55], [0.27, 0.75], [0.29, 0.98], [0.26, 0.98], [0.2, 0.7], [0, 0.55]], 9), m, 0, 0, 0, c); for (const s of [-1, 1]) { const o = any(new THREE.TorusGeometry(0.13, 0.025, 4, 5, Math.PI * 1.1), m, s * 0.29, 0.77, 0, c); o.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 0.5; }
}
function king(g, x, y, z, h, m) { // a chess king statue
  const c = group(x, y, z, g); c.scale.setScalar(h); any(lathe([[0, 0], [0.22, 0], [0.22, 0.06], [0.15, 0.12], [0.09, 0.28], [0.075, 0.56], [0.15, 0.6], [0.08, 0.64], [0.13, 0.8], [0, 0.86]], 8), m, 0, 0, 0, c); rbox(0.04, 0.16, 0.04, 0.005, m, 0, 0.92, 0, c, 0); rbox(0.12, 0.04, 0.04, 0.005, m, 0, 0.94, 0, c, 0);
}
function books(g, x0, x1, y, z, tall) { // a row of books, now and then a gap with something in it
  for (let x = x0; x < x1 - 0.03;) {
    if (rnd() < 0.05 && x1 - x > 0.22) { const k = rnd(), X = x + 0.1; if (k < 0.35) { ball(0.06, pick([matte(0x3f7a86), BRASS]), X, y + 0.1, z, g, 8); tube(0.03, 0.05, 0.05, DARK, X, y + 0.025, z, g, 6); } else if (k < 0.7) king(g, X, y, z, 0.2, pick([GOLD, matte(0xeadfc6), INK])); else for (let i = 0; i < 3; i++) { const o = any(BOOK, matte(pick(BOOKS)), X, y + i * 0.04, z, g); o.scale.set(0.17 - i * 0.02, 0.038, 0.15); } x += 0.21; continue; }
    const w = 0.028 + rnd() * 0.034, h = tall * (0.68 + rnd() * 0.27), o = any(BOOK, matte(pick(BOOKS)), x + w / 2, y, z + (rnd() - 0.5) * 0.02, g); o.scale.set(w * 0.94, h, 0.18);
    if (rnd() < 0.05) { o.rotation.z = -0.16; x += h * 0.15; } else if (rnd() < 0.6) { const b = any(BAND, matte(0xd9ad5a), o.position.x, y + h * (rnd() < 0.5 ? 0.78 : 0.2), o.position.z + 0.0915, g); b.scale.set(w * 0.86, 0.011, 1); }
    x += w;
  }
}
function shelf(root, deg, w = 1.0, h = 3.0, r = 6.68) {
  const g = place(deg, r, 0, root), d = 0.3; rbox(w, h, 0.03, 0.005, DARK, 0, h / 2, -d / 2, g, 0); for (const s of [-1, 1]) rbox(0.05, h, d, 0.01, OAK, s * (w / 2 - 0.02), h / 2, 0, g, 0);
  rbox(w + 0.1, 0.1, d + 0.08, 0.02, OAK, 0, h + 0.03, 0.01, g, 0); rbox(w + 0.03, 0.05, d + 0.04, 0.01, BRASS, 0, h - 0.05, 0.01, g, 0);
  rbox(w, 0.62, d + 0.06, 0.02, OAK, 0, 0.31, 0.02, g, 0); for (const s of [-1, 1]) { rbox(w / 2 - 0.09, 0.44, 0.02, 0.008, DARK, s * w / 4, 0.32, 0.182, g, 0); rbox(0.025, 0.025, 0.03, 0.005, BRASS, s * 0.05, 0.36, 0.2, g, 0); }
  const n = Math.round((h - 0.72) / 0.36), gap = (h - 0.7) / n; for (let i = 0; i < n; i++) { const y = 0.64 + i * gap; if (i) rbox(w - 0.06, 0.03, d - 0.02, 0.005, OAK, 0, y, 0, g, 0); books(g, -w / 2 + 0.05, w / 2 - 0.05, y + 0.015, 0.02, gap - 0.04); }
}
const rod = (a, b, r, m, p) => { const d = b.clone().sub(a), o = tube(r, r, d.length(), m, 0, 0, 0, p, 6); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }; // a limb without the round ends
function lantern(root, p) {
  const g = group(0, 0, 0, root); g.position.copy(p); g.lookAt(0, p.y, 0); const c = matte(0x3b2a20);
  tube(0.075, 0.085, 0.24, glow(0xffd894), 0, 0, 0, g, 6); tube(0.13, 0.1, 0.03, BRASS, 0, -0.14, 0, g, 6); tube(0.13, 0.13, 0.02, BRASS, 0, 0.135, 0, g, 6); tube(0.03, 0.14, 0.1, BRASS, 0, 0.19, 0, g, 6); ball(0.022, BRASS, 0, 0.255, 0, g, 6); ball(0.026, BRASS, 0, -0.17, 0, g, 6);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; rbox(0.013, 0.27, 0.013, 0.002, c, Math.sin(a) * 0.108, 0, Math.cos(a) * 0.108, g, 0); }
  rod(V(0, 0.27, 0), V(0, 0.36, -0.03), 0.012, BRASS, g); rod(V(0, 0.36, -0.03), V(0, 0.36, -0.28), 0.014, BRASS, g); rod(V(0, 0.08, -0.27), V(0, 0.33, -0.12), 0.01, BRASS, g); any(new THREE.TorusGeometry(0.19, 0.022, 4, 12), BRASS, 0, 0.22, -0.43, g).rotation.x = Math.PI / 2;
}
function fireplace(root, deg) {
  const g = place(deg, 6.62, 0, root), k = matte(0x1a1216); // chimney breast with a stone surround
  for (const s of [-1, 1]) { rbox(0.52, 1.24, 0.62, 0.02, matte(0x6f5a68), s * 0.84, 0.62, 0, g, 0); rbox(0.24, 1.18, 0.1, 0.02, STONE, s * 0.68, 0.59, 0.34, g, 0); rbox(0.3, 0.14, 0.14, 0.02, STONE, s * 0.68, 0.07, 0.35, g, 0); rbox(0.3, 0.1, 0.14, 0.02, STONE, s * 0.68, 1.14, 0.35, g, 0); }
  rbox(2.2, 4.75, 0.62, 0.02, matte(0x6f5a68), 0, 3.6, 0, g, 0); rbox(2.32, 0.14, 0.74, 0.03, BRASS, 0, 4.7, 0, g, 0); rbox(1.62, 0.26, 0.12, 0.02, STONE, 0, 1.1, 0.336, g, 0); rbox(0.24, 0.3, 0.06, 0.02, BRASS, 0, 1.09, 0.4, g, 0); rbox(2.1, 0.09, 0.42, 0.02, OAK, 0, 1.28, 0.36, g, 1); rbox(1.95, 0.05, 0.34, 0.01, DARK, 0, 1.21, 0.36, g, 0);
  rbox(1.2, 1.24, 0.04, 0.01, k, 0, 0.62, -0.2, g, 0); rbox(2.3, 0.06, 0.95, 0.02, STONE, 0, 0.03, 0.5, g, 0); rbox(1.12, 0.05, 0.5, 0.01, k, 0, 0.075, 0.0, g, 0);
  for (const [x, y, z, r, a] of [[0, 0.17, 0.06, 0.065, 0.1], [0.05, 0.17, -0.1, 0.07, -0.12], [-0.03, 0.29, -0.02, 0.06, 0.25]]) { const o = tube(r, r, 0.72, matte(0x4a2c1c), x, y, z, g, 9); o.rotation.set(0, a, Math.PI / 2); for (const s of [-1, 1]) { const e = tube(r * 0.8, r * 0.8, 0.01, matte(0xb5824f), s * 0.362, 0, 0, o, 9); e.position.set(0, s * 0.362, 0); } }
  for (let i = 0; i < 11; i++) ball(0.02 + rnd() * 0.02, glow(pick([0xff7a1e, 0xff4a12, 0xffa437])), (rnd() - 0.5) * 0.6, 0.11, (rnd() - 0.5) * 0.24, g, 5);
  for (const s of [-1, 1]) { limb(V(s * 0.42, 0.06, 0.2), V(s * 0.42, 0.42, 0.2), 0.014, BRASS, g, 0.014, 6); ball(0.03, BRASS, s * 0.42, 0.45, 0.2, g, 8); } rbox(0.84, 0.03, 0.02, 0.005, BRASS, 0, 0.2, 0.2, g, 0);
  for (const x of [-0.25, 0.25]) { // the rest of the mantel is for the trophies you win (trophies.js)
    tube(0.022, 0.022, 0.15, matte(0xf3ead2), x, 1.42, 0.4, g, 8); tube(0.045, 0.05, 0.03, BRASS, x, 1.335, 0.4, g, 8); ball(0.012, glow(0xffd27a), x, 1.51, 0.4, g, 5).scale.y = 1.9; }
  rbox(0.36, 0.3, 0.16, 0.05, OAK, 0, 1.475, 0.36, g, 1); // mantel clock (its face is added with the others)
  const p = group(0, 2.55, 0.33, g); frame(p, 1.0, 1.25); return g;
}
function frame(g, w, h) { for (const s of [-1, 1]) { rbox(0.07, h + 0.12, 0.05, 0.015, GOLD, s * (w / 2 + 0.02), 0, 0, g, 0); rbox(w + 0.12, 0.07, 0.044, 0.015, GOLD, 0, s * (h / 2 + 0.02), 0, g, 0); } } // a little thinner than the sides: two faces in one plane flicker when the camera moves
function tallClock(root, deg) { // a grandfather clock; the pendulum swings behind the glass
  const g = place(deg, 6.62, 0, root); rbox(0.62, 0.45, 0.4, 0.02, OAK, 0, 0.225, 0, g, 0); rbox(0.68, 0.05, 0.44, 0.01, DARK, 0, 0.47, 0, g, 0); for (const s of [-1, 1]) rbox(0.09, 1.2, 0.32, 0.01, OAK, s * 0.2, 1.08, 0, g, 0); rbox(0.36, 1.2, 0.03, 0.01, INK, 0, 1.08, -0.12, g, 0); rbox(0.36, 0.1, 0.32, 0.01, OAK, 0, 1.66, 0, g, 0);
  rbox(0.64, 0.68, 0.42, 0.02, OAK, 0, 2.02, 0, g, 0); rbox(0.72, 0.06, 0.48, 0.01, DARK, 0, 2.38, 0, g, 0); any(new THREE.CylinderGeometry(0.3, 0.3, 0.36, 18, 1, false, 0, Math.PI), OAK, 0, 2.4, 0, g).rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZXY'); for (const x of [-0.31, 0, 0.31]) ball(0.035, BRASS, x, x ? 2.44 : 2.74, 0.1, g, 8);
  for (const s of [-1, 1]) tube(0.035, 0.035, 0.24, BRASS, s * 0.08, 1.35, -0.04, g, 8); ring(0.26, 0.018, BRASS, 0, 2.02, 0.215, g, Math.PI * 2, 24); return g;
}
function armchair(root, x, z, tx, tz) {
  const g = group(x, 0, z, root); g.lookAt(tx, 0, tz); rbox(0.72, 0.22, 0.7, 0.08, LEATHER, 0, 0.34, 0, g, 1); rbox(0.58, 0.14, 0.56, 0.06, matte(0x8e463e), 0, 0.5, 0.05, g, 1); const b = rbox(0.74, 0.86, 0.18, 0.09, LEATHER, 0, 0.82, -0.32, g, 1); b.rotation.x = -0.14;
  for (const s of [-1, 1]) { rbox(0.16, 0.36, 0.7, 0.07, LEATHER, s * 0.38, 0.52, 0.02, g, 1); const w = rbox(0.12, 0.4, 0.26, 0.05, LEATHER, s * 0.36, 0.98, -0.24, g, 1); w.rotation.y = s * -0.2; for (const q of [-1, 1]) tube(0.03, 0.02, 0.24, DARK, s * 0.29, 0.12, q * 0.28, g, 8); }
  for (let i = 0; i < 6; i++) ball(0.013, BRASS, -0.2 + (i % 3) * 0.2, 0.86 + Math.floor(i / 3) * 0.2, -0.235 - Math.floor(i / 3) * 0.028, g, 5);
}

const A = { rug: [0, 0, 1024, 1024], face: [1024, 0, 512, 512], king: [1536, 0, 512, 512], hearth: [1024, 512, 512, 512], tower: [1536, 512, 512, 512], tock: [0, 1024, 512, 640], plate: [512, 1024, 512, 96], dad: [1024, 1024, 512, 640], dadplate: [512, 1120, 512, 96] }; // where each drawing sits in the sheet
const TOCK = new Image(); TOCK.src = new URL('old-tock.jpg', import.meta.url).href; // a painting of the first Old Tock (the tock.js of PR 138 to 142), made from a render of him
const DAD = new Image(); DAD.src = new URL('dad.jpg', import.meta.url).href; // Colson's dad in a top hat: an original painting, drawn to hang beside Old Old Tock
function sheet() {
  let pen; const t = canvasTexture(2048, 1664, (g) => { pen = g;
    const cut = (k, f) => { const [x, y, w, h] = A[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); }, disc = (r, f, s, lw) => { g.beginPath(); g.arc(0, 0, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(); } };
    const weave = (w, h) => { g.globalAlpha = 0.07; for (let i = 0; i < h; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(0, i, w, 1); } for (let i = 0; i < w; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1, h); } g.globalAlpha = 1; };
    cut('rug', (w, h) => { // round rug: rings, a band of little chess squares, a compass star under the table
      g.save(); g.translate(w / 2, h / 2); disc(512, '#8f7348'); disc(500, '#4b1f2b'); disc(478, null, '#8f7348', 5); disc(420, '#273656', '#8f7348', 6); disc(330, '#5c2632', '#8f7348', 6);
      for (let i = 0; i < 96; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { const a = i / 96 * Math.PI * 2, b = (i + 1) / 96 * Math.PI * 2, r = 434 + j * 15; g.beginPath(); g.arc(0, 0, r, a, b); g.arc(0, 0, r + 15, b, a, true); g.fillStyle = '#8f7348'; g.fill(); }
      for (let i = 0; i < 24; i++) { g.save(); g.rotate(i / 24 * Math.PI * 2); g.translate(0, -375); g.fillStyle = i % 2 ? '#74404a' : '#8f7348'; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(26, 0, 0, 30); g.quadraticCurveTo(-26, 0, 0, -30); g.fill(); g.restore(); }
      for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * Math.PI * 2); const L = i % 2 ? 210 : 300; g.fillStyle = i % 2 ? '#273656' : '#a8824c'; g.beginPath(); g.moveTo(0, -L); g.lineTo(26, -110); g.lineTo(-26, -110); g.fill(); g.restore(); } disc(112, '#273656', '#c9a465', 5); g.restore(); weave(w, h);
    });
    cut('hearth', (w, h) => { g.fillStyle = '#273656'; g.fillRect(0, 0, w, h); for (const [i, c, l] of [[14, '#c9a465', 8], [44, '#8a4a4a', 26], [76, '#c9a465', 5]]) { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(i, i, w - i * 2, h - i * 2); } for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.save(); g.translate(128 + x * 85, 128 + y * 85); g.rotate(Math.PI / 4); g.fillStyle = (x + y) % 2 ? '#8a4a4a' : '#a8824c'; g.fillRect(-20, -20, 40, 40); g.strokeStyle = '#c9a465'; g.lineWidth = 3; g.strokeRect(-26, -26, 52, 52); g.restore(); } weave(w, h); });
    cut('face', (w, h) => { g.translate(w / 2, h / 2); disc(256, '#f6ead0'); disc(236, null, '#3a2a22', 5); g.fillStyle = '#2a2028'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 58px Georgia, serif'; 'XII I II III IIII V VI VII VIII IX X XI'.split(' ').forEach((s, i) => { g.save(); g.rotate(i / 12 * Math.PI * 2); g.fillText(s, 0, -186); g.restore(); }); for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * Math.PI * 2); g.fillRect(-2, -234, i % 5 ? 3 : 8, i % 5 ? 10 : 16); g.restore(); } disc(120, null, '#c9a465', 4); });
    cut('king', (w, h) => { // a portrait of the first robot champion
      const k = g.createRadialGradient(256, 200, 30, 256, 256, 340); k.addColorStop(0, '#6d5a48'); k.addColorStop(1, '#1f1a22'); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#5c2632'; g.beginPath(); g.moveTo(70, 512); g.quadraticCurveTo(110, 340, 256, 340); g.quadraticCurveTo(402, 340, 442, 512); g.fill(); g.fillStyle = '#d9cdb4'; g.beginPath(); g.ellipse(256, 356, 100, 26, 0, 0, 7); g.fill();
      g.fillStyle = '#b98a48'; g.beginPath(); g.roundRect(166, 160, 180, 176, 46); g.fill(); g.fillStyle = '#e0b46c'; g.beginPath(); g.roundRect(180, 170, 80, 70, 30); g.fill(); g.fillStyle = '#2a2028'; g.beginPath(); g.roundRect(184, 204, 144, 62, 28); g.fill(); g.fillStyle = '#ffe6a4'; for (const x of [222, 290]) { g.beginPath(); g.arc(x, 235, 20, 0, 7); g.fill(); } g.strokeStyle = '#7d5a2c'; g.lineWidth = 6; g.beginPath(); g.moveTo(220, 300); g.lineTo(292, 300); g.stroke();
      g.fillStyle = '#e8b44c'; g.beginPath(); g.moveTo(176, 162); g.lineTo(166, 90); g.lineTo(212, 126); g.lineTo(256, 74); g.lineTo(300, 126); g.lineTo(346, 90); g.lineTo(336, 162); g.fill();
    });
    cut('tower', (w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#5c7fa6'); k.addColorStop(0.6, '#e3b98a'); k.addColorStop(1, '#58705a'); g.fillStyle = k; g.fillRect(0, 0, w, h); for (const [y, c] of [[330, '#7d8a86'], [380, '#5c7462'], [440, '#435a46']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 60 + y) * 26); g.lineTo(w, h); g.fill(); }
      g.fillStyle = '#4a3a3c'; g.fillRect(226, 170, 70, 270); g.beginPath(); g.moveTo(212, 172); g.lineTo(261, 70); g.lineTo(310, 172); g.fill(); g.fillStyle = '#f6ead0'; g.beginPath(); g.arc(261, 216, 25, 0, 7); g.fill(); g.strokeStyle = '#2a2028'; g.lineWidth = 4; g.beginPath(); g.moveTo(261, 200); g.lineTo(261, 216); g.lineTo(273, 222); g.stroke(); });
    cut('tock', (w, h) => { g.fillStyle = '#4a3220'; g.fillRect(0, 0, w, h); });
    cut('dad', (w, h) => { g.fillStyle = '#4a3220'; g.fillRect(0, 0, w, h); });
    for (const [k, name] of [['plate', 'Old Old Tock'], ['dadplate', 'Dad']]) cut(k, (w, h) => { g.fillStyle = '#d8ac58'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1a10'; g.font = '700 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, h / 2 + 2); });
  });
  for (const [img, k] of [[TOCK, 'tock'], [DAD, 'dad']]) img.decode().then(() => { pen.drawImage(img, ...A[k]); t.needsUpdate = true; }).catch(() => {}); return t;
}

export function furnish(root, hall) {
  const flats = [], clocks = [], tick = []; // clocks: { o: face centre, r, sec }, tick: pendulums { o, len }
  const flat = (k, g, parent, x, y, z) => { const o = group(x, y, z, parent), [ax, ay, aw, ah] = A[k], u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (ax + 2 + u.getX(i) * (aw - 4)) / 2048, 1 - (ay + 2 + (1 - u.getY(i)) * (ah - 4)) / 1664); flats.push({ g, o }); return o; };
  const clock = (parent, x, y, z, r, sec = true, rim = BRASS) => { if (rim) { ring(r * 1.04, r * 0.1, rim, x, y, z, parent, Math.PI * 2, r > 0.28 ? 22 : 16); tube(r, r, 0.03, DARK, x, y, z - 0.02, parent, 16).rotation.x = Math.PI / 2; } clocks.push({ o: flat('face', new THREE.CircleGeometry(r, 28), parent, x, y, z + 0.006), r, sec }); };
  for (const p of LANTERNS) lantern(root, p);
  // ahead: calm shelves beside the windows, no moving second hands in front of you
  for (const d of [0, 40, -40, -120]) for (const s of [-1, 1]) if (d && d + s * 12.6 !== 52.6 && d + s * 12.6 !== -27.4 && d + s * 12.6 !== -132.6) shelf(root, d + s * 12.6);
  const green = plants(root), extra = curios({ root, clocks }); // the other three places have a workbench, a drawer cabinet and a sofa; also most of the clocks
  // behind Old Tock, one each side of the window: Dad over a low bookcase on your left, Old Old Tock over a sideboard on your right
  const portrait = (deg, pic, plate) => { const old = place(deg, 6.86, 2.32, root); frame(old, 0.84, 1.05); flat(pic, new THREE.PlaneGeometry(0.84, 1.05), old, 0, 0, 0.012); rbox(0.5, 0.1, 0.03, 0.01, GOLD, 0, -0.62, 0.03, old, 0); flat(plate, new THREE.PlaneGeometry(0.47, 0.08), old, 0, -0.62, 0.047); limb(V(0, 0.55, 0.02), V(0, 0.61, 0.16), 0.01, GOLD, old, 0.01, 6); tube(0.03, 0.03, 0.4, GOLD, 0, 0.615, 0.17, old, 8).rotation.z = Math.PI / 2; rbox(0.36, 0.012, 0.03, 0.004, glow(0xffe0a0), 0, 0.587, 0.165, old, 0); }; // with a picture lamp
  portrait(12.6, 'tock', 'plate'); portrait(-12.6, 'dad', 'dadplate'); shelf(root, -12.6, 1.0, 1.08);
  const sb = place(12.6, 6.66, 0, root); rbox(1.0, 0.78, 0.34, 0.02, OAK, 0, 0.45, 0, sb, 0); rbox(1.08, 0.05, 0.42, 0.015, DARK, 0, 0.865, 0, sb, 0); for (const s of [-1, 1]) { rbox(0.42, 0.6, 0.02, 0.008, DARK, s * 0.235, 0.46, 0.172, sb, 0); rbox(0.025, 0.025, 0.03, 0.005, BRASS, s * 0.05, 0.5, 0.19, sb, 0); rbox(0.08, 0.08, 0.3, 0.01, DARK, s * 0.44, 0.04, 0, sb, 0); tube(0.024, 0.024, 0.2, matte(0xf3ead2), s * 0.38, 1.03, 0, sb, 8); tube(0.05, 0.06, 0.04, BRASS, s * 0.38, 0.91, 0, sb, 8); ball(0.013, glow(0xffd27a), s * 0.38, 1.15, 0, sb, 5).scale.y = 1.9; } king(sb, 0, 0.89, 0, 0.3, GOLD);
  // left: the fireplace, and armchairs (the globe is in curios.js)
  const f = fireplace(root, -80); flat('king', new THREE.PlaneGeometry(1.0, 1.25), f, 0, 2.55, 0.335); clock(f, 0, 1.485, 0.45, 0.115, false);
  const h = at(-80, 5.05, 0.012), hr = flat('hearth', new THREE.PlaneGeometry(2.3, 1.5), root, h.x, h.y, h.z); hr.rotation.set(-Math.PI / 2, 0, 80 * Math.PI / 180);
  const c1 = at(-60, 4.9), c2 = at(-100, 4.9), fo = at(-80, 6.3); armchair(root, c1.x, c1.z, fo.x * 0.93, fo.z); armchair(root, c2.x, c2.z, fo.x * 0.93, fo.z);
  // right: grandfather clock, trophy cabinet
  for (const d of [67.4, -146]) { const t = tallClock(root, d); clock(t, 0, 2.02, 0.218, 0.25, true, null); tick.push({ o: group(0, 1.6, 0.06, t), len: 0.72 }); }
  const cab = place(92.6, 6.66, 0, root); rbox(1.0, 0.7, 0.36, 0.02, OAK, 0, 0.35, 0, cab, 0); rbox(1.0, 2.5, 0.03, 0.01, matte(0x3a2430), 0, 1.3, -0.17, cab, 0); for (const s of [-1, 1]) for (const z of [-0.15, 0.15]) rbox(0.04, 1.85, 0.04, 0.005, BRASS, s * 0.48, 1.6, z, cab, 0); rbox(1.08, 0.12, 0.42, 0.02, OAK, 0, 2.55, 0, cab, 0);
  [0.72, 1.3, 1.88].forEach((y, i) => { if (i) rbox(0.98, 0.025, 0.34, 0.005, OAK, 0, y - 0.013, 0, cab, 0); if (i === 1) { king(cab, 0, y, 0.02, 0.5, GOLD); cup(cab, -0.32, y, 0, 0.3, SILVER); cup(cab, 0.32, y, 0, 0.3, SILVER); } else { cup(cab, 0, y, 0, i ? 0.46 : 0.44, GOLD); for (const s of [-1, 1]) { cup(cab, s * 0.3, y, 0.02, 0.28, i ? GOLD : metal(0xb87545)); } } rbox(0.9, 0.012, 0.02, 0.003, glow(0xffdf9e), 0, y + 0.555, 0.12, cab, 0); });
  // Old Tock's swivel stool, bolted to the floor under him: only seen when the camera goes round the hall (flyby.js)
  tube(0.17, 0.19, 0.06, LEATHER, 0, 0.555, -0.86, root, 20); tube(0.19, 0.17, 0.025, BRASS, 0, 0.513, -0.86, root, 20); tube(0.035, 0.035, 0.46, BRASS, 0, 0.27, -0.86, root, 10); tube(0.06, 0.2, 0.05, BRASS, 0, 0.033, -0.86, root, 20);
  // behind you: a library wall with a ladder and a door (the wall of clocks is in curios.js)
  for (const d of [111.2, 120, 128.8]) shelf(root, d, 1.02, 3.6); const lp = place(124, 5.98, 0, root); for (const s of [-1, 1]) rod(V(s * 0.22, 0.05, 0.12), V(s * 0.22, 3.2, -0.34), 0.022, OAK, lp); for (let i = 0; i < 9; i++) rod(V(-0.22, 0.35 + i * 0.33, 0.076 - i * 0.048), V(0.22, 0.35 + i * 0.33, 0.076 - i * 0.048), 0.015, OAK, lp);
  const dr = place(160, 6.84, 0, root); for (const s of [-1, 1]) { rbox(0.72, 2.5, 0.08, 0.02, OAK, s * 0.365, 1.25, 0, dr, 0); for (const y of [0.55, 1.35, 2.05]) { const h = y === 1.35 ? 0.62 : 0.5; rbox(0.48, h, 0.03, 0.02, DARK, s * 0.365, y, 0.04, dr, 0); rbox(0.36, h - 0.12, 0.03, 0.02, OAK, s * 0.365, y, 0.05, dr, 0); for (const q of [-1, 1]) { rbox(0.5, 0.03, 0.03, 0.008, EDGE, s * 0.365, y + q * h / 2, 0.055, dr, 0); rbox(0.03, h - 0.03, 0.03, 0.008, EDGE, s * 0.365 + q * 0.235, y, 0.055, dr, 0); } } rbox(0.13, 2.7, 0.16, 0.02, DARK, s * 0.8, 1.35, 0.02, dr, 0); ring(0.045, 0.01, BRASS, s * 0.08, 1.15, 0.07, dr, Math.PI * 2, 12); } rbox(1.9, 0.18, 0.24, 0.02, DARK, 0, 2.72, 0.03, dr, 0);
  // pictures and rugs
  const p = place(-93.2, 6.8, 1.95, root); frame(p, 0.62, 0.62); flat('tower', new THREE.PlaneGeometry(0.62, 0.62), p, 0, 0, 0.01);
  flat('rug', new THREE.CircleGeometry(2.1, 56), root, 0, 0.008, 0).rotation.x = -Math.PI / 2;

  // bake: paint lamplight onto everything, then 3 meshes (wood and stone, metal, glow)
  const baked = bake(root, { matte: woody(new THREE.MeshLambertMaterial({ vertexColors: true })), metal: MATS.metal, glow: MATS.glow }); baked.children.forEach(m => { if (m.material !== MATS.glow) light(m.geometry); }); hall.add(baked);
  const fg = merge(flats.map(({ g, o }) => ({ g, matrix: o.matrixWorld }))); light(fg); const c = fg.attributes.color, y = fg.attributes.position; for (let i = 0; i < c.count; i++) { if (fg.attributes.uv.getY(i) < 640 / 1664) { c.setXYZ(i, 1.75, 1.55, 1.3); continue; } const k = y.getY(i) < 0.01 ? 0.72 : 1.25; c.setXYZ(i, Math.min(1, c.getX(i) * k), Math.min(1, c.getY(i) * k), Math.min(1, c.getZ(i) * k)); } // pictures and clocks a little brighter, the rug under the board darker, so the board stands out; Old Old Tock has his own lamp
  hall.add(new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: sheet(), vertexColors: true })));

  extra.bake(hall); hall.add(green.mesh);
  const wing = (s) => { const w = new THREE.SphereGeometry(0.022, 7, 5); w.scale(0.4, 0.75, 1.3); w.translate(s * 0.028, 0, -0.008); return w; }, bird = new THREE.Mesh(merge([{ g: new THREE.SphereGeometry(0.03, 10, 7), color: 0x4f86a8 }, { g: new THREE.SphereGeometry(0.021, 9, 6).translate(0, 0.03, 0.014), color: 0x5f98ba }, { g: new THREE.ConeGeometry(0.009, 0.03, 5).rotateX(Math.PI / 2).translate(0, 0.03, 0.045), color: 0xe8b44c }, ...[-1, 1].map(s => ({ g: wing(s), color: 0x3a6a8a })), ...[-1, 1].map(s => ({ g: new THREE.SphereGeometry(0.004, 5, 4).translate(s * 0.011, 0.037, 0.031), color: 0x15151c })), { g: new THREE.BoxGeometry(0.012, 0.01, 0.2).translate(0, -0.03, -0.09), color: 0x7d5233 }]), MATS.matte); bird.applyMatrix4(extra.cuckoo.matrixWorld); hall.add(bird); const perch = bird.position.clone(), out = new THREE.Vector3(0, 0, 1).applyQuaternion(bird.quaternion);
  // moving parts: hour, minute and second hands (turned once a second) and pendulums
  const hand = new THREE.BoxGeometry(1, 1, 1); hand.translate(0, 0.38, 0); const hands = new THREE.InstancedMesh(hand, new THREE.MeshLambertMaterial({ color: 0xffffff }), clocks.length * 3), M = new THREE.Matrix4(), Z = new THREE.Matrix4(); hands.frustumCulled = false; clocks.forEach((c, i) => { for (let j = 0; j < 3; j++) hands.setColorAt(i * 3 + j, new THREE.Color(c.hand ?? 0x241c22)); }); hall.add(hands);
  const bob = merge([{ g: new THREE.BoxGeometry(0.014, 0.72, 0.008).translate(0, -0.36, 0) }, { g: new THREE.CylinderGeometry(0.085, 0.085, 0.02, 20).rotateX(Math.PI / 2).translate(0, -0.76, 0) }]), bobs = new THREE.InstancedMesh(bob, new THREE.MeshStandardMaterial({ color: 0xe8b44c, metalness: 0.85, roughness: 0.3 }), tick.length); bobs.frustumCulled = false; hall.add(bobs);
  let last = -1;
  return {
    plants: green, cuckoo: perch, clocks: clocks.filter(c => c.r > 0.18).map(c => new THREE.Vector3().setFromMatrixPosition(c.o.matrixWorld)), // where the chimes come from (celebrate.js)
    pop(k) { bird.position.copy(perch).addScaledVector(out, k * 0.15); bird.rotation.z = Math.sin(k * 9) * 0.05; }, // the cuckoo: 0 = at his door, 1 = right out
    clock: new THREE.Vector3().setFromMatrixPosition(clocks.find(c => c.sec).o.matrixWorld), // where the ticking comes from
    update() {
      const now = Date.now() / 1000, d = new Date(), s = d.getSeconds(), sw = Math.sin(now * Math.PI) * 0.085; // one swing a second, in step with the ticks
      tick.forEach((p, i) => bobs.setMatrixAt(i, M.multiplyMatrices(p.o.matrixWorld, Z.makeRotationZ(sw)))); bobs.instanceMatrix.needsUpdate = true; if (s === last) return; last = s;
      const m = d.getMinutes() + s / 60, h = d.getHours() % 12 + m / 60;
      clocks.forEach(({ o, r, sec }, i) => [[h / 12, 0.56, 0.075, 0.004], [m / 60, 0.8, 0.05, 0.008], [s / 60, sec ? 0.88 : 0, sec ? 0.02 : 0, 0.012]].forEach(([k, len, w, z], j) => hands.setMatrixAt(i * 3 + j, M.multiplyMatrices(o.matrixWorld, Z.makeRotationZ(-k * Math.PI * 2)).multiply(Z.makeTranslation(0, 0, z)).multiply(Z.makeScale(w * r || 1e-6, len * r || 1e-6, 0.003))))); hands.instanceMatrix.needsUpdate = true;
    },
  };
}
