// Climbing walls: stacks of crates right across the track in places, with yellow rungs on both faces.
// In the headset you climb hand over hand: squeeze grip (or trigger) with a hand on a rung, pull down,
// and you go up; grab the next rung with the other hand, and so on. Let go of both and you slide gently
// back down. Get your head over the top and you hop over (a quick blink) to the other side.
// On a screen you just keep running into the wall (W, or the Run pad): the robot climbs by itself.
// The top of every wall has a row of bolts you can only reach while climbing.
import * as THREE from 'three';

export const TOP = 2.0;     // wall height (m)
const DEPTH = 0.6;          // wall thickness (m)
const HIT = 0.8;            // closest your head gets to the wall's middle across the floor
const OVER = 0.25;          // head this far above the top = over you go
const RUNGS = [0.55, 0.9, 1.25, 1.6, 1.95];
const REACH = 0.2;          // how close a hand must be to a rung to grab it

// spots: [{ m, d, n }] where the walls go (from track.js events); width: the track's width there
export function createClimb(scene, { spots = [], width = 5.2, camera, dolly }) {
  spots = spots.map(({ m, d, n }) => ({ m: m.clone(), d: d.clone(), n: n.clone(), side: -1 }));
  const group = new THREE.Group(); scene.add(group);
  const W = width + 0.6; // wall to wall, ends tucked into the junk
  // crates: a 4 x 3 stack per wall, each a slightly different wood colour, in one InstancedMesh
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(W / 4 - 0.03, TOP / 3 - 0.03, DEPTH), new THREE.MeshLambertMaterial(), Math.max(1, spots.length * 12));
  const rungs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffc81a, emissive: 0x6a4a00 }), Math.max(1, spots.length * RUNGS.length * 2));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), T = new THREE.Vector3(), C = new THREE.Color();
  const bars = []; // every rung as a world segment, for grabbing
  let ci = 0, ri = 0;
  spots.forEach((s, w) => {
    Q.setFromAxisAngle(Y, Math.atan2(-s.n.z, s.n.x)); // local x runs along n (across the doorway)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      T.copy(s.m).addScaledVector(s.n, (c - 1.5) * W / 4).setY((r + 0.5) * TOP / 3);
      crates.setMatrixAt(ci, M.compose(T, Q, ONE)); crates.setColorAt(ci++, C.setHSL(0.08 + ((w * 7 + r * 3 + c) % 5) * 0.012, 0.5, 0.42 + ((r + c) % 3) * 0.05));
    }
    for (const side of [-1, 1]) for (const y of RUNGS) {
      T.copy(s.m).addScaledVector(s.d, side * (DEPTH / 2 + 0.07)).setY(y);
      rungs.setMatrixAt(ri++, M.compose(T, Q, ONE));
      bars.push({ a: T.clone().addScaledVector(s.n, -0.75), b: T.clone().addScaledVector(s.n, 0.75), w: s });
    }
    s.side = -1;
  });
  crates.count = ci; rungs.count = ri; if (crates.instanceColor) crates.instanceColor.needsUpdate = true;
  group.add(crates, rungs);
  // the blink for hopping over
  const fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  fade.position.z = -0.12; fade.renderOrder = 19; fade.visible = false; fade.frustumCulled = false; camera.add(fade);

  const hold = [null, null], anchor = [new THREE.Vector3(), new THREE.Vector3()], v = new THREE.Vector3(), q = new THREE.Vector3(), seg = new THREE.Vector3();
  let hop = null, hopT = 0, climbing = false, near = false;
  function nearestBar(p) {
    let best = null, bd = REACH * REACH;
    for (const bar of bars) {
      seg.subVectors(bar.b, bar.a); const t = Math.max(0, Math.min(1, v.subVectors(p, bar.a).dot(seg) / seg.lengthSq()));
      const d2 = q.copy(bar.a).addScaledVector(seg, t).distanceToSquared(p); if (d2 < bd) { bd = d2; best = bar; }
    }
    return best;
  }
  // the wall you're at, if any: { s, along, across }
  function at(head) {
    for (const s of spots) {
      v.subVectors(head, s.m); v.y = 0; const along = v.dot(s.d), across = v.dot(s.n);
      if (Math.abs(across) < width / 2 + 1 && Math.abs(along) < 1.2) return { s, along, across };
    }
    return null;
  }
  return {
    group, spots, bars,
    get climbing() { return climbing; },
    get holding() { return !!(hold[0] || hold[1]); },
    // true while a crate wall is in charge of your height (near one, holding one, or hopping over)
    get active() { return near || !!hop; },
    // VR: grabbing[i] is true while hand i squeezes, handLocal[i]/handWorld[i] its position (dolly space / world)
    // screen: push is how hard you run (0..1). head: your head (world), moved out of the wall here.
    // Returns '' or an event: 'grab' (with .i), 'hop'
    update(dt, head, { vr, grabbing = [], handLocal = [], handWorld = [], push = 0 }) {
      let ev = '';
      // hopping over: black, move, light again
      if (hop) {
        hopT += dt; fade.visible = true; fade.material.opacity = hopT < 0.18 ? hopT / 0.18 : Math.max(0, 1 - (hopT - 0.18) / 0.25);
        if (hopT >= 0.18 && !hop.done) {
          hop.done = true; const to = T.copy(hop.s.m).addScaledVector(hop.s.d, -hop.side * 1.3);
          dolly.position.x += to.x - head.x; dolly.position.z += to.z - head.z; dolly.position.y = 0; hold[0] = hold[1] = null;
        }
        if (hopT > 0.45) { hop = null; fade.visible = false; }
        climbing = false; return ev;
      }
      const w = at(head);
      if (vr) {
        for (let i = 0; i < 2; i++) {
          if (!grabbing[i] || !handWorld[i]) { hold[i] = null; continue; }
          if (!hold[i]) { const bar = nearestBar(handWorld[i]); if (bar) { hold[i] = bar; anchor[i].copy(handLocal[i]).y += dolly.position.y; ev = 'grab'; this.i = i; } }
        }
        // the hand that grabbed last moves you: keep it where it grabbed (up and down only)
        const i = hold[1] && (!hold[0] || this.i === 1) ? 1 : hold[0] ? 0 : -1;
        if (i >= 0) dolly.position.y = Math.max(0, Math.min(TOP + 1, anchor[i].y - handLocal[i].y));
      } else if (w && push > 0.05 && Math.sign(w.along) === w.s.side && Math.abs(w.along) < HIT + 0.15) {
        dolly.position.y = Math.min(TOP + 1, dolly.position.y + push * 1.6 * dt); climbing = true;
      }
      const held = !!(hold[0] || hold[1]);
      near = !!w || held;
      if (near && !held && !(climbing && !vr && push > 0.05)) dolly.position.y = Math.max(0, dolly.position.y - 1.2 * dt); // slide gently down
      climbing = held || (!vr && climbing && push > 0.05);
      if (w) {
        if (Math.abs(w.along) > 0.9) w.s.side = Math.sign(w.along) || w.s.side;
        // over the top? hop to the other side
        if (head.y > TOP + OVER && Math.abs(w.along) < HIT + 0.3) { hop = { s: w.s, side: w.s.side }; hopT = 0; w.s.side = -w.s.side; return 'hop'; }
        // otherwise the wall is solid
        if (Math.abs(w.along) < HIT && head.y < TOP + OVER) { const push2 = w.s.side * HIT - w.along; head.x += w.s.d.x * push2; head.z += w.s.d.z * push2; }
      }
      return ev;
    },
    reset() { hold[0] = hold[1] = null; hop = null; fade.visible = false; climbing = false; for (const s of spots) s.side = -1; },
    dispose() { camera.remove(fade); fade.geometry.dispose(); fade.material.dispose(); },
  };
}
