// Runaway Robot: you're a small robot escaping a junkyard. Pump your arms to run (faster arms, faster
// robot) down a winding chase track that's new every run: grab gold bolts, duck under pipes, climb crate
// walls hand over hand, keep your speed up for a combo, keep away from the goofy Crusher Drones and reach
// the Escape Gate. Each stage is a bit longer and busier than the last.
//
// Test flags (nothing is saved here): ?short=1 a short 120 m track with one drone, ?seed=N the same
// track every run, ?drones=0 no drones, ?pipes=0 no pipes, ?climb=0 no crate walls,
// ?ramps=0 no jump pads or slides,
// ?touch=1 / ?touch=0 the on-screen Run pad on or off, ?dev=1 the Dev panel (devpanel.js: toggles and
// tuning sliders from tune.js; B or Y opens it in VR).
//
// For the other modules (window.__robot): on(name, fn) gets 'bolt', 'combo', 'catch', 'stageStart',
// 'stageEnd', 'reset' events; track, bolts, drones, pipes, climb, combo, speed, stage are live getters.
import * as THREE from 'three';
import { buildYard, seeded } from './yard.js';
import { makeSign, makeTally, fillTiles } from './ui.js';
import { makeTrack, TRACK } from './track.js';
import { createDrones, DRONES } from './drones.js';
import { createPipes, PIPES } from './pipes.js';
import { createClimb, TOP } from './climb.js';
import { createRamps } from './ramps.js';
import { createCombo } from './combo.js';
import { DEV, TUNE } from './tune.js';
import { createDevPanel } from './devpanel.js';
import { createBolts } from './bolts.js';
import { createSwing, MAX } from './swing.js';
import { createBody } from './body.js';
import { createTouch } from './touch.js';
import { createSfx } from './sfx.js';
import { createGarage, loadWear } from './garage.js';
import { createExtras, TUNE as extrasTune } from './extras.js';
import { createMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const SHORT = Q.has('short');
const FIXED = +Q.get('seed') || 0; // ?seed=N: the same track every run; otherwise a new one each run
if (Q.get('drones') === '0') DRONES.on = false;
if (SHORT) DRONES.count = 1;
if (Q.get('pipes') === '0') TRACK.pipes = false;
if (Q.get('climb') === '0') TRACK.climbing = false;
if (Q.get('ramps') === '0') TRACK.jumpPads = TRACK.slides = false;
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

// ---------------------------------------------------------------- the track (built again for every run)
let track, yard, bolts, drones, pipes, climb, ramps, tall = 0, world = null, seed = FIXED || 7, stage = 1, youS = 0;
const combo = createCombo();
const drop = (o) => { o.parent?.remove(o); o.traverse(x => { x.geometry?.dispose(); [].concat(x.material || []).forEach(m => { m.map?.dispose(); m.dispose(); }); }); };
const spotOf = (e) => { const f = track.frame(e.s); return { m: f.m.clone(), d: f.d.clone(), n: f.n.clone(), w: track.half(e.s) * 2 }; };
function build(s) {
  if (world) { drop(yard.root); drop(world); drones.dispose(); climb.dispose(); }
  seed = s; track = makeTrack({ rnd: seeded(s), stage, length: SHORT ? 120 : 0 });
  yard = buildYard(scene, { track, seed: s });
  world = new THREE.Group(); scene.add(world);
  ramps = createRamps(world, { track });
  const pipeSpots = track.events.filter(e => e.kind === 'pipe').map(spotOf), wallSpots = track.events.filter(e => e.kind === 'climb').map(spotOf);
  bolts = createBolts(world, { rows: boltRows(seeded(s * 31 + 5)), rnd: seeded(s * 17 + 3) });
  pipes = createPipes(world, { spots: pipeSpots, width: TRACK.half * 2 });
  climb = createClimb(world, { spots: wallSpots, width: TRACK.half * 2, camera, dolly });
  drones = createDrones(world, { track, camera, sfx, stage, walls: wallSpots, ground: ramps.ground });
  drones.onCatch = carryBack;
  extras.build({ track, bolts, drones, rnd: seeded(s * 7 + 11) });
}
// bolt trails: a row of 5 every ~9 m, weaving gently across the track so they show the line to run.
// None right at a pipe or crate wall, a row along the top of every crate wall, one lane of each split.
function boltRows(rnd) {
  const rows = [], F = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() }, G = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() };
  const busy = track.events.filter(e => e.kind === 'pipe' || e.kind === 'climb');
  const long = track.events.filter(e => e.kind === 'jump' || e.kind === 'slide').map(e => e.kind === 'jump' ? [e.s - 4, e.s + 9] : [e.s - 2, e.s + 28]);
  const phase = rnd() * 6;
  for (let s = 9; s < track.length - 6; s += 8.5 + rnd() * 2) {
    if (busy.some(e => Math.abs(e.s - s) < 7 || Math.abs(e.s - (s + 5)) < 7) || long.some(([a, b]) => s + 5 > a && s < b)) continue;
    const sp = track.splits.find(e => s + 5 > e.s0 - 2 && s < e.s1 + 2);
    let lat0, lat1;
    if (sp) { const side = rnd() < 0.5 ? -1 : 1; lat0 = lat1 = side * (track.half(s) + track.island(s + 2.5)) / 2; }
    else { lat0 = Math.sin(s / 13 + phase) * 1.4; lat1 = Math.sin((s + 5) / 13 + phase) * 1.4; }
    track.frame(s, F); track.frame(s + 5, G);
    rows.push({ a: F.m.clone().addScaledVector(F.n, lat0), b: G.m.clone().addScaledVector(G.n, lat1) });
  }
  for (const e of busy) if (e.kind === 'climb') { track.frame(e.s, F); rows.push({ a: F.m.clone().addScaledVector(F.n, -1.4), b: F.m.clone().addScaledVector(F.n, 1.4), y: TOP + 0.35 }); }
  // up in the air over every jump pad's tyre heap, and down every slide's chute
  for (const e of track.events) {
    if (e.kind === 'jump') { track.frame(e.s + 1.5, F); track.frame(e.s + 5.5, G); rows.push({ a: F.m.clone().setY(1.6), b: G.m.clone().setY(1.6), y: 1.0 }); }
    if (e.kind === 'slide') { track.frame(e.s + 16, F); track.frame(e.s + 25, G); rows.push({ a: F.m.clone().setY(ramps.ground(e.s + 16)), b: G.m.clone().setY(ramps.ground(e.s + 25)), y: 1.0 }); }
  }
  return rows;
}
// a drone caught you: back you go along the track (the view is black for this moment)
function carryBack() {
  const f = track.frame(Math.max(0, youS - DRONES.back));
  camera.getWorldPosition(head); dolly.position.x += f.m.x - head.x; dolly.position.z += f.m.z - head.z; dolly.position.y = 0;
  ramps.reset(); swing.reset(); combo.lose(); rumble(0, 0.8, 120); rumble(1, 0.8, 120); emit('catch', { s: youS });
}
// little events hub for the other modules (power-ups, music, garage, dev mode)
const listeners = {};
function on(name, fn) { (listeners[name] ||= []).push(fn); }
function emit(name, data) { for (const fn of listeners[name] || []) try { fn(data); } catch (e) { console.warn(e); } }
// a pop-up sign in front of you that rises and fades (combo, stage start)
const pops = [];
function popSign(text, bg, fg, sub = '') {
  const m = makeSign(text, bg, fg, 1.4, sub); m.material.depthTest = false; m.renderOrder = 6; scene.add(m); pops.push({ m, t: 0 });
}
function updatePops(dt) {
  const fwd = dir;
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    camera.getWorldPosition(head); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    p.m.position.copy(head).addScaledVector(fwd, 2.3); p.m.position.y = head.y + 0.55 + p.t * 0.25; p.m.lookAt(head.x, p.m.position.y, head.z);
    const k = Math.min(1, p.t / 0.22); p.m.scale.setScalar(p.t < 0.22 ? 0.5 + 0.7 * (1 - (1 - k) ** 3) : 1.2 - Math.min(0.2, (p.t - 0.22) * 1.6)); // pop in, settle
    p.m.material.opacity = p.t < 1.1 ? 1 : Math.max(0, 1 - (p.t - 1.1) / 0.4);
    if (p.t > 1.5) { drop(p.m); pops.splice(i, 1); }
  }
}

// the sign at the start, and the one you see after the gate
const startSign = makeSign('PUMP YOUR ARMS!', '#1b2230', '#ffd34a', 2.2, 'Run To The Escape Gate');
startSign.position.set(0, 1.9, -5); scene.add(startSign);
let doneSign = null;

// ---------------------------------------------------------------- state
let state = 'menu', mode = 'screen', time = 0, started = false;
const head = new THREE.Vector3(), dir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const rF = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() };
const hp = [new THREE.Vector3(), new THREE.Vector3()], hw = [new THREE.Vector3(), new THREE.Vector3()];

function reset() {
  dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
  yaw = 0; pitch = -0.05; aim();
  if (state !== 'menu') build(FIXED || (Math.random() * 1e9) | 0);
  swing.reset(); bolts.reset(); drones.reset(); pipes.reset(); extras.reset(); climb.reset(); ramps.reset(); combo.reset(); tall = 0; body.setBolts(0);
  time = 0; started = false; youS = 0; emit('reset', { stage });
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
  state = 'run'; stageStart();
}
function stageStart() { popSign(`STAGE ${stage}`, '#1b2230', '#5ff2ff', 'Escape The Junkyard!'); emit('stageStart', { stage, length: track.length }); }
function finish() {
  if (state !== 'run') return;
  garage.bank(bolts.count); if (mode === 'vr') setTimeout(() => { if (state === 'done') openGarage(); }, 2500);
  state = 'done'; swing.reset(); drones.stop(); sfx.escape(); music.sting('finish'); extras.stop();
  rumble(0, 0.6, 200); rumble(1, 0.6, 200);
  const t = clockText(time), stats = [['Time', t, '#5ff2ff'], ['Bolts', bolts.count, '#ffd34a'], ['Best Combo', 'x' + combo.best, '#ff9a4a'], ['Full Rows', `${bolts.rowsDone}/${bolts.rows}`, '#5aff8a']];
  doneSign = makeTally(`STAGE ${stage} CLEAR!`, stats, mode === 'vr' ? 'Pull Trigger For Next Stage' : '');
  emit('stageEnd', { stage, time, bolts: bolts.count, rows: bolts.rowsDone, bestCombo: combo.best, catches: drones.catches });
  camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
  doneSign.position.copy(head).addScaledVector(dir, 3); doneSign.position.y = head.y + 0.2; doneSign.lookAt(head.x, doneSign.position.y, head.z);
  scene.add(doneSign);
  fillTiles($('doneStats'), stats); $('doneMore').textContent = extras.finish(time, doneSign).replace(/^ +· +/, ''); $('doneTitle').textContent = `Stage ${stage} Clear!`;
  for (const c of doneSign.children) c.position.y = -1.2; // the ghost's sign hangs under the board
  if (mode === 'screen') setTimeout(() => { if (state === 'done') $('done').style.display = 'flex'; }, 900);
}
function again() { stage++; state = 'run'; reset(); sfx.go(); stageStart(); }
function menu() { garage.close(); bank(); state = 'menu'; reset(); sfx.hum(0); touch.show(false); $('hud').style.display = 'none'; $('start').style.display = 'flex'; }
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function rumble(i, s, ms) { const a = body.sourceFor(i)?.gamepad?.hapticActuators?.[0]; if (a) try { a.pulse(s, ms); } catch (e) {} }

// controllers: trigger to run again after the gate
for (let i = 0; i < 2; i++) { const c = renderer.xr.getController(i); dolly.add(c); c.addEventListener('select', () => { if (state === 'done' && !dev?.busy) again(); }); }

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
  if (dev?.update(dt)) { body.update(dt, 0, 0); renderer.render(scene, camera); return; } // the Dev panel pauses the game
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
    // climbing (VR): squeezing a rung holds you; then arm moves climb instead of run
    if (mode === 'vr' && climb.holding) speed = 0;
    // jump pads and slides: in the air, or on a chute, you go along the track by yourself
    camera.getWorldPosition(head);
    const was = youS, rp = ramps.update(dt, youS, track.project(head, youS).lat, speed);
    if (rp.ev === 'jump') { sfx.bonk(); sfx.whoosh(); rumble(0, 0.8, 120); rumble(1, 0.8, 120); }
    else if (rp.ev === 'land') { sfx.step(3); rumble(0, 0.6, 70); rumble(1, 0.6, 70); }
    else if (rp.ev === 'slide') { sfx.whoosh(); rumble(0, 0.4, 200); rumble(1, 0.4, 200); }
    if (rp.along) { speed = rp.speed; track.frame(youS, rF); dolly.position.addScaledVector(rF.d, speed * dt); }
    else {
      // run where your head looks
      camera.getWorldDirection(dir); dir.y = 0;
      if (dir.lengthSq() > 1e-4) dolly.position.addScaledVector(dir.normalize(), speed * dt);
    }
    // stay on the track: junk walls, islands, the start wall
    camera.getWorldPosition(head);
    let hx = head.x, hz = head.z; youS = track.collide(head, 0.5, youS).s; dolly.position.x += head.x - hx; dolly.position.z += head.z - hz;
    // the tyre heap after a jump pad stops you unless you jumped
    const stopAt = ramps.block(youS, was);
    if (stopAt >= 0) { track.frame(stopAt, rF); const d = stopAt - youS; dolly.position.addScaledVector(rF.d, d); youS = stopAt; if (Math.abs(d) > 0.02 && speed > 2) { sfx.bonk(); swing.reset(); } }
    if (!climb.active) dolly.position.y = ramps.height;
    // low pipes: duck under them (in the headset they sit at 4/5 of your own standing eye height)
    if (mode === 'vr') { tall = Math.max(tall - dt * 0.02, head.y - dolly.position.y); pipes.setClear(Math.max(0.7, Math.min(1.45, tall * PIPES.clear))); } else pipes.setClear(PIPE);
    hx = head.x; hz = head.z; const hit = pipes.update(dt, head); dolly.position.x += head.x - hx; dolly.position.z += head.z - hz;
    if (hit === 'bonk') { sfx.bonk(); music.duck(); swing.reset(); rumble(0, 0.9, 90); rumble(1, 0.9, 90); } else if (hit === 'whoosh') { sfx.whoosh(); rumble(0, 0.3, 40); rumble(1, 0.3, 40); }
    // crate walls: climb hand over hand (VR) or keep running into them (screen)
    const grab = [0, 1].map(i => { const gp = body.sourceFor(i)?.gamepad; return !!gp && ((gp.buttons[1]?.value || 0) > 0.4 || (gp.buttons[0]?.value || 0) > 0.6); });
    const hl = mode === 'vr' ? [0, 1].map(i => body.gripPos(i, hp[i])) : [], hwd = mode === 'vr' ? [0, 1].map(i => body.gripWorld(i, hw[i])) : [];
    hx = head.x; hz = head.z;
    const cev = climb.update(dt, head, { vr: mode === 'vr', grabbing: grab, handLocal: hl, handWorld: hwd, push: speed / MAX });
    dolly.position.x += head.x - hx; dolly.position.z += head.z - hz;
    if (cev === 'grab') { sfx.step(2); rumble(climb.i, 0.5, 40); }
    else if (cev === 'hop') { sfx.whoosh(); rumble(0, 0.6, 80); rumble(1, 0.6, 80); camera.getWorldPosition(head); gotBolts(bolts.grabAround(head.setY(TOP + 0.35), 2)); }
    camera.getWorldPosition(head);
    extras.update(dt, head, mode === 'vr' ? hwd : [], time, started);
    drones.update(dt, head, started);
    // the combo: keep your speed up (climbing and hopping count as keeping it up)
    const cmb = combo.update(dt, climb.climbing ? MAX : speed);
    if (cmb === 'up') { sfx.row(); popSign(`COMBO x${combo.mult}!`, '#ff7a1a', '#ffffff', 'Keep Running!'); rumble(0, 0.7, 120); rumble(1, 0.7, 120); emit('combo', { mult: combo.mult }); body.setBolts(bolts.count, combo.mult); }
    else if (cmb === 'lost') { emit('combo', { mult: 1 }); body.setBolts(bolts.count, 1); }
    gotBolts(bolts.update(dt, head, hwd, camera, combo.mult));
    startSign.visible = youS <= 10 && !pops.length; // the stage pop-up first, then the start sign
    if (youS > track.length - 0.3) finish();
  } else { camera.getWorldPosition(head); bolts.update(dt, head.setY(-9), [], camera); camera.getWorldPosition(head); drones.update(dt, head, false); }
  yard.update(elapsed, youS); garage.update(dt); updatePops(dt); speedNow = speed;
  body.update(dt, state === 'run' ? swing.step : 0, speed);
  music.update(dt, { state: state === 'garage' ? 'done' : state, started, speed }); // calm music in the Garage
  if (mode === 'screen' && state !== 'menu') hud();
  renderer.render(scene, camera);
}
let stepT = 1, hudKey = '', speedNow = 0;
function gotBolts(list) {
  for (const g of list) {
    sfx.bolt(g.k); body.setBolts(bolts.count, combo.mult); emit('bolt', { count: bolts.count, got: g.got, row: g.row, mult: combo.mult });
    if (g.row) { sfx.row(); rumble(0, 1, 260); rumble(1, 1, 260); flashRow(); } else { rumble(0, 0.5, 50); rumble(1, 0.5, 50); }
  }
}
function flashRow() { if (mode !== 'screen') return; const e = $('bolts'); e.classList.remove('bonus'); void e.offsetWidth; e.classList.add('bonus'); }
function hud() {
  const k = `${bolts.count}|${Math.floor(time)}|${swing.step}|${combo.mult}|${Math.round(combo.fill * 10)}`; if (k === hudKey) return; hudKey = k;
  $('boltsN').textContent = bolts.count; $('time').innerHTML = `<small>Stage ${stage}</small>${clockText(time)}`;
  const c = $('combo'); if (c) { c.textContent = `Combo x${combo.mult}`; c.style.setProperty('--fill', combo.fill); c.classList.toggle('hot', combo.mult > 1); }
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
const garage = createGarage({ renderer, scene, camera, dolly, body, sfx, rumble, onRun: () => { garage.close(); if (garageFrom === 'done') stage++; begin(mode); }, onMenu: () => menu() });
let garageFrom = 'menu'; // RUN! after a cleared stage goes on to the next one
function openGarage() { if (state === 'run' || state === 'garage') return; garageFrom = state; sfx.start(); state = 'garage'; ['start', 'done', 'hud'].forEach(id => { $(id).style.display = 'none'; }); touch.show(false); garage.open(mode); }
$('btnGarage').onclick = $('btnGarage2').onclick = () => openGarage();
const bank = () => { $('bankN').textContent = garage.bolts; }; bank(); // the bolt bank on the menu's Garage button
addEventListener('keydown', (e) => { if (e.code === 'Escape' && state !== 'menu' && mode === 'screen') menu(); if ((e.code === 'Enter' || e.code === 'Space') && state === 'done') again(); if (e.code === 'KeyM') music.toggle(); });
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = ''; } }).catch(() => {});
if (matchMedia('(pointer: coarse)').matches) $('btnScreen').textContent = 'Play With Touch';
else $('xrnote').insertAdjacentHTML('beforeend', '<br>On a computer: hold <kbd>W</kbd> to run, <kbd>Shift</kbd> to sprint, <kbd>C</kbd> to duck, drag to look.');

const dev = DEV ? createDevPanel({ renderer, scene, camera, source: (i) => body.sourceFor(i), again: () => state === 'menu' ? begin('screen') : again() }) : null;
build(seed);
window.__robot = { renderer, scene, camera, dolly, swing, body, combo, begin, again, finish, menu, on, emit,
  get state() { return state; }, get time() { return time; }, get stage() { return stage; }, get speed() { return speedNow; }, get s() { return youS; },
  get track() { return track; }, get yard() { return yard; }, get bolts() { return bolts; }, get drones() { return drones; }, get pipes() { return pipes; }, get climb() { return climb; },
  face(a) { yaw = a; aim(); }, // turn to a heading on a screen (tests)
  // jump to s = -z along the track, facing along it (smoke tests jump to just before the gate this way)
  teleport(z) { const f = track.frame(-z); camera.getWorldPosition(head); dolly.position.x += f.m.x - head.x; dolly.position.z += f.m.z - head.z; youS = -z; yaw = Math.atan2(-f.d.x, -f.d.z); aim(); } };
Object.assign(window.__robot, { tune: TUNE, dev }); // live tuning groups (tune.js) and the Dev panel (?dev=1)
Object.assign(window.__robot, { garage, openGarage }); // the Garage (garage.js)
Object.assign(window.__robot, { extras }); Object.assign(window.__robot.tune ||= {}, extrasTune);
// chase music (music.js): its live knobs go to the dev panel as tune.music
Object.assign(window.__robot, { music }); (window.__robot.tune ??= {}).music = music.tune;
Object.defineProperty(window.__robot, "ramps", { get: () => ramps });
