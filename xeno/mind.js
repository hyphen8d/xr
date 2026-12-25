// Xeno: what the creature decides to do. It lives by a few wishes, strongest first: grow when it's ready, catch the orb,
// eat, enjoy being stroked, and otherwise be itself: look at you, sit, sniff around, ask to play, nap.
// It never gets ill, angry or sad for long: hungry only means it asks sweetly, and time away only makes it happier to see you.
//   const mind = createMind({ rig, things, motes, snd, U, data, player, dais, ... })
//   mind.update(dt, time, hands)   mind.state   mind.arrive('hatch' | 'wake')   mind.home()
import * as THREE from 'three';
import { FOOD } from './things.js';
import { createTouch } from './touch.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, R = (a, b) => a + Math.random() * (b - a);
export const STAGES = [ // points to reach it, body age, size at the start and at the end of the stage (metres per body unit)
  { name: 'Hatchling', at: 0, age: 0, size: [0.3, 0.37] }, { name: 'Cub', at: 14, age: 0.33, size: [0.46, 0.58] }, { name: 'Prowler', at: 60, age: 0.68, size: [0.85, 1.05] }, { name: 'Titan', at: 150, age: 1, size: [1.4, 1.75] }];
const NEST_Y = 0.08; // the floor of its bowl
export const NEST = V(-2.8, 0, -3.6), BELLY = 4, DIGEST = 40 * 60e3; // room for 4 fruit; one place frees up every 40 minutes
const ZONES = ['top', 'chin', 'cheek', 'neck', 'back', 'tail', 'fin'];
export const progress = (d) => { const s = STAGES[d.stage - 1], n = STAGES[d.stage]; return n ? clamp((d.points - s.at) / (n.at - s.at), 0, 1) : clamp((d.points - s.at) / 200, 0, 1); };
export const sizeOf = (d) => { const s = STAGES[d.stage - 1].size; return s[0] + (s[1] - s[0]) * progress(d); };

export function createMind({ rig, things, motes, snd, U, data, save, player, ground, dais, hint, buzz, bodyFor, onStage, gain = 1 }) {
  const touches = createTouch({ rig, snd, motes, buzz }), want = rig.want, a = V(), b = V(), c = V(), look = V(0, 1, 0), reach = V(), dest = V(); let state = 'off', t = 0, joy = 0, still = 0, act = null, actT = 2, jump = null, target = null, touch = 0, stroke = 0, zone = null, zoneT = 0, chew = null, wave = -1, denied = 0, growT = 0, sizeNow = sizeOf(data), hat = null, sinceTouch = 99, petted = 0, warmTo = null, tapT = 0, callT = 20; const col = new THREE.Color(0x4dffd2), base = new THREE.Color(0x35f5cc);
  const big = () => data.stage >= 3, set = (s) => { state = s; t = 0; }, eye = () => player.eye;
  const home = (o = V()) => big() ? o.set(0, 0, -(0.62 + (rig.anatomy.mouth.z + 0.1) * rig.size)) : o.set(0, dais.height, dais.z + 0.02);
  const faceTo = (p, dt, rate = 4) => { const y = Math.atan2(p.x - rig.pos.x, p.z - rig.pos.z), d = THREE.MathUtils.euclideanModulo(y - rig.yaw + Math.PI, 2 * Math.PI) - Math.PI; rig.yaw += clamp(d * 5, -rate, rate) * dt; return Math.abs(d); };
  const slow = (dt) => rig.vel.multiplyScalar(Math.exp(-dt * 10));
  const points = (n) => { data.points += n * gain; save(); };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function belly() { const n = Math.floor((Date.now() - data.bellyAt) / DIGEST); if (n > 0) { data.belly = Math.max(0, data.belly - n); data.bellyAt += n * DIGEST; } return data.belly; }

  // glow colour: a blend of its last meals
  function tint() { base.set(0x35f5cc); let r = base.r * 1.6, g = base.g * 1.6, bl = base.b * 1.6, w = 1.6; data.meals.forEach((m, i) => { const k = 0.35 + 0.65 * (i + 1) / data.meals.length; c.fromArray(new THREE.Color(FOOD[m]).toArray()); r += c.x * k; g += c.y * k; bl += c.z * k; w += k; }); base.setRGB(r / w, g / w, bl / w); const h = {}; base.getHSL(h); base.setHSL(h.h, Math.max(0.85, h.s), clamp(h.l, 0.5, 0.62)); }
  tint(); col.copy(base);

  // ---- getting around: walk or run to a spot; hop on and off the dais
  function leap(to, up = 0.35) { const g = 5.5, dy = to.y - rig.pos.y, h = Math.max(0.06, up * (0.5 + rig.size * 0.7) + Math.max(0, dy)), vy = Math.sqrt(2 * g * h), T = vy / g + Math.sqrt(Math.max(0.01, 2 * (h - dy) / g)); jump = { g, T, t: 0, to: to.clone() }; rig.vel.set((to.x - rig.pos.x) / T, 0, (to.z - rig.pos.z) / T); rig.vy = vy; rig.air = true; snd.play('hop', { at: rig.pos, power: clamp(rig.size, 0.2, 1) }); }
  const onDais = () => rig.pos.y > 0.05 && Math.hypot(rig.pos.x, rig.pos.z - dais.z) < dais.r + 0.1;
  function around(to, ox, oz, r) { // if the straight way passes too close to (ox, oz), turn 'to' into a spot beside it
    const x = to.x - rig.pos.x, z = to.z - rig.pos.z, l = Math.hypot(x, z) || 1, px = rig.pos.x - ox, pz = rig.pos.z - oz, along = -(px * x + pz * z) / l, off = (px * z - pz * x) / l; if (along < 0 || along > l || Math.abs(off) > r) return false;
    const s = off >= 0 ? 1 : -1; to.set(ox + z / l * s * r * 1.3, 0, oz - x / l * s * r * 1.3); return true;
  }
  // the nest has a raised rim: small ones hop over its low side, facing the dais, and everyone walks round it
  const RIM = 1.62, gate = V(0 - NEST.x, 0, dais.z - NEST.z).normalize(), nestD = (p) => Math.hypot(p.x - NEST.x, p.z - NEST.z), inNest = () => !big() && nestD(rig.pos) < 1.1, lip = V();
  function pastRim(to, speed, dt) { // true while it is busy getting in or out
    const into = nestD(to) < 1.1, inside = inNest(); if (big() || into === inside || onDais()) return false;
    lip.copy(NEST).addScaledVector(gate, inside ? 0.35 : RIM + 0.2); const d = Math.hypot(lip.x - rig.pos.x, lip.z - rig.pos.z); if (d > 0.3 && !(inside && gate.dot(lip.copy(rig.pos).sub(NEST)) > 0.1)) { if (!inside) return false; }
    lip.copy(NEST).addScaledVector(gate, inside ? RIM + 0.15 : 0.2); lip.y = inside ? 0 : NEST_Y; if (faceTo(lip, dt, 7) < 0.4) leap(lip, 0.62); slow(dt); return true;
  }
  function go(to, speed, dt, stop = 0.06) { // returns true once there
    if (jump) return false; const nd = nestD(to), deep = !big() && nd < 1.1; if (deep !== inNest()) { if (pastRim(to, speed, dt)) return false; if (deep) to = lip.copy(NEST).addScaledVector(gate, RIM + 0.2); } else if (!deep && nd < RIM + rig.size * 0.3) to = lip.copy(to).sub(NEST).setY(0).setLength(RIM + rig.size * 0.35).add(NEST).setY(to.y);
    a.copy(to).sub(rig.pos).setY(0); const d = a.length();
    if (Math.abs(to.y - rig.pos.y) > 0.05 || (onDais() && Math.hypot(to.x, to.z - dais.z) > dais.r)) { // up or down a level
      if (onDais()) { a.normalize(); if (a.z > -0.2) a.set(Math.sign(a.x || 1), 0, -0.4).normalize(); b.copy(a).multiplyScalar(dais.r + 0.35 + rig.size * 0.7).add(rig.pos).setY(0); b.z = Math.min(b.z, -1.1); if (faceTo(b, dt, 7) < 0.6) leap(b, 0.2); slow(dt); return false; }
      if (rig.pos.z > dais.z + 0.35) { const side = Math.sign(rig.pos.x) || 1; b.set(side * 1.3, 0, rig.pos.z > 0.1 && Math.abs(rig.pos.x) < 0.95 ? rig.pos.z : dais.z - 0.2); const v = speed; if (faceTo(b, dt, 7) < 1) { rig.vel.x += (Math.sin(rig.yaw) * v - rig.vel.x) * Math.min(1, dt * 9); rig.vel.z += (Math.cos(rig.yaw) * v - rig.vel.z) * Math.min(1, dt * 9); } else slow(dt); return false; } // hop up from the side, not through the player
      if (d < dais.r + 0.55 + rig.size * 0.7) { slow(dt); if (faceTo(to, dt, 7) < 0.5) leap(to, 0.3); return false; }
    } else if (d < stop) { slow(dt); return true; }
    // go around the player and the dais, never through them
    const way = around(a.copy(to), player.head.x, player.head.z, rig.size * (big() ? 0.9 : 0.6) + 0.62) || (dais.height > 0.05 && !onDais() && Math.hypot(to.x, to.z - dais.z) > dais.r && around(a.copy(to), 0, dais.z, dais.r + 0.12 + rig.size * 0.45)) || (!inNest() && around(a.copy(to), NEST.x, NEST.z, RIM * 0.8 + rig.size * 0.3)); if (!way) a.copy(to); a.sub(rig.pos).setY(0).normalize();
    b.copy(rig.pos).add(a); const err = faceTo(b, dt, 6.5), v = speed * clamp(1.25 - err, 0.12, 1) * clamp(d / (0.25 + rig.size * 0.35), 0.25, 1); c.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)).multiplyScalar(v); rig.vel.x += (c.x - rig.vel.x) * Math.min(1, dt * 9); rig.vel.z += (c.z - rig.vel.z) * Math.min(1, dt * 9); return false;
  }
  function move(dt) {
    if (jump) { jump.t += dt; rig.vy -= jump.g * dt; rig.pos.addScaledVector(rig.vel, dt); rig.pos.y += rig.vy * dt; if (jump.t >= jump.T || (rig.vy < 0 && rig.pos.y <= jump.to.y)) { rig.pos.y = jump.to.y; rig.air = false; rig.vy = 0; jump = null; snd.play('land', { at: rig.pos, power: clamp(rig.size, 0.15, 1) }); rig.vel.multiplyScalar(0.3); want.drop = 0.12; setTimeout(() => { want.drop = 0; }, 130); } return; }
    rig.pos.x += rig.vel.x * dt; rig.pos.z += rig.vel.z * dt; const x = rig.pos.x, z = rig.pos.z + 2.5, d = Math.hypot(x, z), lim = 6.4 - rig.size; if (d > lim) { rig.pos.x = x / d * lim; rig.pos.z = z / d * lim - 2.5; }
    if (!big() && !onDais()) { const n = nestD(rig.pos), k = n < 1.1 ? Math.min(n, 0.8) : Math.max(n, 1.5); if (k !== n && n > 0.01) { rig.pos.x = NEST.x + (rig.pos.x - NEST.x) * k / n; rig.pos.z = NEST.z + (rig.pos.z - NEST.z) * k / n; } } // the rim is solid
    if (!onDais() || big()) rig.pos.y += ((inNest() ? NEST_Y : 0) - rig.pos.y) * Math.min(1, dt * 8); else rig.pos.y = dais.height;
  }

  // ---- being stroked
  function feel(dt, hands) {
    touch = 0; stroke = 0; let found = null, at = null; for (const v of U.uTouch.value) v.w *= Math.exp(-dt * 5);
    for (const h of hands) {
      if (!h.on || h.holding) continue; let best = 9, zn = null; for (const p of h.points) for (const B of rig.balls) { const d = p.distanceTo(B.p) - B.r; if (d < best) { best = d; zn = B; } }
      if (best > 0.05) { h.on2 = false; continue; } if (!h.on2) { h.on2 = true; buzz(h, 0.35, 25); }
      const sp = h.vel.length(), k = clamp((sp - 0.03) / 0.25, 0, 1) * clamp(1.6 - sp / 2.2, 0, 1); touch = Math.max(touch, 1); if (k >= stroke) { stroke = k; found = zn.zone; at = h; }
      const u = U.uTouch.value[h.i]; u.set(h.palm.x, h.palm.y, h.palm.z, Math.max(u.w, 0.35 + 0.65 * k));
      h.purr = (h.purr || 0) - dt; if (k > 0.15 && h.purr < 0) { h.purr = 0.09; buzz(h, (0.1 + joy * 0.25) * (0.6 + rig.size * 0.3), 45); }
    }
    if (touch) { sinceTouch = 0; zone = found || zone; look.lerp(player.head, Math.min(1, dt * 4)); } else sinceTouch += dt;
    if (stroke > 0.1) {
      const fav = zone === data.fav || (data.fav === 'top' && zone === 'nose'); joy = Math.min(1, joy + dt * stroke * (fav ? 0.7 : 0.3)); petted += dt * stroke; zoneT = fav ? zoneT + dt : 0; snd.pet(stroke);
      if (Math.random() < dt * (fav ? 16 : 5) * stroke) motes.puff(at.palm, { n: 1, color: fav ? 0xffd37a : col, speed: 0.12, size: fav ? 0.022 : 0.015, life: 1.3, up: 0.3 });
      if (fav && zoneT > 1.5 && !data.favFound) { data.favFound = true; save(); snd.play('unlock', { at: rig.head }); snd.say('love'); motes.puff(rig.head, { n: 40, color: 0xffd37a, speed: 0.6, size: 0.024, spread: 0.1 }); hint.flash('You Found Its Favorite Spot!'); points(2); }
      if (petted > 8) { petted = 0; if (data.dayPet < 6) { data.dayPet++; points(1); } save(); if (Math.random() < 0.6) snd.say(Math.random() < 0.5 ? 'love' : 'murmur'); hint.done('pet'); }
    }
  }
  const pleased = (dt) => { // melt into the hand: touch.js knows how, spot by spot
    let h = null; for (const x of player.hands) if (x.on && (!h || x.palm.distanceTo(rig.head) < h.palm.distanceTo(rig.head))) h = x; touches.react(dt, { zone, stroke, joy, hand: h, player, fav: zone === data.fav && data.favFound && stroke > 0.1 }); };

  // ---- meals
  const nearestFood = () => { let best = null, d = 2.6; for (const o of things.items) if (o.kind === 'fruit' && o.state === 'held') { const k = o.pos.distanceTo(rig.mouth); if (k < d) { d = k; best = o; } } return best; };
  function bite(o) { chew = { food: o.food, color: o.color, t: 0, n: 0 }; motes.puff(o.pos, { n: 26, color: o.color, speed: 0.5, size: 0.018, spread: 0.03 }); if (o.hand) buzz(o.hand, 0.9, 90); things.eat(o); snd.play('munch', { at: rig.mouth }); set('eat'); }
  function eating(dt) {
    chew.t += dt; slow(dt); want.look = look; look.lerp(player.head, dt * 3); want.reach = null; want.smile = 0.5; want.mouth = chew.t < 1.5 ? 0.3 + 0.35 * Math.sin(chew.t * 17) : 0; want.wag = 0.8; want.wagSpeed = 10; want.neck = -0.1; if (chew.t > 0.35 + chew.n * 0.37 && chew.n < 3) { chew.n++; snd.play('munch', { at: rig.mouth, power: 0.6 }); }
    if (chew.t > 1.55 && !chew.gulp) { chew.gulp = true; snd.play('gulp', { at: rig.mouth }); wave = 0; U.uWaveColor.value.set(chew.color); snd.play('glow', { at: rig.pos }); }
    if (wave >= 0) { wave += dt / 1.5; U.uWave.value.set(THREE.MathUtils.lerp(rig.anatomy.muz.z, rig.anatomy.tip.z, wave), Math.sin(Math.min(1, wave) * Math.PI) * 1.8); if (wave > 0.55 && !chew.shed) { chew.shed = true; things.shed(rig.balls.find(x => x.zone === 'back').p.clone().add(V(0, 0.25 * rig.size, 0)), chew.color); snd.say('yum'); } if (wave >= 1) { wave = -1; U.uWave.value.set(9, 0); } }
    if (chew.t > 3.4) { data.meals.push(chew.food); if (data.meals.length > 10) data.meals.shift(); if (belly() === 0) data.bellyAt = Date.now(); data.belly++; tint(); joy = Math.min(1, joy + 0.35); chew = null; points(4); hint.done('feed'); set('home'); act = null; }
  }

  // ---- growing up
  function growing(dt) {
    slow(dt); t += 0; const k = t / 3.4; want.look = null; want.lie = 1; want.curl = 0.8; want.lids = 0; want.fins = -0.6; want.wag = 0; want.neck = 0.5; U.uFlash.value = clamp((k - 0.3) / 0.55, 0, 1) ** 1.5; if (Math.random() < dt * 60) { a.set(R(-1, 1), R(0, 1.2), R(-1, 1)).multiplyScalar(rig.size).add(rig.pos); motes.puff(a, { n: 1, color: col, speed: 0.2, size: 0.03, up: 0.6 }); }
    if (k >= 1 && !growT) { growT = 0.001; data.stage++; save(); const B = bodyFor(data.stage); rig.wear(B.A, B.g); onStage(data.stage); want.curl = want.lie = 0; motes.puff(b.copy(rig.pos).setY(rig.pos.y + 0.6 * rig.size), { n: 90, color: col, speed: 1.6, size: 0.05, life: 1.8, spread: 0.3 }); for (const h of player.hands) buzz(h, 1, 300); }
    if (growT) { growT += dt; U.uFlash.value = Math.max(0, 1 - growT / 1.1); want.curl = want.lie = 0; want.lids = 1; want.fins = 1; want.neck = -0.4; want.mouth = growT > 0.7 && growT < 1.9 ? 1 : 0; want.look = look; if (growT > 0.7 && !hat) { hat = 1; snd.say('roar'); hint.flash(`Xeno Grew! Now A ${STAGES[data.stage - 1].name}`); } if (growT > 2.6) { growT = 0; hat = null; U.uFlash.value = 0; joy = 1; set('return'); } }
  }

  // ---- the little things it does by itself
  const ACTS = {
    gaze: { d: [2.5, 5], on() { rig.pose({ fins: 0.3, sit: Math.random() < 0.5 && data.stage < 4 ? 1 : 0 }); } },
    around: { d: [2, 4], on() { rig.pose({ fins: 0.5, pupil: 0.35 }); act.at = V(R(-4, 4), R(0.8, 3), R(-6, -2)); if (Math.random() < 0.4) snd.say('curious'); } },
    tilt: { d: [1.6, 2.6], on() { rig.pose({ headRoll: R(0, 1) < 0.5 ? 0.4 : -0.4, fins: 0.6, sit: data.stage < 4 ? 1 : 0, pupil: 0.8 }); snd.say('curious'); } },
    bow: { d: [1.8, 2.8], on() { rig.pose({ pitch: 0.42, wag: 1.1, wagSpeed: 13, fins: 0.9, pupil: 0.95, neck: -0.5 }); snd.say('excited'); act.at = things.orb.state === 'rest' ? things.orb.pos : null; act.back = true; hint.want('orb'); } },
    rest: { d: [5, 9], on() { rig.pose({ lie: 1, fins: 0, lids: 0.5, wag: 0.15, wagSpeed: 2 }); } },
    yawn: { d: [2.2, 2.6], on() { rig.pose({ neck: -0.3, lids: 0.1, fins: -0.4 }); snd.say('yawn'); }, run(k) { want.mouth = Math.sin(clamp(k * 1.3, 0, 1) * Math.PI); } },
    shake: { d: [1.1, 1.1], on() { rig.pose({ lids: 0.2 }); snd.play('shake', { at: rig.head }); }, run(k) { const w = Math.sin(k * 42) * Math.sin(k * Math.PI); want.headRoll = w * 0.7; want.roll = w * 0.12; want.fins = w; } },
    beg: { d: [2.4, 3.4], on() { rig.pose({ sit: data.stage < 4 ? 1 : 0, fins: 0.1, pupil: 1, headRoll: 0.2, wag: 0.5 }); snd.say('call'); act.at = things.items[Math.random() * 3 | 0].pos; act.back = true; hint.want('feed'); } },
    wander: { d: [9, 9], on() { rig.pose({ fins: 0.4 }); const q = R(-1, 1); act.to = V(q * 3.4, 0, R(-5, -2.4)); act.sniff = 0; } },
  };
  function idle(dt) {
    actT -= dt; still += dt; joy = Math.max(0, joy - dt * 0.05);
    if (!act || actT <= 0) {
      const hungry = belly() < 2, bored = things.orb.state === 'rest', pool = ['gaze', 'gaze', 'tilt', 'around', 'shake', 'wander', ...(hungry ? ['beg', 'beg'] : ['rest']), ...(bored ? ['bow', 'bow'] : []), ...(still > 60 ? ['yawn', 'rest'] : [])].filter(n => n !== act?.name); const name = pool[Math.random() * pool.length | 0];
      act = { name, ...ACTS[name] }; actT = act.len = R(...act.d); act.on(); if (still > 200) { set('nap'); rig.pose({}); snd.say('yawn'); return; }
    }
    const k = 1 - actT / act.len; act.run?.(k);
    if (act.to) { // off to sniff at something, then back
      if (!act.sniff) { look.lerp(a.copy(act.to).setY(0.2), dt * 5); want.look = look; if (go(act.to, 0.9 + rig.size * 0.6, dt, 0.2)) act.sniff = 0.01; } else { act.sniff += dt; slow(dt); want.neck = 1.1; want.look = look.set(rig.pos.x + Math.sin(rig.yaw) * rig.size * 2 + Math.sin(t * 5) * 0.2, 0, rig.pos.z + Math.cos(rig.yaw) * rig.size * 2).clone(); if (act.sniff > 0.3 && !act.s2) { act.s2 = 1; snd.play('sniff', { at: rig.mouth }); } if (act.sniff > 2) actT = 0; }
      if (actT <= 0) { act = null; actT = 0; set('return'); } return;
    }
    slow(dt); faceTo(player.head, dt, 2.2); const at = act.at && !(act.back && k > 0.5) ? act.at : player.head; look.lerp(at, Math.min(1, dt * 7)); want.look = look; attend(); if (touches.notice(dt, player.hands)) still = 0;
  }
  // big ones bring their head down to you
  function attend() { if (!big()) { want.reach = null; return; } const y = clamp(eye() - 0.22, 0.6, 1.5); want.reach = reach.set(rig.mouth.x, y, rig.mouth.z); want.drop = data.stage === 4 ? 0.16 : 0.05; }

  function update(dt, time, hands) {
    t += dt; U.uGlow.value.copy(col.lerp(base, Math.min(1, dt * 1.2))); U.uPower.value += ((state === 'sleep' || state === 'nap' ? 0.35 : 0.85 + joy * 0.6) - U.uPower.value) * Math.min(1, dt * 3); sizeNow += (sizeOf(data) - sizeNow) * Math.min(1, dt * (growT ? 5 : 1.5)); rig.size = sizeNow; if (state === 'off') return;
    feel(dt, hands); const calm = state === 'home' || state === 'petted', food = nearestFood(), orb = things.orb;
    if (food || sinceTouch < 1 || orb.state === 'held') still = 0;
    if (calm && !jump) {
      if (data.stage < 4 && data.points >= STAGES[data.stage].at && !things.items.some(o => o.kind === 'crystal' && o.state === 'pop')) { set('grow'); rig.pose({}); growT = 0; hat = null; snd.play('grow', { at: rig.pos }); }
      else if (food && food.pos.distanceTo(rig.mouth) < 1.3 + rig.size) { set('food'); rig.pose({}); }
      else if (state === 'home' && touch) { set('petted'); rig.pose({}); if (joy < 0.1) snd.say('greet'); }
    }
    switch (state) {
      case 'sleep': { slow(dt); want.smile = 0; want.lids = 0; want.lie = 1; want.curl = 0.9; want.breath = 0.55; want.fins = -0.5; want.wag = 0; want.neck = 0.35; want.look = null; if (t > 1.8 || touch) { set('waking'); rig.pose({ lie: 1, lids: 0.35, fins: 0.2 }); snd.say('yawn'); } break; }
      case 'waking': { want.look = t > 1 ? look.copy(player.head) : null; want.mouth = t < 1.2 ? Math.sin(t / 1.2 * Math.PI) * 0.8 : 0; if (t > 1.3) { want.lids = 1.1; want.fins = 1; want.lie = 0; want.pupil = 1; } if (t > 1.9) { snd.say('excited'); joy = 0.6; set('return'); act = { hi: true }; } break; }
      case 'nap': { slow(dt); rig.pose({ lie: 1, curl: 0.7, lids: 0, fins: -0.4, wag: 0, breath: 0.55 }); want.look = null; callT -= dt; if (callT < 0) { callT = 5; snd.say('snore'); } if (sinceTouch < 0.5 || food || orb.state === 'held') { still = 0; set('home'); act = null; joy = 0.3; rig.pose({ lids: 1 }); snd.say('happy'); } break; }
      case 'hatch': { want.look = look.lerp(player.head, dt * (t > 1.6 ? 4 : 0.5)); want.lids = t < 1 ? 0.2 : 1.05; want.sit = 1; want.pupil = 1; want.fins = t < 1.4 ? -0.6 : 0.8; if (t > 1.7 && !act) { act = { x: 1 }; snd.say('surprised'); want.headRoll = 0.35; } if (t > 3.4 && act.x === 1) { act.x = 2; snd.say('greet'); want.headRoll = -0.25; want.wag = 1; want.wagSpeed = 12; joy = 0.5; } if (t > 5) { act = null; set('home'); hint.want('pet'); } break; }
      case 'home': { home(dest); if (Math.hypot(dest.x - rig.pos.x, dest.z - rig.pos.z) > (big() ? 0.45 : 0.3) && !act?.to) { set('return'); break; } idle(dt); break; }
      case 'return': { const hi = act?.hi; want.fins = 0.8; want.wag = 0.8; want.wagSpeed = 12; want.sit = want.lie = want.curl = want.pitch = 0; want.lids = 1; want.look = look.lerp(player.head, Math.min(1, dt * 6)); want.reach = null; if (go(home(dest), 1.3 + rig.size * 1.4, dt, big() ? 0.12 : 0.08)) { if (faceTo(player.head, dt, 5) < 0.25) { rig.pose({}); set('home'); act = null; actT = 0; if (hi) greet(); } } else if (t > 12) { rig.pos.copy(home(dest)); rig.snap(); } break; }
      case 'petted': { slow(dt); faceTo(player.head, dt, 1.2); if (big()) attend(); pleased(dt); if (sinceTouch > 1.4) { rig.pose({ fins: 0.6 }); set('home'); act = { name: 'gaze', d: [2, 3], on() {} }; actT = 2; act.len = 2; } break; }
      case 'food': {
        const o = food; if (!o) { rig.pose({}); set('home'); act = null; break; } const d = o.pos.distanceTo(rig.mouth); slow(dt); want.look = look.lerp(o.pos, Math.min(1, dt * 12)); want.pupil = 1; want.fins = 0.9;
        if (belly() >= BELLY) { denied += dt; want.look = d < 0.5 ? a.copy(rig.pos).add(V(Math.cos(t * 1.4) > 0 ? 2 : -2, rig.head.y, 1)).clone() : look; want.smile = 0.5; want.fins = -0.1; if (denied > 1.2 && d < 0.5 && !hint.busy) { denied = -4; snd.say('murmur'); hint.flash('Full For Now. More Later!'); } break; }
        want.reach = d < 0.75 + rig.size * 0.5 ? reach.copy(o.pos) : null; if (!want.reach) attend(); want.mouth = d < 0.22 + rig.size * 0.25 ? 1 : 0; want.wag = 0.9; want.wagSpeed = 12; if (t > 0.8 && !tapT) { tapT = 1; snd.play('sniff', { at: rig.mouth }); } faceTo(o.pos, dt, 3);
        home(dest); a.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)); const push = want.reach ? clamp(rig.short * 3, -0.8, 1) * rig.size : 0, nx = rig.pos.x + a.x * push * dt * 2 - dest.x, nz = rig.pos.z + a.z * push * dt * 2 - dest.z; if (Math.hypot(nx, nz) < (big() ? 0.7 : 0.17)) { rig.vel.x += (a.x * push - rig.vel.x) * Math.min(1, dt * 8); rig.vel.z += (a.z * push - rig.vel.z) * Math.min(1, dt * 8); }
        if (d < 0.085 + rig.size * 0.16) { tapT = 0; bite(o); } break;
      }
      case 'eat': eating(dt); break;
      case 'grow': growing(dt); break;
      case 'chase': {
        want.look = look.lerp(orb.pos, Math.min(1, dt * 14)); want.sit = want.lie = want.pitch = want.curl = want.headRoll = 0; want.fins = 0.5; want.pupil = 1; want.lids = 1.1; want.wag = 0.5; want.neck = 0.2; if (orb.state !== 'free' && orb.state !== 'hover') { set('return'); break; }
        if (big() && orb.pos.z > player.head.z - 0.9 && Math.hypot(orb.pos.x - rig.pos.x, orb.pos.z - rig.pos.z) > 0.8) { slow(dt); faceTo(orb.pos, dt, 2); want.reach = null; want.headRoll = 0.3; if (t > 3) { orb.state = 'home'; orb.t = 0; set('return'); } break; } // a big one never charges past you: it waits for the orb to float back
        const v = orb.vel, r = 0.14 + rig.size * 0.2, d = orb.pos.distanceTo(rig.mouth), T = clamp(a.copy(orb.pos).sub(rig.pos).setY(0).length() / (2.4 + rig.size), 0, 1.4); want.mouth = d < 0.5 + rig.size * 0.4 ? 1 : 0.15; want.reach = d < 0.5 + rig.size * 0.6 && !jump ? reach.copy(orb.pos) : null;
        if (d < r) { orb.state = 'mouth'; orb.vel.set(0, 0, 0); set('carry'); snd.play('catch', { at: orb.pos }); want.mouth = 0.45; motes.puff(orb.pos, { n: 16, color: 0xffa050, speed: 0.5 }); if (jump) { joy = 1; hint.flash('Air Catch!'); } break; }
        if (jump) break; b.copy(orb.pos).addScaledVector(v, T).setY(0); a.copy(b).sub(rig.pos).setY(0); const ahead = rig.anatomy.mouth.z * rig.size, flat = Math.hypot(orb.pos.x - rig.pos.x, orb.pos.z - rig.pos.z); // run so that the mouth, not the feet, gets there
        const my = rig.pos.y + rig.anatomy.mouth.y * rig.size; if (!onDais() && t > 0.5 && v.y < 0.6 && orb.pos.y > my + 0.12 && orb.pos.y < my + 1.1 + rig.size * 0.5 && flat < ahead + 0.9 && flat > ahead * 0.4 && faceTo(orb.pos, 0) < 0.6) { c.copy(orb.pos).addScaledVector(v, 0.4).sub(rig.pos).setY(0); const L = Math.max(0.1, c.length() - ahead); c.setLength(L).add(rig.pos).setY(0); leap(c, clamp((orb.pos.y - my) / (0.5 + rig.size * 0.7), 0.15, 1.6)); break; }
        const L = a.length(); if (L > ahead) a.setLength(L - ahead * 0.92); else a.setLength(0.02); b.copy(rig.pos).add(a).setY(0); const th = Math.hypot(b.x, b.z + 2.5); if (th > 6) { b.x *= 6 / th; b.z = (b.z + 2.5) * 6 / th - 2.5; } if (go(b, 2.6 + rig.size * 1.8, dt, 0.05)) faceTo(orb.pos, dt, 6); break;
      }
      case 'carry': { // bring it back and offer it
        want.mouth = 0.45; want.fins = 0.9; want.wag = 1; want.wagSpeed = 13; want.reach = null; want.look = look.lerp(player.head, Math.min(1, dt * 5)); if (orb.state !== 'mouth') { set('home'); act = null; break; } if (go(home(dest), 1.8 + rig.size * 1.6, dt, big() ? 0.15 : 0.08) && faceTo(player.head, dt, 5) < 0.3) { set('offer'); snd.say('proud'); data.fetches++; if (data.dayFetch < 8) { data.dayFetch++; points(1); } save(); hint.done('orb'); joy = Math.min(1, joy + 0.3); } break; }
      case 'offer': { slow(dt); attend(); want.mouth = 0.45; want.look = look.lerp(player.head, dt * 5); want.sit = data.stage < 4 ? 1 : 0; if (orb.state !== 'mouth') { want.mouth = 0; rig.pose({ pitch: 0.35, wag: 1.2, wagSpeed: 14, fins: 1, pupil: 1, neck: -0.4 }); set('ready'); break; } if (t > 1.3) { orb.state = 'hover'; orb.t = 0; orb.at = V(clamp(rig.mouth.x, -0.2, 0.2), eye() - 0.42, -0.42); snd.play('drop', { at: orb.pos }); want.mouth = 0; rig.pose({ pitch: 0.35, wag: 1.2, wagSpeed: 14, fins: 1, pupil: 1, neck: -0.4 }); set('ready'); } break; }
      case 'ready': { slow(dt); want.look = look.lerp(orb.pos, dt * 12); faceTo(player.head, dt, 3); if (touch) { set('petted'); rig.pose({}); } else if (food) { set('food'); rig.pose({}); } else if (t > 9 || orb.state === 'rest') { rig.pose({}); set('home'); act = null; } break; }
    }
    if (orb.state === 'held' && calm && state === 'home') { want.look = look.lerp(orb.pos, Math.min(1, dt * 10)); want.pupil = 1; want.fins = 0.9; want.wag = 1; want.wagSpeed = 12; if (!act || !act.watch) { rig.pose({ pitch: 0.3, neck: -0.4, wag: 1, wagSpeed: 13, fins: 0.9, pupil: 1 }); act = { name: 'watch', watch: true, d: [30, 30], len: 30, on() {}, at: orb.pos }; actT = 30; } } else if (act?.watch && orb.state !== 'held') { act = null; if (state === 'home') rig.pose({}); }
    if (state !== 'food') denied = Math.min(denied, 0), tapT = 0;
    move(dt);
  }
  function greet() { snd.say('happy'); rig.pose({ wag: 1.3, wagSpeed: 15, fins: 1, pupil: 1, smile: 0.4 }); joy = 0.8; act = { name: 'hi', d: [2, 2], len: 2.2, on() {} }; actT = 2.2; const n = Date.now() - data.seen; data.seen = Date.now();
    if (data.day !== day()) { const gone = Math.floor(n / 864e5); data.day = day(); data.days++; data.dayPet = data.dayFetch = 0; data.points += 4 * gain; save(); snd.play('gift', { at: rig.head }); const gifts = gone >= 3 ? 3 : 1; for (let i = 0; i < gifts; i++) setTimeout(() => things.shed(rig.head.clone().add(V(0, 0.1, 0)), [FOOD.gold, FOOD.blue, FOOD.pink][Math.random() * 3 | 0]), 700 + i * 450); hint.flash(gone >= 3 ? 'Xeno Saved You Some Gifts!' : 'Xeno Brought You A Gift!'); } save(); }
  things.onThrow = (o, sp) => { if (o.kind !== 'orb' || !['home', 'ready', 'petted', 'offer', 'return', 'nap'].includes(state)) return; if (sp > 0.9) { rig.pose({}); set('chase'); still = 0; snd.say('excited'); act = null; } else { o.state = 'hover'; o.t = 0; o.at = o.pos.clone().clampLength(0, 1.2); } };
  things.onTake = () => {};
  return { update, home, progress: () => progress(data), get state() { return state; }, get joy() { return joy; }, set, day, points, snapSize() { sizeNow = sizeOf(data); rig.size = sizeNow; },
    arrive(how) { if (how === 'hatch') { rig.pos.set(0, dais.height, dais.z); rig.yaw = 0; rig.pose({ lids: 0, sit: 1 }); rig.snap(); act = null; look.set(0, dais.height, 0.5); set('hatch'); } else { rig.pos.copy(NEST).setY(NEST_Y); if (data.stage >= 3) rig.pos.set(-0.7, 0, -4.8); rig.yaw = 0.7; rig.pose({ lie: 1, curl: 0.9, lids: 0 }); rig.snap(); act = null; set('sleep'); } } };
}
export const fresh = () => ({ born: 0, points: 0, stage: 1, crystals: 0, belly: 0, bellyAt: Date.now(), meals: [], fav: ZONES[Math.random() * ZONES.length | 0], favFound: false, fetches: 0, day: '', days: 0, dayPet: 0, dayFetch: 0, seen: Date.now() });
