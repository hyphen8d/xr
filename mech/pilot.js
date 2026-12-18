// Mech Garage: piloting. Drop In from the workshop, sit in the cockpit of your own mech and take it
// into the Test Yard (yard.js).
//
//   const pilot = createPilot({ renderer, scene, camera, player, audio, onExit, onBolts, onResult });
//   pilot.dropIn({ mesh, parts })   Launch: the hatch closes, and he lands in the Test Yard.
//                                   mesh: the robot from the bench (optional), parts: { head, core, armL,
//                                   armR, legs, pack, name, paint: { main, trim } }
//   pilot.update(dt, t)             every frame while pilot.active
//   pilot.exit()                    back to the garage (also the Garage button, or hold Y)
//   defaultBuild()                  a ready-made robot for ?yard=1
//
// How it plays (Quest controllers):
//   - His real arms are the mech's arms, 1:1. Swing to punch; a fast punch smashes a crate to planks.
//   - Trigger fires that arm's wrist Zap Blaster. Grip grabs a crate; let go to throw it.
//   - Left stick walks at a steady pace (towards where he looks). Right stick snap turns 30 degrees.
//   - A hops on jump jets (Jet Pack only). X starts Crate Smash. Hold Y to go back to the garage.
//   - The dashboard buttons do the same (push them with a fist).
//
// Comfort (seated kid): the cockpit frame and dashboard never move relative to him while the world moves.
// No camera shake, ever: hits are rumble, sparks and dashboard lights. Turning is snap-only, walking is
// steady with a soft edge fade, and everything happens in front of him.
//
// Scale: the player rig is scaled up S times, so his arms are mech arms and the yard (in real metres) looks
// right from a 9 m tall mech. Everything in the cockpit is modelled in real metres around his head.
import * as THREE from 'three';
import { createYard } from './yard.js';
import { createHaptics } from '../stomp/haptics.js';
import { assembleMech } from './parts.js';

const S = 7.5;                 // how many times bigger than him the mech is
const WALK = { walker: 6.5, treads: 7.5 }; // world metres per second
const SNAP = Math.PI / 6;      // 30 degree snap turn
const EYE = 1.2;               // the cockpit is modelled for this eye height, then moved to fit him
const FIST_R = 0.14;           // fist reach for hits, in his metres (about 1 m on the mech)
const ZAP_EVERY = 0.22;

export function defaultBuild() {
  return { mesh: null, parts: { head: 'sentry', core: 'bulwark', armL: 'fist', armR: 'claw', legs: 'walker', pack: 'jetPack', name: 'Iron Rex', paint: { main: 0x2f6fb4, trim: 0xf0b323 } } };
}

// ---------- textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// armour plate: near-white so paint colours it; panel lines, rivets, chipped edges, a few stencils
function armorTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f2f2f0'; g.fillRect(0, 0, w, h);
    const r = rnd(17);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.04})`; g.fillRect(r() * w, r() * h, 2, 2); }
    g.strokeStyle = 'rgba(20,20,25,0.55)'; g.lineWidth = 2;
    g.strokeRect(6, 6, w - 12, h - 12); g.beginPath(); g.moveTo(w * 0.55, 6); g.lineTo(w * 0.55, h * 0.45); g.lineTo(w - 6, h * 0.45); g.moveTo(6, h * 0.7); g.lineTo(w * 0.4, h * 0.7); g.lineTo(w * 0.48, h - 6); g.stroke();
    g.fillStyle = 'rgba(20,20,25,0.6)'; for (let x = 16; x < w - 8; x += 26) { g.beginPath(); g.arc(x, 14, 2.2, 0, 7); g.fill(); g.beginPath(); g.arc(x, h - 14, 2.2, 0, 7); g.fill(); }
    for (let i = 0; i < 26; i++) { const x = r() < 0.5 ? r() * 18 : w - r() * 18, y = r() * h; g.fillStyle = 'rgba(70,70,75,0.55)'; g.fillRect(x, y, 2 + r() * 6, 1 + r() * 3); } // chipped paint at the edges
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(60,50,40,${0.06 + r() * 0.08})`; g.fillRect(r() * w, r() * h, 1, 10 + r() * 30); }
    g.fillStyle = 'rgba(20,20,25,0.45)'; g.font = 'bold 14px Arial, sans-serif'; g.fillText('MG-01', w * 0.62, h * 0.35); g.fillText('▲ 04', 16, h * 0.62);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#222' : '#e8b31c'; g.fillRect(w * 0.6 + i * 14, h * 0.8, 14, 10); }
  });
}
// dark gunmetal for frames, joints and the cockpit
function metalTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5b6068'; g.fillRect(0, 0, w, h);
    const r = rnd(29);
    for (let i = 0; i < 4000; i++) { const v = 70 + r() * 50 | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 10},0.25)`; g.fillRect(r() * w, r() * h, 1 + r() * 10, 1); } // brushed
    g.strokeStyle = 'rgba(10,10,12,0.7)'; g.lineWidth = 2;
    for (const [x, y, ww, hh] of [[8, 8, 110, 70], [128, 8, 120, 120], [8, 90, 110, 158], [128, 138, 120, 110]]) { g.strokeRect(x, y, ww, hh); g.fillStyle = 'rgba(10,10,12,0.7)'; for (const [a, b] of [[x + 6, y + 6], [x + ww - 6, y + 6], [x + 6, y + hh - 6], [x + ww - 6, y + hh - 6]]) { g.beginPath(); g.arc(a, b, 2.2, 0, 7); g.fill(); } }
    for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(200,205,215,${r() * 0.18})`; g.lineWidth = 1; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30); g.stroke(); } // scratches
    g.fillStyle = 'rgba(232,179,28,0.85)'; g.fillRect(136, 112, 40, 8); g.fillStyle = '#222'; for (let i = 0; i < 5; i++) g.fillRect(138 + i * 8, 112, 4, 8);
  });
}

// ---------- geometry helpers ----------
const UP = new THREE.Vector3(0, 1, 0);
function merge(list) {
  let n = 0;
  const parts = list.map(([g, m, col]) => { const gg = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m); n += gg.attributes.position.count; return [gg, new THREE.Color(col)]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), colr = new Float32Array(n * 3);
  let o = 0;
  for (const [g, c] of parts) {
    const k = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < k; i++) { colr[(o + i) * 3] = c.r; colr[(o + i) * 3 + 1] = c.g; colr[(o + i) * 3 + 2] = c.b; }
    o += k; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  out.computeBoundingSphere();
  return out;
}
const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 10), cylZ = new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2), cylX = new THREE.CylinderGeometry(1, 1, 1, 10).rotateZ(Math.PI / 2), sph = new THREE.SphereGeometry(1, 10, 8);
const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// a box from a to b (a beam), thickness w x h
function beam(a, b, w, h) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(w, h, L));
}

// ---------- canvas screens ----------
function makeScreen(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  return { c, g: c.getContext('2d'), tex, mesh, key: '' };
}

export function createPilot({ renderer, scene, camera, player, audio = null, onExit = null, onBolts = null, onResult = null, onEnter = null } = {}) {
  const snd = (name, o) => { try { audio?.play?.(name, o); } catch (e) { /* sound is optional */ } };
  const servo = (side, v) => { try { audio?.servo?.(side, v); } catch (e) { /* optional */ } };
  const aud = (fn, ...args) => { try { return audio?.[fn]?.(...args); } catch (e) { return null; } };
  let walkLoop = null, lastIntensity = -1;

  // ---------- hands (controller grips; main.js may already own them, three.js hands us the same objects) ----------
  const hands = [0, 1].map(i => {
    const grip = renderer.xr.getControllerGrip(i);
    if (!grip.parent) player.add(grip);
    const h = { i, grip, src: null, side: i ? 'right' : 'left', prev: new THREE.Vector3(), vel: new THREE.Vector3(), pos: new THREE.Vector3(), held: -1, zapT: 0, btn: {}, arm: null };
    grip.addEventListener('connected', (e) => { h.src = e.data; h.side = e.data.handedness || h.side; });
    grip.addEventListener('disconnected', () => { h.src = null; });
    return h;
  });
  const haptics = createHaptics(hands);
  const hand = (side) => hands.find(h => h.side === side && h.src?.gamepad) || null;

  let bolts = 0;
  const yard = createYard({
    scene, audio,
    onBolt: (n) => { bolts += n; onBolts?.(n); for (const h of hands) haptics.pulse(h, 0.15, 25); },
    onDone: (r) => {
      const bonus = r.stars * 5; if (bonus) { bolts += bonus; onBolts?.(bonus); }
      onResult?.({ challenge: 'crateSmash', stars: r.stars, time: r.time, bonus });
      haptics.play(r.stars ? 'win' : 'down');
      flash(r.stars ? 0x7dff8a : 0xff5a4a, 1.5);
    },
  });

  // ---------- materials ----------
  const armorMap = armorTex(), metalMap = metalTex();
  const paintMat = new THREE.MeshPhongMaterial({ map: armorMap, color: 0x2f6fb4, shininess: 45, specular: 0x666666 });
  const trimMat = new THREE.MeshPhongMaterial({ map: armorMap, color: 0xf0b323, shininess: 45, specular: 0x666666 });
  const metalMat = new THREE.MeshPhongMaterial({ map: metalMap, vertexColors: true, shininess: 30, specular: 0x4a4f58 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x6ff0ff, toneMapped: false });

  // ---------- the cockpit (modelled around an eye at (0, EYE, 0), facing -z) ----------
  const cockpit = new THREE.Group(); cockpit.name = 'cockpit'; cockpit.visible = false; player.add(cockpit);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  {
    const f = [];
    const D = 0x3d4249, L = 0x6b717b, K = 0x24272c;
    // canopy frame: two front pillars, a brow bar, roof rails, side sills
    f.push([box, beam(V(-0.6, 0.66, -0.5), V(-0.46, 1.6, -0.62), 0.07, 0.06), D]);
    f.push([box, beam(V(0.6, 0.66, -0.5), V(0.46, 1.6, -0.62), 0.07, 0.06), D]);
    f.push([box, beam(V(-0.46, 1.6, -0.62), V(0.46, 1.6, -0.62), 0.09, 0.07), D]);
    f.push([box, beam(V(-0.46, 1.62, -0.6), V(-0.5, 1.66, 0.35), 0.06, 0.05), L]);
    f.push([box, beam(V(0.46, 1.62, -0.6), V(0.5, 1.66, 0.35), 0.06, 0.05), L]);
    f.push([box, M(0, 1.7, -0.1, 0.95, 0.04, 0.95), K]);           // roof plate, above his head
    f.push([box, beam(V(-0.62, 0.64, -0.5), V(-0.66, 0.7, 0.4), 0.08, 0.1), D]);
    f.push([box, beam(V(0.62, 0.64, -0.5), V(0.66, 0.7, 0.4), 0.08, 0.1), D]);
    // console: angled desk with a raised lip, side pods and vents
    f.push([box, M(0, 0.5, -0.47, 1.16, 0.16, 0.34), K]);
    f.push([box, M(0, 0.6, -0.42, 1.12, 0.04, 0.34, -0.35), D]);          // sloped top
    f.push([box, M(0, 0.66, -0.6, 1.16, 0.06, 0.05), L]);                 // front lip
    for (const s of [-1, 1]) {
      f.push([box, M(s * 0.5, 0.64, -0.38, 0.18, 0.12, 0.3, -0.2, s * -0.3), D]); // side pods
      for (let k = 0; k < 4; k++) f.push([box, M(s * 0.5, 0.705, -0.46 + k * 0.05, 0.13, 0.008, 0.02, -0.2, s * -0.3), K]); // vent slats
    }
    // hydraulic struts and cables running up the pillars
    for (const s of [-1, 1]) { f.push([cyl, beam(V(s * 0.66, 0.72, -0.44), V(s * 0.52, 1.5, -0.58), 0.018, 0.018).multiply(M(0, 0, 0, 1, 1, 1, Math.PI / 2)), 0x9aa0a8]); f.push([cyl, beam(V(s * 0.63, 0.7, -0.4), V(s * 0.49, 1.55, -0.55), 0.008, 0.008).multiply(M(0, 0, 0, 1, 1, 1, Math.PI / 2)), 0x1b1b1b]); }
    f.push([box, M(0, 0.425, 0.17, 1.1, 0.03, 0.52), K]);                       // cockpit floor under the seat
    for (let i = 0; i < 5; i++) f.push([box, M(0, 0.442, -0.03 + i * 0.09, 1.0, 0.006, 0.025), L]); // floor grip ribs
    f.push([box, M(0, 0.43, -0.2, 1.1, 0.03, 0.03), D]);                         // frame round the floor window
    for (const s of [-1, 1]) f.push([box, M(s * 0.42, 0.43, -0.215, 0.03, 0.03, 0.2), D]);
    const frame = new THREE.Mesh(merge(f), metalMat); cockpit.add(frame);
    // painted armour around the canopy edge (his mech's colour)
    const a = [];
    for (const s of [-1, 1]) { a.push([box, M(s * 0.74, 0.86, -0.25, 0.08, 0.5, 0.7, 0, 0, s * 0.25), 0xffffff]); a.push([box, M(s * 0.6, 1.76, -0.2, 0.3, 0.06, 0.9, 0, 0, s * -0.3), 0xffffff]); }
    a.push([box, M(0, 1.78, -0.62, 1.1, 0.1, 0.12, 0.3), 0xffffff]); // brow armour
    const armor = new THREE.Mesh(merge(a), paintMat); cockpit.add(armor);
    // floor window: look down between your knees and see your mech's legs and the ground far below
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.81, 0.2), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }));
    glass.rotation.x = -Math.PI / 2; glass.position.set(0, 0.43, -0.215); cockpit.add(glass);
    // little lights on the console
    const lights = [];
    for (let i = 0; i < 7; i++) lights.push([box, M(-0.27 + i * 0.09, 0.665, -0.575, 0.03, 0.012, 0.012), i === 3 ? 0x66ff88 : i % 2 ? 0xffb020 : 0x55d8ff]);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) lights.push([box, M(s * 0.5, 0.715, -0.3 + i * 0.03, 0.02, 0.012, 0.012, -0.2, s * -0.3), 0x55d8ff]);
    cockpit.add(new THREE.Mesh(merge(lights), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  }
  // main screen on the console, HUD strip under the brow
  const dash = makeScreen(512, 256, 0.36, 0.18); dash.mesh.position.set(0, 0.645, -0.44); dash.mesh.rotation.x = -0.95; cockpit.add(dash.mesh);
  const hud = makeScreen(512, 128, 0.4, 0.1); hud.mesh.position.set(0, 1.5, -0.66); hud.mesh.rotation.x = 0.12; cockpit.add(hud.mesh);
  // warning light strip on the brow: flashes on hits instead of any camera shake
  const warn = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0x223040, toneMapped: false }));
  warn.position.set(0, 1.565, -0.64); cockpit.add(warn);
  let flashT = 0; const flashCol = new THREE.Color();
  function flash(col, secs = 0.25) { flashCol.set(col); flashT = secs; }

  // push buttons on the console (Title Case labels)
  const BUTTONS = [
    { id: 'smash', label: 'Crate Smash', x: -0.4, col: 0xff8a1e },
    { id: 'free', label: 'Free Play', x: -0.27, col: 0x34c46a },
    { id: 'garage', label: 'Garage', x: 0.33, col: 0x4aa8ff },
  ];
  const btnGroup = new THREE.Group(); cockpit.add(btnGroup);
  for (const b of BUTTONS) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.02, 16), metalMat); base.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(base.geometry.attributes.position.count * 3).fill(0.3), 3));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.022, 16), new THREE.MeshBasicMaterial({ color: b.col, toneMapped: false }));
    cap.position.y = 0.014; base.add(cap);
    base.position.set(b.x, 0.655, -0.42); base.rotation.x = -0.35;
    const lab = makeScreen(256, 64, 0.12, 0.03); lab.g.fillStyle = '#15181c'; lab.g.fillRect(0, 0, 256, 64); lab.g.fillStyle = '#e8eef5'; lab.g.font = 'bold 36px Arial, sans-serif'; lab.g.textAlign = 'center'; lab.g.textBaseline = 'middle'; lab.g.fillText(b.label, 128, 34); lab.tex.needsUpdate = true;
    lab.mesh.position.set(0, 0.001, 0.07); lab.mesh.rotation.x = -Math.PI / 2; base.add(lab.mesh);
    b.mesh = base; b.cap = cap; b.cd = 0; btnGroup.add(base);
  }

  // hatch shutters (close around him on Drop In, open in the yard)
  const hatch = new THREE.Group(); cockpit.add(hatch);
  const shutterGeo = merge([[box, M(0, 0, 0, 1.3, 0.62, 0.04), 0xffffff], [box, M(0, -0.27, 0.025, 1.3, 0.05, 0.02), 0x888888], [box, M(0, 0.1, 0.025, 0.9, 0.02, 0.01), 0x555555]]);
  const shutTop = new THREE.Mesh(shutterGeo, paintMat), shutBot = new THREE.Mesh(shutterGeo, paintMat); shutBot.rotation.z = Math.PI;
  hatch.add(shutTop, shutBot);
  function setHatch(k) { // 0 open, 1 closed
    shutTop.position.set(0, 1.2 + 0.31 + (1 - k) * 0.62, -0.68); shutBot.position.set(0, 1.2 - 0.31 - (1 - k) * 0.62, -0.68);
    hatch.visible = k > 0.001;
  }
  setHatch(0);

  // ---------- the mech's arms ----------
  function makeArm(side, kind) {
    const s = side === 'left' ? -1 : 1;
    const g = new THREE.Group(); g.name = 'mechArm-' + side;
    // forearm + fist live on the grip: -z points out of the fist, +z back along the forearm
    const fore = new THREE.Group(); g.add(fore);
    const met = [], paint = [], trim = [];
    met.push([box, M(0, 0, 0.17, 0.07, 0.07, 0.26), 0x4a5058]);                 // forearm core
    met.push([cylZ, M(s * 0.045, 0.02, 0.17, 0.012, 0.012, 0.24), 0xb8bec6]);   // pistons
    met.push([cylZ, M(-s * 0.04, -0.03, 0.17, 0.01, 0.01, 0.22), 0xb8bec6]);
    met.push([cylX, M(0, 0, 0.32, 0.05, 0.05, 0.05), 0x30343a]);                // elbow hub
    met.push([cylZ, M(0, -0.055, -0.01, 0.022, 0.022, 0.16), 0x2a2d32]);        // wrist blaster barrel
    met.push([cylZ, M(0, -0.055, 0.08, 0.03, 0.03, 0.05), 0x3a3e44]);
    paint.push([box, M(0, 0.045, 0.16, 0.095, 0.03, 0.27, 0.05), 0xffffff]);    // top armour plate
    paint.push([box, M(s * 0.05, 0.005, 0.15, 0.02, 0.07, 0.22), 0xffffff]);    // outer plate
    trim.push([box, M(0, 0.062, 0.06, 0.06, 0.012, 0.05), 0xffffff]);            // stripe
    trim.push([box, M(0, -0.055, -0.07, 0.03, 0.03, 0.02), 0xffffff]);           // barrel shroud
    if (kind === 'claw') {
      met.push([box, M(0, 0, -0.02, 0.09, 0.07, 0.06), 0x40454c]);              // palm block
      paint.push([box, M(0, 0.04, -0.02, 0.1, 0.02, 0.07), 0xffffff]);
    } else {
      met.push([box, M(0, 0, -0.03, 0.1, 0.08, 0.08), 0x40454c]);               // hand block
      for (let k = 0; k < 4; k++) met.push([box, M(-0.036 + k * 0.024, 0.0, -0.085, 0.02, 0.06, 0.035), 0x353a40]); // curled fingers
      met.push([box, M(-s * 0.055, -0.015, -0.05, 0.025, 0.03, 0.05, 0, s * 0.3), 0x353a40]); // thumb
      paint.push([box, M(0, 0.045, -0.045, 0.11, 0.022, 0.1, -0.08), 0xffffff]); // knuckle guard
      trim.push([box, M(0, 0.02, -0.105, 0.105, 0.03, 0.012), 0xffffff]);
    }
    fore.add(new THREE.Mesh(merge(met), metalMat), new THREE.Mesh(merge(paint), paintMat), new THREE.Mesh(merge(trim), trimMat));
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10).rotateX(Math.PI / 2), glowMat); tip.position.set(0, -0.055, -0.092); fore.add(tip);
    // claw pincers that close on grip
    const pincers = [];
    if (kind === 'claw') {
      for (const [x, y, rz] of [[-0.03, 0.03, 0], [0.03, 0.03, 0], [0, -0.035, Math.PI]]) {
        const p = new THREE.Group(); p.position.set(x, y, -0.05); p.rotation.z = rz;
        const pm = new THREE.Mesh(merge([[box, M(0, 0, -0.04, 0.022, 0.02, 0.08), 0x353a40], [box, M(0, -0.012, -0.085, 0.02, 0.03, 0.02, 0.6), 0x2a2d32]]), metalMat);
        const pp = new THREE.Mesh(merge([[box, M(0, 0.012, -0.035, 0.026, 0.008, 0.06), 0xffffff]]), trimMat);
        p.add(pm, pp); fore.add(p); pincers.push(p);
      }
    }
    // upper arm: shoulder to elbow, rebuilt each frame in the player's space
    const upper = new THREE.Group(); g.add(upper);
    upper.add(new THREE.Mesh(merge([[box, M(0, 0, 0.5, 0.05, 0.06, 1), 0x3a3f46], [cylZ, M(s * 0.035, 0.03, 0.5, 0.011, 0.011, 0.92), 0xc2c8d0], [cylZ, M(-s * 0.03, -0.03, 0.5, 0.008, 0.008, 0.9), 0x1b1b1b]]), metalMat));
    const shoulder = new THREE.Group(); g.add(shoulder);
    shoulder.add(new THREE.Mesh(merge([[sph, M(0, 0, 0, 0.09, 0.09, 0.09), 0x3a3f46]]), metalMat));
    shoulder.add(new THREE.Mesh(merge([[box, M(s * 0.03, 0.07, 0, 0.2, 0.05, 0.22, 0, 0, s * -0.35), 0xffffff], [box, M(s * 0.05, 0.03, 0, 0.17, 0.04, 0.2, 0, 0, s * -0.6), 0xffffff]]), paintMat));
    return { g, fore, upper, shoulder, tip, pincers, side: s, kind };
  }

  // a simple lower body (hull, hips, legs) when no bench model is handed over
  function makeLowerBody(parts) {
    const g = new THREE.Group();
    const met = [], paint = [];
    paint.push([box, M(0, 0.33, 0.05, 0.86, 0.17, 0.62), 0xffffff]);
    met.push([box, M(0, 0.22, 0.05, 0.5, 0.1, 0.4), 0x3c4148]);
    g.add(new THREE.Mesh(merge(met), metalMat), new THREE.Mesh(merge(paint), paintMat));
    const legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.24, 0.325, 0.02); g.add(leg);
      if (parts.legs === 'treads') {
        leg.add(new THREE.Mesh(merge([[box, M(0, -0.2, -0.05, 0.16, 0.2, 0.7), 0x26292e], [box, M(0, -0.08, -0.05, 0.12, 0.08, 0.5), 0x50565e]]), metalMat));
      } else {
        leg.add(new THREE.Mesh(merge([[box, M(0, -0.08, 0, 0.12, 0.18, 0.14), 0x40454c], [cylX, M(0, -0.17, 0, 0.05, 0.08, 0.05), 0x2c3036], [box, M(0, -0.25, 0.02, 0.1, 0.16, 0.12), 0x40454c], [box, M(0, -0.31, -0.06, 0.16, 0.03, 0.28), 0x30343a]]), metalMat));
        leg.add(new THREE.Mesh(merge([[box, M(0, -0.07, -0.07, 0.13, 0.14, 0.03), 0xffffff], [box, M(0, -0.25, -0.05, 0.11, 0.12, 0.03), 0xffffff]]), paintMat));
      }
      legs.push(leg);
    }
    return { g, legs };
  }

  // ---------- state ----------
  let active = false, phase = 'off', pt = 0, build = null, arms = [], body = null, bodyLegs = [], walkPhase = 0;
  const saved = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3(1, 1, 1), camPos: new THREE.Vector3(), camQuat: new THREE.Quaternion() };
  const vel = new THREE.Vector3(); let stepT = 0, snapArmed = true, hop = null, yHold = 0, garageArm = 0, leaving = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tq = new THREE.Quaternion(), headW = new THREE.Vector3(), fwdW = new THREE.Vector3(), tm = new THREE.Matrix4();

  // full-view fade (and the soft edge fade while walking), both on the camera
  const fade = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  fade.renderOrder = 1000; fade.visible = false; fade.frustumCulled = false;
  const vigMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float k; varying vec2 vU; void main(){ float d = length(vU-0.5)*2.0; float a = smoothstep(0.55, 1.0, d) * k; gl_FragColor = vec4(0.0,0.0,0.0,a); }',
  });
  const vignette = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), vigMat); vignette.position.z = -0.12; vignette.renderOrder = 999; vignette.visible = false; vignette.frustumCulled = false;
  camera.add(fade, vignette);
  renderer.xr.addEventListener('sessionend', () => { if (active) finishExit(); }); // taking the headset off lands you back in the garage

  const xr = () => renderer.xr.isPresenting;
  const eyeY = () => (xr() ? camera.position.y : EYE);

  // ---------- Drop In ----------
  function dropIn(b) {
    build = b && b.parts ? b : defaultBuild();
    const p = build.parts, paint = p.paint || defaultBuild().parts.paint;
    paintMat.color.set(paint.main); trimMat.color.set(paint.trim ?? 0xf0b323);
    for (const a of arms) a.g.removeFromParent();
    arms = hands.map(h => { const a = makeArm(h.side, (h.side === 'left' ? p.armL : p.armR) || 'fist'); h.arm = a; player.add(a.g); return a; });
    if (body) body.removeFromParent();
    body = null; bodyLegs = [];
    // his robot from the bench, built fresh at full size under the cockpit (its head and arms become the cockpit and his arms)
    let m = null;
    try { m = assembleMech(p, paint); } catch (e) { m = null; }
    if (m) {
      m.rotation.set(0, Math.PI, 0); m.updateMatrixWorld(true);
      // he sits where the core is, so below the cockpit floor he sees his mech's legs walking
      const legsObj = m.getObjectByName('legs') || m.children.find(c => c.userData?.slot === 'legs');
      for (const c of m.children) if (c !== legsObj) c.visible = false;
      const bb = new THREE.Box3().setFromObject(legsObj || m), top = bb.max.y;
      const k = 0.43 / Math.max(0.01, top - bb.min.y); // hips just under the cockpit floor
      m.scale.setScalar(k); m.position.set(0, -bb.min.y * k, -0.02);
      body = m; bodyLegs = [];
    } else {
      const lb = makeLowerBody(p); body = lb.g; bodyLegs = lb.legs;
    }
    cockpit.add(body);
    // the cockpit appears around him in the garage, hatch open, then closes
    saved.pos.copy(player.position); saved.quat.copy(player.quaternion); saved.scale.copy(player.scale);
    saved.camPos.copy(camera.position); saved.camQuat.copy(camera.quaternion);
    fitCockpit();
    cockpit.visible = true; for (const a of arms) a.g.visible = true;
    active = true; phase = 'close'; pt = 0; bolts = 0; leaving = 0;
    fade.visible = true; fade.material.opacity = 0;
    snd('dropIn'); haptics.play('grow');
    onEnter?.();
    showTouch(!xr());
  }
  function fitCockpit() { cockpit.position.y = eyeY() - EYE; }

  function landInYard() {
    player.position.set(0, 0, 0); player.quaternion.identity(); player.scale.setScalar(S);
    if (!xr()) { camera.position.set(0, EYE, 0); camera.rotation.set(-0.12, 0, 0); look.yaw = 0; look.pitch = -0.12; }
    yard.show(true);
    fitCockpit();
    camera.getWorldPosition(headW); headFwd(fwdW);
    yard.start('free', tmp.set(headW.x, 0, headW.z), fwdW);
  }

  function exit() {
    if (!active || phase === 'leave') return;
    phase = 'leave'; pt = 0; snd('dropIn'); haptics.play('switch');
  }
  function finishExit() {
    yard.show(false);
    player.position.copy(saved.pos); player.quaternion.copy(saved.quat); player.scale.copy(saved.scale);
    if (!xr()) { camera.position.copy(saved.camPos); camera.quaternion.copy(saved.camQuat); }
    cockpit.visible = false; for (const a of arms) a.g.visible = false;
    for (const h of hands) { if (h.held >= 0) yard.release(h.held, tmp.set(0, 0, 0)); h.held = -1; }
    fade.visible = false; vignette.visible = false; setHatch(0);
    walkLoop?.stop?.(); walkLoop = null; lastIntensity = -1;
    active = false; phase = 'off';
    showTouch(false);
    onExit?.({ bolts });
  }

  // ---------- helpers ----------
  function headFwd(out) { camera.getWorldDirection(out); out.y = 0; if (out.lengthSq() < 1e-6) out.set(0, 0, -1); return out.normalize(); }
  function snapTurn(dir) {
    camera.getWorldPosition(headW);
    tq.setFromAxisAngle(UP, -dir * SNAP);
    tmp.copy(player.position).sub(headW).applyQuaternion(tq);
    player.position.copy(headW).add(tmp); player.position.y = 0;
    player.quaternion.premultiply(tq);
    snd('turn'); for (const h of hands) haptics.pulse(h, 0.2, 30);
  }
  function pressButton(id) {
    const b = BUTTONS.find(x => x.id === id);
    if (b) { b.cd = 0.25; b.cap.position.y = 0.004; }
    snd('button');
    if (id === 'smash') { camera.getWorldPosition(headW); yard.start('smash', tmp.set(headW.x, 0, headW.z), headFwd(fwdW)); }
    else if (id === 'free') { camera.getWorldPosition(headW); yard.start('free', tmp.set(headW.x, 0, headW.z), headFwd(fwdW)); }
    else if (id === 'garage') { if (garageArm > 0) exit(); else garageArm = 3; }
  }

  // ---------- screens ----------
  function drawScreens() {
    const info = yard.info, name = build?.parts?.name || 'My Mech';
    const sec = Math.ceil(info.timeLeft);
    const key = [info.mode, info.phase, sec, info.left, info.total, bolts, info.stars, Math.ceil(info.countdown), garageArm > 0].join('|');
    if (key === dash.key) return; dash.key = key;
    let g = dash.g;
    g.fillStyle = '#071119'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = 'rgba(90,220,255,0.35)'; g.lineWidth = 2; g.strokeRect(6, 6, 500, 244);
    for (let y = 10; y < 250; y += 4) { g.fillStyle = 'rgba(90,220,255,0.035)'; g.fillRect(8, y, 496, 1); }
    g.fillStyle = '#7fe6ff'; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'left'; g.fillText(name, 22, 46);
    g.fillStyle = '#ffcf4a'; g.textAlign = 'right'; g.fillText('⬢ ' + bolts, 490, 46);
    g.textAlign = 'left'; g.fillStyle = '#cfe9f5'; g.font = 'bold 26px Arial, sans-serif';
    g.fillText(info.mode === 'smash' ? 'Crate Smash' : 'Free Play', 22, 96);
    const down = info.total - info.left;
    g.fillText(`Crates Down ${down} / ${info.total}`, 22, 136);
    g.fillStyle = 'rgba(127,230,255,0.25)'; g.fillRect(22, 150, 468, 16); g.fillStyle = '#7fe6ff'; g.fillRect(22, 150, 468 * (info.total ? down / info.total : 0), 16);
    g.fillStyle = '#9fb6c2'; g.font = '20px Arial, sans-serif';
    g.fillText(garageArm > 0 ? 'Press Garage Again To Leave' : 'Trigger Zap  ·  Grip Grab  ·  X Crate Smash', 22, 200);
    g.fillText('Stick Walk  ·  Right Stick Turn  ·  Hold Y Garage', 22, 232);
    dash.tex.needsUpdate = true;

    g = hud.g; g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(4,16,24,0.55)'; g.fillRect(0, 0, 512, 128);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let text = '', col = '#7fe6ff';
    if (info.mode === 'smash') {
      if (info.phase === 'count') { text = String(Math.max(1, Math.ceil(info.countdown))); col = '#ffcf4a'; }
      else if (info.phase === 'play') { text = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; col = sec <= 10 ? '#ff6a4a' : '#7fe6ff'; }
      else if (info.phase === 'done') { text = info.stars ? '★'.repeat(info.stars) + '☆'.repeat(3 - info.stars) : 'Try Again!'; col = '#ffcf4a'; }
    } else text = 'Test Yard';
    g.fillStyle = col; g.font = `bold ${info.phase === 'done' && info.stars ? 84 : 70}px Arial, sans-serif`; g.fillText(text, 256, 68);
    hud.tex.needsUpdate = true;
  }

  // ---------- light screen controls for iPad (VR is the main way to play) ----------
  const look = { yaw: 0, pitch: -0.12 };
  const touch = { el: null, stick: { x: 0, y: 0, id: null, ox: 0, oy: 0 }, punch: { left: 0, right: 0 }, zap: false, keys: new Set() };
  function showTouch(on) {
    if (on && !touch.el) buildTouch();
    if (touch.el) { touch.el.style.display = on ? 'block' : 'none'; touch.el.querySelector('.jp').style.display = build?.parts?.pack === 'jetPack' ? '' : 'none'; }
  }
  function buildTouch() {
    const el = document.createElement('div'); el.id = 'mechTouch';
    el.innerHTML = `<style>
      #mechTouch{position:fixed;inset:0;z-index:20;touch-action:none;user-select:none;-webkit-user-select:none;font:700 16px Arial,sans-serif}
      #mechTouch .pad{position:absolute;left:24px;bottom:24px;width:150px;height:150px;border-radius:50%;background:rgba(10,20,30,.35);border:3px solid rgba(127,230,255,.6)}
      #mechTouch .nub{position:absolute;left:50px;top:50px;width:50px;height:50px;border-radius:50%;background:rgba(127,230,255,.8)}
      #mechTouch .b{position:absolute;border:3px solid #0d1a24;border-radius:16px;color:#0d1a24;padding:14px 16px;min-width:70px;text-align:center;box-shadow:0 4px 0 #0d1a24}
      #mechTouch .pl{right:180px;bottom:30px;background:#7fe6ff} #mechTouch .pr{right:24px;bottom:30px;background:#7fe6ff}
      #mechTouch .zp{right:100px;bottom:110px;background:#ffcf4a} #mechTouch .jp{right:24px;bottom:190px;background:#c9d4dc}
      #mechTouch .gs{right:24px;top:24px;background:#4aa8ff} #mechTouch .cs{right:130px;top:24px;background:#ff8a1e}</style>
      <div class="pad"><div class="nub"></div></div>
      <div class="b pl" data-a="punchL">Punch</div><div class="b pr" data-a="punchR">Punch</div>
      <div class="b zp" data-a="zap">Zap</div><div class="b jp" data-a="jump">Jump</div>
      <div class="b cs" data-a="smash">Crate Smash</div><div class="b gs" data-a="garage">Garage</div>`;
    document.body.appendChild(el); touch.el = el;
    const pad = el.querySelector('.pad'), nub = el.querySelector('.nub');
    let lookId = null, lx = 0, ly = 0;
    el.addEventListener('pointerdown', (e) => {
      const a = e.target.dataset?.a;
      if (a) { e.preventDefault(); if (a === 'punchL') touch.punch.left = 0.3; else if (a === 'punchR') touch.punch.right = 0.3; else if (a === 'zap') touch.zap = true; else if (a === 'jump') startHop(); else pressButton(a); return; }
      const r = pad.getBoundingClientRect();
      if (e.clientX < r.right + 40 && e.clientY > r.top - 40) { touch.stick.id = e.pointerId; touch.stick.ox = r.left + r.width / 2; touch.stick.oy = r.top + r.height / 2; }
      else { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === touch.stick.id) { const dx = (e.clientX - touch.stick.ox) / 60, dy = (e.clientY - touch.stick.oy) / 60, l = Math.max(1, Math.hypot(dx, dy)); touch.stick.x = dx / l; touch.stick.y = dy / l; nub.style.transform = `translate(${touch.stick.x * 50}px,${touch.stick.y * 50}px)`; }
      else if (e.pointerId === lookId) { look.yaw -= (e.clientX - lx) * 0.005; look.pitch = THREE.MathUtils.clamp(look.pitch - (e.clientY - ly) * 0.004, -1.1, 0.6); lx = e.clientX; ly = e.clientY; }
    });
    const up = (e) => { if (e.pointerId === touch.stick.id) { touch.stick.id = null; touch.stick.x = touch.stick.y = 0; nub.style.transform = ''; } if (e.pointerId === lookId) lookId = null; if (e.target.dataset?.a === 'zap') touch.zap = false; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => {
      if (!active || e.repeat) return;
      touch.keys.add(e.code);
      if (e.code === 'KeyF') touch.punch.left = 0.3; else if (e.code === 'KeyJ') touch.punch.right = 0.3;
      else if (e.code === 'KeyX') pressButton('smash'); else if (e.code === 'Space') startHop();
    });
    addEventListener('keyup', (e) => touch.keys.delete(e.code));
  }

  function startHop() {
    if (build?.parts?.pack !== 'jetPack' || hop) return;
    hop = { t: 0, v: 13 }; snd('jet'); haptics.play('power');
    camera.getWorldPosition(headW); yard.burst(tmp.set(player.position.x, 0.5, player.position.z), 20, 10, [1, 0.6, 0.2]); yard.puff(tmp, 4, 5);
  }

  // ---------- per frame ----------
  function update(dt, t) {
    if (!active) return;
    dt = Math.min(dt, 0.05);
    pt += dt;

    // drop-in / leave sequence
    if (phase === 'close') {
      setHatch(Math.min(1, pt / 0.8));
      fade.material.opacity = THREE.MathUtils.smoothstep(pt, 0.5, 1.0);
      if (pt >= 1.0) { phase = 'drop'; pt = 0; landInYard(); }
    } else if (phase === 'drop') {
      fade.material.opacity = 1 - THREE.MathUtils.smoothstep(pt, 0.35, 1.1);
      if (pt > 0.25 && !landInYard.thud) { landInYard.thud = true; snd('land', { power: 1 }); haptics.play('down'); yard.puff(tmp.set(0, 0.5, -2), 12, 7); yard.burst(tmp, 20, 12); flash(0xffb020, 0.8); }
      if (pt > 0.9) setHatch(1 - Math.min(1, (pt - 0.9) / 0.7));
      if (pt > 1.6) { phase = 'yard'; pt = 0; landInYard.thud = false; setHatch(0); fade.visible = false; snd('hatch'); aud('music', 'yard'); }
    } else if (phase === 'leave') {
      setHatch(Math.min(1, pt / 0.6)); fade.visible = true; fade.material.opacity = THREE.MathUtils.smoothstep(pt, 0.3, 0.8);
      if (pt > 0.9) { finishExit(); return; }
    }

    const inYard = phase === 'yard' || phase === 'drop';
    if (!xr()) { camera.position.set(0, EYE, 0); camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ'); }
    camera.getWorldPosition(headW); headFwd(fwdW);

    // ---------- inputs ----------
    const L = hand('left'), R = hand('right');
    const gpL = L?.src?.gamepad, gpR = R?.src?.gamepad;
    const ax = (gp, i) => (gp && gp.axes.length > i ? gp.axes[i] : 0);
    const pressed = (gp, i) => !!(gp && gp.buttons[i] && gp.buttons[i].pressed);
    const edge = (h, gp, i) => { if (!h) return false; const p = pressed(gp, i), was = h.btn[i]; h.btn[i] = p; return p && !was; };
    let mx = ax(gpL, 2), my = ax(gpL, 3);
    if (!gpL) { mx = touch.stick.x + (touch.keys.has('KeyD') ? 1 : 0) - (touch.keys.has('KeyA') ? 1 : 0); my = touch.stick.y + (touch.keys.has('KeyS') ? 1 : 0) - (touch.keys.has('KeyW') ? 1 : 0); }
    const turn = gpR ? ax(gpR, 2) : (touch.keys.has('KeyE') ? 1 : 0) - (touch.keys.has('KeyQ') ? 1 : 0);

    if (inYard && phase === 'yard') {
      // snap turn
      if (Math.abs(turn) > 0.7 && snapArmed) { snapArmed = false; snapTurn(Math.sign(turn)); }
      if (Math.abs(turn) < 0.3) snapArmed = true;
      // walk: steady speed toward where he looks, a soft edge fade while moving
      const dz = Math.hypot(mx, my) > 0.18 ? 1 : 0;
      const sp = (WALK[build.parts.legs] || WALK.walker) * dz * Math.min(1, Math.hypot(mx, my));
      const right = tmp2.set(-fwdW.z, 0, fwdW.x);
      const want = tmp.copy(fwdW).multiplyScalar(-my).addScaledVector(right, mx);
      if (want.lengthSq() > 1e-6) want.normalize().multiplyScalar(sp); else want.set(0, 0, 0);
      vel.lerp(want, Math.min(1, dt * 6));
      player.position.addScaledVector(vel, dt);
      const r = Math.hypot(player.position.x, player.position.z); if (r > yard.ARENA) { player.position.x *= yard.ARENA / r; player.position.z *= yard.ARENA / r; }
      const speed = vel.length();
      if (speed > 0.5) {
        walkPhase += dt * speed * 0.9;
        stepT -= dt; if (stepT <= 0) { stepT = build.parts.legs === 'treads' ? 0.35 : 0.62; snd('step', { power: Math.min(1, speed / 7) }); for (const h of hands) haptics.pulse(h, build.parts.legs === 'treads' ? 0.08 : 0.22, 45); if (build.parts.legs !== 'treads') yard.puff(tmp.set(player.position.x, 0.4, player.position.z).addScaledVector(fwdW, 2), 1, 3); }
      } else stepT = 0;
      for (const [i, leg] of bodyLegs.entries()) leg.rotation.x = build.parts.legs === 'treads' ? 0 : Math.sin(walkPhase + i * Math.PI) * 0.35 * Math.min(1, speed / 3);
      // jump-jet hop (vertical only, gentle, with the edge fade)
      if (edge(R, gpR, 4)) startHop();
      if (hop) {
        hop.t += dt; hop.v -= 18 * dt; player.position.y += hop.v * dt;
        if (Math.random() < 0.6) yard.burst(tmp.set(player.position.x, player.position.y + 2, player.position.z + 1.5), 2, 4, [1, 0.6, 0.25]);
        if (player.position.y <= 0) { player.position.y = 0; hop = null; snd('land', { power: 0.6 }); haptics.play('down', 0.6); yard.puff(tmp.set(player.position.x, 0.5, player.position.z), 8, 6); }
      }
      if (speed > 0.5 && !walkLoop) walkLoop = aud('loop', 'walk');
      if (walkLoop) { walkLoop.set?.({ vol: Math.min(1, speed / 6) }); if (speed < 0.3) { walkLoop.stop?.(); walkLoop = null; } }
      const yi = yard.info, inten = yi.mode === 'smash' && yi.phase === 'play' ? (yi.timeLeft < 12 ? 1 : 0.5) : 0.15;
      if (inten !== lastIntensity) { lastIntensity = inten; aud('intensity', inten); }
      const moving = Math.min(1, speed / 5) * 0.75 + (hop ? 0.5 : 0);
      vigMat.uniforms.k.value += (Math.min(0.85, moving) - vigMat.uniforms.k.value) * Math.min(1, dt * 6);
      vignette.visible = vigMat.uniforms.k.value > 0.01 && xr();

      // X: Crate Smash; hold Y: garage
      if (edge(L, gpL, 4)) pressButton('smash');
      if (pressed(gpL, 5)) { yHold += dt; if (yHold > 1) { yHold = -99; exit(); } } else yHold = 0;
    }

    // ---------- arms ----------
    player.updateMatrixWorld(true);
    for (const h of hands) {
      const a = h.arm; if (!a) continue;
      const gp = h.src?.gamepad;
      if (xr() && gp) {
        a.fore.position.copy(h.grip.position); a.fore.quaternion.copy(h.grip.quaternion); a.g.visible = true;
      } else if (!xr()) {
        // screen view: fists held up in front, a punch shoots one forward
        const s = h.side === 'left' ? -1 : 1;
        const k = touch.punch[h.side] > 0 ? Math.sin((1 - touch.punch[h.side] / 0.3) * Math.PI) : 0; touch.punch[h.side] = Math.max(0, touch.punch[h.side] - dt);
        const dp = api.debugPose?.[h.side]; // tools: pose the arms like real controllers for headset-view previews
        if (dp) { a.fore.position.set(dp[0], dp[1], dp[2]); a.fore.quaternion.setFromEuler(new THREE.Euler(dp[3], dp[4], dp[5], 'YXZ')); }
        else {
          tmp.set(s * 0.27, -0.3 + k * 0.1, -0.4 - k * 0.45).applyEuler(new THREE.Euler(look.pitch, look.yaw, 0, 'YXZ')).add(tmp2.set(0, EYE, 0));
          a.fore.position.copy(tmp); a.fore.quaternion.setFromEuler(new THREE.Euler(look.pitch + 0.3 - k * 0.3, look.yaw - s * 0.1, 0, 'YXZ'));
        }
      } else { a.g.visible = false; continue; }
      // the upper arm runs from a shoulder beside the cockpit to the back of the forearm
      tmp.set(a.side * 0.46, cockpit.position.y + EYE - 0.34, 0.12); a.shoulder.position.copy(tmp);
      tmp2.set(0, 0, 0.32).applyQuaternion(a.fore.quaternion).add(a.fore.position); // elbow
      a.upper.position.copy(tmp); a.upper.lookAt(tmp2.clone().applyMatrix4(player.matrixWorld)); // lookAt works in world space
      a.upper.scale.set(1, 1, Math.max(0.05, tmp.distanceTo(tmp2)));
      // claw pincers close while gripping
      const grip = (gp && gp.buttons[1]?.value) || (h.held >= 0 ? 1 : 0);
      a.pincers.forEach((p, i) => { p.rotation.x = (i === 2 ? -1 : 1) * (0.5 - grip * 0.5); });

      // world position and speed of the fist
      a.fore.updateMatrixWorld(true);
      h.pos.set(0, 0, -0.05).applyMatrix4(a.fore.matrixWorld);
      if (h.prev.lengthSq() === 0 || phase !== 'yard') h.prev.copy(h.pos);
      tmp.copy(h.pos).sub(h.prev).divideScalar(Math.max(dt, 1e-3));
      h.vel.lerp(tmp, 0.6); h.prev.copy(h.pos);
      servo(h.side, h.vel.length() / S);
      if (phase !== 'yard') continue;

      // punch
      if (h.held < 0) {
        const res = yard.hitSphere(h.pos, (gp ? FIST_R : FIST_R * 2) * S, h.vel); // screen punches reach a little further
        if (res.hits) { haptics.pulse(h, Math.min(1, 0.45 + res.hits * 0.2 + res.broke * 0.3), 70); flash(res.broke ? 0xffb020 : 0x55d8ff, 0.2); if (res.broke) snd('punch', { side: h.side, power: 1 }); }
        else if (h.vel.length() > 4 * S && !h.whoosh) { h.whoosh = true; snd('punch', { side: h.side, power: 0.5 }); }
        if (h.vel.length() < 1.5 * S) h.whoosh = false;
      }
      // zap blaster on the trigger
      h.zapT -= dt;
      const trig = gp ? gp.buttons[0]?.pressed : (touch.zap || touch.keys.has('KeyZ'));
      if (trig && h.zapT <= 0 && (gp || h.side === 'right')) {
        h.zapT = ZAP_EVERY;
        const o = a.tip.getWorldPosition(new THREE.Vector3());
        const d = gp ? new THREE.Vector3(0, 0, -1).transformDirection(a.fore.matrixWorld) : camera.getWorldDirection(new THREE.Vector3()); // on a screen, zaps go where you look
        yard.zap(o, d); snd('zap', { side: h.side, power: 0.8 }); haptics.pulse(h, 0.35, 40);
        a.tip.scale.setScalar(2.2);
      }
      a.tip.scale.lerp(tmp.set(1, 1, 1), Math.min(1, dt * 10));
      // grab and throw
      const gripOn = gp ? !!gp.buttons[1]?.pressed : false;
      if (gripOn && h.held < 0 && !h.gripWas) { const id = yard.grab(h.pos, (FIST_R + 0.12) * S); if (id >= 0) { h.held = id; haptics.pulse(h, 0.6, 80); snd('hit', { pos: h.pos.clone(), power: 0.4 }); } }
      if (h.held >= 0) {
        tm.copy(a.fore.matrixWorld); tm.multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.05 - 1.3 / S)); tm.multiply(new THREE.Matrix4().makeScale(1 / S, 1 / S, 1 / S));
        yard.hold(h.held, tm);
        if (!gripOn) { yard.release(h.held, tmp.copy(h.vel).multiplyScalar(1.4)); h.held = -1; snd('punch', { side: h.side, power: 0.7 }); }
      }
      h.gripWas = gripOn;

      // dashboard buttons: push one with a fist
      for (const b of BUTTONS) {
        if (b.cd > 0) continue;
        b.mesh.getWorldPosition(tmp);
        if (tmp.distanceTo(h.pos) < 0.07 * S) { haptics.pulse(h, 0.5, 50); pressButton(b.id); b.cd = 1; }
      }
    }
    for (const b of BUTTONS) { b.cd = Math.max(0, b.cd - dt); b.cap.position.y += (0.014 - b.cap.position.y) * Math.min(1, dt * 8); }
    if (garageArm > 0) garageArm -= dt;

    // ---------- the yard ----------
    if (inYard) {
      yard.update(dt, {
        collect: tmp.set(headW.x, headW.y - 1.5, headW.z).clone(),
        body: { pos: tmp2.set(player.position.x, player.position.y + 3, player.position.z).clone(), r: 3.2, vel: vel.clone() },
        pos: tmp.set(headW.x, 0, headW.z).clone(), fwd: fwdW.clone(),
      });
      drawScreens();
    }
    if (flashT > 0) { flashT -= dt; warn.material.color.copy(flashCol).multiplyScalar(0.4 + 0.6 * Math.abs(Math.sin(flashT * 18))); } else warn.material.color.set(0x223040);
    haptics.update();
  }

  const api = {
    dropIn, exit, update, yard,
    get active() { return active; },
    get phase() { return phase; },
    get bolts() { return bolts; },
    hands, cockpit, S, look, debugPose: null,
  };
  if (!window.__mech) window.__mech = { pilot: api }; // main.js's own __mech already offers .pilot
  return api;
}
