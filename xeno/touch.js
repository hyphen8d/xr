// Xeno: how it answers a hand. Every spot has its own reaction, and it notices a hand coming close before it lands.
// Only poses and voices live here; mind.js decides when it is being stroked and keeps count.
//   const touches = createTouch({ rig, snd, motes, buzz })
//   touches.react(dt, { zone, stroke, joy, hand, player, fav })   every frame while it is being touched
//   touches.notice(dt, hands)   every frame while it idles; true while it is busy with a hand nearby
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0);
const VOICE = { top: 'love', chin: 'love', cheek: 'murmur', neck: 'murmur', back: 'love', rump: 'happy', tail: 'surprised', fin: 'happy', nose: 'curious' };

export function createTouch({ rig, snd, motes, buzz }) {
  const want = rig.want, look = V(), tmp = V(); let zone = null, t = 0, hush = 0, sneezed = 99, sneezing = 0, startled = 0, near = null, seen = 0, sniffed = 0, idle = 99;
  const nose = (o) => o.copy(rig.mouth).lerp(rig.balls.find(b => b.zone === 'nose').p, 0.8);
  const side = (h) => Math.sign(tmp.copy(h.palm).sub(rig.head).applyAxisAngle(UP, -rig.yaw).x || 1); // 1 = its left

  function react(dt, { zone: z, stroke, joy, hand, player, fav }) {
    if (idle > 0.5) { zone = null; look.copy(player.head); if (hand && hand.vel.length() > 2.2) { startled = 0.7; snd.say('surprised'); } } idle = 0; near = null; // a new touch; a slap only startles it
    t += dt; hush -= dt; sneezed += dt; if (z !== zone) { zone = z; t = 0; if (hush < 0 && !startled) { hush = 2.6; snd.say(VOICE[z] || 'murmur'); } }
    const s = hand ? side(hand) : 1, k = clamp(joy * 1.3, 0.3, 1), on = stroke > 0.1 ? 1 : 0.6; look.lerp(player.head, Math.min(1, dt * 4));
    Object.assign(want, { look, headRoll: 0, neck: 0, fins: 0.4, wag: 0.4 + joy * 0.6, wagSpeed: 6 + joy * 5, tail: 0.15, roll: 0, pitch: 0, arch: 0, kick: 0, wink: 0, flickL: 0, flickR: 0, smile: 0, grin: 0.5 * k, mouth: 0, lids: 0.8, pupil: 0.85, drop: 0 });
    if (startled > 0) { startled = Math.max(0, startled - dt); Object.assign(want, { lids: startled > 0.45 ? 0 : 1.15, fins: -0.8, neck: -0.45, pitch: -0.12, wag: 0, grin: 0, pupil: 0.3 }); return; }
    if (z === 'top') Object.assign(want, { smile: 0.9 * k * on, neck: -0.12 + Math.sin(t * 4.5) * 0.09, headRoll: -s * 0.12 * k, fins: -0.7 }); // pushes up into the palm
    else if (z === 'chin') { Object.assign(want, { smile: 0.8 * k * on, neck: -0.42, fins: 0.1, mouth: joy > 0.6 ? 0.12 : 0, kick: joy > 0.75 && stroke > 0.3 ? s * 0.7 : 0 }); look.y += dt * 2; } // lifts it to show you more
    else if (z === 'cheek') Object.assign(want, { headRoll: -s * 0.46 * k, wink: s, lids: 0.55, grin: 0.9, fins: 0.5, [s > 0 ? 'flickL' : 'flickR']: -0.6, roll: s * 0.07 }); // leans in, the near eye shut
    else if (z === 'neck') Object.assign(want, { neck: -0.32, lids: 0.32, grin: 0.5, headRoll: Math.sin(t * 1.6) * 0.2, fins: 0.2 }); // stretches and sways
    else if (z === 'back') Object.assign(want, { arch: (0.75 + Math.sin(t * 3) * 0.25) * on, tail: 1, lids: 0.42, grin: 0.6, neck: 0.12, fins: 0, wag: 0.35, wagSpeed: 3.5 }); // arches like a cat
    else if (z === 'rump') Object.assign(want, { pitch: 0.3, neck: -0.35, kick: stroke > 0.15 ? -s : 0, tail: 1, wag: 1.3, wagSpeed: 15, mouth: 0.4, grin: 1, lids: 0.9, fins: 0.8 }); // a hind leg thumps by itself
    else if (z === 'tail') { if (t < 1.5) { Object.assign(want, { lids: 1.15, pupil: 0.3, fins: 1, wag: 0.1, tail: 1.2, grin: 0, headRoll: s * 0.2 }); want.look = rig.balls.findLast(b => b.zone === 'tail').p; } else Object.assign(want, { wag: 1.5, wagSpeed: 17, roll: s * 0.16, grin: 1, mouth: 0.25, headRoll: -s * 0.3, fins: 0.9 }); } // who's there? oh, you!
    else if (z === 'fin') { const flick = Math.sin(t * 34) * Math.max(0, Math.sin(t * 5)); Object.assign(want, { [s > 0 ? 'flickL' : 'flickR']: flick, headRoll: s * 0.22 + flick * 0.08, wink: s, grin: 1, mouth: 0.18, lids: 0.7, fins: 0.7 }); } // ticklish
    else if (z === 'nose') { // cross-eyed at the finger, and now and then a sneeze
      if (sneezed > 14 && t > 0.7) { sneezed = 0; sneezing = 1.5; }
      if (sneezing > 0) { sneezing -= dt; const blow = sneezing < 0.75; if (blow && !sniffed) { sniffed = 1; snd.play('shake', { at: rig.head }); snd.say('surprised'); motes.puff(rig.mouth, { n: 34, color: 0x9ffce8, speed: 0.9, size: 0.016, spread: 0.02, life: 0.9 }); if (hand) buzz(hand, 0.9, 90); } Object.assign(want, blow ? { neck: 0.55, mouth: sneezing > 0.45 ? 0.8 : 0.1, lids: sneezing > 0.4 ? 0 : 1.1, fins: 1.2, grin: 0 } : { neck: -0.4, mouth: 0.35, lids: 0.25, fins: -0.6, grin: 0 }); if (sneezing <= 0) sniffed = 0; }
      else { Object.assign(want, { lids: 1.05, pupil: 0.5, grin: 0.7, fins: 0.6, headRoll: s * 0.1 }); want.look = nose(look); }
    }
    if (fav) { want.grin = 1; want.wag = Math.max(want.wag, 1); want.wagSpeed = Math.max(want.wagSpeed, 13); }
  }

  // a hand in the air near its head: it looks, sniffs, and stretches to meet it. A fast one makes it duck
  function notice(dt, hands) {
    idle += dt; seen -= dt; startled = Math.max(0, startled - dt); const reach = 0.24 + rig.size * 0.22; let best = near ? reach * 1.35 : reach, h = null;
    for (const x of hands) { if (!x.on || x.holding) continue; for (const b of rig.balls) if (b.zone === 'top' || b.zone === 'nose') { const d = x.palm.distanceTo(b.p) - b.r; if (d < best) { best = d; h = x; } } }
    if (!h) { if (near) { near = null; rig.pose({ fins: 0.5, pupil: 0.7 }); } return false; }
    if (!near) { sniffed = 0; if (h.vel.length() > 2.4) { startled = 0.6; snd.say('surprised'); } else if (seen < 0) { seen = 6; snd.play('sniff', { at: rig.mouth }); } } near = h;
    look.copy(h.palm); want.look = look; want.pupil = 0.95; want.wag = 0.6; want.wagSpeed = 9; want.lids = 1; want.mouth = 0;
    if (startled > 0) Object.assign(want, { lids: 0.15, neck: -0.4, fins: -0.8 }); else { const s = side(h); Object.assign(want, { fins: 0.9, neck: clamp((rig.head.y - h.palm.y) / rig.size * 0.7, -0.5, 0.5), pitch: 0.1, headRoll: -s * 0.14, grin: 0.4 }); }
    return true;
  }
  return { react, notice };
}
