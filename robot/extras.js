// Power-ups, near-miss bonus and the best-run ghost, wired together so main.js needs only a few hooks:
//   extras.build({ track, bolts, drones, rnd })  after each new track
//   extras.reset()                               at the start of every run
//   speed = extras.speed(speed)                  Rocket Boost
//   extras.update(dt, head, hands, time, started) each frame while running (before drones.update, so a Shield wins)
//   extras.finish(time, doneSign) -> text for the screen's end card; in the world it hangs its own sign under doneSign
// The only track-specific part is build(): it turns the track into a route and power-up spots.
import { makeSign } from './yard.js';
import { createPowerups, KINDS, TUNE as powerups } from './powerups.js';
import { createNearMiss, TUNE as nearmiss } from './nearmiss.js';
import { createGhost, TUNE as ghost } from './ghost.js';

export const TUNE = { powerups, nearmiss, ghost }; // for the dev panel (window.__robot.tune)

export function createExtras(scene, { camera, sfx, body, rumble }) {
  const pu = createPowerups(scene, { camera, sfx }), nm = createNearMiss(scene, { camera, sfx }), gh = createGhost(scene);
  let bolts = null, drones = null, sign = null;
  const buzz = (s, ms) => { rumble(0, s, ms); rumble(1, s, ms); };
  nm.onMiss = (n) => { bolts?.add(n); body.setBolts(bolts?.count ?? 0); buzz(0.7, 120); };
  pu.onGrab = () => buzz(0.9, 160);
  pu.onBounce = () => buzz(1, 200);

  return {
    powerups: pu, nearmiss: nm, ghost: gh,
    build({ track, bolts: b, drones: d, rnd = Math.random }) {
      bolts = b; drones = d;
      const route = track.pts.slice(0, Math.ceil(track.length / track.STEP) + 1);
      gh.setRoute(route);
      // a power-up every N x 7 m along the track (never at a pipe, crate wall or split), kinds shuffled
      const spots = [], gap = Math.max(1, Math.round(powerups.every)) * 7, bag = [];
      for (let s = 20; s < track.length - 10; s += gap) {
        if (track.events.some(e => e.kind !== 'bolts' && (Math.abs(e.s - s) < 8 || (e.kind === 'slide' && s > e.s && s < e.s + 34)))) { s -= gap - 4; continue; }
        if (!bag.length) bag.push(...[...KINDS].sort(() => rnd() - 0.5));
        spots.push({ p: track.frame(s).m.clone().addScaledVector(track.frame(s).n, (rnd() - 0.5) * 2), kind: bag.pop() });
      }
      pu.setSpots(spots);
    },
    reset() { pu.reset(); nm.reset(); gh.reset(); if (sign) { sign.removeFromParent(); sign.material.map.dispose(); sign.material.dispose(); sign.geometry.dispose(); sign = null; } },
    speed(s) { return pu.speed(s); },
    update(dt, head, hands, time, started) {
      pu.update(dt, head, hands, bolts, drones);
      nm.update(dt, head, drones);
      gh.update(dt, time, head, started);
    },
    stop() { pu.stop(); },
    finish(time, doneSign) {
      pu.stop();
      const g = gh.finish(time), s = Math.round(g.by);
      const vs = g.first ? 'Your Ghost Will Race You Next Time' : g.beat ? `You Beat Your Ghost${s ? ` By ${s} s` : ''}!` : `Your Ghost Won${s ? ` By ${s} s` : ''}`;
      const close = nm.count ? `  ·  Close Ones ${nm.count}` : '';
      if (doneSign && ghost.on) {
        sign = makeSign(g.first ? 'GHOST READY!' : g.beat ? 'NEW BEST!' : 'SO CLOSE!', '#1b2230', '#8fe8ff', 1.8, vs + close);
        sign.position.set(0, -0.95, 0.02); doneSign.add(sign);
      }
      return (ghost.on ? vs : '') + close;
    },
  };
}
