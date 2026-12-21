// The chase track: one long winding junk-lined path, new every run (seeded). No dead ends and no wrong
// turns: where it splits around a junk island, both lanes join again a few metres on. Along the way a
// rhythm of things to do: low pipes to duck, crate walls to climb, splits, with bolt trails between.
//
// Positions on the track are given as s (metres from the start along the middle line) and lat (metres
// sideways from it, + is to your right). frame(s) gives the point m, the forward direction d and the
// sideways direction n there. The start is at the world origin, facing -z.
import * as THREE from 'three';
import { tune } from './tune.js';

// tuning (read every run, so the dev mode can change it between runs)
export const TRACK = tune('track', {
  stageLength: 380,   // m, stage 1
  stageGrow: 60,      // m more each stage
  maxLength: 700,
  half: 2.6,          // half the running width (m)
  obstacleGap: 30,    // m between things to do (shrinks a little each stage)
  pipes: true,
  climbing: true,
  splits: true,
  jumpPads: true,
  slides: true,
}, {
  stageLength: [100, 800, 10, 'Stage Length (m)', 'run'], stageGrow: [0, 200, 10, 'Longer Each Stage (m)', 'run'], maxLength: [200, 1500, 50, 'Longest Stage (m)', 'run'],
  half: [1.5, 5, 0.1, 'Half Track Width (m)', 'run'], obstacleGap: [10, 80, 2, 'Obstacle Gap (m)', 'run'],
  pipes: [0, 1, 1, 'Low Pipes', 'run'], climbing: [0, 1, 1, 'Crate Walls', 'run'], splits: [0, 1, 1, 'Splits', 'run'],
  jumpPads: [0, 1, 1, 'Jump Pads', 'run'], slides: [0, 1, 1, 'Slides', 'run'],
});

const STEP = 2; // m between points of the middle line

export function makeTrack({ rnd = Math.random, stage = 1, length: fixed = 0 } = {}) {
  const T = TRACK;
  const length = fixed || Math.min(T.maxLength, T.stageLength + (stage - 1) * T.stageGrow);
  // the middle line: straights and smooth bends, kept heading roughly forward so it never crosses itself
  const pts = [new THREE.Vector3(0, 0, 0)];
  let h = 0, x = 0, z = 0, s = 0, turn = 0, left = 14 / STEP; // first 14 m straight
  while (s < length + 30) {
    if (left-- <= 0) {
      if (turn) { turn = 0; left = (10 + rnd() * 16) / STEP; }
      else { const want = (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.5); const to = Math.max(-1.1, Math.min(1.1, h + want)); turn = (to - h) / ((10 + rnd() * 8) / STEP); left = (10 + rnd() * 8) / STEP; }
    }
    h += turn; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; s += STEP;
    pts.push(new THREE.Vector3(x, 0, z));
  }
  const N = pts.length;
  const tan = pts.map((p, i) => new THREE.Vector3().subVectors(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]).setY(0).normalize());

  // the rhythm: what comes every obstacleGap metres
  const gap = Math.max(18, T.obstacleGap - (stage - 1) * 2);
  const kinds = ['pipe', 'split', 'climb', 'jump', 'pipe', 'slide', 'climb', 'split', 'jump'].filter(k => (k !== 'pipe' || T.pipes) && (k !== 'climb' || T.climbing) && (k !== 'split' || T.splits) && (k !== 'jump' || T.jumpPads) && (k !== 'slide' || T.slides));
  const LONG = { jump: 8, slide: 28 }; // extra room these take up (a slide is a 12 m ramp, a 3 m top and an 11 m chute)
  const events = [];
  for (let at = 28, i = (rnd() * 3) | 0, kind; at < length - 18; at += gap * (0.8 + rnd() * 0.4) + (LONG[kind] || 0), i++) {
    kind = kinds.length ? kinds[i % kinds.length] : 'bolts';
    if (at + (LONG[kind] || 0) > length - 12) kind = 'bolts';
    events.push(kind === 'split' ? { kind, s: at, s0: at - 6, s1: at + 10 + rnd() * 6 } : { kind, s: at });
  }
  const splits = events.filter(e => e.kind === 'split');
  const ISLAND = 1.0, WIDE = 4.4;
  // half width at s: wider around a split so each lane still fits a running robot
  function half(s) {
    let w = T.half;
    for (const e of splits) {
      const a = e.s0 - 6, b = e.s1 + 6; if (s < a || s > b) continue;
      const k = s < e.s0 ? (s - a) / 6 : s > e.s1 ? (b - s) / 6 : 1; w = Math.max(w, T.half + (WIDE - T.half) * (0.5 - 0.5 * Math.cos(Math.PI * k)));
    }
    return w;
  }
  // the junk island's half width at s (0 outside a split)
  function island(s) {
    for (const e of splits) if (s > e.s0 && s < e.s1) { const k = (s - e.s0) / (e.s1 - e.s0); return ISLAND * Math.sin(Math.PI * k) ** 0.5; }
    return 0;
  }

  function frame(s, out = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() }) {
    const f = Math.max(0, Math.min(N - 1.001, s / STEP)), i = Math.floor(f), t = f - i;
    out.m.lerpVectors(pts[i], pts[i + 1], t); out.d.lerpVectors(tan[i], tan[i + 1], t).normalize(); out.n.set(-out.d.z, 0, out.d.x);
    if (s < 0) out.m.addScaledVector(out.d, s);
    return out;
  }
  const P = new THREE.Vector3(), D = new THREE.Vector3();
  // nearest point of the middle line: { s, lat }. hint: a nearby s, to search only around it
  function project(p, hint = -1, out = { s: 0, lat: 0 }) {
    const i0 = hint < 0 ? 0 : Math.max(0, Math.floor(hint / STEP) - 20), i1 = hint < 0 ? N - 1 : Math.min(N - 1, Math.floor(hint / STEP) + 20);
    let best = 1e9;
    for (let i = i0; i < i1; i++) {
      D.subVectors(pts[i + 1], pts[i]); const t = Math.max(0, Math.min(1, ((p.x - pts[i].x) * D.x + (p.z - pts[i].z) * D.z) / (D.x * D.x + D.z * D.z)));
      const qx = pts[i].x + D.x * t - p.x, qz = pts[i].z + D.z * t - p.z, d2 = qx * qx + qz * qz;
      if (d2 < best) { best = d2; out.s = (i + t) * STEP; const nx = -D.z, nz = D.x, nl = Math.hypot(nx, nz); out.lat = ((p.x - pts[i].x) * nx + (p.z - pts[i].z) * nz) / nl; }
    }
    if (out.s <= 0.001) { D.copy(tan[0]); out.s = (p.x * D.x + p.z * D.z); out.lat = (p.x * -D.z + p.z * D.x); } // behind the start
    return out;
  }
  // keep a point (head or drone) on the track: inside the junk walls, off the islands, not behind the start
  const F = frame(0), pr = { s: 0, lat: 0 };
  function collide(p, r = 0.5, hint = -1) {
    project(p, hint, pr);
    let lat = pr.lat; const w = half(pr.s) - r, isl = island(pr.s);
    lat = Math.max(-w, Math.min(w, lat));
    if (isl > 0 && Math.abs(lat) < isl + r) lat = (lat < 0 ? -1 : 1) * (isl + r);
    const s = Math.max(-1.5, pr.s);
    if (lat !== pr.lat || s !== pr.s) { frame(s, F); p.x = F.m.x + F.n.x * lat; p.z = F.m.z + F.n.z * lat; }
    return pr;
  }
  return { pts, tan, length, stage, events, splits, half, island, frame, project, collide, STEP };
}
