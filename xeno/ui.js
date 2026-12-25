// Xeno: the shared look of everything he can read or press, on a screen and in the headset.
//   COLORS          the same colors index.html has as CSS variables (--teal is the main action, --lilac other buttons, --gold rewards)
//   text(c, s, x, y, size, color, align, wide)   one line that shrinks to fit;   wrap(c, s, x, y, size, color, wide, max)   up to max centred lines
//   live(c, l, x, y, w)                          what he is doing right now, { label, text, n, of }: a gold block 124 high, n of the pips lit
//   pips(c, n, of, right, y)                     a row of small dots, n of them lit, ending at right
//   lights(c, l, right, y, size)                 the light in its body: { n, of, color }, one small fruit for each game it lasts, ending at right
//   grow(c, g, x, y, w)                          the days of this size, 34 high, and the shape of the next one (growHTML in menu.js)
//   button(c, b, near)                           a button { x, y, w, h, label, icon (a name in icons.js), look: 'teal' | 'lilac' | 'off' }
//   createBoard({ scene, snd, buzz, spot, w, h, drop })   a standing panel for the headset, pressed with any fingertip:
//     board.draw(paint)   paint(c, W, H, near) draws on the canvas and returns its buttons, each with press();  near = the one a finger is close to
//     board.setEye(y, to)  board.show(on)  board.at(id, out)  board.update(dt, hands)
import * as THREE from 'three';
import { glyph } from './icons.js';
export const COLORS = { teal: '#4dffd2', lilac: '#cfc8ff', gold: '#ffcf87', ink: '#0c0a24', white: '#eafffa', dim: '#a79fe0', off: '#5b5490', gem: '#7fe8ff' };
const font = (size) => `${size}px "Lilita One", system-ui, sans-serif`;
export function text(c, s, x, y, size, color, align = 'left', wide = 760) { c.font = font(size); while (c.measureText(s).width > wide && size > 12) c.font = font(size -= 2); c.textAlign = align; c.fillStyle = color; c.fillText(s, x, y); }
export function wrap(c, s, x, y, size, color, wide = 760, max = 2) {
  let lines; do { c.font = font(size); lines = ['']; for (const w of s.split(' ')) { const l = lines[lines.length - 1], t = l ? l + ' ' + w : w; if (l && c.measureText(t).width > wide) lines.push(w); else lines[lines.length - 1] = t; } size -= 2; } while (lines.length > max && size > 12);
  c.textAlign = 'center'; c.fillStyle = color; lines.forEach((l, i) => c.fillText(l, x, y + i * (size + 2) * 1.2));
}
export function pips(c, n, of, right, y) { if (of > 1) for (let i = 0; i < of; i++) { c.beginPath(); c.arc(right - (of - 1 - i) * 38, y, 11, 0, 7); c.lineWidth = 5; c.strokeStyle = c.fillStyle = COLORS.gold; i < n ? c.fill() : c.stroke(); } }
export function lights(c, l, right, y, size) { for (let i = 0; i < l.of; i++) { c.save(); if (i >= l.n) c.globalAlpha = 0.42; glyph(c, 'light', right - size / 2 - (l.of - 1 - i) * size * 1.02, y, size, i < l.n ? l.color : COLORS.lilac); c.restore(); } }
export function grow(c, g, x, y, w) {
  if (!g) return text(c, 'Full Grown', x, y + 32, 44, COLORS.white); const gap = 8, end = g.next ? 96 : 0, k = (w - end + gap) / g.of - gap; if (g.next) glyph(c, g.next, x + w - 38, y + 14, 80, COLORS.gold);
  for (let i = 0; i < g.of; i++) { const a = x + i * (k + gap), p = i < g.done ? 1 : i === g.done ? g.part : 0; c.save(); c.beginPath(); c.roundRect(a, y, k, 34, Math.min(12, k / 2)); c.clip(); c.fillStyle = 'rgba(207,200,255,.25)'; c.fillRect(a, y, k, 34); c.fillStyle = COLORS.gold; c.fillRect(a, y, k * p, 34); c.restore(); }
}
export function live(c, l, x, y, w, near) {
  c.beginPath(); c.roundRect(x, y, w, 124, 28); c.fillStyle = 'rgba(255,207,135,.13)'; c.fill(); c.strokeStyle = near ? COLORS.gold : 'rgba(255,207,135,.5)'; c.lineWidth = near ? 8 : 4; c.stroke();
  if (l.icon) glyph(c, l.icon, x + 46, y + 36, 38, COLORS.gold); text(c, l.label, x + (l.icon ? 74 : 28), y + 48, 34, COLORS.gold); pips(c, l.n, l.of, x + w - 40, y + 36); if (l.count) text(c, `${l.n} Of ${l.of} ${l.count}`, x + w - 40 - l.of * 38, y + 48, 34, COLORS.gold, 'right', 290);
  text(c, l.text, x + 28, y + 100, 44, COLORS.white, 'left', w - 56);
}
export function button(c, b, near) {
  const off = b.look === 'off'; c.fillStyle = near ? COLORS.gold : COLORS[b.look]; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 44); c.fill();
  const ink = off && !near ? '#d8d2ff' : COLORS.ink, x = b.x + b.w / 2, y = b.y + b.h / 2; if (!b.icon) return text(c, b.label, x, y + 24, 68, ink, 'center', b.w - 40);
  const size = b.label ? 76 : 84, gap = b.label ? 22 : 0; c.font = font(68); const wide = Math.min(b.label ? c.measureText(b.label).width : 0, b.w - 40 - size - gap), left = x - (size + gap + wide) / 2; // glyph and words, centred together
  glyph(c, b.icon, left + size / 2, y, size, ink); if (b.label) text(c, b.label, left + size + gap, y + 24, 68, ink, 'left', wide + 1);
}
export function gem(c, x, y, h) { c.fillStyle = COLORS.gem; c.beginPath(); for (const [i, [a, b]] of [[0, -0.5], [0.36, -0.15], [0.22, 0.5], [-0.22, 0.5], [-0.36, -0.15]].entries()) c[i ? 'lineTo' : 'moveTo'](x + a * h, y + b * h); c.fill(); }

const PX = 3000; // canvas pixels per metre
export function createBoard({ scene, snd, buzz, spot, w = 0.28, h = 0.32, drop = 0.36 }) {
  const g = new THREE.Group(), top = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x2a2550, roughness: 0.35, metalness: 0.4 }); g.position.copy(spot); g.visible = false; scene.add(g); g.add(top);
  const post = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.1, 0.03], [0.03, 0.09], [0.022, 0.6], [0.03, 1]].map(p => new THREE.Vector2(...p)), 20), dark); g.add(post);
  const cv = document.createElement('canvas'), W = cv.width = Math.round(w * PX), H = cv.height = Math.round(h * PX), c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const slab = new THREE.Shape(), r = 0.03, x = w / 2 + 0.008, y = h / 2 + 0.008; slab.moveTo(-x + r, -y); slab.lineTo(x - r, -y); slab.quadraticCurveTo(x, -y, x, -y + r); slab.lineTo(x, y - r); slab.quadraticCurveTo(x, y, x - r, y); slab.lineTo(-x + r, y); slab.quadraticCurveTo(-x, y, -x, y - r); slab.lineTo(-x, -y + r); slab.quadraticCurveTo(-x, -y, -x + r, -y);
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(slab, { depth: 0.012, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 5 }), dark); back.position.z = -0.021; top.add(back);
  top.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })));
  let paint = null, buttons = [], near = null, armed = false; const a = new THREE.Vector3();
  const redraw = () => { c.clearRect(0, 0, W, H); buttons = paint(c, W, H, near) || []; tex.needsUpdate = true; };
  return {
    group: g, W, H, draw(p) { paint = p; redraw(); }, show(on) { g.visible = on; armed = false; near = null; }, get buttons() { return buttons.map(b => b.id); },
    setEye(eye, to) { const t = Math.max(0.5, eye - drop); top.position.y = t; top.lookAt(to?.x || 0, eye, to?.z || 0); post.scale.y = t - 0.12; },
    at(id, out) { const b = buttons.find(b => b.id === id); return b ? top.localToWorld(out.set((b.x + b.w / 2) / PX - w / 2, h / 2 - (b.y + b.h / 2) / PX, 0)) : null; }, // the middle of a button
    update(dt, hands) {
      if (!g.visible || !paint) return; let d = 9, bd = 0.07, b = null, who = null; top.updateWorldMatrix(true, false); // d: the finger closest to the panel;  b: the button with a finger closest to it
      for (const q of hands) if (q.on && !q.holding) for (const p of [q.tip, ...q.points]) {
        top.worldToLocal(a.copy(p)); if (Math.abs(a.x) > w / 2 + 0.01 || Math.abs(a.y) > h / 2 + 0.01 || a.z < -0.06) continue; d = Math.min(d, a.z); if (a.z >= bd) continue;
        const px = (a.x + w / 2) * PX, py = (h / 2 - a.y) * PX, hit = buttons.find(b => px > b.x - 14 && px < b.x + b.w + 14 && py > b.y - 14 && py < b.y + b.h + 14); if (hit) { bd = a.z; b = hit; who = q; }
      }
      const id = b?.id || null; if (id !== near) { near = id; redraw(); }
      if (d > 0.035) armed = true; else if (b && bd < 0.014 && armed) { armed = false; snd.play('button', { at: top.position }); buzz(who, 0.6, 40); b.press(); } // he has to pull back before it counts again
    },
  };
}
