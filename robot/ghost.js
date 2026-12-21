// Best-run ghost: a faint see-through robot that replays your best run, so you can race yourself.
// The way out is different every run, so the ghost replays how far along the way you got each moment
// (metres along the route), not where you stood. Your best run is the one with the best average speed.
// If this route is longer than the ghost's, it keeps going at its average speed; if shorter, it waits at the gate.
// The best run is saved through save.js ('ghost': { speed, samples }), never under test flags.
import * as THREE from 'three';
import { makeSign } from './yard.js';
import { Save } from './save.js';

export const TUNE = { on: true, opacity: 0.5 };
const DT = 0.25; // s between recorded samples

function merge(list) {
  const pos = [];
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; const p = g.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return out;
}
// a small robot about as tall as you are in the game (eyes at 1.3 m), facing -z
function ghostGeometry() {
  return merge([
    new THREE.BoxGeometry(0.5, 0.5, 0.32).translate(0, 0.95, 0),          // body
    new THREE.BoxGeometry(0.42, 0.3, 0.32).translate(0, 1.38, 0),         // head
    new THREE.BoxGeometry(0.32, 0.09, 0.04).translate(0, 1.4, -0.17),     // visor
    new THREE.CylinderGeometry(0.015, 0.015, 0.18, 5).translate(0, 1.62, 0),
    new THREE.SphereGeometry(0.045, 8, 6).translate(0, 1.73, 0),          // antenna ball
    new THREE.BoxGeometry(0.12, 0.42, 0.12).translate(-0.33, 0.95, 0),    // arms
    new THREE.BoxGeometry(0.12, 0.42, 0.12).translate(0.33, 0.95, 0),
    new THREE.BoxGeometry(0.15, 0.6, 0.15).translate(-0.13, 0.3, 0),      // legs
    new THREE.BoxGeometry(0.15, 0.6, 0.15).translate(0.13, 0.3, 0),
  ]);
}

export function createGhost(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: TUNE.opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(ghostGeometry(), mat); mesh.visible = false; scene.add(mesh);
  const tag = makeSign('BEST RUN', '#1b2230', '#8fe8ff', 0.7); tag.position.y = 2.05; tag.material.opacity = 0.8; mesh.add(tag);

  let route = [], cum = [], length = 0, idx = 0, rec = [], recT = 0, last = 0;
  let best = null;
  const saved = Save.json('ghost', null);
  if (saved && Number.isFinite(saved.speed) && saved.speed > 0 && Array.isArray(saved.samples) && saved.samples.length > 1) best = saved;
  const P = new THREE.Vector3(), D = new THREE.Vector3();

  // where along the route (metres) is this point? Searches near the last answer so loops don't make it jump.
  function progress(x, z) {
    let bestD = 1e9, out = 0, bi = idx;
    for (let i = Math.max(0, idx - 2); i < Math.min(route.length - 1, idx + 4); i++) {
      const a = route[i], b = route[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), px = a.x + dx * u, pz = a.z + dz * u, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < bestD) { bestD = d; out = cum[i] + Math.sqrt(l2) * u; bi = i; }
    }
    idx = bi; return out;
  }
  // the point (and heading) at metres m along the route
  function at(m, out, dir) {
    m = Math.max(0, Math.min(length, m));
    let i = 0; while (i < cum.length - 2 && cum[i + 1] < m) i++;
    const a = route[i], b = route[i + 1], l = cum[i + 1] - cum[i] || 1;
    out.lerpVectors(a, b, (m - cum[i]) / l); dir.subVectors(b, a).normalize(); return out;
  }
  // how far the best run had got at time t on this route
  function ghostMetres(t) {
    const s = best.samples, k = t / DT;
    if (k < s.length - 1) { const i = Math.floor(k); return s[i] + (s[i + 1] - s[i]) * (k - i); }
    return s[s.length - 1] + (t - (s.length - 1) * DT) * best.speed;
  }
  // when the best run would reach this route's gate
  function ghostFinish() {
    if (!best) return null;
    const s = best.samples; for (let i = 1; i < s.length; i++) if (s[i] >= length) return (i - 1 + (length - s[i - 1]) / Math.max(1e-3, s[i] - s[i - 1])) * DT;
    return (s.length - 1) * DT + (length - s[s.length - 1]) / best.speed;
  }

  return {
    TUNE, mesh,
    get best() { return best; },
    get length() { return length; },
    get metres() { return last; },
    // points: the way out, from the start to the gate (Vector3s on the floor)
    setRoute(points) {
      route = points.map(p => p.clone()); cum = [0];
      for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
      length = cum[cum.length - 1] || 0;
    },
    reset() { idx = 0; rec = [0]; recT = 0; last = 0; mesh.visible = false; },
    // time: the run clock (0 until you start running), head: your head in the world
    update(dt, time, head, running) {
      if (route.length < 2) return;
      if (running && time > 0) {
        last = progress(head.x, head.z);
        recT += dt; while (recT >= DT) { recT -= DT; rec.push(Math.round(last * 10) / 10); }
      }
      mesh.visible = !!best && TUNE.on && running && time > 0;
      if (!mesh.visible) return;
      mat.opacity = TUNE.opacity * (0.85 + Math.sin(time * 6) * 0.15);
      const m = ghostMetres(time);
      at(m, P, D); mesh.position.set(P.x, Math.abs(Math.sin(m * 1.4)) * 0.06, P.z);
      mesh.rotation.y = Math.atan2(-D.x, -D.z);
      // fade out when it's right on top of you, so it never fills your view
      const d = Math.hypot(P.x - head.x, P.z - head.z); mesh.material.opacity *= Math.min(1, Math.max(0.15, (d - 0.4) / 1.5));
      tag.visible = d > 2;
    },
    // at the gate: keep this run if it's the best yet. Returns { first, beat, by } for the end screen.
    finish(time) {
      mesh.visible = false;
      rec.push(length);
      const g = ghostFinish(), speed = length / Math.max(0.1, time), first = !best;
      const beat = !best || time < g;
      if (beat || speed > best.speed) { best = { speed: Math.round(speed * 100) / 100, samples: rec.slice(0, 2400) }; Save.set('ghost', best); }
      return { first, beat, by: g == null ? 0 : Math.abs(g - time) };
    },
    forget() { best = null; Save.remove('ghost'); },
  };
}
