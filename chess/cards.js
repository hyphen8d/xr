// Chess With Old Tock: a pack of playing cards, big and easy to read. Every card on the table is drawn in one go from one picture.
// The jacks, queens and kings are chess pieces: knight, queen and king. The backs have a brass gear.
//   const cards = createCards(24); scene.add(cards.mesh)   the most cards on the table at once
//   const c = cards.add({ r, s }, from, up)    c.to = where it goes    c.up = true turns it over    cards.clear()    cards.update(dt)
import * as THREE from 'three';
import { drawIcon } from './icons.js';
import { canvasTexture } from './kit.js';

export const CARD = { w: 0.104, h: 0.147 }; // metres: larger than a real one
const PX = 146, PY = 206, NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], RED = '#c22f2b', INK = '#1a2238', FACE = { 11: 'knight', 12: 'queen', 13: 'king' };
function suit(g, s, x, y, r) { // 0 spades, 1 hearts, 2 clubs, 3 diamonds, drawn, since a headset may not have the letters for them
  g.save(); g.translate(x, y); g.scale(r, r); g.fillStyle = s % 2 ? RED : INK; g.beginPath();
  if (s === 1) { g.moveTo(0, 0.95); g.bezierCurveTo(-1.5, -0.1, -0.85, -1.15, 0, -0.45); g.bezierCurveTo(0.85, -1.15, 1.5, -0.1, 0, 0.95); } else if (s === 3) { g.moveTo(0, -1); g.lineTo(0.72, 0); g.lineTo(0, 1); g.lineTo(-0.72, 0); }
  else { if (s === 0) { g.moveTo(0, -1); g.bezierCurveTo(-1.5, 0.1, -0.85, 1.05, 0, 0.35); g.bezierCurveTo(0.85, 1.05, 1.5, 0.1, 0, -1); } else for (const [a, b] of [[0, -0.5], [-0.47, 0.18], [0.47, 0.18]]) { g.moveTo(a + 0.43, b); g.arc(a, b, 0.43, 0, 7); } g.moveTo(-0.1, 0); g.lineTo(0.1, 0); g.lineTo(0.34, 0.98); g.lineTo(-0.34, 0.98); }
  g.closePath(); g.fill(); g.restore();
}
function picture(g) { // 13 across, a row for each suit, and the back in the fifth row
  g.textAlign = 'center'; g.textBaseline = 'middle'; const blank = (x, y, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x + 2, y + 2, PX - 4, PY - 4, 15); g.fill(); };
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) { const x = (r - 1) * PX, y = s * PY; blank(x, y, '#fbf5e6'); g.strokeStyle = '#c9b88f'; g.lineWidth = 3; g.stroke(); g.fillStyle = s % 2 ? RED : INK; g.font = `${r === 10 ? 66 : 76}px "Lilita One", system-ui, sans-serif`; g.fillText(NAMES[r], x + 42, y + 48); suit(g, s, x + PX - 36, y + 42, 23); if (FACE[r]) drawIcon(g, FACE[r], x + PX / 2, y + 137, 108, s % 2 ? RED : INK, '#fbf5e6'); else suit(g, s, x + PX / 2, y + 137, 47); }
  blank(0, 4 * PY, '#24406e'); g.strokeStyle = '#e0ab4c'; g.lineWidth = 5; g.beginPath(); g.roundRect(13, 4 * PY + 13, PX - 26, PY - 26, 9); g.stroke(); drawIcon(g, 'gear', PX / 2, 4.5 * PY, 88, '#e0ab4c', '#24406e');
}

export function createCards(most) {
  const n = most * 8, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3), uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2), geo = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < most * 2; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', uv); geo.setIndex(idx); const map = canvasTexture(PX * 13, PY * 5, picture), mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.55 })); mesh.frustumCulled = false;
  document.fonts?.load('70px "Lilita One"').then(() => { const g = map.image.getContext('2d'); g.clearRect(0, 0, PX * 13, PY * 5); picture(g); map.needsUpdate = true; }).catch(() => {}); // the picture may have been drawn before the font came
  const list = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), W = CARD.w / 2, H = CARD.h / 2, spin = new THREE.Quaternion(), LONG = new THREE.Vector3(0, 1, 0), CORNERS = [[-W, -H], [W, -H], [W, H], [-W, H]];
  return {
    mesh, list, clear() { list.length = 0; },
    add(card, from, up = true) { const c = { card, p: from.clone(), to: from.clone(), up, turn: 0, lean: (Math.random() - 0.5) * 0.05, age: 0 }; if (list.length < most) list.push(c); return c; }, // it leaves the pack face down
    update(dt) {
      list.forEach((c, i) => {
        c.age += dt; const far = Math.hypot(c.to.x - c.p.x, c.to.z - c.p.z); c.p.lerp(c.to, 1 - Math.exp(-dt * 9)); if (c.up) c.turn = Math.min(1, c.turn + dt * 2.8); const k = c.turn * c.turn * (3 - 2 * c.turn), hop = Math.sin(k * Math.PI) * W * 1.05 + Math.min(0.03, far * 0.15); // up while it turns, so its edge clears the table
        // lying on the table and turning about its long side
        q.setFromEuler(e.set(-Math.PI / 2, c.lean, 0, 'YXZ')).multiply(spin.setFromAxisAngle(LONG, Math.PI * (1 - k)));
        for (const s of [0, 1]) for (let j = 0; j < 4; j++) { const [x, y] = CORNERS[s ? [1, 0, 3, 2][j] : j], o = i * 8 + s * 4 + j; v.set(x, y, s ? -0.0003 : 0.0003).applyQuaternion(q); pos.setXYZ(o, v.x + c.p.x, v.y + c.p.y + hop, v.z + c.p.z); v.set(0, 0, s ? -1 : 1).applyQuaternion(q); nor.setXYZ(o, v.x, v.y, v.z); const col = s ? 0 : c.card.r - 1, row = s ? 4 : c.card.s; uv.setXY(o, (col + [0.008, 0.992, 0.992, 0.008][j]) / 13, 1 - (row + [0.992, 0.992, 0.008, 0.008][j]) / 5); }
      });
      geo.setDrawRange(0, list.length * 12); mesh.visible = list.length > 0; pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
    },
  };
}
