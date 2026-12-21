// KAIJU STOMP: the Daily Challenge. One smash goal a day, the same for the whole day, and it
// counts in every city you play that day (so getting knocked out or stopping for dinner never
// loses it). Finish it to grow your streak: play again tomorrow to keep the fire going.
//
//   const daily = createDaily({ onDone(info) })   info = { text, icon, streak, best }
//   daily.event(id, val)   main.js passes every goal event (cars, down, helis, throw, orbs, tower, combo, blimp)
//   daily.today()          { id, icon, text, need, have, done, streak, best }
//   daily.wrist()          what the watch's goal box should show right now, or null for the city goal
//   daily.hudLine()        one line of HTML for the screen HUD under the city goals
//   daily.refresh()        redraw the menu card (main.js calls it when the menu comes back)
//
// Saved in kaiju:daily through save.js: { day, id, have, done, streak, best, last }.
// day = today's local date, last = the last day the challenge was finished.
// Test links (?sb, ?lvl, ?boss) play it without saving anything. To try one challenge, use
// __kaiju.daily.event(id, n) in the console.
import { Save } from './save.js';

// Big enough to take a city or two, small enough for one evening. Every one works in any city
// with any monster. kind 'max' means the best value counts (a combo), not a running total.
const POOL = [
  { id: 'cars', need: 30, icon: '🚗', text: (n) => `Stomp ${n} cars` },
  { id: 'down', need: 20, icon: '🏢', text: (n) => `Knock down ${n} buildings` },
  { id: 'helis', need: 6, icon: '🚁', text: (n) => `Swat ${n} helicopters` },
  { id: 'throw', need: 6, icon: '🚌', text: (n) => `Throw ${n} cars into buildings` },
  { id: 'orbs', need: 6, icon: '✨', text: (n) => `Grab ${n} power-ups` },
  { id: 'tower', need: 2, icon: '⭐', text: (n) => `Topple ${n} star towers` },
  { id: 'combo', need: 6, icon: '💥', kind: 'max', text: (n) => `Hit a COMBO x${n}` },
  { id: 'blimp', need: 2, icon: '🎈', text: (n) => `Pop ${n} blimps` },
];
const MILESTONES = [3, 7, 14, 30, 50, 100];

const q = new URLSearchParams(location.search);
const TEST = ['sb', 'lvl', 'boss'].some(k => q.has(k));

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => dayKey(new Date());
const yesterdayKey = () => { const d = new Date(); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)); };
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// the same challenge all day for everyone, and never the same one two days running
function pickFor(day, prevDay) {
  const i = hash('kaiju' + day) % POOL.length, p = hash('kaiju' + prevDay) % POOL.length;
  return POOL[i === p ? (i + 1) % POOL.length : i];
}

const CSS = `
.daily { display: flex; align-items: center; gap: 12px; margin: 14px 0 0; padding: 8px 14px; text-align: left; background: #2a2350; color: #fff;
  border: 5px solid #222; border-radius: 22px; box-shadow: 0 5px 0 #222; font-weight: 800; font-size: 14px; }
.daily .d-ic { font-size: 34px; line-height: 1; flex: none; }
.daily .d-mid { flex: 1; min-width: 0; }
.daily .d-top { font-family: "Lilita One", system-ui, sans-serif; font-weight: 400; font-size: 15px; letter-spacing: 1px; color: #ffd23f; }
.daily .d-goal { font-family: "Lilita One", system-ui, sans-serif; font-weight: 400; font-size: 21px; letter-spacing: .5px; line-height: 1.1; }
.daily .d-bar { height: 12px; border: 3px solid #111; border-radius: 9px; background: #fff; overflow: hidden; margin-top: 4px; }
.daily .d-bar div { height: 100%; background: linear-gradient(90deg, #ffd23f, #ff9100); }
.daily .d-streak { flex: none; text-align: center; font-family: "Lilita One", system-ui, sans-serif; font-weight: 400; font-size: 13px; letter-spacing: .5px; color: #ffb74d; }
.daily .d-streak b { display: block; font-weight: 400; font-size: 30px; line-height: 1; color: #fff; -webkit-text-stroke: 5px #222; paint-order: stroke fill; }
.daily.done { background: #1f5f3a; }
.daily.done .d-bar div { background: #7ee081; }
@media (max-width: 700px) { .daily { gap: 8px; padding: 6px 10px; } .daily .d-goal { font-size: 17px; } .daily .d-ic { font-size: 28px; } }
`;

export function createDaily({ onDone } = {}) {
  let st = TEST ? null : Save.json('daily', null);
  let lastEvent = -1e9, doneAt = -1e9;

  // today's challenge and saved progress, rolled over at local midnight
  function cur() {
    const day = todayKey();
    if (!st || typeof st !== 'object') st = { streak: 0, best: 0, last: '' };
    if (st.day !== day) {
      const ch = pickFor(day, yesterdayKey());
      Object.assign(st, { day, id: ch.id, have: 0, done: false });
    }
    // the streak only lives on while yesterday (or today) was finished
    if (st.last !== day && st.last !== yesterdayKey()) st.streak = 0;
    return st;
  }
  const chal = (s) => POOL.find(c => c.id === s.id) || POOL[0];
  const save = () => { if (!TEST) Save.set('daily', st); };

  function today() {
    const s = cur(), c = chal(s);
    return { id: c.id, icon: c.icon, text: c.text(c.need), need: c.need, have: Math.min(s.have, c.need), done: s.done, streak: s.streak, best: s.best || 0 };
  }

  function event(id, val) {
    const s = cur(), c = chal(s);
    if (s.done || id !== c.id) return;
    const was = s.have;
    s.have = c.kind === 'max' ? Math.max(s.have, val || 0) : s.have + 1;
    if (s.have === was) return;
    lastEvent = performance.now();
    if (s.have >= c.need) {
      s.have = c.need; s.done = true;
      s.streak = (s.last === yesterdayKey() ? s.streak : 0) + 1;
      s.best = Math.max(s.best || 0, s.streak); s.last = s.day;
      doneAt = performance.now();
      save(); refresh();
      onDone?.({ text: c.text(c.need), icon: c.icon, streak: s.streak, best: s.best, milestone: MILESTONES.includes(s.streak) });
      return;
    }
    save();
  }

  // The watch shows one goal at a time. The daily one takes the box for a few seconds after it
  // moves, for a moment every 12 s, and all the time once the city's own goals are done.
  function wrist(cityGoalsLeft = 1) {
    const t = today(), now = performance.now();
    if (t.done) return now - doneAt < 6000 ? { icon: '🔥', text: 'Daily Challenge done!', sub: streakText(t.streak) } : null;
    const show = now - lastEvent < 3500 || cityGoalsLeft === 0 || (now % 12000) > 8500;
    return show ? { icon: '📅', text: `Daily: ${t.text}`, sub: t.need > 1 ? `${t.have} of ${t.need}` : 'Today only!' } : null;
  }
  const streakText = (n) => `${n} day streak!`;

  function hudLine() {
    const t = today();
    return `<div class="${t.done ? 'done' : ''}">📅 Daily: ${t.text} <span>${t.done ? `✔ 🔥${t.streak}` : `${t.have}/${t.need}`}</span></div>`;
  }

  // ---- the menu card, under the play buttons
  const st0 = document.createElement('style'); st0.textContent = CSS; document.head.appendChild(st0);
  const main = document.querySelector('#menu .panel');
  const card = document.createElement('div'); card.className = 'daily'; card.id = 'daily';
  if (main) main.insertBefore(card, main.querySelector('.trophy-pill') || main.querySelector('details.help'));
  function refresh() {
    const t = today(), pct = Math.round(t.have / t.need * 100);
    card.classList.toggle('done', t.done);
    card.innerHTML = `<div class="d-ic">${t.done ? '✅' : t.icon}</div>
      <div class="d-mid"><div class="d-top">📅 Daily Challenge${t.done ? ' · Done! New One Tomorrow' : ' · Any City Counts'}</div>
      <div class="d-goal">${t.text}${t.done ? '' : ` <small>${t.have}/${t.need}</small>`}</div><div class="d-bar"><div style="width:${pct}%"></div></div></div>
      <div class="d-streak">🔥 Streak<b>${t.streak}</b>${t.streak === 1 ? 'Day' : 'Days'}</div>`;
  }
  refresh();

  return { event, today, wrist, hudLine, refresh, pool: POOL };
}
