// The junkyard maze: a grid of square cells (C metres) with junk walls between them, carved fresh
// from a seed every run. A "recursive backtracker" makes one long winding way through, then a few
// extra walls are knocked out so there are loops and more than one way to the Escape Gate.
// Cell (i, j): column i from west to east, row j from the start (j = 0) towards the gate (j = H-1).
// The start is the middle cell of row 0 at world (0, 0); row j sits at z = -j * C (forward is -z).
import * as THREE from 'three';

export function makeMaze({ W = 7, H = 8, C = 7, rnd = Math.random, loops = 0.12 } = {}) {
  const N = W * H, id = (i, j) => j * W + i;
  // open[c] is a bit mask of passages: 1 north (-z), 2 east (+x), 4 south (+z), 8 west (-x)
  const open = new Uint8Array(N);
  const DIRS = [[0, 1, 1, 4], [1, 0, 2, 8], [0, -1, 4, 1], [-1, 0, 8, 2]]; // di, dj, bit, opposite bit
  const inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const si = W >> 1;
  // carve
  const seen = new Uint8Array(N), stack = [[si, 0]]; seen[id(si, 0)] = 1;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = DIRS.filter(([di, dj]) => inside(i + di, j + dj) && !seen[id(i + di, j + dj)]);
    if (!next.length) { stack.pop(); continue; }
    const [di, dj, b, o] = next[rnd() * next.length | 0];
    open[id(i, j)] |= b; open[id(i + di, j + dj)] |= o; seen[id(i + di, j + dj)] = 1; stack.push([i + di, j + dj]);
  }
  const link = (i, j, k) => { const [di, dj, b, o] = DIRS[k]; if (inside(i + di, j + dj)) { open[id(i, j)] |= b; open[id(i + di, j + dj)] |= o; } };
  // a few loops, and the first step out of the start always goes forward
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (rnd() < loops) link(i, j, rnd() < 0.5 ? 0 : 1);
  if (H > 1) link(si, 0, 0);

  // breadth-first distances from a cell (used for the exit pick, the solution path and drone chasing)
  function distFrom(c0) {
    const d = new Int16Array(N).fill(-1), q = [c0]; d[c0] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % W, j = c / W | 0;
      DIRS.forEach(([di, dj, b]) => { if (open[c] & b) { const n = id(i + di, j + dj); if (d[n] < 0) { d[n] = d[c] + 1; q.push(n); } } });
    }
    return d;
  }
  const start = id(si, 0), fromStart = distFrom(start);
  // the exit is the far-row cell that is the longest walk from the start
  let exit = id(0, H - 1);
  for (let i = 0; i < W; i++) if (fromStart[id(i, H - 1)] > fromStart[exit]) exit = id(i, H - 1);
  const ei = exit % W;
  // solution path: walk back from the exit, always to a neighbour one step nearer the start
  const path = [exit];
  while (path[path.length - 1] !== start) {
    const c = path[path.length - 1], i = c % W, j = c / W | 0;
    for (const [di, dj, b] of DIRS) if (open[c] & b) { const n = id(i + di, j + dj); if (fromStart[n] === fromStart[c] - 1) { path.push(n); break; } }
  }
  path.reverse();
  const onPath = new Uint8Array(N); path.forEach(c => onPath[c] = 1);
  const deadEnds = [];
  for (let c = 0; c < N; c++) if (c !== start && c !== exit && [1, 2, 4, 8].filter(b => open[c] & b).length === 1) deadEnds.push(c);

  const x0 = -si * C;
  const center = (c, out = new THREE.Vector3()) => out.set(x0 + (c % W) * C, 0, -(c / W | 0) * C);
  const cellAt = (x, z) => { const i = Math.round((x - x0) / C), j = Math.round(-z / C); return inside(i, j) ? id(i, j) : -1; };

  // walls as line segments [x1, z1, x2, z2] on the cell edges (the exit's far edge is the gate)
  const walls = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = id(i, j), cx = x0 + i * C, cz = -j * C, h = C / 2;
    if (!(open[c] & 1) && c !== exit) walls.push([cx - h, cz - h, cx + h, cz - h]);
    if (!(open[c] & 8)) walls.push([cx - h, cz - h, cx - h, cz + h]);
    if (i === W - 1) walls.push([cx + h, cz - h, cx + h, cz + h]);
    if (j === 0) walls.push([cx - h, cz + h, cx + h, cz + h]);
  }
  const gate = new THREE.Vector3(x0 + ei * C, 0, -(H - 1) * C - C / 2);

  // keep a point at least r away from every wall (walls are fat lines, so corners come out round)
  const R = 1.2;
  function collide(p, r = R) {
    for (let pass = 0; pass < 2; pass++) for (const [ax, az, bx, bz] of walls) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)));
      const qx = p.x - (ax + dx * t), qz = p.z - (az + dz * t), d2 = qx * qx + qz * qz;
      if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-4, k = (r - d) / d; p.x += qx * k; p.z += qz * k; }
    }
    // and never out the back of the maze, or past the gate's sides
    return p;
  }
  // the next cell centre to head for, walking the maze from cell a towards cell b (or b itself if already there)
  function stepToward(a, b) {
    if (a < 0 || b < 0 || a === b) return b;
    const d = distFrom(b), i = a % W, j = a / W | 0;
    for (const [di, dj, bit] of DIRS) if (open[a] & bit) { const n = id(i + di, j + dj); if (d[n] === d[a] - 1) return n; }
    return b;
  }
  // which way the solution path leaves a cell (for the floor arrows), as a direction index into DIRS
  const pathDir = (k) => { const a = path[k], b = path[k + 1] ?? -1; if (b < 0) return 0; const di = b % W - a % W, dj = (b / W | 0) - (a / W | 0); return DIRS.findIndex(([x, y]) => x === di && y === dj); };
  const exits = (c) => [1, 2, 4, 8].filter(b => open[c] & b).length;

  return { W, H, C, N, open, start, exit, path, onPath, deadEnds, walls, gate, center, cellAt, collide, stepToward, pathDir, exits, length: -gate.z };
}
