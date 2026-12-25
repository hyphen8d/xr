// Checks that nothing growing in Xeno's room pokes through a wall, a rib, the nest, a cushion or another plant, also while it sways:
//   node tools/xenoplants.cjs      (needs Playwright, like smoke.cjs; about ten seconds) lists every clash and fails if there is one
// It builds the real room in the page, with marks added to ship.js and shiptree.js on the way in to tell which triangle belongs to what.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const MARKS = { // [text in the file, what goes in front of it]
  'shiptree.js': [['const p = wall(d * D2R, 0, inn);', '__mark(k + " " + d); '], ['for (const [p, r] of clusters)', '__mark("tree wood"); '], ['// lanterns: the biggest', '__mark("tree leaves"); '], ['return { hook: b1(0.6)', '__mark("lanterns"); '], ['const th = x * WIN.half,', '__mark("vine " + x); ']],
  'ship.js': [['const tree = growTree(', 'const parts = window.__parts = { W, H1, K, P, G, Q }, marks = window.__marks = []; window.__mark = (n) => marks.push([n, ...Object.values(parts).map(b => b.idx.length)]); __mark("shell"); '], ['// the moss: it leaves room', '__mark("after plants"); '], ['// the pad: a carved', '__mark("nest and cushions"); ']],
};

function clashes() { // runs in the page
  const parts = window.__parts, names = Object.keys(parts), marks = window.__marks, all = [], grid = new Map(), CELL = 0.3, key = (x, y, z) => `${x},${y},${z}`, zero = ['', ...names.map(() => 0)];
  const take = (name, from, to) => names.forEach((k, i) => { const B = parts[k]; for (let j = from[i + 1]; j < to[i + 1]; j += 3) {
    const p = [0, 1, 2].map(q => { const v = B.idx[j + q]; return [B.pos[v * 3], B.pos[v * 3 + 1], B.pos[v * 3 + 2], B.sway[v * 2] || 0]; }), end = (f) => [0, 1, 2].map(a => Math.floor(f(...p.map(q => q[a])) / CELL)), t = { name, k, p, lo: end(Math.min), hi: end(Math.max) }; all.push(t); cells(t, (c) => { if (!grid.has(c)) grid.set(c, []); grid.get(c).push(t); });
  } });
  const cells = (t, f, m = 0) => { for (let x = t.lo[0] - m; x <= t.hi[0] + m; x++) for (let y = t.lo[1]; y <= t.hi[1]; y++) for (let z = t.lo[2] - m; z <= t.hi[2] + m; z++) f(key(x, y, z)); };
  take('shell', zero, marks[0]); for (let i = 1; i < marks.length; i++) { const n = marks[i][0]; if (/^(tree|lanterns|nest)/.test(n)) take(n, marks[i - 1], marks[i]); else if (n !== 'after plants') take(n, marks[i], marks[i + 1]); } // tree parts are marked when done, plants before they start
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cuts = (p, q, [A, B, C]) => { const d = sub(q, p), e1 = sub(B, A), e2 = sub(C, A), h = cross(d, e2), a = dot(e1, h); if (Math.abs(a) < 1e-12) return false; const s = sub(p, A), u = dot(s, h) / a; if (u < 0 || u > 1) return false; const w = cross(s, e1), v = dot(d, w) / a, k = dot(e2, w) / a; return v >= 0 && u + v <= 1 && k >= 0 && k <= 1; };
  const meet = (a, b) => [[0, 1], [1, 2], [2, 0]].some(([i, j]) => cuts(a[i], a[j], b) || cuts(b[i], b[j], a)), tree = (n) => /^(tree|lanterns)/.test(n), found = {};
  for (const t of all) {
    if (/^(shell|nest)/.test(t.name)) continue; const seen = new Set(), lean = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => t.p.map(q => { const m = x || z ? 0.02 + q[3] * q[3] * 0.06 : 0; return [q[0] + x * m, q[1], q[2] + z * m]; })); // as far as SWAY in shipkit.js moves it
    cells(t, (c) => { for (const o of grid.get(c) || []) { if (o.name === t.name || seen.has(o) || (tree(t.name) && tree(o.name))) continue; seen.add(o); if (lean.some(p => meet(p, o.p))) { const f = found[`${t.name} pokes into ${o.name}`] ||= { n: 0, at: t.p[0].slice(0, 3).map(v => +v.toFixed(2)) }; f.n++; } } }, 1);
  }
  return { count: all.length, found };
}
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { const marks = !e && f.includes('xeno') && MARKS[path.basename(f)]; if (marks) { d = d.toString(); for (const [at, put] of marks) { if (!d.includes(at)) { console.log(`${path.basename(f)} no longer has "${at}": update MARKS`); process.exit(1); } d = d.replace(at, () => put + at); } } r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }); await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  await page.goto(`http://localhost:${srv.address().port}/xeno/?stage=1`, { waitUntil: 'commit' }); await page.waitForFunction(() => window.__xeno?.ready, null, { timeout: 120000 }); await page.evaluate(() => __xeno.renderer.setAnimationLoop(null));
  const { count, found } = await page.evaluate(clashes), list = Object.entries(found); for (const [what, f] of list) console.log(`✗ ${what}: ${f.n} places, near ${f.at.join(', ')}`); console.log(list.length ? `${list.length} clashes` : `✓ nothing pokes through anything (${count} triangles)`);
  await browser.close(); srv.close(); process.exit(list.length ? 1 : 0);
})();
