// Chess Quest: the chess clock beside the board. Its two buttons are real: push them with a finger, point at them, or tap them.
// Gold is Hint, blue is Take Back. They do whatever the card's own Hint and Take Back do right now; a button that has
// nothing to do sinks into the clock and goes dark.
//   const clock = createClock({ scene, ui });   clock.update(dt)   and it takes ray, near, heat and press like the card (ui.js)
import * as THREE from 'three';
import { TOP } from './room.js';
import { group, rbox, tube, ring, ball, bake, matte, metal, roundedBox, canvasTexture } from './kit.js';
import { drawIcon } from './icons.js';

const KEYS = [['hint', 'Hint', '#f2b84b', '#152033'], ['back', 'Take Back', '#33507f', '#fbf4e4']];
const CAP = [0.082, 0.02, 0.056], REST = 0.106, GAP = 0.0455; // a button's size, how high it stands, how far it is from the middle

export function createClock({ scene, ui }) {
  const root = group(0.4, TOP, 0.125, scene); root.rotation.y = -0.8;
  const b = group(), wood = matte(0x5b3521), dark = matte(0x2c1a10), brass = metal(0xd9a24a);
  rbox(0.19, 0.014, 0.078, 0.005, dark, 0, 0.007, 0, b, 1); rbox(0.182, 0.084, 0.066, 0.012, wood, 0, 0.054, 0, b, 2); rbox(0.174, 0.006, 0.06, 0.002, brass, 0, 0.097, 0, b, 1);
  for (const s of [-1, 1]) { ring(0.0325, 0.003, brass, s * 0.044, 0.055, 0.034, b, Math.PI * 2, 28); tube(0.004, 0.004, 0.012, brass, s * 0.044, 0.1, 0, b, 10); ball(0.004, brass, 0, 0.055 + s * 0.02, 0.034, b, 8); }
  root.add(bake(b));
  // two dials on one small picture
  const dials = canvasTexture(1024, 372, (g) => { for (const [x, h, m] of [[256, 10, 9], [768, 2, 48]]) {
    g.save(); g.translate(x, 186); g.scale(1.5, 1.5); g.fillStyle = '#fbf1da'; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill(); g.fillStyle = g.strokeStyle = '#2c2f3a'; g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 34px system-ui, sans-serif';
    for (let i = 1; i <= 12; i++) { const a = i / 6 * Math.PI, s = Math.sin(a), c = -Math.cos(a); if (i % 3 === 0) g.fillText(i, s * 90, 2 + c * 90); else { g.lineWidth = 6; g.beginPath(); g.moveTo(s * 96, c * 96); g.lineTo(s * 108, c * 108); g.stroke(); } }
    for (const [a, len, w] of [[(h + m / 60) / 6 * Math.PI, 52, 12], [m / 30 * Math.PI, 80, 7]]) { g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * len, -Math.cos(a) * len); g.stroke(); } g.fillStyle = '#b0653c'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.restore();
  } });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.176, 0.064), new THREE.MeshStandardMaterial({ map: dials, transparent: true, roughness: 0.4 })); face.position.set(0, 0.055, 0.0338); root.add(face);

  const keys = KEYS.map(([id, words, colour, ink], i) => {
    const draw = (g, w, h) => { g.fillStyle = colour; g.fillRect(0, 0, w, h); drawIcon(g, id, w / 2, h * 0.38, 118, ink, colour); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '56px "Lilita One", system-ui, sans-serif'; g.fillText(words, w / 2, h * 0.83); };
    const tex = canvasTexture(328, 224, draw); document.fonts?.load('40px "Lilita One"').then(() => { draw(tex.image.getContext('2d'), 328, 224); tex.needsUpdate = true; }).catch(() => {});
    const geo = roundedBox(...CAP, 0.006, 2), P = geo.attributes.position, U = geo.attributes.uv, n = P.count / 6; // only the top face carries the picture; the sides take its plain corner
    for (let k = 0; k < P.count; k++) { const top = k >= n * 2 && k < n * 3; U.setXY(k, top ? P.getX(k) / CAP[0] + 0.5 : 0.01, top ? 0.5 - P.getZ(k) / CAP[2] : 0.01); }
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, envMapIntensity: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }), m = new THREE.Mesh(geo, mat); m.position.set((i ? 1 : -1) * GAP, REST, 0); root.add(m);
    return { id, m, mat, down: 0, at: -1 };
  });
  let hot = -1, model = null; const v = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3(), box = new THREE.Box3(), local = new THREE.Ray(), inv = new THREE.Matrix4();
  const bounds = (k) => box.setFromCenterAndSize(v.set(k.m.position.x, REST, 0), o.set(CAP[0], CAP[1] + 0.012, CAP[2]));
  return {
    root, keys, face, // face: the dials (run.js puts the time left there)
    ray(r) { if (!root.visible) return null; inv.copy(root.matrixWorld).invert(); local.copy(r).applyMatrix4(inv); let best = null; keys.forEach((k, i) => { if (k.at < 0) return; if (local.intersectBox(bounds(k), d)) { const far = d.distanceTo(local.origin); if (!best || far < best.d) best = { d: far, i }; } }); return best; },
    // a fingertip above a button: how far above its resting top (below 0 = pushing it down)
    near(p) { root.worldToLocal(d.copy(p)); const top = REST + CAP[1] / 2, y = d.y - top; if (y > 0.045 || y < -0.05 || Math.abs(d.z) > CAP[2] / 2 + 0.006) return null; const i = keys.findIndex(k => k.at >= 0 && Math.abs(d.x - k.m.position.x) < CAP[0] / 2); return i < 0 ? null : { d: y, i }; },
    heat(i) { hot = i; },
    press(i) { const k = keys[i]; if (!k || k.at < 0) return; k.down = 1; ui.press(k.at); },
    update(dt) {
      if (ui.model !== model) { model = ui.model; for (const k of keys) k.at = ui.find(k.id); }
      keys.forEach((k, i) => { k.down = Math.max(0, k.down - dt * 4); const on = k.at >= 0, y = REST - (on ? k.down * 0.01 : 0.011), e = on ? (hot === i ? 0.45 : 0.1) : 0; k.m.position.y += (y - k.m.position.y) * Math.min(1, dt * 16); k.mat.emissiveIntensity = e; k.mat.color.setScalar(on ? 1 : 0.32); });
    },
  };
}
