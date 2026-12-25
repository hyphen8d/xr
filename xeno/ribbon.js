// Xeno: the Tug Ribbon. He holds the ring at one end, the ribbon floats over to Xeno by itself, and Xeno bites on and pulls.
// The harder they both pull, the more it stretches, hums and lights up. When it is full of light one of them loses hold.
// Xeno pulls for a moment, then stops for breath: a quick tug right then is what beats a big one.
//   const ribbon = createRibbon({ things, rig, snd, motes, buzz, hint, player, U })
//   ribbon.add(from)      he owns it now: on the toy stand, or popping up at 'from';  ribbon.item  the thing in things.items, or null
//   ribbon.update(dt)     every frame, after rig.update
//   ribbon.ready()        he holds it, so Xeno wants to play;  ribbon.run(dt, kit)  Xeno's side of the game (mind.js, 'game'); false = over
//   ribbon.bitten         one end is in Xeno's jaws;  ribbon.pull 0..1 how tight it is;  ribbon.charge 0..1 how full of light
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, R = (a, b) => a + Math.random() * (b - a);
const N = 18, BITE = N - 3, LONG = 0.5, WIDE = 0.035;       // points along it, the one Xeno holds, its length and half its width in metres
export const STRONG = [0.45, 0.75, 1.15, 1.5];             // how hard each size pulls: he nearly always beats a Hatchling, but has to time it against the big ones
export const ROUND = 8;                                     // about how many seconds one tug lasts

export function createRibbon({ things, rig, snd, motes, buzz, hint, player, U }) {
  const P = Array.from({ length: N }, () => V()), W = P.map(() => V()), O = P.map(() => V()), a = V(), b = V(), c = V(), side = V(), away = V(), base = V(), mid = V();
  const uni = { uTime: { value: 0 }, uPull: { value: 0 }, uCharge: { value: 0 }, uGlow: U.uGlow };
  let item = null, clock = 0, bitten = false, len = LONG, L0 = LONG, pull = 0, charge = 0, lead = 0, phase = '', t = 0, turn = 0, effort = 0, beat = 0, yankT = 0, buzzT = 0, humT = 0, growlT = 0, rest = 0, lap = 0, slip = 0, call = 0;

  // ---- one mesh: the ribbon's strip, bent every frame, and the ring he holds
  const ring = new THREE.TorusGeometry(0.034, 0.0075, 7, 22).toNonIndexed(), rp = ring.attributes.position, S = N * 2, geo = new THREE.BufferGeometry(), pos = new Float32Array((S + rp.count) * 3), uv = new Float32Array((S + rp.count) * 2), ix = [];
  for (let i = 0; i < N; i++) { uv.set([-1, i / (N - 1), 1, i / (N - 1)], i * 4); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); } for (let i = 0; i < rp.count; i++) { uv.set([0, -1], (S + i) * 2); ix.push(S + i); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  const material = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni,
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vU; varying vec3 vP; uniform float uTime, uPull, uCharge; uniform vec3 uGlow;
      void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); float lit = 0.35 + 0.65 * abs(n.z), rim = pow(1.0 - abs(n.z), 2.0); vec3 col;
        if (vU.y < -0.5) col = vec3(0.72, 0.42, 0.13) * (0.45 + lit * 0.9) + vec3(1.0, 0.75, 0.4) * pow(abs(n.z), 24.0) * 0.6 + uGlow * uCharge * 0.5; // brass
        else { float x = abs(vU.x), zig = abs(fract(vU.y * 9.0 + x * 0.45) - 0.5) * 2.0, edge = smoothstep(0.72, 0.86, x), wave = pow(0.5 + 0.5 * sin(vU.y * 16.0 - uTime * (3.0 + uPull * 16.0)), 3.0);
          vec3 cloth = mix(vec3(0.20, 0.07, 0.36), vec3(0.42, 0.13, 0.50), smoothstep(0.35, 0.6, zig)) * lit; cloth = mix(cloth, vec3(0.85, 0.55, 0.22) * lit, edge * (1.0 - step(0.95, x)));
          float thread = 1.0 - smoothstep(0.0, 0.16, abs(zig - 0.5)); col = cloth + uGlow * (thread * (0.35 + 0.9 * uCharge + 0.5 * uPull) + wave * (0.12 + 0.75 * uPull * uCharge) + rim * 0.12) + mix(uGlow, vec3(1.0), 0.3) * uCharge * uCharge * (0.22 + 0.35 * wave); }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });

  function add(from) {
    const mesh = new THREE.Mesh(geo, material()); mesh.frustumCulled = false; item = things.add({ kind: 'toy', toy: 'ribbon', color: 0xc86bff, r: 0.045, size: 1, mesh, state: 'rest', seat: (o) => o.set(things.P.stand.x - 0.125, things.cupY - 0.015, things.P.stand.z) });
    if (from) { item.pos.copy(from); item.state = 'hover'; item.at = from.clone(); } else item.seat(item.pos); P.forEach((p, i) => { p.copy(item.pos).y -= i * LONG / (N - 1); W[i].set(0, 0, 0); }); bitten = false; return item;
  }

  // ---- how it hangs, floats and stretches
  function swim(dt) {
    const free = !bitten || item.state !== 'mouth', near = item.state === 'held' && phase === 'offer', slack = item.state === 'rest'; // which ends are held; it reaches for Xeno by itself
    const D = P[0].distanceTo(rig.grip), want = bitten && item.state === 'held' ? Math.max(D * 1.015, L0) : near ? clamp(D * 1.12, LONG, 2.4) : LONG; len += (want * (N - 1) / (bitten && item.state === 'held' ? BITE : N - 1) - len) * Math.min(1, dt * (bitten ? 30 : 5));
    const steps = 3, h = dt / steps, seg = len / (N - 1), drag = Math.exp(-h * (slack ? 5 : 3));
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) {
        const v = W[i]; v.multiplyScalar(drag); v.y -= (slack ? 3 : item.state === 'mouth' ? 1.2 : 0.7) * h; const k = i / (N - 1); // so light that it swims in the air
        v.x += Math.sin(clock * 1.7 - i * 0.55) * 0.5 * k * h; v.z += Math.cos(clock * 1.3 - i * 0.5) * 0.4 * k * h; v.y += Math.sin(clock * 2.1 - i * 0.7) * (slack ? 0.1 : 0.6) * k * h;
        if (near && k > 0.3) v.addScaledVector(a.copy(rig.grip).sub(P[BITE]).clampLength(0, 0.5), k * 34 * h); if (bitten && pull > 0.05 && i && i < BITE) v.y += Math.sin(clock * 60 + i * 1.8) * pull * 9 * h; // a tight one trembles
        O[i].copy(P[i]); P[i].addScaledVector(v, h);
      }
      for (let it = 0; it < 7; it++) {
        if (free) P[0].copy(item.pos); if (bitten) P[BITE].copy(rig.grip);
        for (let i = 1; i < N; i++) { a.copy(P[i]).sub(P[i - 1]); const l = a.length() || 1e-5, fix = (l - seg) / l; if (l < seg * 0.98) continue; const p0 = (i === 1 && free) || (bitten && i - 1 === BITE), p1 = bitten && i === BITE; if (p0 && p1) continue; const w = p0 || p1 ? 1 : 0.5; if (!p0) P[i - 1].addScaledVector(a, fix * w); if (!p1) P[i].addScaledVector(a, -fix * w); }
      }
      if (free) P[0].copy(item.pos); if (bitten) P[BITE].copy(rig.grip); for (let i = 0; i < N; i++) { if (P[i].y < 0.02) P[i].y = 0.02; W[i].copy(P[i]).sub(O[i]).divideScalar(Math.max(h, 1e-4)).clampLength(0, 6); }
    }
    if (item.state === 'mouth') item.pos.copy(P[0]); // its ring trails along behind
  }
  function shape() { // the strip turned to his eyes, with a slow twist running through it
    item.mesh.rotation.set(0, 0, 0); item.mesh.scale.setScalar(1); const o = item.pos, wide = WIDE * (1 - 0.4 * pull);
    for (let i = 0; i < N; i++) {
      a.copy(P[Math.min(N - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); b.copy(player.head).sub(P[i]).normalize(); side.crossVectors(a, b); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(a, Math.sin(clock * 0.9 - i * 0.42) * 0.85 * (1 - pull * 0.7));
      const k = i / (N - 1), w = wide * (i < 2 ? 0.35 + i * 0.35 : 1) * (k > 0.93 ? 1.25 : 1); pos.set([P[i].x - side.x * w - o.x, P[i].y - side.y * w - o.y, P[i].z - side.z * w - o.z, P[i].x + side.x * w - o.x, P[i].y + side.y * w - o.y, P[i].z + side.z * w - o.z], i * 6);
    }
    a.copy(P[1]).sub(P[0]).normalize(); if (a.lengthSq() < 0.5) a.set(0, -1, 0); b.copy(player.head).sub(P[0]); side.crossVectors(a, b).normalize(); c.crossVectors(side, a); // the ring hangs from the ribbon's end
    for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i) - 0.034, z = rp.getZ(i); pos[(S + i) * 3] = side.x * x + a.x * y + c.x * z; pos[(S + i) * 3 + 1] = side.y * x + a.y * y + c.y * z; pos[(S + i) * 3 + 2] = side.z * x + a.z * y + c.z * z; }
    geo.attributes.position.needsUpdate = true;
  }

  // ---- Xeno's side of it
  const go = (p) => { phase = p; t = 0; }, letGo = () => { if (bitten) rig.want.hold = rig.want.out = 0; bitten = false; pull = 0; };
  function burst(n) { motes.puff(mid.copy(P[0]).lerp(rig.grip, 0.5), { n, color: U.uGlow.value.getHex(), speed: 1.1, size: 0.028, spread: 0.12 }); motes.puff(mid, { n: n >> 1, color: 0xffd37a, speed: 0.8, size: 0.022, spread: 0.1 }); }
  function finish(kit, he) { // somebody lost hold
    const h = item.hand; burst(charge > 0.4 ? 50 : 16); snd.play('tugEnd', { at: mid, power: charge }); for (const x of player.hands) if (x === h) buzz(x, 1, 160); if (charge > 0.45) kit.played('tug', { won: he }); // it only counts if they really played
    if (he) { letGo(); kit.thud(1.6); snd.say('surprised'); hint.flash('You Won The Tug!'); slip = 1; go('beaten'); } else { if (h) { h.holding = null; item.hand = null; } item.state = 'mouth'; item.t = 0; pull = 0; snd.say('proud'); if (h) hint.flash('Xeno Won The Tug!'); lap = 0; go('parade'); }
    charge = 0;
  }
  function run(dt, kit) {
    const { want } = rig, h = item?.hand, S0 = kit.stage() - 1, big = kit.big(); t += dt; yankT -= dt; if (!item || item.state === 'gone') { letGo(); return false; }
    want.wag = 1.2; want.wagSpeed = 15; want.pupil = 1; want.lids = 1; want.sit = want.lie = want.curl = 0; kit.look.lerp(h ? h.tip : player.head, Math.min(1, dt * 10)); want.look = kit.look;
    const level = () => { if (big) want.reach = kit.reach.set(rig.mouth.x, clamp(h ? h.tip.y : 1, 0.55, player.eye - 0.12), rig.mouth.z); else want.reach = null; };
    if (phase === 'offer') { // down in front, tail up: here it comes!
      if (!h) return false; kit.slow(dt); kit.faceTo(h.tip, dt, 5); level(); kit.look.copy(P[BITE]); want.pitch = big ? 0.2 : 0.38; want.neck = -0.3; want.fins = 0.9; want.roll = Math.sin(t * 20) * 0.05; const d = P[BITE].distanceTo(rig.mouth); want.mouth = d < 0.16 + rig.size * 0.2 ? 1 : 0;
      if ((t > 0.7 && d < 0.05 + rig.size * 0.07) || t > 2.2) { if (h.tip.distanceTo(rig.mouth) > 2.6) return false; bitten = true; L0 = clamp(h.tip.distanceTo(rig.grip), 0.28, 1.1); charge = lead = 0; turn = 0; effort = 0; beat = R(1.6, 2.2); base.copy(kit.home(a)); snd.play('catch', { at: rig.grip }); snd.say('growl'); growlT = 1.5; buzz(h, 0.8, 70); motes.puff(rig.grip, { n: 14, color: item.color, speed: 0.4, size: 0.018 }); hint.done('ribbon'); go('pull'); }
      return true;
    }
    if (phase === 'pull') {
      if (!h) { kit.kite(0); finish(kit, false); return true; } const strong = STRONG[S0] * (kit.boost() > 1 ? 1.25 : 1), D = h.tip.distanceTo(rig.grip); away.copy(h.tip).sub(rig.grip).normalize(); const tug = h.vel.dot(away);
      pull += (clamp((D - L0) / (0.2 + 0.25 * L0) + effort * 0.18, 0, 1) - pull) * Math.min(1, dt * 14);
      if ((beat -= dt) < 0) { turn = 1 - turn; beat = turn ? R(0.8, 1.15) : R(1.5, 2.4); if (turn) snd.play('sniff', { at: rig.mouth }); } effort += ((turn ? 0.12 : 1) - effort) * Math.min(1, dt * 7); // pull, pull, then a breath
      if (tug > 0.75 && pull > 0.2 && yankT < 0) { yankT = 0.4; const good = turn ? 0.42 : 0.13; lead += good / (0.6 + strong * 0.4); slip = turn ? 1 : 0.4; buzz(h, turn ? 1 : 0.6, 70); snd.play('tug', { at: mid.copy(P[0]).lerp(rig.grip, 0.5), power: 1, pitch: 1.6 }); if (turn) { snd.say('surprised'); motes.puff(rig.grip, { n: 12, color: 0xffd37a, speed: 0.5, size: 0.02 }); growlT = 0.8; } }
      lead += dt * (pull * 0.1 - effort * strong * 0.095); charge = Math.min(1, charge + dt / ROUND * (0.55 + 0.75 * pull)); slip = Math.max(0, slip - dt * 2.2);
      // feet: it leans back and digs in, and slides towards him when he is the stronger one
      a.copy(rig.pos).sub(h.tip).setY(0).normalize(); const lim = big ? 0.5 : 0.19, x = b.copy(rig.pos).sub(base).setY(0).dot(a), to = lim * clamp(effort * strong * 0.8 - pull * (1.25 - S0 * 0.28) - slip * 1.3, -1, 1), v = clamp((to - x) * 7, -1.1, 0.8), off = b.addScaledVector(a, -x); rig.vel.x = a.x * v - off.x * 3; rig.vel.z = a.z * v - off.z * 3; kit.faceTo(h.tip, dt, 5);
      level(); const shake = effort * Math.max(0, Math.sin(t * 1.9)) * Math.sin(t * 19); want.pitch = (big ? 0.12 : 0.3) * effort + 0.05; want.drop = 0.05 + 0.05 * effort; want.headRoll = shake * 0.34; want.roll = shake * 0.08; want.neck = -0.12 - 0.15 * effort; want.fins = turn ? 0.7 : -0.35; want.grin = 0.8; want.mouth = 0; want.lids = turn ? 1 : 0.75; want.tail = 0.7; want.wag = turn ? 0.5 : 1.3;
      kit.kite(kit.floaty() ? (big ? 0.24 : 0.2) + 0.06 * Math.sin(t * 2.2) : 0); // full of blue light it lifts off, like a kite on a string
      if ((growlT -= dt) < 0) { growlT = R(1.5, 2.6); if (!turn) snd.say('growl'); } if ((buzzT -= dt) < 0) { buzzT = 0.07; buzz(h, 0.06 + pull * 0.3 + charge * 0.15, 35); } if ((humT -= dt) < 0) { humT = 0.17; snd.play('tug', { at: mid.copy(P[0]).lerp(rig.grip, 0.5), power: 0.15 + 0.6 * pull, pitch: 0.75 + charge * 0.75 + pull * 0.15 }); }
      if (Math.random() < dt * (4 + 26 * charge)) motes.puff(P[1 + Math.random() * (BITE - 1) | 0], { n: 1, color: Math.random() < 0.6 ? U.uGlow.value.getHex() : 0xffd37a, speed: 0.25, size: 0.018, up: 0.3 });
      if (charge >= 1 || lead > 1 || lead < -1) { kit.kite(0); finish(kit, lead > 0); } return true;
    }
    if (phase === 'beaten') { // whoa! A stagger, a shake, and: again!
      kit.slow(dt); kit.attend(); kit.faceTo(player.head, dt, 3); if (t < 0.5) { want.pitch = -0.12; want.neck = -0.4; want.fins = 1; want.headRoll = Math.sin(t * 14) * 0.25; want.grin = 0; } else if (t < 1.4) { want.pitch = 0; want.headRoll = 0; want.wring = Math.sin((t - 0.5) / 0.9 * Math.PI) ** 0.6; if (slip) { slip = 0; snd.play('shake', { at: rig.head }); } } else { want.wring = 0; want.pitch = 0.4; want.neck = -0.45; want.fins = 1; if (call !== 1) { call = 1; snd.say('excited'); } }
      if (t > 2.3) { call = 0; rest = 0.5; return false; } return true;
    }
    if (phase === 'parade') { // a lap of honour with the ribbon flying behind it, and then he gets it back
      if (h) { L0 = clamp(h.tip.distanceTo(rig.grip), 0.28, 1.1); charge = lead = 0; base.copy(kit.home(a)); beat = 1.5; turn = 0; go('pull'); return true; } if (item.state !== 'mouth') { letGo(); return false; }
      want.neck = -0.35; want.fins = 1; want.tail = 0.9; want.grin = 0.6; want.pitch = 0; want.drop = 0; want.headRoll = 0; want.mouth = 0; want.reach = null; const way = [[1.5, -2.6], [-1.2, -2.4]][lap]; if (way && t < 6) { want.look = null; if (kit.go(b.set(way[0], 0, way[1]).clone(), (1.7 + rig.size * 1.3) * kit.boost(), dt, 0.5)) lap++; return true; }
      if (t < 12 && !(kit.go(kit.home(c), 1.5 + rig.size * 1.4, dt, big ? 0.15 : 0.08) && kit.faceTo(player.head, dt, 5) < 0.3)) return true; go('give');
    }
    if (phase === 'give') { // opens its jaws, and the ribbon drifts up in front of him
      kit.slow(dt); kit.attend(); want.neck = 0; want.pitch = 0.15; want.fins = 0.8; if (t < 0.5) return true; want.mouth = 0.5; letGo(); item.state = 'hover'; item.t = 0; item.at = V(0.17, player.eye - 0.36, -0.42); snd.play('drop', { at: rig.grip }); motes.puff(rig.grip, { n: 12, color: item.color, speed: 0.3, size: 0.018 }); rest = 0.3; go('done'); return true;
    }
    kit.slow(dt); kit.attend(); want.pitch = 0.35; want.neck = -0.4; want.fins = 1; want.mouth = 0; kit.look.copy(item.pos); return t < 2 && item.state === 'hover'; // ready for another go
  }

  return {
    add, run, get item() { return item && item.state !== 'gone' ? item : null; }, get bitten() { return bitten; }, get pull() { return pull; }, get charge() { return charge; }, get phase() { return phase; }, get lead() { return lead; }, points: P,
    ready() { return !!item && item.state === 'held' && rest <= 0; }, begin() { go('offer'); snd.say('excited'); }, drop() { letGo(); if (item?.state === 'mouth') { item.state = 'home'; item.t = 0; } phase = ''; charge = 0; },
    update(dt) { clock += dt; rest -= dt; if (!item || item.state === 'gone') return; uni.uTime.value = clock; uni.uPull.value += (pull - uni.uPull.value) * Math.min(1, dt * 10); uni.uCharge.value += (charge - uni.uCharge.value) * Math.min(1, dt * 6); if (bitten) { rig.want.hold = 0.011; rig.want.out = 0; } swim(Math.min(dt, 0.05)); shape(); },
  };
}
