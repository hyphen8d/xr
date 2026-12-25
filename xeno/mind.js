// Xeno: what the creature decides to do. It lives by a few wishes, strongest first: grow when it's ready, catch the orb,
// eat, enjoy being stroked, and otherwise be itself: look at you, sit, sniff around, ask to play, nap.
// It never gets ill, hungry, angry or sad for long: it asks for light when it wants to play, and time away only makes it happier to see you.
//   const mind = createMind({ rig, things, motes, snd, U, data, player, dais, ... })
//   mind.games = [ribbon, wand]   toys with a game of their own: { ready(), begin(), run(dt, kit), drop(), prey, item, soon }   soon: don't walk home first
//   mind.update(dt, time, hands)   mind.state   mind.arrive('hatch' | 'wake')   mind.home()
import * as THREE from 'three';
import { FOOD } from './things.js';
import { DAYS, PER_CRYSTAL, SPEED, TOP, careFor, power, progress, ready, restless, trusts, useLight } from './care.js';
import { createBud } from './bud.js';
import { createDig } from './dig.js';
import { createHeart } from './heart.js';
import { createMeal } from './meal.js';
import { createPlea } from './plea.js';
import { NEST as BED, PAWS } from './nest.js';
import { PETS, createTouch } from './touch.js';
import { RANK } from './hint.js';
import { createManners } from './manners.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = THREE.MathUtils.clamp, R = (a, b) => a + Math.random() * (b - a);
export const STAGES = [ // counted days to reach it (care.js), body age, size at the start and at the end of the stage (metres per body unit)
  { name: 'Hatchling', at: DAYS[0], age: 0, size: [0.3, 0.37] }, { name: 'Cub', at: DAYS[1], age: 0.33, size: [0.46, 0.58] }, { name: 'Prowler', at: DAYS[2], age: 0.68, size: [0.78, 0.9] }, { name: 'Titan', at: DAYS[3], age: 1, size: [1.4, 1.75] }];
const NEST_Y = BED.y + 0.01; // the floor of its bowl
export const NEST = V(BED.x, 0, BED.z);
const spots = (stage, vr) => ['top', 'cheek', 'fin', stage < (vr ? 3 : 4) ? 'back' : 'chin']; // where its favorite spot can be (in the headset a big one's back is out of reach): big enough to find, also with a finger on a screen. Another one every day (heart.js)
export const sizeOf = (d) => { const s = STAGES[d.stage - 1].size; return s[0] + (s[1] - s[0]) * progress(d); };

const CUDDLE = 8; // seconds of stroking, all together, that make a long cuddle
export function createMind({ rig, things, motes, snd, U, data, save, player, ground, dais, hint, buzz, bodyFor, onStage, quick = false, tell = () => {}, wish = () => null }) {
  const touches = createTouch({ rig, snd, motes, buzz }), want = rig.want, a = V(), b = V(), c = V(), look = V(0, 1, 0), reach = V(), dest = V(); let state = 'off', t = 0, joy = 0, still = 0, act = null, actT = 2, jump = null, target = null, touch = 0, stroke = 0, zone = null, zoneT = 0, growT = 0, sizeNow = sizeOf(data), hat = null, sinceTouch = 99, petted = 0, warmTo = null, callT = 20, outT = 0, outRest = 0, restT = 0, lap = 0, trail = 0, find = false, hiT = 0, posing = false, brush = 0, show = null, shown = 0, showNext = null, flow = null, loose = 0, looseOf = 0, proud = 0, lit = data.light?.left || 0, litOf = data.light?.food, turnV = 0, turned = false, turnTo = false, lost = 0, recent = [], games = [], game = null, kite = 0, lifted = 0, asks = false, lead = 0, toyWas = false; const col = new THREE.Color(0x4dffd2), base = new THREE.Color(0x35f5cc);
  const big = () => data.stage >= 3, set = (s) => { state = s; t = 0; }, eye = () => player.eye;
  const home = (o = V()) => big() ? o.set(0, 0, -(0.5 + (rig.anatomy.mouth.z + 0.1) * rig.size) + (player.vr ? clamp((eye() - 1.1) * 0.5, 0, 0.27) : 0)) : o.set(0, dais.height, dais.z + (player.vr ? 0.13 : 0.02)); // in the headset his arm has to reach it: a small one sits nearer, and a big one steps closer the higher it lifts its head
  const faceTo = (p, dt, rate = 4) => { const y = Math.atan2(p.x - rig.pos.x, p.z - rig.pos.z), d = THREE.MathUtils.euclideanModulo(y - rig.yaw + Math.PI, 2 * Math.PI) - Math.PI; if (dt) { turnV += (clamp(d * 5.5, -rate, rate) - turnV) * (1 - Math.exp(-dt * 13)); turned = true; rig.yaw += turnV * dt; } return Math.abs(d); };
  const slow = (dt) => rig.vel.multiplyScalar(Math.exp(-dt * 10));
  const care = () => { // he petted it or played with it: does today count now?
    const was = sizeOf(data), done = careFor(data, quick); save(); if (!done) return; snd.play('unlock', { at: rig.head }); motes.puff(rig.head, { n: 40, color: col, speed: 0.7, size: 0.024, spread: 0.12 });
    hint.flash(`Day ${data.together} Together`, restless(data) ? 'Something Is Changing. Come Back Tomorrow!' : data.stage < TOP && sizeOf(data) > was ? 'Xeno Grew A Little.' : '', { rank: RANK.day }); if (trusts(data, 'come')) hint.want('come');
  };
  const boost = () => power(data) === 'fast' ? SPEED : 1, floaty = () => power(data) === 'float';
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  // glow colour: a blend of its last meals
  function tint() { base.set(0x35f5cc); let r = base.r * 1.6, g = base.g * 1.6, bl = base.b * 1.6, w = 1.6; data.meals.forEach((m, i) => { const k = 0.12 + 0.2 * (i + 1) / data.meals.length; c.fromArray(new THREE.Color(FOOD[m]).toArray()); r += c.x * k; g += c.y * k; bl += c.z * k; w += k; }); base.setRGB(r / w, g / w, bl / w); const h = {}; base.getHSL(h); base.setHSL(h.h, Math.max(0.85, h.s), clamp(h.l, 0.5, 0.62)); } // light in its body covers this with its own color (update)
  tint(); col.copy(base); const bud = createBud({ rig, gem: things.gem }), glow = new THREE.Color(), tone = new THREE.Color(); const regrow = () => bud.set((data.bud || 0) / PER_CRYSTAL, FOOD[data.budOf]); regrow(); const heart = createHeart({ data, day, rig, things, motes }), fits = () => { const l = spots(data.stage, player.vr); if (data.born && (!PETS.includes(data.fav) || (player.vr && big() && data.fav === 'back'))) { data.fav = l[Math.random() * l.length | 0]; data.favFound = false; } }; fits(); // a save can hold a spot that no longer counts

  // ---- getting around: walk or run to a spot; hop on and off the dais
  function leap(to, up = 0.35, wait = 0.15) { jump = { to: to.clone(), up, wait, run: wait < 0.1, t: 0 }; } // first a crouch, then off it goes
  function launch() { const to = jump.to, g = 5.5, dy = to.y - rig.pos.y, h = Math.max(0.06, jump.up * (0.5 + rig.size * 0.7) + Math.max(0, dy)), vy = Math.sqrt(2 * g * h), T = vy / g + Math.sqrt(Math.max(0.01, 2 * (h - dy) / g)); Object.assign(jump, { g, T, wait: 0 }); rig.vel.set((to.x - rig.pos.x) / T, 0, (to.z - rig.pos.z) / T); rig.vy = vy; rig.air = true; snd.play('hop', { at: rig.pos, power: clamp(rig.size, 0.2, 1) }); }
  const thud = (v) => rig.bump(-clamp(v / rig.size * 0.4, 1, 2.8)); // knees give, then push back up
  const land = () => { jump = null; rig.perch = null; rig.air = false; rig.vy = 0; rig.vel.set(0, 0, 0); }; // forget a leap that was cut short
  const free = (p, m) => !things.solids.list().some(s => Math.hypot(p.x - s.x, p.z - s.z) < s.r + rig.size * m); // room to land?
  const onDais = () => rig.pos.y > 0.05 && Math.hypot(rig.pos.x, rig.pos.z - dais.z) < dais.r + 0.1;
  function around(to, ox, oz, r) { // if the straight way passes too close to (ox, oz), turn 'to' into a spot beside it
    const x = to.x - rig.pos.x, z = to.z - rig.pos.z, l = Math.hypot(x, z) || 1, px = rig.pos.x - ox, pz = rig.pos.z - oz, along = -(px * x + pz * z) / l, off = (px * z - pz * x) / l; if (along < 0 || along > l || Math.abs(off) > r) return false;
    const s = off >= 0 ? 1 : -1; to.set(ox + z / l * s * r * 1.3, 0, oz - x / l * s * r * 1.3); return true;
  }
  // the nest has a raised rim: small ones hop over its low side, facing the dais, and everyone walks round it
  const RIM = PAWS.stand, wide = () => big() ? Math.min(2.4, RIM + rig.size * 0.58) : RIM + rig.size * 0.35, gate = V(Math.cos(BED.angle), 0, Math.sin(BED.angle)), nestD = (p) => Math.hypot(p.x - NEST.x, p.z - NEST.z), inNest = () => !big() && nestD(rig.pos) < PAWS.edge, lip = V();
  function pastRim(to, speed, dt) { // true while it is busy getting in or out
    const into = nestD(to) < PAWS.edge, inside = inNest(); if (big() || into === inside || onDais()) return false;
    lip.copy(NEST).addScaledVector(gate, inside ? 0.25 : RIM + 0.2); const d = Math.hypot(lip.x - rig.pos.x, lip.z - rig.pos.z); if (d > 0.3 && !(inside && gate.dot(lip.copy(rig.pos).sub(NEST)) > 0.1)) { if (!inside) return false; }
    lip.copy(NEST).addScaledVector(gate, inside ? RIM + 0.15 : 0.2); lip.y = inside ? 0 : NEST_Y; if (faceTo(lip, dt, 7) < 0.4) leap(lip, BED.high + 0.08); slow(dt); return true;
  }
  const bed = { y: NEST_Y }; // a big one only sleeps in it: rig.perch keeps it there, and once it is up it jumps out over the low side
  const rise = () => { if (rig.perch !== bed || jump || state === 'sleep' || state === 'waking') return; rig.perch = null; leap(lip.copy(NEST).addScaledVector(gate, wide() + 0.1), BED.high + 0.1, 0.1); };
  let mover = null, asideT = 0;
  function passing(m, dt) { // a station on its way (stations.js): it watches, and hops aside when one comes close
    mover = m; asideT -= dt; if (!m || asideT > 0 || state !== 'home' || jump || touch || act?.to || rig.air) return; const x = rig.pos.x - m.x, z = rig.pos.z - m.z, d = Math.hypot(x, z) || 1, through = d < m.r + rig.size * 0.45; if (act?.hold && !through) return; if (d > m.r + (big() ? 0.3 : 0.55) + rig.size * 0.6) return;
    const on = onDais(), side = 0.12 + rig.size * 0.12; b.set(rig.pos.x + x / d * side, rig.pos.y, rig.pos.z + z / d * side); if (on) { const q = Math.hypot(b.x, b.z - dais.z), k = 0.24; if (q > k) { b.x *= k / q; b.z = dais.z + (b.z - dais.z) * k / q; } } else if (!free(b, 0.5)) return;
    if (act?.hold && manners.five) { manners.five.owed = true; act = null; } asideT = 3; leap(b, 0.12, 0.08); snd.say('curious');
  }
  const jolt = () => { if (state === 'home' && !jump && !rig.air) { rig.bump(-1.1); want.fins = 1; } }; // the Maker came down with a thump
  // it has been trying to get somewhere and doesn't move: step aside for a moment, then try again. snag counts how often, until it gets away
  const turn = V(), past = V(), goal = V(), side = V(); let best = 0, bestT = 0, pastT = 0, snag = 0, asideFor = 0;
  function snagged(to, dt) {
    if (goal.distanceTo(to) > 0.8 && asideFor <= 0) { snag = 0; asideFor = 0; } goal.copy(to); if (pastT <= 0 || rig.pos.distanceTo(past) > 0.25) { if (pastT > 0 && asideFor <= 0) snag = 0; past.copy(rig.pos); pastT = 1.3; } else if ((pastT -= dt) <= 0 && !rig.perch) { snag++; asideFor = 0.8; const q = Math.atan2(to.x - rig.pos.x, to.z - rig.pos.z) + (snag % 2 ? 1.9 : -1.9); side.set(Math.sin(q), 0, Math.cos(q)); } asideFor -= dt; return asideFor > 0;
  }
  function go(to, speed, dt, stop = 0.06) { // returns true once there
    if (jump) return false; const nd = nestD(to), deep = !big() && nd < PAWS.edge; if (deep !== inNest()) { if (pastRim(to, speed, dt)) return false; if (deep) { to = lip.copy(NEST).addScaledVector(gate, RIM + 0.2); stop = Math.min(stop, 0.2); } } else if (!deep && nd < wide()) to = lip.copy(to).sub(NEST).setY(0).setLength(wide() + 0.03).add(NEST).setY(to.y);
    a.copy(to).sub(rig.pos).setY(0); const d = a.length();
    if (Math.abs(to.y - rig.pos.y) > 0.05 || (onDais() && Math.hypot(to.x, to.z - dais.z) > dais.r)) { // up or down a level
      if (onDais()) { a.normalize(); if (a.z > -0.2) a.set(Math.sign(a.x || 1), 0, -0.4).normalize(); for (const q of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) { const s = Math.sin(q), k = Math.cos(q); b.set(a.x * k - a.z * s, 0, a.z * k + a.x * s).multiplyScalar(dais.r + 0.35 + rig.size * 0.7).add(rig.pos).setY(0); b.z = Math.min(b.z, -1.1); if (free(b, 0.95)) break; } if (faceTo(b, dt, 7) < 0.6) leap(b, 0.2); slow(dt); return false; }
      if (rig.pos.z > dais.z + 0.35) { const side = Math.sign(rig.pos.x) || 1; b.set(side * 1.3, 0, rig.pos.z > 0.1 && Math.abs(rig.pos.x) < 0.95 ? rig.pos.z : dais.z - 0.2); const v = speed; if (faceTo(b, dt, 7) < 1) { rig.vel.x += (Math.sin(rig.yaw) * v - rig.vel.x) * Math.min(1, dt * 6); rig.vel.z += (Math.cos(rig.yaw) * v - rig.vel.z) * Math.min(1, dt * 6); } else slow(dt); return false; } // hop up from the side, not through the player
      if (d < dais.r + 0.55 + rig.size * 0.7) { slow(dt); if (faceTo(to, dt, 7) < 0.5) leap(to, 0.3); return false; }
    } else if (d < stop) { slow(dt); return true; }
    // go around the player and the dais, never through them
    const off = snagged(to, dt), long = things.solids.round(rig.pos, to, 0.16 + rig.size * 0.36, turn), next = long ? turn : to, way = around(a.copy(next), player.head.x, player.head.z, rig.size * (big() ? 0.9 : 0.6) + 0.62) || (dais.height > 0.05 && !onDais() && Math.hypot(next.x, next.z - dais.z) > dais.r && around(a.copy(next), 0, dais.z, dais.r + 0.12 + rig.size * 0.45)) || (!inNest() && around(a.copy(next), NEST.x, NEST.z, big() ? wide() * 0.97 : RIM * 0.8 + rig.size * 0.3)) || things.solids.list().some(s => Math.hypot(s.x - player.head.x, s.z - player.head.z) > 0.75 && !s.long && around(a.copy(next), s.x, s.z, Math.min(s.r + 0.06 + rig.size * 0.4, Math.max(s.r * 0.7, Math.hypot(next.x - s.x, next.z - s.z) - 0.02)))); if (!way) a.copy(next); if (off) a.copy(rig.pos).add(side); a.sub(rig.pos).setY(0).normalize();
    b.copy(rig.pos).add(a); const err = faceTo(b, dt, 6.5), v = speed * clamp(1.25 - err, 0.12, 1) * clamp(d / (0.25 + rig.size * 0.35), 0.25, 1); c.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)).multiplyScalar(v); rig.vel.x += (c.x - rig.vel.x) * Math.min(1, dt * 6); rig.vel.z += (c.z - rig.vel.z) * Math.min(1, dt * 6); return false;
  }
  function move(dt) {
    if (jump?.float) drift(dt); else if (jump?.wait > 0) { rig.press = true; if (!jump.run) slow(dt); else { rig.pos.x += rig.vel.x * dt; rig.pos.z += rig.vel.z * dt; } if ((jump.wait -= dt) <= 0) launch(); return; } else if (jump) { jump.t += dt; rig.vy -= jump.g * dt; rig.pos.addScaledVector(rig.vel, dt); rig.pos.y += rig.vy * dt; if (jump.t >= jump.T || (rig.vy < 0 && rig.pos.y <= jump.to.y)) { rig.pos.y = jump.to.y; thud(-rig.vy); rig.air = false; rig.vy = 0; jump = null; snd.play('land', { at: rig.pos, power: clamp(rig.size, 0.15, 1) }); rig.vel.multiplyScalar(0.3); } return; }
    else { rig.pos.x += rig.vel.x * dt; rig.pos.z += rig.vel.z * dt; } const x = rig.pos.x, z = rig.pos.z + 2.5, d = Math.hypot(x, z), lim = 6.4 - rig.size; if (d > lim) { rig.pos.x = x / d * lim; rig.pos.z = z / d * lim - 2.5; } if (jump) return;
    if (!big() && !onDais()) { const n = nestD(rig.pos), k = n < PAWS.edge ? Math.min(n, PAWS.inside) : Math.max(n, PAWS.outside); if (k !== n && n > 0.01) { rig.pos.x = NEST.x + (rig.pos.x - NEST.x) * k / n; rig.pos.z = NEST.z + (rig.pos.z - NEST.z) * k / n; } } // the rim is solid
    if (big() && !rig.perch) { const n = nestD(rig.pos), k = wide(); if (n < k && n > 0.01) { const m = Math.min(1, dt * 14) * (k - n) / n; rig.pos.x += (rig.pos.x - NEST.x) * m; rig.pos.z += (rig.pos.z - NEST.z) * m; } } // and a big one keeps its paws off it
    if (!onDais() || big()) rig.pos.y += ((rig.perch ? rig.perch.y : inNest() ? NEST_Y : 0) - rig.pos.y) * Math.min(1, dt * 8); else rig.pos.y = dais.height;
    if (!onDais() && rig.vel.lengthSq() > 0.01) things.solids.body(rig, dt, player.head, !big() && !inNest());
  }

  // ---- being stroked
  function feel(dt, hands) {
    touch = 0; stroke = 0; let found = null, at = null; for (const v of U.uTouch.value) v.w *= Math.exp(-dt * 5);
    for (const h of hands) {
      if (!h.on || h.holding) continue; let best = 9, zn = null; for (const p of h.points) { let n = null, m = 9; for (const B of rig.balls) { const d = p.distanceTo(B.p) - B.r; if (d < m) { m = d; n = B; } } if (n && PETS.includes(n.zone) && m < best) { best = m; zn = n; } }
      if (best > 0.05) { h.on2 = false; continue; } if (!h.on2) { h.on2 = true; buzz(h, 0.35, 25); }
      const sp = h.vel.length(), k = clamp((sp - 0.03) / 0.25, 0, 1) * clamp(1.6 - sp / 2.2, 0, 1); touch = Math.max(touch, 1); if (k >= stroke) { stroke = k; found = zn.zone; at = h; }
      const u = U.uTouch.value[h.i]; u.set(h.palm.x, h.palm.y, h.palm.z, Math.max(u.w, 0.35 + 0.65 * k));
      h.purr = (h.purr || 0) - dt; if (k > 0.15 && h.purr < 0) { h.purr = 0.09; buzz(h, (0.1 + joy * 0.25) * (0.6 + rig.size * 0.3), 45); }
    }
    if (touch) { sinceTouch = 0; zone = found || zone; look.lerp(player.head, Math.min(1, dt * 4)); } else sinceTouch += dt;
    if (stroke > 0.1) {
      const fav = zone === data.fav || (data.fav === 'top' && zone === 'nose'); joy = Math.min(1, joy + dt * stroke * (fav ? 0.7 : 0.3)); petted += dt * stroke; const sparks = fav && heart.open; if (sparks) heart.pet(dt, stroke, at.palm); else heart.seek(dt); zoneT = fav ? zoneT + dt : 0; snd.pet(stroke);
      if (!sparks && Math.random() < dt * (fav ? 16 : 5) * stroke) motes.puff(at.palm, { n: 1, color: fav ? 0xffd37a : col, speed: 0.12, size: fav ? 0.022 : 0.015, life: 1.3, up: 0.3 });
      tell('stroke', { zone, dt }); if (fav && zoneT > 1.5 && !data.favFound) { data.favFound = true; save(); snd.play('unlock', { at: rig.head }); snd.say('love'); motes.puff(rig.head, { n: 40, color: 0xffd37a, speed: 0.6, size: 0.024, spread: 0.1 }); hint.flash('You Found Its Favorite Spot!', sparks ? 'Keep Petting It There.' : ''); }
      if (petted > CUDDLE) { petted = 0; if (data.dayPet < 6) { data.dayPet++; care(); } save(); tell('cuddle'); if (Math.random() < 0.6) snd.say(Math.random() < 0.5 ? 'love' : 'murmur'); hint.done('pet'); }
    }
  }
  const pleased = (dt) => { // melt into the hand: touch.js knows how, spot by spot
    let h = null; for (const x of player.hands) if (x.on && (!h || x.palm.distanceTo(rig.head) < h.palm.distanceTo(rig.head))) h = x; touches.react(dt, { zone, stroke, joy, hand: h, player, fav: zone === data.fav && data.favFound && stroke > 0.1 }); };

  // ---- meals
  const nearestFood = () => { let best = null, d = 99; for (const o of things.items) if (o.kind === 'fruit' && o.state === 'held') { const k = o.pos.distanceTo(rig.mouth); if (k < d) { d = k; best = o; } } return best; };
  const meal = createMeal({ rig, things, motes, snd, U, data, player, buzz });
  function bite(o) { rig.pose({}); meal.begin(o); set('eat'); }
  function eating(dt) {
    slow(dt); want.look = look; look.lerp(player.head, dt * 3); const done = meal.run(dt); if (meal.turn) { a.copy(player.head).sub(rig.pos).applyAxisAngle(UP, meal.turn).add(rig.pos); faceTo(a, dt, 2.2); }
    if (done) { data.meals.push(meal.food); if (data.meals.length > 10) data.meals.shift(); data.light = { food: meal.food, left: 1 }; lit = 1; U.uLit.value.set(1, 1, 0); litOf = meal.food; tint(); joy = Math.min(1, joy + 0.35); hint.done('feed'); hint.want(meal.food); save(); showOff(); }
  }

  // ---- light: a quick show of the new power, and the crystal when it is used up
  const plea = createPlea({ rig, bud, things, motes, snd, player });
  function showOff() {
    act = null; rig.pose({ fins: 1, pupil: 1, wag: 1 }); if (floaty()) { set('home'); snd.say('surprised'); float(0.9); } else if (boost() > 1) { lap = 0; snd.say('excited'); set('zoom'); } else set('home');
  }
  const LOOSE = 1.1; // seconds a full crystal stays on, while the tail winds up
  function burn() { const f = useLight(data); if (!f) return; if (flow) arrive(); if (f.full) things.coming = 1; flow = { t: 0, ...f }; data.budOf = f.food; U.uWaveColor.value.set(FOOD[f.food]); snd.play('glow', { at: rig.pos }); }
  function arrive() { // the light reaches the tip of its tail: the crystal grows, or gets flicked loose when it is full
    const f = flow; flow = null; U.uWave.value.set(9, 0); bud.set(f.full ? 1 : data.bud / PER_CRYSTAL, FOOD[f.food]); bud.pulse(); motes.puff(bud.pos(a), { n: 14, color: FOOD[f.food], speed: 0.25, size: 0.018 }); snd.play('crystalGet', { at: bud.pos(a) }); proud = 1.6; if (f.full) { loose = LOOSE; looseOf = FOOD[f.food]; }
  }
  function flowing(dt) { // a band of light runs from its nose to the tip of its tail, held up for him to see, and the body behind it goes dimmer
    if (flow) { flow.t += dt / 1.0; const k = Math.min(1, flow.t), A = rig.anatomy; U.uWave.value.set(THREE.MathUtils.lerp(A.muz.z, A.bud.z, k * k * (3 - 2 * k)), 1 + 1.6 * Math.min(1, (1 - k) * 6, k * 6)); if (k >= 1) arrive(); }
    if (heart.update(dt)) { heart.give(); save(); snd.play('unlock', { at: heart.pos }); snd.say('love'); for (const h of player.hands) buzz(h, 0.4, 60); }
    if (loose > 0 && (loose -= dt) <= 0) { things.coming = 0; things.shed(bud.pos(V()), looseOf, bud.size); bud.set(0); regrow(); tell('grown'); snd.say('proud'); for (const h of player.hands) buzz(h, 0.4, 60); }
    proud = Math.max(0, proud - dt); const asleep = state === 'sleep' || state === 'waking' || state === 'nap' || state === 'doze' || state === 'grow' || act?.name === 'tail';
    rig.add.show = flow || loose > 0 || proud > 0 ? 1 : data.bud && !asleep ? 0.7 : 0; rig.add.whip = loose > 0 ? (loose > LOOSE * 0.3 ? -1 : 1.6) : 0; // back it goes, then a flick
    const left = data.light?.left || 0, L = U.uLit.value; // the body fills from the mouth when it eats, and dims from the nose when light leaves
    if (meal.on) { if (meal.full) { lit = meal.full; litOf = meal.food; L.set(0, 0, 0); } else { lit -= lit * Math.min(1, dt * 1.5); L.set(lit, lit, 0); } } /* what was left of the last light makes room for the new */ else if (flow) { L.x = left + 1 / PER_CRYSTAL; L.y = left; L.z = U.uWave.value.x; } else L.set(lit, lit, 0); if (litOf) U.uLitColor.value.set(FOOD[litOf]);
    if (!meal.on) lit += (left - lit) * Math.min(1, dt * 2); if (data.light && !meal.full) litOf = data.light.food; bud.update(dt);
  }
  // ---- floating: it swims slowly up through the air, after the orb if there is one, and drifts down again
  function float(up) { jump = { float: true, t: 0, up }; rig.vy = up; rig.air = true; snd.play('hop', { at: rig.pos, power: clamp(rig.size, 0.2, 1) }); }
  function drift(dt) {
    const orb = things.orb, prey = state === 'game' ? game?.prey : state === 'chase' && orb.state === 'free' ? orb.pos : null, after = prey && jump.t < 4, v = rig.vel; jump.t += dt; let vy = jump.t < 0.6 && !after ? jump.up : -0.75;
    if (after) { a.copy(prey).sub(rig.mouth).multiplyScalar(2.4); const top = 2.8 + rig.size, l = Math.hypot(a.x, a.z); if (l > top) { a.x *= top / l; a.z *= top / l; } v.x += (a.x - v.x) * Math.min(1, dt * 4); v.z += (a.z - v.z) * Math.min(1, dt * 4); vy = clamp(a.y, -1.4, 2.2); faceTo(prey, dt, 5); } else { v.x *= Math.exp(-dt * 1.5); v.z *= Math.exp(-dt * 1.5); }
    const px = rig.pos.x - player.head.x, pz = rig.pos.z - player.head.z, gap = Math.hypot(px, pz) || 1, near = rig.size * (big() ? 0.9 : 0.6) + 0.5; if (gap < near) { const k = (v.x * px + v.z * pz) / gap; if (k < 0) { v.x -= k * px / gap; v.z -= k * pz / gap; } } // never into the player
    const high = 3.1 - rig.size * 1.2; vy = Math.min(vy, (high - rig.pos.y) * 3); rig.vy += (vy - rig.vy) * Math.min(1, dt * 4); rig.pos.addScaledVector(v, dt); rig.pos.y += rig.vy * dt; const f = big() ? 0 : ground(rig.pos.x, rig.pos.z); if (rig.pos.y > high) { rig.pos.y = high; rig.vy = Math.min(0, rig.vy); }
    if ((trail += dt) > 0.07) { trail = 0; motes.puff(rig.pos, { n: 2, color: FOOD.blue, speed: 0.15, size: 0.02, spread: 0.12 * rig.size }); }
    if (rig.pos.y < f - 0.1) rig.pos.y += (f - rig.pos.y) * Math.min(1, dt * 7); else if (jump.t > 0.3 && rig.vy < 0 && rig.pos.y <= f) { rig.pos.y = f; thud(-rig.vy); rig.air = false; rig.vy = 0; jump = null; v.multiplyScalar(0.3); snd.play('land', { at: rig.pos, power: clamp(rig.size, 0.15, 1) * 0.6 }); }
  }

  // ---- trust: it comes to an open hand held out and still
  function offered(dt, hands) {
    outRest -= dt; let best = null; if (trusts(data, 'come') && !touch) for (const h of hands) { if (!h.on || h.holding || h.near || h.vel.length() > 0.25) continue; const x = h.palm.x - player.head.x, z = h.palm.z - player.head.z; if (h.palm.y > (h.src ? player.head.y - clamp(0.5 + (eye() - 1.2) * 1.6, 0.5, 0.68) : 0) && Math.hypot(x, z) > 0.3 && z < 0.1) best = h; }
    outT = best ? outT + dt : 0; return best;
  }
  const handNear = (hands) => hands.some(h => h.on && rig.balls.some(B => h.palm.distanceTo(B.p) - B.r < 0.12 + rig.size * 0.2));

  // ---- growing up
  function growing(dt) {
    slow(dt); t += 0; const k = t / 3.4; want.look = null; want.lie = 1; want.curl = 0.8; want.lids = 0; want.fins = -0.6; want.wag = 0; want.neck = 0.5; U.uFlash.value = clamp((k - 0.3) / 0.55, 0, 1) ** 1.5; if (Math.random() < dt * 60) { a.set(R(-1, 1), R(0, 1.2), R(-1, 1)).multiplyScalar(rig.size).add(rig.pos); motes.puff(a, { n: 1, color: col, speed: 0.2, size: 0.03, up: 0.6 }); }
    if (k >= 1 && !growT) { growT = 0.001; data.stage++; save(); const B = bodyFor(data.stage); rig.wear(B.A, B.g); onStage(data.stage); want.curl = want.lie = 0; motes.puff(b.copy(rig.pos).setY(rig.pos.y + 0.6 * rig.size), { n: 90, color: col, speed: 1.6, size: 0.05, life: 1.8, spread: 0.3 }); for (const h of player.hands) buzz(h, 1, 300); }
    if (growT) { growT += dt; U.uFlash.value = Math.max(0, 1 - growT / 1.1); want.curl = want.lie = 0; want.lids = 1; want.fins = 1; want.neck = -0.4; want.mouth = growT > 0.7 && growT < 1.9 ? 1 : 0; want.look = look; if (growT > 0.7 && !hat) { hat = 1; snd.say('roar'); hint.flash(`Xeno Grew! Now A ${STAGES[data.stage - 1].name}`, '', { rank: RANK.grew }); } if (growT > 2.6) { growT = 0; hat = null; U.uFlash.value = 0; joy = 1; set('return'); } }
  }

  // ---- the little things it does by itself
  const manners = createManners({ rig, snd, motes, buzz, player, data, home, leap }), digging = createDig({ rig, things, motes, snd, data, day, save, player, move: { go, slow, faceTo, lend: manners.lend } });
  const dig = () => { act = null; set('dig'); digging.begin(); };
  const ACTS = { ...manners.acts,
    gaze: { d: [2.5, 5], on() { rig.pose({ fins: 0.3, sit: Math.random() < 0.5 && data.stage < 4 ? 1 : 0 }); } },
    around: { d: [2, 4], on() { rig.pose({ fins: 0.5, pupil: 0.35 }); act.at = V(R(-4, 4), R(0.8, 3), R(-6, -2)); act.next = R(0.8, 1.4); if (Math.random() < 0.4) snd.say('curious'); }, run(k) { if (k * act.len > act.next) { act.next += R(0.7, 1.4); act.at.set(R(-4, 4), R(0.5, 3), R(-6, -2)); want.headRoll = R(-0.15, 0.15); } } }, // a glance here, a glance there
    tilt: { d: [1.6, 2.6], on() { rig.pose({ headRoll: R(0, 1) < 0.5 ? 0.4 : -0.4, fins: 0.6, sit: data.stage < 4 ? 1 : 0, pupil: 0.8 }); snd.say('curious'); } },
    bow: { d: [1.8, 2.8], on() { rig.pose({ pitch: 0.42, wag: 1.1, wagSpeed: 13, fins: 0.9, pupil: 0.95, neck: -0.5 }); snd.say('excited'); act.at = things.orb.state === 'rest' ? things.orb.pos : null; act.back = true; hint.want('orb'); } },
    rest: { d: [5, 9], on() { rig.pose({ lie: 1, fins: 0, lids: 0.5, wag: 0.15, wagSpeed: 2 }); } },
    yawn: { d: [2.2, 2.6], on() { rig.pose({ neck: -0.3, lids: 0.1, fins: -0.4 }); snd.say('yawn'); }, run(k) { want.mouth = Math.sin(clamp(k * 1.3, 0, 1) * Math.PI); } },
shake: { d: [1.2, 1.2], on() { rig.pose({ lids: 0.15 }); snd.play('shake', { at: rig.head }); }, run(k) { want.wring = k < 0.75 ? Math.sin(k / 0.75 * Math.PI) ** 0.6 : 0; want.lids = k > 0.7 ? 1 : 0.15; want.fins = k > 0.8 ? 0.7 : 0; } },
    give: { d: [2.2, 2.2], on() { rig.pose({ pitch: 0.4, fins: 0.9, pupil: 1, wag: 1, wagSpeed: 12, neck: -0.2 }); snd.say('call'); }, run(k, act) { const o = things.waiting; act.at = k < 0.55 && o ? o.pos : player.head; if (k > 0.35 && !act.done) { act.done = true; things.nudge(); want.pitch = 0.1; want.headRoll = 0.25; } } }, // here, take it! It pushes the crystal closer
    beg: { d: [2.4, 3.4], on() { rig.pose({ sit: data.stage < 4 ? 1 : 0, fins: 0.1, pupil: 1, headRoll: 0.2, wag: 0.5 }); snd.say('call'); act.at = things.items.filter(o => o.kind === 'fruit')[Math.random() * 2 | 0].pos; act.back = true; hint.want('feed'); } },
    wish: { d: [3.6, 4.6], on() { rig.pose({ sit: data.stage < 4 ? 1 : 0, fins: 0.7, pupil: 1, headRoll: -0.2, wag: 0.6 }); snd.say('call'); act.looks = wish() || []; tell('asks'); }, run(k) { act.at = act.looks[Math.floor(k * 1.35 * act.looks.length)] || null; } }, // looks at what it wants, one thing after another, then at him
    wander: { d: [9, 9], on() { rig.pose({ fins: 0.4 }); act.to = V(); let n = 0; do act.to.set(R(-3.4, 3.4), 0, R(-5, -2.4)); while (!free(act.to, 0.5) && n++ < 20); act.sniff = 0; } },
    fidget: { d: [1.8, 2.6], on() { rig.pose({ fins: 0.9, pupil: 0.9, wag: 0.9, wagSpeed: 16 }); if (Math.random() < 0.5) snd.say('murmur'); }, run(k) { want.roll = Math.sin(k * 60) * 0.05; want.headRoll = Math.sin(k * 23) * 0.2; } }, // the day before it changes
  };
  const atPaw = () => player.hands.some(h => h.on && h.palm.distanceTo(manners.five.p) < manners.five.r + 0.12); // a hand on its way to the paw, not to its face
  function idle(dt) {
    actT -= dt; still += dt; const gift = things.waiting; if (gift) hint.want(gift.moss ? 'moss' : 'crystal'); if (digging.due(dt) && !gift && !act?.to && !act?.hold && !posing && sinceTouch > 3 && data.fetches && things.orb.state === 'rest' && !things.coming) { dig(); return; } if (gift && gift.wait > 7 * (1 + (gift.near || 0)) && (gift.near || 0) < 3 && act?.name !== 'give' && !act?.to && !act?.hold) { act = { name: 'give', ...ACTS.give }; actT = act.len = 2.2; act.on(act); } joy = Math.max(0, joy - dt * 0.05);
    if (gift && act?.near) { manners.five.owed = true; act = null; rig.pose({}); } // it would stand between him and the crystal: the high five comes after
    if (!act || actT <= 0) {
      const dim = !data.light, bored = things.orb.state === 'rest', pool = ['gaze', 'gaze', 'tilt', 'around', 'shake', 'wander', ...(dim && !gift ? ['beg'] : []), 'rest', ...(restless(data) ? ['fidget', 'fidget', 'fidget', 'fidget', 'fidget', 'fidget'] : []), ...(bored ? ['bow', 'bow'] : []), ...(wish() ? ['wish', 'wish'] : []), ...(still > 60 ? ['yawn', 'rest'] : []), ...manners.pool({ joy, still })].filter(n => !recent.includes(n) && !(gift && n === 'paw')); if (posing) { still = 0; pool.splice(0, 99, 'gaze', 'tilt', 'gaze'); } const name = manners.five.owed && !posing && !gift ? 'paw' : pool[Math.random() * pool.length | 0];
      recent.push(name); if (recent.length > 4) recent.shift(); act = { name, ...ACTS[name] }; actT = act.len = R(...act.d); act.on(act); if (still > 200) { set('nap'); rig.pose({}); snd.say('yawn'); return; }
    }
    if (act.walk) actT += dt; if (act.hold) { actT += dt; still = 0; if (!touch) brush = 0; hint.want('five'); } const k = 1 - actT / act.len, held = act.hold; act.run?.(k, act, dt); if (act.hit) hint.done('five'); if (jump) return;
    if (act.to) { // off to sniff at something, then back
      if (!act.sniff) { look.lerp(a.copy(act.to).setY(0.2), dt * 5); want.look = look; if (!act.half && Math.hypot(act.to.x - rig.pos.x, act.to.z - rig.pos.z) < 1.3 && !onDais()) act.half = 0.01; if (act.half && act.half < 1) { act.half += dt; slow(dt); want.look = look.copy(player.head); want.headRoll = 0.15; } else { want.headRoll = 0; if (go(act.to, 0.9 + rig.size * 0.6, dt, 0.2)) act.sniff = 0.01; } } // halfway it stops to check you're still there
      else { act.sniff += dt; slow(dt); want.neck = 1.1; want.look = look.set(rig.pos.x + Math.sin(rig.yaw) * rig.size * 2 + Math.sin(t * 5) * 0.2, 0, rig.pos.z + Math.cos(rig.yaw) * rig.size * 2).clone(); if (act.sniff > 0.3 && !act.s2) { act.s2 = 1; snd.play('sniff', { at: rig.mouth }); } if (act.sniff > 2) { actT = 0; if (trusts(data, 'find') && data.foundOn !== day()) { data.foundOn = day(); save(); find = true; snd.say('excited'); } } }
      if (actT <= 0) { act = null; actT = 0; set('return'); } return;
    }
    slow(dt); { const off = faceTo(player.head, 0); if (off > 0.38) turnTo = true; if (off < 0.06) turnTo = false; if (turnTo && !act.spin) faceTo(player.head, dt, 2.4); } const at = mover ? mover : act.at && !(act.back && k > 0.5) ? act.at : gift ? (t % 3.4 < 1.8 ? gift.pos : player.head) : hint.target && t % 5 < 1.6 ? hint.target.pos : player.head; look.lerp(at, Math.min(1, dt * 7)); want.look = look; if (act.free) want.reach = null; else attend(); if (!held && !act.cheer && touches.notice(dt, player.hands)) still = 0;
  }
  // big ones bring their head down to you
  function attend() { if (!big()) { want.reach = null; return; } const y = clamp(eye() - 0.22, 0.6, 1.68); want.reach = reach.set(rig.mouth.x, y, rig.mouth.z); want.drop = data.stage === 4 ? 0.16 : 0.05; }

  // ---- toys with a game of their own: what they may ask of Xeno
  const kit = { go, leap, home, float, faceTo, slow, thud, attend, big, boost, floaty, look, reach, jumping: () => !!jump, still: () => rig.vel.lengthSq() < 0.02, stage: () => data.stage, happy(k) { joy = Math.min(1, joy + k); },
    level: (p) => (!big() && nestD(p) < PAWS.edge ? NEST_Y : big() ? 0 : ground(p.x, p.z)), kite(k) { kite = k; }, // kite: hang this high in the air, on a string
    played(name, e) { if (!data.light) asks = true; data.fetches++; data.dayFetch++; if (data.light) hint.done(data.light.food); burn(); care(); joy = Math.min(1, joy + 0.3); tell(name, e); } }; // a good round counts like a fetch
  function gameOver() { game?.drop(); game = null; kite = 0; }
  function hang(dt) { // up on the ribbon like a kite, and down again
    const k = Math.abs(kite - lifted) < 0.003 ? kite : lifted + (kite - lifted) * Math.min(1, dt * 3.5); if (k > 0.03 && !jump) { rig.air = true; rig.vy = 0; } else if (lifted > 0.03 && !jump) { rig.air = false; thud(0.4); } rig.pos.y += k; lifted = k;
  }

  function update(dt, time, hands) {
    t += dt; rig.press = false; if (!turned) turnV *= Math.exp(-dt * 12); turned = false; flowing(dt); glow.copy(base); if (litOf) glow.lerp(tone.set(FOOD[litOf]), Math.min(1, lit * 1.6)); U.uGlow.value.copy(col.lerp(glow, Math.min(1, dt * 4))); U.uPower.value += ((state === 'sleep' || state === 'nap' ? 0.35 : 0.55 + joy * 0.3 + 1.1 * lit + (restless(data) ? 0.45 * Math.sin(time * 3.2) : 0)) - U.uPower.value) * Math.min(1, dt * 3); sizeNow += (sizeOf(data) - sizeNow) * Math.min(1, dt * (growT ? 5 : 1.5)); rig.size = sizeNow; if (state === 'off') return; hiT += dt;
    feel(dt, hands); const out = offered(dt, hands), calm = state === 'home' || state === 'petted', food = nearestFood(), orb = things.orb;
    const toy = orb.state === 'held' || games.some(g => g.item?.state === 'held'); if (food || sinceTouch < 1 || toy) still = 0; if (toy && !toyWas && !data.light && !food) plea.peek(); toyWas = toy; if (game && state !== 'game') gameOver();
    if (food && state === 'dig' && !jump) { rig.pose({}); act = null; set('return'); } // the smell in the moss can wait
    if (calm && !jump) {
      if (ready(data) && hiT > 3.5 && data.day === day() && !things.items.some(o => o.kind === 'crystal' && o.state === 'pop')) { set('grow'); rig.pose({}); growT = 0; hat = null; snd.play('grow', { at: rig.pos }); }
      else if (food && food.pos.distanceTo(rig.mouth) < 1.3 + rig.size) { set('food'); rig.pose({}); }
      else if (state === 'home' && out && !act?.hold && !act?.cheer && outT > 0.7 && outRest < 0) { set('come'); rig.pose({}); act = null; snd.say('curious'); }
      else if (state === 'home' && touch && !act?.cheer && (!act?.hold || (brush += atPaw() ? dt * 0.3 : dt) > 0.6)) { if (act?.hold) manners.five.owed = true; brush = 0; set('petted'); rig.pose({}); if (joy < 0.1) snd.say('greet'); }
    }
    if (asks && state === 'home') { asks = false; if (!data.light && !food) { rig.pose({}); act = null; plea.start(); lead = 1.6; set('ready'); hint.want('feed'); } } else if (state !== 'ready') lead = 0; // a game without light: it shows what is missing, like after a fetch
    if ((calm || (state === 'ready' && !(lead && plea.on)) || (state === 'return' && games.some(g => g.soon && g.ready()))) && state !== 'grow' && !jump && !food && (game = games.find(g => g.ready()) || null)) { set('game'); rig.pose({}); act = null; game.begin(); }
    if (showNext && !jump && (calm || state === 'ready')) { show = showNext; showNext = null; shown = 0; act = null; rig.pose({}); set('cheer'); }
    rise();
    switch (state) {
      case 'sleep': { slow(dt); want.smile = 0; want.lids = 0; want.lie = 1; want.snug = 1; want.breath = 0.55; want.fins = -0.5; want.wag = 0; want.neck = 0.7; want.look = null; if (t > 1.8 || touch) { set('waking'); rig.pose({ lie: 1, lids: 0.35, fins: 0.2 }); snd.say('yawn'); } break; }
      case 'waking': { want.look = t > 1 ? look.copy(player.head) : null; want.snug = t < 0.9 ? 1 : 0; want.tail = 0.7; want.mouth = t < 1.2 ? Math.sin(t / 1.2 * Math.PI) * 0.8 : 0; if (t > 1.3) { want.lids = 1.1; want.fins = 1; want.lie = 0; want.pupil = 1; } if (t > 1.9) { snd.say('excited'); joy = 0.6; set('return'); act = { hi: true }; } break; }
      case 'nap': { slow(dt); rig.pose({ lie: 1, curl: 0.7, lids: 0, fins: -0.4, wag: 0, breath: 0.55 }); want.look = null; callT -= dt; if (callT < 0) { callT = 5; snd.say('snore'); } if (sinceTouch < 0.5 || food || toy || (out && outT > 0.7)) { still = 0; set('home'); act = null; joy = 0.3; rig.pose({ lids: 1 }); snd.say('happy'); } break; }
      case 'hatch': { want.look = look.lerp(player.head, dt * (t > 1.6 ? 4 : 0.5)); want.lids = t < 1 ? 0.2 : 1.05; want.sit = 1; want.pupil = 1; want.fins = t < 1.4 ? -0.6 : 0.8; if (t > 1.7 && !act) { act = { x: 1 }; snd.say('surprised'); want.headRoll = 0.35; } if (t > 3.4 && act.x === 1) { act.x = 2; snd.say('greet'); want.headRoll = -0.25; want.wag = 1; want.wagSpeed = 12; joy = 0.5; } if (t > 5) { act = null; set('home'); hint.want('pet'); } break; }
      case 'home': { home(dest); if (Math.hypot(dest.x - rig.pos.x, dest.z - rig.pos.z) > (act?.near ? 1.1 : big() ? 0.45 : player.vr && !mover ? 0.17 : 0.3) && !act?.to) { set('return'); break; } idle(dt); break; }
      case 'return': { const hi = act?.hi; want.fins = 0.8; want.wag = 0.8; want.wagSpeed = 12; want.sit = want.lie = want.curl = want.pitch = 0; want.lids = 1; want.look = look.lerp(food ? food.pos : player.head, Math.min(1, dt * 6)); want.reach = null; if (go(home(dest), (1.3 + rig.size * 1.4) * (food ? 1.4 : 1), dt, big() ? 0.12 : 0.08)) { if (faceTo(player.head, dt, 5) < 0.25) { rig.pose({}); set('home'); act = null; actT = 0; if (hi) greet(); if (find) { find = false; things.shed(rig.mouth.clone(), FOOD[['gold', 'blue', 'pink'][Math.random() * 3 | 0]]); hint.flash('Xeno Found You A Crystal!'); } } } else if (t > 12) { rig.pos.copy(home(dest)); rig.snap(); } break; }
      case 'petted': { slow(dt); faceTo(player.head, dt, 1.2); if (big()) attend(); pleased(dt); restT = touch && stroke < 0.2 && joy > 0.4 && trusts(data, 'doze') ? restT + dt : 0; if (restT > 3) { restT = 0; tell('doze'); snd.say('yawn'); set('doze'); break; } if (sinceTouch > 1.4) { rig.pose({ fins: 0.6 }); set('home'); act = { name: 'gaze', d: [2, 3], on() {} }; actT = 2; act.len = 2; } break; }
      case 'doze': { slow(dt); rig.pose({ lie: big() ? 0 : 1, lids: 0, smile: 0.4, fins: -0.2, wag: 0.1, wagSpeed: 2, breath: 0.6 }); if (big()) attend(); want.look = null; callT -= dt; if (callT < 0) { callT = 6; snd.say('snore'); } restT = handNear(hands) ? 0 : restT + dt; if (restT > 2.5 || food || toy) { restT = 0; rig.pose({ lids: 1 }); act = null; set('home'); snd.say('murmur'); } break; } // asleep under his hand, until the hand goes away
      case 'come': { // nose to the hand he holds out
        slow(dt); if (touch) { hint.done('come'); snd.say('love'); joy = Math.min(1, joy + 0.3); outRest = 8; set('petted'); rig.pose({}); break; } if (!out || t > 6) { outRest = 4; rig.pose({}); set('home'); act = null; break; }
        want.look = look.lerp(out.palm, Math.min(1, dt * 8)); want.fins = 0.7; want.wag = 0.8; want.wagSpeed = 10; want.pupil = 0.9; faceTo(out.palm, dt, 2.5); if (out.palm.distanceTo(rig.mouth) < 0.75 + rig.size * 0.5) want.reach = reach.copy(out.palm); else attend();
        home(dest); a.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)); const push = want.reach ? clamp(rig.short * 3, -0.8, 1) * rig.size : 0; if (Math.hypot(rig.pos.x + a.x * push * dt * 2 - dest.x, rig.pos.z + a.z * push * dt * 2 - dest.z) < (big() ? 0.7 : 0.17)) { rig.vel.x += (a.x * push - rig.vel.x) * Math.min(1, dt * 8); rig.vel.z += (a.z * push - rig.vel.z) * Math.min(1, dt * 8); } break; }
      case 'zoom': { // a lap of the room, because it can
        want.fins = 1; want.wag = 0.6; want.pupil = 1; want.mouth = 0.3; want.look = null; const P = [[2.7, -3.4], [0, -5.4], [-2.7, -3.4]][lap]; if (!P || t > 9) { set('return'); act = null; break; } if (go(b.set(P[0], 0, P[1]).clone(), 2.6 * SPEED + rig.size, dt, 0.7)) lap++; break; }
      case 'food': {
        const o = food; if (!o || o.pos.distanceTo(rig.mouth) > 2.6) { rig.pose({}); set('home'); act = null; break; } const d = o.pos.distanceTo(rig.mouth); slow(dt); want.look = look.lerp(o.pos, Math.min(1, dt * 12));
        want.reach = d < 0.75 + rig.size * 0.5 ? reach.copy(o.pos) : null; if (!want.reach) attend(); const eager = meal.offer(dt, o, d, reach); faceTo(o.pos, dt, 3);
        home(dest); a.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)); const push = want.reach ? clamp(rig.short * 3, -0.8, 1) * rig.size : 0, nx = rig.pos.x + a.x * push * dt * 2 - dest.x, nz = rig.pos.z + a.z * push * dt * 2 - dest.z; if (Math.hypot(nx, nz) < (big() ? 0.7 : 0.17)) { rig.vel.x += (a.x * push - rig.vel.x) * Math.min(1, dt * 8); rig.vel.z += (a.z * push - rig.vel.z) * Math.min(1, dt * 8); }
        if (eager && !o.tug && d < 0.085 + rig.size * 0.16) bite(o); break;
      }
      case 'cheer': { // a small show: thanks for a wish, or a look at its new hat
        slow(dt); want.look = look.lerp(player.head, Math.min(1, dt * 6)); want.fins = 1; want.wag = 1.2; want.wagSpeed = 14; want.lids = 1; attend(); const len = show === 'howl' ? 2.2 : show === 'hop' ? 1.9 : show === 'dress' ? 2.6 : 1.5;
        if (show === 'spin') rig.yaw += Math.PI * 4 * clamp(1 - Math.abs(t / len * 2 - 1), 0, 1) / len * 2 * dt; else if (show === 'hop' && !big()) { if (!jump && t < 1.5) leap(b.copy(rig.pos), 0.5); } else if (show === 'hop') want.pitch = 0.25 * Math.max(0, Math.sin(t * 11)); else if (show === 'howl') { want.neck = -0.6; want.look = a.copy(player.head).setY(player.head.y + 2).clone(); if (!shown) { shown = 1; snd.say('roar'); } }
        else if (t < 0.9) { const w = Math.sin(t * 40) * Math.sin(t / 0.9 * Math.PI); want.headRoll = w * 0.6; want.fins = w; if (!shown) { shown = 1; snd.play('shake', { at: rig.head }); } } else { want.headRoll = 0; want.neck = -0.3; want.smile = 0.6; faceTo(player.head, dt, 3); if (shown === 1) { shown = 2; snd.say('proud'); } }
        if (t > len && !jump) { rig.pose({}); act = null; joy = Math.min(1, joy + 0.3); set('return'); } break; }
      case 'game': if (!game || !game.run(dt, kit)) { gameOver(); rig.pose({}); act = null; if (!jump) set('return'); } break;
      case 'dig': if (digging.run(dt)) { rig.pose({}); act = null; set('return'); } break;
      case 'eat': eating(dt); break;
      case 'grow': growing(dt); break;
      case 'chase': {
        if (t < 0.17 && !jump) { rig.press = true; slow(dt); want.look = look.lerp(orb.pos, Math.min(1, dt * 14)); want.pupil = 1; want.fins = 0.9; faceTo(orb.pos, dt, 7); break; } // eyes first, then a crouch, then go
        want.look = look.lerp(orb.pos, Math.min(1, dt * 14)); want.sit = want.lie = want.pitch = want.curl = want.headRoll = 0; want.fins = 0.5; want.pupil = 1; want.lids = 1.1; want.wag = 0.5; want.neck = 0.2; if (orb.state !== 'free' && orb.state !== 'hover') { set('return'); break; }
        if (big() && orb.pos.z > player.head.z - 0.9 && Math.hypot(orb.pos.x - rig.pos.x, orb.pos.z - rig.pos.z) > 0.8) { slow(dt); faceTo(orb.pos, dt, 2); want.reach = null; want.headRoll = 0.3; if (t > 3) { orb.state = 'home'; orb.t = 0; set('return'); } break; } // a big one never charges past you: it waits for the orb to float back
        const v = orb.vel, r = 0.14 + rig.size * 0.2, d = orb.pos.distanceTo(rig.mouth), T = clamp(a.copy(orb.pos).sub(rig.pos).setY(0).length() / (2.4 + rig.size), 0, 1.4) / boost(); want.mouth = d < 0.5 + rig.size * 0.4 ? 1 : 0.15; want.reach = d < 0.5 + rig.size * 0.6 && !jump ? reach.copy(orb.pos) : null;
        if (d < r) { tell('catch', { float: !!jump?.float, air: !!jump, fast: boost() > 1, clean: !orb.touched, toy: orb.toy }); orb.state = 'mouth'; orb.vel.set(0, 0, 0); set('carry'); snd.play('catch', { at: orb.pos }); want.mouth = 0.45; motes.puff(orb.pos, { n: 16, color: 0xffa050, speed: 0.5 }); if (jump) { joy = 1; snd.play('glint', { at: orb.pos }); motes.puff(orb.pos, { n: 34, color: 0xffd37a, speed: 1, size: 0.026, spread: 0.06, up: 0.3 }); } break; }
        if (!jump && floaty() && t > 0.25 && orb.pos.z < player.head.z - 0.5 && orb.pos.y > rig.mouth.y - 0.1 - (big() ? rig.size * 0.4 : 0)) { float(1.6); break; }
        if (jump) break; b.copy(orb.pos).addScaledVector(v, T).setY(0); const flat = Math.hypot(orb.pos.x - rig.pos.x, orb.pos.z - rig.pos.z); if (t < 0.3 || v.lengthSq() > 0.3 || flat < best - 0.15) { best = flat; bestT = 0; } else bestT += dt; if (snag > 1 || bestT > 4) { snag = bestT = 0; snd.say('call'); motes.puff(orb.pos, { n: 24, color: 0xffa050, speed: 0.4 }); orb.state = 'home'; orb.t = 0; set('return'); break; } /* no way to it: it floats back */ if (things.solids.round(rig.pos, orb.pos, 0.16 + rig.size * 0.36, c)) { want.reach = null; go(c.copy(orb.pos).setY(0).clone(), (2.3 + rig.size * 1.9) * boost(), dt); break; } a.copy(b).sub(rig.pos).setY(0); const ahead = rig.anatomy.mouth.z * rig.size; // run so that the mouth, not the feet, gets there
        const my = rig.pos.y + rig.anatomy.mouth.y * rig.size; if (!onDais() && t > 0.5 && v.y < 0.6 && orb.pos.y > my + 0.12 && orb.pos.y < my + 1.1 + rig.size * 0.5 && flat < ahead + 0.9 && flat > ahead * 0.4 && faceTo(orb.pos, 0) < 0.6 && nestD(c.copy(orb.pos).addScaledVector(v, 0.4)) > wide() + ahead && free(c, 0.8)) { c.sub(rig.pos).setY(0); const L = Math.max(0.1, c.length() - ahead); c.setLength(L).add(rig.pos).setY(0); leap(c, clamp((orb.pos.y - my) / (0.5 + rig.size * 0.7), 0.15, 1.6), 0.07); break; }
        const bowl = nestD(c.copy(orb.pos).addScaledVector(v, big() ? 0 : T)) < (inNest() ? BED.rim + 0.14 : BED.rim - 0.11), low = clamp((my - orb.pos.y) / rig.size * 1.4, 0, 1) * (d < 0.4 + rig.size * 0.7 ? 1 : 0); want.pitch = 0.4 * low; want.drop = 0.2 * low; // bows down to a ball on the floor
        if (bowl && big() && v.lengthSq() < 0.3 && nestD(rig.pos) < wide() + 0.5) { slow(dt); faceTo(orb.pos, dt, 3); want.reach = null; want.pitch = 0.25; want.headRoll = Math.sin(t * 2.2) * 0.35; if ((lost += dt) > 2.2) { lost = 0; snd.say('call'); orb.state = 'home'; orb.t = 0; set('return'); } break; } // too big for the nest: it looks at the orb this way and that, and the orb floats back
        lost = d < 0.3 + rig.size && rig.vel.lengthSq() < 0.02 && v.lengthSq() < 0.05 ? lost + dt : 0; if (lost > 0.7) { lost = 0; rig.bump(-1.2); v.set(Math.sin(rig.yaw) * 0.45, 1.35, Math.cos(rig.yaw) * 0.45); snd.play('bounce', { at: orb.pos, power: 0.5 }); break; } // standing on it: bat it up and try again
        const L = a.length(); if (L > ahead) a.setLength(L - ahead * 0.92); else a.setLength(0.02); b.copy(rig.pos).add(a).setY(0); const th = Math.hypot(b.x, b.z + 2.5); if (th > 6) { b.x *= 6 / th; b.z = (b.z + 2.5) * 6 / th - 2.5; } if (!big() && bowl) { if (inNest()) { a.copy(b).sub(NEST).setY(0).clampLength(0, PAWS.inside - 0.08); b.copy(NEST).add(a); } else b.copy(NEST).addScaledVector(gate, RIM + 0.3); } /* the nest tosses it out again (solids.js), so it waits in front */ b.y = !big() && nestD(b) < 1.1 ? NEST_Y : 0; if (go(b, (2.3 + rig.size * 1.9) * boost(), dt, 0.05)) faceTo(orb.pos, dt, 6); break;
      }
      case 'carry': { // bring it back and offer it
        want.mouth = 0.45; want.fins = 0.9; want.wag = 1; want.wagSpeed = 13; want.neck = -0.3; want.tail = 0.9; want.reach = null; want.look = look.lerp(player.head, Math.min(1, dt * 5)); if (orb.state !== 'mouth') { set('home'); act = null; break; } if (go(home(dest), (1.8 + rig.size * 1.6) * boost(), dt, big() ? 0.15 : 0.08) && faceTo(player.head, dt, 5) < 0.3) { set('offer'); snd.say('proud'); if (!data.light) { plea.start(); hint.want('feed'); } data.fetches++; data.dayFetch++; if (data.light) hint.done(data.light.food); burn(); care(); hint.done('orb'); joy = Math.min(1, joy + 0.3); } break; }
      case 'offer': { // a proud moment with the toy between its teeth, then the jaws open and the toy floats out to him (jaws.js)
        slow(dt); const wait = (big() ? 1.6 : 1.1) + (plea.on ? plea.WAIT : 0); want.look = look.lerp(plea.on ? plea.glance(t) : player.head, dt * (plea.on ? 9 : 5)); if (plea.on) { want.wag = 0; want.fins = t < 1.65 ? 0 : 0.5; } want.sit = data.stage < 4 ? 1 : 0; faceTo(player.head, dt, 3); attend();
        if (orb.state === 'mouth' && t > wait) { things.letGo(orb); t = wait; } if (orb.state !== 'mouth' && (t > wait + 0.7 || orb.state !== 'hover')) { rig.pose({ pitch: 0, wag: 1.2, wagSpeed: 14, fins: 1, pupil: 1, neck: -0.4 }); set('ready'); break; } want.mouth = orb.state === 'mouth' ? 0.45 : 1;
        { home(dest); a.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)); const push = clamp((-0.6 - rig.grip.z) * 3, -0.7, 0.5); if (Math.abs(push) > 0.1 && Math.hypot(rig.pos.x + a.x * push * 0.1 - dest.x, rig.pos.z + a.z * push * 0.1 - dest.z) < (big() ? 0.7 : 0.17)) { rig.vel.x += (a.x * push - rig.vel.x) * Math.min(1, dt * 8); rig.vel.z += (a.z * push - rig.vel.z) * Math.min(1, dt * 8); } } break; } // it shuffles so there is room for the toy between them
      case 'ready': { slow(dt); attend(); const ask = orb.state === 'held' ? null : t < lead ? { at: plea.glance(t), face: player.head } : plea.act(dt, t - lead); if (!ask) lead = 0; want.look = look.lerp(ask ? ask.at : loose > 0 ? bud.pos(a).lerp(player.head, 0.75) : things.waiting && t % 3.4 > 1.4 ? (t % 3.4 < 2.6 ? things.waiting.pos : player.head) : orb.pos, dt * (ask ? 7 : 12)); faceTo(ask ? ask.face : player.head, dt, 3); if (touch) { set('petted'); rig.pose({}); } else if (food) { set(food.pos.distanceTo(rig.mouth) < 1.3 + rig.size ? 'food' : 'home'); act = null; rig.pose({}); } else if (t > 9 || (orb.state === 'rest' && !ask)) { rig.pose({}); set('home'); act = null; } break; }
    }
    const prize = orb.state === 'held' ? orb : food; // whatever he holds up: it drops what it was doing, and comes back for it
    if (prize && calm && state === 'home') { want.look = look.lerp(prize.pos, Math.min(1, dt * 10)); want.pupil = 1; want.fins = 0.9; want.wag = 1; want.wagSpeed = 12; if (!act || !act.watch) { rig.pose({ pitch: 0.3, neck: -0.4, wag: 1, wagSpeed: 13, fins: 0.9, pupil: 1 }); act = { name: 'watch', watch: true, d: [30, 30], len: 30, on() {}, at: prize.pos }; actT = 30; } } else if (act?.watch && !prize) { act = null; if (state === 'home') rig.pose({}); }
    if (state !== 'food') meal.idle();
    if (boost() > 1 && rig.vel.lengthSq() > 2 && (trail += dt) > 0.05) { trail = 0; motes.puff(a.copy(rig.pos).setY(rig.pos.y + 0.3 * rig.size), { n: 2, color: FOOD.gold, speed: 0.2, size: 0.022, spread: 0.1 * rig.size }); }
    { const p = toy && state !== 'grow' && !jump ? plea.look() : null; if (p) want.look = look.lerp(p, Math.min(1, dt * 10)); } manners.layer(dt, { calm, joy }); plea.update(dt, (state === 'offer' || state === 'ready') && orb.state !== 'held', toy); rig.pos.y -= lifted; move(dt); hang(dt);
    rig.swim = rig.air && (!!jump?.float || (!jump && lifted > 0.03)); if (rig.swim) rig.clear = rig.pos.y - (big() ? 0 : ground(rig.pos.x, rig.pos.z)); // floating, not leaping: rig.js swims
  }
  function greet() { hiT = 0; digging.visit(); snd.say('happy'); rig.pose({ wag: 1.3, wagSpeed: 15, fins: 1, pupil: 1, smile: 0.4 }); joy = 0.8; act = { name: 'hi', d: [2, 2], len: 2.2, on() {}, run(k) { want.tap = k < 0.6 ? 1 : 0; want.headRoll = Math.sin(k * 14) * 0.14; } }; actT = 2.2; const n = Date.now() - data.seen; data.seen = Date.now();
    if (data.day !== day()) { const gone = Math.floor(n / 864e5); data.day = day(); data.days++; data.dayPet = data.dayFetch = 0; { const l = spots(data.stage, player.vr).filter(z => z !== data.fav); data.fav = l[Math.random() * l.length | 0]; } data.favFound = false; save(); snd.play('gift', { at: rig.head }); const gifts = gone >= 3 ? 3 : 1; for (let i = 0; i < gifts; i++) setTimeout(() => things.shed(rig.head.clone().add(V(0, 0.1, 0)), [FOOD.gold, FOOD.blue, FOOD.pink][Math.random() * 3 | 0]), 700 + i * 450); hint.flash(gone >= 3 ? 'Xeno Saved You Some Gifts!' : 'Xeno Brought You A Gift!'); } save(); tell('visit'); }
  things.onThrow = (o, sp) => { if (o.kind === 'fruit' && state === 'food' && o.pos.distanceTo(rig.mouth) < 0.22 + rig.size * 0.4) { bite(o); return; } /* let go of at its lips: it catches it */ if (o.kind !== 'orb' || !['home', 'ready', 'petted', 'offer', 'return', 'nap', 'doze', 'come', 'zoom', 'dig'].includes(state)) return; if (sp > 0.9) { rig.pose({}); set('chase'); lost = 0; still = 0; snd.say('excited'); act = null; } else { o.state = 'hover'; o.t = 0; o.at = o.pos.clone().clampLength(0, 1.2); } };
  things.onTake = () => {};
  function habit(name) { if (name === 'dig') { dig(); return; } set('home'); act = { name, ...ACTS[name] }; actT = act.len = act.d[1]; act.on(act); } // for tests: __xeno.mind.show('scratch')
  const clear = () => { gameOver(); lifted = petted = lead = 0; asks = false; meal.stop(); flow = act = jump = show = showNext = null; loose = growT = things.coming = 0; U.uWave.value.set(9, 0); heart.drop(); fits(); digging.visit(); regrow(); lit = data.light?.left || 0; tint(); }; // dev.js swapped the creature: forget what the last one was doing
  return { update, home, clear, fits, get touched() { return touch > 0; }, passing, jolt, set games(l) { games = l; }, get game() { return game; }, get warmth() { return petted / CUDDLE; }, get stroked() { return stroke > 0.1; }, show: habit, manners: Object.keys(manners.acts), meal, tint: () => col.getHex(), cheer(kind) { showNext = kind; }, stay(on) { posing = on; if (on && (state === 'nap' || state === 'zoom' || (state === 'home' && (act?.to || act?.hold || act?.name === 'rest')))) { if (act?.hold) manners.five.owed = true; rig.pose({ lids: 1 }); act = null; set('return'); } }, get state() { return state; }, get five() { return state === 'home' && act?.hold ? manners.five : null; }, get joy() { return joy; }, set, day, snapSize() { land(); sizeNow = sizeOf(data); rig.size = sizeNow; },
    arrive(how) { land(); meal.stop(); meal.visit(); if (how === 'hatch') { rig.pos.set(0, dais.height, dais.z); rig.yaw = 0; rig.pose({ lids: 0, sit: 1 }); rig.snap(); act = null; look.set(0, dais.height, 0.5); set('hatch'); } else { rig.pos.set(NEST.x - 0.07 * rig.size, NEST_Y, NEST.z + 0.13 * rig.size); /* curled up, it lies a little to one side of its paws, clear of the pillows */ if (data.stage > 3) rig.pos.set(-0.7, 0, -4.8); else if (big()) rig.perch = bed; rig.yaw = 0.7; rig.pose({ lie: 1, snug: 1, lids: 0 }); rig.snap(); act = null; set('sleep'); } } };
}
export const fresh = () => ({ born: 0, jar: '', stage: 1, together: 0, from: null, counted: '', light: null, bud: 0, foundOn: '', roseOn: '', digOn: '', digs: 0, crystals: 0, meals: [], budOf: '', fav: spots(1)[Math.random() * 4 | 0], favFound: false, fetches: 0, day: '', days: 0, dayPet: 0, dayFetch: 0, seen: Date.now() });
