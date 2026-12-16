// Blossom Pond: the breathing guide. A soft light floats over the path. It grows as you breathe in,
// stays full while you hold, and shrinks as you breathe out. A thin ring fills around it to show how
// long each part lasts, and calm words with a count sit under it.
//
//   const g = createGuide(scene);  g.start(exercise, minutes)  g.update(dt) -> { breath, phase, changed, done }
//   g.place(x, y, z)  g.show(bool)
import * as THREE from 'three';
import { glowSprite } from './scene.js';

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));

export function createGuide(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: 0.92, fog: false });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), orbMat); root.add(orb);
  const halo = glowSprite(0xffe2d2, 0.9, 0.85); root.add(halo);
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

  let ex = null, total = 0, t = 0, step = 0, stepT = 0, from = 0, breath = 0, done = false, intro = 0;
  function start(exercise, minutes) {
    ex = exercise; total = minutes * 60; t = 0; step = 0; stepT = 0; from = 0; breath = 0; done = false; intro = 4;
    root.visible = true; shown = '';
  }
  function update(dt, cam) {
    if (cam) ring.quaternion.copy(cam.quaternion);
    if (!ex || !root.visible) return { breath: 0, phase: '', changed: false, done };
    let changed = false;
    if (intro > 0) {
      intro -= dt; breath = 0.15 + 0.05 * Math.sin(intro * 2);
      words('Sit Or Stand, And Relax', 'Breathe With The Light');
      ringU.prog.value = 1 - intro / 4;
      if (intro <= 0) changed = true;
    } else if (!done) {
      t += dt; stepT += dt;
      const [name, len, target] = ex.steps[step];
      if (stepT >= len) {
        from = target; stepT -= len; step = (step + 1) % ex.steps.length;
        // finish at the end of a breath out, once time is up
        if (t >= total && step === 0) { done = true; words('Well Done', ''); }
        changed = true;
      }
      const [n2, l2, tg2] = ex.steps[step];
      breath = from + (tg2 - from) * ease(stepT / l2);
      ringU.prog.value = stepT / l2;
      if (!done) words(n2, String(Math.min(l2, Math.floor(stepT) + 1)));
      void name; void len; void target;
    } else breath += (0.2 - breath) * Math.min(1, dt);
    const s = 0.7 + breath * 1.5;
    orb.scale.setScalar(s); halo.scale.setScalar(0.6 + breath * 1.4); halo.material.opacity = 0.55 + breath * 0.4;
    ring.scale.setScalar(0.75 + breath * 0.55);
    const phase = intro > 0 ? 'intro' : done ? 'done' : ex.steps[step][0];
    return { breath, phase, changed, done, left: Math.max(0, total - t), elapsed: t };
  }
  return {
    root, start, update,
    place: (x, y, z) => root.position.set(x, y, z),
    show: (v) => { root.visible = v; },
    get running() { return root.visible && !!ex && !done; },
  };
}
