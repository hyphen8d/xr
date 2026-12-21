// The junkyard: a maze (see maze.js) with walls of junk piles, from the start pad to the Escape Gate.
// Every junk type (crushed cars, tyres, barrels, crates, fridges, dirt mounds, crane beams) is one
// InstancedMesh, so the whole yard is a handful of draw calls. Seeded, so a seed gives the same yard.
import * as THREE from 'three';

const CAR = [0xd24a3a, 0x3a7ad2, 0x4aa65a, 0xe8b23a, 0x8a5ad2, 0x9aa6b2, 0x2ab8b0];

export function seeded(s) { s = (s >>> 0) % 2147483647 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function dirtTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#9a8262'; g.fillRect(0, 0, 256, 256);
  const r = seeded(3);
  for (let i = 0; i < 2600; i++) { const v = 120 + r() * 60 | 0; g.fillStyle = `rgba(${v},${v * 0.84 | 0},${v * 0.62 | 0},${0.25 + r() * 0.4})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  // two tyre tracks with tread marks, so speed reads well underfoot
  for (const x of [78, 160]) { g.fillStyle = 'rgba(70,52,36,.45)'; g.fillRect(x, 0, 20, 256); g.fillStyle = 'rgba(50,36,24,.5)'; for (let y = 0; y < 256; y += 16) g.fillRect(x, y, 20, 6); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function skyDome(top, bottom) {
  const r = 300, g = new THREE.SphereGeometry(r, 24, 12), cols = [], p = g.attributes.position, a = new THREE.Color(top), b = new THREE.Color(bottom);
  for (let i = 0; i < p.count; i++) { const t = Math.max(0, Math.min(1, p.getY(i) / r * 1.6 + 0.15)); const c = b.clone().lerp(a, t); cols.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

export function buildYard(scene, { maze, seed = 7 } = {}) {
  const length = maze.length, half = maze.W * maze.C / 2, rnd = seeded(seed), root = new THREE.Group(); scene.add(root);
  scene.background = new THREE.Color(0xffc89a);
  scene.fog = new THREE.Fog(0xf2c6a0, 16, 62);
  root.add(new THREE.HemisphereLight(0xffe8cf, 0x5a4a3a, 1.6));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2); sun.position.set(14, 18, 10); root.add(sun);
  const sky = skyDome(0x6aa0e8, 0xffcf9a); sky.renderOrder = -1; root.add(sky);

  // ground: a textured floor under the maze and plain dirt beyond
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0x8a7458 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.01; root.add(outer);
  const fw = half * 2 + 4, fd = length + maze.C + 4, tex = dirtTexture(); tex.repeat.set(fw / 6, fd / 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(((maze.W - 1) / 2 - (maze.W >> 1)) * maze.C, 0, -fd / 2 + maze.C / 2 + 2); root.add(floor);

  // junk kit: collect a matrix (and colour) per piece, then make one InstancedMesh per kind
  const kinds = {
    car: { geo: new THREE.BoxGeometry(1.9, 0.45, 0.95), list: [] },
    glass: { geo: new THREE.BoxGeometry(0.62, 0.12, 0.9), list: [], color: 0x6fa8c8 },
    tyre: { geo: new THREE.TorusGeometry(0.32, 0.13, 6, 12), list: [], color: 0x24242a },
    barrel: { geo: new THREE.CylinderGeometry(0.3, 0.3, 0.85, 10), list: [] },
    crate: { geo: new THREE.BoxGeometry(0.8, 0.8, 0.8), list: [] },
    fridge: { geo: new THREE.BoxGeometry(0.7, 1.4, 0.6), list: [], color: 0xe8eef2 },
    mound: { geo: new THREE.IcosahedronGeometry(1, 1), list: [] },
    beam: { geo: new THREE.BoxGeometry(1, 1, 1), list: [] },
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const put = (k, x, y, z, rx, ry, rz, sx = 1, sy = sx, sz = sx, color) => {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    kinds[k].list.push({ m: M.clone(), c: color }); return M.clone();
  };
  const OFF = new THREE.Matrix4().makeTranslation(0.2, 0.25, 0);
  function junk(x, y, z) {
    const k = rnd(), s = 0.75 + rnd() * 0.55, ry = rnd() * 6.28, rz = (rnd() - 0.5) * 0.5;
    if (k < 0.4) { const m = put('car', x, y, z, 0, ry, rz, s, s, s, CAR[rnd() * CAR.length | 0]); kinds.glass.list.push({ m: m.multiply(OFF) }); }
    else if (k < 0.6) put('tyre', x, y, z, Math.PI / 2 + (rnd() - 0.5) * 0.9, ry, 0, s);
    else if (k < 0.75) put('barrel', x, y, z, 0, ry, rz, s, s, s, [0x2a6ad2, 0xd24a3a, 0x3a9a5a][rnd() * 3 | 0]);
    else if (k < 0.92) put('crate', x, y, z, 0, ry, rz, s, s, s, [0xb8864a, 0xa8763a, 0xc89a5a][rnd() * 3 | 0]);
    else put('fridge', x, y, z, 0, ry, rz * 0.5, s);
  }
  function pile(x, z, w, d, h, n) {
    put('mound', x, 0, z, 0, rnd() * 6, 0, w * 0.55, h * 0.6, d * 0.55, [0x6e5e4a, 0x766450, 0x665640][rnd() * 3 | 0]);
    for (let i = 0; i < n; i++) {
      const u = rnd() - 0.5, v = rnd() - 0.5, top = h * (1 - (Math.abs(u) * 2) ** 2) * (1 - (Math.abs(v) * 2) ** 2);
      junk(x + u * w, Math.max(0.2, top * 0.6 * (0.7 + rnd() * 0.4)), z + v * d); // resting on the mound, not floating
    }
  }
  // the maze walls: two junk piles along every wall, and a mound on every corner where walls meet
  const posts = new Map();
  for (const [ax, az, bx, bz] of maze.walls) {
    const alongX = Math.abs(bx - ax) > 0.1, L = maze.C;
    for (const t of [0.25, 0.75]) {
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = 3.4 + rnd() * 1.6;
      alongX ? pile(x, z, L * 0.55, 1.5, h, 7) : pile(x, z, 1.5, L * 0.55, h, 7);
    }
    for (const [x, z] of [[ax, az], [bx, bz]]) posts.set(`${x.toFixed(1)},${z.toFixed(1)}`, [x, z]);
  }
  for (const [x, z] of posts.values()) { put('mound', x, 0, z, 0, rnd() * 6, 0, 1.2, 1.6 + rnd() * 1.4, 1.2, [0x6e5e4a, 0x766450, 0x665640][rnd() * 3 | 0]); junk(x, 1.2 + rnd(), z); }
  // the Escape Gate stands in a short lane of junk past the last wall
  for (const sx of [-1, 1]) pile(maze.gate.x + sx * (maze.C / 2 + 0.2), maze.gate.z - 3, 1.5, 6, 3, 8);
  // the yard beyond: low far hills and three big cranes
  for (let i = 0; i < 16; i++) put('mound', -150 + i * 20 + rnd() * 6, -4, -length - 40 - rnd() * 30, 0, rnd() * 6, 0, 14 + rnd() * 10, 6 + rnd() * 3, 14 + rnd() * 10, 0x7a6a58);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (half + 14) + rnd() * 6, z = -length * (0.35 + i * 0.25) - 14;
    const cx = i === 1 ? x + 22 : x * 1.8;
    put('beam', cx, 11, z, 0, 0, 0, 0.8, 22, 0.8, 0xe8a23a); put('beam', cx + 4, 22, z, 0, 0, 0, 18, 0.6, 0.6, 0xe8a23a); put('beam', cx + 12, 18, z, 0, 0, 0, 0.08, 8, 0.08, 0x333333);
    put('beam', cx + 12, 13.8, z, 0, 0, 0, 1.6, 0.5, 0.9, 0xc8443a);
  }
  const mats = {};
  let tris = 0;
  for (const [k, o] of Object.entries(kinds)) {
    const mat = new THREE.MeshLambertMaterial({ color: o.color ?? 0xffffff, flatShading: k === 'mound' });
    const im = new THREE.InstancedMesh(o.geo, mat, o.list.length);
    o.list.forEach((e, i) => { im.setMatrixAt(i, e.m); if (o.color == null) im.setColorAt(i, new THREE.Color(e.c ?? 0xffffff)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere(); root.add(im); mats[k] = im;
    tris += o.list.length * (o.geo.index ? o.geo.index.count : o.geo.attributes.position.count) / 3;
  }

  // start pad and the Escape Gate
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 32), new THREE.MeshBasicMaterial({ color: 0x3a8aff }));
  pad.position.set(0, 0.02, 0); root.add(pad);
  // glowing green arrows on the floor at every fork on the way out, so nobody gets lost for long
  const arrowShape = new THREE.Shape([[0, -0.9], [0.75, 0.05], [0.3, 0.05], [0.3, 0.8], [-0.3, 0.8], [-0.3, 0.05], [-0.75, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrowGeo = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);
  const forks = maze.path.map((c, k) => [c, k]).filter(([c, k]) => k < maze.path.length - 1 && (k === 0 || maze.exits(c) > 2));
  const arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0x5aff8a, transparent: true, opacity: 0.8, depthWrite: false }), Math.max(1, forks.length));
  arrows.count = forks.length;
  forks.forEach(([c, k], n) => { maze.center(c, P); P.y = 0.03; arrows.setMatrixAt(n, M.compose(P, Q.setFromEuler(E.set(0, [0, -Math.PI / 2, Math.PI, Math.PI / 2][maze.pathDir(k)], 0)), S.set(1, 1, 1))); });
  root.add(arrows);
  const gate = new THREE.Group(); gate.position.copy(maze.gate); root.add(gate);
  const glow = new THREE.MeshBasicMaterial({ color: 0x3aff8a });
  const bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glow, 3);
  [[-2.7, 2.6, 0, 0.5, 5.2, 0.5], [2.7, 2.6, 0, 0.5, 5.2, 0.5], [0, 5.3, 0, 5.9, 0.6, 0.5]].forEach(([x, y, z, a, b, c], i) => bar.setMatrixAt(i, new THREE.Matrix4().compose(P.set(x, y, z), Q.identity(), S.set(a, b, c))));
  gate.add(bar);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 5), new THREE.MeshBasicMaterial({ color: 0x7affb0, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  curtain.position.y = 2.5; gate.add(curtain);
  const sign = makeSign('ESCAPE GATE', '#1b2230', '#5aff8a', 4.4); sign.position.set(0, 6.3, 0); gate.add(sign);

  return { root, length, gate, curtain, arrows, tris: Math.round(tris), kinds: mats,
    update(t) { curtain.material.opacity = 0.18 + 0.1 * Math.sin(t * 3); arrows.material.opacity = 0.55 + 0.3 * Math.sin(t * 4); } };
}

// a rounded sign with big words, on a canvas texture (also used for the in-world start and finish signs)
export function makeSign(text, bg, fg, width = 1, sub = '') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = sub ? 400 : 260; const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, 1008, c.height - 16, 70); g.fill(); g.lineWidth = 14; g.strokeStyle = fg; g.stroke();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 150; do { g.font = `bold ${fs}px "Arial Black", Arial, sans-serif`; fs -= 6; } while (g.measureText(text).width > 900);
  g.fillText(text, 512, sub ? 140 : c.height / 2 + 6);
  if (sub) { g.fillStyle = '#ffffff'; fs = 90; do { g.font = `bold ${fs}px Arial, sans-serif`; fs -= 4; } while (g.measureText(sub).width > 920); g.fillText(sub, 512, 290); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * c.height / 1024), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false }));
  m.renderOrder = 2;
  return m;
}
