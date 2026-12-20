// Gold bolts to grab: trails that weave down the alley. Run through one, or reach out and touch it.
// One InstancedMesh for every bolt (they spin), plus a little pool of pop sparkles.
import * as THREE from 'three';

export function createBolts(scene, { length = 110, rnd = Math.random } = {}) {
  const spots = [];
  // a trail of 5 every ~9 m, swinging from side to side; some high (reach up), some low
  for (let z = -7; z > -length + 4; z -= 8 + rnd() * 3) {
    const x0 = (rnd() - 0.5) * 3.2, x1 = (rnd() - 0.5) * 3.2, y = rnd() < 0.25 ? 1.55 : 1.0;
    for (let i = 0; i < 5; i++) spots.push(new THREE.Vector3(x0 + (x1 - x0) * i / 4, y + Math.sin(i / 4 * Math.PI) * 0.18, z - i * 1.1));
  }
  const geo = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 6); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffc93a, emissive: 0xb86e00, emissiveIntensity: 0.6 });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length); mesh.frustumCulled = false; scene.add(mesh);
  const got = spots.map(() => false);
  // pop sparkles: a gold ring that grows and fades
  const pops = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.13, 16), new THREE.MeshBasicMaterial({ color: 0xffe36b, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    p.visible = false; scene.add(p); pops.push({ p, t: 1 });
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3();
  let count = 0, spin = 0;
  function draw() {
    for (let i = 0; i < spots.length; i++) M.compose(spots[i], Q.setFromAxisAngle(Y, spin + i * 0.7), got[i] ? ZERO : ONE), mesh.setMatrixAt(i, M);
    mesh.instanceMatrix.needsUpdate = true;
  }
  draw();
  return {
    mesh,
    get count() { return count; },
    get total() { return spots.length; },
    reset() { got.fill(false); count = 0; draw(); },
    // body: the player's position (feet), hands: world positions of hands (or none). Returns bolts grabbed now.
    update(dt, body, hands = [], camera) {
      spin += dt * 3; let n = 0;
      for (let i = 0; i < spots.length; i++) {
        if (got[i]) continue; const s = spots[i];
        const near = Math.abs(s.z - body.z) < 0.7 && Math.abs(s.x - body.x) < 0.75;
        if (near || hands.some(h => h && h.distanceToSquared(s) < 0.09)) {
          got[i] = true; count++; n++;
          const p = pops.find(q => q.t >= 1) || pops[0]; p.t = 0; p.p.position.copy(s); p.p.visible = true;
        }
      }
      for (const q of pops) if (q.t < 1) { q.t = Math.min(1, q.t + dt * 2.5); q.p.scale.setScalar(1 + q.t * 4); q.p.material.opacity = 1 - q.t; if (camera) q.p.quaternion.copy(camera.getWorldQuaternion(Q)); if (q.t >= 1) q.p.visible = false; }
      draw();
      return n;
    },
  };
}
