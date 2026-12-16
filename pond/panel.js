// Blossom Pond: the floating menu panel. Drawn on a canvas and shown on a plane in the garden, so
// the same menu works in the headset (point and pull the trigger, or pinch with bare hands), with a
// mouse, and by touch on an iPad.
//
//   const p = createPanel(scene);  p.draw(view)  where view = { title, lines: [..], items: [..] }
//   item = { id, x, y, w, h, label, sub, state: 'on' | 'off' | 'locked' | 'go' | 'small' }
//   p.hit(raycaster) -> item id or null       p.hover(id)       p.place(pos, lookAt)
import * as THREE from 'three';

const W = 1024, H = 760;

export function createPanel(scene) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
  mesh.renderOrder = 10; scene.add(mesh);
  let view = null, hovered = null;

  const rr = (px, py, w, h, r) => { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); };
  const serif = (size, weight = 400) => `${weight} ${size}px Georgia, "Times New Roman", serif`;
  const sans = (size, weight = 500) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

  function draw(v = view) {
    view = v; x.clearRect(0, 0, W, H);
    const top = v.top || 0, bottom = v.bottom || H;
    rr(8, top + 8, W - 16, bottom - top - 16, 36);
    const g = x.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, 'rgba(255,250,246,.93)'); g.addColorStop(1, 'rgba(250,238,240,.93)');
    x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(190,120,140,.45)'; x.lineWidth = 3; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (v.title) { x.fillStyle = '#4a2c3a'; x.font = serif(v.titleSize || 62); x.fillText(v.title, W / 2, top + 72); }
    (v.lines || []).forEach(([text, y, size = 30, col = '#6a5060']) => { x.fillStyle = col; x.font = sans(size, 500); x.fillText(text, W / 2, y); });
    (v.heads || []).forEach(([text, px, py]) => { x.textAlign = 'left'; x.fillStyle = '#9a6a7c'; x.font = sans(22, 700); x.fillText(text.toUpperCase(), px, py); x.textAlign = 'center'; });
    for (const it of v.items || []) {
      const hov = it.id === hovered && it.state !== 'locked';
      rr(it.x, it.y, it.w, it.h, Math.min(24, it.h / 2));
      const fill = it.state === 'on' ? '#e98aa6' : it.state === 'go' ? '#d9667f' : it.state === 'locked' ? 'rgba(220,210,214,.6)' : '#fff';
      x.fillStyle = fill; x.fill();
      x.lineWidth = hov ? 5 : 2.5; x.strokeStyle = hov ? '#b0405e' : it.state === 'locked' ? 'rgba(160,140,150,.5)' : 'rgba(176,90,115,.55)'; x.stroke();
      const light = it.state === 'on' || it.state === 'go';
      x.fillStyle = light ? '#fff' : it.state === 'locked' ? '#a8989f' : '#4a2c3a';
      const big = it.state === 'go' ? 40 : it.big || 28;
      if (it.sub) {
        x.font = sans(big, 600); x.fillText(it.label, it.x + it.w / 2, it.y + it.h / 2 - 14);
        x.font = sans(it.w < 170 ? 15 : 19, 500); x.fillStyle = light ? 'rgba(255,255,255,.9)' : it.state === 'locked' ? '#b0a0a8' : '#8a6a78'; x.fillText(it.sub, it.x + it.w / 2, it.y + it.h / 2 + 20);
      } else { x.font = sans(big, 600); x.fillText(it.label, it.x + it.w / 2, it.y + it.h / 2 + 1); }
      if (it.bar != null) { // a level bar inside the item
        const bx = it.x + 18, bw = it.w - 36, by = it.y + it.h - 16;
        rr(bx, by, bw, 8, 4); x.fillStyle = 'rgba(176,90,115,.2)'; x.fill();
        rr(bx, by, Math.max(8, bw * it.bar), 8, 4); x.fillStyle = '#d9667f'; x.fill();
      }
    }
    tex.needsUpdate = true;
  }

  const uvHit = (uv) => {
    if (!view) return null;
    const px = uv.x * W, py = (1 - uv.y) * H;
    for (const it of view.items || []) if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) return it;
    return null;
  };
  function hit(raycaster) {
    if (!mesh.visible) return null;
    const h = raycaster.intersectObject(mesh, false)[0];
    if (!h) return null;
    const it = uvHit(h.uv);
    return { item: it, point: h.point, onPanel: true };
  }
  function hover(id) { if (id !== hovered) { hovered = id; if (view) draw(view); } }
  function place(pos, look) { mesh.position.copy(pos); mesh.lookAt(look); }
  return { mesh, draw, hit, hover, place, show: (v) => { mesh.visible = v; }, get visible() { return mesh.visible; }, get view() { return view; } };
}
