// Chess Quest: a full game against a robot. For now one opponent, Old Tock on easy: you are White, he makes
// mistakes a beginner can punish. The game is kept (chess:game) until it ends, so taking the headset off is fine.
//   const match = createMatch({ ...the parts play.js has..., rulesFor, apply, enter, menu });   match.open(fresh)
import { Chess } from './lib/chess.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const ROBOTS = {
  // depth: how far he looks. oops: how often he plays a clearly worse move, one that costs him between these two `slip` numbers, in hundredths of a pawn.
  // sees: how often he spots a checkmate he could give. wobble: how much he misjudges the rest. mercy: how far ahead he may get before he starts going easier on you.
  tock: { name: 'Old Tock', depth: 4, oops: 0.42, slip: [120, 950], wobble: 150, mercy: 100, sees: 0.5 },
};

// Choose a move from the engine's list, the way this robot would. lines: [{ move, cp, mate }], best first.
export function choose(robot, lines, ply, rnd = Math.random) {
  const spots = rnd() < robot.sees, all = lines.filter(l => l?.move).map(l => ({ move: l.move, v: l.mate != null ? (l.mate > 0 ? (spots ? 3000 - l.mate : 0) : -3000 - l.mate) : l.cp })); if (!all.length) return null;
  const best = Math.max(...all.map(l => l.v)), ahead = best > robot.mercy && best < 2000, opening = ply < 8;
  if (rnd() < robot.oops * (opening ? 0.3 : ahead ? 1.7 : 1)) { const worse = all.filter(l => best - l.v >= robot.slip[0] && best - l.v <= (opening ? 250 : robot.slip[1])); if (worse.length) return worse[Math.floor(rnd() * worse.length)].move; }
  const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; // roughly a bell curve, spread 1
  for (const l of all) l.n = l.v + bell() * robot.wobble; return all.sort((a, b) => b.n - a.n)[0].move;
}
// if the engine can't run on this device: take the best piece on offer, or play anything legal
export function simpleMove(game, rnd = Math.random) { const ms = game.moves({ verbose: true }); return ms.map(m => ({ m, v: (m.captured ? WORTH[m.captured] : 0) + rnd() })).sort((a, b) => b.v - a.v)[0].m.lan; }

export function createMatch({ board, ui, control, tock, sfx, engine, later, save, rulesFor, apply, enter, menu }) {
  const robot = ROBOTS.tock; let game = null, turn = 0, note = '', rules = null; // turn: goes up whenever something changes, so a late answer can tell it is late
  const wins = () => save.json('wins', {}).tock || { won: 0, lost: 0, drawn: 0 };
  const saved = () => { const m = save.json('game', null)?.moves; return Array.isArray(m) && m.length ? m : null; };
  const keep = () => save.set('game', game.isGameOver() ? null : { robot: 'tock', moves: game.history({ verbose: true }).map(m => m.lan) });
  const soon = (secs, fn) => { const t = turn; later(secs, () => { if (t === turn && game) fn(); }); };
  const points = () => { let n = 0; for (const r of game.board()) for (const q of r) if (q) n += q.color === 'w' ? WORTH[q.type] : -WORTH[q.type]; return n; };
  const tell = (m) => m.san === 'O-O' || m.san === 'O-O-O' ? 'castles' : `${NAME[m.piece]} ${m.captured ? `takes ${NAME[m.captured]} on` : 'to'} ${m.to}${m.promotion ? `, now a ${NAME[m.promotion]}` : ''}`;
  const kingOf = (c) => game.findPiece({ type: 'k', color: c })[0];
  function trail() { const m = game.history({ verbose: true }).at(-1), t = m ? [[m.from, 'last'], [m.to, 'last']] : []; if (game.inCheck()) t.push([kingOf(game.turn()), 'bad']); board.trail(t); }

  function card() {
    const mine = game.turn() === 'w', p = points(), n = game.history().length;
    ui.show({ kicker: `YOU VS ${robot.name.toUpperCase()}`, title: !mine ? `${robot.name} Is Thinking` : game.inCheck() ? 'You Are In Check' : 'Your Move', body: [note || 'You play White. White goes first.', p > 0 ? `You are ${p} ahead on pieces.` : p < 0 ? `He is ${-p} ahead on pieces.` : 'Pieces are even.'],
      buttons: [...(n > 1 || (n && mine) ? [{ label: 'Take Back', on: back }] : []), ...(n ? [{ label: 'New Game', on: sure }] : []), { label: 'Menu', on: () => menu() }] });
  }
  function sure() { // never throw a game away on one press
    const t = ++turn; control.use(null); ui.show({ kicker: 'NEW GAME', title: 'Start Over?', body: ['This game will be gone.'], buttons: [{ label: 'Keep Playing', kind: 'gold', on: () => { if (t === turn) go(); } }, { label: 'Start Over', on: () => open(true) }] });
  }
  function back() { // his last move and yours
    turn++; if (game.turn() === 'w') game.undo(); game.undo(); board.sync(game); note = ''; keep(); sfx.click(); ui.say(pick(['Rewinding. I am good at that.', 'Of course. Take another look.', 'Tick, tock, back we go.'])); go();
  }
  // whoever's turn it is, get them going
  function go() {
    turn++; trail(); if (game.isGameOver()) return over(); card();
    if (game.turn() === 'w') { control.use(rules); return; }
    control.use(null); const t = turn, fen = game.fen(), at = performance.now(), n = game.moves().length, ply = game.history().length; tock.react('think');
    engine.think(fen, { depth: robot.depth, lines: n }).then(r => choose(robot, r.lines, ply)).catch(() => null).then(move => {
      if (t !== turn) return; const wait = Math.max(0.05, 1.1 + Math.random() * 0.8 - (performance.now() - at) / 1000);
      soon(wait, () => { let m; try { m = apply(game, move || simpleMove(game)); } catch (e) { m = apply(game, simpleMove(game)); } tock.react('reach', m.to); note = `${robot.name}: ${tell(m)}.`; keep(); comment(m); turn++; soon(0.45, go); });
    });
  }
  function comment(m) {
    if (game.isGameOver()) return; if (game.inCheck()) ui.say('Check. Mind your king.');
    else if (m.captured) ui.say(pick([`I will take that ${NAME[m.captured]}, thank you.`, `Your ${NAME[m.captured]} was very tempting.`, 'Snip, snap.']));
    else ui.say(Math.random() < 0.3 ? pick(['Your move. No rush.', 'Hmm. My gears like this one.', 'What will you do about that?', 'Take your time. I have plenty.']) : '');
  }
  function over() {
    control.use(null); const mate = game.isCheckmate(), won = mate && game.turn() === 'b', w = { ...wins() }; w[won ? 'won' : mate ? 'lost' : 'drawn']++; save.set('wins', { ...save.json('wins', {}), tock: w }); save.set('game', null);
    const why = game.isStalemate() ? 'Stalemate: no legal move, but no check.' : game.isThreefoldRepetition() ? 'The same position came up three times.' : 'Nobody can win from here.';
    if (won) { sfx.win(); tock.react('cheer'); ui.say(pick(['Checkmate! You have unwound me. Well played!', 'Checkmate! My springs are ringing. Bravo!'])); } else if (mate) { tock.react('nod'); ui.say('Checkmate. A good fight. Shall we wind up another?'); } else { tock.react('nod'); ui.say('A draw. We are evenly wound today.'); }
    ui.show({ kicker: `YOU VS ${robot.name.toUpperCase()}`, title: won ? 'You Won!' : mate ? 'Old Tock Wins' : 'Draw', body: [mate ? `Checkmate in ${Math.ceil(game.history().length / 2)} moves.` : why, `Won ${w.won}, lost ${w.lost}, drawn ${w.drawn}.`], buttons: [{ label: 'Play Again', kind: 'gold', on: () => open(true) }, ...(won ? [] : [{ label: 'Take Back', on: () => { const k = { ...wins() }; k[mate ? 'lost' : 'drawn']--; save.set('wins', { ...save.json('wins', {}), tock: k }); back(); } }]), { label: 'Menu', on: () => menu() }] });
  }
  function open(fresh = false) {
    enter('game'); game = new Chess(); const old = fresh ? null : saved(); note = '';
    if (old) try { for (const m of old) game.move(m); } catch (e) { game = new Chess(); }
    if (!game.history().length) save.set('game', null);
    const m = game.history({ verbose: true }).at(-1); if (m) note = `${m.color === 'w' ? 'You' : robot.name}: ${tell(m)}.`;
    board.clear(); board.sync(game); engine.start().catch(() => {});
    rules = rulesFor(game, { after(m) { control.use(null); keep(); note = `You: ${tell(m)}.`; ui.say(''); turn++; soon(0.4, go); },
      wrong(a) { tock.react('no'); ui.say(game.inCheck() ? 'Your king is in check. Move him, block it, or take the attacker.' : game.moves({ square: a }).length ? `The ${NAME[game.get(a).type]} cannot go there. Try a glowing square.` : 'That one is stuck for now. Try another piece.'); } });
    ui.say(old ? 'Welcome back. I kept the board just as it was.' : wins().won ? 'Again? Splendid. You have the White pieces.' : 'A proper game! You have the White pieces. I will go easy.'); if (!old) tock.react('nod'); go();
  }
  return { open, saved, wins, stop() { turn++; game = null; }, get game() { return game; }, get robot() { return robot; } };
}
