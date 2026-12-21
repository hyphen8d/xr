// KAIJU STOMP: the newspaper front page. When you leave a city (Next City), a goofy front page of
// THE DAILY STOMP spins in, the old-movie way: a big headline about your rampage, a photo of your
// monster posing in the wreck (taken by News Copter 7 the moment you leave), and a few silly stories.
// Like an old monster movie, the paper is alarmed and grumpy: the town wants its city back and nobody
// throws the monster a party. Nobody is ever hurt: everyone hopped or ran to safety.
//
// The photo: a full monster (head and arms, in its victory pose) stands where you stand, a camera
// hovers up and out in front of it, and one frame is drawn into a corner of the game canvas and copied
// out (like the menu portraits). Your own claws, body and every floating sign are hidden for that frame.
//
// It floats in front of you (VR and screen) and leaves by itself after a few seconds.
// Swat it with a claw (VR), or tap, click or press a key (screen) to toss it early.
//
//   const paper = createNewspaper({ scene, camera, renderer, font, dress, wearHat, tone, noise, buzz, hide, info })
//     hide()  objects to hide for the photo (your body, panels...)
//     info()  { M, level, theme, pct, score, goals: [done...], mech, next: 'boss' | 'city', s, ground }
//   paper.show()          take the photo now and spin the page in (call before the next city is built)
//   paper.update(dt, { on, xr, s, hands })
//   paper.hide()          toss it away now
//   paper.visible
// Test link: ?paper=1 shows a front page two seconds after you start playing.
import * as THREE from 'three';
import { MonsterRig } from './monster.js';
import { Face, bodyPose, fitArms, personaOf } from './personality.js';

const W = 1000, H = 1280;          // page canvas (px)
const PW = 0.44;                   // page width in metres (times monster scale)
const DIST = 0.62, DROP = 0.06;    // in front of the eyes, a little below them (times monster scale)
const SPIN = 1.0, STAY = 8;        // seconds to spin in, seconds before it leaves by itself
const INK = '#1d1b18', PAPER = '#f3ecd9', RED = '#d32f2f';
const TEST = /[?&]paper=1/.test(location.search);

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const _up = v3(0, 1, 0);

// ---------------------------------------------------------------- words
const VERBS = {
  gronk: ['GRILLS', 'GOBBLES UP', 'TOASTS', 'GRUMBLES THROUGH', 'STOMPS'],
  zazzra: ['ZAPS', 'ZIGZAGS THROUGH', 'ZONKS', 'SLICES UP', 'ZOOMS THROUGH'],
  blizzorak: ['FREEZES', 'BRRR-NGS DOWN', 'CHILLS OUT IN', 'SNOWBALLS', 'BONKS'],
  any: ['SMASHES', 'CRUNCHES', 'FLATTENS', 'STOMPS', 'WRECKS'],
};
const KICKERS = ['EXTRA! EXTRA!', 'BREAKING NEWS!', 'MONSTER ALERT!', 'READ ALL ABOUT IT!'];
const SUBS = [
  'Rush hour ruined! Everyone ran to safety, nobody is happy about it',
  'Flustered mayor calls emergency meeting, forgets own name',
  'Citizens hide in basements, shake fists from windows',
  'Insurance offices swamped: "Is monster damage covered?"',
  'Nobody hurt, everybody grumpy',
  'Army asks: "Has anyone tried saying please?"',
];
const QUOTES = [
  ['"I JUST washed that car!"', 'says a very grumpy driver.'],
  ['"It stepped right on my hot dog stand!"', 'says a local hot dog seller.'],
  ['"Somebody call... uh... somebody!"', 'says the flustered mayor.'],
  ['"My hat flew off! Who pays for hats?"', 'says an annoyed Bean Peep.'],
  ['"That was a brand new bridge!"', 'says the sobbing city builder.'],
  ['"I\'m going to be SO late for work."', 'says a commuter, from under a bench.'],
  ['"Go stomp somebody else\'s town!"', 'says a lady shaking her umbrella.'],
];
const WEATHER = ['Cloudy with a chance of rubble.', 'Dusty, then sunny.', 'Light showers of bricks.', 'Windy near big monsters.', 'Clear skies, giant footprints.'];

function headline(I) {
  const name = I.M.name.toUpperCase(), town = (I.theme || 'THE CITY').toUpperCase();
  if (I.mech) return pick([`${name} BEATS ${I.mech.toUpperCase()}!`, `${I.mech.toUpperCase()} IS SCRAP METAL!`, `${name} WINS THE ROBOT RUMBLE!`]);
  const verbs = VERBS[I.M.id] || VERBS.any;
  const opts = [`${name} ${pick(verbs)} ${town}!`, `${name} ${pick(VERBS.any)} ${town}!`];
  if (I.pct > 0.65) opts.push(`${town} TOTALLY TOPPLED!`);
  if (I.goals.length && I.goals.every(Boolean)) opts.push(`${name} DOES IT ALL!`);
  return pick(opts);
}

// ---------------------------------------------------------------- drawing
function wrap(g, text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
// biggest font (from max down) that fits text in maxLines lines of maxW
function fitFont(g, text, face, max, min, maxW, maxLines) {
  for (let fs = max; fs >= min; fs -= 4) {
    g.font = `${fs}px ${face}`;
    const lines = wrap(g, text, maxW);
    if (lines.length <= maxLines && lines.every((l) => g.measureText(l).width <= maxW)) return { fs, lines };
  }
  g.font = `${min}px ${face}`;
  return { fs: min, lines: wrap(g, text, maxW) };
}
function rule(g, y, x0 = 40, x1 = W - 40, w = 3) { g.fillStyle = INK; g.fillRect(x0, y, x1 - x0, w); }

function drawPage(cv, photo, I, font) {
  const g = cv.getContext('2d');
  const serif = 'Georgia, "Times New Roman", serif';
  // paper with soft, slightly yellowed edges
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
  vg.addColorStop(0, 'rgba(160,130,80,0)'); vg.addColorStop(1, 'rgba(160,130,80,0.22)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic'; g.fillStyle = INK;

  // top line
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  g.font = `bold 24px ${serif}`;
  g.textAlign = 'left'; g.fillText(`CITY ${I.level} EDITION`, 40, 52);
  g.textAlign = 'right'; g.fillText('FREE FOR MONSTERS', W - 40, 52);
  g.textAlign = 'center'; g.font = `italic 22px ${serif}`; g.fillText(date, W / 2, 52);
  rule(g, 66);
  // masthead
  g.font = `bold 112px ${serif}`;
  g.fillText('The Daily Stomp', W / 2, 172);
  rule(g, 192, 40, W - 40, 6); rule(g, 202);

  // kicker + headline
  g.fillStyle = RED; g.font = `30px ${font}`; g.fillText(I.kicker, W / 2, 246);
  g.fillStyle = INK;
  const hl = fitFont(g, I.headline, font, 104, 60, W - 80, 2);
  let y = 246 + hl.fs * 0.98;
  for (const l of hl.lines) { g.fillText(l, W / 2, y); y += hl.fs * 0.98; }
  y -= hl.fs * 0.98;
  g.font = `italic 30px ${serif}`;
  const sub = wrap(g, I.sub, W - 120);
  y += 44; for (const l of sub.slice(0, 2)) { g.fillText(l, W / 2, y); y += 36; }

  // photo
  const py = y - 8, pw = W - 80, ph = Math.round(pw * 0.5);
  g.fillStyle = INK; g.fillRect(36, py - 4, pw + 8, ph + 8);
  if (photo) {
    g.drawImage(photo, 40, py, pw, ph);
    // newsprint dots, just a hint
    g.globalAlpha = 0.07; g.fillStyle = '#000';
    for (let yy = py + 3; yy < py + ph; yy += 6) for (let xx = 40 + (((yy - py) / 6) % 2) * 3; xx < 40 + pw; xx += 6) g.fillRect(xx, yy, 2, 2);
    g.globalAlpha = 1;
  } else { g.fillStyle = '#9e9e9e'; g.fillRect(40, py, pw, ph); }
  g.fillStyle = INK; g.font = `italic 22px ${serif}`; g.textAlign = 'left';
  g.fillText(I.caption, 40, py + ph + 32);
  g.textAlign = 'right'; g.font = `bold 18px ${serif}`; g.fillText('PHOTO: NEWS COPTER 7', W - 40, py + ph + 32);

  // three columns
  const top = py + ph + 52, colW = (W - 80 - 40) / 3;
  rule(g, top);
  const cols = [40, 40 + colW + 20, 40 + (colW + 20) * 2];
  g.fillRect(cols[1] - 11, top + 14, 2, H - top - 40); g.fillRect(cols[2] - 11, top + 14, 2, H - top - 40);
  g.textAlign = 'left';
  // 1: the numbers
  let cy = top + 44;
  g.font = `28px ${font}`; g.fillText('BY THE NUMBERS', cols[0], cy); cy += 14;
  const done = I.goals.filter(Boolean).length;
  const nums = [[`${Math.min(100, Math.round(I.pct * 100))}%`, 'of the city smashed'], [I.score.toLocaleString('en-US'), 'monster points']];
  if (I.goals.length) nums.push([`${done} of ${I.goals.length}`, 'goals done']);
  cy += 12;
  for (const [big, small] of nums) {
    cy += 50; g.fillStyle = RED; g.font = `40px ${font}`; g.fillText(big, cols[0], cy);
    const bw = g.measureText(big).width + 10;
    g.fillStyle = INK; g.font = `21px ${serif}`;
    const sl = wrap(g, small, colW - bw);
    sl.slice(0, 2).forEach((l, i) => g.fillText(l, cols[0] + bw, cy - (sl.length > 1 ? 20 : 0) + i * 22));
  }
  // 2: what people said
  cy = top + 44;
  g.font = `28px ${font}`; g.fillText('CITIZENS FUME', cols[1], cy); cy += 40;
  g.font = `bold italic 25px ${serif}`;
  for (const l of wrap(g, I.quote[0], colW)) { g.fillText(l, cols[1], cy); cy += 30; }
  g.font = `23px ${serif}`;
  for (const l of wrap(g, I.quote[1] + ' Everyone got away safe.', colW)) { g.fillText(l, cols[1], cy); cy += 28; }
  // 3: weather + what's next
  cy = top + 44;
  g.font = `28px ${font}`; g.fillText('WEATHER', cols[2], cy); cy += 36;
  g.font = `23px ${serif}`;
  for (const l of wrap(g, I.weather, colW)) { g.fillText(l, cols[2], cy); cy += 28; }
  cy += 22;
  g.fillStyle = I.next === 'boss' ? RED : INK; g.font = `28px ${font}`;
  g.fillText(I.next === 'boss' ? 'MECH ALERT!' : 'COMING UP', cols[2], cy); cy += 36;
  g.fillStyle = INK; g.font = `23px ${serif}`;
  for (const l of wrap(g, I.nextText, colW)) { g.fillText(l, cols[2], cy); cy += 28; }
}

// ---------------------------------------------------------------- the module
export function createNewspaper({ scene, camera, renderer, font, dress = (m) => m, wearHat = () => {}, tone, noise, buzz = () => {}, hide = () => [], info }) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const page = new THREE.Mesh(new THREE.PlaneGeometry(PW, PW * H / W),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  page.renderOrder = 1004; page.visible = false; scene.add(page);

  // the monster that poses for the photo (only in the scene for that one frame)
  const fig = new THREE.Group();
  const rig = new MonsterRig(fig, { head: true, arms: true, renderOrder: 0 });
  const face = new Face();
  const photoCam = new THREE.PerspectiveCamera(48, 16 / 9, 0.05, 150);

  const P = { on: false, t: 0, out: -1, testT: TEST ? 2 : -1, prevDown: [false, false] };
  const anchor = { yaw: 0, x: 0, z: 0, y: 0, set: false };
  const eye = v3(), fwd = v3(), tgt = v3(), loc = v3(), spin = new THREE.Quaternion(), look = new THREE.Quaternion();

  function snap(I) {
    const canvas = renderer.domElement, pr = renderer.getPixelRatio();
    const pxW = Math.floor(Math.min(960, canvas.width, canvas.height * 16 / 9)), pxH = Math.floor(pxW * 9 / 16);
    if (pxW < 64) return null;
    const s = I.s, D = dress(I.M), stand = 1.25, Ht = stand * s;
    // where you stand and which way you face
    camera.getWorldPosition(eye); camera.getWorldDirection(fwd);
    const base = v3(eye.x, I.ground, eye.z);
    // News Copter 7 hovers out from the middle of town, so the wrecked city is behind your monster
    const out = v3(base.x, 0, base.z);
    if (out.length() < 1.2) out.set(fwd.x, 0, fwd.z);
    out.normalize();
    const camYaw = Math.atan2(out.x, out.z);
    const yaw = camYaw + Math.PI + 0.35; // the rig faces -z: turn it toward the camera, a little to one side
    // pose: its own victory pose, mid-roar
    if (rig.parts) rig.parts.traverse((o) => o.geometry?.dispose());
    rig.build(D); face.attach(rig.head, D); wearHat(rig.head);
    rig.lastRoot = null; rig.snapFeet();
    const k = s * stand / 1.6, pose = bodyPose(personaOf(D).pose, 1, 0.6, 0.3);
    const headQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch, yaw + pose.spin, pose.roll, 'YXZ'));
    scene.add(fig);
    for (let i = 0; i < 20; i++) {
      const hands = pose.hands.map((h) => ({
        pos: v3(h.x, h.y, h.z).multiplyScalar(k).applyAxisAngle(_up, yaw + pose.spin).add(base),
        quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, yaw + pose.spin + h.ry, 0, 'YXZ')),
      }));
      fitArms(rig, hands, yaw + pose.spin, s, stand);
      rig.update(1 / 30, { head: v3(base.x, base.y + Ht, base.z), yaw: yaw + pose.spin, ground: base.y, unit: s, stand, eye: stand, beat: -1, headQuat, hands });
    }
    face.update(1, 0.3); // a happy squint
    // the camera: up and out in front, looking down at the monster with the town behind
    photoCam.position.set(base.x + out.x * 1.55 * Ht, base.y + 1.05 * Ht, base.z + out.z * 1.55 * Ht);
    photoCam.lookAt(base.x - out.x * 0.3 * Ht, base.y + 0.5 * Ht, base.z - out.z * 0.3 * Ht);
    photoCam.aspect = 16 / 9; photoCam.updateProjectionMatrix(); photoCam.updateMatrixWorld();

    // hide you, and everything that floats in front of your eyes
    const hidden = [];
    const off = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    for (const o of hide()) off(o);
    off(page);
    scene.traverse((o) => { if (o.renderOrder >= 990 && o !== page) off(o); });

    const xrOn = renderer.xr.enabled, rt = renderer.getRenderTarget();
    const vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4()), st = renderer.getScissorTest(), auto = renderer.autoClear;
    let img = null;
    try {
      renderer.xr.enabled = false; renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, pxW / pr, pxH / pr); renderer.setScissor(0, 0, pxW / pr, pxH / pr); renderer.setScissorTest(true);
      renderer.autoClear = true;
      renderer.render(scene, photoCam);
      img = document.createElement('canvas'); img.width = pxW; img.height = pxH;
      img.getContext('2d').drawImage(canvas, 0, canvas.height - pxH, pxW, pxH, 0, 0, pxW, pxH);
    } catch (e) { img = null; }
    renderer.setViewport(vp); renderer.setScissor(sc); renderer.setScissorTest(st); renderer.autoClear = auto;
    renderer.xr.enabled = xrOn; renderer.setRenderTarget(rt);
    for (const o of hidden) o.visible = true;
    scene.remove(fig);
    return img;
  }

  // a whoosh as it spins in, a paper slap when it lands
  function whoosh() { noise?.(SPIN * 0.9, 'bandpass', 600, 2400, 0.12, 1.5); }
  function slap() { noise?.(0.12, 'highpass', 2500, 900, 0.3); tone?.('sine', 160, 60, 0.12, 0.25); buzz(0.4, 50); }
  function flutter() { noise?.(0.35, 'bandpass', 1800, 500, 0.1, 2); }

  function show() {
    const I0 = info();
    const I = { ...I0, goals: I0.goals || [] };
    I.kicker = pick(KICKERS);
    I.headline = headline(I);
    I.sub = pick(SUBS);
    I.quote = pick(QUOTES);
    I.weather = pick(WEATHER);
    const nice = I.M.name[0] + I.M.name.slice(1).toLowerCase();
    I.caption = I.mech ? `${nice} poses on the mech's gear pile.` : `${nice} caught gloating in the wreck of ${I.theme || 'the city'}.`;
    I.nextText = I.next === 'boss' ? 'A giant robot monster was spotted near town!' : `City ${I.level + 1}: who knows what's next?`;
    let photo = null;
    try { photo = snap(I); } catch (e) { photo = null; }
    drawPage(cv, photo, I, font);
    tex.needsUpdate = true;
    P.on = true; P.t = 0; P.out = -1; anchor.set = false; P.prevDown = [false, false];
    page.visible = true; page.scale.setScalar(0.01);
    whoosh();
  }
  function toss() { if (P.on && P.out < 0 && P.t > 0.4) { P.out = 0; flutter(); } }

  // screen: a tap, click or key tosses it
  addEventListener('pointerdown', () => toss(), true);
  addEventListener('keydown', () => toss(), true);

  return {
    show, hide: toss, canvas: cv,
    get visible() { return P.on; },
    update(dt, { on, xr, s, hands }) {
      if (P.testT > 0 && on) { P.testT -= dt; if (P.testT <= 0) show(); }
      if (!P.on) return;
      P.t += dt;
      if (P.t > SPIN + STAY) toss();
      // stay in front of you; glide over only once you walk or turn away
      camera.getWorldPosition(eye); camera.getWorldDirection(fwd);
      const yaw = Math.atan2(fwd.x, fwd.z);
      let dy = yaw - anchor.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      let snapNow = !anchor.set;
      if (!anchor.set || Math.abs(dy) > 0.7 || Math.hypot(eye.x - anchor.x, eye.z - anchor.z) > 0.3 * s) {
        anchor.yaw = yaw; anchor.x = eye.x; anchor.z = eye.z; anchor.y = eye.y; anchor.set = true;
      }
      anchor.y += (eye.y - anchor.y) * Math.min(1, dt * 3);
      tgt.set(anchor.x + Math.sin(anchor.yaw) * DIST * s, anchor.y - DROP * s, anchor.z + Math.cos(anchor.yaw) * DIST * s);
      page.position.lerp(tgt, snapNow ? 1 : 1 - Math.exp(-dt * 5));
      // face your eyes, then the spin-in (round and round, growing) or the toss (spins off and shrinks away)
      look.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, page.position, _up));
      let sc = 1, ang = 0;
      if (P.out >= 0) {
        P.out += dt;
        const p = Math.min(1, P.out / 0.5);
        sc = 1 - p; ang = -p * Math.PI * 3;
        page.position.y -= p * p * 0.3 * s;
        if (p >= 1) { P.on = false; page.visible = false; return; }
      } else if (P.t < SPIN) {
        const p = P.t / SPIN, e = 1 - Math.pow(1 - p, 3);
        sc = 0.02 + 0.98 * e + Math.sin(p * Math.PI) * 0.06; ang = (1 - e) * Math.PI * 6;
      } else if (P.t - dt < SPIN) slap();
      else sc = 1 + Math.max(0, 0.04 - (P.t - SPIN) * 0.12) * Math.sin((P.t - SPIN) * 30); // a little thump on landing
      spin.setFromAxisAngle(v3(0, 0, 1), ang);
      page.quaternion.copy(look).multiply(spin);
      page.scale.setScalar(sc * s);
      // VR: swat it away with a claw
      if (xr && hands && P.t > SPIN && P.out < 0) {
        page.updateMatrixWorld(true);
        hands.forEach((h, i) => {
          if (!h.active) return;
          loc.copy(h.world); page.worldToLocal(loc);
          const inside = Math.abs(loc.x) < PW * 0.55 && Math.abs(loc.y) < PW * 0.65 && Math.abs(loc.z) < 0.06;
          if (inside && !P.prevDown[i]) toss();
          P.prevDown[i] = inside;
        });
      }
    },
  };
}
