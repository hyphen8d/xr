// Blossom Pond: bare hands in the headset (Quest hand tracking). Put the controllers down and your
// hands show as soft, simple hands: a bead on every joint and a smooth bone between them. Pinch
// (thumb and pointer finger) to press a menu button, just like the trigger; the two fingertips turn
// pink while you pinch. Touch the Gratitude Lantern with your hand to light it, push it to send it off.
//
//   const hands = createHands({ renderer, dolly, color });
//   hands.update()            once a frame in the headset, before drawing;  hands.hide() off the headset
//   hands.isHand(i)           true while input i is a tracked hand (not a controller)
//   hands.palm(i)             an object with .visible and getWorldPosition(v): the palm, for touching things
//   hands.raised(i, head)     true when hand i is up in front of you (not resting in your lap)
//
// Everything is two instanced meshes (beads, bones), so both hands cost 2 draw calls, and they are
// hidden (no cost) whenever no hand is tracked, on a screen, or with controllers.
import * as THREE from 'three';

const FINGERS = [
  ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  ...['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].map(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(j => `${f}-${j}`)),
];
// beads: the wrist and every joint past the palm (the metacarpals hide inside the palm)
const BEADS = ['wrist', 'thumb-metacarpal', ...FINGERS.flatMap(f => f.slice(1))];
// bones: along each finger, from the wrist out to each knuckle, and across the knuckles to fill the palm
const BONES = [];
for (const f of FINGERS) { BONES.push(['wrist', f[1]]); for (let j = 1; j < f.length - 1; j++) BONES.push([f[j], f[j + 1]]); }
BONES.push(['thumb-metacarpal', 'thumb-phalanx-proximal'], ['index-finger-phalanx-proximal', 'middle-finger-phalanx-proximal'], ['middle-finger-phalanx-proximal', 'ring-finger-phalanx-proximal'], ['ring-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal']);
const TIPS = new Set(['thumb-tip', 'index-finger-tip']);

export function createHands({ renderer, dolly, color = 0xf2d6c8 }) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a302c }); // a little glow of its own, so hands stay soft and warm at night too
  const skin = new THREE.Color(color), pink = new THREE.Color(0xff6f94);
  const beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, BEADS.length * 2);
  const boneGeo = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true); boneGeo.translate(0, 0.5, 0);
  const bones = new THREE.InstancedMesh(boneGeo, mat, BONES.length * 2);
  for (const m of [beads, bones]) { m.frustumCulled = false; m.visible = false; m.count = 0; dolly.add(m); for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, skin); }

  const hands = [0, 1].map(i => {
    const g = renderer.xr.getHand(i); dolly.add(g);
    const h = { g, src: null, on: false, palm: new THREE.Vector3() };
    g.addEventListener('connected', (e) => { h.src = e.data.hand ? e.data : null; });
    g.addEventListener('disconnected', () => { h.src = null; h.on = false; });
    return h;
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const jp = (h, n) => h.g.joints[n];
  function update() {
    let nb = 0, nl = 0;
    for (const h of hands) {
      const w = h.src && jp(h, 'wrist'), mid = h.src && jp(h, 'middle-finger-phalanx-proximal');
      h.on = !!(w && w.visible && mid && mid.visible);
      if (!h.on) continue;
      h.palm.copy(w.position).lerp(mid.position, 0.6); // hands live in the dolly's space, like the beads
      const pinching = !!h.g.inputState?.pinching;
      for (const n of BEADS) {
        const j = jp(h, n); if (!j || !j.visible) continue;
        const r = (j.jointRadius || 0.008) * (n === 'wrist' ? 1.6 : 1.15);
        m4.compose(j.position, q.identity(), s.setScalar(r)); beads.setMatrixAt(nb, m4);
        beads.setColorAt(nb++, pinching && TIPS.has(n) ? pink : skin);
      }
      for (const [a, b] of BONES) {
        const ja = jp(h, a), jb = jp(h, b); if (!ja || !jb || !ja.visible || !jb.visible) continue;
        d.subVectors(jb.position, ja.position); const len = d.length(); if (len < 1e-4) continue;
        const r = Math.min(ja.jointRadius || 0.008, jb.jointRadius || 0.008) * 0.95;
        m4.compose(ja.position, q.setFromUnitVectors(Y, d.divideScalar(len)), s.set(r, len, r)); bones.setMatrixAt(nl++, m4);
      }
    }
    beads.count = nb; bones.count = nl; beads.visible = nb > 0; bones.visible = nl > 0;
    if (nb) { beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true; }
    if (nl) bones.instanceMatrix.needsUpdate = true;
  }

  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  const palms = hands.map(h => ({
    get visible() { return h.on; },
    getWorldPosition(v) { return v.copy(h.palm).applyMatrix4(dolly.matrixWorld); },
  }));
  // a deliberate gesture: the hand is up near chest height or higher and out in front of you
  function raised(i, camera) {
    const h = hands[i]; if (!h || !h.on) return false;
    camera.getWorldPosition(tmp); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const p = palms[i].getWorldPosition(new THREE.Vector3());
    return p.y > tmp.y - 0.45 && p.sub(tmp).dot(fwd) > 0.12;
  }
  const hide = () => { beads.visible = bones.visible = false; };
  return { update, hide, isHand: (i) => !!hands[i]?.src, palm: (i) => palms[i], raised, hands, beads, bones };
}
