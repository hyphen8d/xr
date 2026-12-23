// Chess Quest: every icon and rank badge, drawn for this game. One set of paths, used three ways:
//   drawIcon(g, 'hint', x, y, size, colour)     on a canvas (the signs in VR), x and y are the middle
//   iconSVG('hint')                             as inline SVG (the card on a screen), coloured with currentColor
//   drawBadge(g, 'pawn', x, y, size, state)     badgeSVG('pawn', state)     state: 'earned' | 'open' | 'soon'
// A path is [d, fill]. Fill: 'c' the icon's colour, '-' cut out with the colour behind it, or any CSS colour.
// Everything sits in a 100 x 100 box.
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const f2 = (n) => Math.round(n * 100) / 100;
export function gear(teeth, out, inn, cx = 50, cy = 50) { // a cog outline
  const step = Math.PI * 2 / teeth, p = (r, a) => `${f2(cx + Math.sin(a) * r)} ${f2(cy - Math.cos(a) * r)}`; let d = '';
  for (let i = 0; i < teeth; i++) { const a = i * step; d += `${i ? 'L' : 'M'}${p(inn, a - step * 0.3)}L${p(out, a - step * 0.19)}L${p(out, a + step * 0.19)}L${p(inn, a + step * 0.3)}`; } return d + 'Z';
}
const star = (cx, cy, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, q = i % 2 ? r * 0.45 : r; d += `${i ? 'L' : 'M'}${f2(cx + Math.sin(a) * q)} ${f2(cy - Math.cos(a) * q)}`; } return d + 'Z'; };
const FOOT = 'M29 79h42q6 0 6 6v5H23v-5q0-6 6-6Z', C = 'c', X = '-';

export const ICONS = {
  // the six pieces
  pawn: [[dot(50, 29, 15), C], ['M35 44h30q3 5-3 7c0 12 4 18 11 25H27c7-7 11-13 11-25q-6-2-3-7Z', C], [FOOT, C]],
  rook: [['M27 14h12v9h6v-9h10v9h6v-9h12v20l-9 8c0 15 2 23 7 34H29c5-11 7-19 7-34l-9-8Z', C], [FOOT, C]],
  knight: [['M31 76c-1-14 13-20 15-32-5 5-11 6-15 7l-4 5-9-7c2-12 9-21 17-28l3-12 9 7c20 2 31 17 31 36 0 9-3 16-3 24Z', C], [dot(43, 30, 3.6), X], [FOOT, C]],
  bishop: [[dot(50, 12, 5.5), C], ['M50 17c13 10 18 18 18 27 0 7-4 11-9 13 1 8 5 13 11 19H30c6-6 10-11 11-19-5-2-9-6-9-13 0-9 5-17 18-27Z', C], ['M57 25l5 4-11 16-5-3Z', X], [FOOT, C]],
  queen: [['M19 27l15 20 3-29 13 25 13-25 3 29 15-20-9 32c-1 6 1 10 5 17H23c4-7 6-11 5-17Z', C], [dot(18, 24, 5.5), C], [dot(37, 15, 5.5), C], [dot(63, 15, 5.5), C], [dot(82, 24, 5.5), C], [FOOT, C]],
  king: [['M45.5 6h9v8h8v8h-8v9h-9v-9h-8v-8h8Z', C], ['M50 37c-6-9-29-9-29 9 0 11 8 17 10 30h38c2-13 10-19 10-30 0-18-23-18-29-9Z', C], ['M47 46h6v22h-6Z', X], [FOOT, C]],
  special: [[star(50, 50, 44), C], [star(50, 51, 20), X]],
  // places to go
  tock: [['M42 8a8 7 0 1 1 16 0a8 7 0 1 1-16 0Z', C], ['M47 12h6v10h-6Z', C], ['M34 20h32q18 0 18 18v18q0 18-18 18H34q-18 0-18-18V38q0-18 18-18Z', C], ['M7 38h6v18H7ZM87 38h6v18h-6Z', C], ['M36 30h28q10 0 10 9v3q0 9-10 9H36q-10 0-10-9v-3q0-9 10-9Z', X], [dot(39, 40.5, 6), C], [dot(61, 40.5, 6), C], ['M50 59c-4-5-15-5-20 4 8 4 16 2 20-4 4 6 12 8 20 4-5-9-16-9-20-4Z', X], ['M40 78h20v6H40ZM32 87h36v6H32Z', C]],
  target: [[dot(47, 53, 40), C], [dot(47, 53, 30), X], [dot(47, 53, 20), C], [dot(47, 53, 9), X], ['M44 51L74 21l-1-11L85 2l2 11 11 2-8 12-11-1-30 30Z', C]],
  book: [['M48 24C38 14 22 13 7 16v62c15-3 31-2 41 8Z', C], ['M52 24c10-10 26-11 41-8v62c-15-3-31-2-41 8Z', C], ['M15 31c9-1 17 0 25 5v6c-8-5-16-6-25-5ZM15 47c9-1 17 0 25 5v6c-8-5-16-6-25-5ZM85 31c-9-1-17 0-25 5v6c8-5 16-6 25-5ZM85 47c-9-1-17 0-25 5v6c8-5 16-6 25-5Z', X]],
  board: [['M17 9h66q8 0 8 8v66q0 8-8 8H17q-8 0-8-8V17q0-8 8-8Z', C], ['M18 18h16v16H18ZM50 18h16v16H50ZM34 34h16v16H34ZM66 34h16v16H66ZM18 50h16v16H18ZM50 50h16v16H50ZM34 66h16v16H34ZM66 66h16v16H66Z', X]],
  gear: [[gear(8, 46, 34), C], [dot(50, 50, 14), X]],
  home: [['M50 9l43 38-7 8-6-5v36q0 5-5 5H25q-5 0-5-5V50l-6 5-7-8Z', C], ['M41 60q0-9 9-9t9 9v31H41Z', X]],
  list: [['M10 16h18v18H10ZM10 41h18v18H10ZM10 66h18v18H10ZM38 19h52v12H38ZM38 44h52v12H38ZM38 69h52v12H38Z', C]],
  four: [['M16 6h68q10 0 10 10v68q0 10-10 10H16Q6 94 6 84V16Q6 6 16 6Z', C], [[20, 40, 60, 80].flatMap((x, i) => [20, 40, 60, 80].map((y, j) => (i + j === 3 ? '' : dot(x, y, 7)))).join(''), X]],
  cups: [['M22 22h56l12 56H10Z', C], ['M17 62h66l2 7H15Z', X], ['M42 10h16v9H42Z', C], ['M4 84h92v8H4Z', C]],
  colors: [['M10 26q0-6 6-6h30q6 0 6 6v44q0 6-6 6H16q-6 0-6-6Z', C], ['M52 34l30 8q6 2 4 8L75 88q-2 6-8 4L44 86q8-2 8-12Z', C], [dot(31, 48, 13), X]],
  bell: [['M12 68a38 36 0 0 1 76 0Z', C], ['M8 74h84v10H8Z', C], ['M46 20h8v14h-8Z', C], [dot(50, 18, 8), C]],
  drop: [['M50 6c6 18 28 34 28 56a28 28 0 0 1-56 0c0-22 22-38 28-56Z', C]],
  cards: [['M12 26l40-12q7-2 9 5l16 54q2 7-5 9L32 94q-7 2-9-5L7 35q-2-7 5-9Z', C], ['M40 34q14 12 18 24-8 6-14-1l3 13-10 3-3-13q-8 5-12-3 4-12 18-23Z', X], ['M68 10l18 5q7 2 5 9L80 66 66 18Z', C]],
  checkers: [['M18 14l16 14 16-20 16 20 16-14-6 32H24Z', C], ['M8 62a42 13 0 0 1 84 0v16a42 15 0 0 1-84 0Z', C], ['M15 63a35 7.5 0 0 0 70 0l3 6a38 9 0 0 1-76 0Z', X]],
  cup: [['M28 10h44v7h15c0 20-6 32-20 35-3 6-7 9-11 11v11h10q6 0 6 6v8H28v-8q0-6 6-6h10V63c-4-2-8-5-11-11C19 49 13 37 13 17h15Z', C], ['M21 24h7c0 7 1 12 3 17-6-3-9-9-10-17ZM79 24h-7c0 7-1 12-3 17 6-3 9-9 10-17Z', X]],
  key: [['M44 44h12v42q0 6-6 6t-6-6ZM36 66h28v10H36Z', C], [dot(29, 28, 22), C], [dot(71, 28, 22), C], [dot(29, 28, 10), X], [dot(71, 28, 10), X], ['M42 30h16v18H42Z', C]],
  machine: [[gear(9, 34, 25, 36, 38), C], [dot(36, 38, 10), X], [gear(7, 25, 17, 74, 73), C], [dot(74, 73, 7), X]],
  // things to do
  hint: [['M50 6c19 0 32 13 32 31 0 12-6 19-12 26-3 4-4 7-4 11H34c0-4-1-7-4-11-6-7-12-14-12-26C18 19 31 6 50 6Z', C], ['M35 79h30v6H35ZM40 89h20q-3 7-10 7t-10-7Z', C], ['M38 30l12 9 12-9 4 5-13 11v24h-6V46L34 35Z', X]],
  back: [['M40 14v18h18c19 0 33 12 33 29S77 90 58 90H27V76h31c11 0 18-6 18-15s-7-15-18-15H40v18L9 39Z', C]],
  again: [['M50 12c12 0 22 5 29 13l9-9v31H57l11-11c-5-6-11-9-18-9-13 0-23 10-23 23s10 23 23 23c10 0 18-6 22-14l13 6c-6 13-19 22-35 22-21 0-38-16-38-37s17-38 38-38Z', C]],
  next: [['M24 14q0-7 7-4l50 35q6 5 0 10L31 90q-7 3-7-4Z', C]],
  chat: [['M20 14h60q12 0 12 12v30q0 12-12 12H52L30 90V68H20Q8 68 8 56V26q0-12 12-12Z', C], [dot(31, 41, 6), X], [dot(50, 41, 6), X], [dot(69, 41, 6), X]],
  hush: [['M20 14h60q12 0 12 12v30q0 12-12 12H52L30 90V68H20Q8 68 8 56V26q0-12 12-12Z', C], ['M36 24l14 14 14-14 7 7-14 14 14 10-7 7-14-10-14 10-7-7 14-10-14-14Z', X]],
  eye: [['M50 20c23 0 39 16 47 30-8 14-24 30-47 30S11 64 3 50c8-14 24-30 47-30Z', C], [dot(50, 50, 19), X], [dot(50, 50, 10), C]],
  check: [['M38 84L8 53l13-13 17 17 41-43 13 13Z', C]],
  lock: [['M28 44V31C28 17 37 8 50 8s22 9 22 23v13h3q8 0 8 8v32q0 8-8 8H25q-8 0-8-8V52q0-8 8-8ZM40 44h20V31c0-7-4-11-10-11s-10 4-10 11Z', C], ['M50 57a8 8 0 0 1 4 15v9h-8v-9a8 8 0 0 1 4-15Z', X]],
  // settings
  height: [['M50 4l20 24H57v44h13L50 96 30 72h13V28H30Z', C]],
  fire: [['M52 4c4 18 28 30 28 56 0 20-13 34-30 34S20 80 20 61c0-12 7-20 12-29 4 5 6 9 7 14 9-10 14-24 13-42Z', C], ['M52 50c2 9 11 14 11 25 0 8-5 13-13 13s-13-5-13-13c0-6 4-9 6-14 2 2 3 4 4 7 3-5 5-10 5-18Z', X]],
  clock: [[dot(50, 50, 42), C], [dot(50, 50, 32), X], ['M46 26h8v22l15 9-4 7-19-11Z', C]],
  calendar: [['M30 6h9v10h22V6h9v10h10q10 0 10 10v56q0 10-10 10H20q-10 0-10-10V26q0-10 10-10h10Z', C], ['M19 38h62v43q0 2-2 2H21q-2 0-2-2Z', X], [star(50, 61, 19), C]],
  music: [['M36 16l48-9v59c0 9-7 15-16 15s-14-5-14-11 6-12 14-12c2 0 4 0 6 1V31l-28 5v42c0 9-7 15-16 15s-14-5-14-11 6-12 14-12c2 0 4 0 6 1Z', C]],
  rain: [['M29 58C16 58 8 50 8 40s8-17 18-17C30 13 39 7 50 7c15 0 25 10 27 23 9 1 15 6 15 14s-7 14-17 14Z', C], ['M31 66h9l-6 26h-9ZM51 66h9l-6 26h-9ZM71 66h9l-6 26h-9Z', C]],
  sunset: [['M22 62a28 28 0 0 1 56 0Z', C], ['M6 68h88v8H6ZM22 82h56v8H22ZM46 8h8v18h-8ZM12 25l6-6 12 13-6 6ZM88 25l-6-6-12 13 6 6Z', C]],
  night: [['M62 8C41 12 27 29 27 50s14 37 35 42C36 98 10 78 10 50S36 2 62 8Z', C], [star(70, 40, 18), C], [star(84, 70, 9), C]],
};
const LAYERS = (name) => ICONS[name] || ICONS.special, cache = new Map();
const path = (d) => { let p = cache.get(d); if (!p) cache.set(d, p = new Path2D(d)); return p; };
function layers(g, list, x, y, size, colour) {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100);
  for (const [d, fill, line] of list) { if (fill) { g.fillStyle = fill === C ? colour[0] : fill === X ? colour[1] : fill; g.fill(path(d), 'evenodd'); } if (line) { g.strokeStyle = line[0]; g.lineWidth = line[1]; g.lineJoin = 'round'; g.stroke(path(d)); } } g.restore();
}
const svg = (list, colour, box = '0 0 100 100') => `<svg viewBox="${box}" aria-hidden="true">${list.map(([d, fill, line]) => `<path d="${d}" fill-rule="evenodd" fill="${fill === C ? colour[0] : fill === X ? colour[1] : fill || 'none'}"${line ? ` stroke="${line[0]}" stroke-width="${line[1]}" stroke-linejoin="round"` : ''}/>`).join('')}</svg>`;
export const drawIcon = (g, name, x, y, size, colour, behind) => layers(g, LAYERS(name), x, y, size, [colour, behind]);
export const iconSVG = (name) => svg(LAYERS(name), ['currentColor', 'var(--behind)']);

// ---- rank badges: a cog per rank, with more teeth and richer enamel as you climb
const INK = '#152033', CREAM = '#fff6e0';
const TIER = { // metal, its shade, enamel, teeth
  pawn: ['#d98a55', '#8f4f2a', '#5b3521', 8], knight: ['#cfd9e8', '#7d8aa3', '#33507f', 10], bishop: ['#f2b84b', '#a8702a', '#2f6b5f', 12],
  rook: ['#5fe3d4', '#23897f', '#1d3f5e', 14], queen: ['#c79bff', '#7446b8', '#4a2275', 16], king: ['#ffd95e', '#c08415', '#a32c45', 18],
};
export const RANK_ORDER = Object.keys(TIER);
function badge(id, state) {
  let [metal, shade, enamel, teeth] = TIER[id]; const on = state === 'earned', soon = state === 'soon', n = RANK_ORDER.indexOf(id);
  if (!on) { enamel = soon ? '#222c44' : '#1c2740'; if (soon) { metal = '#4a5673'; shade = '#333e59'; } }
  const piece = on ? CREAM : soon ? '#5d6a88' : metal, small = (list) => list.map(([d, fill]) => [d, fill === C ? piece : enamel]);
  const out = [];
  if (on) out.push(['M26 66L12 98l15-3 9 11 14-32ZM74 66l14 32-15-3-9 11-14-32Z', '#c8405a', [INK, 3]]); // ribbon
  out.push([gear(teeth, 48, 42), metal, [INK, 3]], [dot(50, 50, 37), shade], [dot(50, 50, 33), enamel, [INK, 2]]);
  if (on) { out.push(['M24 42a28 28 0 0 1 30-20 34 34 0 0 0-30 20Z', 'rgba(255,255,255,.35)']); if (n > 2) for (const s of n > 4 ? [-1, 0, 1] : [-1, 1]) out.push([star(50 + s * 22, s ? 9 : 4, s ? 9 : 12), '#ffe27a', [INK, 2.5]]); }
  return { out, piece: small(LAYERS(id)) };
}
const inner = (list) => `<g transform="translate(27 26) scale(.46)">${svg(list, ['', '']).replace(/<\/?svg[^>]*>/g, '')}</g>`;
export function drawBadge(g, id, x, y, size, state = 'earned') { const b = badge(id, state); layers(g, b.out, x, y, size, ['', '']); layers(g, b.piece, x, y - size * 0.01, size * 0.46, ['', '']); }
export const badgeSVG = (id, state = 'earned') => { const b = badge(id, state); return svg(b.out, ['', ''], '-6 -9 112 118').replace('</svg>', inner(b.piece) + '</svg>'); };
