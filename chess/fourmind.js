// Chess With Old Tock: the rules of Four In A Row and how Old Tock plays it. No pictures in here, so it can be tested alone.
// A grid is 42 numbers, column by column from the bottom: grid[col * 6 + row] = 0 empty, 1 you, 2 Old Tock.
//   landing(g, col) -> row or -1    lines(g) -> { who, cells } or null    best(g, who, depth) -> col    choose(g, level) -> col
export const COLS = 7, ROWS = 6, CELLS = COLS * ROWS;
export const landing = (g, c) => { for (let r = 0; r < ROWS; r++) if (!g[c * ROWS + r]) return r; return -1; };

const LINES = []; // every four cells in a row there are: 69 of them
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const C = c + dc * 3, R = r + dr * 3; if (C < COLS && R >= 0 && R < ROWS) LINES.push([0, 1, 2, 3].map(i => (c + dc * i) * ROWS + r + dr * i)); }
const THROUGH = Array.from({ length: CELLS }, (_, i) => LINES.filter(l => l.includes(i))), ORDER = [3, 2, 4, 1, 5, 0, 6]; // the middle is worth most, so look there first

// four in a row on the board, if there is one: every cell that belongs to it (one disc can finish two at once)
export function lines(g) { const won = LINES.filter(([a, b, c, d]) => g[a] && g[a] === g[b] && g[a] === g[c] && g[a] === g[d]); return won.length ? { who: g[won[0][0]], cells: [...new Set(won.flat())] } : null; }
const makes = (g, i, who) => THROUGH[i].some(l => l.every(k => k === i || g[k] === who));
export const wins = (g, who) => ORDER.filter(c => { const r = landing(g, c); return r >= 0 && makes(g, c * ROWS + r, who); }); // the columns that win at once

const WORTH = [0, 1, 6, 30];
function judge(g, who) { let v = 0; for (const l of LINES) { let a = 0, b = 0; for (const i of l) if (g[i]) g[i] === who ? a++ : b++; if (!b) v += WORTH[a]; else if (!a) v -= WORTH[b]; } return v; }
function search(g, who, depth, lo, hi) { // how good this is for whoever moves next
  let open = false; for (const c of ORDER) { const r = landing(g, c); if (r < 0) continue; open = true; if (makes(g, c * ROWS + r, who)) return 10000 + depth; } if (!open) return 0; if (depth <= 0) return judge(g, who);
  for (const c of ORDER) { const r = landing(g, c); if (r < 0) continue; const i = c * ROWS + r; g[i] = who; const v = -search(g, 3 - who, depth - 1, -hi, -lo); g[i] = 0; if (v > lo) lo = v; if (lo >= hi) break; } return lo;
}
export function best(grid, who, depth, rnd = Math.random) {
  const g = [...grid], now = wins(g, who); if (now.length) return now[0]; let top = -1e9, out = [];
  for (const c of ORDER) { const r = landing(g, c); if (r < 0) continue; const i = c * ROWS + r; g[i] = who; const v = lines(g) ? 1e5 : -search(g, 3 - who, depth - 1, -1e9, 1 - top); g[i] = 0; if (v > top) { top = v; out = [c]; } else if (v === top) out.push(c); } return out[Math.floor(rnd() * out.length)] ?? -1;
}

// how tightly he is wound: [how far ahead he looks, how often he doesn't notice that you are about to win, how often he plays anywhere].
// He is wound one turn tighter each time you beat him and one looser each time he wins, so it stays a close fight (four.js)
export const WOUND = [[1, 0.6, 0.35], [2, 0.4, 0.22], [2, 0.22, 0.12], [3, 0.1, 0.07], [4, 0.04, 0.03], [5, 0, 0]];
export function choose(g, level, rnd = Math.random) {
  const [depth, blind, wander] = WOUND[Math.max(0, Math.min(WOUND.length - 1, level))], can = ORDER.filter(c => landing(g, c) >= 0), mine = wins(g, 2), yours = wins(g, 1);
  if (mine.length) return mine[0]; if (yours.length) { if (rnd() >= blind) return yours[0]; const other = can.filter(c => !yours.includes(c)); return other.length ? other[Math.floor(rnd() * other.length)] : yours[0]; }
  if (rnd() < wander) return can[Math.floor(rnd() * can.length)]; return best(g, 2, depth, rnd);
}
