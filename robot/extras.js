// Power-ups, near-miss bonus and the best-run ghost, wired together so main.js needs only a few hooks:
//   extras.build({ maze, bolts, drones, rnd })   after each new maze
//   extras.reset()                               at the start of every run
//   speed = extras.speed(speed)                  Rocket Boost
//   extras.update(dt, head, hands, time, started) each frame while running (before drones.update, so a Shield wins)
//   extras.finish(time, doneSign) -> text for the screen's end card; in the world it hangs its own sign under doneSign
// The only maze-specific part is build(): it turns the way out into a route and power-up spots.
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
    build({ maze, bolts: b, drones: d, rnd = Math.random }) {
      bolts = b; drones = d;
      const route = maze.path.map(c => maze.center(c)); route.push(maze.gate.clone());
      gh.setRoute(route);
      // a power-up on every Nth cell of the way out (cell centres stay clear of bolt rows and pipes), kinds shuffled
      const spots = [], every = Math.max(1, Math.round(powerups.every)), bag = [];
      for (let k = 2; k < maze.path.length - 1; k += every) {
        if (!bag.length) bag.push(...[...KINDS].sort(() => rnd() - 0.5));
        spots.push({ p: maze.center(maze.path[k]), kind: bag.pop() });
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
