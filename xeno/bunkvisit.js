// Xeno: what it makes of his bunk. It trots over when something new arrives, when he uses something or sits down there, and now and then by
// itself: a nap on the quilt, a pat at the chime, a sniff at a place that is still empty when he could afford something for it.
// At the bed it lies down facing him: on the foot of it if all of it fits there, or else on the floor in front (LIE). mind.js runs it like a toy with a game of its own.
//   const visit = createBunkVisit({ rig, bunk, view, fx, own, things, snd, motes, player, calm })    calm(): nothing else is going on
//   visit.ask(what)     come and see: an id from GOODS, 'sit' (he sits there), or 'empty-<slot>'
//   visit.ready()  .begin()  .run(dt, kit)  .drop()      for mind.js;  visit.on   what it is doing there, or null
import * as THREE from 'three';
import { GOODS } from './own.js';
import { BUNK, SPOTS, toRoom } from './bunkplaces.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
const STAY = { quilt: 11, moss: 11, tidelamp: 8, musicbox: 12, chime: 5.5, jar: 11, lens: 4.6, sit: 14, empty: 4.2 }, BED = ['quilt', 'moss', 'sit']; // seconds
const LIE = { // in the bunk's metres (bunkplaces.js): where the middle of it lies, how far its body is turned from facing him, how curled up it is
  foot: { x: 0.5, z: -0.08, turn: 0.7, curl: 0.75 }, seated: { x: -0.32, z: 0.02, turn: 0.5, curl: 0.75 }, floor: { x: 0, z: 0.98, turn: 1.25, curl: 0.55 }, beside: { x: -1.2, z: 1.5, turn: 0.45, curl: 0.55 } }; // seated: he sits on the foot himself;  beside: clear of where he stands
const FITS = 0.5; // the biggest size that lies on the bed with nothing over the edge
const EVERY = [70, 130]; // seconds between visits nobody asked for
export function createBunkVisit({ rig, bunk, view, fx, own, things, snd, motes, player, calm }) {
  const want = rig.want, a = V(), b = V(), look = V(), chin = V(), tap = { n: 'FL', p: V() }; let next = null, on = null, slot = null, phase = '', t = 0, wait = R(35, 60), done = 0, up = false, last = '', fly = -1, spot = V(), step = 0, asked = false, side = 0; // side: it stands at that end of the bunk, -1 or 1, and walks round the front to get there
  const held = () => things.items.some(o => o.state === 'held' && ['fruit', 'orb', 'toy'].includes(o.kind)), local = (x, y, z, o = V()) => toRoom(o.set(x, y, z));
  const fits = () => rig.size <= FITS, lies = () => (fits() ? (view.sat && !view.tall ? LIE.seated : LIE.foot) : view.sat ? LIE.beside : LIE.floor), facing = (l, p) => Math.atan2(player.head.x - p.x, player.head.z - p.z) + l.turn;
  const long = () => (rig.anatomy.mouth.z + 0.1) * rig.size; // from its feet to its mouth
  function ownIdea() { // nobody asked: something he has, or an empty place he could fill
    const l = Object.keys(SPOTS), full = l.map(k => bunk.at(k)?.id).filter(Boolean), empty = l.filter(k => !bunk.at(k) && own.awake() && GOODS.some(g => g.slot === k && !own.has(g.id) && own.left() + own.s.bank >= own.price(g))).map(k => 'empty-' + k), pool = [...full.filter(id => id !== 'lens'), ...empty].filter(x => x !== last); return pool.length ? pool[Math.random() * pool.length | 0] : null;
  }
  function pose(o) { rig.pose({ lids: 1, ...o }); }
  const bored = (dt) => { if (!calm()) { wait = Math.max(wait, 12); return; } wait -= dt; if (wait <= 0) { wait = R(...EVERY); next = ownIdea(); } };
  const api = {
    LIE, get up() { return up; }, get on() { return on; }, get phase() { return phase; }, get soon() { return asked; }, item: null, prey: null, ask(what) { if (on === what && phase === 'there' && what !== 'lens') { t = Math.min(t, 1); return; } next = what; asked = true; },
    tick(dt) { bunk.bloom = on === 'moss' && phase === 'there' ? 1 : 0; if (!on) bored(dt); }, ready: () => !!next && !held() && !things.waiting && !things.plea,
    begin() { on = next; next = null; last = on; slot = on.startsWith('empty') ? on.slice(6) : on === 'sit' ? 'bed' : GOODS.find(g => g.id === on)?.slot; phase = 'go'; t = 0; done = 0; step = 0; up = false; if (asked) snd.say('curious'); asked = false; place(); },
    drop() { if (up) rig.perch = null; up = false; want.reach = null; want.paw = null; on = null; phase = ''; },
    run(dt, kit) {
      t += dt; const stop = held() || things.waiting || (next && next !== on); want.fins = 0.6; want.wag = 0.7;
      if (phase === 'go') {
        const p = bunk.mids[slot]; look.lerp(p, Math.min(1, dt * 5)); want.look = look; if (stop) return false; const over = side && here().x * side < 0 && a.z < 1.5; if (kit.go(over ? local(side * 0.3, 0, 1.75, a).clone() : spot, 1.1 + rig.size * 1.2, dt, 0.12) && !over) { t = 0; phase = 'turn'; } else if (t > 12) return false; return true;
      }
      if (phase === 'turn') {
        kit.slow(dt); const bed = BED.includes(on), l = bed && fits(), at = l ? local(lies().x, 0, lies().z) : bed ? player.head : bunk.mids[slot]; if (!(kit.faceTo(at, dt, 5) < 0.2 || t > 2)) return true; t = 0; phase = 'there';
        if (l) { phase = 'hop'; rig.perch = { y: BUNK.top }; up = true; kit.leap(at.setY(BUNK.top), 0.25); } return true;
      }
      if (phase === 'hop') { if (!kit.jumping()) { phase = 'there'; t = 0; } return true; }
      if (phase === 'down') { if (kit.jumping()) return true; return false; }
      kit.slow(dt); const k = t / STAY[slot && on.startsWith('empty') ? 'empty' : on]; if (k >= 1 || stop) { pose({}); want.reach = null; want.paw = null; if (up) { phase = 'down'; rig.perch = null; up = false; kit.leap(local(view.tall ? 1.3 : 0.15, 0, view.tall ? 0.7 : 0.95 + rig.size * 0.3), 0.15, 0.1); return true; } return false; }
      there(dt, k, kit); return true;
    },
  };
  const here = () => bunk.group.worldToLocal(a.copy(rig.pos)); // where it is, as seen from the bunk
  function place() { // where it stands for that
    side = 0;
    if (slot === 'bed') { const l = lies(); if (!fits()) local(l === LIE.beside ? l.x + Math.max(0, 0.8 - rig.size) * 1.4 : l.x, 0, l.z, spot); else local(view.tall ? 1.3 : l.x, 0, view.tall ? 0.7 : 0.95 + rig.size * 0.4, spot); return; }
    if (rig.size > 0.7 && (view.on || view.sat)) { const p = SPOTS[slot].p, far = 0.4 + long() * 0.86 - p[2]; side = (slot === 'frame' ? here().x : p[0]) < 0 ? -1 : 1; local(p[0] + side * 0.87 * far, 0, p[2] + 0.5 * far, spot); return; } // he is close by and a big one would stand in his way: beside the thing, not before it
    const x = clamp(SPOTS[slot].p[0], -0.8, 0.75), z = rig.size > 0.7 ? 0.52 + long() * 0.86 : 0.62 + rig.size * 0.55; local(on === 'lens' ? x + 0.15 : x, 0, on === 'lens' ? z + 0.35 : z, spot);
  }
  const gaze = (p, dt, r = 6) => { look.lerp(p, Math.min(1, dt * r)); want.look = look; };
  function there(dt, k, kit) {
    const big = kit.big(), p = bunk.mids[slot], s = rig.size;
    if (BED.includes(on)) { // lying down, facing him
      if (on === 'moss' && up && t < 2.6) { want.tap = 1; want.pitch = 0.12; want.lids = 0.6; return; } want.tap = 0; const l = lies(), d = THREE.MathUtils.euclideanModulo(facing(l, rig.pos) - rig.yaw + Math.PI, Math.PI * 2) - Math.PI; rig.yaw += clamp(d, -dt * 3, dt * 3);
      want.lie = clamp(t * 1.5 - 0.4, 0, 1); want.curl = l.curl * want.lie; b.copy(player.head); if (on !== 'sit' && t > 1.6) b.y = rig.pos.y + rig.size * 0.6; gaze(b, dt, on === 'sit' || t < 1.6 ? 4 : 1.5); // once its eyes close, its head sinks
      if (on === 'sit') { want.lids = 0.75; want.smile = 0.5; want.wag = 0.5; if (done === 0 && t > 1) { done = 1; snd.say('love'); } return; }
      want.lids = clamp(2.6 - t, 0, 1) * 0.8; want.fins = -0.3; want.wag = 0; want.breath = 0.55; if (done === 0 && t > 0.8) { done = 1; snd.say('yawn'); } if (t > 3.4 + done * 2.4 - 2.4) { done++; snd.say('snore'); } return;
    }
    switch (on) {
      case 'tidelamp': { // pounces at the waves on the floor
        const n = Math.floor(t / 1.6); if (n >= step) { step = n + 1; local(R(-1.2, 1.2), 0, 1.5 + R(0, 0.9), b); snd.say(Math.random() < 0.5 ? 'happy' : 'curious'); } gaze(b, dt, 9); want.pitch = 0.35; want.wag = 1.1; want.wagSpeed = 14; want.pupil = 1; const d = Math.hypot(b.x - rig.pos.x, b.z - rig.pos.z); if (d > 0.35 + s * 0.8) kit.go(b, 1.5 + s, dt, 0.3 + s * 0.6); else { kit.faceTo(b, dt, 5); if (t % 1.6 > 1.1 && !kit.jumping() && !big) kit.leap(a.copy(rig.pos).lerp(b, 0.4).setY(0).clone(), 0.12, 0.05); } break; }
      case 'musicbox': { const q = fx.tunes.playing >= 0 ? fx.tunes.beat : 0; gaze(p, dt, 3); want.sit = big ? 0 : 1; want.lids = 0.55; want.smile = 0.6; want.headRoll = Math.sin(t * 1.9) * 0.3; want.roll = Math.sin(t * 1.9 - 0.4) * 0.07; want.fins = 0.3 + 0.6 * q; want.wag = 0.6; want.wagSpeed = 4; if (t > 2.5 + done * 3.5) { done++; snd.say('murmur'); } if (t > 1 && fx.tunes.playing < 0) t = 99; break; }
      case 'chime': gaze(p, dt, 9); want.pupil = 1; want.neck = -0.3; if (t > 0.7 + step * 1.3 && step < 3) { step++; if (big) want.reach = chin.copy(p); else kit.leap(a.copy(rig.pos).setY(0).clone(), 0.3 + step * 0.05, 0.12); setTimeout(() => { if (on === 'chime' && bunk.at('hook')?.id === 'chime') { bunk.nudge(1.6); } }, 320); } if (big && t % 1.3 > 0.5) want.reach = null; want.wag = 1; break;
      case 'jar': { const n = fx.fly(rig.head, b); if (n < 0) { gaze(p, dt); break; } fly = n; gaze(b, dt, 9); want.pupil = 1; want.wag = 1.1; want.wagSpeed = 13; const d = b.distanceTo(rig.mouth); kit.faceTo(b, dt, 4); want.mouth = d < 0.5 ? 1 : 0.1; if (Math.hypot(b.x - rig.pos.x, b.z - rig.pos.z) > 0.5 + s && !kit.jumping()) kit.go(a.copy(b).setY(0).clone(), 1.2 + s, dt, 0.4 + s * 0.6); else if (!kit.jumping() && t > step * 1.5 + 1) { step++; if (!big) kit.leap(a.copy(rig.pos).setY(0).clone(), clamp(b.y - rig.mouth.y, 0.1, 0.5), 0.1); } if (d < 0.16 + s * 0.12) { fx.catchFly(fly); snd.say('surprised'); } break; }
      case 'lens': { gaze(p, dt, 9); kit.faceTo(p, dt, 6); want.sit = big ? 0 : 1; want.smile = 1; want.fins = 1; want.lids = 1; want.headRoll = Math.sin(step + 1) * 0.12; if (big) kit.attend(); if (t > 2.2 && !done) { done = 1; bunk.snap(); } if (t > 2.6 && done === 1) { done = 2; snd.say('proud'); } break; }

      default: gaze(t < 2.4 ? p : player.head, dt, 7); if (big) want.reach = t < 2.2 ? chin.copy(p).setZ(p.z) : null; else want.neck = -0.2; if (t > 0.4 && !done) { done = 1; snd.play('sniff', { at: rig.mouth }); } want.headRoll = t > 2.4 ? 0.35 : 0; if (done === 1 && t > 2.6) { done = 2; snd.say('curious'); } // an empty place: a sniff, and a look at him
    }
  }
  bunk.onPut = (g) => api.ask(g.id); bunk.onUse = (g, put) => { if (put) api.ask(g.id); }; view.onSit = () => api.ask('sit');
  return api;
}
