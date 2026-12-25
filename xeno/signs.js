// Xeno: how the room shows that he is getting somewhere, without words.
//   The ring in the floor: when petting or playing counts, two sparks drop from Xeno into the ring, run round it and light the next piece.
//   The lamps over the door: one per size. When Xeno grows, or hatches, the light of the full ring flies up and lights the next one.
//   The door: touched, its signs light up one after another and it hums. It stays shut. What is behind it isn't decided, so nothing here hints at it.
//   const signs = createSigns({ ship, motes, snd, buzz })
//   signs.update(dt, { ring, stage, at, live, hands })   every frame. ring 0..1 (care.js), stage 0 = the egg, at = Xeno's middle, live = he is playing, hands = the hands in the headset that aren't pointing at something nearer
//   signs.snap()        show the next values at once, without the show (a fresh start)
//   signs.touch()       the door was touched;  signs.pointsAt(ray)   how far away the door is along this ray, or null
//   signs.now   what is lit { ring, stage, busy }
//   signs.onFly = (from, lamp) => {}   the light leaves for a lamp;  signs.onLand = () => {}
import * as THREE from 'three';

const DROP = 0.6, RUN = 0.9, FLY = 2, STAY = 2.6; // seconds: from Xeno to the ring, round the ring, up to the lamp; and how long the new size is admired first
const AMBER = 0xffa53c, PALE = 0xffe2b0, LILAC = 0xb9a4ff, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = (k) => k * k * (3 - 2 * k);

export function createSigns({ ship, motes, snd, buzz }) {
  const D = ship.dais, a = V(), b = V(), c = V(), start = V(), end = V(), ringR = 0.67; let shown = 0, stage = 0, fresh = true, run = null, fly = null, rest = 0, api = null; const near = [false, false];
  const onRing = (k, side, out) => { const q = side * k * Math.PI; return out.set(D.x + Math.sin(q) * ringR, 0.04, D.z + Math.cos(q) * ringR); }; // k: 0 in front, 1 at the back, the way it fills
  const spark = (p, size, color = AMBER) => { motes.puff(p, { n: 1, color: PALE, speed: 0, size: size * 1.7, life: 0.14, up: 0, spread: 0 }); motes.puff(p, { n: 1, color, speed: 0.05, size, life: 0.6, up: 0.05, spread: 0.01 }); };
  function running(dt, at) { // two sparks: over the edge of the pad, then round to the piece they light
    run.t += dt; const k = run.t / DROP;
    for (const side of [-1, 1]) {
      if (k < 1) { const q = Math.min(0.12, run.to); onRing(q, side, b); if (!run.from) run.from = at.clone(); c.set((run.from.x + b.x) / 2, run.from.y + 0.25, b.z); a.copy(run.from).multiplyScalar((1 - k) ** 2).addScaledVector(c, 2 * k * (1 - k)).addScaledVector(b, k * k); }
      else onRing(THREE.MathUtils.lerp(Math.min(0.12, run.to), run.to, smooth(Math.min(1, (run.t - DROP) / RUN))), side, a);
      spark(a, 0.055);
    }
    if (run.t < DROP + RUN) return; shown = run.to; ship.growth(shown); ship.flare(); for (const side of [-1, 1]) motes.puff(onRing(shown, side, a), { n: 14, color: AMBER, speed: 0.35, size: 0.024, up: 0.35 }); snd.play('ring', { at: a, power: shown }); run = null;
  }
  function flying(dt) { // out of the ring, in one ball, up to the lamp
    fly.t += dt; const t = fly.t; if (t < 0) return; if (!fly.off) { fly.off = true; start.set(D.x, 0.5, D.z + 0.2); end.copy(ship.lamps[fly.stage - 1]); shown = 0; ship.growth(0); snd.play('ringup', { at: start }); api.onFly?.(start, end); }
    if (t < 0.8) { for (let i = 0; i < 2; i++) { onRing(Math.random(), i ? 1 : -1, a).lerp(start, smooth(t / 0.8)); spark(a, 0.05); } return; }
    const k = Math.min(1, (t - 0.8) / FLY), e = smooth(k); c.copy(start).lerp(end, 0.4); c.y = Math.max(start.y, end.y) + 0.5; a.copy(start).multiplyScalar((1 - e) ** 2).addScaledVector(c, 2 * e * (1 - e)).addScaledVector(end, e * e); spark(a, 0.2); motes.puff(a, { n: 2, color: AMBER, speed: 0.15, size: 0.07, life: 0.9, up: -0.1, spread: 0.03 });
    if (k >= 1) { stage = fly.stage; ship.stage(stage, true); motes.puff(end, { n: 40, color: AMBER, speed: 0.9, size: 0.05, life: 1.4 }); snd.play('unlock', { at: end }); fly = null; api.onLand?.(); }
  }
  function touch() { if (rest > 0) return; rest = 1.2; ship.door.wake(); snd.play('sealed', { at: ship.door.at }); for (let i = 0; i < 12; i++) { const q = i / 12 * Math.PI * 2; ship.door.spot(Math.cos(q) * 1.36, Math.sin(q) * 1.36, a); motes.puff(a, { n: 4, color: LILAC, speed: 0.16, size: 0.11, life: 2, up: 0.08, spread: 0.06 }); } }
  function pointsAt(ray) { const d = ray.distanceToPlane(ship.door.plane); if (d === null || d > 9) return null; return ray.at(d, a).distanceTo(ship.door.at) < 1.5 ? d : null; }
  return api = { touch, pointsAt, onFly: null, onLand: null, get now() { return { ring: shown, stage, busy: !!(run || fly) }; }, snap() { fresh = true; },
    update(dt, { ring, stage: s, at, live, hands }) {
      rest -= dt; if (fresh || !live || s < stage || (!s && !stage)) { fresh = false; run = fly = null; shown = ring; stage = s; ship.growth(ring); ship.stage(s); } // the egg's ring just follows its warmth
      else if (fly) flying(dt); else if (s > stage) { run = null; fly = { t: -STAY, stage: s, off: false }; } else if (run) running(dt, at); else if (ring > shown + 0.004) run = { t: 0, to: ring, from: null }; else if (ring < shown) { shown = ring; ship.growth(ring); }
      let point = false; for (const h of hands) { const d = h.on && !h.holding && !h.near ? pointsAt(ray.set(h.palm, h.dir)) : null, close = h.on && h.points.some(p => Math.abs(ship.door.plane.distanceToPoint(p)) < 0.22 && p.distanceTo(ship.door.at) < 1.65); if (close && !near[h.i]) { buzz(h, 0.5, 90); touch(); } near[h.i] = close; if (d !== null) { point = true; if (h.pressed) { buzz(h, 0.5, 90); touch(); } } } ship.door.hover(point);
    } };
}
const ray = new THREE.Ray();
