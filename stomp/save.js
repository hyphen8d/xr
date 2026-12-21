// The one door to Colson's saved progress. Every localStorage read and write in the game goes
// through here, so a change can't quietly wipe or garble what he has earned.
//
//   import { Save } from './save.js';
//   Save.num('xp')            -> number (0 when missing)
//   Save.str('monster', 'gronk')
//   Save.json('equip', {})    -> parsed object, or the fallback when missing or broken
//   Save.set('xp', 120)       -> strings stay strings, everything else is JSON
//   Save.remove('save')
// Names are the short ones in KEYS ('xp') or the full stored keys ('kaiju:xp').
//
// Rules for changing saved data:
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE
//     that converts the old value. Before any migration runs, every kaiju:* value is copied to
//     'kaiju:backup' so a bad step can be undone by hand.
//   - Test flags (?lvl, ?sb, ...) must not write saves.
// Classic (non-module) scripts can't import this, so two read their key directly: the hub page
// (../index.html) reads 'kaiju:xp', and news.js reads and writes 'kaiju:news'.

export const KEYS = {
  save: 'kaiju:save',       // { level, score, bossCount } for Continue City N (trophies.js)
  stars: 'kaiju:stars',     // old star total (number): read only now, keeps unlocks earned before levels took over
  xp: 'kaiju:xp',           // monster XP shared by all kaiju (levelup.js)
  monster: 'kaiju:monster', // last picked monster id
  music: 'kaiju:music',     // 'on' | 'off'
  equip: 'kaiju:equip',     // { trail, hat, skin } worn Trophy Room items
  mechs: 'kaiju:mechs',     // { mechId: timesBeaten }
  news: 'kaiju:news',       // id of the last What's New entry seen (news.js reads it directly: it's a classic script)
  crushed: 'kaiju:crushed', // number of a crushed city whose mech is still to come, else 0 (main.js saveProgress)
  daily: 'kaiju:daily',     // { day, id, have, done, streak, best, last } Daily Challenge progress and streak (daily.js)
};

export const SCHEMA = 1;
const SCHEMA_KEY = 'kaiju:schema', BACKUP_KEY = 'kaiju:backup';
// MIGRATE[n] turns a schema n-1 save into schema n. 1 is the first versioned layout: nothing to convert.
const MIGRATE = { 1: () => {} };

// test flags never write progress (picking a monster or turning the music off still sticks)
const TEST = ['sb', 'lvl', 'boss'].some(f => new URLSearchParams(location.search).has(f)), SETTINGS = ['monster', 'music'];
const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const FULL = new Set(Object.values(KEYS));
const full = (name) => { const k = KEYS[name] || (FULL.has(name) ? name : null); if (!k) console.error(`save.js: unknown save key "${name}" (add it to KEYS)`); return k; };
const raw = (name) => { const k = full(name); if (!k || !ls) return null; try { return ls.getItem(k); } catch (e) { return null; } };

export const Save = {
  str(name, fallback = null) { const v = raw(name); return v == null ? fallback : v; },
  num(name, fallback = 0) { const v = +raw(name); return Number.isFinite(v) && raw(name) != null ? v : fallback; },
  json(name, fallback = null) { const v = raw(name); if (v == null) return fallback; try { return JSON.parse(v); } catch (e) { return fallback; } },
  set(name, value) { const k = full(name); if (!k || !ls || (TEST && !SETTINGS.includes(name.replace('kaiju:', '')))) return; try { ls.setItem(k, typeof value === 'string' ? value : JSON.stringify(value)); } catch (e) {} },
  remove(name) { const k = full(name); if (!k || !ls) return; try { ls.removeItem(k); } catch (e) {} },
  // Reset Progress (menu, reset.js): copy every kaiju:* value to 'kaiju:backup' first, then clear the
  // progress. Settings (monster pick, music, What's New seen) stay. New KEYS are progress unless listed in KEEP.
  resetProgress() {
    if (!ls) return;
    try {
      const snap = { schema: SCHEMA, at: new Date().toISOString(), reason: 'reset', data: {} };
      for (const k of Object.values(KEYS)) { const v = ls.getItem(k); if (v != null) snap.data[k] = v; }
      ls.setItem(BACKUP_KEY, JSON.stringify(snap));
      for (const [name, k] of Object.entries(KEYS)) if (!KEEP.includes(name)) ls.removeItem(k);
    } catch (e) { console.error('save.js: reset failed', e); }
  },
};
const KEEP = ['monster', 'music', 'news'];

// Bring an older save up to date once, on load.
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
  } catch (e) { console.error('save.js: migration failed, old save left as it was', e); }
})();
