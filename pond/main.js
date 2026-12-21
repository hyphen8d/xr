// Blossom Pond: a calm breathing garden. You sit or stand on a little wooden deck in a Japanese shrine
// garden and a soft light leads you through the breathing exercise you pick. No moving around and
// no camera motion: the garden comes to you. The daily streak, koi and streak rewards make it a gentle game.
//
// Test flags (never saved): ?streak=N pretend an N day streak, ?koi=N pretend N sessions this month,
// ?unlock=1 every streak reward and a full pond, ?min=N pretend N minutes, ?season=night start at night,
// ?fast=1 one-breath sessions, ?rain=1 start with rain, ?hour=N pretend the clock says N o'clock (Auto Day/Night),
// ?lantern=1 the Gratitude Lantern right after you start, ?phone=1 / ?phone=0 phone touch sheet on or off (phone.js).
// Test tools (saved, see dev.js): ?dev=1 shows a Tools button with Unlock All and Reset Progress.
import * as THREE from 'three';
import { buildGarden } from './scene.js';
import { createGuide } from './guide.js';
import { createPanel } from './panel.js';
import { createAudio } from './audio.js';
import { Save } from './save.js';
import { createDev } from './dev.js';
import { createSpots } from './spots.js';
import { createBreathWorld } from './breathworld.js';
import { createLantern } from './lantern.js';
import { createHands } from './hands.js';
import { hideLoader } from './brand.js';
import { createRain } from './rain.js';
import { isNight } from './daynight.js';
import { phonePanel, PHONE, awake, breathPulse } from './phone.js';
import { createEyes } from './eyes.js';
import { createResume } from './resume.js';
import { createStats } from './stats.js';
import { createCritters } from './critters.js';
import { EXERCISES, PLACES, EXTRAS, TRACKS, LENGTHS, loadProgress, loadPrefs, savePrefs } from './progress.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TEST = Q.has('min') || Q.has('unlock') || Q.has('season') || Q.has('fast') || Q.has('streak') || Q.has('koi') || Q.has('rain') || Q.has('hour') || Q.has('lantern') || Q.has('phone') || Q.has('stats');
if (TEST) Save.off();
const EYE = 1.45; // screen-mode eye height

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
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 400);
const dolly = new THREE.Group(); dolly.add(camera); scene.add(dolly);
camera.position.set(0, EYE, 0);
let yaw = 0, pitch = 0.08;
const aimCamera = () => camera.rotation.set(pitch, yaw, 0, 'YXZ');
aimCamera();

const prefs = loadPrefs();
const dev = createDev(Q);
const prog = loadProgress({ minutes: Q.has('min') ? +Q.get('min') : null, unlockAll: Q.has('unlock') || dev.unlockAll, streak: Q.has('streak') ? +Q.get('streak') : null, koi: Q.has('koi') ? +Q.get('koi') : null });
if (Q.get('season') === 'night') prefs.time = 'night';
if (Q.has('lantern')) prefs.lantern = true;
else if (Q.has('season') && PLACES.some(p => p.id === Q.get('season'))) prefs.place = Q.get('season');
if (Q.has('rain')) prefs.rain = Q.get('rain') !== '0';
prefs.night = isNight(prefs.time); // Day or Night: Auto follows the real clock (daynight.js), Day and Night override it
if (!prog.unlocked('ex', prefs.ex)) prefs.ex = 'calm';
if (!prog.unlocked('place', prefs.place)) prefs.place = 'spring';
if (!prog.unlocked('extra', 'night')) prefs.night = false;
if (!prog.unlocked('track', prefs.track)) prefs.track = 'koto';

hideLoader(THREE.DefaultLoadingManager); // the petal loading screen (brand.js) fades once the textures are in
const garden = buildGarden(scene, { season: prefs.place, night: prefs.night });
// koi (one per session, each stays 30 days, the pond holds 12 then they grow) and streak rewards: progress.js
function showProgress(celebrate = false, glowAt = -1) {
  const pd = prog.pond(), rw = prog.rewards();
  garden.setKoi(pd.count, pd.golden, celebrate, pd.sizes, glowAt); garden.setLanterns(Math.min(7, prog.stats.streak)); garden.setRewards(rw);
}
showProgress();
const guide = createGuide(scene); guide.place(0.15, 1.35, -3.2);
// places to sit (spots.js): the menu's Move To button fades you between them
const spots = createSpots({ scene, dolly, camera, guide, onMoved: (s) => { if (mode !== 'vr') { yaw = 0; pitch = s.pitch; aimCamera(); } if (state === 'menu') panel.draw(menuView()); if (panel.visible) placePanel(); } });
const panel = phonePanel(createPanel(scene), { choose, vr: () => renderer.xr.isPresenting }); // on a phone the menu is a touch sheet (phone.js)
// the Stats page (stats.js): every session is also written to its calendar
const stats = createStats({ prog, choose, demo: Q.has('stats') });
{ const pf = prog.finish; prog.finish = (m, done) => { const r = pf(m, done); stats.record(m, done); return r; }; }
const breathWorld = createBreathWorld({ scene, garden, guide, camera }); // the garden breathes with you (breathworld.js)
const snd = createAudio(camera, scene); snd.setMix(prefs.nature, prefs.music); snd.setTrack(prefs.track); snd.setSeason(prefs.night ? 'night' : prefs.place);
{ const gs = garden.setSeason; garden.setSeason = (v, night) => { gs(v, night); snd.setSeason(night ? 'night' : v); }; } // the sound follows the place
// a light, gentle rain (rain.js), by day or night: a menu switch, remembered
const rain = createRain({ scene, garden, snd, center: dolly }); rain.setNight(prefs.night); rain.set(!!prefs.rain, true);
{ const gs = garden.setSeason; garden.setSeason = (v, night) => { gs(v, night); rain.setNight(night); }; }
// the moon and fireflies at night, butterflies by day; rain sends them away (critters.js)
const critters = createCritters({ scene, pond: garden.pond, camera }); critters.setNight(prefs.night);
{ const gs = garden.setSeason; garden.setSeason = (v, night) => { gs(v, night); critters.setNight(night); }; }
{ const sr = garden.setRain; garden.setRain = (v) => { sr(v); critters.setRain(v); }; }
// tapping the Nature or Music level mutes it, and a second tap brings back the level it had
const unmuteTo = { nature: 0.8, music: 0.6 };
function toggleMute(k) { if (prefs[k] > 0) { unmuteTo[k] = prefs[k]; prefs[k] = 0; } else prefs[k] = unmuteTo[k]; snd.start(); snd.setMix(prefs.nature, prefs.music); savePrefs(prefs); panel.draw(menuView()); }

// ---------------------------------------------------------------- menu views
let state = 'menu', mode = 'screen', result = null, pauseT = 0, gongMin = 0, timeLeft = 0, carry = 0; // carry: seconds already done before a resumed session (resume.js)
const eyes = createEyes(), resume = createResume();
const lockSub = (need) => `Opens At ${need} Min`;
function menuView() {
  const items = [], s = prog.stats;
  // practice cards, with a picture for each: four breathing exercises, then Silent Sit (sits.js)
  EXERCISES.forEach((e, i) => { const ok = prog.unlocked('ex', e.id); items.push({ id: 'ex:' + e.id, kind: 'card', icon: e.icon, x: 46 + i * 188, y: 206, w: 180, h: 138, label: e.name, sub: ok ? e.note : lockSub(e.need), state: !ok ? 'locked' : prefs.ex === e.id ? 'on' : 'off', big: 22 }); });
  // six lengths, 1 to 20 minutes: the number big, "Min" small under it
  LENGTHS.forEach((m, i) => items.push({ id: 'len:' + m, x: 46 + i * 74, y: 394, w: 68, h: 72, label: String(m), sub: 'Min', state: prefs.len === m ? 'on' : 'off', big: 30 }));
  // Place buttons only when there is more than one place (Matthew kept Spring only for now)
  const many = PLACES.length > 1;
  if (many) PLACES.forEach((p, i) => { const ok = prog.unlocked('place', p.id); items.push({ id: 'place:' + p.id, icon: p.id === 'winter' ? 'snow' : 'blossom', x: 370 + i * 164, y: 394, w: 156, h: 72, label: p.name, sub: ok ? '' : lockSub(p.need), state: !ok ? 'locked' : prefs.place === p.id ? 'on' : 'off', big: ok ? 25 : 21 }); });
  // Time Of Day: Auto follows the real clock (and says which it is now), Day and Night override it
  [['auto', 'Auto', 100], ['day', 'Day', 80], ['night', 'Night', 80]].reduce((x, [t, label, w]) => {
    items.push({ id: 'time:' + t, x, y: 394, w, h: 72, label, sub: t === 'auto' ? (isNight('auto') ? 'Night Now' : 'Day Now') : '', state: prefs.time === t ? 'on' : 'off', big: 23 });
    return x + w + 6;
  }, 500);
  // sound levels: tap the picture side to mute, − and + to change. (Only Koto music for now; if more TRACKS come back, they need a picker row.)
  const track = TRACKS.find(t => t.id === prefs.track) || TRACKS[0];
  for (const [k, label, ic, x0] of [['nature', 'Nature', 'leaf', 46], ['music', `${track.name} Music`, 'music', 412]]) {
    items.push({ id: k + ':info', kind: 'mix', icon: ic, x: x0, y: 518, w: 210, h: 76, label, value: prefs[k], state: 'off' });
    items.push({ id: k + ':-', x: x0 + 218, y: 524, w: 64, h: 64, label: '−', state: 'off', big: 40 });
    items.push({ id: k + ':+', x: x0 + 290, y: 524, w: 64, h: 64, label: '+', state: 'off', big: 40 });
  }
  // Eyes Closed (eyes.js): a chime on each breath in and out, and on a phone or iPad the screen fades dark
  items.push({ id: 'eyes:toggle', icon: 'eyes', toggle: !!prefs.eyes, x: 778, y: 518, w: 200, h: 76, label: 'Eyes Closed', sub: prefs.eyes ? 'Chimes On' : 'Off', state: prefs.eyes ? 'on' : 'off', big: 22 });
  // move between sitting spots (spots.js); fades, no sliding
  items.push({ id: 'spot:next', icon: 'leaf', x: 788, y: 394, w: 190, h: 72, label: 'Move To', sub: spots.next.name, state: 'off', big: 24 });
  items.push({ id: 'sit', icon: 'sit', x: 46, y: 646, w: 200, h: 76, label: 'Just Sit Here', sub: mode === 'vr' ? 'Trigger For Menu' : 'Tap Menu To Return', state: 'off', big: 21 });
  items.push({ id: 'begin', x: 258, y: 638, w: 180, h: 86, label: 'Begin', phoneSub: `${EXERCISES.find(e => e.id === prefs.ex).name} · ${prefs.len} Min`, state: 'go', big: 40 });
  // a soft gong at every minute of a session (a switch; off unless picked)
  items.push({ id: 'gong:toggle', icon: 'gong', toggle: !!prefs.gong, x: 450, y: 646, w: 166, h: 76, label: 'Gong', sub: prefs.gong ? 'On' : 'Off', state: prefs.gong ? 'on' : 'off', big: 24 });
  items.push({ id: 'rain:toggle', icon: 'rain', toggle: !!prefs.rain, x: 628, y: 646, w: 166, h: 76, label: 'Rain', sub: prefs.rain ? 'On' : 'Off', state: prefs.rain ? 'on' : 'off', big: 24 });
  // the Gratitude Lantern after each finished session (lantern.js; a switch, on unless turned off)
  items.push({ id: 'lantern:toggle', icon: 'lantern', toggle: !!prefs.lantern, x: 806, y: 646, w: 172, h: 76, label: 'Lantern', sub: prefs.lantern ? 'On' : 'Off', state: prefs.lantern ? 'on' : 'off', big: 22 });
  items.push(stats.button(dev.tools));
  if (dev.tools) items.push({ id: 'tools', x: 866, y: 164, w: 112, h: 38, label: 'Tools', state: dev.unlockAll ? 'on' : 'small', big: 18 });
  return {
    header: { koi: prog.pond().count, streak: s.streak, minutes: s.minutes, next: prog.nextMilestone(), note: dev.unlockAll ? 'Unlock All Is On' : '' },
    dividers: [160, 622], heads: [['Practice', 64, 188], ['Length', 64, 378], [many ? 'Place' : 'Time Of Day', 518, 378], ['Spot', 806, 378], ['Sound', 64, 502]], items,
  };
}
function endView() {
  const r = result, lines = [], deco = [];
  const m = Math.round(r.minutes), koiN = prog.pond().count;
  lines.push([m < 1 ? 'A Little Moment Of Calm' : `${m} ${m === 1 ? 'Minute' : 'Minutes'} Of Calm`, 166, 26]);
  if (r.koi === 'new') { deco.push({ kind: 'pond', x: W2, y: 288, koi: koiN }); lines.push(['A New Koi Joined Your Pond!', 400, 32, '#3b2433'], [`${koiN} Koi   ·   Each One Stays 30 Days   ·   Look By The Dock`, 436, 21]); }
  else if (r.koi === 'grew') { deco.push({ kind: 'pond', x: W2, y: 288, koi: koiN }); lines.push(['One Of Your Koi Grew Bigger!', 400, 32, '#3b2433'], ['Your Pond Is Full, So Your Koi Grow   ·   Look By The Dock', 436, 21]); }
  else lines.push([`${koiN} Koi In Your Pond`, 330, 30, '#3b2433'], ['Finish A Whole Session To Bring A New One', 372, 22]);
  const nm = prog.nextMilestone();
  if (r.streak) { deco.push({ kind: 'lanterns', x: W2, y: 500, lit: Math.min(7, r.streak) }); lines.push([`${r.streak} Day Streak${nm ? `   ·   ${nm.name} At ${nm.days} Days` : ''}`, 552, 22, '#3b2433']); }
  if (r.newRewards.length) deco.push({ kind: 'badge', x: W2, y: 600, text: `New: ${r.newRewards.join(', ')}`, icon: 'blossom' });
  return { title: 'Well Done', titleSize: 66, lines, deco, items: [
    { id: 'again', x: 232, y: 640, w: 270, h: 74, label: 'Again', state: 'go', big: 34 },
    { id: 'menu', x: 522, y: 640, w: 270, h: 74, label: 'Menu', state: 'off', big: 34 },
  ] };
}
const W2 = 512; // the middle of the panel canvas
const clockText = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : 'Last Breath'); // a session ends with the breath, a little after 0:00
const pauseView = () => ({ title: 'Paused', top: 180, bottom: 560, lines: [[timeLeft > 0 ? `${clockText(timeLeft)} Left` : clockText(0), 306, 26]], items: [
  { id: 'resume', x: 200, y: 340, w: 300, h: 84, label: 'Keep Going', state: 'go', big: 34 },
  { id: 'stop', x: 524, y: 340, w: 300, h: 84, label: 'End Session', state: 'off', big: 32 },
] });

function placePanel() {
  // in front of you at chest height, facing you
  const head = new THREE.Vector3(), dir = new THREE.Vector3();
  camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
  const p = head.clone().addScaledVector(dir, 1.25); p.y = Math.max(0.9, head.y - 0.2);
  panel.place(p, new THREE.Vector3(head.x, p.y, head.z));
}
// just sit in the garden, no exercise: the menu hides until you press the trigger (VR) or Menu (screen)
function sitHere() { state = 'idle'; guide.show(false); panel.show(false); $('left').textContent = ''; showHud('Menu'); if (mode !== 'vr') awake(true); }
// the screen's Pause / Menu / Skip button and timer (never in the headset)
function showHud(label) { if (label) $('btnEnd').textContent = label; $('hud').style.display = mode === 'vr' ? 'none' : 'flex'; }
function showMenu() { state = 'menu'; awake(false); if (prog.newDay()) showProgress(); guide.show(false); panel.draw(menuView()); panel.show(true); placePanel(); $('hud').style.display = 'none'; }

function begin(done = 0) {
  snd.start(); savePrefs(prefs);
  const ex = EXERCISES.find(e => e.id === prefs.ex);
  carry = done; guide.start(ex, Q.has('fast') ? 0.05 : prefs.len - carry / 60, carry);
  state = 'breathe'; panel.show(false); gongMin = Math.floor(carry / 60);
  snd.mark(); // the soft gong opens the session
  showHud('Pause');
  if (mode !== 'vr') awake(true); // keep the screen on (phone.js)
}
function finish(early) {
  const f = guide.update(0);
  const minutes = ((f.elapsed || 0) + carry) / 60;
  carry = 0; resume.clear(); eyes.set(false);
  result = prog.finish(early ? minutes : Math.max(minutes, Q.has('fast') ? 0 : prefs.len), !early);
  result.minutes = minutes;
  if (!early) snd.mark(); // and closes it, so you know with your eyes shut
  guide.show(false);
  // the Gratitude Lantern (lantern.js): a quiet moment after a whole session, then the Well Done card
  if (!early && prefs.lantern) { state = 'lantern'; panel.show(false); $('left').textContent = ''; showHud('Skip'); return lan.start({ stars: prog.pond().recent - 1, vr: mode === 'vr', onDone: showEnd }); }
  showEnd();
}
function showEnd() {
  awake(false);
  showProgress(!!result.koi, result.grewIndex);
  state = 'end'; panel.draw(endView()); panel.show(true); placePanel(); $('hud').style.display = 'none';
}

function choose(id) {
  if (!id) return;
  const [k, v] = id.split(':');
  if (state === 'menu' && v === 'info' && (k === 'nature' || k === 'music')) return toggleMute(k);
  if (state === 'menu') {
    if (k === 'ex' && prog.unlocked('ex', v)) prefs.ex = v;
    else if (k === 'len') prefs.len = +v;
    else if (k === 'track' && prog.unlocked('track', v)) { prefs.track = v; snd.setTrack(v); }
    else if (k === 'place' && prog.unlocked('place', v)) { prefs.place = v; garden.setSeason(v, prefs.night); }
    else if (k === 'time' && (v !== 'night' || prog.unlocked('extra', 'night'))) { prefs.time = v; skyCheck(true); }
    else if (k === 'rain') { prefs.rain = !prefs.rain; rain.set(prefs.rain); }
    else if (k === 'lantern') prefs.lantern = !prefs.lantern;
    else if (k === 'eyes') { prefs.eyes = !prefs.eyes; if (prefs.eyes) { snd.start(); snd.cue('Breathe In'); } } // a taste of the chime when switched on
    else if (k === 'gong') { prefs.gong = !prefs.gong; if (prefs.gong) { snd.start(); snd.gong(); } } // a taste of it when switched on
    else if ((k === 'nature' || k === 'music') && v !== 'info') { prefs[k] = Math.round(Math.max(0, Math.min(1, prefs[k] + (v === '+' ? 0.1 : -0.1))) * 10) / 10; snd.start(); snd.setMix(prefs.nature, prefs.music); }
    else if (k === 'begin') return begin();
    else if (k === 'spot') { prefs.spot = spots.next.id; spots.go(prefs.spot); }
    else if (k === 'sit') return sitHere();
    else if (k === 'tools') { state = 'tools'; return panel.draw(dev.view(prog.stats)); }
    else if (k === 'stats') { state = 'stats'; return panel.draw(stats.view()); }
    else return;
    snd.start(); savePrefs(prefs); panel.draw(menuView());
  } else if (state === 'tools') {
    const r = dev.act(v, prog.stats);
    if (r === 'sound') { state = 'sound'; snd.start(); return panel.draw(snd.layersView()); }
    prog.setUnlockAll(Q.has('unlock') || dev.unlockAll);
    if (r === 'reset') prog.reloadLog();
    showProgress();
    if (!prog.unlocked('ex', prefs.ex)) prefs.ex = 'calm';
    if (!prog.unlocked('track', prefs.track)) { prefs.track = 'koto'; snd.setTrack('koto'); }
    if (!prog.unlocked('place', prefs.place) || (prefs.night && !prog.unlocked('extra', 'night'))) { if (!prog.unlocked('place', prefs.place)) prefs.place = 'spring'; prefs.night = prefs.night && prog.unlocked('extra', 'night'); garden.setSeason(prefs.place, prefs.night); }
    if (r === 'back' || !dev.tools) return showMenu();
    panel.draw(dev.view(prog.stats));
  } else if (state === 'sound') { if (v === 'back') { state = 'tools'; return panel.draw(dev.view(prog.stats)); } snd.toggleLayer(v); panel.draw(snd.layersView()); // Test Tools > Sound Layers
  } else if (state === 'stats') { if (stats.act(v) === 'back') showMenu(); else panel.draw(stats.view());
  } else if (state === 'end') { if (k === 'again') begin(); else if (k === 'menu') showMenu(); }
  else if (state === 'pause') { if (k === 'resume') { state = 'breathe'; guide.resume(); panel.show(false); showHud('Pause'); snd.start(); if (mode !== 'vr') awake(true); } else if (k === 'stop') finish(true); } // snd.start wakes the sound after a call
  else if (state === 'resume') { const r = resumeAt; prefs.ex = r.ex; prefs.len = r.len; if (k === 'go' || v === 'go') begin(r.done); else { carry = r.done; finish(true); } }
}
// Auto Day/Night: look at the clock now and then, and only change the sky while no session is running
let skyT = 0;
function skyCheck(force = false) {
  if (state !== 'breathe' && state !== 'pause' && prog.newDay()) showProgress(); // left open past midnight: a missed day clears the streak
  const n = isNight(prefs.time) && prog.unlocked('extra', 'night');
  if (n !== prefs.night && (force || state === 'menu' || state === 'idle' || state === 'end')) { prefs.night = n; garden.setSeason(prefs.place, n); }
  if (state === 'menu') panel.draw(menuView());
}
function pause() { if (state !== 'breathe') return; state = 'pause'; panel.draw(pauseView()); panel.show(true); placePanel(); pauseT = 0; }

// ---------------------------------------------------------------- pointing: controllers / hands in VR, mouse and touch on screen
const ray = new THREE.Raycaster(), tmpM = new THREE.Matrix4();
const pointers = [];
const dotGeo = new THREE.SphereGeometry(0.012, 12, 8), dotMat = new THREE.MeshBasicMaterial({ color: 0xd9667f, fog: false });
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i); dolly.add(c);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  line.scale.z = 2; c.add(line);
  const dot = new THREE.Mesh(dotGeo, dotMat); dot.visible = false; scene.add(dot);
  const p = { c, line, dot, item: null, src: null };
  c.addEventListener('connected', (e) => { p.src = e.data; });
  c.addEventListener('disconnected', () => { p.src = null; });
  c.addEventListener('select', () => { if (p.src?.hand && !panel.visible && (state === 'breathe' || state === 'idle' || state === 'lantern') && !hands.raised(i, camera)) return; // bare hands: resting fingers in your lap never pause, raise a hand and pinch
    if (panel.visible) { if (p.item) { buzz(p, 0.3, 40); choose(p.item.id); } } else if (state === 'breathe') pause(); else if (state === 'idle') showMenu(); else if (state === 'lantern') lan.tap(); });
  pointers.push(p);
}
const grips = [0, 1].map(i => { const g = renderer.xr.getControllerGrip(i); dolly.add(g); return g; });
const handMat = new THREE.MeshLambertMaterial({ color: 0xf2d6c8 });
grips.forEach((g) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), handMat); m.scale.set(1, 0.6, 1.4); g.add(m); });
// bare hands (Quest hand tracking): simple visible hands, pinch to press (hands.js)
const hands = createHands({ renderer, dolly });
const touchers = grips.map((g, i) => ({ get visible() { return hands.isHand(i) ? hands.palm(i).visible : g.visible; }, getWorldPosition: (v) => (hands.isHand(i) ? hands.palm(i) : g).getWorldPosition(v) }));
// the Gratitude Lantern: your hands light it and push it off (lantern.js)
const lan = createLantern({ scene, camera, garden, guide, grips: touchers, buzz: (i, s, ms) => buzz(pointers[i], s, ms) });
function buzz(p, s, ms) { const a = p.src?.gamepad?.hapticActuators?.[0]; if (a) try { a.pulse(s, ms); } catch (e) {} }

function vrPointing() {
  let any = null;
  for (const p of pointers) {
    p.line.visible = panel.visible && !!p.src; p.dot.visible = false; p.item = null;
    if (!panel.visible || !p.src) continue;
    tmpM.identity().extractRotation(p.c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(p.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    const h = panel.hit(ray);
    if (h) { p.dot.position.copy(h.point); p.dot.visible = true; p.line.scale.z = h.point.distanceTo(ray.ray.origin); p.item = h.item; if (h.item) any = h.item.id; }
    else p.line.scale.z = 2;
  }
  panel.hover(any);
}
const ndc = new THREE.Vector2();
function screenHit(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera); return panel.hit(ray);
}
let drag = null, press = null; // press: the menu button under the finger
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (renderer.xr.isPresenting) return;
  const h = screenHit(e);
  // the button acts when the finger lifts: browsers only let a page start sound (again) from there
  if (h && h.item) { press = { id: h.item.id, x: e.clientX, y: e.clientY }; return; }
  drag = { x: e.clientX, y: e.clientY, yaw, pitch };
});
addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting) return;
  if (drag) { // drag to look around (the view only turns when you move it)
    yaw = drag.yaw + (e.clientX - drag.x) * 0.004; pitch = Math.max(-0.6, Math.min(0.7, drag.pitch + (e.clientY - drag.y) * 0.004)); aimCamera();
  } else if (e.pointerType === 'mouse') { const h = screenHit(e); panel.hover(h && h.item ? h.item.id : null); renderer.domElement.style.cursor = h && h.item ? 'pointer' : 'grab'; }
});
addEventListener('pointercancel', () => { drag = press = null; });
addEventListener('pointerup', (e) => {
  if (snd.started) snd.start(); // any tap wakes the sound if a call or the lock screen stopped it
  if (press) { const p = press; press = null; const h = !renderer.xr.isPresenting && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 30 && screenHit(e); if (h && h.item && h.item.id === p.id) choose(p.id); }
  if (drag && state === 'lantern' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10) lan.tap(); drag = null; });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && state === 'lantern') lan.skip(); else if (e.code === 'Escape' && state === 'breathe') pause(); else if (e.code === 'Escape' && state === 'idle') showMenu(); });

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock(), camQ = new THREE.Quaternion();
let lastPhase = '';
function loop() {
  const dt = Math.min(clock.getDelta(), 0.1);
  camera.getWorldQuaternion(camQ);
  const g = guide.update(state === 'breathe' ? dt : 0, { quaternion: camQ });
  if (state === 'breathe') {
    if (g.phase !== lastPhase) {
      lastPhase = g.phase; snd.phase(g.phase);
      if (g.phase === 'Breathe Out') { garden.breeze(1); garden.ripple(4.2, -3.6, 1); }
      if (g.phase === 'Breathe In') { for (const p of pointers) buzz(p, 0.12, 60); if (mode !== 'vr') breathPulse(); }
      if (prefs.eyes) snd.cue(g.phase); // Eyes Closed: a chime on each breath in, hold and breath out
    }
    resume.note(prefs.ex, prefs.len, carry + g.elapsed); // written every few seconds, in case the session is cut off
    garden.setBreath(g.breath);
    timeLeft = g.left;
    // the minute gong: one soft ring as each whole minute of breathing passes (pauses don't count).
    // The last minute is left to the closing gong in finish(), so they never ring on top of each other
    if (Math.floor((g.elapsed + carry) / 60) > gongMin) { gongMin = Math.floor((g.elapsed + carry) / 60); if (prefs.gong && gongMin < prefs.len) snd.gong(); }
    if (mode !== 'vr') $('left').textContent = clockText(g.left);
    if (g.done) finish(false);
  } else garden.setBreath(0);
  if (state === 'lantern') lan.update(dt);
  snd.update(dt, state === 'breathe' ? g.breath : 0, state === 'breathe');
  const slow = breathWorld.update(dt, state === 'breathe' ? g : null);
  garden.update(dt * slow); spots.update(dt); rain.update(dt);
  critters.update(dt * slow);
  if ((skyT += dt) > 30) { skyT = 0; skyCheck(); }
  if (renderer.xr.isPresenting) { hands.update(); vrPointing(); } else { hands.hide(); for (const p of pointers) { p.line.visible = false; p.dot.visible = false; } }
  eyes.set(prefs.eyes && state === 'breathe' && mode !== 'vr' && g.phase !== 'intro');
  if (!eyes.dark || (++dimFrame & 3) === 0) renderer.render(scene, camera); // under the dark screen, one frame in four
}
let dimFrame = 0;
renderer.setAnimationLoop(loop);
// a call, an app switch or the phone locking: pause the session and write down where it was (resume.js)
function interrupted() { if (state !== 'breathe') return; resume.note(prefs.ex, prefs.len, carry + (guide.update(0).elapsed || 0), true); pause(); }
document.addEventListener('visibilitychange', () => { const hid = document.visibilityState === 'hidden'; if (hid) interrupted(); else if (state === 'menu') skyCheck(); snd.sleep(hid); });
addEventListener('pagehide', interrupted);

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 92 : camera.aspect < 1.4 ? 80 : 70; // iPad portrait: wider, so the menu fits
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
  guide.root.scale.setScalar(PHONE ? 2 : 1); // a phone screen is small: a bigger blossom and bigger words
  if (PHONE) { guide.label.position.y = -0.68; guide.label.material.depthTest = false; guide.label.renderOrder = 5; } // words clear of the grown ring, and never sunk in the pond (Pond Edge)
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- start screen
async function enterVR() {
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    // the Quest menu opening over the garden pauses a session; headset asleep also holds the sound
    let asleep = false;
    session.addEventListener('visibilitychange', () => {
      const v = session.visibilityState; if (v !== 'visible') interrupted();
      if ((v === 'hidden') !== asleep) { asleep = !asleep; snd.sleep(asleep); if (!asleep && panel.visible) setTimeout(placePanel, 300); }
    });
    session.addEventListener('end', () => { mode = 'screen'; if (asleep) { asleep = false; snd.sleep(false); } camera.position.set(0, EYE, 0); aimCamera(); $('start').style.display = 'flex'; if (state === 'breathe') pause(); else if (state === 'idle' || state === 'lantern') { showHud(); awake(true); } });
    await renderer.xr.setSession(session);
    mode = 'vr'; $('hud').style.display = 'none'; snd.start(); $('start').style.display = 'none'; testLantern();
    setTimeout(() => { if (state === 'menu' || state === 'pause' || state === 'end' || state === 'resume') { panel.draw(state === 'menu' ? menuView() : panel.view); placePanel(); } }, 400);
  } catch (e) { $('xrnote').textContent = 'Could not start VR: ' + e.message; }
}
$('btnVR').onclick = enterVR;
$('btnScreen').onclick = () => { mode = 'screen'; snd.start(); $('start').style.display = 'none'; yaw = 0; pitch = spots.current.pitch; aimCamera(); placePanel(); testLantern(); };
$('btnEnd').onclick = () => (state === 'idle' ? showMenu() : state === 'lantern' ? lan.skip() : pause());
const testLantern = () => { if (Q.has('lantern') && state === 'menu') setTimeout(() => finish(false), 800); }; // ?lantern=1
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').disabled = false; $('xrnote').textContent = ''; } }).catch(() => {});
if (matchMedia('(pointer: coarse)').matches) $('btnScreen').textContent = 'Play With Touch';
{ const s = prog.stats; $('startStats').textContent = s.sessions ? `${s.streak} Day Streak · ${prog.pond().count} Koi · ${Math.round(s.minutes)} Minutes` : 'A calm place to breathe'; }
showMenu();
// a session cut off last time (resume.js): offer to pick it up instead of the menu
let resumeAt = TEST ? null : resume.pending(id => EXERCISES.some(e => e.id === id && prog.unlocked('ex', id)));
if (resumeAt) { state = 'resume'; panel.draw(resume.view(resumeAt, EXERCISES.find(e => e.id === resumeAt.ex).name)); }
if (Q.has('stats')) choose('stats:open'); // ?stats=1: straight to the Stats page, with made-up practice

spots.go(prefs.spot, true); // start where you sat last time
window.__pond = { renderer, scene, garden, guide, prog, prefs, dev, spots, choose, begin, finish, get state() { return state; } };
Object.assign(window.__pond, { snd }); // sound: snd.steady, snd.gust()
Object.assign(window.__pond, { stats }); // the Stats page: stats.days(), stats.view()
Object.assign(window.__pond, { hands }); // bare hands: hands.isHand(i), hands.raised(i, camera)
Object.assign(window.__pond, { lan }); // the Gratitude Lantern: lan.step, lan.tap(), lan.skip()
Object.assign(window.__pond, { breathWorld }); // the garden breathing with you: breathWorld.slow, breathWorld.petals
Object.assign(window.__pond, { rain, skyCheck }); // rain.set(true), rain.level; skyCheck(true) re-reads the clock
Object.assign(window.__pond, { critters });
Object.assign(window.__pond, { eyes, resume, interrupted }); // Eyes Closed dimming; resume.pending(), interrupted() pretends a call came in // moon, fireflies, butterflies: critters.setNight(true), critters.update(dt)
