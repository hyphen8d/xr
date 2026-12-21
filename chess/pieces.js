// Chess Quest: the chess set. One baked mesh per kind and colour (shared by every piece of that kind).
// Sizes are in squares: a piece's foot is about 0.7 of a square wide; board.js scales them to the board.
import * as THREE from 'three';
import { matte, any, ball, ring, rbox, group, merge } from './kit.js';

export const HEIGHT = { p: 1.02, r: 1.15, n: 1.25, b: 1.45, q: 1.62, k: 1.95 }; // in squares
const FOOT = [[0, 0], [0.36, 0], [0.37, 0.05], [0.35, 0.1], [0.3, 0.13], [0.31, 0.18], [0.25, 0.23]];
const turn = (pts, n = 26) => new THREE.LatheGeometry(new THREE.SplineCurve([...FOOT, ...pts].map(([x, y]) => new THREE.Vector2(Math.max(0, x), y))).getPoints(n), 20);
const BODY = {
  p: () => turn([[0.15, 0.34], [0.12, 0.55], [0.13, 0.62], [0.21, 0.66], [0.2, 0.7], [0.12, 0.72]], 22),
  r: () => turn([[0.19, 0.36], [0.17, 0.7], [0.19, 0.78], [0.27, 0.84], [0.27, 1.04], [0.2, 1.05], [0.18, 0.97], [0, 0.97]]),
  b: () => turn([[0.17, 0.4], [0.12, 0.75], [0.13, 0.84], [0.22, 0.89], [0.2, 0.93], [0.13, 0.96], [0.19, 1.08], [0.17, 1.22], [0.07, 1.36], [0, 1.38]], 32),
  q: () => turn([[0.19, 0.4], [0.13, 0.9], [0.14, 1.02], [0.25, 1.08], [0.22, 1.13], [0.14, 1.17], [0.19, 1.32], [0.27, 1.5], [0.22, 1.5], [0.14, 1.46], [0, 1.5]], 32),
  k: () => turn([[0.2, 0.4], [0.14, 0.95], [0.15, 1.08], [0.26, 1.14], [0.23, 1.19], [0.15, 1.23], [0.19, 1.4], [0.25, 1.58], [0.2, 1.63], [0, 1.67]], 32),
  n: () => turn([[0.27, 0.28], [0.24, 0.33], [0, 0.34]], 14),
};
function horse() {
  const s = new THREE.Shape(); s.moveTo(-0.22, 0.28); s.bezierCurveTo(-0.3, 0.6, -0.26, 0.95, -0.06, 1.12); s.lineTo(-0.03, 1.3); s.lineTo(0.06, 1.14); s.bezierCurveTo(0.16, 1.1, 0.22, 1.0, 0.29, 0.88);
  s.bezierCurveTo(0.36, 0.8, 0.42, 0.74, 0.4, 0.66); s.bezierCurveTo(0.37, 0.58, 0.28, 0.58, 0.23, 0.64); s.bezierCurveTo(0.16, 0.7, 0.1, 0.7, 0.06, 0.68); s.bezierCurveTo(0.1, 0.55, 0.24, 0.48, 0.22, 0.28); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 7 }); g.translate(0, 0, -0.07); return g;
}
function build(t, white) {
  const g = group(), m = matte(white ? 0xf3e6cc : 0x323c60), acc = matte(white ? 0xc98f3a : 0x93a7dc);
  any(BODY[t](), m, 0, 0, 0, g);
  if (t === 'p') ball(0.17, m, 0, 0.84, 0, g, 16);
  if (t === 'r') for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; rbox(0.13, 0.13, 0.08, 0.02, m, Math.cos(a) * 0.235, 1.09, Math.sin(a) * 0.235, g, 0).rotation.y = -a + Math.PI / 2; }
  if (t === 'b') { ball(0.05, m, 0, 1.41, 0, g, 10); ring(0.17, 0.015, acc, 0, 1.17, 0, g).rotation.set(1, 0.5, 0); }
  if (t === 'q') { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ball(0.045, m, Math.cos(a) * 0.25, 1.54, Math.sin(a) * 0.25, g, 6); } ball(0.08, acc, 0, 1.56, 0, g, 10); }
  if (t === 'k') { rbox(0.07, 0.28, 0.07, 0.02, acc, 0, 1.8, 0, g, 0); rbox(0.2, 0.07, 0.07, 0.02, acc, 0, 1.83, 0, g, 0); }
  if (t === 'n') {
    const h = group(0, 0, 0, g); h.rotation.y = white ? 0.6 : -0.6; any(horse(), m, 0, 0, 0, h);
    for (const s of [-1, 1]) ball(0.03, acc, 0.14, 0.95, s * 0.135, h, 8);
    for (let i = 0; i < 5; i++) rbox(0.05, 0.1, 0.1, 0.02, acc, -0.27 + i * 0.035 + (i > 2 ? 0.03 * (i - 2) : 0), 0.5 + i * 0.13, 0, h, 0).rotation.z = -0.15 * i;
  }
  ring(0.33, 0.012, acc, 0, 0.11, 0, g).rotation.x = Math.PI / 2;
  g.updateMatrixWorld(true); const parts = []; g.traverse(o => { const p = o.userData.part; if (p) parts.push({ g: p.g, color: p.m.color, matrix: o.matrixWorld }); });
  return merge(parts);
}
const cache = {};
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08 });
export function makePiece(type, color) { const k = color + type; const m = new THREE.Mesh(cache[k] ||= build(type, color === 'w'), MAT); m.userData = { type, color }; return m; }
let coinGeo;
const COIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: 0xb87400, emissiveIntensity: 0.6 });
export function makeCoin() {
  if (!coinGeo) {
    const g = group(), c = matte(0xffc93a), d = matte(0xfff0b0), s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.08 : 0.17; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    any(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 24), c, 0, 0, 0, g).rotation.x = Math.PI / 2; any(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), d, 0, 0, -0.05, g);
    g.updateMatrixWorld(true); coinGeo = merge(g.children.map(o => ({ g: o.userData.part.g, color: o.userData.part.m.color, matrix: o.matrixWorld })));
  }
  return new THREE.Mesh(coinGeo, COIN);
}
