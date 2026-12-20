// Blossom Pond: the one door to saved progress, built the same way as stomp/save.js.
// Every localStorage read and write in Blossom Pond goes through here.
//
//   import { Save } from './save.js';
//   Save.json('stats', {})   Save.set('prefs', {...})
//
// Rules for changing saved data (same as Kaiju Stomp):
//   - Add a new key to KEYS below. Names not listed here are refused (logged, nothing written).
//   - Never change what an existing key holds in place. Bump SCHEMA and add a step to MIGRATE.
//     Before any migration runs, every pond:* value is copied to 'pond:backup'.
//   - Test flags (?min, ?unlock, ?season, ?streak, ?koi, ?rain, ?hour, ?lantern, ?phone, ?stats) must not write saves: call Save.off() first.
// The hub page (../index.html) reads 'pond:stats' directly to show the streak on its tile.

export const KEYS = {
  stats: 'pond:stats', // { minutes, sessions, streak, best, lastDay: 'YYYY-MM-DD' }
  prefs: 'pond:prefs', // { ex, len, place: 'spring', time: 'auto' | 'day' | 'night', rain, spot, track, nature, music, gong, lantern, eyes } last choices on the menu (fields missing from older saves take their defaults; night is no longer saved since schema 5)
  dev: 'pond:dev',     // { tools, unlockAll } test tools (dev.js), opened with ?dev=1
  undo: 'pond:undo',   // stats as they were before the last Reset Progress (plus log, since schema 4, and days, since the Stats page), or null
  log: 'pond:log',     // ['YYYY-MM-DD', ...] one entry per finished session in the last 30 days (the koi in the pond)
  days: 'pond:days',   // { 'YYYY-MM-DD': [minutes, finished sessions] } every day you sat, kept for good (the Stats calendar, stats.js; filled in from log + streak the first time)
  resume: 'pond:resume', // { ex, len, done (seconds), at (ms) } a session that was cut off (resume.js), or missing
};

export const SCHEMA = 5;
const SCHEMA_KEY = 'pond:schema', BACKUP_KEY = 'pond:backup';
const MIGRATE = {
  1: () => {}, // 1 is the first layout: nothing to convert
  // 2: places are now Spring or Winter plus a Night toggle. Summer and Autumn become Spring,
  // and the old Night place becomes Spring with Night on. Stats (minutes, streak, koi) are untouched.
  2: () => {
    const p = JSON.parse(ls.getItem(KEYS.prefs) || 'null');
    if (!p || typeof p !== 'object') return;
    if (p.place === 'night') { p.place = 'spring'; p.night = true; }
    else if (p.place !== 'spring' && p.place !== 'winter') p.place = 'spring';
    if (typeof p.night !== 'boolean') p.night = false;
    ls.setItem(KEYS.prefs, JSON.stringify(p));
  },
  // 3: Winter was removed (Matthew, 2026-12-16): any place other than Spring becomes Spring. Stats untouched.
  3: () => {
    const p = JSON.parse(ls.getItem(KEYS.prefs) || 'null');
    if (!p || typeof p !== 'object' || p.place === 'spring') return;
    p.place = 'spring'; ls.setItem(KEYS.prefs, JSON.stringify(p));
  },
  // 4: koi now stay 30 days (new key pond:log, Matthew 2026-12-17). Older saves only counted sessions,
  // so the koi you already have are given dates on the days of your streak back from your last
  // session (up to 10, which fills the pond). Stats are untouched; nothing is removed.
  4: () => {
    if (ls.getItem(KEYS.log) != null) return;
    const st = JSON.parse(ls.getItem(KEYS.stats) || 'null');
    if (!st || typeof st !== 'object' || !(st.sessions > 0) || !/^\d{4}-\d\d-\d\d$/.test(st.lastDay || '')) return;
    const [y, m, d] = st.lastDay.split('-').map(Number), span = Math.max(1, st.streak || 1), log = [];
    for (let i = 0; i < Math.min(10, st.sessions); i++) {
      const t = new Date(y, m - 1, d - (i % span));
      log.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`);
    }
    ls.setItem(KEYS.log, JSON.stringify(log.sort()));
  },
  // 5: Day/Night now follows the real clock (Matthew 2026-12-17): prefs.time is 'auto', 'day' or 'night'.
  // Someone who had Night switched on keeps Night; everyone else gets Auto. Stats, koi and log are untouched.
  5: () => {
    const p = JSON.parse(ls.getItem(KEYS.prefs) || 'null');
    if (!p || typeof p !== 'object' || p.time) return;
    p.time = p.night === true ? 'night' : 'auto'; delete p.night;
    ls.setItem(KEYS.prefs, JSON.stringify(p));
  },
};

const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const FULL = new Set(Object.values(KEYS));
let writes = true;
const full = (name) => { const k = KEYS[name] || (FULL.has(name) ? name : null); if (!k) console.error(`pond save.js: unknown save key "${name}" (add it to KEYS)`); return k; };
const raw = (name) => { const k = full(name); if (!k || !ls) return null; try { return ls.getItem(k); } catch (e) { return null; } };

export const Save = {
  json(name, fallback = null) { const v = raw(name); if (v == null) return fallback; try { return JSON.parse(v); } catch (e) { return fallback; } },
  set(name, value) { const k = full(name); if (!k || !ls || !writes) return; try { if (value == null) ls.removeItem(k); else ls.setItem(k, typeof value === 'string' ? value : JSON.stringify(value)); } catch (e) {} },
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
  } catch (e) { console.error('pond save.js: migration failed, old save left as it was', e); }
})();
