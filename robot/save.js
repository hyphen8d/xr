// The one door to Colson's saved Runaway Robot progress. Every localStorage read and write in the
// robot game goes through here (same rules as stomp/save.js), so a change can't quietly wipe what he earned.
//
//   import { Save } from './save.js';
//   Save.num('bolts')          -> number (0 when missing)
//   Save.json('garage', {})    -> parsed object, or the fallback when missing or broken
//   Save.set('bolts', 120)     -> strings stay strings, everything else is JSON
// Names are the short ones in KEYS ('bolts') or the full stored keys ('robot:bolts').
//
// Rules for changing saved data:
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE
//     that converts the old value. Before any migration runs, every robot:* value is copied to
//     'robot:backup' so a bad step can be undone by hand.
//   - Test flags must not write saves: any flag in TEST_FLAGS turns every write off (Save.testing).
//     Add a new test flag to TEST_FLAGS when it changes how a run plays. Only keys in ALWAYS
//     (settings, never progress) would still save then.

export const KEYS = {
  bolts: 'robot:bolts',   // bolts in the bank to spend in the Garage (number)
  garage: 'robot:garage', // { owned: [itemId], wear: { paint, trim, antenna, sticker, part } } (garage.js)
  ghost: 'robot:ghost',   // best-run ghost: { speed, samples } (ghost thread)
};
// Not here on purpose: 'robot:dev' (dev mode slider settings, written only by robot/tune.js; settings, not progress).
// Keys in ALWAYS would still save under test flags; keep it for settings only, never progress.
const ALWAYS = new Set();

export const TEST_FLAGS = ['short', 'seed', 'drones', 'pipes', 'climb', 'ramps', 'dev', 'bolts'];
const Q = new URLSearchParams(location.search);
export const testing = TEST_FLAGS.some(f => Q.has(f));

export const SCHEMA = 1;
const SCHEMA_KEY = 'robot:schema', BACKUP_KEY = 'robot:backup';
// MIGRATE[n] turns a schema n-1 save into schema n. 1 is the first versioned layout: nothing to convert.
const MIGRATE = { 1: () => {} };

const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const FULL = new Set(Object.values(KEYS));
const full = (name) => { const k = KEYS[name] || (FULL.has(name) ? name : null); if (!k) console.error(`robot/save.js: unknown save key "${name}" (add it to KEYS)`); return k; };
const raw = (name) => { const k = full(name); if (!k || !ls) return null; try { return ls.getItem(k); } catch (e) { return null; } };

export const Save = {
  testing,
  str(name, fallback = null) { const v = raw(name); return v == null ? fallback : v; },
  num(name, fallback = 0) { const r = raw(name), v = +r; return r != null && Number.isFinite(v) ? v : fallback; },
  json(name, fallback = null) { const v = raw(name); if (v == null) return fallback; try { return JSON.parse(v); } catch (e) { return fallback; } },
  set(name, value) { const k = full(name); if (!k || !ls || (testing && !ALWAYS.has(k))) return; try { ls.setItem(k, typeof value === 'string' ? value : JSON.stringify(value)); } catch (e) {} },
  remove(name) { const k = full(name); if (!k || !ls || (testing && !ALWAYS.has(k))) return; try { ls.removeItem(k); } catch (e) {} },
};

// Bring an older save up to date once, on load (never under a test flag).
(function migrate() {
  if (!ls || testing) return;
  try {
    const from = +ls.getItem(SCHEMA_KEY) || 0;
    if (from >= SCHEMA) return;
    const hasData = Object.values(KEYS).some(k => ls.getItem(k) != null);
    if (hasData) {
      const snap = { schema: from, at: new Date().toISOString(), data: {} };
      for (const k of Object.values(KEYS)) { const v = ls.getItem(k); if (v != null) snap.data[k] = v; }
      ls.setItem(BACKUP_KEY, JSON.stringify(snap));
    }
    for (let n = from + 1; n <= SCHEMA; n++) MIGRATE[n]?.();
    ls.setItem(SCHEMA_KEY, String(SCHEMA));
  } catch (e) { console.error('robot/save.js: migration failed, old save left as it was', e); }
})();
