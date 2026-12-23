// Chess With Old Tock: the ginger cat asleep on the hearth rug. It breathes, and now and then an ear twitches. Its shape is
// carved (carve.js); the tabby stripes, white patches, toes and fur are painted in the shader, so they cost no triangles.
import * as THREE from 'three';
import { at } from './room.js';
import { carve, melt, egg, rod } from './carve.js';
import { merge } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FACE = V(-0.57, 0.02, 0.82).normalize(), SIDE = V(0.82, 0, 0.57).normalize(), HEAD = V(-0.15, 0.108, 0.115);
const TAIL = [[0.2, 0.05, -0.05], [0.235, 0.042, 0.06], [0.19, 0.038, 0.17], [0.08, 0.036, 0.232], [-0.03, 0.034, 0.238]];
const HAUNCH = [0.115, 0.075, 0.075], along = (u, h, f) => [HEAD.x + SIDE.x * u + FACE.x * f, HEAD.y + h, HEAD.z + SIDE.z * u + FACE.z * f]; // u to the side of its head, h up, f towards its nose
const MUZZLE = [-1, 1].map(s => along(s * 0.016, -0.026, 0.07)), CHEEK = [-1, 1].map(s => along(s * 0.046, -0.02, 0.028)), CHIN = along(0, -0.046, 0.05), PAWS = [[[-0.06, 0.036, 0.15], [-0.205, 0.028, 0.232]], [[-0.02, 0.034, 0.13], [-0.11, 0.028, 0.215]]];

function shape(x, y, z) { // below zero inside: a curled body with a round haunch, a head resting on its front paws, and the tail wrapped round
  const e = ([a, b, c], r, s = r, t = r) => egg(x - a, y - b, z - c, r, s, t);
  let d = egg(x - 0.01, y - 0.088, z + 0.012, 0.2, 0.108, 0.135); d = melt(d, egg(x + 0.12, y - 0.092, z - 0.02, 0.105, 0.1, 0.115), 0.05); d = melt(d, e(HAUNCH, 0.098, 0.082, 0.092), 0.014);
  let h = e([HEAD.x, HEAD.y, HEAD.z], 0.08, 0.068, 0.076); for (const c of CHEEK) h = melt(h, e(c, 0.04, 0.036), 0.03); for (const m of MUZZLE) h = melt(h, e(m, 0.025, 0.021), 0.012); h = melt(h, e(CHIN, 0.022, 0.016), 0.014); d = melt(d, h, 0.012);
  for (const [a, b] of PAWS) d = melt(d, rod(x, y, z, a, b, 0.034, 0.03), 0.01); d = melt(d, rod(x, y, z, [0.13, 0.03, 0.13], [0.04, 0.028, 0.18], 0.03, 0.03), 0.012); // front paws, and a back foot
  let t = 1; for (let i = 0; i < 4; i++) t = Math.min(t, rod(x, y, z, TAIL[i], TAIL[i + 1], 0.037 - i * 0.002, 0.035 - i * 0.002)); return melt(d, t, 0.008);
}

const FUR = `#include <color_fragment>
  if (vFur > .5) {
    vec3 p = vCat, h = p - vec3(${HEAD.toArray().map(n => n.toFixed(4)).join()}); float u = dot(h, vec3(${SIDE.toArray().map(n => n.toFixed(4)).join()})), f = dot(h, vec3(${FACE.toArray().map(n => n.toFixed(4)).join()})), up = h.y;
    float hair = furNoise(vec3(p.x * 70., p.y * 190., p.z * 70.)) * .6 + furNoise(vec3(p.x * 160., p.y * 330., p.z * 160.)) * .4, soft = furNoise(p * 24.) - .5;
    float head = smoothstep(.098, .086, length(h * vec3(1., 1.12, 1.))) * step(-.045, f), low = smoothstep(.075, .045, p.y);
    float tail = low * smoothstep(.0, .03, max(p.x - .165, p.z - .19)) * step(-.06, p.x);
    float body = smoothstep(.25, .7, sin(p.x * 82. + sin(p.z * 19.) * 1.5 + soft * 3.4)) * smoothstep(.05, .1, p.y);
    float brow = max(smoothstep(.0055, .003, abs(abs(u) - .013 - up * .1)), smoothstep(.005, .003, abs(abs(u) - .036))) * smoothstep(.022, .032, up), cheek = smoothstep(.2, .6, sin(up * 190. + abs(u) * 60.)) * smoothstep(.052, .062, abs(u)) * step(up, .012);
    float rings = smoothstep(.0, .5, sin(atan(p.z - .06, p.x - .06) * 17.));
    float dark = mix(mix(body, max(brow, cheek), head), rings, tail);
    vec3 c = mix(vec3(.62, .205, .035), vec3(.27, .07, .013), dark * .85); c = mix(c, vec3(.78, .36, .11), (1. - dark) * smoothstep(.13, .03, p.y) * .45);
    float white = max(smoothstep(.052, .044, length(vec3(u * .95, up + .036, (f - .066) * .9)) + soft * .006), smoothstep(-.115, -.135, p.x + soft * .02) * smoothstep(.17, .185, p.z) * low);
    white = max(white, smoothstep(.02, .0, p.x + soft * .03) * smoothstep(.19, .2, p.z) * low); white = max(white, smoothstep(.075, .06, p.x + soft * .02) * smoothstep(.165, .18, p.z) * smoothstep(.215, .2, p.z) * low);
    c = mix(c, vec3(.9, .78, .6), white);
    float toe = smoothstep(.0028, .0012, abs(abs(dot(p - vec3(-.215, 0., .238), vec3(.45, 0., .89))) - .0095)) * smoothstep(-.205, -.215, p.x) * step(p.y, .045); c *= 1. - .6 * toe;
    diffuseColor.rgb = c * vColor.r * (.74 + .5 * hair);
  }`;

export function createCat() {
  const body = carve(shape, [-0.32, -0.02, -0.2, 0.32, 0.26, 0.32], 0.025), n = body.attributes.position.count, ao = body.userData.ao;
  body.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => i % 2 ? 0 : 1), 2)); // uv.x = 1 marks fur
  const parts = [{ g: body }], M = new THREE.Matrix4(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), FACE);
  // where a line out of the head, u to the side and h up, leaves the fur
  const skin = (u, h, out = 0.002) => { const q = V(...along(u, h, 0.14)); for (let i = 0; i < 140 && shape(q.x, q.y, q.z) > 0; i++) q.addScaledVector(FACE, -0.001); return q.addScaledVector(FACE, out); };
  const put = (g, q, color, r = turn) => { g.deleteAttribute('uv'); parts.push({ g, color, matrix: M.compose(q, r, V(1, 1, 1)).clone() }); };
  const roll = (a) => new THREE.Quaternion().setFromAxisAngle(FACE, a).multiply(turn);
  for (const s of [-1, 1]) {
    const lid = Array.from({ length: 7 }, (_, i) => { const a = Math.PI * i / 6; return skin(s * 0.034 - Math.cos(a) * 0.017, 0.016 - Math.sin(a) * 0.0095, 0.001); }); // a closed eye: a line laid over the fur
    for (let i = 0; i < 6; i++) { const d = lid[i + 1].clone().sub(lid[i]), L = d.length(); put(new THREE.CylinderGeometry(0.0026, 0.0026, L * 1.25, 4, 1, true), lid[i].clone().addScaledVector(d, 0.5), 0x1e0f08, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); }
    put(new THREE.TorusGeometry(0.0085, 0.0017, 3, 5, Math.PI * 0.9).rotateZ(Math.PI * 1.05), skin(s * 0.0085, -0.026, 0.001), 0x5a2a1c); // half of its smile
    const ear = V(...along(s * 0.048, 0.07, -0.004)), tip = roll(-s * 0.3); put(new THREE.ConeGeometry(0.034, 0.072, 6).scale(1, 1, 0.5), ear, 0xa85a22, tip); put(new THREE.ConeGeometry(0.022, 0.05, 3).scale(1, 1, 0.35), ear.clone().addScaledVector(FACE, 0.013).add(V(0, -0.006, 0)), 0xe39a86, tip);
    for (let i = 0; i < 3; i++) { const a = skin(s * 0.024, -0.02 - i * 0.004), L = 0.062, w = new THREE.ConeGeometry(0.0011, L, 3, 1, true).translate(0, L / 2, 0); put(w, a, 0xf6ecd8, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), SIDE.clone().multiplyScalar(s).addScaledVector(FACE, 0.35).add(V(0, 0.12 - i * 0.16, 0)).normalize())); }
  }
  put(new THREE.ConeGeometry(0.0095, 0.012, 3).rotateX(Math.PI).scale(1, 1, 0.7), skin(0, -0.0145, 0.001), 0xd9777a);
  const g = merge(parts); for (let i = 0; i < n; i++) g.attributes.color.setXYZ(i, ao[i], ao[i], ao[i]); // the fur comes first: its colour here is only how deep in a fold it is
  const u = { uBreath: { value: 0 }, uEar: { value: 0 } }, m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBreath, uEar; varying vec3 vCat; varying float vFur;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vCat = position; vFur = uv.x; float rib = smoothstep(.26, .05, distance(position.xz, vec2(.06, 0.))) * smoothstep(.02, .14, position.y); transformed.y += rib * uBreath * .011; transformed.xz += (position.xz - vec2(.06, 0.)) * rib * uBreath * .035;
      transformed.x += (1. - uv.x) * smoothstep(.165, .22, position.y) * smoothstep(-.1, -.13, position.x) * uEar * .014;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCat; varying float vFur; float furHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float furNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.); return mix(mix(mix(furHash(i), furHash(i + o.yxx), f.x), mix(furHash(i + o.xyx), furHash(i + o.yyx), f.x), f.y), mix(mix(furHash(i + o.xxy), furHash(i + o.yxy), f.x), mix(furHash(i + o.xyy), furHash(i + 1.), f.x), f.y), f.z); }`).replace('#include <color_fragment>', FUR);
  };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'cat'; mesh.position.copy(at(-72, 4.75, 0.012)); mesh.rotation.y = 1.5; mesh.scale.setScalar(1.12);
  return { mesh, update(t) { u.uBreath.value = 0.5 + 0.5 * Math.sin(t * 1.5); const e = t % 13; u.uEar.value = e < 0.5 ? Math.sin(e * 38) * (1 - e * 2) : 0; } };
}
