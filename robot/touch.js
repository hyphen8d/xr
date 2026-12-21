// Screen controls for Runaway Robot (iPad, phone, computer). In the headset you run with your arms;
// on a screen you push the thumb pad up (further = faster) and drag anywhere else to look around.
// Keys: W or Up Arrow to run, Shift to sprint, A/D or Left/Right Arrows to turn, C, Ctrl or Down Arrow to duck.
// The Duck button (bottom right) ducks while you hold it.
import { RUN } from './swing.js';

export function createTouch({ look, el = document.body }) {
  const pad = document.createElement('div');
  pad.id = 'pad';
  pad.innerHTML = '<div class="knob"></div><div class="lbl">Run</div>';
  el.appendChild(pad);
  const knob = pad.querySelector('.knob');
  const duckBtn = document.createElement('div'); duckBtn.id = 'duckBtn'; duckBtn.textContent = 'Duck'; el.appendChild(duckBtn);
  let duckId = null;
  duckBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); duckId = e.pointerId; duckBtn.setPointerCapture(e.pointerId); duckBtn.classList.add('on'); });
  const duckUp = (e) => { if (e.pointerId === duckId) { duckId = null; duckBtn.classList.remove('on'); } };
  duckBtn.addEventListener('pointerup', duckUp); duckBtn.addEventListener('pointercancel', duckUp);
  let padId = null, cx = 0, cy = 0, push = 0, lookId = null, lx = 0, ly = 0;
  const keys = new Set();
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); padId = e.pointerId; pad.setPointerCapture(e.pointerId);
    const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e);
  });
  function move(e) {
    const R = pad.clientWidth / 2, dx = e.clientX - cx, dy = e.clientY - cy, d = Math.min(R, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    knob.style.transform = `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`;
    push = Math.max(0, -Math.sin(a) * d / R); // only forward counts: the robot always runs where you look
    look.turn(Math.cos(a) * d / R);
  }
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) move(e); });
  const up = (e) => { if (e.pointerId === padId) { padId = null; push = 0; look.turn(0); knob.style.transform = ''; } };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  // drag to look (anywhere but the pad and buttons)
  addEventListener('pointerdown', (e) => { if (lookId != null || e.target.closest('#pad, #duckBtn, button, a, #start, #done')) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointermove', (e) => { if (e.pointerId !== lookId) return; look.drag(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
  addEventListener('pointerup', (e) => { if (e.pointerId === lookId) lookId = null; });
  addEventListener('pointercancel', (e) => { if (e.pointerId === lookId) lookId = null; });
  addEventListener('keydown', (e) => { keys.add(e.code); });
  addEventListener('keyup', (e) => { keys.delete(e.code); });
  addEventListener('blur', () => keys.clear());
  return {
    show(on) { pad.style.display = duckBtn.style.display = on ? 'block' : 'none'; },
    duck() { return duckId != null || keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('ArrowDown'); },
    // the speed asked for right now, m/s
    speed() {
      const k = keys.has('KeyW') || keys.has('ArrowUp') ? (keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN.max : RUN.max * 0.62) : 0;
      return Math.max(k, push * RUN.max);
    },
    keyTurn() { return (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); },
  };
}
