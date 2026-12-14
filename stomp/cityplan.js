// Kaiju Stomp city plan: what makes the city less of a grid.
//   planCity()       decides the layout: districts (downtown, old town, suburb), a river with bridges that
//                    runs north to south into the harbor, two diagonal avenues off the spawn plaza, a curving
//                    elevated highway, parks, a town square, and power plant yards with pylon lines.
//   createCityPlan() draws all of that (instanced meshes, no lights) and lets you smash it:
//                    knock over the statue, burst the fountain, break bridges and highway decks,
//                    topple pylons, blow up transformers and crack pipes that spark and steam.
// main.js still builds the block buildings; it asks the plan what goes in each grid cell.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export const RIVER_W = 0.42;     // water width in metres (a block is 0.11)
export const DECK_H = 0.32;      // highway deck height: about three floors

// ---------------------------------------------------------------- layout
export function planCity(level, N, CELL, cityHalf, R) {
  const LOT = CELL * (1 - 60 / 256);
  const mid = (N - 1) / 2;
  const cc = (g) => -cityHalf + (g + 0.5) * CELL;   // cell centre
  const line = (k) => -cityHalf + k * CELL;          // road line
  const cells = [];
  const at = (gx, gz) => (gx >= 0 && gz >= 0 && gx < N && gz < N) ? cells[gx * N + gz] : null;
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));

  // neighbourhoods: glass downtown in the middle, then three wedges around it
  const a0 = R() * Math.PI * 2;
  for (let gx = 0; gx < N; gx++) for (let gz = 0; gz < N; gz++) {
    const x = cc(gx), z = cc(gz), d = Math.hypot(x, z);
    let district = 'mixed';
    if (d < cityHalf * 0.42) district = 'downtown';
    else {
      const ang = ((Math.atan2(z, x) - a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      district = ang < 1.75 ? 'oldtown' : ang < 2.85 ? 'suburb' : 'mixed';
    }
    cells[gx * N + gz] = { gx, gz, x, z, d, district, kind: d < 1.1 ? 'plaza' : 'build' };
  }

  // river: a chain of cells from the north edge to the south edge (the harbor), jogging sideways now and then
  const side = R() < 0.5 ? -1 : 1;
  const lo = side < 0 ? 1 : mid + 3, hi = side < 0 ? mid - 3 : N - 2;
  let col = ri(lo, hi), lastJog = -2;
  const path = [];
  for (let row = 0; row < N; row++) {
    path.push([col, row]);
    if (row > 0 && row < N - 2 && lastJog < row - 1 && R() < 0.45) {
      let nc = col + (R() < 0.5 ? -1 : 1); if (nc < lo || nc > hi) nc = col - (nc - col);
      if (nc >= lo && nc <= hi) { col = nc; path.push([col, row]); lastJog = row; }
    }
  }
  for (const [gx, gz] of path) { const c = at(gx, gz); c.kind = 'river'; }
  const ctrl = [new THREE.Vector3(cc(path[0][0]), 0, -cityHalf - 0.25)];
  for (const [gx, gz] of path) ctrl.push(new THREE.Vector3(cc(gx), 0, cc(gz)));
  ctrl.push(new THREE.Vector3(cc(path[path.length - 1][0]), 0, cityHalf + 0.25));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const nS = Math.max(60, Math.round(curve.getLength() / 0.05));
  const pts = curve.getSpacedPoints(nS).map(v => [v.x, v.z]);
  // trim so pts[0] sits right on the north edge (the countryside river carries on from there)
  while (pts.length > 2 && pts[1][1] <= -cityHalf) pts.shift();
  pts[0] = [pts[0][0], -cityHalf];
  const river = { cells: path, pts, width: RIVER_W, side };
  const distToRiver = (x, z) => {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if (Math.min(az, bz) > z + 0.6 || Math.max(az, bz) < z - 0.6) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  const isWater = (x, z) => Math.abs(x) <= cityHalf + 0.3 && Math.abs(z) <= cityHalf + 0.3 && distToRiver(x, z) < RIVER_W / 2;

  // bridges wherever a road line crosses the water
  const bridges = [];
  for (let k = 0; k <= N; k++) { // east-west roads (cars drive along x)
    const z = line(k);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if ((az - z) * (bz - z) <= 0 && az !== bz) {
        const t = (z - az) / (bz - az), x = ax + (bx - ax) * t;
        const sinA = Math.abs(bz - az) / Math.hypot(bx - ax, bz - az);
        bridges.push({ x, z, axis: 0, len: RIVER_W / Math.max(0.5, sinA) + 0.16 });
        break;
      }
    }
  }
  for (let k = 0; k <= N; k++) { // north-south roads crossed where the river jogs sideways
    const x = line(k);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if ((ax - x) * (bx - x) < 0) {
        const t = (x - ax) / (bx - ax), z = az + (bz - az) * t;
        if (Math.abs(z) > cityHalf) continue;
        const sinA = Math.abs(bx - ax) / Math.hypot(bx - ax, bz - az);
        bridges.push({ x, z, axis: 1, len: RIVER_W / Math.max(0.5, sinA) + 0.16 });
      }
    }
  }

  // town square with the fountain and statue, on the side away from the river
  const sq = at(mid - 2 * side, mid); sq.kind = 'square';
  const square = { gx: sq.gx, gz: sq.gz, x: sq.x, z: sq.z };

  // two diagonal avenues heading out from the corners of the spawn plaza
  const L = N >= 15 ? 4 : 3;
  const cands = [];
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const sx = mid + (dx > 0 ? 1 : 0), sz = mid + (dz > 0 ? 1 : 0);
    const list = [];
    for (let i = 0; i < L; i++) list.push([sx + (dx > 0 ? i : -i - 1), sz + (dz > 0 ? i : -i - 1)]);
    if (list.every(([gx, gz]) => at(gx, gz)?.kind === 'build' && gx > 0 && gz > 0 && gx < N - 1 && gz < N - 1)) {
      cands.push({ dir: [dx, dz], cells: list, p0: [line(sx), line(sz)], p1: [line(sx + dx * L), line(sz + dz * L)] });
    }
  }
  for (let i = cands.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [cands[i], cands[j]] = [cands[j], cands[i]]; }
  const avenues = cands.slice(0, 2);
  avenues.forEach((av, ai) => {
    av.i = ai; av.len = Math.hypot(av.p1[0] - av.p0[0], av.p1[1] - av.p0[1]);
    for (const [gx, gz] of av.cells) { const c = at(gx, gz); c.kind = 'avenue'; c.avenue = av; }
  });

  // a curving highway on pillars around one northern corner, on the dry side of the river
  const oc = [-side * cityHalf, -cityHalf];
  const orad = THREE.MathUtils.clamp(cityHalf * 0.48, 2.2, 3.2);
  const overpass = { cx: oc[0], cz: oc[1], r: orad, a0: side < 0 ? Math.PI / 2 : 0, h: DECK_H };
  // angle range: from the north edge to the side edge, the quarter that lies inside the city
  overpass.a0 = side > 0 ? 0 : Math.PI / 2; overpass.a1 = overpass.a0 + Math.PI / 2;
  if (side < 0) { overpass.a0 = Math.PI / 2; overpass.a1 = Math.PI; }
  for (const c of cells) {
    const dd = Math.hypot(c.x - oc[0], c.z - oc[1]);
    if (Math.abs(dd - orad) < CELL * 0.62 && c.kind === 'build') c.kind = 'under';
  }

  // power plants, each with a fenced yard next door and a pylon line heading into town
  const plants = [];
  const nPlants = 2 + (level > 2 ? 1 : 0);
  const pool = cells.filter(c => c.kind === 'build' && c.district === 'mixed' && c.d > 2.2);
  for (let tries = 0; tries < 60 && plants.length < nPlants && pool.length; tries++) {
    const c = pool[(R() * pool.length) | 0];
    if (c.kind !== 'build') continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ox, oz]) => at(c.gx + ox, c.gz + oz)).filter(n => n && n.kind === 'build' && n.district !== 'downtown');
    if (!nb.length || plants.some(p => Math.hypot(p.x - c.x, p.z - c.z) < CELL * 2.5)) continue;
    // prefer the yard on the side towards the middle of town
    nb.sort((a, b) => a.d - b.d);
    const y = nb[0];
    c.kind = 'plant'; y.kind = 'yard';
    const plant = { gx: c.gx, gz: c.gz, x: c.x, z: c.z, yard: { gx: y.gx, gz: y.gz, x: y.x, z: y.z }, pylons: [] };
    c.plant = plant; y.plant = plant;
    // pylons: mid-block along the road beside the yard, marching towards the centre
    const alongX = Math.abs(y.x) > Math.abs(y.z);
    const dirStep = alongX ? -Math.sign(y.x) : -Math.sign(y.z);
    const roadK = alongX ? y.gz + (y.z < 0 ? 1 : 0) : y.gx + (y.x < 0 ? 1 : 0);
    const off = (alongX ? (y.z < 0 ? -1 : 1) : (y.x < 0 ? -1 : 1)) * -0.088; // on the sidewalk, on the yard's side
    for (let i = 0; i < 5; i++) {
      const g = (alongX ? y.gx : y.gz) + i * dirStep;
      if (g < 0 || g >= N) break;
      const along = cc(g), across = line(roadK) + off;
      const px = alongX ? along : across, pz = alongX ? across : along;
      if (Math.hypot(px, pz) < cityHalf * 0.3) break;
      if (isWater(px, pz)) continue;
      plant.pylons.push({ x: px, z: pz, yaw: alongX ? 0 : Math.PI / 2 });
    }
    plants.push(plant);
  }

  // parks: lawns, a pond, paths, benches and round trees
  const parks = [];
  const parkPool = cells.filter(c => c.kind === 'build' && c.d > 1.6);
  const nParks = N >= 15 ? 3 : 2;
  for (let tries = 0; tries < 40 && parks.length < nParks && parkPool.length; tries++) {
    const c = parkPool[(R() * parkPool.length) | 0];
    if (c.kind !== 'build' || parks.some(p => Math.hypot(p.x - c.x, p.z - c.z) < CELL * 2.2)) continue;
    c.kind = 'park';
    const q = LOT / 2;
    const pondA = R() * Math.PI * 2;
    const pond = { x: c.x + Math.cos(pondA) * q * 0.38, z: c.z + Math.sin(pondA) * q * 0.38, rx: 0.12 + R() * 0.04, rz: 0.09 + R() * 0.04 };
    const trees = [];
    for (let k = 0; k < 40 && trees.length < 7; k++) {
      const x = c.x + (R() - 0.5) * LOT * 0.86, z = c.z + (R() - 0.5) * LOT * 0.86;
      if (Math.hypot((x - pond.x) / (pond.rx + 0.06), (z - pond.z) / (pond.rz + 0.06)) < 1) continue;
      if (Math.abs(x - c.x) < 0.04 || Math.abs(z - c.z) < 0.04) continue; // keep off the paths
      if (trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 0.09)) continue;
      trees.push([x, z, 0.8 + R() * 0.5]);
    }
    parks.push({ gx: c.gx, gz: c.gz, x: c.x, z: c.z, pond, trees });
  }

  return {
    N, CELL, LOT, cityHalf, mid, cells, at, river, bridges, square, avenues, overpass, plants, parks, isWater,
    districtAt(x, z) { const c = at(Math.floor((x + cityHalf) / CELL), Math.floor((z + cityHalf) / CELL)); return c ? c.district : 'mixed'; },
  };
}

// ---------------------------------------------------------------- helpers
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function mergeColored(parts) { // [geometry, hex] pairs -> one geometry with vertex colours
  const geos = parts.map(([g]) => g.index ? g.toNonIndexed() : g);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const arr = new Float32Array(geos.reduce((a, g) => a + g.attributes[name].array.length, 0));
    let o = 0; for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  const col = [];
  geos.forEach((g, i) => { _c.set(parts[i][1]); for (let k = 0; k < g.attributes.position.count; k++) col.push(_c.r, _c.g, _c.b); });
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const lam = (o = {}) => new THREE.MeshLambertMaterial(o);
function inst(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
  for (let i = 0; i < m.count; i++) m.setMatrixAt(i, ZERO);
  return m;
}
function setInst(mesh, i, x, y, z, yaw, sx, sy, sz) {
  _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}

// ---------------------------------------------------------------- textures
const paveTex = canvasTex(128, 128, (g, w) => { // square paving slabs (downtown)
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 2;
  for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
});
const cobbleTex = canvasTex(128, 128, (g, w) => { // cobbles (old town, town square)
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < w; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < w; x += 16) { g.beginPath(); g.roundRect(x + 1.5, y + 1.5, 13, 13, 4); g.fill(); }
});
const parkTex = canvasTex(128, 128, (g, w) => { // parking lot stripes (under the highway)
  g.fillStyle = '#464a52'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#f5f5f5'; g.lineWidth = 3;
  for (let x = 8; x < w; x += 20) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, 44); g.stroke(); g.beginPath(); g.moveTo(x, w - 6); g.lineTo(x, w - 44); g.stroke(); }
  g.strokeStyle = '#ffd54f'; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(0, w / 2); g.lineTo(w, w / 2); g.stroke();
});
const gravelTex = canvasTex(128, 128, (g, w) => { // power plant yard
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
});
const avenueTex = canvasTex(64, 512, (g, w, h) => { // a diagonal avenue: kerbs, asphalt, dashed centre line
  g.fillStyle = '#bdb5a6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#4b5059'; g.fillRect(9, 0, w - 18, h);
  g.fillStyle = '#ffd54f';
  for (let y = 4; y < h; y += 40) g.fillRect(w / 2 - 1.5, y, 3, 22);
});
for (const [t, r] of [[paveTex, 2], [cobbleTex, 3], [gravelTex, 2]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); }
const pathTex = canvasTex(32, 32, (g, w) => { g.fillStyle = '#e8d5a8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(120,90,50,0.15)'; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } });

// ---------------------------------------------------------------- props
const benchGeo = mergeColored([
  [new THREE.BoxGeometry(0.06, 0.006, 0.02).translate(0, 0.016, 0), 0xa1683c],
  [new THREE.BoxGeometry(0.06, 0.016, 0.005).translate(0, 0.027, -0.009), 0xa1683c],
  [new THREE.BoxGeometry(0.004, 0.016, 0.018).translate(-0.026, 0.008, 0), 0x37474f],
  [new THREE.BoxGeometry(0.004, 0.016, 0.018).translate(0.026, 0.008, 0), 0x37474f],
]);
const transformerGeo = mergeColored([ // a chunky transformer: tank, cooling fins, three insulators
  [new THREE.BoxGeometry(0.08, 0.07, 0.05).translate(0, 0.035, 0), 0x7c9a7e],
  [new THREE.BoxGeometry(0.09, 0.05, 0.012).translate(0, 0.03, 0.03), 0x5d7a60],
  [new THREE.BoxGeometry(0.09, 0.05, 0.012).translate(0, 0.03, -0.03), 0x5d7a60],
  ...[-0.025, 0, 0.025].map(x => [new THREE.CylinderGeometry(0.006, 0.009, 0.035, 6).translate(x, 0.087, 0), 0xd7ccc8]),
  ...[-0.025, 0, 0.025].map(x => [new THREE.CylinderGeometry(0.011, 0.011, 0.004, 8).translate(x, 0.098, 0), 0x8d6e63]),
]);
const turbineGeo = mergeColored([ // generator housing on a plinth
  [new THREE.BoxGeometry(0.1, 0.02, 0.07).translate(0, 0.01, 0), 0x78909c],
  [new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12).rotateZ(Math.PI / 2).translate(0, 0.05, 0), 0xeceff1],
  [new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12).rotateZ(Math.PI / 2).translate(0.055, 0.05, 0), 0x546e7a],
]);
const turbineGlowGeo = (() => { // glowing bands around the housing
  const a = new THREE.CylinderGeometry(0.033, 0.033, 0.008, 12).rotateZ(Math.PI / 2);
  const parts = [-0.03, -0.01, 0.01, 0.03].map(x => a.clone().translate(x, 0.05, 0).toNonIndexed());
  const out = new THREE.BufferGeometry(); const arr = new Float32Array(parts.reduce((s, g) => s + g.attributes.position.array.length, 0));
  let o = 0; for (const g of parts) { arr.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  out.setAttribute('position', new THREE.BufferAttribute(arr, 3)); return out;
})();
const fanGeo = mergeColored([
  [new THREE.BoxGeometry(0.004, 0.06, 0.012), 0xffca28],
  [new THREE.BoxGeometry(0.004, 0.012, 0.06), 0xffca28],
]);
const pylonGeo = (() => { // a lattice tower: four leaning legs, cross bracing and three cross-arms
  const H = 0.42, B = 0.022, T = 0.008, parts = [];
  const leg = (sx, sz) => {
    const g = new THREE.BoxGeometry(0.005, H, 0.005).translate(0, H / 2, 0);
    const lean = (B - T) / H;
    g.applyMatrix4(new THREE.Matrix4().set(1, -sx * lean, 0, sx * B, 0, 1, 0, 0, 0, -sz * lean, 1, sz * B, 0, 0, 0, 1));
    return g;
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([leg(sx, sz), 0x90a4ae]);
  for (let k = 1; k < 6; k++) { // horizontal braces
    const y = k * H / 6.5, w = 2 * (B - (B - T) * y / H);
    parts.push([new THREE.BoxGeometry(w, 0.003, 0.003).translate(0, y, w / 2), 0x90a4ae], [new THREE.BoxGeometry(w, 0.003, 0.003).translate(0, y, -w / 2), 0x90a4ae]);
    parts.push([new THREE.BoxGeometry(0.003, 0.003, w).translate(w / 2, y, 0), 0x90a4ae], [new THREE.BoxGeometry(0.003, 0.003, w).translate(-w / 2, y, 0), 0x90a4ae]);
  }
  for (const [y, w] of [[0.3, 0.07], [0.35, 0.08], [0.4, 0.06]]) parts.push([new THREE.BoxGeometry(0.005, 0.005, w).translate(0, y, 0), 0x78909c]);
  for (const [y, w] of [[0.3, 0.07], [0.35, 0.08], [0.4, 0.06]]) for (const s of [-1, 1]) parts.push([new THREE.CylinderGeometry(0.003, 0.003, 0.012, 5).translate(0, y - 0.008, s * w / 2), 0xd7ccc8]);
  return mergeColored(parts);
})();
const PYLON_ARMS = [[0.3, 0.035], [0.35, 0.04], [0.4, 0.03]]; // wire attach points: height, half width
const deckGeo = mergeColored([ // one highway deck segment (origin at its centre, length along z)
  [new THREE.BoxGeometry(0.16, 0.025, 1).translate(0, -0.0125, 0), 0x9e9e9e],
  [new THREE.BoxGeometry(0.14, 0.002, 1).translate(0, 0.001, 0), 0x545a63],
  [new THREE.BoxGeometry(0.008, 0.016, 1).translate(0.076, 0.008, 0), 0xe0e0e0],
  [new THREE.BoxGeometry(0.008, 0.016, 1).translate(-0.076, 0.008, 0), 0xe0e0e0],
  [new THREE.BoxGeometry(0.004, 0.0025, 0.4).translate(0, 0.002, 0), 0xffd54f],
]);
const pillarGeo = mergeColored([
  [new THREE.CylinderGeometry(0.022, 0.028, 1, 8).translate(0, 0.5, 0), 0xbdbdbd],
  [new THREE.BoxGeometry(0.12, 0.03, 0.05).translate(0, 0.985, 0), 0xa8a8a8],
]);
const hwyCarGeo = mergeColored([
  [new THREE.BoxGeometry(0.036, 0.018, 0.07).translate(0, 0.017, 0), 0xffffff],
  [new THREE.BoxGeometry(0.03, 0.016, 0.034).translate(0, 0.034, 0.004), 0xcfe8ff],
  [new THREE.BoxGeometry(0.04, 0.014, 0.05).translate(0, 0.008, 0), 0x263238],
]);
const BRONZE = 0xb5874f, BRONZE_D = 0x8a6338;
const statueGeo = mergeColored([ // a bronze town founder in a top hat, pointing the way
  [new THREE.BoxGeometry(0.012, 0.05, 0.014).translate(-0.009, 0.025, 0), BRONZE_D],   // legs
  [new THREE.BoxGeometry(0.012, 0.05, 0.014).translate(0.009, 0.025, 0), BRONZE_D],
  [new THREE.BoxGeometry(0.038, 0.05, 0.024).translate(0, 0.074, 0), BRONZE],         // coat
  [new THREE.BoxGeometry(0.04, 0.012, 0.026).translate(0, 0.052, 0.002), BRONZE_D],   // coat tails
  [new THREE.SphereGeometry(0.015, 8, 6).translate(0, 0.112, 0), BRONZE],             // head
  [new THREE.CylinderGeometry(0.021, 0.021, 0.003, 10).translate(0, 0.124, 0), BRONZE_D], // hat brim
  [new THREE.CylinderGeometry(0.012, 0.013, 0.024, 10).translate(0, 0.137, 0), BRONZE_D], // top hat
  [new THREE.BoxGeometry(0.008, 0.008, 0.045).translate(0.022, 0.09, 0.02), BRONZE],  // pointing arm
  [new THREE.BoxGeometry(0.008, 0.035, 0.008).translate(-0.024, 0.07, 0.004), BRONZE], // other arm
  [new THREE.CylinderGeometry(0.0025, 0.0025, 0.06, 5).translate(-0.026, 0.03, 0.006), BRONZE_D], // cane
]);
const pedestalGeo = mergeColored([
  [new THREE.BoxGeometry(0.075, 0.012, 0.075).translate(0, 0.006, 0), 0xcfc6b8],
  [new THREE.BoxGeometry(0.06, 0.05, 0.06).translate(0, 0.037, 0), 0xe6dccb],
  [new THREE.BoxGeometry(0.07, 0.01, 0.07).translate(0, 0.067, 0), 0xcfc6b8],
]);
const basinGeo = mergeColored([
  [new THREE.LatheGeometry([new THREE.Vector2(0.16, 0), new THREE.Vector2(0.17, 0.004), new THREE.Vector2(0.17, 0.03), new THREE.Vector2(0.155, 0.032), new THREE.Vector2(0.155, 0.01), new THREE.Vector2(0.001, 0.01)], 20), 0xe6dccb],
  [new THREE.CylinderGeometry(0.018, 0.024, 0.07, 10).translate(0, 0.045, 0), 0xe6dccb],
  [new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.07), new THREE.Vector2(0.06, 0.075), new THREE.Vector2(0.065, 0.09), new THREE.Vector2(0.055, 0.088), new THREE.Vector2(0.001, 0.08)], 14), 0xd7ccc8],
]);

// ---------------------------------------------------------------- the drawn + smashable city plan
// api: { group, score(pos, pts, word), sound(name), flash(pos, color, size, life), streak(...), puff(x,y,z,size,n,color),
//        debris(x,y,z,vx,vy,vz,size,life,color), steam(x,y,z,vx,vy,vz,size,life), night: { value }, plantYardDown(b), buzz?(intensity, ms) }
export function createCityPlan(api) {
  const root = new THREE.Group(); api.group.add(root);
  let plan = null, meshes = [];
  const targets = [];       // smashable things: { x, y, z, r, h, alive, hit(dir, how) }
  const fallers = [];       // things tipping over or dropping: { mesh, i, p, yaw, axis, ang, vel, kind, s, done }
  const sprays = [];        // steaming pipes, geysers, live wire ends: { x, y, z, t, kind }
  let deck = null, hwyCars = [], hwy = null, wires = null, wireSpans = [], fans = [], glowMesh = null, fanMesh = null, statue = null, fountain = null, riverMat = null, pondMat = null;
  let splashCD = 0, wadeT = 0, boxMesh = null;
  const bridges = [];

  const waterUniforms = { uTime: { value: 0 }, uNight: api.night || { value: 0 } };
  function makeWaterMat(flow) {
    return new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = vec4(position, 1.);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime, uNight; varying vec2 vUv; varying vec3 vW;
        void main(){
          float flow = ${flow ? '1.0' : '0.0'};
          vec2 p = flow > 0.5 ? vec2(vUv.x * 6.0, vUv.y * 9.0 - uTime * 1.4) : vW.xz * 22.0 + vec2(uTime * 0.6, uTime * 0.4);
          float w = sin(p.y * 1.7 + sin(p.x * 1.3) * 1.5) * 0.5 + 0.5;
          float w2 = sin(p.y * 3.1 - p.x * 2.0 + uTime) * 0.5 + 0.5;
          vec3 deep = vec3(0.13, 0.55, 0.85), light = vec3(0.45, 0.82, 0.98);
          vec3 col = mix(deep, light, w * 0.45 + w2 * 0.25);
          float edge = flow > 0.5 ? smoothstep(0.38, 0.5, abs(vUv.x - 0.5)) : 0.0;
          col = mix(col, vec3(0.92, 0.98, 1.0), edge * 0.7);
          col += smoothstep(0.92, 1.0, w * w2) * 0.25;
          col *= 1.0 - uNight * 0.45;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }
  riverMat = makeWaterMat(true); pondMat = makeWaterMat(false);

  function add(m) { root.add(m); meshes.push(m); return m; }
  function clear() {
    for (const m of meshes) { root.remove(m); if (m.isInstancedMesh) m.dispose(); m.geometry?.dispose?.(); }
    meshes = []; targets.length = 0; fallers.length = 0; sprays.length = 0; bridges.length = 0;
    hwyCars = []; hwy = null; wires = null; wireSpans = []; fans = []; statue = null; fountain = null;
  }
  const target = (o) => { o.alive = true; targets.push(o); return o; };

  // ------------------------------------------------ build
  function build(p) {
    clear(); plan = p;
    const { N, CELL, LOT, cityHalf, cells } = p;
    const R = Math.random;

    // ground overlays per lot: paving, cobbles, parking, gravel, lawn
    const kinds = { pave: [], cobble: [], park: [], gravel: [], lawn: [] };
    const PAVE_COL = { downtown: 0xc9ced6, oldtown: 0xd8b48a, mixed: 0xcfc8bb };
    for (const c of cells) {
      if (c.kind === 'river' || c.kind === 'park') kinds.lawn.push([c.x, c.z, LOT, LOT, 0x7cc06a]);
      else if (c.kind === 'square') kinds.cobble.push([c.x, c.z, LOT, LOT, 0xe2cfa8]);
      else if (c.kind === 'under') kinds.park.push([c.x, c.z, LOT, LOT, 0xffffff]);
      else if (c.kind === 'yard' || c.kind === 'plant') kinds.gravel.push([c.x, c.z, LOT, LOT, 0xb7b1a5]);
      else if (c.kind === 'plaza') continue;
      else if (c.district === 'suburb') kinds.lawn.push([c.x, c.z, LOT, LOT, 0x93cf73]);
      else if (c.district === 'oldtown') kinds.cobble.push([c.x, c.z, LOT, LOT, PAVE_COL.oldtown]);
      else if (c.district === 'downtown') kinds.pave.push([c.x, c.z, LOT, LOT, PAVE_COL.downtown]);
    }
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const texOf = { pave: paveTex, cobble: cobbleTex, park: parkTex, gravel: gravelTex, lawn: null };
    for (const [k, list] of Object.entries(kinds)) {
      const m = add(inst(plane, lam({ map: texOf[k] || null }), list.length));
      list.forEach(([x, z, w, d, col], i) => { setInst(m, i, x, 0.0032, z, 0, w, 1, d); m.setColorAt(i, _c.set(col).offsetHSL(0, 0, (R() - 0.5) * 0.03)); });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // every plain box (hedges, bridge decks and rails, fences) goes into one instanced mesh: one draw call
    const boxes = [];
    const box = (x, y, z, sx, sy, sz, color) => boxes.push([x, y, z, sx, sy, sz, color]) - 1;
    // suburb hedges: a low hedge round three sides of each house lot
    const hedges = [];
    for (const c of cells) if (c.kind === 'build' && c.district === 'suburb') {
      const q = LOT / 2 - 0.01;
      hedges.push([c.x, c.z - q, LOT * 0.98, 0.016], [c.x - q, c.z, 0.016, LOT * 0.98], [c.x + q, c.z, 0.016, LOT * 0.98]);
      hedges.push([c.x, c.z, LOT * 0.9, 0.012], [c.x, c.z, 0.012, LOT * 0.9]); // between the four yards
    }
    for (const [x, z, w, d] of hedges) box(x, 0.012, z, w, 0.018, d, 0x4f9a45);

    // river: banks + flowing water ribbon, extended into the harbor in the south
    const rpts = p.river.pts.map(([x, z]) => [x, z]);
    const last = rpts[rpts.length - 1];
    const harborZ = (api.harborZ0 ?? cityHalf + 0.95) + 0.12;
    for (let z = last[1] + 0.05; z <= harborZ; z += 0.05) rpts.push([last[0], z]);
    rpts.unshift([rpts[0][0], rpts[0][1] - 0.04]);
    const ribbon = (half, y, uvs) => {
      const pos = [], uv = [], idx = []; let acc = 0;
      for (let i = 0; i < rpts.length; i++) {
        const a = rpts[Math.max(0, i - 1)], b = rpts[Math.min(rpts.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        if (i > 0) acc += Math.hypot(rpts[i][0] - rpts[i - 1][0], rpts[i][1] - rpts[i - 1][1]);
        const [x, z] = rpts[i];
        pos.push(x - tz * half, y, z + tx * half, x + tz * half, y, z - tx * half);
        uv.push(0, acc / 0.4, 1, acc / 0.4);
        if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    add(new THREE.Mesh(ribbon(RIVER_W / 2 + 0.035, 0.0038, false), lam({ color: 0xc9b48c })));
    const water = add(new THREE.Mesh(ribbon(RIVER_W / 2, 0.0046, true), riverMat));
    water.renderOrder = -1;

    // bridges: a stone deck with railings and a pier in the water
    p.bridges.forEach((b, i) => {
      const L = b.len, W = 0.15;
      const ex = b.axis === 0 ? L : W, ez = b.axis === 0 ? W : L;
      const parts = [box(b.x, 0.002, b.z, ex, 0.02, ez, 0xbcaaa4), box(b.x, 0.0122, b.z, b.axis === 0 ? L : W - 0.02, 0.001, b.axis === 0 ? W - 0.02 : L, 0x4b5059)];
      for (const s of [-1, 1]) {
        const rx = b.axis === 0 ? b.x : b.x + s * W / 2, rz = b.axis === 0 ? b.z + s * W / 2 : b.z;
        parts.push(box(rx, 0.022, rz, b.axis === 0 ? L : 0.008, 0.02, b.axis === 0 ? 0.008 : L, 0xf5f5f5));
      }
      const br = { ...b, i, broken: false, W, deckY: 0.0128, parts };
      bridges.push(br);
      target({ kind: 'bridge', x: b.x, y: 0, z: b.z, r: Math.min(L, 0.3) / 2, h: 0.04, br, hit(dir) { breakBridge(br); } });
    });

    // diagonal avenues
    const avCells = p.avenues.flatMap(av => av.cells.map(c => [c, av]));
    const avMesh = add(inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lam({ map: avenueTex }), avCells.length));
    avCells.forEach(([[gx, gz], av], i) => {
      const x = -cityHalf + (gx + 0.5) * CELL, z = -cityHalf + (gz + 0.5) * CELL;
      const yaw = Math.atan2(av.dir[0], av.dir[1]);
      setInst(avMesh, i, x, 0.0036, z, yaw, 0.15, 1, CELL * Math.SQRT2 + 0.02);
    });

    // parks: pond, crossing paths, benches (round trees come from main.js so they can be knocked down)
    const pondM = add(inst(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), pondMat, p.parks.length));
    const pondRim = add(inst(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), lam({ color: 0xc9b48c }), p.parks.length));
    const paths = add(inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lam({ map: pathTex }), p.parks.length * 2 + 4));
    const benchM = add(inst(benchGeo, lam({ vertexColors: true }), p.parks.length * 4 + 6));
    let bi = 0, pi = 0;
    p.parks.forEach((pk, i) => {
      setInst(pondRim, i, pk.pond.x, 0.0038, pk.pond.z, 0, pk.pond.rx + 0.015, 1, pk.pond.rz + 0.015);
      setInst(pondM, i, pk.pond.x, 0.0044, pk.pond.z, 0, pk.pond.rx, 1, pk.pond.rz);
      setInst(paths, pi++, pk.x, 0.0036, pk.z, 0, LOT, 1, 0.045);
      setInst(paths, pi++, pk.x, 0.0037, pk.z, 0, 0.045, 1, LOT);
      for (const [ox, oz, yaw] of [[0.07, 0.04, 0], [-0.13, -0.04, Math.PI], [0.04, -0.12, Math.PI / 2], [-0.04, 0.13, -Math.PI / 2]]) {
        const bx = pk.x + ox, bz = pk.z + oz;
        if (Math.hypot((bx - pk.pond.x) / (pk.pond.rx + 0.03), (bz - pk.pond.z) / (pk.pond.rz + 0.03)) < 1) continue;
        addBench(benchM, bi++, bx, bz, yaw);
      }
      target({ kind: 'pond', x: pk.pond.x, y: 0, z: pk.pond.z, r: Math.max(pk.pond.rx, pk.pond.rz), h: 0.03, soft: true, hit() { splash(this.x, this.z, 1); this.alive = true; } });
    });

    // town square: paved circle, fountain, statue, benches round the edge
    const sq = p.square;
    const sqDisc = add(new THREE.Mesh(new THREE.CircleGeometry(LOT * 0.47, 28).rotateX(-Math.PI / 2), lam({ color: 0xf0e2c4, map: cobbleTex })));
    sqDisc.position.set(sq.x, 0.0036, sq.z);
    const fx = sq.x, fz = sq.z + 0.1, stx = sq.x, stz = sq.z - 0.18;
    const basin = add(new THREE.Mesh(basinGeo, lam({ vertexColors: true })));
    basin.position.set(fx, 0, fz); basin.scale.setScalar(0.85);
    const fWater = add(new THREE.Mesh(new THREE.CircleGeometry(0.155 * 0.85, 20).rotateX(-Math.PI / 2), pondMat));
    fWater.position.set(fx, 0.026, fz);
    fountain = { x: fx, z: fz, broken: false, basin, water: fWater, t: 0 };
    target({ kind: 'fountain', x: fx, y: 0, z: fz, r: 0.13, h: 0.08, hit(dir) { breakFountain(dir); } });
    const ped = add(new THREE.Mesh(pedestalGeo, lam({ vertexColors: true })));
    ped.position.set(stx, 0, stz); ped.scale.setScalar(2);
    const stMesh = add(new THREE.Mesh(statueGeo, lam({ vertexColors: true, flatShading: true })));
    stMesh.scale.setScalar(2); stMesh.position.set(stx, 0.072 * 2, stz); stMesh.rotation.y = Math.atan2(-stx, -stz);
    statue = { mesh: stMesh, x: stx, z: stz, down: false, ang: 0, vel: 0, axis: new THREE.Vector3(1, 0, 0), q0: stMesh.quaternion.clone(), t: 0 };
    target({ kind: 'statue', x: stx, y: 0, z: stz, r: 0.07, h: 0.46, hit(dir) { toppleStatue(dir); } });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, r = LOT * 0.4; addBench(benchM, bi++, sq.x + Math.cos(a) * r, sq.z + Math.sin(a) * r, -a + Math.PI / 2); }
    benchM.count = Math.max(1, bi);

    // curving highway on pillars, ramping down to the edge roads at both ends
    const op = p.overpass, segLen = 0.22;
    const arcLen = op.r * (op.a1 - op.a0), nSeg = Math.round(arcLen / segLen);
    hwy = { ...op, nSeg, len: arcLen, segs: [] };
    deck = add(inst(deckGeo, lam({ vertexColors: true }), nSeg));
    const pillars = add(inst(pillarGeo, lam({ vertexColors: true }), nSeg));
    const ramp = 0.9; // metres of ramp at each end
    hwy.heightAt = (s) => op.h * Math.min(1, Math.min(s, arcLen - s) / ramp) ** 0.8;
    hwy.pointAt = (s, out) => { const a = op.a0 + s / op.r; return out.set(op.cx + Math.cos(a) * op.r, hwy.heightAt(s), op.cz + Math.sin(a) * op.r); };
    for (let k = 0; k < nSeg; k++) {
      const s0 = k * arcLen / nSeg, s1 = (k + 1) * arcLen / nSeg, sm = (s0 + s1) / 2;
      const a = op.a0 + sm / op.r;
      const x = op.cx + Math.cos(a) * op.r, z = op.cz + Math.sin(a) * op.r;
      const h0 = hwy.heightAt(s0), h1 = hwy.heightAt(s1), y = (h0 + h1) / 2;
      const yaw = Math.atan2(-Math.sin(a), Math.cos(a)); // tangent direction (local z along the arc)
      const pitch = Math.atan2(h1 - h0, s1 - s0);
      const seg = { k, x, y, z, yaw, pitch, len: (s1 - s0) * 1.02, s0, s1, alive: true, pillar: y > 0.08 };
      seg.q = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(_q2.setFromAxisAngle(_a.set(1, 0, 0), -pitch));
      writeSeg(seg);
      // a pillar under each high segment, unless it would stand in the river or on a road
      const onRoad = (v) => { const r = ((v + cityHalf) % CELL + CELL) % CELL; return r < 0.075 || r > CELL - 0.075; };
      if (seg.pillar && !p.isWater(x, z) && !(onRoad(x) || onRoad(z))) { setInst(pillars, k, x, 0, z, yaw, 1, y - 0.025, 1); seg.hasPillar = true; }
      hwy.segs.push(seg);
      target({ kind: 'deck', x, y: y - 0.04, z, r: 0.12, h: 0.07, seg, hit(dir) { dropSeg(seg, dir, pillars); } });
      if (seg.hasPillar) target({ kind: 'pillar', x, y: 0, z, r: 0.03, h: y - 0.04, seg, hit(dir) { dropSeg(seg, dir, pillars); } });
    }
    hwy.pillars = pillars;
    // a few cars on the highway, both directions
    const hc = add(inst(hwyCarGeo, lam({ vertexColors: true }), 8));
    hwy.carMesh = hc;
    const COLS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xffffff];
    for (let i = 0; i < 8; i++) {
      const c = { i, s: rnd(0.3, arcLen - 0.3), sign: i % 2 ? 1 : -1, speed: rnd(0.3, 0.45), state: 'drive', p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), t: 0 };
      hc.setColorAt(i, _c.set(COLS[i])); hwyCars.push(c);
    }
    hc.instanceColor.needsUpdate = true;

    // power plants: fence, transformers, glowing turbines, pipes and a pylon line
    const fencePosts = [], fenceRails = [], trans = [], turbs = [], pipeList = [], pyl = [];
    for (const pl of p.plants) {
      const Y = pl.yard;
      // fence round the yard, with a gate gap on the side facing the plant
      const q = LOT / 2 - 0.01;
      const gate = [Math.sign(pl.x - Y.x), Math.sign(pl.z - Y.z)];
      for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const isGate = sx === gate[0] && sz === gate[1];
        const cx = Y.x + sx * q, cz = Y.z + sz * q, alongX = sz !== 0;
        for (let t = -q; t <= q + 1e-6; t += q / 5) {
          if (isGate && Math.abs(t) < 0.08) continue;
          fencePosts.push([alongX ? cx + t : cx, alongX ? cz : cz + t]);
        }
        for (const half of isGate ? [-1, 1] : [0]) {
          const len = isGate ? q - 0.08 : 2 * q, mid = isGate ? half * (0.08 + len / 2) : 0;
          for (const y of [0.018, 0.04]) fenceRails.push([alongX ? cx + mid : cx, y, alongX ? cz : cz + mid, alongX ? len : 0.004, alongX ? 0.004 : len]);
        }
      }
      // three transformers in a row, two turbines, pipes from the plant to the turbines
      const ax = Math.abs(pl.x - Y.x) > 0.01; // plant is beside the yard along x
      const toP = ax ? Math.sign(pl.x - Y.x) : Math.sign(pl.z - Y.z);
      const yardInfo = { plant: pl, trans: [], down: false, turbs: [] };
      pl.info = yardInfo;
      for (let k = -1; k <= 1; k++) {
        const along = k * 0.15, back = -toP * 0.17;
        const x = ax ? Y.x + back : Y.x + along, z = ax ? Y.z + along : Y.z + back;
        const tr = { x, z, yaw: ax ? Math.PI / 2 : 0, i: trans.length, alive: true };
        trans.push(tr); yardInfo.trans.push(tr);
        target({ kind: 'transformer', x, y: 0, z, r: 0.05, h: 0.1, tr, hit(dir) { blowTransformer(tr, yardInfo); } });
      }
      for (let k = -1; k <= 1; k += 2) {
        const along = k * 0.13, fwd = toP * 0.08;
        const x = ax ? Y.x + fwd : Y.x + along, z = ax ? Y.z + along : Y.z + fwd;
        const tb = { x, z, yaw: ax ? 0 : Math.PI / 2, i: turbs.length, on: true, spin: 0 };
        turbs.push(tb); yardInfo.turbs.push(tb);
        target({ kind: 'turbine', x, y: 0, z, r: 0.06, h: 0.09, tb, hit(dir) { breakTurbine(tb); } });
        // pipe from the turbine across the gate to the plant, raised over the sidewalk
        const px0 = ax ? x : x, pz0 = ax ? z : z;
        const pEnd = ax ? [pl.x - toP * 0.2, z] : [x, pl.z - toP * 0.2];
        pipeList.push({ a: [px0, pz0], b: pEnd, y: 0.07 + (k > 0 ? 0.02 : 0) });
      }
    }
    for (const [x, z] of fencePosts) box(x, 0.025, z, 0.006, 0.05, 0.006, 0x9e9e9e);
    for (const [x, y, z, sx, sz] of fenceRails) box(x, y, z, sx, 0.003, sz, 0xbdbdbd);
    boxMesh = add(inst(new THREE.BoxGeometry(1, 1, 1), lam(), boxes.length));
    boxes.forEach(([x, y, z, sx, sy, sz, col], i) => { setInst(boxMesh, i, x, y, z, 0, sx, sy, sz); boxMesh.setColorAt(i, _c.set(col)); });
    if (boxMesh.instanceColor) boxMesh.instanceColor.needsUpdate = true;
    const transM = add(inst(transformerGeo, lam({ vertexColors: true, flatShading: true }), trans.length));
    trans.forEach(t => setInst(transM, t.i, t.x, 0, t.z, t.yaw, 1.3, 1.3, 1.3));
    hwy.transM = transM;
    const turbM = add(inst(turbineGeo, lam({ vertexColors: true }), turbs.length));
    glowMesh = add(inst(turbineGlowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), turbs.length));
    fanMesh = add(inst(fanGeo, lam({ vertexColors: true }), turbs.length));
    turbs.forEach(t => { setInst(turbM, t.i, t.x, 0, t.z, t.yaw, 1.3, 1.3, 1.3); setInst(glowMesh, t.i, t.x, 0, t.z, t.yaw, 1.3, 1.3, 1.3); glowMesh.setColorAt(t.i, _c.set(0x40c4ff)); });
    if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
    fans = turbs; hwy.turbM = turbM;
    const pipeM = add(inst(new THREE.CylinderGeometry(0.012, 0.012, 1, 8).rotateX(Math.PI / 2), lam({ color: 0xb0bec5 }), pipeList.length * 3));
    let pk = 0;
    for (const pp of pipeList) {
      const [ax0, az0] = pp.a, [bx, bz] = pp.b, len = Math.hypot(bx - ax0, bz - az0), yaw = Math.atan2(bx - ax0, bz - az0);
      setInst(pipeM, pk, (ax0 + bx) / 2, pp.y, (az0 + bz) / 2, yaw, 1, 1, len);
      const pipe = { i: pk++, burst: false };
      // legs holding the pipe up at each end
      for (const [lx, lz] of [[ax0, az0], [bx, bz]]) { // the pipe geometry lies along z, so stand it up for the legs
        _m.compose(_p.set(lx, pp.y / 2, lz), _q.setFromAxisAngle(_a.set(1, 0, 0), Math.PI / 2), _s.set(0.7, 0.7, pp.y)); pipeM.setMatrixAt(pk++, _m);
      }
      const n = Math.max(1, Math.round(len / 0.08));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        target({ kind: 'pipe', x: ax0 + (bx - ax0) * t, y: pp.y - 0.03, z: az0 + (bz - az0) * t, r: 0.045, h: 0.06, pipe, hit() { burstPipe(this.x, pp.y, this.z, pipe, pipeM); } });
      }
    }
    // pylons and their wires
    for (const pl of p.plants) for (const py of pl.pylons) { py.i = pyl.length; py.alive = true; py.ang = 0; py.vel = 0; py.axis = new THREE.Vector3(1, 0, 0); pyl.push(py); }
    const pylM = add(inst(pylonGeo, lam({ vertexColors: true }), pyl.length));
    pyl.forEach(py => { setInst(pylM, py.i, py.x, 0, py.z, py.yaw, 1, 1, 1); target({ kind: 'pylon', x: py.x, y: 0, z: py.z, r: 0.035, h: 0.42, py, hit(dir) { topplePylon(py, dir); } }); });
    hwy.pylM = pylM;
    // wires: from the first transformer to pylon 0, then pylon to pylon
    for (const pl of p.plants) {
      const tr0 = pl.info.trans[1];
      for (let k = 0; k < pl.pylons.length; k++) {
        const b = pl.pylons[k], a = k ? pl.pylons[k - 1] : null;
        wireSpans.push({ a, b, from: a ? null : [tr0.x, 0.13, tr0.z] });
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(wireSpans.length * 3 * 8 * 6), 3));
    wires = add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x37474f })));
    wires.frustumCulled = false;
    writeWires();

    for (const m of meshes) if (m.isInstancedMesh) m.instanceMatrix.needsUpdate = true;
  }

  function addBench(mesh, i, x, z, yaw) {
    if (i >= mesh.count) return;
    setInst(mesh, i, x, 0, z, yaw, 1.4, 1.4, 1.4);
    target({ kind: 'bench', x, y: 0, z, r: 0.04, h: 0.05, hit(dir) {
      mesh.setMatrixAt(i, ZERO); mesh.instanceMatrix.needsUpdate = true;
      for (let k = 0; k < 3; k++) api.debris(x, 0.03, z, dir.x * rnd(0.3, 1) + rnd(-0.3, 0.3), rnd(0.5, 1.1), dir.z * rnd(0.3, 1) + rnd(-0.3, 0.3), 0.025, 2.4, 0xa1683c);
      api.score(new THREE.Vector3(x, 0.1, z), 10, null);
    } });
  }

  function writeSeg(seg) {
    if (!seg.alive && !seg.falling) { deck.setMatrixAt(seg.k, ZERO); return; }
    _m.compose(_p.set(seg.x, seg.y, seg.z), seg.q, _s.set(1, 1, seg.len));
    deck.setMatrixAt(seg.k, _m);
  }
  function writeWires() {
    if (!wires) return;
    const arr = wires.geometry.attributes.position.array; let o = 0;
    for (const sp of wireSpans) {
      const ok = sp.b.alive && (!sp.a || sp.a.alive) && !sp.cut;
      for (let j = 0; j < 3; j++) {
        const [h, w] = PYLON_ARMS[j];
        const s = j === 1 ? 1 : -1; // alternate sides: one wire on one side, two on the other
        const end = (py) => { const ox = py.yaw ? s * w : 0, oz = py.yaw ? 0 : s * w; return [py.x + ox, h - 0.008, py.z + oz]; };
        const A = sp.a ? end(sp.a) : sp.from, B = end(sp.b);
        for (let k = 0; k < 8; k++) {
          for (const tt of [k / 8, (k + 1) / 8]) {
            if (!ok) { arr[o++] = 0; arr[o++] = -10; arr[o++] = 0; continue; }
            const sag = Math.sin(tt * Math.PI) * 0.03;
            arr[o++] = A[0] + (B[0] - A[0]) * tt; arr[o++] = A[1] + (B[1] - A[1]) * tt - sag; arr[o++] = A[2] + (B[2] - A[2]) * tt;
          }
        }
      }
    }
    wires.geometry.attributes.position.needsUpdate = true;
  }

  // ------------------------------------------------ smashing
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function sparks(x, y, z, n, color = 0xfff59d, speed = 1.4) {
    for (let i = 0; i < n; i++) api.streak(x, y, z, rnd(-speed, speed), rnd(0.2, speed * 1.4), rnd(-speed, speed), 0.006, 0.03, rnd(0.3, 0.7), Math.random() < 0.5 ? 0xffffff : color, -3, 0.4);
  }
  function splash(x, z, big = 1) {
    for (let i = 0; i < 10 * big; i++) api.streak(x + rnd(-0.03, 0.03), 0.01, z + rnd(-0.03, 0.03), rnd(-0.5, 0.5) * big, rnd(0.8, 1.5) * big, rnd(-0.5, 0.5) * big, 0.008, 0.02, rnd(0.4, 0.7), Math.random() < 0.5 ? 0xffffff : 0x81d4fa, -4, 0);
    if (splashCD <= 0) { api.sound('splash'); splashCD = 0.35; }
  }
  function breakBridge(br) {
    if (br.broken) return; br.broken = true;
    for (const k of br.parts) boxMesh.setMatrixAt(k, ZERO);
    boxMesh.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < 8; k++) api.debris(br.x + rnd(-0.1, 0.1), 0.02, br.z + rnd(-0.1, 0.1), rnd(-0.6, 0.6), rnd(0.6, 1.4), rnd(-0.6, 0.6), rnd(0.025, 0.045), 2.6, k % 3 ? 0xbcaaa4 : 0xf5f5f5);
    splash(br.x, br.z, 1.6); api.puff(br.x, 0.03, br.z, 0.06, 4);
    api.sound('crash');
    api.score(V(br.x, 0.25, br.z), 120, pick(['BRIDGE OUT!', 'KER-SPLASH!', 'CRUMBLE!']));
    api.event?.('bridge');
  }
  function breakFountain(dir) {
    if (fountain.broken) return; fountain.broken = true; fountain.t = 6;
    fountain.basin.scale.set(0.85, 0.35, 0.85); fountain.water.visible = false;
    for (let k = 0; k < 10; k++) api.debris(fountain.x + rnd(-0.1, 0.1), 0.04, fountain.z + rnd(-0.1, 0.1), dir.x * 0.5 + rnd(-0.7, 0.7), rnd(0.6, 1.4), dir.z * 0.5 + rnd(-0.7, 0.7), rnd(0.02, 0.04), 2.6, 0xe6dccb);
    splash(fountain.x, fountain.z, 2);
    sprays.push({ x: fountain.x, y: 0.03, z: fountain.z, t: 7, kind: 'geyser' });
    api.score(V(fountain.x, 0.3, fountain.z), 100, pick(['SPLOOSH!', 'GEYSER!', 'KER-SPLASH!']));
    api.event?.('fountain');
  }
  function toppleStatue(dir) {
    if (statue.down) return; statue.down = true;
    statue.axis.set(dir.z, 0, -dir.x); if (statue.axis.lengthSq() < 1e-4) statue.axis.set(1, 0, 0); statue.axis.normalize();
    statue.ang = 0; statue.vel = 1.2;
    api.sound('creak');
    api.score(V(statue.x, 0.35, statue.z), 50, 'WOBBLE...');
  }
  function statueLanded() {
    const m = statue.mesh;
    _a.set(0, 0.2, 0).applyQuaternion(m.quaternion).add(m.position);
    for (let k = 0; k < 9; k++) api.debris(_a.x + rnd(-0.06, 0.06), 0.03, _a.z + rnd(-0.06, 0.06), rnd(-0.6, 0.6), rnd(0.5, 1.2), rnd(-0.6, 0.6), rnd(0.025, 0.045), 3, k % 4 ? 0x6fae94 : 0xffd54f);
    api.puff(_a.x, 0.02, _a.z, 0.06, 5);
    m.visible = false;
    api.sound('crash');
    api.score(V(_a.x, 0.3, _a.z), 200, pick(['TOPPLED!', 'STATUE DOWN!', 'TIMBER!']));
    api.event?.('statue');
  }
  function dropSeg(seg, dir, pillars) {
    if (!seg.alive) return;
    seg.alive = false; seg.falling = true; seg.vy = 0.3; seg.spin = rnd(-2, 2); seg.vx = dir.x * 0.4; seg.vz = dir.z * 0.4;
    if (seg.hasPillar) { pillars.setMatrixAt(seg.k, ZERO); pillars.instanceMatrix.needsUpdate = true; api.debris(seg.x, seg.y * 0.5, seg.z, rnd(-0.4, 0.4), rnd(0.3, 0.8), rnd(-0.4, 0.4), 0.04, 2.6, 0xbdbdbd); }
    for (const t of targets) if (t.seg === seg) t.alive = false;
    api.sound('crash'); api.puff(seg.x, seg.y, seg.z, 0.05, 3, 0xbdbdbd);
    api.score(V(seg.x, seg.y + 0.15, seg.z), 60, pick(['KRAKOOM!', 'HIGHWAY DOWN!', 'CRUNCH!']));
    api.event?.('highway');
    // a segment hanging alone between two gaps falls too
    for (const nb of [hwy.segs[seg.k - 1], hwy.segs[seg.k + 1]]) if (nb && nb.alive && !nb.hasPillar && nb.pillar) {
      const l = hwy.segs[nb.k - 1], r = hwy.segs[nb.k + 1];
      if ((!l || !l.alive) && (!r || !r.alive)) setTimeout(() => dropSeg(nb, dir, pillars), 120);
    }
  }
  function blowTransformer(tr, yard) {
    if (!tr.alive) return; tr.alive = false;
    hwy.transM.setMatrixAt(tr.i, ZERO); hwy.transM.instanceMatrix.needsUpdate = true;
    api.flash(V(tr.x, 0.07, tr.z), 0x80d8ff, 0.5, 0.25);
    sparks(tr.x, 0.08, tr.z, 22, 0x80d8ff, 1.8);
    for (let k = 0; k < 5; k++) api.debris(tr.x, 0.05, tr.z, rnd(-0.7, 0.7), rnd(0.6, 1.3), rnd(-0.7, 0.7), rnd(0.02, 0.035), 2.6, 0x7c9a7e);
    api.puff(tr.x, 0.05, tr.z, 0.05, 3, 0x616161);
    sprays.push({ x: tr.x, y: 0.05, z: tr.z, t: 3, kind: 'spark' });
    api.sound('zap');
    api.score(V(tr.x, 0.2, tr.z), 60, pick(['ZZZAP!', 'KZZT!', 'FZZZT!']));
    if (!yard.down && yard.trans.every(t => !t.alive)) { yard.down = true; api.plantYardDown?.(yard.plant.b); }
  }
  function breakTurbine(tb) {
    if (tb.broken) return; tb.broken = true; tb.on = false;
    glowMesh.setColorAt(tb.i, _c.set(0x263238)); glowMesh.instanceColor.needsUpdate = true;
    sparks(tb.x, 0.07, tb.z, 18, 0x40c4ff, 1.5);
    api.flash(V(tb.x, 0.07, tb.z), 0x40c4ff, 0.4, 0.2);
    sprays.push({ x: tb.x, y: 0.07, z: tb.z, t: 5, kind: 'steam' });
    api.sound('zap');
    api.score(V(tb.x, 0.2, tb.z), 40, pick(['FZZT!', 'BZZT!', 'CLANK!']));
  }
  function burstPipe(x, y, z, pipe, pipeM) {
    for (const s of sprays) if (s.kind === 'steam' && Math.hypot(s.x - x, s.z - z) < 0.05) { s.t = 5; return; }
    sprays.push({ x, y, z, t: 5, kind: 'steam', sparky: true });
    sparks(x, y, z, 10, 0xffca28, 1.1);
    if (!pipe.burst) { pipe.burst = true; api.score(V(x, y + 0.15, z), 30, pick(['HISSSS!', 'PSSSHH!', 'STEAM!'])); api.sound('pop'); }
  }
  function topplePylon(py, dir) {
    if (!py.alive) return;
    py.alive = false; py.ang = 0; py.vel = 0.8;
    py.axis.set(dir.z, 0, -dir.x); if (py.axis.lengthSq() < 1e-4) py.axis.set(1, 0, 0); py.axis.normalize();
    for (const t of targets) if (t.py === py) t.alive = false;
    // the wires snap: sparks at the top, and the loose ends keep fizzing for a while
    sparks(py.x, 0.38, py.z, 24, 0x80d8ff, 1.6);
    api.flash(V(py.x, 0.38, py.z), 0x80d8ff, 0.6, 0.25);
    sprays.push({ x: py.x, y: 0.36, z: py.z, t: 4, kind: 'spark' });
    writeWires();
    api.sound('zap'); api.sound('creak');
    api.score(V(py.x, 0.5, py.z), 50, pick(['TIMBER!', 'ZZZAP!', 'SNAP!']));
    api.event?.('pylon');
  }

  // a hit at p with radius r, moving along dir (may be zero); how = 'claw' | 'body' | 'breath'
  const _d = new THREE.Vector3();
  function hitAt(p, r, dir, how) {
    let n = 0;
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = p.x - t.x, dz = p.z - t.z;
      if (dx * dx + dz * dz > (t.r + r) * (t.r + r)) continue;
      if (how !== 'body' && (p.y > t.y + t.h + r || p.y < t.y - r)) continue;
      if (how === 'body' && t.y > 0.45) continue;
      if (t.soft && how === 'breath') continue;
      _d.copy(dir); if (_d.lengthSq() < 1e-6) _d.set(-dx, 0, -dz); _d.y = 0; if (_d.lengthSq() < 1e-6) _d.set(1, 0, 0); _d.normalize();
      t.alive = t.soft ? true : false;
      t.hit(_d, how); n++;
    }
    return n;
  }
  // breath: fire, laser, ice and lava all wreck the plan's props
  function breathAt(p, r) { if (plan) hitAt(p, r, _a.set(0, 0, 0), 'breath'); }
  function breathRay(o, d, len) {
    if (!plan) return;
    for (let s = 0.15; s < len; s += 0.1) {
      _p.copy(o).addScaledVector(d, s);
      if (_p.y < -0.02) break;
      hitAt(_p, 0.05, d, 'breath');
    }
  }

  // ------------------------------------------------ per frame
  const _h = new THREE.Vector3();
  function update(dt, t, ctx) {
    if (!plan) return;
    splashCD -= dt;
    const s = ctx.scale || 1;
    if (ctx.play) {
      for (const h of ctx.hands) {
        if (!h.active || h.speed < 0.8) continue;
        hitAt(h.world, 0.05 * s, h.vel, 'claw');
        if (h.world.y < 0.05 && plan.isWater(h.world.x, h.world.z)) splash(h.world.x, h.world.z, 1.2);
        for (const c of hwyCars) if (c.state === 'drive' && c.p.distanceTo(h.world) < 0.06 * s + 0.04) flingCar(c, h.vel);
      }
      _h.copy(ctx.body); _h.y = 0;
      hitAt(_h, 0.13 * s, ctx.bodyDir || _a.set(0, 0, 0), 'body');
      for (const c of hwyCars) if (c.state === 'drive' && Math.hypot(c.p.x - _h.x, c.p.z - _h.z) < 0.13 * s && c.p.y < 0.5) flingCar(c, _a.set(c.p.x - _h.x, 0.5, c.p.z - _h.z).normalize().multiplyScalar(1.2));
      // wading through the river
      if (plan.isWater(_h.x, _h.z)) {
        const moved = ctx.lastBody ? Math.hypot(_h.x - ctx.lastBody.x, _h.z - ctx.lastBody.z) : 0;
        wadeT -= dt; if (wadeT <= 0 && moved > 0.0015) { wadeT = 0.25; for (let i = 0; i < 6; i++) api.streak(_h.x + rnd(-0.1, 0.1), 0.01, _h.z + rnd(-0.1, 0.1), rnd(-0.4, 0.4), rnd(0.6, 1.1), rnd(-0.4, 0.4), 0.008, 0.02, rnd(0.4, 0.6), 0xe1f5fe, -4, 0); }
      }
      if (ctx.blobs) for (const L of ctx.blobs) if (L.life > 0) hitAt(L.m.position, 0.06, _a.set(0, 0, 0), 'breath');
    }
    waterUniforms.uTime.value += dt;

    // statue tipping over
    if (statue && statue.down && statue.mesh.visible) {
      statue.vel += dt * 6 * Math.cos(statue.ang) + dt * 0.5; statue.ang += statue.vel * dt;
      if (statue.ang >= Math.PI / 2) statueLanded();
      else statue.mesh.quaternion.setFromAxisAngle(statue.axis, statue.ang).multiply(statue.q0);
    }
    // falling deck segments
    if (hwy) {
      let dirty = false;
      for (const seg of hwy.segs) if (seg.falling) {
        seg.vy -= 4 * dt; seg.y += seg.vy * dt; seg.x += seg.vx * dt; seg.z += seg.vz * dt;
        seg.q.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), seg.spin * dt));
        if (seg.y < 0.02) {
          seg.falling = false;
          for (let k = 0; k < 6; k++) api.debris(seg.x + rnd(-0.08, 0.08), 0.03, seg.z + rnd(-0.08, 0.08), rnd(-0.6, 0.6), rnd(0.4, 1.0), rnd(-0.6, 0.6), rnd(0.03, 0.05), 2.8, k % 2 ? 0x9e9e9e : 0x545a63);
          api.puff(seg.x, 0.02, seg.z, 0.08, 5);
          if (plan.isWater(seg.x, seg.z)) splash(seg.x, seg.z, 2);
          api.sound('bang');
        }
        writeSeg(seg); dirty = true;
      }
      if (dirty) deck.instanceMatrix.needsUpdate = true;
      updateHwyCars(dt);
    }
    // pylons tipping
    if (hwy && hwy.pylM) {
      let dirty = false;
      for (const pl of plan.plants) for (const py of pl.pylons) if (!py.alive && py.ang < Math.PI / 2 - 0.05) {
        py.vel += dt * 4; py.ang = Math.min(Math.PI / 2 - 0.05, py.ang + py.vel * dt);
        _q.setFromAxisAngle(py.axis, py.ang).multiply(_q2.setFromAxisAngle(UP, py.yaw));
        _m.compose(_p.set(py.x, 0, py.z), _q, _s.set(1, 1, 1)); hwy.pylM.setMatrixAt(py.i, _m); dirty = true;
        if (py.ang >= Math.PI / 2 - 0.05) {
          _a.set(0, 0.3, 0).applyQuaternion(_q).add(_p);
          api.puff(_a.x, 0.02, _a.z, 0.06, 4); api.sound('bang');
          sprays.push({ x: _a.x, y: 0.03, z: _a.z, t: 3, kind: 'spark' });
        }
      }
      if (dirty) hwy.pylM.instanceMatrix.needsUpdate = true;
    }
    // turbines: spinning fans and a pulsing glow
    if (fanMesh && fans.length) {
      const pulse = 0.75 + 0.25 * Math.sin(t * 5);
      for (const tb of fans) {
        if (tb.on) tb.spin += dt * 14;
        const ox = Math.cos(tb.yaw) * 0.075 * 1.3, oz = -Math.sin(tb.yaw) * 0.075 * 1.3;
        _q.setFromAxisAngle(UP, tb.yaw).multiply(_q2.setFromAxisAngle(_a.set(1, 0, 0), tb.spin));
        _m.compose(_p.set(tb.x + ox, 0.05 * 1.3, tb.z + oz), _q, _s.set(1.3, 1.3, 1.3)); fanMesh.setMatrixAt(tb.i, _m);
        if (tb.on) glowMesh.setColorAt(tb.i, _c.setRGB(0.25 * pulse, 0.77 * pulse, 1.0 * pulse));
      }
      fanMesh.instanceMatrix.needsUpdate = true; if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
    }
    // steam, sparks, geysers
    for (let i = sprays.length - 1; i >= 0; i--) {
      const sp = sprays[i]; sp.t -= dt;
      if (sp.t <= 0) { sprays.splice(i, 1); continue; }
      if (sp.kind === 'steam') {
        if (Math.random() < dt * 30) api.steam(sp.x, sp.y, sp.z, rnd(-0.08, 0.08), rnd(0.25, 0.45), rnd(-0.08, 0.08), rnd(0.02, 0.035), rnd(0.8, 1.3));
        if (sp.sparky && Math.random() < dt * 6) sparks(sp.x, sp.y, sp.z, 3, 0xffca28, 0.8);
      } else if (sp.kind === 'spark') {
        if (Math.random() < dt * 10) sparks(sp.x, sp.y, sp.z, 3, 0x80d8ff, 0.9);
      } else if (sp.kind === 'geyser') {
        for (let k = 0; k < 3; k++) api.streak(sp.x + rnd(-0.02, 0.02), sp.y, sp.z + rnd(-0.02, 0.02), rnd(-0.12, 0.12), rnd(1.3, 1.8), rnd(-0.12, 0.12), 0.01, 0.025, rnd(0.6, 0.9), Math.random() < 0.4 ? 0xffffff : 0x81d4fa, -4, 0);
      }
    }
    // the fountain sprays while it's whole
    if (fountain && !fountain.broken && ctx.fountainFx !== false && Math.random() < dt * 20) {
      api.streak(fountain.x + rnd(-0.005, 0.005), 0.09, fountain.z + rnd(-0.005, 0.005), rnd(-0.18, 0.18), rnd(0.55, 0.75), rnd(-0.18, 0.18), 0.006, 0.02, 0.4, 0xb3e5fc, -4, 0);
    }
  }

  function updateHwyCars(dt) {
    const hc = hwy.carMesh; if (!hc) return;
    const broken = hwy.segs.filter(s => !s.alive).length;
    for (const c of hwyCars) {
      if (c.state === 'drive') {
        c.s += c.sign * c.speed * dt;
        if (c.s < 0.05 || c.s > hwy.len - 0.05) { // off the end of the ramp: back on again later
          c.state = 'gone'; c.t = rnd(1, 3);
        } else {
          const seg = hwy.segs[Math.min(hwy.segs.length - 1, Math.floor(c.s / hwy.len * hwy.segs.length))];
          const a = hwy.a0 + c.s / hwy.r, lane = 0.035 * c.sign;
          hwy.pointAt(c.s, c.p); c.p.x += Math.cos(a) * lane; c.p.z += Math.sin(a) * lane;
          const yaw = Math.atan2(-Math.sin(a), Math.cos(a)) + (c.sign > 0 ? 0 : Math.PI);
          c.rot.set(0, yaw, 0);
          if (!seg.alive) { c.state = 'fall'; c.v.set(Math.cos(a + Math.PI / 2) * c.sign * c.speed * 0.5, 0, Math.sin(a + Math.PI / 2) * c.sign * c.speed * 0.5); c.spin.set(rnd(-4, 4), rnd(-2, 2), rnd(-4, 4)); api.score(c.p.clone().setY(c.p.y + 0.15), 25, pick(['WHOOPS!', 'AAAH!', 'UH OH!'])); }
        }
      } else if (c.state === 'fall') {
        c.v.y -= 4 * dt; c.p.addScaledVector(c.v, dt); c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
        if (c.p.y < 0.01) {
          api.puff(c.p.x, 0.02, c.p.z, 0.04, 3);
          if (plan.isWater(c.p.x, c.p.z)) splash(c.p.x, c.p.z, 1); else api.sound('pop');
          c.state = 'gone'; c.t = rnd(4, 7);
        }
      } else if (c.state === 'gone') {
        c.t -= dt;
        if (c.t <= 0 && broken < hwy.segs.length * 0.6) {
          c.sign = Math.random() < 0.5 ? 1 : -1; c.s = c.sign > 0 ? 0.08 : hwy.len - 0.08; c.state = 'drive';
          // only come back on if the ramp you'd drive up is still there
          const seg = hwy.segs[c.sign > 0 ? 0 : hwy.segs.length - 1];
          if (!seg.alive) { c.state = 'gone'; c.t = 99; }
        }
      }
      if (c.state === 'gone') hc.setMatrixAt(c.i, ZERO);
      else { _m.compose(c.p, _q.setFromEuler(c.rot), _s.set(1, 1, 1)); hc.setMatrixAt(c.i, _m); }
    }
    hc.instanceMatrix.needsUpdate = true;
  }
  function flingCar(c, vel) {
    c.state = 'fall'; c.v.copy(vel).multiplyScalar(0.5); c.v.y = Math.max(c.v.y, 0) + rnd(1.0, 1.6);
    c.spin.set(rnd(-10, 10), rnd(-6, 6), rnd(-10, 10));
    api.sound('honk');
    api.score(c.p.clone().setY(c.p.y + 0.15), 50, pick(['HONK!', 'YEET!', 'FLIP!']));
    api.event?.('cars');
  }

  // main.js car helpers: is this spot on a bridge (and is the bridge still standing)?
  function bridgeAt(x, z) {
    for (const b of bridges) {
      const hx = b.axis === 0 ? b.len / 2 : b.W / 2, hz = b.axis === 0 ? b.W / 2 : b.len / 2;
      if (Math.abs(x - b.x) < hx && Math.abs(z - b.z) < hz) return b;
    }
    return null;
  }
  function plantDown(b) { // the plant's turbines spin down and go dark
    if (!plan) return;
    for (const pl of plan.plants) if (pl.b === b && pl.info) for (const tb of pl.info.turbs) if (tb.on) { tb.on = false; glowMesh.setColorAt(tb.i, _c.set(0x37474f)); }
    if (glowMesh?.instanceColor) glowMesh.instanceColor.needsUpdate = true;
  }
  function setAR(on) { /* the plan is part of the city, so it stays visible in mixed reality */ }

  return { group: root, build, update, breathAt, breathRay, bridgeAt, plantDown, setAR, get plan() { return plan; }, get hwy() { return hwy; }, get bridges() { return bridges; }, targets, statue: () => statue, fountain: () => fountain };
}
