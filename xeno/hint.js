// Xeno: one short line of help at a time, floating above the creature. Each hint shows until he does the thing once, then never again.
//   hint.want('feed')   ask to show a hint;  hint.done('feed')   he did it;  hint.flash('Text', 'more')   a message for a few seconds
import * as THREE from 'three';
export const HINTS = { egg: ['Warm The Egg', 'Hold Your Hands Close To It'], pet: ['Stroke Xeno', 'Find Its Favorite Spot'], feed: ['Xeno Wants Light', 'Each Fruit Gives It A Power'], orb: ['Xeno Wants To Play', 'Grab The Orb And Throw It'],
  blue: ['Xeno Can Float!', 'Throw The Orb High'], gold: ['Xeno Is Super Fast!', 'Throw The Orb Far'], come: ['Xeno Trusts You More', 'Hold Out Your Hand'], doze: ['Xeno Feels Safe With You', 'Rest Your Hand On It'], maker: ['Wake Up The Maker', 'It Is On Your Right, By The Crystals'] };
const SCREEN = { egg: 'Press And Hold On It', pet: 'Press And Drag On It', feed: 'Drag A Glowing Fruit To Its Mouth', orb: 'Drag The Orb And Flick Up', come: 'Hold The Pointer Near It', doze: 'Press And Hold On It', maker: 'Tap The Maker Button' };
export function createHint({ scene, save, snd }) {
  const seen = save.json('hints', {}) || {}, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); m.renderOrder = 8; m.visible = false; scene.add(m);
  let now = null, next = null, t = 0, k = 0, flash = 0, mode = 'vr', wait = 0; const queue = [];
  function draw(a, b) { g.clearRect(0, 0, 1024, 256); g.textAlign = 'center'; g.fillStyle = 'rgba(14,12,44,.8)'; g.strokeStyle = 'rgba(120,255,225,.75)'; g.lineWidth = 5; g.beginPath(); g.roundRect(8, 8, 1008, 240, 60); g.fill(); g.stroke(); let s = 84; do { g.font = `${s}px "Lilita One", system-ui, sans-serif`; s -= 4; } while (g.measureText(a).width > 940); g.fillStyle = '#eafffa'; g.fillText(a, 512, b ? 118 : 156); if (b) { g.font = '50px "Lilita One", system-ui, sans-serif'; g.fillStyle = '#7dffe0'; g.fillText(b, 512, 194); } tex.needsUpdate = true; }
  const api = {
    get busy() { return flash > 0; }, get showing() { return now; }, mesh: m, setMode(x) { mode = x; },
    want(n) { if (!seen[n] && now !== n) next = n; }, done(n) { if (!seen[n]) { seen[n] = true; save.set('hints', seen); } if (now === n) { now = null; } if (next === n) next = null; },
    flash(text, sub) { if (queue.length < 3) queue.push([text, sub]); },
    update(dt, cam, y, z, x = 0) {
      t += dt; wait -= dt; if (flash > 0) { flash -= dt; if (flash <= 0) wait = 0.4; } else if (queue.length && wait <= 0 && k < 0.05) { draw(...queue.shift()); flash = 3.4; snd.play('scan', { vol: 0.35 }); } else if (next && !now && wait <= 0) { now = next; next = null; draw(HINTS[now][0], mode === 'vr' ? HINTS[now][1] : SCREEN[now] || HINTS[now][1]); t = 0; }
      const on = flash > 0 || (now && !queue.length && t < 25); if (now && t >= 25 && !flash) { now = null; } k += ((on ? 1 : 0) - k) * Math.min(1, dt * 7); m.visible = k > 0.02; m.material.opacity = k; m.position.set(x, y + (1 - k) * -0.05 + Math.sin(t * 1.2) * 0.008, z); m.lookAt(cam.x, cam.y, cam.z);
    } };
  return api;
}
