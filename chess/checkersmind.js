// Chess With Old Tock: the rules of checkers and how Old Tock plays it. No pictures in here, so it can be tested alone.
// A board is 64 numbers, square = file + row * 8 (0 is a1): 0 empty, 1 your man, 2 your king, -1 and -2 his. You go up, he comes down.
// The usual rules: only on dark squares, a jump has to be taken, one jump leads on to the next, and a man that reaches the far row is crowned and stops there.
//   moves(g, who) -> [{ path: [from, ..., to], takes: [squares] }]    play(g, move) -> the board after it    choose(g, level) -> his move
export const NAME = (i) => 'abcdefgh'[i % 8] + (1 + (i >> 3)), INDEX = (s) => 'abcdefgh'.indexOf(s[0]) + (s[1] - 1) * 8;
export const start = () => Array.from({ length: 64 }, (_, i) => { const r = i >> 3; return (i % 8 + r) % 2 ? 0 : r < 3 ? 1 : r > 4 ? -1 : 0; });
const far = (i, who) => (i >> 3) === (who > 0 ? 7 : 0), step = (i, df, dr) => { const f = i % 8 + df, r = (i >> 3) + dr; return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : f + r * 8; };
const WAYS = (p) => (Math.abs(p) === 2 ? [1, -1] : [Math.sign(p)]).flatMap(dr => [[-1, dr], [1, dr]]);

function jumps(g, i, p, path, takes, out) { // every way this piece can go on jumping from here
  let more = false; if (path.length === 1 || Math.abs(p) === 2 || !far(i, p)) for (const [f, r] of WAYS(p)) {
    const over = step(i, f, r), to = step(i, f * 2, r * 2); if (to < 0 || g[over] * p >= 0 || takes.includes(over) || (g[to] && to !== path[0])) continue;
    more = true; jumps(g, to, p, [...path, to], [...takes, over], out);
  } if (!more && takes.length) out.push({ path, takes });
}
export function moves(g, who) {
  const out = []; for (let i = 0; i < 64; i++) if (g[i] * who > 0) jumps(g, i, g[i], [i], [], out); if (out.length) return out;
  for (let i = 0; i < 64; i++) if (g[i] * who > 0) for (const [f, r] of WAYS(g[i])) { const to = step(i, f, r); if (to >= 0 && !g[to]) out.push({ path: [i, to], takes: [] }); } return out;
}
export function play(g, m) { const n = [...g], from = m.path[0], to = m.path.at(-1), p = n[from]; n[from] = 0; for (const t of m.takes) n[t] = 0; n[to] = Math.abs(p) === 1 && far(to, p) ? p * 2 : p; return n; }

function judge(g, who) { // men count 100, more as they get closer to a crown; kings 165, more in the middle; the back row is worth keeping while there are men to stop
  let v = 0, n = 0; for (let i = 0; i < 64; i++) { const p = g[i]; if (!p) continue; n++; const s = Math.sign(p), r = p > 0 ? i >> 3 : 7 - (i >> 3), f = i % 8, mid = Math.min(f, 7 - f); v += s * (Math.abs(p) === 2 ? 165 + mid * 2 + Math.min(r, 7 - r) * 2 : 100 + r * 2 + mid + (r === 0 ? 7 : 0)); }
  return (v + Math.sign(v) * (24 - n) * 2) * who; // ahead? Then swapping pieces is good
}
let seen = 0; const MOST = 6000; // positions looked at per move he thinks about: a rare wild one is cut short, so the headset never stutters
function search(g, who, depth, lo, hi) {
  const all = moves(g, who); if (!all.length) return -10000 - depth; if ((depth <= 0 || ++seen > MOST) && !all[0].takes.length) return judge(g, who); // never stop in the middle of a trade
  if (depth < -6) return judge(g, who); for (const m of all) { const v = -search(play(g, m), -who, depth - 1, -hi, -lo); if (v > lo) lo = v; if (lo >= hi) break; } return lo;
}
export function best(g, who, depth, rnd = Math.random) { let top = -1e9, out = []; const all = moves(g, who); if (all.length < 2) return all[0]; for (const m of all) { seen = 0; const v = -search(play(g, m), -who, depth - 1, -1e9, 1 - top); if (v > top) { top = v; out = [m]; } else if (v === top) out.push(m); } return out[Math.floor(rnd() * out.length)]; }

// how tightly he is wound: [how many moves ahead he looks, how often he plays the first thing he sees]. One turn tighter each time you win, one looser each time he does
export const WOUND = [[1, 0.45], [1, 0.2], [2, 0.12], [3, 0.08], [4, 0.04], [5, 0]];
export function choose(g, level, rnd = Math.random) { const [depth, wander] = WOUND[Math.max(0, Math.min(WOUND.length - 1, level))], all = moves(g, -1); return rnd() < wander ? all[Math.floor(rnd() * all.length)] : best(g, -1, depth, rnd); }
