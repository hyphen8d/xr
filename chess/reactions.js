// Chess With Old Tock: the small things that make him feel alive while you play. He watches the piece you pick up, leans in
// when the game gets tense, drums his fingers while he thinks, and grumbles when he loses his queen. How each one looks is
// in tock.js; this file only decides when. It never uses the engine, so his face can't give a good move away.
//   const reactions = createReactions({ tock, board, control, ui, sfx })
//   reactions.update(dt)   every frame, before tock.update()      reactions.read(game)   the position changed: how tense is it? (none = not at all)
//   reactions.thinking(true)   his turn: chin in one hand, the other drumming, until thinking(false)
//   reactions.moved(m, game)   you moved, and the move stands: how many seconds he needs before he goes on
import { sqX, sqZ, Y0 } from './board.js';
import { WORTH } from './coach.js';
import * as THREE from 'three';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LINES = { // when his queen is taken
  even: ['Hrmph. A queen for a queen. Fair is fair.', 'Hmph. There go both our queens.'],
  free: ['Hrmph! Nobody was guarding my queen. My own fault.', 'Bah! I left my queen all alone.'],
  gone: ['My queen! Hrmph. I was fond of her.', 'Grrmph. Not my queen!', 'Rust and rivets! My queen!'],
};

// how tense is this position, from 0 to 1, and which square is it about? Only things anyone can see on the board
export function tension(game) {
  let v = 0, sq = null; const say = (n, s) => { if (n > v) { v = n; sq = s; } }; if (game.isGameOver()) return { v, sq };
  const all = game.board().flat().filter(Boolean), other = (c) => (c === 'w' ? 'b' : 'w'); let lead = 0, big = 0;
  for (const q of all) {
    lead += (q.color === 'w' ? 1 : -1) * WORTH[q.type]; if (q.type !== 'p' && q.type !== 'k') big++;
    if (q.type === 'k' && q.color === game.turn() && game.inCheck()) say(1, q.square);
    if (q.type === 'q') { const by = game.attackers(q.square, other(q.color)); if (by.length && (by.some(s => game.get(s).type !== 'q') || !game.attackers(q.square, q.color).length)) say(0.8, q.square); }
    if (q.type === 'p' && q.square[1] === (q.color === 'w' ? '7' : '2')) say(0.7, q.square);
  }
  if (big <= 6 && Math.abs(lead) <= 2) say(0.5, null); // few pieces left, and still anyone's game
  return { v, sq };
}

export function createReactions({ tock, board, control, ui, sfx }) {
  const p = new THREE.Vector3(), spot = (s) => p.set(sqX(s), Y0 + board.height(s) * 0.6, sqZ(s)); let was = null, now = { v: 0, sq: null }, next = 0;
  tock.onHand = (what) => (what === 'slap' ? sfx.slap() : sfx.drum());
  return {
    get now() { return now; },
    read(game = null) { now = game ? tension(game) : { v: 0, sq: null }; tock.tense = now.v; next = 0.5; },
    thinking(on) { if (on) tock.react('think'); tock.pondering = on; },
    moved(m, game) {
      if (m.captured !== 'q' || game.isGameOver()) return 0.4;
      const even = game.history({ verbose: true }).at(-2)?.captured === 'q', free = !game.moves({ verbose: true }).some(x => x.to === m.to);
      tock.react('grumble'); ui.say(pick(LINES[even ? 'even' : free ? 'free' : 'gone'])); return 2.6;
    },
    update(dt) {
      const held = control.held, s = held?.from || control.selected;
      if (s && s !== was) tock.curious(); was = s;
      if (held) tock.lookAt(held.o.position, 0.3); // his eyes follow it for as long as you carry it
      else if (s && board.things[s]) tock.lookAt(spot(s), 0.3);
      else if (now.sq && (next -= dt) < 0) { next = 4 + Math.random() * 4; if (board.things[now.sq]) tock.lookAt(spot(now.sq), 1.6); } // back and forth between the trouble and you
    },
  };
}
