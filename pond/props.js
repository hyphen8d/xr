// Blossom Pond: garden props Matthew picked (2026-12-16).
//   - a stone water basin (tsukubai) with a bamboo spout that drips
//   - a red arched bridge over the back of the pond
//   - ferns and irises at the water's edge, lily pads with pink blooms on the water
// Kept cheap for the Quest: each kind is one merged mesh (about 8 draw calls in all).
//
//   const props = buildProps(root, { pond, pondShape, onDock, addShadow });  props.update(dt, t)
import * as THREE from 'three';
import * as TX from './textures.js';
import { merge, cardMat, lam, R, rand, V } from './scene.js';

export const BASIN = { x: -1.9, z: -3.4 };
// the bridge goes from the path side of the pond to a small island with a cherry tree and a lantern
export const ISLAND = { x: 8.4, z: -7.4, r: 1.35 };
export const BRIDGE = { x0: 1.0, x1: 7.35, z: -7.4, w: 1.0, rise: 0.75 };

export function buildProps(root, { pond, pondShape, onDock, addShadow, blocked, onPath, onRock }) {
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), M = (p, q, s) => new THREE.Matrix4().compose(p, q, s);
  const col = (h) => new THREE.Color(h);

  // ---------------- tsukubai: stone basin, bamboo spout on a post, a drop that falls every couple of seconds
  const basinParts = [], bambooParts = [];
  const bowl = new THREE.CylinderGeometry(0.3, 0.36, 0.34, 18); bowl.translate(0, 0.17, 0);
  basinParts.push([bowl, M(V(BASIN.x, 0, BASIN.z), Q.identity(), V(1, 1, 1)), col(0xffffff)]);
  const cane = new THREE.CylinderGeometry(1, 1, 1, 8);
  const post = V(BASIN.x - 0.62, 0, BASIN.z + 0.05);
  bambooParts.push([cane, M(V(post.x, 0.36, post.z), Q.identity(), V(0.045, 0.72, 0.045)), col(0x8a9a50)]);
  for (const y of [0.22, 0.48]) bambooParts.push([cane, M(V(post.x, y, post.z), Q.identity(), V(0.052, 0.025, 0.052)), col(0x6a7a3a)]); // nodes
  const spoutLen = 0.62, spoutQ = new THREE.Quaternion().setFromEuler(E.set(0, 0, -Math.PI / 2 + 0.12));
  bambooParts.push([cane, M(V(post.x + spoutLen / 2, 0.66, post.z), spoutQ, V(0.026, spoutLen, 0.026)), col(0x9aaa58)]);
  const stoneGeo = new THREE.DodecahedronGeometry(1, 0);
  for (const [dx, dz, s] of [[0.42, 0.25, 0.16], [-0.25, 0.38, 0.13], [0.3, -0.35, 0.12], [-0.4, -0.3, 0.14]]) basinParts.push([stoneGeo, M(V(BASIN.x + dx, s * 0.3, BASIN.z + dz), Q.setFromEuler(E.set(0, R(0, 6), 0)), V(s * 1.3, s * 0.6, s)), col(0xd8d4cc)]);
  const stoneMat = lam('rock', 0.6, 0.6, { vertexColors: true, color: 0xffffff });
  root.add(new THREE.Mesh(merge(basinParts), stoneMat));
  bambooParts.push([new THREE.CircleGeometry(0.25, 20).rotateX(-Math.PI / 2), M(V(BASIN.x, 0.344, BASIN.z), Q.identity(), V(1, 1, 1)), col(0x7ab0c0)]); // the water in the bowl
  root.add(new THREE.Mesh(merge(bambooParts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  addShadow(BASIN.x - 0.2, BASIN.z, 1.4, 1.1);

  const tip = V(post.x + spoutLen - 0.02, 0.6, post.z);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8f0ff }));
  root.add(drop);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  ring.position.set(tip.x, 0.348, tip.z); root.add(ring);
  let dropT = 0, ringT = 9;

  // ---------------- the red bridge: an arched deck of planks, red side beams, posts and rails
  const bp = [], box = new THREE.BoxGeometry(1, 1, 1), N = 18;
  const L = BRIDGE.x1 - BRIDGE.x0, at = (t) => V(BRIDGE.x0 + L * t, 0.14 + BRIDGE.rise * Math.sin(Math.PI * t), BRIDGE.z);
  const red = col(0xc23a22), wood = col(0x8a6a50), dark = col(0x2a2622);
  for (let i = 0; i < N; i++) {
    const a = at(i / N), b = at((i + 1) / N), mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromEuler(E.set(0, 0, Math.atan2(d.y, d.x)));
    bp.push([box, M(mid, q, V(d.length() + 0.02, 0.06, BRIDGE.w)), wood.clone().multiplyScalar(R(0.85, 1.05))]);
    for (const s of [-1, 1]) {
      bp.push([box, M(mid.clone().add(V(0, -0.08, s * (BRIDGE.w / 2 + 0.02))), q, V(d.length() + 0.02, 0.16, 0.08)), red]); // side beam
      bp.push([box, M(mid.clone().add(V(0, 0.55, s * (BRIDGE.w / 2 - 0.02))), q, V(d.length() + 0.02, 0.06, 0.07)), red]); // top rail
      bp.push([box, M(mid.clone().add(V(0, 0.3, s * (BRIDGE.w / 2 - 0.02))), q, V(d.length() + 0.02, 0.035, 0.04)), red]); // mid rail
    }
  }
  for (let i = 0; i <= N; i += 3) for (const s of [-1, 1]) {
    const p = at(i / N);
    bp.push([box, M(V(p.x, p.y + 0.28, p.z + s * (BRIDGE.w / 2 - 0.02)), Q.identity(), V(0.09, i === 0 || i === N ? 0.7 : 0.6, 0.09)), red]);
    if (i === 0 || i === N) bp.push([box, M(V(p.x, p.y + 0.66, p.z + s * (BRIDGE.w / 2 - 0.02)), Q.identity(), V(0.13, 0.08, 0.13)), dark]); // caps
  }
  for (const t of [0.22, 0.5, 0.78]) { const p = at(t); bp.push([box, M(V(p.x, (p.y - 0.4) / 2, p.z), Q.identity(), V(0.12, p.y + 0.4, BRIDGE.w * 0.8)), red.clone().multiplyScalar(0.7)]); } // piers into the water
  root.add(new THREE.Mesh(merge(bp), lam('wood', 1, 1, { vertexColors: true, color: 0xffffff, map: null, emissive: 0x1a0804 }))); // lacquered wood: grain from the normal map

  // ---------------- ferns and irises along the water's edge (cards, sway with the breeze)
  const fernPos = [], fernUv = [], fernCol = [], fernIdx = [];
  const frond = (base, ry, tilt, len, tint) => {
    const q = new THREE.Quaternion().setFromEuler(E.set(-tilt, ry, 0, 'YXZ'));
    const w = len * 0.32, corners = [[-w / 2, 0, 0, 0], [w / 2, 0, 1, 0], [w / 2, len, 1, 1], [-w / 2, len, 0, 1]];
    const i0 = fernPos.length / 3;
    for (const [x, y, u, v] of corners) {
      // bend the frond: the top droops forward
      const p = V(x, y * 0.85, -y * y * 0.35).applyQuaternion(q).add(base);
      fernPos.push(p.x, p.y, p.z); fernUv.push(u, v); fernCol.push(tint, tint, tint);
    }
    fernIdx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  };
  const irisParts = [], cross = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const irisTuft = merge([[cross, new THREE.Matrix4(), col(0xffffff)], [cross.clone().rotateY(Math.PI / 2), new THREE.Matrix4(), col(0xffffff)]]);
  const edge = (a, k) => V(pond.x + Math.cos(a) * pond.rx * pondShape(a) * k, 0, pond.z + Math.sin(a) * pond.rz * pondShape(a) * k);
  for (let i = 0; i < 30; i++) {
    const a = R(0, Math.PI * 2), p = edge(a, R(1.13, 1.32));
    if (onDock(p.x, p.z, 0.5) || (Math.abs(p.z - BRIDGE.z) < 0.9)) continue;
    if (onPath(p.x, p.z, 0.25) || onRock(p.x, p.z, 0.15)) continue; // never up through the stone path or a rock
    if (rand() < 0.55) {
      const n = 7 + Math.floor(rand() * 4), len = R(0.35, 0.55), tint = R(0.75, 1);
      for (let k = 0; k < n; k++) frond(p, (k / n) * Math.PI * 2 + R(-0.2, 0.2), R(0.5, 0.95), len * R(0.8, 1.1), tint);
    } else {
      const s = R(0.45, 0.7);
      irisParts.push([irisTuft, M(p, Q.setFromEuler(E.set(0, R(0, 3), 0)), V(s * 0.6, s, s * 0.6)), col(0xffffff).multiplyScalar(R(0.85, 1))]);
    }
  }
  // ferns scattered through the garden: under trees, by rocks, along the path
  for (let i = 0; i < 46; i++) {
    const a = R(0, Math.PI * 2), d = R(2, 15), x = Math.cos(a) * d, z = Math.sin(a) * d - 8;
    if (blocked(x, z, 0.4)) continue;
    const n = 6 + Math.floor(rand() * 4), len = R(0.3, 0.55), tint = R(0.7, 1);
    for (let k = 0; k < n; k++) frond(V(x, 0, z), (k / n) * Math.PI * 2 + R(-0.2, 0.2), R(0.5, 0.95), len * R(0.8, 1.1), tint);
  }
  // a few ferns by the basin and the deck too
  for (const [x, z] of [[BASIN.x - 0.9, BASIN.z - 0.5], [BASIN.x + 0.5, BASIN.z - 0.6], [-1.4, -1.2]]) for (let k = 0; k < 8; k++) frond(V(x, 0, z), (k / 8) * Math.PI * 2, R(0.55, 0.9), R(0.35, 0.5), R(0.8, 1));
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fernPos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fernUv, 2));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fernCol, 3)); fg.setIndex(fernIdx); fg.computeVertexNormals();
  const fernMat = cardMat(TX.fernTex(), 0xb8e090); root.add(new THREE.Mesh(fg, fernMat));
  const irisMat = cardMat(TX.irisTex()); if (irisParts.length) root.add(new THREE.Mesh(merge(irisParts), irisMat));

  // ---------------- lily pads with a few pink blooms, floating on the pond
  const lp = [], pad = new THREE.CircleGeometry(1, 14, 0.35, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2);
  const petal = new THREE.PlaneGeometry(0.05, 0.1).translate(0, 0.05, 0);
  for (let i = 0; i < 22; i++) {
    const a = R(0, Math.PI * 2), k = R(0.45, 0.88), p = edge(a, k); p.y = 0.012;
    if (onDock(p.x, p.z, 0.3) || Math.abs(p.z - BRIDGE.z) < 0.7 || Math.hypot(p.x - ISLAND.x, p.z - ISLAND.z) < ISLAND.r + 0.3) continue;
    const s = R(0.13, 0.26);
    lp.push([pad, M(p, Q.setFromEuler(E.set(0, R(0, 6.3), 0)), V(s, 1, s)), col(0x4a7a30).multiplyScalar(R(0.85, 1.15))]);
    if (rand() < 0.35) for (let j = 0; j < 8; j++) {
      const ry = (j / 8) * Math.PI * 2, q = new THREE.Quaternion().setFromEuler(E.set(-(j % 2 ? 0.5 : 0.85), ry, 0, 'YXZ'));
      lp.push([petal, M(V(p.x, 0.02, p.z), q, V(1, 1, 1)), col(j % 2 ? 0xf4b8cc : 0xfde4ec)]);
    }
  }
  root.add(new THREE.Mesh(merge(lp), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  let landed = true;
  function update(dt) {
    dropT += dt;
    const fallT = dropT % 2.2;
    if (fallT < 0.25) { landed = false; drop.visible = true; drop.position.set(tip.x, tip.y - 0.01, tip.z); drop.scale.setScalar(Math.max(0.05, fallT / 0.25)); }
    else {
      const f = Math.min(1, (fallT - 0.25) / 0.22);
      drop.position.set(tip.x, tip.y - 0.01 - f * f * 0.25, tip.z); drop.scale.setScalar(1); drop.visible = f < 1;
      if (f >= 1 && !landed) { landed = true; ringT = 0; }
    }
    ringT += dt;
    const r = Math.min(1, ringT / 0.9); ring.scale.setScalar(0.03 + r * 0.2); ring.material.opacity = (1 - r) * 0.55; ring.visible = r < 1; // no draw once it has faded
  }
  return { update, basin: BASIN, bridge: BRIDGE };
}
