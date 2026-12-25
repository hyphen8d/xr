// Xeno: the two things in the bunk with moving pieces. Each is one skinned mesh with a bone for every piece (piecesOf in bunkitems.js), so it is one draw.
//   const wind = createChime({ mat, snd })     wind.push(power, dir)   dir: which way, in the bunk's own directions, or null;  wind.update(dt)
//       every tube hangs on its own string, they knock into the heart and each other, and a note sounds when two of them meet
//   const box = createMusicBox({ mat, tunes }) box.open   0 shut .. 1 open;  box.update(dt)   lid, dancer, drum and crank follow the tune
//   .mesh   goes where the thing stands;  .visible;  .hits   (the chime) how many knocks there have been
import * as THREE from 'three';
import { craft } from './craft.js';
import { PIPES, piecesOf } from './bunkitems.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), { sin, hypot, PI } = Math, X = V(1), Y = V(0, 1);
function rigged(id, mat) {
  const pieces = piecesOf(id), all = {}, bones = {}, list = [], idx = [];
  pieces.forEach(({ name, at, parts }, i) => { const g = craft(parts), n = g.attributes.position.count, b = (bones[name] = new THREE.Bone()); b.position.fromArray(at); list.push(b); for (const k in g.attributes) { const a = g.attributes[k]; (all[k] ||= { s: a.itemSize, l: [] }).l.push(a.array); } for (let j = 0; j < n; j++) idx.push(i, 0, 0, 0); });
  const geo = new THREE.BufferGeometry(); for (const k in all) { const { s, l } = all[k], a = new Float32Array(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { a.set(x, o); o += x.length; } geo.setAttribute(k, new THREE.BufferAttribute(a, s)); }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(idx.map((_, i) => (i % 4 ? 0 : 1)), 4));
  const mesh = new THREE.SkinnedMesh(geo, mat); list.forEach(b => mesh.add(b)); mesh.bind(new THREE.Skeleton(list, list.map(() => new THREE.Matrix4())), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.name = `bunk-${id}`; return { mesh, bones }; // every piece is modelled round its own bone
}

export function createChime({ mat, snd }) {
  const { mesh, bones } = rigged('chime', mat), PENTA = [2, 5 / 3, 5 / 4, 3 / 2, 9 / 8], w = V(), n = V(), quat = new THREE.Quaternion(), spin = new THREE.Quaternion(); // the longer the tube, the lower its note
  const P = [...PIPES.map((p, i) => ({ b: bones[`pipe${i}`], x: p.x, z: p.z, r: 0.0115, m: 1, w2: 26 + 40 * (0.21 - p.l) / 0.08, i })), { b: bones.heart, x: 0, z: 0, r: 0.026, m: 2.2, w2: 21, i: -1 }].map(p => ({ ...p, a: 0, c: 0, va: 0, vc: 0, s: 0, vs: 0, still: 0 })), top = { a: 0, c: 0, va: 0, vc: 0 }; // a, c: how far a string leans to x and to z;  s: how it is turned
  const DEEP = 0.115, api = { mesh, hits: 0, push, update, get swing() { return Math.max(...P.map(p => hypot(p.a, p.c))); } }; let T = 0;
  function push(power = 0.6, dir = null) { // from one side: what is nearest to the hand gets the most of it
    if (dir) w.copy(dir).setY(0); else w.set(0, 0, 0); if (w.length() < 0.05) w.set((Math.random() < 0.5 ? -1 : 1) * 0.8, 0, -0.6); w.normalize(); const v = 1.5 + 3.3 * clamp(power, 0, 1);
    for (const p of P) { const k = v * (0.62 - 0.38 * (p.x * w.x + p.z * w.z) / 0.066) * (p.i < 0 ? 1.5 : 1) * (0.85 + Math.random() * 0.3), side = (Math.random() - 0.5) * 0.5 * v; p.va += w.x * k - w.z * side; p.vc += w.z * k + w.x * side; p.vs += (Math.random() - 0.5) * 5 * v; } top.va += w.x * v * 0.25; top.vc += w.z * v * 0.25;
  }
  function knock(p, q) { // two that touch: apart again, and the speed they met with goes on in the other one
    const dx = q.x + q.a * DEEP - p.x - p.a * DEEP, dz = q.z + q.c * DEEP - p.z - p.c * DEEP, d = hypot(dx, dz) || 1e-4, gap = p.r + q.r - d; if (gap <= 0) return; n.set(dx / d, 0, dz / d); const M = p.m + q.m, s = gap / DEEP; p.a -= n.x * s * q.m / M; p.c -= n.z * s * q.m / M; q.a += n.x * s * p.m / M; q.c += n.z * s * p.m / M;
    const v = (q.va - p.va) * n.x + (q.vc - p.vc) * n.z; if (v >= 0) return; const j = -1.88 * v / M; p.va -= n.x * j * q.m; p.vc -= n.z * j * q.m; q.va += n.x * j * p.m; q.vc += n.z * j * p.m; const turn = ((q.va - p.va) * n.z - (q.vc - p.vc) * n.x) * 2.5; p.vs += turn; q.vs -= turn;
    if (v < -0.1) for (const t of [p, q]) if (t.i >= 0 && T - t.still > 0.13) { t.still = T; api.hits++; snd.play('chime', { at: mesh.getWorldPosition(w), pitch: PENTA[t.i], power: clamp(-v / 3.4, 0.07, 1), wait: 0 }); }
  }
  function lean(b, a, c, s) { quat.setFromUnitVectors(Y, w.set(-a, 1, -c).normalize()); b.quaternion.copy(quat).multiply(spin.setFromAxisAngle(Y, s)); }
  function update(dt) {
    if (!mesh.visible) return; const steps = Math.min(12, Math.ceil(dt * 160)), h = Math.min(dt, 0.075) / steps;
    for (let k = 0; k < steps; k++) {
      T += h; const loss = Math.exp(-h * 0.28); top.va = (top.va - 60 * top.a * h) * Math.exp(-h * 0.9); top.vc = (top.vc - 60 * top.c * h) * Math.exp(-h * 0.9); top.a += top.va * h; top.c += top.vc * h;
      P.forEach((p, i) => { const air = 0.1 * sin(T * 0.7 + i * 1.3); p.va = (p.va - p.w2 * p.a * h + air * h) * loss; p.vc = (p.vc - p.w2 * p.c * h + 0.7 * air * h) * loss; p.a = clamp(p.a + p.va * h, -0.7, 0.7); p.c = clamp(p.c + p.vc * h, -0.7, 0.7); p.vs = (p.vs - 3 * p.s * h) * Math.exp(-h * 0.5); p.s += p.vs * h; });
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) knock(P[i], P[j]);
    }
    lean(bones.body, top.a * 0.5, top.c * 0.5, 0); mesh.quaternion.identity(); for (const p of P) { lean(p.b, p.a, p.c, p.s); p.b.position.y = -0.079 - (p.x * top.a + p.z * top.c) * 0.5; } // the ring tips a little, and the strings go up and down with it
  }
  return api;
}

export function createMusicBox({ mat, tunes }) {
  const { mesh, bones } = rigged('musicbox', mat), low = bones.dancer.position.y; let open = 0, speed = 0, wind = 0, was = -1, turn = 0, crank = 0, sway = 0, gone = 9;
  function update(dt) {
    if (!mesh.visible) { open = speed = 0; was = tunes.playing; return; } const on = tunes.playing >= 0, beat = tunes.beat; if (on && was !== tunes.playing) wind = 1; was = tunes.playing; gone = on ? 0 : gone + dt; // a new tune: it winds itself up first
    speed += ((on ? 1 : 0) - speed) * (1 - Math.exp(-dt * (on ? 3 : 1.1))); if (!on && speed < 0.03) speed = 0; open = clamp(open + dt * (on ? 1.5 : gone > 2.2 ? -0.8 : 0)); // it runs down, and only then the lid closes
    wind = Math.max(0, wind - dt / 1.1); crank += dt * (speed * 1.8 + 11 * sin(wind * PI)); turn += dt * speed * 1.7 * (0.75 + 0.5 * beat); sway += dt * speed * 3;
    const e = open < 0.5 ? 2 * open * open : 1 - 2 * (1 - open) ** 2, up = clamp((e - 0.35) / 0.65), over = open > 0.75 && on ? 0.05 * sin((open - 0.75) * 4 * PI) : 0; bones.lid.quaternion.setFromAxisAngle(X, PI / 2 + (-0.24 - PI / 2) * e - over); bones.crank.quaternion.setFromAxisAngle(X, crank); bones.drum.quaternion.setFromAxisAngle(X, -crank * 0.6);
    bones.stage.position.y = low - 0.085 * (1 - up); bones.stage.rotation.y = turn; bones.dancer.position.y = low - 0.085 * (1 - up) + 0.007 * beat * speed; bones.dancer.rotation.set(0, turn, 0.16 * sin(sway) * speed); bones.dancer.scale.set(1 + 0.05 * (1 - beat) * speed, 1 - 0.07 * (1 - beat) * speed, 1 + 0.05 * (1 - beat) * speed).multiplyScalar(0.55 + 0.45 * up);
  }
  return { mesh, update, get open() { return open; }, set open(v) { open = v; }, get turn() { return turn; } };
}
