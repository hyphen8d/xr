// Xeno: the Maker, the ship's little machine that turns crystals into things. It is asleep until he drops in the first three crystals.
// Turn the ring to choose, then touch the picture of light: the crystals fly up from the jar in its body and it makes the thing. Dropping them in
// by hand works too. What he owns hangs on the rail behind the bowl, and the one he chose floats over the bowl. On a screen, bench.js runs it.
//   const maker = createMaker({ scene, things, hands, U, own, wear, snd, motes, hint, buzz, mat, wake, line, onSpend })
//   maker.moveTo(x, z, near, y, arms)   where it stands (stations.js); y: under the floor until it has come up; arms: 0 folded .. 1 open;  near: 0 resting .. 1 beside him
//   maker.setEye(y)      maker.update(dt, hands, mode, head)
//   maker.point(ray)     on a screen: which part is under the pointer { kind: 'maker', part, p, d };  maker.tap(part)
//   maker.pay()          sends in every crystal it still needs;  maker.busy while they fly;  maker.flip(1 or -1) the next thing
//   maker.open(shelf)    another shelf (SHELVES in own.js);  maker.shelf  the open one, maker.list  what is on it. Only its things hang on the rail
//   maker.select(item)   straight to one of them, on whichever shelf it is
//   maker.over[i]        hand i is pointing at the shelf buttons over the bowl, or at the jar (headset)
//   maker.setBunk(b)     where things for himself go: { deliver(item, from), put(id), isIn(id) };  maker.onMade = (item) => {}
//   maker.face(k, p)     turns it from him (0) to face p (1)
//   maker.peg(id)        where a thing hangs
import * as THREE from 'three';
import { RANK } from './hint.js';
import { at, craft, lathe } from './craft.js';
import { shopOf } from './bunkitems.js';
import { glyph } from './icons.js';
import { FREE, CATALOG, SHELVES, WAKE, WHO, forYou, onShelf } from './own.js';
import { COLORS } from './ui.js';
import { MINI, modelOf } from './wear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
export const SPOT = { x: 0.75, y: 0, z: -0.05 }; // where it stands now (moveTo)
const TURN = () => Math.atan2(-SPOT.x, -SPOT.z), STEP = Math.PI / 5, RAIL = 0.42; // it faces him; one click of the ring; how high the rail is over the bowl

export const facing = { turn: TURN(), k: 0, big: 0, near: 0, arms: 0 }; // k: 1 while it faces the close-up; big: how much larger the thing over the bowl is then; near: 1 once it is up; arms: how far they have unfolded
const WIDE = () => 0.32 + 0.68 * facing.arms, TALL = () => 0.3 + 0.7 * facing.arms;
const HOOKS = 6, hookAt = (i) => (i - (HOOKS - 1) / 2) * 0.52, OPENED = 212, WRITTEN = 320; // pixels of the sign: the shelf buttons, the words under them
export function makerPegs(top) { // six hooks along a rail that curves round behind the bowl
  const m = new THREE.Matrix4(), out = {};
  CATALOG.forEach((it) => { const on = onShelf(it.slot), q = hookAt(on.indexOf(it) + Math.floor((HOOKS - on.length) / 2)) /* each shelf in the middle of the rail */, x = Math.sin(q) * 0.27, y = RAIL - 0.085, z = 0.01 - Math.cos(q) * 0.27; out[it.id] = { local: V(x, y, z), q, p: () => V(x * WIDE(), top() + y * TALL(), z * WIDE()).applyMatrix4(m.makeRotationY(facing.turn).setPosition(SPOT.x, SPOT.y, SPOT.z)) }; }); return out;
}

export function createMaker({ scene, things, U, own, wear, snd, motes, hint, buzz, mat, wake, pegs, line }) {
  const g = new THREE.Group(), head = new THREE.Group(); g.position.set(SPOT.x, 0, SPOT.z); g.rotation.y = facing.turn; scene.add(g); g.add(head);
  const DARK = 0x2a2550, HORN = 0x8d6f86, GOLD = 0xffb066, TEAL = 0x59e8d0;
  const parts = [[lathe([[0.09, -0.12], [0.13, -0.06], [0.138, 0], [0.125, 0.012], [0.108, 0], [0.07, -0.05], [0, -0.06]], 26), DARK], [at(new THREE.TorusGeometry(0.112, 0.005, 4, 30).rotateX(Math.PI / 2), [0, 0.008, 0]), TEAL, 1], [at(new THREE.SphereGeometry(0.03, 14, 8), [0, -0.055, 0], [0, 0, 0], [1.6, 0.6, 1.6]), TEAL, 1]];
  parts.push([lathe([[0.1, -0.172], [0.106, -0.158], [0.09, -0.145], [0.058, -0.132], [0.09, -0.108]], 22), DARK], [at(new THREE.TorusGeometry(0.103, 0.005, 4, 26).rotateX(Math.PI / 2), [0, -0.16, 0]), GOLD, 0.7]); // the collar that sits on the jar, which is its body (things.js)
  for (const q of [0.95, -0.95, Math.PI]) parts.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.1, -0.415], [0.124, -0.37], [0.13, -0.29], [0.121, -0.2], [0.13, -0.12], [0.15, -0.04]].map(([r, h]) => V(Math.sin(q) * r, h, Math.cos(q) * r))), 12, 0.0085, 6), HORN], [at(new THREE.SphereGeometry(0.013, 8, 6), [Math.sin(q) * 0.13, -0.29, Math.cos(q) * 0.13]), GOLD, 0.7]); // three horns hold jar and bowl together, one of them behind
  const bend = (q, y) => V(Math.sin(q) * 0.27, y, 0.01 - Math.cos(q) * 0.27); // one rail for everything he owns, held up by two horns
  const rail = []; rail.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1.62, -1, -0.5, 0, 0.5, 1, 1.62].map(q => bend(q, RAIL))), 22, 0.011, 6), HORN]); for (const x of [-1, 1]) rail.push([at(new THREE.SphereGeometry(0.018, 8, 6), bend(x * 1.62, RAIL).toArray()), GOLD, 0.8], [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 0.09, -0.08, -0.05), V(x * 0.19, -0.02, -0.12), V(x * 0.215, 0.18, -0.16), bend(x * 0.78, RAIL)]), 10, 0.012, 6), HORN]);
  for (let i = 0; i < HOOKS; i++) { const p = bend(hookAt(i), 0), h = new THREE.TorusGeometry(0.02, 0.0045, 4, 8, Math.PI * 1.2); rail.push([at(h, [p.x, RAIL - 0.028, p.z], [0, Math.PI / 2, 0]), GOLD, 0.7]); }
  const top = new THREE.Mesh(craft(parts), mat); head.add(top); const arms = new THREE.Mesh(craft(rail), mat); head.add(arms); // the arms fold in to fit through the hatch
  const knobs = [[new THREE.TorusGeometry(0.155, 0.014, 6, 36).rotateX(Math.PI / 2).scale(1, 1.5, 1), 0x5b4aa8]]; for (let i = 0; i < 20; i++) { const q = i / 20 * Math.PI * 2; knobs.push([at(new THREE.SphereGeometry(i % 2 ? 0.008 : 0.012, 6, 4), [Math.sin(q) * 0.168, 0, Math.cos(q) * 0.168]), i % 2 ? HORN : GOLD, i % 2 ? 0 : 0.8]); }
  const ring = new THREE.Mesh(craft(knobs), mat); ring.position.y = -0.018; head.add(ring);
  // the picture of light over the bowl
  const T = { value: 0 }, ghostM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: T, uGlow: U.uGlow, uFull: { value: 0 }, uShow: { value: 1 } },
    vertexShader: 'attribute vec3 color; varying vec3 vC, vN, vV; varying float vY; void main(){ vC = color; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 vC, vN, vV; varying float vY; uniform float uT, uFull, uShow; void main(){ float rim = 1.0 - abs(dot(normalize(vN), normalize(vV))), ln = 0.75 + 0.25 * sin(vY * 420.0 - uT * 5.0); vec3 c = mix(vec3(0.25, 0.9, 1.0), vec3(1.0, 0.8, 0.4), uFull); gl_FragColor = vec4(mix(c, vC * 1.6 + c * 0.25, 0.45) * (0.5 + rim), (0.3 + 0.6 * rim) * ln * uShow * (1.0 + 0.4 * uFull));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const ghost = new THREE.Mesh(modelOf(CATALOG[0]), ghostM); ghost.position.y = 0.17; ghost.renderOrder = 4; head.add(ghost);
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = OPENED + WRITTEN; const cx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36 * cv.height / 768), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); sign.position.set(0, RAIL + 0.055 + 0.18 * cv.height / 768, -0.16); sign.renderOrder = 5; head.add(sign);

  let shelf = 'hat', list = onShelf(shelf), bunk = null, chips = [], y = 0.8, sel = 0, turn = 0, clicks = 0, spin = 0, drawn = '', flash = 0, mode = 'vr', due = 0, dueT = 0; const coins = [], bowl = V(), a = V(), b = V(), pick = () => list[sel], hold = [null, null], over = [false, false], hov = [null, null], last = {}, model = (it) => (forYou(it) ? shopOf(it) : modelOf(it));
  const still = () => { g.position.set(SPOT.x, SPOT.y, SPOT.z); g.rotation.y = facing.turn; g.visible = SPOT.y > -1.5; arms.scale.set(WIDE(), TALL(), WIDE()); g.updateMatrixWorld(true); things.label(facing.turn); bowl.set(0, y + 0.02, 0).applyMatrix4(g.matrixWorld); }, setEye = (e) => { y = Math.max(0.42, e - 0.6); head.position.y = y; still(); };
  function moveTo(x, z, near, up = 0, open = 1) { SPOT.x = x; SPOT.y = up; SPOT.z = z; facing.near = near; facing.arms = open; if (!facing.k) facing.turn = TURN(); sign.visible = near > 0.85 && facing.k < 0.5; still(); }
  const mine = () => own.has(pick().id), enough = () => !mine() && own.s.bank >= own.price(pick());
  const flying = () => coins.filter(o => o.fly).length, needs = () => (own.awake() ? own.price(pick()) - own.s.bank : WAKE - own.s.jobN) - flying() - due, canPay = () => !mine() && own.left() - due >= needs();
  let soon = false; // asked while it was still coming up
  function pay() { if (due || flying()) return true; if (facing.near < 0.9) return soon = canPay() || (own.awake() && enough()); if (own.awake() && mine()) return false; if (own.awake() && enough()) return make(); if (!canPay()) return false; due = needs(); dueT = 0; return true; }
  function flip(d) { if (!own.awake() || due || flying()) return; turn += d * STEP; choose(d); }
  function open(id) { if (id === shelf || due || flying() || !own.awake()) return; last[shelf] = sel; shelf = id; list = onShelf(id); sel = last[id] || 0; turn += STEP; ghost.geometry = model(pick()); flash = 1; snd.play('scan', { vol: 0.35, at: bowl }); }
  function select(it) { open(it.slot); while (list.includes(it) && pick() !== it) { sel = (sel + 1) % list.length; turn += STEP; } ghost.geometry = model(pick()); }
  function face(k, p, big = 0.5) { facing.big = k * big; const to = Math.atan2(p.x - SPOT.x, p.z - SPOT.z), base = TURN(), d = THREE.MathUtils.euclideanModulo(to - base + Math.PI, Math.PI * 2) - Math.PI, t = base + d * k; sign.visible = k < 0.5 && facing.near > 0.85; facing.k = k; if (t === facing.turn) return; facing.turn = t; still(); }
  function draw() {
    const it = pick(), p = own.price(it), up = own.awake(), n = up ? own.s.bank : own.s.jobN, tap = mode === 'screen', L1 = up ? it.name : 'The Maker Is Asleep', L2 = up ? (mine() ? (forYou(it) ? (bunk?.isIn(it.id) ? 'In Your Bunk.' : 'Touch It To Put It In Your Bunk.') : tap ? 'Yours' : own.s.worn[it.slot] !== it.id ? 'Yours! Put It On Xeno.' : it.slot === 'skin' ? 'Touch Xeno To Take It Off.' : 'Touch It To Take It Off.') : tap ? '' : !p ? 'Free! Touch It To Make It.' : canPay() ? `Touch It To Make It: ${p}` : '') : '', need = up ? p : WAKE, L3 = up ? (forYou(it) ? it.does : !p && !mine() ? FREE : line()) : tap ? 'Tap To Wake It.' : 'Drop In Crystals From The Jar.', key = [L1, L2, n, need, L3, shelf, up, tap, hov.map(h => h?.id)].join('|');
    if (key === drawn) return; drawn = key; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 768, cv.height); chips = up && !tap ? shelves() : []; cx.translate(0, OPENED); cx.fillStyle = 'rgba(14,12,44,.82)'; cx.beginPath(); cx.roundRect(6, 6, 756, 308, 48); cx.fill(); cx.textAlign = 'center'; const text = (s, py, size, color) => { do { cx.font = `${size}px "Lilita One", system-ui, sans-serif`; size -= 2; } while (cx.measureText(s).width > 700); cx.fillStyle = color; cx.fillText(s, 384, py); };
    text(L1, 88, 70, '#eafffa'); if (L2) text(L2, 170, 54, mine() ? '#7dffe0' : '#ffcf87');
    else { const w = Math.min(52, 700 / need), x0 = 384 - (need - 1) * w / 2; for (let i = 0; i < need; i++) { const x = x0 + i * w; cx.beginPath(); cx.moveTo(x, 116); cx.lineTo(x + 17, 138); cx.lineTo(x + 12, 176); cx.lineTo(x - 12, 176); cx.lineTo(x - 17, 138); cx.closePath(); cx.fillStyle = i < n ? '#7fe8ff' : 'rgba(127,232,255,.18)'; cx.fill(); cx.strokeStyle = '#7fe8ff'; cx.lineWidth = 3; cx.stroke(); } }
    if (L3) text(L3, 262, L3 === FREE ? 52 : 40, L3 === FREE ? '#ffcf87' : '#cfc8ff'); tex.needsUpdate = true;
  }
  function shelves() { // who it is for, and the shelves for that one: drawn over the words, returns the buttons
    const who = SHELVES.find(s => s.id === shelf).who, row = SHELVES.filter(s => s.who === who), wide = (768 - 12 * (row.length - 1)) / row.length, out = [];
    const put = (id, to, x, by, w, h, on, icon, name, side) => { const near = hov.some(o => o?.id === id); cx.fillStyle = near ? COLORS.gold : on ? COLORS.teal : 'rgba(14,12,44,.82)'; cx.beginPath(); cx.roundRect(x, by, w, h, 34); cx.fill(); const ink = near || on ? COLORS.ink : COLORS.lilac; cx.fillStyle = ink; cx.font = `${side ? 46 : 27}px "Lilita One", system-ui, sans-serif`; cx.textAlign = side ? 'left' : 'center';
      if (side) { const t = cx.measureText(name).width, l = x + (w - t - 66) / 2; glyph(cx, icon, l + 25, by + h / 2, 50, ink); cx.fillText(name, l + 66, by + h / 2 + 16); } else { glyph(cx, icon, x + w / 2, by + 38, 54, ink); cx.fillText(name, x + w / 2, by + h - 12); } out.push({ id, to, x, y: by, w, h }); };
    WHO.forEach((w, i) => put('who-' + w.id, w.id === who ? shelf : last['who-' + w.id] || SHELVES.find(s => s.who === w.id).id, i * 390, 4, 378, 84, w.id === who, w.icon, w.name, true)); row.forEach((s, i) => put(s.id, s.id, i * (wide + 12), 98, wide, 104, s.id === shelf, s.icon, s.name)); last['who-' + who] = shelf; return out;
  }
  function chipAt(p) { return chips.find(c => p.x > c.x - 6 && p.x < c.x + c.w + 6 && p.y > c.y - 5 && p.y < c.y + c.h + 5) || null; }
  function reachShelves(h) { // a fingertip on one, or point at it and pinch
    const i = h.i, px = (v) => ({ x: (v.x / 0.36 + 0.5) * 768, y: cv.height / 2 - v.y / 0.36 * 768 }); let c = null, touch = false;
    if (chips.length && sign.visible) { sign.updateWorldMatrix(true, false); for (const p of [h.tip, ...h.points]) { sign.worldToLocal(a.copy(p)); if (Math.abs(a.z) < 0.02 && (c = chipAt(px(a)))) { touch = true; break; } } if (!c) { sign.worldToLocal(a.copy(h.palm)); sign.worldToLocal(b.copy(h.palm).add(h.dir)).sub(a); if (a.z > 0 && b.z < 0) c = chipAt(px(a.addScaledVector(b, -a.z / b.z))); } }
    over[i] = !!c; if (c?.id !== hov[i]?.id && c) buzz(h, 0.2, 15); if (c && (touch ? !h.onChip : h.pressed)) { buzz(h, 0.6, 40); snd.play('button', { at: bowl }); open(c.to); } h.onChip = touch; hov[i] = c;
  }
  function choose(d) { if (due || flying()) return; sel = (sel + d + list.length) % list.length; ghost.geometry = model(pick()); flash = 1; snd.play('scan', { vol: 0.35, at: bowl }); }
  function make() {
    const it = pick(); if (!own.make(it)) return false; const from = V(0, y + 0.17, 0).applyMatrix4(g.matrixWorld), his = forYou(it); if (his) bunk?.deliver(it, from); else wear.add(it, from); snd.play('gift', { at: from }); motes.puff(from, { n: 50, color: 0xffd37a, speed: 0.6, size: 0.022, spread: 0.06 }); motes.puff(from, { n: 40, color: 0x7dffe0, speed: 1.1, size: 0.014, spread: 0.03, up: 0.5 }); hint.flash('You Made It!', his ? 'It Goes In Your Bunk.' : it.slot === 'skin' ? 'Touch Xeno With It.' : it.slot === 'hat' ? 'Put It On Its Head.' : 'Put It Around Its Neck.'); api.onMade?.(it); return true;
  }
  function touchGhost() { if (!own.awake()) return; if (mine() && forYou(pick())) { if (bunk && !bunk.isIn(pick().id)) bunk.put(pick().id); return; } if (mine()) { const o = wear.list.find(o => o.it === pick()); if (o.state === 'worn') wear.off(o); return; } if (!pay()) { snd.play('button', { at: bowl, vol: 0.5 }); hint.flash('It Needs More Crystals', 'Feed Xeno, Then Play Fetch.'); } }
  // ---- crystals: out of the jar, into the bowl
  function coin(h) { if (!own.take()) { snd.play('button', { at: things.jarAt(a), vol: 0.5 }); hint.flash('No Crystals Left', 'Feed Xeno, Then Play Fetch.'); return null; } const o = things.coin(h); coins.push(o); things.setCount(things.count); return o; }
  function drop(o) { // into the bowl
    things.remove(o); coins.splice(coins.indexOf(o), 1); own.pay(); things.setCount(things.count); snd.play('crystalGet', { at: bowl }); motes.puff(bowl, { n: 16, color: o.color, speed: 0.4, size: 0.018, up: 0.4 }); flash = 1;
    if (!own.awake()) { if (own.step('maker')) { hint.done('maker'); snd.play('grow', { at: bowl }); motes.puff(bowl, { n: 80, color: 0xffd37a, speed: 1, size: 0.025, up: 0.5 }); hint.flash('The Maker Is Awake!', FREE, { rank: RANK.mission }); } } else if (enough() && !due && !flying()) make();
  }
  function atJar(h) { // is he pointing at the jar from close by? It is low down, so he can pinch a crystal out of it without stooping
    b.copy(things.jarAt(a)).sub(h.palm); const l = b.length(), along = b.dot(h.dir); return l < 0.75 && along > 0.1 && Math.sqrt(Math.max(0, l * l - along * along)) < 0.12;
  }
  function update(dt, hands, m) {
    mode = m; T.value += dt; const up = own.awake(); wake.value += ((up ? 1 : own.s.jobN * 0.12 + 0.06) - wake.value) * Math.min(1, dt * 2);
    for (const h of hands) {
      if (!h.on || h.holding || m !== 'vr' || facing.near < 0.9) { hold[h.i] = hov[h.i] = null; over[h.i] = false; continue; } reachShelves(h);
      const aimed = !over[h.i] && !h.near && atJar(h); if (aimed) { over[h.i] = true; if (!h.aimed) buzz(h, 0.2, 15); } h.aimed = aimed;
      things.jarAt(a); if (h.pressed && (aimed || (Math.hypot(h.tip.x - a.x, h.tip.z - a.z) < 0.2 && Math.abs(h.tip.y - a.y) < 0.17))) /* anywhere on the glass, or from above by pointing at it */ { const o = coin(h); if (o) { h.holding = o; buzz(h, 0.6, 40); snd.play('grab', { at: a }); } continue; }
      a.copy(h.tip); g.worldToLocal(a); a.y -= y; const r = Math.hypot(a.x, a.z), q = Math.atan2(a.x, a.z); // the ring turns under his finger
      if (up && Math.abs(a.y) < 0.055 && r > 0.115 && r < 0.225) { if (hold[h.i] != null) { let d = q - hold[h.i]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 0.6) { turn += d; clicks += d; } } hold[h.i] = q; } else hold[h.i] = null;
      while (Math.abs(clicks) > STEP) { const s = Math.sign(clicks); clicks -= s * STEP; choose(s); buzz(h, 0.5, 25); }
      const inGhost = up && Math.hypot(a.x, a.y - 0.17, a.z) < 0.065; if (inGhost && !h.inGhost) { buzz(h, 0.4, 30); touchGhost(); } h.inGhost = inGhost;
    }
    if (soon && facing.near >= 0.9) { soon = false; pay(); } else if (soon && facing.near < 0.05) soon = false;
    if (due && (dueT -= dt) <= 0) { dueT = 0.14; const o = coin(null); if (o) { due--; o.fly = 1; o.from = o.pos.clone(); o.state = 'fly'; } else due = 0; }
    for (const o of [...coins]) {
      if (o.state === 'held' && o.hand?.holding !== o) { o.state = 'home'; o.t = 0; } const d = Math.hypot(o.pos.x - bowl.x, o.pos.z - bowl.z), over = o.pos.y - bowl.y;
      if (o.fly) { o.fly += dt * 1.5; const k = Math.min(1, o.fly - 1); o.pos.lerpVectors(o.from, bowl, k); { const w = Math.sin(k * Math.PI); o.pos.x += Math.sin(facing.turn) * w * 0.24; o.pos.z += Math.cos(facing.turn) * w * 0.24; o.pos.y += w * 0.12; } /* out in front of the bowl and over its edge */ if (k >= 1) drop(o); }
      else if (d < 0.12 && over > -0.08 && over < (o.state === 'held' ? 0.05 : 0.3)) { if (o.hand) { buzz(o.hand, 0.7, 60); o.hand.holding = null; o.hand = null; } drop(o); }
      else if (o.state === 'free' && o.t > 1.2) { o.state = 'home'; o.t = 0; } else if (o.state === 'back') { things.remove(o); coins.splice(coins.indexOf(o), 1); own.putBack(); things.setCount(things.count); }
    }
    ring.rotation.y += (turn - ring.rotation.y) * Math.min(1, dt * 18); flash = Math.max(0, flash - dt * 2.5); spin += dt * (0.5 + flash * 5); ghost.rotation.set(0.12, spin, 0);
    const has = mine(); ghostM.uniforms.uFull.value += ((enough() ? 1 : 0) - ghostM.uniforms.uFull.value) * Math.min(1, dt * 6); ghostM.uniforms.uShow.value = wake.value * (has ? 0.45 : 1) * (1 + facing.k * 0.9); ghost.visible = up && facing.arms > 0.5 && !wear.list.some(o => o.it === pick() && o.state !== 'worn'); const s = pick().slot; ghost.scale.setScalar((MINI[s] || 0.052) * (1 + facing.big) * (1.15 + (enough() ? 0.1 * Math.sin(T.value * 4) : 0))); ghost.position.y = 0.17 + facing.big * 0.05 - (s === 'hat' ? 0.03 : 0); draw();
  }
  // ---- on a screen
  const S = new THREE.Sphere(), spots = () => [['bowl', bowl, 0.1], ['jar', things.jarAt(V()), 0.12], ...(own.awake() ? [...(wear.list.some(o => o.it === pick() && o.state !== 'worn') ? [] : [['ghost', V(0, y + 0.17, 0).applyMatrix4(g.matrixWorld), 0.08]]), ['left', V(-0.15, y - 0.02, 0.07).applyMatrix4(g.matrixWorld), 0.07], ['right', V(0.15, y - 0.02, 0.07).applyMatrix4(g.matrixWorld), 0.07]] : []), ...wear.list.filter(o => o.state === 'worn' && o.slot === shelf).map(o => [o, pegs[o.it.id].p(), 0.06])];
  function point(ray) { let best = null, bd = 9; for (const [part, p, r] of spots()) { S.set(p, r); if (!ray.intersectSphere(S, b)) continue; const k = b.distanceTo(ray.origin); if (k < bd && k < 1.9) { bd = k; best = { kind: 'maker', part, p: p.clone(), d: k }; } } return best; }
  function tap(part) {
    if (part === 'left' || part === 'right') flip(part === 'left' ? -1 : 1); else if (part.it) wear.off(part); else pay();
  }
  const show = V(), api = { setEye, moveTo, update, point, tap, pay, flip, select, open, over, get shelf() { return shelf; }, get list() { return list; }, holds: (id) => list.some(it => it.id === id), setBunk(b) { bunk = b; }, onMade: null, face, get busy() { return soon || due > 0 || flying() > 0; }, shows: (id) => own.awake() && pick().id === id, showAt: () => show.set(0, y + (pick().slot === 'hat' ? 0.15 : 0.18) + facing.big * 0.05, 0).add(SPOT), spot: SPOT, get y() { return y; }, get bowl() { return bowl; }, get pick() { return pick(); }, choose, group: g }; return api;
}
