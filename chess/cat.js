// Chess With Old Tock: the ginger cat asleep on the hearth rug. It breathes, and now and then an ear twitches.
import * as THREE from 'three';
import { at } from './room.js';
import { carve, melt, egg, rod } from './carve.js';
import { merge } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FACE = V(-0.57, 0.1, 0.82).normalize(), SIDE = V(0.82, 0, 0.57), HEAD = V(-0.15, 0.105, 0.115);
const GINGER = new THREE.Color(0xc9752e), STRIPE = new THREE.Color(0x8a4316), CREAM = new THREE.Color(0xf4e3c8);
const TAIL = [[0.21, 0.045, 0], [0.21, 0.04, 0.13], [0.11, 0.035, 0.215], [-0.02, 0.035, 0.225]];

function shape(x, y, z) { // below zero inside: a curled body, a head resting on one paw, and the tail wrapped round
  let d = egg(x - 0.01, y - 0.09, z, 0.2, 0.112, 0.145); d = melt(d, egg(x - 0.12, y - 0.095, z - 0.03, 0.115, 0.108, 0.12), 0.05);
  d = melt(d, egg(x - HEAD.x, y - HEAD.y, z - HEAD.z, 0.083, 0.07, 0.078), 0.02); d = melt(d, egg(x + 0.185, y - 0.085, z - 0.168, 0.036, 0.028, 0.034), 0.02);
  for (let i = 0; i < 3; i++) d = melt(d, rod(x, y, z, TAIL[i], TAIL[i + 1], 0.036, 0.034), 0.02);
  return melt(d, rod(x, y, z, [-0.08, 0.035, 0.13], [-0.19, 0.03, 0.2], 0.036, 0.032), 0.02);
}

export function createCat() {
  const body = carve(shape, [-0.32, -0.02, -0.2, 0.32, 0.26, 0.32], 0.032), p = body.attributes.position, ao = body.userData.ao, col = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), band = Math.sin(x * 58 + Math.sin(z * 20) * 1.2), cream = Math.hypot(x + 0.19, y - 0.075, z - 0.175) < 0.046 || (x < -0.12 && z > 0.18 && y < 0.07) || (x < 0.03 && z > 0.19 && y < 0.075);
    k.copy(GINGER).lerp(STRIPE, y > 0.06 ? Math.max(0, band) ** 2 * 0.8 : 0.1); if (cream) k.copy(CREAM); k.multiplyScalar(ao ? ao[i] : 1).toArray(col, i * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const parts = [{ g: body }], M = new THREE.Matrix4(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), FACE);
  // where a line out of the head, u to the side and h up, leaves the fur
  const skin = (u, h, out = 0.003) => { const q = HEAD.clone().addScaledVector(SIDE, u).add(V(0, h, 0)).addScaledVector(FACE, 0.14); for (let i = 0; i < 90 && shape(q.x, q.y, q.z) > 0; i++) q.addScaledVector(FACE, -0.0015); return q.addScaledVector(FACE, out); };
  const put = (g, q, color, r = turn) => parts.push({ g, color, matrix: M.compose(q, r, V(1, 1, 1)).clone() });
  for (const s of [-1, 1]) {
    put(new THREE.TorusGeometry(0.015, 0.0034, 4, 6, Math.PI).rotateZ(Math.PI), skin(s * 0.036, 0.012), 0x2a140a); // a closed eye
    const ear = HEAD.clone().addScaledVector(SIDE, s * 0.047).add(V(0, 0.075, 0)), tip = new THREE.Quaternion().setFromAxisAngle(FACE, -s * 0.28).multiply(turn);
    put(new THREE.ConeGeometry(0.034, 0.075, 5).scale(1, 1, 0.55), ear, 0xb9662a, tip); put(new THREE.ConeGeometry(0.021, 0.05, 3).scale(1, 1, 0.4), ear.clone().addScaledVector(FACE, 0.013).add(V(0, -0.006, 0)), 0xe39a86, tip);
  }
  put(new THREE.SphereGeometry(0.009, 6, 4), skin(-0.002, -0.012), 0xd9777a);
  const u = { uBreath: { value: 0 }, uEar: { value: 0 } }, m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBreath, uEar;').replace('#include <begin_vertex>', `#include <begin_vertex>
    float rib = smoothstep(.26, .05, distance(position.xz, vec2(.06, 0.))) * smoothstep(.02, .14, position.y); transformed.y += rib * uBreath * .011; transformed.xz += (position.xz - vec2(.06, 0.)) * rib * uBreath * .035;
    transformed.x += smoothstep(.165, .22, position.y) * smoothstep(-.1, -.13, position.x) * uEar * .014;`); };
  const g = merge(parts); g.attributes.color.array.set(col); // the fur comes first
  const mesh = new THREE.Mesh(g, m); mesh.name = 'cat'; mesh.position.copy(at(-72, 4.75, 0.012)); mesh.rotation.y = 1.5; mesh.scale.setScalar(1.12);
  return { mesh, update(t) { u.uBreath.value = 0.5 + 0.5 * Math.sin(t * 1.5); const e = t % 13; u.uEar.value = e < 0.5 ? Math.sin(e * 38) * (1 - e * 2) : 0; } };
}
