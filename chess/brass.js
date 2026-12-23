// Chess With Old Tock: the look of the panel, Brass Workshop (Matthew picked it from two). Every kind of message has its own shape, so
// you know what it is before you read it: a headline on a brass plate, numbers on clockwork wheels, tips and notes sunk into the walnut.
//   brassHTML(m, main, { add, pic, spell })          the top half of the panel on a screen (its colors and sizes are in index.html)
//   brassParts(g, m, wide, { wrap, ink, kicker })    the same for the sign in the headset: [{ h, draw(x, y) }], from top to bottom
// What a card (ui.show) can say here, all optional:
//   tone: 'win' (a green medal), 'him' (a steel plate: his turn, or he won). icon: the plate's picture, otherwise it goes by the kicker
//   match: [color name, its color, 'or this']   counts: [{ n, label }] two big numbers   versus: true puts "vs" between them
//   bank: [{ n, label }] gears   body: ['...'] plain words   tips: [{ icon, label, text }] one thing to know: small words, then big ones
import { ICONS, drawIcon, iconSVG } from './icons.js';

const BY = [[/^OLD TOCK: /, 'pawn'], [/SECRET/, 'key'], [/^TRAINING/, 'key'], [/SKILLS/, 'machine'], [/^GAME REVIEW|^COACH/, 'chat'], [/^FREE BOARD/, 'board'], [/LESSONS/, 'book'], [/^PROMOTION/, 'queen'], [/TROPHIES/, 'cup'], [/^FOUR/, 'four'], [/^CHECKERS/, 'checkers'], [/^BLACKJACK/, 'cards'], [/^CUPS/, 'cups'], [/^COLORS/, 'colors'], [/^NEW GAME|^SECOND LOOK/, 'again'], [/^LOOK CLOSER/, 'eye'], [/CLOCK|^ENGINE/, 'clock'], [/^DAILY/, 'calendar'], [/^SETTINGS/, 'music'], [/CHALLENGES|RANK|PRACTICE|PLACEMENT/, 'target']];
const iconFor = (m) => m.icon || (m.tone === 'win' ? 'cup' : m.title === 'Settings' ? 'gear' : BY.find(([re]) => re.test(m.kicker || ''))?.[1] || (ICONS[(m.kicker || '').toLowerCase()] ? m.kicker.toLowerCase() : 'tock')); // a piece's lesson has the piece's name

const SCREWS = [28, 103, 137, 8]; // how far round each screw's slot is, in degrees: top left, top right, bottom left, bottom right. Fixed, so they don't move when a panel redraws

export function brassHTML(m, main, { add, pic, spell }) {
  const plate = add('div', `plate ${m.tone || ''}`), face = (pic(plate, iconSVG(iconFor(m))), add('div', 'words', '', plate)), top = add('div', 'top', '', face); add('span', 'kick', m.kicker || '', top); add('h2', m.title.length > 17 ? 'small' : '', m.title, face);
  if (m.dots) { const d = add('span', 'dots', '', top); for (let i = 0; i < m.dots.n; i++) add('i', i < m.dots.done ? 'done' : i === m.dots.done ? 'now' : '', '', d); } for (const a of SCREWS) add('i', 'screw', '', plate).style.setProperty('--turn', a + 'deg');
  if (m.match) { const [name, hue, or] = m.match, e = add('div', 'match'); add('b', '', name, e).style.background = hue; if (or) { add('span', '', 'or', e); add('b', 'any', or, e); } }
  if (m.counts) { const e = add('div', 'counts'); m.counts.forEach((c, i) => { if (i && m.versus) add('span', 'vs', 'vs', e); const o = add('div', '', '', e), d = add('span', 'dial', '', o); d.setAttribute('role', 'text'); for (const x of String(c.n)) add('b', '', x, d); add('small', '', c.label, o); }); }
  if (m.bank) { const e = add('div', 'bank'); for (const c of m.bank) { const o = add('span', '', '', e); pic(o, iconSVG('gear')); add('b', '', String(c.n), o); add('small', '', c.label, o); } }
  if (m.body?.length) { const e = add('div', 'note'); for (const s of m.body) spell(add('p', '', '', e), s); }
  for (const t of m.tips || []) { const e = add('div', 'tip'); pic(e, iconSVG(t.icon)); const w = add('div', '', '', e); add('small', '', t.label, w); add('b', '', t.text, w); }
}

// ---------------------------------------------------------------- the headset's sign, 1200 pixels wide
const LILITA = (px) => `${px}px "Lilita One", system-ui, sans-serif`, PLAIN = (px) => `700 ${px}px system-ui, sans-serif`, DARK = '#2b1808', CREAM = '#fff3d6', SAND = '#ecc98a', RIM = '#5e3a14';
const box = (g, x, y, w, h, r, fill, line, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
const slope = (g, x, y, w, h, stops) => { const L = (w * 0.208 + h * 0.978) / 2, f = g.createLinearGradient(x + w / 2 - L * 0.208, y + h / 2 - L * 0.978, x + w / 2 + L * 0.208, y + h / 2 + L * 0.978); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; };
const BRASS = ['#f9dd93', '#e0ab4c', '#b57c2b', '#dba64a'], STEEL = ['#8d95a3', '#5d6675', '#444c5a', '#667080'];
const fit = (g, s, px, w, font) => { g.font = font(px); while (g.measureText(s).width > w && px > 20) g.font = font(px -= 2); };
export function wood(g, x, y, w, h, r) { // the walnut the whole sign is made of
  g.save(); box(g, x, y, w, h, r, slope(g, x, y, w, h, ['#3a241a', '#24150f'])); g.clip(); g.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < w; i += 58) g.fillRect(x + i + (i * 7 % 23), y, 5, h); g.fillStyle = 'rgba(255,190,120,.035)'; for (let i = 24; i < w; i += 58) g.fillRect(x + i + (i * 5 % 19), y, 13, h); g.restore(); box(g, x, y, w, h, r, null, '#c8923c', 8);
}
export const sunk = (g, x, y, w, h, r = 24) => { box(g, x, y, w, h, r, '#17100c'); g.save(); g.clip(); box(g, x, y - 3, w, h + 20, r, null, 'rgba(0,0,0,.6)', 10); g.restore(); g.beginPath(); g.moveTo(x + r, y + h + 1); g.lineTo(x + w - r, y + h + 1); g.strokeStyle = 'rgba(255,200,130,.3)'; g.lineWidth = 3; g.stroke(); }; // a hollow with light on its lower edge
const knob = (g, x, y, r, icon) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = slope(g, x - r, y - r, r * 2, r * 2, BRASS); g.fill(); g.strokeStyle = '#6b4316'; g.lineWidth = 5; g.stroke(); drawIcon(g, icon, x, y, r * 1.1, DARK, '#d3a046'); };
function dial(g, cx, y, n) { // one number on clockwork wheels
  const s = String(n), dw = 68, w = s.length * (dw + 6) + 14, x = cx - w / 2; box(g, x, y, w, 112, 18, slope(g, x, y, w, 112, BRASS), RIM, 3); g.font = LILITA(74); g.textAlign = 'center';
  [...s].forEach((c, i) => { const X = x + 10 + i * (dw + 6), f = g.createLinearGradient(0, y + 9, 0, y + 103); for (const [k, v] of [[0, '#0c0d12'], [0.47, '#33353f'], [0.5, '#08090c'], [0.54, '#2a2c35'], [1, '#0c0d12']]) f.addColorStop(k, v); box(g, X, y + 9, dw, 94, 8, f); g.fillStyle = CREAM; g.fillText(c, X + dw / 2, y + 59); }); g.textAlign = 'left';
}
export function brassParts(g, m, wide, { wrap, ink, kicker }) {
  const out = [], him = m.tone === 'him', win = m.tone === 'win';
  out.push({ h: 146, draw(x, y) {
    const c = him ? CREAM : DARK; box(g, x, y, wide, 146, 22, slope(g, x, y, wide, 146, him ? STEEL : BRASS), him ? '#20252f' : RIM, 5); box(g, x + 8, y + 8, wide - 16, 130, 16, null, him ? 'rgba(255,255,255,.2)' : 'rgba(255,244,205,.6)', 4);
    for (const [i, [a, b]] of [[24, 24], [wide - 24, 24], [24, 122], [wide - 24, 122]].entries()) { const t = SCREWS[i] * Math.PI / 180, dx = Math.cos(t) * 10, dy = Math.sin(t) * 10; g.beginPath(); g.arc(x + a, y + b, 11, 0, 7); g.fillStyle = '#c99440'; g.fill(); g.strokeStyle = '#4a2c0a'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(x + a - dx, y + b - dy); g.lineTo(x + a + dx, y + b + dy); g.stroke(); }
    if (win) { g.beginPath(); g.arc(x + 104, y + 73, 50, 0, 7); g.fillStyle = '#1d6b58'; g.fill(); g.strokeStyle = '#7a4c14'; g.lineWidth = 7; g.stroke(); drawIcon(g, iconFor(m), x + 104, y + 73, 58, '#ffe08a', '#1d6b58'); } else drawIcon(g, iconFor(m), x + 98, y + 73, 76, c, him ? '#5d6675' : '#dba64a');
    const X = x + 172, dots = m.dots ? m.dots.n * 36 + 20 : 0; g.fillStyle = him ? '#dfe5ee' : '#5c360c'; fit(g, m.kicker || '', kicker, wide - 230 - dots, PLAIN); g.fillText(m.kicker || '', X, y + 42); g.fillStyle = c; fit(g, m.title, 74, wide - 230, LILITA); g.fillText(m.title, X, y + (m.kicker ? 95 : 76));
    if (m.dots) for (let i = 0; i < m.dots.n; i++) { g.beginPath(); g.arc(x + wide - 60 - (m.dots.n - 1 - i) * 36, y + 42, 12, 0, 7); g.fillStyle = i < m.dots.done ? '#1d6b58' : i === m.dots.done ? CREAM : 'rgba(70,40,8,.35)'; g.fill(); }
  } });
  if (m.match) out.push({ h: 104, draw(x, y) { const [name, hue, or] = m.match, w = or ? (wide - 110) / 2 : wide, one = (X, s, f, c) => { box(g, X + 4, y + 4, w - 8, 96, 26, f, '#c8923c', 7); g.fillStyle = c; g.textAlign = 'center'; fit(g, s, 58, w - 40, LILITA); g.fillText(s, X + w / 2, y + 54); g.textAlign = 'left'; }; one(x, name, hue, '#fff'); if (or) { g.fillStyle = SAND; g.font = PLAIN(42); g.textAlign = 'center'; g.fillText('or', x + wide / 2, y + 54); one(x + wide - w, or, '#fbf4e4', DARK); } } });
  if (m.counts) out.push({ h: 164, draw(x, y) {
    const w = m.bank ? wide * 0.56 : wide, n = m.counts.length, step = Math.min(w / n, 330); m.counts.forEach((c, i) => { const cx = x + w / 2 + (i - (n - 1) / 2) * step; dial(g, cx, y, c.n); g.textAlign = 'center'; g.fillStyle = SAND; fit(g, c.label, 36, step - 16, PLAIN); g.fillText(c.label, cx, y + 142); });
    if (m.versus) { g.textAlign = 'center'; g.fillStyle = SAND; g.font = LILITA(42); g.fillText('vs', x + w / 2, y + 58); } g.textAlign = 'left'; (m.bank || []).forEach((c, i) => gears(c, x + w + 10, y + i * 84, wide - w - 10));
  } }); else if (m.bank) out.push({ h: 76, draw(x, y) { const w = (wide - 20 * (m.bank.length - 1)) / m.bank.length; m.bank.forEach((c, i) => gears(c, x + i * (w + 20), y, w)); } });
  function gears(c, x, y, w) { sunk(g, x, y, w, 74, 20); drawIcon(g, 'gear', x + 44, y + 38, 46, '#f2b84b', '#17100c'); g.fillStyle = CREAM; g.font = LILITA(52); g.fillText(c.n, x + 80, y + 40); const t = g.measureText(c.n).width; g.fillStyle = SAND; fit(g, c.label, 36, w - 116 - t, PLAIN); g.fillText(c.label, x + 96 + t, y + 40); }
  g.font = PLAIN(44); const text = (m.body || []).flatMap(s => wrap(g, s, wide - 60)); if (text.length) out.push({ h: text.length * 54 + 34, draw(x, y) { sunk(g, x, y, wide, text.length * 54 + 34); g.font = PLAIN(44); let on = false; text.forEach((s, i) => { on = ink(g, s, x + 30, y + 46 + i * 54, '#efdcc0', '#ffc95c', on); }); } });
  for (const t of m.tips || []) out.push({ h: 124, draw(x, y) { sunk(g, x, y, wide, 124); knob(g, x + 74, y + 62, 46, t.icon); g.fillStyle = SAND; fit(g, t.label, 38, wide - 180, PLAIN); g.fillText(t.label, x + 146, y + 38); g.fillStyle = CREAM; fit(g, t.text, 54, wide - 180, LILITA); g.fillText(t.text, x + 146, y + 85); } });
  return out;
}
// a button: enamel with a lit upper edge and a dark lower one
export const enamel = (g, x, y, w, h, r, fill) => { box(g, x, y, w, h, r, fill); g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(x, y + h - 9, w, 9); g.fillStyle = 'rgba(255,255,255,.24)'; g.fillRect(x, y, w, 6); g.restore(); };
