// Xeno: the things you can pick up: glowing fruit on a little plant, the zero-g toy orb on its stand (stations.js moves both),
// and the crystals the creature sheds, which fly into a jar. Things fall slowly in here, and nothing gets lost: whatever is left
// lying around floats back to its place.
//   const things = createThings({ scene, motes, snd, buzz })
//   things.beckon = 'fruit' | 'orb' | null   that kind swells and sparkles, to say 'pick me up'
//   things.plea = true       Xeno is asking for light (plea.js): the fruit swells more, to be seen from further off
//   things.setEye(y)      sets every height to suit whoever is playing
//   things.place('plant' | 'stand' | 'jar', x, z, lift, y, tilt)   where each one stands (lift: its foot is up on the pad's ring; y, tilt: in the air while it moves);  things.bend(q) sways the stems;  things.float 0..1 lets the toys drift round their stand;  things.stands   [{ x, z, r }] what Xeno walks round
//   things.items          { kind: 'fruit' | 'orb' | 'crystal', color, pos, vel, r, state: 'rest' | 'held' | 'free' | 'hover' | 'mouth' | 'home' | 'gone', hand }
//   things.shed(from, color)   a crystal pops out, and present.js brings it to him;  things.onCrystal = () => {} when it is collected
//   things.orb            the toy in play: the orb, or the glide disc once he has thrown that (things.addDisc())
//   kind 'toy' is a toy with rules of its own (ribbon.js, wand.js): it hovers where he lets go of it;  things.cupY  how high the toy stand is
//   things.coin(hand)     a crystal out of the jar, on its way to the Maker (maker.js);  things.spent = () => how many he has used
//   things.owed   crystals still on their way to the jar;  things.gem   their shape and material
//   things.tidy()         fruit and orb go straight back to their places
//   a fruit in state 'send' is in Xeno's jaws: meal.js places it. o.tug: still on its stem (pluck.js)
//   things.recall()       every toy that is out flies back to the stand;  things.out   is one out?;  things.pointStand(ray) is the stand under the pointer, things.nearStand(ray) anywhere on or beside it
//   a toy that hovers unused for AWAY seconds floats home by itself
//   things.onThrow(item, speed)  things.onTake(item) taken from the creature's mouth
import * as THREE from 'three';
import { fruit, gemGeometry, gemMaterial, jarFootGeometry, jarGlass, orbMaterial, orbStandGeometry, plantGeometry, potGeometry, standCup, standMaterial } from './props.js'; // what they look like
import { createPluck } from './pluck.js';
export const FOOD = { gold: 0xffb52e, blue: 0x3f8cff, pink: 0xff4fa8 }, RIPE = ['gold', 'blue']; // pink has no power yet: a closed bud
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AWAY = 15, WIDE = 0.2, DWELL = 0.35; // seconds a toy waits in the air; how far round the stand's middle still counts as the stand while a toy is out; how long a hand rests there to call

export function createThings({ scene, motes, snd, buzz, ground }) {
  const items = [], P = { plant: V(-0.5, 0, -0.3), stand: V(0.5, 0, -0.3), jar: V(0.76, 0, -0.15) }; let spent = () => 0, eye = 1.4, count = 0, clock = 0; const a = V(), b = V();
  // ---- the plant: a pot, three stems that bow under their fruit, and a few leaves
  const plant = new THREE.Group(), stems = new THREE.Group(); plant.position.copy(P.plant); scene.add(plant); plant.add(stems);
  const stuff = standMaterial(), pot = new THREE.Mesh(potGeometry(), stuff); plant.add(pot);
  const slots = [[0.14, 0.2, 0.02], [-0.04, 0.3, -0.03], [-0.15, 0.1, 0.14]].map(([x, y, z]) => V(x, y, z)); // where the fruit hangs, from the middle of the pot's top
  const stalks = new THREE.Mesh(plantGeometry(slots), stuff), pluck = createPluck({ stems: stalks, slots, snd, buzz, motes }); stems.add(stalks);
  // ---- the toy stand, and the crystal jar with its foot: the lower half of the Maker (maker.js)
  const stand = new THREE.Group(); stand.position.copy(P.stand); scene.add(stand); const post = new THREE.Mesh(orbStandGeometry(), stuff); stand.add(post); const cup = standCup(); stand.add(cup); // the lit ring, and the button in the bowl
  const jar = new THREE.Group(); jar.position.copy(P.jar); scene.add(jar); const foot = new THREE.Mesh(jarFootGeometry(), stuff); jar.add(foot);
  const gl = jarGlass(), glass = new THREE.Mesh(gl.geometry, gl.material); jar.add(glass);
  const gemG = gemGeometry(), gemMat = gemMaterial();
  const pile = new THREE.InstancedMesh(gemG, gemMat, 24); pile.count = 0; jar.add(pile); { const d = new THREE.Object3D(); for (let i = 0; i < 24; i++) { const q = i * 2.4, r = 0.062 * Math.sqrt((i % 6 + 0.4) / 6); d.position.set(Math.cos(q) * r, 0.02 + (i / 6 | 0) * 0.042, Math.sin(q) * r); d.rotation.set(Math.sin(i * 7) * 1.1, i, Math.cos(i * 5) * 1.1); d.scale.setScalar(0.026); d.updateMatrix(); pile.setMatrixAt(i, d.matrix); pile.setColorAt(i, new THREE.Color(0x7fe8ff)); } }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); jar.add(tag);
  function setCount(n, color) { if (color !== undefined && n > spent()) pile.setColorAt((n - spent() - 1) % 24, new THREE.Color(color)); if (pile.instanceColor) pile.instanceColor.needsUpdate = true; count = n; n = Math.max(0, n - spent()); pile.count = Math.min(24, n); const g = cv.getContext('2d'); g.clearRect(0, 0, 256, 96); g.font = '64px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(14,12,44,.82)'; { const w = g.measureText(String(n)).width + 56; g.beginPath(); g.roundRect(128 - w / 2, 6, w, 84, 42); g.fill(); } g.fillStyle = '#bff6ff'; g.fillText(String(n), 128, 70); tex.needsUpdate = true; }

  // ---- fruit, orb, crystals
  const add = (o) => { o.vel = V(); o.spin = V(); o.t = 0; o.pos = o.mesh.position; o.scale = o.fit = o.squash = 1; scene.add(o.mesh); items.push(o); return o; };
  RIPE.forEach((food, i) => { const look = fruit(food), mesh = new THREE.Mesh(look.geometry, look.material); add({ kind: 'fruit', food, color: FOOD[food], r: 0.046, mesh, state: 'rest', slot: i }); });
  const orbT = { value: 0 };
  const orb = add({ kind: 'orb', color: 0xff7a2e, r: 0.062, time: orbT, mesh: new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), orbMaterial(orbT)), state: 'rest', toy: 'orb' }); let active = orb;
  const addDisc = (mesh, from) => { const o = add({ kind: 'orb', color: 0x7dffe0, r: 0.085, mesh, state: 'rest', toy: 'disc', curve: 0, bend: 0, was: V() }); mesh.scale.setScalar(o.r); if (from) { o.pos.copy(from); o.state = 'hover'; o.at = from.clone(); } else seat(o, o.pos); return o; };
  const COIN = 0.036; function coin(h) { const o = add({ kind: 'coin', color: 0x7fe8ff, r: 0.03, mesh: new THREE.Mesh(gemG, gemMat), state: 'held', hand: h }); o.mesh.material = gemMat.clone(); o.mesh.material.onBeforeCompile = gemMat.onBeforeCompile; o.mesh.material.color.set(o.color); o.mesh.scale.setScalar(COIN); /* the Maker adds these after update(), so they are drawn once before it sizes them */ jarAt(o.pos); return o; }
  const jarAt = (out) => out.copy(P.jar).setY(Math.max(0.05, foot.scale.y * 0.55 + 0.12 + P.jar.y)), remove = (o) => { if (o === active) active = orb; o.state = 'gone'; scene.remove(o.mesh); o.mesh.material.dispose(); items.splice(items.indexOf(o), 1); };
  function shed(from, color, size = 0, shape = gemG) { // size: how big it already is, when it comes off the tail;  shape: the heart (heart.js)
    const mesh = new THREE.Mesh(shape, gemMat.clone()); mesh.material.onBeforeCompile = gemMat.onBeforeCompile; mesh.material.color.set(color); const c = add({ kind: 'crystal', color, r: 0.03, mesh, state: 'pop' }); c.size0 = size; mesh.scale.setScalar(Math.max(0.0001, size)); c.pos.copy(from); c.from = from.clone(); snd.play('crystal', { at: from }); motes.puff(from, { n: 14, color, speed: 0.4, size: 0.02 }); return c; }

  const upright = (o, out) => o.seat ? o.seat(out) : o.toy === 'disc' ? out.set(P.stand.x - 0.03, cup.position.y - 0.13, P.stand.z + 0.13) : o.kind === 'fruit' ? out.copy(slots[o.slot]).add(plant.position).setY(slots[o.slot].y + stems.position.y) : o.kind === 'orb' ? out.set(P.stand.x, cup.position.y + 0.06 + Math.sin(clock * 1.7) * 0.008, P.stand.z) : out.copy(P.jar).setY(Math.max(0.05, foot.scale.y * 0.55 + 0.2 + P.jar.y));
  function seat(o, out) { // where it rests, also while what it rests on is on the move
    upright(o, out); const on = o.kind === 'fruit' ? plant : o.kind === 'orb' || o.kind === 'toy' ? stand : null; if (!on) return out; const p = o.kind === 'fruit' ? P.plant : P.stand; out.sub(p); if (on === plant) { out.y -= stems.position.y; out.applyQuaternion(stems.quaternion); out.y += stems.position.y; }
    out.applyQuaternion(on.quaternion).add(on.position); const f = on === stand ? api.float : 0; if (f) { const n = items.indexOf(o), q = clock * 3.2 + n * 2.1; out.x += Math.cos(q) * 0.035 * f; out.z += Math.sin(q) * 0.035 * f; out.y += (0.035 + 0.025 * Math.sin(clock * 5 + n * 1.7)) * f; } return out; }
  function setEye(y) { eye = y; stems.position.y = Math.max(0.35, y - 0.74); cup.position.y = Math.max(0.4, y - 0.58); feet(); const f = Math.max(0.42, y - 0.6) - 0.4; foot.scale.y = f / 0.55; glass.position.y = f; pile.position.y = f; label(); }
  function collect(o) { o.state = 'gone'; scene.remove(o.mesh); o.mesh.material.dispose(); items.splice(items.indexOf(o), 1); setCount(count + 1, o.color); api.onCrystal?.(o); }
  const up = { plant: 0, stand: 0 }; const feet = () => { for (const [m, k, h] of [[pot, 'plant', 0.52], [post, 'stand', 0.67]]) { m.position.y = up[k]; m.scale.y = ((m === pot ? stems : cup).position.y - up[k]) / h; } };
  function place(what, x, z, lift = 0, y = 0, tilt = null) { if (what in up && up[what] !== lift) { up[what] = lift; feet(); } P[what].x = x; P[what].z = z; const g = ({ plant, stand, jar })[what]; g.position.set(x, y, z); if (tilt) g.quaternion.copy(tilt); if (what === 'jar') { P.jar.y = y; jar.visible = y > -1.4; label(); } }
  function label(turn = Math.atan2(-P.jar.x, -P.jar.z)) { tag.position.set(Math.sin(turn) * 0.16, foot.scale.y * 0.55 - 0.035, Math.cos(turn) * 0.16); tag.rotation.set(-0.5, turn, 0, 'YXZ'); } // at the foot of the glass, on the side the Maker faces
  function eat(o) { o.state = 'rest'; o.scale = 0; o.t = 0; o.hand && (o.hand.holding = null); o.hand = null; o.vel.set(0, 0, 0); seat(o, o.pos); }
  function tidy() { for (const o of items) { if ((o.kind !== 'fruit' && o.kind !== 'orb' && o.kind !== 'toy') || o.state === 'rest') continue; if (o.hand) o.hand.holding = null; o.hand = null; o.state = 'rest'; o.vel.set(0, 0, 0); seat(o, o.pos); } }
  // ---- the stand calls its toys back: a tap on a screen, a fingertip in the headset
  const CUP = new THREE.Color(0x8f7bff), CALL = new THREE.Color(0xffb02e), ball = new THREE.Sphere(); let called = 0, wasIn = [], dwell = [0, 0];
  const isOut = (o) => (o.kind === 'orb' || o.kind === 'toy') && (o.state === 'free' || o.state === 'hover' || o.state === 'mouth');
  function recall() { const list = items.filter(isOut); called = 1; snd.play('button', { at: cup.getWorldPosition(a) }); for (const o of list) { motes.puff(o.pos, { n: 14, color: o.color, speed: 0.4, size: 0.018 }); o.state = 'home'; o.t = o.still = 0; o.vel.set(0, 1, 0); } return list.length; }
  function pointStand(ray) { let d = 9; for (const [y, r] of [[-0.03, 0.105], [-0.16, 0.075], [-0.28, 0.065], [-0.4, 0.065]]) { ball.set(a.copy(P.stand).setY(cup.position.y + y), r); if (ray.intersectSphere(ball, b)) d = Math.min(d, b.distanceTo(ray.origin)); } return d < 2 ? { kind: 'stand', p: a.copy(P.stand).setY(cup.position.y - 0.02).clone(), d } : null; }
  function nearStand(ray) { b.copy(P.stand).setY(cup.position.y - 0.7); const v = a.copy(P.stand).setY(cup.position.y + 0.1); return ray.distanceSqToSegment(b, v) < WIDE * WIDE; }
  function calling(dt, hands, mode) {
    const far = items.some(o => isOut(o) && o.t > 1.2); called = Math.max(0, called - dt * 2.5); cup.material.color.copy(CUP).lerp(CALL, far ? 0.65 + 0.35 * Math.sin(clock * 4) : 0).multiplyScalar(1 + called * 1.5); // it glows gold while a toy is out
    if (mode === 'vr') for (const h of hands) { const inside = h.on && !h.holding && [h.tip, ...h.points].some(p => Math.hypot(p.x - P.stand.x, p.z - P.stand.z) < 0.095 && p.y > cup.position.y - 0.3 && p.y < cup.position.y + 0.01); if (inside && !wasIn[h.i] && far && h.vel.length() < 1.5) { recall(); buzz(h, 0.6, 40); } wasIn[h.i] = inside;
      // the toys hang all round it, so a hand that rests on any of them, or pinches beside them, calls too. Squeezing a toy still takes it, and so does reaching for one that floats there
      const by = far && h.on && !h.holding && h.near?.state !== 'hover' && Math.hypot(h.tip.x - P.stand.x, h.tip.z - P.stand.z) < WIDE && h.tip.y > cup.position.y - 0.7 && h.tip.y < cup.position.y + 0.16 && h.vel.length() < 0.6; const was = dwell[h.i]; dwell[h.i] = by ? was + dt : 0; if (by && ((was < DWELL && dwell[h.i] >= DWELL) || (h.pressed && !h.near))) { recall(); buzz(h, 0.6, 40); } }
  }
  const drop = (o) => { const h = o.hand; o.hand = null; h.holding = null; };

  function glide(o, dt) { // the disc: flies flat and far, and bends the way he swung it
    if (o.state === 'held') { const v = o.hand.vel; if (v && Math.hypot(v.x, v.z) > 0.7) { const w = o.was, l = Math.hypot(w.x, w.z); if (l > 0.7) o.bend += (THREE.MathUtils.clamp((w.z * v.x - w.x * v.z) / (l * Math.hypot(v.x, v.z)) / Math.max(dt, 1e-3), -9, 9) - o.bend) * Math.min(1, dt * 9); w.copy(v); } else { o.bend *= Math.exp(-dt * 4); o.was.set(0, 0, 0); } o.curve = null; o.mesh.rotation.set(0.5, 0, 0); return; }
    if (o.state === 'free') { const v = o.vel; if (o.curve == null) { const k = THREE.MathUtils.clamp(o.bend * 0.2, -1.2, 1.2); o.curve = Math.abs(k) > 0.35 ? k : 0.35 * (Math.sign(k) || 1); if (v.y > 1.4) v.y = 1.4 + (v.y - 1.4) * 0.4; } if (o.touched) o.curve = 0; const q = o.curve * dt, c = Math.cos(q), s = Math.sin(q), x = v.x; v.x = x * c + v.z * s; v.z = v.z * c - x * s; o.turn = (o.turn || 0) + dt * 14 * Math.min(1, v.length()); }
  }
  const flat = (o) => { if (o.toy !== 'disc') return; if (o.state === 'free') { const v = o.vel, l = Math.hypot(v.x, v.z) || 1, k = (o.curve || 0) * 0.4; o.mesh.rotation.set(v.z / l * 0.1 - v.x / l * k, o.turn, -v.x / l * 0.1 - v.z / l * k, 'ZXY'); } else if (o.state === 'rest' || o.state === 'home') o.mesh.rotation.set(1.25, 0, 0, 'YXZ'); else if (o.state === 'hover') o.mesh.rotation.set(0.8, clock, 0, 'XYZ'); else if (o.state === 'mouth') o.mesh.rotation.set(0.1, 0, 0); };

  function update(dt, hands, mode) {
    clock += dt; orb.time.value = clock; calling(dt, hands, mode);
    for (const h of hands) {
      let near = null, nd = 9; if (h.on && !h.holding) for (const o of items) { if (o.state === 'held' || o.state === 'fly' || o.state === 'send' || o.scale < 0.7) continue; const d = Math.min(h.tip.distanceTo(o.pos), h.palm.distanceTo(o.pos)) - o.r; if (d < nd) { nd = d; near = o; } }
      if (near?.kind === 'crystal' && nd < 0.06) { api.take(near, h); near = null; }
      const can = near && near.kind !== 'crystal' && nd < (mode === 'vr' ? 0.085 : 0.12); if (can && h.near !== near) buzz(h, 0.15, 12); h.near = can ? near : null;
      if (can && h.pressed) { const was = near.state; if (near.kind === 'orb' && near !== active) { if (active.state !== 'held') { active.state = 'home'; active.t = 0; } active = near; } near.state = 'held'; near.hand = h; h.holding = near; near.t = 0; buzz(h, 0.6, 40); if (near.kind === 'fruit' && was === 'rest') pluck.start(near); else snd.play('grab', { at: near.pos }); if (was === 'mouth') api.onTake?.(near); }
      else if (h.holding && (h.released || !h.on)) { const o = h.holding; drop(o); if (o.tug) { pluck.back(o); o.state = 'rest'; continue; } if (o.kind === 'toy') { o.state = 'hover'; o.t = 0; o.at = o.pos.clone(); snd.play('drop', { at: o.pos }); continue; } o.state = 'free'; o.t = 0; o.touched = false; api.fling(h, o.vel); const sp = o.vel.length(); o.spin.set(Math.random(), Math.random(), Math.random()).multiplyScalar(sp * 1.5); if (sp > 1) { if (o.vel.length() > 6) o.vel.setLength(6); snd.play('throw', { at: o.pos, power: Math.min(1, sp / 5) }); } api.onThrow?.(o, sp); }
    }
    for (const o of [...items]) {
      if (o.state !== 'rest') o.sat = null; if (o.state !== 'home') o.ease = null;
      if (o.state === 'worn' || o.state === 'send' || o.state === 'fly' || o.state === 'back') { if (o.state === 'fly') o.mesh.scale.setScalar(0.036); continue; } if (o.toy === 'disc') glide(o, dt);
      if (o.kind === 'crystal') { o.t += dt; api.guide(o, dt, clock, hands); continue; }
      o.t += dt; if (o.scale < 1) { o.scale = Math.min(1, o.scale + (o.t > 5 ? dt * 0.8 : 0)); if (o.scale > 0 && !o.grew) { o.grew = true; motes.puff(o.pos, { n: 6, color: o.color, speed: 0.15 }); } } else o.grew = false;
      if (o.state === 'held' && o.tug) pluck.pull(o, seat(o, a), o.hand.tip, dt);
      else if (o.state === 'held') { const h = o.hand; o.pos.lerp(a.copy(h.tip).addScaledVector(h.dir, mode === 'vr' ? o.r * 0.35 : 0), Math.min(1, dt * 30)); o.mesh.rotation.y += dt * 0.4; }
      else if (o.state === 'rest') { seat(o, a); if (o.sat) o.pos.add(b.copy(a).sub(o.sat)); (o.sat ||= V()).copy(a); /* rides along with what it rests on */ o.pos.lerp(a, Math.min(1, dt * 12)); if (o.kind === 'orb') { o.mesh.rotation.y += dt * 0.5; o.mesh.rotation.z = 0.3; } else if (o.slot >= 0) o.mesh.rotation.set(Math.sin(clock * 0.9 + o.slot * 2) * 0.1, o.slot, 0); }
      else if (o.state === 'free') { // slow, floaty falling with soft bounces
        o.vel.y -= (o.toy === 'disc' ? THREE.MathUtils.lerp(1.6, 0.45, Math.min(1, Math.hypot(o.vel.x, o.vel.z) / 1.6)) : o.kind === 'orb' ? 1.7 : 2.4) * dt; o.vel.multiplyScalar(Math.exp(-dt * 0.18)); o.pos.addScaledVector(o.vel, dt); const r = o.r, f = ground(o.pos.x, o.pos.z) + r, v = o.vel;
        if (o.pos.y < f) { o.touched = true; if (o.pos.y < f - 0.12 && f > r + 0.05) { a.set(o.pos.x, 0, o.pos.z + 0.85).normalize(); const k = v.dot(a); if (k < 0) v.addScaledVector(a, -1.6 * k); o.pos.addScaledVector(a, dt * 2); } else { o.pos.y = f; if (v.y < -0.35) { snd.play('bounce', { at: o.pos, power: Math.min(1, -v.y / 4) }); v.y *= -0.68; } else v.y = 0; v.x *= 1 - 1.2 * dt - (v.y ? 0.05 : 0); v.z *= 1 - 1.2 * dt - (v.y ? 0.05 : 0); } }
        const dx = o.pos.x, dz = o.pos.z + 2.5, D = Math.hypot(dx, dz), H = 4.9; if (D > 6.7) { const nx = dx / D, nz = dz / D, k = v.x * nx + v.z * nz; o.pos.x = nx * 6.7; o.pos.z = nz * 6.7 - 2.5; if (k > 0) { v.x -= 1.7 * k * nx; v.z -= 1.7 * k * nz; snd.play('bounce', { at: o.pos, power: Math.min(1, k / 4) }); } } if (o.pos.y > H - D * 0.25) { o.pos.y = H - D * 0.25; if (v.y > 0) v.y *= -0.7; }
        if (o.t > 0.3) api.solids?.toy(o);
        o.spin.multiplyScalar(Math.exp(-dt * 0.5)); o.mesh.rotation.x += o.spin.x * dt; o.mesh.rotation.y += o.spin.y * dt; o.mesh.rotation.z += o.spin.z * dt; if (v.lengthSq() < 0.02) o.still = (o.still || 0) + dt; else o.still = 0; if (o.still > (o.kind === 'orb' ? 6 : 2.5) || o.t > 25) { o.state = 'home'; o.t = 0; o.still = 0; }
      } else if (o.state === 'hover') { o.pos.lerp(a.copy(o.at).setY(o.at.y + Math.sin(clock * 2) * 0.015), Math.min(1, dt * 6)); o.mesh.rotation.y += dt * 1.2; if (hands.some(h => h.on && !h.holding && h.tip.distanceTo(o.pos) < (mode === 'vr' ? 0.3 : 0.12))) o.t = Math.min(o.t, AWAY - 3); /* he is reaching for it */ if (o.t > AWAY) { o.state = 'home'; o.t = 0; o.vel.set(0, 0, 0); if (o.kind === 'orb' || o.kind === 'toy') o.ease = { from: o.pos.clone(), long: THREE.MathUtils.clamp(o.pos.distanceTo(seat(o, a)) * 1.6, 1.6, 3.2) }; } }
      else if (o.ease) { const k = Math.min(1, o.t / o.ease.long), q = k * k * (3 - 2 * k); o.pos.lerpVectors(o.ease.from, seat(o, a), q); o.pos.y += Math.sin(q * Math.PI) * 0.1; if (Math.random() < dt * 12) motes.puff(o.pos, { n: 1, color: o.color, speed: 0.05, size: 0.016 }); if (k >= 1) { o.state = 'rest'; o.vel.set(0, 0, 0); } } // nobody wants it now: it drifts back
      else if (o.state === 'home') { seat(o, a); const d = o.pos.distanceTo(a); o.vel.addScaledVector(b.copy(a).sub(o.pos).normalize(), dt * (6 + o.t * 8)); o.vel.multiplyScalar(Math.exp(-dt * 4)); o.pos.addScaledVector(o.vel, dt); if (d < 0.09 || o.t > 6) { if (o.kind === 'coin') { o.state = 'back'; continue; } o.state = 'rest'; o.vel.set(0, 0, 0); } }
      o.squash += ((o.state === 'mouth' ? o.fit : 1) - o.squash) * Math.min(1, dt * 14); // jaws.js: the orb is resized a little to suit the mouth
      flat(o); if (!o.size) o.mesh.scale.setScalar(Math.max(0.0001, o.kind === 'coin' ? COIN : o.r * o.scale * o.squash * (o.state !== 'rest' ? 1 : api.plea && o.kind === 'fruit' ? 1.3 + 0.2 * Math.sin(clock * 6) : api.beckon === o.kind ? 1.08 + 0.12 * Math.sin(clock * 5) : 1)));
      if (o.kind === 'fruit') { pluck.shape(o, dt); o.mesh.visible = o.scale > 0.01; }
    } pluck.update(dt);
  }
  const api = { gem: { geometry: gemG, material: gemMat }, coming: 0, plea: false, get owed() { return api.coming + items.filter(o => o.kind === 'crystal').length; }, items, add, get cupY() { return cup.position.y; }, addDisc, label, coin, remove, jarAt, set spent(f) { spent = f; setCount(count); }, get orb() { return active; }, collect, get waiting() { return items.find(o => o.kind === 'crystal' && o.state === 'hover') || null; }, plant, stand, P, place, bend: (q) => stems.quaternion.copy(q), float: 0, stands: [], solids: null, setEye, setCount, shed, eat, tidy, recall, pointStand, nearStand, get out() { return items.some(isOut); }, update, seat, fling: () => {}, onCrystal: null, onThrow: null, onTake: null, get count() { return count; } }; setEye(eye); setCount(0); return api;
}
