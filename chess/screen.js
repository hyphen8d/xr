// Chess Quest on a screen (iPad, phone, computer): where the camera stands and how the page is divided.
// While you play, the Big Board: the camera is high and close, the board fills the space beside the panel, and the robot's
// face is drawn live in the panel's window (#face). Table View is the seat across from him, and the menus always use it.
// The headset never comes through here, apart from tidy() putting the table back the way it was.
//   const screen = createScreen({ renderer, scene, camera, dolly, tock, clock, play, ui, save, mode: () => 'screen' });
//   screen.frame()   aim the camera (start, resize)      screen.layout()   the panel changed: aim again if it needs it
//   screen.face()    draw the robot's face. Then true if the main picture is needed too      screen.gaze()   where he should look, or null
import * as THREE from 'three';
import { SQ, Y0 } from './board.js';

const PLAYING = new Set(['lesson', 'free', 'game', 'review', 'ask', 'run', 'engine', 'checkers']); // play.js's views with a board to play on
const EDGE = SQ * 4.6, TALL = Y0 + 0.12; // the board with its frame, and room for the tallest pieces on the last row
const FIT = [[-EDGE, Y0, -EDGE], [EDGE, Y0, -EDGE], [-EDGE, Y0, EDGE], [EDGE, Y0, EDGE], [-SQ * 3.5, TALL, -SQ * 3.5], [SQ * 3.5, TALL, -SQ * 3.5]];
const HEAD = [[-0.2, 1.13, -0.7], [0.2, 1.13, -0.7], [-0.2, 1.52, -0.7], [0.2, 1.52, -0.7]];

export function createScreen({ renderer, scene, camera, dolly, tock, clock, play, ui, save, mode, fly }) {
  const $ = (id) => document.getElementById(id), panel = $('card'), slot = $('face'), body = document.body.classList;
  const mug = new THREE.PerspectiveCamera(40, 1, 0.1, 60), v = new THREE.Vector3(); mug.position.set(0, 1.36, 0.35); mug.lookAt(0, 1.33, -0.7);
  const FACE = [0, 0.13, 0.14], REST = [1.275, -0.7]; let dy = 0, dz = 0, seen = 0; // when he leans or bows his head, the face's camera goes along with him, a little late, so nods still show
  function follow() { const t = performance.now(), k = 1 - Math.exp(-Math.min(0.1, (t - seen) / 1000) * 5); seen = t; tock.neck.localToWorld(v.set(...FACE)); dy += (v.y - REST[0] - dy) * k; dz += ((v.z - REST[1]) * 0.7 - dz) * k; mug.position.set(0, 1.36 + dy, 0.35 + dz); }
  let table = save.json('view', 'big') === 'table', key = '', window_ = null, room = null; // window_: where the face goes; room: the part of the page the board has (none when a menu fills it). Both [x, y, w, h]
  const on = () => mode() === 'screen', playing = () => on() && PLAYING.has(play.view) && !play.closer.on, big = () => playing() && !table;
  const upright = () => innerWidth / innerHeight < 0.95;

  // point a camera so that all of these places just fit in a box of the page. The camera keeps its spot and its direction
  function fit(cam, places, [bx, by, bw, bh], w, h) {
    cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of places) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const s = Math.min(bw / (x1 - x0), bh / (y1 - y0)); cam.setViewOffset(w * s, h * s, (x0 + x1) / 2 * s - bx - bw / 2, (y0 + y1) / 2 * s - by - bh / 2, w, h);
  }
  function frame() {
    const w = innerWidth, h = innerHeight, tall = upright(), show = on(), full = tall && panel.classList.contains('long');
    body.toggle('big', big()); body.toggle('faced', big() || (show && full)); body.toggle('home', show && play.view === 'menu'); tidy();
    renderer.setSize(w, h); dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
    const cardW = show && !tall ? panel.offsetWidth : 0, cardH = show && tall && !full ? panel.offsetHeight : 0, vw = w - cardW, vh = h - cardH; room = full && show ? null : [0, 0, vw, vh];
    if (big()) {
      const m = Math.min(vw, vh) * 0.02; camera.fov = 35; camera.position.set(0, 2.05, 0.8); camera.lookAt(0, Y0, 0); fit(camera, FIT, [m, m, vw - m * 2, vh - m * 2], w, h);
    } else if (show && play.games.framed) { // a secret game with its own things on the table, and Old Tock behind them
      const m = Math.min(vw, vh) * 0.03; camera.fov = 40; const { SEAT = [[0, 1.42, 0.95], [0, 1.12, -0.2]], FACES } = play.games.framed; camera.position.set(...SEAT[0]); camera.lookAt(...SEAT[1]); fit(camera, FACES, [m, m, vw - m * 2, vh - m * 2], w, h);
    } else { // wide enough for the whole board side to side, tall enough for the board and Old Tock's face. The menus also show the key on his head (secret.js)
      camera.aspect = vw / vh; camera.fov = Math.max(play.resting ? 62 : 56, 2 * Math.atan(Math.tan(23 * Math.PI / 180) / camera.aspect) * 180 / Math.PI);
      camera.position.set(0, 1.62, 0.74); camera.lookAt(0, play.resting ? 1.03 : 0.98, -0.2); camera.setViewOffset(vw, vh, 0, 0, w, h); camera.updateProjectionMatrix(); play.closer.aim();
    }
    const r = body.contains('faced') ? slot.getBoundingClientRect() : null; window_ = r && r.width > 4 ? [r.left, r.top, r.width, r.height] : null;
    if (window_) mug.position.set(0, 1.36, 0.35), fit(mug, HEAD, [0, 0, r.width, r.height], r.width, r.height); if (show) play.games.framed?.placed?.(vw, vh); key = now(); fly.aim();
  }
  const now = () => [mode(), play.view, table, play.closer.on, panel.offsetWidth, panel.offsetHeight, panel.classList.contains('long')].join();
  function tidy() { clock.root.visible = mode() !== 'screen'; } // on a screen the panel has Hint and Take Back
  // a keyboard: H hint, Z take back, V swaps the view, M or Escape the menu (or the list you came from)
  const KEYS = { h: ['hint'], z: ['back'], m: ['home', 'list'], Escape: ['home', 'list'] };
  addEventListener('keydown', (e) => {
    if (!on() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'v') { document.querySelector('#acts [data-swap]')?.click(); return; } for (const icon of KEYS[k] || []) { const i = ui.find(icon); if (i >= 0) { ui.press(i); return; } }
  });
  return {
    frame, tidy, mug, get big() { return big(); }, get room() { return room; },
    layout() { if (on() && now() !== key) frame(); },
    // the button that swaps the two views, for the panel
    swap: () => playing() ? { label: table ? 'Big Board' : 'Table View', icon: table ? 'board' : 'eye', on: () => { table = !table; save.set('view', table ? 'table' : 'big'); ui.redraw(); } } : null,
    gaze: () => on() && window_ && !body.contains('around') ? mug.position : null,
    face() {
      if (!on() || fly.flying || body.contains('around')) { renderer.setScissorTest(false); return true; } const h = innerHeight; renderer.setScissorTest(true);
      if (window_) { follow(); const [x, y, a, b] = window_; renderer.setViewport(x, h - y - b, a, b); renderer.setScissor(x, h - y - b, a, b); renderer.render(scene, mug); renderer.setViewport(0, 0, innerWidth, h); }
      if (!room) return false; const [x, y, a, b] = room; renderer.setScissor(x, h - y - b, a, b); return true;
    },
  };
}
