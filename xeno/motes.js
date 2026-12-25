// Xeno: little drifting lights, for everything that sparkles. One draw call.
//   motes.puff(pos, { n, color, speed, size, life, up, spread })
import * as THREE from 'three';
const N = 260;
export function createMotes(scene) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N), P = Array.from({ length: N }, () => ({ t: 1, life: 1, v: new THREE.Vector3(), up: 0, s: 0 })); let next = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 800 } },
    vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vC; uniform float uH; void main(){ vC = color; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size <= 0.0 ? 0.0 : clamp(size * uH / max(0.15, -p.z), 1.0, 60.0); }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 2.2) + 0.7 * smoothstep(0.28, 0.0, d); gl_FragColor = vec4(vC * a, 1.0); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts); const c = new THREE.Color(), R = () => Math.random() * 2 - 1;
  return {
    puff(p, { n = 8, color = 0x4dffd2, speed = 0.3, size = 0.02, life = 1, up = 0.15, spread = 0.03 } = {}) { c.set(color); for (let i = 0; i < n; i++) { const k = next = (next + 1) % N, o = P[k]; o.t = 0; o.life = life * (0.6 + Math.random() * 0.8); o.up = up; o.s = size * (0.5 + Math.random()); o.v.set(R(), R(), R()).normalize().multiplyScalar(speed * (0.3 + Math.random())); pos.set([p.x + R() * spread, p.y + R() * spread, p.z + R() * spread], k * 3); o.c = [c.r, c.g, c.b]; } },
    update(dt, px) { m.uniforms.uH.value = px; for (let k = 0; k < N; k++) { const o = P[k]; if (o.t >= 1) { sz[k] = 0; continue; } o.t += dt / o.life; o.v.multiplyScalar(Math.exp(-dt * 2)); o.v.y += o.up * dt; pos[k * 3] += o.v.x * dt; pos[k * 3 + 1] += o.v.y * dt; pos[k * 3 + 2] += o.v.z * dt; const f = Math.max(0, 1 - o.t); sz[k] = o.t >= 1 ? 0 : o.s * (0.4 + 0.6 * f); for (let i = 0; i < 3; i++) col[k * 3 + i] = o.c[i] * f; } g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true; },
  };
}
