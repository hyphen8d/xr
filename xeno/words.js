// Xeno: what the names in the game mean, said once each on the tip card, at the moment a new player first needs it. hint.js holds the tips that
// say what to do; these say what a thing is. They tell him how the ship works, never what he is going to unlock.
//   const words = createWords({ hint, own, calm })     calm() = nothing is covering the tip card (the Maker's close-up, the menu)
//   words.tell('crystal')   as soon as it is calm, if he was never told;   words.update()   before hint.update
//   words.clear()           forget what was waiting (dev.js)
// A name that was told is kept with the followed tips (save key 'hints'), as 'word-crystal'.
export const WORDS = {
  hello: ['This Is Xeno', 'It Chose You To Look After It'],
  light: ['Xeno Is Full Of Light', 'Playing Turns Light Into Crystals'],
  dark: ['Xeno Is Out Of Light', 'Feed It Fruit To Grow More Crystals'],
  crystal: ['Your First Crystal!', 'Three Can Wake Something On The Ship'],
  maker: ['Meet The Maker', 'It Turns Crystals Into Gear For Xeno'],
  jobs: ['The Ship Needs Your Help', 'Every Ship Job Earns You Something'],
};
const AFTER = { feed: 'light', crystal: 'crystal' }; // the first time he follows this tip, he is told that word. Someone who has long done it isn't
const READ = 5; // seconds a card stays

export function createWords({ hint, own, calm }) {
  let wait = []; const key = (n) => 'word-' + n, tell = (n, card = WORDS[n]) => { if (!hint.knows(key(n)) && !wait.some(w => w.n === n)) wait.push({ n, card }); };
  hint.onDone = (n) => { if (AFTER[n]) tell(AFTER[n]); };
  return {
    tell, clear() { wait = []; },
    update() {
      if (!calm()) return; const j = own.awake() && own.job(); if (j) { tell('jobs'); tell('job-' + j.id, [`Ship Job: ${j.name}`, j.how]); } // each new job says what to do
      if (wait.length && !hint.busy) { const { n, card } = wait.shift(); hint.done(key(n)); hint.flash(...card, READ); }
    },
  };
}
