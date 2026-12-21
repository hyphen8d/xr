// Power-ups on the way out: glowing bubbles that float at hand height. Run through one or grab it.
//   Rocket Boost: a few seconds of extra speed, with orange speed streaks around the edge of your view.
//   Magnet: bolts nearby fly to you for a few seconds.
//   Shield: a blue bubble around you. The next drone that reaches you bounces off it, dizzy.
// Nothing here can hurt you. TUNE is read live every frame, so the dev panel can flip or slide it.
import * as THREE from 'three';
import { makeSign } from './yard.js';

export const TUNE = {
  on: true, boost: true, magnet: true, shield: true,
  every: 3,            // a power-up on every Nth cell along the way out
  boostTime: 3.5,      // s
  boostMul: 1.6,       // speed x this while boosting
  boostMin: 7,         // m/s: a boost always moves you at least this fast, even with small swings
  magnetTime: 7,       // s
  magnetRange: 7,      // m
  shieldTime: 30,      // s before an unused shield pops on its own
};
export const KINDS = ['boost', 'magnet', 'shield'];
const COLOR = { boost: 0xff7a1a, magnet: 0xe8443a, shield: 0x46b8ff };
const NAME = { boost: 'ROCKET BOOST!', magnet: 'MAGNET!', shield: 'SHIELD!' };
const SUB = { boost: 'Zoom!', magnet: 'Bolts Come To You', shield: 'The Next Drone Bounces Off' };

// one geometry per icon, each a few simple shapes merged
function merge(list) {
  const pos = [], nor = [];
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
function iconGeometry(kind) {
  if (kind === 'boost') { // a little rocket
    const parts = [new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), new THREE.ConeGeometry(0.05, 0.09, 10).translate(0, 0.125, 0), new THREE.ConeGeometry(0.035, 0.06, 8).rotateX(Math.PI).translate(0, -0.11, 0)];
    for (let i = 0; i < 3; i++) parts.push(new THREE.BoxGeometry(0.008, 0.06, 0.05).translate(0, -0.06, 0.06).rotateY(i * Math.PI * 2 / 3));
    return merge(parts).rotateZ(-0.6);
  }
  if (kind === 'magnet') { // a horseshoe magnet with silver tips
    return merge([new THREE.TorusGeometry(0.08, 0.032, 6, 14, Math.PI).translate(0, 0.02, 0), new THREE.BoxGeometry(0.064, 0.06, 0.064).translate(0.08, -0.01, 0), new THREE.BoxGeometry(0.064, 0.06, 0.064).translate(-0.08, -0.01, 0)]);
  }
  const s = new THREE.Shape(); // a shield badge
  s.moveTo(0, -0.12); s.quadraticCurveTo(0.1, -0.06, 0.1, 0.09); s.lineTo(0, 0.11); s.lineTo(-0.1, 0.09); s.quadraticCurveTo(-0.1, -0.06, 0, -0.12);
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.015);
}

// spots: [{ p: Vector3 on the floor, kind }]. main.js picks the spots along the way out.
export function createPowerups(scene, { camera, sfx }) {
  const N = 16;
  const orbMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false, fog: false });
  const orbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 14, 10), orbMat, N); orbs.frustumCulled = false; scene.add(orbs);
  const icons = {};
  for (const k of KINDS) {
    const m = new THREE.InstancedMesh(iconGeometry(k), new THREE.MeshLambertMaterial({ color: COLOR[k], emissive: COLOR[k], emissiveIntensity: 0.45 }), N);
    m.frustumCulled = false; scene.add(m); icons[k] = m;
  }
  const C = new THREE.Color();
  // the sign that pops up when you grab one (one per kind, made once)
  const signs = {};
  for (const k of KINDS) { const s = makeSign(NAME[k], '#1b2230', '#' + COLOR[k].toString(16).padStart(6, '0'), 1.4, SUB[k]); s.visible = false; s.material.depthTest = false; s.renderOrder = 5; scene.add(s); signs[k] = s; }
  // shield bubble around your head, and rocket streaks around the edge of your view
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), new THREE.MeshBasicMaterial({ color: 0x46b8ff, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false, fog: false }));
  bubble.visible = false; bubble.frustumCulled = false; bubble.renderOrder = 9; camera.add(bubble);
  const STREAKS = 26, streakPos = [];
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.6), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.55, depthWrite: false, fog: false }), STREAKS);
  for (let i = 0; i < STREAKS; i++) { const a = i / STREAKS * Math.PI * 2; streakPos.push({ a, r: 0.9 + (i % 3) * 0.25, z: -Math.random() * 6 }); }
  streaks.visible = false; streaks.frustumCulled = false; camera.add(streaks);
  // a ring around your middle while the magnet pulls
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 6, 32), new THREE.MeshBasicMaterial({ color: 0xe8443a, transparent: true, opacity: 0.7, fog: false }));
  ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);

  let spots = [], t = 0, signT = 9, signK = null;
  const left = { boost: 0, magnet: 0, shield: 0 };
  let grabbed = 0, bounced = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), ZERO = new THREE.Vector3();
  const camQ = new THREE.Quaternion(), fwd = new THREE.Vector3(), v = new THREE.Vector3();

  // sounds on the shared audio context (sfx.js makes it on the first button press)
  function tone(f, at, dur, type, vol, slide) {
    const ctx = sfx?.ctx; if (!ctx) return; const t0 = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const SND = {
    boost() { tone(220, 0, 0.6, 'sawtooth', 0.08, 4); tone(440, 0.05, 0.5, 'square', 0.04, 3); },
    magnet() { tone(330, 0, 0.18, 'square', 0.06); tone(494, 0.09, 0.18, 'square', 0.06); tone(660, 0.18, 0.35, 'sine', 0.12); },
    shield() { tone(523, 0, 0.5, 'sine', 0.12, 1.5); tone(784, 0.08, 0.5, 'triangle', 0.08, 1.5); },
    bounce() { tone(260, 0, 0.3, 'triangle', 0.2, 3); tone(1046, 0.05, 0.25, 'sine', 0.1); },
    pop() { tone(900, 0, 0.12, 'sine', 0.08, 0.5); },
  };

  function draw() {
    const n = { boost: 0, magnet: 0, shield: 0 };
    spots.forEach((s, i) => {
      if (i >= N) return;
      const show = !s.got && TUNE.on && TUNE[s.kind];
      P.copy(s.p).setY(1.15 + Math.sin(t * 2 + i) * 0.08);
      M.compose(P, Q.identity(), show ? S.setScalar(1 + Math.sin(t * 5 + i) * 0.05) : ZERO); orbs.setMatrixAt(i, M); orbs.setColorAt(i, C.set(COLOR[s.kind]));
      M.compose(P, Q.setFromAxisAngle(Y, t * 2.2 + i), show ? S.setScalar(1.7) : ZERO); icons[s.kind].setMatrixAt(n[s.kind]++, M);
    });
    for (const k of KINDS) { for (let i = n[k]; i < N; i++) icons[k].setMatrixAt(i, M.makeScale(0, 0, 0)); icons[k].instanceMatrix.needsUpdate = true; }
    for (let i = spots.length; i < N; i++) orbs.setMatrixAt(i, M.makeScale(0, 0, 0));
    orbs.instanceMatrix.needsUpdate = true; if (orbs.instanceColor) orbs.instanceColor.needsUpdate = true;
  }

  function grab(kind) {
    grabbed++;
    if (kind === 'boost') left.boost = TUNE.boostTime;
    if (kind === 'magnet') left.magnet = TUNE.magnetTime;
    if (kind === 'shield') left.shield = TUNE.shieldTime;
    SND[kind](); signK = kind; signT = 0; api.onGrab?.(kind);
  }

  const api = {
    TUNE, left,
    get spots() { return spots; },
    get grabbed() { return grabbed; },
    get bounced() { return bounced; },
    get active() { return KINDS.filter(k => left[k] > 0); },
    onGrab: null, onBounce: null,
    setSpots(list) { spots = list.slice(0, N).map(s => ({ p: s.p.clone(), kind: s.kind, got: false })); draw(); },
    reset() { for (const s of spots) s.got = false; for (const k of KINDS) left[k] = 0; grabbed = 0; bounced = 0; signT = 9; for (const k of KINDS) signs[k].visible = false; draw(); },
    give(kind) { grab(kind); }, // tests and the dev panel
    stop() { for (const k of KINDS) left[k] = 0; },
    // your speed after a Rocket Boost
    speed(s) { if (!(left.boost > 0 && TUNE.on)) return s; const k = Math.min(1, left.boost / 0.6); return s + (Math.max(s * TUNE.boostMul, TUNE.boostMin) - s) * k; }, // (eases off over the last 0.6 s)
    // head: your head in the world, hands: world hand positions, bolts: the bolts (for the magnet), drones: for the shield
    update(dt, head, hands = [], bolts = null, drones = null) {
      t += dt;
      // pick up: run through it (near your middle) or touch it with a hand
      if (TUNE.on) for (const s of spots) {
        if (s.got || !TUNE[s.kind]) continue;
        P.copy(s.p).setY(1.15);
        const near = Math.hypot(P.x - head.x, P.z - head.z) < 0.75 || hands.some(h => h && h.distanceToSquared(P) < 0.12);
        if (near) { s.got = true; grab(s.kind); }
      }
      for (const k of KINDS) left[k] = Math.max(0, left[k] - dt);
      // magnet: uncollected bolts nearby drift toward you (the bolts module picks them up as usual)
      ring.visible = left.magnet > 0;
      if (left.magnet > 0 && bolts) {
        ring.position.set(head.x, head.y - 0.45, head.z); ring.rotation.z += dt * 4; ring.scale.setScalar(1 + Math.sin(t * 10) * 0.05);
        for (const p of bolts.spots) {
          v.set(head.x - p.x, 0, head.z - p.z); const d = v.length();
          if (d < TUNE.magnetRange && d > 0.05) { p.addScaledVector(v, Math.min(1, (6 + (TUNE.magnetRange - d) * 1.5) * dt / d)); p.y += (Math.max(0.9, head.y - 0.3) - p.y) * Math.min(1, dt * 4); }
        }
      }
      // shield: the first chasing drone to get close bounces off, dizzy
      if (left.shield > 0 && drones) for (const d of drones.drones) {
        if (d.state !== 'chase') continue;
        if (Math.hypot(d.mesh.position.x - head.x, d.mesh.position.z - head.z) < 1.5) { drones.bounce(d); left.shield = 0; bounced++; SND.bounce(); api.onBounce?.(); break; }
      }
      if (left.shield > 0 && left.shield < dt * 1.5) SND.pop();
      bubble.visible = left.shield > 0;
      if (bubble.visible) bubble.material.opacity = (left.shield < 3 ? (Math.sin(t * 16) > 0 ? 0.14 : 0.05) : 0.12 + Math.sin(t * 3) * 0.03);
      // rocket streaks fly past the edges of your view
      streaks.visible = left.boost > 0;
      if (streaks.visible) {
        const fade = Math.min(1, left.boost / 0.5);
        streakPos.forEach((s, i) => { s.z += dt * 18; if (s.z > 0.5) s.z -= 6; M.compose(P.set(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r * 0.7, s.z - 1), Q.identity(), S.set(1, 1, fade)); streaks.setMatrixAt(i, M); });
        streaks.instanceMatrix.needsUpdate = true;
      }
      // the pop-up sign rides a little ahead of you
      for (const k of KINDS) signs[k].visible = false;
      if (signT < 1.6 && signK) {
        signT += dt; const s = signs[signK]; camera.getWorldQuaternion(camQ);
        fwd.set(0, 0, -1).applyQuaternion(camQ); fwd.y = 0; fwd.normalize();
        s.visible = true; s.position.set(head.x, head.y, head.z).addScaledVector(fwd, 2.3); s.position.y += 0.45 + signT * 0.3; s.quaternion.copy(camQ);
        s.scale.setScalar(signT < 0.15 ? signT / 0.15 * 1.2 : signT < 0.28 ? 1.2 - (signT - 0.15) / 0.13 * 0.2 : 1);
        s.material.opacity = signT < 1.2 ? 1 : Math.max(0, 1 - (signT - 1.2) / 0.4);
      }
      draw();
    },
  };
  return api;
}
