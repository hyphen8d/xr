// Chess With Old Tock: the What's New card, opened from the version in the corner of the start card. Not in the headset.
//
// ADD A LINE HERE WITH EVERY CHANGE COLSON WOULD NOTICE. It goes in the top version, under new, better or fixed:
//   ['short-id', 'The change in a few words.', 'One short line about it, written for an 11-year-old.']
// The id is how the card knows he has seen it: use a new one for every line and never change it (the words can change).
// While a version is still growing it has building: true, and the start card keeps showing the last finished one. When
// Matthew says it's done: take building out, give it a date, raise GAME_VERSIONS.chess in version.js, copy its lines into
// the README's release notes, and start the next version above it with the first change after that.
// pic: a small picture for the version's biggest change, 760 x 340. A new picture needs a new file name, or browsers show the old one.
export const NEWS = [
  { version: 'Beta 3', building: true, pic: 'news-voice.jpg', alt: 'Old Tock saying Good evening!',
    new: [
      ['train', 'Train with Old Tock.', 'Press the big gold button. He picks a warm up, three puzzles and a game with one goal, just for you.'],
      ['skills', 'Your own skill machine.', 'Tap My Skills. Every gear is a chess skill, and the better you get, the faster it spins.'],
      ['voice', 'Old Tock talks now!', 'His words come one at a time, in his own gruff clockwork voice.'],
      ['levels', 'Six levels of Old Tock.', 'Beat one and the next one opens. The wins you already had still count.'],
      ['flyby', 'Fly round the hall.', 'Then swoop down into your seat at the table.'],
      ['reacts', 'Old Tock watches the game.', 'He eyes the piece you pick up, leans in when things get tense, and drums his fingers while he thinks. Try taking his queen!'],
      ['party', 'Beating Old Tock is a big deal now.', 'His king tips over, every clock chimes and it rains gears. In the headset, bump his fist!'],
      ['trophies', 'Six trophies to win.', 'One for each level, with your winning move engraved on it. They stand over the fireplace, and the levels you already beat count.'],
      ['champion', 'Something special for Level 6.', 'Beat it and look up.'],
      ['holo', 'Hologram chess pieces!', 'Colson\'s own idea. Pick Hologram in Settings, then take a piece and watch the sparks.'],
      ['gloves', 'New purple gloves in the headset.', 'Purple leather with gold stitches, brass knuckles and a gear on the back. They bend just like your own hands.'],
      ['around', 'Look round the hall.', 'On the iPad, tap Look Around in the corner, then drag. Pinch to see your trophies up close.'],
      ['key', 'Old Tock has a secret.', 'He is keeping something under his hat. Well, he would be, if he had a hat.'],
      ['cat', 'There is a cat by the fire!', 'Fast asleep on the rug. Watch it breathe, and look for a twitchy ear.'],
      ['key2', 'The secret got bigger.', 'If you know where to look, there is more than one now. One is for sharp eyes.'],
      ['key3', 'And one more secret.', 'That makes five. This one has a bell. Don\'t forget to ring it!'],
      ['again', 'Start Over.', 'More games let you begin again whenever you like.'],
      ['holo2', 'Holograms have spread.', 'Pick Hologram in Settings, then go back to the secret. Something in there lights up too.'],
      ['clocks', 'A clock collection.', 'Find the cuckoo clock, and the one with chess pieces for numbers.'],
      ['dad', 'Someone you know is on the wall.', 'Look at the portraits behind Old Tock. Nice hat!'],
      ['news', 'This list.', 'Tap the version on the start card to see what has changed.'],
    ],
    better: [
      ['brass', 'Brass, gears and number wheels.', 'Every panel looks like part of Old Tock\'s workshop now, and scores turn on clockwork wheels.'],
      ['kind', 'Kinder when you lose.', 'Old Tock tips his key and tells you something you did well.'],
      ['sounds', 'Sounds have their own page.', 'Settings is shorter, and its buttons are bigger in the headset.'],
      ['hall', 'More to see in the hall.', 'A clockmaker\'s workbench, a telescope, a cosy sofa and curtains.'],
      ['glow', 'The hall feels cosier.', 'The fire and lamps light up the floor, the furniture has shadows, and the wood looks like wood.'],
      ['plants', 'More plants in the hall.', 'A tall palm, a fern, ivy hanging from the bookcases, and a cactus on a window sill. Can you find them all?'],
      ['catfur', 'The cat has real stripes now.', 'And whiskers, white paws and a curly tail. Tap Look Around and get closer.'],
      ['globe', 'A globe of the real world.', 'It stands by the fire. Can you find where you live?'],
      ['tidy', 'A tidier skill machine.', 'The small gears are gone, so your own gears have more room to spin.'],
      ['logo', 'A new logo.', 'With Old Tock\'s own face on it.'],
      ['color', 'Numbers you can spot.', 'Your gears, your best scores and the square in a hint light up in color.'],
      ['heart', 'A gold heart.', 'Look just under the logo on the start card.'],
    ],
    fixed: [
      ['stool', 'Old Tock was floating!', 'From behind, you could see he had no seat. Now he has a stool.'],
      ['after6', 'Play on after Level 6.', 'Beating the top level could stop the next game from opening. Not any more.'],
      ['pillars', 'The pillars hold up the roof.', 'They used to stop just short of it. Now each one carries a beam.'],
      ['trays', 'Captured pieces stay on the table.', 'Their trays used to hang over the edge, and they vanished on the Big Board.'],
    ] },
  { version: 'Beta 2', date: 'December 2026',
    new: [
      ['name', 'A new name.', 'Chess Quest is now Chess With Old Tock.'],
      ['black', 'Play as Black.', 'Or White, or let Surprise Me pick.'],
      ['fixit', 'Fix It.', 'Find the better move for your own mistakes after a game, then practice that kind.'],
      ['clock', 'Beat The Clock.', 'Solve as many puzzles as you can in three minutes.'],
      ['daily', 'Daily Puzzle.', 'One special position a day. Keep your streak going!'],
      ['keys', 'Keyboard shortcuts.', 'H for a hint, Z to take back, V to change the view, M for the menu.'],
      ['sky', 'Look up!', 'Shooting stars at night, and distant thunder when it rains.'],
    ],
    better: [
      ['bigboard', 'Big Board.', 'A much bigger board on an iPad, phone or computer.'],
      ['roof', 'Light through the glass roof.', 'It changes with the time of day.'],
      ['secret', 'No spoilers.', 'The review lets you hunt for a free piece you missed before it tells you.'],
    ],
    fixed: [
      ['twice', 'One Hint button.', 'Hint and Take Back no longer show up twice on a screen.'],
      ['cover', 'Menus stay off the board.', 'Even when an iPad is held upright.'],
      ['playfirst', 'Play comes first.', 'No more greyed-out Enter VR when there is no headset.'],
    ] },
  { version: 'Beta 1', date: 'December 2026',
    new: [
      ['b1-games', 'Full games.', 'With hints, Take Back, and a game that waits for you.'],
      ['b1-coach', 'A coach.', 'Old Tock warns you before a big mistake and says why.'],
      ['b1-review', 'Game review.', 'See the moments that mattered in your last game.'],
      ['b1-quest', 'Challenges.', '2,407 positions in six ranks, from Pawn to King.'],
      ['b1-lessons', 'Lessons.', 'Seven short ones, from Rook to Special Moves.'],
      ['b1-closer', 'Look Closer.', 'Shrink and stand on the board.'],
      ['b1-free', 'Free Board.', 'Move both sides yourself.'],
      ['b1-hands', 'Your own hands.', 'In the headset, the gloves follow your fingers.'],
      ['b1-hall', 'The clock tower hall.', 'Sunset, night or a rainy evening.'],
      ['b1-sets', 'Three chess sets.', 'Classic Wood, Marble and Robot.'],
    ] },
];
const PARTS = [['new', 'New'], ['better', 'Better'], ['fixed', 'Fixed']];
const linesOf = (v) => PARTS.flatMap(([k]) => v[k] || []);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// button = the version on the start card, card = the What's New card, start = the page they both stand on
export function createNews({ save, button, card, start }) {
  const list = card.querySelector('.list'), all = NEWS.flatMap(linesOf).map(l => l[0]);
  const seen = () => { const s = save.json('news', []); return Array.isArray(s) ? s : []; };
  const dot = () => { const s = seen(), fresh = all.some(id => !s.includes(id)); button.classList.toggle('fresh', fresh); button.setAttribute('aria-label', button.innerText.trim() + (fresh ? ', something new to see' : '')); };
  function version(v, open, known) {
    const d = el('details'), s = el('summary'); d.open = open; s.append(el('b', '', v.version), el('span', v.building ? 'tag' : '', v.building ? 'Still Being Built' : v.date)); d.append(s);
    if (v.pic) { const i = el('img', 'pic'); i.src = v.pic; i.alt = v.alt; i.width = 760; i.height = 340; i.draggable = false; d.append(i); }
    for (const [k, title] of PARTS) {
      if (!v[k]?.length) continue; const ul = el('ul'); d.append(el('h3', k, title), ul);
      for (const [id, what, more] of v[k]) { const li = el('li', known.length && !known.includes(id) ? 'fresh' : ''); li.append(el('b', '', what), ' ' + more); ul.append(li); } // the first time everything is new, so nothing is marked
    }
    if (v.building) d.append(el('p', 'more', 'More is on the way!'));
    return d;
  }
  const api = {
    NEWS, get on() { return start.classList.contains('reading'); },
    open() { const known = seen(); list.replaceChildren(...NEWS.map((v, i) => version(v, i === 0, known))); start.classList.add('reading'); list.scrollTop = 0; save.set('news', all); dot(); card.querySelector('button').focus({ preventScroll: true, focusVisible: false }); },
    close() { if (!api.on) return; start.classList.remove('reading'); button.focus({ preventScroll: true, focusVisible: false }); },
  };
  button.onclick = api.open; card.querySelector('button').onclick = api.close; addEventListener('keydown', (e) => { if (e.key === 'Escape') api.close(); }); dot();
  return api;
}
