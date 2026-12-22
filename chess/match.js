// Chess Quest: a full game against a robot. You are White. The robots are a ladder (robots.js): Old Tock on easy first, and beating
// one lets you meet the next. Each picks its moves the way brain.js says. With the coach on, Old Tock also stops you before a big
// mistake and says why (coach.js). The game is kept (chess:game) until it ends, so taking the headset off is fine. Afterwards: review.js.
//   const match = createMatch({ ...the parts play.js has..., rulesFor, apply, enter, menu });   match.pick()   match.open(fresh, 'pip')
import { Chess } from './lib/chess.js';
import { HAND } from './tock.js';
import { judge, NAME, WORTH } from './coach.js';
import { ROBOTS, LADDER } from './robots.js';
import { pickMove } from './brain.js';
import { createReview, tell } from './review.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)], TOCK = ROBOTS.tock.name;
// if the engine can't run on this device: take the best piece on offer, or play anything legal
export function simpleMove(game, rnd = Math.random) { const ms = game.moves({ verbose: true }); return ms.map(m => ({ m, v: (m.captured ? WORTH[m.captured] : 0) + rnd() })).sort((a, b) => b.v - a.v)[0].m.lan; }

export function createMatch({ board, ui, control, tock, sfx, engine, later, save, rulesFor, apply, enter, menu, closer, inVR }) {
  let id = 'tock', robot = ROBOTS.tock; const seen = new Map(); // seen: what the engine said about each position of this game, for the review
  let game = null, turn = 0, note = '', rules = null, before = null; // turn: goes up whenever something changes, so a late answer can tell it is late
  const wins = (who = id) => ({ won: 0, lost: 0, drawn: 0, ...save.json('wins', {})[who] }), open_ = (i) => i <= 0 || !save.writing || wins(LADDER[i - 1]).won > 0; // beat one robot to meet the next (test links: all of them)
  const coaching = () => save.json('coach', true) !== false, DEPTH = 9; // how far the coach looks
  const saved = () => { const m = save.json('game', null)?.moves; return Array.isArray(m) && m.length ? m : null; }, savedRobot = () => { const r = save.json('game', null)?.robot; return saved() && ROBOTS[r] ? r : null; };
  const keep = () => save.set('game', game.isGameOver() ? null : { robot: id, moves: game.history({ verbose: true }).map(m => m.lan) });
  const soon = (secs, fn) => { const t = turn; later(secs, () => { if (t === turn && game) fn(); }); };
  const points = () => { let n = 0; for (const r of game.board()) for (const q of r) if (q) n += q.color === 'w' ? WORTH[q.type] : -WORTH[q.type]; return n; };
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
    ui.show({ kicker: `YOU VS ${robot.name.toUpperCase()}`, title: !mine ? `${robot.name} Is Thinking` : game.inCheck() ? 'You Are In Check' : 'Your Move', body: [note || 'You play White. White goes first.', p > 0 ? `You are ${p} ahead on pieces.` : p < 0 ? `He is ${-p} ahead on pieces.` : 'Pieces are even.'].slice(0, inVR() ? 2 : 1), lead: p,
      buttons: [...(mine && !game.isGameOver() ? [{ label: tips ? 'Show Me' : 'Hint', kind: 'gold', on: hint }] : []), ...(n > 1 || (n && mine) ? [{ label: 'Take Back', on: back }] : []), ...(!inVR() ? [] : [...(n ? [{ label: 'New Game', on: sure }] : []), { label: coaching() ? 'Coach Off' : 'Coach On', on: () => { save.set('coach', !coaching()); sfx.click(); ui.say(coaching() ? 'I will speak up before a big mistake.' : 'Not a word from me, then. Good luck.'); if (mine) { before = coaching() ? look(game.fen()) : null; } card(); } }]), { label: 'Menu', on: () => menu() }] });
  }
  function renew() { // New Game on the menu, on a screen
    const r = savedRobot(); if (!r) return ladder(); ui.show({ kicker: 'NEW GAME', title: 'Start Over?', body: [`Your game with ${ROBOTS[r].name} will be gone.`], buttons: [{ label: 'Keep Playing', kind: 'gold', on: () => open(false, r) }, { label: 'Start Over', on: () => open(true, r) }, { label: 'Pick A Robot', icon: 'tock', on: ladder }, { label: 'Menu', on: () => menu() }] });
  }
  function sure() { // never throw a game away on one press
    const t = ++turn; control.use(null); ui.show({ kicker: 'NEW GAME', title: 'Start Over?', body: ['This game will be gone.'], buttons: [{ label: 'Keep Playing', kind: 'gold', on: () => { if (t === turn) go(); } }, { label: 'Start Over', on: () => open(true, id) }] });
  }
  function back() { // his last move and yours
    turn++; if (game.turn() === 'w') game.undo(); game.undo(); board.sync(game); note = ''; keep(); sfx.click(); ui.say(pick(['Rewinding. I am good at that.', 'Of course. Take another look.', 'Tick, tock, back we go.'])); go();
  }
  // whoever's turn it is, get them going
  function go() {
    turn++; tips = 0; asked = null; trail(); if (game.isGameOver()) return over(); card();
    if (game.turn() === 'w') { before = coaching() ? look(game.fen()) : null; control.use(rules); return; } // he studies your position while you do
    control.use(null); const t = turn, fen = game.fen(), at = performance.now(), n = game.moves().length, ply = game.history().length; tock.react('think');
    engine.think(fen, { depth: robot.depth, lines: n }).then(r => pickMove(robot, fen, r.lines, { ply, last: game?.history({ verbose: true }).at(-1)?.lan })?.move).catch(() => null).then(move => {
      if (t !== turn) return; const wait = Math.max(0.05, 0.9 + Math.random() * 0.7 - (performance.now() - at) / 1000);
      soon(wait, () => { let m; try { m = apply(game, move || simpleMove(game), false, true); } catch (e) { m = apply(game, simpleMove(game), false, true); } note = `${robot.name}: ${tell(m)}.`; keep(); comment(m); turn++; soon(HAND.done, go); });
    });
  }
  const look = (fen) => engine.think(fen, { depth: DEPTH, lines: 1 }).then(r => { seen.set(fen, r); return { fen, r }; }).catch(() => null);
  // your move is on the board: say something useful about it, or hold everything if it is a big mistake
  async function weigh(m) {
    const t = turn, seen = before, fen = game.fen(), on = () => { if (t === turn && game) { turn++; soon(0.4, go); } };
    if (!seen || game.isCheckmate()) return on();
    const [a, b] = await Promise.all([seen, game.isGameOver() ? { r: { lines: [] } } : look(fen)]); if (t !== turn || !game) return; if (!a || !b || a.fen !== m.before) return on();
    const j = judge(a.fen, m.lan, a.r, b.r); api.last = j;
    if (j.grade !== 'blunder') { if ((j.grade === 'best' || j.grade === 'good') && j.why) { tock.react('nod'); ui.say(j.why); } else if (j.grade === 'best' && Math.random() < 0.25) ui.say(pick(['Precisely the move I feared.', 'Oh, that is a good one.', 'Tidy.'])); return on(); }
    turn++; tock.react('no'); sfx.no(); ui.say('Wait. Are you sure about that one?');
    ui.show({ kicker: `COACH ${TOCK.toUpperCase()}`, title: 'Look Again', body: [j.why], buttons: [{ label: 'Take Back', kind: 'gold', on: () => { game.undo(); board.sync(game); note = ''; keep(); ui.say('Good. Take another look.'); go(); } }, { label: 'Keep It', on: () => { ui.say('As you wish.'); go(); } }] });
  }
  function comment(m) {
    const say = robot.say; if (game.isGameOver()) return; if (game.inCheck()) ui.say(say.check);
    else if (m.captured) ui.say(pick(say.take).replace('{x}', NAME[m.captured]));
    else ui.say(Math.random() < 0.3 ? pick(say.idle) : '');
  }
  const count = (kind, by) => { const w = wins(); w[kind] += by; save.set('wins', { ...save.json('wins', {}), [id]: w }); return w; };
  function over() {
    control.use(null); const mate = game.isCheckmate(), won = mate && game.turn() === 'b', kind = won ? 'won' : mate ? 'lost' : 'drawn', first = won && !wins().won, w = count(kind, 1), next = LADDER[LADDER.indexOf(id) + 1], say = robot.say; save.set('game', null);
    const moves = game.history({ verbose: true }).map(m => m.lan), rec = { robot: id, moves, result: kind }; save.set('review', rec);
    const why = game.isStalemate() ? 'Stalemate: no legal move, but no check.' : game.isThreefoldRepetition() ? 'The same position came up three times.' : 'Nobody can win from here.';
    if (won) { sfx.win(); tock.react('cheer'); ui.say(pick(say.beaten)); } else { tock.react('nod'); ui.say(mate ? say.wins : say.draw); }
    ui.show({ kicker: `YOU VS ${robot.name.toUpperCase()}`, title: won ? 'You Won!' : mate ? `${robot.name} Wins` : 'Draw', body: [mate ? `Checkmate in ${Math.ceil(moves.length / 2)} moves.` : why, first && next ? `${ROBOTS[next].name} is ready to play you now.` : first ? 'You have beaten every robot!' : `Won ${w.won}, lost ${w.lost}, drawn ${w.drawn}.`],
      buttons: [{ label: 'Review Game', kind: 'gold', icon: 'chat', on: () => review.open(rec, seen) }, ...(won && next ? [{ label: `Next: ${ROBOTS[next].name}`, kind: first ? 'gold' : 'blue', on: () => open(true, next) }] : []), { label: 'Play Again', kind: won && first && next ? 'blue' : 'gold', on: () => open(true, id) },
        ...(won ? [] : [{ label: 'Take Back', on: () => { count(kind, -1); save.set('review', null); back(); } }]), { label: 'Menu', on: () => menu() }] });
  }
  // the ladder: every robot, with the ones you have not reached yet greyed out
  function ladder() {
    enter('ladder'); const at = LADDER.findLastIndex((_, i) => open_(i)), going = savedRobot();
    ui.show({ kicker: 'PLAY A GAME', title: 'Pick A Robot', body: [going ? `Your game with ${ROBOTS[going].name} is waiting.` : at ? 'Beat a robot to meet the next one.' : 'Beat Old Tock to meet the next robot.'],
      tiles: LADDER.map((r, i) => { const R = ROBOTS[r], ok = open_(i), w = wins(r); return { label: R.name, sub: !ok ? `Beat ${ROBOTS[LADDER[i - 1]].name}` : r === going ? 'Continue' : R.tag, icon: 'tock', tick: w.won > 0, kind: r === going || (!going && i === at) ? 'gold' : 'blue', on: ok ? () => (going && r !== going ? swap(r, going) : open(false, r)) : null }; }),
      buttons: [{ label: 'Menu', on: () => menu() }] });
    ui.say(going ? 'One game at a time. That is the rule of the hall.' : at ? 'Who shall it be?' : 'Start with me. I will go easy.');
  }
  function swap(r, going) { // never throw a game away on one press
    ui.show({ kicker: 'PLAY A GAME', title: 'Leave Your Game?', body: [`Your game with ${ROBOTS[going].name} will be gone.`], buttons: [{ label: `Continue With ${ROBOTS[going].name}`, kind: 'gold', on: () => open(false, going) }, { label: `Play ${ROBOTS[r].name}`, on: () => open(true, r) }, { label: 'Back', on: ladder }] });
  }
  function open(fresh = false, who = null) {
    enter('game'); game = new Chess(); const old = fresh ? null : saved(); note = ''; id = (!fresh && savedRobot()) || (ROBOTS[who] ? who : 'tock'); robot = ROBOTS[id]; seen.clear(); tock.wear?.(id);
    if (old) try { for (const m of old) game.move(m); } catch (e) { game = new Chess(); }
    if (!game.history().length) save.set('game', null);
    const m = game.history({ verbose: true }).at(-1); if (m) note = `${m.color === 'w' ? 'You' : robot.name}: ${tell(m)}.`;
    board.clear(); board.sync(game); engine.start().catch(() => {});
    rules = rulesFor(game, { after(m) { control.use(null); keep(); note = `You: ${tell(m)}.`; ui.say(''); turn++; weigh(m); },
      wrong(a) { tock.react('no'); ui.say(game.inCheck() ? 'Your king is in check. Move him, block it, or take the attacker.' : game.moves({ square: a }).length ? `The ${NAME[game.get(a).type]} cannot go there. Try a glowing square.` : 'That one is stuck for now. Try another piece.'); } });
    ui.say(old ? 'Welcome back. I kept the board just as it was.' : wins().won ? robot.say.again : robot.say.hello); if (!old) tock.react('nod'); go();
  }
  const review = createReview({ board, ui, tock, sfx, engine, save, enter, menu, closer, again: (r) => open(true, r) });
  const api = { last: null, open, pick: ladder, renew, review, saved, savedRobot, wins, unlocked: () => LADDER.filter((_, i) => open_(i)), stop() { turn++; game = null; review.stop(); tock.wear?.('tock'); }, get game() { return game; }, get robot() { return robot; }, get id() { return id; } }; return api;
}
