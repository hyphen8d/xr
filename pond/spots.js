// Blossom Pond: places to sit. You never glide between them (comfort): the view fades to a soft
// dark, you appear at the new spot, and it fades back in. The breathing light moves with you.
//
//   const spots = createSpots({ scene, dolly, camera, guide });
//   spots.go('pond')   spots.current   spots.next   spots.update(dt)   SPOTS
// The garden layout lives in scene.js; these numbers match it (deck at the origin, dock end
// out over the pond's near shore, koi circling just past it).
import * as THREE from 'three';

export const SPOTS = [
  // the deck at the foot of the path, looking up to the temple
  { id: 'path', name: 'Garden Path', pos: [0, 0, 0], yaw: 0, pitch: 0.08, guide: [0.15, 1.35, -3.2] },
  // the end of the dock, looking out over the koi toward the island
  { id: 'pond', name: 'Pond Edge', pos: [4.75, 0.11, -2.4], yaw: -0.54, pitch: -0.42, guide: [6.0, 1.25, -4.45] }, // on screen, tilted down to the koi
];

export function createSpots({ scene, dolly, camera, guide, onMoved = () => {} }) {
  // a small dark bubble around the head that fades in and out (drawn last, over everything)
  const veil = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: 0x0e0a12, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  veil.renderOrder = 9999; veil.visible = false; scene.add(veil);
  let current = SPOTS[0], target = null, t = 0;
  const head = new THREE.Vector3();

  function place(s) {
    dolly.position.set(...s.pos); dolly.rotation.set(0, s.yaw, 0);
    guide.place(...s.guide);
    current = s; onMoved(s);
  }
  function go(id, instant = false) {
    const s = SPOTS.find(x => x.id === id) || SPOTS[0];
    if (instant) { place(s); return; }
    if (s === current || target) return;
    target = s; t = 0; veil.visible = true;
  }
  function update(dt) {
    if (!veil.visible) return;
    camera.getWorldPosition(head); veil.position.copy(head);
    if (target) {
      t += dt; veil.material.opacity = Math.min(1, t / 0.45);
      if (t >= 0.6) { place(target); target = null; t = 0.6; }
    } else {
      t -= dt; veil.material.opacity = Math.max(0, t / 0.6);
      if (t <= 0) veil.visible = false;
    }
  }
  return {
    go, update, SPOTS,
    get current() { return current; },
    get next() { return SPOTS[(SPOTS.indexOf(current) + 1) % SPOTS.length]; },
    get moving() { return !!target; },
  };
}
