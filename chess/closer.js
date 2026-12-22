// Chess Quest: Look Closer. You shrink until the king is as tall as a grown-up and stand on the board. Point at a piece
// (tap it on a screen) to stand behind it and see every square and piece it attacks. Nothing on the board can be moved from here.
//   const closer = createCloser({ scene, camera, dolly, board, control, ui, sfx, inVR, home });
//   closer.open(game, back)   shrinks you into a chess.js position; back() runs once you are at the table again
//   closer.leave()   back at once, without calling back()        closer.aim()   put the view right again (resize, recentre)
// In VR the dolly shrinks, with you inside it, so your hands and the space between your eyes shrink too. Distances in the
// fog are measured in your own size, so the fog has to stretch by the same amount.
import * as THREE from 'three';
import { SQ, Y0, FILES, sqX, sqZ } from './board.js';

const TINY = 1 / 15, EYE = 2.5, BEHIND = 1.9; // your size; eye height and how far behind the piece, in squares
const CARD = TINY * 6;                          // how big the card is up there: it looks as big as it does at the table
const NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

// what the piece on a square hits: { empty, takes, guards }, each a list of squares
export function attacks(game, s) {
  const out = { empty: [], takes: [], guards: [] }, me = game.get(s); if (!me) return out;
  for (const f of FILES) for (let r = 1; r <= 8; r++) { const t = f + r; if (t === s || !game.attackers(t, me.color).includes(s)) continue; const o = game.get(t); (o ? o.color === me.color ? out.guards : out.takes : out.empty).push(t); }
  return out;
}

export function createCloser({ scene, camera, dolly, board, control, ui, sfx, inVR, home }) {
  const dark = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); dark.renderOrder = 99; dark.frustumCulled = false; dark.visible = false; camera.add(dark);
  const eye = new THREE.Vector3(), p = new THREE.Vector3(), f = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let on = false, vr = false, game = null, back = null, was = null, yaw = 0, turn = 0, tilt = 0, fade = null;
  const blink = (fn) => { if (fade && !fade.done) fade.fn?.(); fade = { t: 0, fn, done: false }; dark.visible = true; }; // go dark, change the view, light up again: no flying about

  function aim() { // put your head at `eye`, looking along yaw (0 = towards Old Tock)
    if (!on) return;
    if (!vr) { camera.position.copy(eye); camera.rotation.set(tilt, yaw + turn, 0, 'YXZ'); camera.updateMatrixWorld(true); return; }
    f.set(0, 0, -1).applyQuaternion(camera.quaternion); dolly.scale.setScalar(TINY); dolly.rotation.y = yaw - Math.atan2(-f.x, -f.z);
    dolly.position.copy(eye).sub(p.copy(camera.position).multiplyScalar(TINY).applyAxisAngle(up, dolly.rotation.y)); dolly.updateMatrixWorld(true);
    for (const [o, x, r] of [[ui.card, 0.43, -0.5], [ui.bubble, -0.52, 0.34]]) { o.position.set(x, 0.34, -0.78).multiplyScalar(CARD).applyAxisAngle(up, yaw).add(eye); o.rotation.y = yaw + r; o.scale.setScalar(CARD); }
  }
  function show(title, body, all = false) { ui.show({ kicker: 'LOOK CLOSER', title, body, buttons: [{ label: 'Back To The Table', icon: 'board', kind: 'gold', on: out }, ...(all ? [{ label: 'Whole Board', icon: 'eye', on: () => blink(edge) }] : [])] }); }
  function edge() { eye.set(0, Y0 + SQ * 3, SQ * 5.1); yaw = turn = 0; tilt = -0.3; board.unmark(); aim(); show('On The Board', ['Point at any piece to stand behind it and see what it attacks.']); }
  function stand(s) {
    const o = game.get(s); if (!o) { eye.set(sqX(s), Y0 + SQ * EYE, sqZ(s)); board.unmark(); aim(); show('An Empty Square', ['Point at any piece to stand behind it.'], true); return; }
    const side = o.color === 'w' ? 1 : -1, a = attacks(game, s), names = (l) => { const n = {}; for (const t of l) { const k = NAME[game.get(t).type].toLowerCase(); n[k] = (n[k] || 0) + 1; } return list(Object.entries(n).map(([k, c]) => c > 1 ? `${['two', 'three', 'four', 'five'][c - 2] || c} ${k}s` : `the ${k}`)); };
    eye.set(sqX(s), Y0 + SQ * EYE, sqZ(s) + side * SQ * BEHIND); yaw = o.color === 'w' ? 0 : Math.PI; turn = 0; tilt = -0.42;
    board.unmark(); for (const t of a.empty) board.mark(t, 'from'); for (const t of a.takes) board.mark(t, 'bad'); for (const t of a.guards) board.mark(t, 'good'); aim();
    show(`${o.color === 'w' ? 'White' : 'Black'} ${NAME[o.type]}`, [a.takes.length ? `Red: it attacks ${names(a.takes)}.` : 'It attacks no piece right now.', a.guards.length ? `Green: it guards ${names(a.guards)}.` : '', a.empty.length ? 'Gold: the empty squares it watches.' : ''].filter(Boolean), true);
  }
  const rules = { canPick: () => false, targets: () => [], drop: () => false, tap(s) { sfx.pick(); blink(() => stand(s)); }, turn(dx, dy) { turn += dx * 0.005; tilt = THREE.MathUtils.clamp(tilt + dy * 0.004, -1.2, 0.5); aim(); } };

  function open(g, done) {
    if (on || fade) return; game = g; back = done; vr = inVR(); control.use(null); ui.say('');
    blink(() => {
      on = true; was = { near: camera.near, far: camera.far, fog: [scene.fog?.near, scene.fog?.far], at: dolly.position.clone(), rot: dolly.rotation.y, signs: [ui.card, ui.bubble].map(o => [o, o.position.clone(), o.rotation.y]) };
      camera.near = vr ? 0.05 : 0.005; if (vr) { camera.far = was.far / TINY; if (scene.fog) { scene.fog.near /= TINY; scene.fog.far /= TINY; } ui.card.material.depthTest = false; } camera.updateProjectionMatrix();
      edge(); control.use(rules);
    });
  }
  function restore() {
    if (!on) return; on = false; board.unmark(); control.use(null); camera.near = was.near; camera.far = was.far; if (scene.fog) [scene.fog.near, scene.fog.far] = was.fog; ui.card.material.depthTest = true; dolly.scale.setScalar(1); camera.updateProjectionMatrix();
    for (const [o, at, r] of was.signs) { o.position.copy(at); o.rotation.y = r; o.scale.setScalar(1); }
    if (vr && !was.moved) { dolly.position.copy(was.at); dolly.rotation.y = was.rot; } else home();
  }
  function out() { blink(() => { const fn = back; restore(); back = null; fn?.(); }); }
  return {
    open, aim, attacks, get on() { return on; },
    recentre() { if (on) { was.moved = true; aim(); } }, // the headset's own recentre while you are small
    leave() { fade = null; dark.visible = false; back = null; restore(); },
    update(dt) { if (!fade) return; fade.t += dt; if (!fade.done && fade.t >= 0.16) { fade.done = true; fade.fn(); } if (!fade) return; dark.material.opacity = fade.done ? 1 - (fade.t - 0.2) / 0.22 : fade.t / 0.16; if (fade.t > 0.42) { fade = null; dark.visible = false; } },
  };
}
