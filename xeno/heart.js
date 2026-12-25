// Xeno: the heart crystal. Every day another spot is its favorite. Pet it there and red sparks fly up from his hand, away from its body,
// and swirl together above its head into a small heart of crystal: one a day, for finding the spot and taking the time.
// Nothing grows on Xeno for this, and its body keeps its own colour (Matthew).
//   const heart = createHeart({ data, day, rig, things, motes })
//   heart.open     today's has not been made yet;  heart.k   how far it is, 0..1;  heart.pos   where it gathers
//   heart.pet(dt, strength, from)   he pets the right spot, with his hand at `from`
//   heart.seek(dt)   he pets another spot: now and then sparks twinkle in the air beside the right one, so he can find it
//   heart.update(dt)   every frame, true once when it is done: then heart.give() sends it to him;  heart.drop()   forget about it
import * as THREE from 'three';

export const RED = 0xff2a1f;
const SECONDS = 7, HOLD = 2.5, FADE = 14, SEEK = 4, SIZE = 0.056; // steady petting to fill it; how long it waits for him; how slowly it fades after that; seconds on a wrong spot until it shows the right one; metres, when full

export function heartGeometry() { // cut like a gem: a slanted band all round, then flatter facets up to the middle, the same behind
  const rim = [], v = [], n = 18; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; rim.push([Math.sin(a) ** 3 * 1.12, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.12 - (i ? 0 : 0.2)]); }
  const at = (i, z) => { const [x, y] = rim[i % n]; return z ? [x * 0.64, y * 0.64 + 0.03, z * 0.26] : [x, y, 0]; }, tri = (z, a, b, c) => v.push(...(z > 0 ? [...b, ...a] : [...a, ...b]), ...c); // the outline runs clockwise
  for (const z of [1, -1]) for (let i = 0; i < n; i++) { const p = at(i, 0), q = at(i + 1, 0), P = at(i, z), Q = at(i + 1, z); tri(z, p, q, P); tri(z, q, Q, P); tri(z, P, Q, [0, 0.05, z * 0.32]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}

export function createHeart({ data, day, rig, things, motes }) {
  const geometry = heartGeometry(), mat = things.gem.material.clone(); mat.onBeforeCompile = things.gem.material.onBeforeCompile; mat.color.set(RED); const m = new THREE.Mesh(geometry, mat); m.visible = false; m.castShadow = false; rig.group.parent.add(m);
  const pos = m.position, over = new THREE.Vector3(), side = new THREE.Vector3(), from = new THREE.Vector3(); let k = 0, now = 0, idle = 0, owed = 0, miss = 0, ring = 0, way = 1, aside = 0, clock = 0;
  const right = (s) => side.set(Math.cos(rig.yaw) * s, 0, -Math.sin(rig.yaw) * s);
  return {
    get open() { return data.roseOn !== day(); }, get k() { return k; }, pos,
    pet(dt, s, at) {
      if (data.roseOn === day()) return; idle = miss = 0; const high = at.y > rig.head.y + rig.size * 0.1; aside = high ? aside || (from.copy(at).sub(rig.head).dot(right(1)) > 0 ? -1 : 1) : 0; /* a hand on its head would hide the heart, so it gathers beside the hand */ k = Math.min(1, k + dt * Math.min(1, 0.35 + s) / SECONDS);
      for (owed += dt * (20 + 14 * k); owed > 1; owed--) motes.puff(from.copy(at).setX(rig.head.x).setZ(rig.head.z).add(right(way = -way).multiplyScalar(0.04 + rig.size * 0.3)), { // round its face, never across it
        bow: side.multiplyScalar(0.9).setY(rig.size * 0.1), n: 1, color: RED, size: 0.045, solid: 1, spread: 0.05, life: 1.2, to: pos });
    },
    seek(dt) {
      if (data.roseOn === day() || (miss += dt) < SEEK || Math.random() > dt * 16) return; if (miss > SEEK + 2.5) miss = 0;
      for (const b of rig.balls) if (b.zone === data.fav) { from.copy(b.p); if (b.zone === 'top') from.y += b.r + 0.06; else { if (b.zone === 'cheek' || b.zone === 'fin') right(over.copy(b.p).sub(rig.head).dot(right(1)) < 0 ? -1 : 1); else right(Math.random() < 0.5 ? -1 : 1); from.addScaledVector(side, b.r + 0.04 + rig.size * 0.05); } motes.puff(from, { n: 1, color: RED, size: 0.04, solid: 1, speed: 0.12, spread: 0.05, life: 1.1, up: 0.12 }); }
    },
    update(dt) {
      clock += dt; idle += dt; if (k && idle > HOLD) k = Math.max(0, k - dt / FADE); now += (k - now) * Math.min(1, dt * 4); m.visible = now > 0.02;
      if (!m.visible) { pos.copy(rig.head); return false; } // it starts at the head and rises with the first sparks
      over.copy(rig.head); over.y += rig.size * 0.36 + 0.05 + Math.sin(clock * 2.2) * 0.008; over.add(right(aside).multiplyScalar(0.1 + rig.size * 0.1)); pos.lerp(over, Math.min(1, dt * 5)); m.rotation.set(0, rig.yaw + Math.sin(clock * 1.8) * 0.35, 0); /* never edge on, so it always reads as a heart */ m.scale.setScalar(SIZE * (0.15 + 0.85 * now)); mat.emissiveIntensity = 0.7 + 0.35 * Math.sin(clock * 6);
      for (ring += dt * 22 * now; ring > 1; ring--) { const a = clock * 5 + ring * 2.1, r = 0.05 + 0.05 * (1 - now); motes.puff(from.set(pos.x + Math.cos(a) * r, pos.y + Math.sin(a * 0.7) * 0.02, pos.z + Math.sin(a) * r), { n: 1, color: RED, size: 0.024, solid: 1, speed: 0.02, spread: 0.004, life: 0.5, up: 0 }); } // a little whirl round it
      if (k < 1 || now < 0.93) return false; data.roseOn = day(); return true;
    },
    give() { const o = things.shed(pos, RED, SIZE, geometry); o.faces = true; k = now = 0; m.visible = false; motes.puff(pos, { n: 36, color: RED, speed: 0.55, size: 0.03, solid: 1, spread: 0.02 }); return o; },
    drop() { k = now = 0; m.visible = false; },
  };
}
