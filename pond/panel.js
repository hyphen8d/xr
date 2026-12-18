// Blossom Pond: the floating menu panel. Drawn on a canvas and shown on a plane in the garden, so
// the same menu works in the headset (point and pull the trigger, or pinch with bare hands), with a
// mouse, and by touch on an iPad. The look (frosted glass, icons, koi, lanterns) is in menuart.js.
//
//   const p = createPanel(scene);  p.draw(view)  p.hit(raycaster) -> { item }  p.hover(id)  p.place(pos, lookAt)
//   view = { title, titleSize, top, bottom, lines: [[text, y, size, colour]], heads: [[text, x, y]],
//            header: { koi, streak, minutes, next: { name, days } | null, note },   (the menu's top bar)
//            dividers: [y], deco: [{ kind: 'pond' | 'lanterns' | 'badge', ... }], items: [..] }
//   item = { id, x, y, w, h, label, sub, state: 'on' | 'off' | 'locked' | 'go' | 'small', big,
//            kind: 'card' (icon on top) | 'mix' (sound level), icon, toggle: true/false (a switch),
//            value (0..1, for 'mix'), bar (0..1, a level bar inside a plain button) }
//   a toggle narrower than 230 px has no switch: it turns pink when on, like any picked tile
import * as THREE from 'three';
import { W, H, FONT, LOOK, rr, frame, tile, textCol, track, divider, chip, icon, koi, lantern, pondPicture } from './menuart.js';
import { drawLogo, drawBlossom } from './brand.js';

export function createPanel(scene) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
  mesh.renderOrder = 10; scene.add(mesh);
  let view = null, hovered = null;
  // the menu font (vendored, Latin only); until it loads the menu draws in the system font, then redraws
  const font = new FontFace(FONT, `url(${new URL('./fonts/quicksand.woff2', import.meta.url)})`, { weight: '300 700' });
  font.load().then(() => { document.fonts.add(font); if (view) draw(view); }).catch(() => {});

  const F = LOOK.font;
  // text that shrinks to fit its width
  function text(t, px, py, size, col, align = 'center', maxW = 2000) {
    x.font = F(size); let s = size;
    while (s > 12 && x.measureText(t).width > maxW) x.font = F(--s);
    x.fillStyle = col; x.textAlign = align; x.fillText(t, px, py);
  }

  function header(hd) {
    drawLogo(x, 250, 80, 380, { title: true }); // the brush-script title (brand.js)
    const cy = 84; let cx = 520;
    chip(x, cx, cy - 30, 150, 60); koi(x, cx + 42, cy, 54, -0.5); text(`${hd.koi} Koi`, cx + 76, cy + 1, 24, LOOK.ink, 'left', 66);
    cx += 164; chip(x, cx, cy - 30, 290, 60);
    for (let i = 0; i < 7; i++) lantern(x, cx + 24 + i * 23, cy, 26, i < hd.streak);
    text(`${hd.streak} ${hd.streak === 1 ? 'Day' : 'Days'}`, cx + 186, cy + 1, 22, LOOK.ink, 'left', 96);
    const m = Math.round(hd.minutes);
    // next streak reward (progress.js MILESTONES): hd.next = { name, days }
    const line = (hd.note ? hd.note + '   ·   ' : '') + `${m} ${m === 1 ? 'Minute' : 'Minutes'} Of Calm` + (hd.next ? `   ·   Next: ${hd.next.name} At ${hd.next.days} Days` : '');
    text(line, 64, 128, 19, LOOK.soft, 'left', 560);
    if (hd.next) track(x, 640, 123, 300, Math.min(1, hd.streak / hd.next.days));
  }

  function item(it) {
    const st = it.state === 'small' ? 'off' : it.state, hov = it.id === hovered && st !== 'locked';
    const lift = tile(x, { px: it.x, py: it.y, w: it.w, h: it.h }, st, hov);
    const y = it.y + lift, col = textCol(st), on = st === 'on' || st === 'go', lk = st === 'locked';
    const subCol = on ? 'rgba(255,246,232,.9)' : lk ? LOOK.faint : LOOK.soft;
    if (it.kind === 'card') {
      icon(x, lk ? 'lock' : it.icon, it.x + it.w / 2, y + 44, 54, col, on ? 'rgba(255,255,255,.5)' : LOOK.iconAcc, 3.4);
      text(it.label, it.x + it.w / 2, y + 92, it.big || 25, col, 'center', it.w - 20);
      if (it.sub) text(it.sub, it.x + it.w / 2, y + 118, 18, subCol, 'center', it.w - 20);
    } else if (it.kind === 'mix') {
      const muted = !it.value;
      icon(x, it.icon, it.x + 40, y + it.h / 2, 40, muted ? LOOK.faint : LOOK.ink, LOOK.iconAcc, 3);
      if (muted) icon(x, 'mute', it.x + 40, y + it.h / 2, 44, LOOK.accent, LOOK.accent, 3.4);
      text(muted ? `${it.label}: Off` : it.label, it.x + 80, y + 22, 20, muted ? LOOK.faint : LOOK.soft, 'left', it.w - 100);
      track(x, it.x + 84, y + it.h - 30, it.w - 112, it.value || 0);
    } else {
      const size = it.big || (st === 'go' ? 40 : 28);
      let tx = it.x + it.w / 2, align = 'center', room = it.w - 20;
      if (it.icon) { icon(x, lk ? 'lock' : it.icon, it.x + 36, y + it.h / 2, 36, col, on ? 'rgba(255,255,255,.6)' : LOOK.iconAcc, 2.8); tx = it.x + 64; align = 'left'; room = it.w - 74 - (it.toggle != null && !lk && it.w >= 230 ? 84 : 0); }
      if (it.sub) { text(it.label, tx, y + it.h / 2 - 12, size, col, align, room); text(it.sub, tx, y + it.h / 2 + 16, it.w < 170 ? 15 : 17, subCol, align, room); }
      else text(it.label, tx, y + it.h / 2 + 1, size, col, align, room);
      if (it.toggle != null && !lk && it.w >= 230) { // a little on/off switch (narrow tiles show on/off by colour alone)
        const sx = it.x + it.w - 84, sy = y + it.h / 2 - 17, onS = it.toggle;
        rr(x, sx, sy, 64, 34, 17); x.fillStyle = onS ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.12)'; x.fill(); x.strokeStyle = col; x.lineWidth = 2; x.stroke();
        x.beginPath(); x.arc(onS ? sx + 47 : sx + 17, sy + 17, 12, 0, 7); x.fillStyle = col; x.fill();
      }
      if (it.bar != null) track(x, it.x + 24, it.y + it.h - 18, it.w - 48, it.bar);
    }
  }

  function draw(v = view) {
    view = v; x.clearRect(0, 0, W, H); x.textBaseline = 'middle';
    const top = v.top || 0, bottom = v.bottom || H;
    frame(x, top, bottom);
    if (v.header) header(v.header);
    if (v.title) {
      text(v.title, W / 2, top + 70, v.titleSize || 60, LOOK.ink, 'center', W - 140);
      const tw = Math.min(W - 140, x.measureText(v.title).width); // a blossom either side of the title
      drawBlossom(x, W / 2 - tw / 2 - 40, top + 68, 20, 0.3, 0.95); drawBlossom(x, W / 2 + tw / 2 + 40, top + 68, 20, -0.4, 0.95);
    }
    for (const y of v.dividers || []) divider(x, y);
    for (const [t, y, size = 28, col = LOOK.soft] of v.lines || []) text(t, W / 2, y, size, col, 'center', W - 120);
    for (const [t, px, py] of v.heads || []) { drawBlossom(x, px - 2, py, 8, 0.2, 0.9); text(t, px + 12, py, 21, LOOK.head, 'left'); }
    for (const d of v.deco || []) {
      if (d.kind === 'pond') pondPicture(x, d.x, d.y, d.koi);
      else if (d.kind === 'lanterns') for (let i = 0; i < 7; i++) lantern(x, d.x - 150 + i * 50, d.y, 46, i < d.lit);
      else if (d.draw) d.draw(x); // a page that draws itself (stats.js)
      else if (d.kind === 'badge') { x.font = F(24); const w = x.measureText(d.text).width + 80; chip(x, d.x - w / 2, d.y - 22, w, 44); if (d.icon) icon(x, d.icon, d.x - w / 2 + 30, d.y, 26, LOOK.accent, LOOK.iconAcc, 2.4); text(d.text, d.x - w / 2 + 52, d.y + 1, 24, LOOK.accent, 'left'); }
    }
    for (const it of v.items || []) item(it);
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
