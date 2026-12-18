// Mech Garage: the one door to saved progress, built the same way as stomp/save.js and pond/save.js.
// Every localStorage read and write in Mech Garage goes through here.
//
//   import { Save } from './save.js';
//   Save.json('garage', null)   Save.set('garage', {...})   Save.add('bolts', 5)
//
// Rules for changing saved data (same as Kaiju Stomp and Blossom Pond):
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE.
//     Before any migration runs, every mech:* value is copied to 'mech:backup'.
//   - Test flags (?yard, ?parts) must not write saves: call Save.off() first.
// The hub page (../index.html) reads 'mech:garage' directly to show how many mechs are built.

export const KEYS = {
  garage: 'mech:garage', // { bay: 0..5, mechs: [ { parts: { legs, core, head, armL, armR, pack }, paint: { main, trim }, name } | null x 6 ] }
  bolts: 'mech:bolts',   // number: Bolts collected in the Test Yard (pilot.js calls onBolts)
  levels: 'mech:levels', // { master, sfx, music } sound levels (audio.js setLevels/getLevels)
};

export const SCHEMA = 1;
const SCHEMA_KEY = 'mech:schema', BACKUP_KEY = 'mech:backup';
const MIGRATE = {
  1: () => {}, // 1 is the first layout: nothing to convert
};

const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const FULL = new Set(Object.values(KEYS));
let writes = true;
const full = (name) => { const k = KEYS[name] || (FULL.has(name) ? name : null); if (!k) console.error(`mech save.js: unknown save key "${name}" (add it to KEYS)`); return k; };
const raw = (name) => { const k = full(name); if (!k || !ls) return null; try { return ls.getItem(k); } catch (e) { return null; } };

export const Save = {
  json(name, fallback = null) { const v = raw(name); if (v == null) return fallback; try { return JSON.parse(v); } catch (e) { return fallback; } },
  set(name, value) { const k = full(name); if (!k || !ls || !writes) return; try { if (value == null) ls.removeItem(k); else ls.setItem(k, typeof value === 'string' ? value : JSON.stringify(value)); } catch (e) {} },
  add(name, n) { const v = (+Save.json(name, 0) || 0) + n; Save.set(name, v); return v; },
  off() { writes = false; },          // test flags: play without saving anything
  get writing() { return writes; },
};

(function migrate() {
  if (!ls) return;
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
  } catch (e) { console.error('mech save.js: migration failed, old save left as it was', e); }
})();
