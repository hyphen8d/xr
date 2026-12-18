// Mech Garage: the Test Yard. A big concrete proving ground ringed by blast walls, hangars and
// floodlight towers, with crate towers to knock down and Bolts to collect.
//
//   const yard = createYard({ scene, audio, onBolt, onDone });
//   yard.show(true|false)                 put the yard in the scene (and its sky, fog and lights) or take it out
//   yard.start('free'|'smash', pos, fwd)  build fresh crate towers in front of pos (world, metres) facing fwd
//   yard.update(dt, ctx)                  ctx = { collect: Vector3 (where Bolts fly to), body: { pos, r } }
//   yard.hitSphere(c, r, vel)             a fist (or the mech's body) at c, radius r, moving at vel. Returns
//                                         { hits, broke } so the caller can rumble.
//   yard.grab(c, r) -> id | -1, yard.hold(id, matrix), yard.release(id, vel)   pick up and throw a crate
//   yard.zap(origin, dir)                 fire a blaster bolt
//   yard.info                             { mode, phase, timeLeft, left, total, stars, count }
//
// The yard works in world metres at mech scale: a crate is 2.4 m, the mech's cockpit is about 9 m up.
// Nothing living is ever here: only crates. Crates topple, tumble and break into planks; every broken
// crate pops out Bolts that fly to the mech on their own (no aiming needed to collect them).
import * as THREE from 'three';

const C = 2.4, H = C / 2;           // crate size and half size
const G = 18;                        // gravity, a little heavy so crates feel big
const ARENA = 88;                    // the mech stays inside this radius (blast walls at 96)
const SMASH_TIME = 90;               // Crate Smash timer, seconds
const MAX_CRATES = 64, MAX_PLANKS = 72, MAX_BOLTS = 90, MAX_ZAPS = 16, MAX_SPARKS = 320, MAX_DUST = 90;
const UP = new THREE.Vector3(0, 1, 0);

// ---------- small helpers ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// merge a list of [geometry, matrix, color] into one non-indexed geometry with vertex colours
function merge(list) {
  let n = 0;
  const parts = list.map(([g, m, col]) => { const gg = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m); n += gg.attributes.position.count; return [gg, new THREE.Color(col)]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), colr = new Float32Array(n * 3);
  let o = 0;
  for (const [g, c] of parts) {
    const k = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < k; i++) { colr[(o + i) * 3] = c.r; colr[(o + i) * 3 + 1] = c.g; colr[(o + i) * 3 + 2] = c.b; }
    o += k; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  out.computeBoundingSphere();
  return out;
}
const M = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sx, sy, sz));

// ---------- textures (drawn once) ----------
function concreteTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8d8c86'; g.fillRect(0, 0, w, h);
    const r = rnd(7);
    for (let i = 0; i < 9000; i++) { const v = 120 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.12 + r() * 0.2})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h, s = 20 + r() * 80; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(60,58,52,0.22)'); gr.addColorStop(1, 'rgba(60,58,52,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
    g.strokeStyle = 'rgba(40,40,38,0.55)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); // slab seams
    g.strokeStyle = 'rgba(40,40,38,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.strokeStyle = 'rgba(50,48,44,0.35)'; g.lineWidth = 1; // hairline cracks
    for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  }, 1);
}
function markingsTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, k = w / 180; // 180 m across
    g.strokeStyle = 'rgba(240,190,40,0.85)'; g.lineWidth = 1.2 * k;
    g.beginPath(); g.arc(cx, cy, 60 * k, 0, Math.PI * 2); g.stroke();
    g.setLineDash([4 * k, 3 * k]); g.beginPath(); g.arc(cx, cy, 30 * k, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(235,235,230,0.7)'; g.lineWidth = 0.6 * k;
    for (const a of [0, Math.PI / 2]) { g.beginPath(); g.moveTo(cx + Math.cos(a) * 62 * k, cy + Math.sin(a) * 62 * k); g.lineTo(cx - Math.cos(a) * 62 * k, cy - Math.sin(a) * 62 * k); g.stroke(); }
    // hazard-striped landing pad where the mech drops in
    const pr = 9 * k;
    g.save(); g.beginPath(); g.arc(cx, cy, pr, 0, Math.PI * 2); g.arc(cx, cy, pr - 1.4 * k, 0, Math.PI * 2, true); g.clip();
    for (let i = -20; i < 20; i++) { g.fillStyle = i % 2 ? 'rgba(25,25,25,0.85)' : 'rgba(245,190,30,0.9)'; g.beginPath(); g.moveTo(cx + i * 1.4 * k, cy - pr); g.lineTo(cx + (i + 1) * 1.4 * k, cy - pr); g.lineTo(cx + (i + 1) * 1.4 * k - 2 * pr, cy + pr); g.lineTo(cx + i * 1.4 * k - 2 * pr, cy + pr); g.fill(); }
    g.restore();
    g.fillStyle = 'rgba(240,240,235,0.75)'; g.font = `bold ${7 * k}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TEST YARD 01', cx, cy + 20 * k);
    g.font = `bold ${4 * k}px Arial, sans-serif`; g.fillText('MG', cx, cy);
    g.save(); g.translate(cx, cy - 44 * k); g.font = `bold ${5 * k}px Arial, sans-serif`; g.fillStyle = 'rgba(245,190,30,0.8)'; g.fillText('▲  SMASH ZONE  ▲', 0, 0); g.restore();
  });
}
function crateTex() {
  return canvasTex(256, 256, (g, w, h) => {
    // a steel-framed cargo crate: light base (tinted per crate), planks, corner plates, stencil and a hazard band
    g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h);
    const r = rnd(3);
    for (let i = 0; i < 5; i++) { const y = 22 + i * 43; g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`; g.fillRect(22, y, w - 44, 41); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(22, y + 40, w - 44, 2); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.08})`; g.fillRect(r() * w, r() * h, 8 + r() * 20, 1); }
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 8; g.beginPath(); g.moveTo(30, 30); g.lineTo(w - 30, h - 30); g.stroke(); // brace
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, 20); g.fillRect(0, h - 20, w, 20); g.fillRect(0, 0, 20, h); g.fillRect(w - 20, 0, 20, h); // steel frame
    g.fillStyle = '#6b6f75'; for (const [x, y] of [[0, 0], [w - 34, 0], [0, h - 34], [w - 34, h - 34]]) g.fillRect(x, y, 34, 34);
    g.fillStyle = '#2b2d30'; for (const [x, y] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10], [w / 2, 10], [w / 2, h - 10], [10, h / 2], [w - 10, h / 2]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(30,30,30,0.7)'; g.font = 'bold 34px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('MG-07', w / 2, h / 2 + 4);
    g.font = 'bold 16px Arial, sans-serif'; g.fillText('TEST CARGO', w / 2, h / 2 + 30);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#222' : '#e9b51e'; g.beginPath(); g.moveTo(20 + i * 27, h - 64); g.lineTo(47 + i * 27, h - 64); g.lineTo(34 + i * 27, h - 46); g.lineTo(7 + i * 27, h - 46); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(80,60,40,${r() * 0.25})`; g.beginPath(); g.arc(r() * w, r() * h, r() * 3, 0, 7); g.fill(); } // scuffs
  });
}
function wallTex() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#a3a097'; g.fillRect(0, 0, w, h);
    const r = rnd(11);
    for (let i = 0; i < 3000; i++) { const v = 130 + r() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v - 8},0.18)`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2a2a2a' : '#e2ad1f'; g.beginPath(); g.moveTo(i * 24, h - 26); g.lineTo(i * 24 + 24, h - 26); g.lineTo(i * 24 + 12, h); g.lineTo(i * 24 - 12, h); g.fill(); }
    g.fillStyle = 'rgba(40,40,40,0.5)'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(70,60,50,0.18)'; g.fillRect(r() * w, 4, 2 + r() * 4, r() * 60); } // rain streaks
    g.fillStyle = 'rgba(30,30,30,0.55)'; g.font = 'bold 22px Arial, sans-serif'; g.fillText('B-' + (10 + (r() * 80 | 0)), 18, 44);
  });
}
function hangarTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d8a93'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 11, 0, 4, h); }
    const r = rnd(5);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(90,60,40,${r() * 0.18})`; g.fillRect(r() * w, r() * h, 3 + r() * 8, 10 + r() * 60); }
  }, 1);
}

// ---------- the point particles (sparks and dust share one tiny shader) ----------
function makePoints(max, additive) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec4 color; attribute float size; varying vec4 vC;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = size * projectionMatrix[1][1] * 300.0 / max(0.5, -mv.z); }`,
    fragmentShader: additive
      ? `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = smoothstep(1.0,0.0,d); gl_FragColor = vec4(vC.rgb*a*vC.a, 1.0); }`
      : `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = smoothstep(1.0,0.2,d)*vC.a; if(a<0.01) discard; gl_FragColor = vec4(vC.rgb, a); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const list = [];
  return {
    obj: pts,
    add(p, v, life, size, r, g, b, a = 1, grow = 0, drag = 0, grav = 0) { if (list.length >= max) list.shift(); list.push({ p: p.clone(), v: v.clone(), age: 0, life, size, r, g, b, a, grow, drag, grav }); },
    update(dt) {
      const P = geo.attributes.position.array, Cc = geo.attributes.color.array, S = geo.attributes.size.array;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; q.age += dt; if (q.age >= q.life) list.splice(i, 1); }
      for (const q of list) {
        q.v.y -= q.grav * dt; q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt)); q.p.addScaledVector(q.v, dt);
        if (q.p.y < 0.1) { q.p.y = 0.1; q.v.y *= -0.3; }
        const f = q.age / q.life;
        P[n * 3] = q.p.x; P[n * 3 + 1] = q.p.y; P[n * 3 + 2] = q.p.z;
        Cc[n * 4] = q.r; Cc[n * 4 + 1] = q.g; Cc[n * 4 + 2] = q.b; Cc[n * 4 + 3] = q.a * (1 - f) * (additive ? 1 : Math.min(1, f * 6));
        S[n] = q.size * (1 + q.grow * f); n++;
      }
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
    clear() { list.length = 0; geo.setDrawRange(0, 0); },
  };
}

export function createYard({ scene, audio = null, onBolt = null, onDone = null } = {}) {
  const lastSnd = {};
  const snd = (name, o) => { // crates landing and fists hitting can pile up: at most one of each every 70 ms
    const now = performance.now();
    if ((name === 'crateLand' || name === 'hit' || name === 'crateBreak') && now - (lastSnd[name] || 0) < 70) return;
    lastSnd[name] = now;
    try { audio?.play?.(name, o); } catch (e) { /* sound is optional */ }
  };
  const group = new THREE.Group(); group.name = 'yard'; group.visible = false;

  // ---------- sky, light, ground ----------
  const skyGeo = new THREE.SphereGeometry(900, 24, 12);
  { const c = [], top = new THREE.Color(0x3f7fc4), mid = new THREE.Color(0xa9cbe6), low = new THREE.Color(0xe7dccb), p = skyGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 900; const col = y > 0.15 ? mid.clone().lerp(top, Math.min(1, (y - 0.15) / 0.6)) : low.clone().lerp(mid, Math.max(0, (y + 0.05) / 0.2)); c.push(col.r, col.g, col.b); }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; group.add(sky);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b604f, 1.25); group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.3); sun.position.set(-120, 200, 80); group.add(sun);

  const concrete = concreteTex(); concrete.repeat.set(40, 40);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ map: concrete, color: 0xd8d6cf }));
  ground.rotation.x = -Math.PI / 2; group.add(ground);
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshLambertMaterial({ map: markingsTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  marks.rotation.x = -Math.PI / 2; marks.position.y = 0.02; marks.renderOrder = 1; group.add(marks);

  // ---------- blast walls, gantry, floodlights (one mesh), hangars (one mesh), lamps, hills ----------
  {
    const parts = [], box = new THREE.BoxGeometry(1, 1, 1), N = 44, R = 96;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R, seg = (2 * Math.PI * R) / N;
      parts.push([box, M(x, 3.5, z, a, seg - 0.6, 7, 3), i % 7 === 0 ? 0xb9b2a2 : 0xc9c5ba]);         // barrier slab
      parts.push([box, M(x * 1.012, 1.2, z * 1.012, a, seg - 0.6, 2.4, 2.2), 0xa9a397]);                  // foot
      parts.push([box, M(x * 0.983, 6.9, z * 0.983, a, seg - 0.2, 0.5, 0.5), 0x8d8a82]);                  // cap rail
    }
    const wallGeo = merge(parts);
    group.add(new THREE.Mesh(wallGeo, new THREE.MeshLambertMaterial({ map: wallTex(), vertexColors: true })));

    // steel structures: gantry crane over the east side, floodlight masts, a radar mast
    const steel = [], cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    const gx = 70, gz = -40, span = 46;
    for (const s of [-1, 1]) for (const t of [-1, 1]) steel.push([box, M(gx + t * 5, 15, gz + s * span / 2, 0, 1.6, 30, 1.6), 0xd49a1c]);
    for (const t of [-1, 1]) steel.push([box, M(gx + t * 5, 30.5, gz, 0, 1.8, 2.2, span + 2), 0xd8a21f]);
    for (const s of [-1, 1]) steel.push([box, M(gx, 30.5, gz + s * span / 2, 0, 11.6, 2.2, 1.8), 0xd8a21f]);
    steel.push([box, M(gx, 28, gz + 6, 0, 8, 3, 5), 0x3b4148]);   // trolley
    steel.push([cyl, M(gx, 20, gz + 6, 0, 0.3, 14, 0.3), 0x222222]); // hoist cable
    steel.push([box, M(gx, 12.5, gz + 6, 0, 3, 1.2, 3), 0x30353b]);
    const masts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, x = Math.sin(a) * 104, z = Math.cos(a) * 104;
      steel.push([cyl, M(x, 20, z, 0, 1.2, 40, 1.2), 0x6f747a]);
      for (let k = 0; k < 4; k++) steel.push([box, M(x, 6 + k * 9, z, a + k, 4.2, 0.3, 0.3), 0x5a5f66]);
      steel.push([box, M(x, 40.5, z, a, 8, 3.2, 1.6), 0x40454b]);
      masts.push([x, 40.5, z, a]);
    }
    steel.push([cyl, M(-60, 26, 130, 0, 1.0, 52, 1.0), 0x7a7f86]);
    steel.push([box, M(-60, 52, 130, 0.4, 9, 2.4, 1.2), 0xdadde0]);
    group.add(new THREE.Mesh(merge(steel), new THREE.MeshLambertMaterial({ vertexColors: true })));

    const lamps = [];
    for (const [x, y, z, a] of masts) { const dx = -Math.sin(a) * 0.9, dz = -Math.cos(a) * 0.9; for (let k = -1; k <= 1; k++) lamps.push([box, M(x + dx + Math.cos(a) * k * 2.4, y, z + dz - Math.sin(a) * k * 2.4, a, 2, 2.2, 0.3), 0xfff6d8]); }
    for (let i = 0; i < 44; i += 2) { const a = (i / 44) * Math.PI * 2, R2 = 95.2; lamps.push([box, M(Math.sin(a) * R2, 6.2, Math.cos(a) * R2, a, 0.8, 0.4, 0.2), 0xff9a3a]); }
    group.add(new THREE.Mesh(merge(lamps), new THREE.MeshBasicMaterial({ vertexColors: true })));

    // hangars past the wall: half-tube roofs with big doors
    const hang = [], half = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false, 0, Math.PI);
    const H3 = [[-110, 60, 1.2, 34], [-20, 140, 0.1, 40], [110, 80, -1.0, 30], [130, -70, -1.7, 28]];
    for (const [x, z, a, s] of H3) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, a, Math.PI / 2, 'YXZ')), new THREE.Vector3(s * 0.55, s * 1.6, s * 0.55));
      hang.push([half, m, 0xa8b4bc]);
      hang.push([box, M(x + Math.sin(a) * s * 0.8, s * 0.24, z + Math.cos(a) * s * 0.8, a, s * 0.75, s * 0.48, 0.5), 0x5d6870]);
    }
    group.add(new THREE.Mesh(merge(hang), new THREE.MeshLambertMaterial({ map: hangarTex(), vertexColors: true })));

    // far hills and mountains (fog softens them)
    const hills = [], cone = new THREE.ConeGeometry(1, 1, 7);
    const r = rnd(21);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2 + r() * 0.1, d = 420 + r() * 180, s = 70 + r() * 110, h = 60 + r() * 120; hills.push([cone, M(Math.sin(a) * d, h / 2 - 4, Math.cos(a) * d, r() * 3, s, h, s * (0.7 + r() * 0.5)), r() < 0.5 ? 0x7f8f7a : 0x8b927f]); }
    group.add(new THREE.Mesh(merge(hills), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }

  // ---------- crates (one instanced mesh) ----------
  const crateGeo = new THREE.BoxGeometry(C, C, C);
  const crateMesh = new THREE.InstancedMesh(crateGeo, new THREE.MeshLambertMaterial({ map: crateTex() }), MAX_CRATES);
  crateMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); crateMesh.frustumCulled = false; crateMesh.count = 0;
  group.add(crateMesh);
  const TINTS = [0xc89a62, 0x7f9460, 0x5f86ab, 0xc6743c, 0xa9a59a];
  const GOLD = 0xffd24a;
  const crates = []; // { p, q, v, w, state: 0 stacked, 1 loose, 2 resting, 3 broken, 4 held, below: [], gold, cd, t }
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _zero = new THREE.Vector3(0, 0, 0);
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

  // ---------- planks (bits of broken crates) ----------
  const plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.18, 0.5), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX_PLANKS);
  plankMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); plankMesh.frustumCulled = false; plankMesh.count = 0; group.add(plankMesh);
  const planks = [];

  // ---------- Bolts: a hex nut with a short bolt through it ----------
  const boltGeo = (() => { const nut = new THREE.CylinderGeometry(0.55, 0.55, 0.32, 6); const shaft = new THREE.CylinderGeometry(0.2, 0.2, 0.9, 8); const head = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 6); return merge([[nut, M(0, 0, 0), 0xffffff], [shaft, M(0, 0.1, 0), 0xd8d8d8], [head, M(0, 0.55, 0), 0xffffff]]); })();
  const boltMesh = new THREE.InstancedMesh(boltGeo, new THREE.MeshPhongMaterial({ color: 0xffc83a, emissive: 0x6a4300, shininess: 90, specular: 0xffffff, vertexColors: true }), MAX_BOLTS);
  boltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); boltMesh.frustumCulled = false; boltMesh.count = 0; group.add(boltMesh);
  const bolts = [];

  // ---------- blaster bolts ----------
  const zapGeo = new THREE.CylinderGeometry(0.22, 0.22, 4.5, 6, 1); zapGeo.rotateX(Math.PI / 2);
  const zapMesh = new THREE.InstancedMesh(zapGeo, new THREE.MeshBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_ZAPS);
  zapMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); zapMesh.frustumCulled = false; zapMesh.count = 0; group.add(zapMesh);
  const zaps = [];

  const sparks = makePoints(MAX_SPARKS, true), dust = makePoints(MAX_DUST, false);
  group.add(sparks.obj, dust.obj);

  // ---------- state ----------
  let mode = 'free', phase = 'idle', timeLeft = 0, countdown = 0, allDownT = 0, stars = 0, layoutSeed = 1, lastTick = 0;
  let anchorPos = new THREE.Vector3(), anchorFwd = new THREE.Vector3(0, 0, -1);

  function burst(p, n, speed, col = [1, 0.75, 0.3]) {
    for (let i = 0; i < n; i++) { _v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8)); sparks.add(p, _v, 0.35 + Math.random() * 0.4, 0.35 + Math.random() * 0.3, col[0], col[1], col[2], 1, -0.6, 1.5, G * 0.8); }
  }
  function puff(p, n, size = 3) {
    for (let i = 0; i < n; i++) { _v.set(Math.random() - 0.5, 0.25 + Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(5); _v2.copy(p).add(_v.clone().multiplyScalar(0.25)); dust.add(_v2, _v, 1.4 + Math.random() * 0.8, size * (0.7 + Math.random() * 0.6), 0.72, 0.68, 0.6, 0.55, 1.6, 2.2, -0.5); }
  }

  function clearAll() {
    crates.length = 0; planks.length = 0; zaps.length = 0;
    crateMesh.count = plankMesh.count = zapMesh.count = 0; sparks.clear(); dust.clear();
  }

  function addCrate(p, below, gold) {
    if (crates.length >= MAX_CRATES) return -1;
    const id = crates.length;
    const yaw = (Math.random() - 0.5) * 0.08;
    crates.push({ p: p.clone(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), v: new THREE.Vector3(), w: new THREE.Vector3(), state: 0, below, gold, cd: 0, t: 0 });
    crateMesh.setColorAt(id, new THREE.Color(gold ? GOLD : TINTS[(Math.random() * TINTS.length) | 0]));
    return id;
  }

  // towers, walls and pyramids laid out in front of the mech (nothing behind a seated player)
  function layout(pos, fwd) {
    clearAll();
    const r = rnd(layoutSeed++ * 7919);
    const f = _v.copy(fwd).setY(0).normalize().clone(), right = new THREE.Vector3(-f.z, 0, f.x);
    const at = (d, l) => { const p = pos.clone().addScaledVector(f, d).addScaledVector(right, l); const len = Math.hypot(p.x, p.z); if (len > ARENA - 10) p.multiplyScalar((ARENA - 10) / len); return p; };
    const column = (base, n) => { let below = []; for (let k = 0; k < n; k++) { const id = addCrate(new THREE.Vector3(base.x + (r() - 0.5) * 0.2, H + k * C, base.z + (r() - 0.5) * 0.2), below, r() < 0.08); below = [id]; } };
    const wall = (base, w, n) => { let row = []; for (let k = 0; k < n; k++) { const nr = []; for (let i = 0; i < w; i++) { const p = base.clone().addScaledVector(right, (i - (w - 1) / 2) * C); p.y = H + k * C; nr.push(addCrate(p, row.length ? [row[i]] : [], r() < 0.08)); } row = nr; } };
    const pyramid = (base, w) => { let row = [], width = w; for (let k = 0; width > 0; k++, width--) { const nr = []; for (let i = 0; i < width; i++) { const p = base.clone().addScaledVector(right, (i - (width - 1) / 2) * (C + 0.05)); p.y = H + k * C; nr.push(addCrate(p, k ? [row[i], row[i + 1]] : [], k === w - 1)); } row = nr; } };
    const near = 12 + r() * 3;
    column(at(near, -7 - r() * 2), 3 + (r() * 2 | 0));
    column(at(near + 1, 7 + r() * 2), 3 + (r() * 2 | 0));
    if (r() < 0.5) wall(at(near + 10, (r() - 0.5) * 6), 3, 3); else pyramid(at(near + 10, (r() - 0.5) * 6), 4);
    column(at(near + 19, -14 - r() * 4), 5 + (r() * 2 | 0));
    column(at(near + 21, 14 + r() * 4), 5 + (r() * 2 | 0));
    if (r() < 0.5) pyramid(at(near + 26, (r() - 0.5) * 8), 4); else wall(at(near + 26, (r() - 0.5) * 8), 4, 2);
    crateMesh.count = crates.length;
    if (crateMesh.instanceColor) crateMesh.instanceColor.needsUpdate = true;
    allDownT = 0;
  }

  function loosen(c, v) {
    if (c.state === 3) return;
    c.state = 1; c.t = 0;
    if (v) c.v.copy(v);
    c.w.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3);
  }
  function breakCrate(c, dir) {
    if (c.state === 3) return;
    c.state = 3;
    snd('crateBreak', { pos: c.p.clone(), power: 1 });
    burst(c.p, 14, 14, [1, 0.8, 0.45]); puff(c.p, 5, 4);
    for (let i = 0; i < 6; i++) {
      if (planks.length >= MAX_PLANKS) planks.shift();
      const v = new THREE.Vector3((Math.random() - 0.5) * 10, 5 + Math.random() * 8, (Math.random() - 0.5) * 10); if (dir) v.addScaledVector(dir, 6);
      planks.push({ p: c.p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), v, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)), w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), age: 0, col: crateMesh.instanceColor ? new THREE.Color().fromArray(crateMesh.instanceColor.array, crates.indexOf(c) * 3) : new THREE.Color(0xd7a86a) });
    }
    const n = c.gold ? 6 : 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) dropBolt(c.p);
    // anything resting on it falls
    for (const o of crates) if (o.state === 0 && o.below.includes(crates.indexOf(c))) loosen(o, new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2));
  }
  function dropBolt(p) {
    if (bolts.length >= MAX_BOLTS) return;
    bolts.push({ p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 9, 8 + Math.random() * 6, (Math.random() - 0.5) * 9), age: 0, spin: Math.random() * 6 });
  }

  // fall-through: a stacked crate whose support moved falls too
  function checkSupport() {
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of crates) if (c.state === 0 && c.below.length && c.below.some(i => crates[i].state !== 0)) { loosen(c, new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5)); changed = true; }
    }
  }

  // closest point on crate c to world point p; returns distance
  function boxDist(c, p, out) {
    _q.copy(c.q).invert();
    _v.copy(p).sub(c.p).applyQuaternion(_q);
    _v2.set(THREE.MathUtils.clamp(_v.x, -H, H), THREE.MathUtils.clamp(_v.y, -H, H), THREE.MathUtils.clamp(_v.z, -H, H));
    const d = _v.distanceTo(_v2);
    if (out) out.copy(_v2).applyQuaternion(c.q).add(c.p);
    return d;
  }

  function hitSphere(center, r, vel, { power = 1, body = false } = {}) {
    let hits = 0, broke = 0;
    const speed = vel.length();
    for (const c of crates) {
      if (c.state === 3 || c.state === 4 || c.cd > 0) continue;
      if (Math.abs(c.p.x - center.x) > r + C || Math.abs(c.p.z - center.z) > r + C || Math.abs(c.p.y - center.y) > r + C) continue;
      if (boxDist(c, center) > r) continue;
      if (speed < (body ? 1 : 2.5)) { // a slow touch nudges loose crates out of the way, stacks stay put
        if (c.state !== 0) { _v.copy(c.p).sub(center).setY(0).normalize(); c.p.addScaledVector(_v, 0.15); }
        continue;
      }
      hits++; c.cd = 0.18;
      const hard = speed * power;
      if (!body && hard > 30 && c.state !== 0) { breakCrate(c, vel.clone().normalize()); broke++; continue; }
      if (!body && hard > 42) { breakCrate(c, vel.clone().normalize()); broke++; continue; }
      _v.copy(vel).multiplyScalar(body ? 1.3 : 1.05); _v.y += Math.min(10, speed * 0.25) + 2;
      loosen(c, _v);
      c.w.multiplyScalar(1 + speed * 0.1);
      burst(center, 6, 8); puff(center, 1, 2.5);
      snd('hit', { pos: center.clone(), power: Math.min(1, speed / 35) });
    }
    if (hits) checkSupport();
    return { hits, broke };
  }

  function grab(center, r) {
    let best = -1, bd = r;
    crates.forEach((c, i) => { if (c.state === 3 || c.state === 4) return; const d = boxDist(c, center); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { crates[best].state = 4; checkSupport(); }
    return best;
  }
  function hold(id, matrix) {
    const c = crates[id]; if (!c || c.state !== 4) return;
    matrix.decompose(c.p, c.q, _s); _s.set(1, 1, 1);
  }
  function release(id, vel) {
    const c = crates[id]; if (!c || c.state !== 4) return;
    loosen(c, vel); c.w.multiplyScalar(1.5); c.thrown = true;
  }

  function zap(origin, dir) {
    if (zaps.length >= MAX_ZAPS) zaps.shift();
    zaps.push({ p: origin.clone(), d: dir.clone().normalize(), age: 0 });
    sparks.add(origin, dir.clone().multiplyScalar(6), 0.15, 1.2, 0.5, 1, 1);
  }

  function start(m, pos, fwd) {
    mode = m === 'smash' ? 'smash' : 'free';
    if (pos) anchorPos.copy(pos); if (fwd) anchorFwd.copy(fwd);
    for (const b of bolts) { collectBolt(b); } bolts.length = 0; // never lose a Bolt that was still in the air
    layout(anchorPos, anchorFwd);
    stars = 0;
    if (mode === 'smash') { phase = 'count'; countdown = 3; timeLeft = SMASH_TIME; lastTick = 4; }
    else { phase = 'play'; timeLeft = 0; snd('go'); }
  }
  function collectBolt() { onBolt?.(1); }

  function show(on) {
    if (on && !group.parent) scene.add(group);
    group.visible = on;
    if (on) { saved.bg = scene.background; saved.fog = scene.fog; scene.background = new THREE.Color(0xa9cbe6); scene.fog = new THREE.Fog(0xc4d5e2, 160, 760); }
    else if (saved.bg !== undefined) { scene.background = saved.bg; scene.fog = saved.fog; saved.bg = undefined; }
  }
  const saved = {};

  // ---------- per frame ----------
  function update(dt, ctx = {}) {
    if (!group.visible) return;
    dt = Math.min(dt, 0.05);

    // challenge clock
    if (phase === 'count') {
      const before = Math.ceil(countdown); countdown -= dt;
      if (Math.ceil(countdown) !== before && countdown > 0) snd('tick');
      if (countdown <= 0) { phase = 'play'; snd('go'); }
    } else if (phase === 'play' && mode === 'smash') {
      timeLeft -= dt;
      const s = Math.ceil(timeLeft);
      if (s <= 10 && s < lastTick && s > 0) { lastTick = s; snd('tick'); }
      if (timeLeft <= 0) { timeLeft = 0; phase = 'done'; stars = 0; snd('timeUp'); onDone?.({ mode, stars, time: SMASH_TIME }); }
    }

    // crates
    const loose = [];
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.cd > 0) c.cd -= dt;
      if (c.state === 1) {
        c.t += dt;
        c.v.y -= G * dt;
        c.p.addScaledVector(c.v, dt);
        const wl = c.w.length(); if (wl > 1e-4) { _q.setFromAxisAngle(_v.copy(c.w).divideScalar(wl), wl * dt); c.q.premultiply(_q).normalize(); }
        // lowest corner of the box for its current turn
        _m.makeRotationFromQuaternion(c.q); const e = _m.elements;
        const h = H * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]));
        if (c.p.y - h < 0) {
          c.p.y = h;
          const impact = -c.v.y;
          if (impact > 0) {
            if (impact > 17 || (c.thrown && impact > 9)) { breakCrate(c, null); continue; }
            if (impact > 4) { snd('crateLand', { pos: c.p.clone(), power: Math.min(1, impact / 15) }); puff(_v.set(c.p.x, 0.5, c.p.z), 2, 3); }
            c.v.y = impact * 0.22;
          }
          c.v.x *= Math.pow(0.12, dt); c.v.z *= Math.pow(0.12, dt); c.w.multiplyScalar(Math.pow(0.08, dt));
          // settle flat on the nearest face
          if (c.v.lengthSq() < 4 && c.t > 0.25) {
            let best = null, bd = -2;
            for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { _v.fromArray(ax).applyQuaternion(c.q); const d = Math.abs(_v.y); if (d > bd) { bd = d; best = _v.clone().multiplyScalar(Math.sign(_v.y) || 1); } }
            _q2.setFromUnitVectors(best, UP); _q.copy(_q2).multiply(c.q);
            c.q.slerp(_q, Math.min(1, dt * 6));
            if (bd > 0.995 && c.v.lengthSq() < 0.5) { c.state = 2; c.thrown = false; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.p.y = H; }
          }
        }
        // keep crates inside the blast walls
        const len = Math.hypot(c.p.x, c.p.z); if (len > 93) { c.p.x *= 93 / len; c.p.z *= 93 / len; c.v.x *= -0.3; c.v.z *= -0.3; }
        loose.push(c);
      }
    }
    // crate vs crate (cheap spheres): a flying crate can knock a stacked one loose, chain reactions welcome
    for (const a of loose) {
      for (const b of crates) {
        if (a === b || b.state === 3 || b.state === 4) continue;
        const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > (C * 0.98) ** 2 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, push = C * 0.98 - d;
        const rel = (a.v.x - b.v.x) * nx + (a.v.y - b.v.y) * ny + (a.v.z - b.v.z) * nz;
        if (b.state === 0 || b.state === 2) {
          if (rel > 6) { loosen(b, _v.set(nx, ny, nz).multiplyScalar(rel * 0.6).add(_v2.set(0, 2, 0))); a.v.multiplyScalar(0.5); if (b.state === 1) checkSupport(); }
          else { a.p.x -= nx * push; a.p.y -= ny * push; a.p.z -= nz * push; if (rel > 0) { a.v.x -= nx * rel * 1.2; a.v.y -= ny * rel * 1.2; a.v.z -= nz * rel * 1.2; } }
        } else if (b.state === 1) {
          a.p.x -= nx * push / 2; a.p.y -= ny * push / 2; a.p.z -= nz * push / 2; b.p.x += nx * push / 2; b.p.y += ny * push / 2; b.p.z += nz * push / 2;
          if (rel > 0) { const j = rel * 0.65; a.v.x -= nx * j; a.v.y -= ny * j; a.v.z -= nz * j; b.v.x += nx * j; b.v.y += ny * j; b.v.z += nz * j; }
        }
      }
    }
    // the mech's body shoves crates aside as it walks
    if (ctx.body) hitSphere(ctx.body.pos, ctx.body.r, ctx.body.vel || _zero, { body: true });

    // write crate instances
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.state === 3) _m.makeScale(0, 0, 0); else _m.compose(c.p, c.q, _s);
      crateMesh.setMatrixAt(i, _m);
    }
    crateMesh.instanceMatrix.needsUpdate = true;

    // win check: every crate off its stack
    const left = crates.filter(c => c.state === 0).length;
    if (phase === 'play' && crates.length && left === 0) {
      if (mode === 'smash') {
        phase = 'done'; stars = timeLeft >= 40 ? 3 : timeLeft >= 15 ? 2 : 1;
        snd('win', { power: stars / 3 }); onDone?.({ mode, stars, time: SMASH_TIME - timeLeft });
      } else {
        allDownT += dt;
        if (allDownT > 4) { // Free Play: a fresh set of towers rises in front of you
          for (const c of crates) if (c.state !== 3) breakCrate(c, null);
          anchorPos.copy(ctx.pos || anchorPos); if (ctx.fwd) anchorFwd.copy(ctx.fwd);
          start('free');
        }
      }
    }

    // planks
    plankMesh.count = planks.length;
    for (let i = planks.length - 1; i >= 0; i--) {
      const k = planks[i]; k.age += dt;
      if (k.age > 5) { planks.splice(i, 1); continue; }
      k.v.y -= G * dt; k.p.addScaledVector(k.v, dt);
      if (k.p.y < 0.12) { k.p.y = 0.12; k.v.y *= -0.25; k.v.x *= 0.7; k.v.z *= 0.7; k.w.multiplyScalar(0.6); }
      const wl = k.w.length(); if (wl > 1e-3) { _q.setFromAxisAngle(_v.copy(k.w).divideScalar(wl), wl * dt); k.q.premultiply(_q); }
    }
    plankMesh.count = planks.length;
    planks.forEach((k, i) => { const s = k.age > 4 ? 1 - (k.age - 4) : 1; _m.compose(k.p, k.q, _v.set(s, s, s)); plankMesh.setMatrixAt(i, _m); plankMesh.setColorAt(i, k.col); });
    plankMesh.instanceMatrix.needsUpdate = true; if (plankMesh.instanceColor) plankMesh.instanceColor.needsUpdate = true;

    // Bolts pop out, then fly to the mech by themselves
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.age += dt; b.spin += dt * 6;
      if (b.age < 0.7 || !ctx.collect) {
        b.v.y -= G * dt; b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.4) { b.p.y = 0.4; b.v.y = Math.abs(b.v.y) * 0.45; b.v.x *= 0.7; b.v.z *= 0.7; }
      } else {
        _v.copy(ctx.collect).sub(b.p); const d = _v.length();
        const sp = Math.min(90, 12 + (b.age - 0.7) * 60);
        b.v.lerp(_v.multiplyScalar(sp / Math.max(d, 0.001)), Math.min(1, dt * 5));
        b.p.addScaledVector(b.v, dt);
        if (d < 2.5) { bolts.splice(i, 1); snd('bolt', { power: 0.7 }); sparks.add(b.p, _zero, 0.25, 1.2, 1, 0.85, 0.3); collectBolt(b); continue; }
      }
    }
    boltMesh.count = bolts.length;
    bolts.forEach((b, i) => { _e.set(0.5, b.spin, 0.3); _q.setFromEuler(_e); _m.compose(b.p, _q, _v.set(1.4, 1.4, 1.4)); boltMesh.setMatrixAt(i, _m); });
    boltMesh.instanceMatrix.needsUpdate = true;

    // blaster bolts
    for (let i = zaps.length - 1; i >= 0; i--) {
      const z = zaps[i]; z.age += dt;
      let hit = null;
      const steps = 3, step = (160 * dt) / steps;
      for (let s = 0; s < steps && !hit; s++) {
        z.p.addScaledVector(z.d, step);
        if (z.p.y <= 0.1) { hit = 'ground'; break; }
        for (const c of crates) { if (c.state === 3 || c.state === 4) continue; if (Math.abs(c.p.x - z.p.x) > C || Math.abs(c.p.z - z.p.z) > C || Math.abs(c.p.y - z.p.y) > C) continue; if (boxDist(c, z.p) < 0.5) { hit = c; break; } }
      }
      if (hit || z.age > 1.4 || Math.hypot(z.p.x, z.p.z) > 95) {
        if (hit && hit !== 'ground') { breakCrate(hit, z.d); checkSupport(); snd('zapHit', { pos: z.p.clone(), power: 1 }); burst(z.p, 16, 16, [0.5, 1, 1]); }
        else if (hit === 'ground') { z.p.y = 0.2; burst(z.p, 10, 10, [0.5, 1, 1]); puff(z.p, 1, 3); snd('zapHit', { pos: z.p.clone(), power: 0.5 }); }
        zaps.splice(i, 1);
      }
    }
    zapMesh.count = zaps.length;
    zaps.forEach((z, i) => { _q.setFromUnitVectors(_v.set(0, 0, 1), z.d); _m.compose(z.p, _q, _s); zapMesh.setMatrixAt(i, _m); });
    zapMesh.instanceMatrix.needsUpdate = true;

    sparks.update(dt); dust.update(dt);
  }

  return {
    group, show, start, update, hitSphere, grab, hold, release, zap, burst, puff,
    get crates() { return crates; },
    get info() {
      const left = crates.filter(c => c.state === 0).length;
      return { mode, phase, timeLeft, countdown, left, total: crates.length, stars, bolts: bolts.length };
    },
    ARENA,
  };
}
