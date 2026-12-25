// Xeno: what the names in the game mean, said once each on the tip card, at the moment a new player first needs it. hint.js holds the tips that
// say what to do; these say what a thing is. They tell him how the ship works, never what he is going to unlock.
//   const words = createWords({ hint, own, calm, lit })     calm() = nothing is covering the tip card (the Maker's close-up, the menu);  lit() = is Xeno full of light
//   words.tell('crystal')   as soon as it is calm, if he was never told;   words.update()   before hint.update
//   words.clear()           forget what was waiting (dev.js)
// Any other message goes first. A word that gets no turn, or loses its card before he could read it, comes back at the next calm moment, also after he closed the
// game (kept as 'owe-crystal'). Only one that really showed counts as told.
// A name that was told is kept with the followed tips (save key 'hints'), as 'word-crystal'.
import { RANK } from './hint.js';
export const WORDS = {
  hello: ['This Is Xeno', 'It Chose You To Look After It.'],
  light: ['Xeno Is Full Of Light', 'Playing Turns Light Into Crystals.'],
  empty: ['Xeno Is Out Of Light', 'Feed Xeno First To Grow A Crystal.'],
  crystal: ['Your First Crystal!', 'Three Can Wake Something On The Ship.'],
  maker: ['Meet The Maker', 'It Turns Crystals Into Gear For Xeno.'],
  jobs: ['The Ship Needs Your Help', 'Every Mission Earns You Something.'],
};
const AFTER = { feed: 'light', crystal: 'crystal' }; // the first time he follows this tip, he is told that word. Someone who has long done it isn't
const READ = 5, CALM = 1.5; // seconds a card stays, and how long the card must have been empty before a word is told

export function createWords({ hint, own, calm, lit }) {
  let wait = [], out = null; const key = (n) => 'word-' + n, tell = (n, card = WORDS[n]) => { if (!hint.knows(key(n)) && !wait.some(w => w.n === n)) { wait.push({ n, card }); if (WORDS[n]) hint.owe(n, true); } };
  const fits = (n) => (n === 'light' ? lit() : n === 'empty' ? !lit() : true), done = (n) => { hint.done(key(n)); hint.owe(n, false); wait = wait.filter(w => w.n !== n); }; // a late one still has to be true
  const recall = () => { for (const n in WORDS) if (hint.owes(n)) tell(n); }; recall();
  hint.onDone = (n) => { if (AFTER[n]) tell(AFTER[n]); };
  return {
    tell, clear() { wait = []; out = null; recall(); },
    update() {
      const j = own.awake() && own.job(); wait = wait.filter(w => WORDS[w.n] || (j && w.n === 'job-' + j.id)); // a job that is over needs no words
      if (!calm()) return; if (j) { tell('jobs'); tell('job-' + j.id, [`Mission: ${j.name}`, j.how]); } // each new job says what to do
      if (out || hint.busy || hint.quiet < CALM) return; const w = wait.find(w => fits(w.n)); if (!w) return;
      out = w; hint.flash(...w.card, { rank: RANK.word, secs: READ, end: (read) => { if (out !== w) return; out = null; if (read) done(w.n); } });
    },
  };
}
