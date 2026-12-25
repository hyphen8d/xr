// Xeno: what is solid in the room. Toys bounce off it instead of sinking in, and Xeno keeps its whole body out of it, not just its feet.
// The nest is springy: a toy that lands in it is tossed back out in front, so nobody has to wade through the pillows to fetch it.
//   const solids = createSolids({ things, snd, motes })
//   solids.toy(o)                a loose toy, after it has moved (things.js)
//   solids.body(rig, dt, eye, nest)    slides Xeno off what it is brushing against;  nest: count the nest too
//   solids.list()                [{ x, z, r, h }] posts standing in the room, h metres high; long: a part of the bunk
//   solids.round(from, to, room, out)   true when the bunk is in between: out is the corner to go to first. room: how far to stay off it
import * as THREE from 'three';
import { BUNK } from './bunkplaces.js';
import { NEST as BED } from './nest.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const NEST = V(BED.x, 0, BED.z), GATE = V(Math.cos(BED.angle), 0, Math.sin(BED.angle)); // GATE: from the nest toward the pad
const RIM = BED.rim, HIGH = BED.high, BOWL = BED.y + 0.03, OUT = V().copy(NEST).addScaledVector(GATE, RIM + 0.8); // OUT: where a tossed toy comes down
const FIXED = [{ x: -4.93, z: -6.5, r: 0.5, h: 2.5 }, { x: 1.13, z: 3.9, r: 0.85, h: 0.4 }, ...[-0.62, 0, 0.62].map(d => ({ x: BUNK.x + Math.cos(BUNK.turn) * d, z: BUNK.z - Math.sin(BUNK.turn) * d, r: 0.48, h: 0.56, long: true }))]; // the lantern tree, the cushions in the corner, the bunk

export function createSolids({ things, snd, motes }) {
  const n = V(), posts = [], list = () => { posts.length = 0; for (const s of things.stands) posts.push({ x: s.x, z: s.z, r: s.r, h: s.h || 0.8 }); posts.push(...FIXED); return posts; };
  const knock = (o, k) => { o.touched = true; if (k > 0.3) snd.play('bounce', { at: o.pos, power: Math.min(1, k / 4) }); };
  function off(o, s) { // out of a post: from above it hops off, from the side it bounces back
    const x = o.pos.x - s.x, z = o.pos.z - s.z, d = Math.hypot(x, z) || 0.01, R = s.r * 0.8 + o.r; if (d > R || o.pos.y > s.h + o.r) return; n.set(x / d, 0, z / d); const v = o.vel, k = v.dot(n);
    if (o.pos.y > s.h - 0.1 && v.y < 0) { knock(o, -v.y); v.y = Math.max(0.5, -v.y * 0.6); v.addScaledVector(n, 0.5); return; }
    o.pos.addScaledVector(n, R - d); if (k < 0) { knock(o, -k); v.addScaledVector(n, -1.6 * k); }
  }
  const C = Math.cos(BUNK.turn), S = Math.sin(BUNK.turn), BACK = 0.47; // the bunk's high back is a thin wall, BACK behind its middle
  function board(o) {
    const x = o.pos.x - BUNK.x, z = o.pos.z - BUNK.z, lx = C * x - S * z, d = S * x + C * z + BACK; if (Math.abs(lx) > 1.03 || Math.abs(d) > o.r + 0.05 || o.pos.y > 1.7) return;
    const k = o.vel.x * S + o.vel.z * C, side = Math.abs(k) > 0.05 ? -Math.sign(k) : Math.sign(d) || 1; if (k * side < 0) knock(o, Math.abs(k)); n.set(S, 0, C); o.pos.addScaledVector(n, side * (o.r + 0.05) - d); if (k * side < 0) o.vel.addScaledVector(n, -1.6 * k); // back to the side it came from
  }
  // the bunk is long, so nobody finds the way round it by dodging a post: the shortest way over its corners
  const HX = 1.06, HZ = 0.5, P = [V(), V(), V(), V()], f = V(), t = V(), bx = (p, o) => { const x = p.x - BUNK.x, z = p.z - BUNK.z; return o.set(C * x - S * z, 0, S * x + C * z); }, gap = (p) => Math.max(Math.abs(p.x) - HX, Math.abs(p.z) - HZ);
  function crosses(a, b, m) { // does the straight line go through the bunk, made m wider all round?
    let lo = 0, hi = 1; for (const [p, d, h] of [[a.x, b.x - a.x, HX + m], [a.z, b.z - a.z, HZ + m]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) >= h) return false; continue; } const u = (-h - p) / d, v = (h - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } return hi - lo > 1e-4;
  }
  function round(from, to, room, out) {
    bx(from, f); bx(to, t); if (gap(t) < 0) { t.z = (Math.sign(t.z) || 1) * (HZ + 0.02); } if (gap(f) < 0) { if (HX - Math.abs(f.x) < HZ - Math.abs(f.z)) f.x = Math.sign(f.x) * (HX + 0.02); else f.z = (Math.sign(f.z) || 1) * (HZ + 0.02); }
    const mf = Math.max(0, Math.min(room, gap(f)) - 0.02), mt = Math.max(0, Math.min(room, gap(t)) - 0.02); if (!crosses(f, t, Math.min(mf, mt))) return false;
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, z], i) => P[i].set(x * (HX + room), 0, z * (HZ + room))); let best = Infinity, go = null;
    for (let i = 0; i < 4; i++) { if (crosses(f, P[i], mf)) continue; const near = f.distanceTo(P[i]); if (!crosses(P[i], t, mt)) { const l = near + P[i].distanceTo(t); if (l < best) { best = l; go = near < 0.12 ? t : P[i]; } } for (const j of [(i + 1) % 4, (i + 3) % 4]) if (!crosses(P[j], t, mt)) { const l = near + P[i].distanceTo(P[j]) + P[j].distanceTo(t); if (l < best) { best = l; go = near < 0.12 ? P[j] : P[i]; } } }
    if (!go) return false; out.set(BUNK.x + C * go.x + S * go.z, 0, BUNK.z - S * go.x + C * go.z); return true;
  }
  function toy(o) {
    board(o); for (const s of list()) off(o, s); const v = o.vel, x = o.pos.x - NEST.x, z = o.pos.z - NEST.z, d = Math.hypot(x, z) || 0.01; if (d > RIM + o.r || o.pos.y > HIGH + o.r) return;
    if (d > RIM - 0.1 && v.x * x + v.z * z < 0 && o.pos.y < HIGH) { n.set(x / d, 0, z / d); const k = v.dot(n); knock(o, -k); v.addScaledVector(n, -1.6 * k); o.pos.addScaledVector(n, RIM + o.r - d); return; } // against the outside of the rope
    if (v.y > 0 || o.pos.y > (d > RIM * 0.45 ? HIGH - 0.06 : BOWL) + o.r) return; // the pillows and the rope are higher than the middle
    const disc = o.toy === 'disc', far = Math.hypot(OUT.x - o.pos.x, OUT.z - o.pos.z), up = disc ? 1.15 : 1.75; let g = 1.7, T = 2; for (let i = 0; i < 4; i++) { if (disc) g = THREE.MathUtils.lerp(1.6, 0.45, Math.min(1, far / T / 1.6)); T = (up + Math.sqrt(up * up + 2 * g * o.pos.y)) / g; } // how long it will be in the air
    v.set((OUT.x - o.pos.x) / T, up, (OUT.z - o.pos.z) / T); o.curve = 0; o.touched = true; snd.play('bounce', { at: o.pos, power: 0.7 }); motes.puff(o.pos, { n: 12, color: o.color, speed: 0.4, size: 0.018, up: 0.3 });
  }
  function body(rig, dt, eye, nest) { // rig.perch: it is up on the bunk
    if (rig.perch) return;
    let px = 0, pz = 0; const all = list(); if (nest) all.push({ x: NEST.x, z: NEST.z, r: RIM, h: HIGH });
    for (const s of all) { if (Math.hypot(s.x - eye.x, s.z - eye.z) < 0.95) continue; let best = 0, bx = 0, bz = 0; // what he has pulled close stays where Xeno sits
      for (const B of rig.balls) { if (B.p.y - B.r > s.h) continue; const x = B.p.x - s.x, z = B.p.z - s.z, d = Math.hypot(x, z) || 0.01, deep = s.r + B.r * 0.8 - d; if (deep > best) { best = deep; bx = x / d; bz = z / d; } }
      px += bx * best; pz += bz * best; }
    const k = Math.min(1, dt * 20); rig.pos.x += px * k; rig.pos.z += pz * k;
  }
  return { toy, body, list, round };
}
