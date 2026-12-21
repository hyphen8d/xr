// KAIJU STOMP: Monster Level Ups.
//  - Everything you smash gives XP (the base points, before the combo multiplier). XP is shared by all
//    your monsters, so switching kaiju never loses progress. Saved in localStorage 'kaiju:xp'.
//  - Each level up gives a new power (PERKS) and makes your claws a little bigger, so you can see it.
//  - The level-up moment: a golden pillar of light around you, a banner, a fanfare and a big buzz.
//    The camera never moves (VR comfort rule).
// main.js reads the boosts from `lvl.mods` and calls lvl.gain(pts) from addScore.
// ?lvl=N in the URL starts at level N (for testing; it is not saved).
import * as THREE from 'three';
import { Save } from './save.js';

const KEY = 'kaiju:xp';
export const MAX_LEVEL = 20;

// XP needed to go from level L to L+1. About a quarter of city 1 for the first one,
// then roughly one level per city (cities get bigger as you go).
export const need = (L) => Math.round(10000 * Math.pow(L, 1.25) / 500) * 500;
// total XP at the start of level L
export const xpFor = (L) => { let t = 0; for (let i = 1; i < L; i++) t += need(i); return t; };

// a new power at each level; after 10 every level also makes punches and breath a bit stronger
export const PERKS = {
  2: { id: 'punch', icon: '👊', name: 'BIGGER PUNCH', text: 'Your claws smash a wider area!' },
  3: { id: 'breath', icon: '💨', name: 'LONGER BREATH', text: 'Your breath lasts longer!' },
  4: { id: 'hide', icon: '🛡️', name: 'TOUGH HIDE', text: 'Helicopters hurt you less!' },
  5: { id: 'roar', icon: '📣', name: 'MEGA ROAR', text: 'Your roar reaches way farther!' },
  6: { id: 'recharge', icon: '🔋', name: 'QUICK RECHARGE', text: 'Your breath refills faster!' },
  7: { id: 'power', icon: '⏱️', name: 'LONGER POWER-UPS', text: 'Power-ups last longer!' },
  8: { id: 'punch2', icon: '💪', name: 'HUGE PUNCH', text: 'Even BIGGER smashes!' },
  9: { id: 'pound', icon: '💥', name: 'GIANT GROUND POUND', text: 'Your ground pound is enormous!' },
  10: { id: 'king', icon: '👑', name: 'KAIJU KING', text: 'Golden claws! Everything is stronger!' },
  11: { id: 'roar2', icon: '🔊', name: 'RAPID ROAR', text: 'Roar again much sooner!' },
  12: { id: 'hide2', icon: '🪨', name: 'ROCKY HIDE', text: 'Everything hurts you less!' },
  13: { id: 'breath2', icon: '🌪️', name: 'GIANT LUNGS', text: 'Your breath lasts even longer!' },
  14: { id: 'grab', icon: '🧲', name: 'POWER MAGNET', text: 'Grab power-ups from farther away!' },
  15: { id: 'meteor', icon: '☄️', name: 'METEOR MASTER', text: 'Meteor Storm rains twice as hard!' },
  16: { id: 'recharge2', icon: '⚡', name: 'TURBO RECHARGE', text: 'Out of breath? Back in a flash!' },
  17: { id: 'pound2', icon: '🌍', name: 'EARTHQUAKE POUND', text: 'Your ground pound reaches even farther!' },
  18: { id: 'power2', icon: '⏳', name: 'ENDLESS POWER', text: 'Power-ups last even longer!' },
  19: { id: 'punch3', icon: '🦾', name: 'COLOSSAL PUNCH', text: 'Your biggest smashes ever!' },
  20: { id: 'legend', icon: '🌟', name: 'KAIJU LEGEND', text: 'The top! Everything is stronger!' },
};
export const perkAt = (L) => PERKS[L] || null;

const load = () => Math.max(0, Save.num(KEY, 0));

export function createLevelUp(scene, { onLevel } = {}) {
  const forced = +new URLSearchParams(location.search).get('lvl') || 0;
  let xp = forced ? xpFor(Math.min(forced, MAX_LEVEL)) : load();
  let dirty = false, saveT = 0;
  const has = (L) => api.level >= L;

  const mods = {};
  function computeMods() {
    const L = api.level, extra = Math.max(0, L - 10);
    mods.punch = 1 + (has(2) ? 0.2 : 0) + (has(8) ? 0.25 : 0) + (has(10) ? 0.1 : 0) + (has(19) ? 0.12 : 0) + (has(20) ? 0.08 : 0) + extra * 0.03; // claw hit radius
    mods.claw = Math.min(1.4, 1 + (L - 1) * 0.03); // claws look bigger every level
    const K = has(10); // Kaiju King: a little of everything
    mods.drain = (has(3) ? 0.7 : 1) * (K ? 0.9 : 1) * Math.pow(0.97, extra) * (has(13) ? 0.85 : 1) * (has(20) ? 0.9 : 1); // breath used per second (x)
    mods.regen = (has(6) ? 1.6 : 1) * (K ? 1.1 : 1); // breath refill speed (x)
    mods.cooldown = (has(6) ? 0.65 : 1) * (has(16) ? 0.6 : 1); // out-of-breath wait (x)
    mods.hurt = (has(4) ? 0.7 : 1) * (K ? 0.9 : 1) * (has(12) ? 0.8 : 1) * (has(20) ? 0.9 : 1); // damage taken (x)
    mods.roar = (has(5) ? 1.5 : 1) * (K ? 1.1 : 1); // roar reach (x)
    mods.powerDur = (has(7) ? 1.35 : 1) * (K ? 1.1 : 1) * (has(18) ? 1.25 : 1); // power-up time (x)
    mods.roarWait = has(11) ? 0.55 : 1; // wait between roars (x)
    mods.grab = has(14) ? 2.2 : 1; // power-up grab reach (x)
    mods.meteor = has(15) ? 0.5 : 1; // time between meteors (x)
    mods.pound = (has(17) ? 1.2 : 1) * (has(9) ? 1.4 : 1) * (has(10) ? 1.1 : 1); // ground pound reach (x)
  }

  // ---- the level-up pillar of light (one open cylinder, additive, no lights)
  const tc = document.createElement('canvas'); tc.width = 64; tc.height = 256;
  const g = tc.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,214,0,0)'); grad.addColorStop(0.6, 'rgba(255,200,0,0.35)'); grad.addColorStop(1, 'rgba(255,240,150,0.8)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-out'; // gaps between bright streaks, so you can see out
  for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(i * 8 + 3, 0, 5, 256); }
  const tex = new THREE.CanvasTexture(tc); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pillarMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), pillarMat);
  pillar.visible = false; pillar.frustumCulled = false; pillar.renderOrder = 50; scene.add(pillar);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  ring.visible = false; ring.frustumCulled = false; scene.add(ring);
  let fxT = -1, fxS = 1;

  const api = {
    mods,
    get xp() { return xp; },
    level: 1,
    // 0..1 through the current level
    get frac() { return this.level >= MAX_LEVEL ? 1 : (xp - xpFor(this.level)) / need(this.level); },
    perks() { const out = []; for (let L = 2; L <= this.level; L++) out.push(PERKS[L]); return out; },
    next() { return this.level < MAX_LEVEL ? perkAt(this.level + 1) : null; },
    gain(pts) {
      if (!(pts > 0) || this.level >= MAX_LEVEL) return;
      xp += pts; dirty = true;
      while (this.level < MAX_LEVEL && xp >= xpFor(this.level + 1)) {
        this.level++; computeMods(); this.save();
        onLevel?.(this.level, perkAt(this.level));
      }
    },
    save() { dirty = false; if (forced) return; Save.set(KEY, String(Math.round(xp))); },
    // the pillar of light at your feet (x, z, ground y, body scale)
    celebrate(x, y, z, s) {
      fxT = 0; fxS = s;
      pillar.position.set(x, y, z); ring.position.set(x, y + 0.02, z);
      pillar.visible = ring.visible = true;
    },
    update(dt, follow) {
      saveT -= dt; if (dirty && saveT <= 0) { saveT = 3; this.save(); }
      if (fxT < 0) return;
      fxT += dt;
      const T = 2.2, k = fxT / T;
      if (k >= 1) { fxT = -1; pillar.visible = ring.visible = false; return; }
      if (follow) { pillar.position.x = ring.position.x = follow.x; pillar.position.z = ring.position.z = follow.z; }
      const rise = Math.min(1, fxT / 0.35);
      pillar.scale.set(0.7 * fxS * (1 + k * 0.3), 3.2 * fxS * rise, 0.7 * fxS * (1 + k * 0.3));
      pillarMat.opacity = 0.8 * Math.min(1, fxT * 5) * (1 - k * k);
      tex.offset.x = fxT * 0.6;
      ring.scale.setScalar(fxS * (0.3 + k * 2.6)); ring.material.opacity = 0.9 * (1 - k);
    },
    // XP strip for the wrist watch; bar(g, x, y, w, h, frac, fill, label, right) is main.js's wristBar
    drawWrist(g2, bar, x, y, w, h) {
      const max = this.level >= MAX_LEVEL;
      bar(g2, x, y, w, h, this.frac, '#ffd600', `⭐ MONSTER LV ${this.level}`, max ? 'MAX!' : `${Math.floor(this.frac * 100)}%`);
    },
  };
  // don't lose the last few seconds of XP when the headset sleeps or the tab closes
  const flush = () => { if (dirty) api.save(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  // level from saved XP
  while (api.level < MAX_LEVEL && xp >= xpFor(api.level + 1)) api.level++;
  computeMods();
  return api;
}
