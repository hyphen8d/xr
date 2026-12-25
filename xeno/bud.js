// Xeno: the crystal that grows on the tip of its tail, where no hat can cover it. Each fetch sends some of the light in its body down into the crystal: the body gets
// dimmer, the crystal gets bigger, and a full one comes loose. So he can see where crystals come from.
//   const bud = createBud({ rig, gem })          gem = { geometry, material } from things.js
//   bud.set(k, color)       how full it is, 0..1 (0 = none);  bud.pulse() a flash when light arrives
//   bud.fizzle(k)           a fetch without light (plea.js): a dull crystal tries to grow and flickers out, k = 0..1 through it, 0 = not now
//   bud.pos(out)  bud.size  where it is in the world and how big (metres), so the loose crystal starts out just like it
//   bud.update(dt)
import * as THREE from 'three';

export function createBud({ rig, gem }) {
  const mat = gem.material.clone(); mat.onBeforeCompile = gem.material.onBeforeCompile; const m = new THREE.Mesh(gem.geometry, mat); m.visible = false; m.castShadow = false;
  let on = null, k = 0, now = 0, vel = 0, flash = 0, dud = 0; const own = new THREE.Color(), DULL = new THREE.Color(0xb4accf); const full = () => Math.max(0.06 / rig.size, rig.anatomy.R * 0.55); // in body units; never smaller than the loose crystal
  const api = {
    mesh: m, get size() { return full() * rig.size * now; }, pos: (out) => m.getWorldPosition(out),
    set(v, color) { k = v ? 0.4 + 0.6 * v : 0; if (color !== undefined) own.set(color); if (!v) { now = vel = 0; m.visible = false; } }, pulse() { flash = 1; }, fizzle(v) { dud = v; },
    update(dt) {
      const A = rig.anatomy; if (!A) return; if (on !== A) { on = A; rig.bones[rig.I.tail5].add(m); m.position.copy(A.bud).sub(A.P.tail5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.25, -1).normalize()); }
      const fail = dud ? THREE.MathUtils.smoothstep(dud, 0.02, 0.2) * (1 - THREE.MathUtils.smoothstep(dud, 0.72, 0.84)) : 0, spark = dud > 0.25 && dud < 0.74 ? Math.max(0, Math.sin(dud * 47) * Math.sin(dud * 113)) : 0, goal = Math.max(k, fail * 0.85);
      vel += ((goal - now) * 120 - vel * 11) * Math.min(dt, 0.04); now = Math.max(0, now + vel * Math.min(dt, 0.04)); flash = Math.max(0, flash - dt * 1.4); m.visible = now > 0.02; m.scale.setScalar(Math.max(0.0001, full() * now)); mat.color.copy(own).lerp(DULL, k ? fail : 1); mat.emissiveIntensity = (0.75 + flash * 2) * (1 - fail * 0.7) + spark * 1.6;
    },
  };
  return rig.bud = api;
}
