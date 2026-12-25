// Xeno: what Colson owns and what everything costs. Only rules and numbers here; maker.js, wear.js and quests.js act on them.
//
// Crystals: pet.crystals is every crystal ever collected and never goes down. What he drops into the Maker is counted in own.spent,
//   so what he has left is the difference. The Maker keeps what he dropped in (own.bank) until it makes something with it.
// Things for his own bunk (GOODS) are made the same way and count in own.items too; bunk.js keeps which of them is out.
// Fruit, hats, collars and plain skins are bought. Toys come from Missions. Nothing is random, sold out or taken away.
export const CATALOG = [
  { id: 'goggles', name: 'Pilot Goggles', slot: 'hat', price: 5 },
  { id: 'cap', name: "Captain's Cap", slot: 'hat', price: 8 },
  { id: 'collar', name: 'Glow Collar', slot: 'neck', price: 5 },
  { id: 'scarf', name: 'Star Scarf', slot: 'neck', price: 8 },
  { id: 'reef', name: 'Reef Skin', slot: 'skin', price: 8 },
  { id: 'ember', name: 'Ember Skin', slot: 'skin', price: 12 },
];
export const GOODS = [ // one place in the bunk each (bunkplaces.js); does: what it says in the shop
  { id: 'quilt', name: 'Star Quilt', slot: 'bed', price: 0, does: 'Soft Enough For Two.' },
  { id: 'moss', name: 'Moss Blanket', slot: 'bed', price: 8, does: 'Tiny Flowers Open On It.' },
  { id: 'emberlamp', name: 'Ember Lamp', slot: 'lamp', price: 8, does: 'Makes The Whole Room Cozy.' },
  { id: 'tidelamp', name: 'Tide Lamp', slot: 'lamp', price: 10, does: 'Blue Waves Drift Over The Walls.' },
  { id: 'musicbox', name: 'Music Box', slot: 'shelf', price: 12, does: 'Plays Three Little Tunes.' },
  { id: 'chime', name: 'Wind Chime', slot: 'hook', price: 6, does: 'Rings When You Touch It.' },
  { id: 'jar', name: 'Firefly Jar', slot: 'hook', price: 8, does: 'Open It And Lights Drift Out.' },
  { id: 'lens', name: 'Picture Lens', slot: 'frame', price: 8, does: 'Takes A Picture Of Xeno.' },
  { id: 'comets', name: 'Comet Shower', slot: 'dial', price: 12, does: 'Comets Fly Past The Window.' },
  { id: 'icemoon', name: 'Ice Moon', slot: 'dial', price: 15, does: 'A New World Outside.' },
];
export const SHELVES = [ // how the Maker's things are sorted: who it is for, then where it goes (the slot). icon: icons.js
  { id: 'hat', who: 'xeno', name: 'Hats', icon: 'wear' }, { id: 'neck', who: 'xeno', name: 'Neck', icon: 'neck' }, { id: 'skin', who: 'xeno', name: 'Skins', icon: 'skin' },
  { id: 'bed', who: 'you', name: 'Bed', icon: 'bed' }, { id: 'lamp', who: 'you', name: 'Lamps', icon: 'lamp' }, { id: 'shelf', who: 'you', name: 'Shelf', icon: 'shelf' }, { id: 'hook', who: 'you', name: 'Hook', icon: 'hook' }, { id: 'frame', who: 'you', name: 'Frame', icon: 'frame' }, { id: 'dial', who: 'you', name: 'Window', icon: 'dial' },
];
export const WHO = [{ id: 'xeno', name: 'For Xeno', icon: 'xeno' }, { id: 'you', name: 'For You', icon: 'bunk' }];
export const forYou = (it) => GOODS.includes(it), onShelf = (id) => [...CATALOG, ...GOODS].filter(it => it.slot === id);
export const WAKE = 3; // crystals that start the Maker
export const FREE = 'Your First Hat Is Free.'; // on the Maker's card and sign until he has made it
export const JOBS = [  // one at a time; own.job is the one he is on. how: what to do, for someone who has never played;  count: what is counted, as in '1 Of 4 Glows'
  { id: 'maker', name: 'Start The Maker', need: WAKE },
  { id: 'air', name: 'Catch In The Air', need: 5, how: 'Feed Xeno Blue Fruit, Then Throw High.', count: 'Air Catches', toy: 'disc' },
  { id: 'loom', name: 'Pet Xeno', need: 4, how: 'Keep Petting Until Xeno Glows All Over.', count: 'Glows', toy: 'ribbon' },
  { id: 'corners', name: 'Grow Crystals', need: 2, how: 'Feed And Play Until Its Tail Grows A Crystal.', count: 'Crystals', toy: 'wand' },
];
export const TOYS = { disc: 'Glide Disc', ribbon: 'Tug Ribbon', wand: 'Light Wand' };
const blank = () => ({ spent: 0, bank: 0, items: [], worn: { hat: null, neck: null, skin: null }, free: 0, job: 0, jobN: 0, toys: [], wish: null, wishes: 0 });

export function createOwn({ save, crystals, use = 'saved' }) { // use: 'saved', 'blank' (a test creature) or 'demo' (?maker=1)
  const old = use === 'saved' ? save.json('own', null) || {} : {}, s = { ...blank(), ...old, worn: { ...blank().worn, ...old.worn } };
  if (use === 'demo') Object.assign(s, { job: 1, free: 1, toys: Object.keys(TOYS) });
  let out = 0; // crystals in his hand or on their way to the Maker
  const keep = () => save.set('own', s);
  return {
    s, keep, awake: () => s.job > 0, job: () => JOBS[s.job] || null, has: (id) => s.items.includes(id), hasToy: (id) => s.toys.includes(id),
    left: () => Math.max(0, crystals() - s.spent - out),
    price: (it) => (it.slot === 'hat' && s.free > 0 ? 0 : it.price),
    take() { if (crystals() - s.spent - out <= 0) return false; out++; return true; }, putBack() { out = Math.max(0, out - 1); },
    pay() { out = Math.max(0, out - 1); s.spent++; s.bank++; keep(); },
    make(it) { const p = this.price(it); if (this.has(it.id) || s.bank < p) return false; if (!p && it.slot === 'hat') s.free--; s.bank -= p; s.items.push(it.id); keep(); return true; },
    wear(slot, id) { s.worn[slot] = id; keep(); },
    // one step of the job he is on; returns the job when that finished it
    step(id) { const j = JOBS[s.job]; if (!j || j.id !== id) return null; s.jobN++; if (s.jobN < j.need) { keep(); return null; } s.job++; s.jobN = 0; if (j.toy && !s.toys.includes(j.toy)) s.toys.push(j.toy); if (j.id === 'maker') { s.free = 1; s.bank = Math.max(0, s.bank - WAKE); } keep(); return j; },
  };
}
