// Chess With Old Tock: Train, the gold button. About ten minutes that Old Tock plans himself: a warm up (two puzzles that got away),
// three puzzles on the skill that needs it most, then a real game with one goal. Ten of your moves (or the end of the game) finish the
// training, and you can play on. Stop whenever you like: every step you finished stays finished for the rest of the day.
//   const train = createTrain({ ...the parts play.js has..., quest, match });   train.hero()   train.open()   SKILLS   needOf(lines, day)
// What he knows about you comes from notebook.js. The puzzles are played by quest.js (quest.train), the game by match.js, which asks train
// for the goal to show (look), whether to stop for the finish (pause), and tells it when the game is over (over).
import { WORTH } from './coach.js';
import { LEVELS } from './levels.js';

// How a training is put together, in one place
export const PLAN = { warm: 2, drill: 3, moves: 10, lately: 10, rust: 10 }; // puzzles, puzzles, your moves in the game, answers per skill he looks at, days until a skill gets rusty
// from: your hidden rating (quest.js) before he brings a skill up himself. You can always pick it
export const SKILLS = [
  { id: 'free', name: 'Free Pieces', icon: 'pawn', kinds: ['free'], from: 0 },
  { id: 'escape', name: 'Escaping Check', icon: 'king', kinds: ['escape'], from: 0 },
  { id: 'save', name: 'Safe Pieces', icon: 'queen', kinds: ['save', 'bait'], from: 0 },
  { id: 'fork', name: 'Forks', icon: 'knight', kinds: ['fork'], from: 500 },
  { id: 'mate', name: 'Checkmates', icon: 'target', kinds: ['mate', 'mate2'], from: 0 },
  { id: 'pin', name: 'Pins', icon: 'bishop', kinds: ['pin', 'skewer'], from: 650 },
  { id: 'trick', name: 'Clever Tricks', icon: 'special', kinds: ['guard', 'disco'], from: 850 },
];
const left = (had) => { const n = Math.max(1, PLAN.moves - had); return `${n} ${n === 1 ? 'move' : 'moves'} to go`; }, skillOf = (id) => SKILLS.find(s => s.id === id), NUM = ['No', 'One', 'Two', 'Three'];
// how much a skill needs training, about 0 to 1.3. lines: [[day, score 0 to 2, ...]], oldest first. before: solved before there was a notebook
export function needOf(lines, day, before = 0) {
  if (!lines.length) return 0.55 - Math.min(before, 8) * 0.03; const L = lines.slice(-PLAN.lately), right = (L.reduce((n, l) => n + l[1] / 2, 0) + 1.2) / (L.length + 2); // two made-up answers in between, so one slip isn't everything
  return 1 - right + Math.min(14, Math.max(0, day - L.at(-1)[0])) / 14 * 0.35;
}
// how a skill is going: 'new', 'rusty' (slipping, or left alone too long; a good practice cleans it), 'slow', 'good' or 'humming'
export function stateOf(lines, day, before = 0) {
  if (!lines.length) return before ? 'slow' : 'new'; const mean = (L) => L.reduce((n, l) => n + l[1] / 2, 0) / L.length, late = lines.slice(-3);
  if (day - lines.at(-1)[0] >= PLAN.rust || (late.length > 2 && mean(lines.slice(-5)) < 0.35 && late.filter(l => l[1] === 2).length < 2)) return 'rusty';
  const m = mean(lines.slice(-PLAN.lately)); return m >= 0.85 && lines.length > 5 ? 'humming' : m >= 0.6 ? 'good' : 'slow';
}
const WORD = { new: 'New', rusty: 'Rusty', slow: 'Getting There', good: 'Strong', humming: 'Humming' }; export const wordFor = (...a) => WORD[stateOf(...a)];

// The goal of the game: one question to ask before each move. What counts is only what happened on the board.
const GOALS = {
  q: { label: 'Is My Queen Safe?', icon: 'queen', won: 'Your Queen Stayed Safe', why: (n) => `${n > 2 ? 'A few times' : n > 1 ? 'Twice' : 'Once'} lately your queen was caught napping. Not this time?` },
  r: { label: 'Are My Rooks Safe?', icon: 'rook', won: 'Your Rooks Stayed Safe', why: () => 'Your rooks have been wandering off. Shall we keep an eye on them?' },
  all: { label: 'Are My Pieces Safe?', icon: 'lock', won: 'You Kept Your Pieces Safe', why: () => 'One question before each move. It wins more games than any trick.' },
  free: { label: 'What Can I Take For Free?', icon: 'target', why: () => 'I leave a piece lying about now and then. See if you spot it.' },
};
// the best goal for the mistakes in your last games: { id, n }
export function goalFor(games) {
  const n = {}; for (const [, kind, , piece] of games.slice(-5).flatMap(g => g.slips || [])) { const k = piece === 'q' || piece === 'r' ? piece : piece && piece !== 'p' ? 'all' : kind === 'free' ? 'free' : null; if (k) n[k] = (n[k] || 0) + 1; }
  const id = ['q', 'all', 'r', 'free'].sort((a, b) => (n[b] || 0) - (n[a] || 0))[0]; return n[id] ? { id, n: n[id] } : { id: 'all', n: 0 };
}
// how the goal is going, read from the moves themselves, so Take Back always counts right. from: the first move that counts
// { moves: yours so far, run: moves in a row without losing a piece you should have kept, lost: how many of those, took: pieces won for free }
export function score(game, me, from, id) {
  const h = game.history({ verbose: true }), yours = game.turn() === me ? game.moves({ verbose: true }) : [], out = { moves: 0, run: 0, lost: 0, took: 0 };
  for (let i = from; i < h.length; i++) {
    const back = (k) => { const r = h[k + 1]; return (r ? r.to === h[k].to && r.captured : yours.some(x => x.to === h[k].to)) ? WORTH[h[k].promotion || h[k].piece] : 0; }; // what the piece that took cost, if it was (or can be) taken in turn
    const m = h[i], next = h[i + 1]; if (m.color !== me) continue; out.moves++; out.run++;
    if (m.captured && next && WORTH[m.captured] - back(i) >= 2) out.took++;
    if (next?.captured && WORTH[next.captured] >= 3 && (id === 'all' || id === 'free' || next.captured === id) && WORTH[next.captured] - (m.captured && m.to === next.to ? WORTH[m.captured] : 0) - back(i + 1) >= 2) { out.lost++; out.run = 0; }
  }
  return out;
}

export function createTrain({ board, ui, tock, sfx, save, enter, menu, book, quest, match, start, stage, skills }) {
  const blank = () => ({ n: 0, last: [], on: null, ...save.json('train', {}) });
  let S = blank(), arm = false, live = false, from = 0, base = 0; // live: the training's game is on the table. from, base: where this sitting of it began, and your moves before that
  const fresh = () => { if (save.writing) S = blank(); }, keep = () => save.set('train', S), day = () => quest.today(), done = () => S.last.at(-1)?.[0] === day() && !going();
  const going = () => S.on?.day === day() && skillOf(S.on.skill) ? S.on : null; // a training left halfway waits until midnight
  const linesOf = (s) => s.kinds.flatMap(k => book.log(k)).sort((a, b) => a[0] - b[0]);
  function pick() { // the skill that needs it most, but not the same one time after time
    const lately = S.last.slice(-2).map(l => l[1]), rating = quest.level;
    return SKILLS.map((s, i) => { const L = linesOf(s); return { s, n: !L.length && rating < s.from ? -1 : needOf(L, day(), quest.solved(s.kinds)) - (lately.at(-1) === s.id ? 0.4 : lately.includes(s.id) ? 0.15 : 0) - i * 0.001 }; }).sort((a, b) => b.n - a.n)[0].s;
  }
  const skill = () => skillOf(going()?.skill) || pick();
  const level = () => LEVELS[match.savedRobot() || match.unlocked().at(-1)];
  const show = (m) => { enter('train'); board.set(start()); ui.show(m); };
  const MENU = { label: 'Menu', on: () => menu() }, STOP = { label: 'Stop Here', icon: 'home', on: () => menu() };

  // the three steps, as the card shows them. n: the one you are at (3 = all done)
  function steps(n) {
    const on = going(), s = skill(), due = Math.min(PLAN.warm, quest.due.length), got = (a, all) => { const k = a.filter(Boolean).length; return k === all ? `${all === 2 ? 'Both' : `All ${NUM[all].toLowerCase()}`} on your own` : k ? `${NUM[k]} on your own` : 'You worked them all out'; };
    return [
      { icon: 'again', label: 'Warm Up', sub: on?.warm ? got(on.warm, PLAN.warm) : due > 1 ? 'Two puzzles that got away' : due ? 'One that got away, and one more' : 'Two quick puzzles' },
      { icon: s.icon, label: s.name, sub: on?.drill ? got(on.drill, PLAN.drill) : 'Three puzzles of one kind' },
      { icon: 'tock', label: 'A Game With One Goal', sub: n > 2 ? `${on.had} ${on.had === 1 ? 'move' : 'moves'}, one goal` : on?.had ? left(on.had) : `${level().label}, ${match.savedRobot() ? 'right where you left it' : 'a new game'}` },
    ].map((x, i) => ({ ...x, state: i < n ? 'done' : i === n ? 'now' : '' }));
  }
  const at = () => { const on = going(); return !on?.warm ? 0 : !on.drill ? 1 : 2; };
  function open(words = '') {
    fresh(); const n = at(), s = skill(), L = linesOf(s), rusty = wordFor(L, day()) === 'Rusty';
    show({ kicker: 'TRAINING', title: 'Today With Old Tock', plan: steps(n), buttons: [{ label: n ? 'Carry On' : 'Start Training', icon: n ? 'next' : 'key', kind: 'gold', on: go }, ...(n < 2 ? [{ label: 'Pick Another Skill', icon: 'list', on: choose }] : []), MENU] });
    ui.say(words || (n ? 'Right where we stopped.' : !L.length && !quest.solved(s.kinds) ? `${s.name}. We have not tried that yet.` : rusty ? `${s.name}. A little rusty lately. Let us fix that.` : `${s.name} today. Three puzzles, then a game.`)); tock.react(n ? 'nod' : 'think');
  }
  function begin(id) { S.on = going() ? { ...S.on, skill: id } : { day: day(), skill: id, warm: null, drill: null, had: 0, goal: null }; keep(); }
  function put(what) { S.on = { ...S.on, ...what, day: day() }; keep(); } // still today's, even if midnight passes on the way
  function choose() {
    const now = skill(); show({ kicker: 'TRAINING', title: 'Pick A Skill', body: ['What would you like to work on today?'], tiles: SKILLS.map(s => ({ label: s.name, icon: s.icon, sub: wordFor(linesOf(s), day(), quest.solved(s.kinds)), kind: s === now ? 'gold' : 'blue', on: () => { begin(s.id); open(`${s.name} it is.`); } })), buttons: [{ label: 'Back', icon: 'back', on: () => open() }, MENU] }); ui.say('Your choice. I like all of them.');
  }
  function go() { if (!going()) begin(pick().id); [warm, drill, goal][at()](); }

  function warm() {
    const due = quest.due.slice(0, PLAN.warm); quest.train({ ids: due, mix: Array(PLAN.warm - due.length).fill(0).map((_, i) => ['mate', 'free'][i]), easy: 120, kick: 'TRAINING 1 OF 3: WARM UP', stop: STOP, ended: (marks) => { put({ warm: marks }); drill(); } });
    ui.say(due.length ? 'This one got away once. Not today.' : 'Two quick ones, to get the springs moving.');
  }
  function drill() {
    const s = skill(); quest.train({ ids: [], mix: Array(PLAN.drill).fill(0).map((_, i) => s.kinds[i % s.kinds.length]), easy: 0, kick: `TRAINING 2 OF 3: ${s.name.toUpperCase()}`, stop: STOP, ended: (marks) => { put({ drill: marks }); sfx.win(); goal(); } });
    ui.say(`Warmed up. Now, ${s.name.toLowerCase()}. Three of them.`);
  }
  function goal() {
    const g = S.on.goal && GOALS[S.on.goal] ? { id: S.on.goal, n: 0 } : goalFor(book.games()), G = GOALS[g.id]; put({ goal: g.id });
    show({ kicker: 'TRAINING 3 OF 3: A GAME', title: 'One Goal', body: ['Before you let go of a piece, ask:'], goal: { label: G.label, icon: G.icon }, buttons: [{ label: 'Let Us Play', icon: 'next', kind: 'gold', on: () => { arm = true; match.saved() ? match.open() : match.open(true, match.unlocked().at(-1)); } }, STOP] });
    ui.say(S.on.had ? 'Back to it. The same goal as before.' : G.why(g.n)); tock.react('think');
  }

  // ---- while the game is on. match.js asks these
  const now = (game, me) => { const g = S.on.goal, id = 'qr'.includes(g) && !game.findPiece({ type: g, color: me }).length ? 'all' : g, s = score(game, me, from, id); return { ...s, id, all: base + s.moves }; }; // once the queen is traded, he watches the rest
  function look(game, me) { // what the card adds
    if (!live || !S.on) return {}; const s = now(game, me), G = GOALS[s.id];
    const sub = s.id === 'free' ? (s.took ? `${s.took} taken so far` : `Look at every ${me === 'w' ? 'black' : 'white'} piece`) : s.run > 1 ? `Safe for ${s.run} moves so far` : s.lost && !s.run ? 'That one got away. Watch the next' : left(s.all);
    return { kicker: `TRAINING 3 OF 3: ${level().label.toUpperCase()}`, goal: { label: G.label, icon: G.icon, sub } };
  }
  const best = (s) => { // the kindest true thing to say about today
    const { warm: w, drill: d } = S.on, { id } = s, n = (a) => a.filter(Boolean).length, sk = skill();
    if (id !== 'free' && s.moves >= 5 && !s.lost) return { label: GOALS[id].won, icon: GOALS[id].icon }; if (n(d) === d.length) return { label: `${sk.name}: Three Out Of Three`, icon: sk.icon };
    if (s.took) return { label: s.took > 1 ? `You Won ${s.took} Pieces For Free` : 'You Spotted A Free Piece', icon: 'target' }; if (n(w) === w.length) return { label: 'You Got Both Warm Ups', icon: 'again' };
    return n(d) ? { label: `${sk.name}: ${NUM[n(d)]} On Your Own`, icon: sk.icon } : { label: 'You Never Gave Up', icon: 'gear' };
  };
  function finish(game, me) { // it counts: written down once
    const skill = S.on.skill, s = now(game, me), b = best(s), plan = (S.on.had = s.all, steps(3)); S = { ...S, n: S.n + 1, last: [...S.last, [day(), S.on.skill]].slice(-10), on: null }; keep(); live = false; return { b, plan, skill };
  }
  function card({ b, plan }, buttons) {
    sfx.win(); tock.react('cheer'); ui.say(S.n === 1 ? 'Your first training, done. I could hear those gears turning.' : `That makes *${S.n}* trainings. Listen to those gears go.`);
    ui.show({ kicker: 'TRAINING DONE', title: 'Well Trained', tone: 'win', goal: { ...b, sub: 'What you did best today' }, plan, buttons });
  }
  const train = {
    open, PLAN, get skill() { return skill(); }, get count() { return S.n; }, get live() { return live; }, get state() { return S; },
    hero() { fresh(); return { label: 'Train', sub: going() ? 'Carry on where we stopped' : `About 10 minutes: ${skill().name}`, icon: 'key', kind: 'gold', on: () => open() }; },
    words: () => going() ? 'Shall we finish our training?' : done() ? 'Well trained today. What next?' : 'Ten minutes with me? I know just what to oil.',
    entered(view) { live = view === 'game' && arm; arm = false; if (live) { from = null; base = S.on.had || 0; } }, // any other way into a game is just a game
    ready(game) { if (live && from == null) from = game.history().length; }, look,
    pause(game, me, on) { // ten moves made: stop for the good news, then play on
      if (!live) return false; const s = now(game, me); if (s.all < PLAN.moves) { if (S.on.had !== s.all) { S.on.had = s.all; keep(); } return false; }
      const f = finish(game, me); stage(true); card(f, [{ label: 'Keep Playing', kind: 'gold', on() { stage(false); on(); } }, { label: 'See My Skills', icon: 'machine', on: () => skills().open(f.skill) }, MENU]); return true;
    },
    over(game, me) { if (!live) return null; const f = finish(game, me); return { label: 'Finish Training', icon: 'key', kind: 'gold', on: () => { enter('train'); skills().stand(f.skill); card(f, [{ label: 'See My Skills', icon: 'machine', kind: 'gold', on: () => skills().open(f.skill) }, ...(match.review.last() ? [{ label: 'Review Game', icon: 'chat', on: () => match.review.open() }] : []), MENU]); } }; },
  };
  return train;
}
