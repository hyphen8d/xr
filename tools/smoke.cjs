// Smoke test + perf budget for the hub, Kaiju Stomp, Blossom Pond, Runaway Robot and Chess Quest. Runs headless (no headset, no GPU) in
// about a minute, locally or on every pull request (.github/workflows/check.yml).
//
//   node tools/smoke.cjs            (needs Playwright: npm i playwright && npx playwright install chromium)
//   node tools/smoke.cjs 3/7        only part 3 of the 7 in PARTS below. The pull request check runs all the parts side by side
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
const CHESS_BUDGET = { tris: 170000, calls: 85 }; // Chess Quest, per view. 2026-12-21: 95k/75 before the furnished hall. Shared out: hall 57k/13, pieces and Old Tock 100k/55, cards and hands the rest
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
// Who tests what when the check is split over several machines. Sized to finish together: software drawing makes each page
// take 10 to 60 s there. A page that isn't listed runs in the last part, so a new one is never skipped.
// Change the number of parts here and in .github/workflows/check.yml together (a mismatch fails).
const PARTS = [
  ['stomp/', 'stomp/?sb=1'],
  ['hub', 'stomp/?boss=1', 'stomp/?lvl=5', 'robot/?touch=1&short=1'],
  ['stomp/?touch=1', 'stomp/?news=1', 'robot/?bolts=500'],
  ['stomp/?paper=1', 'pond/', 'pond/?fast=1'],
  ['pond/?unlock=1&season=night&rain=1', 'pond/?phone=1', 'robot/', 'chess colors'],
  ['chess/'],
  ['chess/?engine=1', 'robot/?dev=1&short=1', 'saved progress', 'chess notebook', 'chess train', 'chess skills', 'chess secret'],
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
  lintVersions();
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    if (mine('hub')) { console.log('hub'); const t = await open(browser, base, ''); await settle(t.page, 1000); check('hub', t); if (!t.errs.length) ok('loads'); await t.page.close(); }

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

    if (mine('chess/')) {
      // Chess Quest: a lesson by tapping, dragging with a mouse, VR hands, a whole game by the rules, saves
      const name = 'chess/';
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 });
        // the way in on a screen: the camera drifts round the hall, stays in the room and under the budget, swoops into the seat, and a tap skips it. Short after the first time that day, never in VR
        const wy = await t.page.evaluate(() => {
          const C = window.__chess, F = C.fly, c = C.camera, I = C.renderer.info.render, at = () => c.position.toArray().map(x => +x.toFixed(2)).join(), out = { tour: document.body.classList.contains('tour'), tris: 0, calls: 0, far: 0, near: 9 };
          const room = () => { out.far = Math.max(out.far, Math.hypot(c.position.x, c.position.z)); out.near = Math.min(out.near, Math.hypot(c.position.x, c.position.y - 1.3, c.position.z + 0.84)); };
          for (let i = 0; i < 90; i++) { for (let j = 0; j < 9; j++) { F.update(0.1, 'menu'); room(); } if (i % 10 === 0) { C.renderer.render(C.scene, c); out.tris = Math.max(out.tris, I.triangles); out.calls = Math.max(out.calls, I.calls); } }
          C.begin('screen'); out.long = F.flying && F.long; for (let i = 0; i < 40; i++) { F.update(0.1, 'screen'); room(); } out.sat = !F.flying && at(); out.kept = +localStorage.getItem('chess:intro') > 20000;
          C.leave(); F.update(0.1, 'menu'); C.begin('screen'); out.short = F.flying && !F.long; F.update(0.1, 'screen'); dispatchEvent(new PointerEvent('pointerdown')); out.skip = !F.flying && at() === out.sat && !document.body.classList.contains('flying'); C.leave(); C.begin('vr'); out.vr = !F.flying; C.leave(); return out;
        });
        const wl = `the way in: ${Math.round(wy.tris / 1000)}k tris, ${wy.calls} draws at most`; wy.tour && wy.long && wy.sat === '0,1.62,0.74' && wy.kept && wy.short && wy.skip && wy.vr && wy.far < 5.5 && wy.near > 1.2 && wy.tris <= CHESS_BUDGET.tris && wy.calls <= CHESS_BUDGET.calls ? ok(wl) : fail(`${name}: the way in ${JSON.stringify(wy)}`);
        await t.page.click('#btnScreen'); await t.page.keyboard.press('Shift'); await settle(t.page, 500);
        const s = await t.page.evaluate(() => { const i = window.__chess.renderer.info.render; return { tris: i.triangles, calls: i.calls }; });
        const line = `full board: ${Math.round(s.tris / 1000)}k tris, ${s.calls} draws (budget ${CHESS_BUDGET.tris / 1000}k, ${CHESS_BUDGET.calls})`;
        if (s.tris > CHESS_BUDGET.tris || s.calls > CHESS_BUDGET.calls) fail(line); else ok(line);
        // the hall: time of day and volumes are kept, odd values are ignored, the sounds start and stop
        const hl = await t.page.evaluate(() => { const H = window.__chess.hall; H.setTime('night'); H.setTime('noon'); H.setVolume('music', 9); H.setVolume('clocks', 0); H.setVolume('drums', 2); return [localStorage.getItem('chess:hall'), H.sound.playing, H.sound.levels.clocks === 0 && H.sound.levels.music > 0].join(' '); });
        hl === '{"time":"night","clocks":0,"music":4} true true' ? ok('hall: time of day and volumes saved, sound playing') : fail(`${name}: hall ${hl}`);
        const ver = await t.page.evaluate(() => [document.querySelector('[data-version]').textContent, window.GAME_VERSIONS.chess, window.XR_VERSION]); ver[0] && ver[0] === ver[1] ? ok(`shows its own version, ${ver[0]} (the site is ${ver[2]})`) : fail(`${name}: version label ${ver}`);
        // What's New: a dot until it's opened, the newest version open and the rest folded, lines have their own ids, the last finished version is the one on the label, and what he has seen is kept
        const nw = await t.page.evaluate(() => { const C = window.__chess, N = C.news, b = document.getElementById('btnNews'), q = (s) => document.querySelectorAll('#news ' + s), out = { dot: b.classList.contains('fresh') }; C.leave(); b.click(); const ids = N.NEWS.flatMap(v => [...(v.new || []), ...(v.better || []), ...(v.fixed || [])].map(l => l[0]));
          out.open = N.on && q('details[open]').length === 1 && q('details')[0].open && q('.list li').length === ids.length; out.ids = new Set(ids).size === ids.length; out.label = N.NEWS.find(v => !v.building).version === window.GAME_VERSIONS.chess; out.pics = N.NEWS.filter(v => v.pic).map(v => v.pic).join(); out.seen = JSON.parse(localStorage.getItem('chess:news')).length === ids.length && !b.classList.contains('fresh');
          dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); out.shut = !N.on; localStorage.setItem('chess:news', JSON.stringify(ids.slice(1))); N.open(); out.marked = q('li.fresh').length === 1; q('button')[0].click(); out.back = !N.on && getComputedStyle(b).visibility === 'visible'; C.begin('screen'); C.fly.stop(); C.screen.frame(); return out; });
        for (const p of nw.pics.split(',').filter(Boolean)) if (!fs.existsSync(path.join(ROOT, 'chess', p))) nw.pics = null;
        nw.dot && nw.open && nw.ids && nw.label && nw.pics !== null && nw.seen && nw.shut && nw.marked && nw.back ? ok("What's New opens from the version, marks what he hasn't seen and remembers it") : fail(`${name}: What's New ${JSON.stringify(nw)}`);
        // the sky: a shooting star starts, and ends by itself
        const sk = await t.page.evaluate(() => { const H = window.__chess.hall, c = window.__chess.camera, out = []; for (const k of ['star']) { H.sky.now(k); H.update(0.05, c); out.push(H.sky.busy); for (let i = 0; i < 60; i++) H.update(0.05, c); out.push(H.sky.busy); } return out.join(); });
        sk === 'true,false' ? ok('hall: a shooting star comes and goes') : fail(`${name}: hall sky ${sk}`);
      // *stars* color a word or two on the card and in the bubble, and are never shown
      const key = await t.page.evaluate(() => { const C = window.__chess, was = C.ui.model, q = (s) => [...document.querySelectorAll(s)].map(e => e.textContent).join('|'); C.ui.show({ title: 'Test', body: ['You have *35* brass gears.', 'Not *two words*, one.'], buttons: [] }); C.ui.say('Try your *knight to e4*. Go on!');
        const out = [q('#main p'), q('#main .key'), document.getElementById('say').textContent.trim(), q('#say .key'), document.querySelectorAll('#say > span').length].join(' / '); C.ui.say(''); if (was) C.ui.show(was); return out; });
      key === 'You have 35 brass gears.|Not two words, one. / 35|two words / Try your knight to e4. Go on! / knight|to|e4 / 7' ? ok('words worth noticing are colored, stars hidden') : fail(`${name}: colored words ${key}`);
        const brass = await t.page.evaluate(() => { const C = window.__chess, was = C.ui.model, q = (s) => [...document.querySelectorAll('#main ' + s)].map(e => e.textContent).join('|'); C.ui.show({ kicker: 'COLORS', title: 'Your Turn', tone: 'win', match: ['Teal', '#12877f', '4'], counts: [{ n: 12, label: 'You' }, { n: 0, label: 'Him' }], bank: [{ n: 0, label: 'Bet' }], tips: [{ icon: 'bell', label: 'One left?', text: 'Ring it' }], buttons: [] });
          const out = [q('.plate.win h2'), q('.match'), q('.counts'), q('.bank'), q('.tip')].join(' / '), top = () => { const c = C.ui.card.material.map.image, d = c.getContext('2d').getImageData(600, 0, 1, c.height).data; for (let y = 0; y < c.height; y++) if (d[y * 4 + 3]) return y; return -1; }; C.ui.setVR(true); const tall = top(); C.ui.show({ title: 'Short', buttons: [] }); const short = top(); C.ui.setVR(false); if (was) C.ui.show(was); return `${out} / ${tall > 0 && short > tall + 300}`; });
        brass === 'Your Turn / Tealor4 / 12You0Him / 0Bet / One left?Ring it / true' ? ok('brass panels: plate, number wheels, gears and tips, on a screen and on the headset sign') : fail(`${name}: brass panels ${brass}`);
        // Old Tock's voice: words one at a time, a tap shows the rest, the whole line is on the page from the start, and the switch is kept
        const vo = await t.page.evaluate(() => { const C = window.__chess, V = C.voice, seen = () => [...document.querySelectorAll('#say span')].filter(e => e.style.opacity === '1').length, out = [], real = V.update; V.update = () => {}; // this test owns his clock
          C.ui.say('Good evening. I am a smoke test.'); out.push(seen(), document.getElementById('say').innerText.trim()); real(0); out.push(seen()); V.skip(); out.push(seen()); real(900); out.push(seen() > 1 && seen() < 7); dispatchEvent(new Event('pointerdown')); out.push(seen(), V.talking);
          C.ui.say('Short one.'); real(0); real(5000); out.push(seen(), V.talking); V.on = false; out.push(localStorage.getItem('chess:voice')); V.on = true; V.update = real; return out.join('|'); });
        vo === '0|Good evening. I am a smoke test.|1|1|true|7|false|2|false|false' ? ok('Old Tock talks a word at a time, a tap shows the rest, the switch is saved') : fail(`${name}: voice ${vo}`);
        const lc = await t.page.evaluate(() => window.__chess.lessonCheck());
        lc.bad.length ? fail('lessons: ' + lc.bad.join('; ')) : ok('every lesson step can be solved');
        const quick = () => t.page.evaluate(() => { window.__chess.renderer.render = () => {}; }); // the picture was measured above; without it the game's clock runs at full speed here
        await quick();
        // first rook step: tap to a6, then drag to f6
        const spot = (sq) => t.page.evaluate((sq) => { const C = window.__chess, v = C.camera.position.clone().set(('abcdefgh'.indexOf(sq[0]) - 3.5) * 0.06, 0.82, (4.5 - sq[1]) * 0.06).project(C.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, sq);
        await t.page.click('#card button >> text=Lessons'); await t.page.click('#card button >> text=Rook'); await settle(t.page, 200);
        await t.page.mouse.click(...await spot('a1')); await t.page.mouse.click(...await spot('a6')); await settle(t.page, 700);
        await t.page.mouse.move(...await spot('a6')); await t.page.mouse.down(); await t.page.mouse.move(...await spot('d6'), { steps: 4 }); await t.page.mouse.move(...await spot('f6'), { steps: 4 }); await t.page.mouse.up();
        await t.page.waitForFunction(() => /Got It/.test(document.getElementById('card').innerText), null, { timeout: 8000 });
        const sv = await t.page.evaluate(() => localStorage.getItem('chess:learn'));
        sv === '{"rook":[2,null,null]}' ? ok('tap and drag finish a step, saved') : fail(`${name}: chess:learn is ${sv}`);
        await t.page.reload(); await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 });
        (await t.page.evaluate(() => window.__chess.hall.time === 'night' && window.__chess.play.learn.rook?.[0])) === 2 ? ok('progress kept after reload') : fail(`${name}: progress lost on reload`);
        // a full game: your move, Old Tock's answer, Take Back, kept over a reload, and a win that counts once
        await quick(); await t.page.click('#btnScreen'); for (const b of ['Settings', 'Off', 'Menu']) await t.page.click(`#card button >> text=${b}`);
        // Settings and its Sounds page: two short lists, every sound there, a change is kept, and the way back works
        const press = (b) => t.page.click(`#card button >> text="${b}"`), rowsNow = () => t.page.evaluate(() => window.__chess.ui.model.rows.map(r => r.label).join());
        await press('Settings'); const r1 = await rowsNow(); await press('Sounds'); const r2 = await rowsNow(); await t.page.click('#card button[aria-label="Clocks up"]'); const vol = await t.page.evaluate(() => JSON.parse(localStorage.getItem('chess:hall')).clocks === window.__chess.hall.volume('clocks')); await press('Settings'); const r3 = await rowsNow(); await press('Menu');
        r1 === 'Coach,Chess Set,Time Of Day' && r3 === r1 && /^Robot Voice,Clocks,Music(,Rain)?$/.test(r2) && vol ? ok('settings: sounds have their own page') : fail(`${name}: settings ${r1} | ${r2} | ${r3} | ${vol}`);
        await t.page.click('#card button >> text=Six Levels');
        const locked = await t.page.evaluate(() => [...document.querySelectorAll('#card button')].filter(b => /^Level [26]/.test(b.innerText.trim())).map(b => b.disabled).join()); await t.page.click('#card button >> text=Level 1');
        const tap2 = (a, b) => t.page.evaluate(([a, b]) => { window.__chess.control.tap(a); window.__chess.control.tap(b); }, [a, b]), yours = (n) => t.page.waitForFunction((n) => { const m = window.__chess.play.match, g = m.game; return g?.history().length === n && window.__chess.control.game; }, n, { timeout: 20000 });
        await yours(0);
        // on a screen: the Big Board fills most of the space beside the panel, his face is in the panel, and Table View is one tap away and remembered
        const wide = async () => (await spot('h1'))[0] - (await spot('a1'))[0], bigW = await wide(), face = await t.page.evaluate(() => document.getElementById('face').offsetHeight > 60 && !!window.__chess.screen.gaze()); await t.page.keyboard.press('v'); const tableW = await wide(), kept_ = await t.page.evaluate(() => localStorage.getItem('chess:view') + window.__chess.screen.big); await t.page.click('#card button >> text=Big Board');
        bigW > tableW * 1.5 && face && kept_ === '"table"false' && await wide() === bigW ? ok('Big Board and Table View swap, and the choice is saved') : fail(`${name}: Big Board ${[bigW, tableW, face, kept_]}`);
        // Look Around: the head turns, a drag never reaches the board, and the way back gives the same board view
        const viewNow = () => t.page.evaluate(() => [...window.__chess.camera.position.toArray(), window.__chess.camera.fov].map(v => v.toFixed(3)).join()), view0 = await viewNow(); await t.page.click('#btnAround'); await t.page.waitForFunction(() => window.__chess.camera.fov > 60, null, { timeout: 20000 });
        const yaw0 = await t.page.evaluate(() => window.__chess.around.want.yaw); await t.page.mouse.move(300, 300); await t.page.mouse.down(); await t.page.mouse.move(500, 320, { steps: 3 }); await t.page.mouse.up(); await t.page.keyboard.press('h');
        const seen = await t.page.evaluate(y => [window.__chess.around.want.yaw > y + 0.05, window.__chess.play.match.game.history().length, document.getElementById('card').offsetHeight].join(), yaw0); await t.page.click('#around button');
        seen === 'true,0,0' && await viewNow() === view0 && await t.page.evaluate(() => !window.__chess.around.on) ? ok('Look Around: turns the view, leaves the game alone, and comes back to the board') : fail(`${name}: Look Around ${seen} ${view0} ${await viewNow()}`);
        await tap2('e2', 'e4'); await yours(2); await tap2('d2', 'd4'); await yours(4);
        await t.page.click('#card button >> text=Take Back'); await yours(2);
        const kept = await t.page.evaluate(() => JSON.parse(localStorage.getItem('chess:game')).moves.length);
        await t.page.evaluate(() => localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] })));
        await t.page.reload(); await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await quick(); await t.page.click('#btnScreen'); await t.page.click('#card button >> text=Continue');
        await yours(6); await tap2('h5', 'f7');
        // the celebration (celebrate.js): everything is saved before it starts, the first win gets a trophy, and the card comes when it's over
        await t.page.waitForFunction(() => window.__chess.play.party.busy, null, { timeout: 20000 }); const cb = await t.page.evaluate(() => [JSON.parse(localStorage.getItem('chess:wins')).tock.won, JSON.parse(localStorage.getItem('chess:trophies')).tock.move, window.__chess.play.trophies.made.tock.visible, /Checkmate/.test(document.getElementById('card').innerText)].join());
        await t.page.waitForFunction(() => /You Won/.test(document.getElementById('card').innerText), null, { timeout: 20000 });
        const cb2 = await t.page.evaluate(() => { const C = window.__chess, m = C.play.trophies.made.tock; return [C.play.party.busy, m.visible, m.position.x < -5, C.screen.big].join(); }); cb === '1,Queen takes f7,false,true' && cb2 === 'false,true,true,true' ? ok('a first win: saved, then celebrated, and its trophy lands over the fireplace') : fail(`${name}: celebration ${cb} | ${cb2}`);
        const end = await t.page.evaluate(() => [localStorage.getItem('chess:game'), localStorage.getItem('chess:wins'), localStorage.getItem('chess:learn')].join(' '));
        // the ladder and the review: the win opens the next level, still Old Tock, and he walks back through the game
        const lad = await t.page.evaluate(async () => {
          const C = window.__chess, M = C.play.match, card = () => document.getElementById('card').innerText, out = { next: /Level 2 is open/.test(card()), open: M.unlocked().join() };
          [...document.querySelectorAll('#card button')].find(b => /Review Game/.test(b.innerText)).click(); for (let i = 0; i < 400 && !/How It Went/.test(card()); i++) await new Promise(r => setTimeout(r, 50));
          out.sum = /You beat Old Tock on Level 1 in 4 moves/.test(card()); M.review.at?.show(0); out.mate = /Move 4: Checkmate!/.test(card()); out.kept = JSON.parse(localStorage.getItem('chess:review')).moves.length;
          M.open(true, '2'); out.two = M.id + M.robot.name + C.tock.worn + /OLD TOCK: LEVEL 2/.test(card()); C.play.menu(); out.back = C.tock.worn + localStorage.getItem('chess:game'); return out;
        });
        locked === 'true,true' && lad.next && lad.open === 'tock,pip' && lad.sum && lad.mate && lad.kept === 7 && lad.two === 'pipOld Tocktocktrue' && lad.back === 'tocknull' ? ok('levels: the next one opens after a win; review walks back through the game') : fail(`${name}: ladder ${locked} ${JSON.stringify(lad)}`);
        // with every level beaten (all six trophies up) a game still opens
        const all6 = await t.page.evaluate(() => {
          const C = window.__chess, M = C.play.match, was = localStorage.getItem('chess:wins'); localStorage.setItem('chess:wins', JSON.stringify(Object.fromEntries(['tock', 'pip', 'dot', 'rivet', 'vane', 'zenith'].map(k => [k, { ...JSON.parse(was)[k], won: 1 }]))));
          try { M.open(true, '6'); return M.id + /OLD TOCK: LEVEL 6/.test(document.getElementById('card').innerText); } catch (e) { return e.message; } finally { localStorage.setItem('chess:wins', was); C.play.menu(); }
        });
        all6 === 'zenithtrue' ? ok('levels: a game still opens once all six are beaten') : fail(`${name}: all six beaten: ${all6}`);
        // fix your mistakes: the position before a mistake comes back, the same slip is turned down, the better move counts, then practice of the same kind that leaves your challenge set alone
        const fx = await t.page.evaluate(async () => {
          const C = window.__chess, R = C.play.match.review, card = () => document.getElementById('card').innerText, out = {}, until = async (f) => { for (let i = 0; i < 400 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
          const tap = (m) => { C.control.tap(m.slice(0, 2)); C.control.tap(m.slice(2, 4)); }, press = (s) => [...document.querySelectorAll('#card button')].find(b => b.innerText.includes(s)).click(), was = localStorage.getItem('chess:quest'), mine = { rank: 'pawn', ids: ['AATfX', '0olA8'], marks: [1] }; localStorage.setItem('chess:quest', JSON.stringify({ set: mine }));
          R.open({ robot: 'pip', side: 'b', result: 'lost', moves: 'e2e4 e7e5 g1f3 d8f6 b1c3 f6g6 f3e5 g6g2 f1g2 f8c5 d2d4 c5d4 d1d4 b8c6 e5c6 d7c6'.split(' ') }); await until(() => /How It Went/.test(card()));
          const k = R.at.moments.list.findIndex(x => x.m.lan === 'g6g2'); R.at.show(k); press('Fix It'); tap('g6g2'); out.same = await until(() => /Not Yet/.test(card())); press('Try Again'); tap(R.at.retry.at.best); out.fixed = await until(() => /Fixed!/.test(card())); out.kind = R.at.drill;
          R.at.done(); out.tally = /You fixed 1 of/.test(card()); press('Practice'); for (let i = 0; i < 3; i++) { await until(() => C.control.game); const Q = C.play.quest.question; out.kinds = (out.kinds || '') + (Q.kind === out.kind ? 1 : 0); for (;;) { const a = C.play.quest.question.ans; tap(a); await until(() => C.control.game || /Got It|Solved/.test(card())); if (/Got It|Solved/.test(card())) break; } press(i < 2 ? 'Next' : 'See How'); }
          out.end = /3 of 3 on your own/.test(card()); out.kept = JSON.stringify(JSON.parse(localStorage.getItem('chess:quest')).set) === JSON.stringify(mine); was ? localStorage.setItem('chess:quest', was) : localStorage.removeItem('chess:quest'); C.play.menu(); return out;
        });
        fx.same && fx.fixed && fx.tally && fx.kinds === '111' && fx.end && fx.kept ? ok(`review: a mistake is fixed by hand, then three "${fx.kind}" puzzles; the challenge set is left alone`) : fail(`${name}: fix your mistakes ${JSON.stringify(fx)}`);
        // how he picks: he takes a free queen he can see, and on a level where he overlooks things, not always
        const br = await t.page.evaluate(async () => {
          const base = performance.getEntriesByType('resource').find(r => /chess\/match\.js/.test(r.name)).name, at = (f) => base.replace('match.js', f), { pickMove } = await import(at('brain.js')), { LEVELS, LADDER } = await import(at('levels.js'));
          const fen = 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', r = await window.__chess.engine.think(fen, { depth: 6, lines: 40 }); let s = 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, n = (id) => { let k = 0; for (let i = 0; i < 60; i++) if (pickMove(LEVELS[id], fen, r.lines, { ply: 20, last: 'd8g5', rnd }).move === 'f3g5') k++; return k; };
          return { top: n(LADDER.at(-1)), low: n(LADDER[0]), lines: r.lines.length };
        });
        br.top === 60 && br.low > 5 && br.low < 60 ? ok(`levels: the top one always takes a free queen, Level 1 ${br.low} times in 60`) : fail(`${name}: level brains ${JSON.stringify(br)}`);
        // the coach: stops a hung queen, says why, and takes it back
        await t.page.evaluate(() => { localStorage.setItem('chess:coach', 'true'); localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves: ['e2e4', 'e7e5', 'a2a3', 'd7d5'] })); window.__chess.play.match.open(); });
        await yours(4); await tap2('d1', 'g4'); await t.page.waitForFunction(() => /Look Again/.test(document.getElementById('card').innerText), null, { timeout: 20000 });
        const said = await t.page.evaluate(() => document.getElementById('card').innerText); await t.page.click('#card button >> text=Take Back'); await yours(4);
        /bishop can take your queen on g4/.test(said) ? ok('coach warns before a big mistake and says why') : fail(`${name}: coach said ${said}`);
        await t.page.click('#card button >> text=Menu');
        kept === 2 && end === 'null {"tock":{"won":1,"lost":0,"drawn":0}} {"rook":[2,null,null]}' ? ok('full game: Old Tock answers, take back, kept after reload, win counted') : fail(`${name}: full game kept ${kept}, then ${end}`);
        // playing Black: chosen on the ladder card, the board turned round, Old Tock opens, the colour kept over a reload, a win and a review from Black's side
        const mirror = (sq) => spot('hgfedcba'['abcdefgh'.indexOf(sq[0])] + (9 - sq[1])), text = () => t.page.evaluate(() => document.getElementById('card').innerText), said2 = (re) => t.page.waitForFunction((re) => new RegExp(re).test(document.getElementById('card').innerText), re, { timeout: 20000 });
        const wonBefore = await t.page.evaluate(() => { localStorage.setItem('chess:game', 'null'); window.__chess.play.match.pick(); return window.__chess.play.match.wins('tock').won; });
        await t.page.click('#card .opts button >> text=Black'); await t.page.click('#card button >> text=Level 1'); await yours(1); const first = await text();
        await t.page.mouse.click(...await mirror('g8')); await t.page.mouse.click(...await mirror('f6')); await yours(3); await t.page.click('#card button >> text=Take Back'); await yours(1);
        const bk = await t.page.evaluate(() => { const C = window.__chess, T = C.board.things; return [T.e8.position.z > 0, T.a8.position.x > 0, C.play.match.side, JSON.parse(localStorage.getItem('chess:game')).side].join(); });
        await t.page.evaluate(() => { localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves: ['e2e4', 'e7e5', 'd2d3', 'd7d6', 'a2a3'], side: 'b' })); window.__chess.play.match.open(); });
        await yours(5); await tap2('d8', 'g5'); await said2('Look Again'); const warn = await text(); await t.page.click('#card button >> text=Take Back'); await yours(5);
        await t.page.evaluate(() => localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves: ['f2f3', 'e7e5', 'g2g4'], side: 'b' })));
        await t.page.reload(); await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await quick(); await t.page.click('#btnScreen'); await t.page.click('#card button >> text=Continue'); await yours(3); await tap2('d8', 'h4'); await said2('You Won');
        const wonAfter = await t.page.evaluate(() => window.__chess.play.match.wins('tock').won); await t.page.click('#card button >> text=Review Game'); await said2('How It Went'); const rv = await t.page.evaluate(() => { const C = window.__chess, M = C.play.match, card = () => document.getElementById('card').innerText, out = [/You beat Old Tock on Level 1 in 2 moves/.test(card())]; M.review.at.show(M.review.at.moments.list.length - 1); out.push(/Move 2: Checkmate!/.test(card()), C.board.things.e8.position.z > 0); C.play.menu(); out.push(C.board.things.e1.position.z > 0); localStorage.setItem('chess:side', '"w"'); return out.join(); });
        !/Take Back/.test(first) && bk === 'true,true,b,b' && /White's bishop can take your queen on g5/.test(warn) && wonAfter === wonBefore + 1 && rv === 'true,true,true,true' ? ok('playing Black: board turned, Old Tock opens, coach, win, review and saves') : fail(`${name}: playing Black ${JSON.stringify({ first, bk, warn, wonBefore, wonAfter, rv })}`);
        // a later win in the headset: shorter, a pinch skips it, his fist waits for yours, and leaving puts everything back. A loss gets a kind word that is true
        const pt = await t.page.evaluate(async () => {
          const C = window.__chess, M = C.play.match, P = C.play.party, K = C.control, h = K.hands[1], out = {}, until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); }, kept = localStorage.getItem('chess:wins'), note = localStorage.getItem('chess:trophies'), review = localStorage.getItem('chess:review');
          C.begin('vr'); M.almost('tock', true); K.tap('h5'); K.tap('f7'); await until(() => P.busy); await new Promise(r => setTimeout(r, 900)); P.skip(1); out.skipped = await until(() => !P.busy && /You Won/.test(C.ui.model.title)); out.fist = await until(() => P.offering && C.tock.ready);
          h.src = { handedness: 'right' }; const real = K.knuckles; K.knuckles = (x, v) => (x === h ? [v.copy(C.tock.knuckles)] : []); out.bumped = await until(() => !P.offering); K.knuckles = real; h.src = null; const king = C.board.things.e8; out.fell = Math.abs(king.quaternion.x) + Math.abs(king.quaternion.z) > 0.3; C.play.menu(); out.rest = !P.on && !C.tock.fist && !C.play.sparks.busy;
          const { Chess } = await import(performance.getEntriesByType('resource').find(r => /chess\/lib\/chess\.js/.test(r.name)).name), said = (moves, me) => { const g = new Chess(); for (const m of moves) g.move(m); return P.praise(g, me); }; out.kind = [said(['f3', 'e5', 'g4', 'Qh4#'], 'w'), said(['e4', 'e5', 'Nf3', 'Qg5', 'Nxg5', 'd6'], 'w'), said(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxg2', 'Bxg2'], 'w')].join('|');
          localStorage.setItem('chess:wins', kept); localStorage.setItem('chess:trophies', note); localStorage.setItem('chess:review', review); C.begin('screen'); return out; });
        pt.skipped && pt.fist && pt.bumped && pt.fell && pt.rest && pt.kind === 'You played right to the end.|You took my queen!|You took my queen!' ? ok('a later win: a pinch skips it, the fist bump works, all put back; a loss gets a true kind word') : fail(`${name}: celebrating ${JSON.stringify(pt)}`);
        // the chess clock: a fingertip pushes Take Back, once per push; captured pieces stand beside the board and go back with an undo
        const clk = await t.page.evaluate(() => {
          const C = window.__chess, K = C.control, T = C.play.tray, h = K.hands[1], clock = K.panels[1], key = clock.keys[1], G = () => C.play.game.history().length; C.begin('vr'); C.play.free(); for (const m of ['e2e4', 'd7d5', 'e4d5', 'd8d5']) { K.tap(m.slice(0, 2)); K.tap(m.slice(2)); }
          const out = { lined: T.sides.w.map(p => p.type).join('') + '/' + T.sides.b.map(p => p.type).join('') }; clock.update(1); C.scene.updateMatrixWorld(true); h.src = { hand: {}, handedness: 'right' }; const real = h.fingers.update; h.fingers.update = () => true; h.aimAt.visible = false;
          const push = (y) => { h.fingers.point.set(key.m.position.x, 0.116 + y, 0); clock.root.localToWorld(h.fingers.point); K.update(); }; push(0.04); push(0.015); push(-0.002); push(-0.004); out.once = G(); push(0.03); push(-0.004); out.twice = G(); push(0.2); out.after = T.sides.w.length + T.sides.b.length;
          h.fingers.update = real; h.src = null; C.begin('screen'); return out;
        });
        clk.lined === 'p/p' && clk.once === 3 && clk.twice === 2 && clk.after === 0 ? ok('chess clock: a finger push takes back once; captured pieces line up and go back') : fail(`${name}: chess clock ${JSON.stringify(clk)}`);
        // the Hologram set: a flicker when a piece is picked up, sparks only while a taken piece breaks up
        const hs = await t.page.evaluate(async () => { const at = (n) => import(performance.getEntriesByType('resource').find(r => r.name.includes(`chess/${n}.js`)).name), { SETS } = await at('pieces'), { LIVE } = await at('holo'), B = window.__chess.board, run = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60, i / 60); }, out = []; const had = Object.fromEntries(Object.entries(B.things).map(([s, o]) => [s, o.userData.color === 'w' ? o.userData.type.toUpperCase() : o.userData.type]));
          SETS.use('holo'); B.set({ d4: 'N', e5: 'p' }); run(1); out.push(B.sparks.mesh.visible); B.mark('d4', 'from'); run(3); out.push(LIVE.flicker > 0); run(60); out.push(LIVE.flicker > 0); B.unmark(); B.take('e5'); run(3); out.push(B.sparks.mesh.visible); run(90); out.push(B.sparks.mesh.visible); SETS.use('wood'); B.set(had); return out.join(); });
        hs === 'false,true,false,true,false' ? ok('holograms flicker when picked up and break into sparks when taken') : fail(`${name}: holograms ${hs}`);
        // the captured pieces' trays: whole on the round table (0.52 across the middle, less its rim), and there on the Big Board too
        const ty = await t.page.evaluate(() => { const C = window.__chess, T = C.play.tray; C.play.free(); C.screen.frame(); let far = 0; T.base.traverse(o => { const P = o.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) far = Math.max(far, Math.hypot(P.getX(i), P.getZ(i))); }); const seen = C.screen.big && T.base.visible; C.play.menu(); return { far, seen }; });
        ty.far > 0.4 && ty.far < 0.5 && ty.seen ? ok('captured trays stand on the table, on the Big Board too') : fail(`${name}: trays ${JSON.stringify(ty)}`);
        // chess sets: switch live and keep the choice; Old Tock's hand holds the piece he moves
        const cs = await t.page.evaluate(async () => { const { SETS } = await import(performance.getEntriesByType('resource').find(r => /chess\/pieces\.js/.test(r.name)).name), C = window.__chess, out = []; for (const [id] of SETS.LIST) { SETS.use(id); C.board.update(0.01, 0); out.push(id + C.board.flock.kinds.wn.count + (C.board.flock.kinds.wn.geometry.index.count > 0) + JSON.parse(localStorage.getItem('chess:set'))); } SETS.use('wood');
          const o = C.board.things.e7; C.board.move('e7', 'e5', { wait: 0.5, secs: 0.6 }); C.tock.carry(o, 0.5, 0.6); for (let i = 0; i < 48; i++) { C.board.update(1 / 60, 0); C.tock.update(1 / 60, null); } const a = C.tock.arms.find(a => a.job); return [out.join(), a ? Math.hypot(a.p.x - o.position.x, a.p.z - 0.84 - o.position.z) < 0.001 : 'no hand'].join(' '); });
        cs === 'wood2truewood,marble2truemarble,robot2truerobot,holo2trueholo true' ? ok('chess sets switch and are saved; Old Tock carries his piece') : fail(`${name}: sets ${cs}`);
        // his wrist never folds back on itself: up to his chin, straight on to a piece, and home again
        const wrist = await t.page.evaluate(() => { const C = window.__chess, K = C.tock, a = K.arms[1], V = C.camera.position.constructor; let worst = 0; K.react('think'); for (let i = 0; i < 460; i++) { if (i === 340) K.react('think'); if (i === 370) K.carry(C.board.things.e8, 0.5, 0.6); K.update(1 / 60, null); K.root.updateMatrixWorld(true); const elbow = new V().setFromMatrixPosition(K.mesh.skeleton.bones[a.hand.userData.n - 3].matrixWorld), arm = new V(0, 0.02, -0.045).applyMatrix4(a.hand.matrixWorld).sub(elbow); worst = Math.max(worst, new V(0, 0, 1).applyQuaternion(a.hand.quaternion).angleTo(arm) * 57.3); } return Math.round(worst); });
        wrist < 70 ? ok(`his wrist bends ${wrist} degrees at most`) : fail(`${name}: a wrist bends ${wrist} degrees`);
        // he reacts (reactions.js): watches the piece you pick up, leans in at a check, drums while he thinks, grumbles for his queen, and the game goes on
        const re = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.tock, X = C.play.reactions, M = C.play.match, wait = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await wait(50); return !!f(); }, hands = [], was = K.onHand; K.onHand = (w) => { hands.push(w); was(w); };
          const kept = localStorage.getItem('chess:game'), start = (moves) => { localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves })); M.open(); }, out = {};
          start(['e2e4', 'f7f6', 'd2d4', 'g7g5']); out.calm = K.tense; C.control.tap('b1'); await until(() => K.feeling === 'curious'); out.look = K.feeling; C.control.tap('b1');
          start(['e2e4', 'e7e5', 'f2f4', 'd8h4']); out.tense = K.tense; start(['e2e4', 'e7e5', 'g1f3', 'd8h4']); C.control.tap('f3'); C.control.tap('h4');
          out.grump = await until(() => K.feeling === 'grump') && /queen/.test(document.getElementById('say').textContent); out.on = await until(() => M.game?.history().length === 6); out.hands = hands.includes('slap') && hands.includes('tap');
          C.play.menu(); out.rest = K.tense + '' + K.pondering; K.onHand = was; kept == null ? localStorage.removeItem('chess:game') : localStorage.setItem('chess:game', kept); return out; });
        re.calm === 0 && re.look === 'curious' && re.tense === 1 && re.grump && re.on && re.hands && re.rest === '0false' ? ok('Old Tock watches your hand, leans in at a check, drums while he thinks and grumbles for his queen') : fail(`${name}: reactions ${JSON.stringify(re)}`);
        // challenges: every position checked, a slip shown and retried, hints, a whole set to earn the rank, all saved
        const qc = await t.page.evaluate(() => window.__chess.play.questCheck()); qc.bad.length ? fail('challenges: ' + qc.bad.slice(0, 5).join('; ')) : ok(`${qc.n} challenge positions are sound`);
        await t.page.click('#card button >> text=Challenges'); await t.page.click('#card button >> text=Pawn');
        const card = (re) => t.page.waitForFunction((re) => new RegExp(re).test(document.getElementById('card').innerText), re, { timeout: 20000 }), ready = () => t.page.waitForFunction(() => window.__chess.control.game, null, { timeout: 20000 });
        const solve = (right) => t.page.evaluate((right) => { const C = window.__chess, Q = C.play.quest, a = Q.question.ans, m = right ? { from: a.slice(0, 2), to: a.slice(2, 4) } : Q.game.moves({ verbose: true }).find(m => m.lan !== a && !m.promotion); C.control.tap(m.from); C.control.tap(m.to); }, right);
        for (let i = 0; i < 8; i++) {
          await ready(); if (i === 0) { await solve(false); await card('Try Again'); await t.page.click('#card button >> text=Try Again'); await ready(); } if (i === 1) for (const b of ['Hint', 'Which Piece', 'Show Me']) await t.page.click(`#card button >> text=${b}`);
          await solve(true); await card(i < 7 ? 'Next' : 'See How'); await t.page.click('#card button.gold');
        }
        await card('Rank Earned'); const qs = await t.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('chess:quest')); return [s.best.pawn, s.seen.length, s.set, s.skill].join(); });
        /^6,8,,\d+$/.test(qs) ? ok('a set of eight: slip and retry, hints, 6 on your own earns the rank, saved') : fail(`${name}: challenges saved ${qs}`);
        // the Daily Puzzle: a slip and a hint still count, the set in progress is left alone, the streak grows, breaks after a missed day, and the hub shows it
        const dl = await t.page.evaluate(() => { const C = window.__chess, Q = C.play.quest, d = Q.today(); localStorage.setItem('chess:daily', JSON.stringify({ days: { [d - 1]: 2, [d - 2]: 1, [d - 5]: 2 } })); Q.begin('pawn'); const out = { bad: C.play.dailyCheck(d).slice(0, 3).join(), set: JSON.stringify(Q.state.set) }; C.play.menu(); C.play.daily.open(); return out; });
        await ready(); await solve(false); await card('Try Again'); await t.page.click('#card button >> text=Try Again'); await ready(); await t.page.click('#card button >> text=Hint'); while (await t.page.evaluate(() => { const Q = window.__chess.play.quest.question; return Q.step + 1 < Q.line.length; })) { await solve(true); await card('Watch what Black does'); await ready(); } await solve(true); await card('3 Days In A Row');
        const da = await t.page.evaluate((set) => { const C = window.__chess, Q = C.play.quest, D = C.play.daily, d = Q.today(), saved = JSON.parse(localStorage.getItem('chess:daily')).days, out = [Object.keys(saved).length, saved[d], D.done, D.streak, JSON.stringify(JSON.parse(localStorage.getItem('chess:quest')).set) === set]; Q.day = d + 1; out.push(D.done, D.streak); Q.day = d + 2; out.push(D.streak, D.best); Q.day = null; return out.join(); }, dl.set);
        const tile = await t.page.evaluate(async () => { const f = document.createElement('iframe'); f.src = '../'; await new Promise(r => { f.onload = r; document.body.append(f); }); const s = f.contentDocument.getElementById('chessProg').textContent; f.remove(); return s; });
        !dl.bad && da === '4,1,true,3,true,false,3,0,3' && /3 Day Streak/.test(tile) ? ok('daily puzzle: help still counts, the streak grows and breaks, your set is left alone, the hub shows it') : fail(`${name}: daily puzzle ${dl.bad} ${da} ${tile}`);
        // the harder ranks: a question of two moves, a miss that comes back the next day, placement, and Look Closer there and back
        await t.page.evaluate(() => window.__chess.play.quest.begin('rook')); await ready(); await t.page.click('#card button >> text=Hint'); await solve(true); await card('Watch what Black does'); await ready(); const two = await t.page.evaluate(() => window.__chess.play.quest.question.step); await solve(true); await card('Solved');
        const back = await t.page.evaluate(() => { const Q = window.__chess.play.quest, id = Q.question.id, now = Q.due.length; Q.day = Math.floor(Date.now() / 864e5) + 2; const later = Q.due.includes(id); Q.begin('rook'); const mixed = Q.state.set.ids.includes(id); Q.day = null; return [now, later, mixed].join(); });
        two === 2 && back === '0,true,true' ? ok('harder ranks: two-move questions, and a miss comes back the next day') : fail(`${name}: harder ranks step ${two}, miss ${back}`);
        await t.page.evaluate(() => window.__chess.play.quest.begin('place')); await ready(); await solve(false); await card('Look At This[^]*Next'); const pl = await t.page.evaluate(() => { const C = window.__chess, S = C.play.quest.state, up = S.skill; S.set.marks = Array(11).fill(1); S.set.ids.length = 11; C.ui.press(0); return up < 700; }); await ready(); await t.page.click('#card button >> text=Not Sure'); await card('See How'); await t.page.click('#card button.gold'); await card('Start At');
        pl && await t.page.evaluate(() => !!JSON.parse(localStorage.getItem('chess:quest')).start) ? ok('placement: one try each, then a rank to start at') : fail(`${name}: placement`);
        // Beat The Clock: the clock waits while Black moves, solving scores, three misses end it, the best is kept at once, and time runs out
        const turn = () => t.page.waitForFunction(() => window.__chess.play.run.now.ticking, null, { timeout: 20000 }), move = (right) => t.page.evaluate((right) => { const C = window.__chess, R = C.play.run, a = R.now.ans, m = right ? { from: a.slice(0, 2), to: a.slice(2, 4) } : R.game.moves({ verbose: true }).find(m => m.lan !== a && !m.promotion && !/#/.test(m.san)); C.control.tap(m.from); C.control.tap(m.to); if (right && a[4]) C.ui.press('qrbn'.indexOf(a[4])); return R.now.ticking; }, right);
        await t.page.evaluate(() => window.__chess.play.quest.open()); await t.page.click('#card button >> text=Beat The Clock'); await t.page.click('#card button >> text=Start'); const held = await t.page.evaluate(() => { const R = window.__chess.play.run; R.update(5); return R.now.left; });
        let paused = true; while (await turn(), (await t.page.evaluate(() => window.__chess.play.run.now.solved)) < 2) paused = !(await move(true)) && paused;
        const early = await t.page.evaluate(() => JSON.parse(localStorage.getItem('chess:run')).best); for (let i = 0; i < 3; i++) { await turn(); await move(false); } await card('New Best');
        const rn = await t.page.evaluate(() => { const r = JSON.parse(localStorage.getItem('chess:run')), miss = JSON.parse(localStorage.getItem('chess:quest')).miss; return [r.best, r.runs, new Set(r.seen).size, r.seen.slice(0, 3).every(id => miss[id]?.[0] === 0)].join(); });
        await t.page.click('#card button >> text=Go Again'); await turn(); await t.page.evaluate(() => { window.__chess.play.run.left = 0.2; }); await card('Time Is Up'); const same = await t.page.evaluate(() => { const r = JSON.parse(localStorage.getItem('chess:run')); return [r.best, r.runs].join(); });
        held === 180 && paused && early === 2 && rn === '2,1,5,true' && same === '2,2' ? ok('Beat The Clock: runs on your turn only, three misses or no time ends it, best saved, misses come back') : fail(`${name}: Beat The Clock ${JSON.stringify([held, paused, early, rn, same])}`);
        const small = await t.page.evaluate(() => {
          const C = window.__chess, X = C.play.closer, P = C.camera.position.constructor, at = () => C.camera.getWorldPosition(new P()).toArray().map(x => x.toFixed(2)).join(), go = () => { for (let i = 0; i < 12; i++) X.update(0.05); }, out = []; C.begin('vr'); C.play.free(); C.camera.position.set(0.1, 1.2, 0.2); C.camera.updateMatrixWorld(); C.seat(); const was = at();
          C.ui.press(C.ui.model.buttons.findIndex(b => b.label === 'Look Closer')); go(); out.push(X.on && C.dolly.scale.x < 0.1); C.control.tap('b8'); go(); out.push(C.ui.model.title, C.play.game.history().length); C.ui.press(0); go(); out.push(!X.on && C.dolly.scale.x === 1 && at() === was, !!C.control.game); C.control.tap('e2'); C.control.tap('e4'); out.push(C.play.game.history().join()); C.begin('screen'); return out.join();
        });
        small === 'true,Black Knight,0,true,true,e4' ? ok('Look Closer: shrink, stand behind a piece, and back to the same seat') : fail(`${name}: Look Closer ${small}`);
        // VR hands: reach for the knight, squeeze, carry it, let go (controllers faked)
        const vr = await t.page.evaluate(() => {
          const C = window.__chess, K = C.control, h = K.hands[1], V = C.camera.position.constructor; C.renderer.setAnimationLoop(null);
          C.begin('vr'); C.play.free(); C.dolly.position.set(0, 0, 0); C.dolly.rotation.set(0, 0, 0); h.aimAt.dispatchEvent({ type: 'connected', data: { handedness: 'right' } }); h.aimAt.visible = h.grip.visible = true;
          const at = (x, y, z) => { for (const o of [h.aimAt, h.grip]) { o.matrix.makeTranslation(x, y, z + 0.075); o.matrixWorldNeedsUpdate = true; } K.update(); }, X = (s) => ('abcdefgh'.indexOf(s[0]) - 3.5) * 0.06, Z = (s) => (4.5 - s[1]) * 0.06;
          at(X('g1'), 0.86, Z('g1')); const near = h.near; h.aimAt.dispatchEvent({ type: 'squeezestart' }); at(X('f2'), 0.95, Z('f2')); const held = K.held?.from; at(X('f3'), 0.88, Z('f3')); h.aimAt.dispatchEvent({ type: 'squeezeend' });
          const moved = C.play.game.get('f3')?.type, glove = h.fingers.mesh.visible && !!h.fingers.mesh.material.map; h.aimAt.dispatchEvent({ type: 'selectstart' }); h.aimAt.dispatchEvent({ type: 'selectend' });
          // point at the card's last button (All Lessons) and pull the trigger
          const i = C.ui.model.buttons.length - 1, p = new V(); let hit = false;
          for (let u = -0.29; u < 0.3 && !hit; u += 0.02) for (let v = -0.28; v < 0.29; v += 0.02) { p.set(u, v, 0); C.ui.card.localToWorld(p); const o = new V(0.1, 1.1, 0.2), m = h.aimAt.matrix; m.lookAt(o, p, C.camera.up); m.setPosition(o); h.grip.matrix.copy(m); h.aimAt.matrixWorldNeedsUpdate = h.grip.matrixWorldNeedsUpdate = true; K.update(); if (h.over?.i === i) { hit = true; break; } }
          h.aimAt.dispatchEvent({ type: 'selectstart' }); return { near, held, moved, glove, hit, view: C.play.view };
        });
        vr.near === 'g1' && vr.held === 'g1' && vr.moved === 'n' && vr.glove && vr.hit && vr.view === 'menu' ? ok('VR hands: grab, carry, drop, press a button') : fail(`${name}: VR hands ${JSON.stringify(vr)}`);
        // bare hands: the glove follows the tracked joints (faked), a piece is picked up where thumb and finger meet; the seat and Table Height
        const bare = await t.page.evaluate(() => {
          const C = window.__chess, K = C.control, h = K.hands[1], F = h.fingers, J = F.hand.joints, Group = C.dolly.constructor; C.play.free(); h.src = { hand: {}, handedness: 'right' }; F.hand.visible = true; h.aimAt.visible = false;
          const names = ['wrist', ...['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'].map(n => 'thumb-' + n), ...['index', 'middle', 'ring', 'pinky'].flatMap(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(n => `${f}-finger-${n}`))];
          const at = (x, y, z) => { names.forEach((n, i) => { const j = J[n] ||= F.hand.add(new Group()).children.at(-1); j.matrixAutoUpdate = false; j.visible = true; j.jointRadius = 0.0098; const tip = n === 'thumb-tip' ? -0.004 : n === 'index-finger-tip' ? 0.004 : 0.02 + i * 0.002; j.matrix.makeTranslation(x + tip, y, z); }); F.hand.updateMatrixWorld(true); K.update(); }, X = (s) => ('abcdefgh'.indexOf(s[0]) - 3.5) * 0.06, Z = (s) => (4.5 - s[1]) * 0.06;
          at(X('b1'), 0.86, Z('b1')); h.aimAt.dispatchEvent({ type: 'selectstart' }); at(X('c3'), 0.88, Z('c3')); const bones = F.mesh.skeleton.bones, wrist = Math.abs(bones[0].matrixWorld.elements[12] - X('c3') - 0.02) < 1e-6; h.aimAt.dispatchEvent({ type: 'selectend' });
          const out = { moved: C.play.game.get('c3')?.type, glove: F.mesh.visible && !h.glove.visible, joints: bones.length, wrist };
          C.play.settings(); C.camera.position.set(0.2, 0.7, 0.1); C.camera.updateMatrixWorld(); C.seat(); C.dolly.updateMatrixWorld(true); const y = () => C.camera.getWorldPosition(C.camera.position.clone()).y; const a = y(); C.ui.press(C.ui.model.buttons.length + 1); C.dolly.updateMatrixWorld(true);
          out.up = Math.round((a - y()) * 100); C.seat(); C.dolly.updateMatrixWorld(true); out.kept = Math.round((a - y()) * 100); out.saved = localStorage.getItem('chess:table'); return out;
        });
        bare.moved === 'n' && bare.glove && bare.joints === 25 && bare.wrist && bare.up === 3 && bare.kept === 3 && bare.saved === '3' ? ok('bare hands: pinch and carry, glove follows the joints; Table Height kept after recentring') : fail(`${name}: bare hands ${JSON.stringify(bare)}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }
    if (mine('chess/?engine=1')) {
      // Chess Quest rules on the Free Board (castling, en passant, promotion, checkmate), and the engine
      const name = 'chess/?engine=1';
      console.log(name);
      const t = await open(browser, base, name);
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 });
        await t.page.click('#btnScreen');
        const e = await t.page.evaluate(async () => { const r = await window.__chess.engine.think('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', { depth: 6 }); return [r.best, r.lines[0].mate]; });
        e[0] === 'd1d8' && e[1] === 1 ? ok('engine finds mate in one') : fail(`${name}: engine said ${JSON.stringify(e)}`);
        const g = await t.page.evaluate(async () => {
          const C = window.__chess, wait = (ms) => new Promise(r => setTimeout(r, ms)), go = async (list) => { for (const m of list.split(' ')) { C.control.tap(m.slice(0, 2)); C.control.tap(m.slice(2, 4)); if (m[4]) { C.ui.press('qrbn'.indexOf(m[4])); await wait(50); } } };
          const same = () => { const G = C.play.game, a = {}; for (const r of G.board()) for (const q of r) if (q) a[q.square] = q.color + q.type; const b = {}; for (const s in C.board.things) b[s] = C.board.things[s].userData.color + C.board.things[s].userData.type; return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]); };
          const out = {}; C.play.free(); await go('e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 g1f3 a5a4 f1c4 a4a3 e1g1 a3b2 d6c7 b2a1n c7b8q'); out.ep = !C.play.game.get('d5'); out.castled = C.play.game.get('g1')?.type === 'k' && C.play.game.get('f1')?.type === 'r'; out.promo = C.play.game.get('b8')?.type === 'q' && C.play.game.get('a1')?.type === 'n'; out.same = same();
          C.play.free(); await go('f2f3 e7e5 g2g4 d8h4'); out.mate = C.ui.model.title; out.same2 = same(); out.saves = Object.keys(localStorage).filter(k => k === 'chess:learn').length; return out;
        });
        g.ep && g.castled && g.promo && g.same && g.same2 && g.mate === 'Checkmate!' && !g.saves ? ok('en passant, castling, promotion and checkmate') : fail(`${name}: rules ${JSON.stringify(g)}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t);
      await t.page.close();
    }

    if (mine('chess notebook')) {
      // Old Tock's notebook: everything saved before it stays byte for byte, the last game is read, then puzzles and a new game are written down
      const name = 'chess notebook', old = { 'chess:schema': '2', 'chess:quest': '{"skill":812,"best":{"pawn":7},"seen":["AATfX"],"set":null,"miss":{"0olA8":[1,99999]},"start":"pawn"}', 'chess:wins': '{"tock":{"won":2,"lost":1,"drawn":0}}', 'chess:learn': '{"rook":[2,4,4]}', 'chess:daily': '{"days":{"20000":2}}', 'chess:run': '{"best":9,"runs":3,"seen":["AATfX"]}', 'chess:review': '{"robot":"tock","moves":["e2e4","e7e5","d1h5","b8c6","h5e5","c6e5"],"side":"w","result":"lost"}' };
      console.log(name); const t = await open(browser, base, 'chess/', { seed: old });
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await t.page.evaluate(() => { window.__chess.renderer.render = () => {}; }); await t.page.click('#btnScreen');
        const read = (n) => t.page.waitForFunction((n) => { const g = JSON.parse(localStorage.getItem('chess:games') || '[]'); return g.length === n && g.every(x => !x.todo) && !window.__chess.play.book.busy; }, n, { timeout: 60000 }); await read(1);
        const a = await t.page.evaluate((old) => ({ kept: Object.keys(old).filter(k => localStorage.getItem(k) !== old[k]).join(), slip: JSON.parse(localStorage.getItem('chess:games'))[0].slips[0], save: window.__chess.play.book.tally('bait').games.join() + window.__chess.play.book.tally('save').games.join() }), old);
        a.kept === '' ? ok('everything saved before the notebook is unchanged') : fail(`${name}: changed ${a.kept}`); a.slip?.[0] === 4 && a.slip[3] === 'q' ? ok('the last game is read: it found the lost queen') : fail(`${name}: read ${JSON.stringify(a)}`);
        const b = await t.page.evaluate(async () => {
          const C = window.__chess, P = C.play, B = P.book, wait = async (f) => { for (let i = 0; i < 400 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); }, out = {}, tap = (m) => { C.control.tap(m.slice(0, 2)); C.control.tap(m.slice(2, 4)); }, moves = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'];
          P.quest.begin('pawn'); await wait(() => C.control.game); tap(P.quest.question.ans); const kind = P.quest.question.kind; out.alone = B.log(kind).at(-1)?.slice(1, 3).join(); P.quest.practise('mate', 'Checkmates'); await wait(() => C.control.game); C.ui.press(0); tap(P.quest.question.ans); out.helped = B.log('mate').at(-1)?.slice(1, 3).join();
          const was = B.tally('mate').games.join(); localStorage.setItem('chess:game', JSON.stringify({ robot: 'tock', moves })); P.match.open(); await wait(() => C.control.game); C.ui.press(0); await wait(() => C.board && JSON.parse(localStorage.getItem('chess:skills')).aided.length); tap('h5f7'); await wait(() => B.games().length === 2);
          const g = B.games()[1]; out.game = [g.todo, g.result, g.aided.length, g.moves.split(' ').length].join(); B.undo(); out.undone = B.games().length + '' + JSON.parse(localStorage.getItem('chess:skills')).aided.length; B.finished({ robot: 'tock', moves: [...moves, 'h5f7'], side: 'w', result: 'won' }, new Map()); P.menu(); out.was = was; return out;
        });
        await read(2); const c = await t.page.evaluate(() => [window.__chess.play.book.tally('mate').games.join(), window.__chess.play.book.log('mate').at(-1).slice(1, 3).join()].join(' '));
        b.alone === '2,q' && b.helped === '1,p' && b.game === '1,won,1,7' && b.undone === '11' && b.was === '0,0' && c === '0,1 1,g' ? ok('puzzles and games are written down, with help marked, and a taken-back game is not') : fail(`${name}: ${JSON.stringify(b)} ${c}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('chess train')) {
      // the gold Train button: the rusty skill is picked, the two missed puzzles come first, and it counts once, after ten moves or when the game ends
      const name = 'chess train', day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), good = [day - 1, 2, 'q', 700], log = { free: [good, good], escape: [good, good], save: [good, good], mate: [good, good], fork: [[day - 9, 0, 'q', 700], [day - 9, 1, 'q', 700]] }, mate4 = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'];
      console.log(name); const t = await open(browser, base, 'chess/', { seed: { 'chess:skills': JSON.stringify({ log, tally: {}, aided: [] }), 'chess:quest': JSON.stringify({ skill: 760, best: { pawn: 7 }, miss: { A0Pr8: [0, day - 1], '1Pkgx': [0, day - 1] } }), 'chess:games': JSON.stringify([{ at: 1, moves: 'e2e4', side: 'w', result: 'lost', slips: [[5, 'save', 900, 'q']] }]), 'chess:game': JSON.stringify({ robot: 'tock', moves: mate4, side: 'w' }) } });
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await t.page.evaluate(() => { window.__chess.renderer.render = () => {}; }); await t.page.click('#btnScreen'); await t.page.click('#card .hero');
        const press = (label) => t.page.click(`#card button >> text=${label}`), ready = () => t.page.waitForFunction(() => window.__chess.control.game, null, { timeout: 20000 }), train = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('chess:train'))), title = () => t.page.evaluate(() => window.__chess.ui.model.title);
        const solve = async () => { for (let k = 0; k < 3; k++) { await ready(); if (await t.page.evaluate(() => { const C = window.__chess, a = C.play.quest.question.ans; C.control.tap(a.slice(0, 2)); C.control.tap(a.slice(2, 4)); if (a[4]) C.ui.press('qrbn'.indexOf(a[4])); return /Got It|Solved/.test(C.ui.model.title); })) break; } const id = await t.page.evaluate(() => window.__chess.play.quest.question.id); await press('Next'); return id; };
        const plan = await t.page.evaluate(() => window.__chess.ui.model.plan.map(p => p.label).join()); await press('Start Training'); const warm = [await solve(), await solve()].sort().join(); await ready(); await press('Stop Here'); await t.page.click('#card .hero'); const kept = await title() + await t.page.evaluate(() => window.__chess.ui.model.plan[0].state); await press('Carry On');
        for (let i = 0; i < 3; i++) await solve(); const goal = await t.page.evaluate(() => window.__chess.ui.model.goal.label); await press('Let Us Play'); await ready(); await t.page.evaluate(() => { const C = window.__chess; C.control.tap('h5'); C.control.tap('f7'); setTimeout(() => C.play.party.skip(), 500); }); await t.page.waitForFunction(() => { window.__chess.play.party.skip(); return window.__chess.ui.model.buttons.some(b => b.label === 'Finish Training'); }, null, { timeout: 20000 }); await press('Finish Training'); const end = await title(), one = await train();
        plan === 'Warm Up,Forks,A Game With One Goal' && warm === '1Pkgx,A0Pr8' && kept === 'Today With Old Tockdone' && goal === 'Is My Queen Safe?' && end === 'Well Trained' && one.n === 1 && !one.on && one.last[0][1] === 'fork' ? ok('a whole training: missed puzzles, the rusty skill, one goal, and it carries on after Stop Here') : fail(`${name}: ${[plan, warm, kept, goal, end, JSON.stringify(one)].join(' | ')}`);
        await t.page.evaluate((day) => { localStorage.setItem('chess:train', JSON.stringify({ n: 1, last: [], on: { day, skill: 'pin', warm: [1, 0], drill: [1, 1, 0], had: 9, goal: 'all' } })); window.__chess.play.menu(); }, day); await t.page.click('#card .hero'); await press('Carry On'); await press('Let Us Play'); await ready(); await t.page.evaluate(() => { const C = window.__chess; C.control.tap('e2'); C.control.tap('e4'); }); await t.page.waitForFunction(() => window.__chess.ui.model.title === 'Well Trained', null, { timeout: 20000 }); await press('Keep Playing'); await ready(); const two = await train(), on = await t.page.evaluate(() => window.__chess.play.match.game.history().length + window.__chess.ui.model.title);
        two.n === 2 && !two.on && on === '2Your Move' ? ok('ten moves finish it, and the game goes on') : fail(`${name}: ${on} ${JSON.stringify(two)}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('chess skills')) {
      // My Skills: each gear says how its skill is going, lamps never go down, a tap on a gear opens its card, and the machine fits the headset's budget
      const name = 'chess skills', day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), L = (a, ago) => a.map(s => [day - ago, s, 'q', 700]);
      console.log(name); const t = await open(browser, base, 'chess/', { seed: { 'chess:skills': JSON.stringify({ log: { mate: L([2, 2, 2, 2, 2, 2], 1), fork: L([2, 2, 2], 20), save: L([0, 0, 1], 1), pin: L([2, 1, 2], 1) }, tally: { mate: { puzzles: [28, 30], games: [2, 2] }, fork: { puzzles: [6, 9] } }, aided: [] }), 'chess:quest': JSON.stringify({ skill: 700, best: { pawn: 8 } }), 'chess:train': JSON.stringify({ n: 12, last: [], on: null }) } });
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await t.page.click('#btnScreen'); await t.page.evaluate(() => window.__chess.fly.stop()); await t.page.click('#card button >> text=My Skills');
        const got = await t.page.evaluate(() => { const C = window.__chess, M = C.play.skills.machine, S = () => M.list.filter(Boolean).map(s => s.id + ' ' + s.state + ' ' + s.lamps).join(), out = { list: S() }; C.screen.frame(); C.renderer.render(C.scene, C.camera); const i = C.renderer.info.render; Object.assign(out, { tris: i.triangles, calls: i.calls, board: C.board.root.visible });
          C.play.book.puzzle('fork', 2, 'p'); C.play.book.puzzle('fork', 2, 'p'); C.play.book.puzzle('mate', 0, 'p'); C.play.book.puzzle('mate', 0, 'p'); C.play.skills.open(); out.after = S(); C.camera.updateMatrixWorld(true); const v = M.spot(3).project(C.camera), r = document.querySelector('canvas').getBoundingClientRect(); return Object.assign(out, { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }); });
        await t.page.mouse.click(got.x, got.y); const card = await t.page.evaluate(() => window.__chess.ui.model.title), back = await t.page.evaluate(() => { const C = window.__chess, M = C.play.skills.machine; let hit = false; const V = C.camera.position.constructor, p = M.spot(1), n = new V(0, 1, 0); hit = M.near(p.clone())?.i === 1 && M.near(p.clone().addScaledVector(n, 0.3)) === null; C.play.menu(); return hit + '' + M.on + C.board.root.visible; });
        got.list === 'free slow 2,escape slow 1,save rusty 0,fork rusty 2,mate humming 4,pin good 0,trick new 0' && got.after === 'free slow 2,escape slow 1,save rusty 0,fork good 2,mate good 4,pin good 0,trick new 0' && !got.board && card === 'Forks' && back === 'truefalsetrue' ? ok('gears follow the notebook, practice cleans the rust, lamps stay lit, a tap opens a gear') : fail(`${name}: ${JSON.stringify(got)} ${card} ${back}`);
        got.tris < 170000 && got.calls < 85 ? ok(`with the machine: ${got.tris} triangles, ${got.calls} draws`) : fail(`${name}: over budget, ${got.tris} triangles, ${got.calls} draws`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('chess colors')) {
      // Colors, his card game: the rules, the practice game by mouse, a big hand on every page, the bell for both, a win kept, and the stand in the headset
      const name = 'chess colors'; console.log(name); const t = await open(browser, base, 'chess/', { seed: { 'chess:schema': '1', 'chess:secret': '{"found":true,"cups":{"best":4,"plays":2}}' } });
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await t.page.setViewportSize({ width: 1180, height: 820 });
        await t.page.evaluate(() => { const C = window.__chess; C.draw = C.renderer.render.bind(C.renderer); C.renderer.render = () => {}; C.begin('screen'); C.fly.stop(); C.screen.frame(); window.G = C.play.games.colors; window.until = async (f) => { for (let i = 0; i < 600 && !f(); i++) await new Promise(r => setTimeout(r, 25)); return !!f(); }; window.press = async (re) => { const at = () => C.ui.model.buttons.findIndex(b => re.test(b.label)); await window.until(() => at() >= 0); C.ui.press(at()); }; C.play.games.pick(); C.ui.press(C.ui.model.tiles.findIndex(t => t.label === 'Colors') + 1); });
        const rules = await t.page.evaluate(async () => { const M = await import(performance.getEntriesByType('resource').find(r => /chess\/colorsmind\.js/.test(r.name)).name), d = M.pack(), c = (c, v) => ({ c, v }); let bad = 0; for (let i = 0; i < 3000; i++) { const s = M.shuffle(M.pack()), top = s.pop(), h = s.splice(0, 5), want = top.c < 4 ? top.c : 1, k = M.choose(h, top, want, i % 7 + 1, i % 4), any = h.some(x => M.fits(x, top, want)); if (k < 0 ? any : !M.fits(h[k], top, want)) bad++; }
          return [d.length, bad, M.fits(c(0, 5), c(1, 5), 1), M.fits(c(0, 5), c(1, 6), 1), M.fits(c(2, 'jam'), c(0, 'jam'), 0), M.fits(c(4, 'any'), c(0, 1), 0), M.fits(c(4, 'any'), c(3, 'any'), 3), M.fits(c(2, 4), c(3, 'any'), 3)].join(); });
        rules === '96,0,true,false,true,true,true,false' ? ok('Colors rules: 96 cards, what goes on what, he never plays a wrong card') : fail(`${name}: rules ${rules}`);
        const yours = () => t.page.waitForFunction(() => window.G.state.phase === 'yours' && !window.G.hand.busy, null, { timeout: 20000 }), click = async (c, v) => { await yours(); const at = await t.page.evaluate(([c, v]) => { const H = window.G.hand, d = H.cards.find(d => d.c === c && d.v === v); return [d.x + H.box.gap / 2, H.box.top + 60]; }, [c, v]); await t.page.mouse.move(...at); await t.page.mouse.click(...at); await t.page.mouse.move(400, 60); };
        await click(1, 8); const held = await t.page.evaluate(() => window.G.state.you.length); await click(2, 7); await click(0, 5); await click(2, 'jam'); await click(4, 'any'); await t.page.click('#card button >> text=Teal'); await t.page.click('#card button >> text=Ring The Bell'); await click(1, 8);
        const taught = await t.page.evaluate(async () => { await window.until(() => /Game/.test(window.__chess.ui.model.title)); const s = JSON.parse(localStorage.getItem('chess:secret')); return [s.colors.taught, s.colors.won, s.cups.best, s.found].join(); }); held === 5 && taught === 'true,0,4,true' ? ok('Colors: the practice game by mouse, a wrong card stays in the hand') : fail(`${name}: practice ${held} ${taught}`);
        // rigged games. deal() takes the pack with the last card first: yours and his in turn, and the first card of the pile on the very end
        const game = await t.page.evaluate(async () => {
          const C = window.__chess, G = window.G, { until, press } = window, S = () => G.state, c = (c, v) => ({ c, v }), out = {}, saved = () => JSON.parse(localStorage.getItem('chess:secret')).colors, mine = () => until(() => S().phase === 'yours' && !G.hand.busy), set = async (you, him) => { await mine(); const s = S(); for (const d of him) d.o = s.him[0].o; s.you.splice(0, 99, ...you); s.him.splice(him.length); him.forEach((d, i) => { s.him[i].c = d.c; s.him[i].v = d.v; }); G.settle(); C.ui.redraw?.(); };
          const pack = () => Array.from({ length: 40 }, (_, i) => c(3, i % 10)), go = () => G.deal([...pack(), ...Array.from({ length: 14 }, (_, i) => c(3, i % 10)), c(2, 3)]);
          go(); await mine(); C.scene.updateMatrixWorld(); C.draw(C.scene, C.camera); const r = C.renderer.info.render; out.draw = [r.triangles, r.calls];
          await set([c(2, 1), c(0, 1)], [c(1, 1), c(1, 2), c(1, 3)]); G.play(S().you[0]); await until(() => S().phase === 'bell'); await until(() => S().you.length === 3); out.forgot = S().you.length; await mine(); // no bell: two more
          await set([c(0, 9), c(1, 'take'), c(1, 9)], [c(1, 5)]); G.slip = true; G.ring(); await until(() => S().him.length === 3); await mine(); out.caught = S().him.length; const n = S().him.length; S().you[1].c = S().want; const tk = S().you[1]; G.play(tk); await until(() => S().him.length === n + 2); out.take = true; await mine();
          await set([{ c: S().want, v: 'jam' }, c(0, 1), c(1, 1)], [c(1, 2), c(1, 3)]); G.play(S().you[0]); await until(() => S().phase === 'yours' && S().you.length === 2); out.jam = S().him.length; await set([{ c: S().want, v: 4 }], [c(1, 2), c(1, 3)]); G.play(S().you[0]); await until(() => S().phase === 'over'); out.won = [C.ui.model.title, saved().won, saved().lost, saved().level].join(); return out; });
        game.forgot === 3 && game.caught === 3 && game.take && game.jam === 2 && game.won === 'You Won!,1,0,1' && game.draw[0] <= CHESS_BUDGET.tris && game.draw[1] <= CHESS_BUDGET.calls ? ok(`Colors: the bell for both, Take Two, Jam, a win kept (${Math.round(game.draw[0] / 1000)}k tris, ${game.draw[1]} draws)`) : fail(`${name}: game ${JSON.stringify(game)}`);
        // fifteen cards: every strip answers to its own card, whichever is lifted, and none is too thin for a finger
        const wide = []; for (const [w, h] of [[1180, 820], [820, 1180], [744, 1133], [390, 760], [1440, 800]]) { await t.page.setViewportSize({ width: w, height: h }); wide.push(await t.page.evaluate(async () => { const G = window.G, H = G.hand; if (G.state.phase === 'over') { window.press(/^Play Again/); } await window.until(() => G.state.phase === 'yours' && !H.busy); while (G.state.you.length < 15) G.give('you'); await window.until(() => !H.busy); await new Promise(r => setTimeout(r, 100)); let bad = 0; const B = H.box; H.cards.forEach((d, i) => { const y = d.at[1] + 30; if (H.at(d.x + B.gap / 2, y) !== d) bad++; }); return [Math.floor(B.gap), B.rows, bad, H.root.offsetWidth === Math.round(document.getElementById('card').offsetWidth === innerWidth ? innerWidth : innerWidth - document.getElementById('card').offsetWidth)].join(); })); }
        wide.every(s => { const [gap, , bad, fit] = s.split(','); return +gap >= 38 && bad === '0' && fit === 'true'; }) && wide[1].split(',')[1] === '1' && wide[3].split(',')[1] === '2' ? ok(`Colors: 15 cards fit on an iPad, a phone and a laptop (strips ${wide.map(s => s.split(',')[0]).join(', ')} px)`) : fail(`${name}: big hand ${wide.join(' | ')}`);
        // no two cards standing side by side cut through each other, his or yours in the headset, few or many: each stays on one side of the next wherever they overlap
        const apart = `(cs) => { for (let k = 0; k + 1 < cs.length; k++) { const a = cs[k].o.to, b = cs[k + 1].o.to, w = 0.139 * (a.size ?? 1), h = 0.197 * (a.size ?? 1), un = a.q.clone().invert(); let lo = 9, hi = -9; for (let x = -10; x <= 10; x++) for (let y = -10; y <= 10; y++) { const v = b.p.clone().set(x / 20 * w, y / 20 * h, 0).applyQuaternion(b.q).add(b.p).sub(a.p).applyQuaternion(un); if (Math.abs(v.x) < w / 2 && Math.abs(v.y) < h / 2) { lo = Math.min(lo, v.z); hi = Math.max(hi, v.z); } } if (lo < 0.0003 && hi > -0.0003) return false; } return true; }`;
        const his = await t.page.evaluate(async (f) => { const G = window.G, S = G.state, un = (0, eval)(f), bad = []; for (let n = S.him.length; n <= 15; n++) { if (S.him.length < n) G.give('him'); if (!un(S.him)) bad.push(n); } return [S.him.length, bad.join(' ')].join(); }, apart); his === '15,' ? ok('Colors: his cards stand clear of each other, up to fifteen') : fail(`${name}: his cards cut through each other ${his}`);
        // the score on the Pick A Game page: one line on an iPad, and on a small page a big score never leaves a number alone on its line
        const lines = []; for (const [w, won, lost] of [[1180, 0, 1], [1180, 12, 10], [1024, 12, 10]]) { await t.page.setViewportSize({ width: w, height: w === 1024 ? 768 : 820 }); lines.push(await t.page.evaluate(async ([won, lost]) => { const C = window.__chess, k = 'chess:secret', s = JSON.parse(localStorage.getItem(k)), was = { ...s.colors }; localStorage.setItem(k, JSON.stringify({ ...s, colors: { ...was, won, lost } })); C.play.games.pick(); await new Promise(r => setTimeout(r, 100)); const e = [...document.querySelectorAll('.tile')].find(e => /Colors/.test(e.innerText)).querySelector('small'), n = e.firstChild, r = document.createRange(), y = (i) => { r.setStart(n, i); r.setEnd(n, i + 1); return Math.round(r.getBoundingClientRect().top); }, at = n.data.indexOf('Him'), out = [y(0) === y(n.length - 1), y(at) === y(n.length - 1)].join(); localStorage.setItem(k, JSON.stringify(s)); return out; }, [won, lost])); }
        lines[0] === 'true,true' && lines[1] === 'true,true' && /,true$/.test(lines[2]) ? ok('Colors: its score stays in one piece on the Pick A Game page') : fail(`${name}: score lines ${lines.join(' | ')}`);
        // the headset: a finger pushes a card out of the stand, and a pinch from further away plays one
        const vr = await t.page.evaluate(async (f) => {
          const C = window.__chess, G = window.G, { until } = window, K = C.control, h = K.hands[1], V = C.camera.position.constructor, real = K.update, S = () => G.state, out = {}, c = (c, v) => ({ c, v }), top = c(2, 3); C.leave(); C.begin('vr'); K.update = () => {}; G.open(); G.deal([...Array.from({ length: 40 }, (_, i) => c(i % 4, 9)), ...Array.from({ length: 14 }, (_, i) => c(2, i % 10)), top]); await until(() => S().phase === 'yours'); await new Promise(r => setTimeout(r, 900)); out.hidden = G.hand.root.hidden && !G.hand.cards.length; C.dolly.position.set(0, 0, 0); C.dolly.rotation.set(0, 0, 0); C.dolly.updateMatrixWorld();
          h.aimAt.visible = h.grip.visible = true; h.src = { handedness: 'right', gamepad: { buttons: [] } }; const o = new V(0.05, 1.15, 0.45), d = S().you[2], to = d.o.p.clone().add(new V(-0.025, 0, 0).applyQuaternion(d.o.q)), m = h.aimAt.matrix; m.lookAt(o, to, C.camera.up); m.setPosition(o); h.grip.matrix.copy(m); h.aimAt.matrixWorldNeedsUpdate = h.grip.matrixWorldNeedsUpdate = true; real(); out.aim = h.over?.i; h.aimAt.dispatchEvent({ type: 'selectstart' }); h.aimAt.dispatchEvent({ type: 'selectend' }); out.pinched = !S().you.includes(d) && S().top === d; await until(() => S().phase === 'yours'); await new Promise(r => setTimeout(r, 900));
          h.src.hand = {}; const was = h.fingers.update; h.fingers.update = () => true; h.aimAt.visible = false; const e = S().you.find(x => x.v === S().top.v || x.c === S().want), n = new V(0, 0, 1).applyQuaternion(e.o.q), at = e.o.p.clone().add(new V(-0.025, 0, 0).applyQuaternion(e.o.q)), push = (z) => { h.fingers.point.copy(at).addScaledVector(n, z); real(); }; push(0.03); push(0.012); push(-0.004); out.pushed = !S().you.includes(e); const bell = C.play.games.colors.near(new V(0.24, 0.83, 0)); out.bell = bell?.i; while (S().you.length < 15) G.give('you'); out.apart = (0, eval)(f)(S().you);
          h.fingers.update = was; h.src = null; K.update = real; C.play.menu(); out.back = C.board.root.visible && !G.on; C.leave(); return out; }, apart);
        vr.hidden && vr.aim === 4 && vr.pinched && vr.pushed && vr.bell === 1 && vr.apart && vr.back ? ok('Colors in the headset: point and pinch a card, push one with a finger, fifteen stand clear of each other') : fail(`${name}: headset ${JSON.stringify(vr)}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('chess secret')) {
      // the key on Old Tock's head: a real tap finds it, on a sideways and an upright page, and Four In A Row is played, saved and put away
      const name = 'chess secret'; console.log(name); const t = await open(browser, base, 'chess/', { seed: { 'chess:schema': '1', 'chess:wins': '{"tock":{"won":2,"lost":1,"drawn":0}}' } });
      try {
        await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 }); await t.page.evaluate(() => { const C = window.__chess; C.draw = C.renderer.render.bind(C.renderer); C.renderer.render = () => {}; });
        const until = (f) => t.page.waitForFunction(f, null, { timeout: 20000 }), begin = async (w, h) => { await t.page.setViewportSize({ width: w, height: h }); await t.page.evaluate(() => { const C = window.__chess; C.leave(); C.begin('screen'); C.fly.stop(); C.screen.frame(); }); await settle(t.page, 600); };
        const tapKey = async () => { const at = await t.page.evaluate(() => { const C = window.__chess, up = document.body.classList.contains('faced'), r = up ? document.getElementById('face').getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }, cam = up ? C.screen.mug : C.camera; cam.updateMatrixWorld(true); const v = C.tock.key.localToWorld(C.camera.position.clone().set(0, 0.045, 0)).project(cam); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }); await t.page.mouse.click(...at); };
        await begin(1180, 820); await tapKey(); await t.page.click('#card button >> text=Four In A Row'); await until(() => window.__chess.play.games.four.on && window.__chess.play.games.four.state.yours);
        // a tap on the fourth column, his answer, Take Back
        const col = await t.page.evaluate(() => { const C = window.__chess, v = C.camera.position.clone().set(0, 1, -0.05).project(C.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }); await t.page.mouse.click(...col); await until(() => window.__chess.play.games.four.state.yours && window.__chess.play.games.four.state.grid.filter(Boolean).length === 2);
        const mid = await t.page.evaluate(() => window.__chess.play.games.four.state.grid[18]); await t.page.click('#card button >> text=Take Back'); const undone = await t.page.evaluate(() => window.__chess.play.games.four.state.grid.filter(Boolean).length);
        // three in a column, and the fourth wins
        await t.page.evaluate(() => { const F = window.__chess.play.games.four, g = F.state.grid; g[0] = g[1] = g[2] = 1; F.press(0); }); await until(() => window.__chess.play.games.four.state.over);
        const won = await t.page.evaluate(() => { const C = window.__chess, i = C.renderer.info.render; C.draw(C.scene, C.camera); const out = { card: C.ui.model.title, tris: i.triangles, calls: i.calls, saved: JSON.parse(localStorage.getItem('chess:secret')), hidden: !C.board.root.visible }; C.play.menu(); out.back = C.board.root.visible && !C.play.games.four.on && !/Four In A Row/.test(document.getElementById('card').innerText); out.wins = localStorage.getItem('chess:wins'); return out; });
        mid === 1 && undone === 0 && won.card === 'You Won!' && won.saved.found && won.saved.four.won === 1 && won.saved.four.level === 1 && won.hidden && won.back && won.wins === '{"tock":{"won":2,"lost":1,"drawn":0}}' && won.tris <= CHESS_BUDGET.tris && won.calls <= CHESS_BUDGET.calls ? ok(`a tap on the key opens the secret games; Four In A Row: play, take back, win, saved, chessboard back (${Math.round(won.tris / 1000)}k tris, ${won.calls} draws)`) : fail(`${name}: ${JSON.stringify([mid, undone, won])}`);
        // Checkers: a tap and a tap, his answer; a jump that has to be taken, twice in a row, a crown, kept after a reload, a win
        await tapKey(); await t.page.click('#card button >> text=Checkers'); await until(() => window.__chess.control.game); const draw = await t.page.evaluate(() => { const C = window.__chess, i = C.renderer.info.render; C.games = C.play.games.checkers; C.scene.updateMatrixWorld(); C.draw(C.scene, C.camera); return [i.triangles, i.calls, C.screen.big]; });
        const sq = (s) => t.page.evaluate((s) => { const C = window.__chess, v = C.camera.position.clone().set(('abcdefgh'.indexOf(s[0]) - 3.5) * 0.06, 0.82, (4.5 - s[1]) * 0.06).project(C.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, s); await t.page.mouse.click(...await sq('c3')); await t.page.mouse.click(...await sq('d4')); await until(() => window.__chess.games.state.who > 0 && window.__chess.control.game);
        const ck = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.games, T = C.control, I = (s) => 'abcdefgh'.indexOf(s[0]) + (s[1] - 1) * 8, set = (o) => { const g = Array(64).fill(0); for (const s in o) g[I(s)] = o[s]; K.board = g; K.go(); }, until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); }, out = { saved: JSON.parse(localStorage.getItem('chess:checkers')).game.who };
          set({ c3: 1, g1: 1, d4: -1, d6: -1, b8: -1, h8: -1 }); out.must = [T.game.canPick('c3'), T.game.canPick('g1')].join(); T.tap('c3'); T.tap('e5'); out.again = C.ui.model.title; T.tap('e5'); T.tap('c7'); await until(() => K.state.who > 0 && T.game); out.left = K.state.g.filter(p => p < 0).length; C.ui.press(1); out.back = K.state.g[I('c3')] + '' + K.state.g[I('d4')];
          set({ a7: 1, h2: -1, h8: -1 }); T.tap('a7'); T.tap('b8'); await until(() => C.board.things.b8?.userData.type === 'M'); out.king = K.state.g[I('b8')]; await until(() => K.state.who > 0); set({ c3: 1, d4: -1 }); T.tap('c3'); T.tap('e5'); await until(() => K.state.over); out.title = C.ui.model.title; const s = JSON.parse(localStorage.getItem('chess:checkers')), press = (l) => C.ui.press(C.ui.model.buttons.findIndex(b => b.label === l)); press('Play Again'); await until(() => K.state.who > 0 && T.game); set({ c3: 1, g1: 1, h8: -1 }); press('Start Over'); press('Keep Playing'); out.kept = K.state.g.filter(p => p).length; press('Start Over'); press('Start Over'); out.over = K.state.g.filter(p => p).length; K.board = Array(64).fill(0); K.go(); out.score = [s.score.won, s.score.level, s.game].join(); C.ui.press(1); out.page = C.play.view; C.play.menu(); out.chess = C.board.things.e1?.userData.type; return out; });
        ck.saved && ck.must === 'true,false' && ck.again === 'Jump Again!' && ck.left === 2 && ck.back === '1-1' && ck.king === 2 && ck.title === 'You Won!' && ck.score === '1,1,' && ck.kept === 3 && ck.over === 24 && ck.page === 'games' && ck.chess === 'k' && draw[2] && draw[0] <= CHESS_BUDGET.tris && draw[1] <= CHESS_BUDGET.calls ? ok(`Checkers: jumps have to be taken, a double jump, Take Back, a crown, a win, saved (${Math.round(draw[0] / 1000)}k tris, ${draw[1]} draws)`) : fail(`${name}: checkers ${JSON.stringify([ck, draw])}`);
        // and in light, when Hologram is the piece set: a king wears its crown, the sparks fly, and it still fits the budget
        const light = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.play.games.checkers, { SETS } = await import(performance.getEntriesByType('resource').find(r => /chess\/pieces\.js/.test(r.name)).name), was = SETS.id, I = (s) => 'abcdefgh'.indexOf(s[0]) + (s[1] - 1) * 8, until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
          SETS.use('holo'); K.open(); await until(() => C.control.game); const g = K.state.g.slice(); g[I('c3')] = 2; g[I('d4')] = -1; g[I('e5')] = 0; g[I('f6')] = 0; K.board = g; K.go(); await new Promise(r => setTimeout(r, 300)); C.scene.updateMatrixWorld(); C.draw(C.scene, C.camera);
          const r = C.renderer.info.render, out = { tris: r.triangles, calls: r.calls, crowns: 0, sparks: false }; C.scene.traverse(o => { if (o.isInstancedMesh && o.visible && o.count === 1 && o.material.customProgramCacheKey() === 'chess-holo') out.crowns++; });
          C.control.tap('c3'); C.control.tap('e5'); out.sparks = await until(() => { let ok = false; C.scene.traverse(o => { if (o.isPoints && o.visible && o.userData.till) ok = !o.geometry.attributes.position.array.some(Number.isNaN); }); return ok; }); C.play.menu(); SETS.use(was); return out; });
        light.crowns === 1 && light.sparks && light.tris <= CHESS_BUDGET.tris && light.calls <= CHESS_BUDGET.calls ? ok(`Checkers in light: a crown, sparks (${Math.round(light.tris / 1000)}k tris, ${light.calls} draws)`) : fail(`${name}: hologram checkers ${JSON.stringify(light)}`);
        const rules = await t.page.evaluate(async () => { const M = await import(performance.getEntriesByType('resource').find(r => /chess\/checkersmind\.js/.test(r.name)).name), n = (g, w, d) => { const a = M.moves(g, w); return d === 1 ? a.length : a.reduce((k, m) => k + n(M.play(g, m), -w, d - 1), 0); }; return n(M.start(), 1, 6); }); rules === 36768 ? ok('checkers rules: 36,768 ways to play the first six moves, as it should be') : fail(`${name}: checkers rules count ${rules}`);
        // Blackjack: the practice hand, a hand won with a hit, a bust, a Blackjack paid twice, an empty pocket filled again
        const bj = await t.page.evaluate(async () => {
          const C = window.__chess, J = C.play.games.jack, M = await import(performance.getEntriesByType('resource').find(r => /chess\/jackmind\.js/.test(r.name)).name), until = async (f) => { for (let i = 0; i < 500 && !f(); i++) await new Promise(r => setTimeout(r, 40)); return !!f(); }, out = {}, has = (re) => C.ui.model.buttons.findIndex(b => re.test(b.label)), press = async (re) => { await until(() => has(re) >= 0); C.ui.press(has(re)); }, saved = () => JSON.parse(localStorage.getItem('chess:secret')).jack;
          const hand = async (bet, ranks, hits, stand) => { J.deal(bet, ranks.map((r, i) => ({ r, s: i % 4 })).reverse()); for (let i = 0; i < hits; i++) { await until(() => J.state.phase === 'yours' && has(/^Hit/) >= 0 && J.state.you.length === 2 + i); await press(/^Hit/); } if (stand) { await until(() => J.state.you.length === 2 + hits && has(/^Stand/) >= 0); await press(/^Stand/); } await until(() => J.state.phase === 'over'); return `${C.ui.model.title} ${J.state.gears}`; };
          C.play.games.pick(); C.ui.press(C.ui.model.tiles.findIndex(t => t.label === 'Blackjack') + 1); out.first = C.ui.model.title; await press(/^Next/); await press(/^Hit/); await press(/^Stand/); await press(/^Next/); await press(/^Let/); out.taught = [saved().taught, C.ui.model.title, J.state.gears].join(); C.scene.updateMatrixWorld();
          out.hands = [await hand(25, [8, 12, 6, 6, 5, 9], 1, true), await hand(25, [10, 7, 6, 10, 9], 1, false), await hand(10, [1, 9, 13, 9], 0, false), await hand(10, [10, 10, 9, 9], 0, true)]; C.draw(C.scene, C.camera); const r = C.renderer.info.render; out.draw = [r.triangles, r.calls];
          const kept = [saved().gears, saved().best, saved().won, saved().lost, saved().tied].join(); await press(/^Change/); await press(/^Start Over/); await press(/^Keep/); const same = saved().gears; await press(/^Start Over/); await press(/^Start Over/); out.over = [same, saved().gears, saved().best, C.ui.model.buttons.some(b => b.label === 'Start Over')].join(); out.kept = kept; C.play.menu(); out.back = C.board.root.visible; const soft = M.total([{ r: 1 }, { r: 6 }]), hard = M.total([{ r: 1 }, { r: 6 }, { r: 9 }]); out.sums = [soft.n, soft.soft, hard.n, hard.soft, new Set(M.deck().map(c => c.r * 4 + c.s)).size].join(); return out; });
        bj.first === 'Get Close To 21' && bj.taught === 'true,Place Your Bet,50' && bj.hands.join('|') === 'You Won! 75|Over 21 50|Blackjack! 70|A Tie 70' && bj.kept === '70,75,2,1,1' && bj.over === '70,50,75,false' && bj.back && bj.sums === '17,true,16,false,52' && bj.draw[0] <= CHESS_BUDGET.tris && bj.draw[1] <= CHESS_BUDGET.calls ? ok(`Blackjack: a practice hand, a win, over 21, a Blackjack, a tie, gears kept (${Math.round(bj.draw[0] / 1000)}k tris, ${bj.draw[1]} draws)`) : fail(`${name}: blackjack ${JSON.stringify(bj)}`);
        // Cups: the gear stays under its cup through every move, a find goes on, a miss ends the run, the best round is kept
        const cu = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.play.games.cups, until = async (f) => { for (let i = 0; i < 800 && !f(); i++) await new Promise(r => setTimeout(r, 25)); return !!f(); }, out = {}, press = async (re) => { await until(() => C.ui.model.buttons.some(b => re.test(b.label))); C.ui.press(C.ui.model.buttons.findIndex(b => re.test(b.label))); }, saved = () => JSON.parse(localStorage.getItem('chess:secret')).cups;
          C.play.games.pick(); C.ui.press(C.ui.model.tiles.findIndex(t => t.label === 'Cups') + 1); await press(/Start/); await until(() => K.state.phase === 'slide'); let far = 0, most = 0; const x0 = K.state.x[K.state.home]; for (let i = 0; i < 800 && K.state.phase === 'slide'; i++) { const a = K.state.x; await new Promise(r => setTimeout(r, 10)); const b = K.state.x; far = Math.max(far, ...a.map((x, j) => Math.abs(x - b[j]))); most = Math.max(most, Math.abs(b[K.state.home] - x0)); } out.smooth = far < 0.2; out.moved = K.state.phase === 'pick' && [...K.state.x].map(x => x.toFixed(1)).sort().join() === '-0.2,0.0,0.2';
          C.scene.updateMatrixWorld(); C.draw(C.scene, C.camera); const r = C.renderer.info.render; out.draw = [r.triangles, r.calls]; const v = C.board.root.position.clone().set(K.state.x[K.state.home], 0.85, 0.03); out.near = K.near(v)?.i === K.state.home; v.project(C.camera); out.at = [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; return out; });
        await t.page.mouse.click(...cu.at); const cu2 = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.play.games.cups, until = async (f) => { for (let i = 0; i < 800 && !f(); i++) await new Promise(r => setTimeout(r, 25)); return !!f(); }, saved = () => JSON.parse(localStorage.getItem('chess:secret')).cups, out = {}; await until(() => /Found/.test(C.ui.model.title)); out.found = [K.state.round, saved().best].join(); K.round = 9; K.hide(); await until(() => K.state.phase === 'pick'); K.press((K.state.home + 1) % 3); await until(() => /Not That/.test(C.ui.model.title)); out.miss = [K.state.round, saved().best, saved().plays].join(); C.play.menu(); out.back = C.board.root.visible; return out; });
        cu.smooth && cu.moved && cu.near && cu2.found === '2,1' && cu2.miss === '1,1,1' && cu2.back && cu.draw[0] <= CHESS_BUDGET.tris && cu.draw[1] <= CHESS_BUDGET.calls ? ok(`Cups: the gear can be followed, a tap finds it, a miss ends the run, best kept (${Math.round(cu.draw[0] / 1000)}k tris, ${cu.draw[1]} draws)`) : fail(`${name}: cups ${JSON.stringify([cu, cu2])}`);
        await begin(820, 1180); await tapKey(); await t.page.click('#card button >> text=Four In A Row'); await until(() => window.__chess.play.games.four.on); ok('upright, the key in the little window works too');
        // in the headset: point at the key and pull the trigger, then push a column with a fingertip
        const vr = await t.page.evaluate(async () => {
          const C = window.__chess, K = C.control, h = K.hands[1], F = C.play.games.four, V = C.camera.position.constructor, until = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); }, real = K.update; C.leave(); C.begin('vr'); await new Promise(r => setTimeout(r, 500)); K.update = () => {}; C.play.free(); C.dolly.position.set(0, 0, 0); C.dolly.rotation.set(0, 0, 0); h.aimAt.visible = h.grip.visible = true; h.src = { handedness: 'right', gamepad: { buttons: [] } };
          const point = () => { const o = new V(0.1, 1.1, 0.2), m = h.aimAt.matrix; m.lookAt(o, C.tock.key.localToWorld(new V(0, 0.045, 0)), C.camera.up); m.setPosition(o); h.grip.matrix.copy(m); h.aimAt.matrixWorldNeedsUpdate = h.grip.matrixWorldNeedsUpdate = true; real(); h.aimAt.dispatchEvent({ type: 'selectstart' }); h.aimAt.dispatchEvent({ type: 'selectend' }); }, out = {};
          point(); await new Promise(r => setTimeout(r, 1500)); out.busy = !F.on && C.play.view; C.play.menu(); point(); await until(() => C.play.view === 'games'); C.ui.press(1); out.open = await until(() => F.on && F.state.yours);
          h.src.hand = {}; const was = h.fingers.update; h.fingers.update = () => true; h.aimAt.visible = false; const push = (d) => { h.fingers.point.set(0.056, 0.95, -0.0475 + d); real(); }; push(0.04); push(0.01); push(-0.004); await until(() => F.state.grid.filter(Boolean).length); out.col = F.state.grid[24]; h.fingers.update = was; h.src = null; K.update = real; C.leave(); return out; });
        vr.busy === 'free' && vr.open && vr.col === 1 ? ok('headset: pointing at the key opens it from the menu only, a finger drops a disc') : fail(`${name}: headset ${JSON.stringify(vr)}`);
        const m = await t.page.evaluate(async () => { const M = await import(performance.getEntriesByType('resource').find(r => /chess\/fourmind\.js/.test(r.name)).name), g = Array(42).fill(0); g[0] = g[6] = g[12] = 1; const block = M.choose(g, 5); g[1] = g[2] = g[3] = 0; const h = Array(42).fill(0); h[0] = h[1] = h[2] = 2; h[6] = h[12] = h[18] = 1; const slant = Array(42).fill(0); for (const i of [0, 7, 14, 21]) slant[i] = 2; return [block, M.choose(h, 0), M.lines(slant)?.who, M.lines(g)].join(); });
        m === '3,0,2,' ? ok('he blocks when fully wound, always takes a win, and slanted lines count') : fail(`${name}: his play ${m}`);
      } catch (e) { fail(`${name}: ${e.message.split('\n')[0]}`); }
      check(name, t); await t.page.close();
    }

    if (mine('saved progress')) console.log('saved progress');
    if (mine('saved progress')) {
      // chess: the hall's old times become Auto (Night stays Night) with the volumes kept and a backup, and Auto follows the clock
      const out = []; for (const [time, hour] of [['rain', 13], ['sunset', 23], ['night', 13]]) {
        const old = JSON.stringify({ time, clocks: 0, music: 3, rain: 1 }), t = await open(browser, base, `chess/?hour=${hour}`, { seed: { 'chess:schema': '1', 'chess:hall': old } }); await t.page.waitForFunction(() => window.__chess, null, { timeout: 60000 });
        out.push(await t.page.evaluate((old) => { const H = window.__chess.hall; return [H.time, H.shown, H.volume('music'), JSON.parse(localStorage.getItem('chess:backup')).data['chess:hall'] === old].join(' '); }, old)); check('chess hall', t); await t.page.close();
      }
      out.join() === 'auto day 3 true,auto night 3 true,night night 3 true' ? ok('chess: old times of day become Auto, Night stays, Auto follows the clock') : fail(`chess hall: ${out}`);
    }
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
