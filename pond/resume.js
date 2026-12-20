// Blossom Pond: pick up where you left off. While a session runs, its place is written down every few
// seconds (save.js key 'resume'). If a phone call, an app switch or iOS closing the page cuts it off,
// the session pauses, and if the page had to reload, the next visit offers Keep Going (the rest of the
// session) or End Session (the minutes so far still count, as when you end from Pause). An unfinished
// session is offered for 3 hours, then forgotten. Test flags never save, so they never offer one.
//
//   const rs = createResume();  rs.note(ex, len, seconds, now?)  rs.clear()
//   rs.pending(isExercise) -> { ex, len, done (seconds) } or null      rs.view(r, name) -> a panel view
import { Save } from './save.js';

const KEEP = 3 * 3600e3, EVERY = 5000;

export function createResume() {
  let last = 0;
  return {
    note(ex, len, done, now = false) {
      const t = Date.now(); if (!now && t - last < EVERY) return; last = t;
      Save.set('resume', { ex, len, done: Math.round(done), at: t });
    },
    clear() { last = 0; Save.set('resume', null); },
    pending(isExercise) {
      const r = Save.json('resume', null);
      if (!r || typeof r !== 'object' || !(Date.now() - r.at < KEEP) || !(r.done >= 15) || !(r.done < r.len * 60 - 5) || !isExercise(r.ex)) return null;
      return r;
    },
    view(r, name) {
      const m = Math.floor(r.done / 60), left = Math.max(1, Math.round(r.len - r.done / 60));
      return { title: 'Welcome Back', top: 150, bottom: 560, lines: [
        [`Your ${r.len} Minute ${name} Was Interrupted`, 290, 28],
        [`${m < 1 ? 'Under A Minute' : `${m} ${m === 1 ? 'Minute' : 'Minutes'}`} Done   ·   About ${left} To Go`, 334, 24],
      ], items: [
        { id: 'resume:go', x: 200, y: 410, w: 300, h: 84, label: 'Keep Going', state: 'go', big: 34 },
        { id: 'resume:end', x: 524, y: 410, w: 300, h: 84, label: 'End Session', sub: 'Minutes Still Count', state: 'off', big: 30 },
      ] };
    },
  };
}
