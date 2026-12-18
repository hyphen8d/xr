// Mech Garage: building at the bench. Parts sit in trays on both sides; the mech you are building stands
// on the turntable in the middle at model scale; a console in front has the Bay buttons and the Launch button.
//
//   const build = createBuild({ scene, room, sfx, buzz, onChange })
//   build.setMech({ parts, paint, name })   show a saved mech
//   build.mech                               { parts, paint, name } as it is now
//   build.pick(raycaster)                    what a pointer ray is on: { kind: 'tray'|'part'|'button'|'turntable', ... } or null
//   build.tap(hit)                           trigger / tap: a tray part flies on, a mounted part comes off, a button presses
//   build.grab(hand, pos) / release(hand)    VR grip: pick up a part (or the turntable rim) near pos; snap it on when let go near its socket
//   build.spinBy(rad)                        turn the turntable (touch drag)
//   build.update(dt, hands)                  hands: [{ pos: Vector3 }] grip positions in world space
// onChange(mech, what) is called after every change; what = 'part' | 'bay' | 'launch' | 'prev' | 'next'.
import * as THREE from 'three';
import { PARTS, SLOTS, DEFAULT_PARTS, DEFAULT_PAINT, makePart, socketsFor, kindOf } from './parts.js';

const S = 0.19;              // model scale on the turntable (a 2.2-unit mech stands about 42 cm tall)
const SNAP = 0.07;           // a held part snaps on within 7 cm of its socket
const REMOVABLE = new Set(['head', 'armL', 'armR', 'pack']); // legs and core are swapped, never left empty
const NAMES = { head: 'Head', core: 'Core', arm: 'Arm', legs: 'Legs', pack: 'Backpack' };

export function createBuild({ scene, room, sfx = () => {}, buzz = () => {}, onChange = () => {} }) {
  const top = room.bench.top, bz = room.bench.z, tt = room.bench.turntable;
  const group = new THREE.Group(); group.name = 'build'; room.root.add(group);

  // ---- turntable: a spinning plate with a ring of light, the model on it
  const spin = new THREE.Group(); spin.position.copy(tt); group.add(spin);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 40), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.8, roughness: 0.35 }));
  plate.receiveShadow = true; spin.add(plate);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.006, 6, 48), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, toneMapped: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.011; spin.add(ring);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const t = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.01), ring.material); t.position.set(Math.sin(a) * 0.17, 0.012, Math.cos(a) * 0.17); t.rotation.y = a; spin.add(t); }
  const model = new THREE.Group(); model.position.y = 0.011; model.scale.setScalar(S); spin.add(model);

  // markers where an empty socket is waiting for a part
  const markGeo = new THREE.SphereGeometry(0.06, 12, 8), markMat = new THREE.MeshBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false });
  const marks = {}; for (const slot of ['head', 'armL', 'armR', 'pack']) { const m = new THREE.Mesh(markGeo, markMat); m.visible = false; model.add(m); marks[slot] = m; }

  let mech = { parts: { ...DEFAULT_PARTS }, paint: { ...DEFAULT_PAINT }, name: 'Mech 1' };
  const mounted = {};      // slot -> Group in model
  const ids = {};          // slot -> part id (or null for an empty head / arm, 'none' for no backpack)

  function shadowOn(g) { g.traverse(o => { if (o.isMesh && o.material && !o.material.isMeshBasicMaterial) o.castShadow = true; }); }
  function layout() { // put every mounted part on the socket of the current core
    const so = socketsFor(ids.core);
    for (const slot of SLOTS) { if (mounted[slot]) mounted[slot].position.copy(so[slot]); if (marks[slot]) { marks[slot].position.copy(so[slot]); if (slot === 'pack') marks.pack.position.z -= 0.12; } }
    for (const slot of Object.keys(marks)) marks[slot].visible = !ids[slot] || (slot === 'pack' && ids.pack === 'none');
  }
  function mount(slot, id) {
    if (mounted[slot]) { model.remove(mounted[slot]); mounted[slot] = null; }
    ids[slot] = id;
    if (id && !(slot === 'pack' && id === 'none')) { const p = makePart(slot, id, mech.paint); shadowOn(p); model.add(p); mounted[slot] = p; }
    layout();
  }
  function setMech(m) {
    mech = { parts: { ...DEFAULT_PARTS, ...(m && m.parts) }, paint: { ...DEFAULT_PAINT, ...(m && m.paint) }, name: (m && m.name) || mech.name };
    for (const slot of SLOTS) mount(slot, mech.parts[slot]);
  }
  function changed(what) {
    for (const slot of SLOTS) mech.parts[slot] = ids[slot] || (slot === 'pack' ? 'none' : null);
    onChange(mech, what);
  }

  // ---- trays: one of every part to pick from (picking one up takes a copy; the tray never runs out)
  const tray = [];
  const LAYOUT = [
    ['head', 'sentry', -0.82, -0.47], ['head', 'hunter', -0.58, -0.47],
    ['core', 'bulwark', -0.84, -0.8], ['core', 'strider', -0.58, -0.8],
    ['arm', 'fist', 0.48, -0.46], ['arm', 'claw', 0.63, -0.46], ['pack', 'jetPack', 0.84, -0.46],
    ['legs', 'walker', 0.54, -0.84], ['legs', 'treads', 0.82, -0.84],
  ];
  for (const [kind, id, x, z] of LAYOUT) {
    const slot = kind === 'arm' ? 'armR' : kind;
    const obj = makePart(slot, id, mech.paint); obj.scale.setScalar(S); shadowOn(obj);
    const holder = new THREE.Group(); holder.add(obj); group.add(holder);
    const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(new THREE.Vector3());
    obj.position.set(-c.x, -bb.min.y, -c.z);
    holder.position.set(x, top + 0.017, bz + 0.62 + z); holder.rotation.y = x < 0 ? 0.35 : -0.35;
    const r = bb.getSize(new THREE.Vector3()).length() / 2;
    tray.push({ kind, id, slot, holder, obj, r, center: new THREE.Vector3(0, (bb.max.y - bb.min.y) / 2, 0), name: `${(PARTS[kind].find(p => p.id === id) || {}).name} ${NAMES[kind]}` });
  }
  const worldCenter = (t, v = new THREE.Vector3()) => t.holder.localToWorld(v.copy(t.center));

  // ---- console: a little screen with the bay number and what you are holding, Bay ◀ ▶, and the big Launch button
  const cz = bz + 0.3, screenC = document.createElement('canvas'); screenC.width = 512; screenC.height = 160;
  const screenTex = new THREE.CanvasTexture(screenC); screenTex.colorSpace = THREE.SRGBColorSpace;
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: 0x23272c, metalness: 0.7, roughness: 0.4 }));
  desk.position.set(0.02, top + 0.025, cz); desk.receiveShadow = true; group.add(desk);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.094), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(-0.09, top + 0.09, cz - 0.03); screen.rotation.x = -0.55; group.add(screen);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.02), desk.material); bezel.position.copy(screen.position); bezel.rotation.x = -0.55; bezel.translateZ(-0.012); group.add(bezel);
  function drawScreen(bay, total, hint) {
    const g = screenC.getContext('2d');
    g.fillStyle = '#071a22'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = 'rgba(95,224,255,.35)'; g.lineWidth = 2; for (let y = 4; y < 160; y += 8) { g.globalAlpha = 0.25; g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = '#5fe0ff'; g.font = '700 54px system-ui, sans-serif'; g.textBaseline = 'middle';
    g.fillText(`Bay ${bay + 1}`, 22, 52); g.font = '600 30px system-ui, sans-serif'; g.fillStyle = '#9fefff'; g.textAlign = 'right'; g.fillText(`of ${total}`, 490, 52); g.textAlign = 'left';
    g.font = '600 34px system-ui, sans-serif'; g.fillStyle = '#e8fbff'; g.fillText(hint || mech.name, 22, 118);
    screenTex.needsUpdate = true;
  }
  const buttons = [];
  function button(id, x, color, r, label) {
    const b = new THREE.Group(); b.position.set(x, top + 0.05, cz); group.add(b);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.3, 0.02, 24), desk.material); b.add(base);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 24), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, metalness: 0.2, roughness: 0.35 }));
    cap.position.y = 0.022; cap.castShadow = true; b.add(cap);
    if (label) { // an arrow or text printed on top
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.font = `700 ${label.length > 2 ? 30 : 84}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 64, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const top2 = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 24), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
      top2.rotation.x = -Math.PI / 2; top2.position.y = 0.0375; b.add(top2); cap.userData.label = top2;
    }
    const btn = { id, group: b, cap, r, down: 0 }; cap.userData.button = btn; buttons.push(btn); return btn;
  }
  button('prev', -0.32, 0x3a7bd5, 0.032, '◀');
  button('next', 0.13, 0x3a7bd5, 0.032, '▶');
  button('launch', 0.33, 0xd8322a, 0.05, 'LAUNCH');
  const press = (btn) => { btn.down = 0.25; sfx('button', btn.group.position); buzz(null, 0.4, 40); onChange(mech, btn.id); };

  // ---- held parts, flying parts
  const held = new Map();  // hand -> { kind, id, obj, slot?, spin? }
  const flying = [];       // { obj, from, to, t, slot, id }
  const fresh = (kind, id) => { const o = makePart(kind === 'arm' ? 'armR' : kind, id, mech.paint); o.scale.setScalar(S); shadowOn(o); group.add(o); return o; };
  const socketWorld = (slot, v = new THREE.Vector3()) => model.localToWorld(v.copy(socketsFor(ids.core)[slot]));
  function targetSlot(kind, id, near) { // which slot a part goes to: the nearest arm to where you hold it, or the next free arm on a tap
    if (kind !== 'arm') return kind;
    if (near) return socketWorld('armL').distanceTo(near) < socketWorld('armR').distanceTo(near) ? 'armL' : 'armR';
    if (!ids.armR) return 'armR'; if (!ids.armL) return 'armL';
    if (ids.armR !== id) return 'armR'; if (ids.armL !== id) return 'armL'; return 'armR';
  }
  function attach(slot, id, at) {
    const same = ids[slot] === id;
    mount(slot, id); sfx('snap', at || socketWorld(slot)); buzz(null, 0.7, 70);
    if (!same) changed('part');
  }
  function detach(slot) {
    if (!REMOVABLE.has(slot) || !ids[slot] || ids[slot] === 'none') return false;
    mount(slot, slot === 'pack' ? 'none' : null); sfx('unsnap', socketWorld(slot)); changed('part'); return true;
  }

  // ---- what a ray points at
  const hitList = () => [...tray.map(t => t.holder), ...Object.values(mounted).filter(Boolean), ...buttons.map(b => b.cap), plate];
  function pick(ray) {
    const hits = ray.intersectObjects(hitList(), true);
    for (const h of hits) {
      let o = h.object;
      if (o.userData.button) return { kind: 'button', button: o.userData.button, point: h.point };
      if (o === plate) return { kind: 'turntable', point: h.point };
      while (o && !o.userData.slot && !tray.some(t => t.holder === o)) o = o.parent;
      if (!o) continue;
      const t = tray.find(t => t.holder === o || t.obj === o);
      if (t) return { kind: 'tray', item: t, point: h.point };
      if (o.parent === model) return { kind: 'part', slot: o.userData.slot, point: h.point };
    }
    return null;
  }
  function tap(hit) {
    if (!hit) return;
    if (hit.kind === 'button') return press(hit.button);
    if (hit.kind === 'tray') { // fly a copy onto the mech
      const t = hit.item, slot = targetSlot(t.kind, t.id), obj = fresh(t.kind, t.id);
      if (slot === 'armL') obj.scale.x = -S; // a left arm is the mirror of the right
      obj.position.copy(worldCenter(t)); sfx('pickup', obj.position);
      flying.push({ obj, from: obj.position.clone(), slot, id: t.id, t: 0 });
      return;
    }
    if (hit.kind === 'part') { if (!detach(hit.slot)) { sfx('button', hit.point); buzz(null, 0.2, 30); } }
  }

  // ---- VR grip: grab near the hand
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function grab(hand, pos) {
    let best = null, bd = 1e9;
    for (const t of tray) { const d = worldCenter(t, tmp).distanceTo(pos) - t.r * 0.6; if (d < 0.06 && d < bd) { bd = d; best = { kind: 'tray', t }; } }
    for (const slot of SLOTS) {
      if (!mounted[slot] || !REMOVABLE.has(slot)) continue;
      const d = socketWorld(slot, tmp).distanceTo(pos) - 0.03; if (d < 0.05 && d < bd) { bd = d; best = { kind: 'part', slot }; }
    }
    if (best && best.kind === 'tray') {
      const obj = fresh(best.t.kind, best.t.id); obj.position.copy(pos);
      held.set(hand, { kind: best.t.kind, id: best.t.id, obj, snap: null, name: best.t.name }); sfx('pickup', pos); buzz(hand, 0.35, 40); return true;
    }
    if (best && best.kind === 'part') {
      const slot = best.slot, id = ids[slot], kind = kindOf(slot);
      detach(slot);
      const obj = fresh(kind, id); if (slot === 'armL') obj.scale.x = -S; obj.position.copy(pos);
      held.set(hand, { kind, id, obj, snap: null, name: (tray.find(t => t.kind === kind && t.id === id) || {}).name }); buzz(hand, 0.35, 40); return true;
    }
    // the turntable rim: grab it and turn it
    tmp.copy(pos).sub(spin.position); const rr = Math.hypot(tmp.x, tmp.z);
    if (rr < 0.3 && Math.abs(tmp.y) < 0.12) { held.set(hand, { spin: true, a: Math.atan2(tmp.x, tmp.z) }); sfx('spin', spin.position); return true; }
    return false;
  }
  function release(hand) {
    const h = held.get(hand); if (!h) return; held.delete(hand);
    if (h.spin) return;
    group.remove(h.obj);
    if (h.snap) attach(h.snap, h.id, h.obj.position);
    else { sfx('unsnap', h.obj.position); poof(h.obj); }
  }
  const poofs = [];
  function poof(obj) { group.add(obj); poofs.push({ obj, t: 0, s: Math.abs(obj.scale.y) }); }

  function update(dt, hands = []) {
    // held parts follow the hand; near their socket they jump onto it (magnet)
    for (const [hand, h] of held) {
      const hp = hands[hand] && hands[hand].pos; if (!hp) continue;
      if (h.spin) { tmp.copy(hp).sub(spin.position); const a = Math.atan2(tmp.x, tmp.z); let d = a - h.a; d = Math.atan2(Math.sin(d), Math.cos(d)); spin.rotation.y += d; h.a = a; continue; }
      const slot = targetSlot(h.kind, h.id, hp), sw = socketWorld(slot, tmp2);
      const near = sw.distanceTo(hp) < SNAP;
      if (near && h.snap !== slot) { buzz(hand, 0.5, 30); sfx('servo', sw); }
      h.snap = near ? slot : null;
      h.obj.scale.x = slot === 'armL' ? -S : S;
      if (near) { h.obj.position.copy(sw); h.obj.quaternion.copy(spin.quaternion); }
      else { h.obj.position.copy(hp); h.obj.position.y -= 0.02; h.obj.quaternion.copy(spin.quaternion); }
    }
    // tapped parts fly in an arc onto their socket
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt / 0.4; const k = Math.min(1, f.t), e = k * k * (3 - 2 * k);
      const to = socketWorld(f.slot, tmp);
      f.obj.position.lerpVectors(f.from, to, e); f.obj.position.y += Math.sin(k * Math.PI) * 0.12; f.obj.quaternion.copy(spin.quaternion);
      if (k >= 1) { group.remove(f.obj); flying.splice(i, 1); attach(f.slot, f.id); }
    }
    for (let i = poofs.length - 1; i >= 0; i--) { const p = poofs[i]; p.t += dt / 0.25; p.obj.scale.setScalar(p.s * Math.max(0.01, 1 - p.t)); if (p.t >= 1) { group.remove(p.obj); poofs.splice(i, 1); } }
    // gentle idle turn when nobody is holding it, buttons spring back, markers pulse
    if (![...held.values()].some(h => h.spin)) spin.rotation.y += dt * 0.12;
    for (const b of buttons) { b.down = Math.max(0, b.down - dt); b.cap.position.y = 0.022 - (b.down > 0 ? 0.012 : 0); if (b.cap.userData.label) b.cap.userData.label.position.y = b.cap.position.y + 0.0155; }
    markMat.opacity = 0.35 + 0.25 * Math.sin(performance.now() / 300);
  }

  setMech(mech);
  return {
    group, model, spin, tray, buttons,
    get mech() { return mech; },
    setMech, pick, tap, grab, release, update, drawScreen,
    heldName() { for (const h of held.values()) if (h.name) return h.name; return ''; },
    spinBy(a) { spin.rotation.y += a; },
    holding: (hand) => held.has(hand),
    // tests and other modules: put a part on without the animation
    put(slot, id) { attach(slot, id); },
  };
}
