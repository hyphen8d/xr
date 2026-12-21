// KAIJU STOMP: mech boss battles. Every third city a robot copy of another kaiju drops in.
//  - The mech is the same MonsterRig body as the monsters (monster.js), built in steel with
//    robot parts bolted on: armour plates, rivets, a glowing visor, antenna, knee lights,
//    a jetpack and a chest hatch with a glowing core inside.
//  - It's the same size as you. Its attacks are slow and telegraphed: big wind-up punches
//    (block them with a punch of your own, or step out of reach), a rainbow breath beam that
//    every mech shares (step aside) and goo globs (swat them).
//  - Now and then the chest hatch opens: punch or breathe into the core. A few good hits and
//    it falls apart into a pile of gears.
//  - Hits hurt the player through main.js's health (api.hurt).
// main.js owns the level flow and talks to this through createBoss(scene, api) and the
// returned object (start, update, breathRay, hitSphere, clear, active, threat).
import * as THREE from 'three';
import { MonsterRig } from './monster.js';
import { mergeRig } from './bossmerge.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const ease = (p) => p * p * (3 - 2 * p);
const UP = v3(0, 1, 0), FWD = v3(0, 0, -1);
const _v = v3(), _v2 = v3(), _v3 = v3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
const mixHex = (a, b, t) => _c.setHex(a).lerp(new THREE.Color(b), t).getHex();

// the mech's size relative to your standing eye height (1 = its eyes exactly at yours)
export const BOSS_SIZE = 0.85;
export const BOSS_HP = 200;
const HATCH_TIME = 6.5;      // seconds the chest stays open
const HATCH_DMG = 50;        // the hatch slams shut after this much damage in one opening
const ATTACKS = ['punch', 'breath', 'goo', 'punch', 'breath'];
const PUNCH_DMG = 8, BEAM_DPS = 12;

// The robot version of a monster: steel body, the monster's own colour on the spikes and plates.
export function mechOf(M) {
  return {
    ...M, mechOf: M, name: 'MECHA-' + M.name,
    skin: mixHex(0xa2aebb, M.skin, 0.3), belly: mixHex(0x6f7b87, M.belly, 0.1),
    claw: 0xeceff1, spike: M.skin, eye: M.glow || 0xff3d00,
  };
}

// ---------------------------------------------------------------- shared look
const lam = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive, flatShading: true });
// shiny metal: Phong highlights on flat facets (cheap, no environment map needed)
const metal = (color, emissive = 0, shininess = 70) => new THREE.MeshPhongMaterial({ color, emissive, flatShading: true, specular: 0xb0bcc6, shininess });
const METAL_VC = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x9aa6b0, shininess: 60 }); // the body itself
const STEEL = metal(0x8f9ba7), DARK = metal(0x37474f, 0, 40), HAZARD = metal(0xffc400, 0x221800), RIVET = metal(0xe4e9ee, 0, 110);
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const glowSprite = (color, size) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
};
const flameMat = () => new THREE.MeshBasicMaterial({ color: 0xffab40, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });

const bolted = new Set(); // static robot parts, merged per material after outfitting (fewer draw calls on Quest)
function part(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); bolted.add(m); return m;
}
function mergeBolted(parent, keep) {
  const byMat = new Map();
  for (const m of [...parent.children]) {
    if (!bolted.has(m) || keep.has(m)) continue;
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(m);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const pos = [], nor = [];
    for (const m of list) {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      g.dispose(); parent.remove(m); bolted.delete(m);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    parent.add(new THREE.Mesh(geo, mat));
  }
}
const rivetGeo = new THREE.IcosahedronGeometry(0.012, 0);

// a gear: a toothed disc with a hole, for the pile it collapses into
function gearGeo() {
  const sh = new THREE.Shape(), n = 9;
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2, r = (i % 4 < 2) ? 1 : 0.76;
    if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.3, 0, Math.PI * 2, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -0.15); g.rotateX(Math.PI / 2); // lies flat by default
  return g;
}

// Bolt the robot parts onto a freshly built rig. Returns the moving bits.
function outfit(rig, M) {
  const accent = metal(M.mechOf.skin), eyeCol = M.eye;
  // the monster body's matte material becomes shiny metal (its glow parts stay glowing)
  rig.parts.traverse((o) => { if (o.isMesh && o.material.vertexColors && o.material.isMeshLambertMaterial) o.material = METAL_VC; });
  const glow = new THREE.MeshBasicMaterial({ color: eyeCol });
  const t = rig.torso, bits = {};
  // chest: an armour plate in the monster's colour, a hazard-striped frame and the hatch doors
  part(t, new THREE.BoxGeometry(0.4, 0.26, 0.04), accent, 0, 0.44, -0.06, -0.15);
  for (const [x, y] of [[-0.17, 0.54], [0.17, 0.54], [-0.17, 0.33], [0.17, 0.33]]) part(t, rivetGeo, RIVET, x, y, -0.085);
  part(t, new THREE.TorusGeometry(0.085, 0.016, 6, 20), HAZARD, 0, 0.43, -0.1, -0.15);
  const core = part(t, new THREE.IcosahedronGeometry(0.058, 1), new THREE.MeshBasicMaterial({ color: eyeCol }), 0, 0.43, -0.085);
  const coreGlow = glowSprite(eyeCol, 0.34); coreGlow.position.set(0, 0.43, -0.13); t.add(coreGlow);
  bits.core = core; bits.coreGlow = coreGlow;
  bits.doors = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.085, 0.43, -0.125); pivot.rotation.x = -0.15; t.add(pivot);
    part(pivot, new THREE.BoxGeometry(0.085, 0.17, 0.02), STEEL, -s * 0.0425, 0, 0);
    part(pivot, new THREE.BoxGeometry(0.012, 0.15, 0.024), HAZARD, -s * 0.08, 0, -0.002);
    return pivot;
  });
  // belly slats with rivets
  for (let i = 0; i < 3; i++) {
    const y = 0.1 + i * 0.09;
    part(t, new THREE.BoxGeometry(0.34 - Math.abs(i - 1) * 0.05, 0.045, 0.03), DARK, 0, y, -0.12 + Math.abs(i - 1) * 0.01);
    for (const x of [-0.13, 0.13]) part(t, rivetGeo, RIVET, x, y, -0.14);
  }
  // shoulder pads and goo launcher pods
  bits.pods = [-1, 1].map((s) => {
    part(t, new THREE.BoxGeometry(0.16, 0.06, 0.18), accent, s * 0.26, 0.62, 0.08, 0, 0, s * -0.35);
    part(t, new THREE.BoxGeometry(0.165, 0.018, 0.03), HAZARD, s * 0.26, 0.625, -0.02, 0, 0, s * -0.35);    // hazard edge
    for (const z of [0.03, 0.13]) part(t, rivetGeo, RIVET, s * 0.25, 0.665 - 0.03, z, 0, 0, 0);
    part(t, new THREE.BoxGeometry(0.03, 0.08, 0.03), DARK, s * 0.16, 0.6, -0.08);                          // shoulder piston
    const pod = new THREE.Group(); pod.position.set(s * 0.2, 0.7, 0.12); pod.rotation.x = -0.6; t.add(pod);
    part(pod, new THREE.CylinderGeometry(0.035, 0.04, 0.14, 8), DARK, 0, 0.05, 0);
    part(pod, new THREE.CylinderGeometry(0.026, 0.026, 0.02, 8), new THREE.MeshBasicMaterial({ color: 0x76ff03 }), 0, 0.125, 0);
    return pod;
  });
  // jetpack with two nozzles and flames
  part(t, new THREE.BoxGeometry(0.3, 0.3, 0.12), DARK, 0, 0.42, 0.25, 0.1);
  part(t, new THREE.BoxGeometry(0.31, 0.04, 0.125), HAZARD, 0, 0.52, 0.255, 0.1);
  for (let i = 0; i < 4; i++) part(t, new THREE.BoxGeometry(0.2, 0.012, 0.01), STEEL, 0, 0.32 + i * 0.04, 0.315, 0.1); // vent slats
  for (const s of [-1, 1]) part(t, new THREE.BoxGeometry(0.02, 0.16, 0.1), accent, s * 0.16, 0.4, 0.27, 0.1, 0, s * 0.25); // side fins
  for (const s of [-1, 1]) part(t, new THREE.CylinderGeometry(0.016, 0.016, 0.2, 6), DARK, s * 0.12, 0.66, 0.22, 0.25); // exhaust pipes
  bits.flames = [-1, 1].map((s) => {
    part(t, new THREE.CylinderGeometry(0.04, 0.06, 0.08, 8), STEEL, s * 0.08, 0.24, 0.29);
    const f = part(t, new THREE.ConeGeometry(0.05, 0.3, 8), flameMat(), s * 0.08, 0.05, 0.29, Math.PI);
    f.geometry.translate(0, 0.15, 0); f.position.y = 0.2;
    return f;
  });
  // head: glowing visor, ear bolts, antenna with a blinking light
  if (rig.head) {
    const h = rig.head;
    part(h, new THREE.BoxGeometry(0.25, 0.055, 0.05), glow, 0, 0.235, -0.155, -0.12);
    part(h, new THREE.BoxGeometry(0.27, 0.025, 0.06), DARK, 0, 0.272, -0.145, -0.12);
    for (const s of [-1, 1]) part(h, new THREE.CylinderGeometry(0.022, 0.022, 0.06, 8), RIVET, s * 0.17, 0.17, -0.02, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) part(h, new THREE.BoxGeometry(0.01, 0.008, 0.06), DARK, s * 0.155, 0.12 + i * 0.022, -0.08); // cheek vents
    part(h, new THREE.BoxGeometry(0.12, 0.03, 0.04), DARK, 0, 0.09, -0.16, 0.25);                          // chin guard
    part(h, new THREE.CylinderGeometry(0.006, 0.008, 0.18, 5), DARK, 0.07, 0.37, 0.02, 0, 0, -0.2);
    bits.antenna = part(h, new THREE.IcosahedronGeometry(0.022, 1), new THREE.MeshBasicMaterial({ color: 0xff1744 }), 0.088, 0.46, 0.02);
    bits.visor = glow;
  }
  // glowing knee and wrist joints
  for (const s of rig.shins) {
    part(s, new THREE.IcosahedronGeometry(0.04, 1), glow, 0, 0, -0.09);
    part(s, new THREE.BoxGeometry(0.09, 0.14, 0.025), DARK, 0, -0.13, -0.085, 0.08);                       // shin guard
    part(s, rivetGeo, RIVET, 0, -0.08, -0.1);
    part(s, new THREE.TorusGeometry(0.088, 0.01, 4, 14), DARK, 0, -0.2, 0, Math.PI / 2);
    for (let a = 0; a < 4; a++) part(s, rivetGeo, RIVET, Math.sin(a * 1.57 + 0.78) * 0.09, -0.26, Math.cos(a * 1.57 + 0.78) * 0.09);
  }
  for (const th of rig.thighs) {
    part(th, new THREE.TorusGeometry(0.118, 0.012, 4, 14), DARK, 0, -0.12, 0, Math.PI / 2);
    part(th, new THREE.TorusGeometry(0.1, 0.012, 4, 14), DARK, 0, -0.3, 0, Math.PI / 2);
    for (const s of [-1, 1]) part(th, new THREE.BoxGeometry(0.02, 0.12, 0.08), DARK, s * 0.115, -0.2, 0);   // hip plates
    for (let a = 0; a < 5; a++) part(th, rivetGeo, RIVET, Math.sin(a * 1.26) * 0.12, -0.16, Math.cos(a * 1.26) * 0.12);
  }
  // seams across the belly and back
  for (const y of [0.02, 0.6]) part(t, new THREE.TorusGeometry(0.235, 0.008, 4, 20), DARK, 0, y, 0.05, Math.PI / 2);
  for (const f of rig.footMeshes) {
    part(f, new THREE.BoxGeometry(0.2, 0.03, 0.22), DARK, 0, 0.03, -0.04);
    const fl = part(f, new THREE.ConeGeometry(0.06, 0.25, 8), flameMat(), 0, 0, -0.02, Math.PI);
    fl.geometry.translate(0, 0.125, 0); fl.visible = false;
    (bits.footFlames ||= []).push(fl);
  }
  if (rig.arms) for (const a of rig.arms) part(a.claw, new THREE.TorusGeometry(0.064, 0.013, 5, 12), glow, 0, 0, 0.1);
  const keep = new Set([core, ...bits.flames, ...(bits.footFlames || []), bits.antenna].filter(Boolean));
  for (const p of [t, rig.head, ...rig.footMeshes, ...rig.shins, ...rig.thighs, ...bits.doors]) if (p) mergeBolted(p, keep);
  bolted.clear();
  // then the whole mech becomes one skinned mesh (one draw call); the parts that blink, scale or fade stay apart
  mergeRig(rig.parts, keep, glow);
  return bits;
}

// ---------------------------------------------------------------- health bar over its head
function makeBar() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 160;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  sp.renderOrder = 990; sp.visible = false;
  const draw = (name, frac, color) => {
    const g = c.getContext('2d'); g.clearRect(0, 0, 768, 160);
    g.font = '900 64px "Lilita One", "Arial Black", Impact, system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = '#1a1a2e'; g.strokeText(name, 384, 44);
    g.fillStyle = '#ffffff'; g.fillText(name, 384, 44);
    const x = 64, y = 92, w = 640, h = 50;
    g.fillStyle = '#1a1a2e'; g.beginPath(); g.roundRect(x - 8, y - 8, w + 16, h + 16, 20); g.fill();
    g.fillStyle = '#5d4037'; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill();
    if (frac > 0) { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, Math.max(28, w * frac), h, 14); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(x + 8, y + 6, Math.max(12, w * frac - 16), 12, 6); g.fill();
    tex.needsUpdate = true;
  };
  return { sp, draw };
}

// ---------------------------------------------------------------- the boss
// api: { popup(text, pos, size, color, life), say(text, color, life), flash(pos, color, size, life),
//        streak(x,y,z, vx,vy,vz, width, lenK, life, THREE.Color, grav, drag), puff(x,y,z, size, n),
//        confetti(x,y,z, n, spread), shockwave(x, z, radius, color), carve(p, r, dir, power),
//        hurt(kind, pos), score(pts, pos, word), shootGoo(from, to), buzz(intensity, ms),
//        tone(type, f0, f1, dur, gain, delay), noise(dur, type, f0, f1, gain, q, delay), sfx, duck(amt, secs),
//        defeated(M) }
export function createBoss(scene, api) {
  const rig = new MonsterRig(scene, { head: true, arms: true, renderOrder: 0 });
  rig.root.visible = false;
  const fx = new THREE.Group(); scene.add(fx);
  const bar = makeBar(); fx.add(bar.sp);
  const charge = glowSprite(0xffffff, 0.3); charge.visible = false; fx.add(charge);

  // the rainbow breath beam, the same for every mech
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uA;
      vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
      void main() {
        vec3 c = hue(fract(vUv.y * 5.0 + uT * 1.8 + vUv.x * 0.5));
        float tip = smoothstep(1.0, 0.93, vUv.y);
        gl_FragColor = vec4(mix(c, vec3(1.0), 0.12), uA * 0.85 * tip);
      }`,
  });
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5); // along -z from 0 to -1
  const beam = new THREE.Group(); beam.visible = false; fx.add(beam);
  beam.add(new THREE.Mesh(beamGeo, beamMat));
  const beamCore = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  beamCore.scale.set(0.35, 0.35, 1); beam.add(beamCore);
  const RAINBOW = [0xff1744, 0xff9100, 0xffea00, 0x00e676, 0x2979ff, 0xd500f9].map((h) => new THREE.Color(h));

  // the gear pile
  const GEARS = 44, PLATES = 18;
  const gears = new THREE.InstancedMesh(gearGeo(), lam(0xffffff), GEARS);
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.7), lam(0xffffff), PLATES);
  for (const im of [gears, plates]) { im.visible = false; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fx.add(im); }
  const junk = [];
  for (let i = 0; i < GEARS + PLATES; i++) junk.push({ mesh: i < GEARS ? gears : plates, i: i < GEARS ? i : i - GEARS, p: v3(), v: v3(), r: new THREE.Euler(), w: v3(), s: 1, rest: false, spin: 0 });
  const _m4 = new THREE.Matrix4(), _sc = v3();

  const B = {
    active: false, state: 'off', M: null, hp: BOSS_HP, k: 1, s: 1, g: 0,
    pos: v3(), dir: v3(0, 0, -1), yaw: 0, lift: 0, t: 0, stT: 0, atk: 0, attacksSinceHatch: 0,
    open: 0, hatchDmg: 0, stunT: 0, crouch: 0, look: 0, flinch: 0, shake: 0, cOff: 0.2, standD: 1.5,
    swing: { n: -1 }, swings: 2, walking: false, inReach: false, shW: [v3(), v3()], jaw: 0, beamDir: v3(), mouthW: v3(), beamWordT: 0, said: {},
    handCD: [0, 0], breathWordT: 0, tinkT: 0, barShown: -1, carveT: 0, beepT: 0, coreW: v3(), chestW: v3(), headW: v3(),
    bits: null, mech: null, heap: v3(),
  };
  rig.onStep = (p) => {
    if (!B.active || B.state === 'enter') return;
    api.sfx.step(); api.tone('sawtooth', 140, 220, 0.12, 0.04);
    api.puff(p.x, B.g + 0.02, p.z, 0.06 * B.k, 3);
    api.carve(_v.set(p.x, B.g + 0.05 * B.k, p.z), 0.12 * B.k, _v2.copy(B.dir).negate(), 0.8);
  };

  function setState(s) {
    B.state = s; B.stT = 0;
    if (s === 'punch') { B.swing.n = -1; B.swing.phase = null; B.swings = B.hp < BOSS_HP / 2 ? 3 : 2; B.inReach = false; }
  }
  function local(x, y, z, out) { return out.set(x, y, z).multiplyScalar(B.k).applyAxisAngle(UP, B.yaw).add(B.pos).setY(B.g + B.lift + y * B.k); }

  function start(M, ctx) {
    clear();
    const mech = B.mech = mechOf(M); B.M = M;
    rig.build(mech); rig.snapFeet(); rig.lastRoot = null;
    B.bits = outfit(rig, mech);
    // your size as you feel it: a kaiju's big head and belly read larger than your own body does from
    // inside it, so its eyes sit a little below yours and the top of its head is about at your eye line
    B.s = ctx.s; B.standD = ctx.stand * BOSS_SIZE / ctx.s; B.k = ctx.stand * BOSS_SIZE / 1.6; B.g = ctx.ground; B.said = {};
    B.dir.copy(ctx.fwd).setY(0).normalize();
    B.pos.copy(ctx.eye).addScaledVector(B.dir, 1.7 * ctx.s).setY(B.g);
    B.yaw = Math.atan2(B.dir.x, B.dir.z); // facing the player (back along dir)
    B.hp = BOSS_HP; B.open = 0; B.hatchDmg = 0; B.atk = 0; B.attacksSinceHatch = 0; B.lift = 7 * ctx.s;
    B.active = true; B.barShown = -1; B.t = 0; B.walking = false; B.jaw = 0; B.cOff = 0.2 * B.k;
    for (let i = 0; i < 2; i++) local(i ? 0.25 : -0.25, 1.3, 0.35, B.shW[i]);
    rig.root.visible = true; bar.sp.visible = true;
    setState('enter');
    // warning siren
    for (let i = 0; i < 3; i++) { api.tone('square', 660, 880, 0.35, 0.09, i * 0.5); api.tone('square', 880, 660, 0.15, 0.06, i * 0.5 + 0.35); }
  }

  function clear() {
    B.active = false; B.state = 'off';
    rig.root.visible = false; bar.sp.visible = false; charge.visible = false;
    beam.visible = false;
    gears.visible = false; plates.visible = false;
  }

  // ---- damage
  function hurtBoss(dmg, pos, word, color = '#ffea00') {
    if (B.state === 'dying' || B.state === 'done' || B.state === 'enter') return;
    B.hp = Math.max(0, B.hp - dmg); B.flinch = 1;
    if (B.open > 0.3) B.hatchDmg += dmg;
    if (word) api.popup(word, pos, 0.45 * B.s, color, 1.1);
    api.flash(pos, 0xffffff, 0.35 * B.s, 0.15); api.flash(pos, B.mech.eye, 0.6 * B.s, 0.3);
    sparks(pos, 14, 1.4);
    api.sfx.crash(1.4); clang(0.8);
    api.score(Math.round(dmg * 25), pos, null);
    if (B.hp <= 0) { setState('dying'); api.say(`${B.mech.name} IS BREAKING!`, '#ffea00', 1.8); api.duck(0.4, 1.5); }
  }
  const SPARK = new THREE.Color(0xfff59d), SPARK2 = new THREE.Color(0xffab40);
  function sparks(p, n, sp = 1) {
    for (let i = 0; i < n; i++) api.streak(p.x, p.y, p.z, rnd(-1.4, 1.4) * sp * B.s, rnd(0, 1.8) * sp * B.s, rnd(-1.4, 1.4) * sp * B.s, 0.006 * B.s, 0.03, rnd(0.3, 0.6), Math.random() < 0.5 ? SPARK : SPARK2, -6 * B.s, 0.3);
  }
  function clang(v = 1) {
    api.tone('square', 1400 * rnd(0.9, 1.1), 900, 0.14, 0.07 * v); api.tone('triangle', 2600, 2400, 0.3, 0.06 * v);
    api.noise(0.12, 'highpass', 5000, 2500, 0.15 * v);
  }
  function robotRoar() {
    api.duck(0.4, 1.4);
    api.tone('sawtooth', 160, 70, 1.1, 0.16); api.tone('square', 240, 110, 1.0, 0.08, 0.05);
    api.noise(1.0, 'bandpass', 900, 300, 0.25, 3);
    for (let i = 0; i < 6; i++) api.tone('square', 300 + (i % 2) * 200, 300 + (i % 2) * 200, 0.07, 0.05, i * 0.13);
  }

  // ---- attacks
  function fireGoo(ctx, i) {
    const pod = B.bits.pods[i % 2];
    const from = pod.localToWorld(_v.set(0, 0.14, 0)).clone();
    const to = _v2.copy(ctx.eye).add(_v3.set(rnd(-0.12, 0.12) * ctx.s, rnd(-0.08, 0.05) * ctx.s, 0));
    api.shootGoo(from, to.clone());
    pod.position.y -= 0.03;
  }
  function openHatch() {
    setState('hatch'); B.hatchDmg = 0; B.attacksSinceHatch = 0; B.stunT = 0;
    api.tone('square', 220, 110, 0.25, 0.08); api.noise(0.5, 'lowpass', 1200, 200, 0.2);
  }

  // ---- player hits
  function handHits(ctx) {
    const open = B.open > 0.55;
    const coreR = (ctx.xr ? 0.22 : 0.4) * ctx.s;
    ctx.hands.forEach((h, i) => {
      B.handCD[i] -= ctx.dt;
      if (!h.active || h.speed < 0.6 || B.handCD[i] > 0) return;
      if (open && h.world.distanceTo(B.coreW) < coreR) {
        B.handCD[i] = 0.35;
        hurtBoss(ctx.thunder ? 18 : 12, B.coreW.clone(), pick(['KA-BOOM!', 'CRUNCH!', 'KA-CHUNK!', 'BULLSEYE!', 'POW!']));
        api.buzz(1, 160); api.sfx.boom();
        return;
      }
      const body = h.world.distanceTo(B.chestW) < 0.34 * B.k || h.world.distanceTo(B.headW) < 0.22 * B.k;
      if (body && h.speed > 0.9) {
        B.handCD[i] = 0.4; B.flinch = Math.max(B.flinch, 0.5);
        sparks(h.world, 8); clang(); api.buzz(0.6, 60);
        if (B.tinkT <= 0) { api.popup(pick(['CLANG!', 'TONK!', 'BONG!']), h.world.clone(), 0.35 * ctx.s, '#cfd8dc', 0.8); B.tinkT = 0.6; }
        B.hp = Math.max(1, B.hp - 1);
      }
    });
  }

  // breath: call every frame while breathing, with the breath ray
  function breathRay(origin, dir, len, kind, dt, power = 1) {
    if (!B.active || B.state === 'enter' || B.state === 'done') return;
    const near = (c) => { const tt = clamp(_v.subVectors(c, origin).dot(dir), 0, len); return _v2.copy(origin).addScaledVector(dir, tt).distanceTo(c); };
    if (B.state === 'dying') return;
    B.breathWordT -= dt;
    if (B.open > 0.55 && near(B.coreW) < 0.22 * B.s) {
      const word = B.breathWordT <= 0 ? ({ fire: 'TOASTED!', laser: 'ZAPPED!', ice: 'FROZEN!', lava: 'MELTED!' }[kind] || 'BLASTED!') : null;
      if (word) B.breathWordT = 0.6;
      hurtBoss(30 * dt * power, B.coreW.clone(), word, '#ff9100');
    } else if (near(B.chestW) < 0.3 * B.k && B.tinkT <= 0) {
      B.tinkT = 0.7; sparks(B.chestW, 6); clang(0.5);
      api.popup('SHUT TIGHT!', B.chestW.clone(), 0.35 * B.s, '#cfd8dc', 0.8);
    }
  }
  // lava blobs and other flying things: true if it hit the mech
  function hitSphere(p, r, power = 1) {
    if (!B.active || B.state === 'enter' || B.state === 'done' || B.state === 'off') return false;
    if (B.state === 'dying') return false;
    if (B.open > 0.55 && p.distanceTo(B.coreW) < r + 0.2 * B.s) { hurtBoss(15 * power, B.coreW.clone(), 'SPLOOSH!', '#ff6d00'); return true; }
    if (p.distanceTo(B.chestW) < r + 0.32 * B.k) { sparks(p, 8); clang(0.6); return true; }
    return false;
  }

  // ---- punches: wind up (the fist glows), swing at your head, pull back
  function hint(key, text, color = '#ffea00') { if (B.said[key]) return; B.said[key] = 1; api.say(text, color, 1.4); }
  function punchCheck(ctx) {
    const sw = B.swing;
    if (sw.phase !== 'wind' && sw.phase !== 'strike') return;
    const fist = rig.arms[sw.side].claw.getWorldPosition(_v3);
    // block it with a punch of your own: the mech is knocked silly and the hatch pops open
    if (sw.phase === 'strike' || sw.u > 0.55) {
      const reach = (ctx.xr ? 0.2 : 0.32) * ctx.s;
      for (const h of ctx.hands) {
        if (!h.active || h.speed < 0.6 || h.world.distanceTo(fist) > reach) continue;
        sw.phase = 'blocked';
        api.popup(pick(['BLOCKED!', 'DENIED!', 'SMACKED!']), fist.clone(), 0.5 * ctx.s, '#00e676', 1.1);
        api.flash(fist, 0xffffff, 0.5 * ctx.s, 0.2); sparks(fist, 14); clang(1.2); api.sfx.boom();
        api.buzz(1, 150); api.score(300, fist.clone(), null);
        hurtBoss(6, B.coreW.clone(), null);
        if (B.state !== 'dying') { openHatch(); B.stunT = 1.3; }
        return;
      }
    }
    // it connects when the swing lands, if your head is still where it aimed
    if (sw.phase === 'strike' && !sw.hit && (sw.landed || fist.distanceTo(ctx.eye) < 0.16 * ctx.s)) {
      if (sw.aim.distanceTo(ctx.eye) < 0.24 * ctx.s || fist.distanceTo(ctx.eye) < 0.16 * ctx.s) {
        sw.hit = true;
        api.hurt('punch', _v.copy(ctx.eye).addScaledVector(ctx.fwd, 0.8 * ctx.s).add(_v2.set(0, -0.1 * ctx.s, 0)).clone(), PUNCH_DMG); sparks(fist, 10); api.sfx.crash(1.2);
      }
    }
  }

  // ---- rainbow breath: a beam from the mouth that slowly turns to follow you. Step aside!
  function updateBeam(ctx, on, t) {
    beam.visible = on;
    if (!on) return;
    const mouth = B.mouthW;
    const want = _v.subVectors(ctx.eye, mouth); want.y -= 0.05 * ctx.s; want.normalize();
    // turn toward you, but slowly, so moving out of the way works
    const ang = B.beamDir.angleTo(want), maxTurn = 0.4 * ctx.dt;
    if (ang > 1e-4) B.beamDir.lerp(want, Math.min(1, maxTurn / ang)).normalize();
    const L = 3.2 * ctx.s, r = 0.05 * ctx.s * (1 + Math.sin(B.t * 30) * 0.1) * Math.min(1, t * 5);
    beam.position.copy(mouth);
    beam.quaternion.setFromUnitVectors(FWD, B.beamDir);
    beam.scale.set(r, r, L);
    beamMat.uniforms.uT.value = B.t;
    for (let i = 0; i < 2; i++) {
      const d = rnd(0.1, 1) * L, c = RAINBOW[(Math.random() * 6) | 0];
      api.streak(mouth.x + B.beamDir.x * d, mouth.y + B.beamDir.y * d, mouth.z + B.beamDir.z * d, rnd(-0.6, 0.6) * ctx.s, rnd(-0.3, 0.8) * ctx.s, rnd(-0.6, 0.6) * ctx.s, 0.008 * ctx.s, 0.03, rnd(0.3, 0.5), c, -2 * ctx.s, 0.5);
    }
    // does it hit you?
    const tt = clamp(_v2.subVectors(ctx.eye, mouth).dot(B.beamDir), 0, L);
    const hitP = _v3.copy(mouth).addScaledVector(B.beamDir, tt);
    if (hitP.distanceTo(ctx.eye) < r + 0.12 * ctx.s) {
      api.hurt('beam', hitP.clone(), BEAM_DPS * ctx.dt); // many small ticks
      B.beamWordT -= ctx.dt;
      if (B.beamWordT <= 0) { B.beamWordT = 1; api.popup('ZAPPED!', _v.copy(ctx.eye).addScaledVector(ctx.fwd, 0.6 * ctx.s).add(_v2.set(0, -0.15 * ctx.s, 0)), 0.45 * ctx.s, '#ff4081', 0.9); }
    }
    // it scorches through the city behind you
    B.carveT2 = (B.carveT2 || 0) - ctx.dt;
    if (B.carveT2 <= 0) {
      B.carveT2 = 0.15;
      for (const f of [0.55, 0.8, 1]) { const p = _v2.copy(mouth).addScaledVector(B.beamDir, L * f); if (p.y < 1.2 * ctx.s) api.carve(p.clone(), 0.07 * ctx.s, B.beamDir, 1.0); }
    }
  }

  // ---- gear pile
  function explode() {
    const c = B.chestW.clone(); B.heap.copy(c);
    rig.root.visible = false; bar.sp.visible = false; charge.visible = false;
    gears.visible = true; plates.visible = true;
    const colors = [0xb0bec5, 0xffb300, 0xffd54f, 0xcfd8dc, B.M.skin, 0xff7043, B.M.skin];
    junk.forEach((j, n) => {
      j.p.copy(c).add(_v.set(rnd(-0.15, 0.15), rnd(-0.2, 0.25), rnd(-0.15, 0.15)).multiplyScalar(B.k));
      const a = rnd(0, Math.PI * 2), sp = (n < 10 ? rnd(0.8, 2) : rnd(0.1, 0.7)) * B.s; // most land in a heap, a few fly far
      j.v.set(Math.cos(a) * sp, rnd(1.6, 3.2) * B.s, Math.sin(a) * sp);
      j.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); j.w.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8));
      j.s = (j.mesh === gears ? rnd(0.05, 0.14) : rnd(0.07, 0.13)) * B.k * (n === 0 ? 2 : 1);
      j.rest = false; j.spin = n === 0 ? 1 : 0;
      j.mesh.setColorAt(j.i, _c.setHex(j.mesh === plates ? (n % 2 ? B.M.skin : 0x8f9ba7) : pick(colors)));
    });
    gears.instanceColor.needsUpdate = true; plates.instanceColor.needsUpdate = true;
    for (let i = 0; i < 5; i++) api.flash(_v.copy(c).add(_v2.set(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3)).multiplyScalar(B.k)), i % 2 ? 0xffffff : B.mech.eye, rnd(0.8, 1.4) * B.s, 0.5);
    sparks(c, 40, 2);
    for (let i = 0; i < 4; i++) api.confetti(c.x + rnd(-0.4, 0.4) * B.s, c.y + 0.4 * B.s, c.z + rnd(-0.4, 0.4) * B.s, 40, 2);
    api.shockwave(B.pos.x, B.pos.z, 2.2 * B.s, B.mech.eye);
    api.puff(c.x, B.g + 0.05, c.z, 0.1 * B.k, 4);
    api.sfx.boom(); api.sfx.crash(2);
    for (const y of [0.1, 0.45]) api.carve(_v.set(c.x, B.g + y * B.k, c.z), 0.75 * B.k, _v2.set(0, 1, 0), 1.6); // clear a spot for the heap
    api.popup('KA-BLOOEY!', c.clone().add(_v.set(0, 0.35 * B.s, 0)), 0.9 * B.s, '#ff9100', 2);
    api.popup('+5000', c.clone().add(_v.set(0, 0.05 * B.s, 0)), 0.5 * B.s, '#69f0ae', 2);
    api.score(5000, c, null); api.buzz(1, 400);
  }
  function updateJunk(dt) {
    const g = B.g, heapR = 0.4 * B.k;
    let moving = false;
    for (const j of junk) {
      if (!j.rest) {
        moving = true;
        j.v.y -= 6 * B.s * dt; j.p.addScaledVector(j.v, dt);
        j.r.x += j.w.x * dt; j.r.y += j.w.y * dt; j.r.z += j.w.z * dt;
        const d = Math.hypot(j.p.x - B.heap.x, j.p.z - B.heap.z);
        const floor = g + j.s * 0.15 + Math.max(0, heapR - d) * 0.5; // things pile up into a heap
        if (j.p.y < floor) {
          j.p.y = floor;
          if (j.v.y < -0.6 * B.s) { j.v.y *= -0.3; j.v.x *= 0.5; j.v.z *= 0.5; j.w.multiplyScalar(0.5); if (Math.random() < 0.3) api.tone('triangle', rnd(1500, 3000), 1200, 0.08, 0.03); }
          else { j.rest = true; j.r.x = rnd(-0.25, 0.25); j.r.z = rnd(-0.25, 0.25); }
        }
      } else if (j.spin) j.r.y += dt * 1.5; // the big gear keeps turning on top of the pile
      _q.setFromEuler(j.r);
      j.mesh.setMatrixAt(j.i, _m4.compose(j.p, _q, j.mesh === plates ? _sc.setScalar(j.s) : _sc.setScalar(j.s)));
    }
    gears.instanceMatrix.needsUpdate = true; plates.instanceMatrix.needsUpdate = true;
    return moving;
  }

  // ---- every frame
  // ctx: { dt, eye (world), fwd (flat, world), ground, s (player scale), stand (standing eye height above
  //        ground, world), xr, thunder, hands: [{ world, speed, active }], push(dx, dz) }
  function update(ctx) {
    if (!B.active) return;
    const dt = ctx.dt; B.t += dt; B.stT += dt; B.s = ctx.s;
    // keep following your real standing height (it settles over the first minute in VR), slowly so it never pops
    const kT = ctx.stand * BOSS_SIZE / 1.6, ka = Math.min(1, dt * 0.6);
    B.k += (kT - B.k) * ka; B.standD += (ctx.stand * BOSS_SIZE / ctx.s - B.standD) * ka;
    B.tinkT -= dt; B.flinch = Math.max(0, B.flinch - dt * 3);
    const st = B.state;

    if (st === 'done') {
      updateJunk(dt);
      if (!B.told && B.stT > 1.6) { B.told = true; api.defeated(B.M); }
      return;
    }

    // ---- where to stand: in front of the player, closer when the hatch is open
    // It picks a spot and stays planted there; it only walks when you've moved well away,
    // so it doesn't shuffle and jitter with every little head movement.
    const near = st === 'hatch', melee = st === 'punch';
    const D = near ? (ctx.xr ? 0.55 : 0.9) * ctx.s : melee ? 0.62 * B.k : 1.45 * ctx.s;
    const want = _v.subVectors(B.pos, ctx.eye).setY(0);
    if (want.lengthSq() > 1e-6) {
      want.normalize();
      if (B.walking || B.dir.angleTo(want) > 0.35) B.dir.lerp(want, Math.min(1, dt * 1.5)).normalize();
    }
    const target = _v2.copy(ctx.eye).addScaledVector(B.dir, D - B.cOff).setY(B.g);
    if (st !== 'enter' && st !== 'dying') {
      const step = _v3.subVectors(target, B.pos), dist = step.length(), maxV = (near || melee ? 1.2 : 0.8) * ctx.s * dt;
      if (!B.walking && dist > (near || melee ? 0.08 : 0.22) * ctx.s) B.walking = true;
      if (B.walking) { B.pos.addScaledVector(step, Math.min(1, maxV / dist)); if (dist < 0.03 * ctx.s) B.walking = false; }
    }
    B.yaw = Math.atan2(B.dir.x, B.dir.z);

    // ---- state machine
    let L = [-0.24, 1.08, -0.26], R = [0.24, 1.08, -0.26], LW = null, RW = null;
    const bob = Math.sin(B.t * 2) * 0.008; L[1] += bob; R[1] -= bob;
    let crouch = 0, lookUp = 0, eyeGlow = 0.6, jets = 0.15, hatchTarget = 0;
    charge.visible = false;
    if (st !== 'breath') beam.visible = false;
    if (st === 'enter') {
      const p = Math.min(1, B.stT / 2.2);
      B.lift = 7 * ctx.s * (1 - ease(p)) ** 1.6;
      jets = 1; L = [-0.35, 1.3, -0.1]; R = [0.35, 1.3, -0.1];
      rig.snapFeet();
      if (Math.random() < 0.6) api.puff(B.pos.x, B.g + B.lift + 0.1, B.pos.z, 0.05 * B.k, 1, 0x9e9e9e);
      if (p >= 1) {
        B.lift = 0; setState('taunt');
        api.shockwave(B.pos.x, B.pos.z, 1.8 * ctx.s, 0xffffff); api.sfx.boom(); api.sfx.crash(2); api.buzz(1, 300);
        api.carve(_v3.set(B.pos.x, B.g + 0.05, B.pos.z), 0.4 * B.k, _v.set(0, 1, 0), 1.4);
        api.puff(B.pos.x, B.g + 0.03, B.pos.z, 0.2 * B.k, 8);
      }
    } else if (st === 'taunt') {
      if (B.stT < dt * 1.5) { rig.roar(); robotRoar(); api.popup(B.mech.name + '!', local(0, 2.1, 0, _v3).clone(), 0.7 * ctx.s, '#ff1744', 2.2); }
      L = [-0.4, 1.45, -0.15]; R = [0.4, 1.45, -0.15]; lookUp = 0.4; eyeGlow = 1;
      if (B.stT > 2.2) setState('idle');
    } else if (st === 'idle') {
      if (B.stT > (B.atk === 0 ? 0.8 : 1.6)) {
        if (B.attacksSinceHatch >= 2) openHatch();
        else { setState(ATTACKS[B.atk % ATTACKS.length]); B.atk++; B.attacksSinceHatch++; }
      }
    } else if (st === 'punch') {
      // a few big swings, right then left
      const W = 0.9, S = 0.22, H = 0.18, R2 = 0.45, T = W + S + H + R2;
      const reach = 0.5 * B.k + 0.26 * ctx.s; // shoulder to knuckles with the arm straight (long robot arms)
      const n = Math.floor(B.stT / T), u = B.stT - n * T, sw = B.swing;
      if (!B.inReach) { // walk right up to you first: it only punches up close
        if (B.shW[1].distanceTo(ctx.eye) < reach + 0.06 * ctx.s) { B.inReach = true; B.stT = 0; }
        else if (B.stT > 4) setState('idle');
      } else if (n >= B.swings) { setState('idle'); sw.phase = null; }
      else {
        if (sw.n !== n) { sw.n = n; sw.side = n % 2 ? 0 : 1; sw.phase = 'wind'; sw.hit = false; sw.aim = null; }
        const sx = sw.side ? 1 : -1, guard = sw.side ? R : L;
        const back = [sx * 0.36, 1.32, 0.14];
        const shoulder = B.shW[sw.side];
        let arm = guard;
        if (sw.phase === 'blocked') { arm = [sx * 0.5, 1.35, 0.2]; lookUp = 0.3; } // knocked back
        else if (u < W) {
          sw.phase = 'wind'; sw.u = u / W;
          const p = ease(u / W); arm = guard.map((g, k) => g + (back[k] - g) * p);
          rig.arms[sw.side].claw.getWorldPosition(charge.position);
          charge.material.color.setHex(B.mech.eye);
          charge.visible = true; charge.scale.setScalar((0.1 + p * 0.25 + Math.sin(B.t * 40) * 0.03) * B.k);
          B.beepT -= dt; if (B.beepT <= 0) { B.beepT = 0.25 - p * 0.15; api.tone('square', 400 + p * 600, 400 + p * 600, 0.05, 0.05); }
          if (n === 0) hint('punch', ctx.xr ? 'BLOCK IT WITH A PUNCH!' : 'PUNCH TO BLOCK!');
        } else if (u < W + S + H) {
          if (!sw.aim) { // lock on where your head is now, but it can only reach so far
            sw.aim = ctx.eye.clone(); sw.aim.y -= 0.03 * ctx.s;
            const d = sw.aim.distanceTo(shoulder);
            if (d > reach) sw.aim.sub(shoulder).multiplyScalar(reach / d).add(shoulder);
            sw.from = local(back[0], back[1], back[2], v3());
            api.noise(0.25, 'bandpass', 500, 2000, 0.3, 2); api.tone('sawtooth', 300, 120, 0.2, 0.06);
          }
          if (sw.phase === 'wind') { sw.phase = 'strike'; sw.landed = false; }
          const p = Math.min(1, (u - W) / S);
          if (p >= 1) sw.landed = true;
          sw.world = sw.from.clone().lerp(sw.aim, ease(p));
          if (u > W + S + 0.05 && sw.phase === 'strike') {
            sw.phase = 'hold';
            if (!sw.hit) { api.popup('DODGED!', _v.copy(ctx.eye).addScaledVector(ctx.fwd, 0.7 * ctx.s).add(_v2.set(0, -0.2 * ctx.s, 0)), 0.42 * ctx.s, '#00e5ff', 0.9); api.score(150, ctx.eye.clone(), null); }
          }
        } else { sw.phase = 'back'; const p = ease((u - W - S - H) / R2); arm = [0, 1, 2].map((k) => [sx * 0.2, 1.2, -0.5][k] + (guard[k] - [sx * 0.2, 1.2, -0.5][k]) * p); }
        if (sw.side) R = arm; else L = arm;
        if ((sw.phase === 'strike' || sw.phase === 'hold') && sw.world) { if (sw.side) RW = sw.world; else LW = sw.world; }
      }
    } else if (st === 'breath') {
      const W = 1.3, F = 2.2;
      rig.head.localToWorld(B.mouthW.set(0, 0.11, -0.27));
      if (B.stT < dt * 1.5) { rig.roar(); hint('breath', 'RAINBOW BEAM! STEP ASIDE!', '#ff4081'); }
      if (B.stT < W) { // the mouth glows through every colour
        const p = B.stT / W;
        charge.position.copy(B.mouthW); charge.visible = true;
        charge.material.color.copy(RAINBOW[Math.floor(B.t * 12) % 6]);
        charge.scale.setScalar((0.08 + p * 0.25) * B.k);
        B.beepT -= dt; if (B.beepT <= 0) { B.beepT = 0.12; api.tone('sine', 500 + p * 900, 500 + p * 900, 0.08, 0.05); }
        lookUp = -0.05;
        // start aimed a little to one side, so the beam sweeps in and you can see it coming
        B.beamDir.subVectors(ctx.eye, B.mouthW).normalize().applyAxisAngle(UP, (B.atk % 2 ? 1 : -1) * 0.45);
      } else if (B.stT < W + F) {
        if (B.stT - dt < W) { api.noise(F, 'bandpass', 1500, 2500, 0.25, 3); api.tone('sawtooth', 220, 330, F, 0.06); api.tone('square', 440, 660, F, 0.03); }
        if (Math.floor(B.stT / 1.2) !== Math.floor((B.stT - dt) / 1.2)) rig.roar(); // keep the jaw open
        updateBeam(ctx, true, B.stT - W);
        lookUp = Math.asin(clamp(B.beamDir.y, -1, 1)) + 0.05;
      } else { updateBeam(ctx, false); setState('idle'); }
    } else if (st === 'goo') {
      L = [-0.32, 0.95, -0.1]; R = [0.32, 0.95, -0.1];
      for (let i = 0; i < 3; i++) { const at = 0.7 + i * 0.45; if (B.stT >= at && B.stT - dt < at) fireGoo(ctx, i); }
      if (B.stT > 2.4) setState('idle');
    } else if (st === 'hatch') {
      hatchTarget = 1;
      L = [-0.46, 1.05 + Math.sin(B.t * 4) * 0.04, 0.0]; R = [0.46, 1.05 - Math.sin(B.t * 4) * 0.04, 0.0];
      lookUp = 0.35; crouch = 0.12; jets = 0.05;
      if (B.stunT > 0) { B.stunT -= dt; lookUp = 0.2 + Math.sin(B.t * 9) * 0.2; if (Math.random() < 0.2) sparks(B.headW, 2); } // dizzy
      if (B.stT < dt * 1.5) api.say('HIT THE CORE!', '#ffea00', 1.6);
      if (B.stT > HATCH_TIME || B.hatchDmg >= HATCH_DMG) { setState('idle'); api.tone('square', 110, 220, 0.25, 0.08); api.noise(0.3, 'lowpass', 1500, 300, 0.2); }
    } else if (st === 'dying') {
      const p = B.stT / 2.3;
      L = [-0.4 + rnd(-0.1, 0.1), 1.2 + rnd(-0.2, 0.2), rnd(-0.2, 0.1)]; R = [0.4 + rnd(-0.1, 0.1), 1.2 + rnd(-0.2, 0.2), rnd(-0.2, 0.1)];
      lookUp = Math.sin(B.t * 13) * 0.3; hatchTarget = 1; jets = Math.random(); eyeGlow = Math.random() < 0.5 ? 0.1 : 2;
      B.shake = 0.03 * p;
      if (Math.random() < 0.35) sparks(_v3.copy(B.chestW).add(_v.set(rnd(-0.2, 0.2), rnd(-0.3, 0.3), rnd(-0.2, 0.2)).multiplyScalar(B.k)), 6, 1.3);
      B.beepT -= dt;
      if (B.beepT <= 0) { B.beepT = 0.3 - p * 0.2; api.flash(_v3.copy(B.chestW).add(_v.set(rnd(-0.3, 0.3), rnd(-0.3, 0.5), rnd(-0.3, 0.3)).multiplyScalar(B.k)), pick([0xffffff, 0xff9100, B.mech.eye]), rnd(0.3, 0.6) * ctx.s, 0.25); api.sfx.crash(1); api.tone('square', rnd(200, 900), 60, 0.2, 0.05); }
      if (p >= 1) { explode(); setState('done'); B.told = false; return; }
    }

    // ---- hatch, visor, jets, antenna
    B.open += clamp(hatchTarget - B.open, -dt * 3, dt * 2.5);
    const o = ease(clamp(B.open, 0, 1));
    B.bits.doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * o * 1.9; });
    const pulse = 0.85 + Math.sin(B.t * 8) * 0.15;
    B.bits.coreGlow.scale.setScalar((0.12 + o * 0.35 * pulse) * (B.flinch > 0.6 ? 1.5 : 1));
    B.bits.core.scale.setScalar(1 + o * 0.25 * pulse);
    if (B.bits.visor) B.bits.visor.color.setHex(B.mech.eye).multiplyScalar(clamp(eyeGlow, 0.3, 2));
    if (B.bits.antenna) B.bits.antenna.visible = Math.sin(B.t * 8) > -0.2;
    for (const f of B.bits.flames) { const fl = jets * (0.8 + Math.random() * 0.4); f.scale.set(0.6 + jets * 0.6, Math.max(0.01, fl * 1.6), 0.6 + jets * 0.6); f.visible = jets > 0.05; }
    for (const f of B.bits.footFlames) { f.visible = st === 'enter'; f.scale.set(1, 0.7 + Math.random() * 0.6, 1); }
    for (const pd of B.bits.pods) pd.position.y += (0.7 - pd.position.y) * Math.min(1, dt * 6);

    // ---- drive the body
    const k = B.k, qYaw = _q2.setFromAxisAngle(UP, B.yaw);
    const fl = B.flinch;
    const hands = [L, R].map((a, i) => {
      const straight = !!(i ? RW : LW);
      const pos = (i ? RW : LW)?.clone() || local(a[0], a[1], a[2], v3());
      if (fl > 0) pos.addScaledVector(B.dir, fl * 0.05 * k);
      // the forearm points from just below the shoulder to the fist (straight out when punching),
      // so the elbow bends naturally instead of the arm kinking sideways
      const from = _v3.copy(B.shW[i]); if (!straight) from.y -= 0.24 * k;
      if (from.distanceToSquared(pos) < 1e-6) from.y -= 0.01;
      _m4.lookAt(from, pos, UP);
      return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(_m4) };
    });
    const head = _v.copy(B.pos);
    if (B.shake) head.add(_v3.set(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(B.shake * k));
    rig.update(dt, {
      head, yaw: B.yaw, ground: B.g + B.lift, unit: ctx.s, stand: B.standD, eye: B.standD * (1 - crouch / 1.6), beat: -1,
      headQuat: qYaw.clone().multiply(_q.setFromEuler(_e.set(lookUp + fl * 0.25, 0, 0))), hands,
    });
    // jaw: wide open while it charges and fires the rainbow beam
    const jawT = st === 'breath' ? 1 : 0;
    B.jaw += clamp(jawT - B.jaw, -dt * 4, dt * 5);
    if (B.jaw > 0.01) rig.head.userData.jaw.rotation.x = Math.max(rig.head.userData.jaw.rotation.x, B.jaw * 0.8);
    for (let i = 0; i < 2; i++) rig.torso.localToWorld(B.shW[i].set(i ? 0.25 : -0.25, 0.5, 0.08));
    // remember where its chest, core and head are this frame
    B.bits.core.getWorldPosition(B.coreW);
    rig.torso.localToWorld(B.chestW.set(0, 0.35, 0.05));
    rig.head.localToWorld(B.headW.set(0, 0.18, -0.05));
    if (st === 'taunt') B.cOff = Math.hypot(B.coreW.x - B.pos.x, B.coreW.z - B.pos.z) * Math.sign(_v.subVectors(B.coreW, B.pos).dot(B.dir) || 1); // measured once, standing still

    // ---- the mech smashes through whatever it walks into, and you can't walk through it
    B.carveT -= dt;
    if (B.carveT <= 0 && st !== 'enter') { B.carveT = 0.2; api.carve(_v3.set(B.chestW.x, B.g + 0.35 * k, B.chestW.z), 0.3 * k, _v.copy(B.dir).negate(), 0.9); }
    const dx = ctx.eye.x - B.chestW.x, dz = ctx.eye.z - B.chestW.z, dd = Math.hypot(dx, dz), minD = 0.3 * k + 0.05 * ctx.s;
    if (dd < minD && dd > 1e-4) ctx.push(dx / dd * (minD - dd), dz / dd * (minD - dd));

    // ---- health bar over its head
    const shown = Math.ceil(B.hp);
    if (shown !== B.barShown) { B.barShown = shown; bar.draw(B.mech.name, B.hp / BOSS_HP, B.hp > 50 ? '#76ff03' : B.hp > 25 ? '#ffd600' : '#ff1744'); }
    bar.sp.position.copy(B.headW).add(_v.set(0, 0.55 * k, 0));
    bar.sp.scale.set(0.85 * k, 0.85 * k * 160 / 768, 1);

    if (st !== 'dying' && st !== 'enter') handHits(ctx);
    if (st === 'punch') punchCheck(ctx);
  }

  return {
    start, update, clear, breathRay, hitSphere,
    get active() { return B.active; },
    get beaten() { return B.state === 'done'; },
    get M() { return B.M; },
    get hp() { return B.hp; },
    get state() { return B.state; },
    // 0..1: how much danger is flying around (for the music)
    get threat() { return B.active && B.state !== 'done' ? ({ punch: 0.6, breath: 0.8, goo: 0.5, hatch: 0.3 }[B.state] || 0.15) : 0; },
    _B: B, rig,
  };
}
