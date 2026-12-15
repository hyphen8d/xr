// Comic pop-up styles: one shape, lettering and motion per kind of hit, with the
// monster's colour on the outer rim and bigger, bolder words for bigger hits.
//   kindOf(text)  -> 'punch' | 'collapse' | 'laser' | 'fire' | 'ice' | 'pound' | null (null = the classic burst)
//   drawPop(g, W, H, text, kind, tint, impact, color)  draws one pop-up into a 2D canvas
//   motion(kind, age, t, out)  per-frame look: scale, tilt, screen nudge, opacity
// Fonts are vendored in ../assets (SIL OFL), loaded with FontFace: fontsReady() resolves once they can draw.
export const FONTS = {
  block: '"Bowlby One", "Arial Black", Impact, sans-serif',
  zap: '"Bangers", Impact, sans-serif',
  round: '"Luckiest Guy", "Arial Black", sans-serif',
  soft: '"Titan One", "Arial Black", sans-serif',
};
export const TINTS = { gronk: '#ff6d00', zazzra: '#d500f9', blizzorak: '#40c4ff' };
const FONT_FILES = [['Bowlby One', 'bowlby-one'], ['Bangers', 'bangers'], ['Luckiest Guy', 'luckiest-guy'], ['Titan One', 'titan-one']];
let ready = null;
export function fontsReady() {
  if (!ready) ready = Promise.all(FONT_FILES.map(([fam, file]) => {
    try {
      const f = new FontFace(fam, `url(${new URL(`../assets/${file}.woff2`, import.meta.url)})`);
      return f.load().then((ff) => { document.fonts.add(ff); }, () => {});
    } catch (e) { return Promise.resolve(); }
  }));
  return ready;
}

const W_ = (s) => s.split('|');
const KIND_WORDS = {
  punch: W_('SMASH!|CRASH!|BAM!|KABLAM!|CRUNCH!|POW!|WHAM!|KRAKOOM!|THWACK!|KA-POW!|BLAMMO!|KRUNCH!|SWAT!|BONK!|BOP!|CLANG!|CLANK!|TONK!|BONG!|SMACKED!|BLOCKED!|DENIED!|BLASTED!|KA-BLAM!|CAR-POW!|CAR CRASH!|BULLSEYE!|STRIKE!|SPECIAL DELIVERY!|BUS-TED!|MEGA BUS!|BUS BOMB!|TRUCK SMASH!|PARCEL POW!|BIG RIG BOOM!|LONG BOMB!|WHAT A THROW!|TOUCHDOWN!|DIRECT HIT!|YEET!|SPIN OUT!|FLIP!|SKID!|KA-CHUNK!|SNAP!|RAIL SMASH!|CHOO CHOO CRASH!|BLIMP DOWN!|SPLAT!|SPLAT BACK!|DODGED!'),
  collapse: W_('TIMBER!|KERRUNCH!|TOPPLE!|TOPPLED!|MEGA SMASH!|KA-THUNK!|CRUMBLE!|BUILDING DOWN!|TOWER TOPPLED!|POWER PLANT DOWN!|STATUE DOWN!|BRIDGE OUT!|HIGHWAY DOWN!|CITY CRUSHED!'),
  laser: W_('ZAPPED!|ZZZAP!|PEW PEW!|SLICED!|KRA-KOOM!|CHOP!|BLACKOUT!|BZZT!|FZZT!|FZZZT!|KZZT!|MELTDOWN!'),
  fire: W_('TOASTED!|SIZZLE!|FLAMBÉ!|FWOOSH!|INFERNO!|FIREBALL!|KA-BOOM!|WHOOSH!|HOT HOT HOT!|MELTED!|HISSSS!|STEAM!|PSSSHH!|FIREWORKS!'),
  ice: W_('FROZEN!|BRRR!|ICED!|SHATTER!|ICE CUBE!|FROZEN FASTBALL!|BRRR-BOOM!|FSSST!'),
  pound: W_('GROUND POUND!|ROOOAAARRR!|KA-BLOOEY!|BOOM!|BOOM BACK!|SPLASH!|KER-SPLASH!|SPLOOSH!|GEYSER!|POOL PARTY!'),
};
const KIND_OF = new Map();
for (const [k, ws] of Object.entries(KIND_WORDS)) for (const w of ws) KIND_OF.set(w, k);
export const kindOf = (text) => KIND_OF.get(text) || null;
const INK = '#1b1020';

function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; }

export const KINDS = {
  punch:    { font: 'block', fill: '#ffea00', ink: '#ff1744', hi: '#fff59d', slant: -0.14 },
  collapse: { font: 'round', fill: '#d7ccc8', ink: '#ff9100', hi: '#ffffff', slant: 0 },
  laser:    { font: 'zap',   fill: '#120030', ink: '#f8f0ff', hi: '#ffffff', slant: -0.32 },
  fire:     { font: 'soft',  fill: '#ff3d00', ink: 'fire',    hi: '#fff59d', slant: -0.05 },
  ice:      { font: 'block', fill: '#e1f5fe', ink: 'ice',     hi: '#ffffff', slant: 0.06 },
  pound:    { font: 'round', fill: '#76ff03', ink: '#ffea00', hi: '#ffffff', slant: 0 },
};

// ---------- shapes (each returns a closed path builder in a W x H box)
function shapePts(kind, W, H, R) {
  const cx = W / 2, cy = H / 2, rx = W / 2 - 16, ry = H / 2 - 14, pts = [];
  if (kind === 'punch') { // big sharp starburst, uneven spikes
    const n = 11 + ((R() * 3) | 0);
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + (R() - 0.5) * 0.12;
      const o = i % 2 === 0 ? 0.88 + R() * 0.12 : 0.55 + R() * 0.08;
      pts.push([cx + Math.cos(a) * rx * o, cy + Math.sin(a) * ry * o]);
    }
  } else if (kind === 'laser') { // long lightning slab with zig-zag edges
    const n = 9;
    for (let i = 0; i <= n; i++) { const x = 18 + (W - 36) * i / n; pts.push([x, cy - ry * (0.62 + (i % 2) * 0.28) + (i === 0 || i === n ? ry * 0.35 : 0)]); }
    pts.push([W - 4, cy - 10]);
    for (let i = n; i >= 0; i--) { const x = 18 + (W - 36) * i / n - 14; pts.push([x, cy + ry * (0.62 + ((i + 1) % 2) * 0.28) - (i === 0 || i === n ? ry * 0.35 : 0)]); }
    pts.push([4, cy + 10]);
  } else if (kind === 'ice') { // faceted crystal shard
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.3;
      const o = 0.8 + R() * 0.2;
      pts.push([cx + Math.cos(a) * rx * o * 0.98, cy + Math.sin(a) * ry * o * 0.92]);
    }
  }
  return pts;
}
function pathFor(g, kind, W, H, R) {
  const cx = W / 2, cy = H / 2, rx = W / 2 - 16, ry = H / 2 - 14;
  g.beginPath();
  if (kind === 'collapse') { // cloud puff: ring of bulges
    const n = 12, base = 0.8;
    const P = (a, k) => [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    g.moveTo(...P(0, base));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, b = 0.2 + R() * 0.07;
      const c1 = P(a0 + (a1 - a0) * 0.05, base + b * 1.15), c2 = P(a1 - (a1 - a0) * 0.05, base + b * 1.15);
      g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], ...P(a1, base));
    }
  } else if (kind === 'fire') { // flame: rounded base, licking tongues on top
    const n = 7;
    g.moveTo(cx - rx * 0.92, cy + ry * 0.25);
    g.quadraticCurveTo(cx - rx * 0.95, cy + ry * 0.98, cx, cy + ry * 0.98);
    g.quadraticCurveTo(cx + rx * 0.95, cy + ry * 0.98, cx + rx * 0.92, cy + ry * 0.25);
    for (let i = n; i > 0; i--) {
      const x0 = cx - rx * 0.92 + (rx * 1.84) * i / n, x1 = cx - rx * 0.92 + (rx * 1.84) * (i - 1) / n;
      const mid = (x0 + x1) / 2, hgt = 0.7 + R() * 0.3 - Math.abs(i - n / 2) * 0.06;
      const lean = (R() - 0.3) * 34, tipY = cy - ry * hgt * 1.02, baseY = cy - ry * 0.02;
      g.bezierCurveTo(x0 + 6, baseY - ry * 0.35, mid + lean + 18, tipY + ry * 0.35, mid + lean, tipY);
      g.bezierCurveTo(mid + lean - 4, tipY + ry * 0.4, x1 - 10, baseY - ry * 0.3, x1, baseY + (i > 1 ? 0 : ry * 0.27));
    }
  } else if (kind === 'pound') { // wobbly blob
    const n = 64, ph = R() * 6;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const w = 0.86 + Math.sin(a * 5 + ph) * 0.07 + Math.sin(a * 3 - ph) * 0.05;
      const x = cx + Math.cos(a) * rx * w, y = cy + Math.sin(a) * ry * w;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
  } else {
    const pts = shapePts(kind, W, H, R);
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  }
  g.closePath();
}

// ---------- the whole pop-up
export function drawPop(g, W, H, text, kind, tint, impact = 0.5, color = null) {
  const K = KINDS[kind], R = rng(hash(text + kind));
  const cx = W / 2, cy = H / 2;
  g.clearRect(0, 0, W, H);
  g.save();
  const pad = 1 - 0.1 * (1 - impact); // small hits get a slightly smaller shape in the same texture
  g.translate(cx, cy); g.scale(pad, pad); g.translate(-cx, -cy);
  const path = () => pathFor(g, kind, W, H, rng(hash(text + kind) + 1));
  // monster tint: a glowing rim outside the ink outline
  if (tint) {
    g.save(); path(); g.lineJoin = 'round'; g.shadowColor = tint; g.shadowBlur = 18;
    g.lineWidth = 26; g.strokeStyle = tint; g.stroke(); g.restore();
  }
  g.save(); g.translate(7, 9); path(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill(); g.restore(); // drop shadow
  path();
  if (kind === 'fire') { const gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#ffea00'); gr.addColorStop(0.45, '#ff9100'); gr.addColorStop(1, '#d50000'); g.fillStyle = gr; }
  else if (kind === 'ice') { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#b3e5fc'); gr.addColorStop(1, '#4fc3f7'); g.fillStyle = gr; }
  else if (kind === 'laser') { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#311b92'); gr.addColorStop(0.5, '#6a1b9a'); gr.addColorStop(1, '#1a237e'); g.fillStyle = gr; }
  else if (kind === 'collapse') { const gr = g.createRadialGradient(cx, cy, 10, cx, cy, W / 2); gr.addColorStop(0, '#efebe9'); gr.addColorStop(1, '#a1887f'); g.fillStyle = gr; }
  else if (kind === 'pound') { const gr = g.createRadialGradient(cx, cy, 10, cx, cy, W / 2); gr.addColorStop(0, '#ccff90'); gr.addColorStop(1, '#00c853'); g.fillStyle = gr; }
  else g.fillStyle = color || K.fill;
  g.fill();
  // inner texture per kind
  g.save(); path(); g.clip();
  if (kind === 'punch') { // halftone dots
    g.fillStyle = 'rgba(255,23,68,0.28)';
    for (let y = 6; y < H; y += 14) for (let x = (y / 14 % 2) * 7; x < W; x += 14) {
      const d = Math.hypot((x - cx) / (W / 2), (y - cy) / (H / 2)); g.beginPath(); g.arc(x, y, 1 + d * 5, 0, 7); g.fill();
    }
  } else if (kind === 'laser') { // electric zig lines
    g.strokeStyle = 'rgba(234,128,252,0.7)'; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { g.beginPath(); let y = 30 + R() * (H - 60); g.moveTo(0, y); for (let x = 0; x < W; x += 28) { y += (R() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); }
  } else if (kind === 'ice') { // facet lines
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.5;
    const pts = shapePts('ice', W, H, rng(hash(text + kind) + 1));
    for (const [x, y] of pts) { g.beginPath(); g.moveTo(cx + (R() - 0.5) * 60, cy + (R() - 0.5) * 40); g.lineTo(x, y); g.stroke(); }
  } else if (kind === 'collapse') { // dust specks
    g.fillStyle = 'rgba(93,64,55,0.35)';
    for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(R() * W, R() * H, 1 + R() * 4, 0, 7); g.fill(); }
  } else if (kind === 'pound') { // shock rings
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 5;
    for (let r = 40; r < W; r += 46) { g.beginPath(); g.ellipse(cx, cy, r, r * 0.5, 0, 0, 7); g.stroke(); }
  } else if (kind === 'fire') {
    g.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(R() * W, H * 0.4 + R() * H * 0.5, 6 + R() * 10, 16 + R() * 18, 0, 0, 7); g.fill(); }
  }
  g.restore();
  path(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  if (kind === 'laser') { path(); g.lineWidth = 3; g.strokeStyle = '#ea80fc'; g.stroke(); }
  g.restore();
  drawWord(g, W, H, text, kind, impact, R, color);
}

function drawWord(g, W, H, text, kind, impact, R, color) {
  const K = KINDS[kind], cx = W / 2, cy = H / 2;
  const fam = FONTS[K.font];
  let size = 84 + impact * 48;
  const setF = () => { g.font = `${size}px ${fam}`; };
  setF(); const maxW = W * (kind === 'laser' ? 0.8 : kind === 'collapse' ? 0.7 : kind === 'ice' ? 0.7 : 0.78);
  while (g.measureText(text).width > maxW && size > 24) { size -= 3; setF(); }
  g.save(); g.translate(cx, cy + (kind === 'fire' ? size * 0.22 : 4));
  g.transform(1, 0, K.slant, 1, 0, 0);
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // lay letters out one by one so each kind can bounce, arch or jitter them
  const chars = [...text], ws = chars.map((c) => g.measureText(c).width), total = ws.reduce((a, b) => a + b, 0);
  const place = [];
  let x = -total / 2;
  chars.forEach((c, i) => {
    const t = chars.length > 1 ? i / (chars.length - 1) : 0.5;
    let dy = 0, rot = 0, sc = 1;
    if (kind === 'punch') { rot = (R() - 0.5) * 0.22; dy = (R() - 0.5) * size * 0.14; }
    if (kind === 'collapse') { dy = (i % 2 ? 1 : -1) * size * 0.06 + t * size * 0.12; rot = (t - 0.5) * 0.3 + (R() - 0.5) * 0.15; } // tumbling, sagging right
    if (kind === 'pound') { dy = -Math.sin(t * Math.PI) * size * 0.28 + size * 0.12; sc = 0.85 + Math.sin(t * Math.PI) * 0.3; rot = (t - 0.5) * 0.5; } // arched, middle swells
    if (kind === 'fire') { dy = Math.sin(i * 1.7) * size * 0.06; rot = Math.sin(i * 2.3) * 0.08; }
    if (kind === 'laser') { dy = (i % 2 ? -1 : 1) * size * 0.03; }
    if (kind === 'ice') { rot = (R() - 0.5) * 0.1; }
    place.push({ c, x: x + ws[i] / 2, dy, rot, sc });
    x += ws[i];
  });
  const each = (fn) => { for (const p of place) { g.save(); g.translate(p.x, p.dy); g.rotate(p.rot); g.scale(p.sc, p.sc); fn(p.c); g.restore(); } };
  g.textAlign = 'center';
  // outline (laser gets a neon glow instead of fat ink)
  if (kind === 'laser') {
    g.shadowColor = '#e040fb'; g.shadowBlur = 24;
    each((c) => { g.lineWidth = size * 0.16; g.strokeStyle = '#aa00ff'; g.strokeText(c, 0, 0); });
    g.shadowBlur = 0;
    each((c) => { g.lineWidth = size * 0.06; g.strokeStyle = INK; g.strokeText(c, 0, 0); });
  } else {
    each((c) => { g.lineWidth = size * 0.3; g.strokeStyle = INK; g.strokeText(c, 0, 0); });
  }
  // fill
  let fill = K.ink;
  if (kind === 'punch' && color) { // keep the caller's colour on the burst: dark letters on light bursts, white on dark
    const c = parseInt(color.slice(1), 16), lum = ((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
    fill = lum > 0.55 ? '#ff1744' : '#ffffff';
  }
  if (K.ink === 'fire') { const gr = g.createLinearGradient(0, size * 0.5, 0, -size * 0.5); gr.addColorStop(0, '#d50000'); gr.addColorStop(0.5, '#ff6d00'); gr.addColorStop(1, '#ffea00'); fill = gr; }
  if (K.ink === 'ice') { const gr = g.createLinearGradient(0, -size * 0.5, 0, size * 0.5); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#4fc3f7'); gr.addColorStop(1, '#0277bd'); fill = gr; }
  if (kind === 'punch') { // 3D block extrusion
    each((c) => { for (let k = 6; k > 0; k--) { g.fillStyle = fill === '#ffffff' ? '#263238' : '#7f0000'; g.fillText(c, k * 1.2, k * 1.4); } });
  }
  each((c) => { g.fillStyle = fill; g.fillText(c, 0, 0); });
  // highlight band on top half
  each((c) => { g.save(); g.beginPath(); g.rect(-size, -size * 0.55, size * 2, size * 0.32); g.clip(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText(c, 0, 0); g.restore(); });
  // extras
  if (kind === 'ice') { // icicles hanging from letters
    each((c) => {
      const w = g.measureText(c).width;
      for (let k = 0; k < 2; k++) {
        const ix = (k ? 0.22 : -0.18) * w, len = size * (0.2 + R() * 0.22), top = size * 0.3;
        g.beginPath(); g.moveTo(ix - size * 0.06, top); g.lineTo(ix + size * 0.06, top); g.lineTo(ix, top + len); g.closePath();
        g.fillStyle = '#e1f5fe'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
      }
    });
  }
  if (kind === 'collapse') { // cracks through letters + falling chunks
    each((c, i) => { if ((c.charCodeAt(0) + text.length) % 2) return; g.beginPath(); g.moveTo(-size * 0.2, -size * 0.4); g.lineTo(size * 0.05, -size * 0.05); g.lineTo(-size * 0.08, size * 0.12); g.lineTo(size * 0.12, size * 0.4); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); });
    g.fillStyle = '#ff9100'; g.strokeStyle = INK; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const px = (R() - 0.5) * total, py = size * (0.55 + R() * 0.35), s = 6 + R() * 8; g.save(); g.translate(px, py); g.rotate(R() * 3); g.beginPath(); g.rect(-s / 2, -s / 2, s, s); g.fill(); g.stroke(); g.restore(); }
  }
  if (kind === 'fire') { // embers
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffea00' : '#ff6d00'; g.beginPath(); g.arc((R() - 0.5) * total * 1.1, -size * (0.6 + R() * 0.4), 3 + R() * 4, 0, 7); g.fill(); }
  }
  g.restore();
}


// Per-frame look for a styled pop-up. age = seconds since it appeared, t = 0..1 of its life.
// Writes sx, sy (scale on top of the elastic size), rot (radians), cx, cy (screen nudge as a
// fraction of the sprite, through Sprite.center), op (opacity multiplier), rise (float-up speed factor).
export function motion(kind, age, t, o) {
  o.sx = 1; o.sy = 1; o.rot = 0; o.cx = 0; o.cy = 0; o.op = 1; o.rise = 1; o.pop = true;
  if (kind === 'punch') { // STAMP: slams in big, then a short shake
    o.pop = false;
    const s = age < 0.12 ? 1.7 - 0.7 * (age / 0.12) : 1;
    o.sx = o.sy = s;
    if (age >= 0.1 && age < 0.42) { const k = 1 - (age - 0.1) / 0.32; o.cx = Math.sin(age * 90) * 0.035 * k; o.rot = Math.sin(age * 70) * 0.1 * k; }
    o.rise = age < 0.4 ? 0 : 0.8;
  } else if (kind === 'collapse') { // DROP: falls in from above, bounces, sags
    o.pop = false;
    if (age < 0.28) { const k = age / 0.28; o.cy = -0.5 * (1 - k * k); o.sx = 0.9; o.sy = 1.12; }
    else { const b = age - 0.28; o.cy = -Math.abs(Math.sin(b * 11)) * 0.12 * Math.exp(-b * 5); const sq = Math.exp(-b * 9) * 0.18; o.sx = 1 + sq; o.sy = 1 - sq; }
    o.rot = -Math.min(1, age / 1.2) * 0.12;
    o.rise = age < 0.6 ? 0 : 0.5;
  } else if (kind === 'laser') { // ZAP: flickers on, jitters sideways
    if (age < 0.22) o.op = (Math.floor(age * 30) % 2) ? 0.25 : 1;
    o.cx = Math.sin(age * 83) * 0.02 + Math.sin(age * 131) * 0.012;
    o.sx = 1 + Math.sin(age * 67) * 0.04;
    o.rise = 0.7;
  } else if (kind === 'fire') { // RISE: floats up and wavers like heat
    const w = Math.sin(age * 19);
    o.sx = 1 + w * 0.06; o.sy = 1 - w * 0.06 + t * 0.12; o.rot = Math.sin(age * 13) * 0.07;
    o.rise = 1.6;
  } else if (kind === 'ice') { // SNAP: freezes in place, then bursts at the end
    o.pop = false;
    o.sx = o.sy = age < 0.1 ? 0.6 + 4 * age : 1;
    o.rise = 0;
    if (t > 0.86) { const k = (t - 0.86) / 0.14; o.sx = o.sy = 1 + k * 0.35; o.op = 1 - k; }
  } else if (kind === 'pound') { // SQUASH: flat, tall, settle
    o.pop = false;
    const k = Math.min(1, age / 0.08), d = Math.exp(-age * 5) * Math.cos(Math.max(0, age - 0.08) * 22);
    o.sx = k * (1 + 0.5 * d); o.sy = k * (1 - 0.5 * d);
    o.rise = age < 0.5 ? 0 : 0.6;
  }
  return o;
}
