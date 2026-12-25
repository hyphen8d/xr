// Xeno: the player catches the Firefly Jar's lights too (bunkfx.js keeps them; here is only what hands and taps do to them).
// In the headset a few always drift about within reach. Touch one, or hold a free hand still and one comes by itself: it rests there,
// glowing, for a moment and flies on. A quick swat ends in sparks, as when Xeno snaps one up. On a screen a tap brings one close.
//   const catching = createFlyCatch({ fx, rig, player, camera, snd, buzz })
//   catching.point(ray, best)    { kind: 'fly', i, p, d } if one is under the pointer and in front of best (what else is there), or best
//   catching.tap(hit)            it comes to rest in front of him
//   catching.update(dt, hands)   hands: [] on a screen
import * as THREE from 'three';

const REST = 3, STILL = 0.8, REACH = 0.1, SWAT = 2.2; // seconds in the hand, seconds a hand is still before one comes, metres, metres a second
export function createFlyCatch({ fx, rig, player, camera, snd, buzz }) {
  const F = fx.flies, a = new THREE.Vector3(), dir = new THREE.Vector3(), front = new THREE.Vector3(0, 0, -1), hand = [0, 1].map(() => ({ i: -1, t: 0, still: 0, wait: 0 })), shown = { i: -1, t: 0, ray: new THREE.Vector3() };
  const lands = (at) => snd.play('chime', { at, pitch: 1.5, power: 0.25 }), free = (s) => { if (s.i >= 0) F.free(s.i); s.i = -1; s.t = 0; s.still = 0; s.wait = 2.5; };
  return {
    get held() { return [...hand, shown].map(s => s.i); },
    point(r, best) {
      if (!F.out) return best; let bd = best ? best.d : 99, hit = best; const px = 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
      F.list.forEach((f, i) => { if (!F.loose(i)) return; const d = f.p.distanceTo(r.origin); if (d < bd && r.distanceToPoint(f.p) < Math.max(0.04, d * px * 26)) { bd = d; hit = { kind: 'fly', i, p: f.p, d }; } }); return hit;
    },
    tap({ i }) { free(shown); shown.i = i; shown.ray.copy(F.list[i].p).sub(camera.position).normalize(); F.hold(i, a.copy(camera.position).addScaledVector(shown.ray, 0.9)); lands(F.list[i].p); },
    update(dt, hands) {
      if (!F.out) { for (const s of [...hand, shown]) s.i = -1; return; }
      camera.getWorldDirection(dir).setY(0).normalize(); front.lerp(dir, Math.min(1, dt)).normalize(); F.near(a.copy(player.head).addScaledVector(front, hands.length ? 0.5 : 1.3), hands.length ? 1 : 1.6); // where the near ones drift
      if (shown.i >= 0 && ((shown.t += dt) > REST || !F.has(shown.i))) free(shown);
      for (const s of hand) if (s.i >= 0 && !hands[hand.indexOf(s)]?.on) free(s);
      for (const h of hands) {
        const s = hand[h.i], v = h.vel.length(); s.wait -= dt; if (!h.on) { s.still = 0; continue; } a.copy(h.palm).lerp(h.tip, 0.35); a.y += 0.075;
        if (s.i >= 0) { F.hold(s.i, a); if (s.t || F.list[s.i].p.distanceTo(a) < 0.03) { if (!s.t) { lands(a); buzz(h, 0.25, 30); } s.t += dt; } if (s.t > REST || v > 1.6 || h.holding || !F.has(s.i)) free(s); continue; }
        if (h.holding) { s.still = 0; continue; }
        let n = -1; F.list.forEach((f, i) => { if (n < 0 && F.loose(i) && Math.min(f.p.distanceTo(h.tip), f.p.distanceTo(h.palm)) < REACH) n = i; }); if (n >= 0 && v > SWAT) { fx.catchFly(n); buzz(h, 0.4, 35); continue; } if (n >= 0 && s.wait < 1.5) { s.i = n; F.hold(n, a); continue; }
        const idle = v < 0.25 && h.palm.y > player.head.y - 0.7 && !(rig.group.visible && rig.balls.some(B => B.p.distanceTo(h.palm) < B.r + 0.14)); s.still = idle ? s.still + dt : 0; if (s.still > STILL && s.wait <= 0) { n = fx.fly(h.palm); if (n >= 0 && F.list[n].p.distanceTo(h.palm) < 1.8) { s.i = n; F.hold(n, a); } }
      }
    },
  };
}
