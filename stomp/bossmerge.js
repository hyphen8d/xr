// KAIJU STOMP: draw the mech boss in one draw call instead of ~75.
// The mech is a MonsterRig (monster.js) plus bolted-on robot parts (boss.js): about 25 moving
// pieces (torso, head, jaw, legs, feet, tail segments, arms, claws, hatch doors, pods), each with a
// few meshes in different materials. That came to ~75 draws per eye and put the boss fight over the
// Quest budget. Here every solid piece becomes part of one SkinnedMesh: each vertex follows exactly
// one piece (rigid skinning, weight 1), so the mech moves just as before.
// One material does it all: the colours go into vertex colours, and each vertex carries its old
// material's specular colour, shininess and glow, plus a mode: 0 lit metal, 1 unlit (the monster's
// glowing parts), 2 the eye-glow colour (visor, knees, wrists), which boss.js still changes through
// the same `glow` material's colour.
// Left out (kept as their own meshes): the parts boss.js shows, hides, scales or fades on their own
// (keep), anything transparent, sprites, and meshes with morph poses in use.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _c = new THREE.Color();

function mergedMaterial(eyeColor) {
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0xffffff, shininess: 60 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEye = { value: eyeColor };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSpec;\nattribute vec4 aEmi;\nvarying vec4 vSpec;\nvarying vec4 vEmi;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpec = aSpec; vEmi = aEmi;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEye;\nvarying vec4 vSpec;\nvarying vec4 vEmi;')
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * 0.0 + vEmi.rgb;')
      .replace('material.specularColor = specular;', 'material.specularColor = vSpec.rgb;')
      .replace('material.specularShininess = shininess;', 'material.specularShininess = vSpec.a;')
      .replace('#include <opaque_fragment>', 'if (vEmi.a > 1.5) outgoingLight = uEye; else if (vEmi.a > 0.5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'bossmerge1';
  return mat;
}

// root: rig.parts (the group every moving piece lives under). keep: meshes to leave alone.
// eyeMat: boss.js's eye-glow MeshBasicMaterial (its colour drives mode 2).
export function mergeRig(root, keep, eyeMat) {
  root.updateMatrixWorld(true);
  const list = [];
  root.traverse((o) => {
    if (!o.isMesh || keep.has(o) || o.isSkinnedMesh || o.isInstancedMesh) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent || !(m.isMeshPhongMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial)) return;
    if (o.morphTargetInfluences && o.morphTargetInfluences.some((w) => w > 0)) return;
    if (!o.visible) return;
    list.push(o);
  });
  if (list.length < 2) return null;

  const bones = [], boneIx = new Map();
  const pos = [], col = [], spec = [], emi = [], skinI = [], skinW = [];
  _inv.copy(root.matrixWorld).invert();
  let renderOrder = 0;
  for (const o of list) {
    const bone = o.parent;
    if (!boneIx.has(bone)) { boneIx.set(bone, bones.length); bones.push(bone); }
    const bi = boneIx.get(bone), mat = o.material;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    _m.multiplyMatrices(_inv, o.matrixWorld);
    const flip = _m.determinant() < 0;
    const P = g.attributes.position, C = mat.vertexColors ? g.attributes.color : null;
    const mode = mat === eyeMat ? 2 : mat.isMeshBasicMaterial ? 1 : 0;
    const sp = mat.specular || _c.setRGB(0, 0, 0), sh = mat.shininess ?? 30, em = mat.emissive;
    const v = new THREE.Vector3(), base = mat.color;
    for (let t = 0; t < P.count; t += 3) {
      const order = flip ? [0, 2, 1] : [0, 1, 2]; // a mirrored piece keeps its faces pointing out
      for (const k of order) {
        const i = t + k;
        v.fromBufferAttribute(P, i).applyMatrix4(_m); pos.push(v.x, v.y, v.z);
        if (C) col.push(C.getX(i) * base.r, C.getY(i) * base.g, C.getZ(i) * base.b); else col.push(base.r, base.g, base.b);
        spec.push(sp.r, sp.g, sp.b, sh);
        emi.push(em ? em.r : 0, em ? em.g : 0, em ? em.b : 0, mode);
        skinI.push(bi, 0, 0, 0); skinW.push(1, 0, 0, 0);
      }
    }
    if (g !== o.geometry) g.dispose();
    renderOrder = Math.max(renderOrder, o.renderOrder);
  }
  for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aSpec', new THREE.Float32BufferAttribute(spec, 4));
  geo.setAttribute('aEmi', new THREE.Float32BufferAttribute(emi, 4));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinW, 4));
  geo.computeVertexNormals(); // flat shading ignores these, but the lights chunk expects the attribute
  const mesh = new THREE.SkinnedMesh(geo, mergedMaterial(eyeMat.color));
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false; // the bind-pose bounds don't follow the pieces
  root.add(mesh);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), mesh.matrixWorld); // inverses from the pieces as they are now
  return mesh;
}
