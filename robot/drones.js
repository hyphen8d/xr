// Crusher Drones: round, yellow, googly-eyed flying junk-collectors that chase you down the track.
// They are goofy, never scary: no damage, no crushing. If one catches you it goes BOING, the view
// blinks, and you're dropped back a little way along the track. Then it bonks off home and tries again.
// Each drone follows the track towards you, and flies straight at you once it's close. Their buzz gets
// louder as one gets close, so you can hear one behind you. They swoop in from behind, one after another.
import * as THREE from 'three';
import { makeSign } from './yard.js';
import { tune } from './tune.js';

const CATCH = 0.85;     // m from your head
const SAFE = 3;         // s after a catch before anyone can catch you again
const FLY = 1.55;       // flying height (m), a little above a small robot's eyes
// tuning (read every frame, so the Dev panel, ?dev=1, can change it; on and count apply on the next run)
export const DRONES = tune('drones', {
  on: true,
  speed: 4.6,       // m/s on stage 1: a medium arm swing (about 6.5 m/s) gets away, standing still does not
  stageSpeed: 0.35, // m/s faster each stage
  count: 2,
  first: 6,         // s after you start running before the first one swoops in
  every: 14,        // s between the others
  back: 12,         // m a catch sends you back
  catch: CATCH, safe: SAFE,
}, {
  on: [0, 1, 1, 'Drones', 'run'], count: [1, 5, 1, 'How Many Drones', 'run'], speed: [1, 10, 0.1, 'Drone Speed (m/s)'], stageSpeed: [0, 2, 0.05, 'Faster Each Stage (m/s)'],
  first: [0, 30, 1, 'First Drone After (s)'], every: [2, 40, 1, 'Next Drones Every (s)'], back: [0, 40, 1, 'Catch Sends You Back (m)'],
  catch: [0.3, 2, 0.05, 'Catch Reach (m)'], safe: [0, 10, 0.5, 'Safe Time After Catch (s)'],
});

function droneMesh() {
  const g = new THREE.Group();
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), lam(0xffc23a)); body.scale.set(1, 0.78, 1); g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.04, 6, 18), lam(0x3a3f4a)); band.rotation.x = Math.PI / 2; g.add(band);
  const eyes = [], white = lam(0xffffff), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), white); e.position.set(sx * 0.12, 0.07, 0.25); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), black); p.position.set(0, 0, 0.075); e.add(p); eyes.push(p);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), lam(0x3a3f4a)); mast.position.y = 0.3; g.add(mast);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.015, 0.08), lam(0xe8443a)); prop.position.y = 0.38; g.add(prop);
  // a big red horseshoe magnet hanging underneath (for picking up junk, and goofy robots)
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), lam(0x3a3f4a)); rod.position.y = -0.32; g.add(rod);
  const mag = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12, Math.PI), lam(0xe8443a)); mag.rotation.z = Math.PI; mag.position.y = -0.44; g.add(mag);
  for (const sx of [-1, 1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.085), lam(0xd8dde4)); tip.position.set(sx * 0.11, -0.47, 0); g.add(tip); }
  // dizzy stars that circle its head after a catch
  const stars = new THREE.Group(); stars.position.y = 0.5; stars.visible = false; g.add(stars);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: 0xffee55 })); s.position.set(Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3); stars.add(s); }
  g.userData = { eyes, prop, stars };
  return g;
}

// walls: [{ m, d }] crate walls (from climb.js) they lift over
// ground(s): the floor height along the track (ramps and slides), so they fly above it
export function createDrones(scene, { track, camera, sfx, stage = 1, walls = [], ground = () => 0 }) {
  const count = DRONES.on ? Math.max(0, Math.round(DRONES.count)) : 0;
  const home = new THREE.Vector3(), F = { m: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() }, pr = { s: 0, lat: 0 };
  const drones = Array.from({ length: count }, (_, k) => {
    const mesh = droneMesh(); mesh.visible = false; scene.add(mesh);
    return { k, mesh, state: 'wait', t: 0, s: 0 };
  });
  // the blink and the pop-up for a catch: a black card right in front of the eyes, and a sign
  const fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  fade.position.z = -0.12; fade.renderOrder = 20; fade.visible = false; fade.frustumCulled = false; camera.add(fade);
  const sign = makeSign('BOING!', '#ffc23a', '#1b2230', 1.3, 'A Drone Got You · Back You Go'); sign.visible = false; sign.material.depthTest = false; sign.renderOrder = 21; scene.add(sign);

  let clock = 0, safe = 0, blink = 9, onCatch = null, catches = 0;
  const v = new THREE.Vector3(), to = new THREE.Vector3(), camQ = new THREE.Quaternion(), fwd = new THREE.Vector3();

  function reset() {
    clock = 0; safe = 0; blink = 9; catches = 0; fade.visible = false; sign.visible = false;
    for (const d of drones) { d.state = 'wait'; d.t = 0; d.mesh.visible = false; d.s = 0; }
  }
    // swoop in from high up, some way behind you
  let youS = 0;
  function launch(d) {
    d.state = 'chase'; d.mesh.visible = true; d.s = Math.max(-2, youS - 22);
    track.frame(d.s, F); d.mesh.position.copy(F.m).addScaledVector(F.n, d.k % 2 ? 1.5 : -1.5).setY(5); sfx?.honk();
  }
  function goHome(d) { d.state = 'home'; d.t = 0; d.mesh.userData.stars.visible = true; }

  // head: your head in the world; running: the run has started (drones wait until you get going)
  function update(dt, head, running) {
    let near = 99;
    if (running) clock += dt;
    safe = Math.max(0, safe - dt);
    youS = track.project(head, youS, pr).s;
    const speed = DRONES.speed + DRONES.stageSpeed * (stage - 1);
    for (const d of drones) {
      const m = d.mesh, u = m.userData; d.t += dt;
      u.prop.rotation.y += dt * 30;
      for (const e of u.eyes) { e.position.x += (Math.random() - 0.5) * 0.01; e.position.y += (Math.random() - 0.5) * 0.01; e.position.clampLength(0, 0.03); e.position.z = 0.075; }
      if (d.state === 'wait') { if (running && clock > DRONES.first + d.k * DRONES.every) launch(d); continue; }
      if (d.state === 'home') {
        // bonk off up and away, dizzy, then swoop back in later
        u.stars.rotation.y += dt * 6; m.rotation.y += dt * 5; m.position.y += dt * 2.2;
        if (d.t > 2.2) { u.stars.visible = false; m.visible = false; d.state = 'back'; d.t = 0; }
        continue;
      }
      if (d.state === 'back') { if (d.t > 4) launch(d); continue; }
      // chase: fly at you when close, otherwise follow the track towards you
      if (m.position.distanceTo(head) < 7) to.copy(head); else { track.frame(Math.min(youS, d.s + 5), F); to.copy(F.m); }
      let fly = FLY + Math.sin(d.t * 3 + d.k) * 0.12;
      for (const w of walls) { v.subVectors(m.position, w.m); v.y = 0; if (Math.abs(v.dot(w.d)) < 2) fly = Math.max(fly, 2.6); } // up over crate walls
      to.y = fly + ground(d.s);
      v.subVectors(to, m.position); const dist = v.length();
      if (dist > 1e-3) m.position.addScaledVector(v, Math.min(1, speed * dt / dist));
      if (m.position.y < 3) d.s = track.collide(m.position, 0.7, d.s).s; else d.s = track.project(m.position, d.s, pr).s;
      // look where it's going, with a little bank, and keep the eyes on you
      m.lookAt(head.x, m.position.y, head.z); m.rotateZ(Math.sin(d.t * 2.3) * 0.12);
      const dh = Math.hypot(m.position.x - head.x, m.position.z - head.z);
      near = Math.min(near, dh);
      if (dh < DRONES.catch && Math.abs(m.position.y - head.y) < 0.9 && safe <= 0 && blink > 1) {
        catches++; safe = DRONES.safe; blink = 0; sfx?.boing(); goHome(d);
      }
    }
    sfx?.hum(running ? Math.max(0, Math.min(1, 1 - (near - 1) / 9)) : 0);
    // the blink: 0.22 s to black, move you back, 0.3 s back to light; the sign rides in front of you
    if (blink < 1.6) {
      const was = blink; blink += dt;
      if (was < 0.22 && blink >= 0.22) onCatch?.();
      fade.visible = blink < 0.55; fade.material.opacity = blink < 0.22 ? blink / 0.22 : Math.max(0, 1 - (blink - 0.22) / 0.3);
      camera.getWorldQuaternion(camQ); fwd.set(0, 0, -1).applyQuaternion(camQ); fwd.y = 0; fwd.normalize();
      sign.visible = blink > 0.22; sign.position.copy(head).addScaledVector(fwd, 2.2); sign.position.y = head.y + 0.25; sign.quaternion.copy(camQ);
      sign.scale.setScalar(blink < 0.4 ? 0.5 + (blink - 0.22) / 0.18 * 0.7 : 1.2 - Math.min(0.2, (blink - 0.4))); sign.material.opacity = blink < 1.3 ? 1 : Math.max(0, 1 - (blink - 1.3) / 0.3);
    } else { fade.visible = false; sign.visible = false; }
  }
  return {
    drones, fade, sign, reset, update,
    set onCatch(f) { onCatch = f; },
    get catches() { return catches; },
    get safe() { return safe; },
    bounce(d) { if (d.state === 'chase') { sfx?.boing(); goHome(d); } }, // a Shield sends one drone home dizzy, no catch
    stop() { for (const d of drones) if (d.state === 'chase') goHome(d); sfx?.hum(0); },
    dispose() { camera.remove(fade); fade.geometry.dispose(); fade.material.dispose(); },
  };
}
