// Takes the pictures on Xeno's Help cards, in the game itself. Run it again when the look of things changes:
//   node tools/xenohelp.cjs [card,card,...]      writes xeno/help/<card>.webp (needs Playwright, like smoke.cjs)
// Only the two small sizes are ever shown, so a card never gives away what Xeno grows into.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'xeno/help'), W = 800, H = 480, only = process.argv[2]?.split(',');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp' };
// In each shot: run(seconds, until) plays the game, near(name) brings a station beside him, hand(i, p, squeeze) puts a hand at p, cam(from, to, fov) is where the picture is taken from.
const SHOTS = {
  egg: ['?egg=1', () => { const m = X.egg.mid; hand(0, V(m.x - 0.14, m.y + 0.02, m.z + 0.12)); hand(1, V(m.x + 0.15, m.y + 0.02, m.z + 0.1)); run(1.6); cam(V(0.25, m.y + 0.28, m.z + 0.85), m, 38); }],
  pet: ['?stage=1', () => { home(); const p = V(); run(1.6, () => { p.copy(X.rig.head); p.y += X.rig.size * 0.3; p.x += 0.02 + Math.sin(X.t * 5) * 0.03; p.z += 0.02; hand(0, p); }); face(0.62, 0.35, 0.1, 34); }],
  feed: ['?stage=2', () => { home(); const o = X.things.items.find(o => o.food === 'gold'), a = X.rig.yaw + 0.5, p = X.rig.mouth.clone().add(V(Math.sin(a) * 0.24, -0.02, Math.cos(a) * 0.24)); X.rig.want.mouth = 0.5; hand(0, p, 0.7); run(0.5); put(o, X.hands.list[0].tip, 1); face(1.15, -0.45, 0.1, 36, -0.04); }],
  play: ['?stage=2', () => { home(); near('play'); const o = X.things.orb; hand(0, o.pos.clone()); run(0.3); sq(0, 1); run(0.3); run(0.7, () => hand(0, X.hands.list[0].tip.clone().lerp(V(0.3, 1.18, -0.42), 0.12), 1)); cam(V(-0.5, 1.25, 0.25), X.rig.head.clone().lerp(o.pos, 0.55), 48); }],
  crystal: ['?stage=2', () => { home(); const m = X.rig.bones[X.rig.I.tail5].children.find(c => c.isMesh), t = V(), r = X.rig; X.data.light = { food: 'blue', left: 0.34 }; run(1); m.visible = true; m.scale.setScalar(r.anatomy.R * 0.55); m.material.color.set(0x4db8ff); m.material.emissiveIntensity = 0.9; m.getWorldPosition(t); t.lerp(r.head, 0.45); cam(V(t.x - 1.15, t.y + 0.35, t.z - 0.15), t, 44); }],
  dig: ['?stage=2', () => { home(); run(2); for (const o of X.things.items.filter(o => o.kind === 'crystal')) X.things.remove(o); const o = X.things.bury(X.rig.head.clone(), 0xffb52e); run(3); X.things.rub(o, new T.Ray(X.camera.position.clone(), o.pos.clone().sub(X.camera.position).normalize()), 7); hand(0, o.pos.clone().add(V(-0.13, 0.05, 0.07))); run(0.3); X.rig.want.lids = 1; const m = o.pos.clone().lerp(X.rig.head, 0.38); cam(V(m.x + 0.02, m.y + 0.1, m.z + 0.5), m, 46); }],
  days: ['?stage=2', () => { home(); X.hint.mesh.visible = false; run(1); cam(V(-0.15, 1.15, 0.55), V(0, 0.92, X.dais.z), 42); }, '?stage=1'],
  maker: ['?stage=2&maker=1', () => { home(); near('make'); X.maker.choose(1); run(2.2); const b = X.maker.bowl, h = X.rig.head, f = V(b.x * 0.5 - 0.12, b.y + 0.35, b.z + 0.95); X.maker.face(1, f); run(0.3); cam(f, V((b.x + h.x) / 2 + 0.04, b.y + 0.14, (b.z + h.z) / 2), 50); }],
  wear: ['?stage=2&maker=1', () => { for (const [id, slot] of [['cap', 'hat'], ['scarf', 'neck']]) { X.own.s.items.push(id); X.own.s.worn[slot] = id; X.wear.add(CATALOG.find(i => i.id === id)); } home(); run(2); face(1.15, 0.45, 0.1, 36); }],
  wish: ['?stage=2', () => { home(); run(0.5); X.mind.cheer('howl'); run(1.1); face(1.2, -0.5, 0.05, 38); }],
  come: ['?stage=2&days=5', () => { home(); const m = X.rig.mouth, p = V(m.x + 0.02, m.y - 0.05, m.z + 0.27); hand(0, p); run(2.2); const h = X.rig.head.clone().lerp(p, 0.45); cam(V(h.x - 0.8, h.y + 0.25, h.z + 0.35), h, 46); }],
  nap: ['?stage=2&days=6', () => { home(); X.mind.set('doze'); const p = V(); run(3.2, () => { p.copy(X.rig.head).add(V(0.03, X.rig.size * 0.33, -0.02)); hand(0, p); }); face(0.85, 0, 0.42, 42, -0.03); }],
  disc: ['?stage=2&maker=1', () => { home(); near('play'); const o = X.things.items.find(o => o.toy === 'disc'); hand(0, o.pos.clone()); run(0.3); sq(0, 1); run(0.3); run(0.7, () => hand(0, X.hands.list[0].tip.clone().lerp(V(0.26, 1.14, -0.42), 0.12), 1)); cam(V(-0.5, 1.25, 0.25), X.rig.head.clone().lerp(o.pos, 0.55), 48); }],
  ribbon: ['?stage=2&maker=1', () => { home(); near('play'); const o = X.ribbon.item, q = o.pos.clone(); hand(0, q); run(0.3); sq(0, 1); run(0.3); run(4, () => { q.lerp(V(0.12, 1.02, -0.06), 0.08); hand(0, q); return X.ribbon.phase === 'pull' && X.ribbon.charge > 0.35; }); const m = X.rig.head.clone().lerp(q, 0.45); cam(V(m.x - 1.05, m.y + 0.3, m.z + 0.45), m, 46); }],
  wand: ['?stage=2&maker=1', () => { home(); near('play'); const o = X.wand.item, q = o.pos.clone(), h = X.hands.list[0], to = V(-0.55, 0, -2.3); hand(0, q); run(0.3); sq(0, 1); run(0.2); h.see = (dt) => { q.lerp(V(0.3, 1.1, -0.35), 0.1); h.reach(q, 1, dt); h.dir.copy(to).sub(q).normalize(); }; run(12, () => X.wand.phase === 'pounce'); run(2, () => X.wand.phase === 'got'); to.set(0.55, 0, -2.15); run(3, () => X.wand.phase === 'hunt' && X.rig.want.drop > 0.05); run(0.25); cam(V(-0.35, 0.95, -3.3), V(0.3, 0.42, -1.6), 46); }],
};
(async () => {
  fs.mkdirSync(out, { recursive: true }); const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }); await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), todo = Object.entries(SHOTS).filter(([k]) => !only || only.includes(k));
  const join = async (a, b) => { // two sizes side by side
    const p = await browser.newPage(), u = await p.evaluate(async ([a, b, W, H]) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); for (const [i, s] of [a, b].entries()) { const m = new Image(); m.src = s; await m.decode(); g.drawImage(m, W / 4, 0, W / 2, H, i * W / 2, 0, W / 2, H); } g.fillStyle = '#4dffd2'; g.fillRect(W / 2 - 3, 0, 6, H); return c.toDataURL('image/webp', 0.82); }, [a, b, W, H]); await p.close(); return u;
  };
  await Promise.all([0, 1, 2].map(async () => { for (let s; (s = todo.shift());) {
    const [name, [url, fn, before]] = s; const shoot = async (url) => { const p = await browser.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => console.log(name, 'ERROR', e.message)); await p.goto(`http://localhost:${srv.address().port}/xeno/${url}`); await p.waitForFunction(() => window.__xeno?.ready, null, { timeout: 90000 });
    const u = await p.evaluate(async ([src, W, H]) => {
      const { CATALOG } = await import('./own.js'), X = window.__xeno, T = X.THREE, V = (x, y, z) => new T.Vector3(x, y, z), c = new T.PerspectiveCamera(40, W / H, 0.03, 400); X.renderer.setAnimationLoop(null); X.t = 0; X.hint.want = X.hint.flash = () => {};
      const run = (s, f) => { for (let i = 0; i < s * 60; i++) { X.t += 1 / 60; if (f?.()) return; X.step(1 / 60); } }, sqz = [0, 0], sq = (i, k) => { sqz[i] = k; }, hand = (i, at, k) => { if (k !== undefined) sqz[i] = k; at = at.clone(); X.hands.list[i].see = (dt) => X.hands.list[i].reach(at, sqz[i], dt); };
      for (const h of X.hands.list) h.see = () => { h.on = h.mesh.visible = false; }; const home = () => run(12, () => X.state === 'home'), cam = (from, to, fov) => { c.position.copy(from); c.lookAt(to); c.fov = fov; c.updateProjectionMatrix(); };
      const near = (n) => { X.stations.go(n, true); run(0.8); }; // a station beside him
      const face = (d, side, up, fov, low = 0) => { const h = X.rig.head, a = X.rig.yaw + side; cam(V(h.x + Math.sin(a) * d, h.y + up * d, h.z + Math.cos(a) * d), V(h.x, h.y - X.rig.size * 0.12 + low, h.z), fov); }; // from in front of its face, a little to one side
      const put = (o, at, k) => { o.mesh.visible = true; X.scene.attach(o.mesh); o.mesh.position.copy(at); o.mesh.scale.multiplyScalar(k); }; // for the picture only
      X.start('vr'); X.camera.position.set(0, 1.3, 0); X.panel.show(false); eval('(' + src + ')')(); X.hint.mesh.visible = X.panel.group.visible = X.stations.names.visible = false; X.renderer.setPixelRatio(1); X.renderer.setSize(W, H); X.renderer.render(X.scene, c); return X.renderer.domElement.toDataURL('image/webp', 0.82);
    }, [fn.toString(), W, H]);
    await p.close(); return u; };
    let u = await shoot(url); if (before) u = await join(await shoot(before), u); const buf = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, name + '.webp'), buf); console.log(name, Math.round(buf.length / 1024) + ' KB');
  } }));
  await browser.close(); srv.close();
})();
