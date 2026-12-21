// Chess Quest: the board and what stands on it. Knows nothing about rules: rules live in lib/chess.js and lessons.js.
//   set({ e1: 'K', e8: 'k' })   move('e2', 'e4')   take('d5')   mark('e4', 'dot' | 'ring' | 'from' | 'bad' | 'good')
import * as THREE from 'three';
import { TOP } from './room.js';
import { canvasTexture, grain, seeded, roundedBox, merge } from './kit.js';
import { makePiece, makeCoin, HEIGHT } from './pieces.js';

export const SQ = 0.06;                 // one square, metres
export const Y0 = TOP + 0.034;          // where the pieces stand
export const FILES = 'abcdefgh';
export const sqX = (s) => (FILES.indexOf(s[0]) - 3.5) * SQ, sqZ = (s) => (4.5 - +s[1]) * SQ; // White sits on your side
const MARK = { dot: [0xffffff, 1], ring: [0xffffff, 1], from: [0xffc93a, 0.75], good: [0x54f0dc, 0.55], bad: [0xff5b5b, 0.6], hover: [0xffffff, 0.95], last: [0xffc93a, 0.4] };

export function createBoard(scene) {
  const root = new THREE.Group(); scene.add(root);
  const rnd = seeded(5), N = 1024, B = N / 9; // half a square of border all round
  const tex = canvasTexture(N, N, (g) => {
    grain(g, 0, 0, N, N, '#5b3521', '#2a150b', rnd, 60);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) grain(g, B * (f + 0.5), B * (r + 0.5), B, B, (f + r) % 2 ? '#4f8380' : '#ecdab2', (f + r) % 2 ? '#1f4546' : '#a87b42', rnd, 9);
    g.strokeStyle = '#2a150b'; g.lineWidth = 3; g.strokeRect(B / 2, B / 2, B * 8, B * 8);
    g.fillStyle = '#f0d3a0'; g.font = `700 ${B * 0.3}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { g.fillText(FILES[i], B * (i + 1), N - B * 0.24); g.fillText(String(8 - i), B * 0.25, B * (i + 1)); }
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(SQ * 9, SQ * 9), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })); top.rotation.x = -Math.PI / 2; top.position.y = Y0 - 0.0008; root.add(top);
  const edge = new THREE.Mesh(merge([{ g: roundedBox(SQ * 9.06, 0.033, SQ * 9.06, 0.008), color: 0x4a2a1a }]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); edge.position.y = TOP + 0.0162; root.add(edge);

  // soft shadows under everything on the board: one draw call
  const blob = canvasTexture(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 4, 32, 32, 32); k.addColorStop(0, 'rgba(0,0,0,.62)'); k.addColorStop(0.55, 'rgba(0,0,0,.32)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  const shade = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 40); shade.frustumCulled = false; shade.renderOrder = 1; root.add(shade);

  const things = {}, coins = {}, tweens = [], leaving = [], marks = [], trail = [], M = new THREE.Matrix4(), geos = { dot: merge([{ g: new THREE.CircleGeometry(SQ * 0.15, 20), color: 0x7dffee }, { g: new THREE.RingGeometry(SQ * 0.15, SQ * 0.2, 20), color: 0x0d2b33 }]), ring: merge([{ g: new THREE.RingGeometry(SQ * 0.39, SQ * 0.45, 32), color: 0x7dffee }, { g: new THREE.RingGeometry(SQ * 0.45, SQ * 0.485, 32), color: 0x0d2b33 }]), flat: new THREE.PlaneGeometry(SQ * 0.97, SQ * 0.97) };
  geos.hover = new THREE.RingGeometry(SQ * 0.4, SQ * 0.48, 32); for (const g of new Set(Object.values(geos))) g.rotateX(-Math.PI / 2);
  const mats = Object.fromEntries(Object.entries(MARK).map(([k, [c, o]]) => [k, new THREE.MeshBasicMaterial({ color: c, vertexColors: k === 'dot' || k === 'ring', transparent: true, opacity: o, depthWrite: false, toneMapped: false })]));
  const put = (o, s, y = 0) => o.position.set(sqX(s), Y0 + y, sqZ(s));
  const go = (o, to, secs, hop = 0, done) => { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o) tweens.splice(i, 1); tweens.push({ o, a: o.position.clone(), b: to, t: 0, secs, hop, done }); };
  const goal = (s) => new THREE.Vector3(sqX(s), Y0, sqZ(s));
  function addPiece(s, ch) { const p = makePiece(ch.toLowerCase(), ch === ch.toUpperCase() ? 'w' : 'b'); p.scale.setScalar(SQ * 0.98); put(p, s); root.add(p); things[s] = p; return p; }
  function leave(o) { if (o) leaving.push({ o, t: 0, s: o.scale.x }); }
  const hover = new THREE.Mesh(geos.hover, mats.hover); hover.visible = false; hover.renderOrder = 3; root.add(hover);

  const api = {
    root, things, coins,
    height: (s) => things[s] ? HEIGHT[things[s].userData.type] * SQ : 0,
    clear() { for (const o of [...Object.values(things), ...Object.values(coins), ...leaving.map(l => l.o)]) root.remove(o); for (const k in things) delete things[k]; for (const k in coins) delete coins[k]; leaving.length = tweens.length = 0; api.unmark(); api.trail([]); },
    set(map, stars = []) { api.clear(); for (const s in map) addPiece(s, map[s]); for (const s of stars) { const c = makeCoin(); c.scale.setScalar(SQ * 1.15); c.rotation.x = -0.35; put(c, s, SQ * 0.42); root.add(c); coins[s] = c; } },
    // make the board match a chess.js game, keeping the pieces that are already right
    sync(game) { const want = {}; for (const row of game.board()) for (const q of row) if (q) want[q.square] = q.color === 'w' ? q.type.toUpperCase() : q.type; for (const s in things) { const u = things[s].userData; if (want[s] !== (u.color === 'w' ? u.type.toUpperCase() : u.type)) { root.remove(things[s]); delete things[s]; } } for (const s in want) if (!things[s]) addPiece(s, want[s]); api.onSync?.(game); },
    onSync: null, // called with the game each time the board is matched to it
    move(from, to, { fast = false } = {}) { const o = things[from]; if (!o || from === to) return; if (things[to]) api.take(to); delete things[from]; things[to] = o; go(o, goal(to), fast ? 0.12 : 0.38, fast ? 0 : 0.05); },
    home(s) { if (things[s]) go(things[s], goal(s), 0.22, 0.01); },
    take(s) { leave(things[s]); delete things[s]; },
    coin(s) { if (!coins[s]) return false; leave(coins[s]); delete coins[s]; return true; },
    become(s, ch) { if (things[s]) root.remove(things[s]); addPiece(s, ch); },
    hold(o) { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o) tweens.splice(i, 1); },
    mark(s, kind = 'dot') { const m = new THREE.Mesh(geos[kind] || geos.flat, mats[kind]); put(m, s, 0.001); m.renderOrder = 2; root.add(m); marks.push(m); },
    unmark() { for (const m of marks) root.remove(m); marks.length = 0; },
    // marks that stay while you pick up and put down: [['e7', 'last'], ['e5', 'last']], until the next call
    trail(list) { for (const m of trail) root.remove(m); trail.length = 0; for (const [s, kind] of list) { const m = new THREE.Mesh(geos.flat, mats[kind]); put(m, s, 0.0007); m.renderOrder = 1; root.add(m); trail.push(m); } },
    hover(s) { hover.visible = !!s; if (s) put(hover, s, 0.0015); },
    // the square under a point (world), or null when it is off the board
    at(p) { const f = Math.floor(p.x / SQ + 4), r = Math.floor(4 - p.z / SQ); return f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null; },
    update(dt, t) {
      for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt / w.secs; const k = Math.min(1, w.t), e = k * k * (3 - 2 * k); w.o.position.lerpVectors(w.a, w.b, e); w.o.position.y += Math.sin(k * Math.PI) * w.hop; if (k === 1) { tweens.splice(i, 1); w.done?.(); } }
      for (let i = leaving.length - 1; i >= 0; i--) { const l = leaving[i]; l.t += dt / 0.3; l.o.position.y += dt * 0.12; l.o.scale.setScalar(Math.max(0.001, l.s * (1 - l.t * l.t))); if (l.t >= 1) { root.remove(l.o); leaving.splice(i, 1); } }
      let n = 0; for (const s in coins) { const c = coins[s]; c.rotation.y = Math.sin(t * 1.6 + sqX(s) * 20) * 0.7; c.position.y = Y0 + SQ * 0.44 + Math.sin(t * 2.4 + sqZ(s) * 30) * 0.003; }
      for (const o of [...Object.values(things), ...Object.values(coins)]) { const h = Math.max(0, o.position.y - Y0), w = SQ * (1.02 + h * 4) * (coins[api.at(o.position)] === o ? 0.7 : 1); M.makeScale(w, 1, w).setPosition(o.position.x + h * 0.25, Y0 + 0.0004, o.position.z - h * 0.2); shade.setMatrixAt(n++, M); if (n >= 40) break; }
      shade.count = n; shade.instanceMatrix.needsUpdate = true;
    },
  };
  return api;
}
