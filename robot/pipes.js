// Low pipes across the way out of the maze: duck under them! In the headset you really duck (the pipes
// sit at about 4/5 of your own standing eye height, measured while you play). On a screen you hold
// C, Ctrl or Down Arrow, or the Duck button. Run into one standing up and it's a goofy BONK: it stops
// you, nothing more. Duck under and you get a WHOOSH.
import * as THREE from 'three';
import { makeSign } from './yard.js';
import { tune } from './tune.js';

const R = 0.17;       // pipe radius (m)
const HIT = 0.45;     // how close (across the floor) your head can get to a pipe while standing
// live values for the Dev panel (?dev=1): on and every take effect on the next run; clear is the pipe's
// height in the headset as a share of your standing eye height
export const PIPES = tune('pipes', { on: true, every: 4, clear: 0.8 }, { on: [0, 1, 1, 'Low Pipes', 'run'], every: [2, 8, 1, 'Pipe On Every Nth Doorway', 'run'], clear: [0.5, 1, 0.02, 'Pipe Height (x Eye Height)'] });

function stripes() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#ffd34a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#1b2230';
  for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, 0); g.lineTo(x + 32, 32); g.lineTo(x + 16, 32); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPipes(scene, { maze, rnd = Math.random, on = true }) {
  const group = new THREE.Group(); scene.add(group);
  // a pipe on every 4th doorway of the way out (never in the first couple of cells, or the last)
  const list = [], P = maze.path, a = new THREE.Vector3(), b = new THREE.Vector3();
  const ks = [];
  if (!on || !PIPES.on) {} else if (P.length < 8) { if (P.length > 2) ks.push(1); } else for (let k = 3; k < P.length - 2; k += PIPES.every) ks.push(k);
  for (const k of ks) {
    maze.center(P[k], a); maze.center(P[k + 1], b);
    const d = new THREE.Vector3().subVectors(b, a).normalize(), m = a.clone().add(b).multiplyScalar(0.5);
    list.push({ m, d, n: new THREE.Vector3(-d.z, 0, d.x), side: -1, wobble: 0 });
  }
  const n = Math.max(1, list.length), L = maze.C + 1.2;
  const metal = new THREE.MeshLambertMaterial({ color: 0x3f8a6a });
  const pipes = new THREE.InstancedMesh(new THREE.CylinderGeometry(R, R, L, 12, 1, true).rotateZ(Math.PI / 2), metal, n);
  const flanges = new THREE.InstancedMesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.12, 12).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2c5e4a }), n * 2);
  const sleeves = new THREE.InstancedMesh(new THREE.CylinderGeometry(R + 0.012, R + 0.012, 1.6, 12, 1, true).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ map: stripes() }), n);
  pipes.count = sleeves.count = list.length; flanges.count = list.length * 2;
  const sign = makeSign('DUCK!', '#ffd34a', '#1b2230', 0.8);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3();
  list.forEach((p, i) => {
    Q.setFromAxisAngle(Y, Math.atan2(-p.n.z, p.n.x)); // the pipe's length runs along n, across the doorway
    pipes.setMatrixAt(i, M.compose(T.copy(p.m).setY(R), Q, ONE)); sleeves.setMatrixAt(i, M);
    for (const s of [-1, 1]) flanges.setMatrixAt(i * 2 + (s > 0), M.compose(T.copy(p.m).addScaledVector(p.n, s * (maze.C / 2 - 1.35)).setY(R), Q, ONE));
    const sg = sign.clone(); sg.position.copy(p.m).addScaledVector(p.d, -0.05).setY(R * 2 + 0.32); sg.lookAt(sg.position.clone().sub(p.d)); group.add(sg); p.sign = sg;
  });
  group.add(pipes, flanges, sleeves);

  let clear = 1.0, bonkT = 0;
  const v = new THREE.Vector3();
  return {
    group, list,
    get clear() { return clear; },
    // clearance: the height your head must be under to pass (the bottom of the pipes)
    setClear(c) { clear = c; group.position.y = c; },
    // head: your head (world). Keeps a standing head out of the pipes; returns 'bonk', 'whoosh' or ''
    update(dt, head) {
      bonkT = Math.max(0, bonkT - dt);
      let out = '';
      for (const p of list) {
        v.subVectors(head, p.m); v.y = 0;
        const along = v.dot(p.d), across = v.dot(p.n);
        if (Math.abs(across) > maze.C / 2) continue;
        const side = Math.sign(along) || p.side;
        if (head.y > clear - 0.03 && Math.abs(along) < HIT) {
          // standing up: push the head back out to the side it came from
          const s = p.side, push = s * HIT - along; head.x += p.d.x * push; head.z += p.d.z * push;
          if (bonkT <= 0) { bonkT = 0.8; p.wobble = 1; out = 'bonk'; }
          continue;
        }
        if (side !== p.side && Math.abs(along) < 1) { p.side = side; if (head.y <= clear) out = out || 'whoosh'; }
        else if (Math.abs(along) >= 1) p.side = side;
      }
      // a bonked pipe's sign wobbles
      for (const p of list) if (p.wobble > 0) { p.wobble = Math.max(0, p.wobble - dt * 1.5); p.sign.rotation.z = Math.sin(p.wobble * 30) * 0.25 * p.wobble; }
      return out;
    },
    reset() { for (const p of list) { p.side = -1; p.wobble = 0; } },
  };
}
