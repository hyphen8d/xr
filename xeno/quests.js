// Xeno: one wish a day and the Missions. mind.js tells what happens; this counts it and hands out the thanks.
//   const quests = createQuests({ own, data, things, hint, snd, rig, ... })
//   quests.tell('catch', { float, fast, clean, air, toy })   also 'stroke' (zone), 'doze', 'asks' (Xeno is showing its wish), 'visit' (a new day?)
//                    'cuddle' (a good long stroke), 'grown' (a crystal came off its tail), 'tug' and 'light' (a round with that toy)
//   quests.wish()    things it looks at to show its wish, or null
//   quests.line()    one line for the Maker's sign (the menu and the bar show wishLive / missionLive from help.js)
// A wish waits until it is done, however many days that takes. The next one comes on the next day he plays.
import { RANK } from './hint.js';
import { ON, trusts } from './care.js';
import { TOYS, WAKE } from './own.js';

export const WISHES = {
  spots: { text: 'Pet Three Different Spots.', need: 3, look: [] },
  float: { text: 'Catch A Toy While Floating.', need: 1, look: ['blue', 'toy'] },
  fast: { text: 'Catch A Toy While Super Fast.', need: 1, look: ['gold', 'toy'] },
  clean: { text: 'Three Catches, No Bounces.', need: 3, look: ['toy'], when: (d) => d.stage >= 3 }, // small ones always let it bounce first
  nap: { text: 'Rest A Hand On It Until It Sleeps.', need: 1, look: [], when: (d) => trusts(d, 'doze') },
  disc: { text: 'Catch The Glide Disc In The Air.', need: 1, look: ['disc'], when: (d, own) => own.hasToy('disc') },
  tug: { text: 'Play Tug With The Ribbon.', need: 1, look: ['ribbon'], when: (d, own) => own.hasToy('ribbon') },
  light: { text: 'Let Xeno Catch The Light Five Times.', need: 1, look: ['wand'], when: (d, own) => own.hasToy('wand') },
};
const WORK = { cuddle: 'loom', grown: 'corners' }; // what moves a Mission along
const THANKS = ['spin', 'hop', 'howl'];

export function createQuests({ own, data, things, hint, snd, motes, rig, today, cheer, color, onToy, word = () => {} }) {
  const s = own.s; let quiet = 0, zones = {}, clock = 0;
  const now = () => (ON.wish && s.wish && !s.wish.done && WISHES[s.wish.id]) || null;
  function day() {
    if (!ON.wish || now() || (s.wish && s.wish.done === today())) return; zones = {};
    const pool = Object.keys(WISHES).filter(k => k !== s.wish?.id && (!WISHES[k].when || WISHES[k].when(data, own))); s.wish = { id: s.wishes ? pool[Math.random() * pool.length | 0] : 'spots', n: 0, done: '' }; quiet = 0; own.keep();
  }
  const nudge = () => { if (!own.awake() && own.left() >= WAKE) { word('maker'); hint.want('maker'); } };
  function step() {
    const w = now(); if (++s.wish.n < w.need) { own.keep(); snd.play('scan', { vol: 0.4 }); return; }
    s.wish.done = today(); const kind = THANKS[s.wishes++ % THANKS.length]; own.keep(); snd.play('unlock', { at: rig.head }); motes.puff(rig.head, { n: 40, color: 0xffd37a, speed: 0.7, size: 0.024, spread: 0.1 }); hint.flash('Wish Granted!', 'Xeno Made You A Crystal.', { rank: RANK.wish }); cheer(kind);
    setTimeout(() => things.shed(rig.head.clone(), color()), 900);
  }
  function work(id) { // one step of the Mission he is on, if this is it
    const j = own.job(), done = own.step(id); if (done) { snd.play('gift'); hint.flash('Mission Complete!', `You Got The ${TOYS[done.toy]}.`, { rank: RANK.mission }); onToy(done.toy); } else if (j?.id === id) { snd.play('glint', { at: rig.head }); motes.puff(rig.head, { n: 24, color: 0xffd37a, speed: 0.8, size: 0.022, spread: 0.1, up: 0.4 }); } // how far he is stands in the menu, and on the Missions card in Help
  }
  function tell(what, e) {
    if (what === 'visit') { day(); nudge(); return; } const w = now(), id = w && s.wish.id;
    if (what === 'asks') { if (w && clock > quiet) { if (hint.flash('Xeno Has A Wish', w.text)) quiet = clock + 75; } return; }
    if (what === 'catch') {
      if ((id === 'float' && e.float) || (id === 'fast' && e.fast) || (id === 'disc' && e.toy === 'disc' && e.air)) step();
      else if (id === 'clean') { if (e.clean) step(); else if (s.wish.n) { s.wish.n = 0; own.keep(); } }
      if (e.toy === 'disc') hint.done('disc'); if (e.float) work('air');
    } else if (WORK[what]) work(WORK[what]); else if (what === id && (what === 'tug' || what === 'light')) step(); else if (what === 'stroke' && id === 'spots' && e.zone && !zones[e.zone + '!']) { if ((zones[e.zone] = (zones[e.zone] || 0) + e.dt) > 0.7) { zones[e.zone + '!'] = true; step(); } }
    else if (what === 'doze' && id === 'nap') step();
  }
  return {
    tell, nudge, update(dt) { clock += dt; },
    wish() { const w = now(); if (!w) return null; return w.look.map(k => k === 'toy' ? things.orb.pos : things.items.find(o => o.food === k || o.toy === k)?.pos).filter(Boolean); },
    line() { const w = now(), j = own.job(); if (w) return `Wish: ${w.text}${w.need > 1 ? ` ${s.wish.n}/${w.need}` : ''}`; return j?.how ? `Mission: ${s.jobN} Of ${j.need} ${j.count}` : ''; },
  };
}
