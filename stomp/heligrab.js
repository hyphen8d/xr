// KAIJU STOMP: grab helicopters out of the air and throw them.
//
//   VR:       reach up and squeeze the grip near a helicopter (a yellow ring shows which one). It sputters and
//             wriggles in your claw. Swing and let go to throw it at a building, another helicopter or the boss.
//             Let go slowly and it flies off, dizzy.
//   Desktop:  hold G while a helicopter is in front of you, let go to throw where you look.
//   Touch:    hold the GRAB button, let go to throw.
//
// Helicopters stay in main.js's heli list. A held or thrown one is flagged hl.grabbed, so main.js's heli
// update and knockHeli leave it alone; this module moves it. Never moves the camera (VR comfort).
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const VR_REACH = 0.24;      // claw within this of a heli (x scale) can grab it
const DESK_REACH = 2.4;     // desktop/touch: helis this far ahead (x scale)
const DESK_CONE = 0.9;      // cos of the half-angle in front of you
const ZIP_TIME = 0.12;
const GRAB_AT = 0.45, HOLD_AT = 0.12, LET_GO_TIME = 0.18, THROW_SPEED = 1.1; // same sticky grip as throw.js
const THROW_BOOST = 2.0, MIN_THROW = 1.6, MAX_THROW = 9;
const FLY_GRAV = -3.2;
const ASSIST_COS = Math.cos(THREE.MathUtils.degToRad(24)), ASSIST_RANGE = 5;
const MAX_FLIGHT = 4;
const VR_HOLD = v3(0, -0.03, -0.12); // claw-local, in the palm like a car

const GRAB_WORDS = ['GOTCHA!', 'HELI-GRAB!', 'CAUGHT ONE!', 'YOINK!'];
const HIT_WORDS = ['HELI-BOMB!', 'WHIRLY-WHAM!', 'CHOPPER CHUCK!', 'SPIN-BOOM!'];
const HELI_HIT = ['HELI-CRASH!', 'TWO FOR ONE!', 'DOUBLE SWAT!'];
const DIZZY_WORDS = ['DIZZY!', 'BYE BYE!', 'WOBBLE!'];

export function createHeliGrab(api) {
  const { scene, hands } = api;
  const held = new Map();   // hand -> { hl, zip, from, open }
  const flying = [];        // { hl, vel, spin, t, h, from }
  const hist = new Map();
  const aimed = new Map();
  let hints = 0, buzzT = 0;

  const ringGeo = new THREE.RingGeometry(0.11, 0.13, 32);
  const rings = hands.map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffea00, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 5; scene.add(m);
    return m;
  });

  const _p = v3(), _d = v3(), _cam = v3(), _f = v3(), _s = v3(), _q = new THREE.Quaternion();
  const grabbable = (hl) => hl.alive && !hl.falling && !hl.grabbed && hl.g.visible;
  const clawOf = (h, xr) => xr ? h.xrClaw : h.deskClaw;

  function findHeli(h, xr) {
    const s = api.scale();
    let best = null, bd = Infinity;
    if (xr) {
      for (const hl of api.helis()) {
        if (!grabbable(hl)) continue;
        const d = hl.g.position.distanceTo(h.world);
        if (d < VR_REACH * s && d < bd) { bd = d; best = hl; }
      }
    } else {
      api.camera.getWorldPosition(_cam); api.camera.getWorldDirection(_f);
      for (const hl of api.helis()) {
        if (!grabbable(hl)) continue;
        _d.copy(hl.g.position).sub(_cam);
        const d = _d.length(); if (d > DESK_REACH * s || d < 0.05 * s) continue;
        const cos = _d.dot(_f) / d; if (cos < DESK_CONE) continue;
        const score = d * (2 - cos);
        if (score < bd) { bd = score; best = hl; }
      }
    }
    return best;
  }

  function grab(h, hl) {
    hl.grabbed = true; hl.stun = 0; hl.aimT = 0;
    if (hl.sight) hl.sight.material.opacity = 0;
    held.set(h, { hl, zip: 0, from: hl.g.position.clone(), open: 0 });
    hist.set(h, []);
    api.buzz(h, 0.7, 60);
    api.sputter();
    api.popup(pick(GRAB_WORDS), hl.g.position.clone().setY(hl.g.position.y + 0.15 * api.scale()), 0.28 * api.scale(), '#ffea00', 0.7);
  }

  function handVel(h, out) {
    const H = hist.get(h) || [];
    if (H.length < 2) return out.copy(h.vel);
    const a = H[0], b = H[H.length - 1], dt = Math.max(b.t - a.t, 1e-3);
    out.copy(b.p).sub(a.p).divideScalar(dt);
    if (h.vel.lengthSq() > out.lengthSq()) out.lerp(h.vel, 0.5);
    return out;
  }

  // bend the throw toward the building you aimed at and solve the arc (same help as car throws)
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
      const score = d * (1 + 8 * (1 - cos));
      if (score < bs) { bs = score; best = b; bdist = d; }
    }
    if (!best) return;
    const dx = (best.x - from.x) / bdist, dz = (best.z - from.z) / bdist;
    const reach = Math.max(0.1 * s, bdist - Math.min(best.nx, best.nz) * api.CS * 0.35);
    const T = reach / vh, g = FLY_GRAV * s;
    const ty = Math.max(api.CS * 1.5, Math.min(api.bHeight(best) * 0.6, from.y));
    const vy = (ty - from.y - 0.5 * g * T * T) / T;
    vel.x = dx * vh; vel.z = dz * vh;
    vel.y = THREE.MathUtils.clamp(vy, vel.y - 2.5 * s, vel.y + 2.5 * s);
  }

  function release(h, xr) {
    const H = held.get(h); held.delete(h);
    if (!H) return;
    const hl = H.hl, s = api.scale(), p = hl.g.position;
    const vel = v3();
    if (xr) {
      handVel(h, vel);
      if (vel.length() < THROW_SPEED * s) { // no real throw: it flies off, dizzy, and comes back later
        hl.grabbed = false; hl.stun = 2.5; hl.shootT = Math.max(hl.shootT, 4);
        api.popup(pick(DIZZY_WORDS), p.clone().setY(p.y + 0.12 * s), 0.22 * s, '#ffffff', 0.8);
        return;
      }
      vel.multiplyScalar(THROW_BOOST);
      vel.setLength(THREE.MathUtils.clamp(vel.length(), MIN_THROW * s, MAX_THROW * s));
    } else {
      api.camera.getWorldDirection(_f);
      vel.copy(_f).multiplyScalar(5.5 * s); vel.y += 1.0 * s;
    }
    assist(p, vel);
    flying.push({ hl, vel, spin: rnd(10, 16) * (Math.random() < 0.5 ? 1 : -1), t: 0, h, from: p.clone() });
    const k = Math.min(1, vel.length() / (5 * s));
    api.buzz(h, 0.3 + k * 0.6, 40 + k * 60);
    if (k > 0.1) api.whoosh(k);
  }

  function land(f, what) { // what: 'building' | 'boss' | 'ground'
    const hl = f.hl, s = api.scale(), p = hl.g.position;
    const far = f.from.distanceTo(p) > 2.4 * s;
    if (what !== 'boss') api.blastAt(p.clone(), 0.3 * s, what === 'building' ? 2.2 : 1.6, {
      word: far && what === 'building' ? ['LONG BOMB!', 'WHAT A THROW!', 'TOUCHDOWN!'] : HIT_WORDS, always: what === 'building',
    });
    api.confetti(p.x, p.y + 0.05, p.z, 40, 1.4);
    api.crash();
    api.addScore(300 + (what !== 'ground' ? 150 : 0) + (far ? 100 : 0), p.clone().setY(p.y + 0.25 * s), null);
    api.goalEvent('helis');
    if (what !== 'ground') api.buzz(f.h, 1, 120);
    hl.grabbed = false; hl.alive = false; hl.g.visible = false; hl.respawn = rnd(5, 9);
  }

  function updateFlying(dt) {
    const s = api.scale();
    for (let k = flying.length - 1; k >= 0; k--) {
      const f = flying[k], hl = f.hl, p = hl.g.position;
      if (!hl.grabbed || !hl.alive) { hl.grabbed = false; flying.splice(k, 1); continue; } // new city / flew home
      f.t += dt;
      const steps = Math.max(1, Math.ceil(f.vel.length() * dt / (api.CS * 0.5)));
      const h = dt / steps;
      let done = false;
      for (let i = 0; i < steps && !done; i++) {
        f.vel.y += FLY_GRAV * s * h;
        p.addScaledVector(f.vel, h);
        if (api.hitAt(p)) { land(f, 'building'); done = true; }
        else if (api.bossHit(p, 0.08 * s, 3)) { land(f, 'boss'); done = true; }
        else if (p.y <= 0.03) { p.y = 0.03; land(f, 'ground'); done = true; }
        else if (f.t > MAX_FLIGHT || Math.abs(p.x) > 40 || Math.abs(p.z) > 40) { hl.grabbed = false; hl.alive = false; hl.g.visible = false; hl.respawn = rnd(5, 9); done = true; }
        else for (const o of api.helis()) if (o !== hl && grabbable(o) && o.g.position.distanceTo(p) < 0.14 * s) { api.knockHeli(o, f.vel, pick(HELI_HIT)); api.buzz(f.h, 0.8, 80); }
      }
      if (done) { flying.splice(k, 1); continue; }
      hl.rotor.rotation.y += dt * 25; hl.tail.rotation.x += dt * 40;
      hl.g.rotation.y += f.spin * dt; hl.g.rotation.z += dt * 4;
      if (Math.random() < 0.7) api.trail(p, f.vel);
    }
  }

  function updateRing(i, hl, t, xr) {
    const m = rings[i];
    if (!hl) { m.visible = false; return; }
    m.visible = true;
    m.position.copy(hl.g.position);
    api.camera.getWorldPosition(_cam); m.lookAt(_cam); // a halo facing you
    m.scale.setScalar((1 + Math.sin(t * 9) * 0.12) * (xr ? 1 : 1.2));
  }

  return {
    get holding() { return held.size > 0; },
    holds(h) { return held.has(h); },
    // squeeze(h): 0..1 grip; busy(h): this hand already has a car
    update(dt, t, xr, squeeze, busy) {
      const now = performance.now() / 1000;
      buzzT -= dt;
      for (const h of hands) {
        const i = hands.indexOf(h);
        const g = +squeeze(h) || 0;
        const H = held.get(h);
        const down = g >= (H ? HOLD_AT : GRAB_AT);
        if (H) {
          const hl = H.hl, claw = clawOf(h, xr);
          if (!hl.alive || !hl.grabbed) { held.delete(h); hl.grabbed = false; updateRing(i, null, t); continue; } // flew home / new city
          if (!claw) { release(h, xr); updateRing(i, null, t); continue; }
          updateRing(i, null, t);
          // the rotor still spins and it wriggles to get free
          hl.rotor.rotation.y += dt * 60; hl.tail.rotation.x += dt * 90;
          if (!h.active) continue; // tracking blip: keep it where it is
          if (xr) claw.localToWorld(_p.copy(VR_HOLD));
          else api.camera.localToWorld(_p.set(0.14, -0.06, -0.5));
          H.zip = Math.min(1, H.zip + dt / ZIP_TIME);
          const e = 1 - (1 - H.zip) * (1 - H.zip);
          hl.g.position.lerpVectors(H.from, _p, e);
          if (xr) claw.getWorldQuaternion(_q); else api.camera.getWorldQuaternion(_q);
          hl.g.quaternion.copy(_q);
          hl.g.rotation.z += Math.sin(t * 23) * 0.18; hl.g.rotation.x += Math.sin(t * 17) * 0.1;
          if (buzzT <= 0) { buzzT = 0.12; api.buzz(h, 0.18, 40); if (Math.random() < 0.3) api.sputter(); }
          const L = hist.get(h); L.push({ p: h.world.clone(), t: now }); while (L.length > 2 && now - L[0].t > 0.08) L.shift();
          H.open = down ? 0 : H.open + dt;
          if (H.open > 0 && (!xr || H.open >= LET_GO_TIME || handVel(h, _s).length() >= THROW_SPEED * api.scale())) release(h, xr);
          continue;
        }
        if (!h.active || busy(h) || (!xr && h.side !== 'right')) { updateRing(i, null, t); aimed.delete(h); continue; }
        const hl = findHeli(h, xr);
        if (hl && aimed.get(h) !== hl) {
          if (xr) api.buzz(h, 0.12, 12);
          if (hints < 2) { hints++; api.popup(xr ? 'SQUEEZE TO GRAB!' : api.touch() ? 'HOLD GRAB!' : 'HOLD G!', hl.g.position.clone().setY(hl.g.position.y + 0.16 * api.scale()), 0.22 * api.scale(), '#ffea00', 1.2); }
        }
        if (hl) aimed.set(h, hl); else aimed.delete(h);
        updateRing(i, hl, t, xr);
        if (down && hl) grab(h, hl);
      }
      updateFlying(dt);
    },
    reset() {
      for (const H of held.values()) H.hl.grabbed = false;
      for (const f of flying) f.hl.grabbed = false;
      held.clear(); flying.length = 0; aimed.clear();
      for (const m of rings) m.visible = false;
    },
  };
}
