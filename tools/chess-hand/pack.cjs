// Packs the bare hand under Chess With Old Tock's gloves into chess/lib/hand.js.
//   npm pack @webxr-input-profiles/assets   (MIT, version 1.0.20), unpack it, then from the repo root:
//   node tools/chess-hand/pack.cjs <package>/dist/profiles/generic-hand/right.glb
// The model is the headset's own hand shape with its 25 joints, so the gloves bend where real fingers do. Only the right
// hand is kept: the left is its mirror image (glove.js). Its skin comes rather lumpy, so it is smoothed here first.
const fs = require('fs'), path = require('path');
const b = fs.readFileSync(process.argv[2]), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
const read = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = { 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array }[a.componentType], size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]; if (v.byteStride && v.byteStride !== size * T.BYTES_PER_ELEMENT) throw Error('interleaved'); const at = (v.byteOffset || 0) + (a.byteOffset || 0); return new T(new Uint8Array(bin.subarray(at, at + a.count * size * T.BYTES_PER_ELEMENT)).buffer); };
const P = J.meshes[0].primitives[0], A = P.attributes, pack = (arr, T, k) => Buffer.from(T.from(arr, x => Math.round(x * k)).buffer).toString('base64');
const pos = read(A.POSITION), nor = read(A.NORMAL), tri = read(P.indices), joint = read(A.JOINTS_0), weight = read(A.WEIGHTS_0), n3 = pos.length / 3;
// points in the same place are one point (the picture's seams split them); smooth in and back out again, so it keeps its size
const ids = new Map(), of = Array.from({ length: n3 }, (_, i) => { const k = [0, 1, 2].map(c => Math.round(pos[i * 3 + c] * 1e5)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }), N = ids.size, V = Array.from({ length: N }, () => []), W = Array.from({ length: N }, () => new Float64Array(25)), near = Array.from({ length: N }, () => new Set());
of.forEach((v, i) => { V[v] = [...pos.slice(i * 3, i * 3 + 3)]; W[v].fill(0); for (let k = 0; k < 4; k++) W[v][joint[i * 4 + k]] += weight[i * 4 + k]; });
for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = of[tri[i + k]], b = of[tri[i + (k + 1) % 3]]; near[a].add(b); near[b].add(a); }
const ease = (X, f) => X.map((v, i) => { const m = v.map(() => 0); for (const q of near[i]) X[q].forEach((x, c) => { m[c] += x / near[i].size; }); return v.map((x, c) => x + (m[c] - x) * f); });
let X = V, Y = W; for (let r = 0; r < 14; r++) X = ease(ease(X, 0.5), -0.52); for (let r = 0; r < 3; r++) Y = ease(Y, 0.5);
const M = X.map(() => [0, 0, 0]); for (let i = 0; i < tri.length; i += 3) { const t = [0, 1, 2].map(k => of[tri[i + k]]), [a, b, c] = t.map(q => X[q]), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of t) f.forEach((x, k) => { M[q][k] += x; }); }
of.forEach((v, i) => { const l = Math.hypot(...M[v]), top = [...Y[v]].map((w, b) => [w, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = top.reduce((s, t) => s + t[0], 0); for (let k = 0; k < 3; k++) { pos[i * 3 + k] = X[v][k]; nor[i * 3 + k] = M[v][k] / l; } let left = 255; top.forEach(([w, b], k) => { joint[i * 4 + k] = b; const q = k ? Math.round(w / sum * 255) : 0; weight[i * 4 + k] = q / 255; left -= q; }); weight[i * 4] = left / 255; });
// the picture's points settle the same way (its edges stay), so lines painted on it don't wobble
const uv = read(A.TEXCOORD_0), side = Array.from({ length: n3 }, () => new Set()), once = new Map(); for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = tri[i + k], b = tri[i + (k + 1) % 3], e = Math.min(a, b) + ',' + Math.max(a, b); side[a].add(b); side[b].add(a); once.set(e, (once.get(e) || 0) + 1); }
const edge = new Set([...once].filter(e => e[1] === 1).flatMap(e => e[0].split(',').map(Number))); for (let r = 0; r < 12; r++) { const was = uv.slice(); for (let i = 0; i < n3; i++) if (!edge.has(i)) for (const c of [0, 1]) uv[i * 2 + c] = [...side[i]].reduce((s, q) => s + was[q * 2 + c], 0) / side[i].size; }
const out = {
  names: J.skins[0].joints.map(i => J.nodes[i].name), unbind: [...read(J.skins[0].inverseBindMatrices)].map(x => +x.toFixed(6)),
  pos: pack(pos, Int16Array, 2e5), nor: pack(nor, Int8Array, 127), uv: pack(uv, Uint16Array, 65535),
  joint: pack(joint, Uint8Array, 1), weight: pack(weight, Uint8Array, 255), index: pack(tri, Uint16Array, 1),
};
fs.writeFileSync(path.join(__dirname, '../../chess/lib/hand.js'), `// The hand under the gloves: "generic-hand" from @webxr-input-profiles/assets 1.0.20 (MIT, see hand.LICENSE.txt).\n// Made by tools/chess-hand/pack.cjs: don't edit by hand. Read by ../hands.js.\nexport const HAND = ${JSON.stringify(out)};\n`);
