// Chess With Old Tock: Checkers, the second of his secret games (games.js). It's played on the chessboard, with the same hands, taps
// and glowing squares as chess (control.js, board.js): ivory discs for you, copper for him,
// or discs of light (holodiscs.js) when Hologram is the piece set in Settings. A piece that has to jump glows, and a
// long jump is made one hop at a time. The rules and his play are in checkersmind.js. A game is kept until it ends.
//   const checkers = createCheckers({ ...play.js's parts, sparks, soon, exit })   checkers.open()   checkers.stop()   checkers.update()
import * as THREE from 'three';
import { TOP } from './room.js';
import { HAND } from './tock.js';
import { SQ, Y0, sqX, sqZ } from './board.js';
import { gear } from './carve.js';
import { merge, star } from './kit.js';
import { SETS } from './pieces.js';
import { holoDisc, holoCrown, holoLook, HIGH } from './holodiscs.js';
import { NAME, INDEX, start, moves as every, play, best, choose, WOUND } from './checkersmind.js';

const R = 0.0238, H = 0.011, SIZE = SQ * 0.98, STALE = 60, pick = (a) => a[Math.floor(Math.random() * a.length)]; // STALE: turns with nothing taken and no man moved before it's a draw
const SAY = {
  start: { 1: 'Ivory for you, copper for me. You go first.', [-1]: 'Copper goes first this time. That is me.' }, light: { 1: 'White light for you, red for me. You go first.', [-1]: 'Red goes first this time. That is me.' }, idle: ['Click, clack.', 'Hmm. A slippery spot.', 'Your turn. No rush.', 'My gears are turning.'],
  take: ['Hop! One for my tray.', 'Over you go!', 'Snip, snap.'], many: ['Hop, hop! I do enjoy that.', 'Boing, boing! Splendid.'], lost: ['Oof! Two at once!', 'Hop, hop, and there go my discs. Hrmph.'],
  crown: ['A crown for you! Kings go backward too.', 'All the way across! Your Majesty.'], mine: ['A crown! It suits me, no?', 'King me, if you please.'],
  won: ['Beaten! You hopped rings around me.', 'Not a move left. Bravo!'], end: ['I win this one. You made me work for it!', 'Click, clack, done. Once more?'], draw: 'Round and round we go. Let us call it a draw.',
};

function disc(mine) { // lying flat, its foot at 0
  const main = mine ? 0xeadfc2 : 0xb9582a, dark = mine ? 0x9c8353 : 0x6b2b10, pale = mine ? 0xb98a35 : 0xf6c07a, flat = (g) => g.rotateX(-Math.PI / 2), up = (y) => new THREE.Matrix4().makeTranslation(0, y, 0);
  return merge([{ g: new THREE.CylinderGeometry(R, R, H * 0.8, 30), color: main, matrix: up(H / 2) }, { g: new THREE.CylinderGeometry(R * 0.93, R * 0.93, H, 30), color: main, matrix: up(H / 2) }, { g: flat(new THREE.RingGeometry(R * 0.72, R * 0.8, 30)), color: dark, matrix: up(H + 0.0002) }, { g: mine ? flat(new THREE.ShapeGeometry(star(R * 0.6))) : flat(gear(R * 0.55, 9, 0.0006, { spokes: 0 })), color: pale, matrix: up(H + 0.0003) }]);
}
function crown() { // sits on a king: gold, with a ruby, so it shows from right above as well
  const parts = [{ g: new THREE.CylinderGeometry(0.0145, 0.0115, 0.009, 20, 1, true), color: 0xf0c468, matrix: new THREE.Matrix4().makeTranslation(0, 0.0045, 0) }, { g: new THREE.CylinderGeometry(0.0118, 0.0118, 0.003, 20), color: 0x8a1830, matrix: new THREE.Matrix4().makeTranslation(0, 0.0025, 0) }, { g: new THREE.SphereGeometry(0.0045, 10, 7), color: 0xe0304f, matrix: new THREE.Matrix4().makeTranslation(0, 0.006, 0) }];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 0.0145, z = Math.sin(a) * 0.0145; parts.push({ g: new THREE.ConeGeometry(0.0042, 0.008, 6), color: 0xf0c468, matrix: new THREE.Matrix4().makeTranslation(x * 0.97, 0.0125, z * 0.97) }, { g: new THREE.SphereGeometry(0.0026, 8, 6), color: 0xffe6a8, matrix: new THREE.Matrix4().makeTranslation(x, 0.0172, z) }); } return merge(parts);
}

export function createCheckers({ scene, board, ui, control, tock, sfx, sparks, save, enter, soon, exit }) {
  let kept = save.json('checkers', null) || {}, on = false, turn = 0, g = null, who = 1, opener = 1, quiet = 0, path = [], past = [], last = [], over = false, kinds = null, holo = false; // path: the squares of your jump so far
  const score = () => ({ won: 0, lost: 0, drawn: 0, level: 0, ...kept.score }), keep = (more) => { kept = { ...kept, ...more }; save.set('checkers', kept); }, wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); };
  const saveGame = () => keep({ game: { g, who, opener, quiet } }), count = (side) => g.filter(p => p * side > 0).length;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), p = new THREE.Vector3();

  function build() {
    const mat = (m, r) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m, side: THREE.FrontSide }), gold = mat(0.7, 0.28); gold.side = THREE.DoubleSide;
    const solid = { w: [disc(true), mat(0, 0.38)], b: [disc(false), mat(0.35, 0.34)], crown: [crown(), gold] }; let light = null; kinds = {};
    for (const k in solid) { const m = kinds[k] = new THREE.InstancedMesh(...solid[k], 24); m.frustumCulled = false; m.count = 0; scene.add(m); }
    SETS.onChange((id) => { holo = id === 'holo'; if (holo) light ||= { w: [holoDisc('w'), holoLook('w')], b: [holoDisc('b'), holoLook('b')], crown: [holoCrown(), holoLook('gold')] }; for (const k in kinds) [kinds[k].geometry, kinds[k].material] = (holo ? light : solid)[k]; });
  }
  function lay() { // put the discs where g says
    board.clear(); for (let i = 0; i < 64; i++) if (g[i]) { const o = new THREE.Object3D(), s = NAME(i); o.userData = { type: Math.abs(g[i]) === 2 ? 'M' : 'm', color: g[i] > 0 ? 'w' : 'b', checker: true }; o.scale.setScalar(SIZE); o.position.set(sqX(s), Y0, sqZ(s)); board.root.add(o); board.things[s] = o; }
  }

  // ---- your turn
  const options = () => every(g, 1).filter(m => path.every((s, i) => m.path[i] === s)), at = () => Math.max(0, path.length - 1);
  const rules = {
    canPick: (s) => options().some(m => m.path[at()] === INDEX(s)), targets: (s) => [...new Set(options().filter(m => m.path[at()] === INDEX(s)).map(m => NAME(m.path[at() + 1])))],
    wrong() { tock.react('no'); ui.say(options()[0]?.takes.length ? 'There is a jump to take. That is the rule! Look for the glow.' : 'Corner to corner, one step. Try a glowing square.'); },
    drop(a, b) {
      const fast = this.fast; if (!path.length) { past.push({ g, quiet, last }); path = [INDEX(a)]; } path.push(INDEX(b)); const m = options()[0], hit = m.takes[path.length - 2]; board.move(a, b, { fast }); tock.lookAt(p.set(sqX(b), Y0, sqZ(b)));
      if (hit != null) { board.take(NAME(hit), fast ? 0 : 0.2); sfx.take(); } else sfx.place(); last = [...path];
      if (path.length < m.path.length) { show(); glow(); control.use(rules); return true; } // and on it goes
      turn++; control.use(null); const n = m.takes.length; path = []; settle(m, 1); who = -1; saveGame(); show(); if (n > 1) { tock.react('grumble'); ui.say(pick(SAY.lost)); } wait(n > 1 ? 2.2 : 0.7, go); return true;
    },
  };
  function settle(m, side) { // a finished move: the new board, and a crown if it got one
    const to = NAME(m.path.at(-1)), was = g[m.path[0]]; g = play(g, m); quiet = m.takes.length || Math.abs(was) === 1 ? 0 : quiet + 1;
    if (g[m.path.at(-1)] !== was) wait(0.35, () => { const o = board.things[to]; if (!o) return; o.userData.type = 'M'; sfx.coin(3); sparks.burst(p.copy(o.position).setY(Y0 + 0.04), 40, 0.45, { life: 0.8, g: 0.5 }); ui.say(pick(side > 0 ? SAY.crown : SAY.mine)); if (side > 0) tock.react('nod'); });
  }
  function glow(more = []) { const must = who > 0 && !over && options()[0]?.takes.length ? [...new Set(options().map(m => m.path[at()]))].map(i => [NAME(i), 'good']) : []; board.trail([...last.map(i => [NAME(i), 'last']).filter(([s]) => !must.some(x => x[0] === s)), ...must, ...more]); }
  function show() {
    const you = who > 0 && !over, jump = you && options()[0]?.takes.length;
    ui.show({ kicker: 'CHECKERS', title: !you ? 'Old Tock Is Thinking' : path.length ? 'Jump Again!' : jump ? 'You Can Jump!' : 'Your Turn', tone: you ? null : 'him', counts: [{ n: count(1), label: 'Your Pieces' }, { n: count(-1), label: 'His Pieces' }], body: jump ? ['A jump has to be taken. The glowing piece can do it.'] : [],
      buttons: [...(you ? [{ label: 'Hint', kind: 'gold', on: hint }] : []), ...(you && past.length ? [{ label: 'Take Back', on: back }] : []), ...(you && count(1) + count(-1) + past.length !== 24 ? [{ label: 'Start Over', on: sure }] : []), { label: 'Other Games', icon: 'list', on: () => exit() }] });
  }
  function sure() { turn++; control.use(null); ui.show({ kicker: 'CHECKERS', title: 'Start Over?', body: ['This game will be gone.'], buttons: [{ label: 'Keep Playing', kind: 'gold', on: go }, { label: 'Start Over', on: fresh }] }); } // never throw a game away on one press
  function hint() { const m = path.length ? options()[0] : best(g, 1, 5), i = at(); if (!m) return; tock.react('think'); glow([[NAME(m.path[i]), 'good'], [NAME(m.path[i + 1]), 'good']]); ui.say(m.takes.length ? 'Hop from here to there!' : 'I would slide this one over there.'); }
  function back() { const w = past.pop(); if (!w) return; turn++; ({ g, quiet, last } = w); path = []; who = 1; lay(); saveGame(); sfx.click(); ui.say(pick(['Rewinding. I am good at that.', 'Tick, tock, back we go.'])); go(); }

  // ---- whoever's turn it is
  function go() {
    turn++; const all = every(g, who); if (!all.length) return end(-who); if (quiet >= STALE) return end(0); show(); glow(); if (who > 0) { control.use(rules); return; }
    control.use(null); tock.react('think'); wait(0.7 + Math.random() * 0.7, () => {
      const m = choose(g, score().level), n = m.takes.length; last = [...m.path];
      const hop = (i) => { // he picks it up once and sets it down on every square on the way
        const a = NAME(m.path[i]), b = NAME(m.path[i + 1]), w = i ? 0.14 : HAND.wait, hit = m.takes[i]; if (!i) wait(w, () => sfx.pick()); if (hit != null) board.take(NAME(hit), w + HAND.secs * 0.7); board.move(a, b, { wait: w, secs: HAND.secs, hop: 0.07 }); tock.carry(board.things[b], w, HAND.secs);
        wait(w + HAND.secs - 0.04, () => (hit != null ? sfx.take() : sfx.place())); if (i + 2 < m.path.length) { wait(w + HAND.secs + 0.12, () => hop(i + 1)); return; }
        wait(w + HAND.secs + 0.1, () => { settle(m, -1); who = 1; saveGame(); ui.say(n > 1 ? pick(SAY.many) : n ? pick(SAY.take) : Math.random() < 0.25 ? pick(SAY.idle) : ''); wait(0.45, go); });
      }; hop(0);
    });
  }
  function end(side) {
    over = true; control.use(null); board.trail([]); const s = score(), kind = side > 0 ? 'won' : side < 0 ? 'lost' : 'drawn', level = Math.max(0, Math.min(WOUND.length - 1, s.level + side)), now = { ...s, [kind]: s[kind] + 1, level }; opener = -opener; keep({ score: now, game: null, opener });
    if (side > 0) { sfx.win(); tock.react('cheer'); tock.whirl(1.5); sparks.gears(18, 0.8); sparks.burst(p.set(0, Y0 + 0.1, 0), 80, 0.9, { life: 1, g: 0.6 }); } else if (side) { sfx.coin(2); tock.react('tip'); } else tock.react('nod'); ui.say(side > 0 ? pick(SAY.won) : side ? pick(SAY.end) : SAY.draw);
    ui.show({ kicker: 'CHECKERS', title: side > 0 ? 'You Won!' : side ? 'Old Tock Wins' : 'Draw', tone: side > 0 ? 'win' : side ? 'him' : null, counts: [{ n: now.won, label: 'Your Wins' }, { n: now.lost, label: 'His Wins' }], body: [...(now.drawn ? [`Draws: ${now.drawn}.`] : []), ...(side > 0 && level > s.level ? ['He winds his springs one turn tighter.'] : [])], buttons: [{ label: 'Play Again', kind: 'gold', on: fresh }, { label: 'Other Games', icon: 'list', on: () => exit() }] });
  }
  function begin(was) { turn++; g = was?.g || start(); who = was?.who || opener; opener = was?.opener || opener; quiet = was?.quiet || 0; path = []; past = []; last = []; over = false; lay(); }
  function fresh() { opener = kept.opener || 1; keep({ game: null }); begin(null); ui.say((holo ? SAY.light : SAY.start)[who]); tock.react('nod'); show(); wait(0.6, go); }
  function open() {
    enter('checkers'); if (!kinds) build(); on = true; const was = kept.game; if (!was || was.g?.length !== 64) return fresh();
    begin(was); ui.say('Welcome back. I kept the board just as it was.'); tock.react('nod'); ui.show({ kicker: 'CHECKERS', title: 'Welcome Back', counts: [{ n: count(1), label: 'Your Pieces' }, { n: count(-1), label: 'His Pieces' }], buttons: [{ label: 'Keep Playing', kind: 'gold', on: go }, { label: 'Start Over', on: fresh }, { label: 'Other Games', icon: 'list', on: () => exit() }] });
  }
  function stop() { if (!on) return; on = false; turn++; board.clear(); for (const k of Object.values(kinds)) { k.count = 0; k.visible = false; } }

  // ---- drawing: a king is two discs and a crown (or, in light, a disc with a crown floating over it), and what was taken is stacked on the trays beside the board
  function update() {
    if (!on) return; const n = { w: 0, b: 0, crown: 0 }, add = (k, x, y, z, s = 1) => { if (n[k] < 24) kinds[k].setMatrixAt(n[k]++, M.compose(p.set(x, y, z), Q, S.setScalar(holo ? s * SIZE : s))); }, left = { w: 0, b: 0 }, tall = holo ? HIGH * SIZE : H;
    for (const o of board.root.children) { const u = o.userData; if (!u.checker) continue; const { x, y, z } = o.position, s = o.scale.x / SIZE; add(u.color, x, y, z, s); if (u.type !== 'M') continue; if (holo) add('crown', x, y, z, s); else { add(u.color, x, y + H * s, z, s); add('crown', x, y + H * 2 * s, z, s); } }
    for (const s in board.things) if (board.things[s].userData.checker) left[board.things[s].userData.color]++;
    for (const [k, side] of [['b', 1], ['w', -1]]) for (let i = 0; i < 12 - left[k]; i++) add(k, side * (0.35 + (i % 2 - 0.5) * 0.054), TOP + 0.0095 + tall * Math.floor(i / 6), -0.126 + (1 - Math.floor(i % 6 / 2)) * 0.062);
    for (const k in kinds) { kinds[k].count = n[k]; kinds[k].visible = n[k] > 0; kinds[k].instanceMatrix.needsUpdate = true; }
  }
  return { open, stop, update, get on() { return on; }, get state() { return { g, who, path, over, level: score().level }; }, set board(b) { g = b; path = []; lay(); }, go, get sub() { const s = score(); return kept.game ? 'Continue' : s.won + s.lost + s.drawn ? `You ${s.won}, Him ${s.lost}` : 'Hop And Crown'; } };
}
