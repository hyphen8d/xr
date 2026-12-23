// Chess With Old Tock: Four In A Row, the game he keeps for a break between trainings. Found by tapping the wind-up key on
// top of his head (secret.js); after that it has a button on the home menu. A walnut and brass frame stands where the
// board was. Tap a column (or point at it, or push it with a finger) and your disc drops in; he carries his over by hand.
// He is wound one turn tighter each time you beat him, and one looser each time he wins (WOUND in fourmind.js).
//   const four = createFour({ ...play.js's parts, scene, camera, renderer, sparks, soon })
//   four.open()   four.stop()   put the chessboard back (play.js calls it whenever the view changes)   four.knock(resting)   his key was tapped
//   four.ray, near, heat, press: the columns, for control.js, like the card (ui.js)
import * as THREE from 'three';
import { TOP } from './room.js';
import { HAND } from './tock.js';
import { gear } from './carve.js';
import { group, rbox, tube, ball, any, bake, merge, matte, metal, canvasTexture } from './kit.js';
import { COLS, ROWS, CELLS, landing, lines, wins, best, choose, WOUND } from './fourmind.js';

const CELL = 0.056, R = 0.0235, THICK = 0.011, BASE = 0.054, Z = -0.06, WIDE = CELL * COLS + 0.02, TALL = CELL * ROWS + 0.008, FRONT = Z + 0.0125; // metres
const X = (c) => (c - (COLS - 1) / 2) * CELL, Y = (r) => TOP + BASE + 0.004 + CELL * (r + 0.5), RIM = TOP + BASE + TALL, OVER = RIM + R + 0.008; // OVER: where a disc waits above its column
const V = (x, y, z) => new THREE.Vector3(x, y, z), pick = (a) => a[Math.floor(Math.random() * a.length)], ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const HEAP = [V(0.31, TOP + 0.012, -0.19), V(-0.31, TOP + 0.012, -0.29)]; // where your discs and his lie, three stacks each
const FACES = [[-0.36, TOP, 0], [0.36, TOP, 0], [-0.36, TOP, -0.36], [0.36, TOP, -0.36], [-WIDE / 2, OVER + R, Z], [WIDE / 2, OVER + R, Z], [-0.2, 1.59, -0.84], [0.2, 1.59, -0.84]]; // what a screen has to show: the table's middle, the frame, and all of Old Tock's head
const SAY = {
  start: ['Teal for you, copper for me. You go first.', 'My turn to go first. Watch closely.'], idle: ['Click, clack.', 'Hmm. Interesting spot.', 'My gears like this game.', 'Your turn. No rush.'],
  block: ['Not so fast!', 'I saw that one.', 'Oh no you don\'t.'], blocked: ['Hrmph. You saw it.', 'Bah! So close.', 'Sharp eyes.'], fork: ['Two ways to win? Rust and rivets!', 'Uh oh. I can only stop one of those.'],
  won: ['Four in a row! You have rattled my rivets.', 'Beaten at my own secret game! Bravo!', 'Four! I did not see it coming.'], lost: ['Four in a row for me! Once more?', 'Click, clack, four! You had me worried.'], draw: ['Not a hole left. We are evenly wound.'],
};

function plate() { // a board full of round holes
  const s = new THREE.Shape(), w = WIDE / 2, h = TALL; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(-w, h); s.closePath();
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const p = new THREE.Path(); p.absarc(X(c), Y(r) - TOP - BASE, R - 0.0015, 0, Math.PI * 2, true); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false, curveSegments: 12 });
}
function disc(mine) { // facing you. Yours has a star on it and his a gear, so they are easy to tell apart without the colours
  const parts = [], add = (g, color, z = 0) => parts.push({ g, color, matrix: new THREE.Matrix4().makeTranslation(0, 0, z) }), body = new THREE.CylinderGeometry(R, R, THICK - 0.003, 26).rotateX(Math.PI / 2), main = mine ? 0x24b8a8 : 0xc4652f, dark = mine ? 0x0e6f68 : 0x7c3413, pale = mine ? 0xd8fff6 : 0xf6c07a;
  add(body, main); for (const s of [1, -1]) { // the same on both faces
    const g = new THREE.RingGeometry(R * 0.84, R * 0.99, 26), m = mine ? new THREE.ShapeGeometry(star(R * 0.62)) : gear(R * 0.58, 9, 0.001, { spokes: 0 }), hub = new THREE.CircleGeometry(R * 0.2, 12); for (const x of [g, m, hub]) if (s < 0) x.rotateY(Math.PI);
    add(g, dark, s * (THICK / 2 - 0.0013)); add(m, pale, s * (THICK / 2 - 0.0011)); if (!mine) add(hub, dark, s * (THICK / 2 - 0.0003));
  } return merge(parts);
}
function star(r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return s; }

export function createFour({ scene, camera, renderer, board, ui, tock, sfx, sparks, save, enter, menu, soon, inVR }) {
  const card = ui.card, seat = { p: card.position.clone(), r: card.rotation.y }; // in the headset the card moves aside, or the frame would stand in front of its buttons
  const aside = (yes) => { yes ? card.position.set(0.62, seat.p.y, -0.22) : card.position.copy(seat.p); card.rotation.y = yes ? -0.75 : seat.r; card.scale.setScalar(yes ? 0.85 : 1); };
  let kept = save.json('secret', null) || {}, root = null, grid = null, discs = [], yours = false, over = false, moves = [], opener = 1, on = false, turn = 0, hover = -1, tip = -1, hinted = false, spin = 0, won = [], time = 0, knocked = false;
  const score = () => ({ won: 0, lost: 0, drawn: 0, level: 0, ...kept.four }), keep = (more) => { kept = { ...kept, ...more }; save.set('secret', kept); };
  const wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1), p = V(0, 0, 0), kinds = [], cogs = []; let glow = null;
  const hand = new THREE.Object3D(); hand.userData.type = 'p'; hand.scale.setScalar(0.042); // what Old Tock's hand follows (tock.carry); the disc hangs from it

  function build() { // made the first time it's needed, so chess starts as fast as ever
    root = new THREE.Group(); scene.add(root); root.add(hand); const g = group(), wood = matte(0x5b3521), dark = matte(0x33200f), brass = metal(0xd9a24a);
    rbox(WIDE + 0.075, 0.014, 0.12, 0.005, dark, 0, TOP + 0.007, Z, g, 1); rbox(WIDE + 0.055, BASE - 0.01, 0.075, 0.008, wood, 0, TOP + 0.01 + (BASE - 0.01) / 2, Z, g, 2); rbox(WIDE + 0.06, 0.005, 0.079, 0.002, brass, 0, TOP + BASE - 0.001, Z, g, 1);
    for (const z of [FRONT - 0.005, Z - 0.0125]) any(plate(), matte(0x6b4128), 0, TOP + BASE, z, g);
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) any(new THREE.TorusGeometry(R + 0.0002, 0.0017, 5, 20), brass, X(c), Y(r), FRONT, g);
    for (const s of [-1, 1]) { tube(0.008, 0.008, TALL + 0.012, brass, s * (WIDE / 2 + 0.006), TOP + BASE + TALL / 2 + 0.004, Z, g, 14); ball(0.0135, brass, s * (WIDE / 2 + 0.006), RIM + 0.02, Z, g, 14); }
    for (const h of HEAP) { rbox(0.07, 0.008, 0.18, 0.004, dark, h.x, TOP + 0.004, h.z, g, 1); rbox(0.06, 0.003, 0.17, 0.001, matte(0x24564f), h.x, TOP + 0.0085, h.z, g, 0); }
    root.add(bake(g));
    for (const s of [-1, 1]) for (const [r, n, x] of [[0.021, 12, 0.045], [0.0145, 8, 0.0823]]) { const m = new THREE.Mesh(merge([{ g: gear(r, n, 0.005, { spokes: 4 }), color: n > 9 ? 0xe0ab4c : 0xc8703f }]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75 })); m.position.set(s * (WIDE / 2 - 0.13 + x), TOP + 0.031, Z + 0.0405); root.add(m); cogs.push({ m, v: (n > 9 ? 1 : -12 / 8) * s }); }
    const mats = [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.1 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.45 })];
    for (const i of [0, 1]) { const k = new THREE.InstancedMesh(disc(!i), mats[i], CELLS / 2); k.frustumCulled = false; root.add(k); kinds.push(k); }
    glow = new THREE.InstancedMesh(new THREE.TorusGeometry(R + 0.0008, 0.0032, 6, 26), new THREE.MeshBasicMaterial({ color: 0xffe08a, toneMapped: false }), 16); glow.frustumCulled = false; glow.count = 0; root.add(glow);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(WIDE + 0.24, 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTexture(64, 64, (c) => { const k = c.createRadialGradient(32, 32, 6, 32, 32, 32); k.addColorStop(0, 'rgba(0,0,0,.6)'); k.addColorStop(0.6, 'rgba(0,0,0,.3)'); k.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = k; c.fillRect(0, 0, 64, 64); }) })); blob.position.set(0, TOP + 0.0012, Z); blob.renderOrder = 1; root.add(blob);
    for (let i = 0; i < CELLS; i++) discs.push({ who: 1 + (i % 2), n: i >> 1, p: V(0, 0, 0), flat: 1, path: [], v: null, cell: null });
  }
  const mineOf = (who) => discs.filter(d => d.who === who), spot = (d, to) => to.copy(HEAP[d.who - 1]).setY(HEAP[d.who - 1].y + THICK * (Math.floor(d.n / 3) + 0.5)).setZ(HEAP[d.who - 1].z + (d.n % 3 - 1) * 0.053), next = (who) => mineOf(who).filter(d => !d.cell).sort((a, b) => b.n - a.n)[0]; // the top of the heap goes first
  const over_ = (c) => V(X(c), OVER, Z), home = (d) => { d.cell = null; d.v = null; spot(d, d.p); d.flat = 1; d.path = []; };
  function fall(d, c, r) { d.cell = [c, r]; d.v = 0; d.floor = Y(r); }

  // ---- the game
  function show() {
    const you = yours && !over, s = score(), n = s.won + s.lost + s.drawn;
    ui.show({ kicker: 'FOUR IN A ROW', title: you ? 'Your Turn' : 'Old Tock Is Thinking', body: [moves.length > 2 ? (n ? `You ${s.won}, Old Tock ${s.lost}.` : 'Across, down or slanted all count.') : inVR() ? 'Point at a column, or push it with a finger.' : 'Tap a column to drop your disc. Get four in a row.'],
      buttons: [...(you ? [{ label: 'Hint', kind: 'gold', on: hint }] : []), ...(you && moves.filter(m => m.who === 1).length ? [{ label: 'Take Back', on: back }] : []), { label: 'Menu', on: () => menu() }] });
  }
  function open() {
    enter('four'); if (!root) build(); on = true; hover = -1; board.root.visible = false; root.visible = true; aside(true); if (!kept.found) keep({ found: true }); opener = 1; fresh();
  }
  function fresh() {
    turn++; const was = discs.filter(d => d.cell); grid = Array(CELLS).fill(0); moves = []; won = []; over = false; yours = false; tip = -1;
    if (was.length && was.every(d => d.v == null)) { for (const d of was) { d.v = 0; d.floor = TOP + 0.02; d.out = true; } spin = 1.6; sfx.slap(); } else discs.forEach(home); // the bottom opens and they all drop out
    ui.say(SAY.start[opener - 1]); tock.react('nod'); if (opener === 2) show(); wait(was.length ? 0.9 : 0.3, () => go(opener));
  }
  function go(who) {
    turn++; const l = lines(grid); if (l || moves.length === CELLS) return end(l); yours = who === 1; tip = -1; hinted = false; show(); if (yours) return;
    tock.react('think'); wait(0.7 + Math.random() * 0.7, () => {
      const danger = wins(grid, 1), c = choose(grid, score().level), d = next(2), from = d.p.clone(), to = over_(c); hand.position.copy(from); tock.carry(hand, HAND.wait, HAND.secs);
      wait(HAND.wait, () => { sfx.pick(); d.held = { t: 0, from, to }; });
      wait(HAND.wait + HAND.secs, () => { d.held = null; d.p.copy(to); d.flat = 0; put(2, c, d); if (danger.includes(c)) ui.say(pick(SAY.block)); else ui.say(Math.random() < 0.25 ? pick(SAY.idle) : ''); wait(0.75, () => go(1)); });
    });
  }
  function put(who, c, d) { const r = landing(grid, c); grid[c * ROWS + r] = who; moves.push({ who, c, r, d }); fall(d, c, r); }
  function press(c) { // you chose a column
    if (!on || !yours || over) return; if (landing(grid, c) < 0) { sfx.no(); ui.say('That column is full.'); return; }
    turn++; yours = false; hover = tip = -1; const danger = wins(grid, 2), d = next(1), high = Math.abs(d.p.y - OVER) < 0.02 && Math.abs(d.p.x - X(c)) < 0.02, secs = high ? 0.04 : 0.26; sfx.pick(); d.path = [{ to: over_(c), secs, t: 0, flat: 0 }];
    ui.say(''); tock.lookAt(V(X(c), Y(2), Z), 1.4); show();
    wait(secs, () => { d.path = []; d.p.copy(over_(c)); d.flat = 0; put(1, c, d); const good = !lines(grid);
      if (good && wins(grid, 1).length > 1) { tock.react('no'); ui.say(pick(SAY.fork)); } else if (good && danger.includes(c)) { tock.react('grumble'); ui.say(pick(SAY.blocked)); wait(1.9, () => go(2)); return; } wait(0.8, () => go(2)); });
  }
  function hint() { if (!yours) return; const mine = wins(grid, 1), his = wins(grid, 2); tip = mine[0] ?? his[0] ?? best(grid, 1, 5); tock.react('think'); ui.say(mine.length ? 'Look at the glowing ring. You can finish it!' : his.length ? 'I am about to get four. Block me there!' : 'I would drop one there.'); }
  function back() { // his last move and yours
    if (!yours || over) return; turn++; let n = 0; while (moves.length && n < 1) { const m = moves.pop(); grid[m.c * ROWS + m.r] = 0; m.d.cell = null; m.d.v = null; m.d.path = [{ to: over_(m.c), secs: 0.2, t: 0, flat: 0 }, { to: spot(m.d, V(0, 0, 0)).clone(), secs: 0.3, t: 0, flat: 1 }]; if (m.who === 1) n++; }
    sfx.click(); ui.say(pick(['Rewinding. I am good at that.', 'Tick, tock, back we go.'])); tip = -1; show();
  }
  function end(l) {
    over = true; yours = false; const s = score(), kind = !l ? 'drawn' : l.who === 1 ? 'won' : 'lost', level = Math.max(0, Math.min(WOUND.length - 1, s.level + (kind === 'won' ? 1 : kind === 'lost' ? -1 : 0))), now = { ...s, [kind]: s[kind] + 1, level }; keep({ four: now }); won = l?.cells || []; opener = 3 - opener;
    if (kind === 'won') { sfx.win(); tock.react('cheer'); tock.whirl(1.5); spin = 3; sparks.gears(18, 0.8); for (const i of won) sparks.burst(p.set(X(Math.floor(i / ROWS)), Y(i % ROWS), FRONT + 0.01), 14, 0.5, { life: 0.8, g: 0.6 }); } else if (l) { sfx.coin(2); tock.react('tip'); } else tock.react('nod');
    ui.say(pick(SAY[kind === 'won' ? 'won' : kind === 'lost' ? 'lost' : 'draw']));
    ui.show({ kicker: 'FOUR IN A ROW', title: kind === 'won' ? 'You Won!' : l ? 'Old Tock Wins' : 'Draw', body: [`You ${now.won}, Old Tock ${now.lost}${now.drawn ? `, draws ${now.drawn}` : ''}.`, ...(kind === 'won' && level > s.level ? ['He winds his springs one turn tighter.'] : [])], buttons: [{ label: 'Play Again', kind: 'gold', on: fresh }, { label: 'Menu', on: () => menu() }] });
  }

  // ---- drawing: every disc is where its path, his hand or its fall puts it
  function move(d, dt) {
    if (d.held) { const h = d.held; h.t += dt; const k = h.t / HAND.secs; d.p.lerpVectors(h.from, h.to, ease(k)); d.p.y = h.from.y + (h.to.y - h.from.y) * ease(k * 1.35) + Math.sin(Math.min(1, k) * Math.PI) * 0.02; d.flat = 1 - ease(k * 1.6); hand.position.copy(d.p); return; } // up behind the frame first, then over it
    if (d.path.length) { const s = d.path[0]; s.from ||= d.p.clone(); s.tilt ??= d.flat; s.t += dt; const k = ease(s.t / s.secs); d.p.lerpVectors(s.from, s.to, k); d.p.z += Math.sin(k * Math.PI) * (s.flat || s.tilt ? 0.05 : 0); d.flat = s.tilt + (s.flat - s.tilt) * k; if (s.t >= s.secs) d.path.shift(); return; }
    if (d.v != null) { d.v -= 7 * dt; d.p.y += d.v * dt; if (d.p.y > d.floor) return; if (d.out) { d.out = false; home(d); return; } d.p.y = d.floor; if (d.v < -0.5) { if (!d.hit) { d.hit = true; sfx.place(); spin = Math.max(spin, 0.7); } d.v *= -0.28; } else { d.v = null; d.hit = false; } return; }
    if (d.cell) return; const up = yours && !over && hover >= 0 && landing(grid, hover) >= 0 && d === next(1); if (up) p.copy(over_(hover)); else spot(d, p); const k = 1 - Math.exp(-dt * 16); d.p.lerp(p, k); d.flat += ((up ? 0 : 1) - d.flat) * k; // the column you point at: your next disc waits above it
  }
  function update(dt) {
    if (!on) return; time += dt; spin = Math.max(0, spin - dt); for (const c of cogs) c.m.rotation.z += dt * c.v * (0.15 + Math.min(1, spin) * 5); const n = [0, 0];
    for (const d of discs) { move(d, dt); Q.setFromEuler(E.set(-Math.PI / 2 * d.flat, 0, 0)); kinds[d.who - 1].setMatrixAt(n[d.who - 1]++, M.compose(d.p, Q, S)); } for (const k of kinds) k.instanceMatrix.needsUpdate = true;
    const rings = won.length ? won : tip >= 0 && landing(grid, tip) >= 0 ? [tip * ROWS + landing(grid, tip)] : [], beat = 1 + Math.sin(time * 5) * 0.035; Q.identity(); rings.slice(0, 16).forEach((i, k) => glow.setMatrixAt(k, M.compose(p.set(X(Math.floor(i / ROWS)), Y(i % ROWS), FRONT + 0.001), Q, V(beat, beat, 1)))); glow.count = rings.length; glow.instanceMatrix.needsUpdate = true;
  }
  function stop() { if (!on) return; turn++; on = false; yours = false; root.visible = false; board.root.visible = true; aside(false); discs.forEach(d => { d.held = null; home(d); }); }

  // ---- choosing a column
  const front = new THREE.Plane(V(0, 0, 1), -FRONT), hit = V(0, 0, 0), column = (q) => Math.abs(q.x) < WIDE / 2 && q.y > TOP + 0.01 && q.y < OVER + 0.05 ? Math.min(COLS - 1, Math.max(0, Math.round(q.x / CELL + (COLS - 1) / 2))) : -1;
  const api = {
    open, stop, update, FACES, get on() { return on; }, get found() { return !!kept.found; }, get state() { return { grid, yours, over, level: score().level, hover, tip }; },
    button: () => ({ label: 'Four In A Row', icon: 'four', on: () => open() }),
    ray(r) { if (!on || !yours || r.direction.z >= 0 || !r.intersectPlane(front, hit)) return null; const i = column(hit); return i < 0 ? null : { d: hit.distanceTo(r.origin), i }; },
    near(q) { if (!on || !yours) return null; const d = q.z - FRONT, i = column(q); return i < 0 || d > 0.05 || d < -0.05 ? null : { d, i }; },
    heat(i) { hover = i; }, press,
    // his key was tapped. resting: nothing is being played, so the game can come out
    knock(resting) {
      if (knocked) return; tock.whirl(1.4); for (let i = 0; i < 5; i++) soon(i * 0.09, () => sfx.tick()); if (!resting) { ui.say(on ? 'That tickles!' : 'That tickles! Try it again from the menu.'); return; }
      const first = !kept.found; knocked = true; tock.mood('wow', 1.6); tock.key.getWorldPosition(p); p.y += 0.05; sparks.burst(p, first ? 90 : 30, 0.7, { life: 1, g: 0.5 }); if (first) { keep({ found: true }); sfx.win(); }
      ui.say(first ? 'Oh! You found my secret key! Come, I will show you.' : 'Time for a break? Splendid.'); soon(first ? 2.6 : 1.1, () => open());
    },
    calm() { knocked = false; }, // the view changed: his key can be tapped again
  };
  const ray = new THREE.Raycaster(), el = renderer.domElement; // a mouse shows where the disc would go
  el.addEventListener('pointermove', (e) => { if (!on || inVR() || e.pointerType !== 'mouse') return; const b = el.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, camera); hover = api.ray(ray.ray)?.i ?? -1; el.style.cursor = hover >= 0 ? 'pointer' : ''; }); el.addEventListener('pointerleave', () => { hover = -1; });
  return api;
}
