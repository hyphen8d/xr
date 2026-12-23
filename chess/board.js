// Chess Quest: the board and what stands on it. Knows nothing about rules: rules live in lib/chess.js and lessons.js.
//   sit('b')   Black sits on your side (play.js puts White back whenever you leave a game)
//   set({ e1: 'K', e8: 'k' })   move('e2', 'e4')   take('d5')   mark('e4', 'dot' | 'ring' | 'from' | 'bad' | 'good')
import * as THREE from 'three';
import { TOP } from './room.js';
import { canvasTexture, grain, seeded, roundedBox, merge } from './kit.js';
import { makePiece, makeCoin, createFlock, SETS, HEIGHT } from './pieces.js';
import { SQUARES, COLORS, LIVE, createSparks } from './holo.js';

export const SQ = 0.06;                 // one square, metres
export const Y0 = TOP + 0.034;          // where the pieces stand
export const FILES = 'abcdefgh';
export let near = 'w', way = 1;         // the colour on your side of the board, and which way the squares run (-1: turned round for Black). Changed by sit()
export const sqX = (s) => (FILES.indexOf(s[0]) - 3.5) * SQ * way, sqZ = (s) => (4.5 - +s[1]) * SQ * way;
const MARK = { dot: [0xffffff, 1], ring: [0xffffff, 1], from: [0xffc93a, 0.75], good: [0x54f0dc, 0.55], bad: [0xff5b5b, 0.6], hover: [0xffffff, 0.95], last: [0xffc93a, 0.4] };

export function createBoard(scene) {
  const root = new THREE.Group(); scene.add(root);
  const N = 1024, B = N / 9; // half a square of border all round
  // each set brings its own board: [border, its grain, dark square, its grain, light square, its grain, letters, rim]
  const BOARDS = { wood: ['#5b3521', '#2a150b', '#4f8380', '#1f4546', '#ecdab2', '#a87b42', '#f0d3a0', 0x4a2a1a], marble: ['#2b3a38', '#0c1514', '#6f8f86', '#d8e4dc', '#e4dccb', '#8d8474', '#ecd9a4', 0x24302e], robot: ['#2a3040', '#0c0f18', '#4d6684', '#24364e', '#cfd6de', '#8a96a6', '#ffc36a', 0x20242f], holo: ['#1a130d', '#2c2016', SQUARES.dark, '#5f86a8', SQUARES.light, '#8fb4d2', '#e0ab4c', 0x5a3f1c] };
  const paint = (id) => (g) => {
    const [edge, eg, dark, dg, light, lg, ink] = BOARDS[id], rnd = seeded(5);
    const slab = (x, y, w, c, line, n) => { if (id !== 'marble') return id === 'wood' ? grain(g, x, y, w, w, c, line, rnd, n) : plate(x, y, w, c, line); g.save(); g.beginPath(); g.rect(x, y, w, w); g.clip(); g.fillStyle = c; g.fillRect(x, y, w, w); g.strokeStyle = line; for (let i = 0; i < n * 0.6; i++) { g.globalAlpha = 0.06 + rnd() * 0.2; g.lineWidth = 0.6 + rnd() * 2.2; let px = x + rnd() * w, py = y, d = (rnd() - 0.5) * 16; g.beginPath(); g.moveTo(px, py); while (py < y + w) { px += d + (rnd() - 0.5) * 26; py += 6 + rnd() * 14; g.lineTo(px, py); } g.stroke(); } g.restore(); };
    const plate = (x, y, w, c, line) => { g.fillStyle = c; g.fillRect(x, y, w, w); if (w > B * 2) return; g.strokeStyle = line; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, w - 10); g.fillStyle = line; for (const a of [13, w - 13]) for (const b of [13, w - 13]) { g.beginPath(); g.arc(x + a, y + b, 2.6, 0, 7); g.fill(); } g.globalAlpha = 1; };
    slab(0, 0, N, edge, eg, 60); for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) (f + r) % 2 ? slab(B * (f + 0.5), B * (r + 0.5), B, dark, dg, 9) : slab(B * (f + 0.5), B * (r + 0.5), B, light, lg, 9);
    g.strokeStyle = id === 'wood' ? eg : ink; g.lineWidth = 3; g.strokeRect(B / 2, B / 2, B * 8, B * 8);
    g.fillStyle = ink; g.font = `700 ${B * 0.3}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { g.fillText(FILES[way > 0 ? i : 7 - i], B * (i + 1), N - B * 0.24); g.fillText(String(way > 0 ? 8 - i : i + 1), B * 0.25, B * (i + 1)); }
  };
  const top = new THREE.Mesh(new THREE.PlaneGeometry(SQ * 9, SQ * 9), new THREE.MeshStandardMaterial({ roughness: 0.5 })); top.rotation.x = -Math.PI / 2; top.position.y = Y0 - 0.0008; root.add(top);
  const edge = new THREE.Mesh(merge([{ g: roundedBox(SQ * 9.06, 0.033, SQ * 9.06, 0.008), color: 0xffffff }]), new THREE.MeshStandardMaterial({ roughness: 0.6 })); edge.position.y = TOP + 0.0162; root.add(edge);
  let painted = 0; // which way round the letters are now
  SETS.onChange((id) => { painted = way; top.material.map?.dispose(); top.material.map = canvasTexture(N, N, paint(id)); top.material.roughness = id === 'wood' ? 0.5 : id === 'marble' ? 0.22 : 0.38; top.material.needsUpdate = true; edge.material.color.set(BOARDS[id][7]); });

  // soft shadows under everything on the board: one draw call
  const blob = canvasTexture(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 4, 32, 32, 32); k.addColorStop(0, 'rgba(0,0,0,.62)'); k.addColorStop(0.55, 'rgba(0,0,0,.32)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  const shade = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 40); shade.frustumCulled = false; shade.renderOrder = 1; root.add(shade);
  const pool = canvasTexture(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 6, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.5, '#777'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
  const shadow = shade.material, light = new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), tint = { w: new THREE.Color(COLORS.w[0]).multiplyScalar(0.55), b: new THREE.Color(COLORS.b[0]).multiplyScalar(0.55) }, coin = new THREE.Color(0x5a3c08), plain = new THREE.Color(1, 1, 1); // holograms throw light, not shadow
  shade.setColorAt(0, plain); SETS.onChange((id) => { shade.material = id === 'holo' ? light : shadow; });

  const sparks = createSparks(root), flock = createFlock(scene), things = {}, coins = {}, tweens = [], leaving = [], marks = [], trail = [], M = new THREE.Matrix4(), geos = { dot: merge([{ g: new THREE.CircleGeometry(SQ * 0.15, 20), color: 0x7dffee }, { g: new THREE.RingGeometry(SQ * 0.15, SQ * 0.2, 20), color: 0x0d2b33 }]), ring: merge([{ g: new THREE.RingGeometry(SQ * 0.39, SQ * 0.45, 32), color: 0x7dffee }, { g: new THREE.RingGeometry(SQ * 0.45, SQ * 0.485, 32), color: 0x0d2b33 }]), flat: new THREE.PlaneGeometry(SQ * 0.97, SQ * 0.97) };
  geos.hover = new THREE.RingGeometry(SQ * 0.4, SQ * 0.48, 32); for (const g of new Set(Object.values(geos))) g.rotateX(-Math.PI / 2);
  const mats = Object.fromEntries(Object.entries(MARK).map(([k, [c, o]]) => [k, new THREE.MeshBasicMaterial({ color: c, vertexColors: k === 'dot' || k === 'ring', transparent: true, opacity: o, depthWrite: false, toneMapped: false })]));
  const put = (o, s, y = 0) => o.position.set(sqX(s), Y0 + y, sqZ(s));
  const go = (o, to, secs, hop = 0, wait = 0) => { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o) tweens.splice(i, 1); tweens.push({ o, a: o.position.clone(), b: to, t: -wait / secs, secs, hop }); };
  const goal = (s) => new THREE.Vector3(sqX(s), Y0, sqZ(s));
  function addPiece(s, ch) { const p = makePiece(ch.toLowerCase(), ch === ch.toUpperCase() ? 'w' : 'b'); p.scale.setScalar(SQ * 0.98); p.rotation.y = way > 0 ? 0 : Math.PI; put(p, s); root.add(p); things[s] = p; return p; }
  function leave(o, wait = 0) { if (o) leaving.push({ o, t: -wait / 0.3, s: o.scale.x }); }
  const hover = new THREE.Mesh(geos.hover, mats.hover); hover.visible = false; hover.renderOrder = 3; root.add(hover);

  const api = {
    root, things, coins, flock, sparks,
    height: (s) => things[s] ? HEIGHT[things[s].userData.type] * SQ : 0,
    clear() { for (const o of [...Object.values(things), ...Object.values(coins), ...leaving.map(l => l.o)]) root.remove(o); for (const k in things) delete things[k]; for (const k in coins) delete coins[k]; leaving.length = tweens.length = 0; sparks.clear(); api.unmark(); api.trail([]); },
    set(map, stars = []) { api.clear(); for (const s in map) addPiece(s, map[s]); for (const s of stars) { const c = makeCoin(); c.scale.setScalar(SQ * 1.15); c.rotation.x = -0.35; put(c, s, SQ * 0.42); root.add(c); coins[s] = c; } },
    // turn the board so this colour sits on your side, with everything on it. The letters are painted again at the next frame
    sit(side) { if (side === near) return; near = side; way = side === 'b' ? -1 : 1; tweens.length = 0; api.unmark(); api.trail([]); for (const s in things) { put(things[s], s); things[s].rotation.y = way > 0 ? 0 : Math.PI; } for (const s in coins) put(coins[s], s, SQ * 0.42); },
    // make the board match a chess.js game, keeping the pieces that are already right
    sync(game) { const want = {}; for (const row of game.board()) for (const q of row) if (q) want[q.square] = q.color === 'w' ? q.type.toUpperCase() : q.type; for (const s in things) { const u = things[s].userData; if (want[s] !== (u.color === 'w' ? u.type.toUpperCase() : u.type)) { root.remove(things[s]); delete things[s]; } } for (const s in want) if (!things[s]) addPiece(s, want[s]); api.onSync?.(game); },
    onSync: null, // called with the game each time the board is matched to it
    // wait: seconds before it sets off (Old Tock's hand has to get there first)
    move(from, to, { fast = false, wait = 0, secs = 0.38, hop = 0.05 } = {}) { const o = things[from]; if (!o || from === to) return; if (things[to]) api.take(to, wait && wait + secs * 0.7); delete things[from]; things[to] = o; go(o, goal(to), fast ? 0.12 : secs, fast ? 0 : hop, wait); },
    home(s) { if (things[s]) go(things[s], goal(s), 0.22, 0.01); },
    take(s, wait) { leave(things[s], wait); delete things[s]; },
    coin(s) { if (!coins[s]) return false; leave(coins[s]); delete coins[s]; return true; },
    become(s, ch) { const o = things[s], w = o && tweens.find(w => w.o === o && w.t < 0); if (w) { o.userData.shown = o.userData.type; o.userData.type = ch.toLowerCase(); return; } if (things[s]) root.remove(things[s]); addPiece(s, ch); },
    hold(o) { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o) tweens.splice(i, 1); },
    mark(s, kind = 'dot') { if (kind === 'from') LIVE.wake(things[s]); const m = new THREE.Mesh(geos[kind] || geos.flat, mats[kind]); put(m, s, 0.001); m.renderOrder = 2; root.add(m); marks.push(m); },
    unmark() { for (const m of marks) root.remove(m); marks.length = 0; },
    // marks that stay while you pick up and put down: [['e7', 'last'], ['e5', 'last']], until the next call
    trail(list) { for (const m of trail) root.remove(m); trail.length = 0; for (const [s, kind] of list) { const m = new THREE.Mesh(geos.flat, mats[kind]); put(m, s, 0.0007); m.renderOrder = 1; root.add(m); trail.push(m); } },
    hover(s) { hover.visible = !!s; if (s) put(hover, s, 0.0015); },
    // the square under a point (world), or null when it is off the board
    at(p) { const f = Math.floor(p.x / SQ + 4), r = Math.floor(4 - p.z / SQ); return f >= 0 && f < 8 && r >= 0 && r < 8 ? way > 0 ? FILES[f] + (r + 1) : FILES[7 - f] + (8 - r) : null; },
    update(dt, t) {
      if (painted !== way) { painted = way; const c = top.material.map; paint(SETS.id)(c.image.getContext('2d')); c.needsUpdate = true; }
      for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt / w.secs; if (w.t < 0) continue; const k = Math.min(1, w.t), e = k * k * (3 - 2 * k); w.o.position.lerpVectors(w.a, w.b, e); w.o.position.y += Math.sin(k * Math.PI) ** (w.hop > 0.06 ? 0.6 : 1) * w.hop; if (k === 1) { tweens.splice(i, 1); delete w.o.userData.shown; } }
      for (let i = leaving.length - 1; i >= 0; i--) { const l = leaving[i]; l.t += dt / 0.3; if (l.t < 0) continue; if (SETS.id === 'holo' && l.o.userData.type) { if (!l.lit) { l.lit = true; sparks.burst(l.o, (HEIGHT[l.o.userData.type] || 0.3) * SQ); } const k = Math.max(0.001, 1 - l.t); l.o.scale.set(l.s * (0.4 + 0.6 * k), l.s * k, l.s * (0.4 + 0.6 * k)); if (l.t >= 1) { root.remove(l.o); leaving.splice(i, 1); } continue; } l.o.position.y += dt * 0.12; l.o.scale.setScalar(Math.max(0.001, l.s * (1 - l.t * l.t))); if (l.t >= 1) { root.remove(l.o); leaving.splice(i, 1); } }
      let n = 0; for (const s in coins) { const c = coins[s]; c.rotation.y = Math.sin(t * 1.6 + sqX(s) * 20) * 0.7; c.position.y = Y0 + SQ * 0.44 + Math.sin(t * 2.4 + sqZ(s) * 30) * 0.003; }
      for (const o of [...Object.values(things), ...Object.values(coins)]) { const h = Math.max(0, o.position.y - Y0), w = SQ * (1.02 + h * 4) * (coins[api.at(o.position)] === o ? 0.7 : 1); M.makeScale(w, 1, w).setPosition(o.position.x + h * 0.25, Y0 + 0.0004, o.position.z - h * 0.2); shade.setColorAt(n, SETS.id === 'holo' ? tint[o.userData.color] || coin : plain); shade.setMatrixAt(n++, M); if (n >= 40) break; }
      LIVE.update(dt, t); sparks.update(dt); shade.instanceColor.needsUpdate = true; shade.count = n; shade.instanceMatrix.needsUpdate = true; flock.update();
    },
  };
  return api;
}
