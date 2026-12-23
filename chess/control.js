// Chess Quest: picking pieces up and putting them down, the same way everywhere.
// VR: reach out and pinch a piece with bare hands (hands.js), or squeeze the grip or trigger on it, carry it, let go over a square.
//     From further away, point: trigger on a piece, then trigger on a square. Point at the card to press its buttons,
//     or push them with a finger. The chess clock's buttons work the same way (api.panels: the card and the clock).
// Screen: drag a piece, or tap it and then tap a square.
// The game being played (set with use()) decides what is allowed:
//   { canPick(sq), targets(sq) -> [squares], drop(from, to) -> true if it moved, hideTargets?, wrong?(from, to) }
// A game with tap(sq) only wants to know which square you point at, and turn(dx, dy) when you drag (closer.js).
import * as THREE from 'three';
import { SQ, Y0, sqX, sqZ } from './board.js';
import { createFingers } from './hands.js';
import { matte, group, limb, ball, ring, bake, V } from './kit.js';

function makeGlove(side) { // the pinch point is the origin; -z is where the hand points
  const g = group(), m = matte(0x46598c), c = matte(0xf2b84b), q = (a, b, r, r2) => limb(V(a[0] * side, a[1], a[2]), V(b[0] * side, b[1], b[2]), r, m, g, r2, 8);
  const p = ball(0.042, m, 0.034 * side, 0.032, 0.082, g, 14); p.scale.set(0.95, 0.62, 1.15); p.rotation.set(0.35, -0.2 * side, 0.3 * side);
  q([0, 0.05, 0.055], [-0.014, 0.042, 0.022], 0.0115, 0.0105); q([-0.014, 0.042, 0.022], [-0.007, 0.012, -0.003], 0.0105, 0.009); q([0.02, 0.055, 0.045], [0.01, 0.05, 0.006], 0.012, 0.011); q([0.01, 0.05, 0.006], [0.009, 0.016, -0.009], 0.011, 0.009);
  q([0.043, 0.05, 0.045], [0.04, 0.04, 0.005], 0.0115, 0.0105); q([0.04, 0.04, 0.005], [0.03, 0.012, 0.008], 0.0105, 0.009); q([0.062, 0.04, 0.055], [0.062, 0.026, 0.022], 0.0105, 0.0095); q([0.062, 0.026, 0.022], [0.05, 0.006, 0.026], 0.0095, 0.0085);
  q([0.005, 0.018, 0.075], [-0.018, 0.01, 0.04], 0.014, 0.012); q([-0.018, 0.01, 0.04], [-0.006, 0.008, 0.012], 0.012, 0.0095);
  limb(V(0.046 * side, 0.026, 0.12), V(0.06 * side, 0.016, 0.17), 0.03, m, g, 0.034, 12); const cu = ring(0.036, 0.009, c, 0.06 * side, 0.016, 0.172, g, Math.PI * 2, 18); cu.rotation.y = 0.27 * side;
  const o = bake(g); o.scale.setScalar(0.85); return o;
}

export function createControl({ renderer, scene, camera, dolly, board, ui, sfx }) {
  const panels = [ui]; let game = null, mode = 'off', sel = null, held = null; // sel = square picked by tap or point; held = { from, o, hand, lift }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y0), hit = new THREE.Vector3(), tmp = new THREE.Vector3();

  function showTargets(s) { board.unmark(); if (!s) return; board.mark(s, 'from'); if (!game.hideTargets) for (const t of game.targets(s)) board.mark(t, board.things[t] || board.coins[t] ? 'ring' : 'dot'); }
  function choose(s) { sel = s; showTargets(s); if (s) sfx.pick(); }
  function lift(s, hand = null) { const o = board.things[s]; if (!o) return; board.hold(o); held = { from: s, o, hand }; sel = null; showTargets(s); sfx.pick(); api.onLift?.(s); }
  function putDown(to) { // drop what is held (or chosen) on a square
    const from = held ? held.from : sel, wasHeld = !!held; held = null; sel = null; board.hover(null); board.unmark(); if (!from) return false;
    if (to && to !== from && game.targets(from).includes(to)) { if (!wasHeld) game.fast = false; else game.fast = true; if (game.drop(from, to)) return true; }
    else if (to && to !== from) { sfx.no(); game.wrong?.(from, to); }
    board.home(from); return false;
  }
  function tapSquare(s) { // point and click, on a screen or with a controller ray
    if (!game) return; if (game.tap) { if (s) game.tap(s); return; } if (s && s !== sel && game.canPick(s)) return choose(s);
    if (sel) { if (s === sel || !s) { choose(null); return; } putDown(s); }
  }
  // the piece or square a ray points at: tall pieces first, then the board itself
  function aim(r) { let best = null, bd = 1e9; for (const s in board.things) { const h = board.height(s), x = sqX(s), z = sqZ(s); for (let k = 0.15; k <= 0.95; k += 0.2) { tmp.set(x, Y0 + h * k, z); const d = r.distanceToPoint(tmp), a = tmp.distanceTo(r.origin); if (d < SQ * (k > 0.4 ? 0.22 : 0.32) && a < bd) { bd = a; best = s; } } } if (best && (game?.canPick(best) || sel || game?.tap)) return best; return r.intersectPlane(plane, hit) ? board.at(hit) : best; }

  // ---- screen: mouse and touch
  const el = renderer.domElement; let down = null;
  const toRay = (e) => { const r = el.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, camera); return ray.ray; };
  el.addEventListener('pointerdown', (e) => { if (mode !== 'screen' || down) return; const r = toRay(e); for (const p of panels) { const c = p.ray(r); if (c?.i >= 0) { p.press(c.i); return; } } if (!game) return; const s = aim(toRay(e)); down = { id: e.pointerId, x: e.clientX, y: e.clientY, s, pick: s && game.canPick(s), was: sel }; el.setPointerCapture?.(e.pointerId); if (down.pick && s !== sel) choose(s); });
  el.addEventListener('pointermove', (e) => {
    if (mode !== 'screen' || !game) return; const r = toRay(e);
    if (!down) { const s = e.pointerType === 'mouse' ? aim(r) : null; el.style.cursor = s && (game.canPick(s) || (sel && game.targets(sel).includes(s))) ? 'pointer' : ''; return; }
    if (e.pointerId !== down.id) return;
    if (game.turn) { if (down.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { game.turn(e.clientX - down.x, e.clientY - down.y); down.moved = true; down.x = e.clientX; down.y = e.clientY; } return; }
    if (!held && down.pick && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) lift(down.s);
    if (held) { plane.constant = -(Y0 + 0.02); if (r.intersectPlane(plane, hit)) { held.o.position.set(hit.x, Y0 + 0.02, hit.z); const s = board.at(hit); board.hover(s && s !== held.from && (game.hideTargets || game.targets(held.from).includes(s)) ? s : null); } plane.constant = -Y0; }
  });
  const up = (e) => { if (!down || e.pointerId !== down.id) return; const d = down; down = null; if (!game) return; if (held) { putDown(e.type === 'pointercancel' ? null : board.at(held.o.position)); return; } if (e.type === 'pointercancel' || d.moved) return; if (d.pick) { if (d.was === d.s) choose(null); } else tapSquare(d.s); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  // ---- VR: two hands
  const beamMat = new THREE.LineBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.7 });
  const fingers = createFingers({ renderer, dolly, scene });
  const hands = [0, 1].map(i => {
    const h = { i, fingers: fingers[i], src: null, aimAt: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i), glove: group(), tip: new THREE.Vector3(), q: new THREE.Quaternion(), near: null, over: null };
    dolly.add(h.aimAt, h.grip); scene.add(h.glove); h.glove.visible = false; h.models = [makeGlove(-1), makeGlove(1)]; h.glove.add(...h.models);
    h.beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, -1)]), beamMat); h.beam.visible = false; h.beam.frustumCulled = false; scene.add(h.beam);
    h.aimAt.addEventListener('connected', (e) => { h.src = e.data; h.models[0].visible = e.data.handedness === 'left'; h.models[1].visible = !h.models[0].visible; }); h.aimAt.addEventListener('disconnected', () => { h.src = null; if (held?.hand === h) putDown(null); });
    const press = (trigger) => { if (mode !== 'vr') return; if (h.touching) return; if (trigger && h.over?.i >= 0) { h.over.on.press(h.over.i); return; } if (!game || held) return; if (h.near) { lift(h.near, h); buzz(h, 0.5, 30); return; } if (trigger && h.sq !== undefined) tapSquare(h.sq); };
    const let_go = () => { if (held?.hand === h) { const p = held.o.position, s = p.y < Y0 + 0.16 ? board.at(p) : null; buzz(h, 0.7, 35); putDown(s); } };
    h.aimAt.addEventListener('selectstart', () => { h.by ||= 'select'; press(true); }); h.aimAt.addEventListener('squeezestart', () => { h.by ||= 'squeeze'; press(false); });
    h.aimAt.addEventListener('selectend', () => { if (h.by === 'select') { h.by = null; let_go(); } }); h.aimAt.addEventListener('squeezeend', () => { if (h.by === 'squeeze') { h.by = null; let_go(); } });
    return h;
  });
  function buzz(h, s, ms) { try { h.src?.gamepad?.hapticActuators?.[0]?.pulse(s, ms); } catch (e) {} }
  function updateVR() {
    const heat = new Map(); let spot = null;
    for (const h of hands) {
      const bare = !!h.src?.hand, seen = bare ? h.fingers.update() : (h.fingers.hide(), false), on = !!h.src && (seen || h.aimAt.visible); h.glove.visible = on && !bare; h.beam.visible = false; h.near = null; h.over = null; h.sq = undefined; if (!on) { h.touching = null; continue; }
      h.aimAt.getWorldQuaternion(h.q); (h.grip.visible ? h.grip : h.aimAt).getWorldPosition(h.tip); const f = tmp.set(0, 0, -1).applyQuaternion(h.q).clone(); seen ? h.tip.copy(h.fingers.pinch) : h.tip.addScaledVector(f, 0.075 * dolly.scale.x);
      h.glove.position.copy(h.tip); h.glove.quaternion.copy(h.q); h.glove.scale.copy(dolly.scale);
      if (held?.hand === h) { // the piece hangs from your fingers, always upright
        const o = held.o; o.position.set(h.tip.x, Math.max(Y0, h.tip.y - board.height(held.from) * 0.8), h.tip.z); const s = board.at(o.position); if (s && o.position.y < Y0 + 0.16 && s !== held.from && (game.hideTargets || game.targets(held.from).includes(s))) spot = s; if (s !== h.last) { h.last = s; if (spot) buzz(h, 0.15, 12); } continue;
      }
      if (game && !held) { let bd = 0.05; for (const s in board.things) { if (!game.canPick(s)) continue; const y = h.tip.y - Y0, d = Math.hypot(h.tip.x - sqX(s), h.tip.z - sqZ(s)); if (y > -0.04 && y < board.height(s) + 0.05 && d < bd) { bd = d; h.near = s; } } if (h.near) spot = h.near; }
      if (!h.near && !held && poke(h, bare ? h.fingers.point : h.tip, heat)) continue; // a finger on a button beats pointing
      if (h.near || !h.aimAt.visible) continue; // no pointing while the headset has lost the direction
      ray.ray.origin.copy(h.tip); ray.ray.direction.copy(f); let c = null, len = 0; for (const p of panels) { const x = p.ray(ray.ray); if (x && (!c || x.d < c.d)) c = { ...x, on: p }; }
      if (c) { h.over = c; len = c.d; if (c.i >= 0) { heat.set(c.on, c.i); if (h.lastI !== c.i) buzz(h, 0.15, 12); } h.lastI = c.i; } else { h.lastI = -1; const overBoard = Math.abs(h.tip.x) < SQ * 4.6 && Math.abs(h.tip.z) < SQ * 4.6 && h.tip.y < Y0 + 0.18; if (game && (!overBoard || game.tap)) { const s = aim(ray.ray); if (s) { h.sq = s; tmp.set(sqX(s), Y0, sqZ(s)); len = tmp.distanceTo(h.tip); if (game.canPick(s) || game.tap || (sel && game.targets(sel).includes(s))) spot = s; } } }
      if (len) { h.beam.visible = true; h.beam.position.copy(h.tip); h.beam.quaternion.copy(h.q); h.beam.scale.set(1, 1, len); }
    }
    for (const p of panels) p.heat(heat.get(p) ?? -1); board.hover(spot);
  }
  // push a button with a fingertip: it has to come from in front, and pull back before it can push again
  function poke(h, tip, heat) {
    for (const p of panels) {
      const c = p.near(tip); if (!c || c.i < 0) continue; const t = h.touching; heat.set(p, c.i);
      if (!t || t.on !== p) h.touching = { on: p, ready: c.d > 0.006 }; else if (c.d > 0.02) t.ready = true; else if (t.ready && c.d < 0.002) { t.ready = false; buzz(h, 0.6, 30); p.press(c.i); }
      return true;
    }
    h.touching = null; return false;
  }
  const api = {
    use(g) { if (held) board.home(held.from); game = g; sel = held = null; board.unmark(); board.hover(null); },
    setMode(m) { mode = m; down = null; if (held) board.home(held.from); sel = held = null; board.unmark(); board.hover(null); for (const h of hands) { h.by = null; if (m !== 'vr') { h.glove.visible = h.beam.visible = false; h.fingers.hide(); } } },
    update() { if (mode === 'vr') updateVR(); },
    buzz(s, ms) { for (const h of hands) buzz(h, s, ms); }, // both controllers, for celebrate.js. Bare hands have nothing to shake
    knuckles(h, out) { if (mode !== 'vr' || !h.src) return []; const J = h.src.hand && h.fingers.hand.joints; if (!J) return h.glove.visible ? [out.copy(h.tip)] : []; return ['index', 'middle', 'ring'].flatMap(f => ['phalanx-proximal', 'phalanx-intermediate'].map(k => J[`${f}-finger-${k}`])).filter(Boolean).map(j => new THREE.Vector3().setFromMatrixPosition(j.matrixWorld)); }, // where a hand would bump a fist
    tap: tapSquare, hands, panels, get held() { return held; }, get selected() { return sel; }, get game() { return game; }, onLift: null,
  };
  return api;
}
