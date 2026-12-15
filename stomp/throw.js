// KAIJU STOMP: grab cars and buses and throw them at buildings.
//
//   VR:       squeeze the grip near a car (a yellow ring shows which one) and it zips into your claw.
//             Let go mid-swing to throw it; your hand speed sets the throw. A little aim help bends
//             the throw toward the building you were aiming at.
//   Desktop:  hold G to grab the car in front of you, let go to throw where you look.
//   Touch:    hold the GRAB button, let go to throw.
//
// Cars stay in main.js's car list. A held or thrown car is flagged c.held / c.thrown so main.js's
// updateCars leaves it alone; this module moves it and writes it back with api.writeCar.
// Never grabs citizens. Never moves the camera (VR comfort): impacts use haptics and world effects.
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const VR_REACH_XZ = 0.4;    // how close (sideways, x scale) the claw must be to a car to grab it
const VR_REACH_Y = 1.0;     // ...and how low (x scale): no need to touch the floor, the car zips up
const DESK_REACH = 1.8;     // desktop/touch: cars this far ahead (x scale) can be grabbed
const DESK_CONE = 0.82;     // cos of the half-angle in front of you
const ZIP_TIME = 0.14;      // seconds for a grabbed car to fly up into the claw
const THROW_BOOST = 2.0;    // VR hand speed -> car speed
const MIN_THROW = 1.6;      // slowest throw speed (x scale); a gentle toss still goes somewhere
const MAX_THROW = 9;
const FLY_GRAV = -3.2;      // floatier than the world's -4, so throws carry across the street
const ASSIST_COS = Math.cos(THREE.MathUtils.degToRad(24));
const ASSIST_RANGE = 5;     // x scale
const MAX_FLIGHT = 4;       // seconds
// Sticky grip (Colson's playtest: cars fell out of his hand). A firm squeeze grabs, a light one keeps holding,
// and the grip has to stay open for a moment before the car leaves the claw.
const GRAB_AT = 0.45;       // grip value that grabs
const HOLD_AT = 0.12;       // grip value that still holds
const LET_GO_TIME = 0.18;   // seconds the grip must stay open before the car leaves
const THROW_SPEED = 1.1;    // hand speed (m/s, x scale) that counts as a throw; slower = gentle drop

const CAR_WORDS = ['KA-BLAM!', 'BULLSEYE!', 'CAR CRASH!', 'STRIKE!', 'SPECIAL DELIVERY!'];
const BUS_WORDS = ['BUS-TED!', 'MEGA BUS!', 'NEXT STOP: RUBBLE!', 'BUS BOMB!'];
const TRUCK_WORDS = ['SPECIAL DELIVERY!', 'TRUCK SMASH!', 'PARCEL POW!', 'BIG RIG BOOM!'];
const ICE_WORDS = ['ICE CUBE!', 'FROZEN FASTBALL!', 'BRRR-BOOM!'];
const GRAB_WORDS = ['GOTCHA!', 'MINE!', 'GRAB!', 'YOINK!'];

export function createThrower(api) {
  const { scene, hands } = api;
  const held = new Map();   // hand -> { c, zip, from }
  const flying = [];        // { c, vel, spin, t, h }
  const hist = new Map();   // hand -> [{ p, t }] recent claw positions, for a steady throw speed
  const was = new Map();    // hand -> grip pressed last frame
  const aimed = new Map();  // hand -> car under the ring
  let hints = 0;

  // ---- the "you can grab this" ring, one per hand
  const ringGeo = new THREE.RingGeometry(0.05, 0.068, 28).rotateX(-Math.PI / 2);
  const rings = hands.map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffea00, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 5; scene.add(m);
    return m;
  });

  const _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = v3(), _d = v3(), _cam = v3(), _f = v3(), _s = v3();
  const grabbable = (c) => c.alive && !c.flying && !c.held && !c.thrown && !c.stuck;

  function clawOf(h, xr) { return xr ? h.xrClaw : h.deskClaw; }
  const DESK_HOLD = v3(0.12, -0.1, -0.42);
  const VR_HOLD = v3(0, -0.04, -0.115); // claw-local
  function holdPoint(h, xr, out) { // where the car sits: just under the knuckles (flat screens: low right, in view)
    if (!xr) return api.camera.localToWorld(out.copy(DESK_HOLD));
    // in the palm, just in front of the knuckles, so the curled talons wrap round it and you can see it
    return clawOf(h, xr).localToWorld(out.copy(VR_HOLD));
  }

  // nearest car this hand could grab right now
  function findCar(h, xr) {
    const s = api.scale();
    let best = null, bd = Infinity;
    if (xr) {
      const p = h.world;
      if (p.y > VR_REACH_Y * s) return null;
      const r = VR_REACH_XZ * s;
      for (const c of api.cars()) {
        if (!grabbable(c)) continue;
        const d = Math.hypot(c.p.x - p.x, c.p.z - p.z);
        if (d < r && d < bd) { bd = d; best = c; }
      }
    } else {
      api.camera.getWorldPosition(_cam); api.camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
      for (const c of api.cars()) {
        if (!grabbable(c)) continue;
        _d.set(c.p.x - _cam.x, 0, c.p.z - _cam.z);
        const d = _d.length(); if (d > DESK_REACH * s || d < 0.05 * s) continue;
        const cos = _d.dot(_f) / d; if (cos < DESK_CONE) continue;
        const score = d * (2 - cos); // prefer cars straight ahead
        if (score < bd) { bd = score; best = c; }
      }
    }
    return best;
  }

  function grab(h, c, xr) {
    c.held = true; c.flying = false; c.skidYaw = 0;
    const from = c.p.clone();
    held.set(h, { c, zip: 0, from });
    hist.set(h, []);
    api.buzz(h, 0.6, 50);
    api.honk(c.bus || c.truck);
    api.popup(pick(GRAB_WORDS), from.clone().setY(from.y + 0.12 * api.scale()), 0.28 * api.scale(), '#ffea00', 0.7);
  }

  // steady hand velocity from the last ~80 ms of claw positions (world m/s)
  function handVel(h, out) {
    const H = hist.get(h) || [];
    if (H.length < 2) return out.copy(h.vel);
    const a = H[0], b = H[H.length - 1], dt = Math.max(b.t - a.t, 1e-3);
    out.copy(b.p).sub(a.p).divideScalar(dt);
    // a throw usually peaks just before the release; take the faster of the window and the last frame
    if (h.vel.lengthSq() > out.lengthSq()) out.lerp(h.vel, 0.5);
    return out;
  }

  // nudge the throw toward the building you were aiming at (kid-friendly), and solve the arc to reach it
  function assist(from, vel) {
    const s = api.scale();
    const vh = Math.hypot(vel.x, vel.z); if (vh < 0.3 * s) return;
    const fx = vel.x / vh, fz = vel.z / vh;
    let best = null, bs = Infinity, bdist = 0;
    for (const b of api.buildings()) {
      if (b.aliveCount <= 0) continue;
      const dx = b.x - from.x, dz = b.z - from.z, d = Math.hypot(dx, dz);
      if (d < 0.15 * s || d > ASSIST_RANGE * s) continue;
      const cos = (dx * fx + dz * fz) / d;
      if (cos < ASSIST_COS) continue;
      const score = d * (1 + 8 * (1 - cos)); // the nearest building roughly in line wins
      if (score < bs) { bs = score; best = b; bdist = d; }
    }
    if (!best) return;
    const dx = (best.x - from.x) / bdist, dz = (best.z - from.z) / bdist;
    const reach = Math.max(0.1 * s, bdist - Math.min(best.nx, best.nz) * api.CS * 0.35); // aim a bit inside the near wall
    const T = reach / vh, g = FLY_GRAV * s;
    const ty = Math.max(api.CS * 1.5, Math.min(api.bHeight(best) * 0.45, from.y + 0.4 * s));
    const vy = (ty - from.y - 0.5 * g * T * T) / T;
    vel.x = dx * vh; vel.z = dz * vh;
    vel.y = THREE.MathUtils.clamp(vy, vel.y - 2.5 * s, vel.y + 2.5 * s);
  }

  function release(h, xr) {
    const H = held.get(h); held.delete(h);
    if (!H) return;
    const c = H.c, s = api.scale();
    const vel = v3();
    let drop = false;
    if (xr) {
      handVel(h, vel);
      if (vel.length() < THROW_SPEED * s) { vel.set(0, 0, 0); drop = true; } // no real throw: set it down gently
      else {
        vel.multiplyScalar(THROW_BOOST);
        const sp = THREE.MathUtils.clamp(vel.length(), MIN_THROW * s, MAX_THROW * s);
        vel.setLength(sp); assist(c.p, vel);
      }
    } else {
      api.camera.getWorldDirection(_f);
      vel.copy(_f).multiplyScalar(5.5 * s); vel.y += 1.4 * s;
      assist(c.p, vel);
    }
    c.held = false; c.thrown = true;
    flying.push({ c, vel, drop: drop, spin: v3(rnd(-6, 6), rnd(-4, 4), rnd(-6, 6)).multiplyScalar(c.bus || c.truck ? 0.5 : 1), t: 0, h, from: c.p.clone() });
    if (drop) { flying[flying.length - 1].spin.multiplyScalar(0.15); return; }
    const k = Math.min(1, vel.length() / (5 * s));
    api.buzz(h, 0.3 + k * 0.6, 40 + k * 60);
    if (k > 0.1) api.whoosh(k);
  }

  function land(f, hitBuilding, boss) {
    const c = f.c, s = api.scale();
    if (f.drop && !hitBuilding && !boss) { // set down gently: a bounce of confetti, no crater
      c.thrown = false; c.alive = false; c.respawn = rnd(3, 6); api.writeCar(c);
      api.confetti(c.p.x, c.p.y + 0.03, c.p.z, 10, 0.5);
      return 0;
    }
    const r = (c.bus || c.truck ? 0.32 : 0.24) * s * (hitBuilding ? 1 : 0.7);
    const words = c.frozen ? ICE_WORDS : c.bus ? BUS_WORDS : c.truck ? TRUCK_WORDS : CAR_WORDS;
    c.thrown = false; c.alive = false; c.respawn = rnd(5, 9);
    api.writeCar(c);
    const far = f.from.distanceTo(c.p) > 2.4 * s;
    const n = boss ? 0 : api.blastAt(c.p.clone(), r, c.bus || c.truck ? 2.2 : 1.7, {
      word: far && hitBuilding ? ['LONG BOMB!', 'WHAT A THROW!', 'TOUCHDOWN!'] : words, always: hitBuilding,
      color: c.frozen ? 0x80d8ff : undefined, spark: c.frozen ? 0xe1f5fe : undefined, ring: c.frozen ? 0x80d8ff : undefined,
    });
    api.confetti(c.p.x, c.p.y + 0.03, c.p.z, 8, 0.6);
    if (c.frozen) api.shatter();
    if (hitBuilding || boss) {
      api.addScore((c.bus || c.truck ? 150 : 100) + (far ? 100 : 0), c.p.clone().setY(c.p.y + 0.25 * s), null);
      api.goalEvent('throw');
      api.buzz(f.h, 1, 120); // you feel it land, far away
    }
    api.goalEvent('cars');
    return n;
  }

  function updateFlying(dt) {
    const s = api.scale();
    for (let k = flying.length - 1; k >= 0; k--) {
      const f = flying[k], c = f.c;
      if (!c.thrown) { flying.splice(k, 1); continue; }
      f.t += dt;
      const steps = Math.max(1, Math.ceil(f.vel.length() * dt / (api.CS * 0.5)));
      const h = dt / steps;
      let done = false;
      for (let i = 0; i < steps && !done; i++) {
        f.vel.y += FLY_GRAV * s * h * (f.drop ? 0.5 : 1);
        c.p.addScaledVector(f.vel, h);
        if (api.hitAt(c.p)) { land(f, true, false); done = true; }
        else if (api.bossHit(c.p, 0.06 * s, c.bus || c.truck ? 3 : 2)) { land(f, false, true); done = true; }
        else if (c.p.y <= 0.012) { c.p.y = 0.012; land(f, false, false); done = true; }
        else if (f.t > MAX_FLIGHT || Math.abs(c.p.x) > 40 || Math.abs(c.p.z) > 40) { c.thrown = false; c.alive = false; c.respawn = rnd(5, 9); done = true; }
        else api.hitHelis(c.p, 0.1 * s, f.vel);
      }
      if (done) { flying.splice(k, 1); continue; }
      if (Math.random() < 0.7) api.trail(c.p, f.vel, c.frozen);
      c.rot.x += f.spin.x * dt; c.rot.y += f.spin.y * dt; c.rot.z += f.spin.z * dt;
      api.writeCar(c);
    }
  }

  function updateRing(i, c, t) {
    const m = rings[i];
    if (!c) { m.visible = false; return; }
    const s = api.scale();
    m.visible = true;
    m.position.set(c.p.x, c.p.y + 0.006, c.p.z);
    m.scale.setScalar((c.bus || c.truck ? 1.5 : 1) * (1 + Math.sin(t * 9) * 0.12) * Math.max(1, s));
  }

  return {
    get holding() { return held.size > 0; },
    holds(h) { return held.has(h); }, // this hand has a car (its claw curls round it)
    // squeeze: per hand, true while the grip / G key / GRAB button is down
    update(dt, t, xr, squeeze) {
      const now = performance.now() / 1000;
      for (const h of hands) {
        const i = hands.indexOf(h);
        const g = +squeeze(h) || 0; // 0..1 (desktop keys and touch give 1)
        const H = held.get(h);
        const down = g >= (H ? HOLD_AT : GRAB_AT);
        was.set(h, down);
        if (H) {
          const claw = clawOf(h, xr);
          if (!claw) { release(h, xr); updateRing(i, null, t); continue; }
          if (!h.active) { api.writeCar(H.c); updateRing(i, null, t); continue; } // tracking blip: keep it, frozen in place
          // the car zips up into the claw, then rides along with it
          holdPoint(h, xr, _p);
          H.zip = Math.min(1, H.zip + dt / ZIP_TIME);
          const e = 1 - (1 - H.zip) * (1 - H.zip);
          H.c.p.lerpVectors(H.from, _p, e);
          if (H.zip < 1) H.c.p.y += Math.sin(H.zip * Math.PI) * 0.08 * api.scale();
          if (xr) claw.getWorldQuaternion(_q);
          else { api.camera.getWorldQuaternion(_q); _q.multiply(_q2.setFromEuler(_e.set(0.5, -0.9 + Math.sin(t * 2) * 0.1, 0.25))); } // a 3/4 view of the car
          H.c.rot.setFromQuaternion(_q);
          H.c.flying = true; // so writeCar uses c.rot
          api.writeCar(H.c);
          const L = hist.get(h); L.push({ p: h.world.clone(), t: now }); while (L.length > 2 && now - L[0].t > 0.08) L.shift();
          updateRing(i, null, t);
          H.open = down ? 0 : (H.open || 0) + dt;
          // a fast hand opening is a throw: let go now. A slow one has to stay open a moment (ignores grip dips).
          if (H.open > 0 && (!xr || H.open >= LET_GO_TIME || handVel(h, _s).length() >= THROW_SPEED * api.scale())) release(h, xr);
          continue;
        }
        if (!h.active) { updateRing(i, null, t); aimed.delete(h); continue; }
        // only the right claw grabs on a flat screen
        if (!xr && h.side !== 'right') { updateRing(i, null, t); continue; }
        const c = findCar(h, xr);
        if (c && aimed.get(h) !== c) {
          if (xr) api.buzz(h, 0.12, 12);
          if (hints < 2) { hints++; api.popup(xr ? 'SQUEEZE TO GRAB!' : api.touch() ? 'HOLD GRAB!' : 'HOLD G!', c.p.clone().setY(c.p.y + 0.14 * api.scale()), 0.22 * api.scale(), '#ffea00', 1.2); }
        }
        if (c) aimed.set(h, c); else aimed.delete(h);
        updateRing(i, c, t);
        if (down && c) grab(h, c, xr); // squeezing already? it grabs as soon as a car is in reach
      }
      updateFlying(dt);
    },
    // drop everything (new city, back to the menu)
    reset() {
      for (const H of held.values()) { H.c.held = false; H.c.flying = false; H.c.alive = false; H.c.respawn = 1; }
      for (const f of flying) { f.c.thrown = false; f.c.alive = false; f.c.respawn = 1; }
      held.clear(); flying.length = 0; aimed.clear(); was.clear();
      for (const m of rings) m.visible = false;
    },
  };
}
