// Chess Quest: the challenges. "What move should you make here?" in sets of eight, by rank. You are always White.
// A question starts with Black's last move, then it's yours. A wrong move plays out what happens next, then you try
// again. Hints come in three steps: a question, the piece, the square. 6 of 8 on your own earns the rank, for good.
// The harder ranks ask for two moves: yours, Black's reply, and the one that cashes in. What you miss comes back the
// next day, then a few days later. The placement round (12 positions, one try each) finds the rank to start at.
//   const quest = createQuest({ ...the parts play.js has..., rulesFor, apply, enter, menu, closer });   quest.open()   questCheck()
import { Chess } from './lib/chess.js';
import { HAND } from './tock.js';
import { PUZZLES } from './puzzles.js';

// How hard it all is, in one place (with RANKS below). Ratings are Lichess puzzle ratings.
export const TUNE = {
  set: 8, pass: 6,         // questions in a set, and how many on your own earn the rank
  low: 400, high: 1800,    // your hidden rating stays in here
  step: 60,                // the most one answer moves it
  place: [400, 320, 260, 210, 170, 150, 130, 110, 100, 90, 80, 70], // the same for each question of the placement round
  back: [1, 3, 7],         // days until a missed question returns, each time you find it
  drill: 3,                // questions of one kind to practise after a game
  again: 2,                // the most missed questions mixed into a new set
};
const SET = TUNE.set, PASS = TUNE.pass;
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, pick = (a) => a[Math.floor(Math.random() * a.length)];
const prize = (m) => m.captured ? `You win the ${NAME[m.captured]}.` : 'And the king is caught.';
export const KINDS = { // then: what the second move is for. ask: the first hint
  free: { title: 'Capture The Free Piece', body: 'A black piece has no guard. Take it.', ask: 'Which black piece has nobody guarding it?', done: (m) => `Nobody was guarding that ${NAME[m.captured]}.` },
  escape: { title: 'You Are In Check', body: 'Find the best way out.', ask: 'Can you move the king, block, or take the attacker? Which is best?', done: () => 'Out of check, and in good shape.' },
  bait: { title: 'Free Piece Or Bait?', body: 'One capture is safe. Another is a trap.', ask: 'Before you take: who would take back?', done: (m) => `Nobody can take back. The ${NAME[m.captured]} was the free one.` },
  save: { title: 'Save Your Piece', body: 'One of your pieces is in danger.', ask: 'Which of your pieces is under attack?', done: (m) => `Your ${NAME[m.piece]} steps out of trouble.` },
  mate: { title: 'Checkmate In One', body: 'One move ends the game. Find it.', ask: 'Where can the black king still run? Cover it all with one check.', done: () => 'Checkmate. The king has nowhere to go.' },
  fork: { title: 'Find The Fork', body: 'Attack two pieces with one move.', then: 'Black could only save one. Take your prize.', ask: 'Which square lets one piece attack two at once?', done: (m) => `A fork: one move, two targets. ${prize(m)}` },
  pin: { title: 'Find The Pin', body: 'Attack a piece that is stuck in front of a bigger one.', then: 'It is stuck there. Take it.', ask: 'Which black piece has the king or queen right behind it?', done: (m) => `A pin: it was stuck in the line. ${prize(m)}` },
  skewer: { title: 'Find The Skewer', body: 'Attack a big piece with another one behind it.', then: 'The big one stepped aside. What stood behind it?', ask: 'Which two black pieces stand in one line?', done: (m) => `A skewer: the big one moved, the one behind fell. ${prize(m)}` },
  mate2: { title: 'Checkmate In Two', body: 'Two moves end the game. Find the first.', then: 'Now finish it.', ask: 'Which move leaves the king almost nowhere to go?', done: () => 'Checkmate, and you saw it two moves ahead.' },
  guard: { title: 'Remove The Guard', body: 'Take the piece that protects another one.', then: 'The guard is gone. What did it protect?', ask: 'Which black piece is doing an important job?', done: (m) => `You took the guard first. ${prize(m)}` },
  disco: { title: 'Discovered Attack', body: 'Move one piece out of the way so another one attacks.', then: 'Black could not save everything. Take your prize.', ask: 'Which of your pieces stands in the way of your rook, bishop or queen?', done: (m) => `One piece moved, another attacked. ${prize(m)}` },
  move: { title: 'Your Move', body: 'No clue this time. What would you play?', then: 'Good. And now?', ask: 'Look at checks, then captures, then threats. Which is strongest?', done: () => 'That was the strongest plan on the board.' },
};
// mix: the eight kinds of question in a set. from, to: the ratings used. at: placement starts you here from this rating up. blind: the question never names the idea
export const RANKS = [
  { id: 'pawn', name: 'Pawn', about: 'Free pieces and getting out of check.', mix: ['free', 'free', 'escape', 'free', 'free', 'escape', 'free', 'free'], from: 400, to: 800, at: 0 },
  { id: 'knight', name: 'Knight', about: 'Traps, and pieces that need saving.', mix: ['bait', 'save', 'free', 'bait', 'save', 'bait', 'free', 'save'], from: 600, to: 1050, at: 650 },
  { id: 'bishop', name: 'Bishop', about: 'Checkmate in one move.', mix: Array(SET).fill('mate'), from: 400, to: 1000, at: 800 },
  { id: 'rook', name: 'Rook', about: 'Forks, pins and skewers.', mix: ['fork', 'fork', 'pin', 'skewer', 'fork', 'pin', 'skewer', 'fork'], from: 700, to: 1350, at: 950 },
  { id: 'queen', name: 'Queen', about: 'Checkmate in two, and clever tricks.', mix: ['mate2', 'guard', 'disco', 'mate2', 'mate2', 'disco', 'guard', 'mate2'], from: 700, to: 1550, at: 1150 },
  { id: 'king', name: 'King', about: 'No clues, just like a real game.', mix: ['move', 'fork', 'move', 'mate2', 'move', 'guard', 'disco', 'move'], from: 1050, to: 1800, at: 1350, blind: true },
];
const OTHER = { place: { id: 'place', name: 'Placement', kick: 'PLACEMENT' }, again: { id: 'again', name: 'Second Look', kick: 'SECOND LOOK' }, daily: { id: 'daily', name: 'Daily Puzzle', kick: 'DAILY PUZZLE' }, drill: { id: 'drill', name: 'Practice', kick: 'PRACTICE' }, train: { id: 'train', name: 'Training' } }; // sets that are not a rank
export const ALL = {}; for (const kind in PUZZLES) for (const s of PUZZLES[kind]) { const [id, fen, pre, ans, rating] = s.split('|'); ALL[id] = { id, kind, fen: fen + ' 0 1', pre, line: ans.split(' '), rating: +rating }; }

// pick a set: each question near your level, a little harder towards the end, not one you had lately. due: missed ones that may come back
export function makeSet(rank, skill, seen = [], due = [], rnd = Math.random) {
  const used = new Set(due), old = new Map(seen.map((id, i) => [id, i])), back = [...due]; let again = 0;
  return rank.mix.map((kind, i) => {
    const b = again < TUNE.again ? back.findIndex(id => ALL[id].kind === kind) : -1; if (b >= 0) { again++; return back.splice(b, 1)[0]; }
    const want = Math.max(rank.from, Math.min(rank.to, skill)) + (i - 3.5) * 14, far = (p) => Math.abs(p.rating - want) + rnd() * 60 + (old.has(p.id) ? 1000 + old.get(p.id) * 5 : 0) + (p.rating < rank.from || p.rating > rank.to ? 300 : 0);
    const best = Object.values(ALL).filter(p => p.kind === kind && !used.has(p.id)).map(p => ({ p, d: far(p) })).sort((a, b) => a.d - b.d)[0].p; used.add(best.id); return best.id;
  });
}
// every question must load, be White's move after Black's, and have a legal answer (that is mate, or wins a piece, where it says so)
export function questCheck() {
  const bad = [], TAKES = ['free', 'bait', 'fork', 'pin', 'skewer', 'guard', 'disco'];
  for (const p of Object.values(ALL)) try {
    const g = new Chess(p.fen); g.move(p.pre); if (g.turn() !== 'w') throw 'not White to move'; if (p.line.length % 2 === 0) throw 'does not end on your move';
    let m; for (const x of p.line) { m = g.move(x); if (m.lan !== x) throw 'odd answer'; } if (/^mate/.test(p.kind) && !g.isCheckmate()) throw 'not mate'; if (TAKES.includes(p.kind) && !m.captured) throw 'no capture';
  } catch (e) { bad.push(`${p.id}: ${e.message || e}`); }
  const n = Object.values(PUZZLES).reduce((n, l) => n + l.length, 0); if (n !== Object.keys(ALL).length) bad.push('the same id twice');
  for (const r of RANKS) if (new Set(makeSet(r, 600)).size !== SET) bad.push(r.id + ': set is short'); return { n, bad };
}

export function createQuest({ board, ui, control, tock, sfx, engine, later, save, rulesFor, apply, enter, menu, closer, run, book }) {
  // saved (chess:quest): skill = hidden rating, best = most solved alone in one set per rank, seen = last ids, set = the one in progress (rank: a rank's id, 'place' or 'again'),
  // miss = { id: [times found since, day it is due] }, start = the rank the placement round picked
  const state = () => ({ skill: 550, best: {}, seen: [], set: null, miss: {}, start: null, ...save.json('quest', {}) });
  let S = state(), turn = 0, live = false, game = null, q = null, step = 0, hints = 0, slips = 0, helped = false; // step: how far along the question's line you are
  let solo = null; // a question from outside (daily.js, with done) or a few after a game (practise), used in place of S.set, so the set you left waits untouched
  const set = () => solo || S.set;
  const keep = () => save.set('quest', S), rankOf = (id) => RANKS.find(r => r.id === id) || OTHER[id], earned = (r) => (S.best[r.id] || 0) >= PASS;
  const soon = (secs, fn) => { const t = turn; later(secs, () => { if (live && t === turn) fn(); }); };
  const marks = () => set().marks, placing = () => set()?.rank === 'place', total = () => placing() ? TUNE.place.length : set().ids.length, dots = () => solo?.dots || ({ n: total(), done: marks().length });
  const start = (v) => { enter(v); live = true; turn++; };
  const going = () => S.set && rankOf(S.set.rank) && S.set.ids?.every(id => ALL[id]) && S.set.marks.length < total();
  const today = () => quest.day ?? Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // a number that goes up by one each day at midnight
  const due = () => Object.keys(S.miss).filter(id => ALL[id] && S.miss[id][1] <= today()).sort((a, b) => S.miss[a][1] - S.miss[b][1]);
  const kick = (r) => solo?.kick || r.kick || `${r.name.toUpperCase()} RANK`, kind = () => rankOf(set().rank).blind ? KINDS.move : KINDS[q.kind], now = () => q.line[step];
  const suggest = () => RANKS.slice(Math.max(0, RANKS.findIndex(r => r.id === S.start))).find(r => !earned(r)) || RANKS.find(r => !earned(r));

  function open() { // the ranks
    solo = null; start('quest'); S = state(); const next = suggest(), on = going() ? rankOf(S.set.rank) : null, old = Math.min(SET, due().length), fresh = !on && !S.start && !Object.keys(S.best).length;
    ui.show({ kicker: 'CHALLENGES', title: 'Pick A Rank', body: [fresh ? 'Not sure where to begin? Find My Rank asks twelve quick questions.' : `Eight positions in a set. Solve *${PASS}* on your own to earn the rank.`],
      tiles: RANKS.map(r => ({ label: r.name, badge: r.id, state: earned(r) ? 'earned' : 'open', kind: r === next && !fresh ? 'gold' : 'blue', sub: S.best[r.id] ? `Best ${S.best[r.id]} Of ${SET}` : 'New', on: () => begin(r) })).concat({ label: 'Beat The Clock', icon: 'clock', kind: 'teal', sub: run().best ? `Best ${run().best}` : 'New', on: () => run().open() }),
      buttons: [...(on ? [{ label: `Continue ${on.name}`, icon: 'next', kind: 'gold', on: ask }] : []), ...(old && on?.id !== 'again' ? [{ label: `Second Look (${old})`, icon: 'again', kind: on ? 'blue' : 'gold', on: again }] : []), { label: 'Find My Rank', icon: 'target', kind: fresh ? 'gold' : 'blue', on: place }, { label: 'Menu', on: () => menu() }] });
    ui.say(!next ? 'All six ranks. My gears are glowing.' : old ? 'Some old friends are back for a second look.' : 'One question each time: what would you play?');
  }
  function fill(rank, ids, words) { solo = null; S.set = { rank, ids, marks: [] }; keep(); ui.say(words); ask(true); }
  const begin = (r) => fill(r.id, makeSet(r, S.skill, S.seen, due()), r.about), again = () => fill('again', due().slice(0, SET), 'These got away once. Not today.');
  function place() { S.skill = Math.max(S.skill, 700); fill('place', [], 'Twelve positions, one try each. Some will be hard. That is the idea.'); }
  // three questions of one kind, for a mistake made in a game (review.js). name: what to call it   then: one more button for when they are done
  function practise(id, name, then) {
    if (!PUZZLES[id]) return open(); S = state(); solo = { rank: 'drill', ids: makeSet({ mix: Array(TUNE.drill).fill(id), from: TUNE.low, to: TUNE.high }, S.skill, S.seen, due()), marks: [], again: () => practise(id, name, then), name, then }; ui.say('Three of the same kind. You know what to look for.'); ask(true);
  }
  // a few questions inside a training (train.js). ids: these first   mix: then one of each of these kinds   easy: how far below your level   stop: the last button   ended: called with the marks
  function train({ ids, mix, easy, ...rest }) {
    S = state(); solo = { rank: 'train', ids: [...ids, ...makeSet({ mix, from: TUNE.low, to: TUNE.high }, S.skill - easy, S.seen, easy ? [] : due())], marks: [], ...rest }; ask(true);
  }
  function placeNext() { // right at your level, and a kind you have not had much of
    const had = S.set.ids.map(id => ALL[id].kind), far = (p) => Math.abs(p.rating - S.skill) + had.filter(k => k === p.kind).length * 90 + (had.at(-1) === p.kind ? 120 : 0) + Math.random() * 40 + (S.seen.includes(p.id) ? 300 : 0);
    return Object.values(ALL).filter(p => !S.set.ids.includes(p.id)).map(p => ({ id: p.id, d: far(p) })).sort((a, b) => a.d - b.d)[0].id;
  }
  const FROM = { daily: 'd', drill: 'p', train: 'p' }, write = (score) => book.puzzle(q.kind, score, FROM[set().rank] || 'q', q.rating); // into Old Tock's notebook
  function mark(alone, score = alone ? 2 : 1) { write(score); // one question is over: your hidden rating moves, and a missed question is written down to come back
    const chance = 1 / (1 + 10 ** ((q.rating - S.skill) / 400)), size = placing() ? TUNE.place[marks().length] : TUNE.step; S.skill = Math.round(Math.max(TUNE.low, Math.min(TUNE.high, S.skill + size * ((alone ? 1 : 0) - chance))));
    S.seen = [q.id, ...S.seen.filter(x => x !== q.id)].slice(0, 300);
    if (!placing()) { const { [q.id]: was, ...miss } = S.miss, n = alone ? (was ? was[0] + 1 : TUNE.back.length) : 0; if (n < TUNE.back.length) miss[q.id] = [n, today() + TUNE.back[n]]; S.miss = miss; }
    marks().push(alone ? 1 : 0); const last = marks().length === total(), r = rankOf(set().rank), had = earned(r), n = marks().filter(Boolean).length; if (last && RANKS.includes(r)) S.best = { ...S.best, [r.id]: Math.max(S.best[r.id] || 0, n) }; keep(); return { last, r, had, n };
  }

  // ---- one question
  function one(id, { dots, done, replay = false }) { solo = { rank: 'daily', ids: [id], marks: [], dots, done, replay }; ask(true); }
  const out = () => solo?.stop || (solo ? { label: 'Menu', on: () => menu() } : { label: 'All Ranks', on: open });
  function ask(first = false) {
    start('ask'); if (placing() && S.set.ids.length === marks().length) { S.set.ids.push(placeNext()); keep(); }
    q = ALL[set().ids[marks().length]]; step = hints = slips = 0; helped = false; reset(true); if (first !== true) ui.say('');
  }
  function rewind() { game = new Chess(q.fen); game.move(q.pre); for (const x of q.line.slice(0, step)) game.move(x); board.sync(game); } // to the position you have to answer
  function reset(fresh = false) { // the position again, with Black's move played out the first time
    turn++; board.clear(); control.use(null); if (!fresh) { rewind(); ready(); return; }
    game = new Chess(q.fen); board.sync(game); card(task(), []); soon(0.7, () => { apply(game, q.pre, false, true); soon(HAND.done, ready); });
  }
  const rules = { after: (m) => answer(m), wrong: () => { tock.react('no'); ui.say(game.inCheck() ? 'You are in check, so that one has to wait.' : 'It cannot go there. Try a glowing square.'); } };
  const task = () => [step ? kind().then : kind().body, ...(!step && S.miss[q.id] && !placing() ? ['You have met this one before.'] : [])];
  function ready() { light(); card(task()); control.use(rulesFor(game, rules)); }
  function light() { const p = step ? q.line[step - 1] : q.pre, t = [[p.slice(0, 2), 'last'], [p.slice(2, 4), 'last']]; if (game.inCheck()) t.push([game.findPiece({ type: 'k', color: 'w' })[0], 'bad']); if (hints > 1) t.push([now().slice(0, 2), 'good']); if (hints > 2) t.push([now().slice(2, 4), 'good']); board.trail(t); }
  function card(body, buttons) {
    const help = placing() ? { label: 'Not Sure', icon: 'next', on: missed } : hints < 3 ? { label: ['Hint', 'Which Piece?', 'Show Me'][hints], kind: 'gold', on: hint } : null;
    ui.show({ kicker: kick(rankOf(set().rank)), title: kind().title, body, dots: dots(), buttons: buttons || [...(help ? [help] : []), look(), out()] });
  }
  // Look Closer (closer.js), and back to exactly where you were
  const look = () => ({ label: 'Look Closer', icon: 'eye', on: () => { const was = ui.model, g = control.game, t = turn; closer.open(game, () => { if (t === turn) { ui.show(was); control.use(g); } }); } });
  function hint() { hints++; helped = true; tock.react('think'); ui.say(hints === 1 ? (step ? 'The hard part is done. What can you take, or finish?' : KINDS[q.kind].ask) : hints === 2 ? `Your ${NAME[game.get(now().slice(0, 2)).type]} has the answer.` : 'Put it on the glowing square.'); light(); card(task()); }

  function answer(m) {
    control.use(null); turn++; if (game.isCheckmate() || (m.lan === now() && step + 1 >= q.line.length)) return right(m); if (m.lan === now()) return half(m); if (placing()) return missed();
    slips++; tock.react('think'); ui.say('Hmm. Let us see what happens next.'); const t = turn, fen = game.fen(), over = game.isGameOver(); board.trail([[m.from, 'last'], [m.to, 'last']]); card(['Watch what Black does.'], []);
    const reply = over ? Promise.resolve(null) : engine.think(fen, { depth: 9 }).then(r => r.best).catch(() => null);
    reply.then(best => { if (t !== turn || !live) return; soon(0.9, () => {
      let why = 'There is a stronger move. Look again.'; const r = best ? apply(game, best, false, true) : null; if (r) board.trail([[r.from, 'last'], [r.to, 'last']]); soon(r ? HAND.done : 0.05, () => {
      if (over) why = 'That ends in a draw. You can do better.'; else if (game.isCheckmate()) why = 'That lets Black checkmate you.'; else if (r?.captured) why = `Black's ${NAME[r.piece]} takes your ${NAME[r.captured]}.`; else if (q.kind === 'mate' || q.kind === 'mate2') why = 'The black king is still in the game.';
      sfx.no(); ui.say(pick(['Never mind. Wind it back.', 'Good to know. Try again.', 'Every gear slips sometimes.'])); card([why], [{ label: 'Try Again', kind: 'gold', on: () => reset() }, out()]);
    }); }); });
  }
  function half(m) { // the first of two moves is right: Black answers, and you go on
    board.trail([[m.from, 'good'], [m.to, 'good']]); tock.react('nod'); ui.say(pick(['Yes. Now watch.', 'That is the one. My turn.', 'Good. Hold that thought.'])); card(['Watch what Black does.'], []);
    soon(0.9, () => { apply(game, q.line[step + 1], false, true); step += 2; hints = 0; soon(HAND.done, ready); });
  }
  const onward = (d) => [{ label: d.last && !solo?.ended ? 'See How You Did' : 'Next', kind: 'gold', on: () => d.last ? finish(d) : ask() }, look(), out()];
  function missed() { // placement only: one try each, so show the answer and go on
    control.use(null); turn++; rewind(); const d = mark(false, 0), k = KINDS[q.kind], show = (buttons) => ui.show({ kicker: kick(d.r), title: 'Look At This', body: [k === KINDS.move ? 'This was the strongest move.' : `The idea here: ${k.title.replace(/^Find The /, '').toLowerCase()}.`], dots: dots(), buttons });
    board.trail([]); tock.react('think'); ui.say('No matter. Here is what I would play.'); show([]); soon(0.7, () => { const m = apply(game, now()); board.trail([[m.from, 'good'], [m.to, 'good']]); soon(0.5, () => show(onward(d))); });
  }
  function right(m) {
    const alone = !helped && !slips; board.trail([[m.from, 'good'], [m.to, 'good']]);
    if (solo?.done) { if (!solo.replay) write(alone ? 2 : 1); S.seen = [q.id, ...S.seen.filter(x => x !== q.id)].slice(0, 300); keep(); solo.done({ alone, words: KINDS[q.kind].done(m), look: look() }); return; }
    const d = mark(alone); sfx.coin(marks().length); tock.react('nod'); ui.say(alone ? pick(['Precisely so.', 'Like clockwork.', 'My springs approve.', 'Beautifully seen.']) : 'There it is. You found it.');
    ui.show({ kicker: kick(d.r), title: alone ? 'Got It' : 'Solved', tone: alone ? 'win' : null, icon: 'check', body: [KINDS[q.kind].done(m), ...(alone ? [] : ['This one will be back another day.'])], dots: dots(), buttons: onward(d) });
  }
  function finish({ r, had, n }) {
    start('quest'); if (solo?.ended) return solo.ended(marks()); const size = total(); if (solo) return drilled(n, size); S.set = null; keep(); if (r === OTHER.place) return placed(n); if (r === OTHER.again) return caught(n, size);
    const won = n >= PASS && !had, next = RANKS[RANKS.indexOf(r) + 1]; if (n >= PASS) { sfx.win(); tock.react('cheer'); } else tock.react('nod');
    ui.say(won ? `The ${r.name} rank is yours. Bravo!` : n >= PASS ? 'Another fine set.' : 'A good workout. The gears are loosening up.');
    ui.show({ kicker: kick(r), title: won ? 'Rank Earned!' : 'Set Done', tone: won ? 'win' : null, body: [`*${n}* of ${SET} on your own.`, n >= PASS ? r.about : earned(r) ? 'The rank is still yours.' : `${PASS} earns the rank.`],
      buttons: [...(n >= PASS && next ? [{ label: `Try ${next.name}`, kind: 'gold', on: () => begin(next) }] : []), { label: 'New Set', kind: n >= PASS && next ? 'blue' : 'gold', on: () => begin(r) }, { label: 'All Ranks', on: open }, { label: 'Menu', on: () => menu() }] });
  }
  function placed(n) {
    const r = [...RANKS].reverse().find(r => S.skill >= r.at); S.start = r.id; keep(); const go = suggest() || r; sfx.win(); tock.react('cheer'); ui.say('Now I know where to begin. You can still pick any rank you like.');
    ui.show({ kicker: 'PLACEMENT', title: `Start At ${go.name}`, tone: 'win', icon: go.id, body: [`*${n}* of ${TUNE.place.length} right. They get harder when you do well.`, go.about], buttons: [{ label: `Try ${go.name}`, kind: 'gold', on: () => begin(go) }, { label: 'All Ranks', on: open }, { label: 'Menu', on: () => menu() }] });
  }
  function drilled(n, size) {
    const { name, again, then } = solo, all = n === size; if (all) { sfx.win(); tock.react('cheer'); } else tock.react('nod'); ui.say(all ? 'It will not get away from you next time.' : 'Better already. They will be back in your Second Look.');
    ui.show({ kicker: 'PRACTICE', title: name, body: [`*${n}* of ${size} on your own.`, all ? 'Now look for it in your next game.' : 'What you missed comes back another day.'], buttons: [...(then ? [{ ...then, kind: 'gold' }] : []), { label: 'Three More', icon: 'again', kind: then ? 'blue' : 'gold', on: again }, { label: 'Menu', on: () => menu() }] });
  }
  function caught(n, size) {
    const more = Math.min(SET, due().length), all = n === size; if (all) { sfx.win(); tock.react('cheer'); } else tock.react('nod'); ui.say(all ? 'Every one. They did not get away this time.' : 'Good hunting. The rest will be back.');
    ui.show({ kicker: 'SECOND LOOK', title: all ? 'All Caught' : 'Set Done', tone: all ? 'win' : null, body: [`*${n}* of ${size} on your own this time.`], buttons: [...(more ? [{ label: `Second Look (${more})`, icon: 'again', kind: 'gold', on: again }] : []), { label: 'All Ranks', kind: more ? 'blue' : 'gold', on: open }, { label: 'Menu', on: () => menu() }] });
  }
  const quest = { day: null, today, ranks: RANKS.length, open, one, practise, train, get level() { return state().skill; }, solved: (kinds) => { const b = state().best; return RANKS.reduce((n, r) => n + (b[r.id] || 0) * r.mix.filter(k => kinds.includes(k)).length / SET, 0); }, // about how many of these you solved in your best sets, for what happened before there was a notebook
    begin: (id) => { const r = RANKS.find(r => r.id === id); id === 'place' ? place() : r ? begin(r) : open(); }, stop() { live = false; turn++; }, missed(id) { S.miss = { ...S.miss, [id]: [0, today() + TUNE.back[0]] }; keep(); }, earned: () => RANKS.filter(earned).length, get due() { if (!live) S = state(); return due(); }, get state() { return S; }, get question() { return q && { ...q, ans: now(), step }; }, get game() { return game; } };
  return quest;
}
