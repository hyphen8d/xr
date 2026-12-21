// Chess Quest: the card (what to do now + buttons) and Old Tock's speech bubble.
// In VR both are signs drawn on a canvas; on a screen the same content is plain HTML over the view.
//   ui.show({ kicker, title, body: [..], dots: { n, done }, buttons: [{ label, kind, tick, on }] })   ui.say('...')
import * as THREE from 'three';

const INK = '#152033', CREAM = '#fbf4e4', GOLD = '#f2b84b', TEAL = '#3fd0c0', BLUE = '#33507f';
const KIND = { gold: [GOLD, INK], blue: [BLUE, CREAM], teal: [TEAL, INK] };
const LILITA = '"Lilita One", system-ui, sans-serif', PLAIN = '700 {px}px system-ui, sans-serif';
const W = 1040, H = 800, CW = 0.52;                    // the card: pixels, and metres wide
const BW = 900, BH = 330, BM = 0.52;                  // the bubble

export function createUI({ scene, card: el, bubble: bel, onPress, onSay }) {
  let vr = false, model = null, hot = -1, zones = [], said = '';
  const sign = (w, h, m) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = new THREE.Mesh(new THREE.PlaneGeometry(m, m * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, fog: false })); o.visible = false; o.renderOrder = 5; scene.add(o); return { o, t, g: c.getContext('2d') }; };
  const A = sign(W, H, CW), B = sign(BW, BH, BM);
  A.o.position.set(0.47, 1.17, -0.52); A.o.rotation.y = -0.45; B.o.position.set(-0.52, 1.46, -0.56); B.o.rotation.y = 0.34;
  const wrap = (g, s, w) => { const out = ['']; for (const x of s.split(' ')) { const t = out[out.length - 1]; if (t && g.measureText(t + ' ' + x).width > w) out.push(x); else out[out.length - 1] = t ? t + ' ' + x : x; } return out; };
  const pill = (g, x, y, w, h, r, f, s, lw) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(); } };
  const dotsRow = (d, i) => i < d.done ? TEAL : i === d.done ? CREAM : '#44516d';

  function drawCard() {
    const g = A.g, m = model; g.clearRect(0, 0, W, H); zones = []; g.textBaseline = 'middle'; g.textAlign = 'left';
    // two passes: lay the buttons out first, so the panel is only as tall as it needs to be
    const bh = 92, gap = 20, rows = [[]]; let x = 0, y = 74; g.font = PLAIN.replace('{px}', 42); const text = (m.body || []).flatMap(s => wrap(g, s, W - 120));
    g.font = `46px ${LILITA}`; (m.buttons || []).forEach((b, i) => { const w = Math.min(W - 120, Math.max(200, g.measureText((b.tick ? '✓ ' : '') + b.label).width + 76)); if (x && x + w > W - 120) { rows.push([]); x = 0; } rows[rows.length - 1].push({ b, i, w, x }); x += w + gap; });
    const by0 = 74 + 74 + 72 + text.length * 56 + 14, tall = Math.min(H - 16, by0 + rows.length * (bh + gap) - gap + 40);
    pill(g, 8, 8, W - 16, tall, 48, 'rgba(18,27,46,.95)', GOLD, 7);
    if (m.kicker) { g.font = PLAIN.replace('{px}', 38); g.fillStyle = GOLD; g.fillText(m.kicker, 60, y); }
    if (m.dots) for (let i = 0; i < m.dots.n; i++) { g.beginPath(); g.arc(W - 72 - (m.dots.n - 1 - i) * 44, y, 14, 0, 7); g.fillStyle = dotsRow(m.dots, i); g.fill(); }
    y += 74; g.font = `76px ${LILITA}`; g.fillStyle = CREAM; g.fillText(m.title, 60, y); y += 72;
    g.font = PLAIN.replace('{px}', 42); g.fillStyle = '#d3dcee'; for (const l of text) { g.fillText(l, 60, y); y += 56; }
    let by = by0; g.font = `46px ${LILITA}`;
    for (const r of rows) { const free = W - 120 - (r.length ? r[r.length - 1].x + r[r.length - 1].w : 0), add = r.length ? Math.min(60, free / r.length) : 0; r.forEach(({ b, i, w, x }, k) => { const X = 60 + x + add * k, ww = w + add, [f, c] = KIND[b.kind || 'blue']; pill(g, X, by, ww, bh, bh / 2, f, hot === i ? '#ffffff' : null, 8); g.fillStyle = c; g.textAlign = 'center'; g.fillText((b.tick ? '✓ ' : '') + b.label, X + ww / 2, by + bh * 0.53); zones.push({ i, x: X, y: by, w: ww, h: bh }); }); by += bh + gap; }
    A.t.needsUpdate = true;
  }
  function drawBubble() {
    const g = B.g; g.clearRect(0, 0, BW, BH); let px = 58, lines; do { px -= 4; g.font = PLAIN.replace('{px}', px); lines = wrap(g, said, BW - 130); } while (lines.length * px * 1.25 > BH - 100 && px > 26);
    const h = BH - 56; g.fillStyle = CREAM; pill(g, 16, 12, BW - 32, h - 12, 46, CREAM); g.beginPath(); g.moveTo(BW - 210, h - 2); g.lineTo(BW - 120, h - 2); g.lineTo(BW - 66, BH - 8); g.fill();
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; const y0 = 12 + (h - 12) / 2 - (lines.length - 1) * px * 0.625; lines.forEach((s, i) => g.fillText(s, 62, y0 + i * px * 1.25)); B.t.needsUpdate = true;
  }
  function html() {
    el.innerHTML = ''; const m = model, add = (tag, cls, text, to = el) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; to.appendChild(e); return e; };
    const top = add('div', 'top'); add('span', 'kick', m.kicker || '', top); if (m.dots) { const d = add('span', 'dots', '', top); for (let i = 0; i < m.dots.n; i++) add('i', '', '', d).style.background = dotsRow(m.dots, i); }
    add('h2', '', m.title); for (const s of m.body || []) add('p', '', s);
    const row = add('div', 'btns'); (m.buttons || []).forEach((b, i) => { const e = add('button', b.kind || 'blue', (b.tick ? '✓ ' : '') + b.label, row); e.onclick = () => press(i); });
  }
  function press(i) { const b = model?.buttons?.[i]; if (!b) return; onPress?.(b); b.on?.(); }
  function refresh() { A.o.visible = vr && !!model; B.o.visible = vr && !!said; el.style.display = !vr && model ? 'block' : 'none'; bel.style.display = !vr && said ? 'block' : 'none'; if (vr) { if (model) drawCard(); if (said) drawBubble(); } else { if (model) html(); bel.textContent = said; document.documentElement.style.setProperty('--card', (model ? el.offsetHeight : 0) + 'px'); } }
  const v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), pl = new THREE.Plane(), hit = new THREE.Vector3();
  document.fonts?.load(`40px ${LILITA}`).then(refresh).catch(() => {});
  return {
    get model() { return model; }, card: A.o, bubble: B.o, press,
    setVR(on) { vr = on; hot = -1; refresh(); },
    show(m) { model = m; hot = -1; refresh(); },
    hide() { model = null; said = ''; refresh(); },
    say(s) { if (s === said) return; said = s; refresh(); if (s) onSay?.(s); },
    // where a ray meets the card: { d, i } (i = button index or -1), or null
    ray(r) { if (!A.o.visible) return null; A.o.getWorldQuaternion(q); n.set(0, 0, 1).applyQuaternion(q); pl.setFromNormalAndCoplanarPoint(n, A.o.position); if (r.direction.dot(n) > 0 || !r.intersectPlane(pl, hit)) return null; v.copy(hit); A.o.worldToLocal(v); const x = (v.x / CW + 0.5) * W, y = (0.5 - v.y / (CW * H / W)) * H; if (x < 0 || y < 0 || x > W || y > H) return null; const z = zones.find(b => x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8); return { d: hit.distanceTo(r.origin), i: z ? z.i : -1 }; },
    heat(i) { if (i !== hot) { hot = i; if (vr && model) drawCard(); } },
  };
}
