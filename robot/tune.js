// Runaway Robot tuning: every number and on/off switch a grown-up might want to try in the headset.
// Each module registers its own group of live values here:
//
//   import { tune } from './tune.js';
//   export const T = tune('drones', { on: true, speed: 4.6 }, { speed: [1, 10, 0.1, 'Drone Speed'] });
//
// and reads T.speed while it runs (never copy it into a const at load time). Booleans show up in the
// Dev panel (devpanel.js) as On/Off toggles, numbers as sliders; meta gives [min, max, step, label,
// 'run'], where 'run' means "takes effect on the next run". Without meta a slider runs 0 to 2x the default.
//
// Only with ?dev=1 are the values you set in the Dev panel used (and kept in localStorage 'robot:dev',
// which is not a save: it never goes through a save file). Without ?dev=1 Colson always plays the defaults.
// Groups can also be added as plain objects on window.__robot.tune; they appear in the panel too.

export const DEV = new URLSearchParams(location.search).has('dev');
const KEY = 'robot:dev';
export const TUNE = {};   // group name -> live values (window.__robot.tune points here)
export const META = {};   // group name -> { key: [min, max, step, label, 'run'] }
export const DEFAULTS = {};
let saved = {};
if (DEV) try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { saved = {}; }

export function tune(group, defaults, meta = {}) {
  const live = TUNE[group] || (TUNE[group] = {});
  for (const k in defaults) if (!(k in live)) live[k] = defaults[k];
  DEFAULTS[group] = { ...defaults, ...DEFAULTS[group] };
  META[group] = { ...META[group], ...meta };
  apply(group);
  return live;
}

// a group added from outside (a plain object on window.__robot.tune): remember its defaults, apply saved values
export function adopt(group) {
  const live = TUNE[group]; if (!live) return;
  if (!DEFAULTS[group]) { DEFAULTS[group] = {}; for (const k in live) if (typeof live[k] === 'number' || typeof live[k] === 'boolean') DEFAULTS[group][k] = live[k]; META[group] = META[group] || {}; apply(group); }
}

function apply(group) {
  const s = saved[group]; if (!s) return;
  for (const k in s) if (k in DEFAULTS[group] && typeof s[k] === typeof DEFAULTS[group][k]) TUNE[group][k] = s[k];
}

const listeners = [];
export function onChange(f) { listeners.push(f); }

export function set(group, key, value) {
  TUNE[group][key] = value;
  if (value === DEFAULTS[group]?.[key]) { if (saved[group]) { delete saved[group][key]; if (!Object.keys(saved[group]).length) delete saved[group]; } }
  else (saved[group] = saved[group] || {})[key] = value;
  store();
  for (const f of listeners) f(group, key, value);
}

export function resetAll() {
  saved = {};
  for (const g in DEFAULTS) for (const k in DEFAULTS[g]) TUNE[g][k] = DEFAULTS[g][k];
  store();
  for (const f of listeners) f(null, null, null);
}

// what differs from the defaults, as short text (to read out to whoever bakes the numbers in)
export function changes() {
  const out = [];
  for (const g in saved) for (const k in saved[g]) out.push(`${g}.${k} ${saved[g][k]}`);
  return out;
}

// [min, max, step, label, when] for one value
export function range(group, key) {
  const m = META[group]?.[key], d = DEFAULTS[group][key];
  const label = m?.[3] || key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
  if (typeof d === 'boolean') return [0, 1, 1, label, m?.[4] || ''];
  if (m && m[0] != null) return [m[0], m[1], m[2] || niceStep(m[1] - m[0]), label, m[4] || ''];
  const hi = d > 0 ? d * 2 : 1;
  return [0, hi, niceStep(hi), label, m?.[4] || ''];
}
function niceStep(span) { const s = span / 40, p = Math.pow(10, Math.floor(Math.log10(s))); return s / p < 2 ? p : s / p < 5 ? 2 * p : 5 * p; }

function store() { if (!DEV) return; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} }
