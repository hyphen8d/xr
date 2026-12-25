// Xeno: a much simpler copy of its body that nobody sees and that throws its shadow. The shadow is a soft patch on the floor, so the fine
// body (43 thousand triangles) doesn't have to be drawn a second time for it.
//   const shade = createShade({ rig, light, scene })
//   *shade.sculpt(A, g)     makes the copy for a body, in small bites like the body itself (main.js), and keeps it with it
//   shade.block(geometry)  a rough shape of something big and still (the bunk) that stops the sun, so Xeno's shadow doesn't come out on the other side
//   shade.update()          every frame: puts it on after Xeno has a new body
import * as THREE from 'three';
import { grow } from './anatomy.js';

const CELL = 0.048, small = (m) => { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); return m.geometry.boundingSphere.radius * m.scale.z < 0.2; }; // CELL: twice as coarse as the body
export function createShade({ rig, light, scene }) {
  let body = null, copy = null; const blocks = []; const s = light.shadow, aim = s.updateMatrices.bind(s);
  s.updateMatrices = (l) => { if (copy) copy.visible = true; for (const b of blocks) b.visible = true; aim(l); }; // it is only there while the shadow is drawn
  const after = scene.onAfterRender; scene.onAfterRender = (...a) => { if (copy) copy.visible = false; for (const b of blocks) b.visible = false; after?.(...a); };
  return {
    block(g) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.castShadow = true; m.visible = false; m.frustumCulled = false; scene.add(m); blocks.push(m); },
    *sculpt(A, g) { g.userData.shade = yield* grow(A, CELL); },
    update() {
      const now = rig.group.children.find(o => o.isSkinnedMesh && !o.userData.copy); if (now === body || !now) return; if (copy) { copy.parent?.remove(copy); copy = null; } body = now; const g = body.geometry.userData.shade; if (!g) return;
      copy = new THREE.SkinnedMesh(g, body.material); copy.userData.copy = true; copy.frustumCulled = false; copy.visible = false; copy.castShadow = true; copy.bind(body.skeleton, body.bindMatrix); body.parent.add(copy); body.userData.noShade = true; body.castShadow = false; for (const o of now.parent.children) if (o !== copy && o !== now) o.traverse(m => { if (m.isMesh && small(m)) { m.castShadow = false; m.userData.noShade = true; } }); // eyes and teeth are inside its shadow anyway
    },
  };
}
