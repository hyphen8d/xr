// Xeno: the Light Wand. It throws a dot of light onto the floor, the walls or Xeno itself, and Xeno hunts it: it stares, creeps,
// wiggles and pounces. A paw on the dot catches it with a splash and a note, each one higher than the last. Five make a song.
//   const wand = createWand({ scene, things, rig, snd, motes, buzz, hint, player, U, mat, ground, aim })
//        aim() = on a screen, the ray under the pointer; null in the headset, where it points the way his hand does
//   wand.add(from)   wand.item   wand.update(dt)   wand.ready()   wand.run(dt, kit)      like ribbon.js
//   wand.dot   { pos, normal, on: 'floor' | 'wall' | 'body' | null, speed };  wand.caught  how many of the five
import * as THREE from 'three';
import { at, craft, lathe } from './craft.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, R = (a, b) => a + Math.random() * (b - a), Y = V(0, 1), Z = V(0, 0, 1);
export const SONG = 5, NOTES = [1, 1.125, 1.25, 1.5, 2]; // catches in a song, and their pitches
const TIP = 0.115, WALL = 6.5, MID = -2.5;               // from his grip to the lit end; the round room's wall and middle

export function createWand({ scene, things, rig, snd, motes, buzz, hint, player, U, mat, ground, aim }) {
  const a = V(), b = V(), c = V(), dir = V(0, 0, -1), tip = V(), last = V(), dot = { pos: V(), normal: V(0, 1), on: null, zone: null, speed: 0 }, ball = new THREE.Sphere(), ray = new THREE.Ray(), q = new THREE.Quaternion(), turnTo = new THREE.Quaternion();
  let item = null, clock = 0, gone = 0, seen = 0, caught = 0, phase = '', t = 0, wiggle = 0, near = 0, tries = 0, held = 0, rest = 0, said = false, model = null;
  const shapeOf = () => model ||= craft([[lathe([[0, -0.085], [0.011, -0.083], [0.013, -0.07], [0.0095, -0.05], [0.0125, -0.02], [0.0115, 0.02], [0.0085, 0.05], [0.011, 0.066], [0, 0.068]], 14), 0x3a2f8a], [at(new THREE.TorusGeometry(0.0125, 0.0028, 5, 16).rotateX(Math.PI / 2), [0, 0.052, 0]), 0xd9a441, 0.2], [at(new THREE.TorusGeometry(0.0135, 0.0028, 5, 16).rotateX(Math.PI / 2), [0, -0.068, 0]), 0xd9a441, 0.2],
    ...[0, 1, 2].map(i => [at(new THREE.TorusGeometry(0.024, 0.0026, 5, 10, Math.PI * 0.8), [Math.sin(i * 2.094) * 0.006, 0.088, Math.cos(i * 2.094) * 0.006], [0, i * 2.094 - Math.PI / 2, -0.9]), 0xd9a441, 0.2]), [at(new THREE.OctahedronGeometry(0.014), [0, 0.096, 0], [0, 0.4, 0], [1, 1.45, 1]), 0xbff5ea, 2]]).rotateX(Math.PI / 2); // along +z

  // ---- the dot and its faint beam: two squares in one mesh
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(new Float32Array(24), 3); g.setAttribute('position', P); g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1, -1, 2, 1, 2, 1, 3, -1, 3], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const uni = { uGlow: U.uGlow, uTime: { value: 0 }, uOn: { value: 0 } }, light = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: uni,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform vec3 uGlow; uniform float uTime, uOn; void main(){ vec3 col; vec3 w = mix(uGlow, vec3(1.0), 0.55);
      if (vU.y < 1.5) { float d = length(vU), q = atan(vU.y, vU.x); float core = smoothstep(0.34, 0.2, d), halo = pow(max(0.0, 1.0 - d), 2.2), ring = smoothstep(0.07, 0.0, abs(d - 0.62 - 0.05 * sin(uTime * 5.0))) * (0.55 + 0.45 * sin(q * 6.0 + uTime * 3.0)); col = w * core * 1.5 + uGlow * (halo * 0.9 + ring * 0.8); }
      else { float x = 1.0 - abs(vU.x), k = vU.y - 2.0; col = w * x * x * (0.22 * (1.0 - k) + 0.05); }
      gl_FragColor = vec4(col * uOn, 1.0); }` })); light.frustumCulled = false; light.renderOrder = 4; light.visible = false; scene.add(light);

  function add(from) {
    const mesh = new THREE.Mesh(shapeOf(), mat); item = things.add({ kind: 'toy', toy: 'wand', color: 0x9fffe6, r: 0.05, size: 1, mesh, state: 'rest', seat: (o) => o.set(things.P.stand.x + 0.135, things.cupY + 0.02 + Math.sin(clock * 1.5) * 0.006, things.P.stand.z + 0.02) });
    if (from) { item.pos.copy(from); item.state = 'hover'; item.at = from.clone(); } else item.seat(item.pos); return item;
  }

  // ---- where the light lands
  const over = (p) => { const D = Math.hypot(p.x, p.z - MID); return p.y <= ground(p.x, p.z) ? 'floor' : D >= WALL ? 'wall' : p.y >= 4.9 - D * 0.25 ? 'roof' : null; };
  function shine() {
    let d = 14, hit = null; for (let s = 0.12, prev = 0; s < 14; prev = s, s += 0.12) if ((hit = over(ray.at(s, a)))) { let lo = prev, hi = s; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, h = over(ray.at(m, a)); if (h) { hi = m; hit = h; } else lo = m; } d = hi; break; } if (!hit) return null;
    ray.at(d, dot.pos); if (hit === 'floor') { dot.normal.copy(Y); if (dot.pos.y < ground(dot.pos.x, dot.pos.z) - 0.04) dot.normal.copy(ray.direction).setY(0).normalize().negate(); } else if (hit === 'wall') dot.normal.set(-dot.pos.x, 0, MID - dot.pos.z).normalize(); else dot.normal.set(0, -1, 0);
    dot.zone = null; if (rig.group.visible) for (const B of rig.balls) { ball.set(B.p, B.r); if (ray.intersectSphere(ball, b)) { const k = b.distanceTo(ray.origin); if (k < d) { d = k; dot.pos.copy(b); dot.normal.copy(b).sub(B.p).normalize(); dot.zone = B.zone; hit = 'body'; } } }
    return hit === 'roof' ? 'wall' : hit;
  }
  function draw(k) {
    const s = (0.13 + 0.012 * Math.sin(clock * 6)) * k * clamp(0.75 + dot.pos.distanceTo(player.head) * 0.14, 0.75, 1.5); b.copy(Math.abs(dot.normal.y) > 0.9 ? Z : Y).cross(dot.normal).normalize(); c.crossVectors(dot.normal, b); a.copy(dot.pos).addScaledVector(dot.normal, dot.on === 'body' ? 0.03 : 0.035);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => P.setXYZ(i, a.x + (b.x * u + c.x * v) * s, a.y + (b.y * u + c.y * v) * s, a.z + (b.z * u + c.z * v) * s));
    b.copy(a).sub(tip).cross(c.copy(player.head).sub(tip)).normalize(); const w0 = 0.003, w1 = 0.012 * k; P.setXYZ(4, tip.x - b.x * w0, tip.y - b.y * w0, tip.z - b.z * w0); P.setXYZ(5, tip.x + b.x * w0, tip.y + b.y * w0, tip.z + b.z * w0); P.setXYZ(6, a.x + b.x * w1, a.y + b.y * w1, a.z + b.z * w1); P.setXYZ(7, a.x - b.x * w1, a.y - b.y * w1, a.z - b.z * w1); P.needsUpdate = true;
  }
  function update(dt) {
    clock += dt; uni.uTime.value = clock; rest -= dt; if (!item || item.state === 'gone') { light.visible = false; dot.on = null; return; } const h = item.state === 'held' ? item.hand : null, m = item.mesh;
    if (!h) { held = 0; dot.on = null; light.visible = false; m.quaternion.slerp(turnTo.setFromEuler(new THREE.Euler(-1.25, 0.25 + Math.sin(clock * 0.8) * 0.15, 0, 'YXZ')), Math.min(1, dt * 6)); q.copy(m.quaternion); return; } // it floats, tip up
    const r = aim(); if (r) { ray.copy(r); dir.copy(ray.direction); } else dir.lerp(h.dir, held ? Math.min(1, dt * 14) : 1).normalize(); gone = Math.max(0, gone - dt); held += dt;
    if (!r) { ray.origin.copy(item.pos).addScaledVector(dir, TIP); ray.direction.copy(dir); } dot.on = shine(); if (r && dot.on) dir.copy(dot.pos).sub(item.pos).normalize();
    m.quaternion.copy(q.setFromUnitVectors(Z, dir)); tip.copy(item.pos).addScaledVector(dir, TIP); const sp = held > dt * 2 ? last.distanceTo(dot.pos) / Math.max(dt, 1e-3) : 0; last.copy(dot.pos); dot.speed += (Math.min(sp, 12) - dot.speed) * Math.min(1, dt * 9);
    seen += ((dot.on && gone <= 0 ? 1 : 0) - seen) * Math.min(1, dt * 14); uni.uOn.value = Math.min(1, held * 3); light.visible = !!dot.on && seen > 0.02; if (light.visible) draw(seen);
    if (dot.on && gone <= 0 && Math.random() < dt * 9) motes.puff(dot.pos, { n: 1, color: U.uGlow.value.getHex(), speed: 0.18, size: 0.014, up: 0.25, life: 0.8 });
  }

  // ---- the hunt
  const go = (p) => { phase = p; t = 0; };
  function got(kit) { // under its paw!
    const n = caught++; gone = caught >= SONG ? 1.5 : 0.75; for (const [k, col] of [[26, U.uGlow.value.getHex()], [12, 0xffffff]]) motes.puff(dot.pos, { n: k, color: col, speed: 0.9, size: 0.024, spread: 0.05, up: 0.6 }); snd.play('glint', { at: dot.pos, pitch: NOTES[n] }); if (item.hand) buzz(item.hand, 0.5 + n * 0.1, 70); kit.happy(0.12);
    if (caught >= SONG) { caught = 0; motes.puff(dot.pos, { n: 60, color: 0xffd37a, speed: 1.6, size: 0.03, spread: 0.1, life: 1.6, up: 0.5 }); snd.play('unlock', { at: rig.head }); snd.say('proud'); hint.flash('Xeno Caught The Light!'); hint.done('wand'); kit.played('light'); go('won'); } else { if (Math.random() < 0.5) snd.say('happy'); go('got'); }
  }
  function run(dt, kit) {
    const { want } = rig, big = kit.big(), S = rig.size, p = dot.pos; t += dt; const lit = item?.state === 'held' && dot.on; if (!lit && phase !== 'got' && phase !== 'won' && !kit.jumping()) { caught = 0; rest = 0.3; return false; } if (dot.on === 'body' && dot.zone !== 'tail' && phase === 'hunt') near = 0;
    want.look = kit.look.lerp(p, Math.min(1, dt * 16)); want.sit = want.lie = want.curl = want.pitch = want.drop = want.roll = want.headRoll = want.neck = 0; want.pupil = 1; want.lids = 1.1; want.fins = 0.6; want.wag = 0.5; want.wagSpeed = 12; want.mouth = 0; want.reach = null; run.prey = null;
    const flat = Math.hypot(p.x - rig.pos.x, p.z - rig.pos.z), reach = 0.4 + S * 1.15;
    if (phase === 'see') { kit.slow(dt); kit.faceTo(p, dt, 5); want.fins = 1; want.headRoll = Math.sin(t * 5) * 0.2; if (t > 0.55) go('hunt'); return true; }
    if (phase === 'got') { kit.slow(dt); want.look = kit.look.copy(rig.pos).add(a.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)).multiplyScalar(S * 0.9)); want.neck = 0.5; want.fins = 0.9; want.headRoll = Math.sin(t * 9) * 0.25; want.wag = 1.1; if (t > 0.75) go('hunt'); return true; } // where did it go?
    if (phase === 'won') { kit.slow(dt); want.look = kit.look.lerp(player.head, Math.min(1, dt * 8)); want.fins = 1; want.wag = 1.4; want.wagSpeed = 16; want.grin = 0.8; if (t < 1 && !kit.jumping()) rig.yaw += Math.PI * 2 * Math.sin(t * Math.PI) ** 2 * 2 * dt; else kit.faceTo(player.head, dt, 5); if (t > 1.7) { if (item?.state !== 'held') return false; go('hunt'); } return true; }
    if (phase === 'pounce') { // in the air. It counts where the light is when the paws come down, so he can whisk it away
      const high = p.y > rig.pos.y + 0.35 + S * 0.4; run.prey = high && kit.floaty() ? p : null; want.fins = 0.3; want.mouth = 0.3; if (high && lit && Math.abs(p.y - rig.mouth.y) < 0.2 + S * 0.35 && Math.hypot(p.x - rig.mouth.x, p.z - rig.mouth.z) < 0.4 + S * 0.7) { got(kit); return true; }
      if (kit.jumping() || t < 0.05) return true; a.copy(rig.pos).add(b.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)).multiplyScalar(S * 0.45)); if (lit && !high && Math.hypot(p.x - a.x, p.z - a.z) < 0.17 + S * 0.42) { got(kit); return true; }
      tries++; if (tries % 3 === 0) snd.say(high ? 'call' : 'curious'); near = 0; go('miss'); return true;
    }
    if (phase === 'miss') { kit.slow(dt); kit.faceTo(p, dt, 6); want.headRoll = 0.25; if (t > 0.35) go('hunt'); return true; }
    // hunting
    if (dot.on === 'body') { // on its own back? On its tail!
      near += dt; kit.slow(dt); want.curl = 0.7; want.fins = 0.9; if (!said) { said = true; snd.say('surprised'); } if (!kit.jumping()) rig.yaw += Math.min(1, near * 3) * 5.2 * dt; if (near > 2.2) { near = 0; got(kit); } return true;
    } said = false;
    if (big && p.z > player.head.z - 0.9 && flat > 0.8) { kit.slow(dt); kit.faceTo(p, dt, 2); want.headRoll = Math.sin(t * 2) * 0.3; want.wag = 0.9; near = 0; return true; } // a big one never charges past him
    if (p.y > rig.pos.y + 0.35 + S * 0.4) { // up on the wall: run to the foot of it, then jump, or float up with blue light
      a.set(p.x, 0, p.z - MID); const l = a.length() || 1, lim = WALL - 0.5 - S; if (l > lim) a.multiplyScalar(lim / l); a.z += MID; b.copy(a); if (!kit.go(b.clone(), (2 + S * 1.7) * kit.boost(), dt, 0.3 + S * 0.25)) { near = 0; return true; }
      kit.slow(dt); want.neck = -0.4; want.fins = 1; const face = kit.faceTo(p, dt, 6); near += dt; want.drop = 0.06; want.roll = Math.sin(clock * 21) * 0.05; if (near < 0.55 || face > 0.5) return true; near = 0; if (kit.floaty()) kit.float(1.6); else kit.leap(a.copy(rig.pos), clamp((p.y - rig.mouth.y) / (0.5 + S * 0.7) + 0.1, 0.3, 1.7), 0.12); go('pounce'); return true;
    }
    if (flat > reach) { near = 0; wiggle = 0; want.neck = 0.2; want.mouth = 0.15; kit.go(a.copy(p).setY(kit.level(p)).clone(), (2.1 + S * 1.8) * kit.boost(), dt, reach * 0.7); if (t > 5 && kit.still()) { t = 0; snd.say('call'); } return true; }
    near += dt; const calm = dot.speed < 0.6; kit.slow(dt); const off = kit.faceTo(p, dt, 6); if (calm) wiggle += dt; want.pitch = 0.16; want.drop = 0.1; want.fins = -0.3; want.wag = 0.8; want.wagSpeed = 20; want.roll = Math.sin(clock * 21) * 0.09 * Math.min(1, wiggle * 3); want.tail = 0.6; // down low, and wiggle, wiggle...
    if (off < 0.6 && (wiggle > enough(S) || near > 1.6)) { wiggle = near = 0; a.copy(p).sub(rig.pos).setY(0); const l = a.length(), to = Math.max(0, l - S * 0.42); a.multiplyScalar(l ? to / l : 0).add(rig.pos); a.y = kit.level(a); kit.leap(a, 0.3, 0.1); if (Math.random() < 0.4) snd.say('excited'); go('pounce'); }
    return true;
  }
  const enough = (S) => 0.42 + Math.min(0.25, S * 0.15) + R(0, 0.1); // seconds of wiggling: a big one takes its time
  return { add, update, run, dot, light, get item() { return item && item.state !== 'gone' ? item : null; }, get prey() { return run.prey; }, get caught() { return caught; }, get phase() { return phase; }, ready() { return !!item && item.state === 'held' && !!dot.on && held > 0.25 && rest <= 0; }, begin() { near = wiggle = tries = caught = 0; go('see'); snd.say('curious'); }, drop() { phase = ''; caught = 0; } };
}
