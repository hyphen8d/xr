// Chess With Old Tock: the plants in the hall. A tall palm by the door, a fern on a stand, a snake plant, ivy hanging from two
// bookcases, small pots on a window sill and two leafy pots. Pots and stands go in with the furniture; every leaf is in one mesh
// (one draw call, drawn from both sides so nothing is modelled twice), and the leaves stir a little, as if from a draught.
//   const green = plants(root);   before furnish.js bakes `root`      hall.add(green.mesh)      green.update(t)   each frame
import * as THREE from 'three';
import { V, matte, metal, group, any, tube, rbox, merge, seeded } from './kit.js';
import { at, light } from './room.js';

const COPPER = metal(0xb8693c), BRASS = metal(0xb9823f), TEAL = matte(0x2c5a66), CLAY = matte(0x9a5338), PLUM = matte(0x5b3a63), SOIL = matte(0x2a1c16), OAK = matte(0x6b432b);
const BROAD = 0, SNAKE = 1, FERN = 2, IVY = 3; // how a leaf is marked, in the shader below

export function plants(root) {
  const rnd = seeded(31), leaves = [], place = (deg, r, y = 0) => { const g = group(0, 0, 0, root); g.position.copy(at(deg, r, y)); g.lookAt(0, y, 0); g.updateWorldMatrix(true, false); return g; }; // +z faces the table
  const pot = (g, paint, R, H, n = 12) => { any(new THREE.LatheGeometry([[0, 0], [R * 0.66, 0], [R * 0.95, H * 0.88], [R, H], [R * 0.86, H], [R * 0.8, H * 0.86]].map(q => new THREE.Vector2(...q)), n), paint, 0, 0, 0, g); const s = any(new THREE.CircleGeometry(R * 0.84, n), SOIL, 0, H * 0.88, 0, g); s.rotation.x = -Math.PI / 2; };

  // one leaf along a bent line. line(v) gives its middle at v = 0..1, wide(v) half its width; it folds down (or up) from its middle
  function leaf(g, color, kind, steps, line, wide, turn, fold = -0.35) {
    const P = [], U = [], I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), s = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    for (let j = 0; j <= steps; j++) {
      const v = j / steps, w = wide(v, j); line(v, a); line(Math.min(1, v + 0.02), b); if (v > 0.98) { line(0.96, b); b.lerpVectors(b, a, 2); } b.sub(a).normalize(); const up = b.clone().cross(s).negate();
      for (const e of [-1, 0, 1]) { P.push(a.x + s.x * w * e + up.x * Math.abs(e) * w * fold, a.y + s.y * w * e + up.y * Math.abs(e) * w * fold, a.z + s.z * w * e + up.z * Math.abs(e) * w * fold); U.push(kind + (e + 1) * 0.49, v); }
      if (j) for (const e of [0, 1]) { const o = (j - 1) * 3 + e; I.push(o, o + 1, o + 4, o, o + 4, o + 3); }
    }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); q.computeVertexNormals(); leaves.push({ g: q, color, matrix: g.matrixWorld });
  }
  // an ivy leaf: two triangles folded down the middle, hanging from (x, y, z) towards (sin, -cos)
  function heart(g, color, x, y, z, s, c, w) {
    const q = new THREE.BufferGeometry(), L = w * 2.3; q.setAttribute('position', new THREE.Float32BufferAttribute([x, y, z, x + s * L * 0.3 - c * w, y - c * L * 0.3 - s * w, z + 0.004, x + s * L, y - c * L, z + 0.012, x + s * L * 0.3 + c * w, y - c * L * 0.3 + s * w, z + 0.004].map((n, i) => i === 2 || i === 8 ? n + 0.012 : n), 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute([IVY + 0.49, 0, IVY, 0.4, IVY + 0.49, 1, IVY + 0.98, 0.4], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals(); leaves.push({ g: q, color, matrix: g.matrixWorld });
  }
  // a leaf that rises from the pot and bends over, away from the middle
  const arch = (y0, a, tall, out, drop) => (v, p) => p.set(Math.sin(a) * (0.02 + out * v * v), y0 + v * tall - v * v * v * drop, Math.cos(a) * (0.02 + out * v * v)), pick = (c) => c[Math.floor(rnd() * c.length)];

  for (const [d, r, paint] of [[104.5, 6.2, COPPER], [189, 6.4, TEAL]]) { // the two leafy pots by the library and the clocks
    const g = place(d, r); pot(g, paint, 0.2, 0.34); for (let i = 0; i < 13; i++) leaf(g, [0x3f7a4e, 0x346a48, 0x54885a][i % 3], BROAD, 4, arch(0.3, i * 2.4, 0.75 + (i % 4) * 0.16, 0.24 + (i % 3) * 0.1, 0.25), v => 0.055 * Math.sin(Math.PI * Math.min(0.98, 0.12 + v * 0.88)), i * 2.4);
  }
  { // the tall palm between the library and the door: long bare stalks, big leaves
    const g = place(147.6, 6.2); pot(g, BRASS, 0.25, 0.4, 14);
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + 0.5, k = i / 10, blade = (v) => v < 0.45 ? 0.011 : 0.115 * Math.sin(Math.PI * Math.min(0.99, 0.1 + (v - 0.45) / 0.55 * 0.9)) ** 0.8 * (0.75 + k * 0.3); leaf(g, pick([0x2f6b45, 0x3c7a4c, 0x4b8652]), BROAD, 8, arch(0.34, a, 1.25 + k * 1.05, 0.62 - k * 0.2, 0.62 - k * 0.3), blade, a, -0.3); }
  }
  { // a fern on a stand under the window by the fire
    const g = place(-41, 6.25), h = 0.72; tube(0.2, 0.2, 0.03, OAK, 0, h - 0.015, 0, g, 14); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, l = tube(0.016, 0.02, h - 0.03, OAK, Math.sin(a) * 0.15, (h - 0.03) / 2, Math.cos(a) * 0.15, g, 6); l.rotation.set(-Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09); } tube(0.125, 0.125, 0.015, BRASS, 0, 0.26, 0, g, 10);
    const top = group(0, h, 0, g); top.updateWorldMatrix(true, false); pot(top, PLUM, 0.15, 0.2);
    for (let i = 0; i < 20; i++) { const a = i * 2.4, k = i / 19; leaf(top, pick([0x4f9150, 0x5fa05a, 0x3f8048]), FERN, 9, arch(0.17, a, 0.3 + k * 0.34, 0.46 - k * 0.2, 0.42 - k * 0.2), (v, j) => (j % 2 ? 0.05 : 0.02) * Math.sin(Math.PI * Math.min(0.97, 0.18 + v * 0.8)), a, -0.2); }
  }
  { // a snake plant under the window by the trophies: stiff, straight and striped
    const g = place(80, 6.3); pot(g, CLAY, 0.19, 0.28);
    for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.026, tall = 0.5 + ((i * 5) % 7) * 0.07; leaf(g, [0x3d6b4a, 0x4c7a50][i % 2], SNAKE, 5, (v, p) => p.set(Math.sin(a) * (r + v * 0.09), 0.24 + v * tall, Math.cos(a) * (r + v * 0.09)), v => 0.042 * Math.min(1, (1 - v) * 3.2) * (0.75 + v * 0.35), a + v0(i), 0.3); }
  }
  for (const [d, h, hang] of [[27.4, 3.0, 1], [-52.6, 3.0, -1]]) { // ivy on top of two bookcases, hanging over the front
    const g = place(d, 6.68, h + 0.08); const p = group(hang * 0.26, 0, 0.02, g); pot(p, hang > 0 ? CLAY : TEAL, 0.11, 0.13, 10);
    for (let i = 0; i < 6; i++) {
      const x = hang * (0.02 + i * 0.09), long = [0.5, 0.95, 0.7, 1.25, 0.85, 0.45][i], line = (v, q) => { const k = Math.min(1, v / 0.25), f = Math.max(0, (v - 0.25) / 0.75); return q.set(hang * 0.24 + (x - hang * 0.24) * k + Math.sin(f * 7 + i) * 0.025, k < 1 ? 0.13 + 0.03 * Math.sin(k * 3.1) - k * k * 0.11 : 0.02 - f * long, 0.02 + k * 0.215); };
      leaf(g, 0x3c5a34, IVY, 6, line, () => 0.004, 0, 0); const n = Math.round(4 + long * 11), c = new THREE.Vector3();
      for (let j = 0; j < n; j++) { line(0.12 + 0.88 * (j + 0.5) / n, c); const s = j % 2 ? 1 : -1, w = 0.03 + rnd() * 0.016, t = s * (0.6 + rnd() * 0.5), y = c.y, z = c.z + 0.012, X = c.x, S = Math.sin(t), C = Math.cos(t); heart(g, pick([0x3f7a42, 0x4e8c4a, 0x2f6840]), X, y, z, S, C, w); }
    }
  }
  { // on the sill over the workbench: a cactus with a flower, and two small pots
    const s = (x) => { const g = place(40, 6.66, 1.25), q = group(x, 0, 0, g); q.updateWorldMatrix(true, false); return q; }, a = s(-0.42), b = s(0.4), c = s(0.56), GREEN = matte(0x4a7f55);
    pot(a, CLAY, 0.075, 0.1, 9); const body = tube(0.034, 0.042, 0.17, GREEN, 0, 0.17, 0, a, 8), cap = any(new THREE.SphereGeometry(0.034, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), GREEN, 0, 0.255, 0, a); body.scale.z = cap.scale.z = 0.9; any(new THREE.SphereGeometry(0.018, 6, 4), matte(0xe0719a), 0.004, 0.297, 0, a);
    for (const e of [-1, 1]) { const y = 0.17 + e * 0.02; tube(0.016, 0.016, 0.05, GREEN, e * 0.05, y, 0, a, 6).rotation.z = Math.PI / 2; tube(0.014, 0.017, 0.07, GREEN, e * 0.072, y + 0.03, 0, a, 6); }
    pot(b, TEAL, 0.065, 0.085, 9); pot(c, COPPER, 0.055, 0.075, 9); for (const [g, h, n, k] of [[b, 0.075, 9, 1], [c, 0.065, 8, 0.8]]) for (let i = 0; i < n; i++) { const t = i * 2.4; leaf(g, [0x6aa860, 0x558f55][i % 2], BROAD, 2, arch(h, t, (0.09 + (i % 3) * 0.03) * k, 0.07 * k, 0.02), v => [0.012, 0.024, 0.002][Math.round(v * 2)] * k, t); }
  }
  function v0(i) { return Math.sin(i * 1.7) * 0.9; } // each stiff leaf turned its own way

  const geo = light(merge(leaves)), u = { uTime: { value: 0 } }, m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = u.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vLeaf;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = uv; float sway = uv.y * uv.y * (uv.x < 1. ? .016 : uv.x < 2. ? .002 : uv.x < 3. ? .012 : .004); transformed.x += sin(uTime * .9 + position.x * 2.1 + position.y * 1.7) * sway; transformed.z += sin(uTime * .73 + position.z * 2.3 + position.y) * sway;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf;').replace('#include <color_fragment>', `#include <color_fragment>
      { float kind = floor(vLeaf.x), e = abs(fract(vLeaf.x) / .49 - 1.), v = vLeaf.y; float rib = smoothstep(.16, .02, e);
        if (kind < .5) diffuseColor.rgb *= .72 + .4 * v + .5 * rib + .1 * sin((v * 13. - e * 1.6) * 6.283) * (1. - rib);
        else if (kind < 1.5) { diffuseColor.rgb *= .8 + .32 * sin(v * 46. + sin(e * 5. + v * 9.) * 1.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .58, .2) * vColor.g * 5., smoothstep(.68, .8, e) * .75); }
        else if (kind < 2.5) diffuseColor.rgb *= .6 + .55 * v + .3 * e;
        else diffuseColor.rgb *= .85 + .45 * rib + .2 * e; }`);
  };
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'plants'; return { mesh, update(t) { u.uTime.value = t; } };
}
