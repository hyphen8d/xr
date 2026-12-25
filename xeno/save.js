// The one door to Colson's saved Xeno progress (same rules as stomp/save.js): every localStorage read and write in Xeno
// goes through here, so a change can't quietly wipe his creature.
//   import { Save } from './save.js';   Save.json('pet', null)   Save.set('pet', {...})
// Rules for changing saved data:
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE. Before any migration
//     runs, every xeno:* value is copied to 'xeno:backup'.
//   - Test flags must not write saves: any flag in TEST_FLAGS turns every write off.
//   - Dev mode (?dev=1, dev.js) plays on a second set of keys, 'xeno-dev:...', so it can write as much as it likes. Only Real at the
//     bottom reaches Colson's own save from there.
// The hub page (../index.html) reads 'xeno:pet' directly to show his creature's stage on its tile.
export const KEYS = {
  pet: 'xeno:pet',     // { born: ms, stage: 1-4, together: days that counted (care.js), counted: 'YYYY-MM-DD' the last one, light: { food, left: 0-1 } | null, bud: 0-2 fetches of light in the crystal on its tail, budOf: its food, foundOn: 'YYYY-MM-DD', roseOn: same, for the heart crystal (heart.js), digOn + digs: that day's finds (dig.js), crystals, jar: 'ybh...' what each one that is left looks like (jar.js), meals: ['gold' | 'blue' | 'pink', ...] last 10, fav: zone, favFound, fetches, day: 'YYYY-MM-DD', days, dayPet, dayFetch, seen: ms }. points, belly and bellyAt are left over from schema 1
  hints: 'xeno:hints', // { name: true } hints he has already followed, so they don't come back, and names he was told (words.js): 'word-crystal'
  sound: 'xeno:sound', // { muted } settings
  own: 'xeno:own',     // { spent, bank, items: [ids in own.js CATALOG], worn: { hat, neck, skin }, free, job, jobN, toys: ['disc'], wish: { id, n, done: 'YYYY-MM-DD' } | null, wishes }. Crystals left = pet.crystals - spent. items also holds the things for his bunk (GOODS)
  bunk: 'xeno:bunk',   // { in: { bed, lamp, shelf, hook, frame: id of the thing out in that place }, lit: is the lamp on, pic: the picture of Xeno in the frame, a small JPEG as a data URL | null } (bunk.js)
};
const REAL = { ...KEYS }; // his own save, also in dev mode
export const TEST_FLAGS = ['stage', 'egg', 'fast', 'away', 'days', 'maker'];
const Q = new URLSearchParams(location.search);
export const testing = TEST_FLAGS.some(f => Q.has(f));
export const DEV = Q.has('dev'); if (DEV) for (const k in KEYS) KEYS[k] = KEYS[k].replace('xeno:', 'xeno-dev:');
export const SCHEMA = 4;
const SCHEMA_KEY = DEV ? 'xeno-dev:schema' : 'xeno:schema', BACKUP_KEY = DEV ? 'xeno-dev:backup' : 'xeno:backup', MIGRATE = {
  1: () => {}, // the first layout: nothing to convert
  2: () => { // growth by days together instead of points: the creature keeps its stage and its days count on from there
    const p = JSON.parse(ls.getItem(KEYS.pet) || 'null'); if (p && p.together == null) ls.setItem(KEYS.pet, JSON.stringify({ ...p, together: [0, 3, 9, 20][p.stage - 1] || 0, counted: '', light: null, foundOn: '' }));
  },
  3: () => { // growing takes longer now (it was a Cub after 3 days and a Prowler after 9): the creature keeps its days and how far it had grown, and goes on from there
    const p = JSON.parse(ls.getItem(KEYS.pet) || 'null'), old = [0, 3, 9, 20]; if (!p || p.from) return;
    const a = old[p.stage - 1] || 0, b = old[p.stage] ?? a + 20, day = Math.max(p.together || 0, a); ls.setItem(KEYS.pet, JSON.stringify({ ...p, together: day, from: { stage: p.stage, day, p: Math.min(1, (day - a) / (b - a)) } }));
  },
  4: () => { // the bunk's window and the Ember Lamp are gone: whoever made something for the window, or that lamp, gets the crystals back
    const o = JSON.parse(ls.getItem(KEYS.own) || 'null'), b = JSON.parse(ls.getItem(KEYS.bunk) || 'null'), paid = { comets: 12, icemoon: 15, emberlamp: 8 };
    if (o?.items?.some(id => paid[id])) ls.setItem(KEYS.own, JSON.stringify({ ...o, items: o.items.filter(id => !paid[id]), spent: Math.max(0, (o.spent || 0) - o.items.reduce((n, id) => n + (paid[id] || 0), 0)) }));
    if (b?.in) { delete b.in.dial; if (b.in.lamp === 'emberlamp') { if (o?.items?.includes('tidelamp')) b.in.lamp = 'tidelamp'; else delete b.in.lamp; } ls.setItem(KEYS.bunk, JSON.stringify(b)); }
  },
};
const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const full = (n) => { const k = KEYS[n]; if (!k) console.error(`xeno/save.js: unknown save key "${n}" (add it to KEYS)`); return k; };
export const Save = {
  testing,
  json(n, fallback = null) { const k = full(n); if (!k || !ls) return fallback; try { const v = ls.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(n, v) { const k = full(n); if (!k || !ls || testing) return; try { ls.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
function migrate() {
  if (!ls || testing) return;
  try {
    const from = +ls.getItem(SCHEMA_KEY) || 0; if (from >= SCHEMA) return;
    const data = {}; for (const k of Object.values(KEYS)) { const v = ls.getItem(k); if (v != null) data[k] = v; }
    if (Object.keys(data).length) ls.setItem(BACKUP_KEY, JSON.stringify({ schema: from, at: new Date().toISOString(), data }));
    for (let n = from + 1; n <= SCHEMA; n++) MIGRATE[n]?.();
    ls.setItem(SCHEMA_KEY, String(SCHEMA));
  } catch (e) { console.error('xeno/save.js: migration failed, old save left as it was', e); }
}
migrate();

// Colson's own save, as seen from dev mode. Without ?dev=1 none of this does anything.
//   Real.pet()       his creature, only to look at       Real.copy()   play on a copy of it in dev mode
//   Real.reset()     start it over: pet, hints and things go into 'xeno:kept' first (the last 5 resets stay there)
//   Real.kept()      the creature that Real.restore() would put back; one hatched since then is kept in its place
const KEPT_KEY = 'xeno:kept', PARTS = ['pet', 'hints', 'own', 'bunk'];
const kept = () => { try { return JSON.parse(ls.getItem(KEPT_KEY)) || []; } catch (e) { return []; } };
const pack = () => { const data = {}; for (const p of PARTS) { const v = ls.getItem(REAL[p]); if (v != null) data[p] = v; } return { at: new Date().toISOString(), schema: ls.getItem('xeno:schema'), data }; };
const petOf = (s) => { try { const p = JSON.parse(s || 'null'); return p?.born ? p : null; } catch (e) { return null; } };
const unpack = (o) => { for (const p of PARTS) if (o.data[p] == null) ls.removeItem(REAL[p]); else ls.setItem(REAL[p], o.data[p]); if (o.schema == null) ls.removeItem('xeno:schema'); else ls.setItem('xeno:schema', o.schema); };
const on = DEV && !!ls;
export const Real = {
  pet: () => (on ? petOf(ls.getItem(REAL.pet)) : null), kept: () => (on ? petOf(kept()[0]?.data.pet) : null),
  copy() { if (!Real.pet()) return false; for (const p of PARTS) { const v = ls.getItem(REAL[p]); if (v == null) ls.removeItem(KEYS[p]); else ls.setItem(KEYS[p], v); } const n = ls.getItem('xeno:schema'); if (n == null) ls.removeItem(SCHEMA_KEY); else ls.setItem(SCHEMA_KEY, n); migrate(); return true; },
  reset() { if (!Real.pet()) return false; try { ls.setItem(KEPT_KEY, JSON.stringify([pack(), ...kept()].slice(0, 5))); } catch (e) { return false; } unpack({ data: {}, schema: ls.getItem('xeno:schema') }); return true; }, // no copy, no reset
  restore() {
    const [o, ...rest] = kept(); if (!on || !petOf(o?.data.pet)) return false; const now = Real.pet() ? [pack()] : [];
    try { ls.setItem(KEPT_KEY, JSON.stringify([...now, o, ...rest])); unpack(o); ls.setItem(KEPT_KEY, JSON.stringify([...now, ...rest])); return true; } catch (e) { return false; } // at every moment both are stored somewhere
  },
};
