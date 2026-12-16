// Kaiju Stomp countryside: everything outside the city. Rolling hills with rocky mesas, patchwork farmland
// (painted in the terrain shader), barns, hay bales and a windmill, country roads, a river winding down from
// a dam in the hills, a small lake, the sea past the harbor with a lighthouse on the rocks, radio towers with blinking lights and a
// smoking volcano in the far mountains. Cartoon low-poly look; about 15 draw calls in all, no dynamic lights.
// Made by env.js: createCountry(group, nightUniform) -> { place(cityHalf, harbor, layout), setTheme(theme),
// update(dt), heightAt(x, z), blocked(x, z), river }.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash2(i, j) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z); let fx = x - i, fz = z - j;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1 + 5.3, z * 2.1 - 1.7) * 0.3 + vnoise(x * 4.3 - 2, z * 4.3 + 7) * 0.1;
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// polyline helpers: pts = [[x, z], ...]
function smoothLine(ctrl, step) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / step));
  return curve.getSpacedPoints(n).map(v => [v.x, v.z]);
}
function distLine(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function rectDist(x, z, f) { // f: { cx, cz, hw, hd, ang }
  const c = Math.cos(f.ang), s = Math.sin(f.ang), dx = x - f.cx, dz = z - f.cz;
  const lx = c * dx + s * dz, lz = -s * dx + c * dz;
  return Math.hypot(Math.max(Math.abs(lx) - f.hw, 0), Math.max(Math.abs(lz) - f.hd, 0));
}

// merge [geometry, hex] pairs into one vertex-coloured non-indexed geometry
function mergeColored(parts) {
  const geos = parts.map(([g]) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  geos.forEach((g, k) => {
    pos.set(g.attributes.position.array, o * 3);
    const vc = g.attributes.color;
    _c.set(parts[k][1]);
    for (let i = 0; i < g.attributes.position.count; i++) {
      if (vc && parts[k][1] == null) col.set([vc.getX(i), vc.getY(i), vc.getZ(i)], (o + i) * 3);
      else col.set([_c.r, _c.g, _c.b], (o + i) * 3);
    }
    o += g.attributes.position.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}
const at = (g, x, y, z, ry = 0, s = 1) => g.clone().scale(s, s, s).rotateY(ry).translate(x, y, z);

// fresh water (river, lake, reservoir): aShore = metres to the bank (foam), uv.y = metres along the flow
function freshWater(flow) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uFlow: { value: flow }, uDim: { value: 1 },
      uDeep: { value: new THREE.Color(0x1e88e5) }, uShallow: { value: new THREE.Color(0x67d0f5) }, uSky: { value: new THREE.Color(0xc7ecff) },
    },
    vertexShader: `attribute float aShore; varying float vShore; varying vec2 vUv; varying vec3 vW;
      void main() { vShore = aShore; vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uFlow, uDim; uniform vec3 uDeep, uShallow, uSky; varying float vShore; varying vec2 vUv; varying vec3 vW;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 0.7, vShore));
        float n1 = noise(vW.xz * 3.0 + vec2(uTime * 0.2, uTime * 0.1));
        float n2 = noise(vec2(vUv.x * 3.0, vUv.y * 2.5 - uTime * uFlow));
        col = mix(col, col * 1.2, smoothstep(0.5, 0.8, n1 * 0.5 + n2 * 0.5));
        vec3 V = normalize(cameraPosition - vW);
        col = mix(col, uSky, pow(1.0 - max(V.y, 0.0), 3.0) * 0.5);
        col += step(0.86, noise(vW.xz * 18.0 + uTime * 0.7)) * 0.18;
        float foam = 1.0 - smoothstep(0.02, 0.09 + noise(vW.xz * 12.0 + uTime * 0.5) * 0.07, vShore);
        col = mix(col, vec3(1.0), foam * 0.85);
        gl_FragColor = vec4(col * uDim, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function createCountry(group, nightUniform) {
  const root = new THREE.Group(); group.add(root);
  const T = { cityHalf: 5, harbor: null, rf: 10, river: [], riverW: 0.7, roads: [], fields: [], yards: [], lake: null, res: null, dam: null, mesas: [], post: [], spots: [] };

  // ---------------------------------------------------------------- the sea
  // open sea south of the harbor: a breakwater closes the harbor, and the coast curves away south on both sides
  function coastZ(x) {
    const hb = T.harbor; if (!hb) return 1e9;
    const e = Math.max(0, Math.abs(x - (hb.x0 + hb.x1) / 2) - (hb.x1 - hb.x0) / 2 - 0.6);
    return hb.z1 + 0.3 + 0.15 * e * e;
  }
  // ---------------------------------------------------------------- the height field
  function heightAt(x, z) {
    const r = Math.hypot(x, z);
    const env = ss(T.rf, T.rf + 9, r) * (1 - 0.45 * ss(34, 44, r)) * (1 - ss(46, 55, r));
    let h = env * (0.3 + 2.3 * fbm(x * 0.07 + 3, z * 0.07 - 2));
    for (const m of T.mesas) { const d = Math.hypot(x - m.x, z - m.z); h = Math.max(h, m.h * ss(m.r + 1.0, m.r, d) * (0.92 + 0.08 * fbm(x * 0.8, z * 0.8))); }
    // flatten under the harbor, river, lake, fields and farmyards; soften along roads
    let k = 1;
    const hb = T.harbor;
    if (hb) k = Math.min(k, ss(1.2, 4.5, Math.hypot(Math.max(hb.x0 - x, 0, x - hb.x1), Math.max(hb.z0 - z, 0, z - hb.z1))));
    if (T.river.length) k = Math.min(k, ss(T.riverW / 2 + 0.7, T.riverW / 2 + 3.8, distLine(x, z, T.river)));
    if (T.lake) k = Math.min(k, ss(0.9, 4.5, Math.hypot(x - T.lake.x, z - T.lake.z) - T.lake.r));
    for (const f of T.fields) k = Math.min(k, ss(0.25, 3, rectDist(x, z, f)));
    for (const f of T.yards) k = Math.min(k, ss(0.25, 2.5, rectDist(x, z, f)));
    for (const rd of T.roads) k = Math.min(k, 0.4 + 0.6 * ss(0.4, 2.6, distLine(x, z, rd)));
    h *= k;
    // the land runs down to the sea
    if (T.harbor) { const sd = z - coastZ(x); h = h * ss(0, 2.4, -sd) - 0.35 * ss(-0.4, 1.0, sd); }
    // reservoir up behind the dam: a raised basin with a rim, open on the dam side
    if (T.res) {
      const R0 = T.res, d = Math.hypot(x - R0.x, z - R0.z);
      const dam = T.dam, lat = Math.abs(x - dam.x), along = z - dam.z;
      const gap = lat < dam.w / 2 && along > -1.2;
      if (d < R0.r + 0.2) h = Math.max(h * 0.2, R0.top - 0.12);
      else if (!gap) h = Math.max(h, (R0.top + 0.35) * (1 - ss(R0.r + 0.8, R0.r + 4, d)));
      else h = Math.max(h, (R0.top + 0.35) * (1 - ss(R0.r + 0.8, R0.r + 4, d)) * ss(dam.w / 2 - 0.3, dam.w / 2 + 0.2, lat));
    }
    return h - 0.012;
  }

  // ---------------------------------------------------------------- terrain mesh (one draw call)
  const S = 56, D = 1.6, NG = Math.round(2 * S / D) + 1; // 70x70 quads (~9.8k triangles)
  const tGeo = new THREE.BufferGeometry();
  const tPos = new Float32Array(NG * NG * 3), tCol = new Float32Array(NG * NG * 3), tH = new Float32Array(NG * NG);
  const idx = [];
  for (let iz = 0; iz < NG - 1; iz++) for (let ix = 0; ix < NG - 1; ix++) {
    const a = iz * NG + ix, b = (iz + 1) * NG + ix, c = (iz + 1) * NG + ix + 1, d = iz * NG + ix + 1;
    idx.push(a, b, c, a, c, d);
  }
  tGeo.setIndex(idx);
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  const NF = 12;
  const fieldU = { uF: { value: Array.from({ length: NF }, () => new THREE.Vector4(0, 0, 0, 0)) }, uG: { value: Array.from({ length: NF }, () => new THREE.Vector4()) } };
  const terrainMat = new THREE.MeshLambertMaterial({ color: 0x7cc46a, vertexColors: true, flatShading: true });
  terrainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fieldU);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vWP; uniform vec4 uF[${NF}]; uniform vec4 uG[${NF}];\n` + sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 tg = diffuseColor.rgb * vColor.r;
      tg = mix(tg, vec3(0.56, 0.53, 0.5), vColor.g);   // rock on steep slopes
      tg = mix(tg, vec3(0.91, 0.84, 0.63), vColor.b);  // sandy banks
      for (int i = 0; i < ${NF}; i++) {
        vec4 f = uF[i]; vec4 g = uG[i];
        if (f.z <= 0.0) continue;
        vec2 d = vWP.xz - f.xy; float c = cos(g.x), s = sin(g.x);
        vec2 l = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
        vec2 e = f.zw - abs(l);
        if (e.x > 0.0 && e.y > 0.0) {
          float st = mod(floor((g.w < 0.5 ? l.x : l.y) / g.y), 2.0);
          vec3 a = g.z < 0.5 ? vec3(0.95, 0.81, 0.36) : g.z < 1.5 ? vec3(0.66, 0.85, 0.43) : vec3(0.65, 0.47, 0.30);
          vec3 b = g.z < 0.5 ? vec3(0.89, 0.72, 0.29) : g.z < 1.5 ? vec3(0.56, 0.78, 0.35) : vec3(0.55, 0.38, 0.23);
          tg = mix(mix(a, b, st), vec3(0.30, 0.54, 0.23), 1.0 - step(0.11, min(e.x, e.y))); // hedge round the edge
        }
      }
      diffuseColor.rgb = tg;`);
  };
  const terrain = new THREE.Mesh(tGeo, terrainMat);
  terrain.frustumCulled = false;
  root.add(terrain);
  function meshHeight(x, z) { // exact height of the terrain triangles (so ribbons and props sit on them)
    const gx = (x + S) / D, gz = (z + S) / D;
    if (gx < 0 || gz < 0 || gx >= NG - 1 || gz >= NG - 1) return heightAt(x, z);
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    const ha = tH[iz * NG + ix], hb = tH[(iz + 1) * NG + ix], hc = tH[(iz + 1) * NG + ix + 1], hd = tH[iz * NG + ix + 1];
    return fz >= fx ? ha + fx * (hc - hb) + fz * (hb - ha) : ha + fx * (hd - ha) + fz * (hc - hd);
  }
  function buildTerrain() {
    for (let iz = 0; iz < NG; iz++) for (let ix = 0; ix < NG; ix++) {
      const x = -S + ix * D, z = -S + iz * D, i = iz * NG + ix;
      const h = heightAt(x, z);
      tH[i] = h; tPos[i * 3] = x; tPos[i * 3 + 1] = h; tPos[i * 3 + 2] = z;
    }
    for (let iz = 0; iz < NG; iz++) for (let ix = 0; ix < NG; ix++) {
      const i = iz * NG + ix, x = -S + ix * D, z = -S + iz * D;
      const hx = tH[iz * NG + Math.min(NG - 1, ix + 1)] - tH[iz * NG + Math.max(0, ix - 1)];
      const hz = tH[Math.min(NG - 1, iz + 1) * NG + ix] - tH[Math.max(0, iz - 1) * NG + ix];
      const slope = Math.hypot(hx, hz) / (2 * D);
      let sand = 0;
      if (T.river.length) sand = Math.max(sand, 0.7 * (1 - ss(T.riverW / 2 + 0.05, T.riverW / 2 + 0.6, distLine(x, z, T.river))));
      if (T.lake) sand = Math.max(sand, 1 - ss(0.1, 0.9, Math.hypot(x - T.lake.x, z - T.lake.z) - T.lake.r));
      if (T.harbor) sand = Math.max(sand, 1 - ss(0.3, 1.8, coastZ(x) - z));
      tCol[i * 3] = 0.88 + 0.22 * vnoise(x * 0.18 + 9, z * 0.18) + Math.min(0.08, tH[i] * 0.03);
      tCol[i * 3 + 1] = ss(0.5, 0.95, slope);
      tCol[i * 3 + 2] = sand * 0.9;
    }
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
    tGeo.computeVertexNormals();
    fieldU.uF.value.forEach((v, i) => { const f = T.fields[i]; if (f) v.set(f.cx, f.cz, f.hw, f.hd); else v.set(0, 0, 0, 0); });
    fieldU.uG.value.forEach((v, i) => { const f = T.fields[i]; if (f) v.set(f.ang, f.stripe, f.type, f.dir); });
  }

  // ---------------------------------------------------------------- water and roads (ribbons)
  const riverMat = freshWater(1.1), lakeMat = freshWater(0);
  const riverMesh = new THREE.Mesh(new THREE.BufferGeometry(), riverMat);
  const lakeMesh = new THREE.Mesh(new THREE.BufferGeometry(), lakeMat);
  const resMesh = new THREE.Mesh(new THREE.BufferGeometry(), lakeMat);
  const seaMat = freshWater(0); seaMat.uniforms.uDeep.value.set(0x1565c0);
  const seaMesh = new THREE.Mesh(new THREE.BufferGeometry(), seaMat);
  for (const m of [riverMesh, lakeMesh, resMesh, seaMesh]) { m.frustumCulled = false; root.add(m); }
  function ribbon(pts, width, yOff, across, shoreAttr, wAt) {
    const pos = [], uv = [], shore = [], index = [];
    let len = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let tx = q[0] - o[0], tz = q[1] - o[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const w = wAt ? wAt(i / (pts.length - 1)) : width;
      for (let j = 0; j < across; j++) {
        const u = j / (across - 1), off = (u - 0.5) * w;
        const x = p[0] - tz * off, z = p[1] + tx * off;
        pos.push(x, meshHeight(x, z) + yOff, z); uv.push(u, len);
        if (shoreAttr) shore.push((0.5 - Math.abs(u - 0.5)) * w);
      }
      if (i) for (let j = 0; j < across - 1; j++) {
        const a = (i - 1) * across + j, b = i * across + j;
        index.push(a, a + 1, b, a + 1, b + 1, b); // counter-clockwise from above
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (shoreAttr) g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
    g.setIndex(index); g.computeVertexNormals();
    return g;
  }
  function disc(cx, cz, r, y) {
    const g = new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2).translate(cx, y, cz);
    const p = g.attributes.position, sh = new Float32Array(p.count), uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { sh[i] = r - Math.hypot(p.getX(i) - cx, p.getZ(i) - cz); uv.setXY(i, p.getX(i), p.getZ(i)); }
    g.setAttribute('aShore', new THREE.BufferAttribute(sh, 1));
    return g;
  }
  const roadTex = (() => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#5f6068'; g.fillRect(0, 0, 32, 64);
    g.fillStyle = '#8a8b93'; g.fillRect(0, 0, 3, 64); g.fillRect(29, 0, 3, 64);
    g.fillStyle = '#ffd54f'; g.fillRect(14, 8, 4, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    t.repeat.set(1, 1 / 0.9);
    return t;
  })();
  const roadMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: roadTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  roadMesh.frustumCulled = false; root.add(roadMesh);

  // ---------------------------------------------------------------- static props: one merged vertex-coloured mesh
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const props = new THREE.Mesh(new THREE.BufferGeometry(), propMat);
  props.frustumCulled = false; root.add(props);
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const shapeGeo = (pts, depth) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2); };
  const barnBody = shapeGeo([[-0.35, 0], [0.35, 0], [0.35, 0.38], [0.25, 0.58], [0, 0.68], [-0.25, 0.58], [-0.35, 0.38]], 0.9);
  const barnRoof = shapeGeo([[-0.4, 0.35], [-0.29, 0.61], [0, 0.74], [0.29, 0.61], [0.4, 0.35], [0.35, 0.35], [0.25, 0.57], [0, 0.67], [-0.25, 0.57], [-0.35, 0.35]], 0.98);
  function barn(parts, x, z, ry) {
    const y = meshHeight(x, z), sc = 1.4;
    parts.push([at(barnBody, x, y, z, ry, sc), 0xc0392b], [at(barnRoof, x, y, z, ry, sc), 0x5d4037]);
    for (const sgn of [1, -1]) { // big white-trimmed doors on both ends
      const dz = sgn * 0.452, put = (g) => g.translate(0, 0, dz).scale(sc, sc, sc).rotateY(ry).translate(x, y, z);
      parts.push([put(box.clone().scale(0.3, 0.32, 0.01)), 0xfafafa]);
      parts.push([put(box.clone().scale(0.26, 0.28, 0.012)), 0x8e2a20]);
      for (const a of [0.85, -0.85]) parts.push([put(new THREE.BoxGeometry(0.03, 0.36, 0.014).rotateZ(a).translate(0, 0.16, 0)), 0xfafafa]);
    }
  }
  function silo(parts, x, z) {
    const y = meshHeight(x, z);
    parts.push([new THREE.CylinderGeometry(0.26, 0.26, 1.3, 10).translate(x, y + 0.65, z), 0xcfd8dc]);
    parts.push([new THREE.SphereGeometry(0.26, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 1.3, z), 0x90a4ae]);
    for (const hy of [0.35, 0.75, 1.15]) parts.push([new THREE.CylinderGeometry(0.265, 0.265, 0.04, 10).translate(x, y + hy, z), 0x78909c]);
  }
  function farmhouse(parts, x, z, ry) {
    const y = meshHeight(x, z);
    parts.push([at(box.clone().scale(0.55, 0.32, 0.4), x, y, z, ry), 0xfff3e0]);
    parts.push([at(new THREE.ConeGeometry(0.42, 0.22, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, 0.43, 0), x, y, z, ry), 0x1565c0]);
    parts.push([at(box.clone().scale(0.12, 0.18, 0.01).translate(0, 0, 0.201), x, y, z, ry), 0x6d4c41]);
    for (const wx of [-0.17, 0.17]) parts.push([at(box.clone().scale(0.09, 0.08, 0.01).translate(wx, 0.15, 0.201), x, y, z, ry), 0x81d4fa]);
  }

  // moving and blinking bits
  const sails = new THREE.Group(); root.add(sails);
  {
    const blade = (a) => [new THREE.BoxGeometry(0.11, 0.62, 0.012).translate(0.03, 0.4, 0).rotateZ(a), 0xfafafa];
    const spar = (a) => [new THREE.BoxGeometry(0.025, 0.78, 0.02).translate(0, 0.39, 0.01).rotateZ(a), 0x6d4c41];
    const parts = [[new THREE.SphereGeometry(0.05, 8, 6), 0x6d4c41]];
    for (let i = 0; i < 4; i++) parts.push(blade(i * Math.PI / 2), spar(i * Math.PI / 2));
    sails.add(new THREE.Mesh(mergeColored(parts), propMat));
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(mergeColored([
    [new THREE.ConeGeometry(0.45, 4, 12, 1, true).translate(0, -2, 0).rotateZ(Math.PI / 2), 0xffffff],
    [new THREE.ConeGeometry(0.45, 4, 12, 1, true).translate(0, -2, 0).rotateZ(-Math.PI / 2), 0xffffff],
  ]), beamMat);
  root.add(beam);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 10), lampMat); root.add(lamp);
  const blinkMat = new THREE.MeshBasicMaterial({ color: 0xff1744, fog: false });
  const blinks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), blinkMat, 9); blinks.frustumCulled = false; root.add(blinks);
  const wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x9e9e9e })); wires.frustumCulled = false; root.add(wires);
  const hay = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.17, 9).rotateZ(Math.PI / 2).translate(0, 0.11, 0), new THREE.MeshLambertMaterial({ color: 0xe7bf52, flatShading: true }), 40);
  hay.frustumCulled = false; root.add(hay);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x9e9a94, flatShading: true }), 48);
  rocks.frustumCulled = false; root.add(rocks);
  const spillTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#8fd3f5'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${0.5 + (i % 3) * 0.2})`; g.fillRect((i * 23) % 64, (i * 37) % 64, 3 + (i % 3), 14 + (i % 4) * 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spillTex })); root.add(spill);

  // volcano: far beyond the green hills, smoking, with glowing lava runs (fog-free like the mountains)
  const volcanoMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  const volcano = (() => {
    const prof = [[17, -0.5], [13, 6], [8.5, 14], [4.6, 21.5], [3.7, 22.3], [3.1, 21], [0.01, 20.2]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(prof, 14).toNonIndexed();
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i));
      if (y > 20 && r < 3.3) _c.set(0xff6d00); else _c.set(0x5d4a43).lerp(_c.clone().set(0x8d6e63), Math.min(1, y / 22));
      col.set([_c.r, _c.g, _c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, volcanoMat); m.position.set(-50, 0, -64); m.scale.setScalar(0.8);
    return m;
  })();
  root.add(volcano);
  const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, fog: false });
  const lava = (() => { // a few glowing runs down the slope
    const parts = [];
    for (const a of [0.4, 1.9, 3.3, 4.6]) {
      const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8, y = 21.6 - t * (9 + (a % 1) * 4), r = 4.1 + (21.6 - y) * 0.58 + 0.12; pts.push([a + Math.sin(t * 6 + a) * 0.06, r, y]); }
      const pos = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const [a0, r0, y0] = pts[k], [a1, r1, y1] = pts[k + 1], w0 = 0.5 * (1 - k / 8) + 0.15, w1 = 0.5 * (1 - (k + 1) / 8) + 0.15;
        const P = (aa, rr, yy, ww) => [Math.cos(aa + ww / rr) * rr, yy, Math.sin(aa + ww / rr) * rr];
        const A = P(a0, r0, y0, -w0), B = P(a0, r0, y0, w0), C = P(a1, r1, y1, -w1), Dd = P(a1, r1, y1, w1);
        pos.push(...A, ...C, ...B, ...B, ...C, ...Dd);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); parts.push([g, 0xff7a1a]);
    }
    parts.push([new THREE.CircleGeometry(3.2, 14).rotateX(-Math.PI / 2).translate(0, 20.9, 0), 0xffab40]);
    const m = new THREE.Mesh(mergeColored(parts), lavaMat); m.material.side = THREE.DoubleSide; m.position.copy(volcano.position); m.scale.setScalar(0.8);
    return m;
  })();
  root.add(lava);
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0x8a8580, emissive: 0x4a4542, flatShading: true, fog: false });
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), smokeMat, 10); smoke.frustumCulled = false; root.add(smoke);
  const puffs = Array.from({ length: 10 }, (_, i) => ({ t: i / 10, sx: (hash2(i, 3) - 0.5) * 2, sz: (hash2(i, 7) - 0.5) * 2 }));

  // ---------------------------------------------------------------- layout for a city of a given size
  const api = { river: { x: 0, z: 0, width: 0.7, mouth: null }, heightAt: (x, z) => meshHeight(x, z), blocked, place, setTheme, update };
  let windmill = null, light = null, towers = [];
  function place(cityHalf, harbor, layout) {
    const R = mulberry32(777 + Math.round(cityHalf * 10));
    T.cityHalf = cityHalf; T.harbor = harbor; T.rf = cityHalf * 1.42 + 3.2;
    const CELL = 0.8, N = Math.round(2 * cityHalf / CELL);
    const lr = layout && layout.river && layout.river.pts && layout.river.pts.length ? layout.river : null;
    const x0 = lr ? lr.pts[0][0] : -cityHalf + (Math.floor(N * 0.35) + 0.5) * CELL;
    const z0 = lr ? lr.pts[0][1] : -cityHalf - 0.55;
    // the river matches the city's river width exactly where they join and widens upstream
    T.cityW = lr && lr.width ? lr.width : 0.6;
    T.riverW = Math.max(0.8, T.cityW);
    // dam and reservoir up in the northern hills; the river winds down from the dam to the city
    const dam = T.dam = { x: x0 - 1, z: -32.5, w: 4.6, top: 2.0 };
    T.res = { x: dam.x, z: dam.z - 3.3, r: 3.1, top: dam.top };
    T.river = smoothLine([[dam.x, dam.z + 0.1], [dam.x - 1.5, dam.z + 5], [x0 + 1.2, -cityHalf - 20], [x0 - 2.2, -cityHalf - 15], [x0 + 0.6, -cityHalf - 10], [x0 - 2.0, -cityHalf - 6], [x0, -cityHalf - 2.6], [x0, z0]], 0.3);
    // a little lake to the west, by the road
    T.lake = { x: -(cityHalf + 8.8), z: 4.6, r: 2.5 };
    // country roads out of the east and west edges
    T.roads = [
      smoothLine([[cityHalf - 0.05, 0], [cityHalf + 14, 0], [cityHalf + 18, -2.5], [26, -8], [34, -11], [48, -16]], 0.35),
      smoothLine([[-cityHalf + 0.05, 0], [-cityHalf - 5.5, 0.4], [-cityHalf - 8.8, 1.2], [-cityHalf - 12.5, 0.2], [-24, -2.8], [-34, -6], [-48, -6]], 0.35),
    ];
    // patchwork fields: east farm 3x2 across the road (one plot is the farmyard), west farm 2x2
    T.fields = []; T.yards = [];
    const types = [0, 1, 2, 1, 0, 2, 0, 1, 2, 0];
    let ti = 0;
    const ex = cityHalf + 3.4;
    for (let c = 0; c < 3; c++) for (const row of [-1, 1]) {
      const f = { cx: ex + 1.8 + c * 3.75, cz: row * 2.85, hw: 1.75, hd: 1.75, ang: 0 };
      if (c === 2 && row === -1) { T.yards.push(f); continue; }
      T.fields.push(Object.assign(f, { type: types[ti++], stripe: 0.3, dir: (c + row) & 1 }));
    }
    const wx = -(cityHalf + 3.8);
    for (let c = 0; c < 2; c++) for (let r = 0; r < 2; r++) {
      T.fields.push({ cx: wx - 1.8 - c * 3.6, cz: -(cityHalf + 2.6) - r * 3.6, hw: 1.65, hd: 1.65, ang: 0.22, type: types[ti++], stripe: 0.28, dir: r });
    }
    const westYard = { cx: wx - 3.6, cz: -2.1, hw: 1.4, hd: 0.75, ang: 0 }; T.yards.push(westYard);
    // rocky mesas on the hills; two hold radio towers
    T.mesas = [[0.9, 24, 1.6, 2.2], [2.3, 28, 2.2, 2.6], [3.6, 22, 1.3, 1.8], [4.35, 29, 2.4, 2.2], [5.6, 26, 1.9, 2.3]]
      .map(([a, r, h, rr]) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r, h, r: rr }));
    T.spots = [];
    buildTerrain();

    // water
    const wAt = (t) => T.riverW + (T.cityW - T.riverW) * ss(0.75, 1, t); // t: 0 at the dam, 1 at the city edge
    riverMesh.geometry.dispose(); riverMesh.geometry = ribbon(T.river, T.riverW, 0.035, 5, true, wAt);
    lakeMesh.geometry.dispose(); lakeMesh.geometry = disc(T.lake.x, T.lake.z, T.lake.r, 0.02);
    { // the sea: a grid from the harbor out to the horizon; aShore = metres past the coast (foam on the rocks)
      const z0 = harbor.z1 - 0.1, g = new THREE.PlaneGeometry(112, S - z0, 56, 28).rotateX(-Math.PI / 2).translate(0, 0.004, (S + z0) / 2);
      const p = g.attributes.position, sh = new Float32Array(p.count), uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); sh[i] = Math.max(0, z - coastZ(x)); uv.setXY(i, x, z); }
      g.setAttribute('aShore', new THREE.BufferAttribute(sh, 1));
      seaMesh.geometry.dispose(); seaMesh.geometry = g; }
    resMesh.geometry.dispose(); resMesh.geometry = disc(T.res.x, T.res.z, T.res.r + 0.3, T.res.top - 0.03);
    // roads
    roadMesh.geometry.dispose();
    { const gs = T.roads.map(rd => ribbon(rd, 0.42, 0.03, 2, false)); roadMesh.geometry = mergeRoad(gs); }

    // static props
    const parts = [];
    const yard = T.yards[0];
    barn(parts, yard.cx - 0.5, yard.cz - 0.3, Math.PI / 2);
    silo(parts, yard.cx + 0.6, yard.cz - 0.8);
    farmhouse(parts, yard.cx + 0.5, yard.cz + 0.8, 0);
    barn(parts, westYard.cx - 0.6, westYard.cz, Math.PI / 2 + 0.1);
    silo(parts, westYard.cx + 0.6, westYard.cz - 0.2);
    // windmill on the knoll north of the east fields
    const wmx = ex + 5.6, wmz = -5.9; T.spots.push([wmx, wmz, 0.6]);
    { const y = meshHeight(wmx, wmz);
      parts.push([new THREE.CylinderGeometry(0.17, 0.27, 1.15, 8).translate(wmx, y + 0.575, wmz), 0xf3e5c0]);
      parts.push([new THREE.ConeGeometry(0.24, 0.32, 8).translate(wmx, y + 1.3, wmz), 0x8d2f23]);
      parts.push([box.clone().scale(0.12, 0.2, 0.02).translate(wmx, y, wmz + 0.26), 0x6d4c41]);
      parts.push([new THREE.CylinderGeometry(0.3, 0.3, 0.04, 8).translate(wmx, y + 0.45, wmz), 0x6d4c41]);
      windmill = { x: wmx, y: y + 1.12, z: wmz };
      sails.position.set(wmx, y + 1.12, wmz + 0.3); sails.lookAt(0, y + 1.12, 0); sails.rotateY(Math.PI); }
    // breakwater: a stone wall between the harbor and the open sea, with a gap for the boats
    { const zc = harbor.z1 + 0.15, gap = 0.6, a = harbor.x0 - 0.3, b = harbor.x1 + 0.3;
      for (const [u, v] of [[a, -gap], [gap, b]]) parts.push([box.clone().scale(v - u, 0.09, 0.3).translate((u + v) / 2, -0.01, zc), 0x9e9a94]);
      for (const sx of [-1, 1]) parts.push([new THREE.CylinderGeometry(0.06, 0.07, 0.16, 8).translate(sx * gap, 0.08, zc), sx < 0 ? 0xe53935 : 0x43a047]); }
    // rocks along the coast either side of the harbor
    for (let k = 0; k < 28; k++) {
      const side = k & 1 ? 1 : -1, ox = 0.2 + (k >> 1) * 0.45 + R() * 0.3;
      const x = side > 0 ? harbor.x1 + ox : harbor.x0 - ox, z = coastZ(x) + (R() - 0.6) * 0.5, s = 0.14 + R() * 0.22;
      parts.push([new THREE.DodecahedronGeometry(s, 0).scale(1, 0.6, 1).rotateY(R() * 6).translate(x, 0, z), k % 3 ? 0x8d8a85 : 0x9e9a94]);
    }
    // lighthouse on a rocky point at the east end of the breakwater, looking out to sea
    { const lx = harbor.x1 + 0.6, lz = harbor.z1 + 0.55, y = 0.02; T.spots.push([lx, lz, 0.8]);
      for (const [dx, dz, s] of [[0, 0, 0.42], [0.3, 0.2, 0.28], [-0.25, 0.25, 0.25], [0.1, -0.3, 0.3], [0.35, -0.15, 0.22]]) parts.push([new THREE.DodecahedronGeometry(s, 0).scale(1, 0.55, 1).translate(lx + dx, y + 0.05, lz + dz), 0x8d8a85]);
      const bands = 6, hgt = 1.4;
      for (let i = 0; i < bands; i++) { const r0 = 0.21 - 0.08 * i / bands, r1 = 0.21 - 0.08 * (i + 1) / bands; parts.push([new THREE.CylinderGeometry(r1, r0, hgt / bands, 12).translate(lx, y + 0.2 + (i + 0.5) * hgt / bands, lz), i & 1 ? 0xfafafa : 0xe53935]); }
      parts.push([new THREE.CylinderGeometry(0.19, 0.19, 0.04, 12).translate(lx, y + 1.62, lz), 0x37474f]);
      parts.push([new THREE.ConeGeometry(0.15, 0.2, 12).translate(lx, y + 1.89, lz), 0xc62828]);
      lamp.position.set(lx, y + 1.71, lz); beam.position.set(lx, y + 1.71, lz); light = { x: lx, z: lz }; }
    // dam: a concrete wall across the valley, a spillway, white water at its foot, and a reservoir behind
    { const y0 = -0.06, h = dam.top + 0.1 - y0;
      parts.push([box.clone().scale(dam.w, h, 0.5).translate(dam.x, y0, dam.z - 0.2), 0xcfc8ba]);
      parts.push([box.clone().scale(dam.w + 0.1, 0.08, 0.62).translate(dam.x, y0 + h, dam.z - 0.2), 0x9e978a]);
      for (let i = -2; i <= 2; i++) if (i) parts.push([box.clone().scale(0.14, h, 0.16).translate(dam.x + i * 0.95, y0, dam.z + 0.1), 0xb8b1a3]);
      for (const [dx, dz, s] of [[0, 0.35, 0.22], [0.25, 0.45, 0.16], [-0.27, 0.42, 0.17], [0.05, 0.7, 0.13]]) parts.push([new THREE.IcosahedronGeometry(s, 0).scale(1, 0.5, 1).translate(dam.x + dx, 0.03, dam.z + dz), 0xffffff]);
      spill.scale.set(0.9, h, 1); spill.position.set(dam.x, y0 + h / 2, dam.z + 0.06); spill.rotation.set(-0.05, 0, 0);
      T.spots.push([dam.x, dam.z, dam.w / 2 + 0.6]); }
    // radio towers: red and white masts on two mesas and a hill, guy wires, blinking red lights
    towers = [];
    const wirePos = [];
    const towerSpots = [[T.mesas[4].x, T.mesas[4].z, 4.2], [T.mesas[1].x, T.mesas[1].z, 3.6], [31, 13, 3.2]];
    towerSpots.forEach(([tx, tz, H], k) => {
      const y = meshHeight(tx, tz); T.spots.push([tx, tz, 0.8]);
      const seg = 8;
      for (let i = 0; i < seg; i++) { const r0 = 0.11 - 0.07 * i / seg, r1 = 0.11 - 0.07 * (i + 1) / seg; parts.push([new THREE.CylinderGeometry(r1, r0, H / seg, 4).translate(tx, y + (i + 0.5) * H / seg, tz), i & 1 ? 0xfafafa : 0xe53935]); }
      if (k === 0) parts.push([new THREE.CylinderGeometry(0.25, 0.04, 0.12, 10).rotateX(1.2).translate(tx + 0.1, y + H * 0.62, tz + 0.15), 0xeceff1]);
      for (let j = 0; j < 3; j++) { const a = j * 2.094 + k, ax = tx + Math.cos(a) * H * 0.45, az = tz + Math.sin(a) * H * 0.45; wirePos.push(tx, y + H * 0.8, tz, ax, meshHeight(ax, az) + 0.02, az); }
      towers.push([tx, y + H + 0.04, tz], [tx, y + H * 0.55, tz], [tx, y + H * 0.28, tz]);
    });
    wires.geometry.dispose(); wires.geometry = new THREE.BufferGeometry(); wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
    // culvert where the river reaches the city (hidden when the city draws its own river)
    const mouth = [];
    { const mx = x0, mz = z0 + 0.12, y = 0, w = T.cityW + 0.3;
      mouth.push([box.clone().scale(w + 0.25, 0.32, 0.3).translate(mx, y - 0.02, mz), 0x9e978a]);
      mouth.push([new THREE.CircleGeometry(w * 0.42, 12, 0, Math.PI).rotateY(Math.PI).translate(mx, y + 0.01, mz - 0.155), 0x263238]);
      mouth.push([box.clone().scale(w + 0.35, 0.05, 0.36).translate(mx, y + 0.3, mz), 0x8a8378]); }
    if (!api.river.mouth) { api.river.mouth = new THREE.Mesh(new THREE.BufferGeometry(), propMat); api.river.mouth.frustumCulled = false; root.add(api.river.mouth); }
    api.river.mouth.geometry.dispose(); api.river.mouth.geometry = mergeColored(mouth);
    api.river.mouth.visible = !lr;
    Object.assign(api.river, { x: x0, z: -cityHalf, width: T.riverW, pts: T.river });
    props.geometry.dispose(); props.geometry = mergeColored(parts);

    // hay bales on the wheat fields, boulders round the mesas and on the hills
    let hi = 0;
    for (const f of T.fields) if (f.type === 0) for (let k = 0; k < 6 && hi < hay.count; k++) {
      const lx = (R() - 0.5) * f.hw * 1.5, lz = (R() - 0.5) * f.hd * 1.5, c = Math.cos(f.ang), s = Math.sin(f.ang);
      const x = f.cx + c * lx - s * lz, z = f.cz + s * lx + c * lz;
      _m.compose(_p.set(x, meshHeight(x, z) - 0.01, z), _q.setFromAxisAngle(UP, -f.ang + (f.dir ? Math.PI / 2 : 0) + (R() - 0.5) * 0.3), _s.setScalar(0.9 + R() * 0.3));
      hay.setMatrixAt(hi++, _m);
    }
    for (; hi < hay.count; hi++) hay.setMatrixAt(hi, _m.makeScale(0, 0, 0));
    hay.instanceMatrix.needsUpdate = true;
    let ri = 0;
    for (const m of T.mesas) for (let k = 0; k < 6; k++) {
      const a = R() * Math.PI * 2, d = m.r + 0.3 + R() * 1.2, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d, s = 0.18 + R() * 0.35;
      _m.compose(_p.set(x, meshHeight(x, z) - s * 0.3, z), _q.setFromAxisAngle(UP, R() * 6), _s.set(s, s * (0.6 + R() * 0.4), s * (0.8 + R() * 0.4)));
      rocks.setMatrixAt(ri++, _m);
    }
    while (ri < rocks.count) {
      const a = R() * Math.PI * 2, r = T.rf + 6 + R() * 22, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (blocked(x, z)) continue;
      const s = 0.12 + R() * 0.3;
      _m.compose(_p.set(x, meshHeight(x, z) - s * 0.3, z), _q.setFromAxisAngle(UP, R() * 6), _s.set(s, s * 0.7, s));
      rocks.setMatrixAt(ri++, _m);
    }
    rocks.instanceMatrix.needsUpdate = true;
  }
  function mergeRoad(gs) {
    const pos = [], uv = [], index = []; let base = 0;
    for (const g of gs) {
      pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array);
      for (const i of g.index.array) index.push(i + base);
      base += g.attributes.position.count; g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index); g.computeVertexNormals();
    return g;
  }
  // true where a tree or rock shouldn't go
  function blocked(x, z) {
    const hb = T.harbor;
    if (hb && x > hb.x0 - 0.8 && x < hb.x1 + 1.8 && z > hb.z0 - 0.8 && z < hb.z1 + 0.8) return true;
    if (hb && z > coastZ(x) - 0.6) return true;
    if (T.river.length && distLine(x, z, T.river) < T.riverW / 2 + 0.55) return true;
    if (T.lake && Math.hypot(x - T.lake.x, z - T.lake.z) < T.lake.r + 0.5) return true;
    if (T.res && Math.hypot(x - T.res.x, z - T.res.z) < T.res.r + 0.6) return true;
    for (const f of T.fields) if (rectDist(x, z, f) < 0.3) return true;
    for (const f of T.yards) if (rectDist(x, z, f) < 0.3) return true;
    for (const rd of T.roads) if (distLine(x, z, rd) < 0.6) return true;
    for (const [sx, sz, r] of T.spots) if (Math.hypot(x - sx, z - sz) < r) return true;
    return false;
  }
  function setTheme(theme) {
    terrainMat.color.set(theme.ground);
    for (const m of [riverMat, lakeMat, seaMat]) { m.uniforms.uSky.value.set(theme.horizon); m.uniforms.uDim.value = 1 - theme.night * 0.4; }
    volcanoMat.color.set(0xffffff).lerp(_c.set(theme.haze), 0.35);
    smokeMat.color.set(0x8a8580).lerp(_c.set(theme.haze), 0.3);
  }
  let time = 0;
  function update(dt) {
    time += dt;
    riverMat.uniforms.uTime.value = time; lakeMat.uniforms.uTime.value = time; seaMat.uniforms.uTime.value = time;
    sails.rotateZ(-dt * 0.9);
    spillTex.offset.y += dt * 1.4;
    const night = nightUniform.value;
    beam.rotation.y = time * 0.9;
    beamMat.opacity = night * 0.3; beam.visible = night > 0.05;
    lampMat.color.set(0xfff3b0).multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(time * 0.9)));
    const on = (time % 1.6) < 0.55;
    towers.forEach(([x, y, z], i) => { _m.compose(_p.set(x, y, z), _q.identity(), _s.setScalar(on ? 1 : 0.0001)); blinks.setMatrixAt(i, _m); });
    for (let i = towers.length; i < blinks.count; i++) blinks.setMatrixAt(i, _m.makeScale(0, 0, 0));
    blinks.instanceMatrix.needsUpdate = true;
    // volcano smoke: puffs rise, drift and swell, then start again
    const V = volcano.position;
    puffs.forEach((p, i) => {
      const t = (p.t + time * 0.025) % 1;
      _m.compose(_p.set(V.x + p.sx * 1.2 + t * 8, 17.6 + t * 12, V.z + p.sz * 1.2 + t * 3), _q.identity(), _s.setScalar((1.1 + t * 2.6) * (t < 0.1 ? t * 10 : t > 0.85 ? (1 - t) / 0.15 : 1)));
      smoke.setMatrixAt(i, _m);
    });
    smoke.instanceMatrix.needsUpdate = true;
  }
  return api;
}
