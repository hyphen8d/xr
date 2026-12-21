// The runaway robot's own body: white-and-orange robot hands on the controllers, a speed gauge and
// bolt counter on the left wrist, and a soft dark ring at the edge of view when running fast
// (VR comfort: it narrows the view a little at speed; there is never any camera shake).
// Each hand is baked into one mesh (two poses: open and fist), so both hands cost a few draw calls.
// On a screen the same hands hang at the bottom of the view and swing with your speed.
import * as THREE from 'three';
import { STEPS, RUN } from './swing.js';
import { dress, colours } from './looks.js';
import { tune } from './tune.js';
const VIEW = tune('view', { vignette: 0.85 }, { vignette: [0, 1, 0.05, 'Speed Vignette'] });

const WHITE = 0xeef2f6, ORANGE = 0xff7a1a, STEEL = 0xa9b4c0, DARK = 0x2b3440;

// merge every mesh under a group into one geometry with vertex colours (group must sit at the origin)
function bake(group) {
  group.updateMatrixWorld(true);
  const pos = [], nor = [], col = [], c = new THREE.Color();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    c.set(o.material.color);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// one robot hand: fingers point down -z, palm faces -y, forearm runs back along +z
// wear: the Garage look (paint, stripes, antenna, sticker, part); see looks.js
function handParts(left, curl, wear) {
  const g = new THREE.Group(), s = left ? -1 : 1, { paint: WHITE, trim: ORANGE } = colours(wear);
  const mesh = (geo, color, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); m.position.set(x, y, z); parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), S = (r) => new THREE.SphereGeometry(r, 8, 6), C = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
  mesh(B(0.09, 0.036, 0.1), WHITE, 0, 0, 0);
  mesh(B(0.07, 0.012, 0.05), ORANGE, 0, 0.022, 0);
  mesh(C(0.032, 0.036, 0.05), STEEL, 0, 0, 0.065).rotation.x = Math.PI / 2;
  mesh(C(0.045, 0.05, 0.26), WHITE, 0, 0, 0.21).rotation.x = Math.PI / 2;
  const stripe = mesh(B(0.03, 0.095, 0.2), ORANGE, s * 0.03, 0, 0.21); stripe.rotation.z = s * 0.6;
  for (let i = 0; i < 3; i++) mesh(C(0.051, 0.051, 0.006, 12), DARK, 0, 0, 0.12 + i * 0.07).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(); f.position.set((i - 1.5) * 0.022, 0, -0.05); f.rotation.x = -curl * (0.8 + i * 0.08); g.add(f);
    mesh(S(0.012), STEEL, 0, 0, 0, f); mesh(B(0.017, 0.016, 0.036), WHITE, 0, 0, -0.022, f);
    const f2 = new THREE.Group(); f2.position.z = -0.042; f2.rotation.x = -curl * 0.9; f.add(f2);
    mesh(S(0.01), STEEL, 0, 0, 0, f2); mesh(B(0.015, 0.014, 0.026), ORANGE, 0, 0, -0.015, f2);
  }
  const t = new THREE.Group(); t.position.set(-s * 0.047, -0.008, -0.01); t.rotation.set(-curl * 0.6, -s * 0.6, 0); g.add(t);
  mesh(S(0.012), STEEL, 0, 0, 0, t); mesh(B(0.02, 0.018, 0.04), WHITE, 0, 0, -0.024, t);
  if (left) { const d = mesh(C(0.04, 0.04, 0.012, 20), 0x10161f, 0, 0.051, 0.2); } // gauge face
  dress(g, left, wear, { paint: WHITE, trim: ORANGE });
  return g;
}

function counterTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { t, draw(n, mult = 1) {
    const g = c.getContext('2d'); g.clearRect(0, 0, 256, 96);
    const F = '"Lilita One", "Arial Black", Arial, sans-serif';
    g.fillStyle = '#222'; g.beginPath(); g.roundRect(2, 2, 252, 92, 32); g.fill();
    g.fillStyle = '#1b2230'; g.beginPath(); g.roundRect(9, 9, 238, 78, 26); g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffd34a'; g.stroke();
    g.fillStyle = '#ffd34a'; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(58 + 26 * Math.cos(k * Math.PI / 3), 48 + 26 * Math.sin(k * Math.PI / 3)); g.fill(); g.lineWidth = 4; g.strokeStyle = '#222'; g.stroke(); g.fillStyle = '#1b2230'; g.beginPath(); g.arc(58, 48, 10, 0, 7); g.fill();
    g.fillStyle = '#ffd34a'; g.font = `68px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 160, 52);
    if (mult > 1) { g.fillStyle = '#222'; g.beginPath(); g.roundRect(182, 0, 74, 48, 20); g.fill(); g.fillStyle = '#ff7a1a'; g.beginPath(); g.roundRect(186, 3, 66, 40, 16); g.fill(); g.fillStyle = '#fff'; g.font = `36px ${F}`; g.fillText('x' + mult, 219, 25); } // combo
    t.needsUpdate = true;
  } };
}

export function createBody({ renderer, dolly, camera, wear = null }) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const makeGeos = (w) => [false, true].map(left => ({ open: bake(handParts(left, 0.35, w)), fist: bake(handParts(left, 1.3, w)) }));
  let geos = makeGeos(wear);
  const hands = [0, 1].map(i => new THREE.Mesh(geos[i].fist, mat));
  hands.forEach(h => { h.frustumCulled = false; });

  // speed gauge: 5 lit segments around the dial, and a needle
  const segPos = [], segCol = [];
  for (let i = 0; i < STEPS; i++) {
    const ring = new THREE.RingGeometry(0.026, 0.036, 6, 1, Math.PI * 1.2 - (i + 1) * 0.5 + 0.04, 0.42).toNonIndexed();
    const p = ring.attributes.position; for (let k = 0; k < p.count; k++) { segPos.push(p.getX(k), p.getY(k), p.getZ(k)); segCol.push(1, 1, 1); }
  }
  const segGeo = new THREE.BufferGeometry(); segGeo.setAttribute('position', new THREE.Float32BufferAttribute(segPos, 3)); segGeo.setAttribute('color', new THREE.Float32BufferAttribute(segCol, 3));
  const segs = new THREE.Mesh(segGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const perSeg = segPos.length / 3 / STEPS;
  const gauge = new THREE.Group(); gauge.position.set(0, 0.058, 0.2); gauge.rotation.x = -Math.PI / 2; gauge.add(segs);
  const pivot = new THREE.Group(); pivot.position.z = 0.002; gauge.add(pivot);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.03, 0.003), new THREE.MeshBasicMaterial({ color: 0xffffff })); needle.position.y = 0.014; pivot.add(needle);
  hands[1].add(gauge);
  const cnt = counterTexture(); cnt.draw(0);
  const counter = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.034), new THREE.MeshBasicMaterial({ map: cnt.t, transparent: true }));
  counter.position.set(0, 0.058, 0.3); counter.rotation.x = -Math.PI / 2; hands[1].add(counter);
  const LIT = [[0.23, 1, 0.42], [0.23, 1, 0.42], [1, 0.82, 0.23], [1, 0.82, 0.23], [1, 0.35, 0.23]], DIM = [0.16, 0.2, 0.26];
  let shownStep = -1, shownBolts = 0, shownMult = 1;
  document.fonts?.load(`68px "Lilita One"`).then(() => cnt.draw(shownBolts, shownMult)).catch(() => {}); // redraw once the font is in
  function setGauge(step, speed) {
    if (step !== shownStep) {
      shownStep = step; const a = segGeo.attributes.color;
      for (let i = 0; i < STEPS; i++) { const c = i < step ? LIT[i] : DIM; for (let k = 0; k < perSeg; k++) a.setXYZ(i * perSeg + k, c[0], c[1], c[2]); }
      a.needsUpdate = true;
    }
    pivot.rotation.z = Math.PI * 0.7 - Math.min(1, speed / RUN.max) * Math.PI * 1.4 + 0;
  }

  // comfort ring: darkens the edges of view as you go faster (VR only)
  const vig = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float k; varying vec2 v; void main(){ float r = length(v); gl_FragColor = vec4(0.0, 0.0, 0.0, k * smoothstep(0.55 - 0.15 * k, 1.0, r)); }',
  }));
  vig.position.z = -0.25; vig.scale.setScalar(0.32); vig.renderOrder = 10; vig.frustumCulled = false; vig.visible = false; camera.add(vig);

  // controllers
  const grips = [0, 1].map(i => { const g = renderer.xr.getControllerGrip(i); dolly.add(g); return g; });
  const srcs = [null, null];
  grips.forEach((g, i) => {
    g.addEventListener('connected', (e) => { srcs[i] = e.data; place(); });
    g.addEventListener('disconnected', () => { srcs[i] = null; place(); });
  });
  let mode = 'screen';
  const LEFT = 1, RIGHT = 0; // hands[] index: 0 right, 1 left
  function place() {
    if (mode === 'vr') {
      for (const h of hands) h.removeFromParent();
      for (let i = 0; i < 2; i++) {
        const side = srcs[i]?.handedness === 'left' ? LEFT : RIGHT, h = hands[side];
        if (srcs[i] && !srcs[i].hand) { grips[i].add(h); h.position.set(0, -0.01, 0.03); h.rotation.set(0.35, 0, 0); h.scale.setScalar(1); }
      }
    } else {
      for (const h of hands) { camera.add(h); h.scale.setScalar(1); }
    }
  }
  const tmp = new THREE.Vector3();
  let phase = 0;
  return {
    hands, grips, srcs, gauge, vig,
    setMode(m) { mode = m; vig.visible = m === 'vr'; place(); },
    // the hand index that holds a controller of this handedness, for rumble
    sourceFor(i) { return srcs[i]; },
    gripPos(i, out) { if (!srcs[i] || !grips[i].visible) return null; return out.copy(grips[i].position); }, // in the dolly's space
    gripWorld(i, out) { if (!srcs[i] || !grips[i].visible) return null; return grips[i].getWorldPosition(out); },
    // put on a new Garage look (rebakes both hands, keeps each hand open or closed)
    setLook(w) {
      const old = geos; geos = makeGeos(w);
      hands.forEach((h, i) => { h.geometry = h.geometry === old[i].open ? geos[i].open : geos[i].fist; });
      old.forEach(o => { o.open.dispose(); o.fist.dispose(); });
    },
    setBolts(n, mult = 1) { if (n !== shownBolts || mult !== shownMult) { shownBolts = n; shownMult = mult; cnt.draw(n, mult); } },
    update(dt, step, speed) {
      setGauge(step, speed);
      vig.material.uniforms.k.value += ((mode === 'vr' ? Math.max(0, Math.min(1, (speed / RUN.max - 0.25) / 0.6)) * VIEW.vignette : 0) - vig.material.uniforms.k.value) * Math.min(1, dt * 4);
      if (mode === 'vr') {
        for (let i = 0; i < 2; i++) { const s = srcs[i], gp = s?.gamepad; if (!gp) continue; const side = s.handedness === 'left' ? LEFT : RIGHT;
          const closed = (gp.buttons[1]?.value || 0) > 0.4 || (gp.buttons[0]?.value || 0) > 0.6; const want = closed ? geos[side].fist : geos[side].open; if (hands[side].geometry !== want) hands[side].geometry = want; }
      } else {
        // on a screen: the arms pump at the bottom of the view, faster when running faster
        phase += dt * (speed > 0.1 ? 4 + speed / RUN.max * 8 : 0);
        const a = speed > 0.1 ? Math.min(1, 0.35 + speed / RUN.max) : 0;
        for (let k = 0; k < 2; k++) {
          const sw = Math.sin(phase + k * Math.PI) * a, x = k ? -0.2 : 0.2;
          hands[k].position.set(x, -0.3 + sw * 0.06, -0.42 + sw * 0.05);
          hands[k].rotation.set(0.5 + sw * 0.35, k ? 0.25 : -0.25, k ? 0.35 : -0.35);
        }
      }
    },
  };
}
