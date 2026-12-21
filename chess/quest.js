// Chess Quest: the challenges. "What move should you make here?" in sets of eight, by rank. You are always White.
// A question starts with Black's last move, then it's yours. A wrong move plays out what happens next, then you try
// again. Hints come in three steps: a question, the piece, the square. 6 of 8 on your own earns the rank, for good.
//   const quest = createQuest({ ...the parts play.js has..., rulesFor, apply, enter, menu });   quest.open()   questCheck()
import { Chess } from './lib/chess.js';
import { HAND } from './tock.js';
import { PUZZLES } from './puzzles.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, pick = (a) => a[Math.floor(Math.random() * a.length)];
export const SET = 8, PASS = 6;
const KINDS = {
  free: { title: 'Capture The Free Piece', body: 'A black piece has no guard. Take it.', ask: 'Which black piece has nobody guarding it?', done: (m) => `Nobody was guarding that ${NAME[m.captured]}.` },
  escape: { title: 'You Are In Check', body: 'Find the best way out.', ask: 'Can you move the king, block, or take the attacker? Which is best?', done: () => 'Out of check, and in good shape.' },
  bait: { title: 'Free Piece Or Bait?', body: 'One capture is safe. Another is a trap.', ask: 'Before you take: who would take back?', done: (m) => `Nobody can take back. The ${NAME[m.captured]} was the free one.` },
  save: { title: 'Save Your Piece', body: 'One of your pieces is in danger.', ask: 'Which of your pieces is under attack?', done: (m) => `Your ${NAME[m.piece]} steps out of trouble.` },
  mate: { title: 'Checkmate In One', body: 'One move ends the game. Find it.', ask: 'Where can the black king still run? Cover it all with one check.', done: () => 'Checkmate. The king has nowhere to go.' },
};
export const LATER = [['rook', 'Rook'], ['queen', 'Queen'], ['king', 'King']]; // ranks still to be built: their badges show what is coming
export const RANKS = [ // mix: the eight kinds of question in a set. from, to: Lichess ratings used
  { id: 'pawn', name: 'Pawn', about: 'Free pieces and getting out of check.', mix: ['free', 'free', 'escape', 'free', 'free', 'escape', 'free', 'free'], from: 400, to: 800 },
  { id: 'knight', name: 'Knight', about: 'Traps, and pieces that need saving.', mix: ['bait', 'save', 'free', 'bait', 'save', 'bait', 'free', 'save'], from: 600, to: 1050 },
  { id: 'bishop', name: 'Bishop', about: 'Checkmate in one move.', mix: Array(SET).fill('mate'), from: 400, to: 1000 },
];
const ALL = {}; for (const kind in PUZZLES) for (const s of PUZZLES[kind]) { const [id, fen, pre, ans, rating] = s.split('|'); ALL[id] = { id, kind, fen: fen + ' 0 1', pre, ans, rating: +rating }; }

// pick a set: each question near your level, a little harder towards the end, not one you had lately
export function makeSet(rank, skill, seen = [], rnd = Math.random) {
  const used = new Set(), old = new Map(seen.map((id, i) => [id, i]));
  return rank.mix.map((kind, i) => {
    const want = Math.max(rank.from, Math.min(rank.to, skill)) + (i - 3.5) * 14, far = (p) => Math.abs(p.rating - want) + rnd() * 60 + (old.has(p.id) ? 1000 + old.get(p.id) * 5 : 0) + (p.rating < rank.from || p.rating > rank.to ? 300 : 0);
    const best = Object.values(ALL).filter(p => p.kind === kind && !used.has(p.id)).map(p => ({ p, d: far(p) })).sort((a, b) => a.d - b.d)[0].p; used.add(best.id); return best.id;
  });
}
// every question must load, be White's move after Black's, and have a legal answer (that is mate where it says so)
export function questCheck() {
  const bad = []; for (const p of Object.values(ALL)) try { const g = new Chess(p.fen); g.move(p.pre); if (g.turn() !== 'w') throw 'not White to move'; const m = g.move(p.ans); if (m.lan !== p.ans) throw 'odd answer'; if (p.kind === 'mate' && !g.isCheckmate()) throw 'not mate'; if ((p.kind === 'free' || p.kind === 'bait') && !m.captured) throw 'no capture'; } catch (e) { bad.push(`${p.id}: ${e.message || e}`); }
  for (const r of RANKS) if (new Set(makeSet(r, 600)).size !== SET) bad.push(r.id + ': set is short'); return { n: Object.keys(ALL).length, bad };
}

export function createQuest({ board, ui, control, tock, sfx, engine, later, save, rulesFor, apply, enter, menu }) {
  // saved (chess:quest): skill = hidden rating, best = most solved alone in one set per rank, seen = last ids, set = the one in progress
  const state = () => ({ skill: 550, best: {}, seen: [], set: null, ...save.json('quest', {}) });
  let S = state(), turn = 0, live = false, game = null, q = null, hints = 0, slips = 0;
  const keep = () => save.set('quest', S), rankOf = (id) => RANKS.find(r => r.id === id), earned = (r) => (S.best[r.id] || 0) >= PASS;
  const soon = (secs, fn) => { const t = turn; later(secs, () => { if (live && t === turn) fn(); }); };
  const marks = () => S.set.marks, dots = () => ({ n: SET, done: marks().length });
  const start = (v) => { enter(v); live = true; turn++; };
  const going = () => S.set && rankOf(S.set.rank) && S.set.ids?.every(id => ALL[id]) && S.set.marks.length < SET;

  function open() { // the ranks
    start('quest'); S = state(); const next = RANKS.find(r => !earned(r)), on = going() ? rankOf(S.set.rank) : null;
    ui.show({ kicker: 'CHALLENGES', title: 'Pick A Rank', body: [`Eight positions in a set. Solve ${PASS} on your own to earn the rank.`],
      tiles: [...RANKS.map(r => ({ label: r.name, badge: r.id, state: earned(r) ? 'earned' : 'open', sub: S.best[r.id] ? `Best ${S.best[r.id]} Of ${SET}` : 'New', on: () => begin(r) })), ...LATER.map(([id, label]) => ({ label, badge: id, state: 'soon', sub: 'Coming Later' }))],
      buttons: [...(on ? [{ label: `Continue ${on.name} Set`, kind: 'gold', on: ask }] : []), { label: 'Menu', on: () => menu() }] });
    ui.say(next ? 'One question each time: what would you play?' : 'Three ranks earned. My gears are glowing.');
  }
  function begin(r) { S.set = { rank: r.id, ids: makeSet(r, S.skill, S.seen), marks: [] }; keep(); ui.say(r.about); ask(true); }

  // ---- one question
  function ask(first = false) {
    start('ask'); q = ALL[S.set.ids[marks().length]]; hints = slips = 0; reset(true); if (first !== true) ui.say('');
  }
  function reset(fresh = false) { // the position again, with Black's move played out the first time
    turn++; game = new Chess(q.fen); board.clear(); control.use(null); if (!fresh) { game.move(q.pre); board.sync(game); ready(); return; }
    board.sync(game); card([KINDS[q.kind].body]); soon(0.7, () => { apply(game, q.pre, false, true); soon(HAND.done, ready); });
  }
  const rules = { after: (m) => answer(m), wrong: () => { tock.react('no'); ui.say(game.inCheck() ? 'You are in check, so that one has to wait.' : 'It cannot go there. Try a glowing square.'); } };
  function ready() { light(); card([KINDS[q.kind].body]); control.use(rulesFor(game, rules)); }
  function light() { const t = [[q.pre.slice(0, 2), 'last'], [q.pre.slice(2, 4), 'last']]; if (game.inCheck()) t.push([game.findPiece({ type: 'k', color: 'w' })[0], 'bad']); if (hints > 1) t.push([q.ans.slice(0, 2), 'good']); if (hints > 2) t.push([q.ans.slice(2, 4), 'good']); board.trail(t); }
  function card(body, buttons) { const r = rankOf(S.set.rank); ui.show({ kicker: `${r.name.toUpperCase()} RANK`, title: KINDS[q.kind].title, body, dots: dots(), buttons: buttons || [...(hints < 3 ? [{ label: ['Hint', 'Which Piece?', 'Show Me'][hints], kind: 'gold', on: hint }] : []), { label: 'All Ranks', on: open }] }); }
  function hint() { hints++; tock.react('think'); ui.say(hints === 1 ? KINDS[q.kind].ask : hints === 2 ? `Your ${NAME[game.get(q.ans.slice(0, 2)).type]} has the answer.` : 'Put it on the glowing square.'); light(); card([KINDS[q.kind].body]); }

  function answer(m) {
    control.use(null); turn++; if (m.lan === q.ans || (q.kind === 'mate' && game.isCheckmate())) return right(m);
    slips++; tock.react('think'); ui.say('Hmm. Let us see what happens next.'); const t = turn, fen = game.fen(), over = game.isGameOver(); board.trail([[m.from, 'last'], [m.to, 'last']]); card(['Watch what Black does.'], []);
    const reply = over ? Promise.resolve(null) : engine.think(fen, { depth: 9 }).then(r => r.best).catch(() => null);
    reply.then(best => { if (t !== turn || !live) return; soon(0.9, () => {
      let why = 'There is a stronger move. Look again.'; const r = best ? apply(game, best, false, true) : null; if (r) board.trail([[r.from, 'last'], [r.to, 'last']]); soon(r ? HAND.done : 0.05, () => {
      if (over) why = 'That ends in a draw. You can do better.'; else if (game.isCheckmate()) why = 'That lets Black checkmate you.'; else if (r?.captured) why = `Black's ${NAME[r.piece]} takes your ${NAME[r.captured]}.`; else if (q.kind === 'mate') why = 'The black king is still in the game.';
      sfx.no(); ui.say(pick(['Never mind. Wind it back.', 'Good to know. Try again.', 'Every gear slips sometimes.'])); card([why], [{ label: 'Try Again', kind: 'gold', on: () => reset() }, { label: 'All Ranks', on: open }]);
    }); }); });
  }
  function right(m) {
    const alone = !hints && !slips; marks().push(alone ? 1 : 0); S.skill = Math.max(400, Math.min(1100, S.skill + (alone ? 25 : -20))); S.seen = [q.id, ...S.seen.filter(x => x !== q.id)].slice(0, 300);
    const r = rankOf(S.set.rank), last = marks().length === SET, n = marks().filter(Boolean).length, was = earned(r); if (last) S.best = { ...S.best, [r.id]: Math.max(S.best[r.id] || 0, n) }; keep();
    board.trail([[m.from, 'good'], [m.to, 'good']]); sfx.coin(marks().length); tock.react('nod'); ui.say(alone ? pick(['Precisely so.', 'Like clockwork.', 'My springs approve.', 'Beautifully seen.']) : 'There it is. You found it.');
    ui.show({ kicker: `${r.name.toUpperCase()} RANK`, title: alone ? 'Got It' : 'Solved', body: [KINDS[q.kind].done(m)], dots: dots(), buttons: [{ label: last ? 'See How You Did' : 'Next', kind: 'gold', on: () => last ? finish(r, n, was) : ask() }, { label: 'All Ranks', on: open }] });
  }
  function finish(r, n, was) {
    start('quest'); S.set = null; keep(); const now = n >= PASS && !was, next = RANKS[RANKS.indexOf(r) + 1]; if (n >= PASS) { sfx.win(); tock.react('cheer'); } else tock.react('nod');
    ui.say(now ? `The ${r.name} rank is yours. Bravo!` : n >= PASS ? 'Another fine set.' : 'A good workout. The gears are loosening up.');
    ui.show({ kicker: `${r.name.toUpperCase()} RANK`, title: now ? 'Rank Earned!' : 'Set Done', body: [`${n} of ${SET} on your own.`, n >= PASS ? r.about : earned(r) ? 'The rank is still yours.' : `${PASS} earns the rank.`],
      buttons: [...(n >= PASS && next ? [{ label: `Try ${next.name}`, kind: 'gold', on: () => begin(next) }] : []), { label: 'New Set', kind: n >= PASS && next ? 'blue' : 'gold', on: () => begin(r) }, { label: 'All Ranks', on: open }, { label: 'Menu', on: () => menu() }] });
  }
  return { open, begin: (id) => { const r = rankOf(id); r ? begin(r) : open(); }, stop() { live = false; turn++; }, earned: () => RANKS.filter(earned).length, get state() { return S; }, get question() { return q; }, get game() { return game; } };
}
