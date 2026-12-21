// Chess Quest: the chess engine (Stockfish, lib/stockfish/) running in its own worker, so it never holds up
// the picture. Loaded only when first asked for (about 1.2 MB over the network).
//   const e = createEngine(); const r = await e.think(fen, { depth: 10, lines: 1 });   // { best, lines: [{ move, cp, mate, pv }], ms }
export function createEngine() {
  let w = null, ready = null, queue = Promise.resolve(), waiting = null, lines = [], loadMs = 0;
  const ask = (cmd, until) => new Promise((ok, no) => { waiting = { until, ok, no }; w.postMessage(cmd); });
  function start() {
    return ready ||= (async () => {
      const t = performance.now(); w = new Worker(new URL('./lib/stockfish/stockfish-19-lite-single.js', import.meta.url));
      w.onmessage = (e) => { const s = String(e.data), m = s.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/); if (m) lines[m[1] - 1] = { move: m[4].split(' ')[0], cp: m[2] === 'cp' ? +m[3] : null, mate: m[2] === 'mate' ? +m[3] : null, pv: m[4].split(' ') }; if (waiting && s.startsWith(waiting.until)) { const q = waiting; waiting = null; q.ok(s); } };
      w.onerror = (e) => { waiting?.no(new Error(e.message || 'engine failed to load')); waiting = null; };
      await ask('uci', 'uciok'); await ask('isready', 'readyok'); loadMs = performance.now() - t;
    })();
  }
  return {
    start, get loadMs() { return loadMs; },
    think(fen, { depth = 10, lines: n = 1 } = {}) {
      const job = queue.then(async () => { await start(); w.postMessage(`setoption name MultiPV value ${n}`); w.postMessage(`position fen ${fen}`); lines = []; const t = performance.now(), s = await ask(`go depth ${depth}`, 'bestmove'); return { best: s.split(' ')[1], lines: lines.slice(), ms: performance.now() - t }; });
      queue = job.catch(() => {}); return job;
    },
    stop() { w?.terminate(); w = ready = waiting = null; queue = Promise.resolve(); },
  };
}

// ?engine=1: how fast is it here? Middlegame positions at three strengths, plus the slowest frame meanwhile.
const TEST = ['r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'r2q1rk1/ppp2ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPP2PPP/R2Q1RK1 w - - 0 8', '2r3k1/pp3ppp/4b3/3p4/3N4/4P3/PP3PPP/2R3K1 w - - 0 20'];
export async function speedTest(engine, onStep) {
  const out = []; await engine.start(); onStep(out);
  for (const depth of [8, 12, 14]) { let sum = 0, max = 0; for (const f of TEST) { const { ms } = await engine.think(f, { depth, lines: 3 }); sum += ms; max = Math.max(max, ms); } out.push({ depth, avg: sum / TEST.length, max }); onStep(out); }
  return out;
}
