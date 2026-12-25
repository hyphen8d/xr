// Xeno: what it makes of his bunk. It trots over when something new arrives, when he uses something or sits down there, and now and then by
// itself: a nap on the quilt, a pat at the chime, a sniff at a place that is still empty when he could afford something for it.
// A small one hops up onto the bed; a big one rests its chin on the edge. mind.js runs it like a toy with a game of its own.
//   const visit = createBunkVisit({ rig, bunk, view, fx, own, things, snd, motes, player, calm })    calm(): nothing else is going on
//   visit.ask(what)     come and see: an id from GOODS, 'sit' (he sits there), or 'empty-<slot>'
//   visit.ready()  .begin()  .run(dt, kit)  .drop()      for mind.js;  visit.on   what it is doing there, or null
import * as THREE from 'three';
import { GOODS } from './own.js';
import { BUNK, SPOTS, toRoom } from './bunkplaces.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
const STAY = { quilt: 11, moss: 11, emberlamp: 8, tidelamp: 8, musicbox: 12, chime: 5.5, jar: 11, lens: 4.6, comets: 7, icemoon: 7, sit: 14, empty: 4.2 }, SKY = ['comets', 'icemoon'], BED = ['quilt', 'moss', 'sit']; // seconds
const EVERY = [70, 130]; // seconds between visits nobody asked for
export function createBunkVisit({ rig, bunk, view, fx, own, things, snd, motes, player, calm }) {
  const want = rig.want, a = V(), b = V(), look = V(), chin = V(), tap = { n: 'FL', p: V() }; let next = null, on = null, slot = null, phase = '', t = 0, wait = R(35, 60), done = 0, up = false, last = '', fly = -1, spot = V(), step = 0, asked = false;
  const held = () => things.items.some(o => o.state === 'held' && ['fruit', 'orb', 'toy'].includes(o.kind)), local = (x, y, z, o = V()) => toRoom(o.set(x, y, z));
  const long = () => (rig.anatomy.mouth.z + 0.1) * rig.size; // from its feet to its mouth
  function ownIdea() { // nobody asked: something he has, or an empty place he could fill
    const l = Object.keys(SPOTS), full = l.map(k => bunk.at(k)?.id).filter(Boolean), empty = l.filter(k => !bunk.at(k) && own.awake() && GOODS.some(g => g.slot === k && !own.has(g.id) && own.left() + own.s.bank >= own.price(g))).map(k => 'empty-' + k), pool = [...full.filter(id => id !== 'lens'), ...empty].filter(x => x !== last); return pool.length ? pool[Math.random() * pool.length | 0] : null;
  }
  function pose(o) { rig.pose({ lids: 1, ...o }); }
  const bored = (dt) => { if (!calm()) { wait = Math.max(wait, 12); return; } wait -= dt; if (wait <= 0) { wait = R(...EVERY); next = ownIdea(); } };
  const api = {
    get on() { return on; }, get phase() { return phase; }, get soon() { return asked; }, item: null, prey: null, ask(what) { if (on === what && phase === 'there' && what !== 'lens') { t = Math.min(t, 1); return; } next = what; asked = true; },
    tick(dt) { bunk.bloom = on === 'moss' && phase === 'there' ? 1 : 0; if (!on) bored(dt); }, ready: () => !!next && !held() && !things.waiting && !things.plea,
    begin() { on = next; next = null; last = on; slot = on.startsWith('empty') ? on.slice(6) : on === 'sit' ? 'bed' : GOODS.find(g => g.id === on)?.slot; phase = 'go'; t = 0; done = 0; step = 0; up = false; if (asked) snd.say('curious'); asked = false; place(); },
    drop() { if (up) rig.perch = null; up = false; want.reach = null; want.paw = null; on = null; phase = ''; },
    run(dt, kit) {
      t += dt; const stop = held() || things.waiting || (next && next !== on); want.fins = 0.6; want.wag = 0.7;
      if (phase === 'go') {
        const p = bunk.mids[slot]; look.lerp(SKY.includes(on) ? a.set(0.6, 2.4, -12) : p, Math.min(1, dt * 5)); want.look = look; if (stop) return false; if (kit.go(spot, 1.1 + rig.size * 1.2, dt, 0.12)) { t = 0; phase = 'turn'; } else if (t > 12) return false; return true;
      }
      if (phase === 'turn') { kit.slow(dt); const l = BED.includes(on) && !kit.big(); if (kit.faceTo(l ? local(0.05, 0, 0) : SKY.includes(on) ? a.set(0.6, 0, -12) : bunk.mids[slot], dt, 5) < 0.2 || t > 2) { t = 0; if (l) { phase = 'hop'; rig.perch = { y: BUNK.top }; up = true; kit.leap(local(view.tall ? -0.22 : view.sat ? -0.4 : 0.02, BUNK.top, view.tall ? 0.14 : 0.02), 0.25); } else phase = 'there'; } return true; }
      if (phase === 'hop') { if (!kit.jumping()) { phase = 'there'; t = 0; } return true; }
      if (phase === 'down') { if (kit.jumping()) return true; return false; }
      kit.slow(dt); const k = t / STAY[slot && on.startsWith('empty') ? 'empty' : on]; if (k >= 1 || stop) { pose({}); want.reach = null; want.paw = null; if (up) { phase = 'down'; rig.perch = null; up = false; kit.leap(local(0.15, 0, 0.95 + rig.size * 0.3), 0.15, 0.1); return true; } return false; }
      there(dt, k, kit); return true;
    },
  };
  function place() { // where it stands for that
    if (SKY.includes(on)) { spot.set(R(-0.6, 0.4), 0, -7.6 + long()); return; } const x = clamp(slot === 'bed' ? (view.tall ? -0.36 : view.sat ? -0.35 : 0) : SPOTS[slot].p[0], -0.8, 0.75), z = rig.size > 0.7 ? 0.52 + long() * (slot === 'bed' ? 0.98 : 0.86) : slot === 'bed' ? 0.95 + rig.size * 0.4 : 0.62 + rig.size * 0.55; local(on === 'lens' ? x + 0.15 : x, 0, on === 'lens' ? z + 0.35 : z, spot);
  }
  const gaze = (p, dt, r = 6) => { look.lerp(p, Math.min(1, dt * r)); want.look = look; };
  function there(dt, k, kit) {
    const big = kit.big(), p = bunk.mids[slot], s = rig.size;
    if (BED.includes(on)) { // up on the bed, or the chin on its edge
      if (on === 'moss' && t < 2.6) { want.tap = 1; want.pitch = 0.12; want.lids = 0.6; if (big) chinUp(dt); return; } want.tap = 0;
      if (up) { const y = BUNK.turn + (on === 'sit' ? 0.7 : 0.35), d = THREE.MathUtils.euclideanModulo(y - rig.yaw + Math.PI, Math.PI * 2) - Math.PI; rig.yaw += clamp(d, -dt * 3, dt * 3); } else chinUp(dt);
      if (on === 'sit') { want.lie = big ? 0 : clamp(t - 0.8, 0, 1); gaze(player.head, dt, 4); want.lids = 0.75; want.smile = 0.5; want.wag = 0.5; if (done === 0 && t > 1) { done = 1; snd.say('love'); } return; }
      want.lie = big ? 0 : 1; want.curl = big ? 0 : 0.7; want.lids = clamp(1.6 - t, 0, 1) * 0.8; want.fins = -0.3; want.wag = 0; want.breath = 0.55; want.look = null; if (done === 0 && t > 0.8) { done = 1; snd.say('yawn'); } if (t > 3.4 + done * 2.4 - 2.4) { done++; snd.say('snore'); } return;
    }
    switch (on) {
      case 'emberlamp': gaze(t % 5 < 3 ? p : player.head, dt, 3); want.sit = big ? 0 : 1; want.lids = 0.5; want.smile = 0.4; if (t > 2 && !done) { done = 1; snd.say('yawn'); } want.mouth = done && t < 3.6 ? Math.sin((t - 2) / 1.6 * Math.PI) * 0.8 : 0; if (t > 4) want.lie = big ? 0 : 1; break;
      case 'tidelamp': { // pounces at the waves on the floor
        const n = Math.floor(t / 1.6); if (n >= step) { step = n + 1; local(R(-1.2, 1.2), 0, 1.5 + R(0, 0.9), b); snd.say(Math.random() < 0.5 ? 'happy' : 'curious'); } gaze(b, dt, 9); want.pitch = 0.35; want.wag = 1.1; want.wagSpeed = 14; want.pupil = 1; const d = Math.hypot(b.x - rig.pos.x, b.z - rig.pos.z); if (d > 0.35 + s * 0.8) kit.go(b, 1.5 + s, dt, 0.3 + s * 0.6); else { kit.faceTo(b, dt, 5); if (t % 1.6 > 1.1 && !kit.jumping() && !big) kit.leap(a.copy(rig.pos).lerp(b, 0.4).setY(0).clone(), 0.12, 0.05); } break; }
      case 'musicbox': { const q = fx.tunes.playing >= 0 ? fx.tunes.beat : 0; gaze(p, dt, 3); want.sit = big ? 0 : 1; want.lids = 0.55; want.smile = 0.6; want.headRoll = Math.sin(t * 1.9) * 0.3; want.roll = Math.sin(t * 1.9 - 0.4) * 0.07; want.fins = 0.3 + 0.6 * q; want.wag = 0.6; want.wagSpeed = 4; if (t > 2.5 + done * 3.5) { done++; snd.say('murmur'); } if (t > 1 && fx.tunes.playing < 0) t = 99; break; }
      case 'chime': gaze(p, dt, 9); want.pupil = 1; want.neck = -0.3; if (t > 0.7 + step * 1.3 && step < 3) { step++; if (big) want.reach = chin.copy(p); else kit.leap(a.copy(rig.pos).setY(0).clone(), 0.3 + step * 0.05, 0.12); setTimeout(() => { if (on === 'chime' && bunk.at('hook')?.id === 'chime') { bunk.nudge(1.6); fx.chime(p, 0.4); } }, 320); } if (big && t % 1.3 > 0.5) want.reach = null; want.wag = 1; break;
      case 'jar': { const n = fx.fly(rig.head, b); if (n < 0) { gaze(p, dt); break; } fly = n; gaze(b, dt, 9); want.pupil = 1; want.wag = 1.1; want.wagSpeed = 13; const d = b.distanceTo(rig.mouth); kit.faceTo(b, dt, 4); want.mouth = d < 0.5 ? 1 : 0.1; if (Math.hypot(b.x - rig.pos.x, b.z - rig.pos.z) > 0.5 + s && !kit.jumping()) kit.go(a.copy(b).setY(0).clone(), 1.2 + s, dt, 0.4 + s * 0.6); else if (!kit.jumping() && t > step * 1.5 + 1) { step++; if (!big) kit.leap(a.copy(rig.pos).setY(0).clone(), clamp(b.y - rig.mouth.y, 0.1, 0.5), 0.1); } if (d < 0.16 + s * 0.12) { fx.catchFly(fly); snd.say('surprised'); } break; }
      case 'lens': { gaze(p, dt, 9); kit.faceTo(p, dt, 6); want.sit = big ? 0 : 1; want.smile = 1; want.fins = 1; want.lids = 1; want.headRoll = Math.sin(step + 1) * 0.12; if (big) kit.attend(); if (t > 2.2 && !done) { done = 1; bunk.snap(); } if (t > 2.6 && done === 1) { done = 2; snd.say('proud'); } break; }
      case 'comets': case 'icemoon': a.set(on === 'icemoon' ? 1.5 : Math.sin(t * 0.7) * 5, on === 'icemoon' ? 3 : 4 + Math.sin(t), -13); gaze(a, dt, 3); kit.faceTo(a, dt, 2); want.neck = -0.3; want.wag = 0.9; want.pupil = 0.9; want.sit = big ? 0 : clamp(t - 1, 0, 1); if (!done && t > 1) { done = 1; snd.say(on === 'comets' ? 'surprised' : 'curious'); } if (done === 1 && t > 4) { done = 2; snd.say('happy'); } break;
      default: gaze(t < 2.4 ? p : player.head, dt, 7); if (big) want.reach = t < 2.2 ? chin.copy(p).setZ(p.z) : null; else want.neck = -0.2; if (t > 0.4 && !done) { done = 1; snd.play('sniff', { at: rig.mouth }); } want.headRoll = t > 2.4 ? 0.35 : 0; if (done === 1 && t > 2.6) { done = 2; snd.say('curious'); } // an empty place: a sniff, and a look at him
    }
  }
  function chinUp(dt) { want.reach = local(view.tall ? -0.26 : view.sat ? -0.3 : 0.05, BUNK.top + 0.13, 0.4, chin); want.lids = 0.4; want.neck = 0.2; }
  bunk.onPut = (g) => api.ask(g.id); bunk.onUse = (g, put) => { if (put) api.ask(g.id); }; view.onSit = () => api.ask('sit');
  return api;
}
