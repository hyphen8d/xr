// KAIJU STOMP: the Trophy Room and saved progress.
//  - Progress: the city you reached (plus score and boss order) is saved, so the next visit continues
//    from there. "Start Fresh" on the menu goes back to city 1. Only Reset Progress (reset.js) clears level and trophies.
//  - Unlocks: monster level ups unlock claw trails, hats and horns, and monster colours (one per level, 2 to 13).
//    Stars used to buy these; the old 'kaiju:stars' total is only read now, so nothing already earned is lost.
//  - Mech gears: one trophy for each mech boss beaten.
//  - ClawTrail: a glowing ribbon behind each claw when you swing fast (two tiny meshes, Quest friendly).
// Everything is kept through save.js: 'kaiju:stars' (old saves, read only), 'kaiju:save',
// 'kaiju:equip', 'kaiju:mechs'.
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
import { Save } from './save.js';
const load = (k, d) => Save.json(k, d);
const store = (k, v) => Save.set(k, v);

// ---------------------------------------------------------------- unlocks
export const SKINS = {
  classic: null,
  midnight: { skin: 0x2b2d42, belly: 0x8d99ae, spike: 0xef233c },
  golden: { skin: 0xffc107, belly: 0xfff3c4, spike: 0xff6f00 },
  toxic: { skin: 0x9ccc00, belly: 0xf4ff81, spike: 0x6200ea },
  candy: { skin: 0xff80ab, belly: 0xfff0f6, spike: 0x7c4dff },
  magma: { skin: 0x3a2a2a, belly: 0xff7043, spike: 0xffab00 },
  steel: { skin: 0x90a4ae, belly: 0xeceff1, spike: 0x00b8d4 },
};
// the monster level that unlocks each one (one per level from 2 to 20, next to that level's new power).
// `stars` is the old star price: saves from before stars were folded into monster levels keep what they had.
export const UNLOCKS = [
  { id: 'fire', level: 2, kind: 'trail', stars: 3, name: 'Fire Trail', icon: '🔥' },
  { id: 'party', level: 3, kind: 'hat', stars: 6, name: 'Party Hat', icon: '🎉' },
  { id: 'midnight', level: 4, kind: 'skin', stars: 10, name: 'Midnight', icon: '🌙' },
  { id: 'rainbow', level: 5, kind: 'trail', stars: 14, name: 'Rainbow Trail', icon: '🌈' },
  { id: 'horns', level: 6, kind: 'hat', stars: 18, name: 'Big Horns', icon: '🐂' },
  { id: 'golden', level: 7, kind: 'skin', stars: 23, name: 'Golden', icon: '🥇' },
  { id: 'sparkle', level: 8, kind: 'trail', stars: 28, name: 'Sparkle Trail', icon: '✨' },
  { id: 'crown', level: 9, kind: 'hat', stars: 34, name: 'Royal Crown', icon: '👑' },
  { id: 'toxic', level: 10, kind: 'skin', stars: 40, name: 'Toxic', icon: '☢️' },
  { id: 'lightning', level: 11, kind: 'trail', stars: 46, name: 'Lightning Trail', icon: '⚡' },
  { id: 'viking', level: 12, kind: 'hat', stars: 53, name: 'Viking Helmet', icon: '🪖' },
  { id: 'candy', level: 13, kind: 'skin', stars: 60, name: 'Candy', icon: '🍬' },
  // 14 to 20 came after the stars were retired, so no star total opens them
  { id: 'frost', level: 14, kind: 'trail', stars: Infinity, name: 'Frost Trail', icon: '❄️' },
  { id: 'wizard', level: 15, kind: 'hat', stars: Infinity, name: 'Wizard Hat', icon: '🧙' },
  { id: 'magma', level: 16, kind: 'skin', stars: Infinity, name: 'Magma', icon: '🌋' },
  { id: 'galaxy', level: 17, kind: 'trail', stars: Infinity, name: 'Galaxy Trail', icon: '🌌' },
  { id: 'tophat', level: 18, kind: 'hat', stars: Infinity, name: 'Top Hat', icon: '🎩' },
  { id: 'steel', level: 19, kind: 'skin', stars: Infinity, name: 'Steel', icon: '⚙️' },
  { id: 'cosmic', level: 20, kind: 'hat', stars: Infinity, name: 'Cosmic Crown', icon: '💫' },
];
const KINDS = { trail: 'Claw Trails', hat: 'Hats and Horns', skin: 'Monster Colors' };
const NONE = { trail: null, hat: null, skin: 'classic' };

export const Trophies = {
  stars: () => +load('kaiju:stars', 0) || 0, // old saves only: no longer goes up
  level: () => 1, // main.js points this at the monster level
  equip: Object.assign({ trail: null, hat: null, skin: 'classic' }, load('kaiju:equip', {})),
  mechs: load('kaiju:mechs', {}), // mech id -> times beaten
  unlocked(u) { return this.level() >= u.level || this.stars() >= u.stars; },
  next() { return UNLOCKS.find(u => !this.unlocked(u)) || null; },
  // a dressed copy of a monster: equipped colours swapped in (breath, roar and glow stay the same)
  dress(M) { const s = SKINS[this.equip.skin]; return s ? { ...M, ...s, look: this.equip.skin } : M; },
  wear(kind, id) {
    const u = UNLOCKS.find(x => x.id === id);
    if (id && (!u || !this.unlocked(u))) return false;
    this.equip[kind] = id || NONE[kind]; store('kaiju:equip', this.equip);
    return true;
  },
  // unlocks that a level up to L just opened (not ones an old star total already gave); they are put on
  gainedAt(L) {
    const got = UNLOCKS.filter(u => u.level === L && this.stars() < u.stars);
    for (const u of got) this.wear(u.kind, u.id);
    return got;
  },
  beatMech(id) { this.mechs[id] = (this.mechs[id] || 0) + 1; store('kaiju:mechs', this.mechs); return this.mechs[id] === 1; },
  // saved progress: { level, score, bossCount }
  save: load('kaiju:save', null),
  remember(p) { this.save = p; store('kaiju:save', p); },
  forget() { this.save = null; Save.remove('save'); },
};

// ---------------------------------------------------------------- hats (shown on the menu monster)
// Sizes are in the head's own units (skull centre ~ (0, 0.17, -0.03), radius ~0.17).
const hatMat = (c, glow) => glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, flatShading: true });
function part(g, geo, color, x, y, z, rx = 0, ry = 0, rz = 0, glow = false) {
  const m = new THREE.Mesh(geo, hatMat(color, glow)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
function horn(g, s, color, y, spread, len = 0.17) {
  const h = new THREE.Group(); h.position.set(s * spread, y, -0.03); h.rotation.z = -s * 1.05; g.add(h);
  part(h, new THREE.ConeGeometry(0.038, len, 8), color, 0, len / 2, 0);
  const tip = part(h, new THREE.ConeGeometry(0.022, len * 0.55, 8), color, s * -0.02, len * 1.1, 0, 0, 0, s * 0.7);
  tip.material.color.offsetHSL(0, 0, -0.08);
}
export function makeHat(id) {
  const g = new THREE.Group(); g.name = 'hat';
  if (id === 'party') {
    const cone = new THREE.ConeGeometry(0.085, 0.2, 12, 4); const col = [], pos = cone.attributes.position, c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { c.setHex(Math.floor((pos.getY(i) + 0.1) / 0.05) % 2 ? 0xffd600 : 0xff4081); col.push(c.r, c.g, c.b); }
    cone.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(cone, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    m.position.set(0.02, 0.4, -0.04); m.rotation.z = -0.22; g.add(m);
    part(g, new THREE.IcosahedronGeometry(0.03, 1), 0x40c4ff, 0.043, 0.5, -0.04, 0, 0, 0, true);
  } else if (id === 'horns') {
    for (const s of [-1, 1]) horn(g, s, 0xfff3e0, 0.27, 0.11);
  } else if (id === 'crown') {
    part(g, new THREE.CylinderGeometry(0.1, 0.095, 0.06, 10, 1, true), 0xffc400, 0, 0.33, -0.03).material.side = THREE.DoubleSide;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      part(g, new THREE.ConeGeometry(0.022, 0.07, 4), 0xffc400, Math.sin(a) * 0.095, 0.39, -0.03 + Math.cos(a) * 0.095);
      part(g, new THREE.OctahedronGeometry(0.016), [0xff1744, 0x2979ff, 0x00e676][i % 3], Math.sin(a) * 0.1, 0.33, -0.03 + Math.cos(a) * 0.1, 0, 0, 0, true);
    }
  } else if (id === 'viking') {
    part(g, new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x9e9e9e, 0, 0.26, -0.03);
    part(g, new THREE.TorusGeometry(0.15, 0.015, 6, 20), 0xffb300, 0, 0.265, -0.03, Math.PI / 2);
    part(g, new THREE.BoxGeometry(0.03, 0.02, 0.3), 0xffb300, 0, 0.39, -0.03);
    for (const s of [-1, 1]) horn(g, s, 0xfff8e1, 0.33, 0.13, 0.15);
  } else if (id === 'wizard') {
    part(g, new THREE.CylinderGeometry(0.19, 0.2, 0.018, 16), 0x3949ab, 0, 0.31, -0.03);
    part(g, new THREE.ConeGeometry(0.115, 0.3, 14), 0x3949ab, 0, 0.46, -0.03, 0.12);
    part(g, new THREE.CylinderGeometry(0.112, 0.118, 0.035, 14), 0xffd600, 0, 0.337, -0.03);
    for (const [x, y, z] of [[0.05, 0.42, -0.105], [-0.045, 0.48, -0.085], [0.01, 0.54, -0.06]]) part(g, new THREE.OctahedronGeometry(0.018), 0xffeb3b, x, y, z, 0, 0, 0, true);
  } else if (id === 'tophat') {
    part(g, new THREE.CylinderGeometry(0.18, 0.18, 0.016, 18), 0x263238, 0, 0.31, -0.03);
    part(g, new THREE.CylinderGeometry(0.12, 0.105, 0.2, 18), 0x263238, 0, 0.415, -0.03);
    part(g, new THREE.CylinderGeometry(0.109, 0.108, 0.04, 18), 0xff1744, 0, 0.343, -0.03);
  } else if (id === 'cosmic') {
    part(g, new THREE.CylinderGeometry(0.115, 0.1, 0.06, 12, 1, true), 0x7c4dff, 0, 0.33, -0.03).material.side = THREE.DoubleSide;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, x = Math.sin(a) * 0.112, z = -0.03 + Math.cos(a) * 0.112;
      part(g, new THREE.ConeGeometry(0.022, i % 2 ? 0.08 : 0.13, 4), 0x7c4dff, x, i % 2 ? 0.395 : 0.42, z);
      part(g, new THREE.OctahedronGeometry(0.018), i % 2 ? 0x18ffff : 0xff4081, x, i % 2 ? 0.45 : 0.5, z, 0, 0, 0, true);
    }
    part(g, new THREE.TorusGeometry(0.19, 0.008, 5, 28), 0x18ffff, 0, 0.42, -0.03, Math.PI / 2 - 0.3, 0, 0, true);
  }
  return g.children.length ? g : null;
}
// put the equipped hat on a head group (removes any old one)
export function wearHat(head) {
  if (!head) return;
  const old = head.getObjectByName('hat'); if (old) { head.remove(old); old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  const h = Trophies.equip.hat && makeHat(Trophies.equip.hat); if (h) head.add(h);
}

// ---------------------------------------------------------------- claw trails
const N = 18;
const _a = v3(), _b = v3(), _side = v3(), _to = v3(), _c = new THREE.Color();
function trailColor(kind, f, t, i, out) { // f: 0 newest .. 1 oldest
  if (kind === 'fire') return out.setHSL(0.11 - f * 0.11, 1, 0.55 - f * 0.12);
  if (kind === 'rainbow') return out.setHSL((f * 0.9 + t * 0.6) % 1, 1, 0.58);
  if (kind === 'sparkle') return (i * 7 + Math.floor(t * 20)) % 3 ? out.setHex(0xffd740) : out.setHex(0xffffff);
  if (kind === 'lightning') return (i + Math.floor(t * 30)) % 4 ? out.setHex(0x40c4ff) : out.setHex(0xffffff);
  if (kind === 'frost') return (i * 5 + Math.floor(t * 12)) % 4 ? out.setHSL(0.53, 0.9, 0.6 + f * 0.2) : out.setHex(0xffffff);
  if (kind === 'galaxy') return (i * 7 + Math.floor(t * 14)) % 6 ? out.setHSL(0.68 + 0.2 * Math.sin(t * 2 + f * 5), 1, 0.55) : out.setHex(0xffffff);
  return out.setHex(0xffffff);
}
export class ClawTrail {
  constructor(scene) {
    this.pts = Array.from({ length: N }, () => ({ p: v3(), s: 0 }));
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos); geo.setAttribute('color', this.col);
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 55;
    scene.add(this.mesh);
    this.started = false;
  }
  hide() { this.mesh.visible = false; for (const q of this.pts) q.s = 0; this.started = false; }
  // tip: claw tip (world), speed: claw speed in body units / s, k: world scale, eye: camera world position
  update(dt, t, kind, tip, speed, k, eye) {
    if (!kind) { if (this.mesh.visible) this.hide(); return; }
    const pts = this.pts;
    if (!this.started) { for (const q of pts) { q.p.copy(tip); q.s = 0; } this.started = true; }
    for (const q of pts) q.s = Math.max(0, q.s - dt * 3.5);
    const last = pts.pop(); last.p.copy(tip); last.s = THREE.MathUtils.clamp((speed - 1.3) / 1.6, 0, 1); pts.unshift(last);
    let any = false; for (const q of pts) if (q.s > 0.01) { any = true; break; }
    this.mesh.visible = any; if (!any) return;
    const P = this.pos.array, C = this.col.array, w = 0.03 * k, jit = kind === 'lightning' ? 0.012 * k : 0;
    for (let i = 0; i < N; i++) {
      const q = pts[i], f = i / (N - 1);
      _a.copy(pts[Math.max(0, i - 1)].p); _b.copy(pts[Math.min(N - 1, i + 1)].p);
      _side.subVectors(_a, _b); _to.subVectors(eye, q.p);
      _side.cross(_to); const L = _side.length();
      if (L > 1e-6) _side.multiplyScalar(w * (1 - f * 0.85) / L); else _side.set(0, w, 0);
      const jx = jit ? (Math.random() - 0.5) * jit : 0, jy = jit ? (Math.random() - 0.5) * jit : 0;
      const o = i * 6;
      P[o] = q.p.x + _side.x + jx; P[o + 1] = q.p.y + _side.y + jy; P[o + 2] = q.p.z + _side.z;
      P[o + 3] = q.p.x - _side.x + jx; P[o + 4] = q.p.y - _side.y + jy; P[o + 5] = q.p.z - _side.z;
      trailColor(kind, f, t, i, _c).multiplyScalar(q.s * (1 - f));
      C[o] = C[o + 3] = _c.r; C[o + 1] = C[o + 4] = _c.g; C[o + 2] = C[o + 5] = _c.b;
    }
    this.pos.needsUpdate = true; this.col.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the Trophy Room (menu page)
const gearSVG = (fill) => {
  let d = ''; const n = 10;
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 31 : 40, a2 = a + Math.PI / (n * 2); d += `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)} L${(50 + Math.cos(a2) * r).toFixed(1)} ${(50 + Math.sin(a2) * r).toFixed(1)} `; }
  return `<svg viewBox="0 0 100 100"><path d="${d}Z" fill="${fill}" stroke="#222" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="50" r="12" fill="#fff8e8" stroke="#222" stroke-width="5"/></svg>`;
};
const hex = (c) => '#' + new THREE.Color(c).getHexString();

// opts: { monsters, mechOf, levelFrac(), onChange(kind), onOpen(), onClose() }
export function createTrophyRoom(opts) {
  const menu = document.getElementById('menu'), main = menu.querySelector('.panel');
  const room = document.createElement('div'); room.className = 'panel trophy-room'; room.id = 'trophyRoom'; room.style.display = 'none';
  menu.appendChild(room);
  const pill = document.createElement('button'); pill.className = 'trophy-pill'; pill.type = 'button';
  const help = main.querySelector('details.help');
  main.insertBefore(pill, help); // in the flow, under the play buttons, so it never sits on top of anything
  function refresh() {
    const L = Trophies.level(), nx = Trophies.next();
    // a hint of what's coming, so an empty Trophy Room still looks worth earning
    const hint = nx ? `Next: ${nx.icon} ${nx.name} at Lv ${nx.level}` : '';
    pill.innerHTML = `🏆 Trophy Room <span>Lv ${L}</span>${hint ? `<em>${hint}</em>` : ''}`;
  }
  function draw() {
    const L = Trophies.level(), nx = Trophies.next(), pct = nx ? Math.round((opts.levelFrac ? opts.levelFrac() : 0) * 100) : 100;
    let h = `<button class="back" type="button">◀ Back</button><div class="tr-title">Trophy Room</div>
      <div class="tr-stars"><div class="tr-big">Lv ${L}</div><div class="tr-next"><div class="tr-bar"><div style="width:${pct}%"></div></div>
      <div>${nx ? `Next: <b>${nx.icon} ${nx.name}</b> at Lv ${nx.level}` : 'You unlocked EVERYTHING!'}</div></div></div>
      <div class="tr-hint">Level up your monster to unlock more. Tap a trophy to wear it!</div>`;
    for (const kind of Object.keys(KINDS)) {
      h += `<div class="tr-sec">${KINDS[kind]}</div><div class="tr-grid">`;
      for (const u of UNLOCKS.filter(x => x.kind === kind)) {
        const open = Trophies.unlocked(u), on = Trophies.equip[kind] === u.id;
        const icon = kind === 'skin' ? `<div class="face" style="background:${hex(SKINS[u.id].skin)}"><i></i></div>` : `<div class="tr-icon">${u.icon}</div>`;
        h += `<div class="tr-card ${open ? '' : 'locked'} ${on ? 'on' : ''}" data-kind="${kind}" data-id="${u.id}">${icon}<div>${u.name}</div><small>${open ? (on ? 'Wearing It' : 'Tap to Wear') : `🔒 Lv ${u.level}`}</small></div>`;
      }
      h += '</div>';
    }
    h += '<div class="tr-sec">Mech Gears</div><div class="tr-grid gears">';
    for (const m of opts.monsters) {
      const mech = opts.mechOf(m), n = Trophies.mechs[mech.mechOf.id] || 0;
      h += `<div class="tr-card gear ${n ? '' : 'locked'}">${gearSVG(n ? hex(mech.skin) : '#b0b0b0')}<div>${n ? mech.name : '???'}</div><small>${n ? `Beaten ×${n}` : 'Beat this mech boss'}</small></div>`;
    }
    room.innerHTML = h + '</div>';
    room.querySelector('.back').onclick = close;
    room.querySelectorAll('.tr-card[data-id]').forEach((c) => {
      c.onclick = () => {
        if (c.classList.contains('locked')) { c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); return; }
        const kind = c.dataset.kind, id = c.dataset.id;
        Trophies.wear(kind, Trophies.equip[kind] === id ? null : id);
        draw(); opts.onChange(kind);
      };
    });
  }
  function open() { draw(); main.style.display = 'none'; room.style.display = 'block'; room.scrollTop = 0; }
  function close() { room.style.display = 'none'; main.style.display = ''; refresh(); opts.onClose && opts.onClose(); }
  pill.onclick = () => { open(); opts.onOpen && opts.onOpen(); };
  refresh();
  return { open, close, refresh, get isOpen() { return room.style.display !== 'none'; } };
}
