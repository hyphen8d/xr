// Runaway Robot's look for words: the floating 3D signs and pop-ups (Row Bonus, CLOSE ONE!, power-ups,
// BOING!, stage start, combo), the stage tally, and the screen menu's stat tiles. They all share the hub's
// cartoon style: Lilita One, thick dark outlines, a solid drop shadow and bright colours, so every pop-up
// looks like it belongs to the same game as the Garage board.
//
//   makeSign(text, bg, fg, width, sub)   a sign plane `width` metres wide (same sizes as before, so
//                                        modules that place things relative to a sign still line up)
//   makeTally(title, stats, footer)      the stage clear board: a title, up to 4 stat tiles, a footer
//   fillTiles(el, stats)                 the same stat tiles on the screen's Stage Clear card
//
// Canvas text needs the font loaded first; signs made before that redraw themselves once it arrives.
import * as THREE from 'three';

const FONT = '"Lilita One", "Arial Black", Arial, sans-serif';
const INK = '#222';
const fontReady = document.fonts?.load ? document.fonts.load(`64px "Lilita One"`).catch(() => {}) : Promise.resolve();
let fontIn = false; fontReady.then(() => { fontIn = true; });

// light colours get a dark outline; dark text on a light sign doesn't need one
const light = (c) => { const h = c.replace('#', ''); const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16); return ((n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) > 110; };

function fit(g, text, size, max) { let fs = size; do { g.font = `${fs}px ${FONT}`; fs -= 4; } while (g.measureText(text).width > max && fs > 20); return fs + 4; }
function word(g, text, x, y, size, fill, max, stroke = light(fill)) {
  const fs = fit(g, text, size, max); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (stroke) { g.fillStyle = INK; g.fillText(text, x, y + fs * 0.07); g.lineWidth = fs * 0.16; g.strokeStyle = INK; g.strokeText(text, x, y); }
  g.fillStyle = fill; g.fillText(text, x, y);
}
// the chunky card: dark outline, a solid shadow below, the colour, and a thin bright rim inside
function card(g, x, y, w, h, r, bg, rim) {
  g.fillStyle = INK; g.beginPath(); g.roundRect(x, y + 14, w, h - 14, r); g.fill();
  g.beginPath(); g.roundRect(x, y, w, h - 14, r); g.fill();
  g.fillStyle = bg; g.beginPath(); g.roundRect(x + 12, y + 12, w - 24, h - 38, r - 12); g.fill();
  if (rim) { g.lineWidth = 7; g.strokeStyle = rim; g.beginPath(); g.roundRect(x + 22, y + 22, w - 44, h - 58, r - 22); g.stroke(); }
}

function plane(c, width) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * c.height / c.width), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false }));
  m.renderOrder = 2;
  return m;
}
function later(m, draw) { draw(); m.material.map.needsUpdate = true; if (!fontIn) fontReady.then(() => { draw(); m.material.map.needsUpdate = true; }); }

export function makeSign(text, bg, fg, width = 1, sub = '') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = sub ? 400 : 260; const g = c.getContext('2d');
  const m = plane(c, width);
  later(m, () => {
    g.clearRect(0, 0, c.width, c.height);
    const dark = !light(bg);
    card(g, 8, 6, 1008, c.height - 10, 74, bg, dark ? fg : 'rgba(255,255,255,.55)');
    const ty = sub ? 130 : c.height / 2 - 6;
    word(g, text, 512, ty, 156, fg, 860);
    if (sub) {
      // a pill under the title for the smaller line
      g.font = `${fit(g, sub, 92, 860)}px ${FONT}`; const w = Math.min(940, g.measureText(sub).width + 70);
      g.fillStyle = dark ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.16)'; g.beginPath(); g.roundRect(512 - w / 2, 230, w, 112, 56); g.fill();
      word(g, sub, 512, 286, 92, '#ffffff', 860, true);
    }
  });
  return m;
}

// the stage clear board in the headset
export function makeTally(title, stats, footer = '') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d');
  const m = plane(c, 2.6);
  later(m, () => {
    g.clearRect(0, 0, 1024, 640);
    card(g, 8, 6, 1008, 628, 70, '#1b2230', '#5aff8a');
    word(g, title, 512, 106, 120, '#5aff8a', 880);
    const n = stats.length, tw = (880 - (n - 1) * 20) / n;
    stats.forEach(([k, v, col], i) => {
      const x = 72 + i * (tw + 20);
      g.fillStyle = '#2a3446'; g.beginPath(); g.roundRect(x, 196, tw, 250, 34); g.fill();
      g.lineWidth = 6; g.strokeStyle = col || '#ffd34a'; g.stroke();
      word(g, String(v), x + tw / 2, 300, 104, col || '#ffd34a', tw - 30);
      word(g, k, x + tw / 2, 398, 44, '#ffffff', tw - 24, true);
    });
    if (footer) {
      g.font = `${fit(g, footer, 56, 820)}px ${FONT}`; const w = Math.min(900, g.measureText(footer).width + 80);
      g.fillStyle = '#7ee081'; g.beginPath(); g.roundRect(512 - w / 2, 486, w, 90, 45); g.fill(); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
      word(g, footer, 512, 532, 56, INK, 820, false);
    }
  });
  return m;
}

// the screen's Stage Clear card: the same tiles in HTML
export function fillTiles(el, stats) {
  el.textContent = '';
  for (const [k, v, col] of stats) {
    const t = document.createElement('div'); t.className = 'tile';
    const b = document.createElement('b'); b.textContent = v; if (col) b.style.color = col;
    const s = document.createElement('span'); s.textContent = k;
    t.append(b, s); el.appendChild(t);
  }
}
