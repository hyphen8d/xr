// Xeno: the Help cards. Each is one picture, a few words, and only shows once it is something he can really do.
//   const cards = cardsNow({ data, own, screen })   what to try next comes first: [{ id, title, text, tag, look }]
// Pictures are xeno/help/<id>.webp, taken in the game itself by tools/xenohelp.cjs. Run that again when the look of things changes.
// Nothing here gives away sizes or powers he hasn't met yet.
import { ON, trusts, counted, FETCHES } from './care.js';
import { WISHES } from './quests.js';
import { WAKE, CATALOG } from './own.js';

const wishOf = (own) => { const w = own.s.wish; return ON.wish && w && !w.done && WISHES[w.id] ? { ...WISHES[w.id], n: w.n } : null; };
export const petted = (d) => counted(d) || d.dayPet > 0, played = (d) => (counted(d) ? FETCHES : Math.min(FETCHES, d.dayFetch));
// text: [in the headset, on a screen];  say: the text, when it changes as he plays;  when: is it possible at all;  now: is it a good next step;  done: finished for today
export const CARDS = [
  { id: 'egg', title: 'Warm The Egg', text: ['Hold your hands close until it hatches', 'Press and hold on it until it hatches'], when: (d) => !d.born, now: () => true },
  { id: 'pet', title: 'Pet Xeno', text: ['Every day it loves another spot. Find it and keep petting: red sparks gather into a heart crystal', 'Press and drag on it. Every day it loves another spot. Find it, and sparks make a heart crystal'], when: (d) => d.born, now: (d) => !petted(d), done: petted },
  { id: 'feed', title: 'Feed It Light', text: ['Fruit fills it with light. Point at Feed and pinch, then hold one to its mouth', 'Fruit fills Xeno with light. Tap Feed, then drag one to its mouth'], when: (d) => d.born, now: (d) => !d.light },
  { id: 'play', title: 'Play Fetch', text: ['Point at Play and pinch, then grab the orb and throw it', 'Tap Play, then drag the orb and flick up'], when: (d) => d.born, now: (d) => played(d) < FETCHES, done: (d) => played(d) >= FETCHES },
  { id: 'wish', title: 'Xeno Has A Wish', text: ['', ''], when: (d, own) => d.born && wishOf(own), now: () => true, say: (d, own) => { const w = wishOf(own); return w.text + (w.need > 1 ? ` (${w.n} of ${w.need})` : ''); } },
  { id: 'crystal', title: 'Make Crystals', text: ['Feed it, then play. Three catches turn its light into a crystal'], when: (d) => d.born },
  { id: 'dig', title: 'Buried Crystals', text: ['Now and then Xeno digs something up. Brush the moss off to see what it found', 'Now and then Xeno digs something up. Rub the moss off to see what it found'], when: (d) => d.born && d.fetches > 0 },
  { id: 'maker', title: 'The Maker', text: ['', ''], when: (d, own) => d.born && (own.awake() || own.left() > 0), now: (d, own) => (own.awake() ? CATALOG.some(it => !own.has(it.id) && own.left() + own.s.bank >= own.price(it)) : own.left() >= WAKE), say: (d, own, screen) => (!own.awake() ? `It turns crystals into gear for Xeno. It is asleep: ${WAKE} crystals wake it up` : `It turns crystals into gear for Xeno. ${screen ? 'Tap Make' : 'Point at Make and pinch'}, then choose`) },
  { id: 'jobs', title: 'Missions', text: ['', ''], when: (d, own) => d.born && own.awake() && own.job(), say: (d, own) => { const j = own.job(); return `Every mission earns you something. Now: ${j.how} (${own.s.jobN} of ${j.need})`; } },
  { id: 'wear', title: 'Dress It Up', text: ['Hold a hat near its head, or a collar near its neck. Pull it off to change', 'Choose what it wears at the Maker. Tap what it has on to take it off'], when: (d, own) => own.s.items.length > 0 },
  { id: 'days', title: 'Help It Grow', text: ['Pet it and play fetch to make a day count. It grows with your days together'], when: (d) => d.born, done: counted },
  { id: 'come', title: 'Call It Over', text: ['Hold out your open hand and wait', 'Hold the pointer near it and wait'], when: (d) => d.born && trusts(d, 'come') },
  { id: 'nap', title: 'Nap Time', text: ['Rest your hand on it and stay still', 'Press and hold on it without moving'], when: (d) => d.born && trusts(d, 'doze') },
  { id: 'disc', title: 'The Glide Disc', text: ['Throw it flat and it floats a long way', 'Drag it, then flick up. It floats a long way'], when: (d, own) => d.born && own.hasToy('disc') },
  { id: 'ribbon', title: 'The Tug Ribbon', text: ['Hold the ring and Xeno grabs the other end. Pull hard when it stops for breath', 'Drag the ribbon. Xeno grabs on. Pull away fast when it stops for breath'], when: (d, own) => d.born && own.hasToy('ribbon') },
  { id: 'wand', title: 'The Light Wand', text: ['Hold it and point. Xeno hunts the dot of light. Five catches make a song', 'Drag the wand around. Xeno hunts the dot of light. Five catches make a song'], when: (d, own) => d.born && own.hasToy('wand') },
];
export function cardsNow({ data: d, own, screen }) {
  const list = CARDS.filter(c => c.when(d, own)).map(c => { const done = !!c.done?.(d), now = !done && !!c.now?.(d, own); return { id: c.id, title: c.title, text: c.say ? c.say(d, own, screen) : c.text[screen ? 1 : 0] || c.text[0], done, now }; });
  const first = list.filter(c => c.now), rest = list.filter(c => !c.now && !c.done), done = list.filter(c => c.done);
  return [...first, ...rest, ...done].map(c => ({ ...c, tag: c.done ? 'Done Today' : c === first[0] ? 'Try This Next' : '' }));
}
const pics = {}; export function picture(id, ready) { let p = pics[id]; if (!p) { p = pics[id] = new Image(); p.src = new URL(`./help/${id}.webp`, import.meta.url).href; } if (!p.complete && ready) p.addEventListener('load', ready, { once: true }); return p; }
