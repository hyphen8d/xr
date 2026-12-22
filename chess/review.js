// Chess Quest: game review. After a game Old Tock winds it back and shows the moments that mattered: your biggest
// mistakes with the better move, and your best moves. He only says what coach.js can check on the board.
// The last finished game is kept (chess:review), so it can be reviewed later from the menu too.
//   const review = createReview({ ...parts..., again });   review.open(rec, seen)   rec: { robot, moves: ['e2e4', ...], side: 'w' | 'b' (none = 'w'), result: 'won' | 'lost' | 'drawn' }
//   seen: Map of position -> engine answer already worked out during the game, so the wait is short
import { Chess } from './lib/chess.js';
import { judge, NAME } from './coach.js';
import { ROBOTS } from './robots.js';

const DEPTH = 9, BAD = 4, GOOD = 2; // how far the engine looks, and how many mistakes and good moves he shows at most
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const tell = (m) => m.san === 'O-O' || m.san === 'O-O-O' ? 'castles' : `${NAME[m.piece]} ${m.captured ? `takes ${NAME[m.captured]} on` : 'to'} ${m.to}${m.promotion ? `, now a ${NAME[m.promotion]}` : ''}`;
const TITLE = { blunder: 'Big Mistake', slip: 'Slip', mate: 'Checkmate!', best: 'Great Move', good: 'Good Move' };
// one thing to remember next time, from the kind of mistake that came up
const TIPS = [[/can take your|attack .* at once/, 'Before you let go of a piece, ask: what can they do to it there?'], [/free /, 'Look at every capture before you move. Free pieces hide.'], [/checkmate/, 'Look at every check. One of them may be checkmate.'], [/draw/, 'When you are far ahead, leave their king a move.']];

// the moments worth showing, from every move you made: [{ i, m, j }] in the order they were played
export function moments(steps, evals, side = 'w') {
  const mine = steps.map((s, i) => ({ i, m: s.m, j: s.m.color === side && evals[i] && evals[i + 1] ? judge(s.fen, s.m.lan, evals[i], evals[i + 1]) : null })).filter(x => x.j);
  const bad = mine.filter(x => x.j.grade === 'blunder' || x.j.grade === 'slip').sort((a, b) => b.j.loss - a.j.loss).slice(0, BAD);
  const good = mine.filter(x => x.j.grade === 'mate' || ((x.j.grade === 'best' || x.j.grade === 'good') && x.j.why)).sort((a, b) => (b.j.grade === 'mate') - (a.j.grade === 'mate')).slice(0, GOOD);
  const n = (g) => mine.filter(x => x.j.grade === g).length;
  return { list: [...bad, ...good].sort((a, b) => a.i - b.i), moves: mine.length, best: n('best') + n('mate'), slips: n('slip'), blunders: n('blunder') };
}

export function createReview({ board, ui, tock, sfx, engine, save, enter, menu, again, closer }) {
  let run = 0;
  const last = () => { const r = save.json('review', null); return r && Array.isArray(r.moves) && r.moves.length > 1 && ROBOTS[r.robot] ? r : null; };
  const at = (steps, n) => { const g = new Chess(); for (const s of steps.slice(0, n)) g.move(s.m.lan); return g; };
  const lit = (m, kind) => board.trail([[m.from, kind], [m.to, kind]]);

  async function open(rec = last(), seen = new Map()) {
    if (!rec) return menu(); enter('review'); const my = ++run, robot = ROBOTS[rec.robot], steps = [], g = new Chess();
    try { for (const lan of rec.moves) { const fen = g.fen(); steps.push({ fen, m: g.move(lan) }); } } catch (e) { return menu(); }
    board.sit(rec.side || 'w'); board.clear(); board.sync(g); board.trail([]); tock.react('think'); ui.say('Let me wind the game back.');
    // what the engine thinks of every position, start to finish
    const fens = [...steps.map(s => s.fen), g.fen()], evals = [], wait = (i) => ui.show({ kicker: 'GAME REVIEW', title: 'Winding Back', body: [`Looking at move ${Math.ceil((i + 1) / 2)} of ${Math.ceil(steps.length / 2)}.`], dots: null, buttons: [{ label: 'Menu', on: () => menu() }] });
    for (let i = 0; i < fens.length; i++) {
      if (i === fens.length - 1 && g.isGameOver()) { evals[i] = { best: null, lines: [] }; break; }
      if (!seen.has(fens[i])) { if (i % 4 === 0 || !ui.model || ui.model.title !== 'Winding Back') wait(i); try { seen.set(fens[i], await engine.think(fens[i], { depth: DEPTH, lines: 1 })); } catch (e) {} if (my !== run) return; }
      evals[i] = seen.get(fens[i]) || null;
    }
    const M = moments(steps, evals, rec.side), L = M.list, who = robot.name, won = rec.result === 'won';
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    function summary() {
      board.sync(at(steps, steps.length)); lit(steps.at(-1).m, 'last');
      const body = [`${won ? 'You beat' : rec.result === 'lost' ? 'You lost to' : 'You drew with'} ${who} in ${count(M.moves, 'move', 'moves')}.`, `${count(M.best, 'was', 'were')} the very best move.`, M.slips + M.blunders ? `${count(M.blunders, 'big mistake', 'big mistakes')}, ${count(M.slips, 'slip', 'slips')}.` : 'No mistakes worth a mention.'];
      ui.show({ kicker: 'GAME REVIEW', title: 'How It Went', body, buttons: [...(L.length ? [{ label: 'Next', kind: 'gold', on: () => show(0) }] : []), { label: 'Play Again', kind: L.length ? 'blue' : 'gold', on: () => again(rec.robot) }, { label: 'Menu', on: () => menu() }] });
      ui.say(!L.length ? 'Nothing for me to grumble about. Like clockwork.' : M.blunders ? 'Let us wind back to the moments that mattered.' : 'Hardly a tick out of place. Here are the best bits.'); tock.react('nod');
    }
    const near = (game, back) => (closer ? [{ label: 'Look Closer', icon: 'eye', on: () => closer.open(game, back) }] : []); // stand on the board and see what attacks what (closer.js)
    const nav = (k) => [{ label: 'Next', kind: 'gold', on: () => (k + 1 < L.length ? show(k + 1) : done()) }, ...(k ? [{ label: 'Back', icon: 'back', on: () => show(k - 1) }] : []), { label: 'Menu', on: () => menu() }];
    // one moment: the board just after your move
    function show(k) {
      const x = L[k], bad = x.j.grade === 'blunder' || x.j.grade === 'slip', n = Math.floor(x.i / 2) + 1, g = at(steps, x.i + 1); board.sync(g); lit(x.m, bad ? 'bad' : 'good');
      const why = x.j.why || (x.j.grade === 'mate' ? 'The king has no way out.' : '');
      ui.show({ kicker: `GAME REVIEW: ${k + 1} OF ${L.length}`, title: `Move ${n}: ${TITLE[x.j.grade]}`, body: [`You played ${tell(x.m)}.`, why].filter(Boolean), buttons: [...(bad && evals[x.i].best ? [{ label: 'Show Better', kind: 'gold', icon: 'hint', on: () => better(k) }] : []), ...nav(k).map((b, i) => (bad && !i ? { ...b, kind: 'blue' } : b)).toSpliced(-1, 0, ...near(g, () => show(k)))] });
      if (bad) { tock.react('no'); ui.say(why); } else { tock.react('cheer'); sfx.coin?.(3); ui.say(x.j.grade === 'mate' ? 'And that was that. Beautifully done.' : pick(['I did not enjoy that one bit. Well played.', 'That is how it is done.', 'My gears skipped when you played that.'])); }
    }
    // the same moment with the move he would have played
    function better(k) {
      const x = L[k], g = at(steps, x.i); let b = null; try { b = g.move(evals[x.i].best); } catch (e) { return show(k); }
      board.sync(g); lit(b, 'good'); tock.react('nod');
      const extra = g.isCheckmate() ? 'That is checkmate.' : b.captured ? `It takes the ${NAME[b.captured]}.` : g.inCheck() ? 'It gives check.' : ''; // only what the board shows
      ui.show({ kicker: `GAME REVIEW: ${k + 1} OF ${L.length}`, title: `Move ${Math.floor(x.i / 2) + 1}: Better`, body: [`Stronger: ${tell(b)}.`, extra].filter(Boolean), buttons: [...nav(k).slice(0, 1), { label: 'Back', icon: 'back', on: () => show(k) }, { label: 'Menu', on: () => menu() }] });
      ui.say(`Your ${NAME[b.piece]} ${b.captured ? 'takes on' : 'to'} ${b.to} was stronger.`);
    }
    function done() {
      board.sync(at(steps, steps.length)); lit(steps.at(-1).m, 'last'); const whys = L.map(x => x.j.why).join(' '), tip = TIPS.find(([re]) => re.test(whys))?.[1] || 'Play it just like that again.';
      ui.show({ kicker: 'GAME REVIEW', title: 'Next Time', body: [tip], buttons: [{ label: 'Play Again', kind: 'gold', on: () => again(rec.robot) }, { label: 'Review Again', icon: 'again', on: summary }, { label: 'Menu', on: () => menu() }] });
      ui.say(won ? 'A fine game. Shall we wind up another?' : 'Every game oils the gears. Another?'); tock.react('nod');
    }
    api.at = { moments: M, summary, show, better, done }; summary();
  }
  const api = { open, last, at: null, stop() { run++; api.at = null; board.trail([]); } }; return api;
}
