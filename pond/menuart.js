// Blossom Pond: the menu's look ("Washi & Cedar", picked by Matthew 2026-12-16). Cream washi paper in
// a cedar frame, sumi-ink text in Shippori Mincho, and shrine-gate red for whatever is picked.
// Everything here is drawn with canvas paths (no images), so it stays sharp and costs no downloads.
//
//   LOOK            colours and the font name
//   frame(x, top, bottom)            the paper panel in its wood frame
//   tile(x, r, state, hovered)       a button: state 'off' | 'on' | 'go' | 'locked' | 'small'
//   track(x, px, py, w, v)           a level bar with a knob (0..1)
//   icon(x, name, cx, cy, size, col, accent)   balloon, calm, box, sleep, blossom, snow, moon, leaf,
//                                    music, mute, lock, sit
//   koi(x, ...)  lantern(x, ...)     the progress pictures
export const W = 1024, H = 760;
export const FONT = 'Shippori Mincho B1';
export const LOOK = {
  ink: '#2e2420', soft: '#6e5a4e', faint: '#a2907f', accent: '#c4402f', accentText: '#fff6e8', head: '#9a4a3a', iconAcc: '#f0a4b4',
  font: (size) => `600 ${size}px "${FONT}", Georgia, "Times New Roman", serif`,
};
export const rr = (x, px, py, w, h, r) => { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// paper fibres and wood grain, made once
let paper = null, wood = null;
function textures() {
  if (paper) return;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  paper = mk(); { const g = paper.getContext('2d'), r = rng(7); g.fillStyle = '#f6eedf'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.strokeStyle = '#8a6a4a'; g.globalAlpha = 0.04 + r() * 0.08; g.lineWidth = 0.6 + r() * 1.2; const x0 = r() * W, y0 = r() * H, a = r() * 7, l = 6 + r() * 26; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a + 1) * l * 0.5, y0 + Math.sin(a + 1) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke(); }
    g.globalAlpha = 1; const v = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 640); v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(150,110,70,.22)'); g.fillStyle = v; g.fillRect(0, 0, W, H); }
  wood = mk(); { const g = wood.getContext('2d'), r = rng(3); g.fillStyle = '#7a4a2c'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { const y = r() * H, a = 2 + r() * 6, f = 0.004 + r() * 0.01, ph = r() * 7; g.strokeStyle = '#f3c79a'; g.globalAlpha = 0.05 + r() * 0.12; g.lineWidth = 0.8 + r() * 2.4; g.beginPath(); for (let xx = 0; xx <= W; xx += 16) g.lineTo(xx, y + Math.sin(xx * f + ph) * a); g.stroke(); }
    g.globalAlpha = 1; }
}

export function frame(x, top, bottom) {
  textures();
  const h = bottom - top;
  x.save(); x.shadowColor = 'rgba(30,15,5,.45)'; x.shadowBlur = 18; x.shadowOffsetY = 6; rr(x, 10, top + 10, W - 20, h - 22, 14); x.fillStyle = '#5a341c'; x.fill(); x.restore();
  x.save(); rr(x, 10, top + 10, W - 20, h - 22, 14); x.clip(); x.drawImage(wood, 0, 0); x.restore();
  rr(x, 10, top + 10, W - 20, h - 22, 14); x.strokeStyle = 'rgba(255,220,180,.35)'; x.lineWidth = 2; x.stroke();
  x.save(); rr(x, 32, top + 32, W - 64, h - 66, 4); x.clip(); x.drawImage(paper, 0, 0); x.restore();
  rr(x, 32, top + 32, W - 64, h - 66, 4); x.strokeStyle = 'rgba(40,20,10,.5)'; x.lineWidth = 2; x.stroke();
  // a blossom sprig on the top-right corner of the frame
  for (const [a, b, s] of [[978, top + 30, 44], [948, top + 22, 29], [996, top + 58, 26]]) icon(x, 'blossom', a, b, s, '#8a3a4a', '#f5b6c6', 2);
}

// a button. Hovered buttons lift a little and glow red; picked ones are red lacquer with a seal mark.
export function tile(x, { px, py, w, h }, st, hov) {
  const rad = 10;
  if (st === 'locked') { rr(x, px, py, w, h, rad); x.fillStyle = 'rgba(120,100,80,.08)'; x.fill(); x.setLineDash([6, 6]); x.strokeStyle = 'rgba(110,90,70,.45)'; x.lineWidth = 2; x.stroke(); x.setLineDash([]); return 0; }
  const on = st === 'on' || st === 'go', lift = hov ? -3 : 0;
  x.save(); if (hov || on) { x.shadowColor = on ? 'rgba(80,20,10,.35)' : 'rgba(196,64,47,.45)'; x.shadowBlur = hov ? 22 : 10; x.shadowOffsetY = hov ? 6 : 3; }
  rr(x, px, py + lift, w, h, rad);
  if (on) { const g = x.createLinearGradient(0, py, 0, py + h); g.addColorStop(0, '#d4513b'); g.addColorStop(1, '#a8301f'); x.fillStyle = g; }
  else x.fillStyle = hov ? '#fffaf0' : 'rgba(255,251,242,.75)';
  x.fill(); x.restore();
  rr(x, px, py + lift, w, h, rad); x.lineWidth = hov ? 3.5 : 2; x.strokeStyle = on ? '#7a1f12' : hov ? LOOK.accent : 'rgba(46,36,32,.55)'; x.stroke();
  if (st === 'on' && h > 100) { // a little seal mark in the corner of a picked card
    x.save(); x.translate(px + w - 22, py + 22 + lift); x.rotate(-0.12); rr(x, -12, -12, 24, 24, 3); x.strokeStyle = 'rgba(255,240,220,.85)'; x.lineWidth = 2; x.stroke();
    x.beginPath(); x.moveTo(-6, 0); x.lineTo(-2, 5); x.lineTo(6, -5); x.stroke(); x.restore();
  }
  return lift;
}
export const textCol = (st) => (st === 'on' || st === 'go' ? LOOK.accentText : st === 'locked' ? LOOK.faint : LOOK.ink);

export function track(x, px, py, w, v) {
  rr(x, px, py, w, 10, 5); x.fillStyle = 'rgba(46,36,32,.15)'; x.fill();
  if (v > 0) { rr(x, px, py, Math.max(10, w * v), 10, 5); x.fillStyle = LOOK.accent; x.fill(); }
  x.beginPath(); x.arc(px + w * v, py + 5, 13, 0, 7); x.fillStyle = '#fffaf0'; x.fill(); x.strokeStyle = LOOK.ink; x.lineWidth = 2.5; x.stroke();
}
export function divider(x, y) { x.strokeStyle = 'rgba(46,36,32,.28)'; x.lineWidth = 2; x.beginPath(); x.moveTo(60, y); x.bezierCurveTo(300, y - 3, 700, y + 3, 964, y); x.stroke(); }
export function chip(x, px, py, w, h) { rr(x, px, py, w, h, h / 2); x.fillStyle = 'rgba(255,251,242,.8)'; x.fill(); x.strokeStyle = 'rgba(46,36,32,.3)'; x.lineWidth = 1.5; x.stroke(); }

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
  } else if (name === 'sit') {
    x.beginPath(); x.arc(0, -14, 6, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(0, -7); x.lineTo(0, 6); x.moveTo(-14, 10); x.quadraticCurveTo(0, 0, 14, 10); x.moveTo(-10, -2); x.quadraticCurveTo(0, 6, 10, -2); x.stroke();
    x.beginPath(); x.ellipse(0, 15, 18, 4, 0, 0, 7); soft(0.5); x.stroke();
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
