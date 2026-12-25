// Xeno: its manners. The small things an animal does when nobody asks: scratch, wash a paw, stretch, stalk nothing at all, chase its tail.
// mind.js picks one when Xeno has time for itself; each only sets poses, so a hand, a fruit or the orb can cut it short at any moment.
//   const manners = createManners({ rig, snd, motes, buzz, player, data, home, leap })
//   manners.acts              more entries for ACTS in mind.js: { d: [shortest, longest], on(act), run(k, act, dt) }, k = 0..1 through it
//                             act.at = where to look, act.spin = it turns by itself, act.free = a big one may lift its head away from you
//                             act.hold = time stands still for it: it goes on until something happens, act.walk = it takes a few steps first, act.near = it left its place on purpose
//   manners.five              the paw held up for a high five: { p, r } where, tap = the hand that tapped it on a screen, owed = he was interrupted, so ask again
//   manners.pool({ joy, still })   the names that suit this size and mood
//   manners.layer(dt, { calm, joy })   every frame: fins that twitch, a tail that rises with its mood (rig.add)
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, R = (a, b) => a + Math.random() * (b - a), ss = THREE.MathUtils.smoothstep;

// where the paw waits for a high five, from the middle of the body and the shoulder: out beside the face, clear of a collar, a scarf and the cheek. Short legs and thick necks need it further out
const five0 = (A, out) => out.set(THREE.MathUtils.lerp(0.48, 0.37, clamp(A.a / 0.68, 0, 1)), THREE.MathUtils.lerp(0.1, 0.15, clamp(A.a / 0.68, 0, 1)), (A.P.FL1.y - 0.1) * 0.72);

const CHEER = 1.7; // seconds it is happy about a high five

export function createManners({ rig, snd, motes, buzz, player, data, home, leap }) {
  const want = rig.want, spot = V(), tmp = V(), hold = V(), elbow = V(), paw = { n: 'FL', p: V(), e: null }, five = { p: V(), r: 0.1, tap: null, owed: false }, small = () => data.stage < 3; let twitch = 2, flick = 0, side = 1;
  const ball = (zone, last) => (last ? rig.balls.findLast(b => b.zone === zone) : rig.balls.find(b => b.zone === zone)).p;
  const lend = (leg, s) => { paw.n = leg + (s > 0 ? 'L' : 'R'); want.paw = paw; paw.e = null; return paw.p; }; // borrow a paw; the rig lets go when the pose changes
  const ahead = (d, y = 0) => spot.set(rig.pos.x + Math.sin(rig.yaw) * d * rig.size, rig.pos.y + y * rig.size, rig.pos.z + Math.cos(rig.yaw) * d * rig.size);

  const height = () => (player.vr && !small() ? clamp((player.eye - 1.1) / 0.54, 0, 1) : 0), five1 = (o, out) => { five0(o, out).y += 0.24 * height(); out.x += 0.08 * height(); return out; }; // the taller he stands, the higher a big one lifts its paw (and further out, clear of a scarf) and the closer it comes
  function stepTo(near) { // a big one comes close enough for his arm to reach its paw where he stands or sits, and afterwards backs up again
    home(tmp); const far = Math.hypot(rig.pos.x - player.head.x, rig.pos.z - player.head.z), rest = Math.hypot(tmp.x - player.head.x, tmp.z - player.head.z), to = near ? clamp(0.74 - 0.18 * height() + (rig.anatomy.P.FL1.z + five1(rig.anatomy, hold).z) * rig.size, rest - 1, rest) : rest, d = far - to; if (near ? d < 0.03 : d > -0.03) return true;
    const v = clamp(d * 3 + Math.sign(d) * 0.12, -0.8, 0.8); rig.vel.set(Math.sin(rig.yaw) * v, 0, Math.cos(rig.yaw) * v); return false; // mind.js eases this with slow()
  }

  const acts = {
    scratch: { d: [2.6, 3.4], on(act) { act.s = Math.random() < 0.5 ? 1 : -1; rig.pose({ sit: 1, fins: 0.1 }); }, run(k, act) { // a hind paw behind the cheek
      const s = act.s, on = k > 0.16 && k < 0.84; want.headRoll = on ? -s * 0.42 : 0; want.neck = on ? 0.3 : 0; want.roll = on ? s * 0.1 : 0; want.wink = on ? s : 0; want.lids = on ? 0.5 : 0.9; want.grin = on ? 0.8 : 0.2; want.mouth = on ? 0.12 : 0; want.wag = on ? 0.1 : 0.5;
      if (!on) { want.paw = null; return; } const q = Math.sin(k * act.len * 40) * ss(k, 0.24, 0.32) * (1 - ss(k, 0.76, 0.84)); rig.place('neck1', s * 0.27, 0.02 + q * 0.05, 0.02 + q * 0.045, lend('H', s)); } },
    wash: { d: [4.2, 5], on(act) { act.s = Math.random() < 0.5 ? 1 : -1; act.at = spot; rig.pose({ sit: 1, fins: 0, wag: 0.12, wagSpeed: 2 }); }, run(k, act) { // licks a front paw, then wipes its face with it
      const s = act.s, t = k * act.len, o = rig.anatomy; ahead(1.7, 0.62); if (k > 0.86) { act.at = player.head; want.paw = null; want.neck = 0; want.headRoll = 0; want.lids = 1; want.mouth = 0; return; }
      if (k < 0.46) { const l = Math.sin(t * 9); want.neck = 0.42 + l * 0.05; want.headRoll = s * 0.12; want.lids = 0.45; want.mouth = 0.22 + l * 0.16; rig.place('head', s * o.R * 0.12, o.lips.mid(0) - o.P.head.y - o.R * 0.55, o.muz.z - o.P.head.z + o.R * 0.2, lend('F', s)); paw.e = elbow.set(s * 0.7, -0.5, 1); } // the elbow swings out in front, so the arm goes round a collar, not through it
      else { const l = Math.cos((k - 0.46) / 0.4 * Math.PI * 4); want.neck = 0.45 - l * 0.12; want.headRoll = s * (0.28 + l * 0.12); want.lids = 0.12; want.mouth = 0; want.smile = 0.3; rig.place('head', s * o.R * 0.62, o.R * (0.1 + l * 0.42), o.muz.z - o.P.head.z - o.R * 0.1, lend('F', s)); paw.e = elbow.set(s * 0.7, -0.5, 1); } } },
    paw: { d: [3.4, 3.4], on(act) { Object.assign(act, { s: Math.random() < 0.5 ? 1 : -1, hit: false, wave: 1.14, gap: 8, wait: 8, free: true, walk: small() || !player.hands.some(h => h.src) ? 0 : 1, near: !small(), t: 0, at: player.head, cheer: 0 }); five.owed = false; five.tap = null; rig.pose({ sit: small() ? 1 : 0, fins: 0.7, pupil: 1, wag: 0.7, wagSpeed: 9, neck: small() ? 0 : -0.2 }); snd.say('call'); }, run(k, act, dt) { // holds up a paw for a high five, and keeps it there until it gets one
      if (act.walk) { act.t += dt; if (!stepTo(act.walk > 0) && act.t < 3) return; act.walk = 0; if (!act.hit) want.sit = data.stage < 4 ? 1 : 0; }
      if (act.cheer > 0) { act.cheer = Math.max(0, act.cheer - dt); const u = CHEER - act.cheer; if (u > 0.4) { // the paw bounces back, then a happy hop (a big one bounces on the spot) and a wiggle all over
        want.paw = null; want.sit = 0; const n = Math.floor((u - 0.4) / 0.45); if (n > act.hops && n < 2) { act.hops = n; if (!small()) rig.bump(-1.5); else if (!n) leap(rig.pos, 0.3, 0.06); } if (!small()) want.pitch = -0.32 * Math.max(0, Math.sin((u - 0.4) / 0.45 * Math.PI)) * ss(1.3 - u, 0, 0.01);
        const w = 1 - ss(u, CHEER - 0.4, CHEER); want.roll = Math.sin(u * 20) * 0.1 * w; want.headRoll = Math.sin(u * 20 + 1) * 0.16 * w; return; } }
      act.hold = !act.hit && k > 0.3; if (k > 0.84 || (act.hit && !act.cheer)) { want.paw = null; want.headRoll = want.roll = want.pitch = 0; if (!small() && !act.done) { act.done = true; act.walk = -1; act.t = 0; want.sit = 0; } return; } const o = rig.anatomy, p = lend('F', act.s); act.wave = Math.max(0, act.wave - dt); act.push = Math.max(0, (act.push || 0) - dt * 4);
      if (act.hold && (act.wait -= dt) < 0) { act.gap = Math.min(30, act.gap * 1.5); act.wait = act.gap; act.wave = 1.14; snd.say('call'); } // still waiting: a little wave, less and less often
      const pat = act.hit ? 0 : Math.max(0, Math.sin((1.14 - act.wave) * 5.5)); want.headRoll = -act.s * 0.2; five1(o, hold); p.set(act.s * hold.x, o.P.FL1.y + hold.y + pat * 0.1, o.P.FL1.z + hold.z + pat * 0.05 - act.push * 0.2);
      rig.bones[rig.I[paw.n + '3']].getWorldPosition(five.p); five.r = 0.06 + rig.size * 0.16; const h = five.tap || (k > 0.12 && player.hands.find(h => h.src && h.on && !h.holding && Math.min(h.palm.distanceTo(five.p), h.tip.distanceTo(five.p)) < five.r)); // on a screen only a tap counts, not the pointer passing by
      if (h && !act.hit) { act.hit = true; act.hold = false; act.push = 1; act.cheer = CHEER; act.hops = -1; five.tap = null; buzz(h, 1, 120); snd.play('clap', { at: five.p.clone() }); snd.say('excited'); motes.puff(five.p, { n: 40, color: 0xffc94d, speed: 1.4, size: 0.07, spread: 0.05, life: 1, solid: 0.6 }); motes.puff(five.p, { n: 14, color: 0xfff4d0, speed: 0.5, size: 0.11, spread: 0.04, life: 0.45, solid: 0.4 }); want.grin = 1; want.fins = 1; want.wag = 1.4; want.wagSpeed = 15; rig.bump(-1.2); } } },
    stretch: { d: [4, 4.6], on(act) { act.free = true; rig.pose({ wag: 0, tail: 1 }); snd.say('yawn'); }, run(k) { // front end first with a yawn, then each hind leg out behind
      const o = rig.anatomy, f = ss(k, 0, 0.14) * (1 - ss(k, 0.42, 0.5)), t = Math.sin(k * 190) * 0.012; want.pitch = 0.5 * f; want.arch = -0.7 * f; want.neck = -0.45 * f; want.mouth = f * Math.sin(clamp((k - 0.08) / 0.34, 0, 1) * Math.PI); want.lids = k < 0.45 ? 1 - f * 0.9 : 0.7; want.fins = -0.5 * f; want.roll = f > 0.9 ? t : 0;
      const s = k > 0.52 && k < 0.7 ? 1 : k > 0.72 && k < 0.9 ? -1 : 0; if (s) { want.neck = -0.25; want.pitch = 0.06; const h = o.P.HL3; lend('H', s).set(s * h.x, 0.22 + t, h.z - 0.3); } else want.paw = null; if (k > 0.93) want.neck = 0; } },
    stalk: { d: [3, 3.4], on(act) { rig.pose({ pitch: 0.16, drop: 0.1, neck: 0.25, pupil: 1, fins: -0.3, wag: 0, lids: 1.1 }); act.at = ahead(1.9, 0.02).clone(); }, run(k, act) { // something tiny is right there. Wiggle, wiggle, pounce
      if (act.done) { want.look = act.at; if (k > 0.72) act.at = player.head; return; } const w = ss(k, 0.22, 0.4); want.roll = Math.sin(k * act.len * 21) * 0.09 * w; want.wag = w * 0.7; want.wagSpeed = 20; want.tail = 0.1 + w * 0.6;
      if (k > 0.58) { act.done = true; rig.pose({ neck: 0.6, fins: 0.8, pupil: 1, headRoll: 0.25, wag: 0.8, wagSpeed: 11 }); act.at = ahead(0.9, 0).clone(); leap(home(tmp), 0.3, 0.12); } } },
    tail: { d: [3.6, 4.2], on(act) { act.spin = true; act.s = Math.random() < 0.5 ? 1 : -1; act.v = 0; rig.pose({ fins: 0.8, pupil: 1 }); act.at = ball('tail', true); snd.say('curious'); }, run(k, act, dt) { // who is that behind me?
      const s = act.s, go = k > 0.2 && k < 0.66; act.v += ((go ? s * 6.2 : 0) - act.v) * Math.min(1, dt * 4); rig.yaw += act.v * dt; want.curl = k < 0.7 ? s * 0.75 : 0; want.wag = k < 0.7 ? 0.15 : 0.8;
      if (k > 0.7) { if (!act.dizzy) { act.dizzy = true; snd.say('surprised'); act.at = player.head; act.spin = false; } const d = 1 - ss(k, 0.9, 1); want.headRoll = Math.sin(k * act.len * 7) * 0.28 * d; want.roll = Math.sin(k * act.len * 7 - 0.8) * 0.12 * d; want.lids = 0.6 + 0.3 * (1 - d); want.pupil = 0.35; } } }, // dizzy
    nod: { d: [6, 7.5], on(act) { act.at = spot; rig.pose({ sit: data.stage < 4 ? 1 : 0, wag: 0.05, wagSpeed: 2, fins: -0.2, breath: 0.65 }); }, run(k, act) { // falls asleep sitting up, and catches itself
      const c = (k * 3) % 1, last = k > 0.667, w = c > 0.8; if (w && last) act.at = player.head; ahead(1.6, w ? 1.1 : 1.1 - 1.1 * ss(c, 0.15, 0.8)); if (w && act.n !== (k * 3 | 0)) { act.n = k * 3 | 0; rig.bump(0.5); if (last) snd.say('murmur'); } want.lids = w ? (last ? 1.1 : 0.7) : 0.55 * (1 - ss(c, 0.1, 0.6)); want.neck = w ? -0.15 : 0.6 * ss(c, 0.15, 0.8); want.headRoll = w ? 0 : 0.18 * ss(c, 0.2, 0.8); want.fins = w ? 0.6 : -0.3; } },
    listen: { d: [2, 2.8], on(act) { act.s = Math.random() < 0.5 ? 1 : -1; act.free = true; rig.pose({ fins: 0.95, neck: -0.3, wag: 0, breath: 0.4, lids: 1.1, pupil: 0.5 }); act.at = V(act.s * R(2.5, 5), R(1, 2.6), R(-4, 0)); }, run(k, act) { want[act.s > 0 ? 'flickL' : 'flickR'] = k > 0.25 && k < 0.6 ? Math.sin(k * 60) * 0.5 : 0; if (k > 0.72) { act.at = player.head; act.free = false; want.neck = 0; want.headRoll = act.s * 0.2; want.wag = 0.5; } } }, // did you hear that?
    dance: { d: [1.6, 2.2], on() { rig.pose({ fins: 1, pupil: 1, wag: 1.2, wagSpeed: 14, neck: -0.2, grin: 0.8 }); snd.say('happy'); }, run(k) { want.tap = k < 0.85 ? 1 : 0; want.roll = Math.sin(k * 22) * 0.05; want.headRoll = Math.sin(k * 11) * 0.16; } }, // paws that can't keep still
  };

  function pool({ joy, still }) {
    const sits = data.stage < 4, p = ['listen', 'paw', 'paw', 'stretch']; if (sits) p.push('scratch', 'wash'); if (small()) p.push('stalk', 'tail');
    if (joy > 0.35) p.push('dance', 'dance'); if (still > 25) p.push('nod', 'nod', 'stretch'); return p;
  }
  function layer(dt, { calm, joy }) {
    const add = rig.add; twitch -= dt; flick = Math.max(0, flick - dt); if (twitch < 0) { twitch = R(1.8, 6); flick = 0.32; side = Math.random() < 0.5 ? 1 : -1; if (calm && Math.random() < 0.25) rig.bump(-0.45); }
    const f = flick > 0 ? Math.sin((0.32 - flick) / 0.32 * Math.PI * 3) * 0.5 : 0; add.flickL = side > 0 ? f : 0; add.flickR = side < 0 ? f : 0; add.tail = calm ? joy * 0.35 : 0; add.wag = calm ? joy * 0.3 : 0;
  }
  return { acts, pool, layer, lend, five };
}
