// Xeno: the creature's body in motion. Nothing here decides anything (mind.js does); it turns wishes into movement:
// feet that plant and step, a neck that reaches, eyes that follow, fins and a tail that show its mood.
//   const rig = createRig({ scene, U })
//   rig.wear(anatomy, geometry)   put on a body (again each time it grows)
//   rig.pos  rig.yaw  rig.size    where it stands (feet), which way it faces, metres per body unit
//   rig.vel                       world velocity, set by mind.js; rig.air = true while jumping
//   rig.want                      the pose to ease into (see WANT)
//   rig.update(dt, time)
//   rig.mouth  rig.head           world positions; rig.balls: round places a hand can touch, in the world
//   rig.onStep = (paw, speed) => {}
import * as THREE from 'three';
import { BONES } from './anatomy.js';
import { eyeMaterial, lidMaterial, skinMaterial } from './skin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['HL', 1, -1], ['HR', -1, -1]];
export const WANT = { drop: 0, pitch: 0, roll: 0, sit: 0, lie: 0, neck: 0, headRoll: 0, look: null, reach: null, mouth: 0, lids: 0.75, smile: 0, pupil: 0.55, fins: 0.2, wag: 0.25, wagSpeed: 5, tail: 0.15, breath: 1, curl: 0 };

export function createRig({ scene, U }) {
  const group = new THREE.Group(); scene.add(group);
  const bones = BONES.map(() => { const b = new THREE.Bone(); group.add(b); return b; }), I = Object.fromEntries(BONES.map((n, i) => [n, i]));
  const p = BONES.map(() => V()), q = BONES.map(() => new THREE.Quaternion()), rest = BONES.map(() => V());
  const mat = skinMaterial(U), eyeMats = [eyeMaterial(U), eyeMaterial(U)], lidMat = lidMaterial(U, 0x1f7f98);
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xff6fae, roughness: 0.3, emissive: 0x5a1238 });
  let mesh = null, face = [], A = null, lids = [], eyes = [], tongue = null;
  const want = { ...WANT }, now = { ...WANT }, vel = V(), mouth = V(), head = V(), balls = [];
  const feet = LEGS.map(([n, x, f]) => ({ n, x, f, w: V(), from: V(), t: 1, swing: false }));
  let hy = 0, hp = 0, vy = 0, vp = 0, np = 0, phase = 0, blink = 2, shut = 0, finV = 0, finA = 0, finSway = 0, swayV = 0, tailA = 0, tailV = 0, lastYaw = 0, wagT = 0, bob = 0, moving = 0; const gaze = V(0, 0, 1), dart = V(); let dartT = 0;
  const a = V(), b = V(), c = V(), d = V(), e = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), inv = new THREE.Matrix4();
  const rx = (o, t) => o.setFromAxisAngle(X, t), ry = (o, t) => o.setFromAxisAngle(Y, t), rz = (o, t) => o.setFromAxisAngle(Z, t);

  function wear(an, geo) {
    A = an; if (mesh) { group.remove(mesh); mesh.skeleton.dispose(); for (const o of face) { o.parent.remove(o); o.traverse(m => m.geometry?.dispose()); } } face = [];
    BONES.forEach((n, i) => { rest[i].copy(A.P[n]); bones[i].position.copy(A.P[n]); bones[i].quaternion.identity(); bones[i].scale.setScalar(1); });
    const keep = [group.position.clone(), group.quaternion.clone(), group.scale.clone()]; group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1); group.updateMatrixWorld(true);
    mesh = new THREE.SkinnedMesh(geo, mat); mesh.frustumCulled = false; group.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    group.position.copy(keep[0]); group.quaternion.copy(keep[1]); group.scale.copy(keep[2]);
    lidMat.color.set(0x1b8f9e).lerp(new THREE.Color(0x173c70), A.a);
    eyes = []; lids = []; const H = bones[I.head];
    A.eyes.forEach((E, i) => {
      const o = new THREE.Group(); o.position.copy(E.p).sub(rest[I.head]); o.quaternion.setFromUnitVectors(Z, E.dir); H.add(o); face.push(o);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(E.r, 26, 18), eyeMats[i]); o.add(ball); eyes.push({ o, m: eyeMats[i] });
      for (const up of [1, -1]) { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.SphereGeometry(E.r * 1.07, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), lidMat); if (up < 0) l.rotation.x = Math.PI; g.add(l); o.add(g); lids.push({ g, up }); }
    });
    tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), tongueMat); tongue.scale.set(A.R * 0.23, A.R * 0.07, A.R * 0.5); tongue.position.copy(A.jt).sub(rest[I.jaw]).add(V(0, A.R * 0.2, -A.R * 0.12)); bones[I.jaw].add(tongue); face.push(tongue);
    balls.length = 0; for (const t of A.touch) balls.push({ zone: t.zone, i: I[t.bone], o: t.c.clone().sub(rest[I[t.bone]]), r0: t.r, p: V(), r: t.r });
    for (const l of LEGS.keys()) feet[l].fresh = true;
  }
  const off = (n, m) => a.copy(rest[I[n]]).sub(rest[I[m]]);
  function joint(n, parent, turn) { const i = I[n], j = I[parent]; p[i].copy(off(n, parent)).applyQuaternion(q[j]).add(p[j]); q[i].copy(turn); }
  // a two-part leg from joint s to a foot at t, its middle pushed toward pole
  function leg(n, t, pole) {
    const [i, j, k] = [1, 2, 3].map(z => I[n + z]), l1 = a.copy(rest[j]).sub(rest[i]).length(), l2 = b.copy(rest[k]).sub(rest[j]).length(), s = p[i];
    c.copy(t).sub(s); const D = clamp(c.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998); c.normalize(); const h = (l1 * l1 - l2 * l2 + D * D) / (2 * D), r = Math.sqrt(Math.max(0, l1 * l1 - h * h));
    d.copy(pole).addScaledVector(c, -pole.dot(c)).normalize(); p[j].copy(s).addScaledVector(c, h).addScaledVector(d, r); p[k].copy(s).addScaledVector(c, D);
    q[i].setFromUnitVectors(a.normalize(), e.copy(p[j]).sub(s).normalize()); q[j].setFromUnitVectors(b.normalize(), e.copy(p[k]).sub(p[j]).normalize());
  }

  function update(dt, time) {
    if (!A) return; const s = rig.size, ease = (k, r) => { now[k] += (want[k] - now[k]) * (1 - Math.exp(-dt * r)); };
    for (const k of ['drop', 'pitch', 'roll', 'sit', 'lie', 'curl', 'tail', 'neck']) ease(k, 6); for (const k of ['headRoll', 'fins', 'pupil', 'wag', 'wagSpeed', 'smile', 'lids', 'breath']) ease(k, 8); ease('mouth', 16);
    group.position.copy(rig.pos); group.quaternion.copy(ry(q1, rig.yaw)); group.scale.setScalar(s); group.updateMatrixWorld(); inv.copy(group.matrixWorld).invert();
    U.uScale.value = s; U.uTime.value = time;
    const turn = THREE.MathUtils.euclideanModulo(rig.yaw - lastYaw + Math.PI, Math.PI * 2) - Math.PI; lastYaw = rig.yaw; const rate = clamp(turn / Math.max(dt, 1e-3), -6, 6);
    const speed = Math.hypot(vel.x, vel.z) / s, go = speed + Math.abs(rate) * 0.25; moving += ((go > 0.12 ? 1 : 0) - moving) * Math.min(1, dt * 8);
    const run = clamp((speed - 1.6) / 2, 0, 1), f = clamp(1.3 + go * 0.62, 1.3, 3.4) * (1 + 0.25 * (1 - A.a)) * (s > 1 ? 0.72 : 1); if (go > 0.12) phase = (phase + dt * f) % 1;
    const wave = Math.sin(phase * Math.PI * 2), wave2 = Math.sin(phase * Math.PI * 4);
    // ---- the body
    const br = Math.sin(time * (1.6 + (1 - A.a) * 1.1) * now.breath), low = Math.max(0, A.P.hips.y - 0.3), stand = now.lie * low + now.sit * (A.P.hips.y - 0.34);
    bob = moving * (wave2 * 0.018 * (1 - run) + wave * 0.05 * run);
    const pitch = now.pitch - now.sit * 0.62 + moving * run * Math.cos(phase * Math.PI * 2) * 0.1 + (rig.air ? clamp(-rig.vy * 0.1, -0.5, 0.45) : 0);
    p[I.hips].copy(rest[I.hips]); p[I.hips].y += bob - stand - now.drop; p[I.hips].y = Math.max(0.2, p[I.hips].y); p[I.hips].x += moving * wave * 0.012;
    ry(q[I.hips], clamp(rate * -0.05, -0.2, 0.2) + moving * wave * 0.05 - now.curl * 0.5).multiply(rx(q1, pitch)).multiply(rz(q2, now.roll + moving * wave * 0.03));
    joint('spine', 'hips', q1.copy(q[I.hips]).multiply(ry(q2, clamp(rate * 0.06, -0.25, 0.25) + now.curl * 0.55)).multiply(rx(new THREE.Quaternion(), now.sit * 0.12 - moving * run * wave * 0.08)));
    joint('chest', 'spine', q1.copy(q[I.spine]).multiply(ry(q2, clamp(rate * 0.06, -0.25, 0.25) + now.curl * 0.55)).multiply(rx(new THREE.Quaternion(), now.sit * 0.14)));
    // ---- neck and head: where to look, and where the mouth should be
    if (want.look) { a.copy(want.look).applyMatrix4(inv).sub(p[I.head]); const flat = Math.hypot(a.x, a.z); let ty = Math.atan2(a.x, a.z), tp = -Math.atan2(a.y, flat); if (Math.abs(ty) > 2.4) ty = Math.sign(ty) * 1.0; ty = clamp(ty, -1.25, 1.25); tp = clamp(tp, -0.75, 0.95); vy += ((ty - hy) * 70 - vy * 15) * dt; vp += ((tp - hp) * 70 - vp * 15) * dt; } else { vy += (-hy * 40 - vy * 12) * dt; vp += (-hp * 40 - vp * 12) * dt; }
    hy = clamp(hy + vy * dt, -1.35, 1.35); hp = clamp(hp + vp * dt, -0.9, 1.1);
    if (want.reach) { a.copy(want.reach).applyMatrix4(inv); b.copy(mouth).applyMatrix4(inv); np = clamp(np - clamp((a.y - b.y) * 7, -3.2, 3.2) * dt, -0.75, 1.75); rig.short = a.z - b.z; } else { np += (now.neck + now.lie * 0.75 + hp * 0.25 - np) * Math.min(1, dt * 5); rig.short = 0; }
    const nod = moving * wave2 * 0.03 * (1 - run) + br * 0.012, Q = (yaw, pit) => ry(q1, yaw).multiply(rx(q2, pit));
    joint('neck1', 'chest', q1.copy(q[I.chest]).slerp(Q(hy * 0.25, np * 0.4 + nod).clone(), 0.75).clone()); joint('neck2', 'neck1', Q(hy * 0.6, np + nod).clone());
    joint('head', 'neck2', Q(hy, hp + np * 0.12).clone().multiply(rz(new THREE.Quaternion(), now.headRoll)));
    joint('jaw', 'head', q1.copy(q[I.head]).multiply(rx(q2, Math.min(1, now.mouth + (want.jaw || 0) * 0.55) * 0.62 - 0.07)));
    // fins: up when happy, down when sad, and they lag behind the head
    finV += ((now.fins - finA) * 90 - finV * 11) * dt; finA += finV * dt; swayV += ((-vy * 0.05 - finSway) * 80 - swayV * 9) * dt; finSway = clamp(finSway + swayV * dt, -0.5, 0.5);
    for (const [n, x] of [['finL', 1], ['finR', -1]]) joint(n, 'head', q1.copy(q[I.head]).multiply(ry(q2, x * (0.12 - finA * 0.35) + finSway)).multiply(rz(new THREE.Quaternion(), x * (finA * 0.42 - 0.12 + Math.sin(time * 9 + x) * 0.03 * now.smile))));
    // tail: a swing that travels down it
    wagT += dt * now.wagSpeed; tailV += ((-rate * 0.12 - tailA) * 40 - tailV * 6) * dt; tailA += tailV * dt; let prev = 'hips';
    for (let i = 1; i <= 5; i++) { const n = `tail${i}`, w = Math.sin(wagT - i * 0.65) * now.wag * (0.16 + i * 0.05) + tailA * 0.3 + now.curl * 0.55; joint(n, prev, q1.copy(q[I[prev]]).multiply(ry(q2, w)).multiply(rx(new THREE.Quaternion(), (i === 1 ? now.sit * 0.75 + now.tail * 0.3 - now.pitch * 0.4 - now.lie * 0.1 : now.tail * 0.32 * (i > 2 ? 1 : 0.4) - now.lie * 0.16) + Math.sin(time * 1.3 - i) * 0.02))); prev = n; }
    // ---- legs. Each foot stays where it was put down until it's its turn to step
    const gallop = run > 0.6, OFF = gallop ? [0, 0.14, 0.5, 0.64] : [0, 0.5, 0.52, 0.02], duty = THREE.MathUtils.lerp(0.62, 0.42, run); let busy = feet.filter(o => o.swing && go <= 0.12).length;
    feet.forEach((o, k) => {
      const base = o.f > 0 ? 'chest' : 'hips', i1 = I[o.n + 1], i3 = I[o.n + 3]; joint(o.n + '1', base, q[I[base]]);
      const home = a.copy(rest[i3]); home.x += o.x * (now.lie * 0.07 + now.sit * (o.f < 0 ? 0.07 : 0)); home.z += o.f > 0 ? now.lie * 0.2 - now.sit * 0.14 + Math.max(0, now.pitch) * 0.25 : now.lie * 0.16 + now.sit * 0.2; home.x += Math.sin(-now.curl * 0.5) * 0 ;
      if (rig.air) { home.y += 0.14 + (o.f > 0 ? 0.1 : 0.02) * (rig.vy > 0 ? 1.6 : 0.3); home.z += o.f * (rig.vy > 0 ? 0.14 : 0.05); }
      const hw = b.copy(home).applyMatrix4(group.matrixWorld);
      if (o.fresh || rig.air) { o.fresh ? o.w.copy(hw) : o.w.lerp(hw, Math.min(1, dt * 18)); o.fresh = false; o.swing = false; o.lift = 0; o.air = rig.air; }
      else {
        if (o.air) { o.air = false; o.w.y = hw.y; }
        const ph = (phase + OFF[k]) % 1, inSwing = go > 0.12 ? ph > duty : o.swing;
        if (!o.swing) { const far = c.copy(hw).sub(o.w).setY(0).length() / s; if ((go > 0.12 && inSwing) || (go <= 0.12 && far > 0.07 && !busy) || far > 0.75) { o.swing = true; o.t = 0; o.from.copy(o.w); busy++; } }
        if (o.swing) {
          o.t = go > 0.12 && inSwing ? Math.max(o.t, (ph - duty) / (1 - duty)) : o.t + dt * 4.5; const t = Math.min(1, o.t), lead = duty / f * 0.5, sm = t * t * (3 - 2 * t);
          d.copy(hw); d.x += vel.x * lead; d.z += vel.z * lead; o.w.lerpVectors(o.from, d, sm); o.lift = Math.sin(t * Math.PI) * (0.07 + 0.1 * run); o.w.y = THREE.MathUtils.lerp(o.from.y, hw.y, sm) + o.lift * s;
          if (o.t >= 1 || (go > 0.12 && !inSwing)) { o.swing = false; o.lift = 0; o.w.y = hw.y; rig.onStep?.(k, speed); }
        } else o.w.y += (hw.y - o.w.y) * Math.min(1, dt * 20);
      }
      const t = e.copy(o.w).applyMatrix4(inv).clone(), pole = o.f > 0 ? V(o.x * (0.25 + now.lie * 0.6), 0, -1) : V(o.x * (0.35 + now.lie * 0.5 + now.sit * 0.4), 0.15 + now.sit * 0.5, 1); leg(o.n, t, pole);
      ry(q[i3], 0).multiply(rx(q1, (o.lift || 0) * 4 + (rig.air ? 0.6 : 0)));
    });
    // ---- to the skeleton
    BONES.forEach((n, i) => { bones[i].position.copy(p[i]); bones[i].quaternion.copy(q[i]); }); const puff = 1 + br * 0.018 * now.breath + now.lie * 0.0; bones[I.chest].scale.set(puff, puff, 1); bones[I.spine].scale.set(puff * 1.005, puff, 1);
    group.updateMatrixWorld(true);
    // ---- the face
    blink -= dt; if (blink < 0) { blink = 1.6 + Math.random() * 3.6; shut = 1; } shut = Math.max(0, shut - dt * 6.5); const sh = Math.sin(Math.min(1, shut) * Math.PI);
    const open = clamp(now.lids * (1 - sh), 0, 1.2), lo = clamp(now.lids * (1 - sh * 0.7), 0, 1), sm = clamp(now.smile, 0, 1); for (const l of lids) l.g.rotation.x = l.up > 0 ? THREE.MathUtils.lerp(-open * 0.86, -0.3, sm) : THREE.MathUtils.lerp(lo * 0.9, -0.3, sm); // smiling pushes the lower lids up, so the eyes curve like ^ ^
    dartT -= dt; if (dartT < 0) { dartT = 0.6 + Math.random() * 2; dart.set((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.07, 0); }
    for (const E of eyes) { if (want.look) a.copy(want.look); else a.copy(head).addScaledVector(b.set(0, 0, 1).applyQuaternion(q[I.head]).applyQuaternion(group.quaternion), 3); E.o.worldToLocal(a).normalize(); a.add(dart); if (a.z < 0.8) { a.z = 0; a.normalize().multiplyScalar(0.6); a.z = 0.8; } E.m.uniforms.uLook.value.lerp(a, Math.min(1, dt * 22)).normalize(); E.m.uniforms.uPupil.value = now.pupil; }
    mouth.copy(A.mouth).sub(rest[I.head]).applyMatrix4(bones[I.head].matrixWorld); head.copy(A.H).sub(rest[I.head]).applyMatrix4(bones[I.head].matrixWorld);
    for (const t of balls) { t.p.copy(t.o).applyMatrix4(bones[t.i].matrixWorld); t.r = t.r0 * s; }
  }
  const rig = { group, pos: V(), yaw: 0, size: 0.3, vel, vy: 0, air: false, want, now, mouth, head, balls, bones, I, wear, update, onStep: null, short: 0, get anatomy() { return A; }, get headBone() { return bones[I.head]; },
    pose(o) { Object.assign(want, { ...WANT, look: want.look, reach: null }, o); }, snap() { for (const f of feet) f.fresh = true; lastYaw = rig.yaw; Object.assign(now, want); } };
  return rig;
}
