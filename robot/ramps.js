// Jump pads and slides: the big moments of air on the chase track.
// Jump pad: a glowing orange spring pad with a heap of tyres right after it. Run onto the pad and it
// throws you up and over the heap (BOING, a rumble, a WHOOSH on landing); there's a row of bolts in the
// air to grab on the way. Without the pad the heap stops you.
// Slide: a wooden ramp up onto a platform, then a shiny blue chute down. On the chute you whoosh down
// by yourself at slide speed (no need to pump), grabbing the bolts along it.
// Heights here are added to your robot's height (dolly.y) by main.js; crate walls take over near them.
import * as THREE from 'three';
import { makeSign } from './yard.js';
import { tune } from './tune.js';

// tuning (read every frame, so the dev mode can change it)
export const RAMPS = tune('ramps', {
  jumpUp: 6.5,      // m/s straight up off a pad (about 1.8 m of air)
  gravity: 12,      // m/s² (a little floaty, for fun)
  airSpeed: 6.5,    // m/s at least, forward along the track while in the air
  slideTop: 2.2,    // m, height of the slide platform
  slideSpeed: 11,   // m/s down the chute
}, {
  jumpUp: [3, 10, 0.1, 'Jump Pad Launch (m/s)'], gravity: [5, 20, 0.5, 'Gravity (m/s²)'], airSpeed: [3, 14, 0.5, 'Least Air Speed (m/s)'],
  slideTop: [1, 3.5, 0.1, 'Slide Height (m)', 'run'], slideSpeed: [5, 16, 0.5, 'Chute Speed (m/s)'],
});
const PAD = 1.0, HEAP_AT = 4.2, HEAP_D = 1.4, HEAP_H = 1.1;
const UP = 12, TOPLEN = 3, CHUTE = 11; // slide: ramp up, platform, chute (m)
const smooth = (k) => k * k * (3 - 2 * k);

export function createRamps(scene, { track }) {
  const group = new THREE.Group(); scene.add(group);
  const jumps = track.events.filter(e => e.kind === 'jump').map(e => ({ s: e.s }));
  const slides = track.events.filter(e => e.kind === 'slide').map(e => ({ s: e.s }));
  const F = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() };
  const top = RAMPS.slideTop; // fixed for this run (the slide is built at this height)

  // the floor height at s (0 except on a slide)
  function ground(s) {
    for (const e of slides) {
      const u = s - e.s; if (u <= 0 || u >= UP + TOPLEN + CHUTE) continue;
      return u < UP ? top * smooth(u / UP) : u < UP + TOPLEN ? top : top * (1 - smooth((u - UP - TOPLEN) / CHUTE));
    }
    return 0;
  }
  const onChute = (s) => slides.some(e => s - e.s > UP + TOPLEN - 0.5 && s - e.s < UP + TOPLEN + CHUTE);

  // ---- looks: pads, tyre heaps, JUMP! signs
  const half = track.half(0);
  const padMat = new THREE.MeshLambertMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.4 });
  const pads = new THREE.InstancedMesh(new THREE.CylinderGeometry(PAD, PAD * 1.08, 0.14, 24), padMat, Math.max(1, jumps.length));
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(PAD * 0.62, 0.07, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe14a }), Math.max(1, jumps.length));
  const per = Math.floor((half * 2) / 0.62) * 2;
  const tyres = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.13, 5, 10).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x24242a }), Math.max(1, jumps.length * per));
  pads.count = rings.count = jumps.length; tyres.count = jumps.length * per;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3();
  const jumpSign = makeSign('JUMP!', '#ff7a1a', '#ffffff', 1.0);
  let ti = 0;
  jumps.forEach((j, i) => {
    track.frame(j.s, F);
    pads.setMatrixAt(i, M.compose(T.copy(F.m).setY(0.07), Q.identity(), ONE)); rings.setMatrixAt(i, M.compose(T.setY(0.15), Q, ONE));
    track.frame(j.s + HEAP_AT, F); Q.setFromAxisAngle(Y, Math.atan2(-F.d.x, -F.d.z));
    for (let k = 0; k < per / 2; k++) for (let r = 0; r < 2; r++) {
      const lat = -half + 0.35 + k * 0.62 + r * 0.31;
      tyres.setMatrixAt(ti++, M.compose(T.copy(F.m).addScaledVector(F.n, lat).addScaledVector(F.d, (r - 0.5) * 0.5).setY(0.15 + r * 0.26 + (k % 2) * 0.26), Q, ONE));
    }
    const sg = jumpSign.clone(); sg.position.copy(F.m).setY(HEAP_H + 0.9); sg.lookAt(T.copy(sg.position).sub(F.d)); group.add(sg); j.sign = sg;
  });
  group.add(pads, rings, tyres);

  // ---- looks: slides (one strip each: wood ramp and platform, blue chute, with side skirts and rails)
  for (const e of slides) {
    const pos = [], col = [], idx = [], wood = new THREE.Color(0xb8864a), blue = new THREE.Color(0x3ab0e8), rail = new THREE.Color(0xffc81a);
    const w = half - 0.1, L = UP + TOPLEN + CHUTE;
    let v = 0;
    const quad = (a, b, c, d, cl) => { for (const p of [a, b, c, d]) { pos.push(p.x, p.y, p.z); col.push(cl.r, cl.g, cl.b); } idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 4; };
    const P = (s, lat, y) => { track.frame(e.s + s, F); return new THREE.Vector3().copy(F.m).addScaledVector(F.n, lat).setY(y); };
    for (let s = 0; s < L; s += 1) {
      const s1 = Math.min(L, s + 1), y0 = ground(e.s + s + 0.001) + 0.02, y1 = ground(e.s + s1 - 0.001) + 0.02, chute = s >= UP + TOPLEN;
      const cl = chute ? blue : wood, lip = chute ? 0.35 : 0.08;
      quad(P(s, -w, y0), P(s, w, y0), P(s1, -w, y1), P(s1, w, y1), cl);                          // the surface
      for (const k of [-1, 1]) quad(P(s, k * w, 0), P(s1, k * w, 0), P(s, k * w, y0 + lip), P(s1, k * w, y1 + lip), chute ? rail : wood); // sides (and rails)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    const sg = makeSign('SLIDE!', '#3ab0e8', '#ffffff', 1.1); sg.position.copy(P(UP + TOPLEN - 0.5, 0, top + 2.0)); track.frame(e.s + UP, F); sg.lookAt(T.copy(sg.position).sub(F.d)); group.add(sg);
  }

  // ---- moving
  let air = false, y = 0, vy = 0, airSpeed = 0, sliding = false, prevS = 0, t = 0;
  return {
    group, jumps, slides, ground,
    get air() { return air; },
    get sliding() { return sliding; },
    // where your robot's feet are: the floor plus any jump
    get height() { return ground(prevS) + (air ? y : 0); },
    // s, lat: where you are on the track; speed: how fast you're running.
    // Returns { ev: '' | 'jump' | 'land' | 'slide', speed (to use instead, or -1), along (true: move along the track, not where you look) }
    update(dt, s, lat, speed) {
      t += dt; padMat.emissiveIntensity = 0.35 + 0.25 * Math.sin(t * 6);
      let ev = '';
      if (!air) for (const j of jumps) if (Math.abs(s - j.s) < PAD && Math.abs(lat) < half) { air = true; y = 0.01; vy = RAMPS.jumpUp; airSpeed = Math.max(speed, RAMPS.airSpeed); ev = 'jump'; }
      if (air) { vy -= RAMPS.gravity * dt; y += vy * dt; if (y <= 0) { air = false; y = 0; ev = 'land'; } }
      const ch = onChute(s); if (ch && !sliding) ev = ev || 'slide'; sliding = ch;
      prevS = s;
      return { ev, speed: air ? airSpeed : sliding ? Math.max(speed, RAMPS.slideSpeed) : -1, along: air || sliding };
    },
    // the tyre heaps stop you unless you're up in the air over them. Returns the s to stand at, or -1
    block(s, before) {
      if (air && y > HEAP_H - 0.3) return -1;
      for (const j of jumps) {
        const a = j.s + HEAP_AT - HEAP_D / 2 - 0.5, b = j.s + HEAP_AT + HEAP_D / 2 + 0.5;
        if (s > a && s < b) return before < (a + b) / 2 ? a : b;
      }
      return -1;
    },
    reset() { air = false; y = 0; vy = 0; sliding = false; prevS = 0; },
  };
}
