// Xeno: hats, collars and skins. Small while he holds them, and they swell to fit as they come close to Xeno, so every one fits at
// every size. A skin is a flask: touch Xeno with it and the new skin washes over it from the nose; again takes it off.
//   const wear = createWear({ scene, things, rig, U, own, snd, motes, buzz, mat })
//   wear.add(item, from)      a thing he owns: on Xeno, on its peg (peg(id) says where), or popping out of the Maker at 'from'
//   wear.update(dt)           after rig.update
//   wear.off(item)            back to its peg;  wear.send(item)  it flies to Xeno and goes on by itself
//   wear.onDress = (item) => {}
// Hats are modelled around the middle of the skull (1 = skull half width), collars around the neck (1 = neck half width).
import * as THREE from 'three';
import { at, craft, lathe } from './craft.js';
import { CATALOG } from './own.js';
import { SKINS } from './skin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, Y = V(0, 1);
const BRASS = 0xd9a441, LEATHER = 0x6b3a2a, NAVY = 0x27346e, CREAM = 0xf3e7cf, PLUM = 0x8a2f6b, STAR = 0xffd45e;
const star = (r, d) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i * Math.PI / 5 + Math.PI / 2, k = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(q) * k, Math.sin(q) * k); } return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); };

const MODELS = {
  goggles() { // pushed up on the forehead
    const gap = 0.42, parts = [[at(new THREE.TorusGeometry(1, 0.075, 6, 32, Math.PI * 2 - gap * 2).rotateZ(Math.PI / 2 + gap) /* the strap ends inside the cups: whole, it cut through the lenses */, [0, 0.4, -0.02], [Math.PI / 2 - 0.42, 0, 0], [1.0, 1.02, 1.9]), LEATHER]];
    for (const x of [-1, 1]) {
      const p = [x * 0.34, 0.8, 0.86], r = [-0.62, x * 0.22, 0];
      parts.push([at(new THREE.TorusGeometry(0.27, 0.07, 7, 20), p, r), BRASS, 0.12], [at(new THREE.CylinderGeometry(0.29, 0.33, 0.16, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.08), p, r), LEATHER], [at(new THREE.SphereGeometry(0.27, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.35), p, r), 0x3fd8e8, 0.45]);
      parts.push([at(new THREE.SphereGeometry(0.05, 8, 6), [x * 0.68, 0.72, 0.72]), BRASS, 0.2]);
    }
    parts.push([at(new THREE.TorusGeometry(0.1, 0.035, 6, 12, Math.PI), [0, 0.86, 0.9], [-0.5, 0, 0]), BRASS]); return parts;
  },
  cap() { // worn a little to one side
    const T = [0.06, 0.62, 0.21] /* far enough forward to cover the gem on the brow */, tilt = [0.02, 0, -0.1], put = (g) => at(g, T, tilt), peak = new THREE.CircleGeometry(0.62, 26, 0, Math.PI).scale(1, 1.2, 1); peak.rotateX(Math.PI / 2 + 0.1); { const p = peak.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getX(i) ** 2 * 0.2); peak.computeVertexNormals(); }
    const parts = [[put(lathe([[0.6, 0], [0.62, 0.12], [0.6, 0.26]])), 0x141a3c], [put(lathe([[0.6, 0.26], [0.78, 0.44], [0.8, 0.52], [0.7, 0.58], [0.3, 0.6], [0, 0.6]])), NAVY], [put(new THREE.TorusGeometry(0.61, 0.03, 4, 28).rotateX(Math.PI / 2).translate(0, 0.25, 0)), BRASS, 0.25], [put(new THREE.TorusGeometry(0.795, 0.02, 4, 28).rotateX(Math.PI / 2).translate(0, 0.49, 0)), BRASS, 0.15]];
    parts.push([put(at(peak, [0, 0.12, 0.28])), 0x141a3c], [put(at(star(0.15, 0.04), [0, 0.32, 0.66], [-0.3, 0, 0])), STAR, 0.7]); for (const x of [-1, 1]) parts.push([put(new THREE.SphereGeometry(0.045, 8, 6).translate(x * 0.55, 0.14, 0.32)), BRASS, 0.3]); return parts;
  },
  collar() { // its lights are the colour of Xeno's own
    const parts = [[new THREE.TorusGeometry(1.06, 0.13, 6, 32).rotateX(Math.PI / 2).scale(1, 1.5, 1), 0x2b2458]]; for (const y of [-0.17, 0.17]) parts.push([new THREE.TorusGeometry(1.1, 0.035, 5, 32).rotateX(Math.PI / 2).translate(0, y, 0), BRASS, 0.15]);
    for (let i = 0; i < 10; i++) { const q = i / 10 * Math.PI * 2 + 0.31; parts.push([at(new THREE.SphereGeometry(0.1, 7, 5), [Math.sin(q) * 1.17, 0, Math.cos(q) * 1.17]), 0x9fded0, 2]); }
    parts.push([at(new THREE.OctahedronGeometry(0.2), [0, -0.34, 1.2], [0, 0, 0], [0.8, 1.25, 0.6]), 0xbff5ea, 2], [at(new THREE.TorusGeometry(0.09, 0.03, 6, 14), [0, -0.12, 1.2]), BRASS, 0.2]); return parts;
  },
  scarf() {
    const wrap = new THREE.TorusGeometry(1.08, 0.24, 8, 36); { const p = wrap.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.atan2(p.getY(i), p.getX(i)); p.setZ(i, p.getZ(i) * 1.25 + Math.sin(q * 3) * 0.07 + Math.sin(q * 11) * 0.02); } wrap.rotateX(Math.PI / 2); wrap.computeVertexNormals(); }
    const tail = (x, l, turn) => { const g = new THREE.BoxGeometry(0.46, l, 0.1, 4, 10, 1), p = g.attributes.position; g.translate(0, -l / 2, 0); for (let i = 0; i < p.count; i++) { const k = -p.getY(i) / l; p.setZ(i, p.getZ(i) + Math.sin(k * 4) * 0.12 + k * 0.75); p.setX(i, p.getX(i) * (0.75 + k * 0.4)); } g.computeVertexNormals(); return at(g, [x, 0.02, 1.2], [0.12, 0, turn]); };
    const parts = [[wrap, PLUM], [tail(0.2, 1.15, 0.22), PLUM], [tail(-0.06, 0.85, -0.2), 0x9d3a7b], [at(new THREE.SphereGeometry(0.27, 14, 10), [0.08, 0, 1.2], [0, 0, 0], [1, 0.85, 0.8]), 0x9d3a7b]];
    for (const [x, y, z, r] of [[0.31, -0.5, 1.66, 0.12], [0.4, -0.86, 1.8, 0.1], [-0.16, -0.5, 1.75, 0.1]]) parts.push([at(star(r, 0.03), [x, y, z], [-0.45, 0, x]), STAR, 0.6]); for (let i = 0; i < 7; i++) { const q = 0.7 + i * 0.7; parts.push([at(star(0.12, 0.03).translate(0, 0, 1.3), [0, Math.sin(i * 5) * 0.08, 0], [0, q, 0]), STAR, 0.6]); } return parts;
  },
  flask(id) { // a skin, bottled
    const [dark, mid, light] = SKINS[id].colors;
    return [[lathe([[0, -0.9], [0.5, -0.86], [0.72, -0.5], [0.74, -0.1], [0.5, 0.35], [0.24, 0.5], [0.22, 0.72]], 16), mid, 0.5], [lathe([[0.75, -0.42], [0.77, -0.3], [0.755, -0.16]], 16), light, 0.7], [lathe([[0.62, -0.72], [0.73, -0.6], [0.75, -0.5]], 16), dark, 0.3], [at(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 18), [0, 0.78, 0]), BRASS, 0.2], [at(new THREE.TorusGeometry(0.26, 0.06, 6, 20).rotateX(Math.PI / 2), [0, 0.52, 0]), BRASS, 0.2]];
  },
};
const cache = {}; export const modelOf = (it) => cache[it.id] ||= craft(it.slot === 'skin' ? MODELS.flask(it.id) : MODELS[it.id]());
export const MINI = { hat: 0.052, neck: 0.045, skin: 0.05 }; // metres per model unit in his hand and on a peg

export function createWear({ scene, things, rig, U, own, snd, motes, buzz, mat, peg }) {
  const list = [], a = V(), b = V(), seatP = V(), seatQ = new THREE.Quaternion(), fits = {}; let body = null, sweep = -9;
  function refit() { // where things sit on this body
    const A = body = rig.anatomy, P = A.P, dir = P.neck2.clone().sub(P.neck1).normalize(), mid = P.neck1.clone().lerp(P.neck2, THREE.MathUtils.lerp(0.1, 0.45, A.a));
    fits.hat = { bone: rig.I.head, p: A.H.clone().sub(P.head), q: new THREE.Quaternion(), k: A.R }; fits.neck = { bone: rig.I.neck1, p: mid.sub(P.neck1), q: new THREE.Quaternion().setFromUnitVectors(Y, dir), k: THREE.MathUtils.lerp(0.245, 0.215, A.a) * Math.max(1, 1.2 - A.a * 0.21) }; /* small ones have thicker necks */ fits.neck.p.addScaledVector(V(0, 0, -1).applyQuaternion(fits.neck.q), fits.neck.k * 0.06); tintLids();
  }
  function seat(slot) { const f = fits[slot], bone = rig.bones[f.bone]; seatP.copy(f.p).applyMatrix4(bone.matrixWorld); bone.getWorldQuaternion(seatQ).multiply(f.q); return f.k * rig.size; }
  // ---- skins
  const cols = (id, o) => SKINS[id || 'own'].colors.forEach((c, i) => o[i].set(c));
  const tintLids = () => { const s = SKINS[own.s.worn.skin]; rig.tintLids(s ? new THREE.Color(s.colors[1]) : null); };
  function skin(id) { U.uPatA.value = U.uPatB.value; U.uSkinA.value.forEach((c, i) => c.copy(U.uSkinB.value[i])); cols(id, U.uSkinB.value); U.uPatB.value = SKINS[id || 'own'].pattern; sweep = 1.7; U.uSweep.value = sweep; }
  function add(it, from = null) {
    const o = things.add({ kind: 'wear', it, slot: it.slot, color: 0xffd37a, r: 0.055, mesh: new THREE.Mesh(modelOf(it), mat), state: 'rest', still: 0 }); o.k = MINI[it.slot]; o.seat = (out) => { out.copy(peg(it.id)); if (o.state === 'rest' && !peg.open(it.id)) out.y = -9; return out; }; /* its shelf is shut: out of sight and out of reach */ o.size = () => o.k; o.born = from ? 0 : 1; list.push(o);
    if (from) { o.pos.copy(from); o.state = 'hover'; o.at = from.clone(); o.t = 4; } else o.pos.copy(peg(it.id)); if (own.s.worn[it.slot] === it.id && it.slot !== 'skin') o.state = 'worn'; return o;
  }
  function off(o) { if (own.s.worn[o.slot] === o.it.id) own.wear(o.slot, null); if (o.state === 'worn') { o.state = 'home'; o.t = 0; o.vel.set(0, 0.4, 0); } }
  function dress(o) {
    const h = o.hand; if (h) { h.holding = null; o.hand = null; buzz(h, 0.8, 80); } snd.play('unlock', { at: o.pos, vol: 0.7 }); motes.puff(o.pos, { n: 24, color: o.color, speed: 0.5, size: 0.02, spread: 0.06 });
    if (o.slot === 'skin') { const id = own.s.worn.skin === o.it.id ? null : o.it.id; own.wear('skin', id); skin(id); tintLids(); snd.play('glow', { at: rig.pos }); o.state = 'home'; o.t = 0; o.vel.set(0, 0.5, 0); }
    else { const was = list.find(x => x !== o && x.slot === o.slot && x.state === 'worn'); if (was) off(was); o.state = 'worn'; o.on = 0; own.wear(o.slot, o.it.id); }
    api.onDress?.(o.it);
  }
  function send(o) { const h = o.hand; if (h) { h.holding = null; o.hand = null; } if (o.state === 'worn' || o.state === 'send') return; o.state = 'send'; o.t = 0; o.from = o.pos.clone(); snd.play('throw', { at: o.pos, power: 0.2 }); }
  function update(dt) {
    if (rig.anatomy !== body) refit(); if (sweep > -2) { sweep -= dt * 1.9; U.uSweep.value = sweep; }
    const shown = rig.group.visible;
    for (const o of list) {
      const mini = MINI[o.slot]; o.born = Math.min(1, o.born + dt * 1.6); o.mesh.visible = true;
      if (o.state === 'worn') {
        const k = seat(o.slot); o.on = Math.min(1, (o.on ?? 1) + dt * 4); const e = o.on * o.on * (3 - 2 * o.on); o.k += (k - o.k) * Math.max(e, 0); o.mesh.scale.setScalar(o.k); o.mesh.position.lerp(seatP, e); o.mesh.quaternion.slerp(seatQ, e); o.mesh.visible = shown; o.free = false; o.r = o.slot === 'hat' ? k * 0.75 : k; continue;
      }
      if (o.state === 'send') {
        o.t = Math.min(1, o.t + dt * 1.25); const e = o.t * o.t * (3 - 2 * o.t), k = o.slot === 'skin' ? mini : seat(o.slot); if (o.slot === 'skin') seatP.copy(rig.mouth); else o.mesh.quaternion.slerp(seatQ, e * 0.3);
        b.copy(seatP); if (o.slot === 'hat') b.y += k * 0.5; o.pos.lerpVectors(o.from, b, e); o.pos.y += Math.sin(e * Math.PI) * 0.1; o.k += (THREE.MathUtils.lerp(mini * peg.big, k, e * e) - o.k) * Math.min(1, dt * 12); o.mesh.scale.setScalar(o.k); if (o.t >= 1) dress(o); continue;
      }
      const shownOff = peg.shown(o.it.id); o.r = shownOff ? 0.075 : 0.055; const stowed = o.state === 'rest'; if (o.state === 'hover' && !peg.out) { o.state = 'home'; o.t = 0; } /* the Maker went down: follow it */ if (stowed) o.mesh.visible = peg.out && peg.open(o.it.id); let want = (shownOff ? mini * peg.big : mini) * (stowed ? 0.4 + 0.6 * peg.arms : 1), near = 0; if (o.state === 'held' && o.hand?.holding !== o) { o.state = 'home'; o.t = 0; }
      if (o.state === 'held' && o.slot !== 'skin' && own.s.worn[o.slot] === o.it.id) own.wear(o.slot, null); // he took it off
      if (o.state === 'held') {
        if (o.slot === 'skin') { let d = 9; for (const B of rig.balls) d = Math.min(d, o.pos.distanceTo(B.p) - B.r); if (d > 0.16) o.free = true; if (shown && o.free && d < 0.045) { o.free = false; dress(o); } }
        else { const k = seat(o.slot), reach = 0.1 + k * 0.6; b.copy(seatP); if (o.slot === 'hat') b.addScaledVector(a.set(0, 1, 0).applyQuaternion(seatQ), k * 0.75); let d = o.pos.distanceTo(b); for (const B of rig.balls) d = Math.min(d, o.pos.distanceTo(B.p) - B.r - 0.03 + reach); /* touching Xeno anywhere will do */ if (d > reach + 0.12) o.free = true; near = shown && o.free ? clamp(1 - (d - reach) / 0.35, 0, 1) : 0; want = THREE.MathUtils.lerp(mini, k, near * near * 0.8); if (near >= 1) dress(o); }
      } else { o.free = true; if (o.state === 'free') { o.state = 'home'; o.t = 0; } }
      o.k += (want * o.born - o.k) * Math.min(1, dt * 12); o.mesh.scale.setScalar(Math.max(1e-4, o.k)); if (o.state === 'rest') { if (shownOff) o.mesh.rotation.set(0.12, o.spin1 = (o.spin1 || 0) + dt * 0.8, 0); else o.mesh.rotation.set(0, peg.turn, 0); } else if (near) o.mesh.quaternion.slerp(seatQ, Math.min(1, dt * 8));
    }
  }
  cols(own.s.worn.skin, U.uSkinB.value); U.uPatB.value = SKINS[own.s.worn.skin || 'own'].pattern; U.uSweep.value = -9;
  const api = { list, add, off, send, update, onDress: null }; return api;
}
