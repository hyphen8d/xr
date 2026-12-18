// Smoke test + perf budget for the hub, Kaiju Stomp, Blossom Pond and Mech Garage. Runs headless (no headset, no GPU) in
// about a minute, locally or on every pull request (.github/workflows/check.yml).
//
//   node tools/smoke.cjs            (needs Playwright: npm i playwright && npx playwright install chromium)
//
// Fails when:
//   - any page throws a JavaScript error or logs a console error
//   - a module is loaded twice under two different URLs
//   - a source file carries a hand-written ?v= number (tools/stamp.cjs adds those on deploy)
//   - saved progress isn't kept, or isn't backed up before a migration
//   - triangles or draw calls per view go over BUDGET below (the Quest 3S draws every view twice)
// If a change needs more, raise BUDGET in the same PR and say why.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const BUDGET = {            // per view, desktop camera at the start of a level. Measured 2026-12-15: L1 232k/104, L3 365k/110
  1: { tris: 270000, calls: 160 },
  3: { tris: 420000, calls: 170 },
};
const POND_BUDGET = { tris: 240000, calls: 70 }; // Blossom Pond, per view. 2026-12-16: 174k/46 at v1; raised to 230k for 8 more cherry trees + fuller bushes (~200k), 2026-12-16 later: 240k/70 for the island, double grass and garden props (~215k/58); Kaiju Stomp allows 270k/160
const YARD_BUDGET = { tris: 60000, calls: 80 }; // Mech Garage Test Yard from the cockpit, per view. 2026-12-18: about 7k/30 at v1 (yard, crates, cockpit, arms, legs)
const MECH_BUDGET = { tris: 90000, calls: 175 }; // Mech Garage garage, per view. 2026-12-18: 33k/133 at v1 (room, bench, 9 tray parts, the model and the full-size bay mech)
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const fails = [];
const fail = (msg) => { fails.push(msg); console.log('  FAIL ' + msg); };
const ok = (msg) => console.log('  ok   ' + msg);

// 1. no hand-written ?v= numbers in source
function lintVersions() {
  console.log('source: no hand-written ?v= numbers');
  const bad = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['.git', 'node_modules', 'lib', 'tools', '.github'].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|html)$/.test(e.name)) fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/\.js\?v=/.test(l)) bad.push(`${path.relative(ROOT, p)}:${i + 1}`); });
    }
  })(ROOT);
  if (bad.length) fail(`remove ?v= (the deploy adds it): ${bad.join(', ')}`); else ok('none');
}

function serve() {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    let p = path.join(ROOT, u);
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function open(browser, base, url, { seed } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], seen = new Map();
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('request', r => { const [p, q = ''] = r.url().split('?'); if (!seen.has(p)) seen.set(p, new Set()); seen.get(p).add(q); });
  if (seed) await page.addInitScript(s => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, seed);
  else await page.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.clear(); } });
  await page.goto(base + url);
  return { page, errs, dups: () => [...seen].filter(([, q]) => q.size > 1).map(([p]) => p.replace(base, '')) };
}
const settle = (page, ms) => page.waitForTimeout(ms);
const stats = (page) => page.evaluate(() => { const r = window.__kaiju.renderer.info.render; return { tris: r.triangles, calls: r.calls }; });
function check(name, t) {
  for (const e of t.errs) fail(`${name}: ${e}`);
  for (const d of t.dups()) fail(`${name}: ${d} loaded twice with different ?v=`);
}

(async () => {
  lintVersions();
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    console.log('hub');
    { const t = await open(browser, base, ''); await settle(t.page, 1000); check('hub', t); if (!t.errs.length) ok('loads'); await t.page.close(); }

    for (const q of ['', '?sb=1', '?boss=1', '?lvl=5', '?touch=1', '?news=1']) {
      const name = 'stomp/' + q;
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__kaiju && window.__kaiju.totalCells > 0, null, { timeout: 60000 });
        // What's New pops up on a first visit (and always with ?news=1): check it, then close it like a player would
        await settle(t.page, 1200);
        const news = t.page.locator('.wn-go');
        if (await news.isVisible()) { ok("What's New shows"); await news.click(); }
        else if (q === '?news=1') fail(`${name}: What's New did not open`);
        await t.page.click('#btnDesk');
        await settle(t.page, 2500);
        const st = await t.page.evaluate(() => window.__kaiju.state);
        if (st !== 'play' && st !== 'celebrate') fail(`${name}: Play on Computer left state "${st}"`); else ok(`plays (state ${st})`);
        if (q === '') {
          for (const lv of [1, 3]) {
            if (lv !== 1) { await t.page.evaluate(l => window.__kaiju.startLevel(l), lv); await settle(t.page, 2000); }
            const s = await stats(t.page), b = BUDGET[lv];
            const line = `level ${lv}: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${b.tris / 1000}k, ${b.calls})`;
            if (s.tris > b.tris || s.calls > b.calls) fail(line); else ok(line);
          }
        }
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    for (const q of ['', '?fast=1', '?unlock=1&season=night&rain=1', '?phone=1']) {
      const name = 'pond/' + q;
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__pond && window.__pond.state === 'menu', null, { timeout: 60000 });
        await t.page.click('#btnScreen');
        await t.page.evaluate(() => window.__pond.begin());
        await settle(t.page, 2500);
        const st = await t.page.evaluate(() => window.__pond.state);
        st === 'breathe' ? ok('breathing session runs') : fail(`${name}: Begin left state "${st}"`);
        const s = await t.page.evaluate(() => { const r = window.__pond.renderer.info.render; return { tris: r.triangles, calls: r.calls }; });
        const line = `garden: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${POND_BUDGET.tris / 1000}k, ${POND_BUDGET.calls})`;
        if (s.tris > POND_BUDGET.tris || s.calls > POND_BUDGET.calls) fail(line); else ok(line);
        if (q) { const ls = await t.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('pond:') && k !== 'pond:schema')); ls.length ? fail(`${name}: test flag wrote saves ${ls}`) : ok('test flags save nothing'); }
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    for (const q of ['', '?bay=2']) {
      const name = 'mech/' + q;
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__mech && window.__mech.build, null, { timeout: 60000 });
        await t.page.click('#btnScreen');
        await settle(t.page, 1500);
        const st = await t.page.evaluate(() => window.__mech.state());
        st === 'garage' ? ok('garage opens') : fail(`${name}: Play On Screen left state "${st}"`);
        const s = await t.page.evaluate(() => { const r = window.__mech.renderer.info.render; return { tris: r.triangles, calls: r.calls }; });
        const line = `garage: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${MECH_BUDGET.tris / 1000}k, ${MECH_BUDGET.calls})`;
        if (s.tris > MECH_BUDGET.tris || s.calls > MECH_BUDGET.calls) fail(line); else ok(line);
        // put a part on: it must be saved (or, with a test flag, not saved)
        await t.page.evaluate(() => window.__mech.build.put('head', 'hunter'));
        const g = await t.page.evaluate(() => JSON.parse(localStorage.getItem('mech:garage') || 'null'));
        if (q) { const ls = await t.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mech:') && k !== 'mech:schema')); ls.length ? fail(`${name}: test flag wrote saves ${ls}`) : ok('test flags save nothing'); }
        else if (g && g.mechs && g.mechs[0] && g.mechs[0].parts.head === 'hunter') {
          await t.page.reload(); await t.page.waitForFunction(() => window.__mech && window.__mech.build, null, { timeout: 60000 });
          const head = await t.page.evaluate(() => window.__mech.build.mech.parts.head);
          head === 'hunter' ? ok('built mech kept after reload') : fail(`${name}: built mech lost on reload (head ${head})`);
        } else fail(`${name}: snapping a part did not save the garage`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    {
      const name = 'mech/?yard=1';
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__mech && window.__mech.build, null, { timeout: 60000 });
        await t.page.click('#btnScreen');
        await t.page.waitForFunction(() => window.__mech.pilot && window.__mech.pilot.phase === 'yard', null, { timeout: 30000 }).catch(() => {});
        const st = await t.page.evaluate(() => window.__mech.state() + '/' + (window.__mech.pilot && window.__mech.pilot.phase));
        st === 'pilot/yard' ? ok('Drop In lands in the Test Yard') : fail(`${name}: left state "${st}"`);
        const s = await t.page.evaluate(() => { const r = window.__mech.renderer.info.render; return { tris: r.triangles, calls: r.calls }; });
        const line = `test yard: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${YARD_BUDGET.tris / 1000}k, ${YARD_BUDGET.calls})`;
        if (s.tris > YARD_BUDGET.tris || s.calls > YARD_BUDGET.calls) fail(line); else ok(line);
        // Crate Smash: knock every crate off its stack, it must finish with stars and Bolts
        await t.page.keyboard.press('KeyX');
        await t.page.waitForFunction(() => window.__mech.pilot.yard.info.phase === 'play', null, { timeout: 30000 });
        await t.page.evaluate(() => { const y = window.__mech.pilot.yard, V = y.crates[0].p.constructor; for (const c of y.crates) if (c.state === 0) y.hitSphere(c.p, 1, new V(0, 0, -50)); });
        await t.page.waitForFunction(() => window.__mech.pilot.yard.info.phase === 'done' && window.__mech.pilot.bolts > 0, null, { timeout: 30000 }).catch(() => {});
        const r = await t.page.evaluate(() => ({ info: window.__mech.pilot.yard.info, bolts: window.__mech.pilot.bolts }));
        r.info.phase === 'done' && r.info.stars > 0 && r.bolts > 0 ? ok(`Crate Smash finishes (${r.info.stars} stars, ${r.bolts} Bolts)`) : fail(`${name}: Crate Smash did not finish ${JSON.stringify(r)}`);
        const ls = await t.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mech:') && k !== 'mech:schema'));
        ls.length ? fail(`${name}: test flag wrote saves ${ls}`) : ok('test flags save nothing');
        await t.page.evaluate(() => window.__mech.pilot.exit());
        await t.page.waitForFunction(() => window.__mech.state() === 'garage', null, { timeout: 30000 }).catch(() => {});
        const back = await t.page.evaluate(() => window.__mech.state());
        back === 'garage' ? ok('back to the garage') : fail(`${name}: exit left state "${back}"`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    console.log('saved progress');
    {
      // an old (pre-schema) save must survive untouched and be backed up first
      const old = { 'kaiju:save': '{"level":4,"score":12345,"bossCount":1}', 'kaiju:stars': '17', 'kaiju:xp': '900', 'kaiju:monster': 'zazzra', 'kaiju:equip': '{"trail":null,"hat":null,"skin":"classic"}' };
      const t = await open(browser, base, 'stomp/', { seed: old });
      await t.page.waitForFunction(() => window.__kaiju && window.__kaiju.totalCells > 0, null, { timeout: 60000 });
      const ls = await t.page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
      const kept = Object.entries(old).every(([k, v]) => ls[k] === v);
      kept ? ok('old save kept') : fail('old save changed on load: ' + JSON.stringify(ls));
      const bk = JSON.parse(ls['kaiju:backup'] || 'null');
      bk && bk.data['kaiju:xp'] === '900' ? ok('backup written before migration') : fail('no kaiju:backup after migrating an old save');
      ls['kaiju:schema'] ? ok(`schema ${ls['kaiju:schema']}`) : fail('kaiju:schema not set');
      const txt = await t.page.evaluate(() => document.getElementById('menu').innerText);
      /Continue/i.test(txt) ? ok('menu offers Continue') : fail('menu has no Continue for a saved city');
      check('saved progress', t);
      await t.page.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} problem(s)` : '\nall good');
  process.exit(fails.length ? 1 : 0);
})();
