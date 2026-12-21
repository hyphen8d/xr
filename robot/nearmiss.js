// Near-miss bonus: when a chasing drone swoops in close and you slip away without being caught,
// you get a "CLOSE ONE!" pop-up, a whistle and extra bolts. Each drone counts once per swoop.
// TUNE is read live, so the dev panel can change it between runs.
import * as THREE from 'three';
import { makeSign } from './yard.js';

export const TUNE = {
  on: true,
  range: 1.7,    // m: a drone this close (but not catching you) counts as a swoop
  escape: 3.2,   // m: ...and once it's this far away again, you got away
  bonus: 3,      // bolts
};

export function createNearMiss(scene, { camera, sfx }) {
  const sign = makeSign('CLOSE ONE!', '#7a3cff', '#ffffff', 1.4, '+3 Bolts'); sign.visible = false; sign.material.depthTest = false; sign.renderOrder = 5; scene.add(sign);
  let shownBonus = 3, t = 9, count = 0;
  const near = new Map(), camQ = new THREE.Quaternion(), fwd = new THREE.Vector3();
  function whistle() {
    const ctx = sfx?.ctx; if (!ctx) return; const t0 = ctx.currentTime;
    for (const [f, at, slide] of [[700, 0, 2.2], [1500, 0.22, 0.5]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t0 + at); o.frequency.exponentialRampToValueAtTime(f * slide, t0 + at + 0.2);
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.22);
      o.connect(g).connect(ctx.destination); o.start(t0 + at); o.stop(t0 + at + 0.25);
    }
  }
  const api = {
    TUNE, sign,
    get count() { return count; },
    onMiss: null, // (bolts) => main.js adds them
    reset() { near.clear(); count = 0; t = 9; sign.visible = false; },
    // drones: the drones module (its drones[] and how many catches so far)
    update(dt, head, drones) {
      if (TUNE.on && drones) for (const d of drones.drones) {
        const dist = Math.hypot(d.mesh.position.x - head.x, d.mesh.position.z - head.z);
        const close = d.state === 'chase' && dist < TUNE.range && Math.abs(d.mesh.position.y - head.y) < 1.2;
        if (close && !near.has(d)) near.set(d, drones.catches);
        else if (near.has(d) && (d.state !== 'chase' || dist > TUNE.escape)) {
          // it flew off and nobody got caught meanwhile (a catch or a shield bounce sends it home, which doesn't count)
          if (d.state === 'chase' && drones.catches === near.get(d)) {
            count++; t = 0; whistle(); api.onMiss?.(TUNE.bonus);
            if (TUNE.bonus !== shownBonus) { shownBonus = TUNE.bonus; const s = makeSign('CLOSE ONE!', '#7a3cff', '#ffffff', 1.4, `+${shownBonus} Bolts`); sign.material.map.dispose(); sign.material.dispose(); s.material.depthTest = false; sign.material = s.material; s.geometry.dispose(); }
          }
          near.delete(d);
        }
      } else near.clear();
      sign.visible = t < 1.4;
      if (sign.visible) {
        t += dt; camera.getWorldQuaternion(camQ); fwd.set(0, 0, -1).applyQuaternion(camQ); fwd.y = 0; fwd.normalize();
        sign.position.set(head.x, head.y, head.z).addScaledVector(fwd, 2.3); sign.position.y += 0.5 + t * 0.35; sign.quaternion.copy(camQ);
        sign.rotation.z = Math.sin(t * 18) * 0.08 * Math.max(0, 1 - t * 2);
        sign.scale.setScalar(t < 0.15 ? t / 0.15 * 1.25 : t < 0.3 ? 1.25 - (t - 0.15) / 0.15 * 0.25 : 1);
        sign.material.opacity = t < 1 ? 1 : Math.max(0, 1 - (t - 1) / 0.4);
      }
    },
  };
  return api;
}
