// Chess With Old Tock: Look Around, on an iPad, phone or computer. During a game the camera watches the board, so the hall
// is hardly seen. This turns your head from your own seat: drag to look, pinch or scroll to see something closer, then back
// to the table. The game waits as it is, and nothing is saved. Never in the headset, where you just turn your head.
//   const around = createAround({ renderer, camera, screen, play, mode: () => mode });
//   around.update(dt)   each frame, after flyby.js      around.on      around.open()      around.close()
import * as THREE from 'three';
import { iconSVG } from './icons.js';

const SEAT = new THREE.Vector3(0, 1.62, 0.74), FIRE = [1.29, -0.06]; // the first look: the fire, the trophies and the cat
const UP = 1.15, DOWN = -0.75, WIDE = 66, CLOSE = 20; // how far up and down (radians), and the lens (degrees)
const clamp = THREE.MathUtils.clamp, ease = (k) => k * k * (3 - 2 * k);

export function createAround({ renderer, camera, screen, play, mode }) {
  const body = document.body.classList, still = matchMedia('(prefers-reduced-motion: reduce)');
  const make = (tag, id, html) => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; document.body.append(e); return e; };
  const go = make('button', 'btnAround', `<span class="ic">${iconSVG('eye')}</span><span class="t">Look Around</span>`), pad = make('div', 'around', '<p>Drag to look. Pinch to get closer.</p><button class="gold">Back To The Table</button>'), back = pad.querySelector('button'), tip = pad.querySelector('p');
  go.setAttribute('aria-label', 'Look Around'); if (matchMedia('(pointer: fine)').matches) tip.textContent = 'Drag to look. Scroll to get closer.';
  let on = false, yaw = 0, pitch = 0, lens = WIDE, k = 1; const want = { yaw: 0, pitch: 0, lens: WIDE }, from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), lens: 0 }, q = new THREE.Quaternion(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const able = () => mode() === 'screen' && !!screen.room && play.view !== 'run' && !play.closer.on && !play.party.on && !body.contains('flying'); // not while Beat The Clock is counting

  function open() {
    if (on || !able()) return; on = true; k = still.matches ? 1 : 0; from.p.copy(camera.position); from.q.copy(camera.quaternion); from.lens = clamp(camera.fov, CLOSE, 75);
    [yaw, pitch] = [want.yaw, want.pitch] = FIRE; lens = want.lens = WIDE; tip.classList.remove('done'); body.add('around'); back.focus({ preventScroll: true });
  }
  function close() { if (!on) return; on = false; touches.clear(); body.remove('around'); if (mode() !== 'vr') screen.frame(); }

  // fingers or a mouse: one drags the view along with it, two pinch
  const touches = new Map(), gap = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  pad.addEventListener('pointerdown', (e) => { if (e.target === back) return; pad.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); });
  pad.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId); if (!t) return; const wide = touches.size === 2 ? gap() : 0, dx = e.clientX - t[0], dy = e.clientY - t[1]; t[0] = e.clientX; t[1] = e.clientY; tip.classList.add('done');
    if (wide) { want.lens = clamp(want.lens * wide / Math.max(1, gap()), CLOSE, WIDE); return; } if (touches.size > 1) return;
    const per = lens * Math.PI / 180 / innerHeight; want.yaw += dx * per; want.pitch = clamp(want.pitch + dy * per, DOWN, UP);
  });
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, (e) => touches.delete(e.pointerId));
  pad.addEventListener('wheel', (e) => { e.preventDefault(); want.lens = clamp(want.lens * Math.exp(clamp(e.deltaY, -60, 60) * 0.004), CLOSE, WIDE); }, { passive: false });
  addEventListener('keydown', (e) => { // the arrow keys look, Escape goes back. The game's own keys wait
    if (!on || e.metaKey || e.ctrlKey || e.altKey) return; const s = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
    if (s) { want.yaw += s[0]; want.pitch = clamp(want.pitch + s[1], DOWN, UP); e.preventDefault(); } else if (e.key === 'Escape') close(); if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Tab') e.stopPropagation();
  }, true);
  go.onclick = open; back.onclick = close;

  return {
    get on() { return on; }, open, close, want,
    update(dt) {
      const ok = able(); if (go.hidden === ok) go.hidden = !ok; if (!on) return; if (!ok || renderer.xr.isPresenting) return close();
      const s = 1 - Math.exp(-dt * 14); yaw += (want.yaw - yaw) * s; pitch += (want.pitch - pitch) * s; lens += (want.lens - lens) * s; if (k < 1) k = Math.min(1, k + dt / 0.9);
      const e = ease(k); q.setFromEuler(turn.set(pitch, yaw, 0)); camera.position.lerpVectors(from.p, SEAT, e); camera.quaternion.slerpQuaternions(from.q, q, e);
      camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.fov = from.lens + (lens - from.lens) * e; camera.updateProjectionMatrix();
    },
  };
}
