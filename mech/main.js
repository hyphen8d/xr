// Mech Garage: build your own mech at a workbench, then (with pilot.js) climb in and take it to the Test Yard.
// VR first (Quest 3S, seated or standing), iPad touch works too.
//
// In the headset: point and pull the trigger at a part in a tray and it flies onto the mech; pull the trigger at a
// part on the mech to take it off. Or squeeze the grip near a part to pick it up and bring it to the mech: it clicks
// on when you let go near its spot. Squeeze near the turntable edge to turn it. Bay ◀ ▶ switch between 6 saved mechs.
// On a touch screen: tap parts and buttons, drag to turn the turntable.
//
// Test flags (never saved): ?bay=N start in bay N, ?yard=1 straight to the Test Yard (when pilot.js is in).
import * as THREE from 'three';
import { MechAudio } from './audio.js';
import { buildGarage } from './garage.js';
import { createBuild } from './build.js';
import { assembleMech, DEFAULT_PARTS, DEFAULT_PAINT } from './parts.js';
import { Save } from './save.js';
import { createPilot } from './pilot.js';
import { createHaptics } from '../stomp/haptics.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TEST = Q.has('bay') || Q.has('yard') || Q.has('parts');
if (TEST) Save.off();
const BAYS = 6;

// Other Mech Garage modules plug in here with one line each, so this file stays small:
//   audio.js:  ext.audio = MechAudio      (init(camera), play(name, { at }), music(name))
//   pilot.js:  ext.createPilot = createPilot
const ext = { audio: null, createPilot: null };
ext.createPilot = createPilot;

// ---------------------------------------------------------------- renderer, scene, the player rig
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.03, 200);
const player = new THREE.Group(); player.name = 'player'; player.add(camera); scene.add(player);
const SCREEN_EYE = new THREE.Vector3(0, 1.28, 0.12);
function screenView() { camera.position.copy(SCREEN_EYE); camera.lookAt(0, 0.88, -0.72); }
screenView();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- saved garage: 6 bays, one mech each
const saved = Save.json('garage', null);
const garage = saved && Array.isArray(saved.mechs) ? saved : { bay: 0, mechs: [] };
while (garage.mechs.length < BAYS) garage.mechs.push(null);
if (Q.has('bay')) garage.bay = Math.max(0, Math.min(BAYS - 1, (+Q.get('bay') || 1) - 1));
const mechIn = (i) => garage.mechs[i] || { parts: { ...DEFAULT_PARTS }, paint: { ...DEFAULT_PAINT }, name: `Mech ${i + 1}` };

// ---------------------------------------------------------------- the room and the bench
const room = buildGarage(scene, renderer);
const sfx = (name, at) => { if (ext.audio) ext.audio.play(name, at ? { at } : undefined); };
// sound (audio.js): saved levels load here; ext.setLevels changes and remembers them
ext.audio = MechAudio; MechAudio.setLevels(Save.json('levels', {}) || {});
ext.setLevels = (l) => { MechAudio.setLevels(l); Save.set('levels', MechAudio.getLevels()); };
const hands = [0, 1].map(() => ({ src: null, pos: new THREE.Vector3() }));
const haptics = createHaptics(hands);
const buzz = (hand, s, ms) => { if (hand == null) hands.forEach(h => haptics.pulse(h, s, ms)); else haptics.pulse(hands[hand], s, ms); };
const build = createBuild({ scene, room, sfx, buzz, onChange });
build.setMech(mechIn(garage.bay));
let screenKey = '';
function showBay() { room.setBayMech(assembleMech(build.mech.parts, build.mech.paint)); screenKey = ''; }
showBay();

function onChange(mech, what) {
  if (what === 'part') { garage.mechs[garage.bay] = JSON.parse(JSON.stringify(mech)); Save.set('garage', garage); showBay(); }
  else if (what === 'prev' || what === 'next') {
    garage.bay = (garage.bay + (what === 'next' ? 1 : BAYS - 1)) % BAYS; Save.set('garage', garage);
    build.setMech(mechIn(garage.bay)); showBay();
  } else if (what === 'launch') launch();
}

// ---------------------------------------------------------------- Launch: into the cockpit (pilot.js), back with onExit
let pilot = null, flash = 0;
function makePilot() {
  if (pilot || !ext.createPilot) return pilot;
  pilot = ext.createPilot({ THREE, renderer, scene, camera, player, haptics, audio: ext.audio,
    onExit: () => { room.root.visible = true; player.position.set(0, 0, 0); player.rotation.set(0, 0, 0); if (!renderer.xr.isPresenting) screenView(); if (ext.audio) ext.audio.music('garage'); },
    onBolts: (n) => Save.add('bolts', n) });
  return pilot;
}
function launch() {
  if (!makePilot()) { flash = 2.5; return; }
  room.root.visible = false;
  pilot.dropIn({ mesh: build.model, parts: { ...build.mech.parts, name: build.mech.name, paint: { ...build.mech.paint } } });
}

// ---------------------------------------------------------------- VR hands: armoured gauntlets, a pointer ray each
const ray = new THREE.Raycaster();
const gauntletMat = new THREE.MeshStandardMaterial({ color: 0x8c939a, metalness: 0.6, roughness: 0.45 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.8, roughness: 0.4 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xe0702a, metalness: 0.4, roughness: 0.5 });
function gauntlet(left) {
  const g = new THREE.Group(), s = left ? 1 : -1, fingers = [];
  const box = (m, w, h, d, x, y, z, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; };
  box(gauntletMat, 0.075, 0.03, 0.09, 0, 0, 0.01); box(trimMat, 0.077, 0.008, 0.06, 0, 0.018, 0.02);
  box(darkMat, 0.06, 0.05, 0.08, 0, -0.005, 0.09); box(gauntletMat, 0.066, 0.055, 0.05, 0, 0, 0.11);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(); f.position.set(-0.027 + i * 0.018, 0, -0.035); g.add(f);
    box(darkMat, 0.014, 0.016, 0.03, 0, 0, -0.015, f); const tip = new THREE.Group(); tip.position.z = -0.03; f.add(tip); box(gauntletMat, 0.015, 0.017, 0.026, 0, 0, -0.013, tip);
    fingers.push([f, tip]);
  }
  const th = new THREE.Group(); th.position.set(s * 0.04, -0.006, 0.0); th.rotation.y = s * 0.7; g.add(th); box(gauntletMat, 0.016, 0.018, 0.04, 0, 0, -0.02, th);
  g.rotation.x = -0.5;
  g.userData.curl = (k) => { for (const [f, tip] of fingers) { f.rotation.x = -k * 1.2; tip.rotation.x = -k * 1.1; } th.rotation.x = -k * 0.6; };
  return g;
}
const ctrls = [0, 1].map((i) => {
  const c = renderer.xr.getController(i); player.add(c);
  const grip = renderer.xr.getControllerGrip(i); player.add(grip);
  const glove = gauntlet(i === 0); glove.visible = false; grip.add(glove);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0x9fefff, transparent: true, opacity: 0.55 }));
  line.visible = false; c.add(line);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9fefff, toneMapped: false })); dot.visible = false; scene.add(dot);
  const st = { c, grip, glove, line, dot, squeeze: 0, hit: null, handed: i === 0 ? 'left' : 'right' };
  c.addEventListener('connected', (e) => { hands[i].src = e.data; st.handed = e.data.handedness; glove.visible = !e.data.hand; });
  c.addEventListener('disconnected', () => { hands[i].src = null; glove.visible = false; });
  c.addEventListener('selectstart', () => { if (pilot && pilot.active) return; build.tap(st.hit); });
  c.addEventListener('squeezestart', () => { if (pilot && pilot.active) return; st.squeeze = 1; grip.getWorldPosition(hands[i].pos); build.grab(i, gripPoint(st, hands[i].pos)); });
  c.addEventListener('squeezeend', () => { st.squeeze = 0; build.release(i); });
  return st;
});
// the grab point is a little in front of the palm, where the fingers close
function gripPoint(st, out) { return st.grip.localToWorld(out.set(0, -0.02, -0.05)); }
let hover = '';
function vrPointing() {
  hover = '';
  for (const st of ctrls) {
    st.glove.userData.curl(st.squeeze ? 1 : 0.15);
    ray.setFromXRController(st.c);
    const hit = build.holding(ctrls.indexOf(st)) ? null : build.pick(ray);
    st.hit = hit; st.line.visible = true;
    const len = hit ? hit.point.distanceTo(ray.ray.origin) : 1.2;
    st.line.scale.z = len; st.dot.visible = !!hit; if (hit) st.dot.position.copy(hit.point);
    if (hit && hit.kind === 'tray') hover = hit.item.name;
  }
}

// ---------------------------------------------------------------- touch (iPad) and mouse: tap = trigger, drag = turn the turntable
let drag = null;
const screenRay = (e) => { const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera); return ray; };
renderer.domElement.addEventListener('pointerdown', (e) => { if (renderer.xr.isPresenting || (pilot && pilot.active)) return; drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting || (pilot && pilot.active)) return;
  if (drag) { const dx = e.clientX - drag.x; drag.moved += Math.abs(dx); drag.x = e.clientX; build.spinBy(dx * 0.012); }
  else if (e.pointerType === 'mouse') { const h = build.pick(screenRay(e)); hover = h && h.kind === 'tray' ? h.item.name : ''; renderer.domElement.style.cursor = h && h.kind !== 'turntable' ? 'pointer' : 'grab'; }
});
addEventListener('pointerup', (e) => { if (drag && drag.moved < 10) build.tap(build.pick(screenRay(e))); drag = null; });

// ---------------------------------------------------------------- start buttons
function start() { if (ext.audio) { ext.audio.init(camera); ext.audio.music('garage'); } }
async function enterVR() {
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    session.addEventListener('end', () => { screenView(); $('start').style.display = 'flex'; });
    await renderer.xr.setSession(session);
    camera.position.set(0, 0, 0); $('start').style.display = 'none'; start(); if (Q.has('yard')) launch();
  } catch (e) { $('xrnote').textContent = 'Could not start VR: ' + e.message; }
}
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = 'Sit or stand. The bench is right in front of you.'; } }).catch(() => {});
$('btnVR').onclick = enterVR;
$('btnScreen').onclick = () => { $('start').style.display = 'none'; screenView(); start(); if (Q.has('yard')) launch(); };

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer(); timer.connect(document);
function loop() {
  timer.update(); const dt = Math.min(0.05, timer.getDelta()), t = timer.getElapsed();
  haptics.update();
  if (pilot && pilot.active) { for (const st of ctrls) st.glove.visible = st.line.visible = st.dot.visible = false; pilot.update(dt, t); renderer.render(scene, camera); return; } // pilot.js draws its own mech arms on the grips
  const vr = renderer.xr.isPresenting;
  if (vr) { ctrls.forEach((st, i) => { gripPoint(st, hands[i].pos); st.glove.visible = !!hands[i].src && !hands[i].src.hand; }); vrPointing(); }
  else for (const st of ctrls) { st.line.visible = false; st.dot.visible = false; }
  build.update(dt, hands);
  room.update(t);
  if (flash > 0) flash -= dt;
  const text = flash > 0 ? 'Test Yard Coming Soon' : build.heldName() || hover || build.mech.name;
  const key = garage.bay + '|' + text;
  if (key !== screenKey) { screenKey = key; build.drawScreen(garage.bay, BAYS, text); }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(loop);

window.__mech = { renderer, scene, camera, player, room, build, garage, Save, ext, launch, get pilot() { return pilot; }, state: () => (pilot && pilot.active ? 'pilot' : 'garage') };
document.body.classList.add('ready');
