// Blossom Pond: the garden breathes with you (Matthew picked "Garden Breathes", 2026-12-17).
//   Breathe In:  petals drift in from the trees and gather around the guide; the sun warms and the
//                lanterns glow brighter.
//   Hold:        the petals hang in the air and the whole garden slows down (time almost stands still).
//   Breathe Out: the petals blow away from you over the garden, and ripples spread from the dock.
// One instanced mesh (one draw call, 2 triangles a petal). Nothing here moves the camera.
//
//   const bw = createBreathWorld({ scene, garden, guide, camera });
//   const slow = bw.update(dt, g)   g = guide.update(...) result while breathing, or null
//   garden.update(dt * slow)        slow is 1 normally and about 0.3 while you hold
import * as THREE from 'three';
import { petalTex } from './textures.js';

const COUNT = 160;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
const R = (a, b) => a + Math.random() * (b - a);

export function createBreathWorld({ scene, garden, guide, camera }) {
  // lights and glows of the garden. Their everyday values change with Night, so the base is picked
  // up again whenever something other than us changed them.
  let sun = null, hemi = null; const glows = [];
  garden.root.traverse(o => {
    if (o.isDirectionalLight) sun = o; else if (o.isHemisphereLight) hemi = o;
    else if (o.isSprite && o.material.blending === THREE.AdditiveBlending) glows.push(o);
  });
  const tracked = [];
  const track = (get, set) => { const t = { get, set, base: get(), last: NaN }; tracked.push(t); return t; };
  const sunI = sun && track(() => sun.intensity, (v) => { sun.intensity = v; });
  const hemiI = hemi && track(() => hemi.intensity, (v) => { hemi.intensity = v; });
  const glowO = glows.map(s => track(() => s.material.opacity, (v) => { s.material.opacity = v; }));
  const sunCol = sun ? sun.color.clone() : null, sunSet = new THREE.Color(), warm = new THREE.Color(0xffd4a0);
  const apply = (t, f) => { const now = t.get(); if (now !== t.last) t.base = now; t.last = f(t.base); t.set(t.last); };

  // breath petals
  const mat = new THREE.MeshLambertMaterial({ map: petalTex(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0xffe0ea, emissive: 0x6a3848 });
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.085, 0.1), mat, COUNT);
  petals.frustumCulled = false; petals.visible = false; scene.add(petals);
  const pd = Array.from({ length: COUNT }, () => ({ a: R(0, 6.283), r: R(0.4, 1.0), h: R(-0.4, 0.4), spin: R(0, 6), lag: R(0, 0.35), src: new THREE.Vector3(), out: new THREE.Vector3() }));
  const C = new THREE.Vector3(), HEAD = new THREE.Vector3(), AWAY = new THREE.Vector3(), SIDE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // a new cycle: fresh places for the petals to come from (the trees around) and blow to (away from you)
  function scatter() {
    C.copy(guide.root.position); camera.getWorldPosition(HEAD);
    AWAY.set(C.x - HEAD.x, 0, C.z - HEAD.z); if (AWAY.lengthSq() < 1e-4) AWAY.set(0, 0, -1); AWAY.normalize();
    SIDE.crossVectors(AWAY, UP);
    for (const p of pd) {
      p.src.copy(C).addScaledVector(SIDE, R(-4.5, 4.5)).addScaledVector(AWAY, R(-0.5, 5)); p.src.y = R(1.2, 4.5);
      p.out.copy(C).addScaledVector(SIDE, R(-3, 3)).addScaledVector(AWAY, R(2, 6)); p.out.y = R(0.1, 1.4);
    }
  }
  scatter();

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), RING = new THREE.Vector3();
  let phase = '', afterOut = false, glow = 0, slow = 1, spin = 0, ripT = -1, show = 0;

  function update(dt, g) {
    const name = g && !g.done && ['Breathe In', 'Hold', 'Breathe Out'].includes(g.phase) ? g.phase : '';
    if (name !== phase) {
      if (name === 'Breathe In') { scatter(); afterOut = false; }
      if (name === 'Breathe Out') { afterOut = true; ripT = 0; }
      if (!name) afterOut = false;
      phase = name;
    }
    const breath = g ? g.breath : 0, k = g && g.k !== undefined ? g.k : 0;
    // light: the garden warms and brightens as you breathe in (eased, so pausing fades it back)
    glow += ((phase ? breath : 0) - glow) * Math.min(1, dt * 4);
    if (sunI) apply(sunI, (b) => b * (1 + glow * 0.4));
    if (hemiI) apply(hemiI, (b) => b * (1 + glow * 0.22));
    if (sun) { if (!sun.color.equals(sunSet)) sunCol.copy(sun.color); sun.color.copy(sunCol).lerp(warm, glow * 0.6); sunSet.copy(sun.color); }
    for (const t of glowO) apply(t, (b) => b > 0.05 ? Math.min(1, b * (1 + glow * 0.9)) : b);
    // hold: the garden slows right down
    slow += ((phase === 'Hold' ? 0.3 : 1) - slow) * Math.min(1, dt * 2.5);
    // out breath: two more rings spread from the dock after the first one
    if (ripT >= 0) { const was = ripT; ripT += dt; for (const at of [0.7, 1.5]) if (was < at && ripT >= at) garden.ripple(4.2 + R(-0.4, 0.6), -3.6 + R(-0.6, 0.3), 0.8); if (ripT > 2) ripT = -1; }

    // petals
    show += ((phase ? 1 : 0) - show) * Math.min(1, dt * 2);
    petals.visible = show > 0.01;
    if (!petals.visible) return slow;
    spin += dt * (phase === 'Hold' ? 0.12 : 0.5);
    C.copy(guide.root.position);
    for (let i = 0; i < COUNT; i++) {
      const p = pd[i];
      RING.set(C.x + Math.cos(p.a + spin) * p.r, C.y + p.h, C.z + Math.sin(p.a + spin) * p.r * 0.6);
      let size = show;
      if (phase === 'Breathe In') { const f = ease((k - p.lag) / (1 - p.lag)); P.copy(p.src).lerp(RING, f); size *= Math.min(1, f * 4); }
      else if (phase === 'Hold' && !afterOut) P.copy(RING);
      else if (phase === 'Breathe Out') P.copy(RING).lerp(p.out, ease((k - p.lag * 0.5) / (1 - p.lag * 0.5)));
      else { P.copy(p.out); P.y = Math.max(0.05, p.out.y - k * 0.8); size *= 1 - ease(k); } // after the out breath: they settle and fade
      E.set(p.spin + spin * 3, p.spin * 0.7 + spin, p.spin);
      M.compose(P, Q.setFromEuler(E), S.setScalar(Math.max(0.0001, size))); petals.setMatrixAt(i, M);
    }
    petals.instanceMatrix.needsUpdate = true;
    return slow;
  }
  return { update, petals, get slow() { return slow; } };
}
