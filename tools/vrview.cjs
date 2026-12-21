// Headset-view preview for Kaiju Stomp: renders what one eye sees on a Quest 3S
// (about 96 x 90 degrees per eye) from a VR player's eye height, with the claws
// posed like real controllers. No headset needed.
//
//   python3 -m http.server 8123          (from the repo root)
//   node tools/vrview.cjs out.jpg [monsters] [shots]
//     monsters: comma list, default gronk,zazzra,blizzorak
//     shots:    comma list of up, grab, punch, down (default all four)
//   env: LVL=N claw size of monster level N, SKIN=golden a Trophy Room colour, EYE=1.35 eye height in metres, PX=520 tile size
//
// Writes one grid image: a row per monster, a column per shot.
const { chromium } = require('playwright');
const out = process.argv[2] || 'vrview.jpg';
const monsters = (process.argv[3] || 'gronk,zazzra,blizzorak').split(',');
const shots = (process.argv[4] || 'up,look,grab,punch,down').split(',');
const PX = +(process.env.PX || 520);
const cfg = { SKIN: process.env.SKIN || '', EYE: +(process.env.EYE || 1.35), LVL: +(process.env.LVL || 1), monsters, shots };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  p.on('console', (m) => { if (['error','log'].includes(m.type())) console.log('PAGE', m.text()); });
  await p.goto('http://localhost:8123/stomp/?sb=1&touch=0');
  await p.waitForFunction(() => window.__kaiju);
  await p.waitForTimeout(1200); // What's New pops up on a fresh browser: close it like a player would
  const news = p.locator('.wn-go'); if (await news.isVisible()) await news.click();
  await p.click('#btnDesk');
  await p.waitForTimeout(1500);
  const tiles = await p.evaluate(async (cfg) => {
    const THREE = await import('/stomp/lib/three.module.js');
    const K = window.__kaiju, { renderer, scene, dolly, rig, hands, thrower } = K;
    renderer.setAnimationLoop(null);
    const W = 640, H = 600; // one eye: ~96 deg wide, ~90 deg tall
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    const cam = new THREE.PerspectiveCamera(90, W / H, 0.02, 150);
    dolly.add(cam);
    const E = (x, y, z, o = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
    const right = () => hands.find((h) => h.side === 'right') || hands[0];
    const left = () => hands.find((h) => h.side === 'left') || hands[1];
    // controller grip poses, dolly-local metres (y = height above the floor), [x, y, z, pitch, yaw, roll]
    const eye = cfg.EYE;
    const POSES = {
      up:    { pitch: -0.6, R: [0.16, eye - 0.4, -0.32, 0.3, 0.2, 0.3], L: [-0.16, eye - 0.4, -0.32, 0.3, -0.2, -0.3], sq: 0 },
      punch: { pitch: -0.3, R: [0.06, eye - 0.22, -0.58, 0.15, 0.05, 0.1], L: [-0.24, eye - 0.5, -0.2, 0.9, -0.3, -0.5], sq: 1 },
      grab:  { pitch: -0.55, R: [0.14, eye - 0.38, -0.36, 0.25, 0.3, 0.6], L: [-0.24, eye - 0.62, -0.18, 0.2, -0.2, -0.3], sq: 1, car: true },
      look:  { pitch: -0.35, R: [0.02, eye - 0.2, -0.27, 0.5, 1.0, 0.9], L: [-0.24, eye - 0.62, -0.18, 0.2, -0.2, -0.3], sq: 0 },
      down:  { pitch: -1.15, R: [0.24, eye - 0.62, -0.18, 0.2, 0.2, 0.3], L: [-0.24, eye - 0.62, -0.18, 0.2, -0.2, -0.3], sq: 0 },
    };
    function place(h, a) {
      h.grip.visible = true; h.grip.matrixAutoUpdate = true; h.ready = true; h.active = true;
      h.grip.position.set(a[0], a[1], a[2]);
      h.grip.quaternion.copy(E(a[3], a[4], a[5]));
    }
    if (cfg.SKIN) K.Trophies.equip.skin = cfg.SKIN;
    const res = [];
    for (const id of cfg.monsters) {
      K.setMonster(id);
      for (const shot of cfg.shots) {
        const P = POSES[shot];
        thrower.reset();
        for (const h of hands) { if (h.deskClaw) h.deskClaw.visible = false; if (h.xrClaw) h.xrClaw.visible = true; }
        place(right(), P.R); place(left(), P.L);
        cam.position.set(0, eye, 0); cam.quaternion.copy(E(P.pitch, 0, 0));
        const lc = left().xrClaw; if (lc && K.wrist.parent !== lc) { lc.add(K.wrist); K.wrist.scale.x = -1; } K.wrist.visible = true;
        const S = dolly.scale.x, cs = Math.min(1.4, 1 + (cfg.LVL - 1) * 0.03); // levelup.js claw growth
        for (const h of hands) { const c = h.xrClaw; c.scale.set((h.side === 'left' ? -1 : 1) * cs, cs, cs); if (c.userData.pose) c.userData.pose(1, h === right() && P.car ? 1 : 0, shot === 'punch' && h === right() ? 1 : 0); }
        dolly.updateMatrixWorld(true);
        const head = new THREE.Vector3(), hq = new THREE.Quaternion();
        for (let i = 0; i < 90; i++) {
          cam.getWorldPosition(head); cam.getWorldQuaternion(hq);
          const yaw = new THREE.Euler().setFromQuaternion(hq, 'YXZ').y;
          rig.update(1 / 60, { head, yaw, ground: dolly.position.y, unit: S, stand: eye, eye, beat: -1 });
        }
        if (P.car) { // put a car under the right claw and squeeze: the real grab code picks it up
          const h = right(); h.xrClaw.userData.tip.getWorldPosition(h.world);
          const c = K.cars.find((c) => c.alive && !c.bus) || K.cars[0];
          c.p.set(h.world.x, dolly.position.y, h.world.z - 0.05 * S);
          for (let i = 0; i < 20; i++) { h.xrClaw.userData.tip.getWorldPosition(h.world); thrower.update(1 / 60, i / 60, true, (x) => (x === h ? 1 : 0)); }
          if (!thrower.holding) console.log('car grab failed');
          scene.traverse((o) => { if (o.isInstancedMesh) o.instanceMatrix.needsUpdate = true; });
        }
        scene.updateMatrixWorld(true);
        renderer.render(scene, cam);
        res.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
      }
    }
    return res;
  }, cfg);
  // lay the tiles out in a grid with labels
  const cols = shots.length;
  const html = `<body style="margin:0;background:#111;font:bold 18px sans-serif;color:#fff">
    <div style="display:grid;grid-template-columns:repeat(${cols},${PX}px);gap:4px;padding:4px">
    ${tiles.map((t, i) => `<div style="position:relative"><img src="${t}" style="width:${PX}px;display:block">
      <div style="position:absolute;left:8px;top:6px;text-shadow:0 0 4px #000">${monsters[Math.floor(i / cols)].toUpperCase()} · ${shots[i % cols]}</div></div>`).join('')}
    </div></body>`;
  const q = await b.newPage({ viewport: { width: cols * (PX + 4) + 4, height: 400 }, deviceScaleFactor: 1 });
  await q.setContent(html);
  await q.waitForTimeout(300);
  await q.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 });
  await b.close();
})();
