// Xeno: close to the bunk. On a screen the view glides in and one card does the rest, the same card the Maker has. In the headset he points at the
// bunk and pinches: a quick fade, and he is there, with a small panel to change things. On his feet he stands in front of it, at his own height; in a chair he sits on it, looking into the room.
//   const view = createBunkView({ scene, camera, dolly, bunk, own, snd, buzz, motes, rig })
//   view.open(slot | null)  view.close(now)  view.on      on a screen; slot: the place to start with
//   view.view(camera, dt)                       after bench.view: glides from there to the bunk and back;  view.k  how far
//   view.point(ray)  view.tap(slot)             the places under the pointer while it is open: the first tap picks one, the next one uses it
//   view.sit()  view.rise()  view.sat           in the headset;  view.tall  he is there on his feet;  view.over[i]  hand i points at the bunk
//   view.reach(dt, hands)                       in the headset, every frame
//   view.onMore = (slot) => {}                  See More: the Maker, open at that shelf;  view.onSit = () => {}
import * as THREE from 'three';
import { SHELVES } from './own.js';
import { BUNK, SPOTS, spotAt, toRoom } from './bunkplaces.js';
import { STANDING } from './stature.js';
import { COLORS, button, createBoard, text } from './ui.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ICON = Object.fromEntries(SHELVES.map(s => [s.id, s.icon])), SLOTS = Object.keys(SPOTS);
const SEAT = V(0.62, 0, 0.02), AHEAD = V(-0.9, 0, 0.44), EYE = 1.24; // where he sits: at the lamp's end, looking along the bunk and out into the room, so that everything is in front of him; and how high his eyes are there if he was standing
const FEET = V(0.36, 0, 1.05), TO = V(0.12, 0, -0.39), BOARD = { sit: V(0.4, 0, 0.62), stand: V(0.76, 0, 0.62) }; // on his feet: in front of it, a little to the lamp's side, so there is room for Xeno beside him; and the panel, by his left hand in the chair, by his right one on his feet
const CSS = `body[data-view="bunk"] #hud { visibility: hidden; } #bunkcard .acts { display: flex; gap: 16px; } #bunkcard .acts button { height: 60px; margin: 0; font-size: 25px; white-space: nowrap; } #bunkcard .go { flex: 1; min-width: 0; width: auto; padding: 0 8px; } #bunkcard .done { flex: none; width: 132px; padding: 0; } /* Done stays in the same place, as on the Maker's card */ #bunkcard .pair { display: flex; gap: 8px; margin-top: 8px; } #bunkcard .pair button { flex: 1; min-width: 0; height: 46px; padding: 0 8px; font-size: 19px; } #bunkcard .flip.off { visibility: hidden; }
@media (max-width: 480px) { #bunkcard .acts { gap: 12px; } #bunkcard .acts button { font-size: 19px; } #bunkcard .done { width: 104px; } }
@media (max-height: 480px) { #bunkcard .acts { gap: 12px; } #bunkcard .acts button { height: 50px; font-size: 18px; } #bunkcard .done { width: 92px; } #bunkcard .pair button { height: 40px; font-size: 16px; } }`;

export function createBunkView({ scene, camera, dolly, bunk, own, snd, buzz }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.id = 'bunkcard'; el.className = 'bench'; el.innerHTML = `<div class="card"><div class="chips">${SLOTS.map(s => `<button data-icon="${ICON[s]}" data-slot="${s}">${SPOTS[s].name}</button>`).join('')}</div><div class="row"><button class="flip" data-icon="prev" aria-label="Previous"></button><div class="mid"><div class="name"></div><div class="info" aria-live="polite"></div></div><button class="flip" data-icon="next" aria-label="Next"></button></div><div class="dots"></div><div class="acts"><button class="go"></button><button class="done" data-icon="done">Done</button></div><div class="pair"><button class="away" data-icon="away">Put Away</button><button class="more" data-icon="more">See More</button></div></div>`;
  document.body.append(el); const $ = (q) => el.querySelector(q), [prev, next] = el.querySelectorAll('.flip'), go = $('.go'), box = $('.card'), chips = [...el.querySelectorAll('.chips button')];
  let on = false, k = 0, slot = null, sel = null, drawn = '', T = 0, api = null;

  // ---- what the card, or the panel in the headset, says: the chosen place, and what he owns for it
  const things = () => (slot ? bunk.owned(slot) : []), pick = () => things().find(g => g.id === sel) || bunk.at(slot) || things()[0] || null;
  const choose = (s) => { slot = s; sel = bunk.at(s)?.id || null; };
  function flip(d) { const l = things(); if (l.length < 2) return; sel = l[(l.indexOf(pick()) + d + l.length) % l.length].id; snd.play('scan', { vol: 0.35 }); }
  function look() {
    if (!slot) return { name: 'Your Bunk', info: 'Five Places, And They Are All Yours.', go: 'See The Maker', icon: 'make', act: () => api.onMore?.('bed'), n: 0 };
    const g = pick(), l = things(); if (!g) return { name: SPOTS[slot].name, info: SPOTS[slot].empty, go: 'See What Fits Here', icon: 'make', act: () => api.onMore?.(slot), n: 0 };
    if (!bunk.isIn(g.id)) return { name: g.name, info: 'In The Drawer.', go: SPOTS[slot].put, icon: 'bunk', act: () => bunk.put(g.id), n: l.length, more: true }; const b = bunk.label(slot); return { name: g.name, info: g.does, go: b.text, icon: b.icon, act: () => bunk.use(slot), n: l.length, more: true, away: true };
  }
  function draw() {
    const s = look(), key = [slot, s.name, s.info, s.go, s.n, s.away, s.more].join('|'); if (key === drawn) return; drawn = key; $('.name').textContent = s.name; $('.info').textContent = s.info; go.textContent = s.go; go.dataset.icon = s.icon; $('.pair').hidden = !s.more; $('.away').hidden = !s.away; for (const f of [prev, next]) f.classList.toggle('off', s.n < 2);
    chips.forEach(c => c.classList.toggle('now', c.dataset.slot === slot)); $('.dots').innerHTML = s.n > 1 ? things().map(g => `<b class="mine ${g === pick() ? 'now' : ''}"></b>`).join('') : '';
  }

  // ---- the camera on a screen: the whole bunk, or a step closer to the place he picked, between the top bar and the card
  const at = V(), q = new THREE.Quaternion(), F = V(), R = V(), UP = V(), c = V(), m4 = new THREE.Matrix4(), goal = V(), goalQ = new THREE.Quaternion(), fovOf = () => (innerWidth < innerHeight ? 62 : 46) + (slot ? 0 : 17); let fv = 60; // wider for the whole bunk, so the view fits in front of the toy stand
  function fit() {
    const W = innerWidth, H = innerHeight, tall = W < H, th = Math.tan(fovOf() * Math.PI / 360), tw = th * W / H, r = box.getBoundingClientRect(), beside = H <= 480, yaw = BUNK.turn + (tall ? 0.1 : 0.16), pitch = slot === 'bed' ? -0.42 : -0.16;
    F.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); R.set(Math.cos(yaw), 0, -Math.sin(yaw)); UP.crossVectors(R, F);
    const x0 = -0.94 * tw, x1 = (beside ? (r.left - 10) / W * 2 - 1 : 0.94) * tw, y1 = (1 - 24 / H * 2) * th, y0 = (beside ? -0.94 : 1 - (r.top - 14) / H * 2) * th, S = slot && slot !== 'bed' ? SPOTS[slot].p : null, d = slot === 'frame' ? 0.46 : 0.36, y = slot === 'hook' ? -0.16 : slot === 'lamp' || slot === 'shelf' ? 0.08 : 0;
    const P = (S ? [[S[0] - d, S[1] + y, S[2]], [S[0] + d, S[1] + y, S[2]], [S[0], S[1] + y - d, S[2]], [S[0], S[1] + y + d, S[2]]] : slot === 'bed' ? [[-1, 0.5, 0.5], [1, 0.5, 0.5], [0, 1.0, -0.45], [0, 0.2, 0.55]] : [[-1.06, 0.3, 0.5], [1.06, 0.3, 0.5], [-1.06, 1.8, -0.4], [1.06, 1.8, -0.4], [0, 0.1, 0.5]]).map(p => { c.fromArray(p); toRoom(c); return [c.dot(R), c.dot(UP), c.dot(F)]; });
    const need = (z) => { let xl = -99, xh = 99, yl = -99, yh = 99; for (const [x, y, dd] of P) { const e = dd - z; xl = Math.max(xl, x - x1 * e); xh = Math.min(xh, x - x0 * e); yl = Math.max(yl, y - y1 * e); yh = Math.min(yh, y - y0 * e); } return xl <= xh && yl <= yh ? [(xl + xh) / 2, (yl + yh) / 2] : null; }, front = Math.min(...P.map(p => p[2]));
    let far = front - 7, near = front - 0.3; for (let i = 0; i < 20; i++) { const z = (far + near) / 2; if (need(z)) far = z; else near = z; } const o = need(far) || [0, 0]; goal.set(0, 0, 0).addScaledVector(R, o[0]).addScaledVector(UP, o[1]).addScaledVector(F, far); goalQ.setFromRotationMatrix(m4.makeBasis(R, UP, c.copy(F).negate()));
  }

  // ---- in the headset: a fade, and he is there. The world moves, he doesn't
  const veil = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), new THREE.MeshBasicMaterial({ color: 0x05031a, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); veil.renderOrder = 99; veil.frustumCulled = false; veil.visible = false; scene.add(veil);
  let dark = 0, swap = null, sat = false, tall = false; const back = { p: V(), r: 0 }, head = V(), dir = V(), over = [false, false], hov = [null, null], ray = new THREE.Ray();
  const quick = (s) => s === 'lamp' && !!bunk.at(s); // a lamp is a switch: one tap or pinch, also from across the room
  const fade = (f) => { if (!swap) swap = f; };
  function stand(x, z, yaw, y) { // his head comes to x, z, looking along yaw
    camera.getWorldDirection(dir); dolly.rotation.y += yaw - Math.atan2(-dir.x, -dir.z); dolly.updateMatrixWorld(true); camera.getWorldPosition(head); dolly.position.x += x - head.x; dolly.position.z += z - head.z; dolly.position.y = y; dolly.updateMatrixWorld(true);
  }
  function sit() { if (sat || swap) return; fade(() => { back.p.copy(dolly.position); back.r = dolly.rotation.y; camera.getWorldPosition(head); tall = head.y > STANDING; const lower = tall ? 0 : Math.min(0, EYE - head.y), at = tall ? FEET : SEAT, s = toRoom(c.copy(at)); toRoom(tall ? dir.copy(TO) : dir.copy(SEAT).add(AHEAD)).sub(s); stand(s.x, s.z, Math.atan2(-dir.x, -dir.z), lower); sat = true; choose(slot || 'bed'); camera.getWorldPosition(head); toRoom(board.group.position.copy(tall ? BOARD.stand : BOARD.sit)); board.setEye(head.y, head); board.show(true); drawn = ''; api.onSit?.(); }); }
  function rise() { if (!sat || swap) return; fade(() => { dolly.position.copy(back.p); dolly.rotation.y = back.r; dolly.updateMatrixWorld(true); sat = false; board.show(false); }); }
  // the panel stands beside the bunk, turned to him
  const board = createBoard({ scene, snd, buzz, spot: toRoom(BOARD.sit.clone()), w: 0.34, h: 0.34, drop: 0.5 });
  function paint(g, W, H) {
    const s = look(), p = 24, w = W - 2 * p; g.fillStyle = 'rgba(14,12,44,.92)'; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 60); g.fill(); text(g, s.name, W / 2, 252, 80, COLORS.teal, 'center', w - 40); text(g, s.info, W / 2, 318, 46, COLORS.gold, 'center', w - 40);
    const cw = (w + 12) / SLOTS.length - 12, B = SLOTS.map((id, i) => ({ id, x: p + i * (cw + 12), y: p, w: cw, h: 140, label: '', icon: ICON[id], look: id === slot ? 'teal' : 'off', press() { choose(id); } }));
    const y = 352, h = 196, m = s.n > 1 ? 118 : 0; if (m) B.push({ id: 'prev', x: p, y, w: m - 12, h, label: '', icon: 'prev', look: 'lilac', press: () => flip(-1) }, { id: 'next', x: W - p - m + 12, y, w: m - 12, h, label: '', icon: 'next', look: 'lilac', press: () => flip(1) });
    const make = s.icon === 'make'; B.push({ id: 'go', x: p + m, y, w: w - 2 * m, h, label: make ? 'Ask The Maker' : s.go, icon: s.icon, look: 'teal', press: s.act }); const y2 = y + h + 18; if (s.away) B.push({ id: 'away', x: p, y: y2, w: w / 2 - 9, h, label: 'Put Away', icon: 'away', look: 'lilac', press: () => bunk.away(slot) }); if (s.more) B.push({ id: 'more', x: s.away ? p + w / 2 + 9 : p, y: y2, w: s.away ? w / 2 - 9 : w, h, label: 'See More', icon: 'more', look: 'lilac', press: () => api.onMore?.(slot) });
    B.push({ id: 'up', x: p, y: y2 + (s.more ? h + 18 : 0), w, h, label: tall ? 'Go Back' : 'Get Up', icon: 'back', look: 'lilac', press: rise });
    return B;
  }
  function reach(dt, hands) {
    camera.getWorldPosition(head); veil.position.copy(head); if (swap && (dark = Math.min(1, dark + dt / 0.16)) >= 1) { swap(); swap = null; camera.getWorldPosition(veil.position); } else if (!swap) dark = Math.max(0, dark - dt / 0.28); veil.visible = dark > 0; veil.material.opacity = dark;
    if (sat) { const s = look(), key = ['vr', slot, s.name, s.info, s.go, s.n, s.away].join('|'); board.update(dt, hands); if (key !== drawn) { drawn = key; board.draw((g, W, H, near) => { const B = paint(g, W, H); for (const b of B) button(g, b, near === b.id); return B; }); } }
    for (const h of hands) { // point and pinch: from his place by the pad to come over, and from the bunk to use what is out of reach
      let hit = null; if (!swap && h.on && !h.holding && !h.near && !(sat && board.group.position.distanceTo(c.copy(h.palm).setY(board.group.position.y)) < 0.3)) { ray.origin.copy(h.palm); ray.direction.copy(h.dir).normalize(); hit = bunk.point(ray); if (sat && (!hit?.slot || hit.slot === 'bed')) hit = null; } over[h.i] = !!hit; if (hit && !hov[h.i]) buzz(h, 0.2, 15); hov[h.i] = hit; if (hit && h.pressed) { buzz(h, 0.6, 40); snd.play('button', { at: hit.p }); if (hit.slot) choose(hit.slot); if (sat || quick(hit.slot)) bunk.use(hit.slot); else { hov[h.i] = null; sit(); } }
    }
  }
  api = {
    get on() { return on; }, get k() { return k; }, get slot() { return slot; }, get sat() { return sat; }, get tall() { return sat && tall; }, get moving() { return !!swap || dark > 0; }, over, board, onMore: null, onSit: null, sit, rise, reach, look,
    open(s = null) { choose(s); drawn = ''; if (on) { draw(); return; } on = true; el.classList.add('on'); document.body.dataset.view = 'bunk'; draw(); fit(); at.copy(goal); q.copy(goalQ); fv = fovOf(); },
    close(now) { if (now) { k = 0; if (sat) { sat = false; board.show(false); } swap = null; dark = 0; veil.visible = false; over.fill(false); } if (!on) return; on = false; el.classList.remove('on'); if (document.body.dataset.view === 'bunk') delete document.body.dataset.view; },
    point: (r) => bunk.point(r), quick, tap(s) { if (s && (s === slot || quick(s)) && bunk.at(s)) { if (s !== slot) choose(s); bunk.use(s); } else { choose(s); snd.play('scan', { vol: 0.35 }); } draw(); },
    view(camera, dt) {
      k = clamp(k + (on ? dt : -dt) / 0.9, 0, 1); if (!k) return; const e = k * k * (3 - 2 * k), f = THREE.MathUtils.lerp(camera.fov, fv, e); if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); }
      if (on) { fit(); const g = 1 - Math.exp(-dt * 5); at.lerp(goal, g); q.slerp(goalQ, g); fv += (fovOf() - fv) * g; if ((T -= dt) < 0) { T = 0.1; draw(); } } camera.position.lerp(at, e); camera.quaternion.slerp(q, e); camera.updateMatrixWorld();
    },
  };
  chips.forEach(c => { c.onclick = () => { choose(c.dataset.slot); draw(); }; }); prev.onclick = () => { flip(-1); draw(); }; next.onclick = () => { flip(1); draw(); }; go.onclick = () => { look().act?.(); draw(); }; $('.away').onclick = () => { bunk.away(slot); draw(); }; $('.more').onclick = () => api.onMore?.(slot); $('.done').onclick = () => api.close();
  addEventListener('keydown', (e) => { if (!on) return; if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); api.close(); } else if (e.code === 'ArrowLeft') prev.click(); else if (e.code === 'ArrowRight') next.click(); }, true);
  return api;
}
