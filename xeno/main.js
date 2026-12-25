// Xeno: look after one alien creature on a quiet ship. Warm its egg, stroke it, feed it glowing fruit, throw the orb in low
// gravity, and it grows from a cat-sized hatchling into a beast that lowers its head to be stroked.
//
// Who does what: anatomy.js the creature's shape at any age (sculpt.js melts it into one mesh), skin.js its glow and eyes, aura.js the light it spills around it, rig.js how it
// moves, mind.js what it wants, touch.js how it answers a hand, manners.js its little habits, dig.js and moss.js what it digs up, heart.js the heart crystal for petting, warm.js the light he pets into its marks, egg.js the egg, things.js fruit, orb and crystals, hands.js your gloves, ship.js the room, signs.js the floor ring, lamps and door, solids.js what toys and Xeno bump into in it, audio.js every sound,
// own.js what he owns and what it costs, maker.js the machine that makes it, bench.js its close-up on a screen, stations.js where the plant, toys and Maker stand, moves.js how they get there, hatch.js the lid the Maker comes out of, wear.js hats, collars and skins, jaws.js holding a toy and letting it go, meal.js how it eats, pluck.js picking the fruit, plea.js asking for light after a fetch without any, quests.js wishes and Missions, ribbon.js and wand.js the two toys with a game of their own, stature.js how tall he is in the headset, craft.js small made things,
// bunk.js his own bunk and what is in it (bunkplaces.js where, bunkframe.js the bunk itself, bunkitems.js the models, bunkfx.js what they do to the room), bunkview.js close to it, bunkvisit.js what Xeno makes of it, flycatch.js catching the fireflies, shade.js Xeno's shadow,
// hint.js the floating tips, words.js what the names in the game mean, said once, menu.js the menu and Help on a screen, panel.js the same in the headset, status.js the small card at the top left of a screen, help.js the Help cards, ui.js the shared look, motes.js sparkles, save.js saved progress.
//
// Test flags (nothing is saved): ?egg=1 start from the egg, ?stage=1..4 a creature of that size, ?fast=1 every pet and two fetches is a day,
// ?away=3 as if you were gone that many days, ?days=N as if N days together had counted (add ?stage to pick its size),
// ?maker=1 the Maker awake with 60 crystals and every toy. ?dev=1 is dev mode (dev.js): its own save, and a panel to change anything.
import * as THREE from 'three';
import { anatomy, grow } from './anatomy.js';
import { skinUniforms } from './skin.js';
import { createRig } from './rig.js';
import { createMind, fresh, sizeOf, STAGES } from './mind.js';
import { PETS } from './touch.js';
import { DAYS, FETCHES, TOP, dayNumber, growth, least, lights, ring } from './care.js';
import { FOOD, createThings } from './things.js';
import { createHands } from './hands.js';
import { createEgg } from './egg.js';
import { createMotes } from './motes.js';
import { createAura } from './aura.js';
import { createWarm } from './warm.js';
import { createHint } from './hint.js';
import { createWords } from './words.js';
import { createPanel } from './panel.js';
import { createMenu } from './menu.js';
import { createStatus } from './status.js';
import { cardsNow, missionLive, petted, played, wishLive } from './help.js';
import { createSolids } from './solids.js';
import { createShip } from './ship.js';
import { createSigns } from './signs.js';
import { XenoAudio as Snd } from './audio.js';
import { DEV, Save } from './save.js';
import { createOwn, CATALOG } from './own.js';
import { at, craft, craftMaterial, lathe } from './craft.js';
import { createWear } from './wear.js';
import { createJaws } from './jaws.js';
import { createPresent } from './present.js';
import { createMaker, facing, makerPegs } from './maker.js';
import { createBench } from './bench.js';
import { createStations } from './stations.js';
import { createQuests } from './quests.js';
import { createRibbon } from './ribbon.js';
import { createWand } from './wand.js';
import { createShade } from './shade.js';
import { createSurface } from './surface.js';
import { createStature } from './stature.js';
import { createBunkFx } from './bunkfx.js';
import { createBunk } from './bunk.js';
import { createBunkView } from './bunkview.js';
import { createBunkVisit } from './bunkvisit.js';
import { createFlyCatch } from './flycatch.js';
import { bunkBlock } from './bunkframe.js';
import { BUNK } from './bunkplaces.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(0.7); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.03, 400), dolly = new THREE.Group(); dolly.add(camera); scene.add(dolly);
const EYE = V(0, 1.32, 0.5); let yaw = 0, pitch = -0.28, aim = null; // where you stand on a screen, and where the view is turning to
const LOOK = { home: [0, -0.28], feed: [0.17, -0.36], play: [-0.17, -0.36] }, look = (n) => { const [y, p] = LOOK[n] || LOOK.home; return [y, p + [0, 0, 0.05, 0.1][data.stage - 1]]; }; // a big one's face is higher up

// ---------------------------------------------------------------- his creature
const data = { ...fresh(), ...(Save.json('pet', null) || {}) };
if (Q.has('egg')) Object.assign(data, fresh());
if (Q.has('stage')) { const s = clamp(+Q.get('stage') || 1, 1, 4); Object.assign(data, { ...fresh(), born: 1, stage: s, together: DAYS[s - 1], meals: s > 1 ? ['gold', 'blue', 'pink', 'blue'].slice(0, s) : [], day: 'test' }); }
if (Q.has('away')) { data.born ||= 1; data.seen = Date.now() - (+Q.get('away') || 1) * 864e5; data.day = 'before'; }
if (Q.has('days')) Object.assign(data, { born: data.born || 1, together: clamp(+Q.get('days') || 0, 0, 99), counted: '', day: 'before' });
data.together = Math.max(data.together || 0, least(data)); // test links read a save that was never converted
if (!Q.has('stage') && !DEV) data.stage = Math.min(data.stage, TOP); // one that had already grown past it keeps its days, so it grows back when TOP goes up
if (Q.has('maker')) Object.assign(data, { born: data.born || 1, crystals: 60 });
const own = createOwn({ save: Save, crystals: () => things.count, use: Q.has('maker') ? 'demo' : Q.has('stage') || Q.has('egg') ? 'blank' : 'saved' });
const save = () => { data.crystals = things.count + things.owed; Save.set('pet', { ...data, jar: things.pile.with([...things.items.filter(o => o.kind === 'crystal').map(o => o.color), ...(things.coming ? [FOOD[data.budOf]] : [])]) }); }; // those still on their way count too
const U = skinUniforms(), rig = createRig({ scene, U }), ship = createShip({ scene, renderer }), motes = createMotes(scene);
{ // soft reflections of a violet room with a bright window, for wet skin, glass and crystals
  const p = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), box = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box(0x2a2358, 1, 0, 0, 0, 20, 12, 20); box(0x7fc4ff, 5, 0, 2, -9, 9, 5, 0.2); box(0xffb070, 5, 0, 5.6, 0, 5, 0.2, 5); box(0x6a55d8, 2.5, 9, 1, 2, 0.2, 5, 5); box(0x35d9c0, 1.6, -9, 0, 2, 0.2, 3, 5); scene.environment = p.fromScene(s, 0.03).texture; scene.environmentIntensity = 0.55; p.dispose();
}

// bodies are sculpted ahead of time: this one now, the next one in small bites while you play, so growing never freezes the headset
const shade = createShade({ rig, light: ship.lights.rim, scene }), bodies = {}; let job = null;
shade.block(bunkBlock());
const begin1 = (stage) => { const A = anatomy(STAGES[stage - 1].age); return { stage, A, it: whole(A) }; }, whole = function* (A) { const g = yield* grow(A); yield* shade.sculpt(A, g); return g; };
function finish(j, ms = Infinity) { const t0 = performance.now(); while (performance.now() - t0 < ms) { const r = j.it.next(); if (r.done) { bodies[j.stage] = { A: j.A, g: r.value }; return true; } } return false; }
function bodyFor(stage) { if (!bodies[stage]) { finish(job?.stage === stage ? job : begin1(stage)); job = null; } return bodies[stage]; }
function sculptAhead() { if (!job && data.stage < TOP && !bodies[data.stage + 1]) job = begin1(data.stage + 1); if (job && finish(job, 1.5)) job = null; }

// ---------------------------------------------------------------- the room and everything in it
const dais = { z: ship.dais.z, r: ship.dais.r, height: 0.6, goal: 0.6 }, hands = createHands({ renderer, scene, dolly, camera }); hands.glow = U.uGlow.value;
const ground = (x, z) => Math.hypot(x - ship.dais.x, z - dais.z) < dais.r ? dais.height : 0;
const things = createThings({ scene, motes, snd: Snd, buzz: hands.buzz, ground }); things.solids = createSolids({ things, snd: Snd, motes }); things.pile.bind(data, () => own.s.spent); things.setCount(data.crystals); things.spent = () => things.count - own.left(); things.fling = (h, o) => fling(h, o); things.onCrystal = () => { save(); hint.done('crystal'); quests.nudge(); hud(); };
const hint = createHint({ scene, save: Save, snd: Snd, motes, things }), player = { vr: false, eye: EYE.y, head: V().copy(EYE), hands: hands.list };
const mind = createMind({ rig, things, motes, snd: Snd, U, data, save, player, ground, dais, hint, buzz: hands.buzz, bodyFor, quick: Q.has('fast'), tell: (what, e) => { if (what === 'cuddle' && own.job()?.id === 'loom') warm.done(); quests.tell(what, e); }, wish: () => quests.wish(), onStage: (s) => { Snd.setGrowth((s - 1) / 3); setHeights(); mind.fits(); hud(); } });
// what he owns: the Maker, its pegs, the glide disc, wishes and jobs
const jaws = createJaws({ rig, things, motes, snd: Snd, viewer: () => (mode === 'screen' ? EYE : player.head), screen: () => mode === 'screen' });
createPresent({ things, rig, motes, snd: Snd, buzz: hands.buzz, viewer: () => (mode === 'screen' ? EYE : player.head), screen: () => mode === 'screen', still: () => closeup() || mode === 'menu', hint, front: (o) => mind.home(o), goal(out) { // the counter in the corner of a screen, or the jar
  if (mode !== 'screen') return things.jarAt(out); const r = $('gems').getBoundingClientRect(), k = Math.tan(camera.fov * Math.PI / 360) * 0.8; out.set((r.left / innerWidth * 2 - 1) * camera.aspect * k, (1 - r.top / innerHeight * 2) * k, -0.8); return camera.localToWorld(out); } });
const wake = { value: 0 }, mat = craftMaterial(U), makerMat = craftMaterial(U, wake, 7), pegs = makerPegs(() => maker.y), peg = (id) => (peg.shown(id) ? maker.showAt() : pegs[id].p()); peg.shown = (id) => maker.shows(id); peg.open = (id) => maker.holds(id); Object.defineProperties(peg, { turn: { get: () => facing.turn }, big: { get: () => 1.3 + facing.big }, arms: { get: () => facing.arms }, out: { get: () => facing.near > 0.25 } });
const wear = createWear({ scene, things, rig, U, own, snd: Snd, motes, buzz: hands.buzz, mat, peg }); wear.onDress = (it) => mind.cheer(it.slot === 'skin' ? 'spin' : 'dress');
const maker = createMaker({ scene, things, U, own, wear, snd: Snd, motes, hint: { flash: (a, b, o) => (bench.on ? bench.say(a) : hint.flash(a, b, o)), done: (n) => hint.done(n) }, buzz: hands.buzz, mat: makerMat, wake, pegs, line: () => quests.line() }); maker.setEye(EYE.y); const bench = createBench({ maker, own, wear, rig, mind });
const disc = (from) => things.addDisc(new THREE.Mesh(craft([[lathe([[0, 0.16], [0.5, 0.15], [0.82, 0.08], [1, -0.08], [0.95, -0.14], [0.78, -0.02], [0, 0.04]], 26), 0x3a2f8a], [at(new THREE.TorusGeometry(0.97, 0.05, 5, 28).rotateX(Math.PI / 2), [0, -0.08, 0]), 0x7dffe0, 1], [at(new THREE.TorusGeometry(0.45, 0.03, 4, 24).rotateX(Math.PI / 2), [0, 0.155, 0]), 0xffb066, 0.9], ...[0, 1, 2].map(i => [at(new THREE.SphereGeometry(0.07, 8, 6), [Math.sin(i * 2.094) * 0.7, 0.115, Math.cos(i * 2.094) * 0.7]), 0x7dffe0, 1])]), mat), from);
const stations = createStations({ scene, things, maker, wear, snd: Snd, motes, buzz: hands.buzz, asleep: () => !own.awake(), past: (ray) => { const s = bunk.point(ray)?.slot; return !!s && s !== 'bed'; }, busy: (n) => n === 'make' ? bench.on || maker.busy || things.items.some(o => (o.kind === 'wear' && (o.state === 'held' || o.state === 'send' || o.state === 'hover')) || o.kind === 'coin') : things.items.some(o => (n === 'feed' ? o.kind === 'fruit' : o.kind === 'orb' || o.kind === 'toy') && o.state !== 'rest') });
const signs = createSigns({ ship, motes, snd: Snd, buzz: hands.buzz }); // on a screen the view follows the light to its lamp and comes back, unless he is busy
let turned = false; signs.onFly = (from, to) => { turned = mode === 'screen' && data.stage > 1 && !ptr.down && !closeup() && !stations.on; if (turned) aim = [Math.atan2(EYE.x - to.x, EYE.z - to.z), Math.atan2(to.y - EYE.y, Math.hypot(to.x - EYE.x, to.z - EYE.z)) - 0.14]; }; signs.onLand = () => setTimeout(() => { if (turned && mode === 'screen' && !ptr.down && !stations.on) aim = look(); turned = false; }, 1600);
stations.onThump = () => mind.jolt(); stations.onGo = (n) => { if (mode === 'screen' && n !== 'make') aim = look(n); tabs(); }; hint.onShow = (k) => { const n = { fruit: 'feed', orb: 'play', maker: 'make' }[k]; if (!stations.on && !things.waiting && mind.state !== 'dig' && time - chose > 20 && !(n === 'make' && mode === 'screen')) stations.go(n); }; // a tip never undoes what he just chose, or turns him away from a present
const quests = createQuests({ own, data, things, hint, snd: Snd, motes, rig, today: () => mind.day(), cheer: (k) => mind.cheer(k), color: () => mind.tint(), onToy: (id) => { addToy(id, V(0.15, player.eye - 0.4, -0.45)); hint.want(id); }, word: (n) => words.tell(n) });
const words = createWords({ hint, own, calm: () => mode !== 'menu' && !menu.page && !closeup() && bench.k < 0.2 && view.k < 0.2 && !view.sat && !maker.busy, lit: () => !!data.light });
const solid = ['horn', 'cloth', 'quilt'].map(n => ship.group.getObjectByName('ship-' + n)), surface = createSurface(() => [...solid, bunk.still]); // what the Light Wand's light lands on
const ribbon = createRibbon({ things, rig, snd: Snd, motes, buzz: hands.buzz, hint, player, U }), wand = createWand({ scene, things, rig, snd: Snd, motes, buzz: hands.buzz, hint, player, U, mat, ground, surface, aim: () => (mode === 'screen' ? toRay() : null) }); 
// his own bunk: what stands in it, the view close to it, and what Xeno makes of it
const closeup = () => bench.on || view.on, fx = createBunkFx({ scene, ship, motes, snd: Snd }), bunk = createBunk({ scene, U, own, save: Save, blank: Q.has('maker') || Q.has('stage') || Q.has('egg'), motes, snd: Snd, buzz: hands.buzz, fx, renderer, rig }), view = createBunkView({ scene, camera, dolly, bunk, own, snd: Snd, buzz: hands.buzz });
const visit = createBunkVisit({ rig, bunk, view, fx, own, things, snd: Snd, motes, player, calm: () => mode !== 'menu' && !menu.page && !bench.on && !maker.busy && !stations.on && mind.state === 'home' && !ptr.down && time - chose > 20 && !hint.busy });
const catching = createFlyCatch({ fx, rig, player, camera, snd: Snd, buzz: hands.buzz });
mind.games = [ribbon, wand, visit]; maker.setBunk(bunk); bench.setBunk(bunk); const openBunk = (slot) => { if (!data.born) { hint.flash('Hatch The Egg First'); return; } bench.close(); stations.go(null); view.open(slot); };
bench.onSee = openBunk; view.onMore = (slot) => { if (mode === 'vr') { view.rise(); maker.open(slot); stations.go('make'); } else { view.close(); openMaker(slot); } };
const addToy = (id, from) => ({ disc, ribbon: ribbon.add, wand: wand.add })[id]?.(from);
for (const it of CATALOG) if (own.has(it.id)) wear.add(it); for (const id of own.s.toys) addToy(id);
rig.onStep = (k, speed) => { if (rig.size > 0.4 || speed > 2) Snd.play('step', { at: rig.pos, power: clamp(rig.size * 0.5 + speed * 0.05, 0.05, 1) }); };
const cards = () => cardsNow({ data, own, screen: mode !== 'vr' }), panel = createPanel({ scene, snd: Snd, buzz: hands.buzz, cards, onSound: () => sound() }), menu = createMenu({ cards, snd: Snd, onSound: () => sound(), onLeave: () => stop() });
const warm = createWarm({ U, rig, snd: Snd, motes, on: () => own.job()?.id === 'loom' });
const aura = createAura({ scene, U, rig, things, ground, pad: () => dais });
let egg = null, hatching = 0; const face = { p: V(), r: 0.2 }; const blob = shadows();

const stature = createStature({ player, apply: () => setHeights() });
function setHeights() { // everything sits at a good height for whoever is playing, sitting or standing
  const up = player.vr ? clamp((1.64 - player.eye) / 3, 0, 0.12) : 0; /* the shorter he is, the higher fruit and toys: a short arm has less left over for reaching down */ { const bowl = player.eye + (player.vr ? 0.08 : 0); things.setEye(player.eye + up, bowl); maker.setEye(bowl); } /* in the headset the Maker stands a little higher, so he needn't stoop to the jar */ stations.setEye(player.eye + up, player.vr); panel.setEye(player.eye); dais.goal = data.stage >= 3 ? 0 : clamp(player.eye - (data.born ? 0.42 + 1.12 * sizeOf(data) : 0.72), 0.12, 0.92);
}
function shadows() { // soft dark patches under the creature, its paws and loose things
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.5, 'rgba(0,0,0,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: 0x05031a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 12); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); const d = new THREE.Object3D(), e = V();
  return () => { let n = 0; const under = (x, z) => (rig.perch && Math.hypot(x - BUNK.x, z - BUNK.z) < 1 ? BUNK.top : ground(x, z)), put = (x, z, w, l, turn, lift) => { const y = under(x, z), k = clamp(1 - lift * 1.1, 0, 1); /* the higher, the smaller, down to nothing */ d.position.set(x, y + 0.006, z); d.rotation.set(0, turn, 0); d.scale.set(w * k, 1, l * k); d.updateMatrix(); m.setMatrixAt(n++, d.matrix); };
    if (rig.group.visible) { const s = rig.size, lift = Math.max(0, rig.pos.y - under(rig.pos.x, rig.pos.z)); put(rig.pos.x, rig.pos.z, 0.85 * s, 1.5 * s, rig.yaw, lift); for (const l of ['FL3', 'FR3', 'HL3', 'HR3']) { e.setFromMatrixPosition(rig.bones[rig.I[l]].matrixWorld); put(e.x, e.z, 0.42 * s, 0.48 * s, 0, Math.max(0, e.y - under(e.x, e.z) - 0.1 * s) * 2); } }
    for (const o of things.items) if (n < 11 && (o.state === 'free' || o.state === 'hover')) put(o.pos.x, o.pos.z, o.r * 2.6, o.r * 2.6, 0, (o.pos.y - ground(o.pos.x, o.pos.z)) * 0.6); if (egg) put(0, dais.z, 0.4, 0.4, 0, 0); if (n < 12 && bunk.at('bed')) bunk.shade(m, n++); m.count = n; m.instanceMatrix.needsUpdate = true; };
}

// ---------------------------------------------------------------- hands on a screen: point, press and drag
let mode = 'menu', paused = false, chose = -99; const el = renderer.domElement, ray = new THREE.Raycaster(), ptr = { x: 0, y: 0, down: false, kind: null, vx: 0, vy: 0, dist: 0.9, hover: false }, tmp = V(), tmp2 = V();
const toRay = () => { ray.setFromCamera({ x: ptr.x / innerWidth * 2 - 1, y: 1 - ptr.y / innerHeight * 2 }, camera); return ray.ray; };
function pointAt() { // what the pointer is over: an item, the creature or the egg
  const r = toRay(); if (view.on) return catching.point(r, view.point(r)); let best = null, bd = 9; for (const o of things.items) { if (o.state === 'held' || (o.state === 'worn' && !bench.on) || o.state === 'send' || o.state === 'fly' || o.kind === 'coin' || (bench.on && o.kind !== 'wear') || o.scale < 0.7) continue; const d = r.distanceToPoint(o.pos), k = o.pos.distanceTo(r.origin) - (o.state === 'worn' ? rig.size : o.state === 'mouth' ? rig.size * 0.2 : 0); if (d < o.r + (o.state === 'worn' ? 0 : 0.035) && k < bd && k < (bench.on ? 6 : 1.8)) { bd = k; best = { kind: 'item', o, p: o.pos, d: k }; } }
  const s = new THREE.Sphere(), was = best; if (rig.group.visible) for (const B of rig.balls) { s.set(B.p, B.r); if (r.intersectSphere(s, tmp)) { const k = tmp.distanceTo(r.origin); if (k < bd && k < (bench.on ? 6 : 2.4)) { bd = k; best = PETS.includes(B.zone) ? { kind: 'pet', p: tmp.clone(), d: k } : was; } } }
  const five = bench.on || best?.kind === 'item' ? null : mind.five; if (five && r.distanceToPoint(five.p) < five.r) { bd = five.p.distanceTo(r.origin); best = { kind: 'five', p: five.p, d: bd }; } // the paw it holds up
  const st = bench.on || best?.kind === 'item' || stations.k('play') < 0.9 ? null : things.pointStand(r); if (st && st.d < bd) { bd = st.d; best = st; }
  const go = bench.on ? null : stations.point(r); if (go && go.d < bd) { bd = go.d; best = go; }
  const bk = bench.on || best || !data.born ? null : bunk.point(r); if (bk) { bd = bk.d; best = bk; }
  const m = stations.k('make') < 0.9 ? null : maker.point(r); if (m && m.d < bd) { bd = m.d; best = m; }
  if (egg && !egg.done) { s.set(egg.mid, 0.19); if (r.intersectSphere(s, tmp)) { const k = tmp.distanceTo(r.origin); if (k < bd) best = { kind: 'egg', p: tmp.clone(), d: k }; } } return bench.on ? best : catching.point(r, best);
}
el.addEventListener('pointerdown', (e) => { if (mode !== 'screen' || ptr.down) return; el.setPointerCapture?.(e.pointerId); Object.assign(ptr, { id: e.pointerId, x: e.clientX, y: e.clientY, down: true, vx: 0, vy: 0, at: performance.now() }); const h = pointAt(); ptr.kind = h ? h.kind : 'look'; if (h?.o?.kind === 'crystal') { if (h.o.moss) things.rub(h.o, toRay(), 4); else things.take(h.o); ptr.kind = 'took'; } if (h?.kind === 'fly') catching.tap(h); ptr.o = h?.o; ptr.slot = h?.slot; ptr.worn = h?.o?.state === 'worn'; ptr.call = !closeup() && things.out && stations.k('play') > 0.9 && (h && h.kind !== 'station' ? h.o?.state === 'rest' && (h.o.kind === 'orb' || h.o.kind === 'toy') : things.nearStand(toRay())); /* a tap here calls the toys back, a drag still takes the toy or turns the view. The Maker's hatch right behind it waits its turn */ if (h?.o?.kind === 'wear' && bench.on) maker.select(h.o.it); ptr.x0 = e.clientX; ptr.y0 = e.clientY; ptr.t0 = performance.now(); if (h?.kind === 'maker') { if (bench.on) maker.tap(h.part); else openMaker(); } if (h?.kind === 'five') mind.five.tap = hands.list[0]; if (h?.kind === 'stand') things.recall(); if (h?.kind === 'station' && !ptr.call) pick(h.name); if (h?.kind === 'bunk' && view.on) view.tap(h.slot); ptr.dist = h?.d || 0.9; });
el.addEventListener('pointermove', (e) => { if (mode !== 'screen' || (ptr.down && e.pointerId !== ptr.id)) return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y, now = performance.now(), dt = Math.max(1, now - (ptr.at || now)) / 1000; ptr.at = now; ptr.vx += (dx / dt - ptr.vx) * 0.5; ptr.vy += (dy / dt - ptr.vy) * 0.5; ptr.x = e.clientX; ptr.y = e.clientY; ptr.hover = e.pointerType === 'mouse'; if (ptr.down && ptr.kind === 'took' && ptr.o?.moss) things.rub(ptr.o, toRay()); if (ptr.down && (ptr.kind === 'look' || ptr.kind === 'bunk' || ptr.kind === 'fly') && !closeup()) { aim = null; yaw += dx * 0.004; pitch = clamp(pitch + dy * 0.004, -1.2, 0.8); } });
const up = (e) => { if (e.pointerId !== ptr.id) return; if (ptr.down && mode === 'screen') letGo(e); if (performance.now() - ptr.at > 90) ptr.vx = ptr.vy = 0; ptr.down = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
const openMaker = (shelf) => { if (data.born) { stations.go('make'); bench.open(typeof shelf === 'string' ? shelf : null); } else hint.flash('Hatch The Egg First'); };
let mine = null; // the place he picked himself, not one a tip brought over: a second tap sends only that one home
const pick = (n) => { chose = time; mine = n; if (n && n === stations.on && n !== 'make') { stations.go(n); if (mode === 'screen') aim = look(n); Snd.play('scan', { vol: 0.35 }); for (const o of things.items) if (o.kind === (n === 'feed' ? 'fruit' : 'orb') && o.state === 'rest') motes.puff(o.pos, { n: 18, color: o.color, speed: 0.35, size: 0.02 }); return; } if (n === 'make') openMaker(); else if (!data.born) hint.flash('Hatch The Egg First'); else stations.go(n); }, tabs = () => { if (!stations.on) mine = null; for (const [id, n] of [['btnFeed', 'feed'], ['btnPlay', 'play'], ['btnMaker', 'make']]) $(id).classList.toggle('on', stations.on === n); };
function letGo(e) { // a swipe flips through the Maker's things; something to wear goes on with a tap, or when he lets go over Xeno, and comes off the same way
  const dx = e.clientX - ptr.x0, moved = Math.hypot(dx, e.clientY - ptr.y0) > 10; if (ptr.call && !moved && performance.now() - ptr.t0 < 450) { const t = ptr.o; if (t?.hand) { t.hand.holding = null; t.hand = null; t.state = 'home'; t.t = 0; } things.recall(); return; } const o = ptr.kind === 'item' && ptr.o?.kind === 'wear' ? ptr.o : null; if (ptr.kind === 'bunk' && !moved && !closeup()) { if (view.quick(ptr.slot)) bunk.use(ptr.slot); else openBunk(null); return; } if (!closeup() && ptr.kind === 'look' && !moved && !stations.point(toRay()) && signs.pointsAt(toRay()) !== null) signs.touch(); if (bench.on && (ptr.kind === 'look' || ptr.kind === 'maker') && moved) bench.swipe(dx); if (!o || !rig.group.visible) return; if (ptr.worn && !moved) { if (o.hand) { o.hand.holding = null; o.hand = null; } own.wear(o.slot, o.it.id); o.state = 'worn'; wear.off(o); return; } if (o.state === 'worn') return;
  const r = toRay(); if (!moved || rig.balls.some(B => r.distanceToPoint(B.p) < B.r + 0.05) || r.distanceToPoint(rig.head) < rig.size * 0.6) wear.send(o);
}
function screenHand(dt) {
  if (aim) { const k = 1 - Math.exp(-dt * 4.5); yaw += (aim[0] - yaw) * k; pitch += (aim[1] - pitch) * k; if (Math.abs(aim[0] - yaw) + Math.abs(aim[1] - pitch) < 0.002) aim = null; } if (stations.on === 'make' && !bench.on) stations.go(null);
  camera.position.copy(EYE); camera.position.z += 0.3 * Math.max(stations.k('feed'), stations.k('play')); camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); bench.view(camera, dt, FOV()); view.view(camera, dt); const h = hands.list[0], hit = !h.holding && (ptr.down ? ptr.kind !== 'look' && ptr.kind !== 'bunk' && ptr.kind !== 'fly' : ptr.hover) ? pointAt() : null; let squeeze = 0;
  if (ptr.down && ptr.kind === 'item') { squeeze = 1; if (h.holding?.toy === 'wand') camera.localToWorld(tmp.set(Math.min(0.2, 0.26 * camera.aspect), -0.2, -0.55)); else if (h.holding) { const r = toRay(), food = h.holding.kind === 'fruit' || h.holding.kind === 'wear', far = food && rig.group.visible ? clamp((h.holding.slot === 'hat' ? rig.head : rig.mouth).distanceTo(r.origin), 0.5, bench.on ? 6 : 1.4) : 0.8; ptr.dist += (far - ptr.dist) * Math.min(1, dt * 3); tmp.copy(r.direction).multiplyScalar(ptr.dist).add(r.origin); } else tmp.copy(ptr.o.pos); if (!h.on) { h.tip.copy(tmp); } h.reach(tmp, h.tip.distanceTo(tmp) < 0.1 || h.holding ? 1 : 0, dt); return; }
  if (hit) { if (!h.on) h.tip.copy(hit.p); tmp.copy(hit.p); if (!ptr.down) tmp.addScaledVector(toRay().direction, -0.1); h.reach(tmp, 0, dt); } else if (h.holding) h.reach(h.tip, 0, dt); else { h.on = h.mesh.visible = false; }
}
function fling(h, out) { if (mode === 'vr') { hands.fling(h, out); if (out.length() > 0.9) out.multiplyScalar(1.15); return; } const k = Math.hypot(ptr.vx, ptr.vy) / innerHeight; out.set(0, 0, 0); if (k > 0.5) { const p = clamp(k * 1.5, 1.6, 4.6); tmp2.set(clamp(ptr.vx / innerHeight * 0.5, -0.8, 0.8), 0, -1).normalize().applyAxisAngle(V(0, 1, 0), yaw); out.copy(tmp2).multiplyScalar(p).setY(1.1 + p * 0.22); } }

// controllers: thumbstick to turn or step around the room
const latch = [0, 0];
function sticks(dt) { for (const h of hands.list) { const g = h.src?.gamepad; if (!g || h.bare || g.axes.length < 4) continue; const x = g.axes[2], y = g.axes[3]; if (view.sat) { if (h.src.handedness === 'left' && Math.hypot(x, y) > 0.7) view.rise(); if (h.src.handedness === 'left') continue; } if (h.src.handedness === 'left') { if (Math.hypot(x, y) > 0.2) { camera.getWorldDirection(tmp).setY(0).normalize(); tmp2.set(-tmp.z, 0, tmp.x); dolly.position.addScaledVector(tmp, -y * dt * 1.1).addScaledVector(tmp2, x * dt * 1.1); camera.getWorldPosition(tmp); const X = tmp.x, Z = tmp.z + 2.5, d = Math.hypot(X, Z); if (d > 6) { dolly.position.x -= X - X / d * 6; dolly.position.z -= Z - Z / d * 6; } } } else if (!latch[h.i] && Math.abs(x) > 0.7) { latch[h.i] = 1; camera.getWorldPosition(tmp); const a = -Math.sign(x) * Math.PI / 6; dolly.position.sub(tmp).applyAxisAngle(V(0, 1, 0), a).add(tmp); dolly.rotation.y += a; } else if (Math.abs(x) < 0.3) latch[h.i] = 0; } }

// ---------------------------------------------------------------- starting and stopping
function start(m) {
  mode = m; player.vr = m === 'vr'; Snd.init(camera); Snd.pause(false); Snd.setLevels(muted ? { voice: 0, sfx: 0, ship: 0 } : LEVELS); $('start').style.display = 'none'; $('hud').style.display = m === 'screen' ? 'flex' : 'none'; $('go').style.display = m === 'screen' && data.born ? 'flex' : 'none'; stations.go(null, true); [yaw, pitch] = look(); tabs(); hint.setMode(m); panel.show(m === 'vr'); if (m === 'vr') { stature.start(); mind.fits(); } if (m === 'screen') { player.eye = EYE.y; setHeights(); dais.height = dais.goal; }
  if (!data.born) { egg ||= createEggNow(); rig.group.visible = false; hint.want('egg'); }
  else { rig.group.visible = true; mind.arrive('wake'); } hud(); status.wake();
}
function stop() { mode = 'menu'; player.vr = false; menu.close(); bench.close(true); view.close(true); maker.face(0, EYE); camera.fov = FOV(); camera.updateProjectionMatrix(); hands.hide(); panel.show(false); mind.set('off'); if (data.born) { data.seen = Date.now(); save(); showcase(); } Snd.pause(true); $('start').style.display = 'flex'; $('hud').style.display = $('go').style.display = 'none'; dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0); card(); }
function showcase() { rig.group.visible = !!data.born; if (egg && data.born) { egg.remove(); egg = null; } dais.height = dais.goal; things.tidy(); mind.snapSize(); mind.home(rig.pos); rig.yaw = 0.35; rig.vel.set(0, 0, 0); rig.pose({ sit: data.stage < 4 ? 1 : 0, fins: 0.5, lids: 0.9 }); rig.snap(); }
function nextDay() { if (mode === 'menu' || !data.born || !data.day || data.day === mind.day()) return; const m = mode, seen = data.seen; stop(); data.seen = seen; start(m); } // the game was left open overnight: a new day starts, as if he had just come in
async function enterVR() { try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] }); s.addEventListener('end', stop); s.addEventListener('visibilitychange', () => { Snd.pause(s.visibilityState === 'hidden'); if (s.visibilityState === 'visible') nextDay(); }); await renderer.xr.setSession(s); start('vr'); } catch (e) { console.warn('VR did not start:', e); $('xrnote').textContent = 'VR did not start. Please try again.'; } }
$('btnVR').onclick = enterVR; $('btnScreen').onclick = () => start('screen'); $('btnMenu').onclick = () => menu.open('home'); $('btnHelp').onclick = $('btnHow').onclick = () => menu.open('help'); $('btnMaker').onclick = openMaker; for (const [id, n] of [['btnFeed', 'feed'], ['btnPlay', 'play']]) $(id).onclick = () => pick(stations.on === n && mine === n ? null : n);
const LEVELS = { voice: 1, sfx: 0.9, ship: 0.6 }; let muted = !!Save.json('sound', {})?.muted; function sound() { muted = !muted; Save.set('sound', { muted }); Snd.setLevels(muted ? { voice: 0, sfx: 0, ship: 0 } : LEVELS); hud(); }
addEventListener('visibilitychange', () => { paused = document.hidden && mode === 'screen'; if (mode !== 'menu') Snd.pause(document.hidden); if (document.hidden && data.born && mode !== 'menu') { data.seen = Date.now(); save(); } if (!document.hidden && mode === 'screen') nextDay(); });
addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.defaultPrevented) return; if (menu.page) menu.close(); else if (mode === 'screen') menu.open('home'); });
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) { $('btnVR').hidden = $('btnVR').disabled = false; $('xrnote').textContent = 'Put the controllers down. Bare hands work best!'; } }).catch(() => {});
function card() { const s = STAGES[data.stage - 1]; $('sub').textContent = !data.born ? 'Something in this egg chose you. Wake it up.' : `Your ${s.name} is waiting for you.`; $('btnScreen').textContent = matchMedia('(pointer: coarse)').matches ? 'Play With Touch' : 'Play On Screen'; $('facts').innerHTML = data.born ? `<span><b>${s.name}</b>Size ${data.stage} Of ${Math.max(TOP, data.stage)}</span><span><b>${own.left()}</b>Crystals</span><span><b>Day ${dayNumber(data)}</b>Together</span>` : ''; }
const next = () => { const s = data.stage < TOP && STAGES[data.stage]; return s ? s.name.toLowerCase() : ''; }, status = createStatus({ el: $('status'), onMission: () => menu.open('help', null, 'jobs') });
function hud() {
  const l = lights(data), fed = data.born ? { n: l.n, of: l.of, color: '#' + (FOOD[l.food] || 0xcfc8ff).toString(16).padStart(6, '0') } : null;
  const g = growth(data), grow = data.born ? g && { ...g, next: next() } : { of: 1, done: 0, part: +(egg?.warm || 0).toFixed(1), next: '' }, mission = data.born ? missionLive(own) : null; status.set({ name: data.born ? STAGES[data.stage - 1].name : 'Egg', day: data.born ? `Day ${dayNumber(data)}` : 'Keep It Warm', grow, lights: fed, crystals: own.left(), mission });
  const n = played(data), info = data.born ? { name: STAGES[data.stage - 1].name, day: `Day ${dayNumber(data)} Together`, grow, lights: fed, crystals: own.left(), tasks: [['Pet Xeno Today', petted(data)], ['Play Together Today', n >= FETCHES, n, FETCHES]], live: mission || wishLive(own), muted } : { name: 'Egg', day: 'Warm It To Hatch It', grow, tasks: [], live: null, muted }; panel.set(info); menu.set(info); }

// 5 quick taps on the version label open dev mode, like the hub's label. It has its own save, so his is written down first
{ let taps = 0, t0 = 0; $('ver').onclick = () => { const now = Date.now(); if (now - t0 > 2500) taps = 0; t0 = now; if (++taps < 5) return; taps = 0; if (dev) { dev.flip(true); return; } if (mode !== 'menu') stop(); else if (data.born) save(); location.href = './?dev=1#panel'; }; }
// dev mode (?dev=1): the panel changes data and own.s, then calls this to show the result, like a fresh visit
let dev = null; function restage() {
  if (egg) { egg.remove(); egg = null; } hatching = 0; U.uFlash.value = 0; things.tidy(); const B = bodyFor(data.stage); rig.wear(B.A, B.g); mind.clear(); hint.forget(); words.clear(); mind.snapSize(); signs.snap(); Snd.setGrowth((data.stage - 1) / 3);
  if (mode !== 'menu') { setHeights(); start(mode); return; } if (!data.born) egg = createEggNow(); setHeights(); showcase(); card(); hud();
}
if (Q.has('dev')) import('./dev.js').then(m => { dev = window.__xeno.dev = m.createDev({ scene, hands, things, wear, own, data, rig, U, hint, mind, snd: Snd, addToy, restage, player, save, mode: () => mode }); });

// ---------------------------------------------------------------- loop
let time = 0, hudT = 0, last = 0, asking = false;
function step(dt) {
  time += dt;
  if (mode === 'vr') { sticks(dt); hands.update(dt, 'vr'); camera.getWorldPosition(player.head); { const was = stature.ready; if (!view.sat) stature.update(dt, camera.position.y, mind.touched || hands.list.some(h => h.on && (h.holding || h.near))); if (!was && stature.ready) dais.height = dais.goal; } }
  else if (mode === 'screen') { screenHand(dt); hands.update(dt, 'screen'); player.head.copy(camera.position); }
  else { const t = time * 0.12; camera.position.set(Math.sin(t) * 0.35, 1.25, 0.75); camera.lookAt(0, (data.stage > 2 ? 0.95 : 0.85) - (camera.aspect < 1 ? 0.55 : 0), -1); player.head.set(0.5, 1.3, 0.6); }
  // the dais slides to the right height, and sinks into the floor once Xeno has outgrown it
  const away = data.stage < 3 || rig.pos.y < 0.03 || Math.hypot(rig.pos.x, rig.pos.z - dais.z) > dais.r + 0.2; if (away) dais.height += clamp(dais.goal - dais.height, -dt * 0.25, dt * 0.25); if (data.stage >= 3 && dais.height > 0.02 && mode !== 'menu' && rig.pos.y > 0.05 && !rig.air && mind.state === 'home') mind.set('return'); ship.dais.setHeight(Math.max(0, dais.height));
  if (egg) { egg.at(0, dais.height, dais.z); egg.update(dt, time, mode === 'menu' ? [] : hands.list, hands.buzz); if (egg.done) { egg.remove(); egg = null; } }
  if (hatching > 0 && (hatching -= dt) <= 0) { rig.group.visible = true; setHeights(); mind.arrive('hatch'); words.tell('hello'); if (mode === 'screen') $('go').style.display = 'flex'; }
  if (things.plea) stations.at('feed').glow = 0.6 + 0.4 * Math.sin(time * 6); if (things.plea !== asking) { asking = things.plea; $('btnFeed').classList.toggle('ask', asking); if (asking) words.tell('empty'); }
  stations.update(dt, mode === 'vr' && !view.sat ? hands.list.filter(h => data.born && h.on && !maker.over[h.i] && !view.over[h.i]) : [], mode, player.head);
  if (mode !== 'menu') { if (rig.group.visible && data.born) { mind.passing(stations.mover, dt); mind.update(dt, time, hands.list); warm.update(dt, mind.warmth, mind.stroked); } things.update(dt, hands.list, mode); maker.update(dt, hands.list, mode); quests.update(dt); } else { rig.want.look = player.head; things.update(dt, [], mode); maker.update(dt, [], 'screen'); }
  if (rig.group.visible) { jaws.open(); rig.update(dt, time); } wear.update(dt); if (rig.group.visible) { jaws.carry(dt); mind.meal.carry(dt); } ribbon.update(dt); wand.update(dt); shade.update(); visit.tick(dt); bunk.update(dt, mode === 'vr' && view.sat ? hands.list : []); catching.update(dt, mode === 'vr' ? hands.list : []); if (mode === 'vr') view.reach(dt, data.born ? hands.list.filter(h => !stations.taken[h.i] && !maker.over[h.i]) : []);
  dev?.update(dt); Snd.update(dt); if (rig.group.visible) rig.want.jaw = Snd.mouth; blob(); if (mode === 'vr') panel.update(dt, hands.list); motes.update(dt, renderer.getDrawingBufferSize(sz).y * 0.6);
  face.p.copy(rig.group.visible ? rig.head : egg?.mid || EYE); face.r = rig.group.visible ? rig.size * 0.42 : 0.2; words.update(); hint.update(dt, player.head, face, !rig.group.visible || rig.pos.distanceTo(mind.home(tmp)) < 0.3, data.stage >= 3); if (menu.page || bench.k > 0.2 || view.k > 0.2 || ((mind.state === 'game' || mind.state === 'eat') && !hint.busy)) hint.mesh.visible = false; signs.update(dt, { ring: data.born ? ring(data) : egg?.warm || 0, stage: data.born ? data.stage : 0, at: rig.balls[0]?.p || rig.pos, live: mode !== 'menu', hands: mode === 'vr' ? hands.list.filter(h => !stations.taken[h.i]) : [] }); ship.react({ rig, joy: mind.joy, state: mind.state, glow: U.uGlow.value, hands: hands.list, head: player.head, lit: aura.lit }); ship.update(dt, time); fx.update(dt, time); aura.update(time, rig.group.visible); if ((hudT -= dt) < 0) { hudT = 0.4; hud(); ship.shade(rig.group); for (const o of things.items) if (o.kind !== 'wear' && o.kind !== 'coin' && o.kind !== 'toy') ship.shade(o.mesh); else o.mesh.castShadow = o.state === 'worn' && o.slot === 'hat'; } if (mode !== 'menu') sculptAhead();
}
const sz = new THREE.Vector2();
function loop(now) { const dt = Math.min(Math.max(0, now - last) / 1000, 0.05); last = now; if (!paused) step(dt); renderer.render(scene, camera); }
function FOV() { return camera.aspect < 1 ? 82 : 62; }
function resize() { camera.aspect = innerWidth / innerHeight; camera.fov = FOV(); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); } addEventListener('resize', resize); resize();

setHeights(); dais.height = dais.goal; card();
requestAnimationFrame(() => setTimeout(() => { // let the page show first: sculpting the creature takes a moment
  const B = bodyFor(data.stage); rig.wear(B.A, B.g); Snd.follow(rig.headBone); Snd.setGrowth((data.stage - 1) / 3); if (!data.born) egg = createEggNow(); showcase(); renderer.setAnimationLoop(loop); $('btnScreen').disabled = $('btnHow').disabled = false; window.__xeno.ready = true;
}, 30));
function createEggNow() { return createEgg({ scene, U, motes, snd: Snd, onHatch: () => { data.born = Date.now(); data.day = mind.day(); data.days = 1; data.seen = Date.now(); save(); hint.done('egg'); hatching = 0.25; } }); }
window.__xeno = { catching, status, bunk, view, visit, fx, shade, signs, warm, ribbon, wand, own, wear, maker, bench, stations, quests, THREE, renderer, scene, camera, dolly, rig, mind, things, hands, data, dais, ship, hint, panel, menu, step, start, stop, player, ready: false, get mode() { return mode; }, set mode(m) { mode = m; }, get egg() { return egg; }, get state() { return mind.state; } };
