// Blossom Pond: little lives in the garden, by the time of day (Matthew, 2026-12-19).
//   Night: a soft full moon in the sky over the temple (where the sky shader already puts its pale
//          night glow, so the glow becomes the moon's halo) and fireflies drifting low over the pond
//          and the bushes, each blinking on its own slow rhythm.
//   Day:   a few butterflies of Japanese gardens in spring (cabbage white, yellow swallowtail,
//          small blue, small copper) fluttering lazily over the path and the pond.
// Rain sends them all away (and hides the moon behind the grey). One draw each: the moon and the
// fireflies only at night, the butterflies only by day. Nothing comes close to your face.
//
//   const c = createCritters({ scene, pond, camera });
//   c.setNight(bool)   c.setRain(0..1)   c.update(dt)
import * as THREE from 'three';

let seed = 41;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);

// the sky shader's light direction (scene.js skyU.sunDir): at night it is the moon's glow
const MOON_DIR = new THREE.Vector3(-0.45, 0.55, -0.7).normalize();
// where you sit (Garden Path deck, Pond Edge): keep the critters out of your face
const SEATS = [new THREE.Vector3(0, 1.1, 0), new THREE.Vector3(4.75, 1.2, -2.4)];

function moonTex() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const cx = N / 2, r = N / 2 / 2.4;
  // a soft halo, then the disc with a little limb darkening, grey-blue seas and a few craters
  let g = x.createRadialGradient(cx, cx, r * 0.9, cx, cx, N / 2);
  g.addColorStop(0, 'rgba(220,228,255,0.35)'); g.addColorStop(0.35, 'rgba(200,210,255,0.1)'); g.addColorStop(1, 'rgba(200,210,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N);
  g = x.createRadialGradient(cx - r * 0.2, cx - r * 0.2, r * 0.2, cx, cx, r);
  g.addColorStop(0, '#fbf8ee'); g.addColorStop(0.8, '#ece8da'); g.addColorStop(1, '#d4d2c8');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cx, r, 0, Math.PI * 2); x.fill();
  x.save(); x.beginPath(); x.arc(cx, cx, r, 0, Math.PI * 2); x.clip();
  for (const [u, v, s] of [[-0.3, -0.25, 0.32], [0.1, -0.35, 0.22], [0.25, 0.05, 0.28], [-0.15, 0.15, 0.2], [0.35, -0.15, 0.16], [-0.05, 0.42, 0.14]]) {
    const gg = x.createRadialGradient(cx + u * r, cx + v * r, 0, cx + u * r, cx + v * r, s * r);
    gg.addColorStop(0, 'rgba(150,158,175,0.45)'); gg.addColorStop(1, 'rgba(150,158,175,0)');
    x.fillStyle = gg; x.fillRect(0, 0, N, N);
  }
  for (let i = 0; i < 14; i++) {
    const a = R(0, 6.28), d = Math.sqrt(R(0, 0.8)) * r, cr = R(1.2, 3.2);
    x.strokeStyle = 'rgba(140,140,150,0.35)'; x.lineWidth = 1; x.beginPath(); x.arc(cx + Math.cos(a) * d, cx + Math.sin(a) * d, cr, 0, Math.PI * 2); x.stroke();
  }
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// four butterflies, top view, in a 2 x 2 atlas (head at the top of each cell)
function wingTex() {
  const N = 256, C = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const wings = (ox, oy, fore, hind, draw) => {
    for (const s of [-1, 1]) {
      x.save(); x.translate(ox + C / 2, oy + C / 2); x.scale(s, 1);
      x.fillStyle = fore; x.beginPath(); x.moveTo(2, -4); x.bezierCurveTo(20, -40, 52, -44, 58, -30); x.bezierCurveTo(60, -16, 40, -2, 2, 2); x.fill();
      x.fillStyle = hind; x.beginPath(); x.moveTo(2, 0); x.bezierCurveTo(30, 0, 50, 10, 44, 30); x.bezierCurveTo(36, 44, 14, 40, 2, 14); x.fill();
      draw && draw(x); x.restore();
    }
    x.fillStyle = '#2a2420'; x.beginPath(); x.ellipse(ox + C / 2, oy + C / 2 + 2, 3, 20, 0, 0, Math.PI * 2); x.fill();
  };
  // cabbage white: cream wings, grey tips and spots
  wings(0, 0, '#f6f2e2', '#f2eedc', (x) => { x.fillStyle = '#4a4a50'; x.beginPath(); x.ellipse(50, -32, 9, 7, 0.5, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(34, -18, 4, 0, Math.PI * 2); x.fill(); });
  // swallowtail: pale yellow with black bands and veins, a tail, blue and red near the tail
  wings(C, 0, '#f4dc6a', '#f2d860', (x) => {
    x.strokeStyle = '#1e1a18'; x.lineWidth = 5; x.beginPath(); x.moveTo(58, -30); x.bezierCurveTo(60, -16, 40, -2, 4, 2); x.stroke();
    x.lineWidth = 2.5; for (const a of [-0.9, -0.6, -0.3]) { x.beginPath(); x.moveTo(4, -2); x.lineTo(4 + Math.cos(a) * 54, -2 + Math.sin(a) * 54); x.stroke(); }
    x.lineWidth = 5; x.beginPath(); x.moveTo(44, 30); x.bezierCurveTo(36, 44, 14, 40, 4, 14); x.stroke();
    x.fillStyle = '#1e1a18'; x.beginPath(); x.moveTo(30, 38); x.lineTo(34, 56); x.lineTo(38, 38); x.fill();
    x.fillStyle = '#5a7cd8'; x.beginPath(); x.arc(30, 32, 3, 0, Math.PI * 2); x.fill(); x.fillStyle = '#e0502a'; x.beginPath(); x.arc(12, 34, 3, 0, Math.PI * 2); x.fill();
  });
  // small blue: lilac blue, dark edge
  wings(0, C, '#9cb4ec', '#a8bcf0', (x) => { x.strokeStyle = '#3a3c58'; x.lineWidth = 3; x.beginPath(); x.moveTo(20, -36); x.bezierCurveTo(40, -46, 56, -40, 58, -30); x.bezierCurveTo(60, -16, 40, -2, 8, 2); x.stroke(); x.beginPath(); x.moveTo(44, 30); x.bezierCurveTo(36, 44, 14, 40, 4, 14); x.stroke(); });
  // small copper: orange forewing with black dots, dark hindwing with an orange band
  wings(C, C, '#f08a2a', '#4a3a34', (x) => {
    x.fillStyle = '#2a201c'; for (const [a, b] of [[22, -18], [34, -26], [40, -12], [28, -8]]) { x.beginPath(); x.arc(a, b, 3, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = '#3a2c26'; x.lineWidth = 4; x.beginPath(); x.moveTo(20, -36); x.bezierCurveTo(40, -46, 56, -40, 58, -30); x.bezierCurveTo(60, -16, 40, -2, 8, 2); x.stroke();
    x.strokeStyle = '#f08a2a'; x.lineWidth = 5; x.beginPath(); x.moveTo(42, 28); x.bezierCurveTo(34, 38, 18, 36, 8, 20); x.stroke();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createCritters({ scene, pond, camera }) {
  const root = new THREE.Group(); scene.add(root);
  let night = false, rain = 0, t = 0;

  // ---------------- the moon
  const MOON_D = 14 * 2.4; // a stylized moon about 4 degrees across (the real one is half a degree), with its halo
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(MOON_D, MOON_D), new THREE.MeshBasicMaterial({ map: moonTex(), transparent: true, depthWrite: false, fog: false }));
  moon.position.copy(MOON_DIR).multiplyScalar(200); moon.lookAt(0, 0, 0); root.add(moon);

  // ---------------- fireflies: points that drift and blink, all in the shader (no work per frame)
  const FF = 90, fpos = [], fseed = [];
  for (let i = 0; i < FF; i++) {
    let p;
    if (i < 32) { // over the pond and its shore, low
      const a = R(0, 6.28), r = R(0.5, 1.2); p = [pond.x + Math.cos(a) * pond.rx * r, R(0.15, 1.0), pond.z + Math.sin(a) * pond.rz * r];
    } else { // among the bushes and trees around the path
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05), r = R(2.5, 13); p = [Math.cos(a) * r, R(0.25, 2.2), Math.sin(a) * r];
    }
    if (SEATS.some(s => Math.hypot(p[0] - s.x, p[2] - s.z) < 1.4)) p[0] += 2;
    fpos.push(...p); fseed.push(R(0, 6.28), R(0.15, 0.4), R(2.5, 6), R(0.25, 0.6));
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fgeo.setAttribute('seed', new THREE.Float32BufferAttribute(fseed, 4));
  const fU = { time: { value: 0 }, vh: { value: 800 }, fade: { value: 1 } };
  const fireflies = new THREE.Points(fgeo, new THREE.ShaderMaterial({
    uniforms: fU, transparent: true, depthWrite: false,
    // add light to the colour but leave the picture's alpha alone: plain additive also adds alpha over the whole
    // point square, and the headset shows that as a pale square round each firefly
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `uniform float time, vh; attribute vec4 seed; varying float glow;
      void main(){
        float ph = seed.x, sp = seed.y, amp = seed.w;
        vec3 p = position + vec3(sin(time * sp + ph) * amp, sin(time * sp * 1.7 + ph * 2.0) * amp * 0.35, cos(time * sp * 0.8 + ph * 1.3) * amp);
        float cyc = fract(time / seed.z + ph);
        glow = 0.12 + smoothstep(0.0, 0.06, cyc) * (1.0 - smoothstep(0.12, 0.4, cyc)); // a slow flash, then a faint ember
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(2.0, 0.34 * projectionMatrix[1][1] * vh * 0.5 / -mv.z * (0.55 + glow * 0.45));
      }`,
    fragmentShader: `uniform float fade; varying float glow;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d >= 1.0) discard; // the sprite's corners: (1 - d) goes negative there and darkens what's behind into a square
        float a = (exp(-d * d * 9.0) * 0.7 + smoothstep(0.16, 0.0, d) * 1.2) * (1.0 - d) * glow * fade;
        gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * a, 0.0);
      }`,
  }));
  fireflies.frustumCulled = false; root.add(fireflies);
  const VP = new THREE.Vector4();
  fireflies.onBeforeRender = (renderer) => { renderer.getCurrentViewport(VP); fU.vh.value = VP.w || 800; };

  // ---------------- butterflies: two hinged wings each, flapping by an angle set per frame
  const BF = 10, SPEC = [[0.12, 0], [0.17, 1], [0.09, 2], [0.1, 3]]; // wingspan (m, larger than life so you can see them), atlas cell
  const wing = new THREE.PlaneGeometry(1, 1, 2, 1).rotateX(-Math.PI / 2); // x -0.5..0.5 (left, right), z -0.5..0.5 (head..tail)
  const angle = new Float32Array(BF), cell = new Float32Array(BF);
  wing.setAttribute('ang', new THREE.InstancedBufferAttribute(angle, 1)); wing.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 1));
  const bmat = new THREE.MeshBasicMaterial({ map: wingTex(), alphaTest: 0.5, side: THREE.DoubleSide });
  bmat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float ang, cell;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ax = abs(transformed.x); transformed.y = ax * sin(ang); transformed.x = sign(transformed.x) * ax * cos(ang);`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv = (vMapUv + vec2(mod(cell, 2.0), 1.0 - floor(cell / 2.0))) * 0.5;`);
  };
  const butterflies = new THREE.InstancedMesh(wing, bmat, BF); butterflies.frustumCulled = false; root.add(butterflies);
  // flowers to visit: in front of the deck (Garden Path) and out past the dock (Pond Edge)
  const anchor = (i = Math.floor(rnd() * 2)) => i % 2 ? new THREE.Vector3(R(3, 8.5), R(0.4, 1.8), R(-7.5, -3)) : new THREE.Vector3(R(-3.2, 3.2), R(0.35, 2.0), R(-7, -1.6));
  const bs = [];
  for (let i = 0; i < BF; i++) {
    const [span, c] = SPEC[i % 4]; cell[i] = c;
    const p = anchor(i);
    bs.push({ p, v: new THREE.Vector3(R(-1, 1), 0, R(-1, 1)).multiplyScalar(0.3), to: anchor(i), home: i % 2, span, ph: R(0, 6), rate: R(9, 13) * (span > 0.1 ? 0.7 : 1), glide: 0, w: R(0, 6) });
  }
  const BM = new THREE.Matrix4(), BQ = new THREE.Quaternion(), BE = new THREE.Euler(), BS = new THREE.Vector3(), D = new THREE.Vector3(), head = new THREE.Vector3();
  function flutter(dt) {
    camera.getWorldPosition(head);
    bs.forEach((b, i) => {
      if (b.p.distanceTo(b.to) < 0.3) b.to = anchor(rnd() < 0.8 ? b.home : 1 - b.home); // mostly near home, now and then across
      // steer gently toward the next flower, with a wandering wobble
      D.subVectors(b.to, b.p).normalize().multiplyScalar(0.9);
      D.x += Math.sin(t * 1.3 + b.w) * 0.6; D.z += Math.cos(t * 1.1 + b.w * 1.7) * 0.6; D.y += Math.sin(t * 2.1 + b.w) * 0.4;
      for (const s of [head, ...SEATS]) { const dx = b.p.x - s.x, dy = b.p.y - s.y, dz = b.p.z - s.z, d = Math.hypot(dx, dy, dz); if (d < 1.2) D.add(BS.set(dx, dy * 0.5, dz).multiplyScalar(2.5 / Math.max(0.2, d))); }
      b.v.lerp(D.multiplyScalar(0.45), Math.min(1, dt * 1.5));
      b.p.addScaledVector(b.v, dt); b.p.y = Math.max(0.3, Math.min(2.4, b.p.y));
      // a flap, now and then a short glide with the wings held up
      if (b.glide > 0) b.glide -= dt; else if (rnd() < dt * 0.25) b.glide = R(0.3, 0.8);
      b.ph += dt * (b.glide > 0 ? 0 : b.rate);
      angle[i] = b.glide > 0 ? 0.5 : 0.35 + Math.sin(b.ph) * 0.95;
      const bob = Math.sin(b.ph) * 0.012 * (b.glide > 0 ? 0 : 1);
      BQ.setFromEuler(BE.set(-b.v.y * 0.3, Math.atan2(-b.v.x, -b.v.z), 0, 'YXZ'));
      BM.compose(BS.set(b.p.x, b.p.y + bob, b.p.z), BQ, D.setScalar(b.span)); butterflies.setMatrixAt(i, BM);
    });
    butterflies.instanceMatrix.needsUpdate = true; wing.attributes.ang.needsUpdate = true;
  }

  function show() {
    moon.visible = night && rain < 0.5; moon.material.opacity = 1 - rain;
    fireflies.visible = night && rain < 0.6; fU.fade.value = 1 - rain;
    butterflies.visible = !night && rain < 0.3;
  }
  function setNight(v) { night = !!v; show(); }
  function setRain(v) { rain = v; show(); }
  function update(dt) {
    t += dt; fU.time.value = t;
    if (butterflies.visible) flutter(dt);
  }
  show(); flutter(0);
  return { root, moon, fireflies, butterflies, bs, setNight, setRain, update };
}
