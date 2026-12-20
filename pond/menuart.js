// Blossom Pond: the menu's look ("Frosted Glass & Blossom", picked by Matthew 2026-12-16). A pane of
// frosted glass floating in the garden with a few petals resting on it, rounded Quicksand lettering,
// and blossom pink glow for whatever is picked. The glass is fairly solid so words stay easy to read
// against the bright sky. Everything is drawn with canvas paths (no images).
//
//   LOOK            colours and the font
//   frame(x, top, bottom)            the glass pane
//   tile(x, r, state, hovered)       a button: state 'off' | 'on' | 'go' | 'locked'
//   track(x, px, py, w, v)           a level bar with a knob (0..1)
//   icon(x, name, cx, cy, size, col, accent)   balloon, calm, box, sleep, blossom, snow, moon, leaf,
//                                    music, mute, lock, sit, gong, lantern, rain, silent, eyes
//   koi(x, ...)  lantern(x, ...)     the progress pictures
import { drawBlossom, drawPetal } from './brand.js';
export const W = 1024, H = 760;
export const FONT = 'Quicksand';
export const LOOK = {
  ink: '#3b2433', soft: '#6f5262', faint: '#a48c99', accent: '#d4557d', accentText: '#ffffff', head: '#c0567a', iconAcc: '#ffc2d3',
  font: (size) => `700 ${size}px "${FONT}", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`,
};
export const rr = (x, px, py, w, h, r) => { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// a faint frosted speckle, made once
let frost = null;
function textures() {
  if (frost) return;
  frost = document.createElement('canvas'); frost.width = W; frost.height = H; const g = frost.getContext('2d'), r = rng(11);
  for (let i = 0; i < 1800; i++) { g.strokeStyle = '#ffffff'; g.globalAlpha = 0.04 + r() * 0.08; g.lineWidth = 0.6 + r() * 1.2; const x0 = r() * W, y0 = r() * H, a = r() * 7, l = 6 + r() * 26; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a + 1) * l * 0.5, y0 + Math.sin(a + 1) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke(); }
}

export function frame(x, top, bottom) {
  textures();
  const h = bottom - top;
  x.save(); x.shadowColor = 'rgba(120,60,90,.35)'; x.shadowBlur = 28; x.shadowOffsetY = 8; rr(x, 14, top + 14, W - 28, h - 30, 44);
  const g = x.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, 'rgba(255,255,255,.88)'); g.addColorStop(0.5, 'rgba(255,247,250,.84)'); g.addColorStop(1, 'rgba(255,238,245,.88)'); x.fillStyle = g; x.fill(); x.restore();
  x.save(); rr(x, 14, top + 14, W - 28, h - 30, 44); x.clip(); x.globalAlpha = 0.6; x.drawImage(frost, 0, 0); x.globalAlpha = 1;
  const s = x.createLinearGradient(0, top, 0, top + 160); s.addColorStop(0, 'rgba(255,255,255,.65)'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fillRect(0, top, W, 160);
  x.restore();
  rr(x, 14, top + 14, W - 28, h - 30, 44); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.stroke();
  rr(x, 18, top + 18, W - 36, h - 38, 40); x.strokeStyle = 'rgba(228,111,147,.25)'; x.lineWidth = 1.5; x.stroke();
  // a blossom sprig on the top right corner and petals resting on the glass (brand.js shapes)
  x.save(); x.strokeStyle = '#6b4232'; x.lineWidth = 4; x.lineCap = 'round'; x.globalAlpha = 0.85;
  x.beginPath(); x.moveTo(1012, top + 74); x.bezierCurveTo(980, top + 40, 940, top + 26, 880, top + 22); x.stroke();
  x.lineWidth = 2.5; x.beginPath(); x.moveTo(950, top + 30); x.quadraticCurveTo(930, top + 10, 908, top + 6); x.stroke(); x.restore();
  drawBlossom(x, 990, top + 46, 15, 0.4); drawBlossom(x, 936, top + 28, 12, -0.3); drawBlossom(x, 904, top + 10, 9, 0.9);
  x.beginPath(); x.arc(878, top + 22, 4, 0, 7); x.fillStyle = '#f08fae'; x.fill();
  const r = rng(5); for (let i = 0; i < 6; i++) { const a = i < 4 ? 40 + r() * 120 : 880 + r() * 110, b = i < 4 ? bottom - 34 - r() * 30 : bottom - 40 - r() * 30; drawPetal(x, a, b, 0.75 + r() * 0.35, r() * 6, 0.55 + r() * 0.4); }
}

// a button. Hovered ones get a bright white glow (pink rim); picked ones are blossom pink and glow.
export function tile(x, { px, py, w, h }, st, hov) {
  const rad = Math.min(28, h / 2);
  if (st === 'locked') { rr(x, px, py, w, h, rad); x.fillStyle = 'rgba(255,255,255,.3)'; x.fill(); x.strokeStyle = 'rgba(160,130,145,.4)'; x.lineWidth = 2; x.stroke(); return 0; }
  const on = st === 'on' || st === 'go';
  x.save();
  if (on) { x.shadowColor = 'rgba(228,111,147,.6)'; x.shadowBlur = hov ? 30 : 18; }
  else if (hov) { x.shadowColor = 'rgba(255,255,255,1)'; x.shadowBlur = 26; }
  rr(x, px, py, w, h, rad);
  if (on) { const g = x.createLinearGradient(0, py, 0, py + h); g.addColorStop(0, '#ee86a6'); g.addColorStop(1, '#d4557d'); x.fillStyle = g; }
  else x.fillStyle = hov ? 'rgba(255,255,255,.98)' : 'rgba(255,255,255,.66)';
  x.fill(); x.restore();
  rr(x, px, py, w, h, rad); x.lineWidth = hov ? 4 : 2; x.strokeStyle = hov ? (on ? '#ffffff' : '#e46f93') : 'rgba(255,255,255,.95)'; x.stroke();
  x.save(); rr(x, px, py, w, h, rad); x.clip(); const s = x.createLinearGradient(0, py, 0, py + h * 0.5); s.addColorStop(0, 'rgba(255,255,255,.4)'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fillRect(px, py, w, h * 0.5); x.restore();
  return 0;
}
export const textCol = (st) => (st === 'on' || st === 'go' ? LOOK.accentText : st === 'locked' ? LOOK.faint : LOOK.ink);

export function track(x, px, py, w, v) {
  rr(x, px, py, w, 12, 6); x.fillStyle = 'rgba(160,110,135,.18)'; x.fill();
  if (v > 0) { const g = x.createLinearGradient(px, 0, px + w, 0); g.addColorStop(0, '#f7b6c9'); g.addColorStop(1, '#e46f93'); rr(x, px, py, Math.max(12, w * v), 12, 6); x.fillStyle = g; x.fill(); }
  x.save(); x.shadowColor = 'rgba(228,111,147,.6)'; x.shadowBlur = 12; x.beginPath(); x.arc(px + w * v, py + 6, 15, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore();
  x.beginPath(); x.arc(px + w * v, py + 6, 15, 0, 7); x.strokeStyle = '#e46f93'; x.lineWidth = 2.5; x.stroke();
}
export function divider(x, y) { const g = x.createLinearGradient(60, 0, 964, 0); g.addColorStop(0, 'rgba(228,111,147,0)'); g.addColorStop(0.5, 'rgba(228,111,147,.35)'); g.addColorStop(1, 'rgba(228,111,147,0)'); x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.moveTo(60, y); x.lineTo(964, y); x.stroke(); }
export function chip(x, px, py, w, h) { rr(x, px, py, w, h, h / 2); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill(); x.strokeStyle = '#ffffff'; x.lineWidth = 2; x.stroke(); }

// ---------------------------------------------------------------- icons, drawn in a 50-unit box
export function icon(x, name, cx, cy, s, col, acc, lw = 3.2) {
  x.save(); x.translate(cx, cy); x.lineCap = 'round'; x.lineJoin = 'round';
  const k = s / 50; x.scale(k, k); x.lineWidth = lw / k; x.strokeStyle = col; x.fillStyle = col;
  const soft = (a = 0.4) => { x.fillStyle = acc; x.globalAlpha = a; x.fill(); x.globalAlpha = 1; x.fillStyle = col; };
  if (name === 'balloon') {
    x.beginPath(); x.ellipse(0, -6, 15, 17, 0, 0, 7); soft(0.45); x.stroke();
    x.beginPath(); x.moveTo(-3, 12); x.lineTo(3, 12); x.lineTo(0, 9); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(0, 12); x.bezierCurveTo(-6, 18, 6, 21, 0, 27); x.stroke();
  } else if (name === 'calm') {
    for (let i = 0; i < 3; i++) { const y = -12 + i * 12; x.globalAlpha = i === 1 ? 1 : 0.6; x.beginPath(); x.moveTo(-22, y); x.bezierCurveTo(-12, y - 8, -6, y + 8, 2, y); x.bezierCurveTo(10, y - 8, 14, y + 8, 22, y); x.stroke(); }
    x.globalAlpha = 1;
  } else if (name === 'box') {
    rr(x, -17, -17, 34, 34, 6); x.stroke();
    for (const [a, b] of [[-17, -17], [17, -17], [17, 17], [-17, 17]]) { x.beginPath(); x.arc(a, b, 3.6, 0, 7); x.fill(); }
    x.beginPath(); x.arc(-17, -17, 6, 0, 7); x.fillStyle = acc; x.fill();
  } else if (name === 'sleep') {
    x.beginPath(); x.arc(-2, 0, 17, 0.9, 5.4); x.bezierCurveTo(-2, -8, -2, 8, 11, 12.6); x.closePath(); soft(0.35); x.stroke();
    star(x, 16, -12, 4); star(x, 21, 2, 2.6);
  } else if (name === 'blossom') {
    for (let i = 0; i < 5; i++) { x.save(); x.rotate(i * 1.2566); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-11, -8, -9, -22, -2, -21); x.lineTo(0, -17); x.lineTo(2, -21); x.bezierCurveTo(9, -22, 11, -8, 0, 0); soft(0.55); x.stroke(); x.restore(); }
    x.beginPath(); x.arc(0, 0, 3.5, 0, 7); x.fill();
  } else if (name === 'snow') {
    for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * 1.0472); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -20); x.moveTo(0, -12); x.lineTo(-6, -17); x.moveTo(0, -12); x.lineTo(6, -17); x.stroke(); x.restore(); }
  } else if (name === 'moon') {
    x.beginPath(); x.arc(0, 0, 17, 0.75, 5.55); x.bezierCurveTo(4, -8, 4, 8, 11.6, 12.4); x.closePath(); soft(0.4); x.stroke();
  } else if (name === 'leaf') {
    x.beginPath(); x.moveTo(-16, 16); x.bezierCurveTo(-18, -8, 0, -20, 18, -18); x.bezierCurveTo(18, 2, 6, 18, -16, 16); x.closePath(); soft(0.4); x.stroke();
    x.beginPath(); x.moveTo(-16, 16); x.quadraticCurveTo(0, 0, 12, -12); x.stroke();
  } else if (name === 'music') {
    x.beginPath(); x.moveTo(-8, 12); x.lineTo(-8, -16); x.lineTo(14, -20); x.lineTo(14, 8); x.stroke();
    x.beginPath(); x.moveTo(-8, -9); x.lineTo(14, -13); x.stroke();
    x.beginPath(); x.ellipse(-13, 13, 6, 4.5, -0.4, 0, 7); x.fill(); x.beginPath(); x.ellipse(9, 9, 6, 4.5, -0.4, 0, 7); x.fill();
  } else if (name === 'mute') {
    x.beginPath(); x.moveTo(-20, 20); x.lineTo(20, -20); x.stroke();
  } else if (name === 'lock') {
    rr(x, -12, -3, 24, 20, 4); soft(0.25); x.stroke();
    x.beginPath(); x.moveTo(-7, -3); x.lineTo(-7, -9); x.arc(0, -9, 7, Math.PI, 0); x.lineTo(7, -3); x.stroke();
    x.beginPath(); x.arc(0, 7, 2.5, 0, 7); x.fill();
  } else if (name === 'gong') { // a round gong hanging in its wooden frame
    x.beginPath(); x.moveTo(-24, -20); x.lineTo(24, -20); x.moveTo(-19, -20); x.lineTo(-19, 22); x.moveTo(19, -20); x.lineTo(19, 22); x.stroke();
    x.beginPath(); x.moveTo(-6, -20); x.lineTo(-5, -10); x.moveTo(6, -20); x.lineTo(5, -10); x.stroke();
    x.beginPath(); x.arc(0, 2, 12.5, 0, 7); soft(0.5); x.stroke();
    x.beginPath(); x.arc(0, 2, 4, 0, 7); x.fill();
  } else if (name === 'lantern') { // a paper lantern with a little flame inside (the Gratitude Lantern)
    x.beginPath(); x.moveTo(0, -24); x.lineTo(0, -18); x.moveTo(-13, -18); x.lineTo(13, -18); x.moveTo(-13, 20); x.lineTo(13, 20); x.stroke();
    rr(x, -11, -18, 22, 38, 6); soft(0.45); x.stroke();
    x.beginPath(); x.moveTo(0, -6); x.quadraticCurveTo(6, 2, 0, 9); x.quadraticCurveTo(-6, 2, 0, -6); x.fill();
  } else if (name === 'rain') { // a soft cloud with three falling drops
    x.beginPath(); x.moveTo(-16, 2); x.arc(-11, -4, 8, 1.7, 4.4); x.arc(0, -10, 11, 3.5, 6.0); x.arc(12, -3, 8, 4.9, 1.6); x.closePath(); soft(0.4); x.stroke();
    for (const [a, b] of [[-9, 10], [1, 13], [11, 10]]) { x.beginPath(); x.moveTo(a + 2, b); x.lineTo(a - 1, b + 9); x.stroke(); }
  } else if (name === 'sit') {
    x.beginPath(); x.arc(0, -14, 6, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(0, -7); x.lineTo(0, 6); x.moveTo(-14, 10); x.quadraticCurveTo(0, 0, 14, 10); x.moveTo(-10, -2); x.quadraticCurveTo(0, 6, 10, -2); x.stroke();
    x.beginPath(); x.ellipse(0, 15, 18, 4, 0, 0, 7); soft(0.5); x.stroke();
  } else if (name === 'eyes') { // a closed eye with lashes, and a little note above it (Eyes Closed: follow the chimes)
    x.beginPath(); x.moveTo(-20, 2); x.quadraticCurveTo(0, 18, 20, 2); x.quadraticCurveTo(0, 10, -20, 2); soft(0.5); x.stroke();
    for (const a of [-12, -4, 4, 12]) { x.beginPath(); x.moveTo(a, 8 + (Math.abs(a) < 8 ? 2 : 0)); x.lineTo(a * 1.25, 16); x.stroke(); }
    x.beginPath(); x.moveTo(4, -6); x.lineTo(4, -22); x.lineTo(12, -19); x.stroke(); x.beginPath(); x.ellipse(0, -6, 4.5, 3.5, -0.4, 0, 7); x.fill();
  } else if (name === 'silent') { // three balanced stones: stillness (Silent Sit)
    for (const [y, rx, ry] of [[14, 19, 7], [1, 14, 6], [-10, 9, 5]]) { x.beginPath(); x.ellipse(0, y, rx, ry, 0, 0, 7); soft(0.45); x.stroke(); }
    x.beginPath(); x.arc(0, -21, 2.2, 0, 7); x.fill();
  }
  x.restore();
}
function star(x, cx, cy, r) { x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.35 : r; x.lineTo(cx + Math.sin(a) * q, cy - Math.cos(a) * q); } x.closePath(); x.fill(); }

// a koi seen from above (len = nose to tail in px). glow = a colour to make it shine.
export function koi(x, cx, cy, len, ang, body = '#fbf6ef', spot = '#e8582c', glow = null) {
  x.save(); x.translate(cx, cy); x.rotate(ang); const k = len / 100; x.scale(k, k);
  if (glow) { x.shadowColor = glow; x.shadowBlur = 30 / k; }
  x.fillStyle = body; x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 1.6 / k;
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(18, 7 * s); x.quadraticCurveTo(8, 24 * s, -2, 20 * s); x.quadraticCurveTo(6, 10 * s, 12, 6 * s); x.fill(); }
  x.beginPath(); x.moveTo(-34, 0); x.quadraticCurveTo(-46, -4, -56, -16); x.quadraticCurveTo(-50, 0, -56, 16); x.quadraticCurveTo(-46, 4, -34, 0); x.fill();
  x.beginPath(); x.moveTo(40, 0); x.bezierCurveTo(38, -13, 18, -14, 0, -11); x.bezierCurveTo(-18, -8, -30, -4, -38, 0); x.bezierCurveTo(-30, 4, -18, 8, 0, 11); x.bezierCurveTo(18, 14, 38, 13, 40, 0); x.closePath(); x.fill(); x.shadowBlur = 0; x.stroke();
  x.save(); x.clip(); x.fillStyle = spot;
  x.beginPath(); x.ellipse(24, -2, 12, 9, 0.2, 0, 7); x.fill(); x.beginPath(); x.ellipse(2, 5, 13, 8, -0.3, 0, 7); x.fill(); x.beginPath(); x.ellipse(-20, -3, 8, 5, 0.3, 0, 7); x.fill();
  x.restore();
  x.fillStyle = '#222'; for (const s of [-1, 1]) { x.beginPath(); x.arc(32, 6 * s, 1.6, 0, 7); x.fill(); }
  x.restore();
}
// a little paper lantern (h px tall), lit or not: one per streak day
export function lantern(x, cx, cy, h, lit) {
  x.save(); x.translate(cx, cy); const k = h / 60; x.scale(k, k);
  if (lit) { const g = x.createRadialGradient(0, 0, 2, 0, 0, 44); g.addColorStop(0, 'rgba(255,190,90,.75)'); g.addColorStop(1, 'rgba(255,180,80,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.fill(); }
  x.fillStyle = LOOK.ink; rr(x, -9, -30, 18, 6, 2); x.fill(); rr(x, -9, 24, 18, 6, 2); x.fill();
  x.beginPath(); x.ellipse(0, 0, 17, 25, 0, 0, 7); if (lit) { x.fillStyle = '#ffe6b0'; x.fill(); } x.strokeStyle = LOOK.ink; x.lineWidth = 2.4 / k; x.stroke();
  x.lineWidth = 1.2 / k; x.globalAlpha = 0.6; for (const y of [-14, -4, 6, 16]) { const w = 17 * Math.sqrt(1 - (y / 25) ** 2); x.beginPath(); x.moveTo(-w, y); x.lineTo(w, y); x.stroke(); }
  x.restore();
}
// the little pond on the Well Done screen, with the new koi glowing in the middle
export function pondPicture(x, cx, cy, koiCount) {
  x.save(); x.translate(cx, cy); x.scale(1, 0.42);
  const g = x.createRadialGradient(0, 0, 10, 0, 0, 210); g.addColorStop(0, 'rgba(120,190,200,.6)'); g.addColorStop(0.75, 'rgba(80,150,170,.35)'); g.addColorStop(1, 'rgba(80,150,170,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 210, 0, 7); x.fill(); x.restore();
  x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2; for (const r of [40, 70]) { x.beginPath(); x.ellipse(cx + 70, cy + 10, r, r * 0.35, 0, 0, 7); x.stroke(); }
  if (koiCount > 1) koi(x, cx - 80, cy + 14, 70, 0.3, '#fbf6ef', '#e8582c');
  if (koiCount > 2) koi(x, cx + 100, cy - 22, 66, 2.6, '#f39a3a', '#fff4e6');
  koi(x, cx + 10, cy, 130, -0.15, '#fbf6ef', '#d8342a', 'rgba(255,230,160,1)');
}
