// Chess With Old Tock: how the cards of Colors look, and all of them that are in the room (one draw call). Every color has its own
// symbol too (gear, oil drop, moon, star), so nobody has to tell the colors apart. The corner says it all when only a strip shows.
//   paintCard(g, card, w, h)   one card on a canvas, for a hand on a screen (colorhand.js)      card: see colorsmind.js, null = the back
//   const cards = createColorCards(60); scene.add(cards.mesh)   const o = cards.add(card, p, q, size)   o.to = { p, q }   cards.remove(o)   cards.update(dt)
import * as THREE from 'three';
import { canvasTexture } from './kit.js';
import { ORDER } from './colorsmind.js';

export const CARD = { w: 0.139, h: 0.197 }, HUE = ['#c4472b', '#12877f', '#6f42ad', '#eeb02c', '#1b2238']; // metres, on the table: big, to be read from your seat
const DARK = ['#7e2614', '#07524d', '#42236f', '#9a6605', '#0b1020'], INKS = ['#c4472b', '#12877f', '#6f42ad', '#a86f04'], CREAM = '#fff7e4', W = 240, H = 340, LF = (px) => `${px}px "Lilita One", system-ui, sans-serif`;
function gearPath(g, r, hole) { for (let i = 0; i < 32; i++) { const a = (i - 0.5) / 32 * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.74; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.moveTo(r * hole, 0); g.arc(0, 0, r * hole, 0, Math.PI * 2, true); }
function mark(g, c, x, y, r, f) {
  g.save(); g.translate(x, y); g.fillStyle = f; g.beginPath(); if (c === 0) gearPath(g, r, 0.36);
  else if (c === 1) { g.moveTo(0, -r * 1.12); g.bezierCurveTo(r * 0.35, -r * 0.45, r * 0.8, -r * 0.1, r * 0.8, r * 0.3); g.arc(0, r * 0.3, r * 0.8, 0, Math.PI); g.bezierCurveTo(-r * 0.8, -r * 0.1, -r * 0.35, -r * 0.45, 0, -r * 1.12); }
  else if (c === 2) { g.arc(0, 0, r, 0.75, Math.PI * 2 - 0.75); g.bezierCurveTo(-r * 0.15, -r * 0.55, -r * 0.15, r * 0.55, Math.cos(0.75) * r, Math.sin(0.75) * r); }
  else for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = r * 1.1 * (i % 2 ? 0.46 : 1); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); g.restore();
}
function jam(g, x, y, r, f, cut) { // a gear with a spanner stuck in it
  g.save(); g.translate(x, y); g.fillStyle = f; g.beginPath(); gearPath(g, r, 0.3); g.fill(); g.rotate(-0.75); const bar = (w, l, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(-l, -w, l * 2, w * 2, w); g.fill(); g.beginPath(); g.arc(l * 0.93, 0, w * 2, 0, 7); g.fill(); }; bar(r * 0.27, r * 1.2, cut); bar(r * 0.14, r * 1.12, f); g.fillStyle = cut; g.fillRect(r * 1.08, -r * 0.1, r * 0.4, r * 0.2); g.restore();
}
function two(g, x, y, r, f, cut) { // two cards, one over the other
  g.save(); g.translate(x, y); for (const [a, b, turn] of [[-0.24, -0.1, -0.2], [0.26, 0.12, 0.12]]) { g.save(); g.translate(a * r, b * r); g.rotate(turn); g.beginPath(); g.roundRect(-r * 0.52, -r * 0.76, r * 1.04, r * 1.52, r * 0.16); g.fillStyle = f; g.fill(); g.strokeStyle = cut; g.lineWidth = r * 0.14; g.stroke(); g.restore(); } g.fillStyle = cut; g.font = LF(r * 1.05); g.fillText('2', r * 0.27, r * 0.18); g.restore();
}
const four = (g, x, y, d, r, purple) => [0, 1, 2, 3].forEach(k => mark(g, k, x + (k % 2 ? d : -d), y + (k > 1 ? d : -d), r, k === 2 ? purple : HUE[k]));
export function paintCard(g, card, w, h) {
  g.save(); g.scale(w / W, h / H); g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const box = (i, r, f, s, lw) => { g.beginPath(); g.roundRect(i, i, W - i * 2, H - i * 2, r); if (f) { g.fillStyle = f; g.fill(); } g.strokeStyle = s; g.lineWidth = lw; g.stroke(); };
  if (!card) { box(3, 26, '#24406e', '#142745', 5); box(18, 15, null, '#e0ab4c', 7); g.translate(120, 170); g.fillStyle = '#e0ab4c'; g.beginPath(); gearPath(g, 66, 0.36); g.fill(); g.restore(); return; }
  const { c, v } = card, hue = HUE[c], dark = DARK[c], ink = INKS[c], num = typeof v === 'number', y = num ? 212 : 196; box(3, 26, hue, CREAM, 6);
  g.beginPath(); g.arc(120, y, 76, 0, 7); g.fillStyle = CREAM; g.fill(); g.strokeStyle = dark; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI, s = Math.sin(a), k = Math.cos(a); g.beginPath(); g.moveTo(120 + k * 63, y + s * 63); g.lineTo(120 + k * 71, y + s * 71); g.stroke(); } // a clock's face
  if (num) { g.font = LF(96); g.fillStyle = ink; g.fillText(v, 120, y + 5); } else if (v === 'jam') jam(g, 120, y, 43, ink, CREAM); else if (v === 'take') two(g, 120, y, 50, ink, CREAM); else if (c < 4) mark(g, c, 120, y, 44, ink); else four(g, 120, y, 26, 21, HUE[2]);
  if (!num) { g.font = LF(35); g.fillStyle = CREAM; g.fillText({ jam: 'Jam', take: 'Take Two', any: c < 4 ? ['Copper', 'Teal', 'Purple', 'Gold'][c] : 'Any Color' }[v], 120, 304); }
  if (num) { g.font = LF(86); g.fillStyle = CREAM; g.strokeStyle = dark; g.lineWidth = 7; g.strokeText(v, 50, 56); g.fillText(v, 50, 56); } else if (v === 'jam') jam(g, 51, 52, 29, CREAM, hue); else if (v === 'take') two(g, 51, 54, 34, CREAM, hue); else if (c > 3) four(g, 50, 50, 19, 15, '#a77be6');
  if (c < 4) mark(g, c, 50, v === 'any' ? 54 : 118, v === 'any' ? 32 : 21, CREAM); g.restore();
}

const PX = 192, PY = 272, COLS = 13; // a row for each color, then Any Color and the back
function picture(g) { const put = (card, col, row) => { g.save(); g.translate(col * PX, row * PY); g.beginPath(); g.rect(0, 0, PX, PY); g.clip(); paintCard(g, card, PX, PY); g.restore(); }; for (let c = 0; c < 4; c++) ORDER.forEach((v, k) => put({ c, v }, k, c)); put({ c: 4, v: 'any' }, 0, 4); put(null, 1, 4); }

export function createColorCards(most) {
  const n = most * 8, buf = (k) => new THREE.BufferAttribute(new Float32Array(n * k), k), pos = buf(3), uv = buf(2), col = buf(3), geo = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < most * 2; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  geo.setAttribute('position', pos); geo.setAttribute('uv', uv); geo.setAttribute('color', col); geo.setIndex(idx); const map = canvasTexture(PX * COLS, PY * 5, picture), mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, vertexColors: true, toneMapped: false })); mesh.frustumCulled = false;
  document.fonts?.load('70px "Lilita One"').then(() => { picture(map.image.getContext('2d')); map.needsUpdate = true; }).catch(() => {}); // the picture may have been drawn before the font came
  const list = [], v = new THREE.Vector3(), CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  return {
    mesh, list, clear() { list.length = 0; }, remove(o) { const i = list.indexOf(o); if (i >= 0) list.splice(i, 1); },
    add(card, p, q, size = 1) { const o = { card, p: p.clone(), q: q.clone(), size, to: { p: p.clone(), q: q.clone(), size }, shade: 1, dim: 1, wait: 0 }; if (list.length < most) list.push(o); return o; }, // dim: 1 bright, lower darker
    update(dt) {
      const k = 1 - Math.exp(-dt * 9); let i = 0;
      for (const o of list) {
        if ((o.wait -= dt) <= 0) { const far = Math.hypot(o.to.p.x - o.p.x, o.to.p.z - o.p.z); o.p.lerp(o.to.p, k); o.p.y += Math.min(0.05, far * 0.12) * k * 4; o.q.slerp(o.to.q, k); o.size += (o.to.size - o.size) * k; } o.shade += (o.dim - o.shade) * k;
        const w = CARD.w * o.size, h = CARD.h * o.size, cc = o.card ? (o.card.c > 3 ? 0 : ORDER.indexOf(o.card.v)) : 1, cr = o.card ? o.card.c : 4;
        for (const s of [0, 1]) for (let j = 0; j < 4; j++) { const [x, y] = CORNERS[s ? [1, 0, 3, 2][j] : j], a = i * 8 + s * 4 + j; v.set(x * w, y * h, s ? -0.0003 : 0.0003).applyQuaternion(o.q); pos.setXYZ(a, v.x + o.p.x, v.y + o.p.y, v.z + o.p.z); uv.setXY(a, ((s ? 1 : cc) + [0.004, 0.996, 0.996, 0.004][j]) / COLS, 1 - ((s ? 4 : cr) + [0.996, 0.996, 0.004, 0.004][j]) / 5); col.setXYZ(a, o.shade, o.shade, o.shade); }
        i++;
      }
      geo.setDrawRange(0, i * 12); mesh.visible = i > 0; pos.needsUpdate = uv.needsUpdate = col.needsUpdate = true;
    },
  };
}
