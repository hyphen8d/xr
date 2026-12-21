// KAIJU STOMP: grab the elevated train, with all its cars still hooked on, and throw it.
//
//   VR:       squeeze the grip near any train car (a yellow ring shows which one). That car comes into your
//             claw and the rest of the train dangles from it like a chain. Swing it around: dangling cars
//             smash what they hit. Let go mid-swing and the whole train flies. Let go slowly and it drops.
//   Desktop:  hold G with the train in front of you, let go to throw where you look.
//   Touch:    hold the GRAB button, let go to throw.
//
// The train stays in life.js. While grabbed or flying it is flagged train.grabbed, so life.js stops driving
// it along the track and won't derail it; this module moves the cars (c.p, c.rot) and life.js still draws them.
// When the thrown cars have landed, life.js's wreck timer fades them out and puts the train back on the track.
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const VR_REACH = 0.24;      // claw within this of a car's middle (x scale)
const DESK_REACH = 2.4, DESK_CONE = 0.88;
const ZIP_TIME = 0.16;
const GRAB_AT = 0.45, HOLD_AT = 0.12, LET_GO_TIME = 0.18, THROW_SPEED = 1.1; // same sticky grip as throw.js
const THROW_BOOST = 1.8, MIN_THROW = 1.6, MAX_THROW = 8;
const FLY_GRAV = -3.2, GRAV = -6;
const ASSIST_COS = Math.cos(THREE.MathUtils.degToRad(24)), ASSIST_RANGE = 5;
const LINK = 0.3;           // gap between dangling cars (a bit tighter than on the track)
const FLAIL_SPEED = 1.4;    // a dangling car moving this fast (m/s) smashes what it hits
const VR_HOLD = v3(0, -0.035, -0.12);
const X = v3(1, 0, 0);

const GRAB_WORDS = ['ALL ABOARD!', 'CHOO CHOO!', 'TRAIN GRAB!', 'GOTCHA!'];
const FLAIL_WORDS = ['WHAM!', 'CHOO-CHOO WHIP!', 'TRAIN SWING!', 'KA-CLANK!'];
const HIT_WORDS = ['TRAIN WRECK!', 'EXPRESS DELIVERY!', 'LAST STOP!', 'CHOO CHOO BOOM!'];

export function createTrainGrab(api) {
  const { scene, hands } = api;
  const train = api.train;
  const n = train.cars.length;
  let held = null;          // { h, k (car in the claw), zip, from, open }
  let flying = null;        // { t, h, from, cars: [{ vel, spin, done }] }
  const prev = train.cars.map(() => v3()); // last frame's car positions (verlet chain)
  const vel = train.cars.map(() => v3());
  const hitCd = new Float32Array(n);
  const hist = [];
  const aimed = new Map();
  let hints = 0, buzzT = 0;

  const ringGeo = new THREE.RingGeometry(0.1, 0.12, 32).rotateX(-Math.PI / 2);
  const rings = hands.map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffea00, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 5; scene.add(m);
    return m;
  });

  const _p = v3(), _d = v3(), _cam = v3(), _f = v3(), _s = v3(), _q = new THREE.Quaternion();
  const onTrack = () => !train.grabbed && !train.gone && train.wreck <= 0;
  const clawOf = (h, xr) => xr ? h.xrClaw : h.deskClaw;
  const mid = (c, out) => out.set(c.p.x, c.p.y + 0.045, c.p.z); // the middle of a car (c.p is at its wheels)

  function findCar(h, xr) {
    if (!onTrack()) return -1;
    const s = api.scale();
    let best = -1, bd = Infinity;
    if (xr) {
      for (let k = 0; k < n; k++) {
        const d = mid(train.cars[k], _p).distanceTo(h.world);
        if (d < VR_REACH * s && d < bd) { bd = d; best = k; }
      }
    } else {
      api.camera.getWorldPosition(_cam); api.camera.getWorldDirection(_f);
      for (let k = 0; k < n; k++) {
        _d.copy(mid(train.cars[k], _p)).sub(_cam);
        const d = _d.length(); if (d > DESK_REACH * s) continue;
        const cos = _d.dot(_f) / d; if (cos < DESK_CONE) continue;
        const score = d * (2 - cos);
        if (score < bd) { bd = score; best = k; }
      }
    }
    return best;
  }

  function grab(h, k) {
    train.grabbed = true;
    held = { h, k, zip: 0, from: train.cars[k].p.clone(), open: 0 };
    for (let i = 0; i < n; i++) { prev[i].copy(train.cars[i].p); hitCd[i] = 0.3; }
    hist.length = 0;
    api.buzz(h, 0.8, 70);
    api.whistle();
    const c = train.cars[k];
    api.popup(pick(GRAB_WORDS), c.p.clone().setY(c.p.y + 0.18 * api.scale()), 0.3 * api.scale(), '#ffea00', 0.8);
  }

  function handVel(h, out) {
    if (hist.length < 2) return out.copy(h.vel);
    const a = hist[0], b = hist[hist.length - 1], dt = Math.max(b.t - a.t, 1e-3);
    out.copy(b.p).sub(a.p).divideScalar(dt);
    if (h.vel.lengthSq() > out.lengthSq()) out.lerp(h.vel, 0.5);
    return out;
  }

  // point each car along the chain (cars face +x on the track)
  function orient(i) {
    const c = train.cars[i];
    const a = train.cars[Math.max(0, i - 1)].p, b = train.cars[Math.min(n - 1, i + 1)].p;
    _d.copy(a).sub(b); if (_d.lengthSq() < 1e-6) return;
    _q.setFromUnitVectors(X, _d.normalize());
    c.rot.setFromQuaternion(_q);
  }

  // the dangling chain: verlet with fixed links, the held car pinned in the claw
  function updateChain(dt, pin) {
    const cars = train.cars, k = held.k;
    const g = GRAV * dt * dt;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const p = cars[i].p;
      _d.copy(p).sub(prev[i]).multiplyScalar(0.985); // a little air drag so it settles
      prev[i].copy(p);
      p.add(_d); p.y += g;
    }
    prev[k].copy(cars[k].p); cars[k].p.copy(pin);
    for (let it = 0; it < 4; it++) {
      for (let i = k; i < n - 1; i++) link(cars[i].p, cars[i + 1].p);       // behind the held car
      for (let i = k; i > 0; i--) link(cars[i].p, cars[i - 1].p);           // in front of it
      for (let i = 0; i < n; i++) if (cars[i].p.y < 0.01) cars[i].p.y = 0.01;
    }
    for (let i = 0; i < n; i++) { vel[i].copy(cars[i].p).sub(prev[i]).divideScalar(Math.max(dt, 1e-3)); orient(i); }
  }
  function link(a, b) { // a is nearer the claw and stays put
    _s.copy(b).sub(a); const d = _s.length() || 1e-4;
    b.copy(a).addScaledVector(_s, LINK / d);
  }

  // dangling cars that swing into buildings, helicopters or the boss smash them
  function flail(dt) {
    const s = api.scale();
    for (let i = 0; i < n; i++) {
      if (i === held.k) continue;
      hitCd[i] -= dt;
      if (hitCd[i] > 0 || vel[i].length() < FLAIL_SPEED * s) continue;
      const p = mid(train.cars[i], _p);
      const hitB = api.hitAt(p), hitBoss = !hitB && api.bossHit(p, 0.08 * s, 2);
      api.hitHelis(p, 0.14 * s, vel[i]);
      if (!hitB && !hitBoss) continue;
      hitCd[i] = 0.25;
      if (hitB) api.blastAt(p.clone(), 0.16 * s, 1.4, { word: FLAIL_WORDS });
      api.buzz(held.h, 0.9, 70);
    }
  }

  function assist(from, v) {
    const s = api.scale();
    const vh = Math.hypot(v.x, v.z); if (vh < 0.3 * s) return;
    const fx = v.x / vh, fz = v.z / vh;
    let best = null, bs = Infinity, bdist = 0;
    for (const b of api.buildings()) {
      if (b.aliveCount <= 0) continue;
      const dx = b.x - from.x, dz = b.z - from.z, d = Math.hypot(dx, dz);
      if (d < 0.15 * s || d > ASSIST_RANGE * s) continue;
      const cos = (dx * fx + dz * fz) / d;
      if (cos < ASSIST_COS) continue;
      const score = d * (1 + 8 * (1 - cos));
      if (score < bs) { bs = score; best = b; bdist = d; }
    }
    if (!best) return;
    const dx = (best.x - from.x) / bdist, dz = (best.z - from.z) / bdist;
    const reach = Math.max(0.1 * s, bdist - Math.min(best.nx, best.nz) * api.CS * 0.35);
    const T = reach / vh, g = FLY_GRAV * s;
    const ty = Math.max(api.CS * 1.5, Math.min(api.bHeight(best) * 0.45, from.y + 0.4 * s));
    const vy = (ty - from.y - 0.5 * g * T * T) / T;
    v.x = dx * vh; v.z = dz * vh;
    v.y = THREE.MathUtils.clamp(vy, v.y - 2.5 * s, v.y + 2.5 * s);
  }

  function release(xr) {
    const H = held; held = null;
    if (!H) return;
    const s = api.scale(), h = H.h, cars = train.cars;
    const lead = v3();
    if (xr) {
      handVel(h, lead);
      if (lead.length() < THROW_SPEED * s) { // no real throw: the train just drops (it fades and goes back on the track)
        for (let i = 0; i < n; i++) cars[i].v.copy(vel[i]).multiplyScalar(0.5);
        for (const c of cars) c.spin.set(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2));
        train.grabbed = false; train.wreck = 3;
        return;
      }
      lead.multiplyScalar(THROW_BOOST);
      lead.setLength(THREE.MathUtils.clamp(lead.length(), MIN_THROW * s, MAX_THROW * s));
    } else {
      api.camera.getWorldDirection(_f);
      lead.copy(_f).multiplyScalar(5 * s); lead.y += 1.2 * s;
    }
    assist(cars[H.k].p, lead);
    // the whole train goes with it: each car keeps a bit of its own swing, so they fan out a little
    flying = { t: 0, h, from: cars[H.k].p.clone(), cars: cars.map((c, i) => ({
      vel: i === H.k ? lead.clone() : lead.clone().multiplyScalar(rnd(0.8, 0.95)).addScaledVector(vel[i], 0.25),
      spin: v3(rnd(-6, 6), rnd(-3, 3), rnd(-6, 6)), done: false,
    })) };
    const k = Math.min(1, lead.length() / (5 * s));
    api.buzz(h, 0.4 + k * 0.6, 60 + k * 60);
    api.whoosh(Math.max(0.3, k));
  }

  function landCar(F, i, what) {
    const c = train.cars[i], s = api.scale(), p = mid(c, v3());
    F.cars[i].done = true;
    const far = flying.from.distanceTo(p) > 2.4 * s;
    if (what !== 'boss') api.blastAt(p.clone(), (what === 'building' ? 0.26 : 0.2) * s, what === 'building' ? 2.0 : 1.5, {
      word: far && what === 'building' ? ['LONG BOMB!', 'WHAT A THROW!', 'TOUCHDOWN!'] : HIT_WORDS, always: what === 'building',
    });
    api.confetti(p.x, p.y, p.z, 14, 0.9);
    api.addScore((what === 'ground' ? 80 : 200) + (far ? 100 : 0), p.clone().setY(p.y + 0.25 * s), null);
    if (what !== 'ground') api.buzz(F.h, 1, 100);
    c.v.copy(F.cars[i].vel).multiplyScalar(0.15); c.spin.copy(F.cars[i].spin).multiplyScalar(0.3);
  }

  function updateFlying(dt) {
    const F = flying, s = api.scale(), cars = train.cars;
    if (!train.grabbed) { flying = null; return; } // new city
    F.t += dt;
    let left = 0;
    for (let i = 0; i < n; i++) {
      const f = F.cars[i], c = cars[i];
      if (f.done) continue;
      const steps = Math.max(1, Math.ceil(f.vel.length() * dt / (api.CS * 0.5)));
      const hdt = dt / steps;
      for (let j = 0; j < steps && !f.done; j++) {
        f.vel.y += FLY_GRAV * s * hdt;
        c.p.addScaledVector(f.vel, hdt);
        mid(c, _p);
        if (api.hitAt(_p)) landCar(F, i, 'building');
        else if (api.bossHit(_p, 0.08 * s, 3)) landCar(F, i, 'boss');
        else if (c.p.y <= 0.01) { c.p.y = 0.01; landCar(F, i, 'ground'); }
        else if (F.t > 4) f.done = true;
        else api.hitHelis(_p, 0.14 * s, f.vel);
      }
      c.rot.x += f.spin.x * dt; c.rot.y += f.spin.y * dt; c.rot.z += f.spin.z * dt;
      if (!f.done) { left++; if (Math.random() < 0.5) api.trail(_p, f.vel); }
    }
    if (!left) { // all down: let life.js tumble them to a stop, fade them and put the train back on the track
      flying = null; train.grabbed = false; train.wreck = 2.5;
      api.goalEvent('train');
    }
  }

  function updateRing(i, k, t) {
    const m = rings[i];
    if (k < 0) { m.visible = false; return; }
    const c = train.cars[k];
    m.visible = true;
    m.position.set(c.p.x, c.p.y + 0.11, c.p.z);
    m.scale.setScalar((1 + Math.sin(t * 9) * 0.12) * 1.4);
  }

  return {
    get holding() { return !!held; },
    holds(h) { return !!held && held.h === h; },
    // squeeze(h): 0..1 grip; busy(h): this hand already holds something else
    update(dt, t, xr, squeeze, busy) {
      const now = performance.now() / 1000;
      buzzT -= dt;
      if (held && !train.grabbed) held = null; // new city
      for (const h of hands) {
        const i = hands.indexOf(h);
        const g = +squeeze(h) || 0;
        if (held && held.h === h) {
          updateRing(i, -1, t);
          const claw = clawOf(h, xr);
          if (!claw) { release(xr); continue; }
          if (!h.active) continue; // tracking blip: hang on
          if (xr) claw.localToWorld(_p.copy(VR_HOLD));
          else api.camera.localToWorld(_p.set(0.16, -0.12, -0.55));
          held.zip = Math.min(1, held.zip + dt / ZIP_TIME);
          const e = 1 - (1 - held.zip) * (1 - held.zip);
          _p.lerpVectors(held.from, _p, e).y -= 0.045; // c.p is at the wheels; the claw holds the middle
          updateChain(dt, _p);
          if (held.zip >= 1) flail(dt);
          if (buzzT <= 0) { buzzT = 0.15; api.buzz(h, 0.15, 40); }
          hist.push({ p: h.world.clone(), t: now }); while (hist.length > 2 && now - hist[0].t > 0.08) hist.shift();
          const down = g >= HOLD_AT;
          held.open = down ? 0 : held.open + dt;
          if (held.open > 0 && (!xr || held.open >= LET_GO_TIME || handVel(h, _s).length() >= THROW_SPEED * api.scale())) release(xr);
          continue;
        }
        if (held || flying || !h.active || busy(h) || (!xr && h.side !== 'right')) { updateRing(i, -1, t); aimed.delete(h); continue; }
        const k = findCar(h, xr);
        if (k >= 0 && aimed.get(h) !== k) {
          if (xr) api.buzz(h, 0.12, 12);
          if (hints < 1) { hints++; const c = train.cars[k]; api.popup(xr ? 'SQUEEZE TO GRAB!' : api.touch() ? 'HOLD GRAB!' : 'HOLD G!', c.p.clone().setY(c.p.y + 0.22 * api.scale()), 0.22 * api.scale(), '#ffea00', 1.2); }
        }
        if (k >= 0) aimed.set(h, k); else aimed.delete(h);
        updateRing(i, k, t);
        if (g >= GRAB_AT && k >= 0) grab(h, k);
      }
      if (flying) updateFlying(dt);
    },
    reset() {
      held = null; flying = null; train.grabbed = false; aimed.clear();
      for (const m of rings) m.visible = false;
    },
  };
}
