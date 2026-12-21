// Chess Quest: bare hands in the headset (Quest hand tracking). A soft glove that bends with your real fingers.
//   const fingers = createFingers({ renderer, dolly, scene });
//   fingers[i].update()  -> true while input i is a tracked hand (call after dolly.updateMatrixWorld())
//   fingers[i].pinch     where thumb and pointer finger meet (world): pieces hang from here
//   fingers[i].point     the tip of the pointer finger (world): it pushes buttons
//   fingers[i].hide()
// Each glove is one skinned mesh (1 draw call, about 4.3k triangles): every ring of points belongs to one tracked
// joint, and the skin between two joints stretches from one ring to the next. Its size follows your own hand.
import * as THREE from 'three';

const F = ['index', 'middle', 'ring', 'pinky'], PARTS = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
const CHAINS = [['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'], ...F.map(f => PARTS.map(p => `${f}-finger-${p}`))];
export const JOINTS = ['wrist', ...CHAINS.flat()];
// glove thickness at each joint (metres, for a grown-up hand)
const thick = (n) => n === 'wrist' ? 0.027 : /thumb/.test(n) ? (/meta/.test(n) ? 0.017 : /tip/.test(n) ? 0.0095 : 0.0125) : (/meta/.test(n) ? 0.0155 : /proximal/.test(n) ? 0.0122 : /tip/.test(n) ? 0.0082 : 0.0102) * (/pinky/.test(n) ? 0.87 : 1);
const KNUCKLE = 0.0098; // the usual joint radius the headset gives for the middle knuckle: bigger or smaller means a bigger or smaller hand

function gloveGeometry() {
  const pos = [], nor = [], col = [], si = [], idx = [], blue = new THREE.Color(0x46598c), gold = new THREE.Color(0xf2b84b);
  const add = (j, x, y, z, nx, ny, nz, c) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b); si.push(JOINTS.indexOf(j), 0, 0, 0); return pos.length / 3 - 1; };
  const SEG = 12;
  const circle = (j, r, z = 0, c = blue, flat = 1) => { const at = pos.length / 3; for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); add(j, x * r, y * r * flat, z, x, y, 0, c); } return at; };
  const skin = (a, b) => { for (let i = 0; i < SEG; i++) idx.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); }; // a nearer the wrist, b nearer the tip
  const bead = (j, r) => { const g = new THREE.SphereGeometry(r, SEG, 6), P = g.attributes.position, N = g.attributes.normal, at = pos.length / 3; for (let i = 0; i < P.count; i++) add(j, P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), blue); for (const k of g.index.array) idx.push(at + k); };
  for (const ch of CHAINS) ch.forEach((j, i) => { bead(j, thick(j)); if (i) skin(circle(ch[i - 1], thick(ch[i - 1])), circle(j, thick(j))); });
  // the palm: from the wrist to each knuckle, a little thicker than the fingers, so there are no gaps
  for (const ch of CHAINS) skin(circle('wrist', 0.02), circle(ch[0], thick(ch[0])));
  for (const f of F) { const k = `${f}-finger-phalanx-proximal`; skin(circle('wrist', 0.022), circle(k, 0.0135)); bead(k, 0.0135); }
  // the wrist and its gold cuff (+z points back up the arm)
  bead('wrist', 0.027); skin(circle('wrist', 0.031, 0.05, blue, 0.85), circle('wrist', 0.027, 0, blue, 0.85));
  const dark = new THREE.Color(0x1a2036), lip = [[0.031, 0.036, gold], [0.038, 0.04, gold], [0.038, 0.054, gold], [0.032, 0.057, gold], [0.031, 0.056, dark], [0, 0.052, dark]].map(([r, z, c]) => circle('wrist', r, z, c, 0.85)); for (let i = 1; i < lip.length; i++) skin(lip[i], lip[i - 1]);
  const g = new THREE.BufferGeometry(), f32 = (a, n) => new THREE.Float32BufferAttribute(a, n), w = new Float32Array(pos.length / 3 * 4); for (let i = 0; i < w.length; i += 4) w[i] = 1;
  g.setAttribute('position', f32(pos, 3)); g.setAttribute('normal', f32(nor, 3)); g.setAttribute('color', f32(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); g.setIndex(idx);
  return g;
}

export function createFingers({ renderer, dolly, scene }) {
  const geo = gloveGeometry(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), a = new THREE.Vector3(), b = new THREE.Vector3();
  return [0, 1].map(i => {
    const hand = renderer.xr.getHand(i); dolly.add(hand);
    // bones sit where the tracked joints are, in world space; the mesh itself never moves
    const bones = JOINTS.map(() => new THREE.Bone()), mesh = new THREE.SkinnedMesh(geo, mat); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); let size = 1;
    const api = {
      hand, mesh, pinch: new THREE.Vector3(), point: new THREE.Vector3(), hide() { mesh.visible = false; },
      update() {
        const J = hand.joints, on = !!J.wrist?.visible && !!J['thumb-tip']?.visible && !!J['index-finger-tip']?.visible; mesh.visible = on; if (!on) return false;
        const k = J['middle-finger-phalanx-proximal']?.jointRadius; if (k) size += (THREE.MathUtils.clamp(k / KNUCKLE, 0.75, 1.15) - size) * 0.1;
        JOINTS.forEach((n, x) => { if (J[n]) { const m = bones[x].matrixWorld.copy(J[n].matrixWorld); m.scale(a.setScalar(size)); } });
        api.pinch.copy(a.setFromMatrixPosition(J['thumb-tip'].matrixWorld)).lerp(b.setFromMatrixPosition(J['index-finger-tip'].matrixWorld), 0.5); api.point.copy(b); return true;
      },
    };
    return api;
  });
}
