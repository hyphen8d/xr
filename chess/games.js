// Chess With Old Tock: his secret games, behind the wind-up key on top of his head (secret.js finds the tap). Matthew wants them kept
// apart from the chess menu, so the key is the only way in, and this page the only place that lists them.
//   games.knock(resting)   the key was tapped. resting: nothing is being played, so the games can come out      games.pick()   the page
//   A game has open(), stop(), update(dt), on, and sub (the small words on its tile). To add one: make it here and give it a line in LIST
import * as THREE from 'three';
import { createFour } from './four.js';
import { createCheckers } from './checkers.js';
import { createJack } from './jack.js';
import { createCups } from './cups.js';
import { createColors } from './colors.js';

export function createGames(parts) {
  const { ui, tock, sfx, sparks, save, enter, menu, soon } = parts, at = new THREE.Vector3(); let kept = save.json('secret', null) || {}, knocked = false;
  const store = { get data() { return kept; }, keep(more) { kept = { ...kept, ...more }; save.set('secret', kept); } }; // chess:secret, shared with four.js
  const more = { ...parts, store, exit: () => pick() }, four = createFour(more), checkers = createCheckers(more), jack = createJack(more), cups = createCups(more), colors = createColors(more), LIST = [['Four In A Row', 'four', four], ['Checkers', 'checkers', checkers], ['Blackjack', 'cards', jack], ['Cups', 'cups', cups], ['Colors', 'colors', colors]];
  function pick(first = false) {
    enter('games'); if (!kept.found) store.keep({ found: true });
    // a number stays with its word: on a small page the score breaks after the comma, never before the last number
    ui.show({ kicker: 'OLD TOCK\'S SECRET GAMES', title: 'Pick A Game', body: ['For a break between trainings.'], tiles: LIST.map(([label, icon, g]) => ({ label, icon, sub: g.sub.replace(/ (?=\d)/g, '\u00a0'), on: () => g.open() })), buttons: [{ label: 'Back To Chess', icon: 'home', on: () => menu() }] });
    ui.say(first ? 'My secret games. Not a word to the chess pieces!' : 'What shall it be?');
  }
  return {
    pick, four, checkers, jack, cups, colors, panels: [four, cups, colors], get framed() { return LIST.find(([, , g]) => g.on && g.FACES)?.[2]; }, // framed: a game that isn't on the chessboard, so screen.js has to fit it
    stop() { knocked = false; for (const [, , g] of LIST) g.stop(); }, update(dt) { for (const [, , g] of LIST) g.update(dt); },
    knock(resting) {
      if (knocked) return; tock.whirl(1.4); for (let i = 0; i < 5; i++) soon(i * 0.09, () => sfx.tick()); if (!resting) { ui.say(LIST.some(([, , g]) => g.on) ? 'That tickles!' : 'That tickles! Try it again from the menu.'); return; }
      const first = !kept.found; knocked = true; tock.mood('wow', 1.6); tock.key.getWorldPosition(at); at.y += 0.05; sparks.burst(at, first ? 90 : 30, 0.7, { life: 1, g: 0.5 }); if (first) { store.keep({ found: true }); sfx.win(); }
      ui.say(first ? 'Oh! You found my secret key! Come, I will show you.' : 'Time for a break? Splendid.'); soon(first ? 2.6 : 1.1, () => pick(first));
    },
  };
}
