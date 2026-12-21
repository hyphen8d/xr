// Blossom Pond: the breathing guide. A glowing cherry blossom floats over the path. It opens as you
// breathe in, stays open while you hold, and closes into a bud as you breathe out (Matthew picked the
// blossom over the plain light, 2026-12-17). A thin ring fills around it to show how
// long each part lasts, and calm words with a count sit under it.
//
//   const g = createGuide(scene);  g.start(exercise, minutes, secondsAlreadyDone)  g.resume()  g.update(dt) -> { breath, phase, k (0..1 through the phase), changed, done }
//   g.place(x, y, z)  g.show(bool)
import * as THREE from 'three';
import { glowSprite } from './scene.js';

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));

export function createGuide(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: 0.92, fog: false });
  const halo = glowSprite(0xff9cc0, 0.9, 0.3); halo.position.z = -0.05; root.add(halo);
  // the blossom: five petals around a glowing middle, turned to face you. One mesh (one draw call):
  // the petal outline is copied five times and folded on the CPU each frame (a few hundred numbers).
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.13, 0.08, 0.14, 0.27, 0.035, 0.32); shape.lineTo(0, 0.29); shape.lineTo(-0.035, 0.32); shape.bezierCurveTo(-0.14, 0.27, -0.13, 0.08, 0, 0);
  const one = new THREE.ShapeGeometry(shape, 10).toNonIndexed(), op = one.attributes.position.array, nv = op.length / 3;
  const pos = new Float32Array(op.length * 5), col = new Float32Array(op.length * 5);
  const deep = new THREE.Color(0xff8fb2), pale = new THREE.Color(0xffd6e4), c = new THREE.Color();
  for (let i = 0; i < 5; i++) for (let v = 0; v < nv; v++) {
    const x = op[v * 3], y = op[v * 3 + 1], k = (i * nv + v) * 3;
    c.copy(deep).lerp(pale, Math.min(1, y / 0.16 + Math.abs(x) * 9)); // a darker vein up the middle and at the base
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); fgeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const flower = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.96, fog: false }));
  flower.frustumCulled = false; root.add(flower);
  let folded = -1;
  function fold(open) { // 0 = a bud, 1 = wide open
    if (Math.abs(open - folded) < 0.002) return; folded = open;
    const tilt = -(1 - open) * 1.15, ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let v = 0; v < nv; v++) {
        const x = op[v * 3], y0 = op[v * 3 + 1], y = y0 * ct, z = -y0 * st, k = (i * nv + v) * 3;
        pos[k] = x * ca - y * sa; pos[k + 1] = x * sa + y * ca; pos[k + 2] = z;
      }
    }
    fgeo.attributes.position.needsUpdate = true;
  }
  fold(0.2);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 12), orbMat); orbMat.color.setHex(0xfff0b8); root.add(orb);
  // progress ring: a flat ring whose filled arc grows through each phase
  const ringU = { prog: { value: 0 }, col: { value: new THREE.Color(0xffffff) } };
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.312, 96, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: ringU,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float prog; uniform vec3 col; varying vec2 p;
      void main(){ float a = atan(p.x, p.y) / 6.2831853; a = a < 0.0 ? a + 1.0 : a;
        gl_FragColor = vec4(col, a <= prog ? 0.85 : 0.18); }`,
  }));
  root.add(ring);
  // words: a canvas sprite redrawn only when the text changes
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const cx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  label.scale.set(1.3, 0.325, 1); label.position.y = -0.52; root.add(label);
  let shown = '';
  function words(big, small) {
    const key = big + '|' + small; if (key === shown) return; shown = key;
    cx.clearRect(0, 0, 1024, 256); cx.textAlign = 'center';
    cx.shadowColor = 'rgba(30,20,30,.55)'; cx.shadowBlur = 16;
    cx.fillStyle = 'rgba(255,255,255,.97)'; cx.font = '300 96px Georgia, "Times New Roman", serif'; cx.fillText(big, 512, 112);
    if (small) { cx.fillStyle = 'rgba(255,248,240,.85)'; cx.font = '300 58px Georgia, "Times New Roman", serif'; cx.fillText(small, 512, 205); }
    tex.needsUpdate = true;
  }

  // a session picked up again after a reload: before = seconds already done, so long sessions stay quiet and the silent ring carries on
  let before = 0, introLen = 4;
  let ex = null, total = 0, t = 0, step = 0, stepT = 0, from = 0, breath = 0, done = false, intro = 0;
  function start(exercise, minutes, done0 = 0) {
    ex = exercise; before = done0; introLen = 4; total = minutes * 60; t = 0; step = 0; stepT = 0; from = 0; breath = 0; done = false; intro = 4;
    root.visible = true; shown = ''; label.material.opacity = 1;
  }
  // Keep Going after a pause: a moment to settle, then a fresh breath in (never halfway through a hold).
  // Silent Sit has no breath to restart, so it just carries on.
  function resume() {
    if (!ex || done || ex.cue) return;
    step = 0; stepT = 0; from = 0; introLen = intro = 3; label.material.opacity = 1;
  }
  function update(dt, cam) {
    if (cam) { ring.quaternion.copy(cam.quaternion); flower.quaternion.copy(cam.quaternion); }
    if (!ex || !root.visible) return { breath: 0, phase: '', changed: false, done };
    let changed = false;
    if (intro > 0) {
      intro -= dt; breath += (0.15 + 0.05 * Math.sin(intro * 2) - breath) * Math.min(1, dt * 3);
      words(...(ex.intro || ['Relax', 'Breathe With The Blossom']));
      ringU.prog.value = 1 - intro / introLen;
      if (intro <= 0) { changed = true; from = breath; } // the first breath in opens from where the blossom is
    } else if (!done && ex.cue) { // Silent Sit (sits.js): no breath pattern, the session asks what to show
      t += dt;
      const c = ex.cue(t + before, total + before);
      breath = c.breath; ringU.prog.value = c.k; label.material.opacity = c.fade;
      if (t >= total) { done = true; label.material.opacity = 1; words('Well Done', ''); changed = true; } else words(c.big, c.small);
    } else if (!done) {
      t += dt; stepT += dt;
      const [name, len, target] = ex.steps[step];
      if (stepT >= len) {
        from = target; stepT -= len; step = (step + 1) % ex.steps.length;
        // finish at the end of a breath out, once time is up
        if (t >= total && step === 0) { done = true; label.material.opacity = 1; words('Well Done', ''); }
        changed = true;
      }
      const [n2, l2, tg2] = ex.steps[step];
      breath = from + (tg2 - from) * ease(stepT / l2);
      ringU.prog.value = stepT / l2;
      // long sessions (10 minutes or more) get quieter: after 3 minutes the count goes, and by
      // 5 minutes the words have faded to a whisper. The blossom and ring keep leading the breath.
      const quiet = total + before >= 600 ? Math.min(1, Math.max(0, (t + before - 180) / 120)) : 0;
      label.material.opacity = 1 - 0.7 * quiet;
      if (!done) words(n2, quiet > 0 ? '' : String(Math.min(l2, Math.floor(stepT) + 1)));
      void name; void len; void target;
    } else breath += (0.2 - breath) * Math.min(1, dt);
    // a bud when empty, wide open when full
    flower.scale.setScalar(0.62 + breath * 0.5); fold(breath);
    orb.scale.setScalar(0.8 + breath * 0.5); halo.scale.setScalar(0.55 + breath * 0.9); halo.material.opacity = 0.22 + breath * 0.18;
    ring.scale.setScalar(0.75 + breath * 0.55);
    const phase = intro > 0 ? 'intro' : done ? 'done' : ex.cue ? ex.cue(t, total).phase : ex.steps[step][0];
    return { breath, phase, k: intro > 0 || done ? 0 : ringU.prog.value, changed, done, left: Math.max(0, total - t), elapsed: t };
  }
  return {
    root, label, start, resume, update,
    place: (x, y, z) => root.position.set(x, y, z),
    show: (v) => { root.visible = v; },
    get running() { return root.visible && !!ex && !done; },
  };
}
