// Chess Quest: what happens on the board. The hall's menu, the piece refresher (lessons.js) and the Free Board (only ?free=1 opens it). Full games are in match.js, challenges in quest.js.
import { Chess } from './lib/chess.js';
import { LESSONS, letterOf, reach, fewest, par } from './lessons.js';
import { near, sqX, sqZ, Y0 } from './board.js';
import { Save } from './save.js';
import { speedTest } from './engine.js';
import { HAND } from './tock.js';
import { createMatch } from './match.js';
import { LEVELS } from './levels.js';
import { createQuest, questCheck } from './quest.js';
import { createDaily, dailyCheck } from './daily.js';
import { createRun } from './run.js';
import { createCloser } from './closer.js';
import { createTray } from './tray.js';
import { createReactions } from './reactions.js';
import { SETS } from './pieces.js';
import { createCelebration } from './celebrate.js';
import { createTrophies } from './trophies.js';
import { createSparks } from './sparks.js';
import { createNotebook } from './notebook.js';
import { createTrain } from './train.js';
import { createGames } from './games.js';
import { createMachine } from './machine.js';
import { createSkills } from './skills.js';

const NICE = ['Tidy.', 'Like clockwork.', 'Smooth as oil.', 'My springs approve.', 'Precisely so.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const RESTING = new Set(['menu', 'settings', 'lessons', 'ladder', 'trophies', 'quest', 'train', 'games']); // menus with nothing being played
const PROMO = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']];

export function createPlay({ board, ui, control, tock, sfx, voice, engine, later, raise, inVR, V, hall, scene, camera, dolly, home, clock, renderer }) {
  let match = null, quest = null, daily = null, run_ = null, train = null, skills = null, games = null, learn = Save.json('learn', {}), view = 'none', at = { l: 0, s: 0 }, run = 0; // run: a new number whenever the view changes, so late timers can tell
  const stepsDone = (l) => l.steps.filter((_, i) => learn[l.id]?.[i] != null).length, done = (l) => stepsDone(l) === l.steps.length;
  const soon = (secs, fn) => { const r = run; later(secs, () => { if (r === run) fn(); }); };
  const enter = (v) => { view = v; run++; train?.entered(v); match?.stop(); quest?.stop(); run_?.stop(); games?.stop(); closer.leave(); control.use(null); board.unmark(); tray.show(null); ui.took(null); board.sit('w'); party.stop(); trophies.home(); machine.hide(); board.root.visible = true; };
  const closer = createCloser({ scene, camera, dolly, board, control, ui, sfx, inVR, home });
  const machine = createMachine({ scene, sfx }); control.panels.push(machine); // his skill machine stands where the board does
  const tray = createTray(board.root), captured = (game, wait = 0.1) => { const g = view === 'game' || view === 'free' ? game : null; tray.show(g, wait); ui.took(g && { who: view === 'game' ? ['You', match.robot.name] : ['White', 'Black'], me: near, ...tray.list() }); }; board.onSync = captured;
  const reactions = createReactions({ tock, board, control, ui, sfx }), trophies = createTrophies({ scene, save: Save }), sparks = createSparks({ scene, renderer });
  const party = createCelebration({ scene, camera, board, tock, ui, sfx, hall, control, trophies, sparks, inVR, home, stage: (on) => { view = on ? 'won' : 'game'; } }); // 'won' is the seat across from him, also when you play on the Big Board
  const glance = (s) => tock.lookAt(V(sqX(s), Y0, sqZ(s)));
  const START = () => { const m = {}; for (const row of new Chess().board()) for (const q of row) if (q) m[q.square] = q.color === 'w' ? q.type.toUpperCase() : q.type; return m; };

  // ---- the menu
  function menu(hello = false) {
    enter('menu'); board.set(START());
    ui.show({ kicker: 'CHESS WITH OLD TOCK', title: 'What Shall We Do?', hero: train.hero(),
      tiles: [{ label: match.saved() ? 'Continue' : 'Play', sub: LEVELS[match.savedRobot()]?.label || 'Six Levels', icon: 'tock', on: () => (match.saved() ? match.open() : match.pick()) }, { label: 'Challenges', sub: 'Find The Move', icon: 'target', on: () => quest.open() }, { label: 'Lessons', sub: 'Every Piece', icon: 'book', on: () => lessons() }],
      buttons: [skills.button(), daily.button(), ...(match.saved() && !inVR() ? [{ label: 'New Game', on: () => match.renew() }] : []), ...(match.review.last() ? [{ label: 'Review Last Game', icon: 'chat', on: () => match.review.open() }] : []), { label: 'Settings', on: () => settings() }] });
    ui.say(hello ? `Good evening. I am Old Tock. ${train.count ? 'Shall we train?' : 'Ten minutes with me, and your gears will shine.'}` : train.words()); if (hello) tock.react('nod'); book.wake();
  }
  // ---- settings. The hall (hall.js) and the chess sets (pieces.js) say what they offer; a row is only here if they do.
  function settings(say = 'Let us get comfortable.') {
    enter('settings'); board.set(START()); const again = (fn, words = '') => () => { fn(); settings(words); }, coach = Save.json('coach', true) !== false, cm = raise(0), sets = SETS;
    const rows = [
      ...(inVR() ? [{ label: 'Table Height', icon: 'height', value: cm ? `${cm > 0 ? '+' : '−'}${Math.abs(cm)} cm` : 'Normal', less: again(() => raise(-3)), more: again(() => raise(3)) }] : []),
      { label: 'Coach', icon: 'chat', options: [[true, 'On'], [false, 'Off']].map(([v, label]) => ({ label, sel: v === coach, on: again(() => Save.set('coach', v), v ? 'I will speak up before a big mistake.' : 'Not a word from me, then.') })) },
      { label: 'Chess Set', icon: 'knight', options: sets.LIST.map(([id, label]) => ({ label, sel: id === sets.id, on: again(() => sets.use(id)) })) },
      ...(hall ? [{ label: 'Time Of Day', icon: 'sunset', options: hall.TIMES.map(([id, label]) => ({ label, sel: id === hall.time, on: again(() => hall.setTime(id)) })) }] : []),
    ];
    ui.show({ kicker: 'CHESS WITH OLD TOCK', title: 'Settings', rows, buttons: [{ label: 'Sounds', on: () => sounds() }, { label: 'Menu', kind: 'gold', on: () => menu() }] }); ui.say(say);
  }
  function sounds(say = 'How loud shall the hall be?') { // a page of its own, so both lists stay short and the buttons big
    enter('settings'); board.set(START()); const again = (fn, words = '') => () => { fn(); sounds(words); };
    const rows = [
      { label: 'Robot Voice', icon: 'tock', options: [[true, 'On'], [false, 'Off']].map(([v, label]) => ({ label, sel: v === voice.on, on: again(() => { voice.on = v; }, v ? 'Testing, testing. Ah, there I am.' : 'As quiet as a stopped clock.') })) },
      ...(hall ? hall.SOUNDS.filter(([id]) => id !== 'rain' || hall.time === 'rain').map(([id, label]) => { const n = hall.volume(id); return { label, icon: { clocks: 'clock', music: 'music', rain: 'rain' }[id] || 'music', level: n, less: again(() => hall.setVolume(id, Math.max(0, n - 1))), more: again(() => hall.setVolume(id, Math.min(4, n + 1))) }; }) : []),
    ];
    ui.show({ kicker: 'SETTINGS', title: 'Sounds', rows, buttons: [{ label: 'Settings', on: () => settings() }, { label: 'Menu', kind: 'gold', on: () => menu() }] }); ui.say(say);
  }
  function lessons() {
    enter('lessons'); board.set(START()); const n = LESSONS.filter(done).length, next = LESSONS.findIndex(l => !done(l));
    ui.show({ kicker: 'PIECE LESSONS', title: 'Pick A Piece', body: [n === LESSONS.length ? 'All seven finished. Play any of them again.' : n ? `*${n}* of ${LESSONS.length} finished. Pick any lesson.` : 'Quick lessons for every piece. Skip what you know.'],
      tiles: LESSONS.map((l, i) => ({ label: l.name, icon: l.id, tick: done(l), kind: i === next ? 'gold' : 'blue', on: () => lesson(i) })), buttons: [{ label: 'Menu', on: () => menu() }] });
    ui.say(n === LESSONS.length ? 'Every piece, wound and ready.' : 'What shall we practise?');
  }

  // ---- a lesson step
  function lesson(li, si = null) {
    const l = LESSONS[li]; if (si == null) { si = l.steps.findIndex((_, i) => learn[l.id]?.[i] == null); if (si < 0) si = 0; }
    at = { l: li, s: si }; const st = l.steps[si]; enter('lesson'); st.fen ? moveStep(l, st) : coinStep(l, st);
    ui.say(st.say || (si === 0 || st.fen == null ? l.say : st.body[0])); if (st.fen && si > 0 && !st.say) ui.say(['Take your time.', 'Look before you leap.', 'What does the board tell you?'][si % 3]);
  }
  const card = (l, st, body, extra = []) => ui.show({ kicker: l.name.toUpperCase(), title: st.title, body, dots: { n: l.steps.length, done: at.s }, buttons: [...extra, { label: 'Start Over', on: () => lesson(at.l, at.s) }, { label: 'All Lessons', on: () => lessons() }] });
  function stepDone(l, st, moves, best) {
    const old = learn[l.id]?.[at.s]; if (old == null || moves < old) { const a = l.steps.map((_, i) => learn[l.id]?.[i] ?? null); a[at.s] = moves; learn = { ...learn, [l.id]: a }; Save.set('learn', learn); }
    control.use(null); const last = at.s === l.steps.length - 1, all = LESSONS.every(done), li = at.l, si = at.s, nx = LESSONS.findIndex((x, i) => i > li && !done(x)), to = nx >= 0 ? nx : LESSONS.findIndex(x => !done(x));
    sfx.win(); tock.react(last ? 'cheer' : 'nod'); ui.say(st.done || (moves <= best ? pick(NICE) : 'You got there. There is a shorter way, if you like puzzles.'));
    const body = st.fen ? ['That\'s the one.'] : [moves <= best ? `*${moves}* moves. You can't do it in fewer.` : `*${moves}* moves. It can be done in ${best}.`]; if (last) body.push(all ? 'Every lesson is finished!' : `${l.name} finished.`);
    ui.show({ kicker: l.name.toUpperCase(), title: last ? 'Lesson Done' : 'Got It', tone: 'win', icon: last ? 'cup' : 'check', body, dots: { n: l.steps.length, done: si + 1 }, buttons: [last ? (to >= 0 ? { label: `Next: ${LESSONS[to].name}`, kind: 'gold', on: () => lesson(to) } : { label: 'Play Old Tock', kind: 'gold', on: () => (match.saved() ? match.open() : match.pick()) }) : { label: 'Next', kind: 'gold', on: () => lesson(li, si + 1) }, { label: 'Try Again', on: () => lesson(li, si) }, { label: 'All Lessons', on: () => lessons() }] });
  }
  // collect every coin with one piece
  function coinStep(l, st) {
    const ch = letterOf(l), own = st.own || [], best = par(l, st); let s = st.at, coins = [...st.coins], n = 0;
    board.set({ [s]: ch, ...Object.fromEntries(own.map(o => [o, 'P'])) }, coins);
    const show = () => card(l, st, [`Collect every coin with your ${l.name.toLowerCase()}.`, n ? `Moves: *${n}*` : `It can be done in *${best}*.`]); show();
    control.use({ canPick: (x) => x === s, targets: () => reach(ch, s, coins, own),
      wrong: () => ui.say(`Not quite. ${l.say}`),
      drop(a, b) {
        n++; board.move(a, b, { fast: this.fast }); s = b; sfx.place(); glance(b);
        if (coins.includes(b)) { coins = coins.filter(c => c !== b); board.coin(b); sfx.coin(st.coins.length - coins.length); }
        if (!coins.length) { soon(0.6, () => stepDone(l, st, n, best)); control.use(null); }
        else if (!isFinite(fewest(ch, s, coins, own))) { control.use(null); sfx.no(); tock.react('no'); ui.say('Ah. Pawns never go back. Wind it up and try again.'); ui.show({ kicker: l.name.toUpperCase(), title: 'Stuck', body: ['No way to reach the last coin from here.'], dots: { n: l.steps.length, done: at.s }, buttons: [{ label: 'Try Again', kind: 'gold', on: () => lesson(at.l, at.s) }, { label: 'All Lessons', on: () => lessons() }] }); }
        else show();
        return true;
      } });
  }
  // find the right kind of move in a real position
  function moveStep(l, st) {
    const game = new Chess(st.fen); board.clear(); board.sync(game);
    const hint = { label: 'Hint', kind: 'gold', on: () => { ui.say(st.hint); tock.react('think'); } }; card(l, st, st.body, [hint]);
    const rules = rulesFor(game, { hide: st.hide, wrong(a, b) { const g = st.wrong === 'guard' ? game.attackers(b, 'b') : []; tock.react('no'); if (g.length) { board.mark(b, 'bad'); for (const x of g) board.mark(x, 'bad'); const nm = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[game.get(g[0]).type]; ui.say(`The ${nm} on ${g[0]} is watching ${b}.`); } else ui.say('Not a legal move. Look again.'); },
      after(m) {
        if (st.ok(m)) { control.use(null); glance(m.to); soon(0.7, () => stepDone(l, st, 1, 1)); return; }
        control.use(null); tock.react('think'); ui.say('A legal move, but not the one we are after. ' + st.hint); soon(0.9, () => { game.undo(); board.sync(game); control.use(rules); });
      } });
    control.use(rules);
  }

  // make a move in the game and show it on the board
  // byHand: Old Tock picks the piece up and carries it, which takes HAND.done seconds
  function apply(game, move, fast = false, byHand = false) {
    const m = game.move(move), a = m.from, b = m.to, row = b[1], how = byHand ? { ...HAND, hop: 0.085 } : { fast }, land = byHand ? HAND.wait + HAND.secs - 0.05 : 0, at = (secs, fn) => secs ? soon(secs, fn) : fn(); at(land, () => m.captured && !m.flags.includes('e') ? sfx.take() : sfx.place());
    if (m.flags.includes('e')) { board.take(b[0] + a[1], land); at(land, () => sfx.take()); }
    board.move(a, b, how); if (byHand) { soon(how.wait, () => sfx.pick()); tock.carry(board.things[b], how.wait, how.secs); } else glance(b); const rook = byHand ? { wait: land } : {};
    if (m.flags.includes('k')) board.move('h' + row, 'f' + row, rook); if (m.flags.includes('q')) board.move('a' + row, 'd' + row, rook);
    captured(game, land); if (m.promotion) board.become(b, m.color === 'w' ? m.promotion.toUpperCase() : m.promotion); // at once, so a quick next move finds the right piece
    return m;
  }

  // rules of a real game for control.js: legal moves, castling, en passant, promotion
  function rulesFor(game, { after, wrong, hide = false }) {
    const legal = (s) => game.moves({ square: s, verbose: true });
    return { hideTargets: hide, wrong, canPick: (s) => game.get(s)?.color === game.turn(), targets: (s) => [...new Set(legal(s).map(m => m.to))],
      drop(a, b) {
        const ms = legal(a).filter(m => m.to === b), fast = this.fast; if (!ms.length) return false;
        const play = (promotion) => after(apply(game, { from: a, to: b, promotion }, fast));
        if (!ms[0].promotion) { play(); return true; }
        const back = ui.model; control.use(null); board.move(a, b, { fast });
        // the pawn waits on the last row while you choose
        ui.show({ kicker: 'PROMOTION', title: 'Pick A Piece', body: ['Your pawn made it across.'], buttons: PROMO.map(([p, label], i) => ({ label, kind: i ? 'blue' : 'gold', on: () => { ui.show(back); const o = board.things[b]; if (o) { delete board.things[b]; board.things[a] = o; } play(p); } })) }); return true;
      } };
  }

  // ---- Free Board: move both sides, by the rules. Not on the menu: ?free=1 and the smoke test use it
  function free() {
    enter('free'); const game = new Chess(); board.clear(); board.sync(game); let rules;
    const show = () => {
      const over = game.isGameOver(), side = game.turn() === 'w' ? 'White' : 'Black', title = game.isCheckmate() ? 'Checkmate!' : over ? 'Draw' : game.inCheck() ? `${side} Is In Check` : `${side} To Move`;
      ui.show({ kicker: 'FREE BOARD', title, body: [game.isCheckmate() ? `${side === 'White' ? 'Black' : 'White'} wins.` : over ? (game.isStalemate() ? 'Stalemate: no legal move, but no check.' : 'Nobody can win from here.') : 'Move both sides. I will mind the rules.'],
        buttons: [{ label: 'Take Back', on: () => { if (game.undo()) { run++; board.sync(game); control.use(rules); sfx.click(); show(); } } }, { label: 'New Board', on: () => free() }, { label: 'Look Closer', icon: 'eye', on: () => closer.open(game, () => { show(); control.use(game.isGameOver() ? null : rules); }) }, { label: 'Menu', on: () => menu() }] });
    };
    rules = rulesFor(game, { wrong: () => tock.react('no'), after(m) { control.use(game.isGameOver() ? null : rules); if (game.isCheckmate()) { sfx.win(); tock.react('cheer'); ui.say('Checkmate. Beautifully done.'); } else if (game.inCheck()) { tock.react('think'); ui.say('Check.'); } else ui.say(''); show(); } });
    control.use(rules); show(); ui.say('Your board. Try anything you like.'); play.game = game;
  }

  // ---- ?engine=1: the engine's speed on this device
  function engineTest() {
    enter('engine'); board.set(START()); let slow = 0, n = 0, sum = 0, busy = false; play.frame = (ms) => { if (busy) { slow = Math.max(slow, ms); sum += ms; n++; } };
    const show = (rows, title) => ui.show({ kicker: 'ENGINE TEST', title, body: [`Loaded in ${(engine.loadMs / 1000).toFixed(1)} s`, ...rows.map(r => `Depth ${r.depth}: ${(r.avg / 1000).toFixed(2)} s, slowest ${(r.max / 1000).toFixed(2)} s`), n ? `Frames: ${(sum / n).toFixed(1)} ms, worst ${slow.toFixed(0)} ms` : ''].filter(Boolean), buttons: [{ label: 'Run Test', kind: 'gold', on: go }, { label: 'Menu', on: () => menu() }] });
    async function go() { if (busy) return; slow = n = sum = 0; busy = true; const r = run; ui.say('Thinking. You should feel no stutter.'); try { const out = await speedTest(engine, (rows) => { if (r === run) show(rows, 'Running...'); }); busy = false; play.speed = out; if (r === run) { show(out, 'Done'); ui.say('There. Tell Matthew these numbers.'); } } catch (e) { busy = false; if (r === run) ui.show({ kicker: 'ENGINE TEST', title: 'It Failed', body: [e.message], buttons: [{ label: 'Menu', on: () => menu() }] }); } }
    ui.show({ kicker: 'ENGINE TEST', title: 'Engine Speed', body: ['Measures how fast the chess engine thinks on this device. Takes under a minute.'], buttons: [{ label: 'Run Test', kind: 'gold', on: go }, { label: 'Menu', on: () => menu() }] }); ui.say('Shall we see how fast I think?');
  }

  const book = createNotebook({ save: Save, engine, resting: () => ['menu', 'none', 'settings', 'lessons', 'lesson', 'ladder', 'trophies', 'quest', 'train', 'skills'].includes(view) }); // he reads your games when nothing else needs the engine
  const parts = { board, ui, control, tock, sfx, engine, later, save: Save, inVR, rulesFor, apply, enter, menu, closer, reactions, party, trophies, book, train: () => train, practise: (...a) => quest.practise(...a) }; match = createMatch(parts); quest = createQuest({ ...parts, run: () => run_ }); daily = createDaily({ ...parts, quest }); run_ = createRun({ ...parts, quest, clock }); train = createTrain({ ...parts, quest, match, start: START, skills: () => skills, stage: (on) => { view = on ? 'trained' : 'game'; } }); skills = createSkills({ ...parts, quest, machine });
  games = createGames({ ...parts, scene, camera, renderer, sparks, soon });
  const play = { menu, games, knock: () => games.knock(play.resting), get resting() { return RESTING.has(view); }, settings, tray, closer, reactions, party, trophies, sparks, book, lessons, lesson, free, match, quest, questCheck, daily, dailyCheck, run: run_, train, skills, engineTest, leave() { enter('none'); ui.hide(); }, frame: null, game: null, speed: null, get view() { return view; }, get at() { return at; }, get learn() { return learn; } };
  return play;
}
