// Chess Quest: one material that can be polished wood, veined marble, brass, felt or a glowing lamp, all in the same
// mesh. Every point carries its own finish, so a whole figure (or every pawn) is a single draw call.
//   const BRASS = fin(0xd9a24a, { rough: 0.3, metal: 0.9, grain: 0.6 })     how a part looks
//   fuse([{ g, fin, matrix, uv, bone }]) -> one geometry                    finishMaterial({ map }) -> its material
// grain: how much of the material's picture (wood, marble, worn metal) shows. glow: gives off its own light.
import * as THREE from 'three';

export const fin = (color, { rough = 0.5, metal = 0, grain = 0, glow = 0 } = {}) => ({ color: new THREE.Color(color), f: [rough, metal, grain, glow] });

export function finishMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...opts });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec4 vFin;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFin = finish;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFin;')
      .replace('#include <map_fragment>', 'float worn = 0.;\n#ifdef USE_MAP\nvec3 pic = texture2D( map, vMapUv ).rgb; diffuseColor.rgb *= mix( vec3( 1. ), pic * 1.6, vFin.z ); worn = ( .6 - pic.g ) * vFin.z * vFin.y;\n#endif')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vFin.x + worn * .5, .05, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFin.w * 2.2;');
  };
  m.customProgramCacheKey = () => 'chess-finish'; return m;
}

// Join parts into one geometry. uv(x, y, z, nx, ny, nz) -> [u, v] picks the spot in the picture; bone: number of the bone
// a part rides on (figures only). A geometry may bring its own shading in userData.ao, one number for each point.
export function fuse(parts, uvOf = () => [0, 0]) {
  let nv = 0, ni = 0; for (const { g } of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), fi = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
  const rigged = parts.some(p => p.bone != null), si = rigged && new Uint16Array(nv * 4), sw = rigged && new Uint8Array(nv * 4), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0, k = 0;
  for (const { g, fin: F, matrix, uv: own, bone = 0 } of parts) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, ao = g.userData.ao, flip = matrix && matrix.determinant() < 0; if (matrix) nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      const j = o + i, a = ao ? ao[i] : 1; v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); if (matrix) { v.applyMatrix4(matrix); n.applyMatrix3(nm).normalize(); }
      v.toArray(pos, j * 3); n.toArray(nor, j * 3); col[j * 3] = F.color.r * a; col[j * 3 + 1] = F.color.g * a; col[j * 3 + 2] = F.color.b * a; for (let q = 0; q < 4; q++) fi[j * 4 + q] = Math.round(F.f[q] * 255);
      const t = own ? own(U ? U.getX(i) : 0, U ? U.getY(i) : 0) : uvOf(v.x, v.y, v.z, n.x, n.y, n.z); uv[j * 2] = t[0]; uv[j * 2 + 1] = t[1]; if (rigged) { si[j * 4] = bone; sw[j * 4] = 255; }
    }
    const m = g.index ? g.index.count : P.count, at = (i) => o + (g.index ? g.index.getX(i) : i); for (let i = 0; i < m; i += 3) { idx[k++] = at(i); idx[k++] = at(flip ? i + 2 : i + 1); idx[k++] = at(flip ? i + 1 : i + 2); }
    o += P.count;
  }
  const out = new THREE.BufferGeometry(), set = (name, arr, size, norm) => out.setAttribute(name, new THREE.BufferAttribute(arr, size, norm));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2); set('finish', fi, 4, true); if (rigged) { set('skinIndex', si, 4); set('skinWeight', sw, 4, true); } out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}

// smooth, repeatable noise for the pictures: noise(x, y) in 0..1, repeating every `wrap` steps
export function noiseField(seed = 7, wrap = 64) {
  let s = seed; const N = new Float32Array(wrap * wrap); for (let i = 0; i < N.length; i++) N[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  const at = (x, y) => N[((y % wrap + wrap) % wrap) * wrap + (x % wrap + wrap) % wrap], e = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = e(x - i), v = e(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
}
// a picture painted point by point: paint(x, y) -> [r, g, b] in 0..255
export function pixels(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const p = paint(x, y); d.data[i] = p[0]; d.data[i + 1] = p[1]; d.data[i + 2] = p[2]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c;
}
export function picture(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; return t; }
