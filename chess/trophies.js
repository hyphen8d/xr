// Chess With Old Tock: a trophy for every level you beat, on the mantel over the fire, and the champion's portrait above Old
// Old Tock. Each trophy is the next chess piece up, a little taller than the last, with the winning move engraved on its base.
// Which ones you have comes from your wins (chess:wins), so games won before there were trophies count. The engraving is kept in chess:trophies.
//   const trophies = createTrophies({ scene, save })
//   trophies.award('pip', move, 23)   you just beat this level: engraves it, unless it already is   trophies.has('pip')   trophies.words('pip')
//   trophies.hold('pip', p, size)   out where you can see it    trophies.send('pip', onLand)   off to the mantel    trophies.home()   all back, at once
import * as THREE from 'three';
import { fin, finishMaterial, fuse, picture } from './finish.js';
import { gear } from './carve.js';
import { roundedBox, canvasTexture } from './kit.js';
import { at } from './room.js';
import { Y0 } from './board.js';
import { NAME } from './coach.js';
import { LADDER, LEVELS } from './levels.js';
import { drawIcon } from './icons.js';

const WALNUT = fin(0x5a3420, { rough: 0.4 }), DARK = fin(0x2c1a12, { rough: 0.45 }), BRASS = fin(0xd9a24a, { rough: 0.3, metal: 0.85 }), PLATE = fin(0xffffff, { rough: 0.4, metal: 0.25, grain: 1 }), RUBY = fin(0xc21f3f, { rough: 0.15, glow: 0.25 });
const shiny = (c) => fin(c, { rough: 0.22, metal: 0.85, glow: 0.04 });
const LOOK = [ // [piece, its metal, how tall the whole trophy is in metres, where on the mantel]
  ['pawn', shiny(0xc8703f), 0.26, -0.92], ['knight', shiny(0xc3c8ce), 0.3, -0.68], ['bishop', shiny(0xcf9a42), 0.34, -0.44],
  ['rook', shiny(0xf0f2f5), 0.38, 0.44], ['queen', shiny(0xe79a78), 0.43, 0.68], ['king', shiny(0xf8c244), 0.48, 0.92],
];
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const SLOPE = 0.3, STAND = 0.1; // how far the base's sides lean back, so you can read it from above; how tall the base is

// the figure, one unit tall and standing on y = 0
function figure(kind) {
  const out = [], lathe = (pts, n = 12) => out.push({ g: new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n) }), add = (g, m) => out.push({ g, matrix: m });
  const foot = [[0.24, 0], [0.24, 0.05], [0.17, 0.09]];
  if (kind === 'pawn') lathe([...foot, [0.1, 0.24], [0.085, 0.5], [0.19, 0.55], [0.19, 0.58], [0.09, 0.62], [0.17, 0.7], [0.2, 0.8], [0.17, 0.91], [0.09, 0.98], [0, 1]]);
  if (kind === 'rook') { lathe([...foot, [0.13, 0.22], [0.115, 0.62], [0.2, 0.7], [0.2, 0.86], [0.14, 0.86], [0.14, 0.8], [0, 0.8]]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(roundedBox(0.1, 0.14, 0.06, 0.008, 0), M(Math.sin(a) * 0.17, 0.93, Math.cos(a) * 0.17, 0, a)); } }
  if (kind === 'bishop') { lathe([...foot, [0.095, 0.22], [0.075, 0.5], [0.16, 0.55], [0.16, 0.575], [0.08, 0.6], [0.14, 0.7], [0.13, 0.8], [0.06, 0.91], [0.03, 0.93]]); add(new THREE.SphereGeometry(0.04, 8, 6), M(0, 0.96, 0)); add(roundedBox(0.02, 0.19, 0.2, 0.004, 0), M(0.075, 0.79, 0, 0, 0, -0.55)); }
  if (kind === 'queen') { lathe([...foot, [0.095, 0.2], [0.07, 0.56], [0.15, 0.6], [0.15, 0.62], [0.075, 0.65], [0.1, 0.75], [0.165, 0.85], [0.12, 0.86], [0, 0.9]]); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.ConeGeometry(0.045, 0.13, 4), M(Math.sin(a) * 0.15, 0.895, Math.cos(a) * 0.15)); } add(new THREE.SphereGeometry(0.045, 8, 6), M(0, 0.945, 0)); }
  if (kind === 'king') { lathe([...foot, [0.1, 0.18], [0.075, 0.54], [0.155, 0.58], [0.155, 0.605], [0.08, 0.63], [0.105, 0.72], [0.155, 0.82], [0.1, 0.86], [0, 0.88]]); add(roundedBox(0.04, 0.15, 0.04, 0.006, 0), M(0, 0.925, 0)); add(roundedBox(0.12, 0.04, 0.042, 0.006, 0), M(0, 0.94, 0)); }
  if (kind === 'knight') {
    lathe([...foot, [0.16, 0.16], [0.17, 0.2], [0, 0.2]]); const s = new THREE.Shape(); [[-0.15, 0.18], [0.13, 0.18], [0.17, 0.38], [0.15, 0.62], [0.08, 0.82], [0.01, 0.9], [-0.02, 1], [-0.07, 0.89], [-0.17, 0.79], [-0.28, 0.62], [-0.27, 0.55], [-0.21, 0.53], [-0.12, 0.6], [-0.05, 0.59], [-0.13, 0.42]].forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](...p));
    add(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.035, bevelSegments: 1, curveSegments: 1 }), M(0, 0, -0.05)); for (const z of [-0.09, 0.09]) add(new THREE.SphereGeometry(0.02, 6, 4), M(-0.08, 0.76, z));
  }
  return out;
}
function shape(i) {
  const [kind, metal, tall] = LOOK[i], w = 0.066 + i * 0.004, parts = [], put = (g, f, matrix, uv) => parts.push({ g, fin: f, matrix, uv }), side = (h, r0, r1) => { const g = new THREE.CylinderGeometry(r1 * Math.SQRT2, r0 * Math.SQRT2, h, 4, 1).toNonIndexed(); g.rotateY(Math.PI / 4); g.computeVertexNormals(); return g; };
  const h = 0.062, top = w - Math.tan(SLOPE) * h; put(roundedBox(w * 2 + 0.016, 0.014, w * 2 + 0.016, 0.004, 0), DARK, M(0, 0.007, 0)); put(side(h, w, top), WALNUT, M(0, 0.014 + h / 2, 0));
  put(new THREE.PlaneGeometry(w * 1.62, 0.052), PLATE, M(0, 0.014 + h / 2, (w + top) / 2 + 0.0012, -SLOPE), (u, v) => [u, v]);
  put(gear(top * 0.98, 12, 0.012, { spokes: 0 }), BRASS, M(0, STAND - 0.018, 0, Math.PI / 2)); put(new THREE.CylinderGeometry(top * 0.7, top * 0.76, 0.018, 16), BRASS, M(0, STAND - 0.009, 0)); if (i === 5) for (let k = 0; k < 4; k++) put(new THREE.SphereGeometry(0.007, 8, 6), RUBY, M((k & 1 ? 1 : -1) * (w + 0.001), 0.02, (k & 2 ? 1 : -1) * (w + 0.001)));
  const H = tall - STAND, S = new THREE.Matrix4().makeScale(H * 1.05, H, H * 1.05).setPosition(0, STAND, 0); for (const { g, matrix } of figure(kind)) put(g, metal, matrix ? S.clone().multiply(matrix) : S); return fuse(parts);
}

const cap = (s) => s[0].toUpperCase() + s.slice(1), day = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
export const winning = (m) => m.promotion ? `Pawn becomes a ${NAME[m.promotion]}` : /^O-O/.test(m.san) ? 'Castles' : `${cap(NAME[m.piece])} ${m.captured ? 'takes' : 'to'} ${m.to}`; // short enough for a small brass plate
const dated = (d) => new Date(d * 864e5).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function engrave(c, id, note) {
  const g = c.getContext('2d'), W = c.width, H = c.height, k = g.createLinearGradient(0, 0, W, H); for (const [p, q] of [[0, '#b08a46'], [0.45, '#c9a45c'], [1, '#94702f']]) k.addColorStop(p, q); g.fillStyle = k; g.fillRect(0, 0, W, H); g.strokeStyle = '#4a3112'; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24);
  g.textAlign = 'center'; g.textBaseline = 'middle'; const line = (s, y, px) => { do g.font = `700 ${px}px Georgia, serif`; while (g.measureText(s).width > W - 56 && (px -= 2) > 20); g.fillStyle = 'rgba(255,240,205,.6)'; g.fillText(s, W / 2 + 1.5, y + 1.5); g.fillStyle = '#2a1808'; g.fillText(s, W / 2, y); };
  line(LEVELS[id].label.toUpperCase(), 52, 42); line(note?.move || 'Won Fair And Square', 116, 72); line(note?.day ? dated(note.day) : 'against Old Tock', 180, 34);
}

function portrait() { // the champion: the blue gloves you play with, holding up a golden king. Until then a covered picture
  const W = 400, H = 448; let done = null; const t = canvasTexture(W, H, () => {}), m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.56), new THREE.MeshLambertMaterial({ map: t, color: new THREE.Color(1.15, 1.05, 0.95) }));
  const plate = (g, s) => { g.fillStyle = '#caa050'; g.fillRect(70, H - 58, W - 140, 40); g.strokeStyle = '#4a3112'; g.lineWidth = 3; g.strokeRect(75, H - 53, W - 150, 30); g.fillStyle = '#2a1808'; g.font = '700 21px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, W / 2, H - 37); };
  function draw(won) {
    if (done === won) return; done = won; const g = t.image.getContext('2d'), k = g.createRadialGradient(W / 2, 170, 20, W / 2, 200, 330);
    if (!won) { k.addColorStop(0, '#3b3040'); k.addColorStop(1, '#17131d'); g.fillStyle = k; g.fillRect(0, 0, W, H); drawIcon(g, 'king', W / 2, 200, 220, '#51435a', '#2c2433'); plate(g, 'The Next Champion'); t.needsUpdate = true; return; }
    k.addColorStop(0, '#f6d489'); k.addColorStop(0.35, '#a8683a'); k.addColorStop(1, '#2b1a2c'); g.fillStyle = k; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, 170); g.fillStyle = 'rgba(255,226,150,.17)'; for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.beginPath(); g.moveTo(0, 0); g.lineTo(-22, -420); g.lineTo(22, -420); g.fill(); } g.restore();
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const a = Math.PI / 2 + s * (0.42 + i * 0.27), x = W / 2 + Math.cos(a) * 158, y = 188 + Math.sin(a) * 158; g.save(); g.translate(x, y); g.rotate(a + s * 1.05); g.fillStyle = i % 2 ? '#d9b04e' : '#b98a34'; g.beginPath(); g.ellipse(0, 0, 25, 9, 0, 0, 7); g.fill(); g.restore(); } // laurels
    drawIcon(g, 'king', W / 2, 142, 190, '#3a2008', '#3a2008'); drawIcon(g, 'king', W / 2 - 3, 138, 184, '#ffd45e', '#c08a26');
    const finger = (x0, y0, x1, y1, w, c) => { g.lineCap = 'round'; g.strokeStyle = '#1c2744'; g.lineWidth = w + 7; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    for (const s of [-1, 1]) { const x = (d) => W / 2 + s * d; finger(x(88), 386, x(64), 292, 64, '#46598c'); for (let i = 0; i < 4; i++) finger(x(74 - i * 2), 252 + i * 20, x(26), 238 + i * 21, 19, i % 2 ? '#5168a2' : '#4c6299'); finger(x(98), 402, x(90), 382, 74, '#f2b84b'); }
    plate(g, 'Colson, Champion'); t.needsUpdate = true;
  }
  return { m, draw };
}

export function createTrophies({ scene, save }) {
  const notes = { ...save.json('trophies', {}) }, extra = new Set(), made = {}, flying = [], out = new Set(); let onPuff = null;
  const last = save.json('review', null); if (last?.result === 'won' && !notes[last.robot] && Array.isArray(last.moves) && LEVELS[last.robot]) old(last); // a game won before there were trophies: its last move is still known if it was the latest game
  function old(r) { import('./lib/chess.js').then(({ Chess }) => { const g = new Chess(); let m; for (const x of r.moves) m = g.move(x); if (g.isCheckmate() && !notes[r.robot]) { notes[r.robot] = { move: winning(m), moves: Math.ceil(r.moves.length / 2) }; keep(); if (made[r.robot]) plate(r.robot); } }).catch(() => {}); }
  const keep = () => save.set('trophies', notes), has = (id) => extra.has(id) || save.json('wins', {})[id]?.won > 0;
  const shelf = new THREE.Object3D(), FACE = new THREE.Quaternion(), slot = (id) => shelf.localToWorld(new THREE.Vector3(LOOK[LADDER.indexOf(id)][3], 1.325, 0.37)); shelf.position.copy(at(-80, 6.62)); shelf.lookAt(0, 0, 0); shelf.updateMatrixWorld(true); const TURN = shelf.quaternion.clone();
  const plate = (id) => { const m = made[id]; engrave(m.material.map.image, id, notes[id]); m.material.map.needsUpdate = true; };
  function mesh(id) { if (made[id]) return made[id]; const c = document.createElement('canvas'); c.width = 560; c.height = 216; const m = made[id] = new THREE.Mesh(shape(LADDER.indexOf(id)), finishMaterial({ map: picture(c) })); plate(id); scene.add(m); rest(id); return m; }
  function rest(id) { const m = made[id]; m.position.copy(slot(id)); m.quaternion.copy(TURN); m.scale.setScalar(1); m.visible = has(id); out.delete(id); }
  const pic = portrait(); pic.m.position.copy(at(12.6, 6.86, 3.34)); pic.m.lookAt(0, 3.34, 0); pic.m.translateZ(0.012); scene.add(pic.m); pic.draw(has('zenith'));
  for (const id of LADDER) if (has(id)) mesh(id);
  const a = new THREE.Vector3(), b = new THREE.Vector3();

  const api = {
    made, has, portrait: pic, get any() { return LADDER.some(has); }, icon: (id) => LOOK[LADDER.indexOf(id)][0], height: (id) => LOOK[LADDER.indexOf(id)][2], note: (id) => notes[id] || null,
    words: (id) => [notes[id]?.move && `Winning move: ${notes[id].move}.`, notes[id]?.moves && `Checkmate in ${notes[id].moves} moves${notes[id].day ? `, on ${dated(notes[id].day)}` : ''}.`].filter(Boolean),
    award(id, m, moves) { extra.add(id); mesh(id); rest(id); if (notes[id]) return; notes[id] = { move: winning(m), moves, day: day() }; keep(); plate(id); },
    ready(id, on) { if (has(id)) return; const m = mesh(id); m.visible = on; m.scale.setScalar(on ? 1e-4 : 1); if (on) m.position.set(0, 1, -0.4); }, // drawn too small to see for a moment, so handing it over later doesn't stutter
    hide(id) { mesh(id).visible = false; out.add(id); }, // won, but not handed over yet
    hold(id, p, size = 1) { const m = mesh(id); m.visible = true; m.position.copy(p); m.quaternion.copy(FACE); m.scale.setScalar(size); out.add(id); return m; },
    show(id) { api.hold(id, a.set(0, Y0, 0.02), 1); }, // on its own on the empty board
    send(id, onLand) { const m = made[id]; if (!m || !out.has(id)) return; const to = slot(id); m.visible = true; flying.push({ id, m, t: 0, from: m.position.clone(), s: m.scale.x, q: m.quaternion.clone(), mid: new THREE.Vector3(m.position.x * 0.4 + to.x * 0.6, 2.35, m.position.z * 0.5 + to.z * 0.5), to, onLand }); },
    home() { flying.length = 0; for (const id of [...out]) rest(id); if (has('zenith')) pic.draw(true); },
    set onPuff(f) { onPuff = f; }, // called with the place of a trophy in the air, for its trail
    update(dt) {
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i], t = Math.min(1, f.t += dt / 1.7), k = t * t * (3 - 2 * t); a.lerpVectors(f.from, f.mid, k); b.lerpVectors(f.mid, f.to, k); f.m.position.lerpVectors(a, b, k); f.m.quaternion.slerpQuaternions(f.q, TURN, k); f.m.scale.setScalar(f.s + (1 - f.s) * k); onPuff?.(f.m.position);
        if (t >= 1) { flying.splice(i, 1); rest(f.id); f.onLand?.(f.m.position); }
      }
    },
  };
  return api;
}
