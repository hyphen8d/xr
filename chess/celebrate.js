// Chess With Old Tock: what happens when you beat him, and the kind word when you don't. match.js calls it when a game ends;
// everything is saved before it starts, so nothing is lost if it is skipped or the headset comes off.
//   win: a hush, his king tips over, then every clock chimes, the fire flares, gears and sparks rain, and he throws up his hands.
//   The first win on a level goes on: he bows, hands you its trophy (trophies.js), and it flies to the shelf over the fireplace. Beating Level 6 adds
//   fireworks over the glass roof and your portrait. In the headset he holds out a fist: bump it with your own hand.
//   const party = createCelebration({ ...play.js's parts, trophies, sparks, hall })
//   party.win({ id, first, king: 'e8', line, done })   done() runs when it's over or skipped      party.skip()   a tap or a pinch
//   party.stop()   everything back in its place, at once. play.js calls it whenever the view changes, so nothing here can linger
// Comfort: the headset's view is never moved. On a screen the camera turns to the fireplace and up to the fireworks, unless the device asks for less motion.
import * as THREE from 'three';
import { SQ, Y0 } from './board.js';
import { FIRE } from './room.js';
import { HEIGHT } from './pieces.js';
import { NAME } from './coach.js';
import { createFanfare } from './fanfare.js';
import { GOLD } from './sparks.js';
import { canvasTexture } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }, times = (n) => ['', 'once', 'twice'][n] || `${n} times`;
const HANDS = V(0, 0.95, -0.34), FIST_FOR = 9; // where he holds the trophy out; how long he keeps his fist there, in seconds
const COLOURS = [[1, 0.35, 0.25], [0.35, 0.7, 1], [1, 0.75, 0.25], [0.45, 1, 0.55], [0.85, 0.5, 1]];

// something true and good about a game you lost. find: a move the coach liked, if there was one
export function praise(game, me, find = null) {
  const all = game.history({ verbose: true }), mine = all.filter(m => m.color === me), q = all.findIndex(m => m.color === me && m.captured === 'q'), n = (f) => mine.filter(f).length;
  if (q >= 0 && all[q - 1]?.captured !== 'q' && all[q + 1]?.captured !== 'q') return 'You took my queen!';
  if (n(m => m.promotion)) return 'You marched a pawn all the way across!';
  if (find) return `Your ${NAME[find.piece]} to ${find.to} was a fine find.`;
  if (n(m => /\+/.test(m.san)) > 1) return `You put my king in check ${times(n(m => /\+/.test(m.san)))}.`;
  if (n(m => m.captured && m.captured !== 'p') > 1) return `You took ${n(m => m.captured && m.captured !== 'p')} of my best pieces.`;
  if (n(m => /^O-O/.test(m.san))) return 'You castled, and that was wise.';
  if (mine.length >= 20) return `You held me off for ${mine.length} moves.`;
  return 'You played right to the end.';
}

export function createCelebration({ scene, camera, board, tock, ui, sfx, hall, control, trophies, sparks, inVR, home, stage }) {
  const fan = createFanfare({ sfx }), still = matchMedia('(prefers-reduced-motion: reduce)'), p = V(0, 0, 0), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  let on = false, t = 0, cues = [], opts = null, king = null, dim = 0, lift = 0, flare = 0, want = { dim: 0, lift: 0 }, busy = false, fist = 0, skipped = false, view = null, turn = 0, puff = 0, bird = -1, rain = 0;

  // the warm light that falls on the board while the hall is dark: a pool on the table and a soft cone over it, one draw call each, only while it's lit
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, map: canvasTexture(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, '#3a2510'); k.addColorStop(0.6, '#241606'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }) })); pool.position.y = Y0 + 0.002; pool.renderOrder = 1;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.42, 2.4, 32, 1, true), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; varying float vE; void main() { vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); vE = abs(dot(n, normalize(v.xyz))); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform float k; varying vec2 vU; varying float vE; void main() { gl_FragColor = vec4(vec3(1., 0.7, 0.36) * k * 0.13 * vE * vE * smoothstep(0., 0.35, vU.y) * smoothstep(1., 0.7, vU.y), 1.); }' })); cone.position.y = Y0 + 1.2; cone.renderOrder = 5; pool.visible = cone.visible = false; scene.add(pool, cone);

  trophies.onPuff = (at) => { if ((puff ^= 1)) sparks.burst(at, 2, 0.12, { life: 0.9, g: 0.15, size: 0.02 }); };
  const at = (secs, fn) => cues.push({ t: secs, fn });
  const look = (to, secs) => { if (!inVR() && !still.matches) view = { to, until: t + secs }; }; // a screen's camera turns there for a while

  // ---- his king tips over the way with the most room, and rolls
  function topple(s) {
    const o = board.things[s]; if (!o) return; const R = 0.27 * o.scale.x, H = HEIGHT.k * o.scale.x; let best = null, most = -1;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)); let room = 9; for (const k in board.things) { const x = board.things[k]; if (x === o) continue; for (let j = 1; j <= 4; j++) room = Math.min(room, Math.hypot(o.position.x + d.x * H * j / 4 - x.position.x, o.position.z + d.z * H * j / 4 - x.position.z)); } room += Math.max(Math.abs(o.position.x + d.x * H), Math.abs(o.position.z + d.z * H)) > SQ * 4.4 ? -0.05 : 0; if (room > most + 1e-4) { most = room; best = d; } } // and rather not over the edge of the board
    king = { o, d: best, R, at: o.position.clone().addScaledVector(best, R), q: o.quaternion.clone(), t: 0, hits: 0 };
  }
  function fall(dt) {
    const k = king, T = k.t += dt, END = 1.48, down = (T / 0.62) ** 2.6, b = T - 0.62; let a = END * Math.min(1, down), yaw = 0, spin = 0;
    if (b > 0) { a = END - (b < 0.2 ? Math.sin(b / 0.2 * Math.PI) * 0.16 : 0); const r = ease((b - 0.1) / 1.1); yaw = 0.42 * r - 0.1 * ease((b - 1.2) / 0.6); spin = yaw * 5; if (!k.hits) { k.hits = 1; fan.topple(1); fan.roll(1.2); control.buzz?.(0.5, 60); } else if (k.hits === 1 && b > 0.2) { k.hits = 2; fan.topple(0.45); } }
    const d = p.copy(k.d).applyAxisAngle(UP, yaw), axis = V(0, 0, 0).crossVectors(UP, d).normalize(); k.o.quaternion.setFromAxisAngle(axis, a).multiply(q.setFromAxisAngle(UP, yaw)).multiply(k.q).multiply(q.setFromAxisAngle(UP, spin)); k.o.position.copy(k.at).addScaledVector(d, -k.R * Math.cos(a)); k.o.position.y += k.R * Math.sin(a);
    if (b > 1.9) k.done = true;
  }

  // ---- the hall goes wild
  function boom(big) {
    want = { dim: 0, lift: 1 }; hall.sound.duck(big ? 0.35 : 0.6, 0.3); flare = 1; rain = big ? 4.6 : 1.8; bird = 0; tock.whirl(big ? 4 : 2.2); fan.clocks(hall.clocks, big ? 3 : 1); fan.cuckoo(hall.cuckoo, big ? 3 : 1); fan.fire(FIRE); fan.tune(); control.buzz?.(0.8, 120);
    sparks.gears(big ? 60 : 24, big ? 2.8 : 1); sparks.burst(p.set(0, 1.55, -0.35), big ? 130 : 70, 1.5, { life: 1.5, g: 1.2 }); sparks.burst(p.copy(FIRE).multiplyScalar(0.93).setY(0.7), 60, 0.9, { life: 1.6, g: -0.5, up: 0.7, size: 0.03, colors: [[1, 0.5, 0.12], [1, 0.7, 0.25]] });
  }
  const say = (kind, words) => { if (kind) tock.react(kind); if (words) ui.say(words); };
  const offerFist = () => { if (inVR() && !fist) { fist = FIST_FOR; tock.fist = true; } };
  function hand(id) { // he holds the trophy out to you in both hands
    const size = Math.min(1, 0.35 / trophies.height(id)), w = 0.075; trophies.hold(id, HANDS, 0.001); tock.offer = { p: HANDS, w }; view = null; let k = 0; opts.grow = (dt) => { k = Math.min(1, k + dt * 2.2); trophies.hold(id, p.copy(HANDS).setY(HANDS.y - 0.02 + 0.012 * Math.sin(t * 1.6)), size * ease(k)); };
    tock.lookAt(p.copy(HANDS).setY(1.1), 1.4); fan.shine(); sparks.burst(p.copy(HANDS).setY(1.08), 90, 0.75, { life: 1.1, g: 0.4 }); control.buzz?.(0.4, 80);
  }
  function send(id) { // and off it goes to the shelf over the fireplace. He points the way
    opts.grow = null; tock.offer = null; tock.react('point'); tock.lookAt(p.copy(FIRE).setY(1.5), 2.6); look(V(-6.1, 1.5, -1.1), 3.2);
    trophies.send(id, (at) => { fan.shine(); fan.clank(at); sparks.burst(at.clone().setY(at.y + trophies.height(id) * 0.6), 80, 0.8, { life: 1.3, g: 0.5, size: 0.035 }); });
  }
  const sky = (i) => { const a = (i % 2 ? 1 : -1) * (0.1 + Math.random() * 0.42), e = 0.72 + Math.random() * 0.28, r = 27, at = V(Math.sin(a) * Math.cos(e) * r, 1.2 + Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r); sparks.firework(at, COLOURS[i % COLOURS.length], 7.5 + Math.random() * 4); fan.boom(at); };

  function win({ id, first, king: s, line, done }) {
    stop(); on = busy = true; skipped = false; t = 0; cues = []; opts = { id, first, done }; stage(true);
    want = { dim: 1, lift: 0 }; hall.sound.duck(0.12, 0.25); if (first) trophies.hide(id);
    const B = first ? 2.3 : 1.35; at(first ? 0.65 : 0.25, () => topple(s)); at(B, () => { boom(first); say('cheer', first ? 'Beaten! By you! Magnificent!' : line); });
    if (!first) { at(B + 2.2, offerFist); at(B + 2.7, finish); return; }
    at(B + 2.4, () => say('bow', line)); at(B + 4.7, () => { hand(id); say('', 'This is yours. The winning move is on it.'); }); at(B + 7.3, () => { send(id); say('', 'It goes over the fireplace. See?'); });
    if (id !== 'zenith') { at(B + 9.4, () => { offerFist(); if (inVR()) say('', 'Now, knuckles!'); }); at(B + (inVR() ? 9.6 : 9.4), finish); return; }
    at(B + 9.6, () => { say('cheer', 'Look up!'); tock.lookAt(p.set(0, 6, -3), 3); want = { dim: 0.55, lift: 0 }; look(V(0, 6.4, -5.2), 5.6); }); for (let i = 0; i < 9; i++) at(B + 10.2 + i * 0.52, () => sky(i));
    at(B + 15.4, () => { want = { dim: 0, lift: 0.6 }; trophies.portrait.draw(true); p.copy(trophies.portrait.m.position); look(p.clone(), 3); sparks.burst(p.multiplyScalar(0.97), 90, 0.8, { life: 1.5, g: 0.4, size: 0.035 }); fan.shine(); say('nod', 'And there you hang, up by Old Old Tock. Champion!'); }); at(B + 18.2, () => { offerFist(); if (inVR()) say('', 'Knuckles, champion!'); }); at(B + 18.8, finish);
  }
  function finish() { // the show is over: the card comes back. What is still in the air comes down by itself, and his fist waits a little longer
    if (!busy) return; busy = false; cues = []; opts.grow = null; want = { dim: 0, lift: 0 }; tock.offer = null; hall.sound.duck(1, 0.8); view = null; const { id, first, done } = opts; if (first) { if (skipped) trophies.home(); if (id === 'zenith') trophies.portrait.draw(true); } if (skipped) { if (tock.acting('cheer', 'bow', 'point')) tock.react('nod'); offerFist(); }
    if (turn) { turn = 0; home(); } stage(false); done?.();
  }
  function stop() {
    if (!on) return; on = busy = false; cues = []; opts = null; view = null; fist = 0; tock.fist = false; tock.offer = null; king = null; bird = -1; rain = 0; hall.pop(0); hall.sound.duck(1, 0.3); sparks.clear(); trophies.home(); dim = lift = flare = 0; want = { dim: 0, lift: 0 }; light(); if (turn) { turn = 0; if (!inVR()) home(); }
  }
  function light() { hall.stage(dim, lift, flare); pool.visible = cone.visible = dim > 0.01; pool.material.opacity = dim; cone.material.uniforms.k.value = dim; }

  let warm = 0, warmed = false, next = null; // while a game begins, everything the show needs is drawn once, empty, so the headset has nothing to prepare in the middle of it
  function prepare(id) { if (warm) trophies.ready(next, false); next = id; warm = 3; trophies.ready(id, true); if (!warmed) { warmed = true; light(); pool.visible = cone.visible = sparks.dots.visible = sparks.cogs.visible = true; } }

  function bump() { fist = 0; const k = tock.knuckles; fan.clank(k); sparks.burst(k, 110, 1.3, { life: 0.9, g: 0.8 }); control.buzz?.(1, 140); tock.bump(); tock.fist = false; if (!busy) ui.say(['Boom! Like clockwork.', 'Ha! That rattled my rivets.', 'Boom! Solid brass, you are.'][Math.floor(Math.random() * 3)]); sfx.coin(4); }
  const near = V(0, 0, 0);
  function touching() { for (const h of control.hands) for (const k of control.knuckles(h, near)) if (k.distanceTo(tock.knuckles) < 0.085) return true; return false; }

  const api = {
    win, stop, praise, prepare, get on() { return on; }, get busy() { return busy; }, get offering() { return fist > 0; }, bump, fan,
    skip(hand = null) { // a tap or a pinch. Closing your hand to bump his fist can look like a pinch, so near his fist it doesn't count
      if (!busy || t < 0.7) return; if (hand != null && fist && control.hands[hand].tip.distanceTo(tock.knuckles) < 0.4) return; skipped = true;
    },
    // he lost nothing, you did: a tip of the key and something you did well
    lost(words) { tock.react('tip'); ui.say(words); },
    update(dt) {
      sparks.update(dt); trophies.update(dt); if (warm && !--warm) { trophies.ready(next, false); light(); } if (!on) return; t += dt; if (skipped && busy) { finish(); return; }
      for (const c of cues.filter(c => c.t <= t)) { if (!busy) break; cues.splice(cues.indexOf(c), 1); c.fn(); } if (!on) return;
      opts.grow?.(dt); if (king && !king.done) fall(dt); if (rain > 0) { rain -= dt; if (Math.random() < dt * 60) sparks.dust(4); }
      const k = 1 - Math.exp(-dt * 3.2); dim += (want.dim - dim) * k; lift += (want.lift - lift) * k; flare *= Math.exp(-dt * 0.55); if (!busy && dim + lift + flare < 0.01) dim = lift = flare = 0; light();
      if (bird >= 0) { bird += dt; const n = opts.first ? 3 : 1, c = bird / 0.95; hall.pop(c < n ? ease((c % 1) * 6) * ease((1 - c % 1) * 5) : 0); if (c >= n) bird = -1; }
      if (fist) { if (tock.ready && touching()) bump(); else if ((fist -= dt) <= 0) { fist = 0; tock.fist = false; } }
      if (view || turn) { // a screen: turn from the seat and back again, always starting from where the seat looks
        if (view && t > view.until) { view = null; } if (view) turning = view.to; turn = Math.max(0, Math.min(1, turn + (view ? dt / 1.1 : -dt / 0.9))); home(); if (turn) { m4.lookAt(camera.position, turning, UP); q.setFromRotationMatrix(m4); camera.quaternion.slerp(q, ease(turn)); camera.updateMatrixWorld(true); }
      }
    },
  };
  let turning = V(0, 0, 0); return api;
}
