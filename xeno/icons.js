// Xeno: the ship's glyphs, one matching set for every button on a screen and in the headset. Drawn here, no emoji and no font arrows.
//   <button data-icon="feed">Feed</button>    on a page: the glyph sits before the words in the button's own color, and stays when the words change
//   glyph(c, 'feed', x, y, size, color)       on a canvas, centred on x, y
// A button without words also needs an aria-label. To add one: parts on a 48 x 48 grid, [path, line width (0 = filled), degrees turned].
const ball = ['M12.4 21 A14.5 14.5 0 0 1 39.6 21 Z', 'M11.6 25 H40.4 V29 H11.6 Z', 'M12.4 33 A14.5 14.5 0 0 0 39.6 33 Z'], speaker = ['M8 19.5 H13.5 L21 12.5 V35.5 L13.5 28.5 H8 Z', 4.5];
export const GLYPHS = {
  feed: [['M24 17 C29 17 31 23 31 29.5 C31 37 28 42.5 24 42.5 C20 42.5 17 37 17 29.5 C17 23 19 17 24 17 Z', 0], ['M14.5 18.5 C8 19.5 4.5 24.5 4.5 30.5 C4.5 37 9 41.5 16 41.8 C13.7 38 13 34 13 29.5 C13 25 13.3 21.5 14.5 18.5 Z', 0], ['M33.5 18.5 C40 19.5 43.5 24.5 43.5 30.5 C43.5 37 39 41.5 32 41.8 C34.3 38 35 34 35 29.5 C35 25 34.7 21.5 33.5 18.5 Z', 0], ['M24 12.5 C24 7.5 28 4.5 33 6.5', 4.5]],
  play: [...ball.map(d => [d, 0, -28]), ['M4.5 15 L9 18 M3 26 H7.5', 4]],
  make: [['M12.5 32 H35.5 C35.5 39.5 31 43 24 43 S12.5 39.5 12.5 32 Z', 0], ['M9 28 C4 20 5.5 11 12 5.5 M39 28 C44 20 42.5 11 36 5.5', 4.5], ['M24 7 C25.5 14.5 27.2 16.3 34 18 C27.2 19.7 25.5 21.5 24 29 C22.5 21.5 20.8 19.7 14 18 C20.8 16.3 22.5 14.5 24 7 Z', 0]],
  menu: [['M9 12 h.01 M9 24 h.01 M9 36 h.01', 7.5], ['M20 12 H40 M20 24 H40 M20 36 H40', 6]],
  help: [['M15.5 16.5 C15.5 10.5 19.5 7 24.5 7 C30 7 33.5 10.5 33.5 15 C33.5 22 24.5 21.5 24.5 29.5', 6.5], ['M24.5 40.5 h.01', 8]],
  sound: [speaker, ['M28.5 18 C32 21.5 32 26.5 28.5 30 M35 11.5 C42 18.5 42 29.5 35 36.5', 4.5]],
  mute: [speaker, ['M30 18.5 L41 29.5 M41 18.5 L30 29.5', 5]],
  resume: [['M16 11 L37 24 L16 37 Z', 7]],
  prev: [['M30 9 L15 24 L30 39', 8]],
  next: [['M18 9 L33 24 L18 39', 8]],
  back: [['M18 7.5 L8 17.5 L18 27.5 M9 17.5 H29 C42.5 17.5 42.5 38.5 29 38.5 H17', 6]],
  leave: [['M22 7 H13 C9.5 7 8 8.5 8 12 V36 C8 39.5 9.5 41 13 41 H22', 5.5], ['M20 24 H39 M31.5 15 L40.5 24 L31.5 33', 5.5]],
  done: [['M8 25 L19 36 L40 12', 7.5]],
  wear: [['M12 27 C12 14 16.5 9 24 9 S36 14 36 27 Z', 0], ['M6.5 34.5 C16 38 32 38 41.5 34.5', 6]],
  wake: [['M27 6 L11 27 H22 L20 42 L37 20 H26 Z', 3]],
  headset: [['M10 12 H38 C42.5 12 45 14.5 45 19 V30 C45 34.5 42.5 37 38 37 H33 C29.5 37 28 31 24 31 S18.5 37 15 37 H10 C5.5 37 3 34.5 3 30 V19 C3 14.5 5.5 12 10 12 Z M11 22.5 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z M29 22.5 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z', 0]],
  mission: [['M13 6 V42', 6], ['M18 9.5 C26 5.5 31 13.5 40 9.5 V26 C31 30 26 22 18 26 Z', 4]],
  // the next size, as a plain shape: the outline of the model from the side. There is none for a size nobody can reach yet
  cub: [['M30.4 8.4 33.2 10.5 33.7 9.5 35.4 10.3 40.8 8.9 41.6 10.1 43.1 10.7 44.5 12.3 46.5 13.3 46.6 15.7 42.6 20 38.1 23.5 35.9 28.6 33.6 30.9 33.6 35.3 36.2 37.3 36.6 38.6 32.9 39.5 30.6 39.1 29.6 38 28.2 31.8 25.9 31.6 25.3 33.5 23.4 36 25 38.6 19.6 39.4 18 37.8 19.5 33.8 19.7 32.6 19 31.6 14.8 29 9.4 27.3 4.7 21.9 1.9 19.8 1.3 16.8 2.5 15.6 5.1 16 7.8 19.9 10.5 21.6 11.7 21.5 12.3 22.4 14 22.3 15 21.2 16.7 22.5 17.9 21.8 17.9 19.9 19.3 20.3 19.9 21.2 21.8 21.1 21.8 18.6 23.1 19 24.2 20.6 24.9 20.5 25.6 17.8 27.4 19.8 28 19.8 28.8 19.3 28.9 16.6 30.8 18.8 31.9 18.1 32.3 15.5 30.6 13.9 30.4 12.8 32.6 12.4 30.4 9.6 Z', 0]],
  prowler: [['M33.1 7.9 34.3 8.7 34.6 7.9 35.7 8.9 36.3 8.6 37.6 10.5 42.1 10.6 42.5 11.5 46.7 15 46.2 17.3 39 20.9 36.5 23.1 33.9 29.1 29.6 32.7 30.9 35.6 33.6 37.5 34.7 39.2 30.7 40 28.5 39.7 24.9 33.7 24.9 31.9 23 31.6 22.1 34.2 19.5 36.7 21.2 39.1 17.2 40 15.2 39.8 14.3 39.1 14.1 37.6 16.9 32.9 10.6 29.3 6 28.2 3.9 27.5 1.5 24.8 1.2 21.7 2.9 16.1 3.9 16.6 4.1 19.8 4.7 21.1 6 20.8 7.1 22.6 9.2 22.2 9.3 20.2 10.8 20.8 11.8 22.9 13.6 22.5 13 18.6 14.8 19.5 16.3 21.7 18.7 21.6 17.9 19.5 17.9 16.9 19.8 18.1 21.2 20.6 22 21 21.4 19 21.7 15.9 23.4 17.6 24.4 19.9 25.6 20.3 26.8 19.7 25.8 17.1 26 13.8 27.8 15.7 29.5 19 30.4 18.6 30 16.3 30.8 14 32.6 16.1 33 14 32.1 12.1 34.1 11.8 33 9.2 Z', 0]],
  games: [['M12.5 12.5 h5 v5 h-5 Z M30.5 12.5 h5 v5 h-5 Z M12.5 30.5 h5 v5 h-5 Z M30.5 30.5 h5 v5 h-5 Z', 8]],
};
const filled = (w, d) => !w || /Z$/.test(d); // a closed shape with a line width is filled too: the line rounds its corners

const paths = {};
export function glyph(c, name, x, y, size, color) {
  const parts = paths[name] ||= GLYPHS[name].map(([d, w, turn = 0]) => [new Path2D(d), w, turn * Math.PI / 180, filled(w, d)]); c.save(); c.translate(x, y); c.scale(size / 48, size / 48); c.fillStyle = c.strokeStyle = color; c.lineCap = c.lineJoin = 'round';
  for (const [p, w, turn, fill] of parts) { c.save(); c.rotate(turn); c.translate(-24, -24); if (fill) c.fill(p, 'evenodd'); if (w) { c.lineWidth = w; c.stroke(p); } c.restore(); } c.restore();
}
const svg = (name) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none' stroke-linecap='round' stroke-linejoin='round'>${GLYPHS[name].map(([d, w, turn]) => `<path d='${d}'${filled(w, d) ? " fill='black' fill-rule='evenodd'" : ''}${w ? ` stroke='black' stroke-width='${w}'` : ''}${turn ? ` transform='rotate(${turn} 24 24)'` : ''}/>`).join('')}</svg>`;

const style = document.createElement('style'); style.textContent = `[data-icon]::before { content: ''; display: inline-block; width: 1.2em; height: 1.2em; margin-right: .4em; vertical-align: -.24em; background: currentColor; -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
[data-icon][aria-label]:empty::before { margin: 0; }
i[data-icon]::before { margin: 0; }
button[data-icon] { white-space: nowrap; } @media (max-width: 480px) { .sheet .row button { padding: 0 8px; font-size: 21px; } }
#go [data-icon] { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 104px; height: 78px; font-size: 21px; line-height: 1; } #go [data-icon]::before { width: 36px; height: 36px; margin: 0; }
@media (max-height: 480px) { #go [data-icon] { flex-direction: row; gap: 8px; height: 54px; } #go [data-icon]::before { width: 28px; height: 28px; } }
${Object.keys(GLYPHS).map(n => `[data-icon="${n}"] { --glyph: url("data:image/svg+xml,${encodeURIComponent(svg(n))}"); }`).join('\n')}`; document.head.append(style);
