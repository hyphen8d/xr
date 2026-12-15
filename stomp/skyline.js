// KAIJU STOMP: scale cues in the sky.
// - A flat, wispy cloud bank in a ring just outside the railway, at normal standing eye height.
//   The buildings mostly hide it at normal size; with Mega Grow it becomes a sea of clouds below you.
// - Every 20-40 s a tiny airliner crosses in front of you just below your chin, leaving a contrail.
// Nothing here flies at your face and nothing moves the camera. 3 draw calls while a plane is up, 1 otherwise.
import * as THREE from 'three';

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();
const MAX_PUFFS = 90, TRAIL = 40;

// the airliner, merged into one vertex-coloured mesh
function planeGeometry() {
  const parts = [];
  const add = (geo, col, fn) => { fn(geo); const n = geo.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(geo.toNonIndexed()); };
  add(new THREE.CapsuleGeometry(0.018, 0.16, 4, 8), 0xf5f5f5, (g) => g.rotateZ(Math.PI / 2));
  add(new THREE.BoxGeometry(0.06, 0.005, 0.2), 0xf5f5f5, (g) => g.translate(0.01, 0, 0));
  add(new THREE.BoxGeometry(0.03, 0.004, 0.08), 0xf5f5f5, (g) => g.translate(-0.09, 0, 0));
  add(new THREE.BoxGeometry(0.04, 0.05, 0.004), 0x1e88e5, (g) => g.translate(-0.095, 0.03, 0));
  add(new THREE.BoxGeometry(0.17, 0.008, 0.038), 0x1e88e5, (g) => g.translate(0, 0.002, 0));
  const out = new THREE.BufferGeometry(), pos = [], nor = [], col = [];
  for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out; // nose points +x
}

export function createSkyline(scene) {
  const g = new THREE.Group(); scene.add(g);

  // ---- cloud bank
  const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.45, transparent: true, opacity: 0.72, depthWrite: false, flatShading: true });
  const cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cm, MAX_PUFFS);
  cloud.renderOrder = 2; cloud.frustumCulled = false; cloud.count = 0; g.add(cloud);

  // ---- airliner + contrail
  const plane = new THREE.Mesh(planeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  plane.visible = false; g.add(plane);
  const trail = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }), TRAIL);
  trail.frustumCulled = false; trail.count = 0; g.add(trail);
  const puffs = Array.from({ length: TRAIL }, () => ({ p: new THREE.Vector3(), age: 99, w: 0 }));
  let head = 0, emitT = 0, liveTrail = 0;
  const fly = { on: false, t: 0, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), size: 1 };
  let wait = 12; // first plane soon after you start

  function setCity(cityHalf, seed = 7) {
    const R = mulberry32(seed);
    let i = 0;
    for (let c = 0; c < 14 && i < MAX_PUFFS; c++) {
      const a = (c / 14) * Math.PI * 2 + R() * 0.3, r = cityHalf + 1.2 + R() * 2.5, y = 1.0 * (0.9 + R() * 0.25), n = 4 + (R() * 4 | 0), big = 0.5 + R() * 0.5;
      for (let j = 0; j < n && i < MAX_PUFFS; j++) {
        const off = (j - (n - 1) / 2) * big * 1.2, s = big * (0.7 + R() * 0.6);
        _m.compose(_p.set(Math.cos(a) * r - Math.sin(a) * off, y + (R() - 0.5) * 0.08, Math.sin(a) * r + Math.cos(a) * off + (R() - 0.5) * big), _q.identity(), _s.set(s * 1.5, s * 0.32, s));
        cloud.setMatrixAt(i++, _m);
      }
    }
    cloud.count = i; cloud.instanceMatrix.needsUpdate = true;
    fly.on = false; plane.visible = false; wait = 12;
    for (const q of puffs) q.age = 99;
  }

  // eye: camera world position; fwd: flat look direction; s: dolly scale
  function launch(eye, fwd, s) {
    const side = Math.random() < 0.5 ? 1 : -1;
    const right = _d.set(-fwd.z, 0, fwd.x);
    const ahead = (1.4 + Math.random() * 0.6) * s / 0.75, half = 3.2 * s / 0.75;
    const y = eye.y - (0.08 + Math.random() * 0.06) * s / 0.75; // just under your chin, above most roofs
    const mid = _p.copy(eye).addScaledVector(fwd, ahead); mid.y = y;
    const slant = (Math.random() - 0.5) * 0.6; // not quite square across your view
    fly.from.copy(mid).addScaledVector(right, -side * half).addScaledVector(fwd, slant * half);
    fly.to.copy(mid).addScaledVector(right, side * half).addScaledVector(fwd, -slant * half);
    fly.dur = 11 + Math.random() * 4; fly.t = 0; fly.on = true; fly.size = 1.8 * s / 0.75;
    plane.scale.setScalar(fly.size); plane.visible = true;
    const dir = _d.subVectors(fly.to, fly.from);
    plane.rotation.set(0, Math.atan2(-dir.z, dir.x), 0);
    plane.rotateX(side * 0.08); // a gentle bank
  }

  return {
    group: g, cloud, plane, setCity,
    // play: only send planes while you're smashing (not on the menu or between cities)
    update(dt, eye, fwd, s, play) {
      if (fly.on) {
        fly.t += dt;
        const k = fly.t / fly.dur;
        if (k >= 1) { fly.on = false; plane.visible = false; }
        else {
          plane.position.lerpVectors(fly.from, fly.to, k);
          emitT -= dt;
          if (emitT <= 0) { emitT = 0.09; const q = puffs[head]; head = (head + 1) % TRAIL; q.p.copy(plane.position).addScaledVector(_d.subVectors(fly.from, fly.to).normalize(), 0.13 * fly.size); q.age = 0; q.w = fly.size; }
        }
      } else if (play) {
        wait -= dt;
        if (wait <= 0) { launch(eye, fwd, s); wait = 20 + Math.random() * 20; }
      }
      // contrail: puffs swell then thin out over ~5 s
      let n = 0;
      for (const q of puffs) {
        if (q.age > 5) continue;
        q.age += dt;
        const f = q.age / 5, w = (0.01 + 0.03 * Math.min(1, q.age)) * (1 - f * f) * q.w;
        if (w <= 0.0005) continue;
        _m.compose(q.p, _q.identity(), _s.set(w * 1.6, w * 0.8, w * 1.6));
        trail.setMatrixAt(n++, _m);
      }
      liveTrail = n; trail.count = n; trail.visible = n > 0;
      if (n) trail.instanceMatrix.needsUpdate = true;
    },
    get flying() { return fly.on; },
    launchNow(eye, fwd, s) { launch(eye, fwd, s); }, // tests
    get trailCount() { return liveTrail; },
  };
}
