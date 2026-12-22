// Plays Old Tock's levels against each other (and against Stockfish at a set rating) to measure the ladder.
//   node tools/chess-ladder/play.mjs 1 2 40        40 games, colours swapped every game
// Players: a level, 1 to 6 (chess/levels.js), `old` (Old Tock's first move picker, kept here to compare) or `sf1500` (Stockfish held to that rating).
// Prints the score, and for each level how many pawns a move costs on average and how often it blunders (3 pawns or more).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../../chess/lib/chess.js';
import { pickMove } from '../../chess/brain.js';
import { LEVELS, LADDER } from '../../chess/levels.js';

const [a = '1', b = '2', N = '20'] = process.argv.slice(2), [A, B] = [a, b].map(x => LADDER[x - 1] || x), SF = fileURLToPath(new URL('../../chess/lib/stockfish/stockfish-19-lite-single.js', import.meta.url));
if (process.env.TUNE) for (const [id, o] of Object.entries(JSON.parse(process.env.TUNE))) Object.assign(LEVELS[id] ||= {}, o); // try other settings: TUNE='{"tock":{"blind":1.5}}'
const sf = spawn(process.execPath, [SF]); let buf = '', waiting = null, lines = [];
sf.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const s = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
  const m = s.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/); if (m) lines[m[1] - 1] = { move: m[4].split(' ')[0], cp: m[2] === 'cp' ? +m[3] : null, mate: m[2] === 'mate' ? +m[3] : null, pv: m[4].split(' ') };
  if (waiting && s.startsWith(waiting.until)) { const w = waiting; waiting = null; w.ok(s); } } });
const ask = (cmd, until) => new Promise(ok => { waiting = { until, ok }; sf.stdin.write(cmd + '\n'); }), tell = (cmd) => sf.stdin.write(cmd + '\n');
async function think(fen, depth, n) { tell(`setoption name MultiPV value ${n}`); tell(`position fen ${fen}`); lines = []; await ask(`go depth ${depth}`, 'bestmove'); return lines.slice(); }

// Old Tock's first move picker (PR 140): a clearly worse move 42% of the time, picked at random
const OLD = { depth: 4, oops: 0.42, slip: [120, 950], wobble: 150, mercy: 100, sees: 0.5 };
function oldChoose(robot, lines, ply, rnd = Math.random) {
  const spots = rnd() < robot.sees, all = lines.filter(l => l?.move).map(l => ({ move: l.move, v: l.mate != null ? (l.mate > 0 ? (spots ? 3000 - l.mate : 0) : -3000 - l.mate) : l.cp })); if (!all.length) return null;
  const best = Math.max(...all.map(l => l.v)), ahead = best > robot.mercy && best < 2000, opening = ply < 8;
  if (rnd() < robot.oops * (opening ? 0.3 : ahead ? 1.7 : 1)) { const worse = all.filter(l => best - l.v >= robot.slip[0] && best - l.v <= (opening ? 250 : robot.slip[1])); if (worse.length) return worse[Math.floor(rnd() * worse.length)].move; }
  const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; for (const l of all) l.n = l.v + bell() * robot.wobble; return all.sort((a, b) => b.n - a.n)[0].move;
}
const stats = {}, note = (who, loss, missed) => { const s = stats[who] ||= { n: 0, loss: 0, blunders: 0, danger: 0, chance: 0, mate: 0 }; s.n++; s.loss += Math.min(loss, 1000); if (loss >= 300) s.blunders++; if (missed) s[missed]++; };
const val = (l) => l.mate != null ? (l.mate > 0 ? 3000 - l.mate * 10 : -3000 - l.mate * 10) : l.cp;
async function move(who, g, last) {
  const fen = g.fen(), n = g.moves().length, ply = g.history().length;
  if (who.startsWith('sf')) { tell('setoption name UCI_LimitStrength value true'); tell(`setoption name UCI_Elo value ${who.slice(2)}`); tell('setoption name MultiPV value 1'); tell(`position fen ${fen}`); const s = await ask('go movetime 60', 'bestmove'); tell('setoption name UCI_LimitStrength value false'); return s.split(' ')[1]; }
  if (who === 'old') { const ls = await think(fen, OLD.depth, n), mv = oldChoose(OLD, ls, ply), best = Math.max(...ls.map(val)); note(who, best - val(ls.find(l => l.move === mv)), ''); return mv; }
  const r = pickMove(LEVELS[who], fen, await think(fen, LEVELS[who].depth, n), { ply, last }); note(who, r.loss, r.missed); return r.move;
}
const score = { [A]: 0, [B]: 0 }; let draws = 0, plies = 0, cut = 0;
await ask('uci', 'uciok');
for (let k = 0; k < +N; k++) {
  const g = new Chess(), white = k % 2 ? B : A, black = k % 2 ? A : B; let last = null; tell('ucinewgame');
  while (!g.isGameOver() && g.history().length < 240) { const mv = await move(g.turn() === 'w' ? white : black, g, last); g.move(mv); last = mv; }
  plies += g.history().length; let win = null;
  if (g.isCheckmate()) win = g.turn() === 'w' ? black : white;
  else if (!g.isGameOver()) { cut++; const ls = await think(g.fen(), 8, 1), v = val(ls[0]) * (g.turn() === 'w' ? 1 : -1); if (Math.abs(v) > 300) win = v > 0 ? white : black; }
  if (win) score[win]++; else draws++;
  process.stderr.write(win ? (win === A ? 'A' : 'B') : '=');
}
const pts = score[A] + draws / 2, pct = pts / +N, elo = pct <= 0 || pct >= 1 ? (pct ? '+800 or more' : '-800 or less') : Math.round(-400 * Math.log10(1 / pct - 1));
console.log(`\n${A} ${score[A]}, ${B} ${score[B]}, drawn ${draws} (${cut} stopped at 240 half-moves). ${A} scores ${(pct * 100).toFixed(0)}%, about ${elo} Elo against ${B}. ${Math.round(plies / N / 2)} moves a game.`);
for (const [who, s] of Object.entries(stats)) console.log(`  ${who}: ${(s.loss / s.n / 100).toFixed(2)} pawns lost a move, blunders ${(s.blunders / s.n * 100).toFixed(1)}% of moves, overlooked: ${s.danger} dangers, ${s.chance} chances, ${s.mate} mates in one, in ${s.n} moves`);
sf.kill();
