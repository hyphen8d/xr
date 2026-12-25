// Xeno: the creature's body in motion. Nothing here decides anything (mind.js does); it turns wishes into movement:
// feet that plant and step, a neck that reaches, eyes that follow, fins and a tail that show its mood.
//   const rig = createRig({ scene, U })
//   rig.wear(anatomy, geometry)   put on a body (again each time it grows)
//   rig.pos  rig.yaw  rig.size    where it stands (feet), which way it faces, metres per body unit
//   rig.vel                       world velocity, set by mind.js; rig.air = true while jumping, rig.swim = true too while floating (swim.js), rig.clear = how far down the floor is
//   rig.want                      the pose to ease into (see WANT)
//   rig.update(dt, time)
//   rig.grip                      where a ball held in the jaws sits. want.hold = its radius (metres) opens the jaws just enough, want.out = how far past the lower lip its middle is (in radii)
//   rig.mouth  rig.head           world positions; rig.balls: round places a hand can touch, in the world
//   rig.onStep = (paw, speed) => {}
//   rig.add                       small touches on top of the pose: { fins: 0.1 } (manners.js owns it)
//   rig.skin  rig.tongue         the body's mesh, and the tongue on its jaw bone (meal.js moves it)
//   rig.press = true              crouch, ready to spring;  rig.bump(v) pushes the body down (v < 0) and lets it bounce back
//   rig.place(bone, x, y, z, out) a spot fixed to a bone, for want.paw = { n: 'FL', p }: a paw held there instead of on the floor (and e, if set: which way its elbow points)
import * as THREE from 'three';
import { createSwim } from './swim.js';
import { BONES } from './anatomy.js';
import { eyeMaterial, lidMaterial, skinMaterial } from './skin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['HL', 1, -1], ['HR', -1, -1]];
const SNUG = { hips: 0.6, body: 0.68, neck: 1.25, tail: 0.66, lift: 0.12 }; // curled up like a sleeping fox, nose to tail: how far each part bends round
export const WANT = { drop: 0, pitch: 0, roll: 0, sit: 0, lie: 0, neck: 0, headRoll: 0, look: null, reach: null, mouth: 0, lids: 0.75, smile: 0, pupil: 0.55, fins: 0.2, wag: 0.25, wagSpeed: 5, tail: 0.15, breath: 1, curl: 0, snug: 0, grin: 0, arch: 0, kick: 0, wink: 0, flickL: 0, flickR: 0, hold: 0, out: 0, tap: 0, wring: 0, show: 0, whip: 0, paw: null };
const EASE = { drop: 12, pitch: 11, roll: 12, sit: 9, lie: 7, curl: 8, snug: 5, tail: 9, neck: 11, arch: 12, kick: 14, headRoll: 12, fins: 16, pupil: 12, wag: 9, wagSpeed: 9, smile: 14, grin: 14, wink: 18, lids: 18, breath: 8, tap: 12, wring: 16, mouth: 28, show: 6, whip: 24 }; // how briskly each wish is met
const SHOW = { round: [[1.15, 0.8], [1.55, 1.5], [1.6, 2.1], [1.7, 2.5], [1.8, 2.6]], up: [[0.05, -0.5], [0.05, -0.2], [0.15, 0], [0.35, 0.2], [0.75, 0.75]] }; // the tail when it shows its crystal: how far each part swings round to the front, and how far it turns up (as a baby, full grown)
const TROT = [0, 0.5, 0.52, 0.02], GALLOP = [0, 0.14, 0.5, 0.64];

export function createRig({ scene, U }) {
  const group = new THREE.Group(); scene.add(group);
  const bones = BONES.map(() => { const b = new THREE.Bone(); group.add(b); return b; }), I = Object.fromEntries(BONES.map((n, i) => [n, i]));
  const p = BONES.map(() => V()), q = BONES.map(() => new THREE.Quaternion()), rest = BONES.map(() => V());
  const mat = skinMaterial(U), eyeMats = [eyeMaterial(U), eyeMaterial(U)], lidMat = lidMaterial(U, 0x1f7f98), underMat = lidMaterial(U, 0x1f7f98, 0);
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xff6fae, roughness: 0.3, emissive: 0x5a1238 });
  let mesh = null, face = [], A = null, lids = [], eyes = [], tongue = null;
  const want = { ...WANT }, now = { ...WANT }, vel = V(), mouth = V(), grip = V(), head = V(), balls = [];
  const feet = LEGS.map(([n, x, f]) => ({ n, x, f, w: V(), from: V(), t: 1, swing: false, held: 0, heldV: 0, hp: V(), bend: V(0, 0, 1), dir: V(0, -1, 0) })), OFF = [...TROT], speedOf = {}, add = {}, carry = new THREE.Quaternion(), still = new THREE.Quaternion();
  let gripY = 0, gripZ = 0, hy = 0, hp = 0, vy = 0, vp = 0, np = 0, phase = 0, blink = 2, shut = 0, finV = 0, finA = 0, finSway = 0, swayV = 0, tailA = 0, tailV = 0, lastYaw = 0, wagT = 0, bob = 0, moving = 0, turning = 0, leapP = 0, sink = 0, sinkV = 0, crouch = 0, crouchV = 0, surge = 0, pace = 0, bank = 0, dash = 0; const gaze = V(0, 0, 1), dart = V(); let dartT = 0;
  const out = [0, 0], a = V(), b = V(), c = V(), d = V(), e = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), inv = new THREE.Matrix4();
  const rx = (o, t) => o.setFromAxisAngle(X, t), ry = (o, t) => o.setFromAxisAngle(Y, t), rz = (o, t) => o.setFromAxisAngle(Z, t);

  const rn0 = V(), f0 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), o1 = V(), o2 = V(), aimQ = new THREE.Quaternion();
  const axes = (m, dir, n) => { o1.copy(n).addScaledVector(dir, -n.dot(dir)).normalize(); return m.makeBasis(dir, o1, o2.copy(dir).cross(o1)); };
  const aim = (dir0, n0, dir, n) => aimQ.setFromRotationMatrix(axes(m1, dir, n).multiply(axes(m2, dir0, n0).transpose()));

  function wear(an, geo) {
    A = an; if (mesh) { group.remove(mesh); mesh.skeleton.dispose(); for (const o of face) { o.parent.remove(o); o.traverse(m => m.geometry?.dispose()); } } face = [];
    BONES.forEach((n, i) => { rest[i].copy(A.P[n]); bones[i].position.copy(A.P[n]); bones[i].quaternion.identity(); bones[i].scale.setScalar(1); });
    const keep = [group.position.clone(), group.quaternion.clone(), group.scale.clone()]; group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1); group.updateMatrixWorld(true);
    mesh = new THREE.SkinnedMesh(geo, mat); mesh.frustumCulled = false; group.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    group.position.copy(keep[0]); group.quaternion.copy(keep[1]); group.scale.copy(keep[2]);
    lidMat.color.set(0x2297a3).lerp(new THREE.Color(0x1a4d80), A.a); underMat.color.copy(lidMat.color); mat.userData.hide.value = 0.4 + 0.6 * A.a; // a baby's skin is smooth, a beast's is armour
    eyes = []; lids = []; const H = bones[I.head];
    A.eyes.forEach((E, i) => {
      const o = new THREE.Group(); o.position.copy(E.p).sub(rest[I.head]); o.quaternion.setFromUnitVectors(Z, E.dir); H.add(o); face.push(o);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(E.r, 26, 18), eyeMats[i]); o.add(ball); eyes.push({ o, m: eyeMats[i] });
      for (const up of [1, -1]) { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.SphereGeometry(E.r * 1.07, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), up > 0 ? lidMat : underMat); if (up < 0) l.rotation.x = Math.PI; g.add(l); o.add(g); lids.push({ g, up, x: E.x }); }
    });
    tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), tongueMat); tongue.scale.set(A.R * 0.27, A.R * 0.06, A.R * 0.42); tongue.position.set(0, A.lips.mid(0) - A.R * 0.08, A.muz.z - A.R * 0.14).sub(rest[I.jaw]); bones[I.jaw].add(tongue); face.push(tongue);
    balls.length = 0; for (const t of A.touch) balls.push({ zone: t.zone, i: I[t.bone], o: t.c.clone().sub(rest[I[t.bone]]), r0: t.r, p: V(), r: t.r });
    for (const l of LEGS.keys()) feet[l].fresh = true;
  }
  const off = (n, m) => a.copy(rest[I[n]]).sub(rest[I[m]]);
  function joint(n, parent, turn) { const i = I[n], j = I[parent]; p[i].copy(off(n, parent)).applyQuaternion(q[j]).add(p[j]); q[i].copy(turn); }
  // a two-part leg from joint s to a foot at t, its middle pushed toward pole
  function leg(n, t, pole, o, most) {
    const [i, j, k] = [1, 2, 3].map(z => I[n + z]), l1 = a.copy(rest[j]).sub(rest[i]).length(), l2 = b.copy(rest[k]).sub(rest[j]).length(), s = p[i];
    c.copy(t).sub(s); const D = clamp(c.length(), (l1 + l2) * 0.4, (l1 + l2) * 0.998); c.normalize(); if (o.bent && (o.held > 0 || (o.f < 0 && now.sit > 0.02))) { const w = o.dir.angleTo(c); if (w > most) { carry.setFromUnitVectors(o.dir, c).slerp(still, 1 - most / w); c.copy(o.dir).applyQuaternion(carry); } } /* a lifted paw passing close to the hip, or a hip sitting down onto its paw, swings round it, it doesn't snap across */ const h = (l1 * l1 - l2 * l2 + D * D) / (2 * D), r = Math.sqrt(Math.max(0, l1 * l1 - h * h));
    d.copy(pole).addScaledVector(c, -pole.dot(c)).normalize();
    if (o.bent) { e.copy(o.bend).applyQuaternion(carry.setFromUnitVectors(o.dir, c)); e.addScaledVector(c, -e.dot(c)).normalize(); const w = Math.atan2(o1.crossVectors(e, d).dot(c), e.dot(d)); d.copy(e).applyAxisAngle(c, clamp(w, -most, most)); } o.bend.copy(d); o.dir.copy(c); o.bent = true; // a knee swings round with its leg, it never flips over
    p[j].copy(s).addScaledVector(c, h).addScaledVector(d, r); p[k].copy(s).addScaledVector(c, D);
    // turn each half by its direction and the plane the leg bends in: with the direction alone it can spin on the spot when it folds up high
    const n1 = c.cross(d).normalize(); rn0.copy(rest[k]).sub(rest[i]).cross(f0.set(0, 0, o.f > 0 ? -1 : 1)).normalize(); q[i].copy(aim(a.normalize(), rn0, e.copy(p[j]).sub(s).normalize(), n1)); q[j].copy(aim(b.normalize(), rn0, e.copy(p[k]).sub(p[j]).normalize(), n1));
  }

  const swim = createSwim();
  function update(dt, time) {
    if (!A) return; const s = rig.size, ease = (k, r) => { now[k] += (want[k] + (add[k] || 0) - now[k]) * (1 - Math.exp(-dt * r)); };
    const spring = (x, v, to, w) => { const o = x - to, m = (v + w * o) * dt, e = Math.exp(-w * dt); out[0] = to + (o + m) * e; out[1] = (v - w * m) * e; return out; }; // sets off gently, arrives gently, never overshoots
    for (const k in EASE) { spring(now[k], speedOf[k] || 0, want[k] + (add[k] || 0), EASE[k]); now[k] = out[0]; speedOf[k] = out[1]; } ease('hold', 22); ease('out', 22); ease('flickL', 30); ease('flickR', 30);
    spring(crouch, crouchV, rig.press ? 0.17 : 0, 24); [crouch, crouchV] = out; sinkV += (-sink * 230 - sinkV * 17) * dt; sink = clamp(sink + sinkV * dt, -0.2, 0.08);
    group.position.copy(rig.pos); group.quaternion.copy(ry(q1, rig.yaw)); group.scale.setScalar(s); group.updateMatrixWorld(); inv.copy(group.matrixWorld).invert();
    U.uScale.value = s; U.uTime.value = time;
    const turn = THREE.MathUtils.euclideanModulo(rig.yaw - lastYaw + Math.PI, Math.PI * 2) - Math.PI; lastYaw = rig.yaw; const rate = turning += (clamp(turn / Math.max(dt, 1e-3), -6, 6) - turning) * Math.min(1, dt * 12);
    const speed = Math.hypot(vel.x, vel.z) / s, go = speed + Math.abs(rate) * 0.25 + now.tap * 1.6; moving += ((go > 0.12 && !rig.air ? 1 : 0) - moving) * Math.min(1, dt * 8);
    // a short leg can only sweep so far while its paw is down, so the faster it goes the shorter each paw stays on the floor, and in between it flies
    const run = dash += (clamp((speed - 1.6) / 2, 0, 1) - dash) * Math.min(1, dt * 9), stroke = A.P.FL1.y * 0.92, f = clamp(1.3 + go * 0.62, 1.3, 3.8) * (1 + 0.25 * (1 - A.a)) * (s > 1 ? 0.72 : 1), duty = clamp(Math.min(THREE.MathUtils.lerp(0.62, 0.42, run), stroke * f / Math.max(speed, 0.1)), 0.2, 0.62); if (go > 0.12) phase = (phase + dt * f) % 1;
    for (let k = 0; k < 4; k++) { const D = (run > 0.6 ? GALLOP : TROT)[k] - OFF[k]; OFF[k] += (D - Math.round(D)) * Math.min(1, dt * 5); } // from trot to gallop without a hitch
    const wave = Math.sin(phase * Math.PI * 2), wave2 = Math.sin(phase * Math.PI * 4), beat = (phase - 0.05) * Math.PI * 2, idle = (1 - moving) * (1 - now.lie) * (rig.air ? 0 : 1);
    const ahead = (vel.x * Math.sin(rig.yaw) + vel.z * Math.cos(rig.yaw)) / s; surge += (clamp((ahead - pace) / Math.max(dt, 1e-3), -14, 14) - surge) * Math.min(1, dt * 7); pace = ahead; bank += (clamp(-rate * speed * 0.014, -0.24, 0.24) - bank) * Math.min(1, dt * 7);
    swim.update(dt, { on: rig.air && rig.swim, big: s > 0.7, speed, rate, vy: rig.vy / s, clear: rig.clear / s });
    const shift = idle * (Math.sin(time * 0.61) + Math.sin(time * 0.37 + 2) * 0.7) * 0.5, W = (lag) => now.wring * Math.sin(time * 27 - lag); // weight wandering from paw to paw; a shake that runs from the nose to the tail
    // ---- the body
    const br = Math.sin(time * (1.6 + (1 - A.a) * 1.1) * now.breath), low = Math.max(0, A.P.hips.y - 0.3), stand = now.lie * low + now.sit * (A.P.hips.y - 0.34) + now.snug * 0.125;
    bob = moving * (wave2 * 0.018 * (1 - run) - Math.cos(beat * 2) * 0.03 * run); const flex = now.arch + moving * run * Math.sin(beat) * 0.55, lifted = feet.reduce((n, o) => n - o.x * o.held, 0);
    leapP += ((rig.air && !rig.swim ? clamp(-rig.vy * 0.1, -0.5, 0.45) : 0) - leapP) * Math.min(1, dt * 14);
    const pitch = now.pitch - flex * 0.22 - now.sit * 0.62 + moving * run * Math.cos(beat) * 0.13 + leapP + swim.pitch + swim.wave(0) - clamp(surge * 0.012, -0.12, 0.12);
    p[I.hips].copy(rest[I.hips]); p[I.hips].y += bob + sink - crouch - stand - now.drop + now.arch * 0.03; p[I.hips].y = Math.max(0.2 - now.snug * 0.05, p[I.hips].y); p[I.hips].x += moving * wave * 0.012 + shift * 0.028 + lifted * 0.035; p[I.hips].z -= clamp(surge * 0.006, -0.06, 0.06);
    ry(q[I.hips], clamp(rate * -0.05, -0.2, 0.2) + moving * wave * 0.05 - now.curl * 0.5 - now.snug * SNUG.hips + shift * 0.03).multiply(rx(q1, pitch)).multiply(rz(q2, now.roll + moving * wave * 0.03 + bank + swim.roll - shift * 0.05 + W(1.9) * 0.16));
    joint('spine', 'hips', q1.copy(q[I.hips]).multiply(ry(q2, clamp(rate * 0.06, -0.25, 0.25) + now.curl * 0.55 + now.snug * SNUG.body)).multiply(rx(new THREE.Quaternion(), now.sit * 0.12 + flex * 0.2 - swim.wave(-0.8))).multiply(rz(q3, W(1.3) * 0.1)));
    joint('chest', 'spine', q1.copy(q[I.spine]).multiply(ry(q2, clamp(rate * 0.06, -0.25, 0.25) + now.curl * 0.55 + now.snug * SNUG.body)).multiply(rx(new THREE.Quaternion(), now.sit * 0.14 + flex * 0.3 - swim.wave(-1.6))).multiply(rz(q3, shift * 0.05 + W(0.7) * 0.12)));
    // ---- neck and head: where to look, and where the mouth should be
    if (want.look) { a.copy(want.look).applyMatrix4(inv).sub(p[I.head]); const flat = Math.hypot(a.x, a.z); let ty = Math.atan2(a.x, a.z), tp = -Math.atan2(a.y, flat); if (Math.abs(ty) > 2.4) ty = Math.sign(ty) * 1.0; ty = clamp(ty, -1.25, 1.25); tp = clamp(tp, -0.75, 0.95); vy += ((ty - hy) * 70 - vy * 15) * dt; vp += ((tp - hp) * 70 - vp * 15) * dt; } else { vy += (-hy * 40 - vy * 12) * dt; vp += (-hp * 40 - vp * 12) * dt; }
    hy = clamp(hy + vy * dt, -1.35, 1.35); hp = clamp(hp + vp * dt, -0.9, 1.1);
    if (want.reach) { a.copy(want.reach).applyMatrix4(inv); b.copy(mouth).applyMatrix4(inv); np = clamp(np - clamp((a.y - b.y) * 7, -3.2, 3.2) * dt, -0.75, 1.75); rig.short = a.z - b.z; } else { np += (now.neck + now.lie * 0.75 + hp * 0.25 - np) * Math.min(1, dt * 5); rig.short = 0; }
    if (!rig.air) { let low = 1; for (const t of balls) if (t.zone === 'chin' || t.zone === 'nose') low = Math.min(low, (t.p.y - t.r - rig.pos.y) / s); np -= Math.min(5, Math.max(0, 0.06 - low) * 60) * dt; } // however low it bows, its chin stays off the floor
    const nod = moving * wave2 * 0.03 * (1 - run) + br * 0.012, round = now.snug * SNUG.neck, Q = (yaw, pit) => ry(q1, yaw + round).multiply(rx(q2, pit));
    joint('neck1', 'chest', q1.copy(q[I.chest]).slerp(Q(hy * 0.25, np * 0.4 + nod).clone(), 0.75).clone()); joint('neck2', 'neck1', Q(hy * 0.6 + round * 0.35, np + nod).clone());
    joint('head', 'neck2', Q(hy + round * 0.7, hp + np * 0.12).clone().multiply(rz(new THREE.Quaternion(), now.headRoll + W(0) * 0.55)));
    // a ball between the front teeth: its middle sits out past the lower lip. Under the upper lip (over and under: how far the lips are from the hinge), and the jaw opens until the lower one touches it
    const r = now.hold / s, held = Math.min(1, now.hold * 40), over = A.muz.z + A.R * 0.41 - A.lips.hinge, under = A.muz.z + A.R * 0.21 - A.lips.hinge, half = A.lips.gape / 2; gripZ = under + r * now.out;
    const lip = Math.min(gripZ, over); gripY = lip * half - Math.sqrt(Math.max(0, r * r - (gripZ - lip) ** 2)); const bite = half + Math.atan2(Math.sqrt(Math.max(0, r * r - (gripZ - under) ** 2)) - gripY, under);
    const gape = THREE.MathUtils.lerp(Math.min(1, now.mouth + (want.jaw || 0) * 0.55) * 0.62 - 0.05, bite, held) - A.lips.gape; joint('jaw', 'head', q1.copy(q[I.head]).multiply(rx(q2, gape)));
    // the corners of the mouth sit halfway between skull and jaw, and a smile pulls them up and out
    for (const [n, x] of [['lipL', 1], ['lipR', -1]]) { const i = I[n]; q[i].copy(q[I.head]).multiply(rx(q2, gape / 2)); p[i].copy(rest[i]).sub(rest[I.jaw]).applyQuaternion(q[i]).add(p[I.jaw]).add(a.set(x * 0.05, 0.2, -0.08).multiplyScalar(A.R * clamp(Math.max(now.smile, now.grin), -0.6, 1)).applyQuaternion(q[I.head])); }
    // fins: up when happy, down when sad, and they lag behind the head
    finV += ((now.fins - finA) * 90 - finV * 11) * dt; finA += finV * dt; swayV += ((-vy * 0.05 + W(0.9) * 0.45 - finSway) * 80 - swayV * 9) * dt; finSway = clamp(finSway + swayV * dt, -0.5, 0.5);
    for (const [n, x] of [['finL', 1], ['finR', -1]]) joint(n, 'head', q1.copy(q[I.head]).multiply(ry(q2, x * (0.12 - finA * 0.35) + finSway)).multiply(rz(new THREE.Quaternion(), x * (finA * 0.42 - 0.12 + Math.sin(time * 9 + x) * 0.03 * now.smile + (x > 0 ? now.flickL : now.flickR) * 0.5))));
    // tail: a swing that travels down it
    wagT += dt * now.wagSpeed; tailV += ((-rate * 0.12 - tailA) * 40 - tailV * 6) * dt; tailA += tailV * dt; let prev = 'hips';
    for (let i = 1; i <= 5; i++) { const n = `tail${i}`, w = Math.sin(wagT - i * 0.65) * now.wag * (0.16 + i * 0.05) + tailA * 0.3 + now.curl * 0.55 - now.snug * SNUG.tail + W(2 + i * 0.5) * 0.14 + swim.tail(i); joint(n, prev, q1.copy(q[I[prev]]).multiply(ry(q2, w)).multiply(rx(new THREE.Quaternion(), (i === 1 ? now.sit * 0.75 + now.tail * 0.3 - now.pitch * 0.4 - now.lie * 0.1 : now.tail * 0.32 * (i > 2 ? 1 : 0.4) - now.lie * 0.16 + now.snug * SNUG.lift + sink * 1.6) + Math.sin(time * 1.3 - i) * 0.02))); prev = n;
      if (now.show > 0.001) q[I[n]].slerp(ry(q1, -THREE.MathUtils.lerp(...SHOW.round[i - 1], A.a) - Math.sin(time * 1.7 - i * 0.5) * 0.05).multiply(rx(q2, THREE.MathUtils.lerp(...SHOW.up[i - 1], A.a) + now.whip * i * 0.12)), Math.min(1, now.show)); } // held round to the front beside it, whatever the rest of it does
    // ---- legs. Each foot stays where it was put down until it's its turn to step
    let busy = feet.filter(o => o.swing && go <= 0.12).length;
    feet.forEach((o, k) => {
      const base = o.f > 0 ? 'chest' : 'hips', i1 = I[o.n + 1], i3 = I[o.n + 3]; joint(o.n + '1', base, q[I[base]]);
      const home = a.copy(rest[i3]); home.x += o.x * (now.lie * 0.07 + now.sit * (o.f < 0 ? 0.07 : 0)); home.z += o.f > 0 ? now.lie * 0.2 - now.sit * 0.14 + Math.max(0, now.pitch) * 0.25 : now.lie * 0.16 + now.sit * 0.2; home.x += Math.sin(-now.curl * 0.5) * 0 ; if (now.snug > 0.001) { const y = home.y; home.x += now.snug * (o.x < 0 ? 0.22 : 0.04); home.z -= now.snug * (o.f > 0 ? 0.16 : 0); home.sub(rest[I[base]]).applyQuaternion(q[I[base]]).add(p[I[base]]).setY(y); } // curled up, its paws stay under the bend
      if (rig.swim) swim.paw(o, home, p[i1], q[I[base]], c.copy(rest[i3]).sub(rest[i1])); else if (rig.air) { home.y += 0.14 + (o.f > 0 ? 0.1 : 0.02) * (rig.vy > 0 ? 1.6 : 0.3); home.z += o.f * (rig.vy > 0 ? 0.14 : 0.05); }
      const hw = b.copy(home).applyMatrix4(group.matrixWorld);
      if (o.fresh || rig.air) { if (o.fresh) o.w.copy(hw); else { if (!o.air) o.tuck = o.w.clone().applyMatrix4(inv); o.w.copy(o.tuck.lerp(home, Math.min(1, dt * 14))).applyMatrix4(group.matrixWorld); } o.reset ||= o.fresh; if (o.fresh) o.bent = false; o.fresh = false; o.swing = false; o.lift = 0; o.air = rig.air; }
      else {
        if (o.air) { o.air = false; o.w.y = hw.y; }
        const ph = THREE.MathUtils.euclideanModulo(phase + OFF[k], 1), u = (ph - duty) / (1 - duty), inSwing = go > 0.12 ? ph > duty : o.swing;
        if (!o.swing) { const far = c.copy(hw).sub(o.w).setY(0).length() / s; if ((go > 0.12 && inSwing && u < 0.6) || (go <= 0.12 && far > 0.07 && !busy) || far > 0.75) { o.swing = true; o.t = 0; o.u0 = go > 0.12 && inSwing ? Math.min(u, 0.6) : 0; o.from.copy(o.w); busy++; } }
        if (o.swing) {
          o.t = go > 0.12 && inSwing ? Math.max(o.t, (u - o.u0) / (1 - o.u0)) : o.t + dt * 4.5; const t = Math.min(1, o.t), lead = duty / f * 0.5, sm = t * t * (3 - 2 * t);
          d.copy(hw); d.x += (vel.x + rate * (hw.z - rig.pos.z)) * lead; d.z += (vel.z - rate * (hw.x - rig.pos.x)) * lead; o.w.lerpVectors(o.from, d, sm); o.lift = Math.sin(t ** 0.85 * Math.PI) ** 1.4 * (0.07 + 0.09 * run); o.w.y = THREE.MathUtils.lerp(o.from.y, hw.y, sm) + o.lift * s;
          if (o.t >= 1 || (go > 0.12 && !inSwing)) { o.swing = false; o.lift = 0; o.w.y = hw.y; rig.onStep?.(k, speed); }
        } else o.w.y += (hw.y - o.w.y) * Math.min(1, dt * 20);
      }
      const t = e.copy(o.w).applyMatrix4(inv).clone(); if (o.f < 0 && now.kick * o.x > 0.05 && go < 0.12) { const n = Math.abs(now.kick); t.y += n * (0.13 + 0.06 * Math.sin(time * 34)); t.z += n * 0.12; t.x += n * o.x * 0.03; } // a hind leg thumping along
      { const P = want.paw?.n === o.n && !rig.air && go < 0.12 ? want.paw : null; if (P) { o.hp.copy(P.p); o.he = P.e; } spring(o.held, o.heldV, P ? 1 : 0, 13); [o.held, o.heldV] = out; if (!P && o.held < 0.002) o.held = o.heldV = 0; if (o.held > 0.002) t.lerp(o.hp, o.held).y += Math.sin(o.held * Math.PI) * 0.03; } // a paw lent to something else
      { if (!o.show || o.reset) o.show = t.clone(); o.reset = false; const gap = c.copy(t).sub(o.show), most = (3.6 + speed * 1.3) * dt; if (gap.length() > most) gap.setLength(most); t.copy(o.show.add(gap)); } // paws are quick, but never teleport
      const pole = o.f > 0 ? V(o.x * (0.25 + now.lie * 0.6), 0, -1) : V(o.x * (0.35 + now.lie * 0.5 + now.sit * 0.4), 0.15 + now.sit * 0.5, 1); if (now.snug > 0.001) pole.applyQuaternion(q[I[base]]); if (o.held > 0) pole.lerp(o.f > 0 ? (o.he ? c.copy(o.he) : c.set(o.x * 0.35, -1, -0.25)) : c.set(o.x * 0.8, 0.6, 0.6), o.held); leg(o.n, t, swim.knee(o, pole, q[I[base]]), o, dt * 12);
      ry(q[i3], 0).slerp(q[I[o.n + 2]], clamp((o.lift || 0) * 5 + o.held, 0, 0.9)).multiply(rx(q1, (o.lift || 0) * 2.6 + (o.limp = (o.limp || 0) + ((rig.air ? 0.6 : 0) - (o.limp || 0)) * Math.min(1, dt * 14)))); // flat on the floor, loose from the wrist in the air
    });
    // ---- to the skeleton
    BONES.forEach((n, i) => { bones[i].position.copy(p[i]); bones[i].quaternion.copy(q[i]); }); const puff = 1 + br * 0.018 * now.breath + now.lie * 0.0; bones[I.chest].scale.set(puff, puff, 1); bones[I.spine].scale.set(puff * 1.005, puff, 1);
    group.updateMatrixWorld(true);
    // ---- the face
    blink -= dt; if (Math.abs(vy) > 5 && blink > 0.4 && blink < 3) blink = 0; if (blink < 0) { blink = 1.6 + Math.random() * 3.6; shut = 1; } shut = Math.max(0, shut - dt * 6.5); const sh = Math.sin(Math.min(1, shut) * Math.PI);
    const open = clamp(now.lids * (1 - sh), 0, 1.2), lo = clamp(now.lids * (1 - sh * 0.7), 0, 1), sm = clamp(now.smile, 0, 1); for (const l of lids) { const w = clamp(now.wink * l.x, 0, 1), m = Math.max(sm, w); l.g.rotation.x = l.up > 0 ? THREE.MathUtils.lerp(-open * 0.86, -0.3, m) : THREE.MathUtils.lerp(lo * 0.9, -0.3, m); } // smiling pushes the lower lids up, so the eyes curve like ^ ^
    dartT -= dt; if (dartT < 0) { dartT = 0.6 + Math.random() * 2; dart.set((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.07, 0); }
    for (const E of eyes) { if (want.look) a.copy(want.look); else a.copy(head).addScaledVector(b.set(0, 0, 1).applyQuaternion(q[I.head]).applyQuaternion(group.quaternion), 3); E.o.worldToLocal(a).normalize(); a.add(dart); if (a.z < 0.8) { a.z = 0; a.normalize().multiplyScalar(0.6); a.z = 0.8; } E.m.uniforms.uLook.value.lerp(a, Math.min(1, dt * 22)).normalize(); E.m.uniforms.uPupil.value = now.pupil; }
    grip.set(0, A.lips.mid(0) + gripY, A.lips.hinge + gripZ).sub(rest[I.head]).applyMatrix4(bones[I.head].matrixWorld);
    mouth.copy(A.mouth).sub(rest[I.head]).applyMatrix4(bones[I.head].matrixWorld); head.copy(A.H).sub(rest[I.head]).applyMatrix4(bones[I.head].matrixWorld);
    for (const t of balls) { t.p.copy(t.o).applyMatrix4(bones[t.i].matrixWorld); t.r = t.r0 * s; }
  }
  const lids0 = new THREE.Color();
  const rig = { group, tintLids(c) { lids0.set(0x2297a3).lerp(new THREE.Color(0x1a4d80), A.a); lidMat.color.copy(c || lids0); underMat.color.copy(lidMat.color); }, pos: V(), yaw: 0, size: 0.3, vel, vy: 0, air: false, swim: false, clear: 0, want, now, mouth, grip, head, balls, bones, I, wear, update, onStep: null, short: 0, get anatomy() { return A; }, get headBone() { return bones[I.head]; }, get skin() { return mesh; }, get tongue() { return tongue; },
    pose(o) { Object.assign(want, { ...WANT, look: want.look, reach: null }, o); }, snap() { for (const f of feet) { f.fresh = true; f.held = f.heldV = 0; } lastYaw = rig.yaw; Object.assign(now, want); for (const k in speedOf) speedOf[k] = 0; sink = sinkV = crouch = crouchV = surge = pace = bank = 0; },
    add, press: false, bump(v) { sinkV += v; }, place(n, x, y, z, o) { return o.set(x, y, z).applyQuaternion(q[I[n]]).add(p[I[n]]); } };
  return rig;
}
