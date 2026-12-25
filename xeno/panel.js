// Xeno: a small standing panel on his left, only in the headset: who Xeno is now, days together, what makes today count, and a sound switch.
// On a screen the page's own bar at the top shows this instead.
//   const panel = createPanel({ scene, snd, buzz, onSound })
//   panel.setEye(y)   panel.show(on)   panel.set({ name, day, p, pet, play, muted })   panel.update(dt, hands)
import * as THREE from 'three';
const W = 0.2, H = 0.2, SPOT = new THREE.Vector3(-0.7, 0, -0.22), BTN = { y: -0.064, h: 0.062 }; // the switch: middle and height, from the panel's middle

export function createPanel({ scene, snd, buzz, onSound }) {
  const g = new THREE.Group(), top = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x2a2550, roughness: 0.35, metalness: 0.4 }); g.position.copy(SPOT); g.visible = false; scene.add(g); g.add(top);
  const post = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.1, 0.03], [0.03, 0.09], [0.022, 0.6], [0.03, 1]].map(p => new THREE.Vector2(...p)), 20), dark); g.add(post);
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const slab = new THREE.Shape(), r = 0.03, w = W / 2 + 0.008, h = H / 2 + 0.008; slab.moveTo(-w + r, -h); slab.lineTo(w - r, -h); slab.quadraticCurveTo(w, -h, w, -h + r); slab.lineTo(w, h - r); slab.quadraticCurveTo(w, h, w - r, h); slab.lineTo(-w + r, h); slab.quadraticCurveTo(-w, h, -w, h - r); slab.lineTo(-w, -h + r); slab.quadraticCurveTo(-w, -h, -w + r, -h);
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(slab, { depth: 0.012, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 5 }), dark); back.position.z = -0.018; top.add(back);
  top.add(new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true })));
  let was = '', S = null, near = false, armed = false; const a = new THREE.Vector3();
  const text = (s, x, y, size, color, align = 'left', wide = 440) => { c.font = `${size}px "Lilita One", system-ui, sans-serif`; while (c.measureText(s).width > wide) c.font = `${size -= 2}px "Lilita One", system-ui, sans-serif`; c.textAlign = align; c.fillStyle = color; c.fillText(s, x, y); };
  function draw() {
    c.clearRect(0, 0, 512, 512); text(S.name, 36, 78, 66, '#4dffd2'); text(S.day, 36, 132, 40, '#ffcf87');
    c.fillStyle = 'rgba(207,200,255,.25)'; c.beginPath(); c.roundRect(36, 154, 440, 20, 10); c.fill(); if (S.p > 0.02) { c.fillStyle = '#4dffd2'; c.beginPath(); c.roundRect(36, 154, 440 * S.p, 20, 10); c.fill(); }
    if (S.pet !== undefined) for (const [i, [s, done]] of [['Stroke Xeno Today', S.pet], ['Play Fetch Today', S.play]].entries()) { const y = 226 + i * 54; c.strokeStyle = c.fillStyle = done ? '#4dffd2' : '#8d86c8'; c.lineWidth = 5; c.beginPath(); c.arc(54, y - 12, 15, 0, 7); done ? c.fill() : c.stroke(); text(s, 86, y, 36, done ? '#eafffa' : '#cfc8ff', 'left', 390); }
    const y = 256 - (BTN.y / H) * 512, k = BTN.h / H * 512; c.fillStyle = near ? '#ffcf87' : S.muted ? '#5b5490' : '#cfc8ff'; c.beginPath(); c.roundRect(36, y - k / 2 + 8, 440, k - 16, 34); c.fill(); text(S.muted ? 'Sound Off' : 'Sound On', 256, y + 18, 52, S.muted && !near ? '#d8d2ff' : '#0c0a24', 'center'); tex.needsUpdate = true;
  }
  return {
    group: g, setEye(y) { const t = Math.max(0.5, y - 0.4); top.position.y = t; top.lookAt(0, y, 0); post.scale.y = t - 0.06; },
    show(on) { g.visible = on; }, set(o) { const k = JSON.stringify(o); if (k === was) return; was = k; S = o; draw(); },
    at: (out) => top.localToWorld(out.set(0, BTN.y, 0)), // the middle of the switch
    update(dt, hands) { // press it with any fingertip
      if (!g.visible || !S) return; let d = 9, who = null; top.updateWorldMatrix(true, false);
      for (const h of hands) if (h.on && !h.holding) for (const p of [h.tip, ...h.points]) { top.worldToLocal(a.copy(p)); if (Math.abs(a.x) < W / 2 && Math.abs(a.y - BTN.y) < BTN.h / 2 + 0.008 && a.z > -0.06 && a.z < d) { d = a.z; who = h; } }
      const n = d < 0.07; if (n !== near) { near = n; draw(); }
      if (d > 0.035) armed = true; else if (d < 0.014 && armed) { armed = false; snd.play('button', { at: top.position }); buzz(who, 0.6, 40); onSound(); } // he has to pull back before it counts again
    },
  };
}
