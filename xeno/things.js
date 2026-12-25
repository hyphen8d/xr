// Xeno: the things you can pick up: glowing fruit on a little plant (left), the zero-g toy orb on its stand (right),
// and the crystals the creature sheds, which fly into a jar. Things fall slowly in here, and nothing gets lost: whatever is left
// lying around floats back to its place.
//   const things = createThings({ scene, motes, snd, buzz })
//   things.beckon = 'fruit' | 'orb' | null   that kind swells and sparkles, to say 'pick me up'
//   things.setEye(y)      sets every height to suit whoever is playing
//   things.items          { kind: 'fruit' | 'orb' | 'crystal', color, pos, vel, r, state: 'rest' | 'held' | 'free' | 'hover' | 'mouth' | 'home' | 'gone', hand }
//   things.shed(from, color)   a crystal pops out;  things.onCrystal = () => {} when it is collected
//   things.owed   crystals still on their way to the jar;  things.gem   their shape and material
//   things.tidy()         fruit and orb go straight back to their places
//   things.onThrow(item, speed)  things.onTake(item) taken from the creature's mouth
import * as THREE from 'three';
export const FOOD = { gold: 0xffb52e, blue: 0x3f8cff, pink: 0xff4fa8 }, RIPE = ['gold', 'blue']; // pink has no power yet: a closed bud
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createThings({ scene, motes, snd, buzz, ground }) {
  const items = [], P = { plant: V(-0.5, 0, -0.3), stand: V(0.5, 0, -0.3), jar: V(0.84, 0, -0.74) }; let eye = 1.4, count = 0, clock = 0; const a = V(), b = V();
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });
  // ---- the plant: a pot, three stems that bow under their fruit, and a few leaves
  const plant = new THREE.Group(), stems = new THREE.Group(); plant.position.copy(P.plant); scene.add(plant); plant.add(stems);
  const dark = std(0x2a2550, { roughness: 0.35, metalness: 0.4 }), green = std(0x2f9d86, { side: THREE.DoubleSide, emissive: 0x0b3a38 });
  const lathe = (pts, m, seg = 28) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), m), glowBand = (color) => new THREE.MeshBasicMaterial({ color });
  const pot = lathe([[0, 0], [0.15, 0], [0.13, 0.05], [0.07, 0.12], [0.06, 0.3], [0.09, 0.42], [0.15, 0.5], [0.155, 0.54], [0.13, 0.545], [0.12, 0.5], [0, 0.48]], dark); plant.add(pot); const band = new THREE.Mesh(new THREE.TorusGeometry(0.153, 0.006, 6, 40), glowBand(0xffb066)); band.rotation.x = Math.PI / 2; band.position.y = 0.52; plant.add(band);
  const slots = [[0.14, 0.2, 0.02], [-0.04, 0.3, -0.03], [-0.15, 0.1, 0.14]].map(([x, y, z]) => V(x, y, z)); // where the fruit hangs, from the middle of the pot's top
  const parts = []; for (const s of slots) { const top = s.clone().add(V(0, 0.09, 0)), c = new THREE.CatmullRomCurve3([V(s.x * 0.1, -0.04, s.z * 0.1), V(s.x * 0.1, s.y * 0.7, s.z * 0.1), V(s.x * 0.55, s.y + 0.15, s.z * 0.55), top.clone().add(V(0, 0.02, 0)), top.clone().add(V(0, -0.045, 0))]); parts.push(new THREE.TubeGeometry(c, 22, 0.008, 6)); }
  for (let i = 0; i < 9; i++) { const q = i * 2.4, g = new THREE.SphereGeometry(1, 10, 6); g.scale(0.035, 0.006, 0.1); g.translate(0, 0, 0.1); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) - p.getZ(k) ** 2 * 2.2 + p.getZ(k) * (0.5 + (i % 3) * 0.35)); g.rotateY(q); g.translate(0, (i % 3) * 0.03, 0); g.computeVertexNormals(); parts.push(g); }
  for (const g of parts) stems.add(new THREE.Mesh(g, green)); mergeInto(stems, green);
  // ---- the toy stand and the crystal jar
  const stand = new THREE.Group(); stand.position.copy(P.stand); scene.add(stand); const post = lathe([[0, 0], [0.15, 0], [0.13, 0.04], [0.045, 0.1], [0.04, 0.55], [0.09, 0.64], [0.1, 0.67], [0.08, 0.675], [0, 0.63]], dark); stand.add(post); const cup = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.006, 6, 36), glowBand(0x8f7bff)); cup.rotation.x = Math.PI / 2; stand.add(cup);
  const jar = new THREE.Group(); jar.position.copy(P.jar); scene.add(jar); const foot = lathe([[0, 0], [0.13, 0], [0.11, 0.04], [0.05, 0.1], [0.05, 0.45], [0.1, 0.52], [0.105, 0.55], [0, 0.55]], dark); jar.add(foot);
  const glass = lathe([[0.085, 0], [0.1, 0.05], [0.1, 0.19], [0.085, 0.23]], new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.2, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })); jar.add(glass);
  const gem = new THREE.CylinderGeometry(0.4, 0.75, 1.1, 6).toNonIndexed(); gem.translate(0, 0.35, 0); const tipG = new THREE.ConeGeometry(0.4, 0.5, 6).toNonIndexed(); tipG.translate(0, 1.15, 0); const gemG = join([gem, tipG]); gemG.computeVertexNormals();
  const gemMat = new THREE.MeshStandardMaterial({ roughness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.35 }); gemMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb * 1.6;'); };
  const pile = new THREE.InstancedMesh(gemG, gemMat, 24); pile.count = 0; jar.add(pile); { const d = new THREE.Object3D(); for (let i = 0; i < 24; i++) { const q = i * 2.4, r = 0.062 * Math.sqrt((i % 6 + 0.4) / 6); d.position.set(Math.cos(q) * r, 0.02 + (i / 6 | 0) * 0.042, Math.sin(q) * r); d.rotation.set(Math.sin(i * 7) * 1.1, i, Math.cos(i * 5) * 1.1); d.scale.setScalar(0.026); d.updateMatrix(); pile.setMatrixAt(i, d.matrix); pile.setColorAt(i, new THREE.Color(0x7fe8ff)); } }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); jar.add(tag);
  function setCount(n, color) { if (color !== undefined && n) pile.setColorAt((n - 1) % 24, new THREE.Color(color)); if (pile.instanceColor) pile.instanceColor.needsUpdate = true; count = n; pile.count = Math.min(24, n); const g = cv.getContext('2d'); g.clearRect(0, 0, 256, 96); g.font = '64px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#bff6ff'; g.shadowColor = '#38d6ff'; g.shadowBlur = 14; g.fillText(String(n), 128, 70); tex.needsUpdate = true; }

  // ---- fruit, orb, crystals
  function mergeInto(group, m) { const gs = group.children.map(c => c.geometry); group.clear(); group.add(new THREE.Mesh(join(gs.map(g => g.index ? g.toNonIndexed() : g)), m)); }
  function join(gs) { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const l = gs.map(g => g.attributes[k].array), t = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let q = 0; for (const x of l) { t.set(x, q); q += x.length; } o.setAttribute(k, new THREE.BufferAttribute(t, 3)); } return o; }
  const fruitG = new THREE.SphereGeometry(1, 24, 18); { const p = fruitG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.atan2(z, x), k = 1 + 0.09 * Math.cos(q * 5) * (1 - y * y), n = y > 0.8 ? 1 - (y - 0.8) * 0.9 : 1; p.setXYZ(i, x * k, y * n * 1.06, z * k); } fruitG.computeVertexNormals(); }
  const glowy = (color, k) => { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.45), roughness: 0.28, emissive: color, emissiveIntensity: k }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat core = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance *= 0.35 + 1.1 * core * core;'); }; return m; };
  const add = (o) => { o.vel = V(); o.spin = V(); o.t = 0; o.pos = o.mesh.position; o.scale = o.fit = o.squash = 1; scene.add(o.mesh); items.push(o); return o; };
  RIPE.forEach((food, i) => { const mesh = new THREE.Mesh(fruitG, glowy(FOOD[food], 0.55)); add({ kind: 'fruit', food, color: FOOD[food], r: 0.046, mesh, state: 'rest', slot: i }); });
  { const bud = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.05, 7).rotateX(Math.PI), green); bud.position.copy(slots[2]).y += 0.025; stems.add(bud); }
  const orbM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }); orbM.onBeforeCompile = (s) => { s.uniforms.uT = orb.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = normalize(position);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uT;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat bnd = smoothstep(0.03, 0.0, abs(abs(vO.y) - 0.42) - 0.05); float mer = smoothstep(0.03, 0.0, abs(vO.x) - 0.05) + smoothstep(0.03, 0.0, abs(vO.z) - 0.05); float ln = clamp(bnd + mer * step(abs(vO.y), 0.42), 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.75, 0.2, 0.03), vec3(0.12, 0.08, 0.3), ln);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.45, 0.35, 1.0) * ln * (0.8 + 0.3 * sin(uT * 3.0)) + vec3(0.25, 0.07, 0.0);'); };
  const orb = add({ kind: 'orb', color: 0xff7a2e, r: 0.062, time: { value: 0 }, mesh: new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), orbM), state: 'rest' });
  function shed(from, color, size = 0) { // size: how big it already is, when it comes off the brow
    const mesh = new THREE.Mesh(gemG, gemMat.clone()); mesh.material.onBeforeCompile = gemMat.onBeforeCompile; mesh.material.color.set(color); const c = add({ kind: 'crystal', color, r: 0.03, mesh, state: 'pop' }); c.size0 = size; c.pos.copy(from); c.from = from.clone(); c.to = V((Math.random() - 0.5) * 0.5, eye - 0.38, -0.48 - Math.random() * 0.08); snd.play('crystal', { at: from }); motes.puff(from, { n: 14, color, speed: 0.4, size: 0.02 }); return c; }

  const seat = (o, out) => o.kind === 'fruit' ? out.copy(slots[o.slot]).add(plant.position).setY(slots[o.slot].y + stems.position.y) : o.kind === 'orb' ? out.set(P.stand.x, cup.position.y + 0.06 + Math.sin(clock * 1.7) * 0.008, P.stand.z) : out.copy(P.jar).setY(foot.scale.y * 0.55 + 0.2);
  function setEye(y) { eye = y; const p = Math.max(0.35, y - 0.74), k = p / 0.52; pot.scale.y = k; band.position.y = 0.52 * k; stems.position.y = p; const s = Math.max(0.4, y - 0.58); post.scale.y = s / 0.67; cup.position.y = s; const f = Math.max(0.3, y - 0.86); foot.scale.y = f / 0.55; glass.position.y = f; pile.position.y = f; tag.position.set(0, f + 0.29, 0); tag.lookAt(0, y, 0); }
  function collect(o) { o.state = 'gone'; scene.remove(o.mesh); o.mesh.material.dispose(); items.splice(items.indexOf(o), 1); setCount(count + 1, o.color); api.onCrystal?.(o); }
  function eat(o) { o.state = 'rest'; o.scale = 0; o.t = 0; o.hand && (o.hand.holding = null); o.hand = null; o.vel.set(0, 0, 0); seat(o, o.pos); }
  function tidy() { for (const o of items) { if (o.kind === 'crystal' || o.state === 'rest') continue; if (o.hand) o.hand.holding = null; o.hand = null; o.state = 'rest'; o.vel.set(0, 0, 0); seat(o, o.pos); } }
  const drop = (o) => { const h = o.hand; o.hand = null; h.holding = null; };

  function update(dt, hands, mode) {
    clock += dt; orb.time.value = clock;
    for (const h of hands) {
      let near = null, nd = 9; if (h.on && !h.holding) for (const o of items) { if (o.state === 'held' || o.scale < 0.7) continue; const d = Math.min(h.tip.distanceTo(o.pos), h.palm.distanceTo(o.pos)) - o.r; if (d < nd) { nd = d; near = o; } }
      if (near?.kind === 'crystal' && nd < 0.05 && near.state !== 'pop') { near.state = 'home'; near.t = 0; near.vel.set(0, 0.6, 0); snd.play('crystalGet', { at: near.pos }); buzz(h, 0.6, 50); motes.puff(near.pos, { n: 10, color: near.color }); near = null; }
      const can = near && near.kind !== 'crystal' && nd < (mode === 'vr' ? 0.085 : 0.12); if (can && h.near !== near) buzz(h, 0.15, 12); h.near = can ? near : null;
      if (can && h.pressed) { const was = near.state; near.state = 'held'; near.hand = h; h.holding = near; near.t = 0; buzz(h, 0.6, 40); snd.play(near.kind === 'fruit' && was === 'rest' ? 'foodPop' : 'grab', { at: near.pos }); if (was === 'mouth') api.onTake?.(near); }
      else if (h.holding && (h.released || !h.on)) { const o = h.holding; drop(o); o.state = 'free'; o.t = 0; api.fling(h, o.vel); const sp = o.vel.length(); o.spin.set(Math.random(), Math.random(), Math.random()).multiplyScalar(sp * 1.5); if (sp > 1) { if (o.vel.length() > 6) o.vel.setLength(6); snd.play('throw', { at: o.pos, power: Math.min(1, sp / 5) }); } api.onThrow?.(o, sp); }
    }
    for (const o of [...items]) {
      o.t += dt; if (o.scale < 1) { o.scale = Math.min(1, o.scale + (o.t > 5 ? dt * 0.8 : 0)); if (o.scale > 0 && !o.grew) { o.grew = true; motes.puff(o.pos, { n: 6, color: o.color, speed: 0.15 }); } } else o.grew = false;
      if (o.state === 'held') { const h = o.hand; o.pos.lerp(a.copy(h.tip).addScaledVector(h.dir, mode === 'vr' ? o.r * 0.35 : 0), Math.min(1, dt * 30)); o.mesh.rotation.y += dt * 0.4; }
      else if (o.state === 'rest') { seat(o, a); o.pos.lerp(a, Math.min(1, dt * 12)); if (o.kind === 'orb') { o.mesh.rotation.y += dt * 0.5; o.mesh.rotation.z = 0.3; } else o.mesh.rotation.set(Math.sin(clock * 0.9 + o.slot * 2) * 0.1, o.slot, 0); }
      else if (o.state === 'free') { // slow, floaty falling with soft bounces
        o.vel.y -= (o.kind === 'orb' ? 1.7 : 2.4) * dt; o.vel.multiplyScalar(Math.exp(-dt * 0.18)); o.pos.addScaledVector(o.vel, dt); const r = o.r, f = ground(o.pos.x, o.pos.z) + r, v = o.vel;
        if (o.pos.y < f) { if (o.pos.y < f - 0.12 && f > r + 0.05) { a.set(o.pos.x, 0, o.pos.z + 0.85).normalize(); const k = v.dot(a); if (k < 0) v.addScaledVector(a, -1.6 * k); o.pos.addScaledVector(a, dt * 2); } else { o.pos.y = f; if (v.y < -0.35) { snd.play('bounce', { at: o.pos, power: Math.min(1, -v.y / 4) }); v.y *= -0.68; } else v.y = 0; v.x *= 1 - 1.2 * dt - (v.y ? 0.05 : 0); v.z *= 1 - 1.2 * dt - (v.y ? 0.05 : 0); } }
        const dx = o.pos.x, dz = o.pos.z + 2.5, D = Math.hypot(dx, dz), H = 4.9; if (D > 6.7) { const nx = dx / D, nz = dz / D, k = v.x * nx + v.z * nz; o.pos.x = nx * 6.7; o.pos.z = nz * 6.7 - 2.5; if (k > 0) { v.x -= 1.7 * k * nx; v.z -= 1.7 * k * nz; snd.play('bounce', { at: o.pos, power: Math.min(1, k / 4) }); } } if (o.pos.y > H - D * 0.25) { o.pos.y = H - D * 0.25; if (v.y > 0) v.y *= -0.7; }
        o.spin.multiplyScalar(Math.exp(-dt * 0.5)); o.mesh.rotation.x += o.spin.x * dt; o.mesh.rotation.y += o.spin.y * dt; o.mesh.rotation.z += o.spin.z * dt; if (v.lengthSq() < 0.02) o.still = (o.still || 0) + dt; else o.still = 0; if (o.still > (o.kind === 'orb' ? 6 : 2.5) || o.t > 25) { o.state = 'home'; o.t = 0; o.still = 0; }
      } else if (o.state === 'pop') { const t = Math.min(1, o.t / 1.4), k = 1 - (1 - t) ** 3; o.pos.lerpVectors(o.from, o.to, k); o.pos.y += Math.sin(k * Math.PI) * 0.35; o.mesh.rotation.y += dt * 9 * (1 - t); if (t >= 1) { o.state = 'hover'; o.t = 0; o.at = o.to.clone(); } }
      else if (o.state === 'hover') { o.pos.lerp(a.copy(o.at).setY(o.at.y + Math.sin(clock * 2) * 0.015), Math.min(1, dt * 6)); o.mesh.rotation.y += dt * 1.2; if (o.t > (o.kind === 'crystal' ? 14 : 9)) { o.state = 'home'; o.t = 0; o.vel.set(0, 0, 0); } }
      else if (o.state === 'home') { seat(o, a); const d = o.pos.distanceTo(a); o.vel.addScaledVector(b.copy(a).sub(o.pos).normalize(), dt * (6 + o.t * 8)); o.vel.multiplyScalar(Math.exp(-dt * 4)); o.pos.addScaledVector(o.vel, dt); if (d < 0.09 || o.t > 6) { if (o.kind === 'crystal') { collect(o); continue; } o.state = 'rest'; o.vel.set(0, 0, 0); } }
      o.squash += ((o.state === 'mouth' ? o.fit : 1) - o.squash) * Math.min(1, dt * 14); // a small Xeno's mouth is smaller than the orb, so it shrinks to fit
      o.mesh.scale.setScalar(Math.max(0.0001, o.kind === 'crystal' ? (o.size0 && o.state === 'pop' ? THREE.MathUtils.lerp(o.size0, 0.036, Math.min(1, o.t)) : 0.036 * Math.min(1, o.t * 4 + (o.state === 'pop' ? 0 : 1))) : o.r * o.scale * o.squash * (api.beckon === o.kind && o.state === 'rest' ? 1.08 + 0.12 * Math.sin(clock * 5) : 1)));
    }
  }
  const api = { gem: { geometry: gemG, material: gemMat }, coming: 0, get owed() { return api.coming + items.filter(o => o.kind === 'crystal').length; }, items, orb, plant, P, setEye, setCount, shed, eat, tidy, update, seat, fling: () => {}, onCrystal: null, onThrow: null, onTake: null, get count() { return count; } }; setEye(eye); setCount(0); return api;
}
