// Chess With Old Tock: his skill machine, which stands where the board does. Nine pegs on a sloping face: seven gears, one for each
// skill, and two pegs still waiting. A gear's metal and speed say how the skill is going, the green lamps under it what has been earned,
// and the ten gold jewels along the front how many trainings are finished. Only drawn while it's on the table: six draw calls.
//   const machine = createMachine({ scene, sfx });   machine.show([{ name, icon, state, lamps } | null, ...nine], { jewels, small })   machine.pick(4)   machine.hide()
// state: 'new' (plain steel, still), 'rusty' (still), 'slow', 'good' or 'humming'. It can be pressed like the card (control.js panels): machine.onPress(i)
import * as THREE from 'three';
import { fin, finishMaterial, fuse, pixels, picture, noiseField } from './finish.js';
import { roundedBox, canvasTexture, seeded } from './kit.js';
import { drawIcon } from './icons.js';

const TW = 0.6, TH = 0.47, LEAN = 0.6, R = 0.051; // the face, how far it leans back, and a gear's size
const LOOK = { // metal, [roughness, metalness, rust, glow], turns a second, the middle's colour and its picture's
  new: [0x7f8896, [0.55, 0.5, 0, 0], 0, '#39424f', '#aab4c2'], rusty: [0xa39a90, [0.95, 0.12, 1, 0], 0, '#4a2c1e', '#d9a37c'], slow: [0x9c6a35, [0.42, 0.75, 0, 0], 0.06, '#1d3f5e', '#fff6e0'],
  good: [0xd09a42, [0.3, 0.85, 0, 0], 0.16, '#1d5e58', '#fff6e0'], humming: [0xffcf5e, [0.2, 0.9, 0, 0.12], 0.42, '#5b1f78', '#fff6e0'],
};
const WOOD = fin(0x6b3f26, { rough: 0.55 }), BRASS = fin(0xc9923f, { rough: 0.3, metal: 0.85 });
const SPOTS = Array.from({ length: 9 }, (_, i) => [(i % 3 - 1) * 0.194, 0.169 - Math.floor(i / 3) * 0.15]), IDLERS = [[-0.097, 0.083], [0.097, 0.083], [-0.097, -0.067], [0.097, -0.067]];
const M = (x, y, z, s = 1, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(s, s, s));

function cog(r, n, spokes) { // an open gear, its back on z = 0
  const s = new THREE.Shape(), st = Math.PI * 2 / n; for (let i = 0; i < n; i++) for (const [d, q] of [[-0.3, 0.87], [-0.17, 1], [0.17, 1], [0.3, 0.87]]) { const a = (i + d) * st; s[i || d > -0.3 ? 'lineTo' : 'moveTo'](Math.cos(a) * r * q, Math.sin(a) * r * q); }
  for (let i = 0; i < spokes; i++) { const h = new THREE.Path(), a = i / spokes * Math.PI * 2, w = Math.PI * 2 / spokes - 0.36; h.absarc(0, 0, r * 0.7, a, a + w, false); h.absarc(0, 0, r * 0.42, a + w - 0.12, a + 0.12, true); h.closePath(); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: r * 0.022, bevelThickness: 0.0025, bevelSegments: 1, curveSegments: 6 }), uv = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) * 9, P.getY(i) * 9); g.deleteAttribute('color'); return g;
}

export function createMachine({ scene, sfx }) {
  let root = null, desk, plate, faces, cogs, jewels, halo, list = [], hot = -1, picked = -1; const turn = new Float32Array(13), speed = new Float32Array(13), m4 = new THREE.Matrix4(), c = new THREE.Color();
  function build() { // the first time it's needed
    root = new THREE.Group(); root.position.set(0, 0.785, 0); desk = new THREE.Group(); desk.position.set(0, 0.15, 0.008); desk.rotation.x = LEAN - Math.PI / 2; root.add(desk); scene.add(root);
    const parts = [], put = (g, f, m) => parts.push({ g, fin: f, matrix: m }), D = (() => { desk.updateMatrix(); return desk.matrix; })(), on = (g, f, x, y, z) => put(g, f, D.clone().multiply(M(x, y, z))), peg = (r, h) => new THREE.CylinderGeometry(r, r, h, 16).rotateX(Math.PI / 2);
    const side = new THREE.Shape(); [[-0.215, 0], [0.215, 0], [0.215, 0.004], [-0.19, 0.268], [-0.215, 0.262]].forEach((p, i) => side[i ? 'lineTo' : 'moveTo'](...p)); const box = new THREE.ExtrudeGeometry(side, { depth: TW + 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }); box.translate(0, 0, -(TW + 0.02) / 2); box.rotateY(-Math.PI / 2); put(box, WOOD);
    for (const [w, h, x, y] of [[TW + 0.03, 0.02, 0, TH / 2], [TW + 0.03, 0.02, 0, -TH / 2], [0.02, TH + 0.02, TW / 2 + 0.005, 0], [0.02, TH + 0.02, -TW / 2 - 0.005, 0]]) on(roundedBox(w, h, 0.03, 0.007, 2), BRASS, x, y, 0.008);
    for (const x of [-1, 1]) for (const y of [-1, 1]) on(new THREE.SphereGeometry(0.014, 14, 10), BRASS, x * (TW / 2 + 0.005), y * TH / 2, 0.02);
    SPOTS.forEach(([x, y], i) => i < 7 ? on(new THREE.CylinderGeometry(0.029, 0.03, 0.012, 28).rotateX(Math.PI / 2), BRASS, x, y, 0.03) : on(peg(0.009, 0.03), BRASS, x, y, 0.02)); for (const [x, y] of IDLERS) on(peg(0.006, 0.02), BRASS, x, y, 0.014);
    for (let i = 0; i < 10; i++) put(new THREE.TorusGeometry(0.009, 0.0025, 6, 16), BRASS, M((i - 4.5) * 0.054, 0.014, 0.222));
    root.add(new THREE.Mesh(fuse(parts), finishMaterial()));
    const flat = (g, t, z, o = {}) => { const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, toneMapped: false, ...o })); q.position.z = z; desk.add(q); return q; };
    plate = flat(new THREE.PlaneGeometry(TW, TH), canvasTexture(1536, 1204, () => {}), 0.006); // not lit by the hall, so the names and lamps read well in any light
    const discs = SPOTS.slice(0, 7).map(([x, y], i) => { const g = new THREE.CircleGeometry(0.028, 32), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % 4 + uv.getX(k)) / 4, (1 - Math.floor(i / 4) + uv.getY(k)) / 2); return { g, matrix: M(x, y, 0), uv: (u, v) => [u, v], fin: BRASS }; }); faces = flat(fuse(discs), canvasTexture(1024, 512, () => {}), 0.0367);
    const n = noiseField(5), rust = picture(pixels(128, 128, (x, y) => { const k = n(x / 9, y / 9) * 0.6 + n(x / 3 + 20, y / 3) * 0.4; return [110 + k * 130, 52 + k * 84, 30 + k * 40]; }));
    cogs = new THREE.InstancedMesh(cog(R, 16, 5), finishMaterial({ vertexColors: false, map: rust, envMapIntensity: 0.55 }), 11); cogs.geometry.setAttribute('finish', new THREE.InstancedBufferAttribute(new Uint8Array(44), 4, true)); cogs.frustumCulled = false; desk.add(cogs);
    const gem = new THREE.SphereGeometry(0.008, 12, 8); jewels = new THREE.InstancedMesh(gem, finishMaterial({ vertexColors: false }), 10); gem.setAttribute('finish', new THREE.InstancedBufferAttribute(new Uint8Array(40), 4, true)); for (let i = 0; i < 10; i++) jewels.setMatrixAt(i, M((i - 4.5) * 0.054, 0.014, 0.221)); jewels.frustumCulled = false; root.add(jewels);
    halo = new THREE.Mesh(new THREE.RingGeometry(0.0545, 0.058, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); halo.position.z = 0.03; halo.visible = false; desk.add(halo);
  }
  const paint = (o, fn) => { const t = o.material.map, g = t.image.getContext('2d'); fn(g, t.image.width, t.image.height); t.needsUpdate = true; }, finish = (o, i, f) => { const a = o.geometry.attributes.finish; f.forEach((v, k) => { a.array[i * 4 + k] = Math.round(v * 255); }); a.needsUpdate = true; };
  function drawPlate(g, w, h) { // engraving, name plates and lamps, all in one picture
    const k = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.62), rnd = seeded(4), px = w / TW; k.addColorStop(0, '#2c3a5c'); k.addColorStop(1, '#141c30'); g.globalAlpha = 1; g.fillStyle = k; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(242,184,75,.22)'; g.lineWidth = 3; g.globalAlpha = 0.5;
    for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, r = 40 + rnd() * 120; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.beginPath(); for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2; g.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r); g.lineTo(x + Math.cos(t) * r * 1.09, y + Math.sin(t) * r * 1.09); } g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(242,184,75,.6)'; g.lineWidth = 5; g.strokeRect(26, 26, w - 52, h - 52); g.textAlign = 'center'; g.textBaseline = 'middle';
    SPOTS.forEach(([sx, sy], i) => {
      const s = list[i], x = w / 2 + sx * px, y = h / 2 - sy * px; if (!s) { g.strokeStyle = '#5a6a8c'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 0.05 * px, 0, 7); g.stroke(); return; }
      if (s.state === 'humming') { const o = g.createRadialGradient(x, y, 60, x, y, 240); o.addColorStop(0, 'rgba(255,205,100,.95)'); o.addColorStop(0.6, 'rgba(255,170,60,.35)'); o.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = o; g.fillRect(x - 240, y - 240, 480, 480); }
      const Y = y + 0.0655 * px, W = 0.15 * px, H = 0.0235 * px; g.fillStyle = '#0f1728'; g.beginPath(); g.roundRect(x - W / 2, Y - H / 2, W, H, 15); g.fill(); g.strokeStyle = s.state === 'rusty' ? '#d9824c' : '#c9923f'; g.lineWidth = 4; g.stroke(); let f = 50; do g.font = `${f -= 2}px "Lilita One", sans-serif`; while (g.measureText(s.name).width > W - 26); g.fillStyle = '#fbf4e4'; g.fillText(s.name, x, Y + 2);
      for (let l = 0; l < 5; l++) { const lx = x + (l - 2) * 50, ly = Y + 48, on = l < s.lamps; if (on) { const o = g.createRadialGradient(lx, ly, 6, lx, ly, 26); o.addColorStop(0, 'rgba(63,208,192,.7)'); o.addColorStop(1, 'rgba(63,208,192,0)'); g.fillStyle = o; g.fillRect(lx - 26, ly - 26, 52, 52); } g.beginPath(); g.arc(lx, ly, 14, 0, 7); g.fillStyle = on ? '#5ff0de' : '#2a3650'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#c9923f'; g.stroke(); }
    });
  }
  const drawFaces = (g) => list.forEach((s, i) => { if (!s) return; const x = i % 4 * 256 + 128, y = Math.floor(i / 4) * 256 + 128, [, , , enamel, ink] = LOOK[s.state]; g.fillStyle = '#e6b65a'; g.fillRect(x - 128, y - 128, 256, 256); g.fillStyle = enamel; g.beginPath(); g.arc(x, y, 108, 0, 7); g.fill(); drawIcon(g, s.icon, x, y, 140, ink, enamel); });
  function place() { for (let i = 0; i < 11; i++) { const big = i < 7, [x, y] = big ? SPOTS[i] : IDLERS[i - 7]; cogs.setMatrixAt(i, m4.copy(M(x, y, big ? 0.0165 : 0.0085, big ? 1 : 0.52, turn[i]))); } cogs.instanceMatrix.needsUpdate = true; }
  function ring() { const i = hot >= 0 ? hot : picked; halo.visible = i >= 0; if (i >= 0) halo.position.set(SPOTS[i][0], SPOTS[i][1], 0.034); }

  const p = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3(), pl = new THREE.Plane(), hit = new THREE.Vector3(), TOP = 0.034; // TOP: the front of the gears
  const under = (v) => Math.abs(v.x) > TW / 2 + 0.02 || Math.abs(v.y) > TH / 2 + 0.02 ? null : SPOTS.findIndex(([x, y]) => Math.abs(v.x - x) < 0.078 && v.y - y < 0.058 && v.y - y > -0.088); // the gear, its name and its lamps
  const api = {
    get on() { return !!root?.visible; }, get list() { return list; }, onPress: null, spot: (i) => desk.localToWorld(new THREE.Vector3(...SPOTS[i], TOP)),
    show(skills, { jewels: lit = 0, small = false, at = -1 } = {}) {
      if (!root) build(); if (!root.visible) speed.fill(0); root.visible = true; root.scale.setScalar(small ? 0.8 : 1); list = skills; picked = at; hot = -1; paint(plate, drawPlate); paint(faces, drawFaces);
      for (let i = 0; i < 11; i++) { const [metal, f] = i < 7 ? LOOK[list[i].state] : [0x8f6a3a, [0.45, 0.7, 0, 0]]; cogs.setColorAt(i, c.set(metal)); finish(cogs, i, f); } cogs.instanceColor.needsUpdate = true;
      for (let i = 0; i < 10; i++) { const on = i < lit; jewels.setColorAt(i, c.set(on ? 0xffb52e : 0x2a2430)); finish(jewels, i, on ? [0.2, 0.1, 0, 0.4] : [0.4, 0.2, 0, 0]); } jewels.instanceColor.needsUpdate = true; place(); ring();
    },
    pick(i) { picked = i; if (root) ring(); }, hide() { if (root) root.visible = false; },
    update(dt) { // gears take a moment to get up to speed
      if (!root?.visible) return; const going = list.filter(s => s && LOOK[s.state][2]).length;
      for (let i = 0; i < 11; i++) { const to = i < 7 ? LOOK[list[i].state][2] * (i % 2 ? -1 : 1) : going * 0.03 * (i % 2 ? 1 : -1); speed[i] += (to - speed[i]) * Math.min(1, dt * 1.5); turn[i] = (turn[i] + speed[i] * dt * Math.PI * 2) % (Math.PI * 2); } place();
    },
    // pressed like the card and the clock (control.js)
    press(i) { sfx.click(); api.onPress?.(i); }, heat(i) { if (i !== hot && root?.visible) { hot = i; ring(); } },
    ray(r) { if (!root?.visible) return null; desk.getWorldQuaternion(q); n.set(0, 0, 1).applyQuaternion(q); desk.localToWorld(p.set(0, 0, TOP)); pl.setFromNormalAndCoplanarPoint(n, p); if (r.direction.dot(n) > 0 || !r.intersectPlane(pl, hit)) return null; const d = hit.distanceTo(r.origin), i = under(desk.worldToLocal(hit)); return i == null ? null : { d, i }; },
    near(v) { if (!root?.visible) return null; const l = desk.worldToLocal(p.copy(v)), i = under(l), d = (l.z - TOP) * root.scale.x; return i == null || d > 0.05 || d < -0.06 ? null : { d, i }; },
  };
  return api;
}
