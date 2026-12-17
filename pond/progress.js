// Blossom Pond: streaks, progress and unlocks.
//
//   const p = loadProgress();          p.stats  { minutes, sessions, streak, best, lastDay }
//   p.unlocked('ex', 'box')           -> true/false
//   p.finish(minutes, completed)       -> { koi, streak, newUnlocks: [names] }   (saves)
// The streak counts days in a row with at least one session. A koi joins the pond for every
// finished session. Minutes add up to unlock breathing exercises, places (seasons) and music.
import { Save } from './save.js';

export const EXERCISES = [
  { id: 'balloon', name: 'Balloon Breath', icon: 'balloon', note: '3 In · 3 Out', need: 0, steps: [['Breathe In', 3, 1], ['Breathe Out', 3, 0]] },
  { id: 'calm', name: 'Calm Breath', icon: 'calm', note: '4 In · 6 Out', need: 0, steps: [['Breathe In', 4, 1], ['Breathe Out', 6, 0]] },
  { id: 'box', name: 'Box Breathing', icon: 'box', note: 'In · Hold · Out · Hold', need: 5, steps: [['Breathe In', 4, 1], ['Hold', 4, 1], ['Breathe Out', 4, 0], ['Hold', 4, 0]] },
  { id: '478', name: '4-7-8', icon: 'sleep', note: '4 In · Hold 7 · Out 8', need: 15, steps: [['Breathe In', 4, 1], ['Hold', 7, 1], ['Breathe Out', 8, 0]] },
];
// Matthew kept Spring only (blossoms in full), with Night as a toggle. More places may come back later.
export const PLACES = [
  { id: 'spring', name: 'Spring', need: 0 },
];
export const EXTRAS = [
  { id: 'night', name: 'Night', need: 10 },
];
export const TRACKS = [
  { id: 'koto', name: 'Koto', need: 0 },
  // on hold (Matthew, 2026-12-16): Koto is the one music for now. The sound code for these stays in audio.js.
  // { id: 'flute', name: 'Flute', need: 8 },
  // { id: 'bells', name: 'Bells', need: 25 },
];
// session lengths in minutes. Colson already sits for up to 20 minutes, so the long ones are open from the start.
export const LENGTHS = [1, 3, 5, 10, 15, 20];
const LISTS = { ex: EXERCISES, place: PLACES, track: TRACKS, extra: EXTRAS };

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return day(d); };

export function loadProgress({ minutes: forceMin = null, unlockAll = false } = {}) {
  const def = { minutes: 0, sessions: 0, streak: 0, best: 0, lastDay: '' };
  const stats = Object.assign(def, Save.json('stats', {}));
  // a streak that was broken (no session yesterday or today) shows as 0 until the next session
  if (stats.lastDay !== day() && stats.lastDay !== yesterday()) stats.streak = 0;
  if (forceMin != null) stats.minutes = forceMin;
  const total = () => (unlockAll ? 1e9 : stats.minutes);
  const setUnlockAll = (b) => { unlockAll = !!b; };
  const unlocked = (kind, id) => { const it = LISTS[kind].find(x => x.id === id); return !!it && total() >= it.need; };
  const nextUnlock = () => {
    const all = Object.values(LISTS).flat().filter(x => x.need > total()).sort((a, b) => a.need - b.need);
    return all[0] || null;
  };
  function finish(minutes, completed) {
    const before = Object.values(LISTS).flat().filter(x => total() >= x.need).map(x => x.id);
    stats.minutes = Math.round((stats.minutes + minutes) * 10) / 10;
    let koi = false;
    if (completed) {
      stats.sessions += 1; koi = true;
      const today = day();
      if (stats.lastDay !== today) { stats.streak = stats.lastDay === yesterday() ? stats.streak + 1 : 1; stats.lastDay = today; }
      stats.best = Math.max(stats.best, stats.streak);
    }
    Save.set('stats', stats);
    const newUnlocks = Object.values(LISTS).flat().filter(x => total() >= x.need && !before.includes(x.id)).map(x => x.name);
    return { koi, streak: stats.streak, newUnlocks };
  }
  return { stats, unlocked, finish, nextUnlock, setUnlockAll };
}

export function loadPrefs() {
  return Object.assign({ ex: 'calm', len: 3, place: 'spring', night: false, spot: 'path', track: 'koto', nature: 0.8, music: 0.6, gong: false }, Save.json('prefs', {}));
}
export const savePrefs = (p) => Save.set('prefs', p);
