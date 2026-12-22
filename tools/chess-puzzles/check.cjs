// Second half of pick.py: play every candidate through the game's own engine and rules, and keep only
// questions with one clearly best answer. Needs Playwright.   node check.cjs candidates.json ../../chess/puzzles.js
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), TYPES = { '.js': 'text/javascript', '.wasm': 'application/wasm' }, PAGES = 4;
const all = JSON.parse(fs.readFileSync(process.argv[2])), jobs = Object.entries(all).flatMap(([kind, list]) => list.map(p => [kind, ...p]));
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(ROOT, q.url.split('?')[0]); if (q.url === '/') { s.setHeader('content-type', 'text/html'); return s.end('<!DOCTYPE html>'); } if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain'); s.end(fs.readFileSync(f)); }).listen(0);
  const browser = await chromium.launch(), base = `http://localhost:${srv.address().port}/`;
  const got = (await Promise.all([...Array(PAGES).keys()].map(async k => {
    const page = await browser.newPage(); await page.goto(base);
    return page.evaluate(async (jobs) => {
      const { Chess } = await import('/chess/lib/chess.js'), { createEngine } = await import('/chess/engine.js'), e = createEngine(), out = [];
      for (const j of jobs) {
        const [kind, , fen, pre, ans] = j, g = new Chess(fen); g.move(pre);
        if (kind === 'mate') { g.move(ans); if (g.isCheckmate()) out.push(j); continue; }
        const v = (l) => !l ? -9999 : l.mate != null ? Math.sign(l.mate) * 5000 : l.cp;
        if (ans.includes(' ')) { // two moves of yours: each must be the one clear answer
          let good = true; const line = ans.split(' ');
          for (let i = 0; i < line.length && good; i++) {
            if (i % 2 === 0 && !(i && kind === 'mate2')) { const r = await e.think(g.fen(), { depth: 13, lines: 2 }), [a, b] = r.lines; good = r.best === line[i] && (kind === 'mate2' ? a.mate === 2 && !(b?.mate > 0 && b.mate <= 2) : v(a) - v(b) >= (i ? 120 : 180) && v(a) >= 100); }
            if (good) g.move(line[i]);
          }
          if (good && (kind !== 'mate2' || g.isCheckmate())) out.push(j); continue;
        }
        const r = await e.think(g.fen(), { depth: 13, lines: 2 });
        if (r.best === ans && v(r.lines[0]) - v(r.lines[1]) >= 180 && v(r.lines[0]) >= (kind === 'free' || kind === 'bait' ? 100 : -200)) out.push(j);
      }
      return out;
    }, jobs.filter((_, i) => i % PAGES === k));
  }))).flat();
  await browser.close(); srv.close();
  const by = {}; for (const [kind, id, fen, pre, ans, rating] of got) (by[kind] ||= []).push([id, fen.split(' ').slice(0, 4).join(' '), pre, ans, rating]);
  let s = '// Chess Quest: the challenge positions, by kind of question. Made by tools/chess-puzzles/ (do not edit by hand).\n// From the Lichess puzzle database, https://database.lichess.org (CC0). You are always White.\n// Each: Lichess id | position before Black\'s last move | that move | the answer (or your move, Black\'s reply, your move) | Lichess rating\nexport const PUZZLES = {\n';
  for (const k in all) { const l = (by[k] || []).sort((a, b) => a[4] - b[4]); console.log(k, l.length, 'of', all[k].length, 'ratings', l[0]?.[4], 'to', l.at(-1)?.[4]); s += `  ${k}: [\n${l.map(p => `    '${p.join('|')}',\n`).join('')}  ],\n`; }
  fs.writeFileSync(process.argv[3], s + '};\n');
})();
