// Chess With Old Tock: gold sparks, fireworks and falling gears for the celebrations (celebrate.js). Two draw calls while
// something is in the air, none the rest of the time. Sparks are points, so they cost no triangles.
//   const sparks = createSparks({ scene, renderer });   sparks.burst(p, 60, 1.2, { colors: GOLD, life: 1 })   sparks.gears(50)   sparks.firework(p, [r, g, b])
import * as THREE from 'three';
import { Y0 } from './board.js';

const N = 1400, GEARS = 64, HEAD = [0, 0.47]; // HEAD: where you sit. Nothing falls there, or through Old Tock
export const GOLD = [[1, 0.72, 0.28], [1, 0.86, 0.5], [1, 0.55, 0.16]];
const R = (a = 1) => (Math.random() * 2 - 1) * a, pick = (a) => a[Math.floor(Math.random() * a.length)];

function cog() { // a flat little gear, seen from both sides
  const s = new THREE.Shape(), n = 8; for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, r = i % 4 < 2 ? 1 : 0.76; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const h = new THREE.Path(); for (let i = 0; i <= 8; i++) h[i ? 'lineTo' : 'moveTo'](Math.cos(-i / 8 * Math.PI * 2) * 0.36, Math.sin(-i / 8 * Math.PI * 2) * 0.36); s.holes.push(h); return new THREE.ShapeGeometry(s, 1);
}

export function createSparks({ scene, renderer }) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), all = []; for (let i = 0; i < N; i++) all.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), c: null });
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['size', size, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const u = { uH: { value: 900 } }, dots = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 color; attribute float size; uniform float uH; varying vec3 vC; void main() { vC = color; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(size * projectionMatrix[1][1] * uH * 0.5 / -v.z, 1.5, 150.); }',
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2., a = smoothstep(1., 0., d); gl_FragColor = vec4(vC * (a * a * 0.8 + smoothstep(0.35, 0.1, d)), 1.); }' })); dots.frustumCulled = false; dots.renderOrder = 6; dots.visible = false; scene.add(dots);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.28, metalness: 0.75, emissive: 0x3a2208 }), cogs = new THREE.InstancedMesh(cog(), mat, GEARS), o = new THREE.Object3D(), c = new THREE.Color(); cogs.frustumCulled = false; cogs.count = 0; cogs.visible = false; scene.add(cogs);
  for (let i = 0; i < GEARS; i++) cogs.setColorAt(i, c.set([0xe0ab4c, 0xc8703f, 0xd3d9e2, 0xf0c468][i % 4])); // here, so the first celebration has nothing left to prepare
  let next = 0, falling = []; const v = new THREE.Vector3();

  const api = {
    dots, cogs, get busy() { return dots.visible || cogs.visible; },
    // g: how fast it falls, drag: how quickly it slows down, size in metres, twinkle: how much it flickers as it goes out
    add(p, vel, { life = 1, size: s = 0.014, color = GOLD[0], g: fall = 1, drag = 1.5, twinkle = 0.5 } = {}) { const q = all[next = (next + 1) % N]; q.on = true; q.p.copy(p); q.v.copy(vel); q.t = 0; q.life = life; q.s = s; q.c = color; q.g = fall; q.drag = drag; q.tw = twinkle; q.k = Math.random() * 9; dots.visible = true; },
    burst(p, n, speed, { colors = GOLD, life = 1, up = 0, ...rest } = {}) { for (let i = 0; i < n; i++) { v.set(R(), R(), R()); if (v.lengthSq() > 1) v.normalize(); v.multiplyScalar(speed); v.y += up; api.add(p, v, { life: life * (0.6 + Math.random() * 0.6), color: pick(colors), ...rest }); } },
    // a round firework far outside: every spark starts at the same speed, so it opens like a ball
    firework(p, color, speed = 9) { const pale = color.map(x => 0.5 + x * 0.5); const hot = color.map(x => 0.25 + x * 1.5); api.add(p, v.set(0, 0, 0), { life: 0.55, size: 6, color: color.map(x => x * 0.7), g: 0, twinkle: 0 }); for (let i = 0; i < 170; i++) { v.set(R(), R(), R()).normalize().multiplyScalar(speed * (i % 5 ? 0.9 + Math.random() * 0.1 : 0.45)); api.add(p, v, { life: 1.6 + Math.random() * 0.9, size: 0.62, color: i % 5 ? hot : pale, g: 1.6, drag: 1.7, twinkle: 0.7 }); } },
    // gold dust over the table, a little at a time
    dust(n) { for (let i = 0; i < n; i++) { const p = spot(0.1, 1.5); if (p) api.add(o.position.set(p[0], 2.0 + Math.random() * 1.2, p[1]), v.set(R(0.08), -0.25, R(0.08)), { life: 2.6 + Math.random() * 1.4, size: 0.018 + Math.random() * 0.012, color: pick(GOLD), g: 0.35, drag: 0.6 }); } },
    gears(n, over = 1.6) { for (let i = 0; i < n && falling.length < GEARS; i++) { const p = spot(0.12, 1.6); if (!p) continue; falling.push({ p: new THREE.Vector3(p[0], 2.3 + Math.random() * 1.1, p[1]), vy: -0.3, wait: Math.random() * over, r: [Math.random() * 6, Math.random() * 6, 0], w: [R(5), R(5), R(3)], s: 0.018 + Math.random() * 0.02, floor: Math.hypot(...p) < 0.5 ? (Math.max(...p.map(Math.abs)) < 0.27 ? Y0 : 0.782) + 0.003 : 0.024, rest: 0 }); } cogs.visible = falling.length > 0; },
    clear() { for (const q of all) q.on = false; falling = []; dots.visible = cogs.visible = false; size.fill(0); },
    update(dt) {
      if (dots.visible) {
        u.uH.value = renderer.xr.isPresenting ? 1760 : renderer.domElement.height; let n = 0;
        for (const q of all) {
          if (!q.on) continue; q.t += dt; if (q.t >= q.life) { q.on = false; continue; } q.v.multiplyScalar(Math.exp(-dt * q.drag)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
          const k = q.t / q.life, a = (1 - k * k) * Math.min(1, q.t * 12) * (1 - q.tw * k * (0.5 + 0.5 * Math.sin(q.t * 26 + q.k * 7))); q.p.toArray(pos, n * 3); col[n * 3] = q.c[0] * a; col[n * 3 + 1] = q.c[1] * a; col[n * 3 + 2] = q.c[2] * a; size[n++] = q.s;
        }
        g.setDrawRange(0, n); for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true; if (!n) dots.visible = false;
      }
      if (cogs.visible) {
        let n = 0; falling = falling.filter(q => q.rest < 1.4);
        for (const q of falling) {
          if ((q.wait -= dt) > 0) continue; if (!q.rest) { q.vy = Math.max(-1.05, q.vy - dt * 2); q.p.y += q.vy * dt; for (let i = 0; i < 3; i++) q.r[i] += q.w[i] * dt; if (q.p.y < q.floor) { q.p.y = q.floor; if (q.vy < -0.7) { q.vy *= -0.32; q.w = q.w.map(x => x * 0.5); } else q.rest = 0.001; } }
          else { q.rest += dt; const k = 1 - Math.exp(-dt * 14); q.r[0] += (Math.round((q.r[0] - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2 - q.r[0]) * k; q.r[1] += (Math.round(q.r[1] / Math.PI) * Math.PI - q.r[1]) * k; } // it tips over and lies flat
          o.position.copy(q.p); o.rotation.set(...q.r); o.scale.setScalar(q.s * Math.min(1, (1.4 - q.rest) * 2.5)); o.updateMatrix(); cogs.setMatrixAt(n++, o.matrix);
        }
        cogs.count = n; cogs.instanceMatrix.needsUpdate = true; if (!falling.length) cogs.visible = false;
      }
    },
  };
  function spot(a, b) { for (let i = 0; i < 6; i++) { const q = Math.random() * Math.PI * 2, r = a + Math.sqrt(Math.random()) * (b - a), x = Math.sin(q) * r, z = Math.cos(q) * r - 0.1; if (Math.hypot(x - HEAD[0], z - HEAD[1]) > 0.42 && !(Math.abs(x) < 0.34 && z < -0.5 && z > -1.15)) return [x, z]; } return null; }
  return api;
}
