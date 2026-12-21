// Kaiju Stomp special city sites (driven from life.js):
//  - the fireworks factory: smash it and it lets off a fireworks show; its roof rockets launch when knocked loose
//  - water towers and rooftop pools: knock them down for a splash that cascades down the building into a wave
//  - the construction site: a tower crane swinging a steel beam, plus a bulldozer and cement mixer at work
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const lambert = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
function segDist(pt, a, b) { // distance from pt to segment a-b
  _a.subVectors(b, a); const len2 = _a.lengthSq() || 1;
  const t = Math.max(0, Math.min(1, _b.subVectors(pt, a).dot(_a) / len2));
  return _b.copy(a).addScaledVector(_a, t).distanceTo(pt);
}
function rayDist(pt, o, d, len) { const t = Math.max(0, Math.min(len, _b.copy(pt).sub(o).dot(d))); return _b.copy(o).addScaledVector(d, t).distanceTo(pt); }

const FW_COLORS = [[0xff1744, 0xffeb3b], [0x2979ff, 0x18ffff], [0x00e676, 0xffffff], [0xd500f9, 0xff80ab], [0xff9100, 0xffff00], [0xffffff, 0x40c4ff]];

// ctx: { root, score(pos, pts, word), sound(name), water(x,y,z,vx,vy,vz,life,s0,s1), burst(x,y,z,n), smoke(x,y,z,n) }
export function createSites(ctx) {
  const root = ctx.root;

  // ---------------------------------------------------------------- fireworks
  const FW = 900;
  const fwMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), FW);
  fwMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fwMesh.frustumCulled = false;
  for (let i = 0; i < FW; i++) { fwMesh.setMatrixAt(i, ZERO); fwMesh.setColorAt(i, _c.set(0xffffff)); }
  fwMesh.count = 0; fwMesh.visible = false;
  root.add(fwMesh);
  const fp = { next: 0, p: new Float32Array(FW * 3), v: new Float32Array(FW * 3), life: new Float32Array(FW), max: new Float32Array(FW), size: new Float32Array(FW), g: new Float32Array(FW), drag: new Float32Array(FW), live: false };
  function fwEmit(x, y, z, vx, vy, vz, life, size, g, drag, color) {
    const i = fp.next; fp.next = (fp.next + 1) % FW; const k = i * 3;
    fp.p[k] = x; fp.p[k + 1] = y; fp.p[k + 2] = z; fp.v[k] = vx; fp.v[k + 1] = vy; fp.v[k + 2] = vz;
    fp.life[i] = life; fp.max[i] = life; fp.size[i] = size; fp.g[i] = g; fp.drag[i] = drag;
    fwMesh.setColorAt(i, _c.set(color)); fwMesh.instanceColor.needsUpdate = true; fp.live = true;
  }
  const shells = [];
  function launch(x, y, z, big = 1) {
    if (shells.length > 24) return;
    shells.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(rnd(-0.25, 0.25), rnd(2.4, 3.1) * Math.sqrt(big), rnd(-0.25, 0.25)), fuse: rnd(0.75, 1.0), big, cols: pick(FW_COLORS), kind: pick(['ball', 'ball', 'ring', 'willow', 'crackle']) });
    ctx.sound?.('whistle');
  }
  function explode(sh) {
    const { p, cols, kind, big } = sh;
    const n = Math.round((kind === 'willow' ? 70 : 60) * big);
    const axis = new THREE.Vector3(rnd(-1, 1), rnd(0.5, 1), rnd(-1, 1)).normalize();
    for (let i = 0; i < n; i++) {
      let d;
      if (kind === 'ring') { const a = i / n * Math.PI * 2; d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(_q.setFromUnitVectors(UP, axis)); }
      else d = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
      const sp = (kind === 'willow' ? 0.7 : 1.05) * rnd(0.85, 1.1) * big;
      const col = kind === 'willow' ? 0xffcc66 : (i % 3 ? cols[0] : cols[1]);
      fwEmit(p.x, p.y, p.z, d.x * sp, d.y * sp, d.z * sp, kind === 'willow' ? rnd(1.8, 2.4) : rnd(1.0, 1.5), 0.028 * big, kind === 'willow' ? -0.9 : -0.45, kind === 'willow' ? 1.6 : 1.2, col);
    }
    if (kind === 'crackle') sh.crackle = 0.9;
    fwEmit(p.x, p.y, p.z, 0, 0, 0, 0.12, 0.09 * big, 0, 0, 0xffffff); // bright flash
    ctx.sound?.('bang');
  }
  const crackles = [];
  function updateFireworks(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i];
      sh.v.y -= 2.0 * dt; sh.p.addScaledVector(sh.v, dt); sh.fuse -= dt;
      fwEmit(sh.p.x, sh.p.y, sh.p.z, rnd(-0.05, 0.05), rnd(-0.2, 0), rnd(-0.05, 0.05), 0.35, 0.016, -0.5, 0, 0xffd180);
      if (sh.fuse <= 0) { explode(sh); if (sh.kind === 'crackle') crackles.push({ p: sh.p.clone(), t: 0.5, life: 1.0 }); shells.splice(i, 1); }
    }
    for (let i = crackles.length - 1; i >= 0; i--) { // glittering pops after a crackle shell
      const c = crackles[i]; c.t -= dt; c.life -= dt;
      if (c.t <= 0) for (let k = 0; k < 8; k++) fwEmit(c.p.x + rnd(-0.5, 0.5), c.p.y + rnd(-0.6, 0.2), c.p.z + rnd(-0.5, 0.5), 0, 0, 0, rnd(0.1, 0.2), 0.03, 0, 0, 0xffffff);
      if (c.life <= 0) crackles.splice(i, 1);
    }
    if (!fp.live) return;
    let any = false, hi = -1;
    for (let i = 0; i < FW; i++) {
      if (fp.life[i] <= 0) continue;
      const k = i * 3; fp.life[i] -= dt;
      if (fp.life[i] <= 0) { fwMesh.setMatrixAt(i, ZERO); continue; }
      any = true; hi = i;
      const dr = Math.max(0, 1 - fp.drag[i] * dt);
      fp.v[k] *= dr; fp.v[k + 1] = fp.v[k + 1] * dr + fp.g[i] * dt; fp.v[k + 2] *= dr;
      fp.p[k] += fp.v[k] * dt; fp.p[k + 1] += fp.v[k + 1] * dt; fp.p[k + 2] += fp.v[k + 2] * dt;
      const u = fp.life[i] / fp.max[i], sc = fp.size[i] * Math.min(1, u * 1.6) * (0.75 + Math.random() * 0.5);
      _m.makeScale(sc, sc, sc).setPosition(fp.p[k], fp.p[k + 1], fp.p[k + 2]);
      fwMesh.setMatrixAt(i, _m);
    }
    // draw only up to the last live spark (nothing when the sky is clear); slots past it are already zero on the GPU
    const n = hi + 1, upTo = Math.max(n, fwMesh.count);
    fwMesh.count = n; fwMesh.visible = n > 0;
    if (upTo) { fwMesh.instanceMatrix.addUpdateRange(0, upTo * 16); fwMesh.instanceMatrix.needsUpdate = true; }
    if (!any) { fp.live = false; fp.next = 0; }
  }
  let factory = null, show = 0, showCD = 0, launchT = 0;
  function startShow(b) {
    if (show > 0 || showCD > 0) { show = Math.max(show, 2); return; }
    show = 8; showCD = 14;
    ctx.score(new THREE.Vector3(b.x, b.ny * 0.11 + 0.3, b.z), 200, 'FIREWORKS!');
  }

  // ---------------------------------------------------------------- splash waves (water towers, pools)
  const RINGS = 6;
  const ringGeo = new THREE.RingGeometry(0.7, 1, 32).rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < RINGS; i++) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x81d4fa, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; root.add(m); rings.push({ m, t: 0, delay: 0, r: 1, x: 0, z: 0 }); }
  const pending = [];
  function splash(cap) {
    const p = cap.p, h = Math.max(p.y, 0.05), size = cap.kind === 'pool' ? 1.6 : 1;
    // the wave lands in the street on the side of the building the water spilled over
    let wx = p.x, wz = p.z;
    const b = cap.b;
    if (b) {
      const bx1 = b.x0 + b.nx * 0.11, bz1 = b.z0 + b.nz * 0.11;
      const dl = p.x - b.x0, dr = bx1 - p.x, dn = p.z - b.z0, ds = bz1 - p.z, m = Math.min(dl, dr, dn, ds);
      if (m === dl) wx = b.x0 - 0.06; else if (m === dr) wx = bx1 + 0.06; else if (m === dn) wz = b.z0 - 0.06; else wz = bz1 + 0.06;
    }
    const ox = wx - p.x, oz = wz - p.z, ol = Math.hypot(ox, oz) || 1;
    for (let i = 0; i < 70 * size; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(0.2, 0.7), push = rnd(0.3, 0.8);
      ctx.water(p.x + rnd(-0.05, 0.05), p.y + 0.06, p.z + rnd(-0.05, 0.05), Math.cos(a) * sp + ox / ol * push, rnd(0.2, 1.0), Math.sin(a) * sp + oz / ol * push, rnd(1.2, 1.8), 0.032, 0.014);
    }
    const fall = Math.sqrt(2 * h / 4);
    pending.push({ x: wx, z: wz, t: fall, r: 0.9 * size, n: 3 });
    ctx.score(p.clone(), cap.kind === 'pool' ? 100 : 60, cap.kind === 'pool' ? 'POOL PARTY!' : 'SPLASH!');
    ctx.sound?.('splash');
  }
  function updateSplash(dt) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const w = pending[i]; w.t -= dt;
      if (w.t > 0) continue;
      const R = rings.find(r => !r.m.visible) || rings[0];
      Object.assign(R, { t: 0, r: w.r, x: w.x, z: w.z }); R.m.visible = true; R.m.position.set(w.x, 0.012, w.z);
      for (let k = 0; k < 24; k++) { const a = rnd(0, Math.PI * 2); ctx.water(w.x + Math.cos(a) * 0.08, 0.02, w.z + Math.sin(a) * 0.08, Math.cos(a) * rnd(0.5, 0.9), rnd(0.3, 0.7), Math.sin(a) * rnd(0.5, 0.9), rnd(0.5, 0.9), 0.016, 0.008); }
      if (--w.n > 0) w.t = 0.35; else pending.splice(i, 1);
    }
    for (const R of rings) {
      if (!R.m.visible) continue;
      R.t += dt / 1.4;
      if (R.t >= 1) { R.m.visible = false; continue; }
      R.m.scale.setScalar(0.05 + R.t * R.r);
      R.m.material.opacity = 0.9 * (1 - R.t);
      if (Math.random() < 0.5) { const a = rnd(0, Math.PI * 2), rr = 0.05 + R.t * R.r; ctx.water(R.x + Math.cos(a) * rr, 0.015, R.z + Math.sin(a) * rr, Math.cos(a) * 0.3, rnd(0.2, 0.5), Math.sin(a) * 0.3, 0.4, 0.012, 0.006); }
    }
  }

  // ---------------------------------------------------------------- construction site: crane + machines
  const latticeTex = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d');
    g.fillStyle = '#ffc107'; g.fillRect(0, 0, 32, 32); g.strokeStyle = '#8d6e00'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 29, 29); g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 32); g.moveTo(32, 0); g.lineTo(0, 32); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const crane = new THREE.Group(); crane.visible = false; root.add(crane);
  const MAST = 1.0, JIB = 1.0, BACK = 0.32;
  const mastTex = latticeTex.clone(); mastTex.repeat.set(1, 20); mastTex.needsUpdate = true;
  const jibTex = latticeTex.clone(); jibTex.repeat.set(26, 1); jibTex.needsUpdate = true;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.05, MAST, 0.05).translate(0, MAST / 2, 0), new THREE.MeshLambertMaterial({ map: mastTex }));
  const top = new THREE.Group(); top.position.y = MAST; crane.add(mast, top);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(JIB + BACK, 0.04, 0.04).translate((JIB - BACK) / 2, 0.06, 0), new THREE.MeshLambertMaterial({ map: jibTex }));
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.06).translate(0.02, 0.01, 0.05), lambert(0xfff8e1));
  const weight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.07).translate(-BACK + 0.06, 0.02, 0), lambert(0x78909c));
  const peak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 4).translate(0, 0.14, 0), new THREE.MeshLambertMaterial({ map: mastTex }));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 4).translate(0, 0.23, 0), new THREE.MeshBasicMaterial({ color: 0xff1744 }));
  const trolley = new THREE.Group(); trolley.position.set(JIB * 0.7, 0.04, 0);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.004, 1, 0.004).translate(0, -0.5, 0), lambert(0x263238));
  const hook = new THREE.Group();
  const steel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.035), lambert(0xd84315)); steel.position.y = -0.03;
  hook.add(steel); trolley.add(cable, hook);
  top.add(jib, cab, weight, peak, beacon, trolley);
  const cr = { b: null, support: -1, state: 0, fall: 0, axis: new THREE.Vector3(1, 0, 0), hp: 3, cd: 0, drop: 0, swing: 0, beamFall: null, gone: 0 };
  const CABLE = 0.55;

  // bulldozer and cement mixer
  function machine(kind) {
    const g = new THREE.Group();
    const yellow = lambert(0xffb300), dark = lambert(0x37474f);
    if (kind === 'dozer') {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.08).translate(0, 0.035, 0), yellow));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.06).translate(-0.02, 0.08, 0), lambert(0xfff8e1)));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.11).translate(0.085, 0.03, 0), dark));
      for (const z of [-0.045, 0.045]) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.02).translate(0, 0.015, z), dark));
    } else {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.07).translate(0, 0.03, 0), dark));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.07).translate(0.06, 0.065, 0), lambert(0xe53935)));
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.1, 8).rotateZ(Math.PI / 2 - 0.25), new THREE.MeshLambertMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#eceff1'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#e53935'; for (let i = 0; i < 64; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 8, 0); x.lineTo(i + 16, 16); x.lineTo(i + 8, 16); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
      drum.position.set(-0.025, 0.08, 0); g.add(drum); g.userData.drum = drum;
      for (const x of [-0.05, 0.05]) for (const z of [-0.035, 0.035]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 8).rotateX(Math.PI / 2).translate(x, 0.016, z), dark));
    }
    g.visible = false; root.add(g);
    return { g, kind, u: Math.random(), dir: 1, speed: 0.12, wreck: 0, v: new THREE.Vector3(), spin: new THREE.Vector3(), a: { x0: 0, z0: 0, x1: 0, z1: 0 } };
  }
  const machines = [machine('dozer'), machine('mixer')];

  function setLevel(buildings, CELL) {
    shells.length = 0; crackles.length = 0; pending.length = 0; show = 0; showCD = 0;
    for (const R of rings) R.m.visible = false;
    factory = buildings.find(b => b.fireworks) || null;
    const site = buildings.find(b => b.construction);
    cr.b = site || null; cr.state = 0; cr.fall = 0; cr.hp = 3; cr.beamFall = null; cr.gone = 0;
    crane.visible = !!site; crane.rotation.set(0, 0, 0); hook.visible = true; cable.visible = true;
    for (const m of machines) m.g.visible = !!site;
    if (!site) return;
    const { nx, nz } = site, mx = Math.floor(nx / 2), mz = Math.floor(nz / 2), y = site.construction.done;
    // mast stands on the finished floors' middle block
    cr.support = ((y - 1) * nz + mz) * nx + mx;
    crane.position.set(site.x0 + (mx + 0.5) * 0.11, y * 0.11, site.z0 + (mz + 0.5) * 0.11);
    // slew: the level picks the start angle; next to a tall tower the jib sweeps back and forth on the far side instead
    cr.yaw0 = site.construction.yaw0 ?? 0; cr.avoid = site.construction.avoid; cr.slew = 0;
    top.rotation.y = cr.avoid === undefined ? cr.yaw0 : cr.avoid + Math.PI + Math.sin(cr.yaw0) * 1.2;
    // machines work the street on the west and south sides of the site
    const off = 0.045;
    const W = machines[0].a, S = machines[1].a;
    Object.assign(W, { x0: site.x0 - off - 0.04, z0: site.z0 - 0.15, x1: site.x0 - off - 0.04, z1: site.z0 + nz * 0.11 + 0.15 });
    Object.assign(S, { x0: site.x0 - 0.15, z0: site.z0 - off - 0.04, x1: site.x0 + nx * 0.11 + 0.15, z1: site.z0 - off - 0.04 });
    for (const m of machines) { m.wreck = 0; m.u = Math.random(); m.g.rotation.set(0, 0, 0); }
  }

  function toppleCrane(dx, dz, why) {
    if (!cr.b || cr.state) return;
    cr.state = 1; cr.fall = 0;
    const l = Math.hypot(dx, dz) || 1;
    cr.axis.set(dz / l, 0, -dx / l); // tip over away from the push
    ctx.sound?.('creak');
    ctx.score(crane.position.clone().setY(crane.position.y + 0.6), 300, why === 'breath' ? 'MELTDOWN!' : 'TIMBER!');
  }
  function hitCrane(dx, dz, why) {
    if (!cr.b || cr.state || cr.cd > 0) return;
    cr.cd = 0.5; cr.hp--; cr.swing = 1.2;
    ctx.burst(crane.position.x, crane.position.y + MAST * 0.6, crane.position.z, 8);
    ctx.sound?.('clang');
    if (cr.hp <= 0) toppleCrane(dx, dz, why);
    else ctx.score(crane.position.clone().setY(crane.position.y + MAST), 60, 'CLANG!');
  }
  function wreckMachine(m, vx, vz) {
    if (m.wreck > 0 || !m.g.visible) return;
    m.wreck = 7; m.v.set(vx * 0.6 + rnd(-0.3, 0.3), rnd(0.9, 1.4), vz * 0.6 + rnd(-0.3, 0.3)); m.spin.set(rnd(-7, 7), rnd(-4, 4), rnd(-7, 7));
    ctx.burst(m.g.position.x, 0.08, m.g.position.z, 8);
    ctx.score(m.g.position.clone().setY(0.25), 80, m.kind === 'dozer' ? 'CRUNCH!' : 'SPLAT!');
    ctx.sound?.('crash');
  }
  // world-space segments for hit tests
  const mastA = new THREE.Vector3(), mastB = new THREE.Vector3(), jibA = new THREE.Vector3(), jibB = new THREE.Vector3(), beamP = new THREE.Vector3();
  function craneSegs() {
    crane.updateMatrixWorld(true);
    mastA.set(0, 0, 0).applyMatrix4(crane.matrixWorld); mastB.set(0, MAST, 0).applyMatrix4(crane.matrixWorld);
    jibA.set(-BACK, 0.06, 0).applyMatrix4(top.matrixWorld); jibB.set(JIB, 0.06, 0).applyMatrix4(top.matrixWorld);
    steel.getWorldPosition(beamP);
  }

  function onDamage(pos, n, b) {
    if (b && b === factory) startShow(b);
    if (b && b === cr.b && !cr.state && !b.alive[cr.support]) toppleCrane(crane.position.x - pos.x, crane.position.z - pos.z, 'claw');
    if (cr.b && !cr.state) { craneSegs(); if (segDist(pos, mastA, mastB) < 0.12) hitCrane(pos.x - crane.position.x, pos.z - crane.position.z, 'claw'); }
    for (const m of machines) if (m.g.visible && m.g.position.distanceTo(pos) < 0.15) wreckMachine(m, m.g.position.x - pos.x, m.g.position.z - pos.z);
  }
  function onCapDrop(cap) {
    if (cap.kind === 'tank' || cap.kind === 'pool') splash(cap);
    else if (cap.kind === 'rocket') { launch(cap.p.x, cap.p.y + 0.1, cap.p.z, 1.2); if (cap.b) startShow(cap.b); }
  }
  function breathRay(o, d, len) {
    if (cr.b && !cr.state) {
      craneSegs();
      // sample along the breath and test against the mast, jib and beam
      for (let t = 0.1; t < len; t += 0.08) {
        _p.copy(o).addScaledVector(d, t);
        if (segDist(_p, mastA, mastB) < 0.06 || segDist(_p, jibA, jibB) < 0.06 || _p.distanceTo(beamP) < 0.15) { hitCrane(d.x, d.z, 'breath'); break; }
      }
    }
    for (const m of machines) if (m.g.visible && !m.wreck && rayDist(m.g.position, o, d, len) < 0.1) wreckMachine(m, d.x * 2, d.z * 2);
    if (factory && rayDist(_p.set(factory.x, factory.ny * 0.055, factory.z), o, d, len) < Math.max(factory.nx, factory.nz) * 0.06) startShow(factory);
  }
  function breathAt(p, r) {
    if (cr.b && !cr.state) { craneSegs(); if (segDist(p, mastA, mastB) < r + 0.05 || p.distanceTo(beamP) < r + 0.12) hitCrane(p.x - crane.position.x, p.z - crane.position.z, 'breath'); }
    for (const m of machines) if (m.g.visible && m.g.position.distanceTo(p) < r + 0.1) wreckMachine(m, m.g.position.x - p.x, m.g.position.z - p.z);
  }

  function update(dt, t, hits) {
    // fireworks show
    showCD = Math.max(0, showCD - dt);
    if (show > 0 && factory) {
      show -= dt; launchT -= dt;
      if (launchT <= 0) {
        launchT = rnd(0.2, 0.5);
        launch(factory.x + rnd(-0.2, 0.2), factory.ny * 0.11 + 0.05, factory.z + rnd(-0.2, 0.2), rnd(0.9, 1.4));
      }
    }
    updateFireworks(dt);
    updateSplash(dt);

    // crane
    cr.cd -= dt;
    if (cr.b) {
      beacon.visible = Math.sin(t * 5) > 0 || cr.state;
      if (!cr.state) {
        if (cr.avoid === undefined) top.rotation.y += dt * 0.18;
        else { cr.slew += dt * 0.18 / 1.2; top.rotation.y = cr.avoid + Math.PI + Math.sin(cr.slew + cr.yaw0) * 1.2; } // +/-69 degrees around "away"
        trolley.position.x = JIB * (0.55 + Math.sin(t * 0.25) * 0.25);
        cr.swing = Math.max(0, cr.swing - dt * 0.4);
        hook.rotation.x = Math.sin(t * 2.2) * (0.08 + cr.swing * 0.5); hook.rotation.z = Math.sin(t * 1.7) * 0.05;
        const len = CABLE * (0.75 + Math.sin(t * 0.4) * 0.25);
        cable.scale.y = len; hook.position.y = -len; steel.rotation.y = t * 0.3;
        for (const H of hits) {
          if (!H.fast || H.body) continue;
          craneSegs();
          if (segDist(H.p, mastA, mastB) < H.r + 0.04 || segDist(H.p, jibA, jibB) < H.r + 0.04 || H.p.distanceTo(beamP) < H.r + 0.12) hitCrane(H.v.x, H.v.z, 'claw');
        }
      } else if (cr.state === 1) {
        cr.fall = Math.min(1, cr.fall + dt * (0.4 + cr.fall * 2.2));
        crane.quaternion.setFromAxisAngle(cr.axis, cr.fall * Math.PI / 2 * 0.92);
        hook.rotation.x += dt * 2;
        if (cr.fall >= 1) {
          cr.state = 2; cr.gone = 8;
          crane.updateMatrixWorld(true);
          for (let k = 0; k <= 6; k++) { _p.set(0, MAST * k / 6, 0).applyMatrix4(crane.matrixWorld); ctx.burst(_p.x, Math.max(0.03, _p.y), _p.z, 3); ctx.smoke(_p.x, Math.max(0.03, _p.y), _p.z, 2); }
          ctx.sound?.('crash');
        }
      } else if (cr.state === 2) {
        cr.gone -= dt;
        if (cr.gone <= 0) crane.visible = false;
      }
    }

    // machines: back and forth along their street, drum turning; tumble when smashed
    for (const m of machines) {
      if (!m.g.visible && !cr.b) continue;
      if (m.wreck > 0) {
        m.wreck -= dt;
        m.v.y -= 4 * dt; m.g.position.addScaledVector(m.v, dt);
        if (m.g.position.y < 0) { m.g.position.y = 0; m.v.y *= -0.3; m.v.x *= 0.5; m.v.z *= 0.5; m.spin.multiplyScalar(0.5); }
        m.g.rotation.x += m.spin.x * dt; m.g.rotation.y += m.spin.y * dt; m.g.rotation.z += m.spin.z * dt;
        m.g.visible = m.wreck > 0.2;
        if (m.wreck <= 0) { m.g.visible = true; m.g.rotation.set(0, 0, 0); m.u = 0; m.dir = 1; }
        continue;
      }
      const A = m.a, L = Math.hypot(A.x1 - A.x0, A.z1 - A.z0) || 1;
      m.u += m.dir * m.speed * dt / L;
      if (m.u > 1) { m.u = 1; m.dir = -1; } if (m.u < 0) { m.u = 0; m.dir = 1; }
      m.g.position.set(A.x0 + (A.x1 - A.x0) * m.u, 0, A.z0 + (A.z1 - A.z0) * m.u);
      m.g.rotation.set(0, Math.atan2(-(A.z1 - A.z0) * m.dir, (A.x1 - A.x0) * m.dir), 0);
      if (m.g.userData.drum) m.g.userData.drum.rotation.x += dt * 3;
      for (const H of hits) if (H.fast && Math.hypot(m.g.position.x - H.p.x, m.g.position.z - H.p.z) < H.r + 0.08 && (H.body || H.p.y < 0.25)) wreckMachine(m, H.v.x, H.v.z);
    }
  }
  return { setLevel, onDamage, onCapDrop, breathRay, breathAt, update, launch, get factory() { return factory; }, crane: cr, machines };
}
