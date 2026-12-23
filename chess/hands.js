// Chess Quest: your hands in the headset. The glove (glove.js) bends with your real fingers (Quest hand tracking), or holds
// a controller and closes as you squeeze.
//   const fingers = createFingers({ renderer, dolly, scene });
//   fingers[i].update(left)       -> true while input i is a tracked hand (call after dolly.updateMatrixWorld())
//   fingers[i].hold(o, squeeze, left)  no tracked hand: the glove sits at o (its pinch point), squeeze 0..1
//   fingers[i].pinch     where thumb and pointer finger meet (world): pieces hang from here
//   fingers[i].point     the tip of the pointer finger (world): it pushes buttons
//   fingers[i].hide()    fingers[i].dress()  paints the leather, once
// Each glove is one skinned mesh (1 draw call, about 4k triangles). Its size follows your own hand.
import * as THREE from 'three';
import { GLOVES, JOINTS, REACH, gloveMaterial, pose } from './glove.js';

export { JOINTS };
const HELD = 0.9; // the size of a hand with a controller in it

export function createFingers({ renderer, dolly, scene }) {
  const mat = gloveMaterial(), a = new THREE.Vector3(), b = new THREE.Vector3(), flip = new THREE.Matrix4().makeScale(-1, 1, 1);
  return [0, 1].map(i => {
    const hand = renderer.xr.getHand(i); dolly.add(hand);
    // bones sit where the tracked joints are, in world space; the mesh itself never moves
    const bones = JOINTS.map(() => new THREE.Bone()), skeletons = GLOVES.map(g => new THREE.Skeleton(bones, g.unbind)), still = new THREE.Matrix4(), mesh = new THREE.SkinnedMesh(GLOVES[1].geometry, mat); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skeletons[1], still);
    mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); let size = 0, side = 1, shut = 0; const held = JOINTS.map(() => new THREE.Matrix4());
    const wear = (left) => { const s = left ? 0 : 1; if (s !== side) { side = s; mesh.geometry = GLOVES[s].geometry; mesh.bind(skeletons[s], still); } };
    const api = {
      hand, mesh, pinch: new THREE.Vector3(), point: new THREE.Vector3(), dress: () => mat.dress(), hide() { mesh.visible = false; },
      update(left) {
        const J = hand.joints, on = !!J.wrist?.visible && !!J['thumb-tip']?.visible && !!J['index-finger-tip']?.visible; mesh.visible = on; if (!on) return false; wear(left);
        const k = J['middle-finger-phalanx-proximal']; if (k) { const s = THREE.MathUtils.clamp(a.setFromMatrixPosition(k.matrixWorld).distanceTo(b.setFromMatrixPosition(J.wrist.matrixWorld)) / REACH / J.wrist.matrixWorld.getMaxScaleOnAxis(), 0.65, 1.2); size += (s - size) * (size ? 0.1 : 1); }
        JOINTS.forEach((n, x) => { if (J[n]) bones[x].matrixWorld.copy(J[n].matrixWorld).scale(a.setScalar(size || 1)); });
        api.pinch.copy(a.setFromMatrixPosition(J['thumb-tip'].matrixWorld)).lerp(b.setFromMatrixPosition(J['index-finger-tip'].matrixWorld), 0.5); api.point.copy(b); return true;
      },
      hold(o, squeeze, left) {
        wear(left); mesh.visible = true; shut += (squeeze - shut) * 0.35; pose(shut, held); o.updateMatrixWorld();
        held.forEach((m, x) => { if (left) m.premultiply(flip).multiply(flip); bones[x].matrixWorld.copy(o.matrixWorld).scale(a.setScalar(HELD)).multiply(m); });
      },
    };
    return api;
  });
}
