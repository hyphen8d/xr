// Chess With Old Tock: his notebook. He writes down how every skill is going and keeps every finished game, so he can pick
// what to train next. Nothing here is on screen: whatever shows it reads log(), tally() and games().
// A skill is a kind of puzzle (quest.js KINDS). Each answer adds one line to it: 2 = on your own, 1 = with help, 0 = missed.
// A finished game is read once, move by move, when you're not busy playing: the chances you took or missed, and the pieces you left in danger.
//   const book = createNotebook({ save, engine, resting: () => true });
//   book.puzzle('fork', 2, 'q', 850)   book.hinted(fen)   book.caught(fen, move, before, after)   book.finished(rec, seen)   book.wake()
// Saved: chess:skills and chess:games (save.js says what is in them). Only ever added to: nothing else he has saved is touched.
import { Chess } from './lib/chess.js';
import { judge, WORTH } from './coach.js';
import { ideaOf, lessonOf } from './retry.js';

export const KEEP = { lines: 30, games: 500, slips: 4 }; // lines per skill, games (about 400 bytes each), and the worst mistakes noted per game
const DEPTH = 9, OVER = { best: null, lines: [] };
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // the same day number as the Daily Puzzle's
const place = (fen) => fen.split(' ').slice(0, 4).join(' '); // a position without its move counters

// a piece of yours, better than a pawn, that could be taken for free or by something smaller
function inDanger(g, us) {
  const them = us === 'w' ? 'b' : 'w';
  return g.board().flat().some(q => q && q.color === us && WORTH[q.type] >= 3 && g.attackers(q.square, them).some(s => !g.attackers(q.square, us).length || WORTH[g.get(s).type] < WORTH[q.type] && g.get(s).type !== 'k'));
}
// what went wrong, as a skill: { kind, loss, piece }. piece = the one it left to be taken, if any
export function slipOf(fen, m, before, after, loss) {
  const idea = ideaOf(fen, before), k = idea || { bait: 'bait', save: 'save', fork: 'save' }[lessonOf(fen, m, before, after).kind] || 'move'; // no chance missed: then it was about keeping your own pieces safe, or nothing with a name
  let piece = null; if (!idea) try { const g = new Chess(fen); g.move(m.lan); piece = g.move(after.best).captured || null; } catch (e) {}
  return { kind: k, loss: Math.round(Math.min(loss, 1000)), piece };
}
// one of your moves: { kind, score } and maybe slip, or null when it says nothing about a skill
export function readMove(fen, m, before, after) {
  const j = judge(fen, m.lan, before, after), idea = ideaOf(fen, before);
  if (j.grade === 'slip' || j.grade === 'blunder') { const slip = slipOf(fen, m, before, after, j.loss); return { kind: slip.kind, score: 0, slip }; }
  if (idea === 'mate') return { kind: 'mate', score: j.grade === 'mate' ? 2 : 0 }; // another good move is still a checkmate he didn't see
  if (j.grade === 'ok') return null;
  if (idea) return { kind: idea, score: 2 };
  if (j.grade === 'mate') return { kind: 'mate', score: 2 };
  return inDanger(new Chess(fen), m.color) ? { kind: 'save', score: 2 } : null;
}

export function createNotebook({ save, engine, resting }) {
  const blank = () => ({ log: {}, tally: {}, aided: [], ...save.json('skills', {}) }), list = () => { const g = save.json('games', []); return Array.isArray(g) ? g : []; };
  const answers = new Map(); let last = 0, busy = false; // answers: what the engine already said about a game waiting to be read
  function write(S, kind, score, from, how) { // one line, and the totals that never go down
    S.log = { ...S.log, [kind]: [...(S.log[kind] || []), [today(), score, from, how]].slice(-KEEP.lines) }; const src = from === 'g' ? 'games' : 'puzzles', t = S.tally[kind] || {}, [right, all] = t[src] || [0, 0];
    S.tally = { ...S.tally, [kind]: { ...t, [src]: [right + (score === 2 ? 1 : 0), all + 1] } };
  }
  const aid = (fen, line) => { const S = blank(), at = place(fen); if (S.aided.some(a => a[0] === at && a[1] <= line[0])) return; S.aided = [...S.aided.filter(a => a[0] !== at), [at, ...line]]; save.set('skills', S); };

  // read one finished game. Stops between moves when you start playing, and begins that game again later
  async function read(game) {
    const g = new Chess(), known = answers.get(game.at) || new Map(), helped = new Map((game.aided || []).map(a => [a[0], a])), found = [], slips = [], steps = [];
    try { for (const lan of game.moves.split(' ')) { const fen = g.fen(); steps.push({ fen, m: g.move(lan) }); } } catch (e) { return done(game, [], []); } // not a real game: nothing to learn from it
    const think = async (fen, over) => { if (over) return OVER; if (!known.has(fen)) known.set(fen, await engine.think(fen, { depth: DEPTH, lines: 1 })); return known.get(fen); }; answers.set(game.at, known);
    for (const [i, { fen, m }] of steps.entries()) {
      if (m.color !== (game.side || 'w')) continue; const help = helped.get(place(fen)); let r = null;
      if (help?.[1] === 0) r = { kind: help[2], score: 0, slip: { kind: help[2], loss: help[3], piece: help[4] } }; // the coach had to stop him here
      else { const a = await think(fen), b = await think(m.after, i === steps.length - 1 && g.isGameOver()); r = readMove(fen, m, a, b); if (r && help && r.score === 2) r.score = 1; }
      if (r) { found.push(r); if (r.slip) slips.push([i, r.slip.kind, r.slip.loss, r.slip.piece]); }
      await new Promise(ok => setTimeout(ok, 40)); if (!resting()) return false; // a breath, so the picture never stutters
    }
    return done(game, found, slips);
  }
  function done(game, found, slips) {
    const all = list(), i = all.findIndex(g => g.at === game.at && g.todo); if (i < 0) return true; // taken back meanwhile
    const S = blank(); for (const r of found) write(S, r.kind, r.score, 'g', r.slip?.loss || 0); save.set('skills', S);
    const { todo, aided, ...kept } = all[i]; all[i] = { ...kept, slips: slips.sort((a, b) => b[2] - a[2]).slice(0, KEEP.slips) }; save.set('games', all); answers.delete(game.at); return true;
  }

  const api = {
    puzzle(kind, score, from, rating = 0) { const S = blank(); write(S, kind, score, from, rating); save.set('skills', S); },
    hinted: (fen) => aid(fen, [1]), caught(fen, m, before, after, loss) { const s = slipOf(fen, m, before, after, loss); aid(fen, [0, s.kind, s.loss, s.piece]); },
    fresh() { const S = blank(); if (S.aided.length) save.set('skills', { ...S, aided: [] }); }, // a new game: the help in the last one no longer counts
    finished(rec, seen) { const S = blank(); last = Date.now(); answers.set(last, new Map(seen)); save.set('games', [...list(), { at: last, ...rec, moves: rec.moves.join(' '), aided: S.aided, todo: 1 }].slice(-KEEP.games)); save.set('skills', { ...S, aided: [] }); },
    undo() { const all = list(), g = all.at(-1); if (!g?.todo || g.at !== last) return; save.set('games', all.slice(0, -1)); answers.delete(last); save.set('skills', { ...blank(), aided: g.aided || [] }); }, // the last move was taken back, so the game goes on
    async wake() { // read whatever is waiting, oldest first
      if (busy || !save.writing) return; busy = true;
      try {
        const old = save.json('review', null); if (save.json('games', null) == null && Array.isArray(old?.moves) && old.moves.length > 1) save.set('games', [{ at: Date.now(), ...old, moves: old.moves.join(' '), todo: 1 }]); // the game he finished before there was a notebook
        for (let g; resting() && (g = list().find(g => g.todo));) if (!await read(g)) break;
      } catch (e) {} finally { busy = false; } // no engine here: it waits for another day
    },
    log: (kind) => blank().log[kind] || [], tally: (kind) => ({ puzzles: [0, 0], games: [0, 0], ...blank().tally[kind] }), games: list, get busy() { return busy; },
  };
  return api;
}
