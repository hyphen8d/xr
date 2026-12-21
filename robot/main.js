// Runaway Robot: you're a small robot escaping a junkyard. Pump your arms to run (faster arms, faster
// robot), find your way through a junk maze that's new every run, grab gold bolts, keep away from the
// goofy Crusher Drones, duck under low pipes and reach the Escape Gate. Climbing and saves come next (see the README).
//
// Test flags (nothing is saved yet): ?short=1 a small 3 x 3 maze, ?seed=N the same maze every run,
// ?drones=0 no drones, ?pipes=0 no pipes, ?touch=1 / ?touch=0 the on-screen Run pad on or off.
import * as THREE from 'three';
import { buildYard, makeSign, seeded } from './yard.js';
import { makeMaze } from './maze.js';
import { createDrones } from './drones.js';
import { createPipes } from './pipes.js';
import { createBolts } from './bolts.js';
import { createSwing } from './swing.js';
import { createBody } from './body.js';
import { createTouch } from './touch.js';
import { createSfx } from './sfx.js';
import { createGarage, loadWear } from './garage.js';
import { createExtras, TUNE as extrasTune } from './extras.js';
import { createMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const SIZE = Q.has('short') ? { W: 3, H: 3 } : { W: 7, H: 8 }; // maze cells across and deep (W stays odd: the start is the middle)
const FIXED = +Q.get('seed') || 0; // ?seed=N: the same maze every run; otherwise a new one each run
const DRONES = Q.get('drones') === '0' ? 0 : Q.has('short') ? 1 : 2;
const EYE = 1.3, DUCK = 0.72, PIPE = 1.0; // a small robot's eye height on a screen, ducking, and the pipes' clearance there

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

const swing = createSwing();
const body = createBody({ renderer, dolly, camera, wear: loadWear() });
const sfx = createSfx();
const music = createMusic(() => sfx.ctx);
const touch = createTouch({
  look: {
    drag(dx, dy) { if (mode === 'screen') { yaw -= dx * 0.005; pitch = Math.max(-0.9, Math.min(0.7, pitch - dy * 0.004)); aim(); } },
    turn(x) { padTurn = x; },
  },
});
let padTurn = 0;
const extras = createExtras(scene, { camera, sfx, body, rumble }); // power-ups, near misses, best-run ghost

// ---------------------------------------------------------------- the maze (built again for every run)
let maze, yard, bolts, drones, pipes, tall = 0, world = null, seed = FIXED || 7;
const drop = (o) => { o.parent?.remove(o); o.traverse(x => { x.geometry?.dispose(); [].concat(x.material || []).forEach(m => { m.map?.dispose(); m.dispose(); }); }); };
function build(s) {
  if (world) { drop(yard.root); drop(world); drones.dispose(); }
  seed = s; maze = makeMaze({ ...SIZE, C: 7, rnd: seeded(s) });
  yard = buildYard(scene, { maze, seed: s });
  world = new THREE.Group(); scene.add(world);
  bolts = createBolts(world, { rows: boltRows(seeded(s * 31 + 5)), rnd: seeded(s * 17 + 3) });
  drones = createDrones(world, { maze, camera, count: DRONES, delays: Q.has('short') ? [6] : [5, 16], sfx });
  drones.onCatch = carryBack;
  pipes = createPipes(world, { maze, rnd: seeded(s * 13 + 1), on: Q.get('pipes') !== '0' });
  extras.build({ maze, bolts, drones, rnd: seeded(s * 7 + 11) });
}
// a row of 5 bolts along every other step of the way out, and one tucked into every dead end
function boltRows(rnd) {
  const rows = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 1; k < maze.path.length; k += 2) {
    maze.center(maze.path[k - 1], a); maze.center(maze.path[k], b); d.subVectors(b, a).normalize(); n.set(-d.z, 0, d.x).multiplyScalar((rnd() - 0.5) * 1.8);
    rows.push({ a: a.clone().addScaledVector(d, 1.3).add(n), b: b.clone().addScaledVector(d, -1.3).add(n) });
  }
  const DIR = { 1: [0, -1], 2: [1, 0], 4: [0, 1], 8: [-1, 0] };
  for (const c of maze.deadEnds) {
    const [dx, dz] = DIR[[1, 2, 4, 8].find(x => maze.open[c] & x)]; maze.center(c, a);
    rows.push({ a: a.clone().add(n.set(dx * 2.6, 0, dz * 2.6)), b: a.clone().add(n.set(-dx * 1.8, 0, -dz * 1.8)) });
  }
  return rows;
}
// a drone caught you: drop back to the cell you came from (the view is black for this moment)
let trail = [];
function carryBack() {
  if (trail.length > 1) trail.pop();
  const to = maze.center(trail[trail.length - 1] ?? maze.start, new THREE.Vector3());
  camera.getWorldPosition(head); dolly.position.x += to.x - head.x; dolly.position.z += to.z - head.z;
  swing.reset(); rumble(0, 0.8, 120); rumble(1, 0.8, 120);
}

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
  if (!FIXED && state !== 'menu') build((Math.random() * 1e9) | 0);
  swing.reset(); bolts.reset(); drones.reset(); pipes.reset(); extras.reset(); tall = 0; body.setBolts(0);
  time = 0; started = false; trail = [maze.start];
  if (doneSign) { scene.remove(doneSign); doneSign = null; }
  startSign.visible = true;
  $('done').style.display = 'none';
}
function begin(m) {
  mode = m; sfx.start(); state = 'run'; reset();
  body.setMode(m);
  $('start').style.display = 'none';
  $('hud').style.display = m === 'screen' ? 'flex' : 'none';
  touch.show(m === 'screen' && (Q.get('touch') === '1' || (Q.get('touch') !== '0' && matchMedia('(pointer: coarse)').matches)));
  state = 'run';
}
function finish() {
  if (state !== 'run') return;
  garage.bank(bolts.count); if (mode === 'vr') setTimeout(() => { if (state === 'done') openGarage(); }, 2500);
  state = 'done'; swing.reset(); drones.stop(); sfx.escape(); music.sting('finish'); extras.stop();
  rumble(0, 0.6, 200); rumble(1, 0.6, 200);
  const t = clockText(time), sub = `Time ${t}  ·  Bolts ${bolts.count}  ·  Full Rows ${bolts.rowsDone} / ${bolts.rows}`;
  doneSign = makeSign('YOU ESCAPED!', '#1b2230', '#5aff8a', 2.6, mode === 'vr' ? sub + '  ·  Pull Trigger To Run Again' : sub);
  camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  doneSign.position.copy(head).addScaledVector(dir, 3); doneSign.position.y = head.y + 0.2; doneSign.lookAt(head.x, doneSign.position.y, head.z);
  scene.add(doneSign);
  $('doneStats').textContent = sub + '  ·  ' + extras.finish(time, doneSign);
  if (mode === 'screen') setTimeout(() => { if (state === 'done') $('done').style.display = 'flex'; }, 900);
}
function again() { state = 'run'; reset(); sfx.go(); }
function menu() { garage.close(); state = 'menu'; reset(); sfx.hum(0); touch.show(false); $('hud').style.display = 'none'; $('start').style.display = 'flex'; }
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
  yard.update(elapsed); garage.update(dt);
  let speed = 0;
  if (state === 'run') {
    if (mode === 'vr') {
      snapTurn();
      const hands = [0, 1].map(i => body.gripPos(i, hp[i]));
      speed = swing.update(dt, hands, camera.position, (i) => { sfx.step(swing.speed); rumble(i, 0.12 + swing.speed * 0.02, 22); });
    } else {
      camera.position.y += ((touch.duck() ? DUCK : EYE) - camera.position.y) * Math.min(1, dt * 12);
      swing.setManual(touch.speed());
      speed = swing.update(dt);
      yaw -= (padTurn + touch.keyTurn()) * 1.8 * dt; aim();
      if (speed > 0.3) { stepT -= dt * (1.4 + speed * 0.25); if (stepT <= 0) { stepT = 1; sfx.step(speed); } }
    }
    speed = extras.speed(speed);
    if (speed > 0.4 && !started) { started = true; sfx.go(); music.sting('start'); }
    if (started) time += dt;
    // run where your head looks
    camera.getWorldDirection(dir); dir.y = 0;
    if (dir.lengthSq() > 1e-4) dolly.position.addScaledVector(dir.normalize(), speed * dt);
    // stay out of the junk walls
    camera.getWorldPosition(head);
    const hx = head.x, hz = head.z; maze.collide(head); dolly.position.x += head.x - hx; dolly.position.z += head.z - hz;
    // low pipes: duck under them (in the headset they sit at 4/5 of your own standing eye height)
    if (mode === 'vr') { tall = Math.max(tall - dt * 0.02, head.y); pipes.setClear(Math.max(0.7, Math.min(1.45, tall * 0.8))); } else pipes.setClear(PIPE);
    const px = head.x, pz = head.z, hit = pipes.update(dt, head); dolly.position.x += head.x - px; dolly.position.z += head.z - pz;
    if (hit === 'bonk') { sfx.bonk(); music.duck(); swing.reset(); rumble(0, 0.9, 90); rumble(1, 0.9, 90); } else if (hit === 'whoosh') { sfx.whoosh(); rumble(0, 0.3, 40); rumble(1, 0.3, 40); }
    const cell = maze.cellAt(head.x, head.z); if (cell >= 0 && cell !== trail[trail.length - 1]) trail.push(cell);
    const hands = mode === 'vr' ? [0, 1].map(i => body.gripWorld(i, hw[i])) : [];
    extras.update(dt, head, hands, time, started);
    drones.update(dt, head, started);
    for (const g of bolts.update(dt, head, hands, camera)) {
      sfx.bolt(g.k); body.setBolts(bolts.count);
      if (g.row) { sfx.row(); rumble(0, 1, 260); rumble(1, 1, 260); flashRow(); } else { rumble(0, 0.5, 50); rumble(1, 0.5, 50); }
    }
    if (trail.length > 2) startSign.visible = false; // (and it stays hidden after a drone carries you back)
    if (head.z < maze.gate.z + 0.3) finish();
  } else { bolts.update(dt, { x: 1e9, z: 1e9 }, [], camera); camera.getWorldPosition(head); drones.update(dt, head, false); }
  body.update(dt, state === 'run' ? swing.step : 0, speed);
  music.update(dt, { state: state === 'garage' ? 'done' : state, started, speed }); // calm music in the Garage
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
// the Garage (garage.js): spend bolts on paint, stripes, antennas, stickers and parts; RUN! starts a run
const garage = createGarage({ renderer, scene, camera, dolly, body, sfx, rumble, onRun: () => { garage.close(); begin(mode); }, onMenu: () => menu() });
function openGarage() { if (state === 'run') return; sfx.start(); state = 'garage'; ['start', 'done', 'hud'].forEach(id => { $(id).style.display = 'none'; }); touch.show(false); garage.open(mode); }
$('btnGarage').onclick = $('btnGarage2').onclick = () => openGarage();
addEventListener('keydown', (e) => { if (e.code === 'Escape' && state !== 'menu' && mode === 'screen') menu(); if ((e.code === 'Enter' || e.code === 'Space') && state === 'done') again(); if (e.code === 'KeyM') music.toggle(); });
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = ''; } }).catch(() => {});
if (matchMedia('(pointer: coarse)').matches) $('btnScreen').textContent = 'Play With Touch';
else $('xrnote').textContent += ' On a computer: hold W to run, Shift to sprint, C to duck, drag to look.';

build(seed);
window.__robot = { renderer, scene, camera, dolly, swing, body, begin, again, finish, menu, get state() { return state; }, get time() { return time; },
  get maze() { return maze; }, get yard() { return yard; }, get bolts() { return bolts; }, get drones() { return drones; }, get pipes() { return pipes; },
  face(a) { yaw = a; aim(); }, // turn to a heading on a screen (tests)
  // to (gate x, z): smoke tests jump to just before the gate this way
  teleport(z) { camera.getWorldPosition(head); dolly.position.z += z - head.z; dolly.position.x += maze.gate.x - head.x; } };
Object.assign(window.__robot, { garage, openGarage }); // the Garage (garage.js)
Object.assign(window.__robot, { extras }); Object.assign(window.__robot.tune ||= {}, extrasTune);
// chase music (music.js): its live knobs go to the dev panel as tune.music
Object.assign(window.__robot, { music }); (window.__robot.tune ??= {}).music = music.tune;
