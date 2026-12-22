// Chess Quest: the way in, on an iPad, phone or computer. Behind the start card the camera drifts round the hall, past the
// fire, the clocks and the glass roof. Play On Screen swoops from there down into the seat across from Old Tock: about three
// seconds the first time each day, then a short glide. A tap or any key skips it.
// Never in the headset, where moving the camera for you can make you queasy: not in VR, not on the Quest's own browser page,
// and not on a device that asks for less motion. Those keep the still view and the centred card.
//   const fly = createFlyby({ renderer, camera, save, start, always, onArrive });
//   fly.update(secs, mode)   each frame, before drawing      fly.swoop()   off to the seat      fly.stop()   be there now
//   fly.aim()   screen.js has just put the camera in the seat: that's where a swoop ends      fly.gaze()   where Old Tock looks, or null
import * as THREE from 'three';

const TOUR = [ // [where the camera is, what it looks at], about LEG seconds apart, round and round. Stay over 1.6 m from the table's middle
  [[0, 1.75, 3.6], [0, 2.0, -3]],            // Old Tock at his table under the glass roof
  [[0.9, 1.6, 3.0], [-4.6, 1.7, -1.6]],      // the fireplace and the armchairs
  [[2.6, 2.7, 2.4], [-2.2, 1.5, -2.2]],      // over the board to the windows
  [[3.5, 1.9, 0.4], [-2, 1.3, -0.9]],        // the game from the side, the fire behind it
  [[3.0, 2.4, -2.4], [-1.4, 1.5, 1.6]],      // the wall of clocks
  [[0.2, 2.8, -3.5], [2.6, 1.5, 1.8]],       // over his shoulder: the library
  [[-3.0, 2.7, -2.0], [2.8, 1.4, 0.2]],      // the trophies and the grandfather clock
  [[-2.8, 2.1, 2.2], [1.6, 1.4, -2.8]],      // Old Old Tock's portrait
  [[-0.9, 2.5, 3.5], [-0.2, 4.6, -2.2]],     // up through the glass roof
];
const LEG = 9, LONG = 3.2, SHORT = 1.2, NEAR = [[0.55, 2.15, 2.3], [0, 1.25, -0.7]]; // NEAR: where the short glide sets off
const FACE = new THREE.Vector3(0, 1.3, -0.8), BOARD = new THREE.Vector3(0, 0.8, -0.1), UP = new THREE.Vector3(0, 1, 0);
const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * k * (k * (k * 6 - 15) + 10); }, mix = THREE.MathUtils.lerp;
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); // the Daily Puzzle's days (quest.js)

export function createFlyby({ renderer, camera, save, start, always = false, onArrive }) {
  const body = document.body.classList, box = start.querySelector('.box'), still = matchMedia('(prefers-reduced-motion: reduce)'), quest = /OculusBrowser/.test(navigator.userAgent);
  const [eyes, spots] = [0, 1].map(n => new THREE.CatmullRomCurve3(TOUR.map(p => new THREE.Vector3(...p[n])), true, 'catmullrom', 0.5));
  const pos = new THREE.Vector3(), spot = new THREE.Vector3(), from = { pos: new THREE.Vector3(), spot: new THREE.Vector3() }, q = new THREE.Quaternion(), m = new THREE.Matrix4();
  const seat = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), lens: null }; let t = 0, k = -1, secs = LONG, lens = null, met = false;
  const on = () => !quest && !still.matches;

  // a lens: how wide it sees, and which part of a bigger picture the page shows (that slides the middle of the view out from behind a card)
  const wide = (w, h) => Math.min(80, Math.max(56, 2 * Math.atan(Math.tan(26 * Math.PI / 180) * h / w) * 180 / Math.PI));
  function openLens() { // the middle of the view goes to the middle of what the card leaves free: beside it, or above it on an upright page
    const w = innerWidth, h = innerHeight, r = box.getBoundingClientRect(), side = w / h >= 0.95; if (!r.width) return lens || [wide(w, h), w, h, 0, 0];
    return [wide(w, h), w, h, side ? (w - Math.max(r.left, w * 0.3)) / 2 : 0, side ? 0 : (h - Math.max(r.top, h * 0.3)) / 2];
  }
  function use(l) { camera.fov = l[0]; camera.aspect = l[1] / l[2]; camera.setViewOffset(l[1], l[2], l[3], l[4], innerWidth, innerHeight); }
  function look() { camera.position.copy(pos); camera.quaternion.setFromRotationMatrix(m.lookAt(pos, spot, UP)); }

  function drift(dt) { t = (t + dt / LEG / TOUR.length) % 1; eyes.getPoint(t, pos); spots.getPoint(t, spot); look(); use(lens = openLens()); }
  function fly() {
    const a = Math.atan2(from.pos.x, from.pos.z), r = Math.hypot(from.pos.x, from.pos.z), e = ease(k), turn = a * (1 - ease(k / 0.85)), out = mix(r, seat.pos.z, ease((k - 0.12) / 0.88)); // round the table first, then in: never through Old Tock
    pos.set(Math.sin(turn) * out, mix(from.pos.y, seat.pos.y, e), Math.cos(turn) * out); spot.lerpVectors(from.spot, FACE, ease(k / 0.6)); look();
    camera.quaternion.slerp(seat.q, ease((k - 0.45) / 0.55)); use(from.lens.map((n, i) => mix(n, seat.lens[i], e)));
  }
  function land(settle = true) { if (k < 0) return; k = -1; body.remove('flying'); if (settle) api.settle?.(); if (!met) onArrive?.(); }
  addEventListener('pointerdown', () => land(), true); addEventListener('keydown', (e) => { if (!e.repeat) land(); }, true);

  const api = {
    settle: null, // main.js: put the camera in the seat
    get flying() { return k >= 0; }, get long() { return secs === LONG; }, TOUR,
    aim() { const v = camera.view; seat.pos.copy(camera.position); seat.q.copy(camera.quaternion); seat.lens = v?.enabled ? [camera.fov, v.fullWidth, v.fullHeight, v.offsetX, v.offsetY] : [camera.fov, innerWidth, innerHeight, 0, 0]; },
    swoop() {
      if (!on()) return; const first = always || save.json('intro') !== today(); save.set('intro', today()); secs = first ? LONG : SHORT; from.lens = lens || openLens();
      if (first && lens) { from.pos.copy(pos); from.spot.copy(spot); } else { from.pos.set(...NEAR[0]); from.spot.set(...NEAR[1]); } k = 0; met = false; body.add('flying');
    },
    stop() { land(false); lens = null; t = 0; },
    update(dt, mode) {
      const touring = mode === 'menu' && on() && !renderer.xr.isPresenting; if (touring !== body.contains('tour')) { body.toggle('tour', touring); if (!touring && mode === 'menu') api.settle?.(); }
      if (touring) return drift(Math.min(dt, 0.1)); if (k < 0) return;
      k += Math.min(dt, 0.1) / secs; if (k >= 1) return land(); if (k > 0.72 && !met) { met = true; body.remove('flying'); onArrive?.(); } fly(); // the panel fades in for the last stretch
    },
    gaze: () => (body.contains('tour') || (k >= 0 && k < 0.4)) ? BOARD : null, // he studies the board, then looks up as you arrive
  };
  return api;
}
