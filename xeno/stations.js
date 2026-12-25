// Xeno: the three places things live, so nothing crowds Xeno: Feed (the plant), Play (the toy stand) and Make (the Maker, its rail
// of things to wear and the crystal jar). They rest set back and well apart. Picking one brings it beside him, within easy reach
// sitting down, and the others go home. Each has its own way of getting there (moves.js). One that isn't used for a while goes home by itself.
//   const stations = createStations({ scene, things, maker, wear, snd, motes, buzz, busy })
//   stations.go('feed' | 'play' | 'make' | null, now)   bring one forward;  stations.on  which one that is;  stations.k(name)  0 resting .. 1 here
//   stations.point(ray)            on a screen: the resting station under the pointer { kind: 'station', name, p, d }
//   stations.setEye(y)             stations.update(dt, hands, mode)
//   stations.names   the mesh with their names
//   stations.onGo = (name) => {}   stations.mover   the one on its way: { x, y, z, name, r }, or null   stations.onThump = () => {}   the Maker landed
// In the headset each has its name over it while it rests: point at it and pinch or squeeze, or just touch it.
import * as THREE from 'three';
import { glyph } from './icons.js';
import { createMoves } from './moves.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
// rest and here: [x, z];  low, high: how far under his eyes it starts and ends;  wide: how thick it is to point at;  idle: seconds
export const PLACES = {
  feed: { label: 'Feed', rest: [-1.4, -1.45], here: [-0.5, -0.3], low: 1.1, high: 0.38, wide: 0.24, idle: 16 },
  play: { label: 'Play', rest: [1.25, -1.6], here: [0.5, -0.3], low: 1.0, high: 0.46, wide: 0.2, idle: 22 },
  make: { label: 'Make', rest: [1.5, -0.85], here: [0.52, -0.2], low: 1.0, high: 0.15, wide: 0.32, idle: 45 },
};
export const LIFT = 0.036; // up close, their feet rest on the ring around the pad
const JAR = { rest: [1.62, -0.42], here: [0.56, 0.16] }, NAMES = Object.keys(PLACES), W = 0.26, H = 0.1;

export function createStations({ scene, things, maker, wear, snd, motes, buzz, busy }) {
  const S = NAMES.map((name) => ({ name, ...PLACES[name], k: 0, x: 0, z: 0, glow: 0 })), by = Object.fromEntries(S.map(s => [s.name, s])), a = V(), b = V(), c = V(), hov = [null, null], tilt = new THREE.Quaternion(), bend = new THREE.Quaternion(), moves = createMoves({ scene, things, maker, snd, motes }), mover = { x: 0, y: 0, z: 0, name: '', r: 0 }; S.forEach(moves.start); let on = null, idle = 0, eye = 1.32, api = null;
  things.stands = S.map(s => ({ x: 0, z: 0, r: s.name === 'make' ? 0.24 : 0.17 })).concat({ x: 0, z: 0, r: 0.15 }); // Xeno walks round these and toys bounce off them (solids.js); the last is the jar
  // ---- the names, all in one mesh
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 576; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const paint = () => { g.clearRect(0, 0, 512, 576); S.forEach((s, i) => { g.fillStyle = 'rgba(14,12,44,.82)'; g.beginPath(); g.roundRect(8, i * 192 + 8, 496, 176, 80); g.fill(); g.fillStyle = '#4dffd2'; g.font = '112px "Lilita One", system-ui, sans-serif'; g.textAlign = 'left'; const w = g.measureText(s.label).width, x = 256 - (w + 146) / 2; glyph(g, s.name, x + 60, i * 192 + 96, 120, '#4dffd2'); g.fillText(s.label, x + 146, i * 192 + 134); }); tex.needsUpdate = true; }; paint(); document.fonts?.load('112px "Lilita One"').then(paint);
  const geo = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(new Float32Array(36), 3), C = new THREE.BufferAttribute(new Float32Array(48).fill(1), 4), uv = [], ix = []; S.forEach((s, i) => { const t = 1 - i / 3, u = t - 1 / 3, n = i * 4; uv.push(0, u, 1, u, 1, t, 0, t); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); });
  geo.setAttribute('position', P); geo.setAttribute('color', C); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); const names = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, vertexColors: true })); names.frustumCulled = false; names.renderOrder = 5; scene.add(names);

  function place(s, i) { // where it is right now
    const e = moves.way(s), mix = (p) => [p.rest[0] + (p.here[0] - p.rest[0]) * e, p.rest[1] + (p.here[1] - p.rest[1]) * e], [x, z] = mix(s); s.x = things.stands[i].x = x; s.z = things.stands[i].z = z;
    if (s.name === 'feed') { things.place('plant', x, z, LIFT * e, s.y, moves.quat(s.lean, tilt)); things.bend(moves.quat({ x: (s.sway.x - s.lean.x) * 1.6, z: (s.sway.z - s.lean.z) * 1.6 }, bend)); moves.walk(s, LIFT * e); } else if (s.name === 'play') { things.float = s.f; things.place('stand', x, z, LIFT * e, s.y, moves.quat(s.lean, tilt)); } else { maker.moveTo(x, z, e, s.y, moves.quat(s.lean, tilt)); const [jx, jz] = mix(JAR); things.place('jar', jx, jz, 0, s.y * 0.8, tilt); things.stands[3].x = jx; things.stands[3].z = jz; }
  }
  function sign(s, i, head, mode) { // its name floats over it, facing him
    const show = mode === 'vr' ? clamp(1 - s.k * 4, 0, 1) : 0, k = show * (1 + s.glow * 0.25), y = eye - s.high + 0.09; a.set(head.x - s.x, 0, head.z - s.z).normalize(); b.set(a.z, 0, -a.x);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], n) => { P.setXYZ(i * 4 + n, s.x + b.x * u * k * W / 2, y + v * k * H / 2, s.z + b.z * u * k * W / 2); C.setXYZW(i * 4 + n, 1 + s.glow, 1 + s.glow, 1 + s.glow, show); }); return show;
  }
  function hit(ray, s, more = 0) { // how far along the ray it passes the station, or null
    b.set(s.x, eye - s.low, s.z); c.set(s.x, eye - s.high, s.z); const d = Math.sqrt(Math.max(0, ray.distanceSqToSegment(b, c, a))); return d < s.wide + more ? a.distanceTo(ray.origin) : null;
  }
  const inUse = (s, hands) => busy(s.name) || hands.some(h => h.on && (h.holding || Math.hypot(h.tip.x - s.x, h.tip.z - s.z) < 0.32)), ray = new THREE.Ray();
  function go(name, now) {
    if (now) { on = name; for (const s of S) moves.set(s, s.name === name ? 1 : 0); S.forEach(place); return; } if (name === on) return; on = name; idle = 0; api.onGo?.(name);
  }
  function reach(dt, hands) { // headset: point and pinch, or touch
    for (const s of S) s.glow = Math.max(0, s.glow - dt * 5);
    for (const h of hands) {
      if (!h.on || h.holding || h.near) { hov[h.i] = null; continue; } let best = null, bd = 0.16; ray.origin.copy(h.palm); ray.direction.copy(h.dir);
      for (const s of S) { if (s.k > 0.05 || s.name === on) continue; if (h.points.some(p => Math.hypot(p.x - s.x, p.z - s.z) < s.wide * 0.7 && p.y < eye - s.high && p.y > eye - s.low)) { best = s; bd = -1; break; } const d = hit(ray, s, 0.16); if (d === null || d > 3.5) continue; const q = a.distanceTo(b.set(s.x, a.y, s.z)) / Math.max(d, 0.5); if (q < bd) { bd = q; best = s; } }
      if (best) { best.glow = Math.min(1, best.glow + dt * 13); if (hov[h.i] !== best) buzz(h, 0.2, 15); } hov[h.i] = best; if (best && (bd < 0 || h.pressed)) { buzz(h, 0.6, 40); go(best.name); hov[h.i] = null; }
    }
  }
  function update(dt, hands, mode, head) {
    if (mode === 'menu') on = null; if (mode === 'vr') reach(dt, hands);
    api.mover = null; S.forEach((s, i) => { const was = s.going, live = moves.drive(s, dt, s.name === on ? 1 : 0); if (live || was) place(s, i); if (s.f > 0.05 && (s.name === on || !api.mover)) api.mover = Object.assign(mover, { x: s.x, y: eye - s.high - 0.15 + s.y, z: s.z, name: s.name, r: things.stands[i].r }); });
    if (on) { const s = by[on]; idle = inUse(s, hands) ? 0 : idle + dt; if (idle > s.idle * (mode === 'vr' ? 1 : 1.6)) go(null); }
    let any = 0; S.forEach((s, i) => { any = Math.max(any, sign(s, i, head, mode)); }); names.visible = any > 0; if (any) P.needsUpdate = C.needsUpdate = true;
  }
  S.forEach(place);
  return api = { names, go, update, get on() { return on; }, k: (n) => by[n].k, at: (n) => by[n], setEye(y) { eye = y; S.forEach(place); }, moves, mover: null, set onThump(f) { moves.onThump = f; }, point(r) { let best = null; for (const s of S) { if (s.k > 0.05 || s.name === on) continue; const d = hit(r, s); if (d !== null && d < (best?.d ?? 5)) best = { kind: 'station', name: s.name, p: a.clone(), d }; } return best; }, onGo: null };
}
