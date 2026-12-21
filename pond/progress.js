// Blossom Pond: streaks, koi and streak rewards.
//
//   const p = loadProgress();          p.stats  { minutes, sessions, streak, best, lastDay }
//   p.unlocked('ex', 'box')           -> true (nothing is locked any more, see below)
//   p.pond()                           -> { count, sizes: [scale per koi], golden, recent }
//   p.rewards()                        -> { golden, petals, festival } streak rewards earned
//   p.nextMilestone()                  -> { name, days } or null
//   p.newDay()                         -> true when the date has changed since last asked (a missed day clears the streak)
//   p.finish(minutes, completed)       -> { koi: 'new' | 'grew' | false, grewIndex, streak, newRewards: [names] }   (saves)
//
// Matthew (2026-12-17): no minute unlocks. Every exercise, length and Night are open from the start
// (Colson already sits for 20 minutes). Progress is the daily streak (floating lanterns) and koi:
//   - a day counts for the streak with a finished session (any length), or with STREAK_MIN minutes in
//     all even if you ended early (Matthew, 2026-12-21). Koi still need a finished session.
//   - each finished session brings a koi, and each koi stays in the pond for 30 days (KOI_DAYS),
//     so the pond shows the last month of practice and never fills up forever
//   - the pond holds at most MAX_KOI. Once full, each session makes one koi grow a little bigger
//     and brighter instead (round the pond, up to GROW_MAX steps each)
//   - streak rewards (MILESTONES) are cosmetic and stay once earned (they go by the best streak)
import { Save } from './save.js';
import { SITS } from './sits.js';

export const EXERCISES = [
  { id: 'balloon', name: 'Balloon Breath', icon: 'balloon', note: '3 In · 3 Out', need: 0, steps: [['Breathe In', 3, 1], ['Breathe Out', 3, 0]] },
  { id: 'calm', name: 'Calm Breath', icon: 'calm', note: '4 In · 6 Out', need: 0, steps: [['Breathe In', 4, 1], ['Breathe Out', 6, 0]] },
  { id: 'box', name: 'Box Breathing', icon: 'box', note: 'In · Hold · Out · Hold', need: 0, steps: [['Breathe In', 4, 1], ['Hold', 4, 1], ['Breathe Out', 4, 0], ['Hold', 4, 0]] },
  { id: '478', name: '4-7-8', icon: 'sleep', note: '4 In · Hold 7 · Out 8', need: 0, steps: [['Breathe In', 4, 1], ['Hold', 7, 1], ['Breathe Out', 8, 0]] },
  ...SITS, // Silent Sit: no breath pattern (sits.js)
];
// Matthew kept Spring only (blossoms in full), with Night as a toggle. More places may come back later.
export const PLACES = [
  { id: 'spring', name: 'Spring', need: 0 },
];
export const EXTRAS = [
  { id: 'night', name: 'Night', need: 0 },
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
// streak rewards: little extras in the garden, earned by days in a row and kept after that
export const MILESTONES = [
  { id: 'golden', days: 7, name: 'Golden Koi' },
  { id: 'petals', days: 14, name: 'Blossom Rain' },
  { id: 'festival', days: 30, name: 'Lantern Festival' },
];
export const MAX_KOI = 12, KOI_DAYS = 30, START_KOI = 2, GROW_MAX = 4, GROW_STEP = 0.15;
export const STREAK_MIN = 5; // minutes in a day that keep the streak without a finished session

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return day(d); };
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return day(d); };
// how the pond looks for a number of sessions in the last 30 days: two koi live there from the start,
// one more per session up to MAX_KOI, then each extra session grows one koi a step (front koi first)
export function pondFor(recent, golden = false) {
  const count = Math.min(MAX_KOI, START_KOI + recent), extra = Math.max(0, START_KOI + recent - MAX_KOI);
  const sizes = [];
  for (let i = 0; i < count; i++) sizes.push(1 + GROW_STEP * Math.min(GROW_MAX, Math.floor(extra / MAX_KOI) + (i < extra % MAX_KOI ? 1 : 0)));
  return { count, sizes, golden, recent, extra };
}

export function loadProgress({ minutes: forceMin = null, unlockAll = false, streak: forceStreak = null, koi: forceKoi = null } = {}) {
  const def = { minutes: 0, sessions: 0, streak: 0, best: 0, lastDay: '' };
  const stats = Object.assign(def, Save.json('stats', {}));
  // a streak that was broken (no session yesterday or today) shows as 0 until the next session
  const dropBroken = () => { if (stats.lastDay !== day() && stats.lastDay !== yesterday()) stats.streak = 0; };
  dropBroken();
  // the page can stay open for days (a Home Screen app, the headset asleep): the menu asks this now and then
  let seenDay = day();
  const newDay = () => { if (seenDay === day()) return false; seenDay = day(); dropBroken(); return true; };
  if (forceMin != null) stats.minutes = forceMin;
  if (forceStreak != null) { stats.streak = forceStreak; stats.best = Math.max(stats.best, forceStreak); stats.lastDay = day(); }
  // the days of finished sessions (one entry each), only the last KOI_DAYS kept
  let log = [];
  const readLog = () => { const l = Save.json('log', []); log = Array.isArray(l) ? l.filter(d => typeof d === 'string') : []; };
  readLog();
  if (forceKoi != null) log = Array.from({ length: forceKoi }, () => day());
  const recent = () => { const from = daysAgo(KOI_DAYS - 1); return log.filter(d => d >= from).length; };
  const rewards = () => Object.fromEntries(MILESTONES.map(m => [m.id, unlockAll || stats.best >= m.days]));
  const pond = () => pondFor(unlockAll ? Math.max(recent(), 40) : recent(), rewards().golden);
  const nextMilestone = () => (unlockAll ? null : MILESTONES.find(m => m.days > stats.best) || null);
  const total = () => (unlockAll ? 1e9 : stats.minutes);
  const setUnlockAll = (b) => { unlockAll = !!b; };
  const unlocked = (kind, id) => { const it = LISTS[kind].find(x => x.id === id); return !!it && total() >= it.need; };
  const nextUnlock = () => {
    const all = Object.values(LISTS).flat().filter(x => x.need > total()).sort((a, b) => a.need - b.need);
    return all[0] || null;
  };
  function finish(minutes, completed) {
    const before = rewards(), was = pond();
    stats.minutes = Math.round((stats.minutes + minutes) * 10) / 10;
    let koi = false, grewIndex = -1;
    // minutes sat earlier today come from the Stats calendar (stats.js adds this session to it right after)
    const today = day(), sofar = +(Save.json('days', null)?.[today]?.[0]) || 0;
    if (completed || sofar + minutes >= STREAK_MIN) {
      if (stats.lastDay !== today) { stats.streak = stats.lastDay === yesterday() ? stats.streak + 1 : 1; stats.lastDay = today; }
      stats.best = Math.max(stats.best, stats.streak);
    }
    if (completed) {
      stats.sessions += 1;
      const from = daysAgo(KOI_DAYS - 1);
      log = log.filter(d => d >= from); log.push(today); Save.set('log', log);
      const now = pond();
      if (now.count > was.count) koi = 'new';
      else { koi = 'grew'; grewIndex = now.sizes.findIndex((s, i) => s > (was.sizes[i] || 0)); }
    }
    Save.set('stats', stats);
    const after = rewards();
    const newRewards = MILESTONES.filter(m => after[m.id] && !before[m.id]).map(m => m.name);
    return { koi, grewIndex, streak: stats.streak, newRewards, newUnlocks: [] };
  }
  return { stats, unlocked, finish, newDay, nextUnlock, setUnlockAll, pond, rewards, nextMilestone, reloadLog: readLog };
}

export function loadPrefs() {
  const p = Object.assign({ ex: 'calm', len: 3, place: 'spring', time: 'auto', rain: false, spot: 'path', track: 'koto', nature: 0.8, music: 0.6, gong: false, lantern: true, eyes: false }, Save.json('prefs', {}));
  if (!['auto', 'day', 'night'].includes(p.time)) p.time = 'auto';
  delete p.pocket; // Pocket Mode was removed (Matthew, 2026-12-17)
  delete p.night; // what shows now comes from time (and the clock): main.js keeps it in prefs.night while playing
  return p;
}
// night is worked out from time and the clock each visit, so it is not saved
export const savePrefs = (p) => Save.set('prefs', { ...p, night: undefined });
