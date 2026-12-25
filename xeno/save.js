// The one door to Colson's saved Xeno progress (same rules as stomp/save.js): every localStorage read and write in Xeno
// goes through here, so a change can't quietly wipe his creature.
//   import { Save } from './save.js';   Save.json('pet', null)   Save.set('pet', {...})
// Rules for changing saved data:
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE. Before any migration
//     runs, every xeno:* value is copied to 'xeno:backup'.
//   - Test flags must not write saves: any flag in TEST_FLAGS turns every write off.
// The hub page (../index.html) reads 'xeno:pet' directly to show his creature's stage on its tile.
export const KEYS = {
  pet: 'xeno:pet',     // { born: ms, stage: 1-4, together: days that counted (care.js), counted: 'YYYY-MM-DD' the last one, light: { food, left: 0-1 } | null, bud: 0-2 fetches of light in the crystal on its tail, budOf: its food, foundOn: 'YYYY-MM-DD', crystals, meals: ['gold' | 'blue' | 'pink', ...] last 10, fav: zone, favFound, fetches, day: 'YYYY-MM-DD', days, dayPet, dayFetch, seen: ms }. points, belly and bellyAt are left over from schema 1
  hints: 'xeno:hints', // { name: true } hints he has already followed, so they don't come back
  sound: 'xeno:sound', // { muted } settings
  own: 'xeno:own',     // { spent, bank, items: [ids in own.js CATALOG], worn: { hat, neck, skin }, free, job, jobN, toys: ['disc'], wish: { id, n, done: 'YYYY-MM-DD' } | null, wishes }. Crystals left = pet.crystals - spent
};
export const TEST_FLAGS = ['stage', 'egg', 'fast', 'away', 'days', 'maker'];
const Q = new URLSearchParams(location.search);
export const testing = TEST_FLAGS.some(f => Q.has(f));
export const SCHEMA = 2;
const SCHEMA_KEY = 'xeno:schema', BACKUP_KEY = 'xeno:backup', MIGRATE = {
  1: () => {}, // the first layout: nothing to convert
  2: () => { // growth by days together instead of points: the creature keeps its stage and its days count on from there
    const p = JSON.parse(ls.getItem(KEYS.pet) || 'null'); if (p && p.together == null) ls.setItem(KEYS.pet, JSON.stringify({ ...p, together: [0, 3, 9, 20][p.stage - 1] || 0, counted: '', light: null, foundOn: '' }));
  },
};
const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const full = (n) => { const k = KEYS[n]; if (!k) console.error(`xeno/save.js: unknown save key "${n}" (add it to KEYS)`); return k; };
export const Save = {
  testing,
  json(n, fallback = null) { const k = full(n); if (!k || !ls) return fallback; try { const v = ls.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(n, v) { const k = full(n); if (!k || !ls || testing) return; try { ls.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
(function migrate() {
  if (!ls || testing) return;
  try {
    const from = +ls.getItem(SCHEMA_KEY) || 0; if (from >= SCHEMA) return;
    const data = {}; for (const k of Object.values(KEYS)) { const v = ls.getItem(k); if (v != null) data[k] = v; }
    if (Object.keys(data).length) ls.setItem(BACKUP_KEY, JSON.stringify({ schema: from, at: new Date().toISOString(), data }));
    for (let n = from + 1; n <= SCHEMA; n++) MIGRATE[n]?.();
    ls.setItem(SCHEMA_KEY, String(SCHEMA));
  } catch (e) { console.error('xeno/save.js: migration failed, old save left as it was', e); }
})();
