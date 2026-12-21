// Chess Quest: a full game against a robot. For now one opponent, Old Tock on easy: you are White, he makes
// mistakes a beginner can punish. With the coach on, he also stops you before a big mistake and says why (coach.js). The game is kept (chess:game) until it ends, so taking the headset off is fine.
//   const match = createMatch({ ...the parts play.js has..., rulesFor, apply, enter, menu });   match.open(fresh)
import { Chess } from './lib/chess.js';
import { HAND } from './tock.js';
import { judge, NAME, WORTH } from './coach.js';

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
  const robot = ROBOTS.tock; let game = null, turn = 0, note = '', rules = null, before = null; // turn: goes up whenever something changes, so a late answer can tell it is late
  const wins = () => save.json('wins', {}).tock || { won: 0, lost: 0, drawn: 0 };
  const coaching = () => save.json('coach', true) !== false, DEPTH = 9; // how far the coach looks
  const saved = () => { const m = save.json('game', null)?.moves; return Array.isArray(m) && m.length ? m : null; };
  const keep = () => save.set('game', game.isGameOver() ? null : { robot: 'tock', moves: game.history({ verbose: true }).map(m => m.lan) });
  const soon = (secs, fn) => { const t = turn; later(secs, () => { if (t === turn && game) fn(); }); };
  const points = () => { let n = 0; for (const r of game.board()) for (const q of r) if (q) n += q.color === 'w' ? WORTH[q.type] : -WORTH[q.type]; return n; };
  const tell = (m) => m.san === 'O-O' || m.san === 'O-O-O' ? 'castles' : `${NAME[m.piece]} ${m.captured ? `takes ${NAME[m.captured]} on` : 'to'} ${m.to}${m.promotion ? `, now a ${NAME[m.promotion]}` : ''}`;
  const kingOf = (c) => game.findPiece({ type: 'k', color: c })[0];
  function trail(more = []) { const m = game.history({ verbose: true }).at(-1), t = m ? [[m.from, 'last'], [m.to, 'last']] : []; if (game.inCheck()) t.push([kingOf(game.turn()), 'bad']); board.trail([...t, ...more]); }

  // Hint: first which piece, then where. Asked of the engine only when you want it.
  let tips = 0, asked = null;
  function hint() {
    const t = turn; tock.react('think'); asked ||= before || look(game.fen());
    asked.then(a => { if (t !== turn || !game) return; const b = a?.r.best; if (!b) { asked = null; ui.say('Hmm. No idea just yet.'); return; } const nm = NAME[game.get(b.slice(0, 2)).type];
      if (++tips === 1) ui.say(`I like your ${nm} on ${b.slice(0, 2)}. Where could it go?`); else ui.say(`Try your ${nm} to ${b.slice(2, 4)}.`); trail([[b.slice(0, 2), 'good'], ...(tips > 1 ? [[b.slice(2, 4), 'good']] : [])]); if (tips === 1) card(); });
  }
  function card() {
    const mine = game.turn() === 'w', p = points(), n = game.history().length;
    ui.show({ kicker: `YOU VS ${robot.name.toUpperCase()}`, title: !mine ? `${robot.name} Is Thinking` : game.inCheck() ? 'You Are In Check' : 'Your Move', body: [note || 'You play White. White goes first.', p > 0 ? `You are ${p} ahead on pieces.` : p < 0 ? `He is ${-p} ahead on pieces.` : 'Pieces are even.'],
      buttons: [...(mine && !game.isGameOver() ? [{ label: tips ? 'Show Me' : 'Hint', kind: 'gold', on: hint }] : []), ...(n > 1 || (n && mine) ? [{ label: 'Take Back', on: back }] : []), ...(n ? [{ label: 'New Game', on: sure }] : []), { label: coaching() ? 'Coach Off' : 'Coach On', on: () => { save.set('coach', !coaching()); sfx.click(); ui.say(coaching() ? 'I will speak up before a big mistake.' : 'Not a word from me, then. Good luck.'); if (mine) { before = coaching() ? look(game.fen()) : null; } card(); } }, { label: 'Menu', on: () => menu() }] });
  }
  function sure() { // never throw a game away on one press
    const t = ++turn; control.use(null); ui.show({ kicker: 'NEW GAME', title: 'Start Over?', body: ['This game will be gone.'], buttons: [{ label: 'Keep Playing', kind: 'gold', on: () => { if (t === turn) go(); } }, { label: 'Start Over', on: () => open(true) }] });
  }
  function back() { // his last move and yours
    turn++; if (game.turn() === 'w') game.undo(); game.undo(); board.sync(game); note = ''; keep(); sfx.click(); ui.say(pick(['Rewinding. I am good at that.', 'Of course. Take another look.', 'Tick, tock, back we go.'])); go();
  }
  // whoever's turn it is, get them going
  function go() {
    turn++; tips = 0; asked = null; trail(); if (game.isGameOver()) return over(); card();
    if (game.turn() === 'w') { before = coaching() ? look(game.fen()) : null; control.use(rules); return; } // he studies your position while you do
    control.use(null); const t = turn, fen = game.fen(), at = performance.now(), n = game.moves().length, ply = game.history().length; tock.react('think');
    engine.think(fen, { depth: robot.depth, lines: n }).then(r => choose(robot, r.lines, ply)).catch(() => null).then(move => {
      if (t !== turn) return; const wait = Math.max(0.05, 0.9 + Math.random() * 0.7 - (performance.now() - at) / 1000);
      soon(wait, () => { let m; try { m = apply(game, move || simpleMove(game), false, true); } catch (e) { m = apply(game, simpleMove(game), false, true); } note = `${robot.name}: ${tell(m)}.`; keep(); comment(m); turn++; soon(HAND.done, go); });
    });
  }
  const look = (fen) => engine.think(fen, { depth: DEPTH, lines: 1 }).then(r => ({ fen, r })).catch(() => null);
  // your move is on the board: say something useful about it, or hold everything if it is a big mistake
  async function weigh(m) {
    const t = turn, seen = before, fen = game.fen(), on = () => { if (t === turn && game) { turn++; soon(0.4, go); } };
    if (!seen || game.isCheckmate()) return on();
    const [a, b] = await Promise.all([seen, game.isGameOver() ? { r: { lines: [] } } : look(fen)]); if (t !== turn || !game) return; if (!a || !b || a.fen !== m.before) return on();
    const j = judge(a.fen, m.lan, a.r, b.r); api.last = j;
    if (j.grade !== 'blunder') { if ((j.grade === 'best' || j.grade === 'good') && j.why) { tock.react('nod'); ui.say(j.why); } else if (j.grade === 'best' && Math.random() < 0.25) ui.say(pick(['Precisely the move I feared.', 'Oh, that is a good one.', 'Tidy.'])); return on(); }
    turn++; tock.react('no'); sfx.no(); ui.say('Wait. Are you sure about that one?');
    ui.show({ kicker: `COACH ${robot.name.toUpperCase()}`, title: 'Look Again', body: [j.why], buttons: [{ label: 'Take Back', kind: 'gold', on: () => { game.undo(); board.sync(game); note = ''; keep(); ui.say('Good. Take another look.'); go(); } }, { label: 'Keep It', on: () => { ui.say('As you wish.'); go(); } }] });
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
    rules = rulesFor(game, { after(m) { control.use(null); keep(); note = `You: ${tell(m)}.`; ui.say(''); turn++; weigh(m); },
      wrong(a) { tock.react('no'); ui.say(game.inCheck() ? 'Your king is in check. Move him, block it, or take the attacker.' : game.moves({ square: a }).length ? `The ${NAME[game.get(a).type]} cannot go there. Try a glowing square.` : 'That one is stuck for now. Try another piece.'); } });
    ui.say(old ? 'Welcome back. I kept the board just as it was.' : wins().won ? 'Again? Splendid. You have the White pieces.' : 'A proper game! You have the White pieces. I will go easy.'); if (!old) tock.react('nod'); go();
  }
  const api = { last: null, open, saved, wins, stop() { turn++; game = null; }, get game() { return game; }, get robot() { return robot; } }; return api;
}
