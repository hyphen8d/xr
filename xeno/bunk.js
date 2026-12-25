// Xeno: Colson's own bunk. It is there from the first day with five empty places, and what the Maker makes for him goes into them. Each
// thing does something when he taps or touches it. One thing per place: the other ones wait in the drawer underneath.
//   const bunk = createBunk({ scene, U, own, save, things, motes, snd, buzz, fx, renderer, rig })
//   bunk.deliver(item, from)   it flies over from the Maker;  bunk.put(id)  up from the drawer;  bunk.away(slot)  back into the drawer
//   bunk.at(slot)              the thing there, or null;  bunk.isIn(id);  bunk.slotOf(id)
//   bunk.use(slot, power)      what it does;  bunk.label(slot)  { text, icon } for the button that does it
//   bunk.point(ray)            { kind: 'bunk', slot (null = the bunk itself), p, d }
//   bunk.nudge(v)             a push for what hangs on the hook;  bunk.snap()  a picture of Xeno for the frame
//   bunk.onPut = (item) => {}  bunk.onUse = (item, on) => {}   for Xeno (bunkvisit.js)
//   bunk.refresh()             after dev.js changed what he owns;  bunk.update(dt, hands)   hands: in the headset, touching works
// Saved as 'bunk': { in: { bed: 'quilt', ... }, lit, pic }. Which things he owns is in own.items, like everything the Maker makes.
import * as THREE from 'three';
import { craft, craftMaterial } from './craft.js';
import { GOODS, JOBS } from './own.js';
import { createChime, createMusicBox } from './bunkmoves.js';
import { FLOWERS, MOVING, SEA_AT, emptyOf, keepsake, partsOf, seaOf } from './bunkitems.js';
import { RAIL } from './bunkframe.js';
import { BUNK, SPOTS, bunkMatrix, spotAt, toRoom } from './bunkplaces.js';
import { TUNES } from './bunkfx.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SLOTS = Object.keys(SPOTS), clamp = THREE.MathUtils.clamp, smooth = (k) => k * k * (3 - 2 * k);
const MID = { bed: 0.06, lamp: 0.13, shelf: 0.1, hook: -0.2, frame: 0 }, PIC = [640, 480]; // how far the middle of a thing is above its place; the picture's size in pixels
export function createBunk({ scene, U, own, save, blank, motes, snd, buzz, fx, renderer, rig }) {
  const old = blank ? {} : save.json('bunk', null) || {}, s = { in: { ...old.in }, lit: old.lit !== false, pic: old.pic || null }, keep = () => save.set('bunk', s), it = (id) => GOODS.find(g => g.id === id), M = bunkMatrix(), a = V(), b = V(), sphere = new THREE.Sphere();
  const group = new THREE.Group(); group.matrixAutoUpdate = false; group.matrix.copy(M); scene.add(group); const mat = craftMaterial(U, { value: 1 }, 7), still = new THREE.Mesh(new THREE.BufferGeometry(), mat), swing = new THREE.Mesh(new THREE.BufferGeometry(), mat), sea = new THREE.Mesh(craft(seaOf()), mat); swing.position.fromArray(SPOTS.hook.p); sea.position.fromArray(SPOTS.lamp.p); sea.position.y += SEA_AT; group.add(still, swing, sea);
  const wind = createChime({ mat, snd }), box = createMusicBox({ mat, tunes: fx.tunes }); wind.mesh.position.fromArray(SPOTS.hook.p); box.mesh.position.fromArray(SPOTS.shelf.p); group.add(wind.mesh, box.mesh); const inv = new THREE.Matrix3().setFromMatrix4(M).invert();
  const flights = []; let drawn = '', swingA = 0, swingV = 0, T = 0, spark = 6, api = null; const mids = Object.fromEntries(SLOTS.map(k => { const p = spotAt(k); p.y += MID[k]; return [k, p]; })), touch = [{}, {}];
  const at = (slot) => (s.in[slot] && own.has(s.in[slot]) ? it(s.in[slot]) : null), flying = (slot) => flights.some(f => f.it.slot === slot);
  // ---- everything that stands still is one mesh, put together again when something changes
  const moved = (parts, p) => { for (const q of parts) q[0].translate(...p); return parts; };
  function draw() {
    const key = SLOTS.map(k => (flying(k) ? '-' : at(k)?.id || '')).join() + own.s.job + s.lit; if (key === drawn) return; drawn = key; const parts = [];
    for (const k of SLOTS) { const g = flying(k) ? null : at(k); if ((k !== 'hook' || !g) && !MOVING.includes(g?.id)) parts.push(...moved(g ? partsOf(g.id, s.lit, !s.lit) : emptyOf(k), SPOTS[k].p)); }
    JOBS.forEach((j, i) => { if (own.s.job > i) { const x = -0.66 + i * 0.44; parts.push(...moved(keepsake(j.id), [x, RAIL(x) + 0.03, -0.475])); } }); // finished Missions: a keepsake each on the rail
    still.geometry.dispose(); still.geometry = craft(parts); const h = !flying('hook') && at('hook')?.id !== 'chime' && at('hook'); swing.visible = !!h; wind.mesh.visible = !flying('hook') && at('hook')?.id === 'chime'; box.mesh.visible = !flying('shelf') && !!at('shelf'); if (h) { swing.geometry.dispose(); swing.geometry = craft(partsOf(h.id)); } sea.visible = s.lit && !flying('lamp') && !!at('lamp');
    effects();
  }
  const under = new THREE.Matrix4().makeTranslation(-0.65, BUNK.top + 0.004, -0.02).scale(V(0.74, 1, 1.12)).premultiply(M); // the pillow's soft shadow
  const flowers = FLOWERS.map(p => toRoom(V(...p).add(V(...SPOTS.bed.p))));
  function effects() { const on = (k) => !flying(k) && at(k); fx.lamp(s.lit && on('lamp') ? at('lamp').id : null); if (!on('shelf')) fx.tunes.stop(); if (on('hook')?.id !== 'jar' && fx.flies.out) fx.flies(false, mids.hook); picture(); }
  // ---- the picture of Xeno in the frame
  let shot = null, plane = null; const cv = document.createElement('canvas'); [cv.width, cv.height] = PIC;
  function picture() {
    const on = !flying('frame') && at('frame')?.id === 'lens' && s.pic; if (!on) { if (plane) plane.visible = false; return; } if (plane && shot === s.pic) { plane.visible = true; return; } shot = s.pic;
    if (!plane) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; plane = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 })); plane.position.fromArray(SPOTS.frame.p); plane.position.z += 0.012; group.add(plane); }
    const m = new Image(); m.onload = () => { cv.getContext('2d').drawImage(m, 0, 0, ...PIC); plane.material.map.needsUpdate = true; plane.visible = true; }; m.src = s.pic;
  }
  function snap() { // the lens sees the room from where it hangs
    const [W, H] = PIC, c = new THREE.PerspectiveCamera(34, W / H, 0.05, 120), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(W * H * 4), xr = renderer.xr.enabled, was = renderer.getRenderTarget(); rt.isXRRenderTarget = true; rt.texture.internalFormat = 'RGBA8'; // so the colours come out as they do on the screen
    c.position.copy(mids.frame).lerp(rig.head, 0.12); const far = c.position.distanceTo(rig.head); c.fov = clamp(2 * Math.atan(rig.size * 0.85 / far) * 180 / Math.PI, 18, 70); c.updateProjectionMatrix(); c.lookAt(a.copy(rig.head).setY(rig.head.y - rig.size * 0.12)); c.updateMatrixWorld();
    group.visible = false; renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, c); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(was); renderer.xr.enabled = xr; group.visible = true; rt.dispose();
    const g = document.createElement('canvas'); g.width = W; g.height = H; const x = g.getContext('2d'), im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0);
    s.pic = g.toDataURL('image/jpeg', 0.85); keep(); picture(); snd.play('button', { at: mids.frame }); snd.play('glint', { at: mids.frame }); motes.puff(mids.frame, { n: 30, color: 0xfff2d0, speed: 0.7, size: 0.03, spread: 0.1 });
  }

  // ---- things on their way: from the Maker in a high curve, or up out of the drawer
  function fly(g, from, time) {
    s.in[g.slot] = g.id; if (g.slot === 'lamp') s.lit = true; keep(); const m = new THREE.Mesh(craft(partsOf(g.id)), mat); scene.add(m); flights.push({ it: g, m, from: from.clone(), t: 0, time, turn: time > 2 ? Math.PI * 2 : 0 }); draw();
  }
  const drawer = () => toRoom(V(0, 0.24, 0.6));
  function landed(f) { scene.remove(f.m); f.m.geometry.dispose(); draw(); const p = mids[f.it.slot]; snd.play('land', { at: p, power: 0.3 }); snd.play('crystalGet', { at: p }); motes.puff(p, { n: 34, color: 0xffd37a, speed: 0.5, size: 0.022, spread: 0.12 }); if (f.it.slot === 'hook') swingV = 2.2; if (f.it.id === 'chime') wind.push(0.8); if (f.it.id === 'musicbox') { box.open = 1; fx.tunes.play(0, p); } api.onPut?.(f.it); }
  // ---- what each of them does
  const ACT = {
    quilt: { text: 'Nap Time', icon: 'bed', go() {} }, moss: { text: 'Call Xeno Over', icon: 'bed', go() {} }, lens: { text: 'Take A Picture', icon: 'frame', go() {} }, // Xeno does the rest
    tidelamp: { get text() { return s.lit ? 'Turn Off' : 'Turn On'; }, icon: 'lamp', go() { s.lit = !s.lit; keep(); effects(); snd.play('button', { at: mids.lamp }); return s.lit; } },
    musicbox: { get text() { return fx.tunes.playing < 0 ? 'Play A Tune' : fx.tunes.playing < TUNES.length - 1 ? 'Next Tune' : 'Stop'; }, icon: 'use', go() { const n = fx.tunes.playing + 1; if (n < TUNES.length) fx.tunes.play(n, mids.shelf); else fx.tunes.stop(); snd.play('button', { at: mids.shelf }); return n < TUNES.length; } },
    chime: { text: 'Ring It', icon: 'use', go(k = 0.7, dir) { wind.push(k, dir); } },
    jar: { get text() { return fx.flies.out ? 'Call Them Back' : 'Open It'; }, icon: 'use', go() { const on = !fx.flies.out; fx.flies(on, mids.hook); swingV += 1.5; snd.play('foodPop', { at: mids.hook }); return on; } },
  };
  function use(slot, power, dir) { const g = at(slot); if (!g || flying(slot)) return false; const on = ACT[g.id].go(power, dir); api.onUse?.(g, on !== false); return true; }

  function update(dt, hands) {
    T += dt; draw(); for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; f.t = Math.min(1, f.t + dt / f.time); const e = smooth(f.t), k = 0.3 + 0.7 * smooth(clamp((f.t - 0.35) / 0.6, 0, 1)); b.copy(spotAt(f.it.slot, a)); f.m.position.lerpVectors(f.from, b, e); f.m.position.y += Math.sin(e * Math.PI) * (f.time > 2 ? 0.9 : 0.25); f.m.rotation.y = BUNK.turn - f.turn * (1 - e); f.m.scale.setScalar(k); if (Math.random() < dt * 30) motes.puff(f.m.position, { n: 1, color: 0xffd37a, speed: 0.08, size: 0.018, spread: 0.05, life: 0.9 });
      if (f.t >= 1) { flights.splice(i, 1); landed(f); }
    }
    swingV += (-14 * swingA - 0.9 * swingV) * dt; swingA += swingV * dt; wind.update(dt); box.update(dt); sea.rotation.set(0.1 * Math.sin(T * 1.3), 0.7 * Math.sin(T * 0.6), 0.2 * Math.sin(T * 1.9)); swing.rotation.set(swingA * 0.06, 0, swingA * 0.12 + Math.sin(T * 0.9) * 0.012); // on its hook, like a pendulum
    fx.flower(at('bed')?.id === 'moss' && !flying('bed') ? api.bloom : 0, flowers); if (at('lamp') || (spark -= dt) > 0) { if (at('lamp')) spark = 4; } else { spark = 9 + Math.random() * 12; motes.puff(spotAt('lamp', a), { n: 5, color: 0x9fd8ff, speed: 0.35, size: 0.012, life: 0.45, spread: 0.012 }); snd.play('glint', { at: a, vol: 0.12 }); } // the empty socket still has a little life in it
    for (const h of hands) for (const k of SLOTS) { // a fingertip on a thing: again only after it has let go
      if (k === 'bed' || !h.on || h.holding) { touch[h.i][k] = false; continue; } const d = Math.min(...[h.tip, ...h.points].map(p => p.distanceTo(mids[k]))), r = SPOTS[k].r * 0.62; if (d < r && !touch[h.i][k]) { touch[h.i][k] = true; if (use(k, clamp(h.vel.length() / 1.2, 0.25, 1), b.copy(h.vel).applyMatrix3(inv))) buzz(h, 0.5, 40); } else if (d > r + 0.06) touch[h.i][k] = false;
    }
  }
  function point(ray) { // the things first, then the bunk as a whole
    let best = null, bd = 12; for (const k of SLOTS) { if (k === 'bed') continue; sphere.set(mids[k], SPOTS[k].r); if (ray.intersectSphere(sphere, a)) { const d = a.distanceTo(ray.origin); if (d < bd) { bd = d; best = { kind: 'bunk', slot: k, p: a.clone(), d }; } } } if (best) return best;
    const l = ray.clone().applyMatrix4(M.clone().invert()), hit = l.intersectBox(new THREE.Box3(V(-1.03, 0.05, -0.5), V(1.03, 0.62, 0.55)), a) || l.intersectBox(new THREE.Box3(V(-1.03, 0.4, -0.5), V(1.03, 1.75, -0.38)), a); if (!hit) return null; const slot = hit.y < 0.63 && hit.y > 0.34 ? 'bed' : null; a.copy(hit).applyMatrix4(M); return { kind: 'bunk', slot, p: a.clone(), d: a.distanceTo(ray.origin) };
  }
  api = {
    s, mids, group, still, bloom: 0, wind, box, nudge(v) { if (wind.mesh.visible) wind.push(v / 3); else swingV += v; }, onPut: null, onUse: null, at, isIn: (id) => at(it(id)?.slot)?.id === id, slotOf: (id) => it(id).slot, shade: (mesh, i) => mesh.setMatrixAt(i, under), owned: (slot) => GOODS.filter(g => g.slot === slot && own.has(g.id)), label: (slot) => (at(slot) ? ACT[at(slot).id] : null), busy: () => flights.length > 0,
    deliver(g, from) { fly(g, from, 2.6); }, put(id) { const g = it(id); if (!own.has(id) || api.isIn(id)) return; snd.play('drop', { at: drawer() }); fly(g, drawer(), 1.1); }, away(slot) { if (!at(slot)) return; delete s.in[slot]; keep(); snd.play('drop', { at: drawer() }); motes.puff(mids[slot], { n: 12, color: 0xcfc8ff, speed: 0.3, size: 0.016 }); draw(); },
    refresh() { if (!blank) { const o = save.json('bunk', null) || {}; Object.assign(s, { in: { ...o.in }, lit: o.lit !== false, pic: o.pic || null }); } for (const k of SLOTS) if (!at(k)) { const g = GOODS.find(g => g.slot === k && own.has(g.id)); if (g) s.in[k] = g.id; else delete s.in[k]; } keep(); drawn = ''; draw(); }, use, snap, update, point,
  }; draw(); return api;
}
