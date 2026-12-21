// KAIJU STOMP: what happens after you crush a city.
// The city doesn't end on its own any more. You keep smashing, and when you're ready you pick:
//   Next City    on to the next city (or the mech fight, every third city)
//   Victory Lap  stay and smash all you like, no clock. A small Next City button stays close by.
//   Trophy Room  (headset only) opens the trophy board (trophyvr.js), then comes back to these buttons.
// In VR the buttons float in front of you at arm's length: push a claw through one to press it.
// They drift after you if you walk off or turn away. On a screen they are HTML buttons (keys N and V on a keyboard).
//
//   const aw = createAfterWin({ scene, camera, font, onNext, onLap, nextLabel })
//   aw.win(s)        a city just fell: party for a few seconds, then offer the choice
//   aw.offer(s)      offer the choice right away (after a mech fight)
//   aw.reset()       a new city or a boss fight started
//   aw.key(code)     desktop keys: 'KeyN' Next City, 'KeyV' Victory Lap. Returns true if it used the key
//   aw.update(dt, { on, xr, s, hands, paused, keyHints, busy })   busy: hide the headset buttons for now
//   aw.won / aw.lap / aw.celebrating
import * as THREE from 'three';

const PARTY = 8.5;      // seconds of victory music and pose after the city falls
const OFFER_AT = 5.5;   // seconds after the win when the buttons appear (the goals panel has had its moment)
const DIST = 0.45, DROP = 0.24, GAP = 0.19;   // big pair: metres in front of the eyes, below them, apart (times monster scale)
const LAP_YAW = 0.5, LAP_DIST = 0.42, LAP_DROP = 0.36; // small Next City during a Victory Lap: low and to the left

const CSS = `
#afterWin { position: fixed; left: 0; right: 0; top: 27%; z-index: 2; display: none; justify-content: center; gap: 22px; pointer-events: none; }
#afterWin button { pointer-events: auto; font: 400 30px "Lilita One", "Arial Black", system-ui, sans-serif; letter-spacing: 1px; color: #222;
  border: 6px solid #222; border-radius: 26px; padding: 14px 26px 12px; box-shadow: 0 7px 0 #222; cursor: pointer; line-height: 1.05; }
#afterWin button small { display: block; font-size: 17px; opacity: .8; margin-top: 4px; }
#afterWin button:active { transform: translateY(5px); box-shadow: 0 2px 0 #222; }
#afterWin .next { background: #7ee081; }
#afterWin .lap { background: #ffd166; }
#afterWin.mini { top: 14px; left: auto; right: 96px; }
#afterWin.mini button { font-size: 19px; padding: 8px 16px 6px; border-width: 5px; box-shadow: 0 5px 0 #222; border-radius: 18px; }
#afterWin.mini button small { display: none; }
@media (max-height: 560px) { #afterWin { top: 24%; } #afterWin button { font-size: 22px; padding: 10px 18px 8px; } #afterWin button small { font-size: 14px; } }
@media (max-width: 500px) { #afterWin:not(.mini) { flex-direction: column; align-items: center; gap: 12px; } #afterWin button { font-size: 24px; } }
`;

function drawButton(cv, font, title, sub, fill) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#222'; g.beginPath(); g.roundRect(8, 22, W - 16, H - 30, 48); g.fill(); // the chunky drop shadow
  g.fillStyle = fill; g.beginPath(); g.roundRect(8, 8, W - 16, H - 30, 48); g.fill();
  g.lineWidth = 14; g.strokeStyle = '#222'; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#222';
  let fs = 92; g.font = `900 ${fs}px ${font}`;
  while (g.measureText(title).width > W - 80 && fs > 40) { fs -= 4; g.font = `900 ${fs}px ${font}`; }
  g.fillText(title, W / 2, sub ? H * 0.38 : H * 0.46);
  if (sub) { g.font = `900 44px ${font}`; g.globalAlpha = 0.75; g.fillText(sub, W / 2, H * 0.7); g.globalAlpha = 1; }
}

export function createAfterWin({ scene, camera, font, onNext, onLap, onTrophies, nextLabel = () => '' }) {
  // ---- VR buttons
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  function makeBtn(fill) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 330;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 330 / 640), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = 1003; group.add(m);
    return { m, cv, tex, fill, prev: [-1, -1], hover: 0, title: '', sub: '' };
  }
  const next = makeBtn('#7ee081'), lap = makeBtn('#ffd166'), room = makeBtn('#8ecae6');
  function label(b, title, sub) {
    if (b.title === title && b.sub === sub) return;
    b.title = title; b.sub = sub; drawButton(b.cv, font, title, sub, b.fill); b.tex.needsUpdate = true;
  }

  // ---- screen buttons
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'afterWin';
  bar.innerHTML = '<button type="button" class="next">▶ Next City<small></small></button><button type="button" class="lap">🎉 Victory Lap<small>Keep Smashing!</small></button>';
  document.body.appendChild(bar);
  const htmlNext = bar.querySelector('.next'), htmlLap = bar.querySelector('.lap');
  htmlNext.addEventListener('click', (e) => { e.stopPropagation(); pick('next'); });
  htmlLap.addEventListener('click', (e) => { e.stopPropagation(); pick('lap'); });
  for (const b of [htmlNext, htmlLap]) b.addEventListener('pointerdown', (e) => e.stopPropagation());

  const A = { won: false, lap: false, choosing: false, t: 0, offerAt: 0, party: 0 };
  const anchor = { yaw: 0, x: 0, z: 0, set: false };
  const eye = new THREE.Vector3(), fwd = new THREE.Vector3(), tgt = new THREE.Vector3(), loc = new THREE.Vector3();

  function pick(which) {
    if (!A.choosing) return;
    if (which === 'next') { A.choosing = false; A.lap = false; onNext(); }
    else if (which === 'room') onTrophies?.();
    else if (!A.lap) { A.lap = true; anchor.set = false; onLap(); }
  }
  function show() { A.choosing = true; anchor.set = false; next.prev = [-1, -1]; lap.prev = [-1, -1]; room.prev = [-1, -1]; }

  // keep the buttons where you can reach them: they only move once you walk or turn away, then glide over
  function place(dt, s, snap) {
    camera.getWorldPosition(eye); camera.getWorldDirection(fwd);
    const yaw = Math.atan2(fwd.x, fwd.z);
    let dy = yaw - anchor.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    if (!anchor.set || Math.abs(dy) > 0.75 || Math.hypot(eye.x - anchor.x, eye.z - anchor.z) > 0.3 * s) {
      anchor.yaw = yaw; anchor.x = eye.x; anchor.z = eye.z; snap = snap || !anchor.set; anchor.set = true;
    }
    const a = anchor.yaw + (A.lap ? LAP_YAW : 0), d = (A.lap ? LAP_DIST : DIST) * s;
    tgt.set(anchor.x + Math.sin(a) * d, eye.y - (A.lap ? LAP_DROP : DROP) * s, anchor.z + Math.cos(a) * d);
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    group.position.lerp(tgt, k);
    group.rotation.set(0, Math.atan2(eye.x - group.position.x, eye.z - group.position.z), 0);
    group.scale.setScalar(s);
  }

  // a claw pushing through a button from the front presses it
  function pressed(b, hands) {
    if (!b.m.visible) return false;
    b.m.updateMatrixWorld(true);
    let hit = false, near = 0;
    hands.forEach((h, i) => {
      if (!h.active) { b.prev[i] = -1; return; }
      loc.copy(h.world); b.m.worldToLocal(loc);
      const inside = Math.abs(loc.x) < 0.6 && Math.abs(loc.y) < 0.36;
      if (inside && loc.z < 0.35) near = 1;
      if (inside && b.prev[i] > 0 && loc.z <= 0.02) hit = true;
      b.prev[i] = loc.z; // it has to start in front: a claw already past the button when it appears doesn't press it
    });
    b.hover += (near - b.hover) * 0.25;
    return hit;
  }

  return {
    get won() { return A.won; },
    get lap() { return A.lap; },
    get choosing() { return A.choosing; },
    get celebrating() { return A.won && A.party > 0; },
    win() { A.won = true; A.lap = false; A.choosing = false; A.t = 0; A.offerAt = OFFER_AT; A.party = PARTY; },
    offer() { A.won = true; A.lap = false; A.party = 0; A.offerAt = 0; show(); },
    reset() { A.won = false; A.lap = false; A.choosing = false; A.party = 0; A.offerAt = 0; group.visible = false; bar.style.display = 'none'; },
    key(code) {
      if (!A.choosing) return false;
      if (code === 'KeyN') { pick('next'); return true; }
      if (code === 'KeyV') { pick('lap'); return true; }
      return false;
    },
    update(dt, { on, xr, s, hands, paused, keyHints, busy }) {
      if (!on || !A.won) { group.visible = false; bar.style.display = 'none'; return; }
      if (A.party > 0) A.party -= dt;
      if (!A.choosing && A.offerAt > 0) { A.offerAt -= dt; if (A.offerAt <= 0) show(); }
      if (!A.choosing) { group.visible = false; bar.style.display = 'none'; return; }
      const sub = nextLabel();
      // the screen version
      bar.style.display = !xr && !paused ? 'flex' : 'none';
      bar.classList.toggle('mini', A.lap);
      htmlLap.style.display = A.lap ? 'none' : '';
      htmlNext.firstChild.textContent = `▶ Next City${keyHints ? ' (N)' : ''}`;
      htmlLap.firstChild.textContent = `🎉 Victory Lap${keyHints ? ' (V)' : ''}`;
      htmlNext.querySelector('small').textContent = sub;
      // the headset version
      group.visible = xr && !busy; // the Trophy Room board takes over while it's open
      if (!group.visible) { next.prev = [-1, -1]; lap.prev = [-1, -1]; room.prev = [-1, -1]; return; }
      label(next, 'Next City', A.lap ? '' : sub);
      label(lap, 'Victory Lap', 'Keep Smashing!');
      label(room, 'Trophy Room', 'Try On Your Trophies!');
      lap.m.visible = room.m.visible = !A.lap;
      const w = A.lap ? 0.2 : 0.3;
      next.m.position.set(A.lap ? 0 : -GAP, 0, 0); lap.m.position.set(GAP, 0, 0); room.m.position.set(0, -0.155, 0.02); // Next City on the left, as on screen
      place(dt, s, false);
      if (pressed(next, hands)) pick('next');
      else if (pressed(lap, hands)) pick('lap');
      else if (pressed(room, hands)) pick('room');
      next.m.scale.setScalar(w * (1 + next.hover * 0.1)); lap.m.scale.setScalar(0.3 * (1 + lap.hover * 0.1)); room.m.scale.setScalar(0.24 * (1 + room.hover * 0.1));
    },
  };
}
