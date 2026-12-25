// Xeno: the star crystal. Every day another spot is its favorite. Pet it there and red sparks fly up from his hand, away from its body,
// and swirl together above its head into a small star of crystal: one a day, for finding the spot and taking the time.
// Nothing grows on Xeno for this, and its body keeps its own colour (Matthew).
//   const star = createStar({ data, day, rig, things, motes })
//   star.open     today's has not been made yet;  star.k   how far it is, 0..1;  star.pos   where it gathers
//   star.pet(dt, strength, from)   he pets the right spot, with his hand at `from`
//   star.seek(dt)   he pets another spot: now and then sparks twinkle in the air beside the right one, so he can find it
//   star.update(dt)   every frame, true once when it is done: then star.give() sends it to him;  star.drop()   forget about it
import * as THREE from 'three';

export const RED = 0xff2a1f;
const SECONDS = 7, HOLD = 2.5, FADE = 14, SEEK = 4, SIZE = 0.05; // steady petting to fill it; how long it waits for him; how slowly it fades after that; seconds on a wrong spot until it shows the right one; metres, when full

export function starGeometry() { // five points, thick in the middle: 20 flat facets
  const rim = [], v = [], n = 10; for (let i = 0; i < n; i++) { const a = Math.PI / 2 + i / n * Math.PI * 2, r = i % 2 ? 0.44 : 1; rim.push([Math.cos(a) * r, Math.sin(a) * r, 0]); }
  for (let i = 0; i < n; i++) { const p = rim[i], q = rim[(i + 1) % n]; v.push(...p, ...q, 0, 0, 0.42, ...q, ...p, 0, 0, -0.42); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}

export function createStar({ data, day, rig, things, motes }) {
  const geometry = starGeometry(), mat = things.gem.material.clone(); mat.onBeforeCompile = things.gem.material.onBeforeCompile; mat.color.set(RED); const m = new THREE.Mesh(geometry, mat); m.visible = false; m.castShadow = false; rig.group.parent.add(m);
  const pos = m.position, over = new THREE.Vector3(), side = new THREE.Vector3(), from = new THREE.Vector3(); let k = 0, now = 0, idle = 0, owed = 0, miss = 0, ring = 0, way = 1, aside = 0, clock = 0;
  const right = (s) => side.set(Math.cos(rig.yaw) * s, 0, -Math.sin(rig.yaw) * s);
  return {
    get open() { return data.roseOn !== day(); }, get k() { return k; }, pos,
    pet(dt, s, at) {
      if (data.roseOn === day()) return; idle = miss = 0; const high = at.y > rig.head.y + rig.size * 0.1; aside = high ? aside || (from.copy(at).sub(rig.head).dot(right(1)) > 0 ? -1 : 1) : 0; /* a hand on its head would hide the star, so it gathers beside the hand */ k = Math.min(1, k + dt * Math.min(1, 0.35 + s) / SECONDS);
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
      over.copy(rig.head); over.y += rig.size * 0.36 + 0.05 + Math.sin(clock * 2.2) * 0.008; over.add(right(aside).multiplyScalar(0.1 + rig.size * 0.1)); pos.lerp(over, Math.min(1, dt * 5)); m.rotation.set(0, clock * 1.6, 0); m.scale.setScalar(SIZE * (0.15 + 0.85 * now)); mat.emissiveIntensity = 0.7 + 0.35 * Math.sin(clock * 6);
      for (ring += dt * 22 * now; ring > 1; ring--) { const a = clock * 5 + ring * 2.1, r = 0.05 + 0.05 * (1 - now); motes.puff(from.set(pos.x + Math.cos(a) * r, pos.y + Math.sin(a * 0.7) * 0.02, pos.z + Math.sin(a) * r), { n: 1, color: RED, size: 0.024, solid: 1, speed: 0.02, spread: 0.004, life: 0.5, up: 0 }); } // a little whirl round it
      if (k < 1 || now < 0.93) return false; data.roseOn = day(); return true;
    },
    give() { const o = things.shed(pos, RED, SIZE, geometry); k = now = 0; m.visible = false; motes.puff(pos, { n: 36, color: RED, speed: 0.55, size: 0.03, solid: 1, spread: 0.02 }); return o; },
    drop() { k = now = 0; m.visible = false; },
  };
}
