// The junkyard: the chase track (see track.js) lined with junk piles, from the start pad to the Escape Gate.
// The junk (crushed cars, tyres, barrels, crates, fridges, dirt mounds, crane beams) is one InstancedMesh
// per kind for every 40 m chunk of track; only chunks near you are drawn. Seeded, so a seed gives the same yard.
import * as THREE from 'three';
import { addScenery, carGeometry, grimeTexture, moundTexture } from './scenery.js';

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

export function buildYard(scene, { track, seed = 7 } = {}) {
  const length = track.length, rnd = seeded(seed), root = new THREE.Group(); scene.add(root);
  scene.background = new THREE.Color(0xffc89a);
  scene.fog = new THREE.Fog(0xf2c6a0, 16, 62);
  root.add(new THREE.HemisphereLight(0xffe8cf, 0x5a4a3a, 1.6));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2); sun.position.set(14, 18, 10); root.add(sun);
  const sky = skyDome(0x6aa0e8, 0xffcf9a); sky.renderOrder = -1; root.add(sky);

  // ground: plain dirt everywhere, and a textured ribbon under the track (tyre tracks run along it)
  const outerTex = moundTexture(); outerTex.repeat.set(800, 800);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshLambertMaterial({ color: 0x9a8262, map: outerTex }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.01; root.add(outer);
  const F = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() };
  {
    const pos = [], uv = [], idx = [], W = 6.4 / 2;
    for (let s = -12, i = 0; s <= length + 24; s += 2, i++) {
      track.frame(s, F); const w = Math.max(W, track.half(s) + 0.8);
      for (const k of [-1, 1]) { pos.push(F.m.x + F.n.x * w * k, 0, F.m.z + F.n.z * w * k); uv.push(0.5 + k * w / 6.4, s / 6); }
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const tex = dirtTexture(); const floor = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex })); root.add(floor);
  }

  // junk kit: collect a matrix (and colour) per piece into the chunk of track it belongs to; each chunk
  // gets one InstancedMesh per kind, so far-away chunks can be skipped (fog hides them anyway)
  const GEO = {
    car: carGeometry(), tyre: new THREE.TorusGeometry(0.32, 0.13, 5, 10),
    barrel: new THREE.CylinderGeometry(0.3, 0.3, 0.85, 8), crate: new THREE.BoxGeometry(0.8, 0.8, 0.8), fridge: new THREE.BoxGeometry(0.7, 1.4, 0.6),
    mound: new THREE.IcosahedronGeometry(1, 1), beam: new THREE.BoxGeometry(1, 1, 1),
  };
  const FIXED = { tyre: 0x24242a, fridge: 0xe8eef2 };
  const grime = grimeTexture(), MAT = {}; for (const k in GEO) MAT[k] = new THREE.MeshLambertMaterial({ color: FIXED[k] ?? 0xffffff, flatShading: k === 'mound', map: k === 'mound' ? moundTexture() : grime, vertexColors: k === 'car' });
  const CHUNK = 40, chunks = [];
  let cur = null;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const put = (k, x, y, z, rx, ry, rz, sx = 1, sy = sx, sz = sx, color) => {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    (cur[k] ||= []).push({ m: M.clone(), c: color }); return M.clone();
  };
  function junk(x, y, z) {
    const k = rnd(), s = 0.75 + rnd() * 0.55, ry = rnd() * 6.28, rz = (rnd() - 0.5) * 0.5;
    if (k < 0.4) put('car', x, y, z, 0, ry, rz, s, s, s, CAR[rnd() * CAR.length | 0]);
    else if (k < 0.6) put('tyre', x, y, z, Math.PI / 2 + (rnd() - 0.5) * 0.9, ry, 0, s);
    else if (k < 0.75) put('barrel', x, y, z, 0, ry, rz, s, s, s, [0x2a6ad2, 0xd24a3a, 0x3a9a5a][rnd() * 3 | 0]);
    else if (k < 0.92) put('crate', x, y, z, 0, ry, rz, s, s, s, [0xb8864a, 0xa8763a, 0xc89a5a][rnd() * 3 | 0]);
    else put('fridge', x, y, z, 0, ry, rz * 0.5, s);
  }
  function pile(x, z, w, d, h, n, ry = rnd() * 6) {
    put('mound', x, 0, z, 0, ry, 0, w * 0.55, h * 0.6, d * 0.55, [0x6e5e4a, 0x766450, 0x665640][rnd() * 3 | 0]);
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const u = rnd() - 0.5, v = rnd() - 0.5, top = h * (1 - (Math.abs(u) * 2) ** 2) * (1 - (Math.abs(v) * 2) ** 2);
      const lx = u * w, lz = v * d; // turned with the mound
      junk(x + lx * c + lz * sn, Math.max(0.2, top * 0.6 * (0.7 + rnd() * 0.4)), z - lx * sn + lz * c); // resting on the mound, not floating
    }
  }
  const yawOf = (d) => Math.atan2(-d.x, -d.z);
  // the walls: a pile every ~3.4 m on each side, following the track (and the junk islands of the splits)
  for (let s = -10; s < length + 20; s += 3.2 + rnd() * 0.6) {
    const ci = Math.floor((s + 10) / CHUNK); if (!chunks[ci]) chunks[ci] = { s: ci * CHUNK - 10 + CHUNK / 2, kinds: {} }; cur = chunks[ci].kinds;
    track.frame(s, F); const w = track.half(s), ry = yawOf(F.d);
    for (const k of [-1, 1]) { const off = w + 1.5 + rnd() * 0.5; pile(F.m.x + F.n.x * off * k, F.m.z + F.n.z * off * k, 2.6, 3.4, 3.4 + rnd() * 1.6, 7, ry); }
    const isl = track.island(s); if (isl > 0.5) pile(F.m.x, F.m.z, isl * 1.6, 3.2, 2.2 + rnd(), 5, ry);
  }
  // a wall of junk behind the start
  cur = chunks[0].kinds; for (let x = -4; x <= 4; x += 3) pile(x, 3.5 + rnd(), 3.4, 2.6, 3 + rnd(), 9);
  // the yard beyond: low far hills and three big cranes, around where the track goes
  cur = (chunks.far = { s: -1, kinds: {} }).kinds;
  const end = track.frame(length, { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() });
  for (let i = 0; i < 16; i++) put('mound', end.m.x - 150 + i * 20 + rnd() * 6, -4, end.m.z - 40 - rnd() * 30, 0, rnd() * 6, 0, 14 + rnd() * 10, 6 + rnd() * 3, 14 + rnd() * 10, 0x7a6a58);
  for (let i = 0; i < 3; i++) {
    const at = track.frame(length * (0.3 + i * 0.3), { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() });
    const cx = at.m.x + at.n.x * (i % 2 ? 26 : -26), z = at.m.z + at.n.z * (i % 2 ? 26 : -26);
    put('beam', cx, 11, z, 0, 0, 0, 0.8, 22, 0.8, 0xe8a23a); put('beam', cx + 4, 22, z, 0, 0, 0, 18, 0.6, 0.6, 0xe8a23a); put('beam', cx + 12, 18, z, 0, 0, 0, 0.08, 8, 0.08, 0x333333);
    put('beam', cx + 12, 13.8, z, 0, 0, 0, 1.6, 0.5, 0.9, 0xc8443a);
  }
  const all = [...chunks, chunks.far];
  for (const ch of all) {
    ch.group = new THREE.Group(); root.add(ch.group);
    for (const [k, list] of Object.entries(ch.kinds)) {
      const im = new THREE.InstancedMesh(GEO[k], MAT[k], list.length);
      list.forEach((e, i) => { im.setMatrixAt(i, e.m); if (FIXED[k] == null) im.setColorAt(i, new THREE.Color(e.c ?? 0xffffff)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); ch.group.add(im);
    }
  }

  // the detail: props along the track, big junk in the piles, tall stuff behind, the horizon, birds, steam, sparks, dust (scenery.js)
  const scenery = addScenery(root, { track, rnd: seeded(seed * 13 + 1), chunks, CHUNK, grime });

  // start pad and the Escape Gate
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 32), new THREE.MeshBasicMaterial({ color: 0x3a8aff }));
  pad.position.set(0, 0.02, 0); root.add(pad);
  const gate = new THREE.Group(); track.frame(length, F); gate.position.copy(F.m); gate.rotation.y = yawOf(F.d); root.add(gate);
  const glow = new THREE.MeshBasicMaterial({ color: 0x3aff8a });
  const bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glow, 3);
  [[-2.9, 2.6, 0, 0.5, 5.2, 0.5], [2.9, 2.6, 0, 0.5, 5.2, 0.5], [0, 5.3, 0, 6.3, 0.6, 0.5]].forEach(([x, y, z, a, b, c], i) => bar.setMatrixAt(i, new THREE.Matrix4().compose(P.set(x, y, z), Q.identity(), S.set(a, b, c))));
  gate.add(bar);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 5), new THREE.MeshBasicMaterial({ color: 0x7affb0, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  curtain.position.y = 2.5; gate.add(curtain);
  const sign = makeSign('ESCAPE GATE', '#1b2230', '#5aff8a', 4.4); sign.position.set(0, 6.3, 0); gate.add(sign);

  return { root, length, gate, curtain, chunks, scenery,
    // show only the chunks near you (s: how far along the track you are)
    update(t, s = 0) {
      curtain.material.opacity = 0.18 + 0.1 * Math.sin(t * 3);
      scenery.update(t, s, sky);
      for (const ch of chunks) if (ch) ch.group.visible = Math.abs(ch.s - s) < 85;
    } };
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
