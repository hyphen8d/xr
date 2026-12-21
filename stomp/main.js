// KAIJU STOMP: an original WebXR kaiju demolition game.
// Built for Meta Quest (immersive VR + mixed reality), with a mouse/keyboard fallback.
// Buildings are made of breakable blocks: they crumble where you hit them, and
// anything left hanging with nothing holding it up comes crashing down.
import * as THREE from 'three';
import { Music } from './music.js';
import { Touch } from './touch.js';
import { makeClaw, MonsterRig, ArmSwing, KING_TALON } from './monster.js';
import { createBodyShadow } from './bodyshadow.js';
import { createEnvironment, decorateCity, DECO_GEO, decoMaterial, finishDecoMesh, trimColor, nightUniform } from './env.js';
import { createLife } from './life.js';
import { createCitizens } from './citizens.js';
import { Showcase, Portraits } from './showcase.js';
import { createPersonality } from './personality.js';
import { createBoss, mechOf } from './boss.js';
import { createFx } from './fx.js';
import { planCity, createCityPlan } from './cityplan.js';
import { pickCity, noteSize, cityLine, cityTheme } from './citythemes.js';
import { Trophies, UNLOCKS, ClawTrail, wearHat, createTrophyRoom } from './trophies.js';
import { createLevelUp, MAX_LEVEL, need as xpNeed } from './levelup.js';
import { createThrower } from './throw.js';
import { createHeliGrab } from './heligrab.js';
import { createTrainGrab } from './traingrab.js';
import { createHaptics } from './haptics.js';
import { createWobble } from './wobble.js';
import { kindOf, drawPop, motion as popMotion, TINTS as POP_TINTS, fontsReady } from './popstyle.js';
import { carGeo, busGeo, truckGeo, vehicleMaterial, heliParts } from './vehicles.js';
import { tankGeo, antennaGeo, stackGeo, pineGeo, ballTreeGeo, trunkGeo } from './props.js';
import { Save } from './save.js';
import { createAfterWin } from './afterwin.js';
import { initMenuExtras } from './reset.js';
import { createNewspaper } from './newspaper.js';
import { createDaily } from './daily.js';
import { createTrophyBoard } from './trophyvr.js';

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = v3(), _v2 = v3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color();

// ---------------------------------------------------------------- monsters
const MONSTERS = [
  { id: 'gronk', name: 'GRONK', skin: 0x5cb85c, belly: 0xd9f99d, claw: 0xfff8e1, spike: 0x2e7d32, glow: null,
    claws: 3, clawLen: 0.075, deco: 'spikes', breath: 'fire', breathName: 'FIRE BREATH', emoji: '🔥', roar: 'growl',
    breathHint: 'Burns right through walls!' },
  { id: 'zazzra', name: 'ZAZZRA', skin: 0x8e44ad, belly: 0xf5c2ff, claw: 0xf3e5f5, spike: 0xea80fc, glow: 0xd500f9,
    claws: 2, clawLen: 0.11, deco: 'crystals', breath: 'laser', breathName: 'LASER BREATH', emoji: '🟣', roar: 'screech',
    breathHint: 'Slices buildings in half!' },
  { id: 'blizzorak', name: 'BLIZZORAK', skin: 0x4fc3f7, belly: 0xe1f5fe, claw: 0xffffff, spike: 0xe0f7fa, glow: 0x80deea,
    claws: 4, clawLen: 0.065, deco: 'icicles', breath: 'ice', breathName: 'ICE BREATH', emoji: '❄️', roar: 'howl',
    breathHint: 'Freeze it, then SHATTER it!' },
];
let monster = MONSTERS[0];
{ const saved = Save.str('monster'); const m = MONSTERS.find(x => x.id === saved); if (m) monster = m; }

const POWERS = {
  super: { name: 'SUPER BREATH', emoji: '💥', color: 0xff4081, dur: 14 },
  grow: { name: 'MEGA GROW', emoji: '⭐', color: 0xffd600, dur: 16, hint: 'You are HUGE!' },
  thunder: { name: 'THUNDER FISTS', emoji: '⚡', color: 0x40c4ff, dur: 14, hint: 'Giant smashing punches!' },
  meteor: { name: 'METEOR STORM', emoji: '☄️', color: 0xff3d00, dur: 7, hint: 'Look out below!' },
};
const POWER_KEYS = Object.keys(POWERS);
const GROW_SCALE = 1.5;
// The player plays at 3/4 size, so the whole city looks a third bigger: most buildings reach chest-to-head
// height for swatting while the block count (and Quest cost) stays the same. Mega Grow is 1.5x this.
const BASE_SCALE = 0.75;
// Sandbox (?sb=1): nothing attacks you, no health loss, no level win; every power-up is on tap. For testing effects.
const SANDBOX = new URLSearchParams(location.search).has('sb');

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 150);
camera.rotation.order = 'YXZ';
const dolly = new THREE.Group();
scene.add(dolly);
dolly.add(camera);
const DESK_EYE = 1.25;
camera.position.set(0, DESK_EYE, 0);

const hemi = new THREE.HemisphereLight(0xffffff, 0x7a8f5a, 1.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(4, 8, 3);
scene.add(sun);

// Wide screens (a phone held sideways) keep the side-to-side view at about 102 degrees instead of stretching past it.
function fitFov() { const a = innerWidth / innerHeight; camera.fov = a > 1.78 ? 2 * Math.atan(Math.tan(51 * Math.PI / 180) / a) * 180 / Math.PI : 70; }
fitFov(); camera.updateProjectionMatrix();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  fitFov();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Building block atlas: 4 x 2 tiles of 64px. Style ids:
// 0 apartment window, 1 glass office, 2 brick, 3 house siding, 4 shop front, 5 roof, 6 factory metal, 7 plain
const ST = { apt: 0, glass: 1, brick: 2, house: 3, shop: 4, roof: 5, metal: 6, plain: 7 };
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
function atlasMaterial(wob = false) {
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
    if (wob) wobble.patch(sh); // city block faces bend when hit (wobble.js)
  };
  m.customProgramCacheKey = () => wob ? 'kaiju-atlas-wob' : 'kaiju-atlas';
  return m;
}
const blockMat = atlasMaterial();

const CELL = 0.8;
const roadTex = canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#4b5059'; g.fillRect(0, 0, w, w);
  g.fillStyle = '#d0c9bc'; g.fillRect(22, 22, w - 44, w - 44);
  g.fillStyle = '#bdb5a6'; g.fillRect(30, 30, w - 60, w - 60);
  g.fillStyle = '#ffd54f';
  for (let i = 0; i < w; i += 32) { g.fillRect(i + 4, 0, 16, 2); g.fillRect(i + 4, w - 2, 16, 2); g.fillRect(0, i + 4, 2, 16); g.fillRect(w - 2, i + 4, 2, 16); }
});
roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
const LOT = CELL * (1 - 60 / 256);

// Drawn words are kept for reuse, but only the latest TEXT_MAX: older ones not on screen are freed
const textCache = new Map(), TEXT_MAX = 40;
function cached(key) { const t = textCache.get(key); if (t) { textCache.delete(key); textCache.set(key, t); } return t; } // most recent last
function keep(key, t) {
  textCache.set(key, t);
  if (textCache.size > TEXT_MAX) {
    const used = new Set([banner, subBanner, comboSp, ...popups.map(p => p.sp)].map(s => s.material.map));
    for (const [k, old] of textCache) if (old !== t && !used.has(old)) { old.dispose(); textCache.delete(k); break; }
  }
  return t;
}
// the hint line under a banner: big comic letters, on two lines when it's long, so it reads in the headset
function hintTex(text, color) {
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
function textTex(text, color = '#ffffff', big = false) {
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
const COMIC_FONT = '"Lilita One", "Arial Black", Impact, system-ui, sans-serif';
document.fonts?.load?.('80px "Lilita One"').catch(() => {});
function burstTex(text, color = '#ffea00') {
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
fontsReady().then(() => { popFontsOk = true; for (const [k, t] of [...styledCache]) if (!popups.some(p => p.sp.material.map === t)) { t.dispose(); styledCache.delete(k); } });
const popTint = () => POP_TINTS[monster.id] || '#' + new THREE.Color(monster.glow || monster.skin).getHexString();
function styledTex(text, kind, impact, color) {
  const tint = popTint(), imp = impact > 0.6 ? 1 : impact > 0.25 ? 0.5 : 0; // three weights keep the cache small
  const key = text + kind + tint + imp + (kind === 'punch' ? color : '') + popFontsOk;
  let t = styledCache.get(key);
  if (t) { styledCache.delete(key); styledCache.set(key, t); return t; } // most recent last
  t = canvasTex(512, 256, (g, W, H) => drawPop(g, W, H, text, kind, tint, imp, kind === 'punch' ? color : null));
  styledCache.set(key, t);
  if (styledCache.size > STYLED_MAX) for (const [k, old] of styledCache) { // drop the oldest one not on screen
    if (popups.some(p => p.life > 0 && p.sp.material.map === old)) continue;
    old.dispose(); styledCache.delete(k); break;
  }
  return t;
}
const emojiCache = new Map(); // a handful of icons, drawn once each
function emojiTex(emoji) {
  if (!emojiCache.has(emoji)) emojiCache.set(emoji, drawEmoji(emoji));
  return emojiCache.get(emoji);
}
function drawEmoji(emoji) {
  return canvasTex(128, 128, (g) => { g.font = '96px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 72); });
}

// ---------------------------------------------------------------- scenery (hidden in mixed reality): see env.js
const world = createEnvironment(scene, { sun, hemi });
const scenery = world.group;
// trains, boats, blimp, streetlights, signals, hydrants, birds, smoke (life.js)
const life = createLife({
  scene, world,
  score: (pos, pts, word) => addScore(pts, pos, word),
  breathWord: () => breathWord(),
  event: (name, obj) => lifeEvent(name, obj), // boat sunk, blimp down, train derailed -> goals
  sound: (name) => lifeSound(name),
  rumble: (name) => haptics.play(name), // smashing the elevated track
});

function lifeSound(name) { if (name === 'whistle') { tone('sine', 900, 2400, 0.7, 0.04); } else if (name === 'bang') { noiseHit(0.5, 'lowpass', 1800, 200, 0.35); tone('sine', 90, 40, 0.3, 0.3); } else if (name === 'splash') { noiseHit(0.9, 'bandpass', 2500, 600, 0.35); } else if (name === 'creak') { tone('sawtooth', 140, 70, 1.0, 0.08); } else if (name === 'crash') { sfx.crash(1.6); sfx.rumble(); } else if (name === 'pop') { sfx.pop(); tone('sawtooth', 500, 120, 0.4, 0.08); } else if (name === 'clang') { tone('square', 900, 500, 0.08, 0.05); tone('triangle', 1400, 900, 0.15, 0.04); } else if (name === 'tweet') { tone('sine', 2600, 3400, 0.07, 0.04); tone('sine', 2900, 3800, 0.07, 0.04, 0.1); } }

// ---------------------------------------------------------------- city: buildings made of blocks
const city = new THREE.Group();
scene.add(city);
// tiny citizens: people who run out of smashed buildings, and onlookers who gasp, duck and shake their fists (citizens.js)
const citizens = createCitizens(city, {
  popup: (text, pos, size, color, life) => { // only when there's room: never pushes a game word off screen
    let n = 0; for (const q of popups) if (q.life > 0 && !q.dying) n++;
    if (n < POP_CAP - 1) popup(text, pos, size * scale() / BASE_SCALE, color, life);
  },
  sound: (name) => citizenSound(name),
  isWater: (x, z) => !!cityPlan?.isWater?.(x, z),
});
function citizenSound(name) {
  if (name === 'yelp' || name === 'zapyelp') { const f = rnd(950, 1400); tone('sine', f, f * rnd(1.5, 1.9), 0.13, 0.035); tone('triangle', f * 1.2, f * 2, 0.1, 0.02, 0.06); if (name === 'zapyelp') tone('square', 1800, 500, 0.1, 0.015); }
  else if (name === 'gasp') { for (let k = 0; k < 5; k++) { const f = rnd(420, 700); tone('triangle', f, f * rnd(0.55, 0.7), rnd(0.25, 0.4), 0.016, rnd(0, 0.15)); } noiseHit(0.3, 'bandpass', 900, 500, 0.04, 2); } // crowd "ohhh!"
  else if (name === 'boing') { tone('sine', 220, 760, 0.22, 0.06); tone('sine', 330, 990, 0.18, 0.03, 0.05); }
  else if (name === 'pop') sfx.pop();
}
// river + bridges, diagonal avenues, highway overpass, parks, town square, power plant yards (cityplan.js)
let cityPlan = null;
const extras = createCityPlan({
  group: city, night: nightUniform,
  score: (pos, pts, word) => addScore(pts, pos, word),
  sound: (name) => { if (name === 'zap') sfx.zap(); else if (name === 'honk') { tone('square', 440, 440, 0.12, 0.05); tone('square', 554, 554, 0.12, 0.05, 0.02); } else lifeSound(name); },
  flash: (pos, color, size, life) => flash(pos, color, size * scale(), life),
  streak: (...a) => streak(...a),
  puff: (x, y, z, size, n, color) => puff(x, y, z, size, n, color),
  debris: (x, y, z, vx, vy, vz, size, life, color) => emit(debris, x, y, z, vx, vy, vz, size, life, color, ST.plain),
  steam: (x, y, z, vx, vy, vz, size, life) => emit(dust, x, y, z, vx, vy, vz, size, life, 0xf5f5f5),
  plantYardDown: (b) => { if (b) { b.yardDown = true; plantCheck(b); } },
  event: (name) => goalEvent(name),
});
const CS = 0.11; // block size: one floor tall, one window wide
const wobble = createWobble(THREE, { CS }); // hit buildings squash, jiggle, crack; towers sway and lean (wobble.js)
const faceMat = atlasMaterial(true); // block faces: the atlas look plus the wobble (debris keeps the plain one)
const PALETTE = {
  apt: ['#f4a259', '#f7d6a0', '#ffafcc', '#cdb4db', '#a8dadc', '#e9c46a', '#ffd6a5', '#caffbf', '#fdffb6', '#90be6d', '#f28482'],
  glass: ['#9ecbff', '#a7e3e0', '#c3c8ff', '#b8f2e6', '#d0e1f9'],
  brick: ['#c0583c', '#b5523b', '#a0522d', '#cd7f5a', '#9c4a3a'],
  house: ['#fff3c4', '#ffd3b6', '#dcedc1', '#a8e6cf', '#ffaaa5', '#e0bbe4', '#bde0fe'],
  metal: ['#b0bec5', '#cfd8dc', '#bcaaa4', '#d7ccc8'],
};
const ROOF_COLORS = [0xc0392b, 0x2e86de, 0x6d4c41, 0x16a085, 0x8e44ad, 0x34495e];
const ICE = new THREE.Color(0xc4f4ff);
let buildings = [], caps = [], trees = [];
let blockMesh = null, capMeshes = {}, treeTop, treeBall, treeTrunk, plate;
let totalCells = 1, destroyedCells = 0, citySize = 10, cityHalf = 5;
const dirtyM = new Set(), dirtyC = new Set();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const treeMat = vehicleMaterial();

const CAP_GEO = {
  roof: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  tank: tankGeo, // props.js: legs, hoops, roof and ladder
  antenna: antennaGeo,
  stack: stackGeo,
  // power plant cooling tower: a pinched hourglass shell
  cooling: new THREE.LatheGeometry([new THREE.Vector2(0.5, 0), new THREE.Vector2(0.42, 0.3), new THREE.Vector2(0.35, 0.62), new THREE.Vector2(0.37, 0.85), new THREE.Vector2(0.41, 1.0), new THREE.Vector2(0.001, 0.97)], 14),
};

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function clearCity() {
  for (const o of [blockMesh, treeTop, treeBall, treeTrunk, plate, ...Object.values(capMeshes)]) { if (o) { city.remove(o); o.dispose?.(); } }
  for (const F of faceBufs) { city.remove(F.mesh); F.mesh.dispose(); F.mesh.geometry.dispose(); }
  blockMesh = null; capMeshes = {}; treeBall = null; faceBufs = [];
  buildings = []; caps = []; trees = []; dirtyM.clear(); dirtyC.clear();
}

function newBuilding(R, type, cx, cz, nx, nz, ny, opts = {}) {
  const n = nx * ny * nz;
  const key = type === 'office' ? 'glass' : type === 'factory' ? 'metal' : type;
  const pal = cityTheme().palette?.[key] || PALETTE[key] || PALETTE.apt; // themed cities (citythemes.js)
  const style = { apt: ST.apt, office: ST.glass, brick: ST.brick, house: ST.house, factory: ST.metal }[type] ?? ST.apt;
  const b = {
    type, nx, ny, nz, n, style, shop: !!opts.shop,
    x: cx, z: cz, x0: cx - nx * CS / 2, z0: cz - nz * CS / 2,
    alive: new Uint8Array(n).fill(1), flags: new Uint8Array(n),
    color: new THREE.Color(pal[(R() * pal.length) | 0]),
    hitT: [0, 0], walkT: 0, down: false, caps: [],
  };
  const idx = (x, y, z) => (y * nz + z) * nx + x;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const edgeX = x === 0 || x === nx - 1, edgeZ = z === 0 || z === nz - 1;
    let keep = true;
    if (opts.round && edgeX && edgeZ) keep = false;
    if (opts.keep && !opts.keep(x, z)) keep = false; // wedge-shaped lots beside the diagonal avenues
    if (opts.setback && nx >= 4 && nz >= 4 && y >= Math.floor(ny * 0.6) && (edgeX || edgeZ)) keep = false;
    if (opts.setback && nx >= 5 && nz >= 5 && y >= Math.floor(ny * 0.85) && (x <= 1 || x >= nx - 2 || z <= 1 || z >= nz - 2)) keep = false;
    if (opts.lshape && y >= Math.ceil(ny * 0.45) && x >= Math.ceil(nx / 2) && z >= Math.ceil(nz / 2)) keep = false;
    if (!keep) b.alive[idx(x, y, z)] = 0;
  }
  b.n0 = b.aliveCount = b.alive.reduce((a, v) => a + v, 0);
  buildings.push(b);
  return b;
}
function topCell(b, x, z) { for (let y = b.ny - 1; y >= 0; y--) { const i = (y * b.nz + z) * b.nx + x; if (b.alive[i]) return i; } return -1; }
function addCap(kind, b, px, py, pz, sx, sy, sz, color, support) {
  const cap = { kind, b, alive: true, color: new THREE.Color(color), support, p: v3(px, py, pz), s: v3(sx, sy, sz) };
  caps.push(cap); b.caps.push(cap);
  return cap;
}

function buildCity(level) {
  clearCity(); fx.reset(); wobble.reset();
  const { theme: T, seed } = pickCity(level); // a themed city with a fresh layout every visit (citythemes.js)
  const R = mulberry32(seed), ROOFS = T.roofs || ROOF_COLORS;
  const N = Math.min(11 + level * 2, 17); noteSize(N);
  citySize = N * CELL; cityHalf = citySize / 2;
  const maxF = Math.min(12 + level * 2, 18) + (T.taller || 0); // tall enough to swat: most buildings reach a standing monster's chest
  plate = new THREE.Mesh(new THREE.PlaneGeometry(citySize, citySize), new THREE.MeshLambertMaterial({ map: roadTex }));
  roadTex.repeat.set(N, N);
  plate.rotation.x = -Math.PI / 2; plate.position.y = 0.002;
  city.add(plate);

  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const treeSpots = [];
  let plants = 0;
  const house = (cx, cz) => {
    const nx = 2, nz = 2, ny = ri(1, 2);
    const b = newBuilding(R, 'house', cx, cz, nx, nz, ny);
    const sup = []; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) sup.push(((ny - 1) * nz + z) * nx + x);
    addCap('roof', b, cx, ny * CS, cz, nx * CS * 1.15, CS * 1.0, nz * CS * 1.15, ROOFS[(R() * ROOFS.length) | 0], sup);
  };
  let rawF = 0; // the height hgt() rolled before the spawn cap: rolls below use it, so capping never shifts the random sequence
  const tall = (cx, cz, nx, nz, ny, type, opts = {}) => {
    const rollNy = rawF || ny; rawF = 0;
    const b = newBuilding(R, type, cx, cz, nx, nz, ny, opts);
    const mx = Math.floor(nx / 2), mz = Math.floor(nz / 2);
    const ti = topCell(b, mx, mz);
    const top = Math.floor(ti / (nx * nz)) + 1;
    if (ti < 0) return b;
    if (type === 'office' && rollNy >= 9 && R() < 0.8 && ny >= 9) addCap('antenna', b, b.x0 + (mx + 0.5) * CS, top * CS, b.z0 + (mz + 0.5) * CS, 0.12, 0.45, 0.12, 0xcfd8dc, [ti]);
    else if ((type === 'apt' || type === 'brick') && R() < 0.45) {
      const tx = R() < 0.5 ? 0 : nx - 1, tz = R() < 0.5 ? 0 : nz - 1; const t2 = topCell(b, tx, tz);
      if (t2 >= 0) addCap('tank', b, b.x0 + (tx + 0.5) * CS, (Math.floor(t2 / (nx * nz)) + 1) * CS, b.z0 + (tz + 0.5) * CS, 0.09, 0.12, 0.09, 0x8d6e63, [t2]);
    }
    return b;
  };
  // the plan: river, avenues, highway, parks, square, plant yards and which neighbourhood each block is in
  const plan = cityPlan = planCity(level, N, CELL, cityHalf, mulberry32(seed ^ 0x2f6b1d3), T);
  const roofOn = (b, color) => { // a pitched roof over a whole (narrow) building
    const sup = []; for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) sup.push(((b.ny - 1) * b.nz + z) * b.nx + x);
    addCap('roof', b, b.x, b.ny * CS, b.z, b.nx * CS * 1.12, CS * 1.1, b.nz * CS * 1.12, color, sup);
  };
  const OLD_ROOFS = T.oldRoofs || [0x8d3b2f, 0x6d4c41, 0x5d4037, 0x9e4b35];
  for (let gx = 0; gx < N; gx++) for (let gz = 0; gz < N; gz++) {
    const C = plan.at(gx, gz);
    const cx = C.x, cz = C.z, dist = C.d;
    if (C.kind === 'plaza' || C.kind === 'river' || C.kind === 'square' || C.kind === 'yard' || C.kind === 'under') continue;
    // open spawn: the 4 corner cells beside the plaza are built as usual (so the random sequence, and the rest
    // of the city, stays the same) and then thrown away; heights ramp from ~4 floors next to spawn to full ~3 cells out
    const spawnCorner = Math.abs(gx - (N - 1) / 2) === 1 && Math.abs(gz - (N - 1) / 2) === 1 && C.kind !== 'plant' && C.kind !== 'park';
    const mark = [buildings.length, caps.length, treeSpots.length];
    const capF = Math.round(4 + (maxF - 4) * Math.pow(clamp((dist - 1.1) / 1.5, 0, 1), 1.5));
    const r = R();
    const downtown = 1 - clamp(Math.abs(dist - cityHalf * 0.45) / (cityHalf * 0.55), 0, 1);
    const hgt = (lo, bonus = 0) => { rawF = clamp(Math.round(lo + Math.pow(R(), 1.1) * (maxF - lo) * (0.45 + downtown * 0.6) + bonus), 2, maxF); return clamp(Math.min(capF, rawF), 2, maxF); };
    const q = LOT / 2;
    if (C.kind === 'park') { // lawns, a pond and round trees (cityplan.js draws the rest)
      const pk = plan.parks.find(p => p.gx === gx && p.gz === gz);
      for (const [x, z, sc] of pk.trees) treeSpots.push([x, z, sc, true]);
    } else if (C.kind === 'plant') { // power plant: smash it (or its yard's transformers) for a health orb
      plants++;
      const b = newBuilding(R, 'factory', cx - LOT * 0.18, cz, 3, 4, 2);
      b.plant = true; C.plant.b = b;
      for (let k = 0; k < 2; k++) {
        const tz = k ? 3 : 0, t = topCell(b, 1, tz);
        addCap('cooling', b, cx + LOT * 0.2, 0, cz + (k ? 0.17 : -0.17), 0.24, 0.5, 0.24, 0xe0e4e8, [t]);
      }
    } else if (C.kind === 'avenue') { // two stepped wedge buildings, one each side of the diagonal
      const [dx, dz] = C.avenue.dir, off = LOT / 2 - 2 * CS;
      for (const sg of [1, -1]) {
        const kx = sg * dx, kz = -sg * dz, side = Math.sign(kx * dz - kz * dx);
        const wx = cx + kx * off, wz = cz + kz * off;
        const keep = (x, z) => (((wx + (x - 1.5) * CS) - cx) * dz - ((wz + (z - 1.5) * CS) - cz) * dx) / Math.SQRT2 * side > 0.1;
        tall(wx, wz, 4, 4, hgt(6, 1), C.district === 'oldtown' ? 'brick' : R() < 0.6 ? 'office' : 'apt', { keep, shop: R() < 0.5 });
      }
    } else if (C.district === 'suburb') { // houses with yards (hedges and lawns from cityplan.js)
      for (let i = 0; i < 4; i++) {
        const ox = (i % 2 ? 0.5 : -0.5) * q, oz = (i < 2 ? 0.5 : -0.5) * q;
        if (R() < 0.88) house(cx + ox, cz + oz); else treeSpots.push([cx + ox, cz + oz, 0.8 + R() * 0.4, true]);
      }
    } else if (C.district === 'oldtown') { // old town: rows of narrow brick shops with pitched roofs
      if (r < 0.6) {
        const along = R() < 0.5;
        for (let i = 0; i < 2; i++) {
          const o = (i ? 0.5 : -0.5) * q;
          const b = tall(cx + (along ? o : 0), cz + (along ? 0 : o), along ? 2 : 5, along ? 5 : 2, clamp(hgt(6), 6, 10), R() < 0.8 ? 'brick' : 'apt', { shop: true });
          if (R() < 0.7 && !b.caps.length) roofOn(b, OLD_ROOFS[(R() * OLD_ROOFS.length) | 0]);
        }
      } else tall(cx, cz, ri(4, 5), ri(4, 5), clamp(hgt(6), 6, 11), 'brick', { shop: true });
    } else if (C.district === 'downtown') { // downtown: tall glass towers
      if (r < 0.65) tall(cx, cz, 5, 5, hgt(9, 3), 'office', { setback: R() < 0.7 });
      else if (r < 0.85) tall(cx, cz, ri(4, 5), ri(4, 5), hgt(8, 2), 'office', { round: true });
      else tall(cx, cz, 5, ri(4, 5), hgt(7, 1), 'apt', { lshape: R() < 0.5, shop: R() < 0.6 });
    } else if (r < 0.12) { // a few houses on the edge of town
      for (let i = 0; i < 4; i++) {
        const ox = (i % 2 ? 0.5 : -0.5) * q, oz = (i < 2 ? 0.5 : -0.5) * q;
        if (R() < 0.82) house(cx + ox, cz + oz); else treeSpots.push([cx + ox, cz + oz, 0.8 + R() * 0.4]);
      }
    } else if (r < 0.36 + (T.factory || 0)) { // factory with smokestacks
      const nx = ri(4, 5), nz = ri(3, 4), ny = ri(2, 3);
      const b = newBuilding(R, 'factory', cx, cz, nx, nz, ny);
      const stacks = R() < 0.5 ? 1 : 2;
      for (let s = 0; s < stacks; s++) {
        const sx = s ? nx - 1 : 0, sz = (R() * nz) | 0; const t = topCell(b, sx, sz);
        addCap('stack', b, b.x0 + (sx + 0.5) * CS, ny * CS, b.z0 + (sz + 0.5) * CS, 0.07, 0.35 + R() * 0.2, 0.07, R() < 0.5 ? 0xd35400 : 0x90a4ae, [t]);
      }
    } else if (r < 0.7) { // one big building
      const kind = R();
      if (kind < 0.35 + downtown * 0.3) tall(cx, cz, 5, 5, hgt(8, 2), 'office', { setback: R() < 0.6 });
      else if (kind < 0.55) tall(cx, cz, ri(4, 5), ri(4, 5), hgt(7, 1), pick(['apt', 'office']), { round: true });
      else if (kind < 0.8) tall(cx, cz, 5, ri(4, 5), hgt(6), 'apt', { lshape: R() < 0.5, shop: R() < 0.6 });
      else tall(cx, cz, ri(4, 5), ri(4, 5), clamp(hgt(5), 5, 10), 'brick', { shop: R() < 0.7 });
    } else { // two side-by-side buildings
      const along = R() < 0.5;
      for (let i = 0; i < 2; i++) {
        const o = (i ? 0.5 : -0.5) * q;
        const type = R() < 0.5 ? 'apt' : 'brick';
        const nx = along ? 2 : 5, nz = along ? 5 : 2;
        tall(cx + (along ? o : 0), cz + (along ? 0 : o), nx, nz, type === 'brick' ? clamp(hgt(5), 5, 9) : hgt(5), type, { shop: R() < 0.6 });
      }
    }
    if (spawnCorner) { buildings.length = mark[0]; caps.length = mark[1]; treeSpots.length = mark[2]; }
  }

  // facade variants, trim colours and rooftop / wall props (env.js), plus this level's sky
  decorateCity(buildings, level, { addCap, topCell, CS, ST, schemes: T.schemes });
  world.setLevel(level, cityHalf, plan);
  life.setLevel(level, { cityHalf, CELL, buildings, layout: plan });
  citizens.setLevel({ plan, cityHalf, CELL });
  extras.build(plan);

  // one instanced box per block in the city (never drawn: it holds each block's colour and style), drawn as face lists
  let count = 0;
  for (const b of buildings) { b.base = count; count += b.n; }
  totalCells = buildings.reduce((a, b) => a + b.n0, 0); destroyedCells = 0;
  const geo = unitBox.clone();
  const styleArr = new Float32Array(count);
  blockMesh = new THREE.InstancedMesh(geo, blockMat, count);
  blockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blockMesh.frustumCulled = false;
  buildings.forEach((b, bi) => {
    b.i = bi;
    for (let i = 0; i < b.n; i++) {
      const y = Math.floor(i / (b.nx * b.nz));
      styleArr[b.base + i] = (b.shop && y === 0) ? ST.shop : b.style;
      blockMesh.setColorAt(b.base + i, cellColor(b, i));
    }
  });
  geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(styleArr, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1));
  blockMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  blockMesh.visible = false;
  city.add(blockMesh);
  packFaces();

  // roofs, water tanks, antennas, smokestacks, plus env.js decorations (signs, AC units, awnings, balconies, dishes)
  for (const kind of [...Object.keys(CAP_GEO), ...Object.keys(DECO_GEO)]) {
    const list = caps.filter(c => c.kind === kind);
    const deco = !CAP_GEO[kind];
    const geo = deco ? DECO_GEO[kind] : CAP_GEO[kind];
    const mat = deco ? decoMaterial(kind) : geo.attributes.vfx ? vehicleMaterial() : new THREE.MeshLambertMaterial({ flatShading: kind === 'roof' });
    const mesh = new THREE.InstancedMesh(geo, wobble.wobbly(mat), Math.max(1, list.length));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
    mesh.setMatrixAt(0, ZERO); mesh.setColorAt(0, _c.set(0xffffff));
    list.forEach((c, i) => {
      c.mesh = mesh; c.idx = i;
      _m.compose(c.p, _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, c.rot || 0), c.s); mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, c.color);
    });
    if (deco) finishDecoMesh(kind, mesh, list);
    capMeshes[kind] = mesh; city.add(mesh);
  }

  // trees: pointy ones, plus round ones in the parks and suburbs
  const cones = treeSpots.filter(t => !t[3]), balls = treeSpots.filter(t => t[3]);
  // props.js: layered pines, clumpy round trees, trunks with a root flare
  treeTop = new THREE.InstancedMesh(pineGeo, treeMat, Math.max(cones.length, 1));
  treeBall = new THREE.InstancedMesh(ballTreeGeo, treeMat, Math.max(balls.length, 1));
  treeTrunk = new THREE.InstancedMesh(trunkGeo, treeMat, Math.max(treeSpots.length, 1));
  const BALL_GREENS = [0x5cb85c, 0x6cc24a, 0x4caf50, 0x8bc34a, 0x7cb342];
  let ci = 0, bi = 0;
  treeSpots.forEach(([x, z, s, round], i) => {
    const tr = { x, z, s, alive: true, i, round: !!round, ti: round ? bi++ : ci++ };
    trees.push(tr);
    _m.makeScale(s, s, s).setPosition(x, 0, z);
    (round ? treeBall : treeTop).setMatrixAt(tr.ti, _m); treeTrunk.setMatrixAt(i, _m);
    if (round) treeBall.setColorAt(tr.ti, _c.set(BALL_GREENS[(R() * BALL_GREENS.length) | 0]));
  });
  if (!cones.length) treeTop.setMatrixAt(0, ZERO);
  if (!balls.length) { treeBall.setMatrixAt(0, ZERO); treeBall.setColorAt(0, _c.set(0xffffff)); }
  if (!treeSpots.length) treeTrunk.setMatrixAt(0, ZERO);
  for (const m of [treeTop, treeBall, treeTrunk]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); city.add(m); }
}

function cellColor(b, i) {
  const f = b.flags[i];
  if (f & 1) return _c.copy(ICE);
  const y = Math.floor(i / (b.nx * b.nz));
  if (!trimColor(b, i % b.nx, y, Math.floor(i / b.nx) % b.nz, _c)) _c.copy(b.color);
  if (y % 2) _c.offsetHSL(0, 0, -0.02);
  if (f & 2) _c.multiplyScalar(0.3);
  if (b.dark) _c.multiplyScalar(0.55);
  return _c;
}
// ---------------------------------------------------------------- block faces
// Blocks are drawn face by face: six instanced quads (+x, -x, +y, -y, +z, -z), one per face that looks onto open
// air, so the walls between neighbouring blocks cost nothing. blockMesh (one box per block) is never drawn: it
// keeps each block's colour and style, and the face lists copy them. Each building owns a slice of every face
// list with a little spare room; a damaged building rewrites only its own slices, a slice that outgrows its room
// moves to the end of the list, and the lists are repacked only when they run out of room.
const FACE_GEOS = [0, 1, 2, 3, 4, 5].map(f => { // BoxGeometry order: +x, -x, +y, -y, +z, -z; 4 vertices and 6 indices each
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = unitBox.attributes[k]; g.setAttribute(k, new THREE.Float32BufferAttribute(a.array.slice(f * 4 * a.itemSize, (f + 1) * 4 * a.itemSize), a.itemSize)); }
  g.setIndex(Array.from(unitBox.index.array.slice(f * 6, f * 6 + 6), v => v - f * 4));
  return g;
});
let faceBufs = []; // per direction: { mesh, cap, end, M, C, S, Sd }
let faceTmp = FACE_GEOS.map(() => new Int32Array(1024));
const faceN = new Int32Array(6);
function exposedFaces(b) { // cell indices of b's open faces, per direction, into faceTmp / faceN
  const { nx, ny, nz, n, alive: A } = b, L = nx * nz;
  if (faceTmp[0].length < n) faceTmp = faceTmp.map(() => new Int32Array(n));
  const [T0, T1, T2, T3, T4, T5] = faceTmp;
  let n0 = 0, n1 = 0, n2 = 0, n3 = 0, n4 = 0, n5 = 0;
  if (b.aliveCount > 0) for (let i = 0; i < n; i++) {
    if (!A[i]) continue;
    const x = i % nx, z = ((i / nx) | 0) % nz, y = (i / L) | 0;
    if (x === nx - 1 || !A[i + 1]) T0[n0++] = i;
    if (x === 0 || !A[i - 1]) T1[n1++] = i;
    if (y === ny - 1 || !A[i + L]) T2[n2++] = i;
    if (y > 0 && !A[i - L]) T3[n3++] = i; // the ground hides the bottom layer's undersides
    if (z === nz - 1 || !A[i + nx]) T4[n4++] = i;
    if (z === 0 || !A[i - nx]) T5[n5++] = i;
  }
  faceN[0] = n0; faceN[1] = n1; faceN[2] = n2; faceN[3] = n3; faceN[4] = n4; faceN[5] = n5;
}
function makeFaceBuf(f, cap) {
  const g = FACE_GEOS[f].clone();
  const S = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
  const Sd = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aStyle', S); g.setAttribute('aSeed', Sd);
  const mesh = new THREE.InstancedMesh(g, faceMat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.array.fill(0);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0;
  city.add(mesh);
  return { mesh, cap, end: 0, M: mesh.instanceMatrix.array, C: mesh.instanceColor.array, S: S.array, Sd: Sd.array };
}
// Lay every building's slices out afresh (new city, or a face list ran out of room).
function packFaces() {
  const need = [0, 0, 0, 0, 0, 0];
  for (const b of buildings) {
    exposedFaces(b);
    b.fo = b.fo || new Int32Array(6); b.fc = b.fc || new Int32Array(6); b.fn = b.fn || new Int32Array(6);
    for (let f = 0; f < 6; f++) { const c = faceN[f]; b.fc[f] = c ? c + (c >> 3) + 2 : 0; b.fo[f] = need[f]; b.fn[f] = 0; need[f] += b.fc[f]; }
  }
  for (let f = 0; f < 6; f++) {
    const want = need[f] + Math.max(1024, need[f] >> 1); // free room at the end for slices that outgrow theirs
    let F = faceBufs[f];
    if (!F || F.cap < need[f] + Math.max(512, need[f] >> 2)) {
      if (F) { city.remove(F.mesh); F.mesh.dispose(); F.mesh.geometry.dispose(); }
      F = faceBufs[f] = makeFaceBuf(f, want);
    } else F.M.fill(0, 0, F.end * 16);
    F.end = need[f];
  }
  for (const b of buildings) writeFaces(b, true);
  for (const F of faceBufs) {
    const span = Math.max(F.end, F.mesh.count); // everything drawn before or after the repack
    F.mesh.count = F.end;
    // an explicit range, not "no ranges = whole buffer": ranges added later before the upload would shrink that to just themselves
    for (const a of [F.mesh.instanceMatrix, F.mesh.instanceColor, F.mesh.geometry.attributes.aStyle, F.mesh.geometry.attributes.aSeed]) { a.addUpdateRange(0, span * a.itemSize); a.needsUpdate = true; }
  }
}
// Rewrite building b's face slices. Returns true if that needed a full repack (which rewrote everything).
function writeFaces(b, packing = false) {
  exposedFaces(b);
  const cols = blockMesh.instanceColor.array, sty = blockMesh.geometry.attributes.aStyle.array;
  for (let f = 0; f < 6; f++) {
    const F = faceBufs[f], n = faceN[f], T = faceTmp[f], M = F.M, C = F.C, S = F.S, Sd = F.Sd;
    let o = b.fo[f], old = b.fn[f];
    if (n > b.fc[f]) { // outgrew its slice: clear it and take a roomier one at the end
      const cap = n + (n >> 1) + 8;
      if (F.end + cap > F.cap) { packFaces(); return true; }
      if (old) { M.fill(0, o * 16, (o + old) * 16); F.mesh.instanceMatrix.addUpdateRange(o * 16, old * 16); }
      o = b.fo[f] = F.end; b.fc[f] = cap; old = 0; F.end += cap; F.mesh.count = F.end;
    }
    for (let k = 0; k < n; k++) {
      const i = T[k], j = b.base + i, s = o + k, m = s * 16;
      const x = i % b.nx, z = ((i / b.nx) | 0) % b.nz, y = (i / (b.nx * b.nz)) | 0;
      M[m] = CS; M[m + 1] = 0; M[m + 2] = 0; M[m + 3] = 0; M[m + 4] = 0; M[m + 5] = CS; M[m + 6] = 0; M[m + 7] = 0;
      M[m + 8] = 0; M[m + 9] = 0; M[m + 10] = CS; M[m + 11] = 0;
      M[m + 12] = b.x0 + (x + 0.5) * CS; M[m + 13] = y * CS; M[m + 14] = b.z0 + (z + 0.5) * CS; M[m + 15] = 1;
      C[s * 3] = cols[j * 3]; C[s * 3 + 1] = cols[j * 3 + 1]; C[s * 3 + 2] = cols[j * 3 + 2];
      S[s] = sty[j]; Sd[s] = j;
    }
    if (old > n) M.fill(0, (o + n) * 16, (o + old) * 16);
    b.fn[f] = n;
    if (packing) continue;
    const span = Math.max(n, old);
    if (span) F.mesh.instanceMatrix.addUpdateRange(o * 16, span * 16);
    if (n) {
      F.mesh.instanceColor.addUpdateRange(o * 3, n * 3);
      F.mesh.geometry.attributes.aStyle.addUpdateRange(o, n);
      F.mesh.geometry.attributes.aSeed.addUpdateRange(o, n);
    }
  }
  return false;
}
// Colour-only change (fire, ice, scorch, laser glow): copy b's block colours into its face slices.
function writeFaceColors(b) {
  const cols = blockMesh.instanceColor.array;
  for (let f = 0; f < 6; f++) {
    const F = faceBufs[f], o = b.fo[f], n = b.fn[f], C = F.C, Sd = F.Sd;
    if (!n) continue;
    for (let s = o; s < o + n; s++) { const j = Sd[s] * 3; C[s * 3] = cols[j]; C[s * 3 + 1] = cols[j + 1]; C[s * 3 + 2] = cols[j + 2]; }
    F.mesh.instanceColor.addUpdateRange(o * 3, n * 3);
  }
}
function flushCity() {
  if (!blockMesh) return;
  if (!dirtyM.size && !dirtyC.size) return;
  // (update ranges pile up until the next upload, which uploads and clears them)
  let full = false;
  for (const b of dirtyM) if (writeFaces(b)) { full = true; break; } // a repack rewrote everything
  if (!full) for (const b of dirtyC) if (!dirtyM.has(b)) writeFaceColors(b);
  for (const F of faceBufs) for (const a of [F.mesh.instanceMatrix, F.mesh.instanceColor, F.mesh.geometry.attributes.aStyle, F.mesh.geometry.attributes.aSeed]) if (a.updateRanges.length) a.needsUpdate = true;
  dirtyM.clear(); dirtyC.clear();
}
function cellCenter(b, i, out) {
  const x = i % b.nx, z = Math.floor(i / b.nx) % b.nz, y = Math.floor(i / (b.nx * b.nz));
  return out.set(b.x0 + (x + 0.5) * CS, (y + 0.5) * CS, b.z0 + (z + 0.5) * CS);
}
function bHeight(b) { return b.ny * CS; }
function sphereNearBuilding(b, x, y, z, r) {
  if (b.aliveCount <= 0) return false;
  const dx = Math.max(b.x0 - x, 0, x - (b.x0 + b.nx * CS));
  const dz = Math.max(b.z0 - z, 0, z - (b.z0 + b.nz * CS));
  const dy = Math.max(-y, 0, y - bHeight(b));
  return dx * dx + dy * dy + dz * dz < r * r;
}
function cellAt(b, p) {
  const x = Math.floor((p.x - b.x0) / CS), z = Math.floor((p.z - b.z0) / CS), y = Math.floor(p.y / CS);
  if (x < 0 || z < 0 || y < 0 || x >= b.nx || z >= b.nz || y >= b.ny) return -1;
  const i = (y * b.nz + z) * b.nx + x;
  return b.alive[i] ? i : -1;
}
function hitAt(p) { // building with a block at point p
  for (const b of buildings) {
    if (b.aliveCount <= 0) continue;
    if (p.x < b.x0 || p.z < b.z0 || p.x > b.x0 + b.nx * CS || p.z > b.z0 + b.nz * CS || p.y < 0 || p.y > bHeight(b)) continue;
    if (cellAt(b, p) >= 0) return b;
  }
  return null;
}

// ---------------------------------------------------------------- lasting damage & atmosphere (fx.js)
// burning buildings that spread, ice patches, laser scorch lines, lava puddles, dust + rubble, blackouts, slow-mo topple
const fxEye = v3();
const fx = createFx({
  scene, CS, life,
  buildings: () => buildings, cars: () => cars,
  eye: () => camera.getWorldPosition(fxEye), now: () => performance.now() / 1000,
  cellCenter,
  cellColor: (b, i, out) => out.copy(cellColor(b, i)),
  setCellColor(b, i, col) { blockMesh.setColorAt(b.base + i, col); dirtyC.add(b); },
  restoreCell(b, i) { blockMesh.setColorAt(b.base + i, cellColor(b, i)); dirtyC.add(b); },
  scorchCell(b, i) { if (b.flags[i] & 1) return; b.flags[i] |= 2; blockMesh.setColorAt(b.base + i, cellColor(b, i)); dirtyC.add(b); },
  burnCell(b, i) { // the fire eats a block
    if (!b.alive[i]) return;
    killCell(b, i, _v2.set(rnd(-1, 1), 0.4, rnd(-1, 1)), 0.4);
    dirtyM.add(b); score += 5; checkSupport(b);
  },
  setDark(b, on) { // power's out: darker walls, no lit windows
    b.dark = on;
    const st = blockMesh.geometry.attributes.aStyle;
    for (let i = 0; i < b.n; i++) { st.array[b.base + i] = (st.array[b.base + i] % 16) + (on ? 16 : 0); if (b.alive[i]) blockMesh.setColorAt(b.base + i, cellColor(b, i)); }
    st.needsUpdate = true; dirtyM.add(b); // rewrites the face lists' styles too
  },
  tintCar,
  meltCar(c) {
    c.alive = false; c.stuck = false; c.respawn = rnd(5, 9);
    for (let i = 0; i < 6; i++) streak(c.p.x, 0.03, c.p.z, rnd(-0.8, 0.8), rnd(0.5, 1.4), rnd(-0.8, 0.8), 0.006, 0.03, rnd(0.4, 0.7), 0xff6d00, -4, 0.3);
    sfx.blorp(); addScore(60, c.p.clone().setY(0.15), pick(['MELTED!', 'GLOOP!', 'SIZZLE!'])); goalEvent('cars');
  },
  kickDebris(x, z, r) { // a big impact makes the rubble on the ground hop (world-space shake, the camera stays still)
    const P = debris;
    for (let i = 0; i < P.n; i++) {
      if (P.life[i] <= 0) continue;
      const k = i * 3, d = Math.hypot(P.p[k] - x, P.p[k + 2] - z);
      if (d > r || P.p[k + 1] > P.s[i]) continue;
      P.v[k + 1] = rnd(0.6, 1.3) * (1 - d / r) + 0.2; P.v[k] += rnd(-0.2, 0.2); P.v[k + 2] += rnd(-0.2, 0.2); P.bounced[i] = 1;
      P.life[i] = Math.max(P.life[i], 1.2);
    }
  },
  score: (pts, pos, word) => addScore(pts, pos.clone(), word),
  popup: (text, pos, color, size = 0.4) => popup(text, pos.clone(), size * scale(), color, 1.2),
  banner: (text) => popup(text, camera.getWorldPosition(v3()).addScaledVector(camDir(), 1.1 * scale()), 0.7 * scale(), '#ff9100', 1.8),
  streak: (...a) => streak(...a), flash: (p, color, size, life) => flash(p.clone ? p.clone() : p, color, size * scale(), life),
  shockwave: (...a) => shockwave(...a),
  noise: (...a) => { if (actx) noiseHit(...a); }, tone: (...a) => { if (actx) tone(...a); }, get sfx() { return sfx; },
  buzz: (i, ms) => { for (const h of hands) buzz(h, i, ms); },
  rumble: (name, k) => haptics.play(name, k),
});

// ---------------------------------------------------------------- particles
// Draw a particle pool only up to its last live slot (nothing at all when it's empty), and upload only that much.
// Slots past the drawn count are always zero on the GPU: a slot is uploaded while it lives and on the frame it dies.
function drawUpTo(mesh, hi, upload = true) {
  const n = hi + 1, prev = mesh.count;
  mesh.count = n; mesh.visible = n > 0;
  if (upload && Math.max(n, prev)) { mesh.instanceMatrix.addUpdateRange(0, Math.max(n, prev) * 16); mesh.instanceMatrix.needsUpdate = true; }
}
function makePool(n, geo, mat, styled = false) {
  if (styled) geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(ST.plain), 1));
  if (styled) geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); // lit-window pick per slot
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, ZERO); mesh.setColorAt(i, _c.set(0xffffff)); }
  mesh.count = 0; mesh.visible = false; // drawUpTo() grows it as particles appear
  scene.add(mesh);
  return { mesh, n, next: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), r: new Float32Array(n * 3), w: new Float32Array(n * 3), s: new Float32Array(n), life: new Float32Array(n), max: new Float32Array(n), kind: new Uint8Array(n), bounced: new Uint8Array(n), styled };
}
const debris = makePool(1400, new THREE.BoxGeometry(1, 1, 1), blockMat, true);
const dust = makePool(260, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true }));
const fire = makePool(420, new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
const GRAV = -4.0; // a little floaty, so things look BIG
let styleDirty = false;

// when the picture is already full (last frame near the triangle budget), sparks, flames and dust thin out by half
let crowded = false, thin = 0;
function emit(pool, x, y, z, vx, vy, vz, size, life, color, style = ST.plain, kind = 0, spin = 8) {
  if (crowded && pool !== debris && (thin ^= 1)) return -1; // building chunks always fly
  const i = pool.next; pool.next = (pool.next + 1) % pool.n;
  const k = i * 3;
  pool.p[k] = x; pool.p[k + 1] = y; pool.p[k + 2] = z;
  pool.v[k] = vx; pool.v[k + 1] = vy; pool.v[k + 2] = vz;
  pool.r[k] = spin ? rnd(0, 6) : 0; pool.r[k + 1] = spin ? rnd(0, 6) : 0; pool.r[k + 2] = spin ? rnd(0, 6) : 0;
  pool.w[k] = rnd(-spin, spin); pool.w[k + 1] = rnd(-spin, spin); pool.w[k + 2] = rnd(-spin, spin);
  pool.s[i] = size; pool.life[i] = life; pool.max[i] = life; pool.kind[i] = kind; pool.bounced[i] = 0;
  pool.mesh.setColorAt(i, typeof color === 'number' ? _c.set(color) : color);
  pool.mesh.instanceColor.needsUpdate = true;
  if (pool.styled) { pool.mesh.geometry.attributes.aStyle.array[i] = style; styleDirty = true; }
  return i;
}

function updateDebris(dt) {
  const P = debris; let hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += GRAV * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    const half = P.s[i] * 0.45;
    if (P.p[k + 1] < half) {
      P.p[k + 1] = half;
      const vy = P.v[k + 1];
      if (vy < -0.3) {
        P.v[k + 1] = -vy * 0.3;
        if (!P.bounced[i]) { // a falling chunk breaks loose on impact
          P.bounced[i] = 1;
          const kick = Math.min(-vy, 3) * 0.35;
          P.v[k] += rnd(-kick, kick); P.v[k + 2] += rnd(-kick, kick);
          P.w[k] = rnd(-6, 6); P.w[k + 1] = rnd(-6, 6); P.w[k + 2] = rnd(-6, 6);
        }
      } else P.v[k + 1] = 0;
      P.v[k] *= 0.7; P.v[k + 2] *= 0.7; P.w[k] *= 0.6; P.w[k + 1] *= 0.6; P.w[k + 2] *= 0.6;
    }
    P.r[k] += P.w[k] * dt; P.r[k + 1] += P.w[k + 1] * dt; P.r[k + 2] += P.w[k + 2] * dt;
    const sc = P.s[i] * Math.min(1, P.life[i] / 0.5);
    _q.setFromEuler(_e.set(P.r[k], P.r[k + 1], P.r[k + 2]));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
  if (styleDirty) { P.mesh.geometry.attributes.aStyle.needsUpdate = true; styleDirty = false; }
}
function updateDust(dt) {
  const P = dust; let hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    P.v[k] *= 0.96; P.v[k + 2] *= 0.96;
    const t = 1 - P.life[i] / P.max[i];
    const sc = P.s[i] * (0.5 + t * 1.2) * Math.min(1, P.life[i] / 0.35);
    _q.setFromEuler(_e.set(P.r[k], P.r[k + 1] + t, 0));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
}
const FIRE_A = new THREE.Color(0xfff59d), FIRE_B = new THREE.Color(0xff6d00), FIRE_C = new THREE.Color(0xd50000);
function updateFire(dt) {
  const P = fire;
  let colorDirty = false, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); continue; }
    P.v[k + 1] += 0.8 * dt;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.02) { P.p[k + 1] = 0.02; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.3; }
    const t = 1 - P.life[i] / P.max[i];
    if (P.kind[i] === 0) { // fire gradient; other kinds keep their color
      if (t < 0.4) _c.copy(FIRE_A).lerp(FIRE_B, t / 0.4); else _c.copy(FIRE_B).lerp(FIRE_C, (t - 0.4) / 0.6);
      P.mesh.setColorAt(i, _c); colorDirty = true;
    }
    const sc = P.s[i] * (0.6 + t * 1.4) * Math.min(1, P.life[i] / 0.2);
    _q.setFromEuler(_e.set(P.r[k] + t * 3, P.r[k + 1], 0));
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(sc, sc, sc));
    P.mesh.setMatrixAt(i, _m); hi = i;
  }
  drawUpTo(P.mesh, hi); if (hi < 0) P.next = 0;
  if (colorDirty) P.mesh.instanceColor.needsUpdate = true;
}

// Streaks: fast, stretched-out additive sparks (breath sparks, embers, droplets). One pool for all breaths.
const streaks = makePool(700, new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
const ZAXIS = v3(0, 0, 1);
function streak(x, y, z, vx, vy, vz, width, lenK, life, color, grav = 0, drag = 0) {
  const i = emit(streaks, x, y, z, vx, vy, vz, width, life, color, ST.plain, 0, 0); if (i < 0) return;
  const k = i * 3, c = typeof color === 'number' ? _c.set(color) : color;
  streaks.r[k] = c.r; streaks.r[k + 1] = c.g; streaks.r[k + 2] = c.b;
  streaks.w[k] = lenK; streaks.w[k + 1] = grav; streaks.w[k + 2] = drag;
}
function updateStreaks(dt) {
  const P = streaks; let any = false, hi = -1;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) continue;
    const k = i * 3;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { P.mesh.setMatrixAt(i, ZERO); any = true; continue; }
    const drag = Math.max(0, 1 - P.w[k + 2] * dt);
    P.v[k] *= drag; P.v[k + 1] = P.v[k + 1] * drag + P.w[k + 1] * dt; P.v[k + 2] *= drag;
    P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
    if (P.p[k + 1] < 0.01) { P.p[k + 1] = 0.01; P.v[k + 1] = Math.abs(P.v[k + 1]) * 0.25; P.v[k] *= 0.5; P.v[k + 2] *= 0.5; }
    const f = Math.min(1, P.life[i] / P.max[i] * 1.6);
    const sp = Math.hypot(P.v[k], P.v[k + 1], P.v[k + 2]) || 1e-4;
    _v2.set(P.v[k] / sp, P.v[k + 1] / sp, P.v[k + 2] / sp);
    _q.setFromUnitVectors(ZAXIS, _v2);
    const w = P.s[i] * (0.4 + 0.6 * f);
    _m.compose(_v.set(P.p[k], P.p[k + 1], P.p[k + 2]), _q, _v2.set(w, w, Math.max(w, sp * P.w[k])));
    P.mesh.setMatrixAt(i, _m);
    P.mesh.setColorAt(i, _c.setRGB(P.r[k] * f, P.r[k + 1] * f, P.r[k + 2] * f));
    any = true; hi = i;
  }
  drawUpTo(P.mesh, hi, any); if (hi < 0) P.next = 0;
  if (any) P.mesh.instanceColor.needsUpdate = true;
}
// Soft glow sprites: muzzle flare, impact flashes, lava blob halos
const glowTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const glowMat = (color, opacity = 1) => new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
const flashes = [];
for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(glowMat(0xffffff)); sp.visible = false; scene.add(sp); flashes.push({ sp, life: 0, max: 1, size: 1 }); }
let flashIdx = 0;
function flash(pos, color, size, life = 0.2) {
  const f = flashes[flashIdx]; flashIdx = (flashIdx + 1) % flashes.length;
  f.sp.position.copy(pos); f.sp.material.color.set(color); f.sp.visible = true;
  f.life = f.max = life; f.size = size; f.sp.scale.setScalar(size);
}
function updateFlashes(dt) {
  for (const f of flashes) {
    if (f.life <= 0) continue;
    f.life -= dt;
    if (f.life <= 0) { f.sp.visible = false; continue; }
    const t = f.life / f.max;
    f.sp.material.opacity = t; f.sp.scale.setScalar(f.size * (1.25 - 0.25 * t));
  }
}
const muzzle = new THREE.Sprite(glowMat(0xffffff, 0.9)); muzzle.visible = false; scene.add(muzzle);

function puff(x, y, z, size, n = 4, color = 0xe8e2d6) {
  for (let i = 0; i < n; i++) emit(dust, x + rnd(-size, size), y + rnd(0, size), z + rnd(-size, size), rnd(-0.3, 0.3), rnd(0.1, 0.35), rnd(-0.3, 0.3), size * rnd(0.6, 1.1), rnd(0.8, 1.4), color);
}
function confetti(x, y, z, n = 30, spread = 1.5) {
  const cols = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xd500f9, 0xff9100];
  for (let i = 0; i < n; i++) emit(debris, x, y, z, rnd(-spread, spread), rnd(0.5, spread * 1.6), rnd(-spread, spread), rnd(0.015, 0.03), rnd(1.5, 2.5), pick(cols));
}

// ---------------------------------------------------------------- popups & banners
const popups = [];
for (let i = 0; i < 20; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  sp.renderOrder = 999; sp.visible = false; scene.add(sp);
  popups.push({ sp, life: 0, max: 1, base: 1, rot: 0, spin: 0, kind: null, shards: false });
}
let popIdx = 0;
const POP_CAP = 3; // at most this many comic words at once: the newest wins, the oldest fades out fast
function popup(text, pos, size = 0.3, color = '#ffffff', life = 1.0) {
  if (/^COMBO x\d/.test(text)) { comboPop(text, color); return; }
  const impact = Math.max(0, Math.min(1, (size / scale() - 0.3) / 0.5)); // bigger hits get bolder words
  if (MINOR_WORDS.has(text)) { size *= 0.6; life *= 0.6; } // everyday hit words stay small and quick
  for (;;) {
    let oldest = null, n = 0;
    for (const q of popups) if (q.life > 0 && !q.dying) { n++; if (!oldest || q.max - q.life > oldest.max - oldest.life) oldest = q; }
    if (n < POP_CAP) break;
    oldest.dying = true; oldest.life = Math.min(oldest.life, 0.15);
  }
  const p = popups[popIdx]; popIdx = (popIdx + 1) % popups.length;
  p.kind = kindOf(text); p.shards = false; p.sp.center.set(0.5, 0.5);
  p.sp.material.map = p.kind ? styledTex(text, p.kind, impact, color) : burstTex(text, color); p.sp.material.needsUpdate = true;
  p.sp.position.copy(pos); p.sp.visible = true; p.life = life * 1.25; p.max = p.life; p.base = size * 1.15; p.dying = false;
  p.rot = rnd(-0.28, 0.28); p.spin = rnd(14, 20);
  p.sp.scale.set(0.01, 0.01, 1);
}
const banner = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
banner.renderOrder = 1000; banner.visible = false; scene.add(banner);
const subBanner = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
subBanner.renderOrder = 1000; subBanner.visible = false; scene.add(subBanner);
let bannerLife = 0, bannerAge = 0, bannerText = '';
// one combo counter that updates in place (instead of a new burst for every multiplier)
const comboSp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
comboSp.renderOrder = 999; comboSp.visible = false; scene.add(comboSp);
let comboLife = 0, comboPulse = 0;
function comboPop(text, color) {
  const s = scale();
  if (comboLife <= 0) { // place it to the right of where you're looking; it stays put while the combo runs
    camera.getWorldPosition(_v); camera.getWorldDirection(_v2);
    const right = v3().crossVectors(_v2, v3(0, 1, 0)).normalize();
    comboSp.position.copy(_v).addScaledVector(_v2, 1.2 * s).addScaledVector(right, 0.5 * s); comboSp.position.y += 0.02 * s;
  }
  comboSp.material.map = burstTex(text, color); comboSp.material.needsUpdate = true;
  comboSp.userData.s = s; comboSp.visible = true; comboLife = 1.8; comboPulse = 0;
}
// banners wait their turn instead of replacing each other (e.g. METEOR STORM then THUNDER FISTS in one frame)
const bannerQ = [], BANNER_Q_MAX = 3;
function showBanner(text, color = '#ffd600', sub = '', subColor = '#ffffff', life = 2.8) {
  if (bannerLife <= 0 && !bannerQ.length) { displayBanner(text, color, sub, subColor, life); return; }
  if ((bannerLife > 0 && text === bannerText) || bannerQ.some(q => q[0] === text)) return; // already showing or waiting
  bannerQ.push([text, color, sub, subColor, life]);
  if (bannerQ.length > BANNER_Q_MAX) bannerQ.shift(); // never back up: the newest wins
  bannerLife = Math.min(bannerLife, Math.max(0.4, 1.6 - bannerAge) + 0.4); // the current one gets ~1.6 s, then fades
}
function displayBanner(text, color, sub, subColor, life) {
  const s = scale();
  camera.getWorldPosition(_v); camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
  banner.position.copy(_v).addScaledVector(_v2, 1.6 * s); banner.position.y = _v.y + 0.4 * s; // above the action, not across it
  banner.material.map = textTex(text, color, true); banner.material.needsUpdate = true;
  const k = renderer.xr.isPresenting ? 1 : Math.min(1, camera.aspect * 1.7); // an upright phone sees less to the sides
  banner.scale.set(1.04 * s * k, 0.26 * s * k, 1); banner.visible = true;
  subBanner.visible = !!sub;
  if (sub) {
    subBanner.position.copy(banner.position); subBanner.position.y -= 0.21 * s * k;
    subBanner.material.map = hintTex(sub, subColor); subBanner.material.needsUpdate = true;
    subBanner.scale.set(1.04 * s * k, 0.26 * s * k, 1);
  }
  bannerLife = bannerQ.length ? Math.min(life, 2) : life; bannerAge = 0; bannerText = text;
  banner.material.opacity = 1; subBanner.material.opacity = 1;
}
function clearBanners() { bannerQ.length = 0; bannerLife = 0; bannerText = ''; banner.visible = false; subBanner.visible = false; comboLife = 0; comboSp.visible = false; }
const _pm = {};
function styledPop(p, dt, age, t) {
  const m = popMotion(p.kind, age, t, _pm), sp = p.sp;
  sp.position.y += dt * (age < 0.25 ? 0.05 : 0.32) * m.rise * scale();
  let pop = 1;
  if (m.pop) { const k = Math.min(1, age / 0.45); pop = k >= 1 ? 1 : 1 - Math.cos(k * Math.PI * 3.2) * Math.exp(-k * 5.5); }
  sp.scale.set(p.base * pop * m.sx, p.base * pop * m.sy / 2, 1);
  sp.center.set(0.5 - m.cx, 0.5 + m.cy);
  sp.material.rotation = p.rot * 0.5 + m.rot;
  sp.material.opacity = Math.min(1, p.life / 0.3) * m.op;
  if (p.kind === 'ice' && t > 0.86 && !p.shards) { // the ice word bursts into shards
    p.shards = true; const s = scale(), q = sp.position;
    for (let i = 0; i < 10; i++) emit(debris, q.x + rnd(-0.12, 0.12) * p.base, q.y, q.z + rnd(-0.05, 0.05) * p.base, rnd(-0.8, 0.8) * s, rnd(0.2, 1.0) * s, rnd(-0.8, 0.8) * s, rnd(0.008, 0.016) * s, rnd(0.5, 0.9), i % 2 ? 0xe1f5fe : 0x81d4fa);
  }
}
function updatePopups(dt) {
  for (const p of popups) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; continue; }
    const t = 1 - p.life / p.max;
    const age = p.max - p.life;
    if (p.kind && !p.dying) { styledPop(p, dt, age, t); continue; }
    p.sp.center.set(0.5, 0.5);
    p.sp.position.y += dt * (age < 0.25 ? 0.05 : 0.32) * scale();
    // elastic pop-in, then a gentle squash-and-stretch wobble as it floats up
    const k = Math.min(1, age / 0.45);
    const pop = k >= 1 ? 1 : 1 - Math.cos(k * Math.PI * 3.2) * Math.exp(-k * 5.5);
    const wob = Math.sin(age * p.spin) * 0.07 * (1 - t);
    p.sp.scale.set(p.base * pop * (1 + wob), p.base * pop * (1 - wob) / 2, 1);
    p.sp.material.rotation = p.rot * (1 - t * 0.5) + Math.sin(age * p.spin * 0.6) * 0.05 * (1 - t);
    p.sp.material.opacity = Math.min(1, p.life / 0.3);
  }
  if (bannerLife > 0) {
    bannerLife -= dt; bannerAge += dt;
    const o = Math.min(1, bannerLife / 0.4);
    banner.material.opacity = o; subBanner.material.opacity = o;
    if (bannerLife <= 0) { banner.visible = false; subBanner.visible = false; bannerText = ''; if (bannerQ.length) displayBanner(...bannerQ.shift()); }
  }
  if (comboLife > 0) {
    comboLife -= dt; comboPulse += dt;
    if (comboLife <= 0) comboSp.visible = false;
    const s = comboSp.userData.s || 1, k = Math.min(1, comboPulse / 0.3), pop = 1 + Math.sin(k * Math.PI) * 0.25;
    comboSp.scale.set(0.42 * s * pop, 0.21 * s * pop, 1);
    comboSp.material.opacity = Math.min(1, comboLife / 0.3);
  }
}

// ---------------------------------------------------------------- audio
let actx = null, master = null, noiseBuf = null, distCurve = null;
function initAudio() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = actx.createDynamicsCompressor();
    master = actx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(actx.destination);
    Music.init(actx, comp); // adaptive soundtrack, its own bus
    persona.initAudio(actx, master, (a, secs) => Music.duck(a, secs)); // snorts, happy grunts, victory calls
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    distCurve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; distCurve[i] = Math.tanh(x * 3.5); }
  } catch (e) { actx = null; }
}
function noiseSrc(loop = false) { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
function noiseHit(dur, type, f0, f1, gain, q = 1, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const src = noiseSrc(); src.playbackRate.value = rnd(0.8, 1.2);
  const f = actx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, rnd(0, 1)); src.stop(t + dur + 0.05);
}
function tone(type, f0, f1, dur, gain, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function env(g, t, a, hold, rel, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.001, t + a + hold + rel); return t + a + hold + rel + 0.1; }
let lastCrash = 0, lastCollapse = 0;
// glass shards: little bright pings scattered over a moment, falling in pitch as they land
function tinkle(n, spread, gain = 0.05, delay = 0) {
  if (!actx) return;
  for (let i = 0; i < n; i++) { const f = rnd(2600, 5200), d = delay + Math.pow(Math.random(), 0.7) * spread; tone('sine', f, f * rnd(0.85, 0.97), rnd(0.06, 0.16), gain * rnd(0.5, 1), d); }
  if (n > 3) noiseHit(Math.min(0.6, spread), 'highpass', 6000, 3500, gain * 1.6, 0.7, delay);
}

// Each monster has its own roar.
const ROARS = {
  growl() { // GRONK: deep, rough reptile growl
    const t = actx.currentTime, base = 95;
    const g = actx.createGain(); const end = env(g, t, 0.12, 0.8, 0.7, 0.5);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(1500, t + 0.3); lp.frequency.linearRampToValueAtTime(450, end);
    const ws = actx.createWaveShaper(); ws.curve = distCurve;
    lp.connect(ws); ws.connect(g); g.connect(master);
    for (const det of [0, 7, -5]) {
      const o = actx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 1.1 + det, t); o.frequency.linearRampToValueAtTime(base * 1.4 + det, t + 0.25); o.frequency.exponentialRampToValueAtTime(base * 0.6, end);
      const lfo = actx.createOscillator(); lfo.frequency.value = 11 + det; const lg = actx.createGain(); lg.gain.value = base * 0.08;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end);
      o.connect(lp); o.start(t); o.stop(end);
    }
    noiseHit(1.4, 'bandpass', 900, 400, 0.3);
  },
  screech() { // ZAZZRA: alien screech with a warbling ring-mod shimmer
    const t = actx.currentTime;
    const g = actx.createGain(); const end = env(g, t, 0.05, 0.7, 0.6, 0.32);
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(1200, t); bp.frequency.linearRampToValueAtTime(2600, t + 0.4); bp.frequency.linearRampToValueAtTime(900, end);
    const ring = actx.createGain(); ring.gain.value = 0;
    const carrier = actx.createOscillator(); carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(420, t); carrier.frequency.linearRampToValueAtTime(980, t + 0.3); carrier.frequency.exponentialRampToValueAtTime(260, end);
    const vib = actx.createOscillator(); vib.frequency.value = 23; const vg = actx.createGain(); vg.gain.value = 60; vib.connect(vg); vg.connect(carrier.frequency);
    const mod = actx.createOscillator(); mod.type = 'sine'; mod.frequency.setValueAtTime(330, t); mod.frequency.linearRampToValueAtTime(140, end);
    mod.connect(ring.gain); carrier.connect(ring); ring.connect(bp); bp.connect(g); g.connect(master);
    const dry = actx.createGain(); dry.gain.value = 0.35; carrier.connect(dry); dry.connect(bp);
    for (const o of [carrier, vib, mod]) { o.start(t); o.stop(end); }
    tone('square', 1800, 300, 0.5, 0.06, 0.9);
  },
  howl() { // BLIZZORAK: icy wolf-like howl over a gust of wind
    const t = actx.currentTime;
    const g = actx.createGain(); const end = env(g, t, 0.25, 0.9, 0.8, 0.3);
    const o = actx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.5); o.frequency.setValueAtTime(520, t + 1.0); o.frequency.exponentialRampToValueAtTime(260, end);
    const o2 = actx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(120, t); o2.frequency.exponentialRampToValueAtTime(262, t + 0.5); o2.frequency.exponentialRampToValueAtTime(130, end);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
    const vib = actx.createOscillator(); vib.frequency.value = 5.5; const vg = actx.createGain(); vg.gain.value = 14; vib.connect(vg); vg.connect(o.frequency);
    o.connect(g); o2.connect(lp); lp.connect(g); g.connect(master);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(end); }
    noiseHit(2.0, 'highpass', 900, 4000, 0.25, 0.7);
    [2093, 2637, 3136, 2349].forEach((f, i) => tone('sine', f, f, 0.5, 0.05, 0.4 + i * 0.18));
  },
};
const sfx = {
  crash(power = 1, glassy = false) {
    if (!actx || actx.currentTime - lastCrash < 0.05) return; lastCrash = actx.currentTime;
    noiseHit(0.3 + power * 0.15, 'lowpass', 2400, 300, 0.4 * Math.min(power, 2));
    tone('sine', 120, 40, 0.25, 0.45 * Math.min(power, 1.5));
    noiseHit(0.14 + power * 0.05, 'bandpass', 1300, 500, 0.12 * Math.min(power, 2), 2.5); // concrete crunch
    if (glassy || Math.random() < 0.5) tinkle(glassy ? 3 + Math.round(power * 2) : 2, 0.35, glassy ? 0.05 : 0.03);
  },
  // A building section coming down: the bigger it is, the more layers. size = blocks that fell.
  collapse(size) {
    if (!actx || actx.currentTime - lastCollapse < 0.15) return; lastCollapse = actx.currentTime;
    const k = Math.min(1, size / 160);
    Music.duck(0.6, 1.2 + k);
    tone('sine', 75, 26, 0.8 + k * 0.8, 0.5 + k * 0.4);                 // deep thud
    noiseHit(1.2 + k * 1.4, 'lowpass', 520, 45, 0.55 + k * 0.25);        // rolling rumble
    const crunches = 3 + Math.round(k * 6);                             // concrete crunching apart
    for (let i = 0; i < crunches; i++) noiseHit(rnd(0.12, 0.3), 'bandpass', rnd(900, 1700), rnd(250, 500), rnd(0.18, 0.3) * (1 - i / crunches * 0.5), 2, i * rnd(0.06, 0.14));
    tinkle(5 + Math.round(k * 14), 0.5 + k * 1.1, 0.05, 0.15);          // glass raining down
  },
  creak() { // a steel tower groaning as it starts to go
    if (!actx) return;
    const t = actx.currentTime, end = t + 0.9;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7; bp.frequency.setValueAtTime(380, t); bp.frequency.linearRampToValueAtTime(240, end);
    const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, end);
    bp.connect(g); g.connect(master);
    for (const [f0, f1] of [[118, 72], [173, 101]]) {
      const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, end);
      const lfo = actx.createOscillator(); lfo.frequency.value = rnd(13, 19); const lg = actx.createGain(); lg.gain.value = f0 * 0.06;
      lfo.connect(lg); lg.connect(o.frequency); o.connect(bp); for (const x of [o, lfo]) { x.start(t); x.stop(end + 0.05); }
    }
    noiseHit(0.5, 'bandpass', 700, 300, 0.12, 3, 0.25); // grinding
  },
  rumble() { Music.duck(0.6, 1.2); noiseHit(1.6, 'lowpass', 600, 60, 0.7); tone('sine', 60, 30, 1.2, 0.6); },
  shatter() { if (!actx) return; noiseHit(0.3, 'highpass', 5000, 2500, 0.25); [2500, 3200, 4100].forEach((f, i) => tone('sine', f * rnd(0.9, 1.1), f, 0.25, 0.05, i * 0.04)); },
  boom() { Music.duck(0.5, 1.0); noiseHit(1.3, 'lowpass', 900, 60, 0.9); tone('sine', 70, 28, 1.0, 0.9); },
  step() { tone('sine', 70, 35, 0.18, 0.5); noiseHit(0.12, 'lowpass', 400, 100, 0.2); },
  pop() { tone('sine', 500, 1300, 0.12, 0.3); },
  blorp() { tone('sine', 180, 60, 0.25, 0.4); noiseHit(0.2, 'lowpass', 800, 200, 0.2); },
  splat() { noiseHit(0.25, 'bandpass', 1400, 400, 0.6, 2); tone('sine', 300, 90, 0.25, 0.3); },
  power() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.16, 0.25, i * 0.07)); },
  fanfare() { [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone('square', f, f, i === 5 ? 0.6 : 0.14, 0.12, [0, 0.12, 0.24, 0.36, 0.56, 0.72][i])); },
  heli() { tone('sawtooth', 300, 60, 0.6, 0.15); noiseHit(0.4, 'bandpass', 2000, 300, 0.3, 3); },
  goal() { [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.22, 0.28, i * 0.09)); tone('sine', 2093, 2093, 0.5, 0.12, 0.36); },
  star(n) { const f = [880, 1109, 1319][n - 1] || 1319; tone('triangle', f, f, 0.35, 0.35); tone('sine', f * 2, f * 2, 0.5, 0.15, 0.05); tone('sine', f * 1.5, f * 1.5, 0.4, 0.1, 0.12); },
  zap() { noiseHit(0.15, 'highpass', 4000, 1500, 0.25); tone('square', 1200, 200, 0.12, 0.08); },
  roar() { if (actx) { Music.duck(0.4, 1.4); ROARS[monster.roar](); } },
};
// continuous breath sound, different per monster
let breathSound = null;
function breathSoundOn(on) {
  if (!actx) return;
  if (on && !breathSound) {
    const g = actx.createGain(); g.gain.value = 0; g.connect(master);
    const nodes = [];
    const add = (n) => { nodes.push(n); n.start(); return n; };
    const kind = monster.breath;
    if (kind === 'fire') {
      const s = add(noiseSrc(true)); const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; s.connect(f); f.connect(g);
    } else if (kind === 'ice') {
      const s = add(noiseSrc(true)); const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; s.connect(f); f.connect(g);
      const o = add(actx.createOscillator()); o.frequency.value = 1760; const og = actx.createGain(); og.gain.value = 0.12; o.connect(og); og.connect(g);
    } else { // laser
      const o = add(actx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = 210;
      const o2 = add(actx.createOscillator()); o2.type = 'square'; o2.frequency.value = 316;
      const lfo = add(actx.createOscillator()); lfo.frequency.value = 28; const lg = actx.createGain(); lg.gain.value = 40; lfo.connect(lg); lg.connect(o.frequency);
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; o.connect(f); o2.connect(f);
      const fg = actx.createGain(); fg.gain.value = 0.35; f.connect(fg); fg.connect(g);
    }
    g.gain.setTargetAtTime(kind === 'laser' ? 0.25 : 0.35, actx.currentTime, 0.04);
    breathSound = { g, nodes };
  } else if (!on && breathSound) {
    const b = breathSound; breathSound = null;
    b.g.gain.setTargetAtTime(0, actx.currentTime, 0.05);
    setTimeout(() => { for (const n of b.nodes) try { n.stop(); } catch (e) {} b.g.disconnect(); }, 400);
  }
}

// ---------------------------------------------------------------- monster body: claws, feet, tail
function lambert(color, emissive) { const m = new THREE.MeshLambertMaterial({ color, flatShading: true }); if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 0.9; } return m; }
// your monster's body (belly, legs, feet, tail) lives in monster.js; it walks with planted feet
const rig = new MonsterRig(scene), body = rig.root;
const bodyShadow = createBodyShadow(scene, rig); // your monster's shadow on the city (bodyshadow.js)
const showcase = new Showcase();         // your monster on a pedestal next to the menu
// the menu monster wears your Trophy Room colours and hat
// Monster Level Ups (levelup.js): smashing fills an XP bar; each level adds a power and bigger claws
const lvl = createLevelUp(scene, { onLevel: levelUp });
Trophies.level = () => lvl.level; // Trophy Room unlocks come with monster levels
// Kaiju King (level 10): gold armour and talons on the hands, on top of any Trophy Room colours
const handDress = (m) => { const d = Trophies.dress(m); return lvl.level >= 10 ? { ...d, king: true, claw: KING_TALON } : d; };
let menuLevelTag = null;                   // set once the menu is built: adds the level to the stage name tag
function showcaseBuild(m, pop) { if (pop) showcase.pick(handDress(m)); else showcase.build(handDress(m)); wearHat(showcase.rig.head); menuLevelTag?.(); }
showcaseBuild(monster);
// personality: blinks, snorts, fidgets and a victory pose for each monster (personality.js)
const persona = createPersonality({ scene, camera, dress: (m) => Trophies.dress(m), wearHat });
showcase.onSnort = (m) => persona.snortSound(m);
const armSwing = new ArmSwing();         // VR: pump your arms to walk
rig.onStep = (p, i, strength) => {
  if (state === 'menu') return;
  sfx.step(); haptics.all(0.07 + strength * 0.08, 22); // a soft thud in the claws with each step
  puff(p.x, 0.02, p.z, 0.05 * scale() * (0.7 + strength * 0.6), 3);
};
const hands = [];
const haptics = createHaptics(hands); // controller rumble (haptics.js)
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i);
  dolly.add(grip);
  const h = { i, grip, src: null, side: i ? 'left' : 'right', xrClaw: null, deskClaw: null, local: v3(), prevLocal: v3(), vel: v3(), world: v3(), speed: 0, ready: false, btn: [], punch: -1, downT: -10 };
  grip.addEventListener('connected', (e) => { h.src = e.data; h.side = e.data.handedness || h.side; h.ready = true; rebuildMonster(); });
  grip.addEventListener('disconnected', () => { h.src = null; h.ready = false; });
  hands.push(h);
}
const deskRig = new THREE.Group(); camera.add(deskRig);

function freeClaw(claw) {
  wrist?.removeFromParent(); // the watch moves on to the new claw (loop puts it back)
  claw.removeFromParent();
  claw.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); claw.userData.glow.material.dispose();
}
function rebuildMonster() {
  for (const h of hands) {
    if (h.xrClaw) freeClaw(h.xrClaw);
    if (h.deskClaw) freeClaw(h.deskClaw);
    const left = h.side === 'left';
    h.xrClaw = makeClaw(handDress(monster), left); h.grip.add(h.xrClaw);
    h.deskClaw = makeClaw(handDress(monster), left); deskRig.add(h.deskClaw);
    h.deskClaw.position.set(left ? -0.2 : 0.2, -0.2, -0.38);
    h.deskClaw.rotation.set(0.15, left ? -0.25 : 0.25, 0);
  }
  rig.build(Trophies.dress(monster));
  breathSoundOn(false);
}
rebuildMonster();
const trails = [new ClawTrail(scene), new ClawTrail(scene)]; // Trophy Room claw trails, one per hand
function levelUp(L, perk) {
  const s = scale(), c = camera.getWorldPosition(v3());
  lvl.celebrate(c.x, dolly.position.y, c.z, s);
  showBanner(`⬆ MONSTER LEVEL ${L}! ⬆`, '#ffd600', perk ? `${perk.icon} ${perk.name}! ${perk.text}` : '', '#ffffff', 3.6);
  sfx.fanfare(); Music.stinger('level');
  healPlayer(MAX_HP); // a level up heals you all the way
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; confetti(c.x + Math.cos(a) * 0.5 * s, c.y + 0.2 * s, c.z + Math.sin(a) * 0.5 * s, 14, 0.9); }
  for (const h of hands) if (h.active) flash(h.world, 0xffd600, 0.35 * s, 0.5);
  haptics.play('levelup');
  const got = Trophies.gainedAt(L); // this level's Trophy Room unlock, put on right away
  if (L === 10 || got.length) { rebuildMonster(); showcaseBuild(monster); } // Kaiju King: the claws turn gold right now
  for (const u of got) showBanner('🏆 NEW TROPHY! 🏆', '#ffd600', `${u.icon} ${u.name}! You're wearing it now!`, '#ffffff', 3.2);
}

// goo overlay (camera-locked): sticky green goo dripping around the edges of your view, centre stays clear
const splatTex = canvasTex(512, 512, (g) => {
  const blob = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const paint = (col, grow) => {
    g.fillStyle = col;
    for (let x = 0; x < 512; x += 22) { // drips hanging from the top edge
      const len = 70 + rnd(10, 90) * (Math.abs(x - 256) > 120 ? 1.3 : 0.5);
      g.fillRect(x - 8 - grow, 0, 16 + grow * 2, len); blob(x, len, 11 + grow);
    }
    for (let i = 0; i < 22; i++) { // gobs around the edges
      const a = rnd(0, Math.PI * 2), r = rnd(185, 240);
      blob(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, rnd(22, 46) + grow);
    }
  };
  paint('#1b5e20', 5); paint('#76ff03', 0);
  g.fillStyle = 'rgba(255,255,255,0.6)'; // shiny highlights
  for (let i = 0; i < 26; i++) { const a = rnd(0, Math.PI * 2), r = rnd(180, 235); blob(256 + Math.cos(a) * r - 6, 256 + Math.sin(a) * r - 8, rnd(4, 10)); }
});
const splat = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: splatTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
splat.position.z = -0.22; splat.renderOrder = 998; splat.visible = false; camera.add(splat);
let splatT = 0;
// GOO: helicopters shoot sticky goo. It slows your walking and your swings until you shake it off
// (wave your claws hard, punch, or roar), and it slowly wears off on its own.
let goo = 0, gooMsgT = 0;
const GOO_GREEN = new THREE.Color(0x76ff03);
const gooMat = new THREE.MeshLambertMaterial({ color: 0x64dd17, emissive: 0x1b5e20 });
const gooSlow = () => 1 - goo * 0.6;    // walking speed multiplier
const gooWeak = () => 1 - goo * 0.45;   // smash size multiplier
function gooClaw(claw) {                // sticky blobs stuck to a claw, grown/shrunk by the goo level
  if (!claw.userData.goo) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.028, 1), gooMat); m.position.set(rnd(-0.04, 0.04), rnd(-0.01, 0.04), rnd(-0.1, 0.02)); m.scale.set(1, 0.7, 1.2); g.add(m); }
    claw.add(g); claw.userData.goo = g;
  }
  const g = claw.userData.goo; g.visible = goo > 0.02; g.scale.setScalar(Math.max(0.01, goo));
}
function addGoo(amt) {
  if (SANDBOX) return;
  const was = goo; goo = Math.min(1, goo + amt);
  if (was < 0.3 && goo >= 0.3 && gooMsgT <= 0) {
    gooMsgT = 4;
    const c = camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.9 * scale()); c.y -= 0.05 * scale();
    popup(mode === 'desk' ? 'GOOPED! PUNCH IT OFF!' : 'GOOPED! SHAKE IT OFF!', c, 0.55 * scale(), '#76ff03', 1.6);
  }
}
// ---------------------------------------------------------------- health
// Each monster has its own health (0..100). Cannon shots and boss hits hurt. At 0 that monster is
// KNOCKED OUT for the rest of this city and you switch to one of the others. Beat the city and
// everyone comes back. If all three get knocked out, the city starts over with everyone healed.
const MAX_HP = 100;
const hp = {};
const knockedOut = new Set();
let hurtFlash = 0, invuln = 0, koT = 0, heartT = 0, hpShown = 100;
const healthOf = () => hp[monster.id] ?? MAX_HP;
const hurtTex = canvasTex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 70, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(0.6, 'rgba(255,23,68,0.55)'); gr.addColorStop(1, 'rgba(183,0,30,0.95)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});
const hurtOverlay = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: hurtTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
hurtOverlay.position.z = -0.21; hurtOverlay.renderOrder = 997; hurtOverlay.visible = false; camera.add(hurtOverlay);
// dizzy stars spin around your head while knocked out
const dizzy = new THREE.Group(); dizzy.position.set(0, 0.09, -0.35); dizzy.visible = false; camera.add(dizzy);
for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('⭐'), transparent: true, depthTest: false })); sp.renderOrder = 999; sp.scale.setScalar(0.045); dizzy.add(sp); }
function resetHealth() { for (const m of MONSTERS) hp[m.id] = MAX_HP; knockedOut.clear(); koT = 0; invuln = 0; hurtFlash = 0; dizzy.visible = false; syncMonsterCards(); }
function syncMonsterCards() { [...monBox.children].forEach((c, i) => c.classList.toggle('ko', knockedOut.has(MONSTERS[i].id))); }
function hurtPlayer(amount, pos, word) {
  if (SANDBOX || state !== 'play' || koT > 0 || amount <= 0) return;
  const big = amount >= 3;
  if (big && invuln > 0) return;
  hp[monster.id] = Math.max(0, healthOf() - amount * lvl.mods.hurt);
  hurtFlash = Math.max(hurtFlash, big ? 0.8 : 0.35);
  if (big) {
    invuln = 0.6; combo = 0; lastMult = 1;
    tone('sine', 140, 50, 0.3, 0.45); noiseHit(0.2, 'lowpass', 700, 150, 0.35);
    if (word) { const c = pos ? pos.clone() : camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.8 * scale()); popup(word, c, 0.45 * scale(), '#ff1744', 1.0); }
    for (const h of hands) buzz(h, 1, 160);
  }
  if (healthOf() <= 0) knockOut();
}
function healPlayer(amount) {
  if (koT > 0) return;
  hp[monster.id] = Math.min(MAX_HP, healthOf() + amount);
}
function knockOut() {
  knockedOut.add(monster.id); syncMonsterCards();
  koT = 3.2; breathSoundOn(false);
  const left = MONSTERS.filter(m => !knockedOut.has(m.id));
  showBanner(`${monster.name} KNOCKED OUT!`, '#ff1744', left.length ? 'A buddy is coming to help!' : 'Everyone is tired out...', '#ffffff', 3);
  tone('triangle', 600, 150, 0.9, 0.3); tone('sine', 300, 80, 1.2, 0.3, 0.2);
  Music.duck(0.4, 2);
  haptics.play('ko');
}
function updateHealth(dt, t) {
  invuln -= dt; hurtFlash = Math.max(0, hurtFlash - dt * 1.4);
  const hpv = healthOf(); hpShown += (hpv - hpShown) * Math.min(1, dt * 6);
  const low = state === 'play' && hpv > 0 && hpv < 30;
  if (low) { heartT -= dt; if (heartT <= 0) { heartT = 0.9; tone('sine', 70, 50, 0.12, 0.35); tone('sine', 70, 50, 0.12, 0.3, 0.18); } }
  const o = Math.max(hurtFlash, low ? 0.25 + Math.sin(t * 7) * 0.12 : 0, koT > 0 ? 0.6 : 0);
  hurtOverlay.visible = o > 0.01; hurtOverlay.material.opacity = Math.min(0.9, o);
  dizzy.visible = koT > 0;
  if (koT > 0) {
    dizzy.children.forEach((sp, i) => { const a = t * 3 + i * 1.2566; sp.position.set(Math.cos(a) * 0.09, Math.sin(t * 5 + i) * 0.01, Math.sin(a) * 0.04); });
    koT -= dt;
    if (koT <= 0) {
      dizzy.visible = false;
      const next = MONSTERS.map((m, i) => MONSTERS[(MONSTERS.indexOf(monster) + 1 + i) % MONSTERS.length]).find(m => !knockedOut.has(m.id));
      if (next) { switchCD = 0; switchMonster(0, next); invuln = 2; }
      else if (boss.active && !boss.beaten) { // all three knocked out in a boss fight: the same mech comes back for a rematch
        resetHealth(); startBoss(boss.M);
        showBanner('TRY AGAIN!', '#ffd600', 'Everyone is rested and ready!', '#ffffff', 3);
      } else { // all three knocked out: try this city again, everyone healed
        startLevel(level); state = 'play';
        showBanner('TRY AGAIN!', '#ffd600', 'Everyone is rested and ready!', '#ffffff', 3);
      }
    }
  }
}
const HEAL_GEO = new THREE.IcosahedronGeometry(0.1, 2), HEAL_RING = new THREE.TorusGeometry(0.13, 0.009, 6, 24);
function spawnHealthOrb(at) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(HEAL_GEO, new THREE.MeshBasicMaterial({ color: 0x00e676, transparent: true, opacity: 0.5, depthWrite: false })));
  const ring = new THREE.Mesh(HEAL_RING, new THREE.MeshBasicMaterial({ color: 0xffffff })); g.add(ring);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('❤️'), transparent: true, depthWrite: false })); icon.scale.set(0.13, 0.13, 1); g.add(icon);
  const halo = new THREE.Sprite(glowMat(0x00e676, 0.6)); halo.scale.setScalar(0.4); g.add(halo);
  const s = scale();
  g.position.set(at.x, 0.55 * s, at.z); g.scale.setScalar(s);
  g.userData = { key: 'heal', ring, t: 0, baseY: g.position.y, life: 40 };
  scene.add(g); orbs.push(g);
  tone('sine', 900, 1500, 0.25, 0.1);
}
// a little lightning marker over each power plant when you're hurt, so you know where to go
const plantMarks = [];
function updatePlantMarks(t) {
  const want = healthOf() < 70 && state === 'play';
  const plants = want ? buildings.filter(b => b.plant && !b.plantDone) : [];
  while (plantMarks.length < plants.length) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('⚡'), transparent: true, depthWrite: false })); scene.add(sp); plantMarks.push(sp); }
  plantMarks.forEach((sp, i) => {
    const b = plants[i]; sp.visible = !!b; if (!b) return;
    sp.position.set(b.x + LOT * 0.1, 0.95 + Math.sin(t * 3 + i) * 0.05, b.z); sp.scale.setScalar(0.22 * Math.max(1, scale()));
  });
}

function shakeGoo(amt, from) {
  if (goo <= 0) return;
  goo = Math.max(0, goo - amt);
  if (from) for (let i = 0; i < 3; i++) streak(from.x, from.y, from.z, rnd(-1.2, 1.2), rnd(0, 1.2), rnd(-1.2, 1.2), 0.01 * scale(), 0.02, rnd(0.5, 0.9), GOO_GREEN, -4, 0.5);
  if (goo === 0) {
    const c = camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.9 * scale());
    popup('SHOOK IT OFF!', c, 0.5 * scale(), '#ffea00', 1.2); sfx.pop();
  }
}

// laser beam (Zazzra)
const beam = new THREE.Group(); beam.visible = false; scene.add(beam);
const beamLayers = [];
{
  // A white-hot core inside soft glowing shells. Each shell fades toward its edges (view-angle falloff)
  // and has energy bands racing along it, so the beam looks thick and alive from any angle.
  const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const layer = (radius, color, pow, opacity, bands, normal = false) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uPow: { value: pow }, uOpacity: { value: opacity }, uTime: { value: 0 }, uLen: { value: 1 }, uBands: { value: bands } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vZ;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vZ = position.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uPow, uOpacity, uTime, uLen, uBands; varying vec3 vN; varying vec3 vV; varying float vZ;
        void main() {
          float f = pow(abs(dot(normalize(vN), normalize(vV))), uPow);
          float d = vZ * uLen;
          float band = 1.0 - uBands + uBands * (0.55 + 0.45 * sin(d * 38.0 - uTime * 55.0) * sin(d * 11.0 - uTime * 23.0));
          float tip = smoothstep(0.0, 0.04, d) * smoothstep(0.0, 0.08, uLen - d);
          float a = f * uOpacity * band * tip;
          gl_FragColor = ${normal ? 'vec4(uColor, a)' : 'vec4(uColor * a, a)'};
        }`,
      transparent: true, blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat); m.scale.set(radius, radius, 1); m.frustumCulled = false;
    beam.add(m); beamLayers.push(m);
  };
  layer(6.5, 0xaa00ff, 2.0, 0.5, 0.5, true); // wide purple halo (normal blend so it shows against a bright sky)
  layer(2.6, 0xd500f9, 1.1, 1.0, 0.6);   // hot purple glow
  layer(1.5, 0xf8d8ff, 0.6, 1.0, 0.3);   // lavender rim of the core
  const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff })); core.scale.set(0.85, 0.85, 1); core.frustumCulled = false;
  beam.add(core);
}

// wrist HUD: a chunky cartoon watch on the left wrist. Kept to what matters right now:
// three big bars (health, breath, city) and the one goal you're on. Finish it and the next one slides in.
const wristCanvas = document.createElement('canvas'); wristCanvas.width = 512; wristCanvas.height = 510;
const wristTex = new THREE.CanvasTexture(wristCanvas); wristTex.colorSpace = THREE.SRGBColorSpace; wristTex.anisotropy = 4;
// Floats a little above the forearm and draws on top of it, so the chunky arm and its spikes never cut through the screen.
const wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.1693), new THREE.MeshBasicMaterial({ map: wristTex, transparent: true, depthTest: false, depthWrite: false }));
wrist.position.set(0, 0.11, 0.13); wrist.rotation.x = -1.0; wrist.renderOrder = 200;
let wristT = 0;
function wristBar(g, x, y, w, h, frac, fill, label, right) {
  g.fillStyle = '#2b2d3a'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
  if (frac > 0.01) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2); g.fill(); }
  g.lineWidth = 6; g.strokeStyle = '#111'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.stroke();
  g.font = `900 ${Math.round(h * 0.58)}px ${COMIC_FONT}`; g.textBaseline = 'middle';
  g.lineWidth = 7; g.strokeStyle = '#111'; g.fillStyle = '#fff';
  g.strokeText(label, x + 20, y + h / 2 + 2); g.fillText(label, x + 20, y + h / 2 + 2);
  if (right) { g.textAlign = 'right'; g.strokeText(right, x + w - 20, y + h / 2 + 2); g.fillText(right, x + w - 20, y + h / 2 + 2); g.textAlign = 'left'; }
}
function drawWrist() {
  const g = wristCanvas.getContext('2d');
  const skin = '#' + new THREE.Color(monster.skin).getHexString();
  g.clearRect(0, 0, 512, 510);
  g.fillStyle = '#151722'; g.beginPath(); g.roundRect(6, 6, 500, 498, 34); g.fill();
  g.lineWidth = 10; g.strokeStyle = skin; g.stroke();
  // health
  const hv = healthOf();
  const hcol = hv > 60 ? '#00e676' : hv > 30 ? '#ffc400' : '#ff1744';
  wristBar(g, 24, 28, 464, 92, hpShown / MAX_HP, koT > 0 ? '#555' : hcol, koT > 0 ? 'KNOCKED OUT' : '❤ HEALTH', '');
  // breath (pulses grey while it recharges; pink with Super Breath)
  const sup = active.super > 0, cool = overheat > 0;
  const bcol = sup ? '#ff4081' : cool ? '#6b6f80' : '#' + new THREE.Color(monster.glow || 0xff7b00).getHexString();
  g.globalAlpha = cool ? 0.6 + 0.4 * Math.abs(Math.sin(performance.now() / 180)) : 1;
  const bname = monster.breathName.split(' ')[0].toUpperCase();
  wristBar(g, 24, 136, 464, 92, sup ? 1 : energy, bcol, cool ? `RECHARGING ${Math.ceil(overheat)}` : sup ? `SUPER ${bname}!` : `${monster.emoji} ${bname}`, '');
  g.globalAlpha = 1;
  // city smashed toward the win target
  const pct = cityFrac();
  wristBar(g, 24, 244, 464, 92, pct, '#ff6d00', '🏙 CITY', `${Math.round(pct * 100)}%`);
  // the one goal you're on
  g.fillStyle = '#232637'; g.beginPath(); g.roundRect(24, 352, 464, 130, 28); g.fill();
  if (boss.active && !boss.beaten) { // a mech fight has one goal
    g.font = `72px ${COMIC_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🤖', 78, 420); g.textAlign = 'left';
    wristGoalText(g, `Beat ${mechOf(boss.M).name}!`, 'Punch its open chest!', '#fff'); wristTex.needsUpdate = true; return;
  }
  const gl = goals.find(x => !x.done);
  const left = goals.filter(x => !x.done).length;
  const dw = daily.wrist(left); // now and then the Daily Challenge takes the goal box (daily.js)
  if (dw) { g.font = `72px ${COMIC_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(dw.icon, 78, 420); g.textAlign = 'left'; wristGoalText(g, dw.text, dw.sub, '#ffb74d'); wristTex.needsUpdate = true; return; }
  drawStarShape(g, 78, 417, 36, gl ? '#3b3f50' : '#ffd600');
  if (!gl) { wristGoalText(g, goals.length ? 'All goals done! Smash the city!' : 'Smash the city!', '', '#ffd600'); }
  else wristGoalText(g, `${gl.icon} ${gl.text}`, goalHint(gl) ? goalHint(gl) : gl.need > 1 ? `${gl.have} of ${gl.need}` : left > 1 ? `${goals.length - left + 1} of ${goals.length} goals` : 'Last goal!', '#fff');
  wristTex.needsUpdate = true;
}
// goal text in the box beside the star: as big as fits, on up to two lines, with a yellow count under it
function wristGoalText(g, text, sub, col) {
  const x = 128, w = 344, top = 360, h = 114;
  let fs = 42, lines;
  for (;;) {
    g.font = `900 ${fs}px ${COMIC_FONT}`; lines = wrapText(g, text, w);
    const total = lines.length * fs * 1.08 + (sub ? fs * 0.95 : 0);
    if ((lines.length <= (sub ? 2 : 3) && total <= h && lines.every(l => g.measureText(l).width <= w)) || fs <= 20) break;
    fs -= 2;
  }
  const lh = fs * 1.08, total = lines.length * lh + (sub ? fs * 0.95 : 0);
  let y = top + (h - total) / 2 + lh / 2 + 2;
  g.textBaseline = 'middle'; g.fillStyle = col;
  for (const l of lines) { g.fillText(l, x, y); y += lh; }
  if (sub) { g.font = `900 ${Math.round(fs * 0.85)}px ${COMIC_FONT}`; g.fillStyle = '#ffd600'; g.fillText(sub, x, y - lh / 2 + fs * 0.5); }
}

// ---------------------------------------------------------------- rampage goals & stars
// Every level has 3 goals: topple the tallest tower (marked by a big floating star) plus two that rotate per level.
const GOAL_POOL = {
  cars: { need: (lv) => 6 + lv * 2, text: (n) => `Stomp ${n} cars`, icon: '🚗' },
  throw: { need: (lv) => Math.min(2 + lv, 6), text: (n) => `Throw ${n} cars into buildings`, icon: '🚌' },
  down: { need: (lv) => 6 + lv * 3, text: (n) => `Knock down ${n} buildings`, icon: '🏢' },
  helis: { need: (lv) => Math.min(1 + lv, 5), text: (n) => `Swat ${n} helicopter${n > 1 ? 's' : ''}`, icon: '🚁' },
  combo: { need: (lv) => Math.min(2 + lv, 6), text: (n) => `Hit a COMBO x${n}`, icon: '💥' },
  orbs: { need: (lv) => 1 + lv, text: (n) => `Grab ${n} power-ups`, icon: '✨' },
  boats: { need: () => life.boats.length, text: () => 'Sink all the boats in the harbor', icon: '⛵' },
  blimp: { need: () => 1, text: () => 'Smash down the blimp', icon: '🎈' },
  train: { need: () => 1, text: () => 'Derail the train', icon: '🚆' },
  ice: { need: (lv) => 20 + lv * 10, text: (n) => `Shatter ${n} frozen blocks`, icon: '🧊' },
  statue: { need: () => 1, text: () => 'Knock over the statue in the town square', icon: '🎩' },
  bridge: { need: () => 3, text: (n) => `Smash ${n} bridges over the river`, icon: '🌉' },
  highway: { need: () => 4, text: (n) => `Wreck ${n} pieces of the highway`, icon: '🛣️' },
  pylon: { need: () => 2, text: (n) => `Topple ${n} power pylons`, icon: '⚡' },
};
// Two goals per city (plus the tower), drawn fresh each level and never the same pair twice in a row.
let lastGoals = [];
const AR_HIDDEN = ['boats']; // City in My Room hides the harbor (life.setAR)
function pickGoals(lv) {
  let ids = Object.keys(GOAL_POOL).filter(id => !lastGoals.includes(id));
  if (mode === 'ar') ids = ids.filter(id => !AR_HIDDEN.includes(id));
  if (lv <= 1) ids = ids.filter(id => id !== 'ice' && id !== 'combo'); // keep city 1 simple
  if (SANDBOX) ids = ids.filter(id => id !== 'helis');
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return (lastGoals = ids.slice(0, 2));
}
const sunkBoats = new Set(); let iceShattered = 0;
function lifeEvent(name, obj) {
  if (name === 'boat') { sunkBoats.add(obj); goalEvent('boats', sunkBoats.size); }
  else goalEvent(name);
}
let goals = [], tallest = null;
// one kind of progress: goals feed the monster level bar (about a sixth of a level each)
const goalBonus = () => Math.round(xpNeed(lvl.level) * 0.16 / 100) * 100;
const towerStar = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (g) => {
  g.translate(64, 66); g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 24 : 56; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#222'; g.stroke(); g.fillStyle = '#ffd600'; g.fill();
}), transparent: true, depthWrite: false }));
towerStar.visible = false; scene.add(towerStar);
function topLayer(b) { for (let i = b.n - 1; i >= 0; i--) if (b.alive[i]) return Math.floor(i / (b.nx * b.nz)); return -1; }
function setupGoals(lv) {
  tallest = null;
  for (const b of buildings) if (b.type !== 'house' && (!tallest || b.ny > tallest.ny || (b.ny === tallest.ny && b.n0 > tallest.n0))) tallest = b;
  const [a, c] = pickGoals(lv); sunkBoats.clear(); iceShattered = 0;
  goals = [{ id: 'tower', need: 1, have: 0, done: false, text: 'Topple the tallest tower', icon: '⭐' }];
  for (const id of [a, c]) goals.push(makeGoal(id, lv));
  towerStar.visible = !!tallest; starT = 0;
}
function makeGoal(id, lv) { const G = GOAL_POOL[id], n = G.need(lv); return { id, need: n, have: 0, done: false, text: G.text(n), icon: G.icon }; }
// a city started on a screen can carry on in City in My Room: swap a goal you couldn't see any more
function swapHiddenGoals() {
  goals.forEach((g, i) => {
    if (g.done || !AR_HIDDEN.includes(g.id)) return;
    const id = Object.keys(GOAL_POOL).find(k => !AR_HIDDEN.includes(k) && k !== 'ice' && !goals.some(x => x.id === k));
    if (id) goals[i] = makeGoal(id, level);
  });
}
// only Blizzorak can freeze things: say so while you're someone else
const ICE_KAIJU = MONSTERS.find(m => m.breath === 'ice');
const goalHint = (g) => g.id === 'ice' && !g.done && monster.breath !== 'ice' ? `Switch to ${titleCase(ICE_KAIJU.name)} ${ICE_KAIJU.emoji}` : '';
function goalDone(id) { const g = goals.find(x => x.id === id); return !g || g.done; }
function goalEvent(id, val) {
  if (state !== 'play') return;
  daily.event(id, val); // the Daily Challenge counts in every city (daily.js)
  const g = goals.find(x => x.id === id); if (!g || g.done) return;
  g.have = val != null ? Math.max(g.have, val) : g.have + 1;
  if (g.have >= g.need) {
    g.have = g.need; g.done = true;
    if (id === 'tower') towerStar.visible = false;
    if (!SANDBOX) lvl.gain(goalBonus()); // a finished goal is a big boost to your monster level
    sfx.goal(); citizens.alarm(2); persona.cheer(monster, scale());
    showBanner('⭐ GOAL! ⭐', '#ffd600', g.text, '#ffffff', 2.6);
    camera.getWorldPosition(camW); confetti(camW.x, camW.y + 0.4 * scale(), camW.z, 30, 1);
  }
}
// Daily Challenge: one goal a day across all cities, with a streak (daily.js)
const daily = createDaily({ onDone: (d) => {
  if (!SANDBOX) lvl.gain(goalBonus() * 2);
  sfx.goal(); citizens.alarm(3); persona.cheer(monster, scale());
  showBanner(d.milestone ? `🔥 ${d.streak} DAY STREAK! 🔥` : '📅 DAILY CHALLENGE! 📅', '#ff9100', d.streak > 1 ? `${d.text} · ${d.streak} days in a row!` : `${d.text} · Come back tomorrow!`, '#ffffff', 3.2);
  camera.getWorldPosition(camW); confetti(camW.x, camW.y + 0.4 * scale(), camW.z, 50, 1);
} });
let starT = 0;
function updateTowerStar(dt, t) {
  if (!towerStar.visible || !tallest) return;
  starT -= dt;
  if (starT <= 0) { starT = 0.4; towerStar.userData.top = (topLayer(tallest) + 1) * CS; }
  const s = Math.max(1, scale());
  towerStar.position.set(tallest.x, (towerStar.userData.top || 1) + 0.22 + Math.sin(t * 3) * 0.04, tallest.z);
  towerStar.scale.setScalar(0.22 * s * (1 + Math.sin(t * 6) * 0.08));
  towerStar.material.rotation = Math.sin(t * 2) * 0.25;
}
// end-of-level star panel: stars pop in one by one
const starCanvas = document.createElement('canvas'); starCanvas.width = 1024; starCanvas.height = 620;
const starTex = new THREE.CanvasTexture(starCanvas); starTex.colorSpace = THREE.SRGBColorSpace;
const starPanel = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthTest: false, depthWrite: false }));
starPanel.renderOrder = 1001; starPanel.visible = false; scene.add(starPanel);
let starReveal = 0, starClock = 0, levelStars = 0;
function drawStarShape(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.lineJoin = 'round'; g.lineWidth = Math.max(4, r * 0.12); g.strokeStyle = '#222'; g.stroke(); g.fillStyle = fill; g.fill();
}
function wrapText(g, txt, maxW) { // split into lines that fit maxW with the current font
  const words = txt.split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
function panelText(g, t, x, y, size, col, align = 'left') {
  g.font = `900 ${size}px ${COMIC_FONT}`; g.textAlign = align; g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#111';
  g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.textAlign = 'left';
}
// end-of-city panel: the goals tick in one by one (each finished one grew your monster), then the level bar
function drawStarPanel() {
  const g = starCanvas.getContext('2d');
  g.clearRect(0, 0, 1024, 620);
  g.fillStyle = 'rgba(20,20,40,0.92)'; g.beginPath(); g.roundRect(10, 10, 1004, 600, 44); g.fill();
  g.lineWidth = 12; g.strokeStyle = '#222'; g.stroke();
  g.textBaseline = 'middle';
  goals.forEach((gl, i) => {
    const y = 62 + i * 70, show = i < starReveal;
    panelText(g, show ? (gl.done ? '✔' : '○') : '•', 50, y, 50, !show ? '#6b6f80' : gl.done ? '#69f0ae' : '#9aa0b4'); // unfinished: grey, never a red cross
    const txt = `${gl.text}${show && !gl.done && gl.need > 1 ? `  ${gl.have}/${gl.need}` : ''}`;
    let fs = 46; g.font = `900 ${fs}px ${COMIC_FONT}`;
    while (g.measureText(txt).width > 640 && fs > 24) { fs -= 2; g.font = `900 ${fs}px ${COMIC_FONT}`; }
    panelText(g, txt, 110, y, fs, show ? (gl.done ? '#fff' : '#9aa0b4') : '#9aa0b4');
    if (show && gl.done) panelText(g, '+ GROW', 974, y, 42, '#ffd600', 'right');
    else if (show) panelText(g, 'KEEP GOING!', 974, y, 34, '#80d8ff', 'right');
  });
  // the one progress bar: monster level
  const L = lvl.level, max = L >= MAX_LEVEL, f = max ? 1 : lvl.frac;
  panelText(g, `${monster.emoji} MONSTER LEVEL ${L}`, 50, 296, 52, '#ffd600');
  g.fillStyle = '#2b2d3a'; g.beginPath(); g.roundRect(50, 338, 924, 74, 37); g.fill();
  if (f > 0.01) { g.fillStyle = '#ffd600'; g.beginPath(); g.roundRect(50, 338, Math.max(74, 924 * f), 74, 37); g.fill(); }
  g.lineWidth = 6; g.strokeStyle = '#111'; g.beginPath(); g.roundRect(50, 338, 924, 74, 37); g.stroke();
  panelText(g, max ? 'MAX!' : `${Math.floor(f * 100)}%`, 512, 377, 44, '#fff', 'center');
  // what the next level brings: its new power and its trophy
  const nx = nextRewards();
  if (nx.length) {
    panelText(g, 'NEXT:', 50, 500, 44, '#9aa0b4');
    let x = 200;
    for (const r of nx) {
      g.font = `900 38px ${COMIC_FONT}`; const w = Math.min(380, g.measureText(r).width + 48);
      g.fillStyle = '#3a2f10'; g.beginPath(); g.roundRect(x, 458, w, 84, 26); g.fill();
      g.lineWidth = 5; g.strokeStyle = '#ffd600'; g.stroke();
      let fs = 38; while (g.measureText(r).width > w - 30 && fs > 22) { fs -= 2; g.font = `900 ${fs}px ${COMIC_FONT}`; }
      panelText(g, r, x + w / 2, 502, fs, '#fff', 'center');
      x += w + 20;
    }
  }
  starTex.needsUpdate = true;
}
// the rewards of the next monster level, as short labels (a power and/or a Trophy Room item)
function nextRewards() {
  if (lvl.level >= MAX_LEVEL) return [];
  const out = [], p = lvl.next(), L = lvl.level + 1;
  if (p) out.push(`${p.icon} ${titleCase(p.name)}`);
  for (const u of UNLOCKS) if (u.level === L && !Trophies.unlocked(u)) out.push(`${u.icon} ${u.name}`);
  return out;
}
function showStars() {
  levelStars = goals.filter(g => g.done).length; starReveal = 0; starClock = 0.9;
  towerStar.visible = false;
  drawStarPanel();
  const s = scale();
  camera.getWorldPosition(_v); camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
  starPanel.position.copy(_v).addScaledVector(_v2, 1.6 * s); starPanel.position.y = _v.y - 0.32 * s;
  starPanel.scale.set(1.15 * s, 1.15 * s * 620 / 1024, 1); starPanel.visible = true;
}
function updateStars(dt) {
  if (!starPanel.visible) return;
  starClock -= dt;
  if (starClock <= 0 && starReveal < 3) {
    starReveal++; starClock = 0.7; drawStarPanel();
    if (goals[starReveal - 1]?.done) sfx.star(Math.min(3, goals.slice(0, starReveal).filter(g => g.done).length)); else sfx.blorp();
  }
}

// ---------------------------------------------------------------- game state
const WIN_PCT = 0.42; // a bit lower since buildings got taller (more blocks per city)
let state = 'menu'; // menu | play | celebrate
let mode = 'desk'; // desk | vr | ar
let level = 1, score = 0, combo = 0, comboT = 0, lastMult = 1, popT = 0, celebrateT = 0;
let energy = 1, overheat = 0;
const COOLDOWN = 5; // seconds to recharge after the breath meter is used up
const active = { super: 0, grow: 0, thunder: 0, meteor: 0 };
let targetScale = BASE_SCALE;
const scale = () => dolly.scale.x;

function addScore(pts, pos, word) {
  combo++; comboT = 2.0;
  if (!SANDBOX && state === 'play') lvl.gain(pts);
  const mult = Math.min(1 + Math.floor(combo / 8), 9);
  score += pts * mult;
  if (mult > lastMult) citizens.alarm(1);
  if (mult > lastMult) { popup(`COMBO x${mult}!`, v3().copy(pos).add(v3(0, 0.28 * scale(), 0)), 0.55 * scale(), '#d500f9', 1.4); goalEvent('combo', mult); }
  lastMult = mult;
  if (word && popT <= 0) { popup(word, pos, 0.38 * scale(), pick(BURST_COLORS), 1.0); popT = 0.25; }
}

// ---------------------------------------------------------------- procedural destruction
const HIT_WORDS = ['SMASH!', 'CRASH!', 'BAM!', 'KABLAM!', 'CRUNCH!', 'POW!', 'WHAM!', 'KRAKOOM!', 'THWACK!', 'KA-POW!', 'BLAMMO!', 'KRUNCH!'];
const BURST_COLORS = ['#ffea00', '#ff9100', '#ff1744', '#2979ff', '#00e676', '#ffffff'];
const tmpC = v3();
function killCell(b, i, dir, power, chunky = true) {
  b.alive[i] = 0; b.aliveCount--; destroyedCells++;
  if (!chunky) return;
  cellCenter(b, i, tmpC);
  const frozen = b.flags[i] & 1;
  const col = cellColor(b, i).clone();
  const style = frozen ? ST.plain : (b.shop && Math.floor(i / (b.nx * b.nz)) === 0 ? ST.shop : b.style);
  emit(debris, tmpC.x, tmpC.y, tmpC.z,
    dir.x * rnd(0.3, 1.2) * power + rnd(-0.5, 0.5), rnd(0.4, 1.5) * Math.min(power, 1.6), dir.z * rnd(0.3, 1.2) * power + rnd(-0.5, 0.5),
    CS * rnd(0.55, 0.85), rnd(2.2, 3.4), col, style);
  if (Math.random() < 0.45) emit(debris, tmpC.x, tmpC.y, tmpC.z, rnd(-0.8, 0.8) + dir.x * power, rnd(0.3, 1.4), rnd(-0.8, 0.8) + dir.z * power, CS * rnd(0.2, 0.35), rnd(1.6, 2.6), frozen ? ICE : 0x9e9e9e);
}
// Ice chain: hitting a frozen block shatters every frozen block connected to it, all at once.
const iceSeeds = [];
function shatterIce(b, dir, power) {
  const { nx, nz, ny, alive, flags } = b, layer = nx * nz;
  const stack = iceSeeds.splice(0), out = [];
  const tryN = (j) => { if (alive[j] === 1 && (flags[j] & 1)) { alive[j] = 2; stack.push(j); } }; // 2 = queued
  while (stack.length) {
    const i = stack.pop();
    if (alive[i] === 2) out.push(i);
    const x = i % nx, z = Math.floor(i / nx) % nz, y = Math.floor(i / layer);
    if (x > 0) tryN(i - 1); if (x < nx - 1) tryN(i + 1);
    if (z > 0) tryN(i - nx); if (z < nz - 1) tryN(i + nx);
    if (y > 0) tryN(i - layer); if (y < ny - 1) tryN(i + layer);
  }
  if (!out.length) return 0;
  const every = Math.max(1, Math.ceil(out.length / 90)); // keep the debris burst affordable on Quest
  out.forEach((i, k) => {
    killCell(b, i, v3(dir.x + rnd(-0.6, 0.6), 0, dir.z + rnd(-0.6, 0.6)), power * rnd(0.6, 1.2), k % every === 0);
    if (k % (every * 3) === 0) { cellCenter(b, i, tmpC); streak(tmpC.x, tmpC.y, tmpC.z, rnd(-1.5, 1.5), rnd(0, 1.6), rnd(-1.5, 1.5), 0.004 * scale(), 0.03, rnd(0.3, 0.6), WHITE, -2, 1); }
  });
  if (out.length > 6) {
    cellCenter(b, out[0], tmpC);
    popup('SHATTER!', tmpC.clone(), 0.32 * scale(), '#b3f5ff', 1.2);
    addScore(3 * out.length, tmpC.clone(), null);
  }
  return out.length;
}
// Remove every block of building b touched by the sphere. Frozen blocks shatter from further away.
function carveBuilding(b, cx, cy, cz, r, dir, power, frozenBonus = 0.08) {
  const R = r + frozenBonus;
  const x0 = Math.max(0, Math.floor((cx - R - b.x0) / CS)), x1 = Math.min(b.nx - 1, Math.floor((cx + R - b.x0) / CS));
  const z0 = Math.max(0, Math.floor((cz - R - b.z0) / CS)), z1 = Math.min(b.nz - 1, Math.floor((cz + R - b.z0) / CS));
  const y0 = Math.max(0, Math.floor((cy - R) / CS)), y1 = Math.min(b.ny - 1, Math.floor((cy + R) / CS));
  let n = 0, ice = 0;
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const i = (y * b.nz + z) * b.nx + x;
    if (!b.alive[i]) continue;
    const bx = b.x0 + x * CS, by = y * CS, bz = b.z0 + z * CS;
    const dx = Math.max(bx - cx, 0, cx - (bx + CS)), dy = Math.max(by - cy, 0, cy - (by + CS)), dz = Math.max(bz - cz, 0, cz - (bz + CS));
    const rr = (b.flags[i] & 1) ? R : r;
    if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
    if (b.flags[i] & 1) { ice++; iceSeeds.push(i); }
    killCell(b, i, dir, power);
    n++;
  }
  if (iceSeeds.length) { const k = shatterIce(b, dir, power); n += k; ice += k; }
  if (ice) goalEvent('ice', iceShattered += ice);
  if (n) { (b.lastDir ||= v3()).copy(dir); b.lastDirT = performance.now(); afterDamage(b, n, v3(cx, cy, cz), power, ice); }
  return n;
}
function carveWorld(p, r, dir, power, frozenBonus) {
  let n = 0;
  hitCars(p, r, dir.clone().multiplyScalar(power)); hitPlant(p, r);
  for (const b of buildings) if (sphereNearBuilding(b, p.x, p.y, p.z, r + 0.1)) n += carveBuilding(b, p.x, p.y, p.z, r, dir, power, frozenBonus);
  return n;
}
function afterDamage(b, n, pos, power, ice = 0) {
  dirtyM.add(b);
  puff(pos.x, pos.y, pos.z, CS * 0.6, Math.min(3, 1 + (n >> 2)));
  addScore(5 * n, pos, quietHit ? null : pick(HIT_WORDS));
  if (ice) sfx.shatter(); else sfx.crash(Math.min(2, power * (0.6 + n * 0.08)), b.style === ST.glass);
  wobble.hit(b, pos, n, power, performance.now() - (b.lastDirT || 0) < 200 ? b.lastDir : null);
  checkSupport(b);
  life.onDamage(pos, n, b);
  citizens.onDamage(pos, n, b);
}
// Little delayed-call queue (landing booms etc.), ticked in the main loop.
const timers = [];
function later(t, fn) { timers.push({ t, fn }); }
function updateTimers(dt) { for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
function buzzAll(intensity, ms) { haptics.all(intensity, ms); }
// BOOM: knock out a ball of blocks that fly outward from the centre, with a flash, a boom, a big word and a buzz.
// Used by the fire build-up fireball. No camera shake (VR comfort).
const _bd = v3(); let quietHit = false;
function blastAt(p, r, power, o = {}) {
  let n = 0;
  hitCars(p, r, v3(0, power, 0)); hitPlant(p, r);
  for (const b of buildings) {
    if (!sphereNearBuilding(b, p.x, p.y, p.z, r + 0.1)) continue;
    const x0 = Math.max(0, Math.floor((p.x - r - b.x0) / CS)), x1 = Math.min(b.nx - 1, Math.floor((p.x + r - b.x0) / CS));
    const z0 = Math.max(0, Math.floor((p.z - r - b.z0) / CS)), z1 = Math.min(b.nz - 1, Math.floor((p.z + r - b.z0) / CS));
    const y0 = Math.max(0, Math.floor((p.y - r) / CS)), y1 = Math.min(b.ny - 1, Math.floor((p.y + r) / CS));
    let k = 0, ice = 0;
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = (y * b.nz + z) * b.nx + x;
      if (!b.alive[i]) continue;
      cellCenter(b, i, tmpC);
      const d = tmpC.distanceTo(p);
      if (d > r * rnd(0.8, 1.05)) continue; // ragged crater edge
      if (b.flags[i] & 1) ice++;
      _bd.copy(tmpC).sub(p); _bd.y = Math.abs(_bd.y) + 0.3 * r; _bd.normalize();
      const f = power * (1.2 - 0.6 * d / r) * rnd(0.7, 1.3);
      killCell(b, i, _bd, 0, false);
      if (k < 70 || Math.random() < 0.25) {
        emit(debris, tmpC.x, tmpC.y, tmpC.z, _bd.x * f, _bd.y * f + rnd(0.3, 0.9), _bd.z * f, CS * rnd(0.5, 0.85), rnd(2.4, 3.6), o.char ? cellColor(b, i).clone().lerp(_c.set(0x3e2723), 0.5) : cellColor(b, i).clone(), b.style);
        if (o.flame && k % 3 === 0) streak(tmpC.x, tmpC.y, tmpC.z, _bd.x * f, _bd.y * f + 0.5, _bd.z * f, 0.012, 0.04, rnd(0.5, 0.9), Math.random() < 0.5 ? EMBER : FIRE_A, GRAV * 0.6, 0.3);
      }
      k++;
    }
    if (k) { (b.lastDir ||= v3()).set(b.x - p.x, 0, b.z - p.z); b.lastDirT = performance.now(); quietHit = !!o.word; afterDamage(b, k, p.clone(), power, ice); quietHit = false; if (o.flame) fx.ignite(b, p); }
    n += k;
  }
  const sz = Math.min(2, 0.6 + n / 40);
  flash(p, o.color || 0xff6d00, r * 5 * sz, 0.35); flash(p, 0xffffff, r * 2.2 * sz, 0.18); flash(p, 0xfff3c4, r * 9 * sz, 0.12);
  for (let i = 0; i < 18; i++) streak(p.x, p.y, p.z, rnd(-2.5, 2.5), rnd(-0.5, 2.8), rnd(-2.5, 2.5), 0.008, 0.035, rnd(0.4, 0.8), Math.random() < 0.5 ? WHITE : (o.spark || EMBER), GRAV, 0.4);
  for (let i = 0; i < 6; i++) emit(fire, p.x + rnd(-r, r) * 0.6, p.y + rnd(-r, r) * 0.6, p.z + rnd(-r, r) * 0.6, rnd(-0.6, 0.6), rnd(0.2, 1.0), rnd(-0.6, 0.6), r * rnd(0.6, 1.1), rnd(0.35, 0.6), 0xffffff);
  for (let i = 0; i < 5; i++) emit(dust, p.x, p.y, p.z, rnd(-0.3, 0.3), rnd(0.2, 0.6), rnd(-0.3, 0.3), r * rnd(0.3, 0.5), rnd(1.5, 2.4), 0x424242);
  if (p.y < 0.35) shockwave(p.x, p.z, r * 4, o.ring || 0xffab40);
  breathHelis(p, r * 2, v3(0, 1.5, 0));
  Music.duck(0.5, 0.8); noiseHit(0.8 + sz * 0.4, 'lowpass', 1400, 60, 0.6 + sz * 0.2); tone('sine', 90, 30, 0.7, 0.5 + sz * 0.2);
  buzzAll(Math.min(1, 0.35 + n / 60), 60 + Math.min(n, 120) * 2);
  if (o.word && (n > 3 || o.always)) popup(pick(o.word), v3(p.x, p.y + r + 0.1, p.z), (0.45 + sz * 0.15) * scale(), o.wordColor || '#ff9100', 1.3);
  return n;
}
// Anything no longer connected to the ground falls.
const fillStack = [];
const LEAN_TIME = 0.6; // seconds a cut-loose tower top leans before it falls
function checkSupport(b) {
  const { nx, nz, n, alive } = b, layer = nx * nz;
  const seen = new Uint8Array(n);
  fillStack.length = 0;
  for (let i = 0; i < layer; i++) if (alive[i]) { seen[i] = 1; fillStack.push(i); }
  while (fillStack.length) {
    const i = fillStack.pop();
    const x = i % nx, z = Math.floor(i / nx) % nz;
    const tryN = (j) => { if (j >= 0 && j < n && alive[j] && !seen[j]) { seen[j] = 1; fillStack.push(j); } };
    if (x > 0) tryN(i - 1);
    if (x < nx - 1) tryN(i + 1);
    if (z > 0) tryN(i - nx);
    if (z < nz - 1) tryN(i + nx);
    tryN(i - layer); tryN(i + layer);
  }
  if (b.leaning) return; // its loose top is leaning over: it falls (and this check runs) when the lean is done
  { // a big loose top on a tall building first leans over its edge, groaning, then goes (wobble.js)
    let loose = 0, lowL = 1e9;
    for (let i = 0; i < n; i++) if (alive[i] && !seen[i]) { loose++; const y = (i / layer) | 0; if (y < lowL) lowL = y; }
    if (loose >= 24 && b.ny >= 10 && b.ny - lowL >= 5 && !b.leanSlot) {
      const push0 = b.pushT && performance.now() - b.pushT < 300 ? b.push.clone() : null;
      const d = push0 || (performance.now() - (b.lastDirT || 0) < 300 && b.lastDir) || v3(b.x - camW.x, 0, b.z - camW.z);
      const slot = (d.x || d.z) && wobble.lean(b, lowL * CS, d, LEAN_TIME, 0.22);
      if (slot) {
        b.leaning = true; sfx.creak(); haptics.play('creak');
        later(LEAN_TIME, () => {
          b.leaning = false;
          if (!buildings.includes(b)) return; // a new city came along meanwhile
          if (push0) { b.push = push0; b.pushT = performance.now(); }
          b.leanSlot = slot; checkSupport(b); b.leanSlot = null; wobble.endLean(b);
        });
        return;
      }
    }
  }
  let fell = 0;
  const gvx = rnd(-0.25, 0.25), gvz = rnd(-0.25, 0.25), gw = rnd(-1, 1);
  const ls = b.leanSlot, lw = ls ? wobble.leanSpeed(ls) : 0; // carry on tipping the way the lean was going
  // a laser cut makes the loose top slide off the way the beam swept: higher blocks move faster, so it tips over
  const push = b.pushT && performance.now() - b.pushT < 300 ? b.push : null;
  let lowY = 1e9, sumX = 0, sumZ = 0;
  for (let i = 0; i < n; i++) {
    if (!alive[i] || seen[i]) continue;
    killCell(b, i, _v2.set(0, 0, 0), 0, false);
    if (fell < 260 || (fell & 1)) { // the loose part falls together, then breaks apart on the ground
      cellCenter(b, i, tmpC);
      const tip = push ? 0.25 + Math.max(0, tmpC.y - b.cutY) * 1.5 : 0;
      let lv = 0; if (ls) { lv = lw * Math.max(0, tmpC.y - ls.pivot); wobble.leanPoint(ls, tmpC); }
      const k = emit(debris, tmpC.x, tmpC.y, tmpC.z, gvx + (push ? push.x * tip : 0) + (ls ? ls.dirX * lv : 0), rnd(-0.05, 0.05) + (push ? 0.15 : 0), gvz + (push ? push.z * tip : 0) + (ls ? ls.dirZ * lv : 0), CS * 0.98, rnd(3.0, 4.2), cellColor(b, i).clone(), (b.shop && i < layer) ? ST.shop : b.style, 0, 0);
      debris.w[k * 3 + 2] = push ? -push.x * 1.5 : gw; if (push) debris.w[k * 3] = push.z * 1.5;
      if (ls) { debris.r[k * 3] = ls.dirZ * ls.lean; debris.r[k * 3 + 2] = -ls.dirX * ls.lean; debris.w[k * 3] = ls.dirZ * (lw + 0.6); debris.w[k * 3 + 2] = -ls.dirX * (lw + 0.6); }
      if (tmpC.y < lowY) lowY = tmpC.y; sumX += tmpC.x; sumZ += tmpC.z;
    }
    fell++;
  }
  if (fell) {
    dirtyM.add(b);
    if (fell > 6) {
      popup(pick(['TIMBER!', 'KERRUNCH!', 'TOPPLE!', 'MEGA SMASH!']), v3(b.x, bHeight(b) * 0.7, b.z), 0.5 * scale(), '#ff9100', 1.2);
      sfx.collapse(fell); haptics.play('topple', Math.min(1, 0.45 + fell / 150));
      addScore(4 * fell, v3(b.x, 0.4, b.z), null);
      puff(b.x, 0.05, b.z, Math.max(b.nx, b.nz) * CS * 0.5, 6);
      fx.collapse(b, fell);
    }
    if (push && fell > 10) { // purple shockwave where the sliced top lands
      const n0 = Math.min(fell, 260), lx = sumX / n0 + push.x * 0.35, lz = sumZ / n0 + push.z * 0.35, t = Math.sqrt(2 * Math.max(0.05, lowY) / -GRAV);
      b.pushT = 0;
      later(t, () => {
        shockwave(lx, lz, 0.5 + Math.min(fell, 300) / 300, 0xe040fb); shockwave(lx, lz, 0.3 + Math.min(fell, 300) / 500, 0xffffff);
        const at = v3(lx, 0.1, lz);
        flash(at, 0xe040fb, 0.6, 0.3); puff(lx, 0.05, lz, 0.3, 6);
        sfx.boom(); buzzAll(Math.min(1, 0.4 + fell / 200), 160);
        popup(pick(['SLICED!', 'KRA-KOOM!', 'CHOP!']), v3(lx, 0.45, lz), 0.6 * scale(), '#e040fb', 1.4);
      });
    }
  }
  for (const cap of b.caps) if (cap.alive && cap.support.some(i => !alive[i])) dropCap(cap);
  plantCheck(b);
  if (b === tallest && !goalDone('tower') && (b.aliveCount <= b.n0 * 0.45 || topLayer(b) < b.ny * 0.5)) {
    goalEvent('tower'); popup('TOWER TOPPLED!', v3(b.x, 0.6 * scale(), b.z), 0.6 * scale(), '#ffea00', 1.6);
    fx.bigMoment(b); citizens.alarm(2);
  }
  if (!b.down && b.aliveCount <= b.n0 * 0.12) {
    b.down = true; goalEvent('down');
    addScore(100, v3(b.x, 0.3, b.z), null);
    popup('BUILDING DOWN!', v3(b.x, 0.45 * scale(), b.z), 0.5 * scale(), '#69f0ae', 1.3);
    haptics.play('down', 0.8);
    fx.collapse(b, b.aliveCount + 20, true);
    for (let i = 0; i < b.n; i++) if (alive[i]) killCell(b, i, v3(rnd(-1, 1), 0, rnd(-1, 1)), 0.6);
    for (const cap of b.caps) if (cap.alive) dropCap(cap);
    dirtyM.add(b);
  }
}
// Power plants: knock over both cooling towers (or smash half the plant) and a health orb pops out.
function plantCheck(b) {
  if (!b.plant || b.plantDone || !(b.aliveCount <= b.n0 * 0.5 || b.caps.every(c => !c.alive) || b.yardDown)) return;
  b.plantDone = true;
  for (const c of b.caps) if (c.alive) dropCap(c);
  popup('POWER PLANT DOWN!', v3(b.x, 0.5 * scale(), b.z), 0.55 * scale(), '#00e676', 1.5);
  flash(v3(b.x + LOT * 0.1, 0.3, b.z), 0x40c4ff, 0.9 * scale(), 0.4);
  for (let i = 0; i < 16; i++) streak(b.x, 0.25, b.z, rnd(-1.5, 1.5), rnd(0.5, 2.2), rnd(-1.5, 1.5), 0.008, 0.04, rnd(0.4, 0.8), 0x80d8ff, -3, 0.4);
  sfx.zap(); spawnHealthOrb(v3(b.x + LOT * 0.1, 0, b.z));
  fx.blackout(b);
  extras.plantDown(b);
}
function hitPlant(p, r) {
  for (const c of caps) {
    if (!c.alive || c.kind !== 'cooling') continue;
    if (Math.hypot(p.x - c.p.x, p.z - c.p.z) < c.s.x * 0.5 + r && p.y < c.p.y + c.s.y + r && p.y > c.p.y - r) {
      dropCap(c); sfx.crash?.(1); puff(c.p.x, c.s.y * 0.5, c.p.z, 0.1, 5, 0xffffff);
      popup(pick(['KA-THUNK!', 'TOPPLE!', 'CRUMBLE!']), c.p.clone().setY(c.s.y), 0.4 * scale(), '#40c4ff', 1);
      plantCheck(c.b);
    }
  }
}
function breathPlant(origin, fwd, len, r) { for (let d = 0.15; d < len; d += 0.1) hitPlant(_p3.copy(origin).addScaledVector(fwd, d), r); }
const _p3 = v3();
function dropCap(cap) {
  cap.alive = false;
  cap.mesh.setMatrixAt(cap.idx, ZERO); cap.mesh.instanceMatrix.needsUpdate = true;
  const s = Math.max(cap.s.x, cap.s.z);
  const small = cap.kind === 'box' || cap.kind === 'ac' || cap.kind === 'chimney' || cap.kind === 'balcony' || cap.kind === 'awning';
  const n = cap.kind === 'roof' ? 8 : small ? 2 : 4;
  for (let i = 0; i < n; i++) emit(debris, cap.p.x + rnd(-s, s) * 0.4, cap.p.y + cap.s.y * rnd(0.2, 0.8), cap.p.z + rnd(-s, s) * 0.4, rnd(-0.5, 0.5), rnd(0, 0.8), rnd(-0.5, 0.5), Math.min(s * 0.45, 0.07), rnd(2.5, 3.5), cap.color, ST.plain);
  addScore(small ? 5 : 30, cap.p.clone(), null);
  life.onCapDrop(cap); // water towers / pools splash, fireworks rockets launch
}
function freezeAt(p, r) {
  for (const b of buildings) {
    if (!sphereNearBuilding(b, p.x, p.y, p.z, r + 0.1)) continue;
    let any = false;
    for (let i = 0; i < b.n; i++) {
      if (!b.alive[i] || (b.flags[i] & 1)) continue;
      cellCenter(b, i, tmpC);
      if (tmpC.distanceToSquared(p) < r * r) { b.flags[i] |= 1; blockMesh.setColorAt(b.base + i, ICE); any = true; }
    }
    if (any) dirtyC.add(b);
  }
}
function scorchAt(p, r) {
  for (const b of buildings) {
    if (!sphereNearBuilding(b, p.x, p.y, p.z, r + 0.1)) continue;
    let any = false;
    for (let i = 0; i < b.n; i++) {
      if (!b.alive[i] || (b.flags[i] & 3)) continue;
      cellCenter(b, i, tmpC);
      if (tmpC.distanceToSquared(p) < r * r && Math.random() < 0.6) { b.flags[i] |= 2; blockMesh.setColorAt(b.base + i, cellColor(b, i)); any = true; }
    }
    if (any) dirtyC.add(b);
  }
}

// ---------------------------------------------------------------- helicopters & foam balls
const helis = [];
const heliMat = vehicleMaterial();
function makeHeli(gun = false) {
  const g = new THREE.Group();
  const col = gun ? 0x556b2f : pick([0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb, 0xff9100]);
  const P = heliParts(col, gun); // vehicles.js: body, main rotor and tail rotor, 3 draw calls in all
  g.add(new THREE.Mesh(P.body, heliMat));
  const rotor = new THREE.Mesh(P.rotor, heliMat); rotor.position.y = P.rotorY; g.add(rotor);
  const tail = new THREE.Mesh(P.tail, heliMat); tail.position.copy(P.tailAt); g.add(tail);
  let sight = null;
  if (gun) { // blinking aim light under the nose
    sight = new THREE.Sprite(glowMat(0xff1744, 0)); sight.scale.setScalar(0.12); sight.position.set(0, -0.02, -0.08); g.add(sight);
  }
  scene.add(g);
  return { g, rotor, tail, gun, sight, aimT: 0, ang: rnd(0, Math.PI * 2), rad: rnd(1.4, 2.6), hgt: rnd(0.95, 1.35), spd: rnd(0.25, 0.45) * (Math.random() < 0.5 ? 1 : -1), shootT: rnd(3, 6), alive: true, falling: false, vel: v3(), spin: 0, stun: 0, respawn: 0, bob: rnd(0, 6) };
}
function resetHeli(h) {
  h.alive = true; h.falling = false; h.stun = 0; h.g.visible = true; h.g.rotation.set(0, 0, 0);
  h.ang = rnd(0, Math.PI * 2); h.rad = rnd(1.4, 2.6); h.hgt = rnd(0.95, 1.35);
  camera.getWorldPosition(_v);
  h.g.position.set(_v.x + Math.cos(h.ang) * 7, h.hgt * 1.5, _v.z + Math.sin(h.ang) * 7);
  h.shootT = h.gun ? rnd(5, 8) : rnd(4, 7); h.aimT = 0; if (h.sight) h.sight.material.opacity = 0;
}
// cannon shells from attack helicopters: telegraphed (red aim light + rising beeps), slow enough to dodge or punch away
const shells = [];
const shellMat = lambert(0x263238);
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 1), shellMat); m.visible = false; scene.add(m);
  const halo = new THREE.Sprite(glowMat(0xff6d00, 0.8)); halo.scale.setScalar(0.12); m.add(halo);
  shells.push({ m, vel: v3(), life: 0 });
}
function fireShell(from, to) {
  const b = shells.find(x => x.life <= 0); if (!b) return;
  b.m.position.copy(from); b.vel.copy(to).sub(from).normalize().multiplyScalar(1.6 + Math.min(level, 6) * 0.08);
  b.life = 5; b.m.visible = true;
  noiseHit(0.25, 'lowpass', 1200, 200, 0.4); tone('square', 220, 60, 0.15, 0.12);
  flash(from, 0xffab40, 0.2, 0.15);
}
function shellBoom(p, big) {
  flash(p, 0xff6d00, (big ? 0.5 : 0.3) * scale(), 0.25);
  for (let i = 0; i < 10; i++) streak(p.x, p.y, p.z, rnd(-1.5, 1.5), rnd(-0.5, 1.5), rnd(-1.5, 1.5), 0.008 * scale(), 0.03, rnd(0.3, 0.6), 0xffab40, -3, 0.5);
  emit(dust, p.x, p.y, p.z, 0, 0.2, 0, 0.06 * scale(), 1.0, 0x555555);
}
const balls = [];
const ballMat = new THREE.MeshLambertMaterial({ color: 0x76ff03, emissive: 0x2e7d32 });
for (let i = 0; i < 12; i++) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 1), ballMat); m.visible = false; scene.add(m);
  const halo = new THREE.Sprite(glowMat(0x76ff03, 0.5)); halo.scale.setScalar(0.16); m.add(halo);
  balls.push({ m, vel: v3(), life: 0 });
}
function shootBall(from, to) {
  const b = balls.find(x => x.life <= 0); if (!b) return;
  b.m.position.copy(from); b.vel.copy(to).sub(from).normalize().multiplyScalar(1.0 + level * 0.08);
  b.life = 6; b.m.visible = true;
  tone('sine', 220, 520, 0.18, 0.12); noiseHit(0.12, 'lowpass', 900, 300, 0.12); // "gloop!"
  flash(from, 0x76ff03, 0.12, 0.15);
}
function knockHeli(h, vel, word = 'SWAT!') {
  if (!h.alive || h.falling || h.grabbed) return;
  h.falling = true; h.vel.copy(vel).multiplyScalar(0.6); h.vel.y = Math.max(h.vel.y, 0.6); h.spin = rnd(8, 14);
  sfx.heli(); addScore(300, h.g.position.clone(), word); goalEvent('helis');
}

// ---------------------------------------------------------------- cars driving the streets
const CAR_COLORS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292, 0xffffff];
const TRUCK_COLORS = [0xe53935, 0x1e88e5, 0x43a047, 0xfb8c00, 0x5e35b1];
// vehicles.js: one detailed merged mesh per kind (car, school bus, box truck), each one InstancedMesh
const CAR_KINDS = [carGeo, busGeo, truckGeo];
const vehicleMat = vehicleMaterial();
let cars = [], carMeshes = null;
const LANE = 0.032;
function buildCars(count) {
  if (carMeshes) for (const m of carMeshes) { city.remove(m); m.dispose(); }
  const nBus = Math.max(1, Math.round(count * 0.12)), nTruck = Math.max(1, Math.round(count * 0.12));
  const per = [count - nBus - nTruck, nBus, nTruck];
  carMeshes = CAR_KINDS.map((g, k) => new THREE.InstancedMesh(g, vehicleMat, per[k]));
  for (const m of carMeshes) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; city.add(m); }
  cars = [];
  const next = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const kind = i < per[0] ? 0 : i < per[0] + per[1] ? 1 : 2;
    const c = { i, kind, k: next[kind]++, pos: 0, line: 0, axis: 0, sign: 1, speed: 0, alive: true, flying: false, frozen: false, respawn: 0, p: v3(), vel: v3(), yaw: 0, spin: v3(), rot: new THREE.Euler(), bus: kind === 1, truck: kind === 2, color: new THREE.Color() };
    placeCar(c); cars.push(c);
  }
}
function tintCar(c, col) { const m = carMeshes[c.kind]; m.setColorAt(c.k, col); m.instanceColor.needsUpdate = true; }
function placeCar(c) {
  const N = Math.round(citySize / CELL);
  c.axis = Math.random() < 0.5 ? 0 : 1; c.sign = Math.random() < 0.5 ? 1 : -1;
  // pick a spot on the road grid, not right under the monster (a fresh car there would get stomped at once)
  camera.getWorldPosition(_v);
  for (let tries = 0; tries < 8; tries++) {
    c.line = -cityHalf + Math.floor(Math.random() * (N + 1)) * CELL;
    c.pos = rnd(-cityHalf, cityHalf);
    const x = c.axis === 0 ? c.pos : c.line, z = c.axis === 0 ? c.line : c.pos;
    if (Math.hypot(x - _v.x, z - _v.z) > 0.6 * scale() && Math.hypot(x - dolly.position.x, z - dolly.position.z) > 0.6 * scale()) break;
  }
  c.speed = rnd(0.22, 0.4) * (c.bus || c.truck ? 0.75 : 1);
  c.av = null;
  c.alive = true; c.flying = false; c.held = false; c.thrown = false; c.frozen = false; c.bounces = 0; c.stuck = false; c.skidT = -1; c.skidYaw = 0; c.skidCD = 0;
  c.color.set(c.bus ? 0xffc107 : pick(c.truck ? TRUCK_COLORS : CAR_COLORS));
  tintCar(c, c.color);
  carDriveUpdate(c, 0); // set its world position now; it used to stay at the old spot (or the city centre) until the next frame
}
// Cars on a diagonal avenue drive corner to corner, then rejoin the grid at the far end.
function avenueNodeAt(x, z) {
  for (const av of cityPlan?.avenues || []) {
    if (Math.abs(av.p0[0] - x) < 0.01 && Math.abs(av.p0[1] - z) < 0.01) return [av, 0];
    if (Math.abs(av.p1[0] - x) < 0.01 && Math.abs(av.p1[1] - z) < 0.01) return [av, 1];
  }
  return null;
}
function driveAvenue(c, dt) {
  const av = c.av;
  c.avS += c.avSign * c.speed * dt;
  if (c.avS < 0 || c.avS > av.len) { // reached the far corner: back onto the grid
    const end = c.avS > av.len ? av.p1 : av.p0, over = c.avS > av.len ? c.avS - av.len : -c.avS;
    const N = Math.round(citySize / CELL);
    c.av = null; c.axis = Math.random() < 0.5 ? 0 : 1;
    c.line = c.axis === 0 ? end[1] : end[0];
    const at = c.axis === 0 ? end[0] : end[1], k = Math.round((at + cityHalf) / CELL);
    c.sign = k <= 0 ? 1 : k >= N ? -1 : (Math.random() < 0.5 ? 1 : -1);
    c.pos = at + c.sign * Math.min(over, 0.05);
    return false;
  }
  const ux = (av.p1[0] - av.p0[0]) / av.len, uz = (av.p1[1] - av.p0[1]) / av.len;
  const dx = ux * c.avSign, dz = uz * c.avSign;
  c.p.set(av.p0[0] + ux * c.avS - dz * LANE, 0.002, av.p0[1] + uz * c.avS + dx * LANE);
  c.yaw = Math.atan2(dx, dz);
  return true;
}
// Bridges lift cars over the river; a smashed bridge drops them in.
function carOnBridge(c) {
  const br = extras.bridgeAt(c.p.x, c.p.z);
  if (!br) return;
  if (!br.broken) { c.p.y = br.deckY; return; }
  c.alive = false; c.respawn = rnd(5, 9);
  for (let i = 0; i < 8; i++) streak(c.p.x, 0.01, c.p.z, rnd(-0.5, 0.5), rnd(0.8, 1.4), rnd(-0.5, 0.5), 0.008, 0.02, rnd(0.4, 0.7), i % 2 ? 0xffffff : 0x81d4fa, -4, 0);
  if (state === 'play') { lifeSound('splash'); addScore(40, c.p.clone().setY(0.15), pick(['SPLASH!', 'GLUG GLUG!', 'SPLOOSH!'])); goalEvent('cars'); }
}
function carDriveUpdate(c, dt) {
  if (c.av) { if (driveAvenue(c, dt)) return; dt = 0; }
  const prev = c.pos;
  c.pos += c.sign * c.speed * dt;
  const kPrev = Math.floor((prev + cityHalf) / CELL), kNow = Math.floor((c.pos + cityHalf) / CELL);
  const N = Math.round(citySize / CELL);
  if (kPrev !== kNow) { // crossed an intersection
    const k = c.sign > 0 ? kNow : kPrev;
    const cross = -cityHalf + k * CELL;
    const atEdge = k <= 0 || k >= N;
    const r = Math.random();
    const node = avenueNodeAt(c.axis === 0 ? cross : c.line, c.axis === 0 ? c.line : cross);
    if (node && r < 0.5) { // turn onto the diagonal avenue
      const [av, end] = node;
      c.av = av; c.avSign = end ? -1 : 1; c.avS = end ? av.len : 0;
      c.avS += c.avSign * Math.abs(c.pos - cross);
      driveAvenue(c, 0);
      return;
    }
    if (atEdge || r < 0.35) {
      const lineK = Math.round((c.line + cityHalf) / CELL);
      let sign = Math.random() < 0.5 ? 1 : -1;
      if (lineK <= 0) sign = 1; if (lineK >= N) sign = -1;
      const over = Math.abs(c.pos - cross);
      c.axis ^= 1; c.pos = c.line + sign * over; c.line = cross; c.sign = sign;
    }
  }
  // world position: drive on the right-hand lane
  const dx = c.axis === 0 ? c.sign : 0, dz = c.axis === 1 ? c.sign : 0;
  if (c.axis === 0) c.p.set(c.pos, 0.002, c.line + dx * LANE);
  else c.p.set(c.line - dz * LANE, 0.002, c.pos);
  c.yaw = Math.atan2(dx, dz);
  carOnBridge(c);
}
function writeCar(c) {
  const m = carMeshes[c.kind];
  if (!c.alive) { m.setMatrixAt(c.k, ZERO); return; }
  if (c.flying) _q.setFromEuler(c.rot); else _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, c.yaw + (c.skidYaw || 0));
  _m.compose(c.p, _q, _v2.set(1, 1, 1));
  m.setMatrixAt(c.k, _m);
}
function updateCars(dt) {
  if (!carMeshes) return;
  for (const c of cars) {
    if (!c.alive) { c.respawn -= dt; if (c.respawn <= 0) placeCar(c); writeCar(c); continue; }
    if (c.held || c.thrown) continue; // throw.js moves these
    if (c.flying) {
      c.vel.y += GRAV * dt; c.p.addScaledVector(c.vel, dt);
      c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      if (c.p.y <= 0.01 && c.vel.y < 0) {
        c.p.y = 0.01; c.bounces++;
        if (c.bounces >= 2) { // poof!
          puff(c.p.x, 0.03, c.p.z, 0.05, 4); confetti(c.p.x, 0.05, c.p.z, 10, 0.6);
          c.alive = false; c.respawn = rnd(5, 9); sfx.pop();
        } else { c.vel.y *= -0.4; c.vel.x *= 0.6; c.vel.z *= 0.6; sfx.crash(0.5); }
      }
    } else if (!c.frozen && !c.stuck) carDriveUpdate(c, dt);
    writeCar(c);
  }
  for (const m of carMeshes) m.instanceMatrix.needsUpdate = true;
}
function launchCar(c, vel) {
  if (!c.alive || c.flying) return false;
  if (c.frozen) { // frozen cars shatter
    for (let i = 0; i < 6; i++) emit(debris, c.p.x, 0.03, c.p.z, rnd(-0.8, 0.8), rnd(0.4, 1.2), rnd(-0.8, 0.8), 0.02, 2, ICE);
    c.alive = false; c.respawn = rnd(5, 9); sfx.shatter();
    addScore(50, c.p.clone().setY(0.15), 'SHATTER!'); goalEvent('cars');
    return true;
  }
  c.flying = true; c.bounces = 0;
  c.vel.copy(vel).multiplyScalar(0.5); c.vel.y = Math.max(c.vel.y, 0) + rnd(1.2, 2.0);
  c.rot.set(0, c.yaw, 0); c.spin.set(rnd(-10, 10), rnd(-6, 6), rnd(-10, 10));
  tone('square', 440, 440, 0.12, 0.05); tone('square', 554, 554, 0.12, 0.05, 0.02); // honk!
  addScore(50, c.p.clone().setY(0.15), pick(['HONK!', 'BEEP BEEP!', 'YEET!', 'FLIP!'])); goalEvent('cars');
  return true;
}
function hitCars(p, r, vel) {
  if (!carMeshes) return 0;
  let n = 0;
  for (const c of cars) if (c.alive && !c.flying && Math.abs(c.p.x - p.x) < r + 0.04 && Math.abs(c.p.z - p.z) < r + 0.04 && p.y < r + 0.06) {
    const away = v3(c.p.x - p.x, 0, c.p.z - p.z); if (away.lengthSq() < 1e-6) away.set(rnd(-1, 1), 0, rnd(-1, 1));
    away.normalize().multiplyScalar(1.2);
    if (launchCar(c, vel ? away.add(vel) : away)) n++;
  }
  return n;
}
function freezeCars(p, r) {
  if (!carMeshes) return;
  for (const c of cars) if (c.alive && !c.flying && !c.frozen && c.p.distanceTo(p) < r + 0.05) {
    c.frozen = true; tintCar(c, ICE);
  }
}

// ---------------------------------------------------------------- grab & throw cars and buses (throw.js)
const thrower = createThrower({
  scene, hands, camera, CS, bHeight, hitAt, scale, blastAt, buzz, popup, addScore, goalEvent, writeCar, confetti,
  cars: () => cars, buildings: () => buildings, touch: () => Touch.active,
  bossHit: (p, r, power) => boss.active && boss.hitSphere(p, r, power),
  hitHelis(p, r, vel) { for (const hl of helis) if (hl.alive && !hl.falling && hl.g.position.distanceTo(p) < r) { knockHeli(hl, vel, 'CAR-POW!'); buzzAll(0.8, 80); } },
  honk(bus) { const f = bus ? 330 : 440; tone('square', f, f, 0.1, 0.05); tone('square', f * 1.26, f * 1.26, 0.1, 0.05, 0.12); },
  whoosh(k) { noiseHit(0.35, 'bandpass', 600, 2600, 0.15 + k * 0.25, 2); },
  shatter: () => sfx.shatter(),
  trail(p, vel, ice) { streak(p.x, p.y, p.z, -vel.x * 0.15, -vel.y * 0.15, -vel.z * 0.15, 0.006 * scale(), 0.03, 0.35, ice ? ICE : WHITE, 0, 0.5); },
});
// grab helicopters out of the air (heligrab.js) and the whole train off its track (traingrab.js)
const grabApi = {
  scene, hands, camera, CS, bHeight, hitAt, scale, blastAt, buzz, popup, addScore, goalEvent, confetti, knockHeli,
  helis: () => helis, buildings: () => buildings, touch: () => Touch.active, train: life.train,
  bossHit: (p, r, power) => boss.active && boss.hitSphere(p, r, power),
  hitHelis(p, r, vel) { for (const hl of helis) if (hl.alive && !hl.falling && !hl.grabbed && hl.g.position.distanceTo(p) < r) knockHeli(hl, vel, 'CHOO-POW!'); },
  whoosh(k) { noiseHit(0.35, 'bandpass', 600, 2600, 0.15 + k * 0.25, 2); },
  sputter() { tone('sawtooth', 160, 120, 0.12, 0.05); noiseHit(0.12, 'bandpass', 1800, 900, 0.08, 4); },
  whistle: () => lifeSound('whistle'),
  crash: () => { sfx.pop(); sfx.crash(1.2); },
  trail(p, vel) { streak(p.x, p.y, p.z, -vel.x * 0.15, -vel.y * 0.15, -vel.z * 0.15, 0.006 * scale(), 0.03, 0.35, WHITE, 0, 0.5); },
};
const heliGrab = createHeliGrab(grabApi);
const trainGrab = createTrainGrab(grabApi);

// ---------------------------------------------------------------- power-up orbs & meteors
const orbs = [];
const ORB_GEO = new THREE.IcosahedronGeometry(0.09, 2), ORB_RING = new THREE.TorusGeometry(0.12, 0.008, 6, 24);
function freeOrb(o) { scene.remove(o); o.traverse((m) => m.material?.dispose()); } // shapes and icons are shared, only the paint is its own
function spawnOrb(want) {
  const key = want || pick(POWER_KEYS), P = POWERS[key];
  const g = new THREE.Group();
  const shell = new THREE.Mesh(ORB_GEO, new THREE.MeshBasicMaterial({ color: P.color, transparent: true, opacity: 0.45, depthWrite: false }));
  g.add(shell);
  const ring = new THREE.Mesh(ORB_RING, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  g.add(ring);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(key === 'super' ? monster.emoji : P.emoji), transparent: true, depthWrite: false })); icon.scale.set(0.12, 0.12, 1); g.add(icon);
  const s = scale();
  camera.getWorldPosition(_v); camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
  const a = Math.atan2(_v2.z, _v2.x) + rnd(-1.1, 1.1), r = rnd(0.9, 1.7) * s;
  const eye = mode === 'desk' ? DESK_EYE : Math.max(0.9, (_v.y - dolly.position.y) / s);
  g.position.set(_v.x + Math.cos(a) * r, eye * 0.8 * s, _v.z + Math.sin(a) * r);
  g.scale.setScalar(s);
  g.userData = { key, ring, t: 0, baseY: g.position.y, life: 25 };
  scene.add(g); orbs.push(g);
  tone('sine', 1200, 1800, 0.2, 0.08);
}
function collectOrb(o) {
  const { key } = o.userData; const P = POWERS[key];
  freeOrb(o); orbs.splice(orbs.indexOf(o), 1);
  if (key === 'heal') {
    healPlayer(60); sfx.power(); confetti(o.position.x, o.position.y, o.position.z, 25, 0.8);
    flash(o.position, 0x00e676, 0.6 * scale(), 0.4);
    showBanner('HEALTH UP!', '#00e676', '❤️ Feeling STRONG!', '#ffffff', 2);
    haptics.play('heal');
    return;
  }
  confetti(o.position.x, o.position.y, o.position.z, 25, 0.8);
  givePower(key);
}
function givePower(key) {
  const P = POWERS[key];
  sfx.power(); Music.stinger('power', key); goalEvent('orbs');
  active[key] = P.dur * lvl.mods.powerDur;
  if (key === 'super') showBanner('SUPER ' + monster.breathName.split(' ')[0] + '!', '#ff4081', mode === 'desk' ? 'Hold F! It never runs out!' : 'Hold the TRIGGER! It never runs out!');
  else showBanner(P.name + '!', '#' + new THREE.Color(P.color).getHexString(), P.hint);
  if (key === 'grow') targetScale = BASE_SCALE * GROW_SCALE;
  if (key === 'meteor') meteorTimer = 0;
  haptics.play(key === 'grow' ? 'grow' : 'power');
}
const meteors = [];
const meteorRock = lambert(0x5d4037);
const meteorGlow = new THREE.MeshBasicMaterial({ color: 0xff6d00, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
const METEOR_GEO = new THREE.IcosahedronGeometry(0.09, 0), METEOR_GLOW_GEO = new THREE.IcosahedronGeometry(0.14, 1);
let meteorTimer = 0;
function spawnMeteor() {
  camera.getWorldPosition(_v);
  const near = buildings.filter(b => b.aliveCount > 0 && Math.hypot(b.x - _v.x, b.z - _v.z) < 5 * scale() && Math.hypot(b.x - _v.x, b.z - _v.z) > 0.6);
  if (!near.length) return;
  const b = pick(near);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(METEOR_GEO, meteorRock));
  g.add(new THREE.Mesh(METEOR_GLOW_GEO, meteorGlow));
  const from = v3(b.x + rnd(-3, 3), 9, b.z + rnd(-3, 3));
  g.position.copy(from); scene.add(g);
  meteors.push({ g, from, to: v3(b.x, bHeight(b) * rnd(0.4, 0.9), b.z), t: 0, dur: rnd(1.0, 1.5) });
  tone('sawtooth', 1600, 200, 1.1, 0.05);
}
function meteorImpact(p) {
  sfx.boom();
  { const c = camera.getWorldPosition(_v), d = Math.hypot(p.x - c.x, p.z - c.z) / scale(); haptics.all(Math.max(0.15, 0.7 - d * 0.12), 90); } // closer meteors rumble harder
  carveWorld(p, 0.3, v3(0, 1, 0), 2.2, 0.05);
  for (let i = 0; i < 14; i++) emit(fire, p.x, p.y + 0.05, p.z, rnd(-1.5, 1.5), rnd(0.5, 2), rnd(-1.5, 1.5), rnd(0.04, 0.08), rnd(0.4, 0.8), 0xffffff);
  puff(p.x, 0.1, p.z, 0.25, 6, 0x8d8d8d);
  shockwave(p.x, p.z, 0.9, 0xff9100);
}

// shockwave rings (ground pound, meteors, roar)
const rings = [], WAVE_GEO = new THREE.RingGeometry(0.85, 1, 40);
function shockwave(x, z, radius, color = 0xffffff) {
  const m = new THREE.Mesh(WAVE_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.scale.setScalar(0.05);
  scene.add(m); rings.push({ m, t: 0, radius });
}
function groundPound() {
  const s = scale();
  const c = camera.getWorldPosition(v3());
  const R = 1.7 * s * lvl.mods.pound;
  shockwave(c.x, c.z, R, 0xfff3c4);
  sfx.boom();
  const dir = v3();
  for (const b of buildings) {
    if (b.aliveCount <= 0) continue;
    const d = Math.hypot(b.x - c.x, b.z - c.z);
    if (d > R + 0.3) continue;
    dir.set(b.x - c.x, 0, b.z - c.z).normalize();
    // shake loose the bottom of everything nearby; closer means more
    const layers = d < R * 0.5 ? 2 : 1;
    let n = 0;
    for (let i = 0; i < b.nx * b.nz * layers; i++) {
      if (!b.alive[i]) continue;
      cellCenter(b, i, tmpC);
      const dd = Math.hypot(tmpC.x - c.x, tmpC.z - c.z);
      if (dd < R && Math.random() < 1.15 - dd / R) { killCell(b, i, dir, 1.2); n++; }
    }
    if (n) afterDamage(b, n, v3(b.x, 0.1, b.z), 1.4);
  }
  citizens.shockwave(c.x, c.z, R, 'pound');
  for (const car of cars) if (car.alive && Math.hypot(car.p.x - c.x, car.p.z - c.z) < R) launchCar(car, v3(car.p.x - c.x, 0, car.p.z - c.z).normalize().multiplyScalar(1.5));
  popup('GROUND POUND!', c.clone().add(v3(0, -0.3 * s, 0)).addScaledVector(camDir(), 0.8 * s), 0.6 * s, '#ffea00', 1.3);
  haptics.play('pound');
}
let roarCD = 0;
function roar() {
  if (roarCD > 0) return; roarCD = 1.8 * lvl.mods.roarWait;
  sfx.roar(); shakeGoo(0.5, camera.getWorldPosition(v3()));
  const s = scale();
  const c = camera.getWorldPosition(v3()); const fwd = camDir();
  popup('ROOOAAARRR!', c.clone().addScaledVector(fwd, 0.9 * s), 0.6 * s, '#' + new THREE.Color(monster.glow || monster.skin).getHexString(), 1.4);
  const RR = lvl.mods.roar; // Mega Roar (level 5) reaches farther
  shockwave(c.x + fwd.x * 0.3, c.z + fwd.z * 0.3, 1.6 * s * RR, monster.glow || monster.skin);
  citizens.shockwave(c.x + fwd.x * 0.3, c.z + fwd.z * 0.3, 1.6 * s * RR, 'roar');
  for (const h of helis) if (h.alive && !h.falling && h.g.position.distanceTo(c) < 3 * s * RR) h.stun = 3;
  // the roar rattles loose the tops of buildings in front of you
  const dir = v3();
  for (const b of buildings) {
    if (b.aliveCount <= 0) continue;
    dir.set(b.x - c.x, 0, b.z - c.z); const d = dir.length(); dir.normalize();
    if (d < 1.5 * s * RR && dir.dot(fwd) > 0.5) {
      const ti = topCell(b, Math.floor(b.nx / 2), Math.floor(b.nz / 2));
      if (ti >= 0) { cellCenter(b, ti, tmpC); carveBuilding(b, tmpC.x, tmpC.y + CS * 0.5, tmpC.z, 0.09, dir, 1.2); }
    }
  }
  haptics.play('roar');
}
function camDir() { const d = v3(); camera.getWorldDirection(d); d.y = 0; return d.normalize(); }
function buzz(h, intensity, ms) { haptics.pulse(h, intensity, ms); }

// ---------------------------------------------------------------- breath attacks
let breathTick = 0, breathOnT = 0;
const LAV = new THREE.Color(0xf3c4ff), EMBER = new THREE.Color(0xffb300), FROST = new THREE.Color(0xb3f5ff);
const _p1 = v3(), _p2 = v3(), UPV = v3(0, 1, 0);
const PURPLE = new THREE.Color(0xea80fc), WHITE = new THREE.Color(0xffffff), CYAN = new THREE.Color(0x84ffff);
function rayCandidates(origin, len) {
  return buildings.filter(b => b.aliveCount > 0 && Math.hypot(b.x - origin.x, b.z - origin.z) < len + 0.5);
}
function firstHit(origin, dir, len, step, cands) {
  const p = v3();
  for (let d = 0.1; d < len; d += step) {
    p.copy(origin).addScaledVector(dir, d);
    if (p.y < 0) return { p, ground: true, d };
    for (const b of cands) {
      if (p.x < b.x0 || p.z < b.z0 || p.x > b.x0 + b.nx * CS || p.z > b.z0 + b.nz * CS || p.y > bHeight(b)) continue;
      if (cellAt(b, p) >= 0) return { p, b, d };
    }
  }
  return null;
}
// Breath hits on flying things get a word that matches the breath; SWAT! stays for claw hits.
const BREATH_WORDS = { fire: ['TOASTED!', 'SIZZLE!', 'FLAMBÉ!'], laser: ['ZAPPED!', 'PEW PEW!', 'ZZZAP!'], ice: ['FROZEN!', 'BRRR!', 'ICED!'] };
const breathWord = () => pick(BREATH_WORDS[monster.breath] || ['BLASTED!']);
// the everyday hit words: popup() shows these smaller and shorter
const MINOR_WORDS = new Set([...HIT_WORDS, ...Object.values(BREATH_WORDS).flat(), 'BLASTED!', 'KA-THUNK!', 'CRUMBLE!', 'SHATTER!', 'CLANG!', 'SPLAT!', 'SPLASH!']);
function breathHelis(p, r, vel) {
  life.breathAt(p, r, vel);
  extras.breathAt(p, r);
  for (const hl of helis) if (hl.alive && !hl.falling && hl.g.position.distanceTo(p) < r) {
    knockHeli(hl, vel, breathWord());
  }
}
const laserPrev = v3(0, 0, 0), _sw = v3();
const FIRE_HEAT = 1.0; // seconds of beam on one building before it bursts
function updateBreath(dt, holding) {
  const s = scale(), sup = active.super > 0;
  if (overheat > 0) { // used up: wait the full cooldown while the meter refills
    overheat = Math.max(0, overheat - dt);
    energy = 1 - overheat / (COOLDOWN * lvl.mods.cooldown);
    if (overheat === 0) { energy = 1; tone('triangle', 660, 990, 0.15, 0.15); haptics.play('breathReady'); }
  }
  const can = holding && (sup || overheat <= 0) && state === 'play';
  breathSoundOn(can);
  beam.visible = false; muzzle.visible = false;
  if (!can) { breathOnT = 0; laserPrev.set(0, 0, 0); if (overheat <= 0) energy = Math.min(1, energy + dt * 0.14 * lvl.mods.regen); return; }
  breathOnT += dt;
  if (SANDBOX) energy = 1; // sandbox: endless breath, no drain or cooldown
  else if (!sup) {
    energy = Math.max(0, energy - dt * 0.2 * lvl.mods.drain);
    if (energy <= 0) {
      overheat = COOLDOWN * lvl.mods.cooldown; breathSoundOn(false);
      const c = camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.8 * s);
      popup('OUT OF BREATH!', c, 0.5 * s, '#cccccc', 1.4);
      tone('sawtooth', 300, 80, 0.5, 0.12); noiseHit(0.4, 'highpass', 3000, 800, 0.15);
      haptics.play('outBreath');
      return;
    }
  }
  const fwd = v3(); camera.getWorldDirection(fwd);
  const origin = camera.getWorldPosition(v3()).addScaledVector(fwd, 0.12 * s); origin.y -= 0.08 * s;
  const big = sup ? 1.7 : 1;
  breathTick -= dt;
  const kind = monster.breath;
  // you feel your breath in both claws: fire crackles, the laser hums as it charges, ice hisses
  haptics.hold('breath', (kind === 'laser' ? 0.2 + Math.max(0, 0.25 - breathOnT) : kind === 'ice' ? 0.14 : 0.18) * (sup ? 1.6 : 1), kind === 'fire' ? 'crackle' : kind === 'laser' ? 'hum' : 'hiss');
  life.breathRay(origin, fwd, (kind === 'laser' ? 3.4 : 2.5) * s, kind);
  citizens.breathRay(origin, fwd, (kind === 'laser' ? 3.4 : 2.5) * s, kind);
  extras.breathRay(origin, fwd, (kind === 'laser' ? 3.4 : 2.5) * s, kind);
  boss.breathRay(origin, fwd, (kind === 'laser' ? 3.4 : 2.5) * s, kind, dt, sup ? 1.6 : 1);
  // perpendicular axes around the breath direction, for spreading sparks around it
  _p1.crossVectors(fwd, UPV); if (_p1.lengthSq() < 1e-4) _p1.set(1, 0, 0); _p1.normalize(); _p2.crossVectors(_p1, fwd);
  const flick = 0.85 + Math.random() * 0.3;
  muzzle.visible = true; muzzle.position.copy(origin).addScaledVector(fwd, 0.06 * s);
  muzzle.material.color.set({ fire: 0xff9100, laser: 0xe040fb, ice: 0x80deea }[kind]);
  muzzle.scale.setScalar((kind === 'laser' ? 0.16 : 0.13) * s * big * flick * Math.min(1, 0.4 + breathOnT * 4));
  if (kind === 'fire') {
    for (let i = 0; i < 6; i++) emit(fire, origin.x, origin.y, origin.z, fwd.x * 3.5 * s + rnd(-0.4, 0.4) * s * big, fwd.y * 3.5 * s + rnd(-0.3, 0.4) * s, fwd.z * 3.5 * s + rnd(-0.4, 0.4) * s * big, rnd(0.03, 0.05) * s * big, rnd(0.45, 0.7), 0xffffff);
    // white-hot inner jet + flying embers that curl upward
    for (let i = 0; i < 2; i++) emit(fire, origin.x, origin.y, origin.z, fwd.x * 4.5 * s + rnd(-0.1, 0.1) * s, fwd.y * 4.5 * s + rnd(-0.1, 0.1) * s, fwd.z * 4.5 * s + rnd(-0.1, 0.1) * s, rnd(0.015, 0.025) * s * big, rnd(0.2, 0.3), 0xfffde7, ST.plain, 1);
    for (let i = 0; i < 3; i++) { const sp = rnd(2.5, 4.5) * s; streak(origin.x, origin.y, origin.z, fwd.x * sp + (_p1.x * rnd(-1, 1) + _p2.x * rnd(-1, 1)) * 0.7 * s, fwd.y * sp + rnd(-0.3, 0.6) * s, fwd.z * sp + (_p1.z * rnd(-1, 1) + _p2.z * rnd(-1, 1)) * 0.7 * s, 0.006 * s, 0.025, rnd(0.5, 0.9), Math.random() < 0.6 ? EMBER : FIRE_A, 1.2 * s, 2.2); }
    if (breathTick <= 0) {
      breathTick = 0.07;
      const len = 2.6 * s, cands = rayCandidates(origin, len);
      const hit = firstHit(origin, fwd, len, 0.05, cands);
      const tip = hit ? hit.p : origin.clone().addScaledVector(fwd, len * 0.75);
      emit(dust, tip.x + rnd(-0.05, 0.05) * s, tip.y + 0.03 * s, tip.z + rnd(-0.05, 0.05) * s, rnd(-0.1, 0.1), rnd(0.25, 0.45) * s, rnd(-0.1, 0.1), rnd(0.04, 0.07) * s * big, rnd(1.0, 1.6), 0x4a4a4a);
      if (hit) {
        flash(hit.p, 0xff6d00, rnd(0.25, 0.35) * s * big, 0.14);
        for (let i = 0; i < 4; i++) streak(hit.p.x, hit.p.y, hit.p.z, -fwd.x * rnd(0.3, 1) + rnd(-1, 1), rnd(0.5, 1.6), -fwd.z * rnd(0.3, 1) + rnd(-1, 1), 0.007 * s, 0.03, rnd(0.4, 0.7), EMBER, -2.5, 0.5);
      }
      breathHelis(origin.clone().addScaledVector(fwd, hit ? hit.d * 0.5 : 1), 0.4 * s, fwd.clone().multiplyScalar(1.5));
      if (hit) hitCars(hit.p, 0.08 * big, fwd);
      breathPlant(origin, fwd, hit ? hit.d : len, 0.06 * big);
      if (hit && hit.b) {
        scorchAt(hit.p, 0.16 * big); fx.ignite(hit.b, hit.p); carveBuilding(hit.b, hit.p.x, hit.p.y, hit.p.z, 0.05 * big, fwd, 1.1);
        // heat builds up on the building; when it's hot enough a chunk bursts in a fireball (bigger the longer you've held the beam)
        const b = hit.b, nowMs = performance.now();
        b.heat = (nowMs - (b.heatT || 0) < 600 ? b.heat || 0 : 0) + 0.07 * big; b.heatT = nowMs;
        const h = b.heat / FIRE_HEAT;
        if (h > 0.4) flash(hit.p, h > 0.8 ? 0xfff59d : 0xff3d00, (0.2 + h * 0.35) * s * big, 0.12);
        if (h > 0.7 && Math.random() < 0.5) tone('sawtooth', 200 + h * 500, 260 + h * 600, 0.07, 0.04);
        if (h >= 1) {
          b.heat = 0;
          const r = (0.15 + Math.min(breathOnT, 4) * 0.045) * big;
          blastAt(hit.p.clone().addScaledVector(fwd, r * 0.4), r, 1.6 + r * 3, { flame: true, char: true, color: 0xff6d00, word: ['KA-BOOM!', 'FWOOSH!', 'INFERNO!', 'FIREBALL!'] });
        }
      }
      else if (hit) puff(hit.p.x, 0.02, hit.p.z, 0.05, 1, 0x555555);
    }
  } else if (kind === 'laser') {
    const len = 3.4 * s, cands = rayCandidates(origin, len);
    let end = len;
    if (fwd.y < -0.01) end = Math.min(end, origin.y / -fwd.y);
    beam.visible = true; beam.position.copy(origin); beam.lookAt(origin.clone().add(fwd));
    const now = performance.now() / 1000;
    // charges up with a little overshoot, then shimmers
    const ramp = breathOnT < 0.18 ? breathOnT / 0.18 * 1.35 : 1 + Math.max(0, 0.35 - (breathOnT - 0.18) * 2.5);
    const w = 0.018 * s * big * ramp * (1 + Math.sin(now * 47) * 0.08 + Math.sin(now * 13) * 0.06);
    beam.scale.set(w, w, end);
    for (const L of beamLayers) { L.material.uniforms.uTime.value = now; L.material.uniforms.uLen.value = end / s; }
    // streaking sparks racing along the beam
    for (let i = 0; i < 9; i++) {
      const d = Math.random() * end, ang = Math.random() * 6.283, rr = w * rnd(1.5, 6);
      const ox = (_p1.x * Math.cos(ang) + _p2.x * Math.sin(ang)) * rr, oy = (_p1.y * Math.cos(ang) + _p2.y * Math.sin(ang)) * rr, oz = (_p1.z * Math.cos(ang) + _p2.z * Math.sin(ang)) * rr;
      const sp = rnd(3, 6) * s, out = rnd(0.05, 0.4) * s / Math.max(rr, 1e-4) * w * 2;
      streak(origin.x + fwd.x * d + ox, origin.y + fwd.y * d + oy, origin.z + fwd.z * d + oz, fwd.x * sp + ox * out * 40, fwd.y * sp + oy * out * 40, fwd.z * sp + oz * out * 40, rnd(0.004, 0.008) * s, 0.045, rnd(0.18, 0.4), Math.random() < 0.35 ? WHITE : Math.random() < 0.5 ? LAV : PURPLE, 0, 1.5);
    }
    if (breathTick <= 0) {
      const tdt = Math.max(0.016, 0.05 - breathTick); breathTick = 0.05;
      const p = v3(); let firstD = -1, firstB = null;
      breathPlant(origin, fwd, end, 0.04 * big);
      // sweep: fill in the rays between last tick's aim and this one so a quick swipe cuts clean through
      const prev = laserPrev.lengthSq() > 0 && breathOnT > 0.06 ? laserPrev : fwd;
      const ang = prev.angleTo(fwd), steps = Math.min(6, Math.max(1, Math.ceil(ang * 1.5 / 0.08)));
      _sw.copy(fwd).sub(prev); _sw.y = 0;
      const sweepV = _sw.length() / tdt; // rad/s-ish of horizontal swipe
      if (_sw.lengthSq() > 1e-8) _sw.normalize();
      const rd = v3();
      for (let st = 1; st <= steps; st++) {
        rd.copy(prev).lerp(fwd, st / steps).normalize();
        let fd = -1;
        for (let d = 0.1; d < end; d += 0.035) {
          p.copy(origin).addScaledVector(rd, d);
          if (p.y < 0) break;
          for (const b of cands) {
            if (p.x < b.x0 - 0.05 || p.z < b.z0 - 0.05 || p.x > b.x0 + b.nx * CS + 0.05 || p.z > b.z0 + b.nz * CS + 0.05 || p.y > bHeight(b) + 0.05) continue;
            if (sweepV > 0.4) { b.push = b.push || v3(); b.push.copy(_sw).multiplyScalar(Math.min(1.4, 0.4 + sweepV * 0.25)); b.pushT = performance.now(); b.cutY = p.y; }
            const n = carveBuilding(b, p.x, p.y, p.z, 0.035 * big, rd, 1.0, 0.03);
            if (n) { if (fd < 0) fd = d; if (st === steps && firstD < 0) { firstD = d; firstB = b; } if (st === steps) for (let k = 0; k < 2; k++) emit(fire, p.x, p.y, p.z, rnd(-0.8, 0.8), rnd(0, 1), rnd(-0.8, 0.8), 0.012, 0.35, Math.random() < 0.5 ? PURPLE : WHITE, 0, 1); }
          }
          if (st === steps && p.y < 0.08) hitCars(p, 0.03 * big, fwd);
          if (fd >= 0 && d - fd > 1.0 * s) break; // cuts about a meter deep
        }
      }
      laserPrev.copy(fwd);
      for (let d = 0.2; d < end; d += 0.15) breathHelis(p.copy(origin).addScaledVector(fwd, d), 0.1 * s, fwd.clone().multiplyScalar(1.2));
      if (end < len) { p.copy(origin).addScaledVector(fwd, end); puff(p.x, 0.02, p.z, 0.04, 1, 0x7b1fa2); }
      // burning impact point where the beam first bites
      const hp = firstD >= 0 ? v3().copy(origin).addScaledVector(fwd, firstD) : end < len ? v3().copy(origin).addScaledVector(fwd, end) : null;
      if (hp) {
        fx.laserMark(hp, firstB, firstD < 0); // glowing purple scorch line
        flash(hp, 0xe040fb, rnd(0.3, 0.42) * s * big, 0.1);
        flash(hp, 0xffffff, rnd(0.1, 0.16) * s * big, 0.08);
        for (let i = 0; i < 6; i++) streak(hp.x, hp.y, hp.z, -fwd.x * rnd(0.5, 1.5) + rnd(-1.4, 1.4), rnd(0.3, 2.0), -fwd.z * rnd(0.5, 1.5) + rnd(-1.4, 1.4), 0.005 * s, 0.035, rnd(0.3, 0.6), Math.random() < 0.5 ? WHITE : LAV, -4, 0.3);
      }
    }
  } else if (kind === 'ice') {
    for (let i = 0; i < 5; i++) emit(fire, origin.x, origin.y, origin.z, fwd.x * 2.6 * s + rnd(-0.35, 0.35) * s * big, fwd.y * 2.6 * s + rnd(-0.3, 0.3) * s, fwd.z * 2.6 * s + rnd(-0.35, 0.35) * s * big, rnd(0.02, 0.04) * s * big, rnd(0.5, 0.8), Math.random() < 0.5 ? CYAN : WHITE, 0, 1);
    // glittering frost needles swirling in the blast
    for (let i = 0; i < 4; i++) { const sp = rnd(2, 3.5) * s, sw = rnd(0.4, 1.0) * s; streak(origin.x, origin.y, origin.z, fwd.x * sp + (_p1.x * rnd(-1, 1) + _p2.x * rnd(-1, 1)) * sw, fwd.y * sp + rnd(-0.4, 0.4) * sw, fwd.z * sp + (_p1.z * rnd(-1, 1) + _p2.z * rnd(-1, 1)) * sw, 0.004 * s, 0.022, rnd(0.4, 0.8), Math.random() < 0.5 ? WHITE : FROST, -0.6 * s, 1.6); }
    if (breathTick <= 0) {
      breathTick = 0.07;
      const len = 2.4 * s, cands = rayCandidates(origin, len);
      const hit = firstHit(origin, fwd, len, 0.05, cands);
      const tip = hit ? hit.p : origin.clone().addScaledVector(fwd, len * 0.7);
      emit(dust, tip.x + rnd(-0.06, 0.06) * s, tip.y, tip.z + rnd(-0.06, 0.06) * s, rnd(-0.15, 0.15), rnd(-0.05, 0.1), rnd(-0.15, 0.15), rnd(0.05, 0.09) * s * big, rnd(0.9, 1.4), 0xd8f6ff);
      if (hit) {
        flash(hit.p, 0x4dd0e1, rnd(0.22, 0.3) * s * big, 0.16);
        for (let i = 0; i < 2; i++) emit(debris, hit.p.x, hit.p.y, hit.p.z, -fwd.x * rnd(0.3, 0.8) + rnd(-0.6, 0.6), rnd(0.4, 1.2), -fwd.z * rnd(0.3, 0.8) + rnd(-0.6, 0.6), rnd(0.008, 0.016) * s, rnd(0.8, 1.3), ICE);
        for (let i = 0; i < 3; i++) streak(hit.p.x, hit.p.y, hit.p.z, rnd(-1.2, 1.2), rnd(-0.2, 1.2), rnd(-1.2, 1.2), 0.004 * s, 0.03, rnd(0.25, 0.5), WHITE, -2, 1);
      }
      breathHelis(origin.clone().addScaledVector(fwd, hit ? hit.d * 0.5 : 1), 0.4 * s, v3(0, -0.5, 0));
      breathPlant(origin, fwd, hit ? hit.d : len, 0.06 * big);
      if (hit && hit.b) { freezeAt(hit.p, 0.15 * big); fx.frostAt(hit.p, big, hit.b); fx.extinguish(hit.p, 0.2); }
      if (hit) freezeCars(hit.p, 0.15 * big);
      if (hit && hit.p.y < 0.15) fx.iceAt(hit.p, big); // slippery ice on the street
    }
  }
}
// ---------------------------------------------------------------- mech boss (every third city, see boss.js)
let bossCount = 0, bossDoneLevel = 0;
const standEye = () => (renderer.xr.isPresenting ? standH : DESK_EYE) * scale(); // standing eye height above the ground
const boss = createBoss(scene, {
  popup, flash, streak, puff, confetti, shockwave, tone, noise: noiseHit, sfx,
  say(text, color, life = 1.4) {
    const s = scale(), c = camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.9 * s); c.y -= 0.3 * s; // low, so it doesn't hide the mech
    popup(text, c, 0.42 * s, color, life);
  },
  carve: (p, r, dir, power) => carveWorld(p, r, dir, power),
  hurt(kind, pos, dmg) { // boss hits come out of your health; the rainbow beam arrives as many small silent ticks
    hurtPlayer(dmg ?? 8, pos, kind === 'punch' ? 'BONK!' : null);
  },
  score: (pts, pos, word) => addScore(pts, pos, word),
  shootGoo: (from, to) => shootBall(from, to),
  buzz(i, ms) { for (const h of hands) buzz(h, i, ms); },
  duck: (a, secs) => Music.duck(a, secs),
  defeated(M) {
    bossDoneLevel = level; state = 'celebrate'; celebrateT = 7;
    Music.stinger('win'); sfx.fanfare(); persona.victory(monster, scale(), { beside: false, dur: 6.5 });
    showBanner(`${mechOf(M).name} DEFEATED!`, '#ff9100', 'BIGGEST MONSTER IN TOWN!', '#ffffff', 6.5);
    if (!SANDBOX && Trophies.beatMech(M.id)) showBanner('🏆 NEW TROPHY! 🏆', '#ffd600', `⚙️ ${mechOf(M).name} GEAR for your Trophy Room!`, '#ffffff', 3.4);
    saveProgress(level + 1); resetHealth();
    for (const k of POWER_KEYS) active[k] = 0;
  },
});
const bossPush = (dx, dz) => { dolly.position.x += dx; dolly.position.z += dz; };
function bossCtx(dt) {
  camera.getWorldPosition(camW);
  return { dt, eye: camW, fwd: camDir(), ground: dolly.position.y, s: scale(), stand: standEye(), xr: renderer.xr.isPresenting, thunder: active.thunder > 0, hands, push: bossPush };
}
// a robot copy of one of the other kaiju drops into what's left of the city
function startBoss(again) {
  if (SANDBOX) return;
  const others = MONSTERS.filter(m => m.id !== monster.id);
  const M = again || others[bossCount++ % others.length];
  for (const h of helis) { h.alive = false; h.g.visible = false; h.respawn = 1e9; }
  for (const b of balls) { b.life = 0; b.m.visible = false; }
  for (const sh of shells) { sh.life = 0; sh.m.visible = false; }
  starPanel.visible = false; towerStar.visible = false; afterWin.reset();
  state = 'play';
  if (!again) showBanner('WARNING!', '#ff1744', `${mechOf(M).name} IS COMING!`, '#ffffff', 3.2);
  boss.start(M, bossCtx(0));
  Music.stinger('level');
}

// after a city falls you keep smashing, then pick Next City or Victory Lap (afterwin.js)
const afterWin = createAfterWin({
  scene, camera, font: COMIC_FONT,
  nextLabel: () => mechNext() ? 'A Mech Is Coming!' : `On to City ${level + 1}!`,
  onNext() {
    paper.show(); // THE DAILY STOMP front page, photo taken before the city goes (newspaper.js)
    starPanel.visible = false; sfx.pop(); haptics.play('levelup');
    if (mechNext()) startBoss(); // every third city: boss battle
    else { startLevel(level + 1); state = 'play'; showBanner(`LEVEL ${level}`, '#ffd600', cityLine()); }
  },
  onTrophies() { starPanel.visible = false; sfx.pop(); trophyBoard.open(scale()); },
  onLap() {
    starPanel.visible = false; sfx.fanfare(); haptics.play('win');
    const c = camera.getWorldPosition(v3()), s = scale();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; confetti(c.x + Math.cos(a) * 0.6 * s, c.y + 0.2 * s, c.z + Math.sin(a) * 0.6 * s, 14, 0.9); }
    showBanner('VICTORY LAP!', '#ffd600', 'Smash all you want!', '#ffffff', 3);
  },
});
// the Trophy Room inside the headset (trophyvr.js)
const trophyBoard = createTrophyBoard({
  scene, camera, font: COMIC_FONT, unlocks: UNLOCKS, trophies: Trophies,
  mechs: () => MONSTERS.map(m => { const mech = mechOf(m); return { name: mech.name, beaten: Trophies.mechs[mech.mechOf.id] || 0 }; }),
  onChange() { rebuildMonster(); showcaseBuild(monster); portraitsStale = true; sfx.power(); haptics.play('switch'); },
});
// leaving a city: a goofy newspaper front page with a photo of your monster in the wreck (newspaper.js)
const paper = createNewspaper({
  scene, camera, renderer, font: COMIC_FONT, dress: (m) => Trophies.dress(m), wearHat, tone, noise: noiseHit,
  buzz(i, ms) { for (const h of hands) buzz(h, i, ms); }, hide: () => [dolly, body, starPanel, towerStar, dust.mesh],
  info: () => ({ M: monster, level, theme: cityTheme().name, pct: destroyedCells / totalCells, score, goals: goals.map(g => g.done), s: scale(), ground: dolly.position.y,
    mech: bossDoneLevel === level && boss.M ? mechOf(boss.M).name : null, next: mechNext() ? 'boss' : 'city' }),
});
// a fallen city goes quiet: the helicopters fly home, so the smashing after the win is just for fun
function calmCity() {
  for (const h of helis) { h.alive = false; h.g.visible = false; h.respawn = 1e9; }
  for (const b of balls) { b.life = 0; b.m.visible = false; }
  for (const sh of shells) { sh.life = 0; sh.m.visible = false; }
}

// ---------------------------------------------------------------- sandbox helpers
function sandboxCity(lv) { startLevel(lv); state = 'play'; showBanner(`CITY ${lv}`, '#ffd600', 'Sandbox: smash away!', '#ffffff', 2); }
if (SANDBOX) {
  const panel = document.createElement('div'); panel.id = 'sbPanel';
  panel.innerHTML = '<b>SANDBOX</b>' + POWER_KEYS.map((k, i) => `<button data-p="${k}">${POWERS[k].emoji} ${i + 5}</button>`).join('') + '<button data-c="new">🏙️ New city (N)</button><button data-c="re">🔁 Rebuild (B)</button>';
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || state === 'menu') return;
    if (b.dataset.p) givePower(b.dataset.p); else sandboxCity(b.dataset.c === 'new' ? level % 6 + 1 : level);
    e.stopPropagation();
  });
  panel.addEventListener('mousedown', (e) => e.stopPropagation());
  document.body.appendChild(panel);
}

// ---------------------------------------------------------------- level flow
let orbTimer = 4;
function startLevel(lv) {
  level = lv; celebrateT = 0;
  clearBanners();
  boss.clear(); afterWin.reset();
  buildCity(level);
  for (const h of helis) { scene.remove(h.g); h.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
  helis.length = 0;
  if (!SANDBOX) {
    for (let i = 0; i < Math.min(1 + level, 6); i++) { const h = makeHeli(); helis.push(h); resetHeli(h); }
    for (let i = 0; i < Math.min(1 + Math.floor((level - 1) / 2), 3); i++) { const h = makeHeli(true); helis.push(h); resetHeli(h); h.shootT = rnd(8, 12); }
  }
  for (const sh of shells) { sh.life = 0; sh.m.visible = false; }
  resetHealth();
  for (const o of orbs) freeOrb(o); orbs.length = 0;
  for (const m of meteors) scene.remove(m.g); meteors.length = 0;
  for (const b of balls) { b.life = 0; b.m.visible = false; }
  dolly.position.set(0, 0, 0); dolly.updateMatrixWorld(true);
  thrower.reset(); heliGrab.reset(); trainGrab.reset();
  buildCars(Math.min(18 + level * 6, 44));
  setupGoals(level);
  rig.snapFeet();
  orbTimer = 4; energy = 1;
  if (lv > 1) Music.stinger('level');
  saveProgress(lv);
  updateHud();
}
// saved progress: the city you are on, so next time you continue from there (only once a real game is going)
// `crushed`: this city already fell and its mech is still to come, so Continue goes straight to the mech
function saveProgress(lv, crushed = false) {
  if (!gameStarted || SANDBOX) return;
  Trophies.remember({ level: lv, score, bossCount });
  Save.set('crushed', crushed ? lv : 0);
}
const mechNext = () => level % 3 === 0 && bossDoneLevel !== level; // every third city ends with a mech fight

// ---------------------------------------------------------------- input: desktop
const keys = {};
let yaw = 0, pitch = -0.25, locked = false;
let deskPound = -1, poundCD = 0;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyM') Music.toggle();
  if (state === 'menu' || mode !== 'desk' || isPaused(false)) return;
  if (afterWin.key(e.code)) return;
  if (e.code === 'Space') { e.preventDefault(); if (poundCD <= 0) { poundCD = 1; deskPound = 0.25; } }
  if (e.code === 'KeyR') roar();
  if (e.code === 'KeyQ') switchMonster(1);
  if (SANDBOX) {
    const pk = ['Digit5', 'Digit6', 'Digit7', 'Digit8'].indexOf(e.code);
    if (pk >= 0) givePower(POWER_KEYS[pk]);
    if (e.code === 'KeyN') sandboxCity(level % 6 + 1);
    if (e.code === 'KeyB') sandboxCity(level);
  }
  const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (digit >= 0) switchMonster(0, MONSTERS[digit]);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const dropKeys = () => { for (const k in keys) keys[k] = false; }; // a key let go in another window never tells us
addEventListener('blur', dropKeys);
renderer.domElement.addEventListener('mousedown', (e) => {
  if (mode !== 'desk' || state === 'menu') return;
  if (Touch.active) return;
  if (!locked) { renderer.domElement.requestPointerLock?.(); return; }
  const h = hands.find(x => x.side === (e.button === 2 ? 'left' : 'right'));
  if (h && h.punch < 0) { h.punch = 0; shakeGoo(0.14, h.world); }
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!locked || mode !== 'desk') return;
  yaw -= e.movementX * 0.0025; pitch = clamp(pitch - e.movementY * 0.0025, -1.3, 1.2);
});
// ---------------------------------------------------------------- input: touch (iPad / tablets, see touch.js)
Touch.init({
  look(dx, dy) { yaw -= dx; pitch = clamp(pitch - dy, -1.3, 1.2); },
  punch(side) { const h = hands.find(x => x.side === side); if (h && h.punch < 0) { h.punch = 0; shakeGoo(0.14, h.world); } },
  roar: () => roar(),
  pound() { if (poundCD <= 0) { poundCD = 1; deskPound = 0.25; } },
  switchMonster: () => switchMonster(1),
  pause() { $('pause').style.display = 'flex'; },
  state: () => ({ energy, overheat, cooldown: COOLDOWN, superOn: active.super > 0, emoji: monster.emoji, color: '#' + new THREE.Color(monster.glow || monster.skin).getHexString() }),
  onActivate() { touchLabels(); if (state !== 'menu' && mode === 'desk') { Touch.show(true); $('keys').style.display = 'none'; } },
});
function touchLabels() { if (Touch.active) $('btnDesk').textContent = '👆 Play with Touch'; }
touchLabels();
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (mode === 'desk' && state !== 'menu') { $('pause').style.display = locked ? 'none' : 'flex'; if (!locked) dropKeys(); }
});

// ---------------------------------------------------------------- menu
const monBox = $('monsters');
const titleCase = (t) => t.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
for (const m of MONSTERS) {
  const d = document.createElement('div'); d.className = 'mon' + (m === monster ? ' sel' : '');
  const hex = '#' + new THREE.Color(m.skin).getHexString(), spk = '#' + new THREE.Color(m.glow || m.spike).getHexString();
  // the flat face shows until the real 3D portrait is drawn (paintPortraits)
  d.innerHTML = `<div class="face" style="background:${hex}"><b style="left:10px;border-bottom-color:${spk}"></b><b style="left:25px;border-bottom-color:${spk}"></b><b style="right:10px;border-bottom-color:${spk}"></b><i></i></div><img class="port" alt="">${m.name}<small>${m.emoji} ${titleCase(m.breathName)}</small>`;
  d.style.background = new THREE.Color(m.belly).getStyle();
  d.onclick = () => { initAudio(); if (setMonster(m) === false) return; showcaseBuild(m, true); sfx.roar(); }; // pops in with a roar and a breath demo
  monBox.appendChild(d);
}
// card portraits: each monster drawn by the real rig (with its colours and hat), redrawn when the Trophy Room changes them
const portraits = new Portraits();
let portraitsStale = false;
function paintPortraits() {
  MONSTERS.forEach((m, i) => {
    let url = null;
    try { url = portraits.draw(renderer, Trophies.dress(m), wearHat, 120); } catch (e) { console.warn('portrait', e); }
    const card = monBox.children[i];
    if (url) { card.querySelector('.port').src = url; card.classList.add('has-port'); }
  });
}
paintPortraits();
// your monster's level and XP, under the cards (XP is shared by all monsters)
const lvStrip = document.createElement('div'); lvStrip.className = 'lvstrip'; monBox.after(lvStrip);
function drawLevel() {
  const L = lvl.level, max = L >= MAX_LEVEL, nx = nextRewards(), pct = Math.round(lvl.frac * 100);
  lvStrip.innerHTML = `<b>⭐ ${monster.name} · Lv ${L}</b><div class="lvbar"><div style="width:${max ? 100 : pct}%"></div></div>`
    + `<span>${max ? 'MAX LEVEL!' : nx.length ? `Next: ${nx.join(' + ')}` : `${pct}%`}</span>`;
  menuLevelTag();
}
menuLevelTag = () => { const tag = $('stageBreath'); if (tag) tag.textContent = `${monster.emoji} ${titleCase(monster.breathName)} · Lv ${lvl.level}`; };
drawLevel();
function setMonster(m) {
  if (gameStarted && knockedOut.has(m.id) && !knockedOut.has(monster.id)) { tone('square', 200, 120, 0.15, 0.1); return false; } // resting until this city is beaten
  monster = m; Save.set('monster', m.id);
  [...monBox.children].forEach((c, i) => c.classList.toggle('sel', MONSTERS[i] === m));
  rebuildMonster();
  showcaseBuild(m);
  drawLevel();
}
// Change monster in the middle of a game (B/Y in VR, Q or 1-3 on a computer).
let switchCD = 0;
function switchMonster(step, to) {
  if (state === 'menu' || switchCD > 0 || koT > 0) return;
  let m = to;
  if (!m) for (let i = 1; i <= MONSTERS.length; i++) { const c = MONSTERS[(MONSTERS.indexOf(monster) + step * i + MONSTERS.length * 4) % MONSTERS.length]; if (!knockedOut.has(c.id)) { m = c; break; } }
  if (!m || m === monster) return;
  if (knockedOut.has(m.id)) { popup(`${m.name} IS KNOCKED OUT!`, camera.getWorldPosition(v3()).addScaledVector(camDir(), 0.9 * scale()), 0.4 * scale(), '#9e9e9e', 1.2); return; }
  switchCD = 0.6;
  breathSoundOn(false);
  setMonster(m);
  energy = 1; overheat = 0;
  const c = camera.getWorldPosition(v3());
  puff(c.x, 0.1, c.z, 0.25 * scale(), 10, m.skin);
  confetti(c.x, 0.4 * scale(), c.z, 30, 1);
  showBanner(`${m.name}!`, '#' + new THREE.Color(m.glow || m.skin).getHexString(), `${m.emoji} ${m.breathName}: ${m.breathHint}`, '#ffffff', 2.4);
  sfx.roar(); Music.stinger('power');
  haptics.play('switch');
}
async function checkXR() {
  const note = $('xrnote');
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'No headset here. Open this page on the Quest to play in VR.' : 'VR needs an https:// address.'; return; }
  try {
    if (await navigator.xr.isSessionSupported('immersive-vr')) $('btnVR').disabled = false;
    if (await navigator.xr.isSessionSupported('immersive-ar')) $('btnAR').disabled = false;
    if ($('btnVR').disabled) note.textContent = 'No headset here. Open this page on the Quest to play in VR.';
  } catch (e) { note.textContent = 'VR is not available here.'; }
}
checkXR();

let gameStarted = false, startFresh = false;
// Continue / Start Fresh choice on the menu (only shown once there is a city past the first to go back to)
const resumeRow = document.createElement('div'); resumeRow.className = 'resume'; resumeRow.id = 'resume';
document.querySelector('#menu .btns').before(resumeRow);
function drawResume() {
  const lv = gameStarted ? level : Trophies.save?.level || 1;
  resumeRow.style.display = lv > 1 && !SANDBOX ? '' : 'none';
  resumeRow.innerHTML = `<button type="button" data-r="go" class="${startFresh ? '' : 'on'}">▶ Continue City ${lv}</button><button type="button" data-r="new" class="${startFresh ? 'on' : ''}">🔄 Start Fresh</button>`;
}
resumeRow.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; startFresh = b.dataset.r === 'new'; drawResume(); });
drawResume();
const trophyRoom = createTrophyRoom({
  monsters: MONSTERS, mechOf, levelFrac: () => lvl.frac,
  onChange() { rebuildMonster(); showcaseBuild(monster, true); drawLevel(); paintPortraits(); initAudio(); sfx.roar(); },
});
initMenuExtras({ sandbox: SANDBOX }); // Sandbox Mode button + Reset Progress (reset.js)
function beginPlay(m) {
  mode = m;
  initAudio();
  if (active.grow <= 0) targetScale = BASE_SCALE;
  dolly.scale.setScalar(targetScale); dolly.updateMatrixWorld(true);
  if (!gameStarted || startFresh) {
    const sv = startFresh || SANDBOX ? null : Trophies.save;
    gameStarted = true; startFresh = false;
    score = sv ? sv.score || 0 : 0; bossCount = sv ? sv.bossCount || 0 : 0; bossDoneLevel = 0;
    knockedOut.clear(); for (const k of POWER_KEYS) active[k] = 0;
    const crushed = sv ? Save.num('crushed', 0) : 0; // read before startLevel saves again
    startLevel(sv ? Math.max(1, sv.level | 0) : 1);
    if (crushed === level && mechNext()) { saveProgress(level, true); calmCity(); towerStar.visible = false; afterWin.offer(); }
  }
  if (new URLSearchParams(location.search).has('boss') && !boss.active) setTimeout(startBoss, 1500); // ?boss=1 jumps straight to a boss battle
  state = boss.beaten && celebrateT > 0 ? 'celebrate' : 'play'; // left during a mech win: pick the party up again, Next City comes after it
  $('menu').style.display = 'none';
  const desk = m === 'desk';
  $('hud').style.display = desk ? 'block' : 'none';
  if (SANDBOX) $('sbPanel').style.display = desk ? 'flex' : 'none';
  $('cross').style.display = desk ? 'block' : 'none';
  $('keys').style.display = desk && !Touch.active ? 'block' : 'none';
  Touch.show(desk && Touch.active);
  deskRig.visible = desk;
  const ar = m === 'ar'; if (ar) swapHiddenGoals();
  world.setAR(ar); life.setAR(ar);
  setTimeout(() => showBanner(`LEVEL ${level}`, '#ffd600', `${monster.breathName}: ${monster.breathHint}`), 400);
  if (SANDBOX) setTimeout(() => { if (state === 'play') showBanner('SANDBOX MODE', '#00e676', m === 'desk' ? 'Nothing attacks. Powers: 5-8 or the buttons' : 'Nothing attacks. Grab any orb!', '#ffffff', 3); }, 2000);
  setTimeout(() => { if (state === 'play') showBanner('SWITCH MONSTERS', '#80d8ff', m === 'desk' ? (Touch.active ? 'Tap 🔄 anytime' : 'Press Q or 1-3 anytime') : 'Press B or Y anytime', '#ffffff', 2.4); }, 3600);
  setTimeout(() => { const d = daily.today(); if (state === 'play' && !d.done) showBanner('📅 DAILY CHALLENGE', '#ff9100', `${d.text} (${d.have}/${d.need})`, '#ffffff', 2.6); }, 6200);
}
function backToMenu() {
  state = 'menu';
  if (portraitsStale) { portraitsStale = false; paintPortraits(); } // new colours or hats picked in the headset
  haptics.stop();
  for (const tr of trails) tr.hide();
  drawResume(); trophyRoom.refresh(); drawLevel(); daily.refresh();
  $('menu').style.display = 'flex'; $('pause').style.display = 'none';
  $('hud').style.display = 'none'; $('cross').style.display = 'none'; $('keys').style.display = 'none';
  if (SANDBOX) $('sbPanel').style.display = 'none';
  Touch.show(false);
  thrower.reset(); heliGrab.reset(); trainGrab.reset();
  breathSoundOn(false);
  if (document.pointerLockElement) document.exitPointerLock();
}
async function startXR(type) {
  initAudio();
  try {
    const session = await navigator.xr.requestSession(type, { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => {
      camera.position.set(0, DESK_EYE, 0); camera.quaternion.identity();
      world.setAR(false); life.setAR(false);
      backToMenu(); mode = 'desk';
    });
    await renderer.xr.setSession(session);
    beginPlay(type === 'immersive-ar' ? 'ar' : 'vr');
  } catch (e) { $('xrnote').textContent = 'Could not start: ' + e.message; }
}
$('btnVR').onclick = () => startXR('immersive-vr');
$('btnAR').onclick = () => startXR('immersive-ar');
$('btnDesk').onclick = () => { beginPlay('desk'); if (!Touch.active) renderer.domElement.requestPointerLock?.(); };
$('btnResume').onclick = () => { if (!Touch.active) renderer.domElement.requestPointerLock?.(); $('pause').style.display = 'none'; };
$('btnMenu').onclick = () => backToMenu();

// ---------------------------------------------------------------- HUD (desktop)
let hudT = 0;
const cityFrac = () => afterWin.won || boss.active ? 1 : Math.min(1, destroyedCells / totalCells / WIN_PCT); // how close the city is to falling
function updateHud() {
  $('hudName').textContent = `${monster.name}  ⭐ MONSTER LV ${lvl.level} (${Math.floor(lvl.frac * 100)}%)`;
  $('hudScore').textContent = score.toLocaleString();
  $('hudLevel').textContent = level;
  const hv = healthOf();
  $('hudHP').style.width = (hpShown / MAX_HP * 100) + '%';
  $('hudHP').style.background = hv > 60 ? '#00e676' : hv > 30 ? '#ffc400' : '#ff1744';
  $('hudHPName').textContent = koT > 0 ? `${monster.name} KNOCKED OUT!` : `❤ HEALTH ${Math.ceil(hv)}   ` + MONSTERS.map(m => knockedOut.has(m.id) ? '❌' : m.emoji).join(' ');
  $('hudBar').style.width = cityFrac() * 100 + '%';
  $('hudBreath').style.width = (active.super > 0 ? 100 : energy * 100) + '%';
  $('hudBreathName').textContent = overheat > 0 ? `${monster.emoji} RECHARGING... ${Math.ceil(overheat)}` : `${monster.emoji} ${active.super > 0 ? 'SUPER ' : ''}${monster.breathName} ${Touch.active ? '' : '(hold F)'}`;
  const fight = boss.active && !boss.beaten; // a mech fight has one goal
  $('hudCityName').textContent = fight ? '🏙️ CITY CRUSHED!' : `🏙️ CITY SMASHED ${Math.floor(cityFrac() * 100)}%`;
  $('goals').innerHTML = (fight ? `<div>🤖 Beat ${mechOf(boss.M).name}!</div>` : goals.map(g => `<div class="${g.done ? 'done' : ''}">${g.done ? '⭐' : '☆'} ${g.text}${g.done || g.need === 1 ? '' : ` <span>${g.have}/${g.need}</span>`}${goalHint(g) ? ` <span>(${goalHint(g)})</span>` : ''}</div>`).join('')) + daily.hudLine();
  $('powers').textContent = POWER_KEYS.filter(k => active[k] > 0).map(k => `${k === 'super' ? monster.emoji : POWERS[k].emoji} ${POWERS[k].name} ${Math.ceil(active[k])}`).join('   ');
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Timer();
let menuT = 0, turnLatch = false, smokeT = 0;
const lastCam = v3(), camW = v3(), tmp = v3(), dir = v3();

function readXRInput() {
  let move = null;
  for (const h of hands) {
    const gp = h.src?.gamepad; if (!gp) continue;
    const b = gp.buttons.map(x => x.pressed);
    const just = (i) => b[i] && !h.btn[i];
    const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
    if (h.side === 'left') { if (Math.hypot(ax[0], ax[1]) > 0.15) move = ax; }
    else {
      if (!turnLatch && Math.abs(ax[0]) > 0.65) { snapTurn(ax[0] > 0 ? -Math.PI / 6 : Math.PI / 6); turnLatch = true; }
      if (Math.abs(ax[0]) < 0.3) turnLatch = false;
      if (Math.abs(ax[0]) < 0.4 && Math.hypot(ax[0], ax[1]) > 0.15 && !move) move = [0, ax[1]];
    }
    h.squeeze = gp.buttons[1] ? Math.max(gp.buttons[1].value || 0, b[1] ? 0.5 : 0) : 0; // analog grip, throw.js holds on a light squeeze
    if (just(4)) roar();
    if (just(5)) switchMonster(1);
    h.trigger = !!b[0];
    h.btn = b;
  }
  return move;
}
function snapTurn(a) {
  camera.getWorldPosition(camW);
  dolly.position.sub(camW).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(camW);
  dolly.rotateY(a);
}

// feed the adaptive soundtrack what is happening right now
function updateMusic(dt) {
  let heli = 0, shots = 0;
  for (const h of helis) if (h.alive && !h.falling) heli++;
  for (const b of balls) if (b.life > 0) shots++;
  for (const b of shells) if (b.life > 0) shots++;
  if (boss.active) { heli += 6; shots += Math.round(boss.threat * 3); } // boss battle: the score goes all out
  Music.update(dt, { state: afterWin.celebrating ? 'celebrate' : state, paused: $('pause').style.display === 'flex', combo, powers: active, helis: heli, shots, hit: splatT > 0, level });
}
const lifeBody = v3(), lastBodyPos = v3();
// paused: the pause card is up (computer, iPad, phone), or the headset's own menu is open over the game
let wasPaused = false;
function isPaused(xr) {
  if (state === 'menu') return false;
  return xr ? renderer.xr.getSession()?.visibilityState === 'visible-blurred' : $('pause').style.display === 'flex' || Touch.held;
}
function loop() {
  clock.update();
  const raw = clock.getDelta(), rdt = Math.min(raw, 0.05);
  const dt = rdt * fx.timeScale; // the world slows down for a big topple; your head and claws never do
  const t = clock.getElapsed();
  const xr = renderer.xr.isPresenting;
  updateMusic(rdt);
  if (isPaused(xr)) { // the whole city holds still
    if (!wasPaused) { wasPaused = true; breathSoundOn(false); haptics.stop(); afterWin.update(0, { on: state === 'play', xr, s: scale(), hands, paused: true }); } // paused: its screen buttons step aside
    renderer.render(scene, camera); return;
  }
  wasPaused = false;
  haptics.update();

  world.update(dt, camera.getWorldPosition(_v));
  fx.update(dt, t, rdt);
  wobble.update(dt);
  life.update(dt, t, { hands, body: camera.getWorldPosition(lifeBody), play: state === 'play', scale: scale() });
  citizens.update(dt, t, { hands, body: lifeBody, play: state === 'play', scale: scale() });
  extras.update(dt, t, { hands, body: lifeBody, lastBody: lastBodyPos, play: state === 'play', scale: scale() });
  lastBodyPos.copy(lifeBody);
  afterWin.update(dt, { on: state === 'play', xr, s: scale(), hands, paused: $('pause').style.display === 'flex', keyHints: !Touch.active, busy: trophyBoard.isOpen }); // Next City / Victory Lap buttons
  trophyBoard.update(rdt, { on: state === 'play' && xr && afterWin.choosing, s: scale(), hands });
  paper.update(rdt, { on: state === 'play', xr, s: scale(), hands }); // the newspaper front page

  if (state === 'menu' && !xr) {
    menuT += dt * 0.12;
    dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0); dolly.scale.setScalar(1);
    camera.position.set(Math.cos(menuT) * 6, 3.2, Math.sin(menuT) * 6);
    camera.lookAt(0, 0.3, 0);
    deskRig.visible = false; body.visible = false;
    updateCommon(dt, t);
    renderer.render(scene, camera);
    const stage = $('stage'), sr = stage && stage.offsetWidth > 0 ? stage.getBoundingClientRect() : null;
    if (sr) showcase.render(renderer, dt, sr.left + sr.width / 2, sr.top + sr.height * 0.46, innerWidth, innerHeight); // your monster, beside the menu
    return;
  }
  body.visible = true;
  if (state === 'menu') { updateCommon(dt, t); renderer.render(scene, camera); return; }

  // ---- input & locomotion
  let move = null;
  const s = scale();
  if (xr) {
    move = readXRInput();
    // arm-swing walking: pump both controllers like running to walk where you look
    const ys = [0, 1].map(i => { const h = hands.find(x => x.side === (i ? 'right' : 'left')); return h && h.ready && h.grip.visible ? h.grip.position.y - camera.position.y : null; });
    const swing = armSwing.update(rdt, ys);
    if (!move && swing > 0) move = [0, -swing * 1.35];
  } else {
    camera.position.set(0, DESK_EYE, 0); camera.rotation.set(pitch, yaw, 0);
    if (fx.shake > 0) { const k = fx.shake * fx.shake * 0.025; camera.rotation.x += rnd(-k, k); camera.rotation.y += rnd(-k, k); } // screen shake: flat screens only, never in VR
    const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx || mz) move = [mx, mz];
    const tm = Touch.move(); if (tm) move = tm;
    for (const h of hands) { h.trigger = !!keys.KeyF || Touch.breath; h.squeeze = !!keys.KeyG || Touch.grab; }
  }
  if (move && state !== 'celebrate') {
    const fwd = camDir();
    const right = tmp.set(-fwd.z, 0, fwd.x);
    const sp = 1.5 * s * rdt * gooSlow() * (koT > 0 ? 0 : 1);
    dolly.position.addScaledVector(fwd, -move[1] * sp).addScaledVector(right, move[0] * sp);
  }
  camera.getWorldPosition(camW);
  const lim = cityHalf + 0.2 - 0.07 * scale(); // the elevated railway rings the city: it's the edge of the play space
  if (Math.abs(camW.x) > lim) dolly.position.x -= camW.x - Math.sign(camW.x) * lim;
  if (Math.abs(camW.z) > lim) dolly.position.z -= camW.z - Math.sign(camW.z) * lim;

  // ---- grow / shrink (keep the head where it is while scaling)
  if (active.grow <= 0) targetScale = BASE_SCALE;
  if (Math.abs(s - targetScale) > 0.001) {
    const ns = s + clamp(targetScale - s, -rdt * 1.2, rdt * 1.2);
    camera.getWorldPosition(camW);
    dolly.scale.setScalar(ns); dolly.updateMatrixWorld(true);
    camera.getWorldPosition(tmp);
    dolly.position.x += camW.x - tmp.x; dolly.position.z += camW.z - tmp.z;
  }

  // ---- hands
  const S = scale();
  dolly.updateMatrixWorld(true);
  for (const h of hands) {
    const claw = xr ? h.xrClaw : h.deskClaw;
    if (!claw) continue;
    if (!xr) { // desktop punch animation
      const left = h.side === 'left';
      if (h.punch >= 0) {
        h.punch += rdt;
        const p = Math.sin(Math.min(h.punch / 0.28, 1) * Math.PI);
        claw.position.set((left ? -0.2 : 0.2) * (1 - p * 0.75), -0.2 + p * 0.14, -0.38 - p * 0.62);
        if (h.punch > 0.28) h.punch = -1;
      } else claw.position.set(left ? -0.2 : 0.2, -0.2 + Math.sin(t * 3 + h.i) * 0.006, -0.38);
      if (deskPound >= 0) claw.position.y = -0.2 - Math.sin(Math.min(deskPound / 0.25, 1) * Math.PI) * 0.15;
    }
    const tracked = xr ? (h.grip.visible && h.ready) : true;
    h.active = tracked;
    if (!tracked) { h.init = false; h.speed = 0; h.vel.set(0, 0, 0); continue; } // coming back somewhere else is not a punch
    claw.userData.tip.getWorldPosition(h.world);
    h.local.copy(h.world); dolly.worldToLocal(h.local);
    if (!h.init) { h.prevLocal.copy(h.local); h.init = true; h.settle = xr ? 0.15 : 0; }
    if (h.settle > 0) { h.settle -= raw; h.prevLocal.copy(h.local); h.speed = 0; } // tracking just returned: let the hand settle first
    tmp.copy(h.local).sub(h.prevLocal).divideScalar(Math.max(raw, 0.001)); // real time, so a slow frame doesn't look like a fast swing
    h.prevLocal.copy(h.local);
    h.speed = h.speed * 0.4 + tmp.length() * 0.6; // m/s in body units
    h.vel.copy(tmp).applyQuaternion(dolly.quaternion).multiplyScalar(S);
    const thunder = active.thunder > 0;
    const king = lvl.level >= 10 && !thunder; // Kaiju King: a soft golden shimmer around the claws
    claw.userData.glow.visible = thunder || king;
    claw.userData.glow.material.color.setHex(thunder ? 0x80d8ff : 0xffd54f);
    if (king) { claw.userData.glow.material.opacity = 0.12 + 0.06 * Math.sin(t * 3 + h.i); claw.userData.glow.scale.setScalar(0.9); }
    else if (thunder) claw.userData.glow.material.opacity = 0.22;
    if (thunder) { claw.userData.glow.scale.setScalar(1 + Math.sin(t * 40 + h.i) * 0.15); if (Math.random() < 0.04) sfx.zap(); }
    const cs = (thunder ? 1.35 : 1) * lvl.mods.claw;
    claw.scale.set((h.side === 'left' ? -1 : 1) * cs, cs, cs);
    // hand pose: talons curl round a held car (or follow the grip button), and clench into a fist on a fast swing or punch
    const punching = xr ? h.speed > 1.0 : (h.punch >= 0 || deskPound >= 0);
    claw.userData.pose(rdt, thrower.holds(h) || heliGrab.holds(h) || trainGrab.holds(h) ? 1 : (h.squeeze || 0), punching || thunder ? 1 : 0);
  }
  if (deskPound >= 0) { deskPound += rdt; if (deskPound > 0.25) { deskPound = -1; groundPound(); } }
  poundCD -= rdt; roarCD -= rdt; switchCD -= rdt;

  const lh = hands.find(h => h.side === 'left');
  if (lh && xr && lh.xrClaw && wrist.parent !== lh.xrClaw) { lh.xrClaw.add(wrist); wrist.scale.x = -1; }
  wrist.visible = xr;

  fx.closeup.update(rdt, dt, scale()); // knuckle crumbs ride the claws as they are now; wisps and embers (closeup.js)
  if (state === 'play') playUpdate(dt, t, xr);
  else if (state === 'celebrate') {
    breathSoundOn(false); beam.visible = false; muzzle.visible = false;
    celebrateT -= dt;
    if (Math.random() < dt * 4) { camera.getWorldPosition(camW); confetti(camW.x + rnd(-3, 3), rnd(2, 3.5), camW.z + rnd(-3, 3), 40, 1.2); tone('sine', rnd(300, 900), 100, 0.4, 0.1); }
    updateStars(dt);
    if (boss.active) boss.update(bossCtx(dt)); // the gear pile settles
    if (celebrateT <= 0) {
      starPanel.visible = false;
      state = 'play'; afterWin.offer(); // after a mech fight: keep smashing, then pick Next City or Victory Lap (afterwin.js)
    }
  }

  updateBody(rdt, xr);
  persona.update(rdt, t, { state: afterWin.celebrating ? 'celebrate' : state, M: monster, s: scale(), moving: !!move, busy: hands.some(h => h.trigger || h.speed > 1.2) });
  camera.getWorldPosition(camW);
  for (const h of hands) trails[h.i].update(rdt, t, h.active ? Trophies.equip.trail : null, h.world, h.speed, scale(), camW);
  lvl.update(rdt, camW);
  updateCommon(dt, t);
  if (xr) { wristT -= dt; if (wristT <= 0) { wristT = 0.25; drawWrist(); } }
  else { hudT -= dt; if (hudT <= 0) { hudT = 0.12; updateHud(); } }
  renderer.render(scene, camera);
  crowded = renderer.info.render.triangles > (xr ? 2 : 1) * 385000;
}

function playUpdate(dt, t, xr) {
  const s = scale();
  camera.getWorldPosition(camW);
  comboT -= dt; if (comboT <= 0) { combo = 0; lastMult = 1; }
  updateTowerStar(dt, t);
  popT -= dt;

  // ---- claws vs buildings, helis, balls, orbs
  for (const h of hands) {
    if (!h.active || koT > 0) continue;
    const thunder = active.thunder > 0;
    if (goo > 0 && xr && h.speed > 1.6) shakeGoo(Math.min(h.speed, 5) * dt * 0.12, h.world);
    if (h.speed > 0.8 + goo * 0.6) {
      dir.copy(h.vel).normalize();
      const r = (thunder ? 0.2 : 0.05 + Math.min(h.speed, 4) * 0.018) * s * gooWeak() * lvl.mods.punch;
      hitPlant(h.world, r);
      for (const b of buildings) {
        if (!sphereNearBuilding(b, h.world.x, h.world.y, h.world.z, r + 0.08)) continue;
        if (t - b.hitT[h.i] < 0.09) continue;
        const n = carveBuilding(b, h.world.x, h.world.y, h.world.z, r, dir, clamp(h.speed / 2, 0.7, 2.2), 0.1 * s);
        if (n) { b.hitT[h.i] = t; buzz(h, Math.min(1, 0.25 + n * 0.08), 40 + Math.min(n, 12) * 6); haptics.play('wobble', Math.min(1, 0.45 + n * 0.05), h); if (thunder) sfx.zap(); }
        if (n) fx.closeup.smash(xr ? h.xrClaw : h.deskClaw, b, n, s); // a few crumbs of it land on your knuckles (closeup.js)
      }
      for (const hl of helis) if (hl.alive && !hl.falling && hl.g.position.distanceTo(h.world) < 0.13 * s) { knockHeli(hl, h.vel); buzz(h, 1, 120); }
      for (const tr of trees) if (tr.alive && Math.hypot(tr.x - h.world.x, tr.z - h.world.z) < 0.08 * s + 0.05 && h.world.y < 0.3 * tr.s) knockTree(tr, dir);
      if (h.world.y < 0.12 * s && hitCars(h.world, 0.05 * s, h.vel)) buzz(h, 0.6, 60);
    }
    for (const bl of balls) if (bl.life > 0 && bl.m.position.distanceTo(h.world) < 0.1 * s) { bl.life = 0; bl.m.visible = false; sfx.pop(); for (let i = 0; i < 8; i++) streak(bl.m.position.x, bl.m.position.y, bl.m.position.z, rnd(-1.5, 1.5), rnd(0, 1.5), rnd(-1.5, 1.5), 0.01 * s, 0.02, rnd(0.4, 0.7), GOO_GREEN, -4, 0.5); addScore(25, bl.m.position.clone(), 'SPLAT BACK!'); buzz(h, 0.4, 40); }
    for (const o of [...orbs]) if (o.position.distanceTo(h.world) < 0.16 * s * lvl.mods.grab) collectOrb(o);
  }
  for (const o of [...orbs]) if (Math.hypot(o.position.x - camW.x, o.position.z - camW.z) < 0.28 * s) collectOrb(o);

  // ---- mech boss
  if (boss.active) { boss.update(bossCtx(dt)); camera.getWorldPosition(camW); }

  // ---- ground pound (VR): both fists slammed downward low
  if (xr) {
    const head = (camW.y - dolly.position.y);
    for (const h of hands) if (h.active && h.vel.y < -2.0 * s && (h.world.y - dolly.position.y) < head * 0.55) h.downT = t;
    if (poundCD <= 0 && hands.every(h => t - h.downT < 0.25)) { poundCD = 1.2; groundPound(); hands.forEach(h => h.downT = -10); }
  }

  // ---- trampling: your legs chew through the bottom of anything you walk into
  const bodyR = 0.16 * s;
  for (const b of buildings) {
    if (!sphereNearBuilding(b, camW.x, CS, camW.z, bodyR)) continue;
    if (t - b.walkT < 0.12) continue;
    b.walkT = t;
    dir.set(b.x - camW.x, 0, b.z - camW.z).normalize();
    carveBuilding(b, camW.x, CS * 0.9, camW.z, bodyR, dir, 1.0, 0.05);
  }
  for (const tr of trees) if (tr.alive && Math.hypot(tr.x - camW.x, tr.z - camW.z) < bodyR + 0.05) knockTree(tr, dir.set(tr.x - camW.x, 0, tr.z - camW.z).normalize());
  hitCars(v3(camW.x, 0, camW.z), bodyR, null); // stomp on cars

  // ---- signature breath
  updateBreath(dt, koT <= 0 && hands.some(h => h.trigger));
  updateTimers(dt);
  const grip = (h) => koT <= 0 ? h.squeeze : 0;
  heliGrab.update(dt, t, xr, grip, (h) => thrower.holds(h) || trainGrab.holds(h));
  trainGrab.update(dt, t, xr, grip, (h) => thrower.holds(h) || heliGrab.holds(h));
  thrower.update(dt, t, xr, (h) => h.squeeze && koT <= 0 && !heliGrab.holds(h) && !trainGrab.holds(h));
  updateCars(dt);

  // ---- meteors
  if (active.meteor > 0) { meteorTimer -= dt; if (meteorTimer <= 0) { meteorTimer = 0.45 * lvl.mods.meteor; spawnMeteor(); } }
  for (const m of [...meteors]) {
    m.t += dt / m.dur;
    m.g.position.lerpVectors(m.from, m.to, Math.min(m.t, 1));
    emit(fire, m.g.position.x, m.g.position.y, m.g.position.z, rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2), rnd(0.05, 0.09), 0.5, 0xffffff);
    if (m.t >= 1) { meteorImpact(m.g.position); scene.remove(m.g); meteors.splice(meteors.indexOf(m), 1); }
  }

  // ---- power timers
  for (const k of POWER_KEYS) if (active[k] > 0) { active[k] -= dt; if (active[k] <= 0) { active[k] = 0; if (k !== 'meteor') popup(`${POWERS[k].name} OVER`, camW.clone().addScaledVector(camDir(), 1.0 * s), 0.5 * s, '#cccccc', 1.2); } }

  // ---- orb spawning
  orbTimer -= dt;
  if (orbTimer <= 0) {
    if (SANDBOX) { orbTimer = 2; const have = new Set(orbs.map(o => o.userData.key)); const miss = POWER_KEYS.find(k => !have.has(k)); if (miss) spawnOrb(miss); }
    else { orbTimer = rnd(9, 15); if (orbs.length < 2) spawnOrb(); }
  }
  for (const o of [...orbs]) {
    const u = o.userData; u.t += dt; u.life -= dt;
    o.position.y = u.baseY + Math.sin(u.t * 2) * 0.04 * s;
    u.ring.rotation.x = u.t * 1.5; u.ring.rotation.y = u.t;
    if (u.life <= 0) { freeOrb(o); orbs.splice(orbs.indexOf(o), 1); }
  }

  // ---- helicopters
  for (const h of helis) {
    if (!h.alive) { h.respawn -= dt; if (h.respawn <= 0) resetHeli(h); continue; }
    if (h.grabbed) continue; // in a claw or thrown: heligrab.js moves it
    h.rotor.rotation.y += dt * 40; h.tail.rotation.x += dt * 70;
    if (h.falling) {
      h.vel.y += GRAV * 0.6 * dt; h.g.position.addScaledVector(h.vel, dt);
      h.g.rotation.y += h.spin * dt; h.g.rotation.z += dt * 3;
      if (Math.random() < 0.5) emit(dust, h.g.position.x, h.g.position.y, h.g.position.z, 0, 0.1, 0, 0.04, 0.8, 0x666666);
      if (h.g.position.y < 0.05) {
        confetti(h.g.position.x, 0.1, h.g.position.z, 40, 1.4); puff(h.g.position.x, 0.05, h.g.position.z, 0.12, 5);
        sfx.pop(); sfx.crash(1.2); popup('+300', h.g.position.clone().setY(0.3), 0.3 * scale(), '#69f0ae');
        h.alive = false; h.g.visible = false; h.respawn = rnd(5, 9);
      }
      continue;
    }
    h.ang += h.spd * dt * (h.stun > 0 ? 3 : 1);
    const tx = camW.x + Math.cos(h.ang) * h.rad * s, tz = camW.z + Math.sin(h.ang) * h.rad * s;
    const eye = Math.max(0.9, (camW.y - dolly.position.y) / s);
    const ty = (h.hgt * eye * 0.95 + Math.sin(t * 1.3 + h.bob) * 0.06) * s;
    const p = h.g.position;
    const ox = p.x, oz = p.z;
    p.x += (tx - p.x) * Math.min(1, dt * 0.9); p.y += (ty - p.y) * Math.min(1, dt * 1.2); p.z += (tz - p.z) * Math.min(1, dt * 0.9);
    if (h.stun > 0) { h.stun -= dt; h.g.rotation.y += dt * 12; h.g.rotation.z = Math.sin(t * 20) * 0.3; }
    else {
      h.g.rotation.y = Math.atan2(p.x - camW.x, p.z - camW.z);
      h.g.rotation.z = clamp((p.x - ox) * 10, -0.3, 0.3); h.g.rotation.x = clamp((p.z - oz) * 10, -0.3, 0.3) * 0.5;
      h.shootT -= dt;
      if (h.gun) { // aim for 1.3 s with a blinking light and rising beeps, then fire where you were
        if (h.aimT > 0) {
          h.aimT -= dt;
          const blink = Math.sin(h.aimT * (12 + (1.3 - h.aimT) * 20)) > 0;
          h.sight.material.opacity = blink ? 1 : 0.3; h.sight.scale.setScalar(0.12 + (1.3 - h.aimT) * 0.08);
          if (blink && Math.random() < dt * 8) tone('square', 900 + (1.3 - h.aimT) * 900, 900 + (1.3 - h.aimT) * 900, 0.05, 0.04);
          if (h.aimT <= 0) { h.sight.material.opacity = 0; fireShell(p.clone(), camW.clone().add(tmp.set(0, -0.08 * s, 0))); }
        } else if (h.shootT <= 0 && koT <= 0) { h.shootT = rnd(6, 9) - Math.min(level, 4) * 0.4; if (p.distanceTo(camW) < 4.5 * s) h.aimT = 1.3; }
      } else if (h.shootT <= 0) { h.shootT = rnd(5, 8) - Math.min(level, 4) * 0.5; if (p.distanceTo(camW) < 4 * s) shootBall(p.clone(), camW.clone().add(tmp.set(0, -0.05, 0))); }
    }
  }
  for (const b of balls) {
    if (b.life <= 0) continue;
    b.life -= dt; b.m.position.addScaledVector(b.vel, dt); b.m.rotation.x += dt * 5;
    const wob = 1 + Math.sin(t * 18 + b.life * 7) * 0.18; b.m.scale.set(wob, 2 - wob, wob); // wobbly glob
    if (Math.random() < 0.5) streak(b.m.position.x, b.m.position.y, b.m.position.z, rnd(-0.1, 0.1), -0.2, rnd(-0.1, 0.1), 0.008 * s, 0.05, 0.5, GOO_GREEN, -2, 0);
    if (b.m.position.distanceTo(camW) < 0.17 * s) {
      b.life = 0; sfx.splat(); addGoo(0.45); combo = 0; lastMult = 1;
      for (let i = 0; i < 10; i++) streak(b.m.position.x, b.m.position.y, b.m.position.z, rnd(-1.5, 1.5), rnd(-0.5, 1.2), rnd(-1.5, 1.5), 0.012 * s, 0.02, rnd(0.4, 0.8), GOO_GREEN, -4, 0.5);
      for (const h of hands) buzz(h, 0.5, 100);
    }
    if (b.life <= 0 || b.m.position.y < 0) { b.life = 0; b.m.visible = false; }
  }

  for (const b of shells) {
    if (b.life <= 0) continue;
    b.life -= dt; b.m.position.addScaledVector(b.vel, dt);
    if (Math.random() < 0.6) emit(dust, b.m.position.x, b.m.position.y, b.m.position.z, 0, 0.05, 0, 0.02 * s, 0.6, 0x9e9e9e);
    if (b.m.position.distanceTo(camW) < 0.16 * s) { b.life = 0; shellBoom(b.m.position, true); sfx.boom(); hurtPlayer(14, null, pick(['KA-BLAM!', 'OUCH!', 'BOOM!'])); }
    for (const h of hands) if (b.life > 0 && h.active && b.m.position.distanceTo(h.world) < 0.12 * s) { // punched it away!
      b.life = 0; shellBoom(b.m.position, false); sfx.pop(); addScore(40, b.m.position.clone(), 'BOOM BACK!'); buzz(h, 0.6, 60);
    }
    if (b.life > 0 && (b.m.position.y < 0.02 || hitAt(b.m.position))) { b.life = 0; shellBoom(b.m.position, false); carveWorld(b.m.position.clone(), 0.06, b.vel.clone().normalize(), 0.8); }
    if (b.life <= 0) b.m.visible = false;
  }

  // ---- smokestacks puff smoke
  smokeT -= dt;
  if (smokeT <= 0) {
    smokeT = 0.35;
    for (const c of caps) if (c.alive && c.kind === 'cooling' && Math.hypot(c.p.x - camW.x, c.p.z - camW.z) < 7 * s && Math.random() < 0.7) {
      emit(dust, c.p.x + rnd(-0.03, 0.03), c.p.y + c.s.y, c.p.z + rnd(-0.03, 0.03), rnd(-0.03, 0.03), rnd(0.1, 0.16), rnd(-0.03, 0.03), 0.07, 2.6, 0xffffff);
    }
    for (const c of caps) if (c.alive && c.kind === 'stack' && Math.hypot(c.p.x - camW.x, c.p.z - camW.z) < 6 * s && Math.random() < 0.6) {
      emit(dust, c.p.x, c.p.y + c.s.y, c.p.z, rnd(-0.03, 0.03), rnd(0.12, 0.2), rnd(-0.03, 0.03), 0.035, 2.2, 0xbdbdbd);
    }
  }

  // ---- win check
  if (!SANDBOX && !boss.active && !afterWin.won && destroyedCells / totalCells >= WIN_PCT) {
    // the city fell, but the smashing doesn't stop: afterwin.js offers Next City or Victory Lap in a moment
    afterWin.win(); calmCity(); Music.stinger('win');
    resetHealth(); // everyone is rested: no knockout or low-health warning can spoil the win
    if (mechNext()) saveProgress(level, true); else saveProgress(level + 1); // saved now, not only when Next City is pressed
    sfx.fanfare(); persona.victory(monster, scale(), { beside: true, dur: 8.5 });
    showBanner('CITY CRUSHED!', '#ff9100', 'Keep Smashing!', '#ffffff', 5);
    haptics.play('win');
    showStars();
  }
  if (afterWin.choosing && starPanel.visible) starPanel.visible = false; // the buttons take over from the goals panel
}

function knockTree(tr, d) {
  tr.alive = false;
  const top = tr.round ? treeBall : treeTop;
  top.setMatrixAt(tr.ti, ZERO); treeTrunk.setMatrixAt(tr.i, ZERO);
  top.instanceMatrix.needsUpdate = true; treeTrunk.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < 4; i++) emit(debris, tr.x, 0.12 * tr.s, tr.z, d.x * rnd(0.3, 1) + rnd(-0.4, 0.4), rnd(0.6, 1.4), d.z * rnd(0.3, 1) + rnd(-0.4, 0.4), 0.035 * tr.s, 2.5, pick([0x3f9b4a, 0x4caf50, 0x2e7d32]));
  addScore(5, v3(tr.x, 0.2, tr.z), null);
}

// feed the body rig where your head is
let standH = 1.5;
const _hq = new THREE.Quaternion();
function updateBody(dt, xr) {
  const s = scale();
  camera.getWorldPosition(tmp);
  camera.getWorldQuaternion(_hq);
  _e.setFromQuaternion(_hq, 'YXZ');
  const eyeH = Math.max(0.5, (tmp.y - dolly.position.y) / s);
  standH = clamp(Math.max(standH - dt * 0.01, eyeH), 1.0, 1.9); // remember standing height so crouching bends the knees
  const stand = xr ? standH : DESK_EYE;
  rig.update(dt, { head: tmp, yaw: _e.y, ground: dolly.position.y, unit: s, stand, eye: xr ? eyeH : DESK_EYE, beat: armSwing.speed > 0.1 ? armSwing.beat : -1 });
  bodyShadow.update(dt, state !== 'menu');
}

function updateCommon(dt, t) {
  flushCity();
  updateDebris(dt); updateDust(dt); updateFire(dt); updateStreaks(dt); updateFlashes(dt); updatePopups(dt);
  for (const r of [...rings]) {
    r.t += dt / 0.6;
    r.m.scale.setScalar(0.05 + r.t * r.radius);
    r.m.material.opacity = 0.8 * (1 - r.t);
    if (r.t >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(rings.indexOf(r), 1); }
  }
  updateHealth(dt, t); updatePlantMarks(t);
  if (goo > 0 && state === 'play') goo = Math.max(0, goo - dt * 0.07);
  if (state !== 'play') goo = 0;
  gooMsgT -= dt; splatT = goo;
  if (goo > 0.01) { splat.visible = true; splat.material.opacity = Math.min(0.85, goo * 1.1); splat.position.y = -goo * 0.01 + Math.sin(t * 2) * 0.002; } else splat.visible = false;
  for (const h of hands) { if (h.xrClaw) gooClaw(h.xrClaw); if (h.deskClaw) gooClaw(h.deskClaw); }
}

startLevel(1);
renderer.setAnimationLoop(loop);
window.__kaiju = {
  hands, rig, armSwing, get state() { return state; }, get score() { return score; }, get pct() { return destroyedCells / totalCells; }, get totalCells() { return totalCells; },
  breathHelis, givePower, SANDBOX, hurtPlayer, healPlayer, get health() { return healthOf(); }, get koT() { return koT; }, knockedOut, spawnHealthOrb, fireShell, shells,
  addGoo, get goo() { return goo; }, shootBall: (a, b) => shootBall(a, b),
  goals: () => goals, tallest: () => tallest, goalEvent, forceWin: () => { destroyedCells = totalCells; }, drawWrist, wristCanvas, wrist, launchCar: (c) => launchCar(c, v3(0, 1, 0)),
  fx, boss, startBoss, buildings: () => buildings, caps: () => caps, carveWorld, groundPound, roar, collectOrb, spawnOrb, orbs, active, helis, startLevel, POWERS, renderer, scene, camera, dolly,
  extras, citizens, Trophies, trophyRoom, lvl, persona, showcase, trails, get level() { return level; }, get cityPlan() { return cityPlan; }, trees: () => trees, plantCheck, loop,
  writeCar, get carMeshes() { return carMeshes; }, life, makeHeli, thrower, haptics, blastAt, wobble, checkSupport, setMonster(id) { monster = MONSTERS.find(m => m.id === id); rebuildMonster(); }, setPitch(p) { pitch = p; }, setEnergy(e) { energy = e; }, get overheat() { return overheat; }, get cars() { return cars; }, setYaw(y) { yaw = y; },
};
Object.assign(window.__kaiju, { bodyShadow });
Object.assign(window.__kaiju, { afterWin, trophyBoard });
Object.assign(window.__kaiju, { paper }); // newspaper front page (newspaper.js)
Object.assign(window.__kaiju, { heliGrab, trainGrab, train: life.train });
Object.assign(window.__kaiju, { daily }); // Daily Challenge (daily.js)
Object.assign(window.__kaiju, { cityTheme }); // which themed city this is (citythemes.js)
Object.assign(window.__kaiju, { dirtyAll() { for (const b of buildings) dirtyM.add(b); }, packFaces, flushCity, blockMesh: () => blockMesh, faceMeshes: () => faceBufs.map(F => F.mesh) });
// test hooks for the pop-up / banner queue
window.__kaiju.ui = { tick: updatePopups, showBanner, popup, bannerQ, popups, comboSp, banner, subBanner, get bannerLife() { return bannerLife; }, get bannerText() { return bannerText; } };
