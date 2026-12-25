// Xeno: a meal, from the first sniff to the last shiver. It smells the fruit, bites it with a crunch that spills drops of light, licks its
// lips, and then he can follow the light: down the throat, into a pool in the belly, and out to the fins and the tip of the tail.
// The first fruit of a visit gets the whole show; the ones after that go twice as fast (and so does the first, once he reaches for something else).
//   const meal = createMeal({ rig, things, motes, snd, U, data, player, buzz })
//   meal.visit()            a new visit: the next fruit is the first
//   meal.offer(dt, o, d, reach)  a fruit is held up, d metres from its mouth: sets the pose, returns true once it wants to bite
//   meal.begin(o)           it has it between its teeth
//   meal.run(dt)            sets the pose; true when the light is all through its body
//   meal.carry(dt)          after rig.update: the fruit in its jaws, the drops on its lips, the tongue
//   meal.on  meal.food      busy eating, and what;  meal.full 0..1 how far the light has spread;  meal.turn how far it turns its side to him
//   meal.stop()             forget it
import * as THREE from 'three';

const PHASES = ['teeth', 'crunch', 'chew', 'lick', 'slide', 'pool', 'spread', 'shiver'];
const FIRST = [0.3, 0.34, 0.85, 0.9, 1.0, 0.85, 1.15, 0.85], LATER = [0.16, 0.16, 0.42, 0.4, 0.5, 0.2, 0.65, 0.36]; // seconds each part takes
const SNIFF = [1.1, 0.3], PUSHED = 0.45; // seconds it smells the first fruit and the later ones; the most it waits when he holds it right at its mouth
const HURRY = 1.9, WHITE = new THREE.Color(1, 1, 1);

export function createMeal({ rig, things, motes, snd, U, data, player, buzz }) {
  const V = () => new THREE.Vector3(), a = V(), b = V(), from = V(), nose = V(), belly = V(), q = new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, want = rig.want, ease = (k) => k * k * (3 - 2 * k), color = new THREE.Color();
  let first = true, o = null, food = null, hand = null, tint = 0, part = -1, t = 0, bites = 0, full = 0, sniffT = 0, sniffs = 0, hop = 0, puffT = 0, said = false, path = null, tongue = null, tongueAt = V(), tongueSize = V(), body = null;
  const G = U.uGulp.value, S = U.uSpread.value, collar = () => things.items.some(x => x.slot === 'neck' && x.state === 'worn');

  // ---- three drops of light on the lower lip, each on its own spot of skin. Drawn only while there are any
  const DROPS = [[-0.3, 1.1], [0.1, 0.85], [0.36, 0.95]], mat = new THREE.MeshStandardMaterial({ roughness: 0.12 }), beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, DROPS.length), D = DROPS.map(([x, size]) => ({ x, size, p: V(), k: 0, goal: 0, age: 0 })), m4 = new THREE.Matrix4(); beads.count = 0; beads.frustumCulled = false; beads.castShadow = false;
  function measure() { // once for every body it grows into
    const A = body = rig.anatomy, P = A.P, R = A.R, jaw = rig.bones[rig.I.jaw], pos = rig.skin.geometry.attributes.position, nor = rig.skin.geometry.attributes.normal; jaw.add(beads);
    D.forEach((d) => { const x = d.x * R, y = A.lips.mid(x) - R * 0.14, z = A.muz.z + R * 0.34; let best = 9, n = 0; for (let i = 0; i < pos.count; i++) { const e = Math.abs(pos.getX(i) - x) + Math.abs(pos.getY(i) - y) + Math.max(0, z - pos.getZ(i)) * 0.6; if (e < best && nor.getZ(i) > 0.3) { best = e; n = i; } } d.p.fromBufferAttribute(pos, n).addScaledVector(a.fromBufferAttribute(nor, n), R * 0.012).sub(P.jaw); });
    tongue = rig.tongue; tongueAt.copy(tongue.position); tongueSize.copy(tongue.scale);
    const side = P.neck2.clone().sub(P.neck1).normalize(), out = new THREE.Vector3(0, -side.z, side.y); belly.copy(P.spine).lerp(P.chest, 0.3).add(a.set(0, -0.07, 0)); // just under the skin of the throat, then in to the belly
    path = new THREE.CatmullRomCurve3([A.muz.clone().add(a.set(0, -R * 0.25, -R * 0.3)), P.neck2.clone().addScaledVector(out, 0.1), P.neck1.clone().addScaledVector(out, 0.13), P.chest.clone().add(a.set(0, -0.06, 0.12)), belly.clone()]);
  }
  const drops = (n, power) => { motes.puff(b.copy(rig.grip), { n, color: tint, speed: 0.75 * power, size: 0.024, spread: 0.02, up: -2.6, life: 0.75, solid: 0.35 }); motes.puff(b, { n: n >> 1, color: 0xffffff, speed: 0.5 * power, size: 0.011, spread: 0.015, up: -2.2, life: 0.5 }); };
  const wipe = (d) => { d.goal = 0; motes.puff(beads.localToWorld(b.copy(d.p)), { n: 3, color: tint, speed: 0.12, size: 0.012, life: 0.5, spread: 0.005 }); };

  const enter = {
    crunch() { bites = 1; o.scale = 0.74; snd.play('crunch', { at: rig.mouth }); drops(first ? 34 : 20, 1); if (hand) buzz(hand, 0.9, 90); for (const d of D) { d.goal = first || d.x > 0 ? 1 : 0; d.age = 0; } },
    chew() { finish(); snd.play('crunch', { at: rig.mouth, power: 0.6 }); snd.play('munch', { at: rig.mouth, power: 0.6 }); drops(first ? 14 : 8, 0.7); },
    lick() { snd.play('lick', { at: rig.mouth }); },
    slide() { for (const d of D) if (d.goal) wipe(d); snd.play('gulp', { at: rig.mouth }); },
    pool() { snd.play('glow', { at: rig.pos }); },
    spread() { snd.say('yum'); },
    shiver() { const s = rig.size; for (const n of ['finL', 'finR', 'tail5']) motes.puff(rig.bones[rig.I[n]].getWorldPosition(b), { n: first ? 12 : 6, color: tint, speed: 0.35, size: 0.02, spread: 0.12 * s, up: 0.3 }); if (first) { snd.play('shake', { at: rig.head, vol: 0.5 }); snd.say(data.stage < 3 ? 'happy' : 'love'); } },
  };
  function finish() { if (o?.state === 'send') things.eat(o); o = null; } // the fruit is gone: another one grows on the stem
  function rest() { G.w = 0; U.uGulpSize.value.set(0.2, 0); S.set(0, 0, 0, 1); full = 0; }
  const times = () => (first ? FIRST : LATER);

  const api = {
    get on() { return part >= 0; }, get food() { return food; }, get full() { return full; }, get first() { return first; },
    get turn() { return part < 3 ? 0 : data.stage < 3 ? 0.75 : 0.45; }, // side on, so he can see where the light goes
    visit() { first = true; },
    offer(dt, f, d, reach) {
      const s = rig.size, near = !f.tug && d < 0.27 + s * 0.24, stage = data.stage, need = SNIFF[first ? 0 : 1]; tint = f.color;
      if (!near) { // look, there it is!
        sniffT = Math.max(0, sniffT - dt); want.lids = 1; want.pupil = 0.45; want.fins = 0.9; want.mouth = 0;
        if (stage === 1) { want.wag = 1.2; want.wagSpeed = 16; want.tap = 0.7; if ((hop -= dt) < 0) { hop = 0.34; rig.bump(-1.5); if (!said) { said = true; snd.say('excited'); } } } else if (stage === 2) { want.wag = 1; want.wagSpeed = 13; want.pitch = 0.12; want.tap = 0.3; } else { want.wag = 0.35; want.wagSpeed = 4; want.neck = 0.1; }
        return false;
      }
      sniffT += dt; const k = clamp(sniffT / need, 0, 1), beat = Math.sin(sniffT * 15), close = d < 0.1 + s * 0.18, go = k >= 1 || (close && sniffT > PUSHED); // held right at its lips it won't be kept waiting
      want.lids = 1.05; want.pupil = sniffT < need * 0.35 ? 0.2 : 1.1; want.tap = 0; want.pitch = 0; want.fins = go ? 0.9 : 0.5 + 0.35 * Math.max(0, beat);
      if (go) { want.headRoll = 0; want.mouth = d < 0.24 + s * 0.27 ? (stage > 2 ? 0.6 : 1) : 0.15; want.wag = stage > 2 ? 0.4 : 1.1; want.wagSpeed = stage > 2 ? 5 : 15; return true; } // a big one takes it gently
      if (sniffs <= sniffT / 0.55 && sniffs < 2) { sniffs++; snd.play('sniff', { at: rig.mouth }); } want.mouth = 0; want.headRoll = Math.sin(sniffT * 5) * 0.16; want.wag = stage > 2 ? 0.25 : 0.6; want.wagSpeed = 9;
      a.copy(rig.head).sub(f.pos).normalize(); reach.addScaledVector(a, 0.07 + s * 0.12 + beat * 0.018); // its nose stops just short of it, in and out with every sniff
      nose.copy(rig.mouth).lerp(rig.balls.find(x => x.zone === 'nose').p, 0.8); if ((puffT -= dt) < 0) { puffT = 0.055; motes.puff(f.pos, { n: 1, color: f.color, size: 0.017, life: 0.55, spread: f.r, to: nose, bow: b.set(0, 0.035, 0) }); } return false; // the smell of it
    },
    idle() { sniffT = sniffs = hop = 0; said = false; }, // nobody is holding one up
    begin(f) {
      if (rig.anatomy !== body) measure(); api.idle(); o = f; food = f.food; tint = f.color; hand = f.hand; from.copy(f.pos); if (hand) hand.holding = null; f.hand = null; f.state = 'send'; f.vel.set(0, 0, 0); f.scale = 1; part = 0; t = 0; bites = 0; full = 0;
      color.set(tint); mat.color.copy(color); mat.emissive.copy(color).lerp(WHITE, 0.08).multiplyScalar(0.55); rest(); S.w = 1;
    },
    run(dt) {
      const busy = things.items.some(x => x !== o && x.state === 'held' && (x.kind === 'fruit' || x.kind === 'orb' || x.kind === 'toy')); t += dt * (busy && first ? HURRY : 1);
      while (t >= times()[part]) { t -= times()[part]; part++; if (part >= PHASES.length) { part = -1; rest(); first = false; return true; } enter[PHASES[part]]?.(); }
      const k = t / times()[part], name = PHASES[part], stage = data.stage, A = rig.anatomy;
      Object.assign(want, { reach: null, tap: 0, pitch: 0, drop: 0, sit: stage < 3 ? 1 : 0, headRoll: 0, neck: -0.1, fins: 0.6, pupil: 0.9, lids: 0.95, smile: 0, grin: 0.4, mouth: 0, wag: 0.7, wagSpeed: 9, wring: 0, hold: 0, out: 0 });
      if (o) { o.fit = clamp(1, A.R * rig.size * 0.2 / o.r, A.R * rig.size * 0.42 / o.r); want.hold = o.r * o.fit * o.scale * (bites ? 0.75 : 1); want.out = bites ? 0.25 : 0.6; want.lids = 1; }
      if (name === 'chew') { want.mouth = 0.14 + 0.2 * Math.sin(k * times()[2] * 19); want.headRoll = Math.sin(k * times()[2] * 9.5) * 0.09; want.grin = 0.9; want.lids = 0.8; }
      else if (name === 'lick') { want.mouth = 0.2 * Math.sin(k * Math.PI) ** 0.5; want.grin = 0.8; want.headRoll = Math.sin((k - 0.5) * 3) * 0.1; }
      else if (name === 'slide') { const e = ease(k); want.neck = -0.5; want.lids = 0.7; want.grin = 0.7; want.wag = 0.2; path.getPoint(e, a); G.set(a.x, a.y, a.z, 2.6 * Math.min(1, k * 7)); U.uGulpSize.value.set(0.16 + 0.08 * e, collar() ? 0 : 0.035 * Math.sin(Math.min(1, k * 1.25) * Math.PI)); } // its chin goes up and a lump of light goes down
      else if (name === 'pool') { const e = ease(k); want.neck = 0.15; want.grin = 0.8; want.lids = 1; want.wag = 0.5; G.set(belly.x, belly.y, belly.z, 4.5 + 1.5 * Math.sin(k * Math.PI * 3)); U.uGulpSize.value.set(0.25 + 0.06 * e + 0.02 * Math.sin(k * Math.PI * 4), 0); }
      else if (name === 'spread' || name === 'shiver') {
        const e = name === 'spread' ? k * k * (2 - k) : 1, tail = belly.z - A.bud.z + 0.15, front = A.muz.z + A.R * 0.7 - belly.z; full = e; S.set(belly.z, e * (tail + 0.15), 1, tail / front); G.w = 4.5 * (1 - e) ** 2; U.uGulpSize.value.set(0.31 + 0.15 * e, 0);
        want.neck = -0.25; want.fins = 0.4 + 0.8 * e; want.grin = 1; want.lids = name === 'shiver' ? 0 : 1.05; want.pupil = 1; want.wag = 1; want.wagSpeed = 12; if (name === 'shiver') { const w = Math.sin(k * Math.PI); want.wring = (first ? 0.42 : 0.2) * w; want.fins = 1 + 0.3 * Math.sin(k * 40) * w; } }
      if (G.w || S.z) U.uWaveColor.value.copy(color); return false;
    },
    carry(dt) {
      if (o && o.state !== 'send') o = null; // somebody put everything back in its place
      if (o) { const k = PHASES[part] === 'teeth' ? ease(Math.min(1, t / times()[0] * 1.5)) : 1; o.pos.lerpVectors(from, rig.grip, k); rig.headBone.getWorldQuaternion(q); o.mesh.quaternion.slerp(q, Math.min(1, dt * 14)); const s = o.r * (1 + (o.fit - 1) * k) * o.scale; o.mesh.scale.set(s * (bites ? 1.12 : 1), s * (bites ? 0.75 : 1), s); }
      let n = 0; const R = body ? body.R : 1, licking = part === 3, k = licking ? t / times()[3] : 0, sweep = licking ? THREE.MathUtils.lerp(-0.55, 0.55, clamp((k - 0.18) / 0.64, 0, 1)) : 0;
      for (const d of D) { if (licking && d.goal && k > 0.18 && sweep > d.x) wipe(d); d.k += (d.goal - d.k) * Math.min(1, dt * (d.goal ? 9 : 22)); if (d.k < 0.03) continue; d.age += dt; const s = R * (0.056 - 0.014 * body.a) * d.size * d.k, sag = Math.min(1, d.age / 2.2); m4.makeScale(s, s * (1 + 0.35 * sag), s * 0.8).setPosition(d.p.x, d.p.y - R * 0.05 * sag, d.p.z); beads.setMatrixAt(n++, m4); } beads.count = n; if (n) beads.instanceMatrix.needsUpdate = true;
      if (tongue && body === rig.anatomy) { const e = licking ? Math.sin(clamp(k, 0, 1) * Math.PI) ** 0.55 : 0; tongue.position.copy(tongueAt); tongue.scale.copy(tongueSize); tongue.rotation.set(0, 0, 0); if (e) { tongue.position.x += sweep * R * 0.45 * e; tongue.position.y += R * 0.05 * e; tongue.position.z += R * 0.5 * e; tongue.rotation.set(0.35 * e, sweep * 0.8 * e, -sweep * 0.3 * e); tongue.scale.y *= 1 + 0.5 * e; } }
    },
    stop() { if (o?.state === 'send') things.eat(o); o = null; part = -1; for (const d of D) d.goal = 0; api.idle(); rest(); },
  };
  rest(); return api;
}
