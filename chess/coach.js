// Chess Quest: Old Tock's judgement. The engine says how good a move was; the code here finds a reason a kid can use.
// Only things checked on the board are said, so he is never confidently wrong.
//   judge(fen, lan, before, after) -> { grade: 'mate' | 'best' | 'good' | 'ok' | 'slip' | 'blunder', loss, why }
//   before / after: engine answers ({ best, lines }) for the position before the move and after it
import { Chess } from './lib/chess.js';

export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const value = (l) => !l ? 0 : l.mate != null ? (l.mate > 0 ? 3000 - l.mate * 10 : -3000 - l.mate * 10) : Math.max(-2000, Math.min(2000, l.cp));
const pieces = (g, color) => g.board().flat().filter(q => q && q.color === color);

// what does the piece that just landed on `sq` attack that matters? (the king, something worth more, or something unguarded)
function targets(g, sq) {
  const me = g.get(sq), them = me.color === 'w' ? 'b' : 'w';
  return pieces(g, them).filter(q => q.type !== 'p' && g.attackers(q.square, me.color).includes(sq) && (q.type === 'k' || WORTH[q.type] > WORTH[me.type] || !g.attackers(q.square, them).length)).sort((a, b) => (b.type === 'k') - (a.type === 'k') || WORTH[b.type] - WORTH[a.type]);
}
const safe = (g, m) => !g.moves({ verbose: true }).some(x => x.to === m.to); // after m: nobody can legally take the piece that moved
const both = (t) => t[0].type === t[1].type ? `both ${NAME[t[0].type]}s` : `the ${NAME[t[0].type]} and the ${NAME[t[1].type]}`;

function whyBad(g, before, after, was) { // g: after the move, the other side to answer
  const They = g.turn() === 'w' ? 'White' : 'Black';
  const top = after.lines[0], had = before.lines[0], r = (() => { try { return g.move(after.best); } catch (e) { return null; } })();
  if (r && g.isCheckmate()) return `${They}'s ${NAME[r.piece]} can go to ${r.to}, and that is checkmate.`;
  if (had?.mate === 1) return 'You have checkmate in one here. Can you see it?';
  if (r?.captured && (safe(g, r) || WORTH[r.captured] > WORTH[r.piece])) return `${They}'s ${NAME[r.piece]} can take your *${NAME[r.captured]} on ${r.to}*.`;
  if (r && safe(g, r)) { const t = targets(g, r.to); if (t.length > 1) return `${They}'s ${NAME[r.piece]} can go to ${r.to} and attack ${both(t)} at once.`; }
  if (top?.mate > 0) return 'Your king would be in real trouble.';
  const h = new Chess(was); let b = null; try { b = h.move(before.best); } catch (e) {}
  if (b?.captured && WORTH[b.captured] >= 3 && safe(h, b)) return `There is a free *${NAME[b.captured]} on ${b.to}*.`;
  return 'There is a much stronger move here.';
}
function whyGood(g, m) { // only when there is something to point at
  if (m.captured && WORTH[m.captured] >= 3 && safe(g, m)) return `Nobody was guarding that ${NAME[m.captured]}.`;
  if (safe(g, m)) { const t = targets(g, m.to); if (t.length > 1) return `Your ${NAME[m.piece]} attacks ${both(t)} at once. That is a fork.`; }
  return '';
}
export function judge(fen, lan, before, after) {
  const g = new Chess(fen), m = g.move(lan); if (g.isCheckmate()) return { grade: 'mate', loss: 0, why: '' };
  if (g.isGameOver()) { const loss = Math.max(0, value(before.lines[0])); return loss > 300 ? { grade: 'blunder', loss, why: 'That ends the game in a draw, and you are winning.' } : { grade: 'ok', loss, why: '' }; }
  const best = value(before.lines[0]), now = -value(after.lines[0]), loss = Math.max(0, best - now), same = before.best === lan;
  if (same || loss < 60) return { grade: same ? 'best' : 'good', loss, why: whyGood(g, m) };
  // still winning easily, or already lost: not worth stopping for
  if (loss < 150 || now > 600 || best < -900) return { grade: 'ok', loss, why: '' };
  return { grade: loss < 300 ? 'slip' : 'blunder', loss, why: whyBad(g, before, after, fen) };
}
