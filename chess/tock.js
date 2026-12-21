// Chess Quest: Old Tock, the clockwork coach. Sits across the board. His chest clock shows the real time,
// his wind-up key turns, he blinks, looks at what you're doing, and nods, tilts or shakes his head.
import * as THREE from 'three';
import { V, matte, metal, glow, group, rbox, tube, ring, ball, limb, bake } from './kit.js';

const BRASS = metal(0xd9a24a), COPPER = metal(0xb0653c), DARK = matte(0x2c2f3a), IVORY = matte(0xfaf1da), LAMP = glow(0xfff2c4);

export function createTock(scene) {
  const root = group(0, 0, -0.84, scene);
  // body
  const b = group(); rbox(0.44, 0.5, 0.32, 0.1, BRASS, 0, 0.82, 0, b, 3);
  tube(0.155, 0.155, 0.03, IVORY, 0, 0.87, 0.165, b, 32).rotation.x = Math.PI / 2; ring(0.16, 0.018, COPPER, 0, 0.87, 0.175, b, Math.PI * 2, 32);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rbox(0.009, i % 3 ? 0.018 : 0.034, 0.006, 0.002, DARK, Math.sin(a) * 0.128, 0.87 + Math.cos(a) * 0.128, 0.184, b, 0).rotation.z = -a; }
  for (let i = 0; i < 7; i++) ball(0.011, COPPER, -0.15 + i * 0.05, 0.62, 0.16, b, 8);
  tube(0.05, 0.06, 0.12, DARK, 0, 1.12, 0, b, 14); for (let i = 0; i < 3; i++) ring(0.057, 0.008, COPPER, 0, 1.09 + i * 0.03, 0, b, Math.PI * 2, 16).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) ball(0.085, COPPER, s * 0.27, 1.0, 0, b, 16);
  root.add(bake(b));
  // clock hands (real time)
  const hand = (len, w) => { const g = group(), h = group(0, 0.87, 0.19, root); rbox(w, len, 0.005, 0.002, DARK, 0, len / 2 - 0.012, 0, g, 0); ball(0.012, COPPER, 0, 0, 0, g, 8); h.add(bake(g)); return h; };
  const hourHand = hand(0.085, 0.013), minHand = hand(0.12, 0.009);
  // head (turns and nods around the neck)
  const neck = group(0, 1.17, 0, root), hd = group(0, 0.13, 0);
  rbox(0.36, 0.26, 0.28, 0.09, BRASS, 0, 0, 0, hd, 3); rbox(0.3, 0.15, 0.03, 0.05, DARK, 0, 0.015, 0.135, hd, 2);
  for (const s of [-1, 1]) {
    ring(0.05, 0.008, COPPER, s * 0.075, 0.02, 0.155, hd, Math.PI * 2, 20);
    const e = group(s * 0.195, 0, 0, hd); tube(0.062, 0.062, 0.03, COPPER, 0, 0, 0, e, 16).rotation.z = Math.PI / 2; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; rbox(0.028, 0.022, 0.02, 0.004, COPPER, 0, Math.cos(a) * 0.066, Math.sin(a) * 0.066, e, 0).rotation.x = a; }
    const m = ring(0.05, 0.02, IVORY, s * 0.05, -0.078, 0.15, hd, 2.5, 12); m.rotation.z = s > 0 ? 0.1 : 0.55; m.scale.y = 0.6;
  }
  tube(0.03, 0.03, 0.05, COPPER, 0, 0.15, 0, hd, 12); neck.add(bake(hd));
  const eyes = group(0, 0.15, 0.152, neck), eg = group(); for (const s of [-1, 1]) tube(0.046, 0.046, 0.012, LAMP, s * 0.075, 0, 0, eg, 20).rotation.x = Math.PI / 2; eyes.add(bake(eg));
  const key = group(0, 0.35, 0, neck), kg = group(); ring(0.05, 0.012, COPPER, 0, 0, 0, kg).scale.x = 1.35; key.add(bake(kg));
  // arms resting by the board (each swings from the shoulder)
  const arms = [-1, 1].map(s => {
    const sh = group(s * 0.28, 0.98, 0.02, root), g = group(), el = V(s * 0.12, -0.21, 0.14), h = V(s * -0.03, -0.14, 0.34);
    limb(V(0, 0, 0), el, 0.035, DARK, g); ball(0.055, BRASS, el.x, el.y, el.z, g, 14); limb(el, h, 0.034, DARK, g);
    const c = tube(0.055, 0.045, 0.07, BRASS, h.x, h.y, h.z, g, 16); c.quaternion.setFromUnitVectors(V(0, 1, 0), h.clone().sub(el).normalize());
    for (let i = -1; i < 2; i++) limb(V(h.x + i * 0.025, h.y, h.z + 0.04), V(h.x - s * 0.01 + i * 0.032, h.y - 0.015, h.z + 0.1), 0.013, COPPER, g, 0.013, 8);
    sh.add(bake(g)); return sh;
  });

  let t = 0, blink = 2, act = null, at = 0, arm = 0, yaw = 0, pitch = 0.18; const look = V(0, 1.2, 0.5), tmp = V(0, 0, 0); let lookFor = 0;
  return {
    root, neck, mouth: V(0, 1.3, -0.6),
    react(kind, sq) { act = kind; at = 0; arm = sq && sq[0] > 'd' ? 1 : 0; }, // 'nod', 'think', 'no', 'cheer', 'reach' (with the arm nearer a square)
    lookAt(p, secs = 1.5) { look.copy(p); lookFor = secs; },   // world position; goes back to you after a while
    update(dt, you) {
      t += dt; at += dt;
      const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60; minHand.rotation.z = -m / 60 * Math.PI * 2; hourHand.rotation.z = -h / 12 * Math.PI * 2;
      key.rotation.y = Math.floor(t * 2) * 0.26 + Math.min(1, (t * 2 % 1) * 5) * 0.26; // turns a click at a time
      if ((blink -= dt) < 0) blink = 2.5 + Math.random() * 3.5; eyes.scale.y = blink < 0.13 ? 0.12 : 1;
      lookFor -= dt; tmp.copy(lookFor > 0 || !you ? look : you); neck.getWorldPosition(root.userData.p ||= V(0, 0, 0)); tmp.sub(root.userData.p);
      const ty = Math.max(-0.6, Math.min(0.6, Math.atan2(tmp.x, tmp.z))), tp = Math.max(-0.15, Math.min(0.45, -Math.atan2(tmp.y - 0.13, Math.hypot(tmp.x, tmp.z)))), k = Math.min(1, dt * 5);
      yaw += (ty - yaw) * k; pitch += (tp - pitch) * k;
      let nx = 0, ny = 0, nz = Math.sin(t * 0.6) * 0.025, lift = 0; const e = Math.max(0, 1 - at / 1.3);
      if (act === 'nod') nx = Math.sin(at * 11) * 0.16 * e; else if (act === 'no') ny = Math.sin(at * 10) * 0.22 * e; else if (act === 'think') nz += Math.sin(Math.min(1, at / 1.6) * Math.PI) * 0.2; else if (act === 'cheer') { nx = Math.sin(at * 12) * 0.1 * e; lift = Math.sin(Math.min(1, at / 1.2) * Math.PI); }
      neck.rotation.set(pitch + nx, yaw + ny, nz, 'YXZ'); neck.position.y = 1.17 + Math.sin(t * 1.7) * 0.004;
      const reach = act === 'reach' ? Math.sin(Math.min(1, at / 0.7) * Math.PI) : 0;
      arms.forEach((a, i) => { a.rotation.x = -lift * 1.1 - (i === arm ? reach * 0.45 : 0) + Math.sin(t * 1.3 + i * 2) * 0.012; a.rotation.z = (i ? 1 : -1) * lift * 0.35; });
    },
  };
}
