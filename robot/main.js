// Runaway Robot: you're a small robot escaping a junkyard. Pump your arms to run (faster arms, faster
// robot), grab gold bolts and reach the Escape Gate. This first version is one straight alley, to try
// out the arm-swing running. Drones, mazes, obstacles and saves come next (see the plan doc in the README).
//
// Test flags (nothing is saved yet): ?short=1 a 40 m alley, ?seed=N a different junkyard,
// ?touch=1 / ?touch=0 the on-screen Run pad on or off.
import * as THREE from 'three';
import { buildYard, makeSign, seeded, HALF } from './yard.js';
import { createBolts } from './bolts.js';
import { createSwing } from './swing.js';
import { createBody } from './body.js';
import { createTouch } from './touch.js';
import { createSfx } from './sfx.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const LENGTH = Q.has('short') ? 40 : 260; // longer as the top speed went up
const SEED = +Q.get('seed') || 7;
const EYE = 1.3; // a small robot's eye height on a screen

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 400);
const dolly = new THREE.Group(); dolly.add(camera); scene.add(dolly);
let yaw = 0, pitch = -0.05;
const aim = () => camera.rotation.set(pitch, yaw, 0, 'YXZ');
camera.position.set(0, EYE, 0); aim();

const yard = buildYard(scene, { length: LENGTH, seed: SEED });
const bolts = createBolts(scene, { length: LENGTH, rnd: seeded(SEED * 31 + 5) });
const swing = createSwing();
const body = createBody({ renderer, dolly, camera });
const sfx = createSfx();
const touch = createTouch({
  look: {
    drag(dx, dy) { if (mode === 'screen') { yaw -= dx * 0.005; pitch = Math.max(-0.9, Math.min(0.7, pitch - dy * 0.004)); aim(); } },
    turn(x) { padTurn = x; },
  },
});
let padTurn = 0;

// the sign at the start, and the one you see after the gate
const startSign = makeSign('PUMP YOUR ARMS!', '#1b2230', '#ffd34a', 2.2, 'Run To The Escape Gate');
startSign.position.set(0, 2.2, -4); scene.add(startSign);
let doneSign = null;

// ---------------------------------------------------------------- state
let state = 'menu', mode = 'screen', time = 0, started = false;
const head = new THREE.Vector3(), dir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const hp = [new THREE.Vector3(), new THREE.Vector3()], hw = [new THREE.Vector3(), new THREE.Vector3()];

function reset() {
  dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
  yaw = 0; pitch = -0.05; aim();
  swing.reset(); bolts.reset(); body.setBolts(0);
  time = 0; started = false;
  if (doneSign) { scene.remove(doneSign); doneSign = null; }
  startSign.visible = true;
  $('done').style.display = 'none';
}
function begin(m) {
  mode = m; sfx.start(); reset();
  body.setMode(m);
  $('start').style.display = 'none';
  $('hud').style.display = m === 'screen' ? 'flex' : 'none';
  touch.show(m === 'screen' && (Q.get('touch') === '1' || (Q.get('touch') !== '0' && matchMedia('(pointer: coarse)').matches)));
  state = 'run';
}
function finish() {
  if (state !== 'run') return;
  state = 'done'; swing.reset(); sfx.escape();
  rumble(0, 0.6, 200); rumble(1, 0.6, 200);
  const t = clockText(time), sub = `Time ${t}  ·  Bolts ${bolts.count}  ·  Full Rows ${bolts.rowsDone} / ${bolts.rows}`;
  doneSign = makeSign('YOU ESCAPED!', '#1b2230', '#5aff8a', 2.6, mode === 'vr' ? sub + '  ·  Pull Trigger To Run Again' : sub);
  camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  doneSign.position.copy(head).addScaledVector(dir, 3); doneSign.position.y = head.y + 0.2; doneSign.lookAt(head.x, doneSign.position.y, head.z);
  scene.add(doneSign);
  $('doneStats').textContent = sub;
  if (mode === 'screen') setTimeout(() => { if (state === 'done') $('done').style.display = 'flex'; }, 900);
}
function again() { reset(); state = 'run'; sfx.go(); }
function menu() { state = 'menu'; reset(); touch.show(false); $('hud').style.display = 'none'; $('start').style.display = 'flex'; }
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function rumble(i, s, ms) { const a = body.sourceFor(i)?.gamepad?.hapticActuators?.[0]; if (a) try { a.pulse(s, ms); } catch (e) {} }

// controllers: trigger to run again after the gate
for (let i = 0; i < 2; i++) { const c = renderer.xr.getController(i); dolly.add(c); c.addEventListener('select', () => { if (state === 'done') again(); }); }

// snap turn on either thumbstick (45 degrees), turning around your head
const snapLatch = [false, false];
function snapTurn() {
  for (let i = 0; i < 2; i++) {
    const gp = body.sourceFor(i)?.gamepad; if (!gp) continue;
    const x = gp.axes.length > 2 ? gp.axes[2] : gp.axes[0] || 0;
    if (!snapLatch[i] && Math.abs(x) > 0.7) { snapLatch[i] = true; turnAround(-Math.sign(x) * Math.PI / 4); }
    else if (snapLatch[i] && Math.abs(x) < 0.3) snapLatch[i] = false;
  }
}
function turnAround(a) { camera.getWorldPosition(head); dolly.position.sub(head).applyAxisAngle(Y, a).add(head); dolly.rotation.y += a; }

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let elapsed = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05); elapsed += dt;
  yard.update(elapsed);
  let speed = 0;
  if (state === 'run') {
    if (mode === 'vr') {
      snapTurn();
      const hands = [0, 1].map(i => body.gripPos(i, hp[i]));
      speed = swing.update(dt, hands, camera.position, (i) => { sfx.step(swing.speed); rumble(i, 0.12 + swing.speed * 0.02, 22); });
    } else {
      swing.setManual(touch.speed());
      speed = swing.update(dt);
      yaw -= (padTurn + touch.keyTurn()) * 1.8 * dt; aim();
      if (speed > 0.3) { stepT -= dt * (1.4 + speed * 0.25); if (stepT <= 0) { stepT = 1; sfx.step(speed); } }
    }
    if (speed > 0.4 && !started) { started = true; sfx.go(); }
    if (started) time += dt;
    // run where your head looks
    camera.getWorldDirection(dir); dir.y = 0;
    if (dir.lengthSq() > 1e-4) dolly.position.addScaledVector(dir.normalize(), speed * dt);
    // stay in the alley: junk walls left and right, the start wall behind
    camera.getWorldPosition(head);
    if (head.x > HALF) dolly.position.x -= head.x - HALF; else if (head.x < -HALF) dolly.position.x += -HALF - head.x;
    if (head.z > 3) dolly.position.z -= head.z - 3;
    camera.getWorldPosition(head);
    const hands = mode === 'vr' ? [0, 1].map(i => body.gripWorld(i, hw[i])) : [];
    for (const g of bolts.update(dt, head, hands, camera)) {
      sfx.bolt(g.k); body.setBolts(bolts.count);
      if (g.row) { sfx.row(); rumble(0, 1, 260); rumble(1, 1, 260); flashRow(); } else { rumble(0, 0.5, 50); rumble(1, 0.5, 50); }
    }
    if (head.z < -8) startSign.visible = false;
    if (head.z < -LENGTH + 0.3) finish();
  } else bolts.update(dt, { x: 1e9, z: 1e9 }, [], camera);
  body.update(dt, state === 'run' ? swing.step : 0, speed);
  if (mode === 'screen' && state !== 'menu') hud();
  renderer.render(scene, camera);
}
let stepT = 1, hudKey = '';
function flashRow() { if (mode !== 'screen') return; const e = $('bolts'); e.classList.remove('bonus'); void e.offsetWidth; e.classList.add('bonus'); }
function hud() {
  const k = `${bolts.count}|${Math.floor(time)}|${swing.step}`; if (k === hudKey) return; hudKey = k;
  $('bolts').textContent = `Bolts ${bolts.count}`; $('time').textContent = clockText(time);
  [...$('gauge').children].forEach((e, i) => { e.classList.toggle('on', i < swing.step); e.style.height = (12 + i * 5) + 'px'; });
}
renderer.setAnimationLoop(loop);

function resize() {
  camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 90 : 75; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- start screen
async function enterVR() {
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    session.addEventListener('end', () => { camera.position.set(0, EYE, 0); body.setMode('screen'); menu(); });
    await renderer.xr.setSession(session);
    begin('vr');
  } catch (e) { $('xrnote').textContent = 'Could not start VR: ' + e.message; }
}
$('btnVR').onclick = enterVR;
$('btnScreen').onclick = () => begin('screen');
$('btnAgain').onclick = () => again();
$('btnMenu').onclick = () => menu();
addEventListener('keydown', (e) => { if (e.code === 'Escape' && state !== 'menu' && mode === 'screen') menu(); if ((e.code === 'Enter' || e.code === 'Space') && state === 'done') again(); });
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = ''; } }).catch(() => {});
if (matchMedia('(pointer: coarse)').matches) $('btnScreen').textContent = 'Play With Touch';
else $('xrnote').textContent += ' On a computer: hold W to run, Shift to sprint, drag to look.';

window.__robot = { renderer, scene, camera, dolly, yard, bolts, swing, body, begin, again, finish, menu, get state() { return state; }, get time() { return time; },
  teleport(z) { dolly.position.z += z - (camera.getWorldPosition(head).z); } };
