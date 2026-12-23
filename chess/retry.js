// Chess Quest: retry your mistakes. In the game review, a mistake is handed back as a question: the position before your
// move, and you find the better one yourself. Any strong move counts, not only the engine's favourite. A weak one plays out
// what happens next, then you try again. lessonOf() names the idea behind a mistake, so the practice afterwards matches it.
//   const retry = createRetry({ ...parts..., soon });   retry.open({ fen, pre, before, bad, kicker, title, tell, solved, next, back })
//   before: the engine's answer for fen   bad: { m, j } the move you played and what coach.js said   solved(): called when he finds it   next: the buttons after that
import { Chess } from './lib/chess.js';
import { judge, NAME, WORTH } from './coach.js';

const DEPTH = 9, pick = (a) => a[Math.floor(Math.random() * a.length)];
const other = (c) => (c === 'w' ? 'b' : 'w'), big = (q) => q.type === 'k' ? 100 : WORTH[q.type];
const play = (g, lan) => { try { return lan ? g.move(lan) : null; } catch (e) { return null; } };
const taken = (g, m) => g.moves({ verbose: true }).some(x => x.to === m.to); // after m: can the piece that moved be taken?
const all = (g, c) => g.board().flat().filter(q => q && q.color === c);
const hits = (g, sq) => { const me = g.get(sq), them = other(me.color); return all(g, them).filter(q => q.type !== 'p' && g.attackers(q.square, me.color).includes(sq) && (big(q) > big(me) || !g.attackers(q.square, them).length)).map(q => q.square); };

// the squares in one line from a to b and on to the edge: [between a and b], [after b], or null if they are not in line
function line(a, b) {
  const x = b.charCodeAt(0) - a.charCodeAt(0), y = b[1] - a[1]; if (x && y && Math.abs(x) !== Math.abs(y)) return null;
  const dx = Math.sign(x), dy = Math.sign(y), mid = [], on = []; let f = a.charCodeAt(0) + dx, r = +a[1] + dy, past = false;
  for (; f >= 97 && f <= 104 && r >= 1 && r <= 8; f += dx, r += dy) { const s = String.fromCharCode(f) + r; if (s === b) past = true; else (past ? on : mid).push(s); }
  return [mid, on];
}
// the idea behind a strong move, as a kind of challenge (quest.js KINDS), or null. Named only when the engine's own line cashes it in
export function ideaOf(fen, answer) {
  const top = answer?.lines?.[0], g = new Chess(fen), us = g.turn(), them = other(us), checked = g.inCheck();
  if (top?.mate === 1) return 'mate'; if (top?.mate === 2) return 'mate2'; if (checked) return 'escape';
  const was = new Map(all(g, us).filter(q => 'brq'.includes(q.type)).map(q => [q.square, all(g, them).filter(t => g.attackers(t.square, us).includes(q.square)).map(t => t.square)]));
  const m = play(g, answer?.best); if (!m) return null; if (m.captured && WORTH[m.captured] >= 3 && !taken(g, m)) return 'free';
  const fork = hits(g, m.to), behind = []; // behind: [front piece, the one behind it] for a bishop, rook or queen
  if ('brq'.includes(m.piece)) for (const q of all(g, them)) if (g.attackers(q.square, us).includes(m.to)) { const s = line(m.to, q.square)?.[1].find(s => g.get(s)); if (s && g.get(s).color === them) behind.push([q, { ...g.get(s), square: s }]); }
  const opened = []; for (const [s, old] of was) if (s !== m.from) for (const t of all(g, them)) if (big(t) >= 3 && !old.includes(t.square) && g.attackers(t.square, us).includes(s) && line(s, t.square)?.[0].includes(m.from)) opened.push([s, t.square]);
  const held = m.captured && WORTH[m.captured] > 1 ? all(new Chess(fen), them).filter(q => new Chess(fen).attackers(q.square, them).includes(m.to)).map(q => q.square) : [];
  const r = play(g, top?.pv?.[1]), won = r && play(g, top.pv[2]); if (!won?.captured || WORTH[won.captured] < 3) return null;
  if (opened.some(([s, t]) => s === won.from && t === won.to)) return 'disco';
  if (won.from === m.to && behind.some(([a, b]) => big(a) >= 9 && big(b) >= 3 && big(a) > big(b) && r.from === a.square && won.to === b.square)) return 'skewer';
  if (behind.some(([a, b]) => big(b) >= 9 && big(b) > big(a) && won.to === a.square)) return 'pin';
  if (won.from === m.to && fork.length > 1 && fork.includes(won.to)) return 'fork';
  return held.includes(won.to) ? 'guard' : null;
}
const ASK = {
  free: 'Which of their pieces has nobody guarding it?', escape: 'Can you move the king, block, or take the attacker? Which is best?', mate: 'Look at every check. Does one of them end the game?', mate2: 'Which move leaves their king almost nowhere to go?',
  fork: 'Which square lets one piece attack two at once?', pin: 'Which of their pieces has the king or queen right behind it?', skewer: 'Which two of their pieces stand in one line?', guard: 'Which of their pieces is doing an important job?', disco: 'Which of your pieces stands in the way of another one?', move: 'Look at checks, then captures, then threats. Which is strongest?',
};
// what a mistake teaches: { kind, ask }. kind: the challenges to practise. ask: the first hint for finding the better move
//   fen, m: the position and the move played   before, after: the engine's answers for the position before and after it
export function lessonOf(fen, m, before, after) {
  const idea = ideaOf(fen, before), g = new Chess(fen); if (idea) return { kind: idea, ask: ASK[idea] };
  const mine = play(g, m.lan), r = mine && play(g, after?.best); if (!r) return { kind: 'move', ask: ASK.move };
  if (g.isCheckmate() || after.lines?.[0]?.mate > 0) return { kind: 'mate', ask: 'Your king is in danger. How can you keep him safe?' };
  if (r.captured && WORTH[r.captured] >= 3 && (!taken(g, r) || WORTH[r.captured] > WORTH[r.piece])) return { kind: r.to === mine.to && mine.captured ? 'bait' : 'save', ask: 'Which of your pieces could be taken next? Can you keep them all safe?' };
  if (!taken(g, r) && hits(g, r.to).length > 1) return { kind: 'fork', ask: 'Where could one of their pieces attack two of yours? Stop it first.' };
  return { kind: 'move', ask: ASK.move };
}

export function createRetry({ board, ui, control, tock, sfx, engine, soon: wait, rulesFor, apply, closer, menu }) {
  let turn = 0; const soon = (secs, fn) => { const t = turn; wait(secs, () => { if (t === turn) fn(); }); };
  function open({ fen, pre, before, after, bad, kicker, title, tell, solved, next, back }) {
    let game = null, hints = 0, slips = 0, rules = null; const best = before.best, { ask } = lessonOf(fen, bad.m, before, after);
    const leave = (fn) => () => { api.stop(); fn(); }, more = (list) => list.map(b => ({ ...b, on: leave(b.on) })), done = { label: 'Back', icon: 'back', on: leave(back) }, home = { label: 'Menu', on: leave(menu) };
    const look = () => (closer ? [{ label: 'Look Closer', icon: 'eye', on: () => { const was = ui.model, r = control.game, t = turn; closer.open(game, () => { if (t === turn) { ui.show(was); control.use(r); } }); } }] : []);
    function light() { const t = pre ? [[pre.from, 'last'], [pre.to, 'last']] : []; if (game.inCheck()) t.push([game.findPiece({ type: 'k', color: game.turn() })[0], 'bad']); if (hints > 1) t.push([best.slice(0, 2), 'good']); if (hints > 2) t.push([best.slice(2, 4), 'good']); board.trail(t); }
    const card = () => ui.show({ kicker, title, body: [`You played ${tell(bad.m)}. What is stronger?`], buttons: [...(hints < 3 ? [{ label: ['Hint', 'Which Piece?', 'Show Me'][hints], kind: 'gold', icon: 'hint', on: hint }] : []), ...look(), done, home] });
    function hint() { hints++; tock.react('think'); ui.say(hints === 1 ? ask : hints === 2 ? `Your ${NAME[game.get(best.slice(0, 2)).type]} has the answer.` : 'Put it on the glowing square.'); light(); card(); }
    function reset() { turn++; game = new Chess(fen); board.clear(); board.sync(game); light(); card(); rules = rulesFor(game, { after: answer, wrong: () => { tock.react('no'); ui.say(game.inCheck() ? 'You are in check, so that one has to wait.' : 'It cannot go there. Try a glowing square.'); } }); control.use(rules); }
    async function answer(m) {
      control.use(null); turn++; const t = turn, lan = m.lan; board.trail([[m.from, 'last'], [m.to, 'last']]); if (lan === best || game.isCheckmate()) return right(m, 'best');
      ui.show({ kicker, title, body: ['Let me look at that one.'], buttons: [] }); tock.react('think');
      const a = game.isGameOver() ? { best: null, lines: [] } : await engine.think(game.fen(), { depth: DEPTH, lines: 1 }).catch(() => null); if (t !== turn) return;
      const j = a && lan !== bad.m.lan ? judge(fen, lan, before, a) : null; if (j && (j.grade === 'best' || j.grade === 'good' || (j.grade === 'ok' && j.loss < bad.j.loss * 0.6))) return right(m, j.grade);
      slips++; ui.say('Hmm. Let us see what happens next.'); soon(0.6, () => {
        let r = null; try { r = a?.best ? apply(game, a.best, false, true) : null; } catch (e) {} if (r) board.trail([[r.from, 'last'], [r.to, 'last']]);
        soon(r ? 1.4 : 0.05, () => { sfx.no(); ui.say(lan === bad.m.lan ? 'That is the one from the game. Look for another.' : pick(['Never mind. Wind it back.', 'Good to know. Try again.', 'Every gear slips sometimes.'])); ui.show({ kicker, title: 'Not Yet', body: [(lan === bad.m.lan ? bad.j.why : j?.why) || 'There is a stronger move. Look again.'], buttons: [{ label: 'Try Again', kind: 'gold', on: reset }, done, home] }); });
      });
    }
    function right(m, grade) {
      const alone = !hints && !slips; solved(); board.trail([[m.from, 'good'], [m.to, 'good']]); sfx.coin?.(3); tock.react(alone ? 'cheer' : 'nod'); ui.say(alone ? pick(['You found it all by yourself.', 'That is the move I wanted to see.', 'Now that is how you fix a mistake.']) : 'There it is. You found it.');
      const b = grade === 'ok' ? play(new Chess(fen), best) : null, why = game.isCheckmate() ? 'That is checkmate.' : m.captured ? `It takes the ${NAME[m.captured]}.` : game.inCheck() ? 'It gives check.' : ''; // only what the board shows
      ui.show({ kicker, title: 'Fixed!', tone: 'win', icon: 'check', body: [`Stronger: *${tell(m)}*.`, b ? `Best of all was *${tell(b)}*.` : why].filter(Boolean), buttons: more(next) });
    }
    api.at = { best, get game() { return game; } }; tock.react('think'); ui.say('Same position, second chance. What would you play now?'); reset();
  }
  const api = { open, at: null, stop() { turn++; api.at = null; control.use(null); } }; return api;
}
