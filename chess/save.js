// Chess Quest: the one door to saved progress, built the same way as stomp/save.js.
//   Save.json('learn', {})   Save.set('learn', {...})
// Rules: add new keys to KEYS. Never change what an existing key holds in place: bump SCHEMA and add a step
// to MIGRATE (everything is copied to 'chess:backup' first). Test flags (?lesson, ?free, ?game, ?quest, ?daily, ?run, ?train, ?skills, ?engine, ?time, ?hour, ?intro) call Save.off().
export const KEYS = {
  learn: 'chess:learn', // { rook: [2, 4, null], ... } fewest moves used on each step of each lesson (lessons.js); null = not done yet
  game: 'chess:game',   // { robot: 'tock' (the level, by its key in levels.js), moves: ['e2e4', ...], side: 'b' } the full game being played, or null. side = your colour; games kept before you could play Black have none, and were White
  wins: 'chess:wins',   // { tock: { won, lost, drawn }, pip: {...} } for each level played, by its key in levels.js; a level opens once the one before it is beaten
  review: 'chess:review', // { robot, moves, side, result: 'won' | 'lost' | 'drawn' } the last finished game, for Old Tock's review (review.js), or null
  trophies: 'chess:trophies', // { tock: { move: 'Queen takes f7', moves, day } } what is engraved on each level's trophy (trophies.js). day is missing on games won before there were trophies. Which trophies you have comes from wins
  skills: 'chess:skills', // { log: { fork: [[day, 2 alone | 1 helped | 0 missed, from, rating or loss], ...] }, tally: { fork: { puzzles: [right, all], games: [right, all] } }, aided: [...] } how every skill is going (notebook.js). from: q challenge, p practice, d daily, r Beat The Clock, g a real game. aided: help given in the game being played
  train: 'chess:train', // { n: trainings finished, last: [[day, skill], ...], on: { day, skill, warm: [marks], drill: [marks], goal, had: moves made } | null } Train (train.js). on = one left halfway today
  games: 'chess:games', // [{ at, robot, moves: 'e2e4 e7e5 ...', side, result, slips: [[ply, skill, loss, piece]] }, ...] every finished game, oldest first (notebook.js). todo (and aided) = not read yet
  side: 'chess:side',   // 'w', 'b' or 'any' (Surprise Me): the colour you like to play in a new full game (match.js)
  coach: 'chess:coach', // false = Old Tock says nothing before a big mistake in a full game
  voice: 'chess:voice', // false = Old Tock's words appear without a sound (voice.js)
  quest: 'chess:quest', // { skill, best: { pawn: 7 }, seen: [ids], set: { rank, ids, marks } | null, miss: { id: [found, day due] }, start: 'rook' } challenges (quest.js)
  daily: 'chess:daily', // { days: { 20444: 2 } } every Daily Puzzle solved, by day number: 2 = alone, 1 = with a hint or a second try (daily.js). The streak is counted from it, and the hub reads it
  run: 'chess:run',     // { best, runs, seen: [ids] } Beat The Clock: most solved in one run, runs finished, positions had lately (run.js)
  set: 'chess:set',     // 'wood', 'marble', 'robot' or 'holo': the pieces on the board (pieces.js)
  table: 'chess:table', // -20..20: how many cm higher (or lower) than usual this player likes the table in VR
  view: 'chess:view',   // 'big' or 'table': the Big Board or the seat across from the robot, on a screen (screen.js)
  intro: 'chess:intro', // the day number of the last full swoop into the seat on a screen: only a short glide for the rest of that day (flyby.js)
  secret: 'chess:secret', // { found: true, four: { won, lost, drawn, level } } the game behind Old Tock's key, once it's found, and how it stands (four.js); liars: from Liar's Dice, taken out in December 2026, left alone; jack: { taught, gears, best, won, lost, tied, bet } Blackjack (jack.js); cups: { best, plays } Cups (cups.js); colors: { taught, won, lost, level } Colors (colors.js). level: how tightly he is wound for it
  checkers: 'chess:checkers', // { score: { won, lost, drawn, level }, game: { g: 64 numbers, who, opener, quiet } | null, opener } Checkers, and the game being played (checkers.js)
  news: 'chess:news',   // ['voice', ...] the ids of the What's New lines already seen, for the dot on the start card (news.js)
  hall: 'chess:hall',   // { time: 'auto' | 'day' | 'night', clocks, music: 0..4 } the hall's look and background volumes (hall.js). Older saves also hold fire and rain, which nothing reads now
};
export const SCHEMA = 2;
const SCHEMA_KEY = 'chess:schema', BACKUP_KEY = 'chess:backup';
const MIGRATE = {
  1: () => {}, // the first layout: nothing to convert
  2: () => { // the hall's time was 'sunset' (the old default), 'night' or 'rain'. Night stays, the others become 'auto'
    const s = ls.getItem(KEYS.hall), v = s && JSON.parse(s); if (v && typeof v === 'object' && v.time !== 'night') ls.setItem(KEYS.hall, JSON.stringify({ ...v, time: 'auto' }));
  },
};

const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
let writes = true;
const full = (name) => { const k = KEYS[name]; if (!k) console.error(`chess save.js: unknown save key "${name}" (add it to KEYS)`); return k; };
export const Save = {
  json(name, fallback = null) { const k = full(name); if (!k || !ls) return fallback; try { const v = ls.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(name, value) { const k = full(name); if (!k || !ls || !writes) return; try { ls.setItem(k, JSON.stringify(value)); } catch (e) {} },
  off() { writes = false; },
  get writing() { return writes; },
};

(function migrate() {
  if (!ls) return;
  try {
    const from = +ls.getItem(SCHEMA_KEY) || 0; if (from >= SCHEMA) return;
    const data = {}; for (const k of Object.values(KEYS)) { const v = ls.getItem(k); if (v != null) data[k] = v; }
    if (Object.keys(data).length) ls.setItem(BACKUP_KEY, JSON.stringify({ schema: from, at: new Date().toISOString(), data }));
    for (let n = from + 1; n <= SCHEMA; n++) MIGRATE[n]?.();
    ls.setItem(SCHEMA_KEY, String(SCHEMA));
  } catch (e) { console.error('chess save.js: migration failed, old save left as it was', e); }
})();
