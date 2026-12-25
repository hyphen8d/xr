// Xeno: how it asks for light. When he picks up a toy and there is no light in its body, it glances at the plant and back. And after a fetch without light: it swings its dark tail round, a dull crystal tries to grow there, flickers
// and goes out. Then it lets go of the toy and looks at the plant, where the fruit swells and sparkles, and back at him. So he can see that a
// crystal needs light first. It never holds up the game: grabbing the orb or a fruit, or a hand on it, ends it at once.
//   const plea = createPlea({ rig, bud, things, motes, snd, player })
//   plea.peek(ok)       he picked up a toy, and there is no light. It looks to the plant only once in a while (REST), and never both before and after the same game
//   plea.look()         where that glance goes, or null (mind.js lets it win over everything else)
//   plea.start()        a fetch came back, and there was no light to use (mind.js, 'carry')
//   plea.glance(t)      in 'offer', t seconds in: where to look while the toy is still in its mouth;  plea.WAIT  how much longer it holds the toy
//   plea.act(dt, t)     in 'ready', t seconds in: sets the pose and returns { at, face }: where to look and which way to turn. null once it is over
//   plea.update(dt, on) every frame, after mind.js has set rig.add. on = still busy with it;  things.plea = true while it asks for the plant
import * as THREE from 'three';

const TRY = 2.4, PLANT = 2.4, HIM = 3.6, END = 5.4; // seconds the crystal tries for; then, in 'ready': when it is done looking at the plant, at him, and at the plant again
const PEEK = [0.35, 1.5], REST = 25; // the glance when he picks up a toy: from, until;  seconds before it looks to the plant again, after either
const ASH = 0xb8b0d8;

export function createPlea({ rig, bud, things, motes, snd, player }) {
  const at = new THREE.Vector3(), face = new THREE.Vector3(), a = new THREE.Vector3(); let on = false, clock = 0, out = false, called = 0, dots = 0, peek = 0, rest = 0, hush = false;
  const ripe = () => things.items.find(o => o.kind === 'fruit' && o.state === 'rest' && o.scale > 0.7);
  const plant = (v) => { const o = ripe(); return o ? v.copy(o.pos) : v.copy(things.P.plant).setY(player.eye - 0.6); };
  function stop() { on = false; peek = 0; bud.fizzle(0); things.plea = false; rig.want.headRoll = 0; }
  return {
    get on() { return on; }, WAIT: 1, start() { on = true; peek = 0; hush = rest > 0; clock = 0; out = false; called = 0; },
    glance: (t) => (t > 0.45 && t < 1.65 ? bud.pos(at) : player.head),
    peek() { if (!on && !peek && rest <= 0) { peek = 0.001; rest = REST; } }, look: () => (peek < PEEK[0] ? null : plant(at)),
    act(dt, t) {
      if (on && hush) { if (clock > TRY) stop(); return on ? { at: player.head, face: player.head } : null; } // it looked there when he picked up the toy: the dull crystal is enough
      if (!on || t > END) { if (on) stop(); return null; } const want = rig.want, him = t > PLANT && t < HIM; things.plea = true; rest = REST;
      want.wag = 0.5; want.wagSpeed = 7; want.fins = 0.6; want.pupil = want.lids = 1; want.neck = 0; want.headRoll = him ? 0.32 : 0;
      if (called < 1) { called = 1; snd.say('curious'); } if (him && called < 2) { called = 2; snd.say('call'); }
      if (him) at.copy(player.head); else plant(at);
      face.copy(player.head); if (!him) face.lerp(at, 0.3); // a small turn is enough: he still sees its face
      if ((dots += dt) > 0.08 && ripe()) { dots = 0; const q = (t * 0.7) % 1.3; if (q < 1) { a.lerpVectors(plant(a), rig.mouth, q); a.y += Math.sin(q * Math.PI) * 0.14; motes.puff(a, { n: 3, color: ripe().color, speed: 0.05, size: 0.045, life: 0.9, spread: 0.012 }); } } // the way the light should go
      return { at, face };
    },
    update(dt, busy, held) {
      rest -= dt; if (peek) { peek += dt; if (peek > PEEK[1] || !held) { peek = 0; if (!on) things.plea = false; } else if (peek > PEEK[0]) things.plea = true; }
      if (!on) return; if (!busy) { stop(); return; } clock += dt; const k = Math.min(1, clock / TRY); if (k < 1) rig.add.show = 1; bud.fizzle(k < 0.86 ? k : 0);
      if (k > 0.74 && !out) { out = true; snd.play('fizzle', { at: bud.pos(a) }); motes.puff(a, { n: 16, color: ASH, speed: 0.22, size: 0.022, spread: 0.02, up: 0.25, life: 1.2 }); }
    },
  };
}
