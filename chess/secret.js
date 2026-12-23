// Chess With Old Tock: the hidden spot. The wind-up key on top of Old Tock's head can be tapped, on the picture or in the
// panel's little window, pointed at in the headset, or touched. What happens then is up to four.js (knock).
//   const secret = createSecret({ tock, mug: () => camera, face, onKnock })   takes ray, near, heat and press like the card (ui.js)
//   secret.update(dt, busy)   busy: the camera is on its way to the seat, so a tap is only there to skip that
import * as THREE from 'three';

const SIZE = 0.07; // how close to the middle of the key counts, in metres: a finger on an iPad covers about this much
export function createSecret({ tock, mug, face, onKnock }) {
  const at = new THREE.Vector3(), ray = new THREE.Raycaster(); let calm = 0; const key = () => tock.key.localToWorld(at.set(0, 0.045, 0));
  const api = {
    ray(r) { if (calm < 0.3 || r.distanceToPoint(key()) > SIZE) return null; const d = at.distanceTo(r.origin); return { d, i: 0 }; },
    near(p) { const d = p.distanceTo(key()) - 0.045; return calm < 0.3 || d > 0.05 ? null : { d, i: 0 }; },
    heat() {}, // nothing lights up: it's a secret
    press() { onKnock(); },
    update(dt, busy) { calm = busy ? 0 : calm + dt; },
  };
  face.addEventListener('pointerdown', (e) => { const b = face.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, mug()); if (api.ray(ray.ray)) api.press(0); });
  return api;
}
