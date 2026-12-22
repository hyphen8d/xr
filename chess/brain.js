// Chess Quest: how Old Tock picks his move at each level. The engine scores every legal move truthfully; the robot then looks at that
// list through its own eyes. A weak robot does not play random bad moves. It makes the mistakes people make:
//   - it overlooks an attacker (a far-away bishop more easily than a pawn next door), so a move that loses a piece looks fine
//   - it misses a quiet trick (a fork, a pin, a mate threat) much more often than a plain capture
//   - it does not always notice a free piece or a checkmate it could have itself
//   - it likes natural moves (develop, castle, grab things, give check) and misjudges the rest a little
// What it overlooks is rolled once per attacker each turn, so if it has not seen your bishop, it has not seen it for any move.
//   pickMove(robot, fen, lines, { ply, last, rnd }) -> { move, loss, missed }     lines: [{ move, cp, mate, pv }] for every legal move
//   robot: { blind, wobble, sees, greed, checks, habit, mercy } one level from levels.js
import { Chess } from './lib/chess.js';
import { WORTH } from './coach.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const value = (l) => l.mate != null ? (l.mate > 0 ? 3000 - l.mate * 10 : -3000 - l.mate * 10) : clamp(l.cp, -2000, 2000);
const far = (c) => Math.max(Math.abs(c.from.charCodeAt(0) - c.to.charCodeAt(0)), Math.abs(c.from[1] - c.to[1]));
// how plain is it that the piece on c.from can take on c.to? 1 = nobody misses it
function plain(c) { if (c.piece === 'p') return 0.95; if (c.piece === 'k') return 0.9; if (c.piece === 'n') return 0.6; const d = far(c); return d <= 1 ? 0.9 : d === 2 ? 0.75 : d === 3 ? 0.6 : 0.45; }

// everything worth knowing about one candidate move: the move, the engine's value, and the answer the engine expects
function study(fen, line) {
  const g = new Chess(fen); let m; try { m = g.move(line.move); } catch (e) { return null; }
  const c = { move: line.move, m, v: value(line), line, check: g.inCheck(), mates: g.isCheckmate(), reply: null };
  if (line.pv?.[1] && !g.isGameOver()) try { const r = g.move(line.pv[1]); c.reply = r; c.replyMates = g.isCheckmate(); c.replyCheck = g.inCheck(); c.retake = !!r.captured && g.moves({ verbose: true }).some(x => x.to === r.to); } catch (e) {}
  return c;
}
// a bad move: how easy is it to see why it is bad? -> [how plain, what you would have to notice]
function danger(c, last) {
  const r = c.reply; if (!r) return [0.5, 'draw'];
  if (c.replyMates) return [0.5, 'mate' + r.from];
  if (c.line.mate != null && c.line.mate < 0) return [0.2, 'deep'];
  if (!r.captured) return [c.replyCheck ? 0.35 : 0.22, 'trick' + r.from + r.to];
  let p = plain(r);
  if (r.to === c.m.to) p += 0.05;                               // it walked into the attack: people do look where they land
  else if (last && last.slice(2, 4) === r.from) p += 0.1;       // the attacker has only just arrived
  else p -= 0.1;                                                // something left behind, or a line opened
  if (r.captured === 'q') p += 0.1;                             // everyone watches their queen
  if (c.retake && WORTH[r.captured] <= WORTH[r.piece]) p = Math.min(p, 0.4); // it can take back, yet still comes out behind: that takes counting
  return [clamp(p, 0, 1), 'take' + r.from];
}
// a strong move: how easy is it to spot?
function chance(c, last) {
  if (c.line.mate != null && c.line.mate > 1) return [0.3, 'deep' + c.move];
  if (c.m.captured) return [last && last.slice(2, 4) === c.m.to ? 0.97 : plain(c.m), 'grab' + c.m.to]; // taking back is automatic
  return [c.check ? 0.5 : 0.3, 'idea' + c.move];
}
// moves people like to play, and moves they do not, in hundredths of a pawn
function habit(g, m, ply, robot) {
  const home = m.color === 'w' ? '1' : '8', early = ply < 20; let n = 0;
  if (m.flags.includes('k') || m.flags.includes('q')) return 45;
  if (m.piece === 'k' && !m.captured && !g.inCheck() && g.board().flat().some(q => q && q.type === 'q' && q.color !== m.color)) n -= 70; // no king walks while her queen is about
  if (!early) return n;
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === home) n += 25;
  if ((m.piece === 'n' || m.piece === 'b') && m.to[1] === home && !m.captured) n -= 20;
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] !== home && !m.captured && ply < 12) n -= 15;
  if (m.piece === 'p' && 'de'.includes(m.from[0]) && ply < 8 && Math.abs(m.to[1] - m.from[1]) === 2) n += 20;
  if (m.piece === 'n' && 'ah'.includes(m.to[0]) && !m.captured) n -= 35; // a knight on the rim is dim
  if (m.piece === 'p' && 'ah'.includes(m.from[0])) n -= 25;
  if (m.piece === 'p' && 'fg'.includes(m.from[0])) n -= 15;
  if (m.piece === 'q' && ply < 12 && !m.captured) n += robot.queen ?? -25;
  if (m.piece === 'r' && !m.captured && ply < 16) n -= 25;
  return n;
}

export function pickMove(robot, fen, lines, { ply = 20, last = null, rnd = Math.random } = {}) {
  const g = new Chess(fen), all = lines.filter(l => l?.move).map(l => study(fen, l)).filter(Boolean); if (!all.length) return null;
  const best = Math.max(...all.map(c => c.v)), calm = all.filter(c => !c.m.captured && !c.check), quiet = calm.length ? Math.max(...calm.map(c => c.v)) : best; // quiet: what an ordinary move is worth here
  const ahead = robot.mercy && best > robot.mercy[0] && best < 2000, blind = robot.blind * (ahead ? robot.mercy[1] : 1); // well ahead: it relaxes
  const rolls = {}, notices = (plainness, what, k = 1) => (rolls[what] ??= rnd()) < clamp(1 - (1 - plainness) * blind * k, 0.02, 1);
  const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7, wobble = robot.wobble * (best > 1500 ? robot.finish ?? 0.3 : ply < 10 ? 0.4 : 1); // bell: roughly a bell curve, spread 1. Steadier in the first few moves, where everyone knows what to do
  for (const c of all) {
    let p = c.v; c.missed = '';
    if (c.mates) { if (rnd() >= robot.sees) { p = quiet; c.missed = 'mate'; } }
    else if (c.v > quiet + 100) { const [pl, what] = chance(c, last); if (!notices(pl, what, 0.7)) { p = quiet; c.missed = 'chance'; } else p = Math.min(c.v, quiet + 1200); }
    else if (quiet - c.v >= 90) { const [pl, what] = danger(c, last); if (!notices(pl, what)) { p = quiet - (quiet - c.v) * 0.1; c.missed = 'danger'; } }
    if (c.m.captured && (c.missed === 'danger' || quiet - c.v < 90)) p += (robot.greed || 0) * WORTH[c.m.captured];
    if (c.check && !c.mates) p += robot.checks || 0;
    c.p = p + habit(g, c.m, ply, robot) * (robot.habit ?? 1) + bell() * wobble;
  }
  const c = all.reduce((a, b) => b.p > a.p ? b : a);
  return { move: c.move, loss: best - c.v, missed: c.missed || (all.some(x => x.v === best && x.missed) && best - c.v >= 90 ? 'chance' : '') };
}
