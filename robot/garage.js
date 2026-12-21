// The Garage: where Colson spends the bolts he grabs on his runs. Bolts from every escape go into the
// bank (saved), and the Garage shop sells paint, stripe colours, antennas, stickers and parts for his robot
// hands (looks.js). Tap an item to try it on (his own hands and the turntable show it right away), then
// Buy. Owned items are worn with one tap. RUN! starts the next run wearing the new look.
//
// One 3D shop board (a canvas texture) works everywhere: in the headset you point a controller and pull the
// trigger; on a screen you tap or click it. It sits in its own little garage room, far behind the start.
//
//   const garage = createGarage({ renderer, scene, camera, dolly, body, sfx, rumble, onRun, onMenu });
//   garage.bank(n)        add a run's bolts to the bank (saved unless a test flag is on)
//   garage.open('vr' | 'screen') / garage.close() / garage.isOpen / garage.update(dt) every frame
// Test flag: ?bolts=N starts with N bolts to spend (nothing is saved).
import * as THREE from 'three';
import { Save } from './save.js';
import { SLOTS, ITEMS, DEFAULT_WEAR, FREE, stickerShape } from './looks.js';

const Q = new URLSearchParams(location.search);
const W = 1024, H = 700, PW = 2.0, PH = PW * H / W; // board canvas pixels and size in metres
const GP = new THREE.Vector3(0, 0, 140); // the garage room, well behind the start (out past the fog)
const FONT = '"Lilita One", "Arial Black", Arial, sans-serif';

// the saved Garage: what he owns and what he wears (anything broken falls back to the free items)
function loadGarage() {
  const d = Save.json('garage', null) || {};
  const owned = new Set([...FREE, ...(Array.isArray(d.owned) ? d.owned.filter(id => ITEMS[id]) : [])]);
  const wear = { ...DEFAULT_WEAR };
  for (const s of SLOTS) { const id = d.wear?.[s.id]; if (ITEMS[id]?.slot === s.id && owned.has(id)) wear[s.id] = id; }
  return { owned, wear };
}
// what the robot wears right now (main.js gives it to createBody)
export function loadWear() { return loadGarage().wear; }

export function createGarage({ renderer, scene, camera, dolly, body, sfx, rumble = () => {}, onRun = () => {}, onMenu = () => {} }) {
  const saved = loadGarage();
  const owned = saved.owned, wear = saved.wear;
  let bolts = Q.has('bolts') ? Math.max(0, +Q.get('bolts') || 0) : Save.num('bolts');
  let shown = bolts, earned = 0;
  const store = () => { Save.set('bolts', bolts); Save.set('garage', { owned: [...owned].filter(id => !FREE.includes(id)), wear }); };

  // ------------------------------------------------------------ the room
  const room = new THREE.Group(); room.visible = false; scene.add(room);
  const lam = (color) => new THREE.MeshLambertMaterial({ color });
  // its own lights: the junkyard (and its lights) is hidden while the Garage is open
  room.add(new THREE.HemisphereLight(0xfff1dc, 0x4a4038, 1.7));
  const lamp = new THREE.DirectionalLight(0xffffff, 1.6); lamp.position.set(1.5, 3, 2); room.add(lamp, lamp.target);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 7), new THREE.MeshLambertMaterial({ color: 0x3f6f9a, side: THREE.BackSide, fog: false }));
  walls.position.y = 1.7; room.add(walls);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshLambertMaterial({ color: 0x3a414c, fog: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; room.add(floor);
  // the board on a big frame, and a hazard stripe along the floor in front of it
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const board = new THREE.Group(); room.add(board);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: tex, fog: false })); panel.position.z = 0.03; board.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.14, PH + 0.14, 0.05), new THREE.MeshLambertMaterial({ color: 0x222831, fog: false })); board.add(frame);
  // turntable with his two hands standing on it, turning slowly
  const table = new THREE.Group(); room.add(table);
  const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.9, 20), new THREE.MeshLambertMaterial({ color: 0xff7a1a, fog: false })); bench.position.y = 0.45; table.add(bench);
  const spin = new THREE.Group(); spin.position.y = 0.92; table.add(spin);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24), new THREE.MeshLambertMaterial({ color: 0x2b3440, fog: false })); spin.add(plate);
  const show = [0, 1].map(i => { const m = new THREE.Mesh(body.hands[i].geometry, body.hands[i].material); m.scale.setScalar(1.5); m.rotation.set(Math.PI / 2 - 0.35, 0, i ? 0.3 : -0.3); m.position.set(i ? -0.13 : 0.13, 0.55, 0); spin.add(m); return m; });

  // controller pointers (VR): point and pull the trigger to pick (read straight off the trigger every frame,
  // so it picks the moment the trigger goes down; a trigger already held when the Garage opens must be let go first)
  const rays = [0, 1].map(i => {
    const c = renderer.xr.getController(i);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 5).translate(0, 0.5, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5ff2ff, transparent: true, opacity: 0.8, fog: false }));
    line.visible = false; c.add(line);
    return { c, line };
  });

  // ------------------------------------------------------------ the shop board
  let tab = 0, sel = null, hover = null, msg = '', msgT = 0, open = false, mode = 'screen';
  const hits = [null, null], trig = [true, true];
  let rects = [];
  const tried = () => sel && !owned.has(sel) ? { ...wear, [ITEMS[sel].slot]: sel } : wear;
  function hexBolt(x, y, r, fill = '#ffd34a', hole = '#1b2230') {
    g.fillStyle = fill; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3)); g.closePath(); g.fill();
    g.fillStyle = hole; g.beginPath(); g.arc(x, y, r * 0.4, 0, 7); g.fill();
  }
  function pill(x, y, w, h, fill, stroke = '#222', lw = 6, r = h / 2) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } }
  function text(s, x, y, size, color, align = 'center', stroke = 0) {
    g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    if (stroke) { g.lineWidth = stroke; g.strokeStyle = '#222'; g.lineJoin = 'round'; g.strokeText(s, x, y); }
    g.fillStyle = color; g.fillText(s, x, y);
  }
  // a little picture of each item
  function icon(it, x, y) {
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (it.hex != null) { g.beginPath(); g.arc(x, y, 40, 0, 7); g.fillStyle = hex(it.hex); g.fill(); g.lineWidth = 6; g.strokeStyle = '#222'; g.stroke(); g.beginPath(); g.arc(x - 13, y - 13, 10, 0, 7); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill(); return; }
    if (it.id.endsWith('-none')) { g.lineWidth = 7; g.strokeStyle = '#b8b0a4'; g.beginPath(); g.arc(x, y, 32, 0, 7); g.moveTo(x - 22, y + 22); g.lineTo(x + 22, y - 22); g.stroke(); return; }
    const S = it.slot;
    if (S === 'sticker') {
      const pts = stickerShape(it.id).getPoints(12);
      const path = (k) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(x + p.x * k, y - p.y * k) : g.moveTo(x + p.x * k, y - p.y * k)); g.closePath(); };
      path(88); g.fillStyle = '#1b2230'; g.fill(); path(74);
      g.fillStyle = { 's-star': '#ffd34a', 's-zap': '#5ff2ff', 's-flame': '#ff6a1a', 's-heart': '#ff3b30', 's-crown': '#ffd34a', 's-smile': '#ffd34a' }[it.id]; g.fill();
      if (it.id === 's-smile') { g.fillStyle = '#1b2230'; g.beginPath(); g.arc(x - 11, y - 8, 5, 0, 7); g.arc(x + 11, y - 8, 5, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#1b2230'; g.beginPath(); g.arc(x, y + 2, 15, 0.3, Math.PI - 0.3); g.stroke(); }
      return;
    }
    g.lineWidth = 6; g.strokeStyle = '#222';
    const ball = (bx, by, r, c) => { g.beginPath(); g.arc(bx, by, r, 0, 7); g.fillStyle = c; g.fill(); g.stroke(); };
    const stick = (x1, y1, x2, y2) => { g.lineWidth = 7; g.strokeStyle = '#7d8896'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#222'; };
    if (S === 'antenna') {
      pill(x - 22, y + 26, 44, 16, '#2b3440', '#222', 4, 6);
      if (it.id === 'a-ball') { stick(x, y + 26, x, y - 18); ball(x, y - 26, 14, '#ff3b30'); }
      else if (it.id === 'a-zap') { stick(x, y + 26, x, y + 12); g.beginPath(); [[6, -40], [-14, -6], [2, -6], [-6, 14], [16, -18], [0, -18]].forEach(([a, b], i) => i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b)); g.closePath(); g.fillStyle = '#ffd34a'; g.fill(); g.stroke(); }
      else if (it.id === 'a-spring') { g.lineWidth = 5; g.strokeStyle = '#7d8896'; g.beginPath(); for (let k = 0; k <= 60; k++) { const yy = y + 26 - k * 0.8; g.lineTo(x + Math.sin(k * 0.6) * 9, yy); } g.stroke(); g.strokeStyle = '#222'; g.lineWidth = 6; ball(x, y - 30, 12, '#ff7a1a'); }
      else if (it.id === 'a-dish') { stick(x, y + 26, x, y - 4); g.beginPath(); g.arc(x, y - 22, 30, 0.2, Math.PI - 0.2); g.closePath(); g.fillStyle = '#eef2f6'; g.fill(); g.stroke(); ball(x, y - 30, 7, '#ff3b30'); }
      else if (it.id === 'a-twin') { stick(x - 4, y + 26, x - 18, y - 22); stick(x + 4, y + 26, x + 18, y - 22); ball(x - 19, y - 28, 11, '#5ff2ff'); ball(x + 19, y - 28, 11, '#5aff8a'); }
      return;
    }
    // parts: a forearm with the part on it
    pill(x - 46, y - 14, 92, 34, '#eef2f6', '#222', 5, 14);
    if (it.id === 'x-fins') { g.fillStyle = '#ff7a1a'; for (const [dx, k] of [[-10, 1], [22, 0.75]]) { g.beginPath(); g.moveTo(x + dx - 24 * k, y - 14); g.lineTo(x + dx + 14 * k, y - 14); g.lineTo(x + dx + 4 * k, y - 46 * k); g.closePath(); g.fill(); g.stroke(); } }
    else if (it.id === 'x-spikes') { g.fillStyle = '#a9b4c0'; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x + k * 28 - 11, y - 14); g.lineTo(x + k * 28 + 11, y - 14); g.lineTo(x + k * 28, y - 44); g.closePath(); g.fill(); g.stroke(); } }
    else if (it.id === 'x-armor') { for (let k = -1; k <= 1; k++) pill(x + k * 28 - 13, y - 24, 26, 30, k ? '#eef2f6' : '#ff7a1a', '#222', 5, 6); }
    else if (it.id === 'x-jets') { pill(x + 26, y - 22, 20, 50, '#2b3440', '#222', 5, 6); for (const k of [-1, 1]) { pill(x + 44, y + k * 10 - 7, 24, 14, '#a9b4c0', '#222', 4, 5); } g.fillStyle = '#5ff2ff'; g.fillRect(x + 66, y - 15, 6, 30); }
  }

  function draw() {
    rects = [];
    g.clearRect(0, 0, W, H);
    pill(6, 6, W - 12, H - 12, '#fff8e8', '#222', 10, 40);
    text('GARAGE', 40, 62, 70, '#ff7a1a', 'left', 12);
    // the bank
    const bank = String(Math.round(shown));
    g.font = `52px ${FONT}`; const bw = Math.max(200, g.measureText(bank).width + 110);
    pill(W - 36 - bw, 26, bw, 72, '#1b2230', '#ffd34a', 6);
    hexBolt(W - 36 - bw + 46, 62, 24); text(bank, W - 36 - bw / 2 + 28, 64, 52, '#ffd34a');
    if (earned > 0) text(`+${earned}`, W - 52 - bw, 62, 44, '#3ad06a', 'right', 8);
    // tabs
    const tw = (W - 60 - 4 * 10) / 5;
    SLOTS.forEach((s, i) => {
      const x = 30 + i * (tw + 10), on = i === tab, hv = hover?.kind === 'tab' && hover.i === i;
      pill(x, 116, tw, 64, on ? '#ff7a1a' : hv ? '#ffe7c4' : '#ffffff', '#222', 6, 22);
      text(s.name, x + tw / 2, 150, 34, on ? '#fff' : '#222', 'center', on ? 6 : 0);
      rects.push({ kind: 'tab', i, x, y: 116, w: tw, h: 64 });
    });
    // items
    const items = SLOTS[tab].items, cw = (W - 60 - 3 * 14) / 4, ch = 178;
    items.forEach((it0, k) => {
      const it = ITEMS[it0.id], x = 30 + (k % 4) * (cw + 14), y = 196 + Math.floor(k / 4) * (ch + 12);
      const isOwned = owned.has(it.id), worn = wear[it.slot] === it.id, isSel = sel === it.id, hv = hover?.kind === 'item' && hover.id === it.id;
      pill(x, y, cw, ch, worn ? '#e2ffe8' : hv ? '#fff1dc' : '#ffffff', isSel ? '#ff7a1a' : worn ? '#2fae55' : '#222', isSel ? 10 : 6, 24);
      icon(it, x + cw / 2, y + 62);
      text(it.name, x + cw / 2, y + 124, it.name.length > 11 ? 27 : 31, '#222');
      if (worn) text('Wearing', x + cw / 2, y + 156, 28, '#2fae55');
      else if (isOwned) text('Owned', x + cw / 2, y + 156, 28, '#6a7a8a');
      else { const p = String(it.price); g.font = `30px ${FONT}`; const pw = g.measureText(p).width; hexBolt(x + cw / 2 - pw / 2 - 6, y + 155, 13, bolts >= it.price ? '#e8a600' : '#c9c1b6', '#fff'); text(p, x + cw / 2 + 14, y + 157, 30, bolts >= it.price ? '#222' : '#a8a09a'); }
      rects.push({ kind: 'item', id: it.id, x, y, w: cw, h: ch });
    });
    // footer: Menu (screen), the Buy button or a message, RUN!
    const fy = 588, fh = 86;
    let fx = 30;
    if (mode === 'screen') { const hv = hover?.kind === 'menu'; pill(fx, fy + 8, 150, fh - 16, hv ? '#ffe7c4' : '#fff', '#222', 6); text('Menu', fx + 75, fy + fh / 2 + 2, 34, '#222'); rects.push({ kind: 'menu', x: fx, y: fy, w: 150, h: fh }); fx += 166; }
    const runW = 300, runX = W - 30 - runW, mid = runX - 16 - fx;
    const it = sel && ITEMS[sel];
    if (it && !owned.has(sel)) {
      const can = bolts >= it.price, hv = hover?.kind === 'buy';
      pill(fx, fy, mid, fh, can ? (hv ? '#ffb04a' : '#ff9a1a') : '#ddd6cc', can ? '#222' : '#a8a09a', 7);
      if (can) { g.font = `44px ${FONT}`; const t = `Buy ${it.name}`, w0 = Math.min(mid - 150, g.measureText(t).width); text(t, fx + 22, fy + fh / 2 + 2, w0 < g.measureText(t).width ? 34 : 44, '#fff', 'left', 8); hexBolt(fx + mid - 112, fy + fh / 2, 20); text(String(it.price), fx + mid - 52, fy + fh / 2 + 2, 40, '#fff', 'center', 7); }
      else text(`Need ${it.price - bolts} More Bolts`, fx + mid / 2, fy + fh / 2 + 2, 38, '#8a8178');
      rects.push({ kind: 'buy', x: fx, y: fy, w: mid, h: fh });
    } else text(msg || (mode === 'vr' ? 'Point And Pull The Trigger' : owned.size > FREE.length ? 'Tap A Part To Wear It' : 'Tap Something To Try It On!'), fx + mid / 2, fy + fh / 2 + 2, 36, msg ? '#2fae55' : '#6a5a4a');
    const hv = hover?.kind === 'run';
    pill(runX, fy - 6, runW, fh + 12, hv ? '#9af09c' : '#7ee081', '#222', 8, 40);
    text('RUN! ▶', runX + runW / 2, fy + fh / 2 + 2, 56, '#fff', 'center', 10);
    rects.push({ kind: 'run', x: runX, y: fy - 6, w: runW, h: fh + 12 });
    tex.needsUpdate = true;
  }
  document.fonts?.ready.then(() => { if (open) draw(); });

  function tryOn() { body.setLook(tried()); }
  function press(r, hand = -1) {
    const buzz = (s, ms) => { if (hand >= 0) rumble(hand, s, ms); };
    if (r.kind === 'tab') { if (tab !== r.i) { tab = r.i; sfx.bolt(0); buzz(0.3, 30); } }
    else if (r.kind === 'item') {
      const it = ITEMS[r.id];
      if (owned.has(it.id)) { sel = null; wear[it.slot] = it.id; store(); msg = `Wearing ${it.name}!`; sfx.bolt(2); buzz(0.4, 40); }
      else { sel = it.id; msg = ''; sfx.bolt(1); buzz(0.3, 30); }
      tryOn();
    } else if (r.kind === 'buy') {
      const it = ITEMS[sel]; if (!it) return;
      if (bolts < it.price) { sfx.bonk(); buzz(0.6, 80); return; }
      bolts -= it.price; shown = bolts; earned = 0; owned.add(it.id); wear[it.slot] = it.id; sel = null; store();
      msg = `You Got ${it.name}!`; sfx.row(); buzz(1, 200); tryOn(); spinKick = 6;
    } else if (r.kind === 'run') { sfx.go(); buzz(0.5, 60); onRun(); return; }
    else if (r.kind === 'menu') { onMenu(); return; }
    draw();
  }
  function rectAt(uv) { if (!uv) return null; const x = uv.x * W, y = (1 - uv.y) * H; return rects.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) || null; }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitBoard = () => ray.intersectObject(panel, false)[0] || null;

  // screen: tap or click the board (a drag is a look, not a tap)
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (open && mode === 'screen') down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  addEventListener('pointerup', (e) => {
    if (!open || mode !== 'screen' || !down || e.pointerId !== down.id) return;
    const far = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14; down = null; if (far) return;
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const r = rectAt(hitBoard()?.uv); if (r) press(r);
  });
  addEventListener('pointermove', (e) => {
    if (!open || mode !== 'screen' || e.pointerType !== 'mouse') return;
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    setHover(rectAt(hitBoard()?.uv), -1);
  });
  function setHover(r, hand) {
    const same = (a, b) => a === b || (a && b && a.kind === b.kind && a.i === b.i && a.id === b.id);
    if (same(r, hover)) return; hover = r; if (r && hand >= 0) rumble(hand, 0.15, 15); draw();
  }

  const saveDolly = { p: new THREE.Vector3(), r: 0 }, head = new THREE.Vector3(), fwd = new THREE.Vector3(), m4 = new THREE.Matrix4();
  let spinKick = 0, countT = 0, hidHands = false, hidden = [];
  function place() {
    // stand him in the middle of the room, facing the board
    dolly.rotation.set(0, 0, 0); dolly.updateMatrixWorld(true);
    dolly.position.set(GP.x - camera.position.x, 0, GP.z - camera.position.z);
    let yaw = 0;
    if (mode === 'vr') { camera.getWorldDirection(fwd); yaw = Math.atan2(-fwd.x, -fwd.z); }
    room.position.copy(GP); room.rotation.y = yaw;
    const eye = mode === 'vr' ? Math.max(0.9, Math.min(1.75, camera.position.y)) : camera.position.y;
    board.position.set(0, mode === 'vr' ? Math.max(0.95, eye - 0.3) : eye, -1.6);
    table.position.set(mode === 'vr' ? 1.25 : 1.55, 0, mode === 'vr' ? -1.1 : -1.9); table.rotation.y = -0.5;
    if (mode === 'screen') fit();
  }
  // on a screen, pull the board back just far enough to fit the whole thing in view
  function fit() {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, h = Math.atan(Math.tan(v) * camera.aspect);
    board.position.x = -0.42; // leave room on the right for the turntable
    const d = Math.max(1.5, (PH / 2 + 0.12) / Math.tan(v), (PW / 2 + 0.55) / Math.tan(h));
    board.position.z = -d; board.position.y = camera.position.y;
    table.position.set(PW / 2 - 0.42 + 0.45, 0, -d + 0.15);
    camera.rotation.set(0, 0, 0, 'YXZ');
  }

  return {
    get bolts() { return bolts; }, get wear() { return { ...wear }; }, get owned() { return [...owned]; }, get isOpen() { return open; }, room, panel,
    // a finished run's bolts go into the bank (the board counts them up next time it opens)
    bank(n) { n = Math.max(0, Math.round(n) || 0); if (!n) return; bolts += n; earned += n; Save.set('bolts', bolts); },
    open(m) {
      if (open) return; open = true; mode = m; sel = null; hover = null; msg = ''; tab = 0;
      saveDolly.p.copy(dolly.position); saveDolly.r = dolly.rotation.y;
      hidden = scene.children.filter(o => o !== room && o !== dolly && o.visible); hidden.forEach(o => { o.visible = false; });
      room.visible = true; place(); tryOn();
      countT = earned ? 1.4 : 0; if (!earned) shown = bolts; else shown = bolts - earned;
      rays.forEach(r => { r.line.visible = m === 'vr'; }); trig[0] = trig[1] = true;
      hidHands = m === 'screen'; if (hidHands) body.hands.forEach(h => { h.visible = false; });
      draw();
    },
    close() {
      if (!open) return; open = false; room.visible = false; earned = 0; sel = null;
      hidden.forEach(o => { o.visible = true; }); hidden = [];
      rays.forEach(r => { r.line.visible = false; });
      if (hidHands) body.hands.forEach(h => { h.visible = true; });
      body.setLook(wear); // a tried-on item he didn't buy comes off
      dolly.position.copy(saveDolly.p); dolly.rotation.y = saveDolly.r;
    },
    update(dt) {
      if (!open) return;
      spinKick = Math.max(0, spinKick - dt * 4);
      spin.rotation.y += dt * (0.5 + spinKick);
      show.forEach((m, i) => { m.geometry = body.hands[i].geometry; });
      if (countT > 0) {
        countT -= dt; const before = Math.round(shown);
        shown = countT > 0 ? bolts - earned * (countT / 1.4) : bolts;
        if (Math.round(shown) !== before) { if (Math.round(shown) % 3 === 0) sfx.bolt(Math.round(shown) % 5); draw(); }
      }
      if (mode === 'screen') { fit(); return; }
      for (let i = 0; i < 2; i++) {
        const { c, line } = rays[i];
        if (!c.visible || !body.sourceFor(i)) { hits[i] = null; line.visible = false; continue; }
        m4.identity().extractRotation(c.matrixWorld);
        ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(m4);
        const h = hitBoard(); hits[i] = rectAt(h?.uv); line.visible = true; line.scale.z = h ? h.distance : 3;
        line.material.color.set(hits[i] ? 0xffd34a : 0x5ff2ff);
      }
      setHover(hits[0] || hits[1], hits[0] ? 0 : 1);
      for (let i = 0; i < 2; i++) {
        const down = (body.sourceFor(i)?.gamepad?.buttons[0]?.value || 0) > 0.5;
        if (down && !trig[i] && hits[i]) { rumble(i, 0.5, 30); press(hits[i], i); }
        trig[i] = down;
        if (!open) return; // RUN! or Menu closed the Garage
      }
    },
  };
}
