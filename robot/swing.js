// Arm-swing running: the robot's speed follows how fast your hands pump, like running arms.
// Hand speed is measured relative to the head, so walking around the room or bobbing your head
// doesn't count. Arms have to alternate (one up while the other goes down) for full speed, so
// shaking one controller doesn't cheat. On a screen (touch pad or keys) setManual() sets the speed.
import * as THREE from 'three';

export const MAX = 5.2;   // m/s at a full pump
export const STEPS = 5;   // speed steps on the wrist gauge
const DEAD = 0.15;        // hand speed (m/s) that counts as standing still
const GAIN = 3.0;         // m/s of running per m/s of hand pump over DEAD
const UP = 5, DOWN = 3.5; // m/s² speeding up and slowing down (about a second to stop)

export function createSwing() {
  const rel = [new THREE.Vector3(), new THREE.Vector3()], has = [false, false];
  const v = [new THREE.Vector3(), new THREE.Vector3()], tmp = new THREE.Vector3();
  const dir = [0, 0];
  let pump = 0, speed = 0, manual = null;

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
        dir[i] = d;
      }
      let a = 0;
      if (n === 2) a = (v[0].length() + v[1].length()) / 2 * (v[0].y * v[1].y < 0 ? 1 : 0.25);
      else if (n === 1) a = (has[0] ? v[0] : v[1]).length() * 0.6;
      pump += (a - pump) * (1 - Math.exp(-dt / 0.25));
      target = Math.max(0, Math.min(MAX, (pump - DEAD) * GAIN));
    }
    speed += Math.max(-DOWN * dt, Math.min(UP * dt, target - speed));
    if (speed < 0.02 && target === 0) speed = 0;
    return speed;
  }
  return {
    update,
    setManual(s) { manual = s == null ? null : Math.max(0, Math.min(MAX, s)); },
    reset() { speed = 0; pump = 0; has[0] = has[1] = false; },
    get speed() { return speed; },
    get pump() { return pump; },
    get step() { return speed < 0.2 ? 0 : Math.min(STEPS, Math.ceil(speed / MAX * STEPS)); },
  };
}
