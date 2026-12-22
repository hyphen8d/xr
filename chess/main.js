// Chess Quest: learn chess across the board from Old Tock, a clockwork coach. Seated, VR first, iPad and
// computer too. So far: the piece refresher, a Free Board and full games against Old Tock.
//
// Who does what: hall.js the hall (room.js, furnish.js, outside.js, ambience.js), pieces.js the chess set, board.js the board, tock.js the coach,
// ui.js the card and speech bubble, control.js picking up and placing, lessons.js the refresher's steps,
// play.js the flow, match.js full games, quest.js the challenges (positions in puzzles.js), daily.js the Daily Puzzle and its streak, engine.js Stockfish, save.js saved progress.
// closer.js Look Closer: shrink and stand on the board. icons.js the card's pictures and rank badges, clock.js the Hint and Take Back buttons on the table, tray.js captured pieces.
//
// Test flags (nothing is saved): ?lesson=knight opens one lesson, ?free=1 the Free Board, ?game=1 a new game (?game=pip, dot, rivet, vane, zenith: against that robot), ?quest=pawn (knight, bishop, rook, queen, king, or place for the placement round) a set of challenges, ?daily=5 the Daily Puzzle as if it were day 5 of a streak,
// ?engine=1 the engine speed test, ?time=night (sunset, rain) the time of day in the hall (add &sky=1 for a shooting star or thunder every few seconds), ?set=marble (wood, robot) a chess set.
import * as THREE from 'three';
import { reflections } from './room.js';
import { createHall } from './hall.js';
import { createBoard } from './board.js';
import { createTock } from './tock.js';
import { createUI } from './ui.js';
import { createControl } from './control.js';
import { createClock } from './clock.js';
import { createPlay } from './play.js';
import { createSfx } from './sfx.js';
import { createEngine } from './engine.js';
import { LESSONS, lessonCheck } from './lessons.js';
import { Save } from './save.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
if (['lesson', 'free', 'game', 'quest', 'daily', 'engine', 'time', 'set', 'sky'].some(f => Q.has(f))) Save.off();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(0.5);
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.02, 60), dolly = new THREE.Group(); dolly.add(camera); scene.add(dolly);
scene.environment = reflections(renderer); scene.environmentIntensity = 0.55;

const sfx = createSfx(), engine = createEngine();
const hall = createHall({ scene, renderer, time: Q.get('time'), often: Q.has('sky') }), board = createBoard(scene), tock = createTock(scene);
const ui = createUI({ scene, card: $('card'), bubble: $('say'), onPress: () => sfx.click(), onSay: (s) => { sfx.say(Math.ceil(s.length / 9)); tock.say(0.4 + s.length * 0.045); } });
const control = createControl({ renderer, scene, camera, dolly, board, ui, sfx });
const clock = createClock({ scene, ui }); control.panels.push(clock); // its Hint and Take Back buttons can be pressed like the card's
const timers = [], later = (secs, fn) => timers.push({ t: secs, fn });
const play = createPlay({ board, ui, control, tock, sfx, engine, hall, later, raise: (cm) => raise(cm), scene, camera, dolly, home: () => mode === 'vr' ? seat() : frameScreen(), inVR: () => mode === 'vr', V: (x, y, z) => new THREE.Vector3(x, y, z) });

// ---------------------------------------------------------------- the view on a screen
const EYE = new THREE.Vector3(0, 1.22, 0.47); // where your eyes are in the headset, however tall you are or the chair is (lower = higher table; Colson found 1.34, 0.4 too low and too close)
let lift = THREE.MathUtils.clamp(+Save.json('table', 0) || 0, -20, 20); // the menu's Table Up and Table Down, in cm
function frameScreen() {
  const w = innerWidth, h = innerHeight, tall = w / h < 0.95; renderer.setSize(w, h);
  dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
  const show = mode === 'screen', cardW = show && !tall ? Math.min(380, w * 0.36) : 0, cardH = show && tall ? h * 0.36 : 0; // keep the board clear of the card
  const vw = w - cardW, vh = h - cardH; camera.aspect = vw / vh;
  // wide enough for the whole board side to side, tall enough for the board and Old Tock's face
  camera.fov = Math.max(56, 2 * Math.atan(Math.tan(23 * Math.PI / 180) / camera.aspect) * 180 / Math.PI);
  camera.position.set(0, 1.62, 0.74); camera.lookAt(0, 0.98, -0.2);
  camera.setViewOffset(vw, vh, 0, 0, w, h); camera.updateProjectionMatrix(); play.closer.aim();
}
addEventListener('resize', () => { if (!renderer.xr.isPresenting) frameScreen(); });

// ---------------------------------------------------------------- starting and stopping
let mode = 'menu', placed = false;
function begin(m) {
  mode = m; sfx.start(); hall.sound.start(sfx.ctx); document.body.classList.toggle('playing', m === 'screen'); $('start').style.display = 'none'; ui.setVR(m === 'vr'); control.setMode(m); placed = false; if (m === 'screen') frameScreen();
  const l = LESSONS.findIndex(x => x.id === Q.get('lesson')); if (Q.has('engine')) play.engineTest(); else if (Q.has('free')) play.free(); else if (Q.has('game')) play.match.open(true, Q.get('game')); else if (Q.has('quest')) play.quest.begin(Q.get('quest')); else if (Q.has('daily')) { play.daily.pretend(+Q.get('daily') || 1); play.daily.open(); } else if (l >= 0) play.lesson(l); else play.menu(true);
}
function leave() { mode = 'menu'; hall.sound.stop(); timers.length = 0; document.body.classList.remove('playing'); play.leave(); control.setMode('off'); ui.setVR(false); $('start').style.display = 'flex'; frameScreen(); }
// sit the player at the table: head at EYE, facing Old Tock (at the start, and when they recentre)
const p = new THREE.Vector3(), f = new THREE.Vector3();
function seat() { camera.getWorldDirection(f); const yaw = Math.atan2(-f.x, -f.z) - dolly.rotation.y; dolly.rotation.y = -yaw; p.copy(camera.position).applyAxisAngle(dolly.up, -yaw); dolly.position.copy(EYE).sub(p); dolly.position.y -= lift / 100; }
function raise(cm) { const was = lift; lift = THREE.MathUtils.clamp(lift + cm, -20, 20); dolly.position.y -= (lift - was) / 100; if (cm) Save.set('table', lift); return lift; }
async function enterVR() {
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    session.addEventListener('end', leave); camera.clearViewOffset(); await renderer.xr.setSession(session);
    renderer.xr.getReferenceSpace()?.addEventListener?.('reset', () => { placed = false; }); begin('vr');
  } catch (e) { $('xrnote').textContent = 'Could not start VR: ' + e.message; }
}
$('btnVR').onclick = enterVR; $('btnScreen').onclick = () => begin('screen'); $('btnMenu').onclick = leave;
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = ''; } }).catch(() => {});
if (matchMedia('(pointer: coarse)').matches) $('btnScreen').textContent = 'Play With Touch';

// ---------------------------------------------------------------- loop
const you = new THREE.Vector3(); let last = 0, time = 0, since = 0;
renderer.setAnimationLoop((now) => {
  const raw = now - last; last = now; const dt = Math.min(raw / 1000, 0.05); time += dt; play.frame?.(raw);
  clock.update(dt); play.tray.update(dt); play.closer.update(dt);
  if (mode === 'vr' && !placed && camera.position.lengthSq() > 0.01 && ++since > 3) { since = 0; placed = true; play.closer.on ? play.closer.recentre() : seat(); }
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
  dolly.updateMatrixWorld(); control.update(); board.update(dt, time); camera.getWorldPosition(you); tock.update(dt, you); hall.update(dt, camera);
  renderer.render(scene, camera);
});
frameScreen(); board.set({ a1: 'R', b1: 'N', c1: 'B', d1: 'Q', e1: 'K', f1: 'B', g1: 'N', h1: 'R', a2: 'P', b2: 'P', c2: 'P', d2: 'P', e2: 'P', f2: 'P', g2: 'P', h2: 'P', a8: 'r', b8: 'n', c8: 'b', d8: 'q', e8: 'k', f8: 'b', g8: 'n', h8: 'r', a7: 'p', b7: 'p', c7: 'p', d7: 'p', e7: 'p', f7: 'p', g7: 'p', h7: 'p' });

window.__chess = { renderer, scene, camera, dolly, board, tock, hall, ui, control, play, engine, LESSONS, lessonCheck, begin, leave, seat, get lift() { return lift; }, get mode() { return mode; } };
