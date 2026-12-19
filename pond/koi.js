// Blossom Pond: the koi. They are progress (one per finished session, scene.js setKoi), so they
// should be lovely to look at up close from the Pond Edge: a real koi body (round head, deep
// shoulders, a slim tail stem), painted varieties with scales, eyes and a pale belly, soft
// see-through fins with rays, and a swimming wiggle that runs from the head down to the tail.
// Still two draws for every koi together (body and fins are instanced meshes).
//
//   const k = buildKoi(root, { center, pond, rand, R, newGlow });
//   k.setKoi(n, golden, celebrate, sizes, glowAt)   k.update(t, dt)
// Varieties (rows of the painted texture): 0 kohaku, 1 sanke, 2 showa, 3 orange (the Golden Koi
// tints this one), 4 asagi, 5 tancho, 6 yamabuki, 7 kumonryu.
import * as THREE from 'three';

const ROWS = 8;
const LEN = 0.44, HW = 0.075, HH = 0.047; // about 45 cm long

// the body: a tube along z (nose at -z, tail stem at +z). u runs nose to tail, v runs round the
// body from the belly (0) over the back (0.5) and down to the belly again (1).
function bodyGeo() {
  const L = 22, M = 16, pos = [], uv = [], idx = [];
  const z0 = -0.22, z1 = 0.2;
  for (let i = 0; i <= L + 1; i++) {
    const s = Math.min(1, i / L), z = z0 + (z1 - z0) * s;
    // round head, deepest at the shoulders, then a long taper to a slim tail stem (closed at the end)
    let w = s < 0.3 ? Math.sqrt(1 - ((0.3 - s) / 0.3) ** 2) : 1 - 0.86 * ((s - 0.3) / 0.7) ** 1.5;
    let h = s < 0.3 ? Math.sqrt(1 - ((0.3 - s) / 0.3) ** 2) : 1 - 0.8 * ((s - 0.3) / 0.7) ** 1.3;
    if (i > L) w = h = 0;
    w = Math.max(0, w) * (s < 0.1 ? 0.92 : 1);
    for (let j = 0; j <= M; j++) {
      const v = j / M, a = -Math.PI / 2 + v * Math.PI * 2, cy = Math.sin(a);
      pos.push(Math.cos(a) * HW * w, cy * HH * h * (cy < 0 ? 0.72 : 1), z);
      uv.push(s, v);
      if (i <= L && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// the fins: each shape grows from its root at (0, 0) toward +y, with the fin texture's rays
// fanning out from the root
function finsGeo() {
  const parts = [];
  const shape = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) s.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); return s; };
  const fin = (sh, size, m) => {
    const g = new THREE.ShapeGeometry(sh, 8), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) / (2 * size), p.getY(i) / size);
    g.applyMatrix4(m); parts.push(g);
  };
  const M = (x, y, z, rx, ry, rz, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
  // a flowing tail with two soft lobes
  const tail = shape([-0.022, 0, -0.05, 0.08, -0.105, 0.2, -0.05, 0.16, 0, 0.148, 0.05, 0.16, 0.105, 0.2, 0.05, 0.08, 0.022, 0, 0, 0, -0.022, 0]);
  fin(tail, 0.2, M(0, 0.02, 0.17, Math.PI / 2, 0, 0, 0.8));
  // big rounded chest fins, and small belly fins further back
  const pect = shape([-0.012, 0, -0.055, 0.045, -0.025, 0.09, 0.02, 0.1, 0.04, 0.05, 0.03, 0.02, 0.012, 0]);
  fin(pect, 0.1, M(0.04, 0.016, -0.1, Math.PI / 2, 1.05, 0));
  fin(pect, 0.1, M(-0.04, 0.016, -0.1, Math.PI / 2, -1.05, 0));
  fin(pect, 0.1, M(0.028, 0.012, 0.04, Math.PI / 2, 0.8, 0, 0.55));
  fin(pect, 0.1, M(-0.028, 0.012, 0.04, Math.PI / 2, -0.8, 0, 0.55));
  // the dorsal fin standing up along the back
  const dorsal = shape([-0.075, 0, -0.06, 0.03, -0.03, 0.038, 0.04, 0.03, 0.085, 0.012, 0.09, 0.002, 0.085, 0, 0, 0, -0.075, 0]);
  { const g = new THREE.ShapeGeometry(dorsal, 6), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) / 0.36, 0.08 + p.getY(i) / 0.05);
    g.applyMatrix4(M(0, HH * 0.86, 0.0, 0, Math.PI / 2, 0)); parts.push(g); }
  // merge (positions, normals pointing up, uvs)
  let n = 0, ni = 0; for (const g of parts) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ind = new Uint16Array(ni);
  let o = 0, io = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < g.attributes.position.count; i++) nor[(o + i) * 3 + 1] = 1;
    for (let i = 0; i < g.index.count; i++) ind[io++] = g.index.getX(i) + o;
    o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ind, 1));
  return g;
}

// the painted varieties: one row each, u = nose to tail, v = belly, side, back, side, belly
function koiTex() {
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, R = (a, b) => a + rnd() * (b - a);
  const W = 512, RH = 64, c = document.createElement('canvas'); c.width = W; c.height = RH * ROWS; const x = c.getContext('2d');
  // patches across the back (they wrap over it, not under the belly); u, v in texture units
  const blob = (y0, col, u, v, ru, rv, n = 3) => {
    x.fillStyle = col;
    for (let i = 0; i < n; i++) { x.beginPath(); x.ellipse((u + R(-ru, ru) * 0.4) * W, y0 + (1 - (v + R(-rv, rv) * 0.4)) * RH, ru * W * R(0.6, 1), rv * RH * R(0.6, 1), R(-0.3, 0.3), 0, Math.PI * 2); x.fill(); }
  };
  const back = (y0, col, from, to, count, rv = 0.2) => { for (let k = 0; k < count; k++) blob(y0, col, from + (to - from) * (k + R(0.1, 0.9)) / count, 0.5 + R(-0.06, 0.06), (to - from) / count * 0.5, rv); };
  const VAR = [
    ['#f7f3ec', (y) => back(y, '#e0401c', 0.12, 0.8, 3, 0.15)], // kohaku: red on white
    ['#f7f3ec', (y) => { back(y, '#de421e', 0.12, 0.78, 3, 0.15); for (let i = 0; i < 6; i++) blob(y, '#1a1a1e', R(0.3, 0.85), R(0.38, 0.62), 0.025, 0.035, 1); }], // sanke: red, a little black
    ['#1c1c20', (y) => { back(y, '#e04c1e', 0.1, 0.8, 3, 0.22); for (let i = 0; i < 4; i++) blob(y, '#f2eee6', R(0.15, 0.8), R(0.3, 0.7), 0.05, 0.12, 2); }], // showa: black, red and white
    ['#f08a28', (y) => back(y, '#f6a040', 0.1, 0.9, 4, 0.18)], // orange, shining (the Golden Koi tints this one)
    ['#5f7f98', (y) => {}], // asagi: blue-grey net on the back, orange belly (below)
    ['#f7f3ec', (y) => blob(y, '#e02a1a', 0.1, 0.5, 0.055, 0.11, 2)], // tancho: one red spot on the head
    ['#f2cc48', (y) => back(y, '#f8dc70', 0.1, 0.9, 4, 0.16)], // yamabuki: yellow gold
    ['#18181c', (y) => { for (let i = 0; i < 7; i++) blob(y, '#eeeae2', R(0.15, 0.9), R(0.25, 0.75), R(0.03, 0.07), R(0.06, 0.14), 2); }], // kumonryu: black, white swirls
  ];
  VAR.forEach(([base, paint], r) => {
    const y = r * RH;
    x.fillStyle = base; x.fillRect(0, y, W, RH);
    if (r === 4) { // asagi: orange low on the sides and the cheeks
      for (const v0 of [0, 1]) { const gr = x.createLinearGradient(0, y + (v0 ? 0 : RH), 0, y + RH / 2); gr.addColorStop(0, '#e86a30'); gr.addColorStop(0.45, 'rgba(232,106,48,0)'); x.fillStyle = gr; x.fillRect(0, y, W, RH); }
      blob(y, '#e8a080', 0.06, 0.3, 0.04, 0.08, 2); blob(y, '#e8a080', 0.06, 0.7, 0.04, 0.08, 2);
    }
    paint(y);
    // scales: soft rows of little arcs over the body (not the head), darker edges, a light cap
    x.save(); x.beginPath(); x.rect(0.17 * W, y, W, RH); x.clip();
    const su = 9, sv = 6;
    for (let j = 0; j < RH / sv + 1; j++) for (let i = 0; i < W / su + 1; i++) {
      const cx = i * su + (j % 2) * su / 2, cy = y + j * sv;
      x.strokeStyle = r === 4 ? 'rgba(20,30,50,0.45)' : 'rgba(40,20,10,0.13)'; x.lineWidth = r === 4 ? 1.4 : 1;
      x.beginPath(); x.arc(cx, cy, su * 0.62, -Math.PI / 2 - 1.1, -Math.PI / 2 + 1.1); x.stroke();
      if (r === 3 || r === 6) { x.strokeStyle = 'rgba(255,250,220,0.35)'; x.beginPath(); x.arc(cx, cy + 1.5, su * 0.4, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9); x.stroke(); }
    }
    x.restore();
    // a pale belly, a slightly darker line down the back, shading round the head
    for (const v0 of [0, 1]) { const gr = x.createLinearGradient(0, y + (v0 ? 0 : RH), 0, y + RH / 2); gr.addColorStop(0, 'rgba(255,250,240,0.55)'); gr.addColorStop(0.35, 'rgba(255,250,240,0)'); x.fillStyle = gr; x.fillRect(0, y, W, RH); }
    { const gr = x.createLinearGradient(0, y + RH * 0.4, 0, y + RH * 0.6); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(30,20,20,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, y + RH * 0.4, W, RH * 0.2); }
    { const gr = x.createLinearGradient(0, 0, 0.05 * W, 0); gr.addColorStop(0, 'rgba(60,30,30,0.25)'); gr.addColorStop(1, 'rgba(60,30,30,0)'); x.fillStyle = gr; x.fillRect(0, y, 0.05 * W, RH); }
    // a gill line and the eyes, a little above each side
    x.strokeStyle = 'rgba(60,30,20,0.25)'; x.lineWidth = 1.5;
    for (const v of [0.25, 0.75]) { x.beginPath(); x.ellipse(0.17 * W, y + (1 - v) * RH, 3, RH * 0.13, 0, -1.4, 1.4); x.stroke(); }
    for (const v of [0.31, 0.69]) {
      const ex = 0.075 * W, ey = y + (1 - v) * RH;
      x.fillStyle = '#d8c8a0'; x.beginPath(); x.ellipse(ex, ey, 4.2, 3.2, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#101014'; x.beginPath(); x.ellipse(ex, ey, 3, 2.4, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.arc(ex - 1, ey - 0.8, 0.9, 0, Math.PI * 2); x.fill();
    }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// soft fin rays: white, see-through toward the edge, fanning from the root at the bottom middle
function finTex() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const img = x.createImageData(N, N), d = img.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N - 0.5, v = 1 - (j + 0.5) / N, r = Math.hypot(u, v), a = Math.atan2(u, v);
    const ray = Math.pow(Math.abs(Math.cos(a * 22)), 6) * Math.min(1, r * 6);
    const k = (j * N + i) * 4, l = 255 - ray * 40;
    d[k] = l; d[k + 1] = l; d[k + 2] = l;
    d[k + 3] = Math.round(255 * Math.max(0.42, 0.95 - r * 0.6) * (0.85 + ray * 0.15));
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// the swim: a wave that runs down the body, small at the head and wide at the tail
const KT = { value: 0 };
function swim(mat, rows) {
  mat.onBeforeCompile = (sh) => {
    // fins are thin and see-through: light them the same from above and below (no dark back faces)
    if (!rows) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    sh.uniforms.kt = KT;
    sh.vertexShader = 'uniform float kt;\nattribute float ph;\n' + (rows ? 'attribute float pat;\n' : '') + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float bz = transformed.z;
        transformed.x += (0.006 + smoothstep(-0.12, 0.42, bz) * 0.04) * sin(kt * 6.5 + ph - bz * 13.0);`)
      .replace('#include <uv_vertex>', rows ? `#include <uv_vertex>\n  vMapUv.y = (vMapUv.y + ${ROWS - 1}.0 - pat) / ${ROWS}.0;` : '#include <uv_vertex>');
  };
  return mat;
}

export function buildKoi(root, { center, pond, rand, R, newGlow }) {
  const MAXKOI = 26;
  const body = bodyGeo(), fins = finsGeo();
  const pats = new Float32Array(MAXKOI), phs = new Float32Array(MAXKOI);
  body.setAttribute('pat', new THREE.InstancedBufferAttribute(pats, 1));
  body.setAttribute('ph', new THREE.InstancedBufferAttribute(phs, 1)); fins.setAttribute('ph', new THREE.InstancedBufferAttribute(phs, 1));
  const koiMat = swim(new THREE.MeshLambertMaterial({ color: 0xffffff, map: koiTex(), emissive: 0x281810 }), true);
  const finMat = swim(new THREE.MeshLambertMaterial({ color: 0xffffff, map: finTex(), side: THREE.DoubleSide, forceSinglePass: true, emissive: 0x201410, transparent: true, depthWrite: false }), false);
  const koiBody = new THREE.InstancedMesh(body, koiMat, MAXKOI), koiFins = new THREE.InstancedMesh(fins, finMat, MAXKOI);
  koiBody.frustumCulled = koiFins.frustumCulled = false; root.add(koiBody, koiFins);
  const FIN_COLS = [0xfff6ee, 0xfff6ee, 0x55555c, 0xffb860, 0xf0b890, 0xfff6ee, 0xfff0b0, 0x606068];
  const ORDER = [0, 1, 5, 2, 3, 4, 6, 0, 7, 1, 3, 2, 5, 0, 4, 6, 1, 7, 3, 0, 2, 5, 4, 1, 6];
  const koi = [];
  for (let i = 0; i < MAXKOI; i++) {
    const gold = i === MAXKOI - 1, pat = gold ? 3 : ORDER[i % ORDER.length];
    // the same five draws from the garden's random numbers as before, so nothing else in the garden moves
    const k = { gold, pat, on: false, a: R(0, 6.28), r: R(0.2, 0.45), sp: R(0.08, 0.15) * (rand() < 0.5 ? -1 : 1), wob: R(0, 6) };
    koi.push(k);
  }
  // only the koi in the pond are drawn: they fill the first instance slots (hidden koi cost nothing)
  let swimming = [];
  let newKoi = null, newT = 0;
  const KC = new THREE.Color();
  function setKoi(n, golden = false, celebrate = false, sizes = null, glowAt = -1) {
    n = Math.max(2, Math.min(MAXKOI - 1, n));
    koi.forEach((k, i) => { k.on = k.gold ? golden : i < n; k.s = k.gold ? 1.25 : (sizes && sizes[i]) || 1; });
    swimming = koi.filter(k => k.on);
    swimming.forEach((k, j) => {
      pats[j] = k.pat; phs[j] = k.wob * 3;
      koiBody.setColorAt(j, k.gold ? KC.setHex(0xffe070) : KC.setScalar(1 + (k.s - 1) * 0.5)); koiFins.setColorAt(j, KC.setHex(k.gold ? 0xffd040 : FIN_COLS[k.pat]));
    });
    koiBody.count = koiFins.count = swimming.length;
    body.attributes.pat.needsUpdate = body.attributes.ph.needsUpdate = true;
    koiBody.instanceColor.needsUpdate = koiFins.instanceColor.needsUpdate = true;
    if (celebrate) { newKoi = koi[glowAt >= 0 && glowAt < n ? glowAt : n - 1]; newT = 12; newKoi.a = Math.atan2(-2.4 - center.z, 3.6 - center.x); newKoi.r = 0.35; }
  }
  const KM = new THREE.Matrix4(), KQ = new THREE.Quaternion(), KE = new THREE.Euler(), KP = new THREE.Vector3(), K1 = new THREE.Vector3(1, 1, 1);
  function update(t, dt) {
    KT.value = t;
    swimming.forEach((k, j) => {
      // an easy, uneven pace: each koi drifts a little faster and slower in turn
      k.a += k.sp * dt * (0.8 + 0.35 * Math.sin(t * 0.21 + k.wob * 1.7)); const rr = k.r + Math.sin(t * 0.3 + k.wob) * 0.08, sg = Math.sign(k.sp);
      KP.set(center.x + Math.cos(k.a) * pond.rx * rr, -0.004, center.z + Math.sin(k.a) * pond.rz * rr);
      if (k === newKoi && newT > 0) { newGlow.visible = true; newGlow.position.set(KP.x, 0.03, KP.z); newGlow.material.opacity = Math.min(1, newT / 3) * (0.6 + Math.sin(t * 3) * 0.25); }
      const ry = Math.atan2(-Math.sin(k.a) * pond.rx * sg, Math.cos(k.a) * pond.rz * sg) + Math.PI;
      K1.setScalar(k.s || 1);
      KQ.setFromEuler(KE.set(0, ry, 0)); KM.compose(KP, KQ, K1); koiBody.setMatrixAt(j, KM); koiFins.setMatrixAt(j, KM);
    });
    koiBody.instanceMatrix.needsUpdate = true; koiFins.instanceMatrix.needsUpdate = true;
    if (newT > 0) { newT -= dt; if (newT <= 0) { newGlow.material.opacity = 0; newGlow.visible = false; } }
  }
  return { setKoi, update };
}
