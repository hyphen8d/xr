// Mech Garage: the hangar room around the workbench. Static, so it is merged into a few meshes.
//
//   const room = buildGarage(scene, renderer)
//   room.root            Group to hide while piloting (pilot.js has its own yard)
//   room.bench           { top: y of the bench top, turntable: Vector3 centre of the turntable top }
//   room.setBayMech(obj) puts a full-size copy of the current build in the big bay behind the bench
//   room.update(t)       slow blinking lights
// The player sits at the origin facing -z. The bench is a desk-height table right in front (seated-friendly);
// the bay with the full-size mech is behind it, so he looks up at what he is building.
import * as THREE from 'three';
import { merge } from './parts.js';

const BENCH_TOP = 0.74;
const DARKC = 0x2a2e34;

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a soft studio-like environment so the metal has something to reflect (no image files)
function makeEnv(renderer) {
  const env = new THREE.Scene();
  const g = new THREE.SphereGeometry(10, 32, 16), cols = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 10; const c = new THREE.Color(0x24262a).lerp(new THREE.Color(0xa8b4c4), (t + 1) / 2); cols.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w] of [[0, 9, 0, 6], [-5, 7, -4, 3], [5, 7, -4, 3], [0, 4, 8, 4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); }
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(env, 0.04).texture; pm.dispose();
  return tex;
}

export function buildGarage(scene, renderer) {
  scene.environment = makeEnv(renderer);
  scene.background = new THREE.Color(0x15181c);
  scene.fog = new THREE.Fog(0x15181c, 14, 34);
  const root = new THREE.Group(); root.name = 'garage'; scene.add(root);

  // ---- lights: soft fill, one shadowing key light over the bench, warm bench lamp, cool bay lights
  root.add(new THREE.HemisphereLight(0xc8d6ea, 0x2a2622, 0.9));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.0); key.position.set(1.2, 4, 0.8); key.target.position.set(0, BENCH_TOP, -0.6);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const sc = key.shadow.camera; sc.left = -1.2; sc.right = 1.2; sc.top = 1.2; sc.bottom = -1.2; sc.near = 1; sc.far = 7;
  key.shadow.bias = -0.0008; key.shadow.normalBias = 0.01; root.add(key, key.target);
  const lamp = new THREE.PointLight(0xffd9a0, 2.2, 2.4, 1.6); lamp.position.set(-0.55, 1.25, -0.6); root.add(lamp);
  const bayL = new THREE.SpotLight(0xbfd8ff, 60, 18, 0.6, 0.5, 1.2); bayL.position.set(0, 9, -3.5); bayL.target.position.set(0, 2, -7.5); root.add(bayL, bayL.target);
  for (const x of [-4.5, 4.5]) { const l = new THREE.PointLight(0xffb070, 8, 9, 1.4); l.position.set(x, 3.2, -5); root.add(l); }

  // ---- textures: concrete floor with painted lines, hazard stripes, wall panels
  const floorTex = canvasTex(512, 512, (g) => {
    g.fillStyle = '#5a5d61'; g.fillRect(0, 0, 512, 512);
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2500; i++) { const v = 70 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.25)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 8, 2 + r() * 8); }
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(30,28,26,${0.08 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 60, 10 + r() * 30, r() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(30,30,30,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 7);
  const stripeTex = canvasTex(128, 32, (g) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#1c1c1c'; for (let i = -32; i < 160; i += 32) { g.beginPath(); g.moveTo(i, 32); g.lineTo(i + 16, 32); g.lineTo(i + 32, 0); g.lineTo(i + 16, 0); g.fill(); } });
  stripeTex.wrapS = THREE.RepeatWrapping;
  const wallTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#3c434c'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#262b31'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 250); g.lineWidth = 3; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
    g.fillStyle = '#2a3036'; for (let y = 14; y < 256; y += 40) for (const x of [14, 114, 142, 242]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 200, 256, 56);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(8, 3);

  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.8 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  const L = { matte: [], metal: [], glow: [] };
  const B = new THREE.BoxGeometry(1, 1, 1), C = new THREE.CylinderGeometry(1, 1, 1, 12);
  const put = (role, geo, c, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => L[role].push([geo, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)), new THREE.Color(c)]);
  const box = (role, c, w, h, d, x, y, z, rx, ry, rz) => put(role, B, c, w, h, d, x, y, z, rx, ry, rz);
  const cyl = (role, c, r, h, x, y, z, rx, ry, rz) => put(role, C, c, r, h, r, x, y, z, rx, ry, rz);

  // floor, walls, ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 20), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.75, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -4); floor.receiveShadow = true; root.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8, metalness: 0.2 });
  const wall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); };
  wall(16, 10, 0, 5, -12, 0); wall(20, 10, -8, 5, -4, Math.PI / 2); wall(20, 10, 8, 5, -4, -Math.PI / 2); wall(16, 10, 0, 5, 4, Math.PI);
  box('matte', 0x1b1e22, 16, 0.2, 20, 0, 10, -4);
  // painted floor lines: a bay rectangle round the big mech, a walkway
  for (const [w, d, x, z] of [[5.6, 0.12, 0, -5], [5.6, 0.12, 0, -10.4], [0.12, 5.4, -2.8, -7.7], [0.12, 5.4, 2.8, -7.7], [0.1, 8, -6, -4], [0.1, 8, 6, -4]]) box('matte', 0xd9b02e, w, 0.006, d, x, 0.004, z);
  const hazard = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.3), new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.7 }));
  stripeTex.repeat.set(10, 1); hazard.rotation.x = -Math.PI / 2; hazard.position.set(0, 0.007, -4.8); root.add(hazard);

  // the big hangar door behind the bay, with its warning band and lights
  box('metal', 0x59616b, 7, 7.5, 0.2, 0, 3.75, -11.85);
  for (let i = 0; i < 15; i++) box('metal', 0x464d56, 7, 0.06, 0.24, 0, 0.3 + i * 0.5, -11.8);
  box('metal', 0x2c3138, 0.5, 8, 0.6, -3.75, 4, -11.7); box('metal', 0x2c3138, 0.5, 8, 0.6, 3.75, 4, -11.7); box('metal', 0x2c3138, 8, 0.6, 0.6, 0, 7.9, -11.7);
  for (const x of [-3.75, 3.75]) for (let i = 0; i < 4; i++) box('glow', i % 2 ? 0xff9a2a : 0x3a2a1a, 0.18, 0.18, 0.05, x, 1.5 + i * 1.6, -11.38);
  const doorBand = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.5), new THREE.MeshStandardMaterial({ map: stripeTex.clone(), roughness: 0.6 }));
  doorBand.material.map.repeat.set(12, 1); doorBand.material.map.needsUpdate = true; doorBand.position.set(0, 7.25, -11.72); root.add(doorBand);

  // the gantry round the bay: four columns, a top frame, a catwalk at chest height of the big mech, ladder
  for (const x of [-3.2, 3.2]) for (const z of [-5.4, -9.8]) { box('metal', 0xc79a2a, 0.25, 8.4, 0.25, x, 4.2, z); }
  for (const z of [-5.4, -9.8]) box('metal', 0xc79a2a, 6.65, 0.3, 0.3, 0, 8.3, z);
  for (const x of [-3.2, 3.2]) box('metal', 0xc79a2a, 0.3, 0.3, 4.65, x, 8.3, -7.6);
  for (const x of [-2.6, 2.6]) { box('metal', 0x3a4048, 1.1, 0.08, 4.4, x, 5.0, -7.6); box('metal', 0xc79a2a, 0.04, 0.04, 4.4, x + Math.sign(x) * 0.55, 6.0, -7.6); box('metal', 0xc79a2a, 0.04, 0.04, 4.4, x - Math.sign(x) * 0.55, 6.0, -7.6); for (let k = 0; k < 6; k++) box('metal', 0xc79a2a, 0.04, 1.0, 0.04, x - Math.sign(x) * 0.55, 5.5, -9.6 + k * 0.8); }
  for (let k = 0; k < 16; k++) box('metal', 0x8a9099, 0.5, 0.04, 0.04, -3.2, 0.3 + k * 0.3, -5.2);
  // a chain hoist on the top frame
  box('metal', 0x2c3138, 0.4, 0.3, 0.3, 1.5, 8.0, -5.4); cyl('metal', 0x8a9099, 0.02, 3.4, 1.5, 6.2, -5.4); box('metal', 0xd9b02e, 0.3, 0.2, 0.12, 1.5, 4.4, -5.4);
  // ceiling light strips
  for (const x of [-4, 0, 4]) for (const z of [-1, -5, -9]) { box('metal', 0x2c3138, 0.3, 0.12, 2.4, x, 9.6, z); box('glow', 0xeaf2ff, 0.2, 0.04, 2.2, x, 9.53, z); }
  // workshop clutter along the sides: tool chests, barrels, crates, a shelf of spare parts
  const rnd = (() => { let s = 9; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (const [x, z, c] of [[-6.8, -2, 0xb8322a], [-6.8, -3.3, 0x2f5fa8], [6.8, -2.6, 0xb8322a]]) {
    box('metal', c, 0.9, 1.1, 0.6, x, 0.55, z); for (let i = 0; i < 5; i++) box('metal', 0x9aa2ab, 0.6, 0.03, 0.02, x + (x < 0 ? 0.31 : -0.31), 0.25 + i * 0.18, z, 0, Math.PI / 2, 0);
  }
  for (let i = 0; i < 5; i++) { const x = 5.6 + rnd() * 1.6, z = -7 - rnd() * 3; cyl('metal', [0x2f6a3a, 0x8a3a2a, 0x3a4a6a][i % 3], 0.3, 0.9, x, 0.45, z); cyl('metal', 0x222222, 0.31, 0.04, x, 0.6, z); }
  for (let i = 0; i < 4; i++) box('matte', 0x8a6a42, 0.9, 0.7, 0.9, -6.2 + (i % 2) * 0.2, 0.35 + (i > 1 ? 0.7 : 0), -8 + (i % 2) * 1.0, 0, rnd() * 0.3, 0);
  for (let r = 0; r < 3; r++) { box('metal', 0x3a4048, 0.6, 0.05, 4, 7.6, 1.2 + r * 1.2, -7); for (let k = 0; k < 4; k++) box('metal', [0x8c939a, 0xe0702a, 0x5b6b4e][(r + k) % 3], 0.35, 0.35, 0.5, 7.55, 1.42 + r * 1.2, -8.5 + k * 1.0); }
  // warning lights over the door (blink in update)
  const beacons = [];
  for (const x of [-3.2, 3.2]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8a20, toneMapped: false })); m.position.set(x, 8.7, -5.4); root.add(m); beacons.push(m); }

  // ---- the workbench (desk height, right in front): steel frame, dark top with a worn edge, trays, lamp
  const bz = -0.62;
  box('matte', 0x30353c, 2.0, 0.05, 0.78, 0, BENCH_TOP - 0.025, bz);
  box('metal', 0x8a9099, 2.02, 0.02, 0.8, 0, BENCH_TOP - 0.06, bz);
  box('metal', 0xd9b02e, 2.02, 0.04, 0.02, 0, BENCH_TOP - 0.03, bz + 0.4);
  for (const x of [-0.95, 0.95]) for (const z of [bz - 0.34, bz + 0.34]) box('metal', 0x3a4048, 0.06, BENCH_TOP - 0.06, 0.06, x, (BENCH_TOP - 0.06) / 2, z);
  box('metal', 0x3a4048, 1.9, 0.04, 0.04, 0, 0.18, bz - 0.34); box('matte', 0x30353c, 1.9, 0.03, 0.6, 0, 0.16, bz);
  // trays: left (heads, cores), right (arms, backpack, legs)
  for (const [x, w] of [[-0.68, 0.56], [0.68, 0.56]]) {
    box('metal', 0x23272c, w, 0.015, 0.62, x, BENCH_TOP + 0.008, bz - 0.04);
    for (const dz of [-0.31, 0.31]) box('metal', 0x3a4048, w, 0.03, 0.015, x, BENCH_TOP + 0.02, bz - 0.04 + dz);
    for (const dx of [-w / 2, w / 2]) box('metal', 0x3a4048, 0.015, 0.03, 0.62, x + dx, BENCH_TOP + 0.02, bz - 0.04);
  }
  // turntable: a steel base and a ring of glowing lights
  const tt = new THREE.Vector3(0, BENCH_TOP + 0.035, bz - 0.1);
  cyl('metal', 0x23272c, 0.25, 0.03, tt.x, BENCH_TOP + 0.015, tt.z);
  // bench lamp (left)
  box('metal', 0x2c3138, 0.12, 0.02, 0.12, -0.85, BENCH_TOP + 0.01, bz - 0.3);
  cyl('metal', 0x8a9099, 0.012, 0.45, -0.82, BENCH_TOP + 0.22, bz - 0.28, 0, 0, -0.25);
  cyl('metal', 0x8a9099, 0.012, 0.35, -0.68, BENCH_TOP + 0.5, bz - 0.28, 0, 0, 1.1);
  cyl('metal', 0xd9b02e, 0.06, 0.08, -0.53, BENCH_TOP + 0.47, bz - 0.28, 0, 0, 0.6); cyl('glow', 0xffe6b0, 0.045, 0.01, -0.51, BENCH_TOP + 0.43, bz - 0.28, 0, 0, 0.6);

  for (const [role, mat] of [['matte', matte], ['metal', metal], ['glow', glow]]) {
    if (!L[role].length) continue;
    const m = new THREE.Mesh(merge(L[role]), mat); m.receiveShadow = role !== 'glow'; m.castShadow = false; root.add(m);
  }

  // the big bay where the full-size copy of your build stands
  const bay = new THREE.Group(); bay.position.set(0, 0, -7.6); bay.scale.setScalar(3.2); root.add(bay);
  let bayMech = null;
  function setBayMech(obj) { if (bayMech) bay.remove(bayMech); bayMech = obj; if (obj) { obj.traverse(o => { if (o.isMesh) o.castShadow = false; }); bay.add(obj); } }

  return {
    root, bay,
    bench: { top: BENCH_TOP, z: bz, turntable: tt, stripeTex },
    setBayMech,
    update(t) { const on = Math.sin(t * 3) > 0; for (const b of beacons) b.material.color.setHex(on ? 0xff8a20 : 0x3a2410); },
  };
}
