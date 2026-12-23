// Chess Quest: Beat The Clock. Solve as many challenge positions as you can before three minutes are up or you miss three, and try to
// beat your best. They start easy and get harder with every one you solve, the same way each run, so scores can be compared.
// Your clock only runs on your turn, like a real chess clock: never while Black moves or an answer is shown, so slow hands and
// slow animations cost nothing. The time stands on the chess clock beside the board (clock.js), and on a screen in the panel (#run).
// What you miss goes into Second Look (quest.js). Positions and their first hints come from quest.js too.
//   const run = createRun({ ...the parts play.js has..., rulesFor, apply, enter, menu, quest, clock });   run.open()   run.begin()   run.update(dt)
import * as THREE from 'three';
import { Chess } from './lib/chess.js';
import { ALL, KINDS } from './quest.js';
import { canvasTexture } from './kit.js';

export const RULES = {
  secs: 180, misses: 3,         // whichever comes first ends the run (the card in open() says so in words)
  from: 420, up: 32, to: 1780,  // the first position's rating, how much each solved one adds, and the hardest (Lichess puzzle ratings)
  seen: 400,                    // how many positions to remember, so the next runs bring new ones
};
const pick = (a) => a[Math.floor(Math.random() * a.length)], mmss = (s) => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
export const level = (solved) => Math.min(RULES.to, RULES.from + solved * RULES.up);
// the next position: close to the level, not one you had lately, and not the same kind twice in a row
export function nextId(solved, seen = [], used = [], rnd = Math.random) {
  const want = level(solved), old = new Map(seen.map((id, i) => [id, i])), last = ALL[used.at(-1)]?.kind; let best = null, bd = Infinity;
  for (const p of Object.values(ALL)) { if (used.includes(p.id)) continue; const d = Math.abs(p.rating - want) + rnd() * 80 + (p.kind === last ? 100 : 0) + (old.has(p.id) ? 200 + (RULES.seen - old.get(p.id)) : 0); if (d < bd) { bd = d; best = p.id; } } // the longest ago comes back first
  return best;
}

// the time, the score and the misses: on the chess clock's dials, and in the panel on a screen
function createReadout(face, inVR) {
  const W = 1024, H = 372, dials = face.material.map, tex = canvasTexture(W, H, () => {}), g = tex.image.getContext('2d'), el = document.getElementById('run'); let shown = '';
  const dial = (x, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, 186, 183, 0, 7); g.fill(); }; // the brass rings are this big
  return {
    show(time, solved, missed, low, over = false) { // over: the card has the result, so only the dials show it
      const key = [time, solved, missed, low, over].join(); if (key === shown) return; shown = key;
      g.clearRect(0, 0, W, H); dial(256, low ? '#ff9c8a' : '#fbf1da'); dial(768, '#fbf1da');
      g.fillStyle = '#152033'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '150px "Lilita One", system-ui, sans-serif'; g.fillText(time, 256, 194); g.fillText(solved, 768, 150);
      for (let i = 0; i < RULES.misses; i++) { const x = 768 + (i - (RULES.misses - 1) / 2) * 76, y = 272; g.beginPath(); g.arc(x, y, 28, 0, 7); g.fillStyle = i < missed ? '#c8402f' : '#c3ae7c'; g.fill(); if (i < missed) { g.strokeStyle = '#fbf1da'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 11, y - 11); g.lineTo(x + 11, y + 11); g.moveTo(x + 11, y - 11); g.lineTo(x - 11, y + 11); g.stroke(); } }
      tex.needsUpdate = true; face.material.map = tex;
      if (el) { el.hidden = over || inVR(); el.classList.toggle('low', low); el.innerHTML = `<b>${time}</b><span>${solved} Solved</span><i aria-label="${missed} missed">${'<u class="x">✕</u>'.repeat(missed)}${'<u></u>'.repeat(RULES.misses - missed)}</i>`; }
    },
    hide() { shown = ''; face.material.map = dials; if (el) el.hidden = true; },
  };
}

export function createRun({ board, ui, control, tock, sfx, later, save, rulesFor, apply, enter, menu, quest, clock, inVR, book }) {
  const state = () => ({ best: 0, runs: 0, seen: [], ...save.json('run', {}) }), face = createReadout(clock.face, inVR);
  let S = state(), turn = 0, live = false, ticking = false, left = 0, solved = 0, missed = 0, was = 0, used = [], q = null, game = null, step = 0; // ticking: it is your turn. was: the best before this run
  const keep = () => save.set('run', S), soon = (secs, fn) => { const t = turn; later(secs, () => { if (live && t === turn) fn(); }); };
  const readout = () => face.show(mmss(left), solved, missed, left <= 10);
  const card = (title, body) => ui.show({ kicker: 'BEAT THE CLOCK', title, body, buttons: [{ label: 'End Run', icon: 'check', on: () => finish('ended') }] });

  function open() { // the rules, and the best so far
    enter('run'); S = state(); board.clear();
    ui.show({ kicker: 'BEAT THE CLOCK', title: 'Three Minutes', body: ['Solve as many as you can. Three misses end the run.', 'The clock only runs on your turn.', S.best ? `Your best: *${S.best}*.` : 'No best yet. Set one!'],
      buttons: [{ label: 'Start', icon: 'clock', kind: 'gold', on: begin }, { label: 'All Ranks', on: () => quest.open() }, { label: 'Menu', on: () => menu() }] });
    ui.say(S.best ? `${S.best} is the number to beat.` : 'I will wind the clock. You find the moves.');
  }
  function begin() { enter('run'); S = state(); live = true; left = RULES.secs; solved = missed = 0; was = S.best; used = []; readout(); ui.say('Wound up and ready. Go!'); ask(); }
  function ask() { // a new position: Black's last move, then it's yours
    turn++; q = ALL[nextId(solved, S.seen, used)]; used.push(q.id); step = 0; S.seen = [q.id, ...S.seen.filter(x => x !== q.id)].slice(0, RULES.seen); keep();
    game = new Chess(q.fen); board.clear(); board.sync(game); card(KINDS[q.kind].title, [KINDS[q.kind].body]);
    soon(0.45, () => { apply(game, q.pre); soon(0.4, ready); });
  }
  const rules = { after: (m) => answer(m), wrong: () => { tock.react('no'); if (game.inCheck()) ui.say('You are in check.'); } }; // a move that isn't allowed is not a miss
  function ready() {
    const p = step ? q.line[step - 1] : q.pre, t = [[p.slice(0, 2), 'last'], [p.slice(2, 4), 'last']]; if (game.inCheck()) t.push([game.findPiece({ type: 'k', color: 'w' })[0], 'bad']);
    board.trail(t); control.use(rulesFor(game, rules)); ticking = true;
  }
  function answer(m) {
    ticking = false; control.use(null); turn++; const good = m.lan === q.line[step], done = game.isCheckmate() || (good && step + 1 >= q.line.length);
    if (!good && !done) return miss();
    board.trail([[m.from, 'good'], [m.to, 'good']]);
    if (!done) { soon(0.35, () => { apply(game, q.line[step + 1]); step += 2; card(KINDS[q.kind].title, [KINDS[q.kind].then]); soon(0.4, ready); }); return; }
    book.puzzle(q.kind, 2, 'r', q.rating); solved++; if (solved > S.best) { S.best = solved; keep(); } // kept at once: leaving in the middle never loses a best
    readout(); sfx.coin((solved - 1) % 8); if (solved % 5 === 0) { tock.react('nod'); ui.say(`*${solved}!* ${pick(['Keep winding.', 'Like clockwork.', 'My gears can hardly keep up.'])}`); } else if (was && solved === was + 1) ui.say('That is a new best. Go on!'); else ui.say('');
    soon(0.45, ask);
  }
  function miss() { // show the right move, then go on
    missed++; quest.missed(q.id); book.puzzle(q.kind, 0, 'r', q.rating); readout(); sfx.no(); tock.react('think'); ui.say(missed < RULES.misses ? pick(['Not that one. This one.', 'Close. Here it is.', 'Ah. Look here.']) : 'That is three. Here is the last one.');
    game = new Chess(q.fen); game.move(q.pre); for (const x of q.line.slice(0, step)) game.move(x); board.trail([]);
    soon(0.5, () => { board.sync(game); soon(0.25, () => { const m = apply(game, q.line[step]); board.trail([[m.from, 'good'], [m.to, 'good']]); soon(1.5, () => missed < RULES.misses ? ask() : finish('missed')); }); });
  }
  function finish(why) {
    const n = solved, gone = missed, best = n > was; enter('run'); S.runs++; keep(); face.show(mmss(left), n, gone, false, true);
    if (best) { sfx.win(); tock.react('cheer'); } else tock.react('nod');
    ui.say(best ? (was ? 'A new best! The whole hall heard that tick.' : 'A fine first run. Now there is a number to beat.') : n === was && n ? 'Level with your best. One more next time.' : 'Good run. The clock is ready when you are.');
    ui.show({ kicker: 'BEAT THE CLOCK', title: best ? 'New Best!' : { time: 'Time Is Up', missed: 'Three Misses', ended: 'Run Done' }[why], tone: best ? 'win' : null, body: [`You solved *${n}*. ${best ? (was ? `Your old best was ${was}.` : 'That is your first best.') : `Your best is *${S.best}*.`}`, ...(gone ? [`${gone === 1 ? 'The one' : `The ${gone}`} you missed will be back tomorrow in Second Look.`] : [])],
      buttons: [{ label: 'Go Again', icon: 'again', kind: 'gold', on: begin }, { label: 'All Ranks', on: () => quest.open() }, { label: 'Menu', on: () => menu() }] });
  }
  return {
    open, begin, stop() { live = ticking = false; turn++; face.hide(); },
    update(dt) { if (!live || !ticking) return; const s = Math.ceil(left); left -= dt; if (Math.ceil(left) !== s) { readout(); if (left > 0 && left <= 10) sfx.tick(); if (s === 31) ui.say('Thirty seconds.'); } if (left <= 0) { left = 0; finish('time'); } },
    get best() { return state().best; }, get now() { return { live, ticking, left, solved, missed, step, id: q?.id, ans: q?.line[step] }; }, set left(s) { left = s; }, get game() { return game; },
  };
}
