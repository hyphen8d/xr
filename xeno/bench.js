// Xeno: the Maker up close, for iPad, phone and desktop. The camera glides to a spot where the Maker and Xeno both fit on the screen,
// however it is shaped, and one card does the rest: flip through the things, one button to make, put on or take off.
//   const bench = createBench({ maker, own, wear, rig, mind, things, line })
//   bench.open(shelf)  bench.close(now)  bench.on        shelf: which one to open it on (SHELVES in own.js), or the last one
//   bench.view(camera, dt, fov)   after the normal camera is set: glides from there to the close-up and back
//   bench.act()                   what the big button does now;  bench.say(text)  a headline on the card for a few seconds; the line under it keeps saying what to do next
//   bench.swipe(dx)               a sideways swipe on empty space
//   bench.setBunk(b)              { isIn(id), put(id) };  bench.onSee = (slot) => {}   show him that place in his bunk
import * as THREE from 'three';
import { SPOTS } from './bunkplaces.js';
import { PLACES } from './stations.js';
import { FREE, SHELVES, WAKE, WHO, forYou } from './own.js';

// also the look of the bunk's own card (bunkview.js): any element with class 'bench'. The class is doubled to win over the start page's .card rules
const CSS = `
.bench.bench { position: fixed; z-index: 4; inset: 0; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .3s, visibility .3s; font-family: "Lilita One", system-ui, sans-serif; color: #eafffa; }
body[data-view="maker"] #hud { visibility: hidden; }
.bench.bench.on { opacity: 1; visibility: visible; } .bench.bench button { pointer-events: auto; font: inherit; border: 0; cursor: pointer; color: var(--ink, #0c0a24); background: var(--lilac, #cfc8ff); border-radius: 18px; }
.bench.bench button:focus-visible { outline: 4px solid var(--gold, #ffcf87); outline-offset: 3px; }
.bench.bench .top { position: absolute; top: max(12px, env(safe-area-inset-top)); left: max(14px, env(safe-area-inset-left)); right: max(14px, env(safe-area-inset-right)); display: flex; justify-content: space-between; align-items: center; }
.bench.bench .have { font-size: 26px; text-shadow: 0 2px 8px #0c0a24; }
.bench.bench i { display: inline-block; width: 15px; height: 21px; background: #7fe8ff; clip-path: polygon(50% 0, 100% 35%, 80% 100%, 20% 100%, 0 35%); vertical-align: -3px; } .bench.bench .have i { margin-right: 8px; }
.bench.bench .card { position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(520px, calc(100% - 24px)); max-width: none; margin: 0; padding: 14px; border-radius: 28px; background: var(--night, rgba(14,12,44,.88)); pointer-events: auto; }
.bench.bench .row { display: flex; align-items: center; gap: 10px; } .bench.bench .mid { flex: 1; min-width: 0; text-align: center; } .bench.bench .flip { width: 60px; height: 60px; font-size: 26px; padding: 0; margin: 0; flex: none; }
.bench.bench .name { font-size: 28px; line-height: 1.1; } .bench.bench .info { margin-top: 6px; min-height: 24px; font-size: 18px; line-height: 24px; color: var(--gold, #ffcf87); } .bench.bench .info i { margin: 0 3px; opacity: .25; } .bench.bench .info i.full { opacity: 1; } .bench.bench .info i.many { width: 10px; height: 14px; margin: 0 2px; vertical-align: -1px; }
.bench.bench .info.free { display: inline-block; padding: 4px 16px; border-radius: 17px; background: var(--gold, #ffcf87); color: #0c0a24; } /* stays until he has made it */
.bench.bench .acts { display: flex; gap: 16px; } .bench.bench .acts button { height: 60px; margin: 0; font-size: 25px; white-space: nowrap; } .bench.bench .done { flex: none; width: 132px; padding: 0; } /* always in the same place, whatever the big button says */
.bench.bench .dots { display: flex; justify-content: center; gap: 8px; margin: 8px 0 10px; } .bench.bench .dots b { width: 10px; height: 10px; border-radius: 5px; background: rgba(207,200,255,.3); } .bench.bench .dots b.mine { background: var(--gold, #ffcf87); } .bench.bench .dots b.now { width: 26px; }
.bench.bench .go { display: block; flex: 1; min-width: 0; width: 100%; height: 60px; margin: 0; padding: 0 8px; font-size: 26px; background: var(--teal, #4dffd2); } .bench.bench .go i { background: #0c0a24; margin: 0 2px 0 8px; } .bench.bench .go:disabled { background: #39335f; color: #a79fe0; cursor: default; } .bench.bench .go:disabled i { background: #7fe8ff; margin: 0 7px; }
.bench.bench.asleep .flip, .bench.bench.asleep .dots { visibility: hidden; } .bench.bench.asleep .sides, .bench.bench.asleep .chips { display: none; }
.bench.bench .sides, .bench.bench .chips { display: flex; gap: 8px; margin-bottom: 8px; } .bench.bench .sides button, .bench.bench .chips button { flex: 1; min-width: 0; width: auto; margin: 0; padding: 0 4px; color: var(--lilac, #cfc8ff); background: rgba(207,200,255,.14); } .bench.bench .sides button { height: 44px; font-size: 20px; }
.bench.bench .chips button { height: 54px; border-radius: 15px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 14px; line-height: 1; } .bench.bench .chips button::before { width: 26px; height: 26px; margin: 0; } .bench.bench .sides button.now, .bench.bench .chips button.now { color: var(--ink, #0c0a24); background: var(--teal, #4dffd2); }
@media (max-width: 480px) { .bench.bench .acts { gap: 12px; } .bench.bench .acts button { font-size: 20px; } .bench.bench .done { width: 104px; } .bench.bench .name { font-size: 23px; } .bench.bench .info { font-size: 17px; } }
@media (max-height: 480px) { .bench.bench .card { left: auto; right: max(12px, env(safe-area-inset-right)); bottom: 12px; transform: none; width: min(330px, 44%); padding: 10px; } .bench.bench .name { font-size: 21px; } .bench.bench .info { font-size: 14.5px; } .bench.bench .flip { width: 48px; height: 48px; } .bench.bench .go { height: 50px; font-size: 21px; } .bench.bench .acts { gap: 12px; } .bench.bench .acts button { height: 50px; font-size: 18px; } .bench.bench .done { width: 92px; } .bench.bench .dots { margin: 4px 0 6px; } .bench.bench .sides, .bench.bench .chips { gap: 5px; margin-bottom: 5px; } .bench.bench .sides button { height: 36px; font-size: 16px; } .bench.bench .chips button { height: 44px; font-size: 11px; } .bench.bench .chips button::before { width: 22px; height: 22px; } }`;

export function createBench({ maker, own, wear, rig, mind, line }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.id = el.className = 'bench'; el.innerHTML = `<div class="top"><div class="have"><i></i><span></span></div></div>
    <div class="card"><div class="sides">${WHO.map(w => `<button data-icon="${w.icon}">${w.name}</button>`).join('')}</div><div class="chips"></div><div class="row"><button class="flip" data-icon="prev" aria-label="Previous"></button><div class="mid"><div class="name"></div><div class="info" aria-live="polite"></div></div><button class="flip" data-icon="next" aria-label="Next"></button></div><div class="dots"></div><div class="acts"><button class="go"></button><button class="done" data-icon="done">Done</button></div></div>`;
  document.body.append(el); const $ = (s) => el.querySelector(s), [prev, next] = el.querySelectorAll('.flip'), go = $('.go'), box = $('.card'), sides = [...el.querySelectorAll('.sides button')], lastOf = {}, whoOf = (id) => SHELVES.find(s => s.id === id).who; let bunk = null, see = null, seeT = 0, shown = '';
  let on = false, k = 0, msg = null, msgT = 0, drawn = '', T = 0; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), head = V(0, 0.95, -0.7);

  const item = () => wear.list.find(o => o.it === maker.pick), wearing = () => own.s.worn[maker.pick.slot] === maker.pick.id, gems = (n, of) => Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'full' : ''}${of > 8 ? ' many' : ''}"></i>`).join('');
  function look() { // what the card says and what the button does
    const it = maker.pick, up = own.awake(), p = up ? own.price(it) : WAKE, bank = up ? own.s.bank : own.s.jobN, short = p - bank - own.left(), o = item();
    if (maker.busy) return { name: up ? it.name : 'Waking Up', info: gems(bank, p), go: up ? 'Making It' : 'Waking Up', off: true };
    if (!up) return { name: 'The Maker Is Asleep', info: short > 0 ? 'It Turns Crystals Into Gear For Xeno.' : gems(bank, p), go: short > 0 ? `${short}<i></i>More To Wake It` : `Wake It Up ${p - bank}<i></i>`, icon: short > 0 ? '' : 'wake', off: short > 0, act: maker.pay };
    if (o) return o.state === 'send' ? { name: it.name, info: '', go: 'Here It Comes', off: true } : wearing() ? { name: it.name, info: 'Xeno Is Wearing It.', go: 'Take It Off', icon: 'back', act: () => (it.slot === 'skin' ? wear.send(o) : wear.off(o)) } : { name: it.name, info: 'Yours! Drag It Onto Xeno.', go: 'Put It On', icon: 'wear', act: () => wear.send(o) };
    if (forYou(it) && own.has(it.id)) return bunk?.isIn(it.id) ? { name: it.name, info: 'In Your Bunk.', go: 'See It', icon: 'bunk', act: () => api.onSee?.(it.slot) } : { name: it.name, info: 'In The Drawer Under Your Bunk.', go: SPOTS[it.slot].put, icon: 'bunk', act: () => { bunk?.put(it.id); api.onSee?.(it.slot); } };
    if (forYou(it)) return { name: it.name, info: it.does, go: !p ? 'Make It For Free' : short > 0 ? `${short}<i></i>More To Make It` : `Make It ${p - bank}<i></i>`, icon: short > 0 ? '' : 'make', off: short > 0, act: maker.pay };
    if (!p) return { name: it.name, info: FREE, free: true, go: 'Make It For Free', icon: 'make', act: maker.pay };
    return { name: it.name, info: short > 0 ? 'Play, Pet And Dig For Crystals.' : gems(bank, p), go: short > 0 ? `${short}<i></i>More To Make It` : `Make It ${p - bank}<i></i>`, icon: short > 0 ? '' : 'make', off: short > 0, act: maker.pay };
  }
  function tabs() { // who it is for, and that one's shelves
    if (shown === maker.shelf) return; shown = maker.shelf; const who = whoOf(shown); lastOf[who] = shown; sides.forEach((b, i) => b.classList.toggle('now', WHO[i].id === who)); $('.chips').innerHTML = SHELVES.filter(s => s.who === who).map(s => `<button data-icon="${s.icon}" data-shelf="${s.id}" class="${s.id === shown ? 'now' : ''}">${s.name}</button>`).join('');
  }
  const open = (id) => { maker.open(id); msgT = 0; draw(); };
  function draw() {
    const s = look(), name = msgT > 0 ? msg : s.name, info = s.info, key = [name, info, s.free, s.go, s.off, own.left(), own.s.items.length, maker.pick.id, own.awake(), bunk?.isIn(maker.pick.id)].join('|'); if (key === drawn) return; drawn = key;
    $('.name').textContent = name; $('.info').innerHTML = info; $('.info').classList.toggle('free', !!s.free); go.innerHTML = s.go; go.disabled = !!s.off; if (s.icon) go.dataset.icon = s.icon; else delete go.dataset.icon; $('.have span').textContent = own.left(); el.classList.toggle('asleep', !own.awake()); tabs(); $('.dots').innerHTML = maker.list.map(it => `<b class="${own.has(it.id) ? 'mine' : ''} ${it === maker.pick ? 'now' : ''}"></b>`).join('');
  }

  // ---- the camera: as close as it can be with both of them between the top bar and the card
  const F = V(), R = V(), UP = V(), c = V(), at = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), pts = Array.from({ length: 11 }, () => V());
  function fit(camera) {
    const W = innerWidth, H = innerHeight, tall = W / H < 1, th = Math.tan(camera.fov * Math.PI / 360), tw = th * W / H, r = box.getBoundingClientRect(), beside = H <= 480; // on a phone held sideways the card is at the side
    const x0 = -0.92 * tw, x1 = (beside ? (r.left - 10) / W * 2 - 1 : 0.92) * tw, y1 = (1 - 66 / H * 2) * th, y0 = (beside ? -0.94 : 1 - (r.top - 14) / H * 2) * th;
    const big = rig.size > 0.6, yaw = tall ? (big ? 0.3 : 0) : -0.6, pitch = tall ? -0.62 : -0.2; /* so the toy stand, resting further back, is never behind the thing it is making */ F.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); R.set(Math.cos(yaw), 0, -Math.sin(yaw)); UP.crossVectors(R, F);
    const M = { x: PLACES.make.here[0], z: PLACES.make.here[1] }, s = rig.size; /* where it glides to */ pts[0].set(M.x - 0.25, maker.y + 0.4, M.z); pts[1].set(M.x + 0.25, maker.y + 0.4, M.z); pts[2].set(M.x, maker.y - 0.1, M.z + 0.17); pts[3].set(M.x, maker.y + 0.45, M.z);
    const h = big ? 0.2 + s * 0.12 : s * 0.5; pts[4].copy(head).addScaledVector(R, h); pts[5].copy(head).addScaledVector(R, -h); pts[6].copy(head).y += h * (big ? 1.7 : 1.15); pts[7].copy(head).y -= h * (big ? 1 : 1.7); pts[8].copy(head).addScaledVector(F, -h); pts[9].copy(pts[3]); pts[10].copy(pts[0]);
    const P = pts.map(p => [p.dot(R), p.dot(UP), p.dot(F)]), need = (z) => { let xl = -99, xh = 99, yl = -99, yh = 99; for (const [x, y, d] of P) { const e = d - z; xl = Math.max(xl, x - x1 * e); xh = Math.min(xh, x - x0 * e); yl = Math.max(yl, y - y1 * e); yh = Math.min(yh, y - y0 * e); } return xl <= xh && yl <= yh ? [(xl + xh) / 2, (yl + yh) / 2] : null; };
    let far = Math.min(...P.map(p => p[2])) - 6, near = Math.min(...P.map(p => p[2])) - 0.35; if (!need(far)) far -= 6; if (need(near)) far = near; else for (let i = 0; i < 18; i++) { const z = (far + near) / 2; if (need(z)) far = z; else near = z; }
    const o = need(far) || [0, 0]; at.set(0, 0, 0).addScaledVector(R, o[0]).addScaledVector(UP, o[1]).addScaledVector(F, far); q.setFromRotationMatrix(m4.makeBasis(R, UP, c.copy(F).negate()));
  }
  const api = {
    get on() { return on; }, get k() { return k; }, look,
    onSee: null, setBunk(b) { bunk = b; },
    open(shelf) { if (shelf) maker.open(shelf); if (on) return; on = true; see = null; head.copy(rig.head); drawn = ''; msgT = 0; el.classList.add('on'); document.body.dataset.view = 'maker'; mind.stay(true); draw(); },
    close(now) { if (now) k = 0; if (!on) return; on = false; el.classList.remove('on'); if (document.body.dataset.view === 'maker') delete document.body.dataset.view; mind.stay(false); },
    say(a) { msg = a; msgT = 3.5; }, act() { const s = look(); msgT = 0; if (!s.off) s.act?.(); draw(); }, swipe(dx) { if (Math.abs(dx) > 40) maker.flip(dx < 0 ? 1 : -1); },
    view(camera, dt, fov) {
      k = THREE.MathUtils.clamp(k + (on ? dt : -dt) / 0.7, 0, 1); const e = k * k * (3 - 2 * k), f = THREE.MathUtils.lerp(fov, 46, e); if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } maker.face(e, at, rig.size > 0.6 ? 1.1 : 0.5); if (!k) return;
      c.copy(rig.head); c.set(THREE.MathUtils.clamp(c.x, -0.3, 0.3), THREE.MathUtils.clamp(c.y, 0.6, 1.9), THREE.MathUtils.clamp(c.z, -1.3, -0.4)); head.lerp(c, Math.min(1, dt * 1.5));
      if (on) { const was = camera.fov; camera.fov = 46; fit(camera); camera.fov = was; } camera.position.lerp(at, e); camera.quaternion.slerp(q, e); camera.updateMatrixWorld();
      if (see && (seeT -= dt) <= 0) { const s = see; see = null; if (on) api.onSee?.(s); } if (on && ((msgT -= dt), (T -= dt) < 0)) { T = 0.1; draw(); }
    },
  };
  maker.onMade = (it) => { if (on && forYou(it)) { see = it.slot; seeT = 0.9; } }; // time to see it pop out, then the view follows it to the bunk
  sides.forEach((b, i) => { b.onclick = () => { const w = WHO[i].id; if (w !== whoOf(maker.shelf)) open(lastOf[w] || SHELVES.find(s => s.who === w).id); }; }); $('.chips').onclick = (e) => { const id = e.target.closest('button')?.dataset.shelf; if (id) open(id); };
  prev.onclick = () => { maker.flip(-1); draw(); }; next.onclick = () => { maker.flip(1); draw(); }; go.onclick = () => api.act(); $('.done').onclick = () => api.close();
  addEventListener('keydown', (e) => { if (!on) return; if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); api.close(); } else if (e.code === 'ArrowLeft') prev.click(); else if (e.code === 'ArrowRight') next.click(); else if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') api.act(); }, true);
  return api;
}
