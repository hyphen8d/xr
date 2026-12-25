// Smoke test + perf budget for the hub, Kaiju Stomp, Blossom Pond, Runaway Robot and Xeno. Runs headless (no headset, no GPU) in
// about a minute, locally or on every pull request (.github/workflows/check.yml).
//
//   node tools/smoke.cjs            (needs Playwright: npm i playwright && npx playwright install chromium)
//   node tools/smoke.cjs 3/6        only part 3 of the 6 in PARTS below. The pull request check runs all the parts side by side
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
const BUSY = { tris: 450000, calls: 175 }; // city 3 in the thick of it: blasts, meteors and running citizens. Measured 2026-12-21 over 3 random cities: peaks 377k to 439k, up to 155 draws
const POND_BUDGET = { tris: 240000, calls: 70 }; // Blossom Pond, per view. 2026-12-16: 174k/46 at v1; raised to 230k for 8 more cherry trees + fuller bushes (~200k), 2026-12-16 later: 240k/70 for the island, double grass and garden props (~215k/58); Kaiju Stomp allows 270k/160
const ROBOT_BUDGET = { tris: 150000, calls: 100 }; // Runaway Robot, per view. 2026-12-20 first alley: ~60k/18 (the plan targets 150k/100 with drones and obstacles)
const XENO_BUDGET = { tris: 180000, calls: 70 }; // Xeno, per view, with the shadow pass (drawn once a frame, not per eye) counted in. 2026-12-25 room rebuild: ~171k/59 as a Titan (creature 46k drawn twice because it casts a real shadow, room ~52k); the alpha was ~100k/38
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
// Who tests what when the check is split over several machines. Sized to finish together: software drawing makes each page
// take 10 to 60 s there. A page that isn't listed runs in the last part, so a new one is never skipped.
// Change the number of parts here and in .github/workflows/check.yml together (a mismatch fails).
const PARTS = [
  ['stomp/', 'stomp/?sb=1'],
  ['hub', 'stomp/?boss=1', 'stomp/?lvl=5', 'robot/?touch=1&short=1', 'xeno/ nest'],
  ['stomp/?touch=1', 'stomp/?news=1', 'robot/?bolts=500', 'xeno/ maker'],
  ['stomp/?paper=1', 'pond/', 'pond/?fast=1', 'xeno/ dev'],
  ['pond/?unlock=1&season=night&rain=1', 'pond/?phone=1', 'robot/', 'xeno/ bunk'],
  ['robot/?dev=1&short=1', 'saved progress', 'xeno/'],
];
const PART = process.argv[2];
if (PART && !PARTS.some((_, i) => PART === `${i + 1}/${PARTS.length}`)) { console.error(`unknown part ${PART}: there are ${PARTS.length} (see PARTS)`); process.exit(1); }
const mine = (name) => { if (!PART) return true; const i = PARTS.findIndex(p => p.includes(name)); return parseInt(PART) === (i < 0 ? PARTS.length : i + 1); };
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
  lintVersions(); { const bad = require('./sentences.cjs')(); console.log('source: Xeno ends its sentences with a period, and only those'); bad.length ? bad.forEach(fail) : ok('all of them'); }
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    if (mine('hub')) { console.log('hub'); const t = await open(browser, base, ''); await settle(t.page, 1000); check('hub', t); if (!t.errs.length) ok('loads'); await t.page.close(); }
    if (mine('hub')) { // Chess With Old Tock moved to hyphen8d/chess: the tile opens it there, and old bookmarks are forwarded, test links included
      const t = await open(browser, base, ''), to = 'https://hyphen8d.github.io/chess/'; await t.page.route(to + '**', r => r.fulfill({ contentType: 'text/html', body: 'moved' }));
      const tile = await t.page.getAttribute('a.game.chess', 'href'); await t.page.goto(base + 'chess/?quest=pawn'); await t.page.waitForURL(to + '**', { timeout: 10000 }).catch(() => {});
      tile === to && t.page.url() === to + '?quest=pawn' ? ok('chess: the tile and old bookmarks lead to its new address') : fail(`hub: chess tile ${tile}, old address went to ${t.page.url()}`); await t.page.close();
    }

    for (const q of ['', '?sb=1', '?boss=1', '?lvl=5', '?touch=1', '?news=1', '?paper=1']) {
      const name = 'stomp/' + q;
      if (!mine(name)) continue;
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
            // cities are random: a fixed seed gives every run the same city 3, so the numbers below can be compared
            if (lv !== 1) { await t.page.evaluate(l => { let a = 7; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; window.__kaiju.startLevel(l); }, lv); await settle(t.page, 2000); }
            const s = await stats(t.page), b = BUDGET[lv];
            const line = `level ${lv}: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${b.tris / 1000}k, ${b.calls})`;
            if (s.tris > b.tris || s.calls > b.calls) fail(line); else ok(line);
          }
        }
        if (q === '') { // the budget has to hold while you smash, not only at the first look
          const s = await t.page.evaluate(() => {
            const K = window.__kaiju, R = K.renderer, V = K.dolly.position.clone(), out = { tris: 0, calls: 0 };
            R.setAnimationLoop(null); // step it by hand, so a slow machine sees the same moments as a fast one
            const gl = R.getContext(), DRAW = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
            for (const n of DRAW) gl[n] = () => {}; // only the counts matter here: really drawing 40 frames in software takes minutes on CI
            for (let i = 0; i < 40; i++) {
              K.setYaw(i * 0.7); K.healPlayer(100);
              const bs = K.buildings().filter(b => b.aliveCount > 0), b = bs[i * 13 % bs.length];
              V.set(b.x, 0.4 + i * 37 % 80 / 100, b.z); K.blastAt(V, 0.35, 2);
              if (i % 9 === 0) K.groundPound();
              if (i % 11 === 0) K.givePower(['meteor', 'super', 'thunder', 'grow'][i / 11 % 4]);
              const t0 = performance.now(); while (performance.now() - t0 < 34); // the clock is real: one 34 ms frame
              K.loop(); const r = R.info.render; out.tris = Math.max(out.tris, r.triangles); out.calls = Math.max(out.calls, r.calls);
            }
            for (const n of DRAW) delete gl[n];
            R.setAnimationLoop(K.loop); return out;
          });
          const line = `level 3 while smashing: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${BUSY.tris / 1000}k, ${BUSY.calls})`;
          if (s.tris > BUSY.tris || s.calls > BUSY.calls) fail(line); else ok(line);
          // pause holds the game, and a win is saved right away
          const w = await t.page.evaluate(async () => {
            const K = window.__kaiju, sl = ms => new Promise(r => setTimeout(r, ms)), at = () => K.cars.map(c => c.p.x + c.p.z).join();
            const P = document.getElementById('pause'); P.style.display = 'flex'; await sl(400); const a = at(); await sl(1200); const held = a === at(); P.style.display = 'none';
            K.startLevel(2); K.forceWin(); for (let i = 0; i < 50 && !K.afterWin.won; i++) await sl(100);
            return { held, save: JSON.parse(localStorage.getItem('kaiju:save')) };
          });
          w.held ? ok('pause holds the city still') : fail(`${name}: the city moves while paused`);
          w.save?.level === 3 ? ok('a win is saved at once') : fail(`${name}: winning city 2 saved ${JSON.stringify(w.save)}`);
        }
        if (q === '?lvl=5' || q === '?sb=1' || q === '?boss=1') {
          const ls = await t.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kaiju:') && !/schema|news|monster|music/.test(k)));
          ls.length ? fail(`${name}: test flag wrote saves ${ls}`) : ok('test flags save nothing');
        }
        if (q === '?boss=1') { // the mech in full view (it used to add ~75 draws, see stomp/bossmerge.js)
          await t.page.waitForFunction(() => window.__kaiju.boss.rig.root.visible, null, { timeout: 30000 });
          await settle(t.page, 3000);
          const s = await stats(t.page), b = BUDGET[1];
          const line = `boss fight: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${b.tris / 1000}k, ${b.calls})`;
          if (s.tris > b.tris || s.calls > b.calls) fail(line); else ok(line);
        }
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    for (const q of ['', '?fast=1', '?unlock=1&season=night&rain=1', '?phone=1']) {
      const name = 'pond/' + q;
      if (!mine(name)) continue;
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__pond && window.__pond.state === 'menu', null, { timeout: 60000 });
        // the petal loader covers the menu until the textures land (or 8 s); on a slow CI runner a
        // Playwright click could time out waiting for it and for steady frames, so wait for it to go,
        // then press the button the way a tap does
        await t.page.waitForSelector('#loader', { state: 'detached', timeout: 60000 }).catch(() => {});
        await t.page.$eval('#btnScreen', (b) => b.click());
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

    for (const q of ['', '?touch=1&short=1', '?dev=1&short=1']) {
      const name = 'robot/' + q;
      if (!mine(name)) continue;
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__robot && window.__robot.state === 'menu', null, { timeout: 60000 });
        await t.page.click('#btnScreen');
        await t.page.keyboard.down('KeyW');
        // frame steps are capped, so a slow machine covers less ground per second: wait for the metre, not the clock
        await t.page.waitForFunction(() => window.__robot.dolly.position.z < -1, null, { timeout: 15000 }).catch(() => {});
        await settle(t.page, 500);
        const r = await t.page.evaluate(() => { const R = window.__robot, i = R.renderer.info.render; return { st: R.state, z: R.dolly.position.z, tris: i.triangles, calls: i.calls }; });
        r.st === 'run' && r.z < -1 ? ok(`runs (${(-r.z).toFixed(1)} m)`) : fail(`${name}: holding W left state "${r.st}" at z ${r.z.toFixed(2)}`);
        const line = `alley: ${Math.round(r.tris / 1000)}k tris, ${r.calls} draws (budget ${ROBOT_BUDGET.tris / 1000}k, ${ROBOT_BUDGET.calls})`;
        if (r.tris > ROBOT_BUDGET.tris || r.calls > ROBOT_BUDGET.calls) fail(line); else ok(line);
        await t.page.evaluate(() => window.__robot.teleport(window.__robot.yard.length * -1 + 3));
        await t.page.waitForFunction(() => window.__robot.state === 'done', null, { timeout: 10000 }).then(() => ok('reaches the Escape Gate'), () => fail(`${name}: never reached the Escape Gate`));
        await t.page.keyboard.up('KeyW');
        if (q.includes('dev')) { // the Dev panel: opens, pauses the run, a slider sticks across a reload, Reset puts it back
          await t.page.evaluate(() => window.__robot.again());
          await t.page.click('#devBtn');
          const d = await t.page.evaluate(async () => { const R = window.__robot, z = R.dolly.position.z; R.swing.setManual(8); await new Promise(r => setTimeout(r, 600));
            const range = document.querySelector('#dev input[type=range]'); return { open: R.dev.open, moved: Math.abs(R.dolly.position.z - z), tabs: document.querySelectorAll('#dev .tabs button').length, range: !!range }; });
          d.open && d.moved < 0.01 && d.tabs >= 4 && d.range ? ok(`dev panel opens and pauses (${d.tabs} tabs)`) : fail(`${name}: dev panel ${JSON.stringify(d)}`);
          await t.page.evaluate(() => { const i = document.querySelector('#dev input[type=range]'); i.value = i.max; i.dispatchEvent(new Event('input')); });
          await t.page.reload(); await t.page.waitForFunction(() => window.__robot && window.__robot.state === 'menu', null, { timeout: 60000 });
          const kept = await t.page.evaluate(() => ({ max: window.__robot.tune.run.max, ls: localStorage.getItem('robot:dev') }));
          kept.max === 20 ? ok('dev slider kept after reload') : fail(`${name}: dev slider not kept ${JSON.stringify(kept)}`);
          await t.page.click('#devBtn'); await t.page.click('#dev .rs');
          const back = await t.page.evaluate(() => ({ max: window.__robot.tune.run.max, ls: localStorage.getItem('robot:dev') }));
          back.max === 12.5 && back.ls === '{}' ? ok('Reset To Defaults') : fail(`${name}: reset left ${JSON.stringify(back)}`);
        }
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    if (mine('robot/?bolts=500')) {
      // Runaway Robot Garage: opens, buys with test bolts, wears it, and a test flag saves nothing
      const name = 'robot/?bolts=500';
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__robot && window.__robot.state === 'menu', null, { timeout: 60000 });
        await t.page.click('#btnGarage');
        await settle(t.page, 800);
        const r = await t.page.evaluate(() => { const R = window.__robot, i = R.renderer.info.render; return { st: R.state, open: R.garage.isOpen, tris: i.triangles, calls: i.calls }; });
        r.st === 'garage' && r.open ? ok('Garage opens') : fail(`${name}: Garage button left state "${r.st}"`);
        const line = `garage: ${Math.round(r.tris / 1000)}k tris, ${r.calls} draws (budget ${ROBOT_BUDGET.tris / 1000}k, ${ROBOT_BUDGET.calls})`;
        if (r.tris > ROBOT_BUDGET.tris || r.calls > ROBOT_BUDGET.calls) fail(line); else ok(line);
        // tap Sky Blue, then Buy, on the board (canvas pixels -> screen)
        const tap = (cx, cy) => t.page.evaluate(([cx, cy]) => { const R = window.__robot, p = R.garage.panel; p.updateMatrixWorld();
          const v = p.localToWorld(p.position.clone().set((cx / 1024 - 0.5) * 2, (0.5 - cy / 700) * 2 * 700 / 1024, 0)).project(R.camera);
          return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, [cx, cy]).then(([x, y]) => t.page.mouse.click(x, y));
        await tap(300, 280); await settle(t.page, 200); await tap(400, 630); await settle(t.page, 200);
        const g = await t.page.evaluate(() => ({ b: window.__robot.garage.bolts, paint: window.__robot.garage.wear.paint, ls: Object.keys(localStorage).filter(k => k.startsWith('robot:')) }));
        g.paint === 'p-sky' && g.b === 460 ? ok('buys and wears Sky Blue') : fail(`${name}: buying left ${JSON.stringify(g)}`);
        g.ls.length ? fail(`${name}: test flag wrote saves ${g.ls}`) : ok('test flags save nothing');
        await tap(860, 630); await settle(t.page, 300);
        (await t.page.evaluate(() => window.__robot.state)) === 'run' ? ok('RUN! starts a run') : fail(`${name}: RUN! did not start a run`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    if (mine('xeno/ maker')) {
      // Xeno's Maker: crystals wake it, it makes things, they can be worn, a job gives the disc, and all of it is saved beside the creature
      const name = 'xeno/ maker'; console.log(name); let t = await open(browser, base, 'xeno/'); const pet = { born: 1, stage: 4, together: 25, counted: '', light: null, foundOn: '', crystals: 55, meals: ['blue'], fav: 'chin', favFound: true, fetches: 9, day: '2026-12-20', days: 2, dayPet: 0, dayFetch: 0, seen: 1 };
      const boot = async () => { await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); await t.page.evaluate(() => __xeno.renderer.setAnimationLoop(null)); await t.page.click('#btnScreen'); };
      try {
        { await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); const big = await t.page.evaluate(() => { const X = __xeno, m = new X.THREE.Matrix4(); X.step(1 / 60); let big = 0; X.things.stand.traverse((o) => { if (o.isInstancedMesh && o.visible) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); big = Math.max(big, m.getMaxScaleOnAxis()); } }); return big; }); big > 0 && big < 0.3 ? ok('the toy stand\'s rings are small on the start screen') : fail(`${name}: a ring ${big} m wide on the start screen`); }
        await t.page.evaluate((p) => { p.foundOn = p.roseOn = p.digOn = __xeno.mind.day(); p.digs = 9; /* it already found today's crystals, so the count below is exact */ localStorage.setItem('xeno:schema', '2'); localStorage.setItem('xeno:pet', JSON.stringify(p)); }, pet); await t.page.reload(); await boot();
        const r = await t.page.evaluate(() => {
          const X = window.__xeno, V = X.THREE.Vector3, out = { huge: '' }, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); for (const o of X.things.items) if (/coin|crystal|orb/.test(o.kind) && o.mesh.scale.x > 0.3) out.huge = o.toy || o.kind; if (until?.()) return true; } return !until; }; run(12, () => X.state === 'home'); out.top = `${X.data.stage} ${X.data.together}`;
          const SHELF = { cap: 0, goggles: 0, collar: 1, scarf: 1, reef: 2, ember: 2 }, pick = (id) => { const c = document.querySelectorAll('#bench .chips button')[SHELF[id]]; if (c && !c.classList.contains('now')) c.click(); for (let i = 0; i < 6 && X.maker.pick.id !== id; i++) X.maker.flip(1); }, press = (s) => { run(0.2); document.querySelector('#bench ' + s).click(); }; document.querySelector('#btnMaker').click(); run(1); out.open = X.bench.on; press('.go'); /* asked for while it is still coming up */ run(6); out.awake = X.own.awake();
          const says = (id) => { pick(id); run(0.3); return document.querySelector('#bench .info').textContent; }; X.bench.say('A Headline'); out.tells = !/Free/.test(says('collar')) && says('cap') === 'Your First Hat Is Free.'; run(4); press('.go'); run(2.5); out.tells = out.tells && !/Free/.test(says('goggles')); out.free = X.own.has('cap') && X.own.s.free === 0; for (const id of ['goggles', 'collar', 'scarf', 'reef', 'ember']) { pick(id); press('.go'); run(2.5); } out.items = X.own.s.items.length; out.left = X.own.left(); out.total = X.things.count; run(12);
          for (const id of ['cap', 'scarf', 'reef', 'goggles']) { pick(id); press('.go'); run(2); } out.on = X.own.s.worn.hat === 'goggles' && X.own.s.worn.neck === 'scarf' && X.own.s.worn.skin === 'reef'; press('.go'); run(2); out.took = X.own.s.worn.hat === null; { // the shelves: for him or for Xeno, only the open one hangs on the rail, and a thing for his bunk can be made
            const tap = (s, i) => document.querySelectorAll(`#bench ${s} button`)[i].click(), hung = () => X.wear.list.filter(o => o.state === 'rest' && o.mesh.visible && o.pos.y > 0).map(o => o.it.id).sort().join(); tap('.chips', 0); run(1); const hats = hung(); tap('.chips', 2); run(1); const skins = hung(); tap('.sides', 1); run(1); const you = X.maker.list.map(it => it.id).join(), none = hung(); tap('.chips', 3); X.maker.flip(1); X.maker.flip(1); tap('.sides', 0); tap('.sides', 1);
            out.shelves = hats === 'cap,goggles' && skins === 'ember,reef' && you === 'quilt,moss' && none === '' && X.maker.shelf === 'hook' && X.maker.pick.id === 'chime' && document.querySelectorAll('#bench .dots b').length === 2; tap('.chips', 0); press('.go'); run(2); out.quilt = X.own.has('quilt') && X.own.left() === 14; X.own.s.items.pop(); X.own.keep(); out.bunk = X.view.on; X.view.close(); run(1); document.querySelector('#btnMaker').click(); run(1); }
          press('.done'); run(1); out.shut = !X.bench.on && !document.body.dataset.view && X.camera.position.z === 0.5;
          const S = X.stations, come = (b, n) => { document.querySelector(b).click(); let last = 0, jolts = 0; for (let i = 0; i < 216; i++) { X.step(1 / 60); const k = S.k(n); if (k < last) jolts++; last = k; } return jolts; }; out.jolts = come('#btnFeed', 'feed'); out.near = S.on === 'feed' && S.k('feed') === 1 && S.k('make') === 0 && X.things.items.filter(o => o.kind === 'fruit').every(o => o.pos.distanceTo(X.camera.position) < 1.4); out.jolts += come('#btnPlay', 'play'); out.swap = S.on === 'play' && S.k('feed') === 0; document.querySelector('#btnPlay').click(); run(3.6); out.clear = !S.on && ['feed', 'play', 'make'].every(n => S.k(n) === 0 && (n === 'make' ? !X.maker.group.visible && S.hatch.open === 0 : Math.hypot(S.at(n).x, S.at(n).z) > 1.4)); out.upright = [X.maker.group, X.things.plant].every(o => Math.hypot(o.quaternion.x, o.quaternion.z) < 0.01);
          for (const id of ['cap']) { const o = X.wear.list.find(o => o.it.id === id), h = { holding: o, tip: o.pos.clone(), palm: o.pos.clone(), dir: new V(0, 0, -1), vel: new V(), i: 0, trail: [] }; o.state = 'held'; o.hand = h; run(8, () => { h.tip.lerp(o.slot === 'hat' ? X.rig.head : X.rig.balls[5].p, 0.1); return o.state !== 'held'; }); }
          for (let i = 0; i < 5; i++) X.quests.tell('catch', { float: true, air: true, clean: true, toy: 'orb' }); run(6); out.disc = X.own.hasToy('disc') && X.things.items.some(o => o.toy === 'disc');
          { // the two toys with a game of their own: earned by jobs, a tug has a winner and the ribbon comes back, five catches make a song
            { const h = { i: 0, on: true, vel: new V(0.3, 0, 0), palm: new V(), tip: new V(9, 9, 9), points: [new V()] }; let k = 0, i = 0; run(12, () => X.state === 'home'); while (i++ < 14 * 30 && !X.own.s.jobN) { const b = X.rig.balls.find(b => b.zone === 'cheek'); h.points[0].copy(b.p); h.palm.copy(b.p); X.mind.update(1 / 30, i / 30, [h]); X.warm.update(1 / 30, X.mind.warmth, X.mind.stroked); X.rig.update(1 / 30, i / 30); if (X.warm.k > 0.4 && X.warm.k < 0.6) k = X.warm.shine; } out.warm = k > 0.8 && X.own.s.jobN === 1; } for (let i = 0; i < 3; i++) X.quests.tell('cuddle'); for (let i = 0; i < 2; i++) X.quests.tell('grown'); out.toys = X.own.s.toys.join() === 'disc,ribbon,wand' && !!X.ribbon.item && !!X.wand.item; run(12, () => X.state === 'home');
            const hold = (o, p) => { const h = { holding: o, tip: p, palm: p.clone(), dir: new V(0, 0, -1), vel: new V(), i: 0, trail: [] }; o.state = 'held'; o.hand = h; return h; }, n = X.data.fetches; let o = X.ribbon.item; const h = hold(o, new V(0.05, 1.05, 0.05)); X.data.light = { food: 'gold', left: 1 }; X.data.bud = 0; const bit = run(8, () => X.ribbon.bitten); run(14, () => X.ribbon.phase !== 'pull'); out.tug = bit && X.data.fetches === n + 1 && ['beaten', 'parade'].includes(X.ribbon.phase); out.grew = X.data.bud === 1 && Math.abs(X.data.light.left - 2 / 3) < 0.01; if (o.hand) { h.holding = o.hand = null; o.state = 'hover'; o.at = o.pos.clone(); } run(20, () => X.state === 'home'); out.freed = !X.ribbon.bitten && o.state !== 'mouth' && X.rig.want.hold === 0;
            const point = (x, y) => X.renderer.domElement.dispatchEvent(new PointerEvent('pointermove', { clientX: innerWidth * x, clientY: innerHeight * y, pointerType: 'mouse' })); o = X.wand.item; const w = hold(o, new V(0.2, 1, 0)); point(0.4, 0.45); out.song = run(60, () => { point(0.4 + 0.15 * (X.wand.caught % 2), 0.45); return X.data.fetches === n + 2; }); out.grew = out.grew && X.data.bud === 2 && Math.abs(X.data.light.left - 1 / 3) < 0.01; { // the light lands on his bunk, not on the wall behind it, and Xeno comes to the bunk to catch it (a small one hops up)
              const spot = new V(2.45, 0.5, -4.4), at = () => { X.camera.updateMatrixWorld(); const p = spot.clone().project(X.camera); point((p.x + 1) / 2, (1 - p.y) / 2); }; run(3); at(); run(0.5, at); out.lands = X.wand.dot.on === 'solid' && X.wand.dot.pos.distanceTo(spot) < 0.6; let c = X.wand.caught; out.hops = run(20, () => { at(); if (X.wand.caught > c && X.rig.pos.distanceTo(spot) < 2.2) return true; c = X.wand.caught; }); } w.holding = o.hand = null; o.state = 'home'; run(12, () => X.state === 'home'); point(0, 0); out.quiet = !X.wand.light.visible; out.down = !X.rig.perch && (X.rig.pos.y < 0.05 || X.rig.pos.z > -2); { // a ball right behind the bunk: Xeno walks round to it, and never pushes in
              const b = X.things.orb, c = Math.cos(-0.5), s = Math.sin(-0.5); b.pos.set(2.75, 0.1, -5.15); b.vel.set(0, 0, 0); b.hand = null; b.state = 'free'; b.t = 0; b.still = 0; X.things.onThrow(b, 2); let deep = 0; const got = run(9, () => { for (const B of X.rig.balls) if (B.zone !== 'tail') { const x = B.p.x - 2.45, z = B.p.z + 4.4; deep = Math.max(deep, Math.min(1 - Math.abs(c * x - s * z), 0.45 - Math.abs(s * x + c * z), 0.45 - B.p.y)); } return b.state === 'mouth'; }); out.round = got && deep < 0.06; b.state = 'home'; run(12, () => X.state === 'home'); }
          }
            { // toys go back: one nobody wants drifts home by itself, and a tap on a toy that hangs on the stand calls the one that is out
              const o = X.ribbon.item, put = () => { o.state = 'hover'; o.t = 0; o.at = new V(-0.12, 1, -0.45); o.pos.copy(o.at); }; put(); const stays = !run(12, () => o.state !== 'hover'); out.drifts = stays && run(8, () => o.state === 'rest');
              X.stations.go('play'); run(4); put(); run(1.5); X.camera.updateMatrixWorld(); const p = X.wand.item.pos.clone().project(X.camera), el = X.renderer.domElement, ev = (t) => el.dispatchEvent(new PointerEvent(t, { clientX: (p.x + 1) / 2 * innerWidth, clientY: (1 - p.y) / 2 * innerHeight, pointerId: 1, pointerType: 'touch' })); el.setPointerCapture = () => {}; ev('pointerdown'); run(0.1); ev('pointerup'); out.taps = run(4, () => o.state === 'rest' && X.wand.item.state === 'rest');
            }
          X.camera.position.set(0, 1.3, 0.1); X.camera.lookAt(0.6, 1, -0.5); X.camera.fov = 90; X.camera.updateProjectionMatrix(); X.camera.updateMatrixWorld(); X.renderer.render(X.scene, X.camera); const i = X.renderer.info.render; return { ...out, tris: i.triangles, calls: i.calls };
        });
        r.tells ? ok('the free hat is announced until it is made') : fail(`${name}: the free hat line is missing, or stays too long`); r.open && r.shut ? ok('the close-up opens and closes') : fail(`${name}: close-up ${JSON.stringify(r)}`); r.near && r.swap && r.clear ? ok('Feed, Play and Make come forward one at a time') : fail(`${name}: stations ${JSON.stringify(r)}`); !r.huge ? ok('crystals and toys appear at their own size') : fail(`${name}: a ${r.huge} is drawn huge for a frame`); r.jolts === 0 ? ok('and arrive without shaking') : fail(`${name}: the plant or the toy stand shakes: ${r.jolts} steps back`); r.upright ? ok('and stand upright afterwards') : fail(`${name}: the Maker or the plant is left leaning`); r.on && r.took ? ok('one button puts things on Xeno and takes them off') : fail(`${name}: dressing ${JSON.stringify(r)}`); r.round ? ok('Xeno walks round the bunk to a ball behind it') : fail(`${name}: stuck at the bunk, or pushed into it`); r.lands && r.hops && r.down ? ok('the wand lights up the bunk, and Xeno catches it there') : fail(`${name}: light on the bunk ${JSON.stringify([r.lands, r.hops, r.down])}`); r.shelves && r.quilt && r.bunk ? ok('the shelves sort them, and the free quilt can be made') : fail(`${name}: shelves ${JSON.stringify(r)}`); r.top === '3 25' ? ok('a parked Titan comes back as a Prowler with all its days') : fail(`${name}: stage and days ${r.top}`); r.awake ? ok('three crystals wake the Maker') : fail(`${name}: did not wake`); r.free && r.items === 6 && r.left === 14 && r.total === 55 ? ok('makes things, and crystals add up') : fail(`${name}: ${JSON.stringify(r)}`); r.disc ? ok('a finished job gives the glide disc') : fail(`${name}: no disc`); r.warm ? ok('petting fills its marks with light, and counts') : fail(`${name}: petting ${JSON.stringify(r)}`); r.toys ? ok('the next jobs give the ribbon and the wand') : fail(`${name}: toys ${JSON.stringify(r)}`); r.tug && r.freed ? ok('a tug has a winner, and Xeno lets go of the ribbon') : fail(`${name}: tug ${JSON.stringify(r)}`); r.grew ? ok('both grow the crystal like a fetch') : fail(`${name}: no crystal growth`); r.drifts ? ok('a toy nobody uses drifts home') : fail(`${name}: the ribbon did not go home by itself`); r.taps ? ok('a tap on the full toy stand calls a toy back') : fail(`${name}: the tap called nothing back`); r.song && r.quiet ? ok('Xeno catches the light five times') : fail(`${name}: wand ${JSON.stringify(r)}`);
        const line = `everything made: ${Math.round(r.tris / 1000)}k tris, ${r.calls} draws (budget ${XENO_BUDGET.tris / 1000}k, ${XENO_BUDGET.calls})`; if (r.tris > XENO_BUDGET.tris || r.calls > XENO_BUDGET.calls) fail(line); else ok(line);
        await t.page.reload(); await boot(); const b = await t.page.evaluate(() => { __xeno.step(1 / 30); return { s: __xeno.own.s, left: __xeno.own.left(), total: JSON.parse(localStorage.getItem('xeno:pet')).crystals, on: __xeno.wear.list.filter(o => o.state === 'worn').length }; }); b.s.items.length === 6 && b.s.worn.hat === 'cap' && b.s.worn.neck === 'scarf' && b.s.worn.skin === 'reef' && b.on === 2 && b.left === b.total - 41 && b.s.toys[0] === 'disc' ? ok('all still there after a reload') : fail(`${name}: after a reload ${JSON.stringify(b)}`);
        const was = await t.page.evaluate(() => localStorage.getItem('xeno:own')); await t.page.close(); t = await open(browser, base, 'xeno/?maker=1'); await t.page.evaluate((w) => { localStorage.setItem('xeno:own', w); }, was); await boot(); (await t.page.evaluate(() => { __xeno.own.s.items.push('x'); __xeno.own.keep(); return localStorage.getItem('xeno:own'); })) === was ? ok('?maker=1 saves nothing') : fail(`${name}: test flag wrote saves`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('xeno/ bunk')) {
      // His own bunk: there from the start, things from the Maker go into it, swap, do something, bring Xeno over and stay saved; in the headset he sits on it
      const name = 'xeno/ bunk'; console.log(name); let t = await open(browser, base, 'xeno/'); const boot = async () => { await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); await t.page.evaluate(() => __xeno.renderer.setAnimationLoop(null)); };
      const put = async (items, bunk) => { await t.page.evaluate(([items, bunk]) => { const day = __xeno.mind.day(); localStorage.setItem('xeno:schema', '2'); localStorage.setItem('xeno:pet', JSON.stringify({ born: 1, stage: 3, together: 20, counted: '', light: null, foundOn: day, roseOn: day, digOn: day, digs: 9, crystals: 99, meals: ['blue'], fav: 'chin', favFound: true, fetches: 9, day, days: 2, dayPet: 0, dayFetch: 0, seen: 1 })); localStorage.setItem('xeno:own', JSON.stringify({ spent: 41, bank: 0, items, worn: { hat: 'cap', neck: 'scarf', skin: 'reef' }, free: 0, job: 4, jobN: 0, toys: ['disc', 'ribbon', 'wand'] })); if (bunk) localStorage.setItem('xeno:bunk', JSON.stringify(bunk)); else localStorage.removeItem('xeno:bunk'); }, [items, bunk]); await t.page.reload(); await boot(); };
      const GEAR = ['cap', 'goggles', 'collar', 'scarf', 'reef', 'ember'], ALL = ['quilt', 'moss', 'tidelamp', 'musicbox', 'chime', 'jar', 'lens'];
      try {
        await put(GEAR); await t.page.click('#btnScreen');
        const r = await t.page.evaluate(() => {
          const X = window.__xeno, out = {}, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); if (until?.()) return true; } return !until; }, $ = (q) => document.querySelector('#bunkcard ' + q), saved = () => JSON.parse(localStorage.getItem('xeno:bunk'))?.in || {}; run(12, () => X.state === 'home');
          X.view.open(null); run(1.2); out.empty = X.view.k === 1 && $('.name').textContent === 'Your Bunk'; $('[data-slot="hook"]').click(); run(0.3); $('.go').click(); run(1); out.maker = !X.view.on && X.bench.on && X.maker.shelf === 'hook'; run(6);
          document.querySelector('#bench .go').click(); run(4); out.flown = X.bunk.at('hook')?.id === X.own.s.items.at(-1) && saved().hook === X.own.s.items.at(-1); X.bench.close(); run(1); out.came = run(16, () => X.visit.on === X.own.s.items.at(-1) && X.visit.phase === 'there');
          X.view.open('hook'); run(1.2); $('.away').click(); run(0.3); out.away = !X.bunk.at('hook') && !saved().hook; $('.go').click(); run(2); out.back = !!X.bunk.at('hook'); $('.done').click(); run(1.2); out.shut = !X.view.on && X.view.k === 0 && !document.body.dataset.view; return out;
        });
        r.empty && r.maker ? ok('the empty bunk leads to the right shelf at the Maker') : fail(`${name}: ${JSON.stringify(r)}`); r.flown ? ok('what is made flies over and is saved') : fail(`${name}: delivery ${JSON.stringify(r)}`); r.came ? ok('Xeno comes to look') : fail(`${name}: Xeno stays away`); r.away && r.back && r.shut ? ok('put away, put back, close') : fail(`${name}: card ${JSON.stringify(r)}`);
        await put([...GEAR, ...ALL, 'comets', 'icemoon', 'emberlamp'], { in: { bed: 'quilt', lamp: 'emberlamp', shelf: 'musicbox', hook: 'chime', frame: 'lens', dial: 'comets' }, lit: true, pic: null });
        const g = await t.page.evaluate(() => { const o = JSON.parse(localStorage.getItem('xeno:own')), b = JSON.parse(localStorage.getItem('xeno:bunk')); return { spent: o.spent, items: o.items.length, gone: !o.items.includes('comets') && !b.in.dial && b.in.lamp === 'tidelamp' && b.in.hook === 'chime', kept: localStorage.getItem('xeno:backup').includes('icemoon') }; }); g.spent === 6 && g.items === 13 && g.gone && g.kept ? ok('things taken out of the bunk are gone and their crystals are back') : fail(`${name}: refund ${JSON.stringify(g)}`);
        const v = await t.page.evaluate(async () => {
          const X = window.__xeno, V = X.THREE.Vector3, out = {}, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); if (until?.()) return true; } return !until; }, h = X.hands.list[0], hide = () => { h.on = h.mesh.visible = false; }; for (const q of X.hands.list) q.see = () => { q.on = q.mesh.visible = false; };
          X.start('vr'); X.camera.position.set(0, 1.15, 0); out.home = run(12, () => X.state === 'home'); X.bunk.snap(); await new Promise(r => setTimeout(r, 300)); out.pic = X.bunk.s.pic.length > 6000; run(1);
          { const c = X.camera.clone(); c.position.set(0, 1.3, 0.1); c.lookAt(0.6, 1, -0.5); c.fov = 90; c.updateProjectionMatrix(); c.updateMatrixWorld(); X.renderer.render(X.scene, c); const i = X.renderer.info.render; out.tris = i.triangles; out.calls = i.calls; }
          let k = 0, at = new V(0.2, 1, -0.3), aim = X.bunk.mids.shelf; const point = (dt) => { h.reach(at.clone(), k, dt); h.dir.copy(aim).sub(h.palm).normalize(); }; h.see = point; run(0.5); k = 1; run(0.2); k = 0; run(1); h.see = hide; const e = X.camera.getWorldPosition(new V()); out.sat = X.view.sat && X.bunk.group.worldToLocal(e.clone()).z < 0.3; out.near = X.view.board.group.position.clone().setY(e.y).distanceTo(e) < 0.75;
          out.came = run(16, () => X.visit.on === 'sit' && X.visit.phase === 'there'); const press = (id) => { const q = X.view.board.at(id, new V()), n = e.clone().sub(q).normalize(); let i = 0; h.see = (dt) => { h.reach(q.clone().addScaledVector(n, i < 25 ? 0.12 - i * 0.005 : 0.2), 0, dt); for (const p of h.points) p.copy(h.tip); i++; }; run(1.2); h.see = hide; run(0.2); };
          press('bed'); press('next'); out.word = X.view.look().go; press('go'); run(2); out.swap = X.bunk.at('bed')?.id === 'moss'; press('away'); run(0.3); out.away = !X.bunk.at('bed'); at = X.bunk.mids.shelf; h.see = point; run(0.6); h.see = hide; out.touch = X.fx.tunes.playing === 0; press('up'); run(1); out.up = !X.view.sat && X.camera.getWorldPosition(new V()).distanceTo(new V(0, 1.15, 0)) < 0.01;
          X.camera.position.y = 1.6; run(4); out.rose = Math.abs(X.player.eye - 1.6) < 0.01; X.camera.position.y = 1.1; run(4); out.stoop = Math.abs(X.player.eye - 1.6) < 0.01; X.camera.position.y = 1.6; run(0.5); // he gets out of his chair, then bends down for a moment
          X.stations.go('make'); run(4); aim = X.things.jarAt(new V()); at = new V(0.32, 1.12, -0.1); k = 0; h.see = point; run(0.5); k = 1; run(0.2); out.jar = h.holding?.kind === 'coin' && h.tip.distanceTo(aim) > 0.35; k = 0; run(0.3); h.see = hide; run(1); // a crystal without stooping
          X.view.sit(); run(1); const f = X.bunk.group.worldToLocal(X.camera.getWorldPosition(new V())); out.feet = X.view.tall && f.z > 0.8 && Math.abs(f.y - 1.6) < 0.01 && X.view.board.at('up', new V()).distanceTo(X.camera.getWorldPosition(new V())) < 1; X.view.rise(); run(1); out.feet = out.feet && !X.view.sat;
          { X.bunk.put('jar'); run(2); X.bunk.use('hook'); run(9); const F = X.fx.flies, at = new V(0.42, 1.3, -0.3); h.see = (dt) => h.reach(at, 0, dt); out.fly = run(8, () => F.list.some(f => f.held && f.p.distanceTo(h.palm) < 0.12)) && run(5, () => !F.list.some(f => f.held)); h.see = hide; const p = F.list.find((f, i) => F.loose(i)).p.clone(); out.tapped = X.catching.point({ origin: p.clone().add(new V(0, 0, 0.8)), distanceToPoint: (q) => Math.hypot(q.x - p.x, q.y - p.y) }, null)?.kind === 'fly'; }
          { const L = X.bunk.mids.lamp, b = X.bunk, lit = b.s.lit; at = new V(-0.2, 1.2, -0.3); aim = L; k = 0; h.see = point; run(0.5); k = 1; run(0.2); k = 0; run(0.6); h.see = hide; out.lamp = b.s.lit === !lit && !X.view.sat && JSON.parse(localStorage.getItem('xeno:bunk')).lit === !lit; }
          { const b = X.bunk; b.put('chime'); run(1.5); const n = b.wind.hits; b.wind.push(1); run(3); out.wind = b.wind.hits > n + 2 && b.wind.swing > 0.02; X.fx.tunes.stop(); run(6); const shut = b.box.open; b.use('shelf'); run(3); const turned = b.box.turn; run(1); out.box = shut === 0 && b.box.open === 1 && b.box.turn > turned; X.fx.tunes.stop(); run(6); out.box &&= b.box.open === 0; }
          { X.visit.ask('quilt'); out.lay = run(16, () => X.visit.on === 'quilt' && X.visit.phase === 'there'); run(1.5); const g = X.rig, L = X.bunk.group.worldToLocal(g.pos.clone()), e = X.camera.getWorldPosition(new V()); out.lay = out.lay && (g.size <= 0.5 ? X.visit.up && L.x > 0.3 && L.x < 0.8 : !X.visit.up && L.z > 0.8) && Math.cos(Math.atan2(e.x - g.pos.x, e.z - g.pos.z) - g.yaw) > 0.2; } return out;
        });
        v.rose && v.stoop ? ok('standing up raises everything to his height, bending down does not lower it') : fail(`${name}: height ${JSON.stringify(v)}`); v.jar ? ok('pointing at the jar and pinching takes a crystal') : fail(`${name}: jar ${JSON.stringify(v)}`); v.feet ? ok('on his feet he stands in front of the bunk') : fail(`${name}: standing ${JSON.stringify(v)}`);
        v.sat && v.near && v.came ? ok('in a chair he sits down there and Xeno comes to him') : fail(`${name}: sitting ${JSON.stringify(v)}`); v.swap && v.away && v.touch && v.word === 'Put It On' ? ok('the panel swaps things and a touch uses them') : fail(`${name}: panel ${JSON.stringify(v)}`); v.fly && v.tapped ? ok('a firefly comes to a still hand and flies on, and one can be tapped') : fail(`${name}: fireflies ${JSON.stringify(v)}`); v.lamp ? ok('a pinch at the lamp from across the room switches it and nothing else') : fail(`${name}: lamp ${JSON.stringify(v)}`); v.wind && v.box ? ok('the chime knocks its tubes together, the music box opens, dances and shuts') : fail(`${name}: moving things ${JSON.stringify(v)}`); v.lay ? ok('at bedtime Xeno lies on the foot of the bed or in front of it, facing him') : fail(`${name}: nap ${JSON.stringify(v)}`); v.up ? ok('getting up brings him back to where he was') : fail(`${name}: getting up ${JSON.stringify(v)}`); v.pic ? ok('the lens takes a picture') : fail(`${name}: the picture is empty`);
        const line = `everything owned: ${Math.round(v.tris / 1000)}k tris, ${v.calls} draws (budget ${XENO_BUDGET.tris / 1000}k, ${XENO_BUDGET.calls})`; if (v.tris > XENO_BUDGET.tris || v.calls > XENO_BUDGET.calls) fail(line); else ok(line);
        const was = await t.page.evaluate(() => localStorage.getItem('xeno:bunk')); await t.page.reload(); await boot(); const b = await t.page.evaluate(() => ({ lamp: __xeno.bunk.at('lamp')?.id, bed: __xeno.bunk.at('bed'), pic: !!__xeno.bunk.s.pic })); b.lamp === 'tidelamp' && !b.bed && b.pic ? ok('all still there after a reload') : fail(`${name}: after a reload ${JSON.stringify(b)}`);
        await t.page.close(); t = await open(browser, base, 'xeno/?maker=1'); await t.page.evaluate((w) => localStorage.setItem('xeno:bunk', w), was); await boot(); (await t.page.evaluate(() => { __xeno.own.s.items.push('jar'); __xeno.bunk.put('jar'); __xeno.bunk.refresh(); return localStorage.getItem('xeno:bunk'); })) === was ? ok('?maker=1 saves nothing') : fail(`${name}: test flag wrote saves`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('xeno/ nest')) {
      // Xeno's nest fits the biggest Xeno he can have: it sleeps in it curled up, wakes and jumps out, and a ball thrown in is tossed back out
      const name = 'xeno/ nest'; console.log(name); const t = await open(browser, base, 'xeno/?maker=1&stage=3&days=40');
      try {
        await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); await t.page.evaluate(() => __xeno.renderer.setAnimationLoop(null)); await t.page.click('#btnScreen');
        const r = await t.page.evaluate(async () => {
          const { NEST } = await import('./nest.js'), X = window.__xeno, R = X.rig, v = new X.THREE.Vector3(), out = { size: R.size, reach: 0 }, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); if (until?.()) return true; } return !until; }, off = (p) => Math.hypot(p.x - NEST.x, p.z - NEST.z);
          run(1); out.state = X.state; for (let i = 0; i < R.skin.geometry.attributes.position.count; i += 5) out.reach = Math.max(out.reach, off(R.skin.getVertexPosition(i, v).applyMatrix4(R.skin.matrixWorld))); out.rim = NEST.rim;
          out.home = run(15, () => X.state === 'home' && R.pos.y < 0.02 && off(R.pos) > NEST.rim + 0.5); const o = X.things.orb; o.state = 'free'; o.t = 0; o.pos.set(NEST.x, 0.8, NEST.z); o.vel.set(0, 0, 0); out.tossed = run(8, () => off(o.pos) > NEST.rim && o.pos.y < 0.3); return out;
        });
        r.state === 'sleep' && r.size > 0.89 && r.reach < r.rim ? ok('a full-grown Xeno sleeps curled up inside its nest') : fail(`${name}: asleep it does not fit ${JSON.stringify(r)}`);
        r.home && r.tossed ? ok('it jumps out when it wakes, and the nest tosses a ball back out') : fail(`${name}: ${JSON.stringify(r)}`);
        // in the headset: standing still, a hand gets to every fruit and toy, for a child in a chair, an 11-year-old and a grown-up. Arms from the shoulder to a pinch, in metres
        const far = await t.page.evaluate(() => {
          const X = window.__xeno, V = X.THREE.Vector3, run = (s) => { for (let i = 0; i < s * 30; i++) X.step(1 / 30); }, out = []; let n = 0;
          for (const [eye, arm] of [[1.1, 0.55], [1.32, 0.57], [1.64, 0.7]]) { X.start('vr'); X.camera.position.set(0, eye, 0); run(3); for (const [at, kinds] of [['feed', ['fruit']], ['play', ['orb', 'toy']]]) { X.stations.go(at); run(5); for (const o of X.things.items) if (kinds.includes(o.kind) && o.state === 'rest') { n++; const d = Math.min(...[-1, 1].map(s => o.pos.distanceTo(new V(s * 0.15, eye * 0.887, 0)))); if (d > arm) out.push(`${o.food || o.toy || o.kind} at ${eye}: ${Math.round((d - arm) * 100)} cm too far`); } } X.stop(); }
          return { n, out };
        });
        far.n >= 18 && !far.out.length ? ok('every fruit and toy is within reach standing still, at three heights') : fail(`${name}: reach ${JSON.stringify(far)}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }
    if (mine('xeno/ dev')) {
      // Xeno's dev mode: changes anything on its own save; the real save only by its own reset, which can be undone
      const name = 'xeno/ dev'; console.log(name); const real = { 'xeno:schema': '2', 'xeno:pet': JSON.stringify({ born: 1, stage: 3, together: 12, counted: '', light: null, foundOn: '', crystals: 9, meals: ['blue'], fav: 'chin', favFound: true, fetches: 9, day: '2026-12-20', days: 2, dayPet: 0, dayFetch: 0, seen: 1 }), 'xeno:own': JSON.stringify({ spent: 5, job: 1, items: ['cap'], worn: { hat: 'cap' }, toys: ['disc'] }) };
      const t = await open(browser, base, 'xeno/?dev=1', { seed: real });
      try {
        await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready && window.__xeno.dev, null, { timeout: 60000 }); await t.page.evaluate(() => __xeno.renderer.setAnimationLoop(null)); await t.page.click('#btnScreen'); await t.page.click('#devBtn');
        const r = await t.page.evaluate((real) => {
          const X = window.__xeno, D = X.dev, out = {}, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); if (until?.()) return true; } return !until; }, same = () => Object.entries(real).every(([k, v]) => localStorage.getItem(k) === v);
          out.egg = !!X.egg && !X.data.born; for (const [n, s] of [['Titan', 4], ['Hatchling', 1]]) { D.open('Size'); D.tap(n); run(1); out[n] = X.data.stage === s && X.rig.group.visible && !X.egg; }
          D.open('Days'); for (let i = 0; i < 6; i++) { D.tap('Finish Today'); D.tap('Next Day'); } out.days = X.data.together === 6; out.grew = run(40, () => X.data.stage === 2); run(8);
          D.open('Crystals'); D.tap('Spend All'); D.tap('Add 10'); out.crystals = X.own.left() === 10; D.open('Things'); D.tap('Everything'); run(1); out.all = X.wear.list.length === 6 && X.own.s.items.length === 13 && X.own.hasToy('disc') && X.own.awake(); D.tap('Nothing'); run(1); out.none = !X.wear.list.length && !X.things.items.some(o => o.toy === 'disc');
          D.open('Real Save'); D.tap('Copy It Into Dev Mode'); run(1); out.copied = X.data.stage === 3 && X.data.together === 12 && X.wear.list.some(o => o.it.id === 'cap' && o.state === 'worn'); D.open('Size'); D.tap('Start Over'); run(1); out.over = !!X.egg && !X.things.count && !X.own.s.items.length; out.untouched = same();
          D.open('Real Save'); D.tap('Reset Real Xeno'); D.tap('Cancel'); out.asks = same(); D.tap('Reset Real Xeno'); D.tap('Reset It'); out.reset = !localStorage.getItem('xeno:pet') && !localStorage.getItem('xeno:own'); D.tap('Put Kept Copy Back'); D.tap('Put It Back'); out.back = same();
          return out;
        }, real);
        const bad = Object.keys(r).filter(k => !r[k]); bad.length ? fail(`${name}: ${bad.join(', ')}`) : ok(`${Object.keys(r).join(', ')}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
      // the way in: 5 quick taps on the version label. His own progress is saved first and he can come back to it
      const u = await open(browser, base, 'xeno/', { seed: real }); try {
        const ready = () => u.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); await ready(); await u.page.click('#btnScreen'); await u.page.evaluate(() => { __xeno.renderer.setAnimationLoop(null); __xeno.things.setCount(11); });
        for (let i = 0; i < 4; i++) await u.page.click('#ver'); const still = !u.page.url().includes('dev=1'); await u.page.click('#ver'); await u.page.waitForURL(/dev=1/); await ready(); await u.page.waitForSelector('#dev:not([hidden])'); const pet = await u.page.evaluate(() => JSON.parse(localStorage.getItem('xeno:pet')));
        await u.page.click('text=Leave Dev Mode'); await u.page.waitForURL(u => !u.search); await ready(); const back = await u.page.evaluate(() => __xeno.data.stage === 3 && __xeno.things.count === 11);
        still && pet.stage === 3 && pet.crystals === 11 && back ? ok('5 taps on the version label open it, progress saved') : fail(`${name}: tapping the label: ${JSON.stringify({ still, pet, back })}`);
      } catch (e) { fail(`${name}: tapping the label: ${e.message.split('\n')[0]}`); }
      u.errs.length ? fail(`${name}: tapping the label: ${u.errs[0]}`) : ok('no errors on the way'); await u.page.close(); // not check(): it opens the same page with and without ?dev=1 on purpose
    }
    if (mine('xeno/')) {
      // Xeno: the egg hatches when warmed, it eats, grows and all of it is saved; test flags save nothing
      for (const q of ['', '?stage=4']) {
        const name = 'xeno/' + q; console.log(name);
        const t = await open(browser, base, name);
        try {
          await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 });
          await t.page.click('#btnScreen');
          const r = await t.page.evaluate((egg) => {
            const X = window.__xeno, run = (s, until) => { for (let i = 0; i < s * 30; i++) { X.step(1 / 30); if (until?.()) return true; } return !until; }; X.renderer.setAnimationLoop(null); // stepped by hand, so slow machines see the same thing
            const out = {}; if (egg) { X.egg.warm = 1; out.hatched = run(12, () => X.state === 'home'); } else out.hatched = run(12, () => X.state === 'home');
            X.data.foundOn = X.data.digOn = X.mind.day(); X.data.digs = 9; // no crystals it finds or digs up by itself, so the counts below are exact
            const f = X.things.items.find(o => o.kind === 'fruit'), V = X.THREE.Vector3; f.state = 'held'; f.hand = { holding: f, tip: new V(0, X.player.eye - 0.35, -0.25), dir: new V(0, 0, -1), i: 0, trail: [] };
            out.ate = run(8, () => { if (f.hand) f.hand.tip.lerp(X.rig.mouth, 0.06); return X.state === 'eat'; }) && run(8, () => X.data.meals.at(-1) === f.food && X.data.light?.food === f.food) && run(25, () => X.state === 'home'); run(8);
            { // picking: the fruit hangs on, stretches and pops off; let go too early, it stays on the plant; let go at its lips, it still eats. The second meal is the short one
              const T = X.things, g = T.items.find(o => o.kind === 'fruit' && o !== f), at = new V(), h = { i: 1, on: true, tip: at, palm: new V(9, 9, 9), vel: new V(), dir: new V(0, 0, -1), points: [at], holding: null, trail: [] }, tick = () => T.update(1 / 30, [h], 'vr'); run(20, () => X.state === 'home'); at.copy(g.pos); h.pressed = true; tick(); h.pressed = false; out.pick = g.tug && g.state === 'held'; at.x += 0.03; for (let i = 0; i < 6; i++) tick(); const stuck = g.tug && g.pos.distanceTo(T.seat(g, new V())) > 0.015; h.released = true; tick(); h.released = false; out.pick = out.pick && stuck && g.state === 'rest' && !h.holding; for (let i = 0; i < 40; i++) tick();
              at.copy(g.pos); h.pressed = true; tick(); h.pressed = false; at.x += 0.2; for (let i = 0; i < 3; i++) tick(); out.pick = out.pick && !g.tug && g.state === 'held'; out.lips = run(10, () => { at.lerp(X.rig.mouth, 0.1); return X.state === 'food' && g.pos.distanceTo(X.rig.mouth) < 0.2 + X.rig.size * 0.35; }) >= 0; if (g.state === 'held') { h.released = true; tick(); } out.lips = out.lips && X.state === 'eat'; const m = X.data.meals.length; let s = 0; run(8, () => { s += 1 / 30; return X.state !== 'eat'; }); out.lips = out.lips && s < 3.5 && X.data.meals.length === m + 1 && X.data.light?.left === 1 && !X.mind.meal.on; run(25, () => X.state === 'home'); }
            const o = X.things.orb; run(12, () => X.state === 'home'); o.state = 'free'; o.t = 0; o.pos.set(0.1, 1.2, -0.4); o.vel.set(0.4, 1.8, -3); X.things.onThrow(o, 3); out.fetched = run(20, () => X.state === 'offer'); out.lit = X.data.light?.left; run(8); out.floats = o.state === 'hover' && o.pos.distanceTo(X.rig.grip) > o.r; o.state = 'free'; o.t = 0; o.pos.set(-2, 0.5, -5); X.things.recall(); out.back = run(6, () => o.state === 'rest'); run(12, () => X.state === 'home'); const had = X.things.count; X.things.shed(X.rig.head.clone(), 0xffb52e); run(20); const g = X.things.waiting; out.gift = !!g && g.pos.distanceTo(X.player.head) < X.rig.mouth.distanceTo(X.player.head); while (X.things.waiting) X.things.take(X.things.waiting); run(2); out.gift = out.gift && X.things.count > had && !X.things.owed;
            { const n = X.things.count, take = () => { while (X.things.waiting) X.things.take(X.things.waiting); run(2); }; X.data.digs = 0; X.mind.show('dig'); run(25, () => X.things.waiting?.moss); const m = X.things.waiting, ray = m && new X.THREE.Ray(X.player.head.clone(), m.pos.clone().sub(X.player.head).normalize()); if (m) { X.things.take(m); out.dug = X.things.waiting === m; for (let i = 0; i < 5; i++) X.things.rub(m, ray, 4); run(3); take(); out.dug = out.dug && X.things.count === n + 1 && X.data.digs === 1; X.data.digs = 9; } // moss first, then the crystal
              run(12, () => X.state === 'home'); X.data.roseOn = ''; const c = X.things.count, spot = X.rig.balls.find(b => b.zone === X.data.fav), h = { i: 0, on: true, vel: new V(0.3, 0, 0), palm: new V(), tip: new V(9, 9, 9), points: [new V()] }; for (let i = 0; i < 14 * 30 && !X.data.roseOn; i++) { h.points[0].copy(spot.p); h.palm.copy(spot.p); X.things.update(0, [], 'screen'); X.mind.update(1 / 30, i / 30, [h]); X.rig.update(1 / 30, i / 30); } run(6); take(); out.heart = !!X.data.roseOn && X.things.count === c + 1; run(2); { const k = X.mind.warmth; for (const z of ['neck', 'rump', 'tail']) { const b = X.rig.balls.findLast(b => b.zone === z); for (let i = 0; i < 20; i++) { h.points[0].copy(b.p); h.palm.copy(b.p); X.mind.update(1 / 30, i / 30, [h]); } } if (X.mind.warmth !== k) out.heart = false; } run(12, () => X.state === 'home'); }
            if (egg) { out.waits = X.data.stage === 1 && X.data.together === 0;
              { const D = X.data, H = X.hint, f = H.flash, { fetches, bud, light } = D, o = X.things.orb; H.flash = (a, b, c) => { if (/Together/.test(a)) out.dayCard = `${a}, ${b}`; return f(a, b, c); }; Object.assign(D, { together: 2, counted: '', dayPet: 1, dayFetch: 1, light: null }); o.state = 'free'; o.t = 0; o.pos.set(0.1, 1.2, -0.4); o.vel.set(0.4, 1.8, -3); X.things.onThrow(o, 3); run(20, () => out.dayCard); H.flash = f; run(12, () => X.state === 'home'); Object.assign(D, { fetches, bud, light, counted: '' }); } // the day that counts says so
              X.data.together = 6; run(20, () => X.state === 'grow'); out.grew = run(8, () => X.data.stage === 2); run(6); } { // every little habit plays to its end with smooth legs: no joint may jump in a single headset frame
              const legs = ['FL', 'FR', 'HL', 'HR'].flatMap(l => [1, 2].map(j => X.rig.bones[X.rig.I[l + j]].quaternion)), was = legs.map(l => l.clone()); out.jerk = 0; out.odd = '';
              for (const n of X.mind.manners) { run(12, () => X.state === 'home'); X.mind.show(n); legs.forEach((l, k) => was[k].copy(l)); for (let i = 0; i < 5 * 72; i++) { X.step(1 / 72); legs.forEach((l, k) => { const a = l.angleTo(was[k]) * 57.3; if (!(a <= out.jerk)) { out.jerk = a; out.odd = n; } was[k].copy(l); }); } }
              if (!egg) { run(12, () => X.state === 'home'); const keep = X.data.light, o = X.things.orb; X.data.light = { food: 'blue', left: 1 }; o.state = 'free'; o.t = 0; o.pos.set(0.1, 1.5, -0.6); o.vel.set(1.2, 4.2, -2.6); X.things.onThrow(o, 3); let air = 0, way = 0, most = 0; for (let i = 0; i < 9 * 72; i++) { X.step(1 / 72); let far = 0; legs.forEach((l, k) => { far = Math.max(far, l.angleTo(was[k]) * 57.3); was[k].copy(l); }); if (X.rig.swim && X.rig.air) { air += 1 / 72; way += far; if (air > 0.1) most = Math.max(most, far); } } out.swims = air > 1 && way / air > 90 && most < 60; out.swam = `${air.toFixed(1)} s, ${Math.round(way / air)} degrees a second, ${Math.round(most)} at most in a frame`; X.data.light = keep; run(20, () => X.state === 'home'); } // floating, its legs keep paddling
              for (let i = 0; i < 6; i++) { while (X.things.waiting) { X.things.waiting.moss = null; X.things.take(X.things.waiting); } run(2); } // with a crystal waiting, the high five comes later
              run(30, () => X.state === 'home' && X.mind.home().setY(0).distanceTo(X.rig.pos.clone().setY(0)) < 0.3); X.hands.list[0].src = {}; X.mind.show('paw'); run(40); X.hands.list[0].src = null; const five = X.mind.five; out.why = `${X.state}, ${X.mind.five ? 'paw up' : 'no paw'}, crystal ${!!X.things.waiting}, game ${!!X.mind.game}, at ${X.rig.pos.toArray().map(x => x.toFixed(1))}`; out.five = !!five && Math.hypot(five.p.x - X.player.head.x, five.p.z - X.player.head.z) < 1.5; out.beside = five ? Math.abs((five.p.x - X.rig.pos.x) * Math.cos(X.rig.yaw) - (five.p.z - X.rig.pos.z) * Math.sin(X.rig.yaw)) / X.rig.size : 0; if (five) five.tap = X.hands.list[0]; run(0.2); out.five = out.five && !X.mind.five; run(0.5); out.glad = !X.rig.want.paw && X.state === 'home' && (X.rig.air || Math.abs(X.rig.want.roll) + Math.abs(X.rig.want.headRoll) > 0.01); run(2.5); X.mind.show('gaze'); run(2); out.down = Math.max(...['FL3', 'FR3', 'HL3', 'HR3'].map(n => (X.rig.bones[X.rig.I[n]].getWorldPosition(new V()).y - X.rig.pos.y) / X.rig.size)); } // the high five waits, in reach, until it is tapped
            { const S = X.signs, D = X.data, o = X.player.head, to = (p) => new X.THREE.Ray(o.clone(), p.clone().sub(o).normalize()); run(12); const lit = S.now; out.signs = `${lit.stage === X.data.stage} ${X.ship.lamps.length}`; D.stage = 2; D.together = 8; D.counted = ''; D.dayPet = D.dayFetch = 0; S.snap(); run(0.2); const r0 = S.now.ring; D.dayPet = 1; run(4); out.signs += ` ${S.now.ring > r0} ${S.pointsAt(to(X.ship.door.at)) !== null} ${S.pointsAt(to(X.rig.head)) === null}`; D.stage = lit.stage; S.snap(); } // the ring, the lamps and the door
            if (egg) { run(8); out.told = ['hello', 'light', 'crystal'].every(n => X.hint.knows('word-' + n)); const said = [], f = X.hint.flash; X.hint.flash = (a, b, s) => { said.push(a); f(a, b, s); }; X.start('screen'); run(12, () => X.state === 'home'); run(4); X.hint.flash = f; out.told = out.told && !said.includes('This Is Xeno'); } // what the names mean, once
            { // first-day snags: a fruit held up calls it back from a wander, an ignored tip makes room for the next, and Feed after a tip keeps the plant here
              run(12, () => X.state === 'home'); X.mind.show('wander'); X.rig.pos.set(2.4, 0, -4.8); X.rig.snap(); run(0.2); f.state = 'held'; f.scale = 1; f.hand = { holding: f, tip: new V(-0.1, X.player.eye - 0.35, -0.05), dir: new V(0, 0, -1), i: 0, trail: [] }; out.came = X.state !== 'food' && run(10, () => X.state === 'food'); f.state = 'rest'; f.hand = null; run(12, () => X.state === 'home');
              const tip = (s) => { for (let i = 0; i < s * 30; i++) X.hint.update(1 / 30, X.player.head, { p: X.rig.head, r: 0.2 }, true, false); return X.hint.showing; }; X.hint.forget(true); tip(4); X.hint.flash('Hi'); tip(5); X.hint.want('pet'); out.tips = tip(1); X.hint.want('come'); out.tips += ' ' + tip(27); X.hint.forget();
              { const H = X.hint, F = X.data.light, shown = []; const say = (a, rank) => H.flash(a, '', { rank, end: (read) => { if (read) shown.push(a); } }); say('Small', 1); say('Wish', 3); say('Day', 2); tip(1.5); say('Late', 1); say('Grew', 5); tip(8); out.cards = shown.join(' '); // one message per moment, the most important one
                run(12, () => X.state === 'home'); X.data.light = { food: 'blue', left: 1 }; H.forget(true); H.done('feed'); run(4); say('Wish', 3); out.owed = H.owes('light') && !H.knows('word-light'); run(16); out.owed = out.owed && !H.owes('light') && H.knows('word-light'); X.data.light = F; H.forget(); } // an explanation that loses its card comes back
              const tap = () => { document.querySelector('#btnFeed').click(); return X.stations.on; }; X.stations.go(null); run(1); X.stations.go('feed'); out.taps = `${tap()} ${tap()} ${tap()} ${tap()}`; run(1); }
            if (!egg) { X.data.light = null; o.state = 'free'; o.t = 0; o.pos.set(0.1, 1.2, -0.4); o.vel.set(0.4, 1.8, -3); X.things.onThrow(o, 3); const n = X.data.bud; out.asks = run(20, () => X.state === 'offer') && run(6, () => X.things.plea) && X.data.bud === n && run(9, () => !X.things.plea); run(26); run(20, () => X.state === 'home'); const h = { tip: X.player.head.clone().add(new V(0.1, -0.2, -0.5)), dir: new V(0, 0, -1), holding: o }; o.state = 'held'; o.hand = h; out.peek = run(1.2, () => X.things.plea) && run(3, () => !X.things.plea); o.hand = null; o.state = 'home'; o.t = 0; run(4); }
            X.renderer.render(X.scene, X.camera); const i = X.renderer.info.render; return { ...out, tris: i.triangles, calls: i.calls, saved: localStorage.getItem('xeno:pet') };
          }, !q);
          r.hatched ? ok(q ? 'wakes up and comes over' : 'the egg hatches') : fail(`${name}: ${q ? 'never came over' : 'the egg did not hatch'}`); r.ate ? ok('eats') : fail(`${name}: did not eat`); r.pick ? ok('a fruit stretches on its stem and pops off') : fail(`${name}: picking a fruit went wrong`); r.lips ? ok('catches a fruit let go at its lips, and the second meal is quicker') : fail(`${name}: a fruit let go at its lips was lost, or the second meal was not quick`); Math.abs(r.lit - 2 / 3) < 0.01 ? ok('playing uses up light') : fail(`${name}: light is ${r.lit} after one fetch`); if (!q) r.waits ? ok('one meal and one fetch do not make a day') : fail(`${name}: a day counted too soon`); r.gift ? ok('a crystal waits in front of Xeno until it is taken') : fail(`${name}: the crystal was not there to take`); r.dug ? ok('digs up a crystal in moss, to brush off first') : fail(`${name}: digging gave no crystal`); r.heart ? ok('petting its favorite spot makes a heart crystal') : fail(`${name}: no heart crystal, or a hand on its neck, rump or tail counted`); r.back ? ok('the stand calls the orb back') : fail(`${name}: the orb did not come back to the stand`); r.floats ? ok('lets the orb float out in front of him') : fail(`${name}: the orb is not hovering clear of its mouth`); r.fetched ? ok('fetches the orb') : fail(`${name}: did not bring the orb back`);
          if (!q) r.told ? ok('says what light and crystals are, once') : fail(`${name}: the words were not told, or told twice`); r.came ? ok('a fruit held up calls it back from a wander') : fail(`${name}: ignored a fruit while wandering`); r.cards === 'Grew' && r.owed ? ok('one message per moment, and a bumped explanation comes back') : fail(`${name}: messages '${r.cards}', explanation ${r.owed}`); r.tips === 'pet come' ? ok('an ignored tip makes room for the next') : fail(`${name}: tips went '${r.tips}'`); r.taps === 'feed null feed null' ? ok('Feed after a tip keeps the plant here') : fail(`${name}: Feed taps gave ${r.taps}`); if (q) !r.peek && r.asks ? fail(`${name}: picking up a toy without light, it never glanced at the plant`) : r.asks ? ok('without light it glances at the plant before a fetch, and asks for it after one') : fail(`${name}: never asked for light`);
          const line = `ship: ${Math.round(r.tris / 1000)}k tris, ${r.calls} draws (budget ${XENO_BUDGET.tris / 1000}k, ${XENO_BUDGET.calls})`; if (r.tris > XENO_BUDGET.tris || r.calls > XENO_BUDGET.calls) fail(line); else ok(line);
          r.down < 0.3 ? ok('puts its paw down again') : fail(`${name}: a paw stays ${r.down.toFixed(2)} up in the air after the high five`); if (q) r.swims ? ok(`swims while it floats (${r.swam})`) : fail(`${name}: stiff or jumpy legs while floating (${r.swam})`); r.signs === 'true 3 true true true' ? ok('the ring and lamps follow Xeno, and the door can be touched') : fail(`${name}: signs ${r.signs}`); r.five ? ok('holds its paw up until it gets a high five') : fail(`${name}: the high five did not wait in reach, or the tap did not count (${r.why})`); r.glad ? ok('is happy about the high five and puts the paw down') : fail(`${name}: nothing happens after the high five`); r.beside > 0.3 ? ok('holds that paw out beside its collar') : fail(`${name}: the raised paw is only ${r.beside.toFixed(2)} from the middle, so it goes through a collar or scarf`); r.jerk < 60 ? ok(`moves smoothly (${Math.round(r.jerk)} degrees a frame at most)`) : fail(`${name}: a leg jumps ${r.jerk} degrees in one frame during '${r.odd}'`);
          { // the card at the top left: days to the next size, crystals, the Mission; small when nothing is new, and the Mission opens its Help card, also on the headset panel
            const s = await t.page.evaluate(async () => { const X = __xeno, S = X.status, { DAYS, TOP, growth } = await import('./care.js'), { missionLive } = await import('./help.js'), { GLYPHS } = await import('./icons.js'), D = { ...X.data, from: null, stage: 2, together: DAYS[1] + 1, counted: '', dayPet: 0, dayFetch: 0 }, g = growth(D), days = g.of === DAYS[2] - DAYS[1] && g.done === 1 && growth({ ...D, stage: TOP, together: DAYS[TOP - 1] }) === null && !!GLYPHS.cub && !!GLYPHS.prowler && !GLYPHS.titan;
              const o = { name: 'Cub', day: 'Day 5', grow: { ...g, next: 'prowler' }, crystals: 4, mission: missionLive({ awake: () => true, job: () => ({ how: 'Test', need: 2 }), s: { jobN: 1 } }) }, $ = (q) => document.querySelector(`#status ${q}`); S.set(o); S.update(99); const small = !S.open; S.set(o); const calm = !S.open; S.set({ ...o, lights: { n: 2, of: 3, color: '#fff' } }); const lit = document.querySelectorAll('#status .lights .on').length === 2 && !S.open; S.set({ ...o, crystals: 5 }); const news = S.open; $('.live').click(); const help = X.menu.page === 'help'; X.menu.close(); S.set({ ...o, mission: null }); const gone = !$('.live').textContent && $('.live').offsetHeight === 0, r = { days, small, calm, lit, news, help, gone }; X.step(1 / 30); return Object.keys(r).filter(k => !r[k]).join(' '); });
            s ? fail(`${name}: the card at the top left: ${s}`) : ok('the card shows growing, crystals and the Mission, and gets small when it is quiet'); }
          { // the menu opens, Help turns through every card with its picture, and the headset panel has the same pages
            await t.page.click('#btnMenu'); await t.page.click('[data-do=help]'); const h = await t.page.evaluate(async () => {
              const m = __xeno.menu, first = m.card, seen = [], bad = []; do { seen.push(m.card); { const $ = (s) => document.querySelector(`#menu .help ${s}`), l = $('.live'); if (/\d of \d/i.test($('p').textContent) || (m.card === 'jobs' && !(/^\d Of \d \w/.test(l.querySelector('.count')?.textContent) && l.querySelector('b').textContent) && !/All Missions Done/.test(l.textContent)) || (l.textContent && l.previousElementSibling !== $('p'))) bad.push(`${m.card}: what he is doing now is not in a block of its own`); } await document.querySelector('#menu img').decode().catch(() => bad.push(m.card)); document.querySelector('[data-do=next]').click(); } while (m.card !== first && seen.length < 30);
              document.querySelector('[data-do=back]').click(); const home = m.page; document.querySelector('[data-do=play]').click(); const P = __xeno.panel; P.show(true); const v = !!P.at('sound', new __xeno.THREE.Vector3()); P.open('help'); const w = !!P.at('next', new __xeno.THREE.Vector3()) && P.card === first; P.show(false); const { GLYPHS } = await import('./icons.js'); for (const b of document.querySelectorAll('[data-icon]')) if (!GLYPHS[b.dataset.icon]) bad.push(`no glyph ${b.dataset.icon}`); return { n: seen.length, bad, ok: home === 'home' && m.page === null && v && w }; });
            h.ok && h.n > 4 && !h.bad.length ? ok(`menu and ${h.n} Help cards`) : fail(`${name}: menu or Help ${JSON.stringify(h)}`); }
          if (q) r.saved ? fail(`${name}: test flag wrote saves`) : ok('test flags save nothing');
          else { r.dayCard === 'Day 3 Together, Xeno Grew A Little.' ? ok('says which day together it was') : fail(`${name}: the day card said '${r.dayCard}'`); r.grew ? ok('grows') : fail(`${name}: did not grow`); const s = JSON.parse(r.saved || 'null'); s?.born && s.stage === 2 && s.meals.length === 2 && s.fetches === 1 ? ok('saved') : fail(`${name}: saved ${r.saved}`);
            await t.page.reload(); await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); const b = await t.page.evaluate(() => window.__xeno.data.stage); b === 2 ? ok('still there after a reload') : fail(`${name}: stage ${b} after a reload`);
            // an Alpha 1 save (growth points) keeps its stage, crystals and backup, and counts its days on from there
            await t.page.evaluate(() => { __xeno.renderer.setAnimationLoop(null); localStorage.setItem('xeno:schema', '1'); localStorage.setItem('xeno:pet', JSON.stringify({ born: 1, points: 70, stage: 3, crystals: 7, belly: 2, bellyAt: 1, meals: ['pink'], fav: 'chin', favFound: true, fetches: 9, day: '2026-12-24', days: 2, dayPet: 6, dayFetch: 8, seen: 1 })); });
            await t.page.reload(); await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); const m = await t.page.evaluate(() => ({ d: __xeno.data, bak: localStorage.getItem('xeno:backup') || '' })); m.d.stage === 3 && m.d.together === 9 && m.d.crystals === 7 && m.d.favFound && /points\W+70/.test(m.bak) ? ok('Alpha 1 save carried over') : fail(`${name}: Alpha 1 save became ${JSON.stringify(m.d)}`);
            // a Cub from when growing took fewer days keeps its day and its size, and still grows a little every day until it changes
            await t.page.evaluate(() => { __xeno.renderer.setAnimationLoop(null); localStorage.setItem('xeno:schema', '2'); localStorage.setItem('xeno:pet', JSON.stringify({ born: 1, stage: 2, together: 4, counted: '', crystals: 7, meals: ['pink'], fav: 'head', day: 'before', seen: 1 })); });
            await t.page.reload(); await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); const c = await t.page.evaluate(async () => { const { sizeOf } = await import('./mind.js'), { enough } = await import('./care.js'), d = __xeno.data, at = [4, 5, 9, 13, 14].map(n => sizeOf({ ...d, together: n })); return { day: d.together, stage: d.stage, at, up: at.every((v, i) => !i || v > at[i - 1]), when: [13, 14].map(n => enough({ ...d, together: n })).join() }; });
            c.day === 4 && c.stage === 2 && Math.abs(c.at[0] - 0.48) < 0.001 && c.up && c.when === 'false,true' ? ok('an older Cub keeps its days and its size') : fail(`${name}: an older Cub became ${JSON.stringify(c)}`);
            // the jar: old crystals are pale blue, new ones keep their color and shape through a reload, he pays with the old ones first, then colors, then hearts, and the count stays exact. A wish left open in a save is gone while wishes are parked
            const j = await t.page.evaluate(() => { const X = __xeno, P = X.things.pile, out = { old: X.data.jar }; X.renderer.setAnimationLoop(null); for (const c of [0xff2a1f, 0xffb52e, 0x8f7bff]) X.things.setCount(X.things.count + 1, c); out.got = X.data.jar; out.coin = ''; for (let i = 0; i < 9; i++) { X.own.take(); const o = X.things.coin(null); if (i === 0 || i > 6) out.coin += o.color.toString(16) + ' '; X.things.remove(o); X.own.pay(); X.things.setCount(X.things.count); if (i === 0) out.first = X.data.jar; } out.paid = X.data.jar; const w = X.things.shed(X.rig.head.clone(), 0x3f8cff); X.own.s.wish = { id: 'spots', n: 1, done: '' }; X.own.keep(); X.things.onCrystal(w); return out; });
            await t.page.reload(); await t.page.waitForFunction(() => window.__xeno && window.__xeno.ready, null, { timeout: 60000 }); const l = await t.page.evaluate(() => ({ jar: __xeno.data.jar, left: __xeno.own.left(), count: __xeno.things.count, heart: __xeno.things.pile.next(0).heart, wish: __xeno.quests.wish(), line: __xeno.quests.line() + document.querySelector('#status').textContent }));
            j.old === 'ooooooo' && j.got === 'ooooooohyv' && j.first === 'oooooohyv' && j.coin === '7fe8ff ffb52e 8f7bff ' && j.paid === 'h' && l.jar === 'hb' && l.left === 2 && l.count === 11 && l.heart ? ok('the jar remembers its crystals') : fail(`${name}: the jar ${JSON.stringify([j, l])}`); !l.wish && !/Wish/.test(l.line) ? ok('no wishes while they are parked') : fail(`${name}: a wish is still there: ${l.line}`);
            // left open overnight: coming back to the page starts the new day, coming back the same day changes nothing
            const o = await t.page.evaluate(() => { const X = __xeno, run = (n) => { for (let i = 0; i < n * 30; i++) X.step(1 / 30); }, back = () => dispatchEvent(new Event('visibilitychange')); X.renderer.setAnimationLoop(null); X.start('screen'); run(8); const d = X.data, days = d.days; back(); const same = d.days === days && X.state !== 'sleep'; d.day = 'before'; d.dayPet = 3; d.seen = Date.now() - 4 * 864e5; back(); const woke = X.state === 'sleep' && X.mode === 'screen'; run(8); return { same, woke, day: d.day === X.mind.day(), one: d.days - days, pet: d.dayPet }; });
            o.same && o.woke && o.day && o.one === 1 && o.pet === 0 ? ok('left open overnight, a new day starts') : fail(`${name}: left open overnight ${JSON.stringify(o)}`); }
        } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
        check(name, t);
        await t.page.close();
      }
    }

    if (mine('saved progress')) console.log('saved progress');
    if (mine('saved progress')) {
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
      /Daily Challenge/.test(txt) ? ok('menu shows the Daily Challenge') : fail('menu has no Daily Challenge card');
      check('saved progress', t);
      await t.page.close();
    }
    if (mine('saved progress')) {
      // Blossom Pond streak: 5 minutes or more keeps it even when you end early, less doesn't, and it is saved
      const d = new Date(), pad = (n) => String(n).padStart(2, '0'), y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
      const yk = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
      const t = await open(browser, base, 'pond/', { seed: { 'pond:schema': '5', 'pond:stats': JSON.stringify({ minutes: 40, sessions: 4, streak: 4, best: 4, lastDay: yk }) } });
      await t.page.waitForFunction(() => window.__pond && window.__pond.state === 'menu', null, { timeout: 60000 });
      const r = await t.page.evaluate(() => { const st = () => JSON.parse(localStorage.getItem('pond:stats')), P = window.__pond.prog; P.finish(3, false); const a = st(); P.finish(2.5, false); return [a, st()]; });
      r[0].streak === 4 && r[1].streak === 5 && r[1].sessions === 4 ? ok('pond streak: 3 min no, 5.5 min in all yes, saved') : fail('pond streak wrong: ' + JSON.stringify(r));
      check('pond streak', t);
      await t.page.close();
    }
    if (mine('saved progress')) {
      // Daily Challenge (daily.js): finishing today after yesterday grows the streak, and it is saved
      const d = new Date(), pad = (n) => String(n).padStart(2, '0'), y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
      const yk = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
      const t = await open(browser, base, 'stomp/', { seed: { 'kaiju:daily': JSON.stringify({ day: yk, id: 'cars', have: 30, done: true, streak: 4, best: 4, last: yk }) } });
      await t.page.waitForFunction(() => window.__kaiju && window.__kaiju.daily, null, { timeout: 60000 });
      const r = await t.page.evaluate(() => { const D = window.__kaiju.daily, c = D.today(); for (let i = 0; i < c.need; i++) D.event(c.id, c.need); return JSON.parse(localStorage.getItem('kaiju:daily')); });
      r && r.done && r.streak === 5 && r.best === 5 ? ok('daily streak 4 -> 5, saved') : fail('daily streak not saved: ' + JSON.stringify(r));
      check('daily challenge', t);
      await t.page.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} problem(s)` : '\nall good');
  process.exit(fails.length ? 1 : 0);
})();
