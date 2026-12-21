// Everything drawn on a canvas: the building block atlas and its material, the road, and the words, comic
// bursts and icons on pop-ups and banners. Drawn words are cached; the ones on screen are never freed.
import * as THREE from 'three';
import { nightUniform } from './env.js';
import { drawPop, TINTS as POP_TINTS, fontsReady } from './popstyle.js';
import { mulberry32 } from './util.js';

// main.js fills this in: what is showing now (kept when a cache is trimmed) and the current monster (colours the rim)
export const onScreen = { popups: [], sprites: [], monster: () => null };

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Building block atlas: 4 x 2 tiles of 64px. Style ids:
// 0 apartment window, 1 glass office, 2 brick, 3 house siding, 4 shop front, 5 roof, 6 factory metal, 7 plain
export const ST = { apt: 0, glass: 1, brick: 2, house: 3, shop: 4, roof: 5, metal: 6, plain: 7 };
const atlasTex = canvasTex(256, 256, (g) => {
  const T = 64;
  const tile = (s, fn) => { g.save(); g.translate((s % 4) * T, (3 - Math.floor(s / 4)) * T); g.beginPath(); g.rect(0, 0, T, T); g.clip(); fn(); g.restore(); };
  tile(0, () => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#dedede'; g.fillRect(0, T - 6, T, 6);
    g.fillStyle = '#ececec'; g.fillRect(14, 14, 36, 36);
    g.fillStyle = '#34405e'; g.fillRect(18, 17, 28, 30);
    g.fillStyle = '#8fb3e8'; g.fillRect(21, 20, 8, 12);
    g.fillStyle = '#ececec'; g.fillRect(31, 17, 2, 30);
  });
  tile(1, () => {
    const gr = g.createLinearGradient(0, 0, T, T); gr.addColorStop(0, '#d6ecff'); gr.addColorStop(1, '#7fa6c9');
    g.fillStyle = gr; g.fillRect(0, 0, T, T);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(8, T); g.lineTo(24, T); g.lineTo(56, 0); g.lineTo(40, 0); g.fill();
    g.fillStyle = '#e8eef3'; g.fillRect(0, 0, T, 3); g.fillRect(0, T - 4, T, 4); g.fillRect(0, 0, 3, T); g.fillRect(T - 3, 0, 3, T); g.fillRect(31, 0, 2, T);
  });
  tile(2, () => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#c9c9c9';
    for (let y = 0; y < T; y += 8) { g.fillRect(0, y, T, 2); for (let x = (y / 8) % 2 ? 0 : 8; x < T; x += 16) g.fillRect(x, y, 2, 8); }
    g.fillStyle = '#ffffff'; g.fillRect(18, 16, 28, 32);
    g.fillStyle = '#2f3542'; g.fillRect(21, 19, 22, 26);
    g.fillStyle = '#ffffff'; g.fillRect(31, 19, 2, 26); g.fillRect(21, 31, 22, 2);
  });
  tile(3, () => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#d9d9d9'; for (let y = 4; y < T; y += 7) g.fillRect(0, y, T, 2);
    g.fillStyle = '#6d4c41'; g.fillRect(12, 18, 8, 26); g.fillRect(44, 18, 8, 26);
    g.fillStyle = '#ffffff'; g.fillRect(20, 18, 24, 26);
    g.fillStyle = '#4a6fa5'; g.fillRect(23, 21, 18, 20);
  });
  tile(4, () => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    for (let x = 0; x < T; x += 16) { g.fillStyle = '#e53935'; g.fillRect(x, 0, 8, 14); g.fillStyle = '#ffffff'; g.fillRect(x + 8, 0, 8, 14); }
    g.fillStyle = '#b0bec5'; g.fillRect(0, 14, T, 3);
    g.fillStyle = '#263b55'; g.fillRect(6, 20, 52, 40);
    g.fillStyle = '#ffe082'; g.fillRect(10, 26, 16, 30); g.fillRect(36, 26, 18, 30);
    g.fillStyle = '#ffffff'; g.fillRect(30, 20, 3, 40);
  });
  tile(5, () => {
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, T, T);
    for (let i = 0; i < 160; i++) { g.fillStyle = Math.random() < 0.5 ? '#b5b5b5' : '#e2e2e2'; g.fillRect(Math.random() * T, Math.random() * T, 2, 2); }
    g.strokeStyle = '#a9a9a9'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, T - 3, T - 3);
  });
  tile(6, () => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    for (let x = 0; x < T; x += 8) { g.fillStyle = '#d0d0d0'; g.fillRect(x, 0, 3, T); }
    g.fillStyle = '#9e9e9e'; g.fillRect(0, 0, T, 5); g.fillRect(0, T - 5, T, 5);
    g.fillStyle = '#ffeb3b'; g.fillRect(0, 26, T, 6);
  });
  tile(7, () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T); });
  // facade variants (env.js picks one per building)
  tile(8, () => { // apartment with shutters and a flower box
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#e0e0e0'; g.fillRect(0, T - 5, T, 5);
    g.fillStyle = '#c4c4c4'; g.fillRect(10, 14, 9, 32); g.fillRect(45, 14, 9, 32); // shutters: a deeper shade of the wall colour
    g.fillStyle = '#a8a8a8'; for (let y = 17; y < 46; y += 5) { g.fillRect(10, y, 9, 2); g.fillRect(45, y, 9, 2); }
    g.fillStyle = '#2e3b55'; g.fillRect(21, 14, 22, 32);
    g.fillStyle = '#9cc3f0'; g.fillRect(23, 16, 8, 12);
    g.fillStyle = '#8d5a3b'; g.fillRect(18, 46, 28, 6);
    g.fillStyle = '#ff5c8a'; for (let x = 20; x < 46; x += 6) g.fillRect(x, 42, 4, 4);
  });
  tile(9, () => { // office with ribbon windows
    g.fillStyle = '#eef2f5'; g.fillRect(0, 0, T, T);
    const gr = g.createLinearGradient(0, 0, T, 0); gr.addColorStop(0, '#3d6f8e'); gr.addColorStop(1, '#6fa3c2');
    g.fillStyle = gr; g.fillRect(0, 14, T, 34);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(6, 18, 14, 4);
    g.fillStyle = '#d5dde3'; g.fillRect(0, 31, T, 2);
  });
  tile(10, () => { // brick with an arched window
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#c9c9c9';
    for (let y = 0; y < T; y += 8) { g.fillRect(0, y, T, 2); for (let x = (y / 8) % 2 ? 0 : 8; x < T; x += 16) g.fillRect(x, y, 2, 8); }
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(17, 52); g.lineTo(17, 26); g.arc(32, 26, 15, Math.PI, 0); g.lineTo(47, 52); g.fill();
    g.fillStyle = '#2f3542'; g.beginPath(); g.moveTo(20, 50); g.lineTo(20, 26); g.arc(32, 26, 12, Math.PI, 0); g.lineTo(44, 50); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(31, 14, 2, 36);
  });
  tile(11, () => { // house with a round window
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#e3e3e3'; for (let x = 4; x < T; x += 8) g.fillRect(x, 0, 2, T);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 16, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a6fa5'; g.beginPath(); g.arc(32, 32, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(31, 20, 2, 24); g.fillRect(20, 31, 24, 2);
  });
  tile(12, () => { // concrete grid of small windows
    g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#303a52';
    for (const [x, y] of [[8, 10], [36, 10], [8, 36], [36, 36]]) g.fillRect(x, y, 20, 18);
    g.fillStyle = '#9cc3f0'; for (const [x, y] of [[10, 12], [38, 12], [10, 38], [38, 38]]) g.fillRect(x, y, 6, 6);
  });
  tile(13, () => { // art deco stripes
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, T, T);
    g.fillStyle = '#26344a'; g.fillRect(10, 0, 16, T); g.fillRect(38, 0, 16, T);
    g.fillStyle = '#e0c068'; g.fillRect(30, 0, 4, T);
    g.fillStyle = 'rgba(160,200,255,.6)'; g.fillRect(12, 6, 5, 20); g.fillRect(40, 6, 5, 20);
  });
});
export function atlasMaterial(wob = null) {
  const m = new THREE.MeshLambertMaterial({ map: atlasTex });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aStyle;\nattribute float aSeed;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
  {
    float st = mod(aStyle, 16.0);
    if (abs(normal.y) > 0.5 && (st < 6.5 || st > 7.5)) st = 5.0;
    vec2 tile = vec2(mod(st, 4.0), floor(st / 4.0 + 0.01));
    vMapUv = (tile + 0.04 + uv * 0.92) / vec2(4.0, 4.0);
  }
#endif
#ifdef USE_INSTANCING
  { // about half the windows light up at dusk (a stable pick per block)
    float hsh = fract(sin(aSeed * 12.9898) * 43758.5453); // aSeed: the block's index in the city (or the debris slot)
    vLit = (abs(normal.y) < 0.5 && hsh < 0.5 && aStyle < 15.5) ? 0.6 + hsh : 0.0;
  }
#endif`);
    sh.vertexShader = 'varying float vLit;\n' + sh.vertexShader;
    sh.uniforms.uNight = nightUniform;
    sh.fragmentShader = 'uniform float uNight;\nvarying float vLit;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  if (uNight > 0.0 && vLit > 0.0) {
    vec3 sc = sampledDiffuseColor.rgb;
    float win = step(dot(sc, vec3(0.3, 0.5, 0.2)), 0.12) * step(sc.r + 0.005, sc.b);
    totalEmissiveRadiance += vec3(1.0, 0.78, 0.42) * win * vLit * uNight;
  }
#endif`);
    if (wob) wob.patch(sh); // city block faces bend when hit (wobble.js)
  };
  m.customProgramCacheKey = () => wob ? 'kaiju-atlas-wob' : 'kaiju-atlas';
  return m;
}
export const blockMat = atlasMaterial();

export const roadTex = canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#4b5059'; g.fillRect(0, 0, w, w);
  g.fillStyle = '#d0c9bc'; g.fillRect(22, 22, w - 44, w - 44);
  g.fillStyle = '#bdb5a6'; g.fillRect(30, 30, w - 60, w - 60);
  g.fillStyle = '#ffd54f';
  for (let i = 0; i < w; i += 32) { g.fillRect(i + 4, 0, 16, 2); g.fillRect(i + 4, w - 2, 16, 2); g.fillRect(0, i + 4, 2, 16); g.fillRect(w - 2, i + 4, 2, 16); }
});
roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;

// Drawn words are kept for reuse, but only the latest TEXT_MAX: older ones not on screen are freed
const textCache = new Map(), TEXT_MAX = 40;
function cached(key) { const t = textCache.get(key); if (t) { textCache.delete(key); textCache.set(key, t); } return t; } // most recent last
function keep(key, t) {
  textCache.set(key, t);
  if (textCache.size > TEXT_MAX) {
    const used = new Set([...onScreen.sprites, ...onScreen.popups.map(p => p.sp)].map(s => s.material.map));
    for (const [k, old] of textCache) if (old !== t && !used.has(old)) { old.dispose(); textCache.delete(k); break; }
  }
  return t;
}
// the hint line under a banner: big comic letters, on two lines when it's long, so it reads in the headset
export function hintTex(text, color) {
  const key = 'hint' + text + color, W = 1024, H = 256;
  return cached(key) || keep(key, canvasTex(W, H, (g) => {
    let fs = 92, lines;
    for (;; fs -= 4) {
      g.font = `900 ${fs}px ${COMIC_FONT}`; lines = wrapText(g, text, W - 40);
      if (fs <= 48 || lines.length * fs * 1.1 <= H - 24 && lines.every(l => g.measureText(l).width <= W - 40)) break;
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = fs * 0.24; g.strokeStyle = '#1a1a1a'; g.fillStyle = color;
    lines.forEach((l, i) => { const y = fs * 0.6 + 12 + i * fs * 1.08; g.strokeText(l, W / 2, y); g.fillText(l, W / 2, y); });
  }));
}
export function textTex(text, color = '#ffffff', big = false) {
  const key = text + color + big;
  const old = cached(key); if (old) return old;
  const W = big ? 1024 : 512, H = big ? 256 : 128;
  const t = canvasTex(W, H, (g) => {
    let size = big ? 150 : 84;
    g.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`;
    while (g.measureText(text).width > W - 40 && size > 20) { size -= 6; g.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = '#1a1a1a';
    g.strokeText(text, W / 2, H / 2 + 4);
    g.fillStyle = color; g.fillText(text, W / 2, H / 2 + 4);
  });
  return keep(key, t);
}
// Comic-book burst: jagged starburst with halftone dots behind chunky outlined text.
export const COMIC_FONT = '"Lilita One", "Arial Black", Impact, system-ui, sans-serif';
document.fonts?.load?.('80px "Lilita One"').catch(() => {});
export function burstTex(text, color = '#ffea00') {
  const key = 'burst' + text + color;
  const old = cached(key); if (old) return old;
  let h = 7; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const R = mulberry32(h);
  const W = 512, H = 256;
  const t = canvasTex(W, H, (g) => {
    const cx = W / 2, cy = H / 2, spikes = 13 + ((R() * 5) | 0);
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + R() * 0.08;
      const out = i % 2 === 0 ? 0.92 + R() * 0.08 : 0.62 + R() * 0.1;
      pts.push([cx + Math.cos(a) * (W / 2 - 10) * out, cy + Math.sin(a) * (H / 2 - 8) * out]);
    }
    const path = () => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
    g.save(); g.translate(8, 10); path(); g.fillStyle = '#222'; g.fill(); g.restore(); // drop shadow
    path(); g.fillStyle = color; g.fill();
    g.save(); path(); g.clip(); g.fillStyle = 'rgba(255,255,255,0.35)'; // halftone dots
    for (let y = 6; y < H; y += 16) for (let x = (y / 16 % 2) * 8; x < W; x += 16) {
      const d = 1 - Math.hypot((x - cx) / (W / 2), (y - cy) / (H / 2)); if (d <= 0) continue;
      g.beginPath(); g.arc(x, y, 1.5 + d * 4, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    path(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#222'; g.stroke();
    const c = new THREE.Color(color), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    const ink = lum > 0.55 ? '#ff1744' : '#ffffff';
    let size = 96;
    const setF = () => { g.font = `900 ${size}px ${COMIC_FONT}`; };
    setF(); while (g.measureText(text).width > W * 0.72 && size > 24) { size -= 4; setF(); }
    g.save(); g.translate(cx, cy + 4); g.rotate(-0.06); g.transform(1, 0, -0.12, 1, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.3; g.strokeStyle = '#222'; g.strokeText(text, 0, 0);
    g.fillStyle = ink; g.fillText(text, 0, 0);
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.save(); g.beginPath(); g.rect(-W, -size * 0.5, W * 2, size * 0.32); g.clip(); g.fillText(text, 0, 0); g.restore();
    g.restore();
  });
  return keep(key, t);
}
// Styled comic pop-ups (popstyle.js): a shape, lettering and motion for each kind of hit, the
// monster's colour on the rim, bolder for bigger hits. Kept in a small cache of their own.
const styledCache = new Map(), STYLED_MAX = 40;
let popFontsOk = false;
fontsReady().then(() => { popFontsOk = true; for (const [k, t] of [...styledCache]) if (!onScreen.popups.some(p => p.sp.material.map === t)) { t.dispose(); styledCache.delete(k); } });
const popTint = (monster) => POP_TINTS[monster.id] || '#' + new THREE.Color(monster.glow || monster.skin).getHexString();
export function styledTex(text, kind, impact, color) {
  const tint = popTint(onScreen.monster()), imp = impact > 0.6 ? 1 : impact > 0.25 ? 0.5 : 0; // three weights keep the cache small
  const key = text + kind + tint + imp + (kind === 'punch' ? color : '') + popFontsOk;
  let t = styledCache.get(key);
  if (t) { styledCache.delete(key); styledCache.set(key, t); return t; } // most recent last
  t = canvasTex(512, 256, (g, W, H) => drawPop(g, W, H, text, kind, tint, imp, kind === 'punch' ? color : null));
  styledCache.set(key, t);
  if (styledCache.size > STYLED_MAX) for (const [k, old] of styledCache) { // drop the oldest one not on screen
    if (onScreen.popups.some(p => p.life > 0 && p.sp.material.map === old)) continue;
    old.dispose(); styledCache.delete(k); break;
  }
  return t;
}
const emojiCache = new Map(); // a handful of icons, drawn once each
export function emojiTex(emoji) {
  if (!emojiCache.has(emoji)) emojiCache.set(emoji, drawEmoji(emoji));
  return emojiCache.get(emoji);
}
function drawEmoji(emoji) {
  return canvasTex(128, 128, (g) => { g.font = '96px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 72); });
}
export function wrapText(g, txt, maxW) { // split into lines that fit maxW with the current font
  const words = txt.split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
