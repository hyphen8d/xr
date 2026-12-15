// KAIJU STOMP: monster personality. Each kaiju blinks, snorts little puffs from its nose, fidgets
// when it gets bored and strikes its own victory pose with a victory roar when a city falls.
//  - Face: eyelids on a MonsterRig head that blink (and squint happily on a win)
//  - Puffs: small pooled sprite puffs (snorts), smoke for Gronk, sparkles for Zazzra, frost for Blizzorak
//  - posePose(): hand and head offsets for the full-body rig (menu showcase + victory figure)
//  - createPersonality(): the in-game part. Idle snorts in front of your eyes (VR and desktop),
//    a happy grunt on each goal, and a little "you" doing its victory pose next to the star panel.
// Sounds are made here with Web Audio (no files), into the game's master bus.
import * as THREE from 'three';
import { MonsterRig } from './monster.js?v=4';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const _v = v3(), _v2 = v3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _up = v3(0, 1, 0);

// per-monster personality
export const PERSONA = {
  gronk: { pose: 'flex', fidget: 'thump', puffs: [0xbdbdbd, 0x9e9e9e, 0xffab40], glowPuff: false, blink: [2.2, 4.5] },
  zazzra: { pose: 'point', fidget: 'twirl', puffs: [0xea80fc, 0xffffff, 0xd500f9], glowPuff: true, blink: [3, 6] },
  blizzorak: { pose: 'howl', fidget: 'shiver', puffs: [0xffffff, 0xe1f5fe, 0x80deea], glowPuff: false, blink: [1.8, 3.8] },
};
export const personaOf = (M) => PERSONA[M?.id] || PERSONA.gronk;

// ---------------------------------------------------------------- eyelids
// Head space (rig units): eyes at (±0.085, 0.23, -0.12), r 0.048, pupils poke out to z -0.186.
const LID_R = 0.056;
export class Face {
  constructor() { this.lids = []; this.t = rnd(1, 3); this.c = 0; this.blinkT = -1; this.double = false; this.squint = 0; this.M = null; }
  attach(head, M) {
    this.M = M;
    for (const l of this.lids) l.removeFromParent();
    this.lids = [];
    if (!head) return;
    const mat = new THREE.MeshLambertMaterial({ color: M.skin, flatShading: true });
    for (const s of [-1, 1]) {
      const lid = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), mat);
      lid.position.set(s * 0.086, 0.232, -0.13);
      lid.visible = false; lid.renderOrder = head.children[0]?.renderOrder ?? 0;
      head.add(lid); this.lids.push(lid);
    }
  }
  blink(double = Math.random() < 0.25) { if (this.blinkT < 0) { this.blinkT = 0; this.double = double; } }
  // squint: 0 open .. 1 shut (held), e.g. a happy squint on a roar
  update(dt, squint = 0) {
    if (!this.lids.length) return;
    this.squint += (squint - this.squint) * Math.min(1, dt * 8);
    this.t -= dt;
    if (this.t <= 0) { this.t = rnd(...personaOf(this.M).blink); this.blink(); }
    let c = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const len = 0.16, n = this.double ? 2 : 1, p = this.blinkT / len;
      if (p >= n) this.blinkT = -1;
      else c = Math.sin((p % 1) * Math.PI);
    }
    c = Math.max(c, this.squint);
    for (const lid of this.lids) {
      lid.visible = c > 0.04;
      const r = LID_R;
      lid.scale.set(r, r * Math.max(c, 0.05), r * 1.12);
      lid.position.y = 0.232 + r * (1 - c) * 0.95; // the lid comes down from the top
    }
  }
}

// ---------------------------------------------------------------- puffs
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}
let DOT = null;
export class Puffs {
  constructor(scene, n = 28, renderOrder = 50) {
    DOT = DOT || dotTexture();
    this.list = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: DOT, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = renderOrder; scene.add(s);
      this.list.push({ s, m, v: v3(), life: 0, max: 1, size: 0.1, grow: 2 });
    }
  }
  emit(pos, vel, color, size, life, glow = false) {
    const p = this.list.find((q) => q.life <= 0) || this.list[(Math.random() * this.list.length) | 0];
    p.s.position.copy(pos); p.v.copy(vel); p.life = p.max = life; p.size = size; p.grow = glow ? 0.6 : 2.4;
    p.m.color.setHex(color); p.m.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending; p.m.needsUpdate = true;
    p.s.visible = true;
  }
  // a snort: two little jets from the nostrils, blowing forward and down and spreading out
  snort(M, noseL, noseR, fwd, k, strength = 1) {
    const P = personaOf(M);
    for (const [nose, side] of [[noseL, -1], [noseR, 1]]) {
      for (let i = 0; i < 4; i++) {
        _v2.copy(fwd).multiplyScalar(rnd(0.25, 0.45) * k * strength);
        _v2.y -= rnd(0.05, 0.12) * k; _v2.x += side * fwd.z * rnd(0.04, 0.1) * k; _v2.z -= side * fwd.x * rnd(0.04, 0.1) * k;
        const color = P.puffs[i === 3 ? 2 : i & 1];
        this.emit(nose, _v2, color, rnd(0.025, 0.04) * k, rnd(0.7, 1.1), P.glowPuff && i !== 1);
      }
    }
  }
  update(dt) {
    for (const p of this.list) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const f = 1 - p.life / p.max;
      p.v.multiplyScalar(Math.max(0, 1 - dt * 2.2)); p.v.y += dt * p.size * 0.6; // slows down and drifts up a little
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(p.size * (1 + f * p.grow));
      p.m.opacity = Math.min(1, (1 - f) * 1.6) * 0.8;
    }
  }
}

// ---------------------------------------------------------------- body language for the full-body rig
// Returns hand targets (rig units, monster space: x right, y up, -z forward) and head tilt.
// mode: 'idle' | 'roar' | fidget kind | victory pose; p: 0..1 through the move; t: clock; roar: 0..1 jaw strength
export function bodyPose(mode, p, t, roar = 0) {
  const out = { hands: [null, null], pitch: -0.08 + roar * 0.3, roll: Math.sin(t * 1.3) * 0.06, spin: 0, look: 1, hop: 0 };
  const hand = (side, x, y, z, rx, ry = 0) => ({ x: side * x, y, z, rx, ry: side * ry });
  for (const side of [-1, 1]) {
    const sway = Math.sin(t * 1.6 + (side > 0 ? 0 : 1.4)) * 0.04;
    out.hands[side > 0 ? 1 : 0] = hand(side, 0.33 + roar * 0.2, 1.0 + sway + roar * 0.55, -0.12 - roar * 0.05, 0.25 + roar * 0.9, -0.2);
  }
  const L = (x, y, z, rx, ry) => (out.hands[0] = hand(-1, x, y, z, rx, ry));
  const R = (x, y, z, rx, ry) => (out.hands[1] = hand(1, x, y, z, rx, ry));
  const env = Math.sin(clamp(p, 0, 1) * Math.PI);
  if (mode === 'thump') { // Gronk: pounds his chest, left right left right
    const beat = Math.floor(p * 4), ph = (p * 4) % 1, hit = Math.sin(ph * Math.PI);
    const side = beat % 2 ? 1 : -1, w = env > 0.05 ? 1 : 0;
    if (w) {
      const x = 0.15 + (1 - hit) * 0.12, y = 1.0, z = -0.2 - (1 - hit) * 0.12;
      if (side < 0) L(x, y, z, 1.2, 0.5); else R(x, y, z, 1.2, 0.5);
    }
    out.pitch += env * 0.15; out.look = 0.3;
  } else if (mode === 'twirl') { // Zazzra: a happy little spin with claws out
    out.spin = Math.PI * 2 * (p * p * (3 - 2 * p)); out.hop = env * 0.08;
    L(0.5 * env + 0.33 * (1 - env), 1.1 + env * 0.2, -0.05, 0.4); R(0.5 * env + 0.33 * (1 - env), 1.1 + env * 0.2, -0.05, 0.4);
    out.look = 0;
  } else if (mode === 'shiver') { // Blizzorak: shakes off the snow like a wet dog
    const sh = Math.sin(t * 38) * env;
    out.roll = sh * 0.25; out.spin = sh * 0.12; out.look = 0;
    L(0.28, 0.95 + sh * 0.03, -0.18, 0.6); R(0.28, 0.95 - sh * 0.03, -0.18, 0.6);
  } else if (mode === 'flex') { // Gronk victory: two chest beats, then a big double-bicep flex
    if (p < 0.35) return bodyPose('thump', p / 0.35, t, roar);
    const k = clamp((p - 0.35) * 6, 0, 1), pump = Math.sin(t * 7) * 0.03;
    L(0.33 + k * 0.22, 1.0 + k * (0.3 + pump), -0.12 + k * 0.08, 0.25 - k * 1.6, -0.2);
    R(0.33 + k * 0.22, 1.0 + k * (0.3 + pump), -0.12 + k * 0.08, 0.25 - k * 1.6, -0.2);
    out.pitch += k * 0.25; out.look = 0.2;
  } else if (mode === 'point') { // Zazzra victory: a twirl, then one claw thrust to the sky
    if (p < 0.3) return bodyPose('twirl', p / 0.3, t, roar);
    const k = clamp((p - 0.3) * 6, 0, 1);
    R(0.3 - k * 0.05, 1.0 + k * 0.85, -0.1, 0.25 - k * 1.3, 0);
    L(0.3 + k * 0.15, 1.0 - k * 0.25, 0.02, 0.25 + k * 0.2, -0.6);
    out.pitch += k * 0.35; out.roll = k * -0.15 + Math.sin(t * 3) * 0.04; out.hop = Math.abs(Math.sin(t * 5)) * 0.04 * k; out.look = 0.2;
  } else if (mode === 'howl') { // Blizzorak victory: arms flung wide, head back, a long howl
    const k = clamp(p * 4, 0, 1), wob = Math.sin(t * 2.5) * 0.04;
    L(0.33 + k * 0.42, 1.0 + k * (0.25 + wob), -0.12 + k * 0.1, 0.25 - k * 0.2, -0.8 * k);
    R(0.33 + k * 0.42, 1.0 + k * (0.25 - wob), -0.12 + k * 0.1, 0.25 - k * 0.2, -0.8 * k);
    out.pitch = -0.08 + k * 0.75; out.look = 0;
  }
  return out;
}

// Keep the arms their own length. The rig aims each upper arm from the shoulder to the elbow
// and stretches it to fit, so a pose that puts a claw too far away pulls the arm like taffy.
// This turns the body to face the pose right away (a spin can't leave the shoulders behind)
// and slides each claw along the shoulder-to-elbow line until the upper arm is a natural length.
// hands: world [{ pos, quat }] in left/right order; call just before rig.update.
const ARM_MIN = 0.3, ARM_MAX = 0.42, _q2 = new THREE.Quaternion(), _l = v3(), _el = v3(), _sh = v3();
export function fitArms(rig, hands, yaw, unit, stand) {
  if (!rig.arms || !rig.torso) return;
  const k = unit * stand / 1.6, cs = 1.6 / stand, root = rig.root;
  rig.yaw = yaw; rig.yawVel = 0;
  root.rotation.set(0, yaw, 0); root.scale.setScalar(k); root.updateMatrixWorld(true);
  _q2.copy(root.quaternion).invert();
  hands.forEach((h, i) => {
    if (!h) return;
    root.worldToLocal(_l.copy(h.pos));
    _el.set(0, 0, 0.26 * cs).applyQuaternion(_q.copy(_q2).multiply(h.quat)).add(_l);
    _sh.set(i ? 0.25 : -0.25, 0.5, 0.08).applyMatrix4(rig.torso.matrix);
    const d = _el.sub(_sh), len = d.length();
    if (len < 1e-4) return;
    const want = clamp(len, ARM_MIN, ARM_MAX);
    if (want === len) return;
    _l.addScaledVector(d, want / len - 1);
    h.pos.copy(root.localToWorld(_l));
  });
}
const _q = new THREE.Quaternion();

// world positions of the nostrils of a rig head (for snort puffs)
export function nostrils(head, outL, outR) {
  head.updateWorldMatrix(true, false);
  head.localToWorld(outL.set(-0.035, 0.2, -0.3)); head.localToWorld(outR.set(0.035, 0.2, -0.3));
}

// ---------------------------------------------------------------- sounds
export class Voice {
  init(actx, out, duck) {
    this.a = actx; this.out = out; this.duck = duck || (() => {});
    const n = actx.createBuffer(1, actx.sampleRate, actx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
  }
  ok() { return this.a && this.a.state !== 'closed'; }
  _noise(t, dur, type, f0, f1, gain, q = 1) {
    const a = this.a, s = a.createBufferSource(); s.buffer = this.noise;
    const f = a.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.03, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  _tone(t, type, f0, f1, dur, gain, vib = 0, vibF = 6) {
    const a = this.a, o = a.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.04, dur * 0.25)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(400, f0 * 5);
    o.connect(lp); lp.connect(g); g.connect(this.out);
    if (vib) { const l = a.createOscillator(); l.frequency.value = vibF; const lg = a.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  // a short snort through the nose: two quick huffs
  snort(M, gain = 1) {
    if (!this.ok()) return;
    const t = this.a.currentTime + 0.01, id = M?.id;
    if (id === 'zazzra') {
      this._noise(t, 0.16, 'bandpass', 1800, 900, 0.22 * gain, 3); this._noise(t + 0.2, 0.22, 'bandpass', 2000, 700, 0.26 * gain, 3);
      this._tone(t + 0.22, 'sine', 900, 1500, 0.18, 0.05 * gain, 40, 18);
    } else if (id === 'blizzorak') {
      this._noise(t, 0.18, 'highpass', 1500, 3000, 0.2 * gain, 0.7); this._noise(t + 0.22, 0.26, 'highpass', 1400, 3500, 0.24 * gain, 0.7);
      [2637, 3136].forEach((f, i) => this._tone(t + 0.3 + i * 0.07, 'sine', f, f, 0.25, 0.025 * gain));
    } else {
      this._noise(t, 0.17, 'lowpass', 900, 250, 0.45 * gain, 1.5); this._noise(t + 0.21, 0.28, 'lowpass', 1000, 200, 0.55 * gain, 1.5);
      this._tone(t + 0.2, 'sawtooth', 85, 60, 0.3, 0.08 * gain, 8, 14);
    }
  }
  // a pleased little grunt / trill / yip when a goal is done
  happy(M) {
    if (!this.ok()) return;
    const t = this.a.currentTime + 0.05, id = M?.id;
    if (id === 'zazzra') { this._tone(t, 'square', 520, 1040, 0.22, 0.07, 60, 22); this._tone(t + 0.2, 'square', 780, 1560, 0.25, 0.06, 60, 22); }
    else if (id === 'blizzorak') { this._tone(t, 'triangle', 330, 470, 0.25, 0.2, 10, 6); this._tone(t + 0.22, 'triangle', 440, 620, 0.35, 0.18, 14, 6); }
    else { this._tone(t, 'sawtooth', 110, 135, 0.16, 0.16, 6, 12); this._tone(t + 0.18, 'sawtooth', 150, 120, 0.28, 0.16, 6, 12); }
  }
  // the big one: each kaiju's own victory call (longer than its normal roar, with a flourish)
  victory(M) {
    if (!this.ok()) return;
    const a = this.a, t = a.currentTime + 0.05, id = M?.id;
    this.duck(0.35, 3.2);
    if (id === 'zazzra') { // rising alien screech that breaks into a sparkly trill
      [0, 0.32, 0.64].forEach((d, i) => this._tone(t + d, 'sawtooth', 400 + i * 160, 900 + i * 260, 0.38, 0.12, 50, 23));
      this._tone(t + 1.0, 'sawtooth', 1100, 420, 1.1, 0.13, 80, 23);
      for (let i = 0; i < 10; i++) this._tone(t + 1.1 + i * 0.08, 'sine', 1800 + (i % 4) * 400, 2400, 0.18, 0.04);
    } else if (id === 'blizzorak') { // a long two-voice howl with icy chimes falling around it
      this._tone(t, 'triangle', 260, 560, 2.2, 0.26, 16, 5.5);
      this._tone(t + 0.05, 'triangle', 390, 840, 2.1, 0.12, 18, 5.2);
      this._noise(t, 2.4, 'highpass', 900, 4000, 0.2, 0.7);
      [2093, 2637, 3136, 3951, 3136, 2637].forEach((f, i) => this._tone(t + 0.6 + i * 0.2, 'sine', f, f, 0.6, 0.05));
    } else { // Gronk: four big chest thumps, then a deep triumphant bellow
      for (let i = 0; i < 4; i++) { this._tone(t + i * 0.22, 'sine', 110, 45, 0.25, 0.7); this._noise(t + i * 0.22, 0.12, 'lowpass', 500, 120, 0.35); }
      const s = t + 0.95;
      for (const det of [0, 6, -4]) this._tone(s, 'sawtooth', 90 + det, 150 + det, 1.6, 0.14, 9, 11);
      this._tone(s + 0.2, 'sawtooth', 70, 55, 1.4, 0.12, 6, 9);
      this._noise(s, 1.6, 'bandpass', 700, 300, 0.3, 1.2);
    }
  }
}

// ---------------------------------------------------------------- the in-game part
// opts: { scene, camera, dress(M) -> M (Trophy Room colours), wearHat(head) }
export function createPersonality({ scene, camera, dress = (m) => m, wearHat = () => {} }) {
  const voice = new Voice();
  const puffs = new Puffs(scene, 36, 50);
  const noseL = v3(), noseR = v3(), eye = v3(), fwd = v3(), right = v3();
  let idle = 0, nextIdle = rnd(6, 9), sinceSnort = 0, nextHuff = rnd(18, 26);

  // a little "you" that does your victory pose next to the star panel
  const fig = new THREE.Group(); fig.visible = false; scene.add(fig);
  const rig = new MonsterRig(fig, { head: true, arms: true, renderOrder: 40 });
  const face = new Face();
  const padMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const pad = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40, 1), padMat); pad.rotation.x = -Math.PI / 2; fig.add(pad);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.66, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; fig.add(disc);
  let figM = null, figT = 0, figDur = 0, figRoar = 0, figYaw = 0, figUnit = 1;
  const figPos = v3(), STAND = 1.25;

  function snortHere(M, s, strength = 1) {
    camera.getWorldPosition(eye); camera.getWorldDirection(fwd);
    const flat = _v.set(fwd.x, 0, fwd.z).normalize();
    right.set(-flat.z, 0, flat.x);
    // your snout sits just in front of and below your eyes
    const base = _v2.copy(eye).addScaledVector(flat, 0.24 * s); base.y -= 0.15 * s;
    noseL.copy(base).addScaledVector(right, -0.03 * s); noseR.copy(base).addScaledVector(right, 0.03 * s);
    puffs.snort(M, noseL, noseR, flat, s * 1.3, strength);
    voice.snort(M, strength);
  }

  function updateFigure(dt, t) {
    if (!fig.visible || !figM) return;
    figT += dt;
    const P = personaOf(figM), p = Math.min(1, figT / 2.6);
    figRoar -= dt;
    if (figRoar <= 0) { figRoar = 2.6; rig.roar(); }
    const jaw = Math.sin(clamp(rig.roarT / 1.3, 0, 1) * Math.PI);
    const pose = bodyPose(P.pose, p, t, jaw * 0.3);
    const pop = Math.min(1, figT * 3), unit = figUnit * (0.4 + 0.6 * pop) * (pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.15 : 1);
    const yaw = figYaw + pose.spin;
    _e.set(pose.pitch, yaw, pose.roll);
    const headQuat = new THREE.Quaternion().setFromEuler(_e);
    const k = unit * STAND / 1.6, base = _v.copy(figPos); base.y += pose.hop * k;
    const hands = pose.hands.map((h) => ({
      pos: v3(h.x, h.y, h.z).multiplyScalar(k).applyAxisAngle(_up, yaw).add(base),
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, yaw + h.ry, 0, 'YXZ')),
    }));
    fitArms(rig, hands, yaw, unit, STAND);
    rig.update(dt, { head: _v2.copy(base).setY(base.y + STAND * unit), yaw, ground: base.y, unit, stand: STAND, eye: STAND, beat: -1, headQuat, hands });
    face.update(dt, jaw > 0.3 ? 0.55 : 0);
    pad.position.copy(figPos); disc.position.copy(figPos); pad.position.y += 0.01; disc.position.y += 0.005;
    pad.scale.setScalar(k * (1 + Math.sin(t * 4) * 0.04)); disc.scale.setScalar(k);
    pad.rotation.z += dt;
    // happy puffs from the nose on every roar
    if (rig.head && rig.roarT > 1.15 && rig.roarT - dt <= 1.15) {
      nostrils(rig.head, noseL, noseR);
      puffs.snort(figM, noseL, noseR, _v.set(-Math.sin(yaw), 0, -Math.cos(yaw)), k * 2.2, 1);
    }
    if (figT > figDur) fig.visible = false;
  }

  return {
    voice,
    initAudio(actx, out, duck) { if (!voice.a) voice.init(actx, out, duck); },
    snortSound(M) { voice.snort(M, 0.6); },
    snort: (M, s) => snortHere(M, s),
    // a goal got done: a pleased grunt and a happy little snort
    cheer(M, s) { voice.happy(M); setTimeout(() => snortHere(M, s, 0.6), 350); idle = 0; },
    // a city fell (or a mech): your victory call, and a little you poses beside the star panel
    victory(M, s, { beside = true, dur = 8 } = {}) {
      voice.victory(M);
      const D = dress(M);
      if (rig.parts) rig.parts.traverse((o) => o.geometry?.dispose());
      rig.build(D); face.attach(rig.head, D); wearHat(rig.head); figM = D;
      padMat.color.set(D.glow || D.spike);
      disc.material.color.set(D.skin);
      camera.getWorldPosition(eye); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      right.set(-fwd.z, 0, fwd.x);
      figPos.copy(eye).addScaledVector(fwd, (beside ? 1.45 : 1.3) * s).addScaledVector(right, (beside ? 0.98 : 0) * s);
      figPos.y = eye.y - (beside ? 0.62 : 0.45) * s;
      figUnit = 0.42 * s;
      figYaw = Math.atan2(-(eye.x - figPos.x), -(eye.z - figPos.z));
      rig.lastRoot = null; rig.snapFeet();
      figT = 0; figDur = dur; figRoar = 0.9; fig.visible = true;
      idle = 0;
    },
    // ctx: { state, M, s, moving, busy }
    update(dt, t, ctx) {
      puffs.update(dt);
      if (ctx.state !== 'celebrate') fig.visible = false;
      updateFigure(dt, t);
      if (ctx.state !== 'play') { idle = 0; return; }
      sinceSnort += dt;
      idle = ctx.moving || ctx.busy ? 0 : idle + dt;
      // bored: a snort. Busy smashing: now and then a big huff anyway.
      if (idle > nextIdle || sinceSnort > nextHuff) {
        snortHere(ctx.M, ctx.s, idle > nextIdle ? 1 : 0.8);
        idle = 0; sinceSnort = 0; nextIdle = rnd(6, 10); nextHuff = rnd(18, 28);
      }
    },
  };
}
