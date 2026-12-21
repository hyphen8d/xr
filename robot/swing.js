// Arm-swing running: the robot's speed follows how fast your hands pump AND how big each swing is,
// so long, wide arm swings go much faster than little quick flaps (Matthew, 2026-12-20).
// Hand movement is measured relative to the head, so walking around the room or bobbing your head
// doesn't count. Arms have to alternate (one up while the other goes down) for full speed, so
// shaking one controller doesn't cheat. On a screen (touch pad or keys) setManual() sets the speed.
import * as THREE from 'three';
import { tune } from './tune.js';

export const MAX = 12.5;  // m/s at a full, wide pump (doubled, then +20%, 2026-12-20)
export const STEPS = 5;   // speed steps on the wrist gauge
const DEAD = 0.15;        // hand speed (m/s) that counts as standing still
const GAIN = 5.4;         // m/s of running per m/s of hand pump over DEAD, at a normal swing size
const STROKE = 0.4;       // m: a normal swing (hand travel from one turn to the next). Bigger swings multiply speed, up to 2x
const UP = 8, DOWN = 6;   // m/s² speeding up and slowing down (under two seconds to stop)
// the same numbers, live, for the Dev panel (?dev=1); the consts above are the defaults
export const RUN = tune('run', { max: MAX, gain: GAIN, stroke: STROKE, dead: DEAD, sizeMax: 2, oneArm: 0.25, up: UP, down: DOWN }, {
  max: [4, 20, 0.5, 'Top Speed (m/s)'], gain: [1, 10, 0.1, 'Swing Gain'], stroke: [0.15, 0.9, 0.05, 'Normal Swing Size (m)'], dead: [0, 0.6, 0.05, 'Dead Zone (m/s)'],
  sizeMax: [1, 3, 0.1, 'Big Swing Bonus (x)'], oneArm: [0, 1, 0.05, 'Same-Way Arms (x)'], up: [2, 20, 1, 'Speed Up (m/s²)'], down: [2, 20, 1, 'Slow Down (m/s²)'],
});

export function createSwing() {
  const rel = [new THREE.Vector3(), new THREE.Vector3()], has = [false, false];
  const v = [new THREE.Vector3(), new THREE.Vector3()], tmp = new THREE.Vector3();
  const dir = [0, 0], turn = [new THREE.Vector3(), new THREE.Vector3()];
  let pump = 0, speed = 0, manual = null, stroke = STROKE;

  // hands: [Vector3|null, Vector3|null] grip positions in the player's space, head: Vector3 in the same space.
  // onBeat(i) fires each time hand i turns from going up to going down (a "step").
  function update(dt, hands = [null, null], head = null, onBeat = null) {
    let target;
    if (manual != null) { target = manual; pump = 0; }
    else {
      let n = 0;
      for (let i = 0; i < 2; i++) {
        const h = hands[i];
        if (!h || !head) { has[i] = false; v[i].set(0, 0, 0); continue; }
        tmp.copy(h).sub(head);
        if (has[i] && dt > 0) v[i].copy(tmp).sub(rel[i]).divideScalar(dt); else v[i].set(0, 0, 0);
        if (v[i].length() > 4) v[i].setLength(4); // tracking glitches
        rel[i].copy(tmp); has[i] = true; n++;
        const d = v[i].y > 0.35 ? 1 : v[i].y < -0.35 ? -1 : dir[i];
        if (d === -1 && dir[i] === 1 && onBeat) onBeat(i);
        if (d !== dir[i]) { // a turn at the top or bottom of a swing: how far did the hand travel?
          if (dir[i] !== 0) stroke += (Math.min(1.2, tmp.distanceTo(turn[i])) - stroke) * 0.4;
          turn[i].copy(tmp);
        }
        dir[i] = d;
      }
      let a = 0;
      if (n === 2) a = (v[0].length() + v[1].length()) / 2 * (v[0].y * v[1].y < 0 ? 1 : RUN.oneArm);
      else if (n === 1) a = (has[0] ? v[0] : v[1]).length() * 0.6;
      pump += (a - pump) * (1 - Math.exp(-dt / 0.25));
      const size = Math.max(0.4, Math.min(RUN.sizeMax, stroke / RUN.stroke));
      target = Math.max(0, Math.min(RUN.max, (pump - RUN.dead) * RUN.gain * size));
    }
    speed += Math.max(-RUN.down * dt, Math.min(RUN.up * dt, target - speed));
    if (speed < 0.02 && target === 0) speed = 0;
    return speed;
  }
  return {
    update,
    setManual(s) { manual = s == null ? null : Math.max(0, Math.min(RUN.max, s)); },
    reset() { speed = 0; pump = 0; stroke = RUN.stroke; has[0] = has[1] = false; dir[0] = dir[1] = 0; },
    get speed() { return speed; },
    get pump() { return pump; },
    get stroke() { return stroke; },
    get step() { return speed < 0.2 ? 0 : Math.min(STEPS, Math.ceil(speed / RUN.max * STEPS)); },
  };
}
