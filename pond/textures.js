// Blossom Pond: textures painted at load time on small canvases (no image files to download).
// Each is a soft, slightly painterly pattern: blossom clusters, leaf clusters, little flowers,
// grass blades, stone path slabs with fallen petals, roof tiles, and the temple's wooden walls.
import * as THREE from 'three';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);

function canvas(w, h, draw, { repeat = false, color = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// five-petal flower
function flower(x, cx, cy, r, fill, centre) {
  x.fillStyle = fill;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + cx;
    x.beginPath(); x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, Math.PI * 2); x.fill();
  }
  if (centre) { x.fillStyle = centre; x.beginPath(); x.arc(cx, cy, r * 0.22, 0, Math.PI * 2); x.fill(); }
}

// a cluster of cherry blossoms on a transparent card (white-pink, tinted by the material colour)
export const blossomTex = () => canvas(256, 256, (x, w, h) => {
  for (let i = 0; i < 260; i++) {
    const a = R(0, Math.PI * 2), d = Math.pow(rnd(), 0.6) * 112;
    const cx = w / 2 + Math.cos(a) * d, cy = h / 2 + Math.sin(a) * d * 0.9;
    const shade = d / 112;
    const l = R(82, 95) - shade * 8, s = R(45, 80);
    flower(x, cx, cy, R(7, 12), `hsl(${R(340, 356)},${s}%,${l}%)`, rnd() < 0.3 ? `hsl(340,70%,${l - 14}%)` : null);
  }
});

// a cluster of leaves (for the green tree and the bushes)
export const leafTex = () => canvas(256, 256, (x, w, h) => {
  for (let i = 0; i < 230; i++) {
    const a = R(0, Math.PI * 2), d = Math.pow(rnd(), 0.6) * 112;
    const cx = w / 2 + Math.cos(a) * d, cy = h / 2 + Math.sin(a) * d * 0.9;
    const l = R(52, 82) - (d / 112) * 18;
    x.fillStyle = `hsl(${R(0, 30) - 15 + 100},${R(10, 40)}%,${l}%)`;
    x.beginPath(); x.ellipse(cx, cy, R(6, 11), R(3, 5), R(0, Math.PI), 0, Math.PI * 2); x.fill();
  }
});

// small round flowers for the flower bushes (azaleas, camellias)
export const flowerTex = () => canvas(256, 256, (x, w, h) => {
  for (let i = 0; i < 26; i++) {
    const cx = R(24, w - 24), cy = R(24, h - 24), r = R(9, 15);
    const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
    g.addColorStop(0, 'hsl(352,90%,82%)'); g.addColorStop(0.6, 'hsl(352,80%,62%)'); g.addColorStop(1, 'hsl(350,70%,42%)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
});

// grass blades
export const grassTex = () => canvas(128, 128, (x, w, h) => {
  for (let i = 0; i < 70; i++) {
    const bx = R(8, w - 8), top = R(10, 60), lean = R(-18, 18);
    x.strokeStyle = `hsl(${R(85, 110)},${R(45, 70)}%,${R(42, 70)}%)`; x.lineWidth = R(2, 4); x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx, h); x.quadraticCurveTo(bx + lean * 0.3, (h + top) / 2, bx + lean, top); x.stroke();
  }
});

// stone slabs of the path, with fallen petals drifted along the sides
export const pathTex = () => canvas(256, 512, (x, w, h) => {
  x.fillStyle = '#6d5a55'; x.fillRect(0, 0, w, h);
  let y = 0;
  while (y < h) {
    const rowH = R(46, 78); let xx = 0;
    while (xx < w) {
      const sw = R(60, 130);
      const l = R(48, 62);
      x.fillStyle = `hsl(${R(10, 30)},${R(8, 18)}%,${l}%)`;
      x.fillRect(xx + 3, y + 3, Math.min(sw, w - xx) - 6, rowH - 6);
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(xx + 3, y + 3, Math.min(sw, w - xx) - 6, 6);
      xx += sw;
    }
    y += rowH;
  }
  // petals: thick at the edges, a few in the middle
  for (let i = 0; i < 2600; i++) {
    const u = rnd(), edge = Math.pow(Math.abs(u - 0.5) * 2, 2.5);
    if (rnd() > edge * 0.95 + 0.05) continue;
    const px = u * w, py = R(0, h);
    x.fillStyle = `hsl(${R(338, 352)},${R(55, 80)}%,${R(78, 90)}%)`;
    x.beginPath(); x.ellipse(px, py, R(3, 5), R(2, 3), R(0, 3), 0, Math.PI * 2); x.fill();
  }
}, { repeat: true });

// just the fallen petals, on a clear background, laid over the photo stone path
export const pathPetalsTex = () => canvas(256, 512, (x, w, h) => {
  x.clearRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const u = rnd(), edge = Math.pow(Math.abs(u - 0.5) * 2, 2.5);
    if (rnd() > edge * 0.95 + 0.05) continue;
    const px = u * w, py = R(0, h);
    x.fillStyle = `hsl(${R(338, 352)},${R(55, 80)}%,${R(78, 90)}%)`;
    x.beginPath(); x.ellipse(px, py, R(3, 5), R(2, 3), R(0, 3), 0, Math.PI * 2); x.fill();
  }
}, { repeat: true });

// grey-blue roof tiles in rows running down the slope
export const roofTex = () => canvas(256, 256, (x, w, h) => {
  x.fillStyle = '#4b5560'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const cx = i * 16 + 8;
    const g = x.createLinearGradient(cx - 8, 0, cx + 8, 0);
    g.addColorStop(0, '#2f363e'); g.addColorStop(0.45, '#7d8a96'); g.addColorStop(1, '#3a424b');
    x.fillStyle = g; x.fillRect(cx - 8, 0, 16, h);
  }
  for (let j = 0; j < 8; j++) { x.fillStyle = 'rgba(20,24,30,.35)'; x.fillRect(0, j * 32 + 28, w, 4); }
}, { repeat: true });

// temple wall: dark wood frame, a warm lattice door in the middle, panels each side
export const wallTex = () => canvas(512, 256, (x, w, h) => {
  x.fillStyle = '#4a2f24'; x.fillRect(0, 0, w, h);
  const panel = (px, pw, glow) => {
    x.fillStyle = glow ? '#d9a272' : '#7b5a46'; x.fillRect(px, 30, pw, h - 50);
    if (glow) { const g = x.createRadialGradient(px + pw / 2, h / 2, 5, px + pw / 2, h / 2, pw); g.addColorStop(0, 'rgba(255,220,160,.9)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(px, 30, pw, h - 50); }
    x.strokeStyle = '#3a2219'; x.lineWidth = 3;
    for (let gx = px + 12; gx < px + pw; gx += 14) { x.beginPath(); x.moveTo(gx, 30); x.lineTo(gx, h - 20); x.stroke(); }
    for (let gy = 42; gy < h - 20; gy += 14) { x.beginPath(); x.moveTo(px, gy); x.lineTo(px + pw, gy); x.stroke(); }
  };
  panel(30, 120, false); panel(190, 132, true); panel(362, 120, false);
  x.fillStyle = '#2b1a14'; [0, 170, 342, 492].forEach(px => x.fillRect(px, 0, 20, h)); x.fillRect(0, 0, w, 24); x.fillRect(0, h - 22, w, 22);
});

// soft round shadow for under trees, bushes and rocks
export const shadowTex = () => canvas(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}, { color: false });

// one fallen petal
export const petalTex = () => canvas(64, 64, (x) => {
  const g = x.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffd4e0');
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 4); x.bezierCurveTo(60, 18, 54, 52, 32, 60); x.bezierCurveTo(10, 52, 4, 18, 32, 4); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(26, 4); x.lineTo(32, 12); x.lineTo(38, 4); x.fill();
});

// soft cumulus clouds for the sky: cloud density in grey (black = clear sky), tiles seamlessly.
// Painted once as overlapping soft puffs, so the sky shader only samples it (smooth on the Quest).
export const cloudTex = () => canvas(512, 512, (x, w, h) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  const puff = (cx, cy, r, a) => {
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const px = cx + ox, py = cy + oy; if (px < -r || px > w + r || py < -r || py > h + r) continue;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  };
  const heaps = [];
  for (let i = 0; i < 34; i++) {
    const cx = R(0, w), cy = R(0, h), sx = R(30, 80), n = Math.round(R(8, 18));
    for (let k = 0; k < n; k++) puff(cx + R(-sx, sx), cy + R(-sx, sx) * 0.55, R(14, 36), R(0.22, 0.4));
    heaps.push([cx, cy, sx, n]);
  }
  for (let i = 0; i < 40; i++) puff(R(0, w), R(0, h), R(20, 60), R(0.05, 0.12)); // thin wisps
  // small billows round the edges of each heap (added last, so the heaps stay where they were)
  for (const [cx, cy, sx, n] of heaps) for (let k = 0; k < n; k++) puff(cx + R(-sx, sx) * 1.15, cy + R(-sx, sx) * 0.6, R(6, 12), R(0.16, 0.28));
}, { repeat: true, color: false });

// fern fronds: a central stem with paired leaflets, tip at the top of the card
export const fernTex = () => canvas(128, 256, (x, w, h) => {
  x.strokeStyle = 'hsl(95,45%,30%)'; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, h); x.lineTo(w / 2, 6); x.stroke();
  for (let y = h - 14; y > 10; y -= 9) {
    const k = (y / h), len = (w / 2 - 6) * Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.95;
    for (const s of [-1, 1]) {
      x.fillStyle = `hsl(${R(92, 112)},${R(45, 65)}%,${R(30, 46)}%)`;
      x.beginPath(); x.ellipse(w / 2 + s * len / 2, y - 3, len / 2, 4.2, s * 0.35, 0, Math.PI * 2); x.fill();
    }
  }
});

// irises: tall sword leaves with violet flowers on top
export const irisTex = () => canvas(128, 256, (x, w, h) => {
  for (let i = 0; i < 9; i++) {
    const bx = R(18, w - 18), top = R(40, 120), lean = R(-16, 16);
    x.strokeStyle = `hsl(${R(95, 120)},${R(40, 60)}%,${R(28, 42)}%)`; x.lineWidth = R(5, 8); x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx, h); x.quadraticCurveTo(bx + lean * 0.2, (h + top) / 2, bx + lean, top); x.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const cx = R(30, w - 30), cy = R(34, 70);
    x.strokeStyle = 'hsl(110,40%,32%)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + R(-6, 6), h - 20); x.stroke();
    for (let p = 0; p < 3; p++) {
      const a = -Math.PI / 2 + (p - 1) * 0.9;
      x.fillStyle = `hsl(${R(262, 278)},${R(55, 70)}%,${R(48, 62)}%)`;
      x.beginPath(); x.ellipse(cx + Math.cos(a) * 11, cy + Math.sin(a) * 9 + 6, 12, 7, a, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = 'hsl(48,90%,62%)'; x.beginPath(); x.arc(cx, cy + 4, 3.5, 0, Math.PI * 2); x.fill();
  }
});

// koi patterns, four rows (kohaku, sanke, showa, ogon-ish orange); each koi picks a row
export const koiTex = () => canvas(256, 256, (x, w, h) => {
  const rows = [
    ['#f6f2ea', ['#e0441c', '#e85a24']],
    ['#f6f2ea', ['#e0441c', '#1c1c1c']],
    ['#1e1e1e', ['#e0501e', '#f2eee6']],
    ['#f2902a', ['#ffb24a', '#f6d8a0']],
  ];
  rows.forEach(([base, spots], r) => {
    const y0 = r * h / 4; x.fillStyle = base; x.fillRect(0, y0, w, h / 4);
    for (let i = 0; i < 22; i++) {
      x.fillStyle = spots[i % spots.length];
      const cx = R(0, w), cy = y0 + R(4, h / 4 - 4);
      x.beginPath(); x.ellipse(cx, cy, R(8, 26), R(4, 12), R(0, 3), 0, Math.PI * 2); x.fill();
    }
  });
});
