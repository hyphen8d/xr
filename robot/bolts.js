// Gold bolts to grab: rows of 5 along the track. Run through one, or reach out and touch it.
// Each bolt is a real hex-head bolt with a threaded shank (so it reads as a bolt, not a coin), all in
// one InstancedMesh. Grab a whole row and you get a ROW BONUS: a gold burst, a pop-up, +5 bolts.
import * as THREE from 'three';
import { makeSign } from './yard.js';

export const ROW = 5, ROW_BONUS = 5;

// merge a few simple geometries (position + normal) into one
function merge(list) {
  const pos = [], nor = [];
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
function boltGeometry() {
  const head = new THREE.CylinderGeometry(0.1, 0.1, 0.07, 6).translate(0, 0.1, 0);      // hex head
  const washer = new THREE.CylinderGeometry(0.085, 0.085, 0.012, 8).translate(0, 0.06, 0);
  const shank = new THREE.CylinderGeometry(0.036, 0.036, 0.2, 6, 1, true).translate(0, -0.045, 0);
  const parts = [head, washer, shank];
  for (let i = 0; i < 4; i++) parts.push(new THREE.TorusGeometry(0.039, 0.01, 3, 8).rotateX(Math.PI / 2).translate(0, -0.01 - i * 0.04, 0)); // threads
  const g = merge(parts); g.scale(1.3, 1.3, 1.3); g.rotateZ(0.35); // a jaunty tilt, so it spins like a bolt and not a flat coin
  return g;
}

// rows: [{ a, b }] start and end points on the floor for each row of 5 (main.js lays them along the track)
export function createBolts(scene, { rows: lines = [], rnd = Math.random } = {}) {
  const spots = [], rowOf = [];
  // some rows hang high (reach up), most at hand height, with a little hump in the middle
  lines.forEach(({ a, b, y: high }, r) => {
    const y = high ?? (rnd() < 0.25 ? 1.55 : 1.0);
    for (let i = 0; i < ROW; i++) { spots.push(new THREE.Vector3().lerpVectors(a, b, i / (ROW - 1)).setY(y + a.y + (b.y - a.y) * i / (ROW - 1) + Math.sin(i / 4 * Math.PI) * 0.18)); rowOf.push(r); }
  });
  const rows = rowOf.length ? rowOf[rowOf.length - 1] + 1 : 0;
  const mat = new THREE.MeshLambertMaterial({ color: 0xffcf4a, emissive: 0x9a5a00, emissiveIntensity: 0.55, flatShading: true });
  const mesh = new THREE.InstancedMesh(boltGeometry(), mat, spots.length); mesh.frustumCulled = false; scene.add(mesh);
  const home = spots.map(p => p.clone()); // (the Magnet power-up moves bolts; reset puts them back)
  const got = spots.map(() => false), rowGot = new Array(rows).fill(0);

  // pop ring for every bolt
  const pops = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.13, 16), new THREE.MeshBasicMaterial({ color: 0xffe36b, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    p.visible = false; scene.add(p); pops.push({ p, t: 1 });
  }
  // row bonus: a big gold shock ring, a shower of little bolts-bits, and a ROW BONUS pop-up sign
  const BITS = 28;
  const bitMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xffd84a, fog: false }), BITS * 2);
  bitMesh.frustumCulled = false; scene.add(bitMesh);
  const bursts = [0, 1].map((k) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    ring.visible = false; scene.add(ring);
    const sign = makeSign('ROW BONUS!', '#ff7a1a', '#ffffff', 1.5, `+${ROW_BONUS} Bolts`); sign.visible = false; sign.renderOrder = 5; sign.material.depthTest = false; scene.add(sign);
    const bits = Array.from({ length: BITS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3() }));
    return { k, ring, sign, bits, t: 9, at: new THREE.Vector3() };
  });
  let nextBurst = 0;
  function burst(at, camera, tmpQ) {
    const b = bursts[nextBurst++ % 2]; b.t = 0; b.at.copy(at);
    for (const q of b.bits) { q.p.copy(at); q.v.set(rnd() - 0.5, rnd() * 0.9 + 0.2, rnd() - 0.5).normalize().multiplyScalar(2.5 + rnd() * 2.5); }
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(), S = new THREE.Vector3(), camQ = new THREE.Quaternion(), fwd = new THREE.Vector3();
  let count = 0, spin = 0, rowsDone = 0;
  // only bolts not yet grabbed and within 70 m are drawn: they're packed into the first instance slots
  const near2 = 70 * 70;
  function draw(at) {
    let n = 0;
    for (let i = 0; i < spots.length; i++) {
      if (got[i] || (at && (spots[i].x - at.x) ** 2 + (spots[i].z - at.z) ** 2 > near2)) continue;
      mesh.setMatrixAt(n++, M.compose(spots[i], Q.setFromAxisAngle(Y, spin + i * 0.7), ONE));
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  }
  function drawBits() {
    let n = 0;
    for (const b of bursts) for (const q of b.bits) { M.compose(q.p, Q.identity(), b.t < 1.2 ? S.setScalar(1 - b.t / 1.2) : ZERO); bitMesh.setMatrixAt(n++, M); }
    bitMesh.instanceMatrix.needsUpdate = true;
  }
  draw(); drawBits();
  return {
    mesh, spots,
    get count() { return count; },
    get total() { return spots.length; },
    get rows() { return rows; },
    get rowsDone() { return rowsDone; },
    // grab every bolt within r of p (used when you hop over a crate wall: the bolts on top come with you)
    grabAround(p, r, mult = 1) {
      const out = [];
      for (let i = 0; i < spots.length; i++) if (!got[i] && spots[i].distanceToSquared(p) < r * r) {
        got[i] = true; count += mult; const rr = rowOf[i], k = rowGot[rr]++, full = rowGot[rr] === ROW;
        if (full) { rowsDone++; count += ROW_BONUS * mult; burst(spots[i]); }
        out.push({ k, row: full, got: mult + (full ? ROW_BONUS * mult : 0) });
      }
      return out;
    },
    add(n) { count += n; }, // bonus bolts from elsewhere (near misses)
    reset() { spots.forEach((p, i) => p.copy(home[i])); got.fill(false); rowGot.fill(0); count = 0; rowsDone = 0; for (const b of bursts) b.t = 9; draw(); },
    // body: the player's position, hands: world positions of hands. Returns what was grabbed this frame:
    // [{ k: place in its row 0-4, row: true when that finished the whole row, got: bolts added }]
    // mult: the combo multiplier (each bolt, and the row bonus, counts that many times)
    update(dt, body, hands = [], camera, mult = 1) {
      spin += dt * 3.5; const out = [];
      if (camera) camera.getWorldQuaternion(camQ);
      for (let i = 0; i < spots.length; i++) {
        if (got[i]) continue; const s = spots[i];
        const near = (s.z - body.z) ** 2 + (s.x - body.x) ** 2 < 0.55 && Math.abs(s.y - (body.y ?? s.y)) < 0.85;
        if (near || hands.some(h => h && h.distanceToSquared(s) < 0.09)) {
          got[i] = true; count += mult;
          const r = rowOf[i], k = rowGot[r]++, full = rowGot[r] === ROW;
          const p = pops.find(q => q.t >= 1) || pops[0]; p.t = 0; p.p.position.copy(s); p.p.visible = true;
          if (full) { rowsDone++; count += ROW_BONUS * mult; burst(s); }
          out.push({ k, row: full, got: mult + (full ? ROW_BONUS * mult : 0) });
        }
      }
      for (const q of pops) if (q.t < 1) { q.t = Math.min(1, q.t + dt * 2.5); q.p.scale.setScalar(1 + q.t * 4); q.p.material.opacity = 1 - q.t; q.p.quaternion.copy(camQ); if (q.t >= 1) q.p.visible = false; }
      for (const b of bursts) {
        if (b.t > 2) { b.ring.visible = b.sign.visible = false; continue; }
        b.t += dt;
        b.ring.visible = b.t < 0.6; b.ring.position.copy(b.at); b.ring.quaternion.copy(camQ); b.ring.scale.setScalar(1 + b.t * 9); b.ring.material.opacity = Math.max(0, 1 - b.t / 0.6);
        for (const q of b.bits) { q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); }
        // the sign pops up big, settles, floats up and fades; it rides along a little ahead of you
        const pop = b.t < 0.18 ? b.t / 0.18 * 1.3 : b.t < 0.3 ? 1.3 - (b.t - 0.18) / 0.12 * 0.3 : 1;
        b.sign.visible = b.t < 1.8; b.sign.scale.setScalar(pop); b.sign.material.opacity = b.t < 1.3 ? 1 : Math.max(0, 1 - (b.t - 1.3) / 0.5);
        fwd.set(0, 0, -1).applyQuaternion(camQ); fwd.y = 0; fwd.normalize();
        b.sign.position.set(body.x, body.y ?? 1.3, body.z).addScaledVector(fwd, 2.4); b.sign.position.y += 0.35 + b.t * 0.35; b.sign.quaternion.copy(camQ);
      }
      draw(body); drawBits();
      return out;
    },
  };
}
