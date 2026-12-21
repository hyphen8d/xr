// Chess Quest: the hall at dusk. Round room, tall windows over a city skyline, lamps on pillars, and the table.
// Everything is baked: about 6 draw calls and no real-time shadows.
import * as THREE from 'three';
import { matte, metal, glow, group, tube, ring, rbox, ball, bake, merge, canvasTexture, seeded, grain } from './kit.js';

export const TOP = 0.78; // height of the table top, metres

// soft reflections for the pieces and Old Tock's brass: a tiny scene of bright boxes, drawn once
export function reflections(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x3a3048);
  const add = (c, i, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  add(0xffdcae, 9, 0, 6, 1, 4, 0.2, 4); add(0xff9a80, 4, -6, 1.5, -3, 0.2, 5, 3); add(0xff9a80, 4, 6, 1.5, -3, 0.2, 5, 3); add(0x8fa4ff, 3, 0, 2, 7, 6, 4, 0.2); add(0x5a3420, 1, 0, -4, 0, 14, 0.2, 14);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.05).texture; p.dispose(); return t;
}

export function buildRoom(scene) {
  scene.background = new THREE.Color(0x1a1730); scene.fog = new THREE.Fog(0x2a2038, 6, 26);
  scene.add(new THREE.HemisphereLight(0xdcd4ff, 0x5c4a44, 1.6));
  const key = new THREE.DirectionalLight(0xffecd2, 2.0); key.position.set(-1.2, 3.2, 1.6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a62, 0.9); rim.position.set(2, 1.4, -2.4); scene.add(rim);
  const root = group(), rnd = seeded(11), trim = metal(0xa8743a);

  const wood = canvasTexture(512, 512, (g, w, h) => { for (let i = 0; i < 4; i++) { grain(g, 0, i * h / 4, w, h / 4, ['#5a4638', '#62503f', '#544236', '#5e4a3b'][i], '#2a1c14', rnd, 16); g.fillStyle = 'rgba(20,8,4,.55)'; g.fillRect(0, i * h / 4, w, 2); } });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  // floor: lamplight pools round the table and fades to the walls (colours on the vertices)
  const fg = new THREE.RingGeometry(0.01, 7, 48, 10), fp = fg.attributes.position, fc = new Float32Array(fp.count * 3), uv = fg.attributes.uv;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), r = Math.hypot(x, y), l = 0.42 + 0.75 * Math.exp(-((r / 2.6) ** 2)) - 0.45 * Math.exp(-((r / 0.6) ** 2)); fc.set([l, l * 0.95, l * 0.9], i * 3); uv.setXY(i, x * 0.8, y * 0.8); }
  fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const floor = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: wood, vertexColors: true })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // walls: wood panels below, plum plaster above, darker toward the ceiling
  const wall = (y0, y1, c0, c1) => { const g = new THREE.CylinderGeometry(7, 7, y1 - y0, 48, 1, true), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(c0), b = new THREE.Color(c1); for (let i = 0; i < p.count; i++) (p.getY(i) > 0 ? b : a).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.translate(0, (y0 + y1) / 2, 0); return g; };
  const wm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide });
  for (const g of [wall(0, 0.92, 0x3d2c26, 0x5e463a), wall(0.92, 6, 0x5d4a68, 0x2c2340)]) scene.add(new THREE.Mesh(g, wm));
  const lid = new THREE.Mesh(new THREE.ConeGeometry(7, 1.6, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x221b36, side: THREE.BackSide })); lid.position.y = 6.8; scene.add(lid);
  for (const y of [0.92, 4.7]) { const t = ring(6.92, 0.05, trim, 0, y, 0, root, Math.PI * 2, 48); t.rotation.x = Math.PI / 2; }
  // windows onto the sunset skyline
  const sky = canvasTexture(256, 512, (g) => {
    const k = g.createLinearGradient(0, 0, 0, 512); k.addColorStop(0, '#2c2f72'); k.addColorStop(0.55, '#c8668c'); k.addColorStop(0.85, '#ffb46b'); g.fillStyle = k; g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) g.fillRect((i * 97) % 256, (i * 61) % 200, 2, 2);
    for (let i = 0; i < 9; i++) { const h = 60 + (i * 53) % 90; g.fillStyle = '#3b2a55'; g.fillRect(i * 30, 512 - h, 26, h); g.fillStyle = '#ffd27a'; for (let j = 0; j < 7; j++) if (rnd() < 0.5) g.fillRect(i * 30 + 5 + (j % 2) * 10, 512 - h + 8 + j * 9, 4, 5); }
  });
  const sh = new THREE.Shape(); sh.moveTo(-0.7, 0); sh.lineTo(0.7, 0); sh.lineTo(0.7, 2); sh.absarc(0, 2, 0.7, 0, Math.PI); sh.closePath();
  const pane = new THREE.ShapeGeometry(sh, 12), pu = pane.attributes.uv, pp = pane.attributes.position; for (let j = 0; j < pu.count; j++) pu.setXY(j, (pp.getX(j) + 0.7) / 1.4, pp.getY(j) / 2.7);
  const panes = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 - Math.PI / 2, w = group(Math.cos(a) * 6.8, 1.2, Math.sin(a) * 6.8, root); w.lookAt(0, 1.2, 0); w.updateMatrixWorld(); panes.push({ g: pane, matrix: w.matrixWorld.clone() });
    ring(0.72, 0.06, trim, 0, 2, 0.03, w, Math.PI, 16); for (const s of [-1, 1]) rbox(0.12, 2, 0.12, 0.02, trim, s * 0.72, 1, 0.03, w, 0);
    rbox(1.7, 0.1, 0.2, 0.02, trim, 0, 0, 0.05, w, 0); rbox(0.04, 2.7, 0.04, 0.01, trim, 0, 1.35, 0.03, w, 0); rbox(1.4, 0.04, 0.04, 0.01, trim, 0, 1.2, 0.03, w, 0);
    const b = a + Math.PI / 9, c = group(Math.cos(b) * 6.6, 0, Math.sin(b) * 6.6, root);
    tube(0.17, 0.2, 5.2, matte(0x7a6076), 0, 2.6, 0, c, 14); tube(0.28, 0.3, 0.3, trim, 0, 0.15, 0, c, 14); ball(0.13, glow(0xffe3b0), -Math.cos(b) * 0.35, 2.5, -Math.sin(b) * 0.35, c, 12);
  }
  scene.add(new THREE.Mesh(merge(panes), new THREE.MeshBasicMaterial({ map: sky, fog: false })));
  // the table
  const top = canvasTexture(1024, 1024, (g, w, h) => { grain(g, 0, 0, w, h, '#7a5238', '#35200f', rnd, 90); const k = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.52); k.addColorStop(0, 'rgba(255,220,160,.16)'); k.addColorStop(0.7, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(20,6,0,.4)'); g.fillStyle = k; g.fillRect(0, 0, w, h); });
  const tt = new THREE.Mesh(new THREE.CircleGeometry(0.52, 64), new THREE.MeshStandardMaterial({ map: top, roughness: 0.45 })); tt.rotation.x = -Math.PI / 2; tt.position.y = TOP; scene.add(tt);
  const e = ring(0.52, 0.022, trim, 0, TOP - 0.021, 0, root, Math.PI * 2, 56); e.rotation.x = Math.PI / 2;
  tube(0.5, 0.42, 0.04, matte(0x4a2a18), 0, TOP - 0.05, 0, root, 40); tube(0.07, 0.1, 0.6, matte(0x5a3420), 0, 0.4, 0, root, 16); tube(0.12, 0.3, 0.1, matte(0x4a2a18), 0, 0.05, 0, root, 24);
  const b = bake(root); scene.add(b); return b;
}
