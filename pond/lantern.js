// Blossom Pond: the Gratitude Lantern, a short quiet ritual after each finished session (about 30 s).
//
//   1. The guide blossom drifts down to you and becomes a small flame.
//   2. The guide's words ask you to think of something you're thankful for (silently: nothing to pick
//      or type, Matthew 2026-12-17), while a paper lantern rises from the pond to your hands.
//   3. Touch the lantern with a hand (VR) or tap (screen) and the flame passes into it: glow, chime, rumble.
//   4. Give it a gentle push (or tap) and it floats out across the pond to become today's streak lantern
//      (scene.js floatLanterns). If today's lantern is already there, it joins it.
// Every step also moves on by itself after a while, so nobody gets stuck. The menu's Lantern switch
// (prefs.lantern) turns the ritual off, and Skip (screen) or Esc ends it early.
//
//   const lan = createLantern({ scene, camera, garden, guide, grips, buzz });
//   lan.start({ streak, vr, onDone })   lan.update(dt)   lan.tap()   lan.skip()   lan.active
// Draws while it runs: lantern, one shared glow, flame, words (4). The guide (5 draws) is hidden then,
// so the ritual always draws less than a breathing session does.
import * as THREE from 'three';
import { glowSprite, merge } from './scene.js';

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// how long each step lasts (seconds); WAIT and HOLD are the longest they wait for you
const T = { descend: 4, rise: 7, wait: 12, light: 1.8, hold: 10, float: 9, settle: 1.5 };

export function createLantern({ scene, camera, garden, guide, grips = [], buzz = () => {} }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);

  // the paper lantern: a round chochin (paper over bamboo ribs) between dark wooden caps, one mesh.
  // About the size of the streak lanterns on the pond (18 cm), so it simply becomes one of them.
  // Lambert, so the paper is shaded by daylight while unlit; when lit, it glows from inside (emissive).
  const prof = []; for (let i = 0; i <= 12; i++) { const k = i / 12; prof.push(new THREE.Vector2(0.03 + 0.055 * Math.sin(Math.PI * k), (k - 0.5) * 0.16)); }
  const body = new THREE.LatheGeometry(prof, 16), bc = new Float32Array(body.attributes.position.count * 3);
  for (let i = 0; i < body.attributes.position.count; i++) { // faint rib lines every 1/12 of the height
    const y = body.attributes.position.getY(i), rib = Math.abs(((y / 0.16 + 0.5) * 12) % 1 - 0.5) < 0.12 ? 0.86 : 1;
    bc[i * 3] = rib; bc[i * 3 + 1] = rib * 0.97; bc[i * 3 + 2] = rib * 0.92;
  }
  body.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  const paper = new THREE.Color(0xffffff), wood = new THREE.Color(0x3a2219), M = (y) => new THREE.Matrix4().makeTranslation(0, y, 0);
  const lanMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
  const lantern = new THREE.Mesh(merge([[body, new THREE.Matrix4(), paper],
    [new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14), M(0.089, 0), wood], [new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14), M(-0.089, 0), wood],
    [new THREE.TorusGeometry(0.02, 0.003, 4, 12).rotateX(0), M(0.112, 0), wood]]), lanMat);
  root.add(lantern);
  const UNLIT = new THREE.Color(0xfff6ea), LIT = new THREE.Color(0xffe4b8), GLOW_ON = new THREE.Color(0xff9a3a), GLOW_OFF = new THREE.Color(0x000000);
  // one warm glow, shared: it sits round the flame, then moves into the lantern when it's lit (saves a draw)
  const lanGlow = glowSprite(0xffa040, 0.8, 0); root.add(lanGlow);
  const flameGlow = lanGlow;

  // the flame: a small teardrop with a warm glow
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(Math.sin(Math.PI * t) * 0.022 * (1 - 0.55 * t), t * 0.07 - 0.02)); }
  const flame = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, fog: false }));
  root.add(flame);

  // the guide's quiet words: a canvas sprite redrawn only when the text changes (it fits long lines)
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const cx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
  label.scale.set(1.6, 0.4, 1); root.add(label);
  let shown = null;
  function words(big, small = '') {
    const key = big + '|' + small; if (key === shown) return; shown = key;
    cx.clearRect(0, 0, 1024, 256); cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
    cx.shadowColor = 'rgba(30,20,30,.85)'; cx.shadowBlur = 22;
    const line = (s, px, y, col) => { let p = px; do { cx.font = `300 ${p}px Georgia, "Times New Roman", serif`; p -= 4; } while (cx.measureText(s).width > 980 && p > 30); cx.fillStyle = col; cx.fillText(s, 512, y); };
    if (big) line(big, 84, small ? 108 : 150, 'rgba(255,255,255,.97)');
    if (small) line(small, 56, 200, 'rgba(255,248,240,.9)');
    tex.needsUpdate = true;
  }

  // ---- the ritual
  let step = '', t = 0, vr = false, onDone = null, target = null, joins = false, wantWords = false, chimed = false;
  const head = V(0, 0, 0), fwd = V(0, 0, -1), up = V(0, 1, 0), right = V(1, 0, 0);
  const from = V(0, 0, 0), hold = V(0, 0, 0), flameAt = V(0, 0, 0), rise = V(0, 0, 0), wordsAt = V(0, 0, 0), tmp = V(0, 0, 0), hand = V(0, 0, 0);
  const curve = new THREE.CubicBezierCurve3(V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0));
  const lastHand = [V(0, 0, 0), V(0, 0, 0)], handOk = [false, false];
  // a point in front of you: d ahead, h up, s to the right
  const ahead = (out, d, h, s = 0) => out.copy(head).addScaledVector(fwd, d).addScaledVector(up, h).addScaledVector(right, s);

  function start({ streak = 1, vr: inVR = false, onDone: done = null } = {}) {
    vr = inVR; onDone = done; t = 0; step = 'descend'; shown = null; wantWords = false; chimed = false;
    camera.updateMatrixWorld(); camera.getWorldPosition(head);
    if (vr) { // the headset: level with your head, whichever way you're looking down or up
      camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1); fwd.normalize(); up.set(0, 1, 0);
    } else { // the screen: centred in the view, which may be tilted down to the koi
      camera.getWorldDirection(fwd); up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    }
    right.crossVectors(fwd, up).normalize();
    ahead(hold, vr ? 0.48 : 1.05, vr ? -0.3 : -0.2); flameAt.copy(hold).addScaledVector(up, 0.17);
    ahead(wordsAt, 1.5, vr ? 0.06 : 0.2);
    // where it rises: the near part of the pond, on the way from you to the middle of the water
    const P = garden.pond, dx = head.x - P.x, dz = head.z - P.z, k = 0.62 / Math.hypot(dx / P.rx, dz / P.rz);
    rise.set(P.x + dx * k, -0.12, P.z + dz * k);
    // where it goes: today's streak lantern (the 7 on the pond are the last 7 days of the streak)
    const ls = garden.floatLanterns || [], n = Math.max(1, Math.min(ls.length, streak)), shownNow = ls.filter(l => l.visible).length;
    const tl = ls[n - 1]; target = tl ? tl.position.clone() : V(P.x, 0.08, P.z); joins = !!tl && n <= shownNow;
    from.copy(guide.root.position); guide.show(false);
    flame.position.copy(from); flame.material.opacity = 1; flameGlow.material.opacity = 0;
    lantern.position.copy(rise); lantern.scale.setScalar(0.6); lanMat.opacity = 1; lanMat.color.copy(UNLIT); lanMat.emissive.copy(GLOW_OFF); lanGlow.material.opacity = 0;
    label.position.copy(wordsAt); label.material.opacity = 0;
    flame.visible = lanGlow.visible = true; root.visible = true;
    for (let i = 0; i < 2; i++) handOk[i] = false;
  }
  function next(s) { step = s; t = 0; }
  function finish() { root.visible = false; step = ''; const d = onDone; onDone = null; if (d) d(); }

  function chime(notes) { // a soft little bell, in tune with the koto (uses the garden's sound, if it has started)
    const L = camera.children.find(c => c.type === 'AudioListener'); if (!L) return;
    const ctx = L.context, out = L.getInput(), t0 = ctx.currentTime + 0.03;
    notes.forEach(([f, at, v]) => {
      for (const [m, a, len] of [[1, 1, 3.5], [2.01, 0.3, 2], [3.9, 0.12, 1.1]]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
        g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(v * a, t0 + at + 0.01); g.gain.setTargetAtTime(0, t0 + at + 0.01, len / 4);
        o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + len + 0.2);
      }
    });
  }
  function light() { if (step !== 'wait' && step !== 'rise') return; next('light'); for (let i = 0; i < 2; i++) buzz(i, 0.35, 120); }
  function push() { if (step !== 'hold') return; next('float'); chime([[587.3, 0, 0.018]]); for (let i = 0; i < 2; i++) buzz(i, 0.15, 60);
    curve.v0.copy(lantern.position); ahead(curve.v1, 1.6, 0.25); curve.v1.y = Math.max(curve.v1.y, lantern.position.y + 0.2);
    curve.v2.copy(target).setY(target.y + 0.9); curve.v3.copy(target); }

  // hands: touching the lantern lights it, a little push forward sends it off
  function hands(dt) {
    let touch = false, shove = false;
    grips.forEach((g, i) => {
      if (!g || !g.visible) { handOk[i] = false; return; }
      g.getWorldPosition(hand);
      const near = hand.distanceTo(lantern.position);
      if (handOk[i] && dt > 0) { const v = tmp.subVectors(hand, lastHand[i]).dot(fwd) / dt; if (near < 0.26 && v > 0.45) shove = true; }
      if (near < 0.15 || hand.distanceTo(flame.position) < 0.12) touch = true;
      lastHand[i].copy(hand); handOk[i] = true;
    });
    if (touch && (step === 'wait' || (step === 'rise' && t > T.rise * 0.8))) light();
    else if (shove && step === 'hold' && t > 0.8) push();
  }

  function update(dt) {
    if (!step) return;
    t += dt;
    const time = performance.now() / 1000, flick = 1 + 0.08 * Math.sin(time * 17) + 0.05 * Math.sin(time * 29);
    flame.scale.set(flick, 1 / flick + 0.1 * Math.sin(time * 11), flick);
    if (step === 'descend' || step === 'rise' || step === 'wait') { flameGlow.position.copy(flame.position); flameGlow.scale.setScalar(0.42 * flick); }
    if (vr) hands(dt);
    if (step === 'descend') { // the blossom drifts down to you and becomes a flame
      const k = ease(t / T.descend);
      flame.position.lerpVectors(from, flameAt, k).addScaledVector(up, Math.sin(Math.PI * k) * 0.15);
      flameGlow.material.opacity = 0.65 * Math.min(1, t * 1.5);
      if (t > 1.2) { words('Think Of Something', "You're Thankful For Today"); wantWords = true; }
      if (t >= T.descend) { next('rise'); garden.ripple(rise.x, rise.z, 1); }
    } else if (step === 'rise') { // a lantern comes up out of the pond to your hands
      const k = ease(t / T.rise);
      lantern.position.lerpVectors(rise, hold, k).addScaledVector(up, Math.sin(Math.PI * k) * 0.35);
      lantern.scale.setScalar(0.6 + 0.4 * Math.min(1, k * 2)); lantern.rotation.y = (1 - k) * 2.2;
      flame.position.copy(flameAt).addScaledVector(up, Math.sin(time * 1.3) * 0.01);
      if (t >= T.rise) next('wait');
    } else if (step === 'wait') { // a quiet moment to think, then light it
      lantern.position.copy(hold).addScaledVector(up, Math.sin(time * 1.1) * 0.008);
      flame.position.copy(flameAt).addScaledVector(up, Math.sin(time * 1.3) * 0.01);
      if (t > 4) words('Light Your Lantern', vr ? 'Touch It With Your Hand' : 'Tap To Light It');
      if (t >= T.wait) light();
    } else if (step === 'light') { // the flame sinks in and the paper glows
      const k = Math.min(1, t / 0.7), g = ease((t - 0.5) / 0.9);
      flame.position.lerpVectors(flameAt, lantern.position, ease(k)); flame.scale.multiplyScalar(1 - 0.5 * k);
      flame.material.opacity = 1 - ease((t - 0.4) / 0.4);
      lanMat.color.copy(UNLIT).lerp(LIT, g); lanMat.emissive.copy(GLOW_OFF).lerp(GLOW_ON, g * 0.85); lanGlow.material.opacity = Math.max(0.65 * (1 - k), 0.75 * g + 0.4 * Math.sin(Math.PI * g)); lanGlow.position.copy(flame.position);
      lanGlow.scale.setScalar(Math.max(0.42, 0.8 * g + 0.5 * Math.sin(Math.PI * g)));
      wantWords = false;
      if (t > 0.5 && !chimed) { chimed = true; chime([[880, 0, 0.03], [1318.5, 0.18, 0.022]]); }
      if (k >= 1) flame.visible = false;
      if (t >= T.light) next('hold');
    } else if (step === 'hold') {
      lantern.position.copy(hold).addScaledVector(up, Math.sin(time * 1.1) * 0.008); lanGlow.position.copy(lantern.position);
      lanGlow.material.opacity = 0.75 + 0.05 * Math.sin(time * 2.3);
      if (t > 0.6) { words('Give It A Gentle Push', vr ? 'Away From You, Over The Water' : 'Tap To Send It Off'); wantWords = true; }
      if (t >= T.hold) push();
    } else if (step === 'float') { // out across the pond to join the other lanterns
      const k = ease(t / T.float);
      curve.getPoint(k, lantern.position); lantern.rotation.y += dt * 0.25; lantern.scale.setScalar(1);
      lanGlow.position.copy(lantern.position); lanGlow.material.opacity = 0.75 - 0.25 * k;
      if (t < 4) words('Let It Go'); wantWords = t < 4;
      if (t >= T.float) { next('settle'); garden.ripple(target.x, target.z, 0.8); }
    } else if (step === 'settle') { // it rests on the water (or fades into today's lantern, if that one is lit already)
      lantern.position.copy(target); lanGlow.position.copy(target);
      if (joins) { const k = Math.min(1, t / T.settle); lanMat.opacity = 1 - k; lanGlow.material.opacity = 0.5 * (1 - k); }
      if (t >= T.settle) finish();
    }
    // the words fade in and out gently
    const wo = label.material.opacity, want = wantWords && step !== 'settle' ? 0.95 : 0;
    label.material.opacity = wo + (want - wo) * Math.min(1, dt * 2.5);
  }

  return {
    root, start, update,
    tap() { if (step === 'wait' || step === 'rise') light(); else if (step === 'hold') push(); },
    skip() { if (step) finish(); },
    get active() { return !!step; }, get step() { return step; },
  };
}
