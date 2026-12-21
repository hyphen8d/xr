// KAIJU STOMP: the Trophy Room inside the headset. After a city falls, push a claw through the
// Trophy Room button (afterwin.js) and this board floats in front of you: poke a trophy to wear it,
// poke it again to take it off, poke Close to go back. Same trophies as the menu page (trophies.js).
//
//   const tv = createTrophyBoard({ scene, camera, font, unlocks, trophies, mechs, onChange })
//   tv.open() / tv.close() / tv.isOpen
//   tv.update({ on, s, hands })   every frame; `on` false closes it
import * as THREE from 'three';

const W = 1240, H = 920, WIDE = 0.64;       // canvas pixels, and the board's width in metres (times monster scale)
const DIST = 0.46, DROP = 0.14;             // metres in front of the eyes, and below them
const ROWS = [['trail', 'Claw Trails'], ['hat', 'Hats and Horns'], ['skin', 'Monster Colors']];
const COLS = 7, CW = 162, CH = 150, X0 = 32, Y0 = 158, ROW_H = 206;
const CLOSE = { x: W - 250, y: 24, w: 220, h: 84, close: true };

export function createTrophyBoard({ scene, camera, font, unlocks, trophies, mechs, onChange }) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  board.renderOrder = 1004; board.visible = false; scene.add(board);
  // the board draws over your claws, so a dot shows where each one points
  const dotGeo = new THREE.CircleGeometry(0.014, 20);
  const dots = [0, 1].map(() => {
    const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
    d.renderOrder = 1005; d.visible = false; board.add(d); return d;
  });
  const cells = [];
  ROWS.forEach(([kind], r) => unlocks.filter(u => u.kind === kind).slice(0, COLS).forEach((u, i) => cells.push({ x: X0 + i * (CW + 7), y: Y0 + r * ROW_H, w: CW, h: CH, u })));
  cells.push(CLOSE);
  const prev = [1, 1], at = new THREE.Vector3(), eye = new THREE.Vector3(), fwd = new THREE.Vector3(), loc = new THREE.Vector3();
  let open = false, wait = 0, hot = null;

  function box(g, c, fill, edge = '#222', lw = 7) {
    g.fillStyle = fill; g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 24); g.fill(); g.lineWidth = lw; g.strokeStyle = edge; g.stroke();
  }
  function fit(g, text, x, y, max, size) {
    let fs = size; g.font = `900 ${fs}px ${font}`;
    while (g.measureText(text).width > max && fs > 14) { fs -= 1; g.font = `900 ${fs}px ${font}`; }
    g.fillText(text, x, y);
  }
  function draw() {
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    box(g, { x: 6, y: 6, w: W - 12, h: H - 12 }, '#2a2350', '#222', 12);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd23f';
    fit(g, `🏆 Trophy Room · Lv ${trophies.level()}`, 36, 68, 900, 64);
    box(g, CLOSE, hot === CLOSE ? '#ffffff' : '#ff7b6b'); g.fillStyle = '#222'; g.textAlign = 'center'; fit(g, '✖ Close', CLOSE.x + CLOSE.w / 2, CLOSE.y + CLOSE.h / 2 + 3, 180, 44);
    ROWS.forEach(([, name], r) => { g.textAlign = 'left'; g.fillStyle = '#fff'; fit(g, name, X0 + 4, Y0 + r * ROW_H - 24, 600, 34); });
    for (const c of cells) {
      if (!c.u) continue;
      const has = trophies.unlocked(c.u), on = has && trophies.equip[c.u.kind] === c.u.id;
      box(g, c, on ? '#ffd23f' : has ? '#fff8e8' : '#5c5870', hot === c ? '#ffffff' : '#222', hot === c ? 12 : 7);
      g.textAlign = 'center'; g.fillStyle = '#222';
      g.globalAlpha = has ? 1 : 0.35; g.font = `62px ${font}`; g.fillText(c.u.icon, c.x + CW / 2, c.y + 52); g.globalAlpha = 1;
      g.fillStyle = has ? '#222' : '#cfcbe0';
      fit(g, c.u.name, c.x + CW / 2, c.y + 100, CW - 16, 25);
      fit(g, on ? 'Wearing It' : has ? 'Poke to Wear' : `🔒 Lv ${c.u.level}`, c.x + CW / 2, c.y + 128, CW - 16, 20);
    }
    g.textAlign = 'left'; g.fillStyle = '#fff'; fit(g, 'Mech Gears', X0 + 4, 780, 400, 34);
    mechs().forEach((m, i) => {
      const c = { x: X0 + i * 396, y: 804, w: 382, h: 84 };
      box(g, c, m.beaten ? '#fff8e8' : '#5c5870'); g.textAlign = 'center'; g.fillStyle = m.beaten ? '#222' : '#cfcbe0';
      fit(g, m.beaten ? `⚙️ ${m.name} ×${m.beaten}` : '🔒 ???', c.x + c.w / 2, c.y + c.h / 2 + 3, c.w - 30, 36);
    });
    tex.needsUpdate = true;
  }
  function place(s) {
    camera.getWorldPosition(eye); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); at.copy(eye);
    board.position.copy(eye).addScaledVector(fwd, DIST * s); board.position.y -= DROP * s;
    board.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0); board.scale.setScalar(WIDE * s);
    prev[0] = prev[1] = -1; // a claw has to come out in front before it can poke
  }
  const api = {
    get isOpen() { return open; },
    cells, board, W, H, // for tests
    open(s) { open = true; hot = null; wait = 0.3; board.visible = true; place(s); draw(); },
    close() { open = false; board.visible = false; },
    update(dt, { on, s, hands }) {
      if (!open) return;
      if (!on) { api.close(); return; }
      wait -= dt;
      camera.getWorldPosition(eye); if (Math.hypot(eye.x - at.x, eye.z - at.z) > 0.35 * s) place(s); // walked off: it comes along
      board.updateMatrixWorld(true);
      let over = null, hit = null;
      hands.forEach((h, i) => {
        dots[i].visible = false;
        if (!h.active) { prev[i] = -1; return; }
        loc.copy(h.world); board.worldToLocal(loc);
        const px = (loc.x + 0.5) * W, py = (0.5 - loc.y * W / H) * H;
        const inside = px > 0 && px < W && py > 0 && py < H;
        if (inside && loc.z < 0.3 && loc.z > -0.15) {
          dots[i].visible = true; dots[i].position.set(loc.x, loc.y, 0.001);
          const c = cells.find(c => px > c.x && px < c.x + c.w && py > c.y && py < c.y + c.h) || null;
          if (c) over = c;
          if (c && prev[i] > 0 && loc.z <= 0 && wait <= 0) hit = c;
        }
        prev[i] = loc.z;
      });
      if (over !== hot) { hot = over; draw(); }
      if (!hit) return;
      wait = 0.35;
      if (hit.close) { api.close(); return; }
      const u = hit.u; if (!trophies.unlocked(u)) return;
      trophies.wear(u.kind, trophies.equip[u.kind] === u.id ? null : u.id);
      onChange(u.kind); draw();
    },
  };
  return api;
}
