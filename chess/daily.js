// Chess Quest: the Daily Puzzle. One position a day, the same one on every device, and a streak of days in a row.
// Each day of the week has its own idea, and they get harder from Monday to Sunday. A hint or a second try still
// counts: the streak is for turning up. A new puzzle arrives at midnight, by the clock of the device.
//   const daily = createDaily({ ui, tock, sfx, save, quest, menu });   daily.open()   daily.button()   pickDaily(day)
// The question itself is played by quest.js (quest.one). A day is a number that goes up by one at each midnight; 4 was a Monday.
import { ALL } from './quest.js';

export const WEEK = [ // Monday first. No kind of question is used on two days, so a puzzle only returns when its day's list runs out (over a year)
  { name: 'Checkmate In One', kinds: ['mate'], from: 500, to: 1000 },
  { name: 'A Fork', kinds: ['fork'], from: 700, to: 1050 },
  { name: 'Bait, Or Saving A Piece', kinds: ['bait', 'save'], from: 700, to: 1100 },
  { name: 'A Pin Or A Skewer', kinds: ['pin', 'skewer'], from: 750, to: 1150 },
  { name: 'Checkmate In Two', kinds: ['mate2'], from: 750, to: 1200 },
  { name: 'A Clever Trick', kinds: ['guard', 'disco'], from: 850, to: 1300 },
  { name: 'No Clues', kinds: ['move'], from: 1050, to: 1450 },
];
const BIG = [3, 7, 14, 30, 50, 100, 200, 365]; // days in a row worth a cheer
const weekday = (day) => (day + 3) % 7, count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const mix = (id) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }; // a fixed shuffle: no chance in it, so every device agrees
const lists = WEEK.map(w => Object.values(ALL).filter(p => w.kinds.includes(p.kind) && p.rating >= w.from && p.rating <= w.to).map(p => p.id).sort((a, b) => mix(a) - mix(b) || (a < b ? -1 : 1)));
export const pickDaily = (day) => { const l = lists[weekday(day)]; return l[Math.floor((day + 3) / 7) % l.length]; };

// days: { day: 1 found with help, 2 found alone }. Today not being done yet does not break a streak.
export function streakOf(days, today) { let d = days[today] ? today : today - 1, n = 0; while (days[d]) { n++; d--; } return n; }
export function bestOf(days) { let best = 0; for (const k of Object.keys(days)) if (!days[k - 1]) { let n = 0; while (days[+k + n]) n++; best = Math.max(best, n); } return best; }

export function createDaily({ ui, tock, sfx, save, quest, menu }) {
  let test = false; // ?daily=N: leave the real days out of it
  const saved = () => test ? {} : { ...save.json('daily', {})?.days }, today = () => quest.today();
  let days = saved();
  const streak = () => streakOf(days, today()), done = () => !!days[today()];
  const dots = (n) => ({ n: 7, done: n ? (n - 1) % 7 + 1 : 0 }); // a row of seven that fills up, one a day
  const tomorrow = () => `Tomorrow: ${WEEK[weekday(today() + 1)].name}.`;

  function play(again = false) {
    const day = today(), n = streak();
    quest.one(pickDaily(day), { replay: again, dots: again ? dots(n) : { n: 7, done: n % 7 }, done: (r) => again ? card('Got It', [r.words], [r.look]) : solved(day, r) });
    ui.say(again ? 'Once more, for the fun of it.' : n ? `Day ${n + 1}. One position, and all the time you like.` : 'One position a day. Take all the time you like.');
  }
  function solved(day, { alone, words, look }) {
    const was = bestOf(days); days = { ...saved(), ...days, [day]: alone ? 2 : 1 }; save.set('daily', { days }); // the day it was opened counts, even if midnight has passed since
    const n = streakOf(days, day), big = BIG.includes(n); sfx.win(); tock.react(big ? 'cheer' : 'nod');
    ui.say(big ? `${n} days in a row! You keep better time than I do.` : n === 1 ? 'That is day one. Come back tomorrow for the next.' : alone ? 'Found it all by yourself. See you tomorrow?' : 'Well worked out. See you tomorrow?');
    card(n === 1 ? 'Solved!' : `${n} Days In A Row`, [words, ...(n > 1 && n > was ? ['Your longest streak yet.'] : []), tomorrow()], [look], n);
  }
  const card = (title, body, extra = [], n = streak()) => ui.show({ kicker: 'DAILY PUZZLE', title, body, dots: dots(n), buttons: [{ label: 'More Challenges', icon: 'target', kind: 'gold', on: () => quest.open() }, ...extra, { label: 'Menu', on: () => menu() }] });
  function open() {
    days = { ...saved(), ...days }; if (!done()) { play(); return; }
    ui.say('You have solved the one for today. The next arrives at midnight.');
    card('Done For Today', [`${streak() > 1 ? `${streak()} days in a row` : 'Day one of a new streak'}. Longest: ${count(bestOf(days), 'day')}.`, tomorrow()], [{ label: 'Play It Again', icon: 'again', on: () => play(true) }]);
  }
  return {
    open, get done() { return done(); }, get streak() { return streak(); }, get best() { return bestOf(days); },
    button: () => done() ? { label: 'Daily Puzzle', tick: true, on: open } : { label: streak() ? `Daily Puzzle: Day ${streak() + 1}` : 'Daily Puzzle', icon: 'calendar', kind: 'gold', on: open },
    pretend(n) { test = true; days = {}; for (let i = 1; i < n; i++) days[today() - i] = 2; }, // ?daily=N: as if today were day N
  };
}
// every day for years ahead has a puzzle of the right kind, and none comes twice in a year
export function dailyCheck(from) {
  const bad = [], last = new Map(); for (let d = from; d < from + 1500; d++) { const id = pickDaily(d), p = ALL[id]; if (!p || !WEEK[weekday(d)].kinds.includes(p.kind)) bad.push(`day ${d}: ${id}`); else if (last.has(id) && d - last.get(id) < 365) bad.push(`day ${d}: ${id} again too soon`); last.set(id, d); }
  return bad;
}
