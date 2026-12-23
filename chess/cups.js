// Chess With Old Tock: Cups, the fourth of his secret games (games.js). He hides a brass gear under one of three cups and slides them
// about. Point at the right one and the next round is a little faster. One miss ends the run. The gear never cheats: it stays under
// its cup the whole way, so sharp eyes can always follow it.
//   const cups = createCups({ ...play.js's parts, scene, sparks, store, enter, exit, soon })   cups.open()   cups.stop()   cups.update(dt)
//   cups.ray, near, heat, press: the three cups, for control.js, like the card (ui.js)
import * as THREE from 'three';
import { TOP } from './room.js';
import { gear } from './carve.js';
import { group, any, bake, merge, matte, metal, canvasTexture, V } from './kit.js';

const X = [-0.2, 0, 0.2], Z = 0.03, SIZE = 1.3, TALL = 0.1 * SIZE, WIDE = 0.066 * SIZE, TRADE = 0.34, pick = (a) => a[Math.floor(Math.random() * a.length)], ease = (k) => k * k * (3 - 2 * k);
const FACES = [[-0.36, TOP, 0.26], [0.36, TOP, 0.26], [-0.36, TOP, -0.36], [0.36, TOP, -0.36], [-0.24, 1.6, -0.84], [0.24, 1.6, -0.84]], SEAT = [[0, 1.9, 0.74], [0, 1.0, -0.3]]; // what a screen has to show, and from where
// how hard round n is: how many moves, how long each takes in seconds, and how often he starts a move and takes it back
export const PACE = (n) => ({ moves: Math.min(13, 3 + Math.floor(n * 0.8)), secs: Math.max(0.3, 0.8 * 0.88 ** (n - 1)), fake: n < 5 ? 0 : 0.2 });
const SAY = {
  hide: ['Watch the gear. Only the gear.', 'Under it goes. Keep your eyes on it!', 'Do not blink. I never do.'], ask: ['Where is it?', 'Well? Which one?', 'Point to it, sharp eyes.'], right: ['There it is! Sharp eyes.', 'Correct! I shall have to go faster.', 'Found it! My hands are getting warm.', 'Yes! How do you do it?'],
  wrong: ['Not there! It was here all along.', 'Ha! Too quick for you this time.', 'Empty! Click, clack.'], best: ['Your best ever! Splendid eyes.'],
};

function cup(color, trim) { // upside down, its rim at 0: leather with brass bands
  const g = group(), side = [[0.066, 0], [0.066, 0.006], [0.063, 0.012], [0.056, 0.082], [0.05, 0.092], [0, 0.093]].map(p => new THREE.Vector2(...p)), band = (y, r) => any(new THREE.TorusGeometry(r, 0.003, 6, 30).rotateX(Math.PI / 2), metal(trim), 0, y, 0, g);
  any(new THREE.LatheGeometry(side, 30), matte(color), 0, 0, 0, g); band(0.006, 0.066); band(0.076, 0.0575); any(new THREE.CylinderGeometry(0.012, 0.016, 0.008, 16), metal(trim), 0, 0.096, 0, g); return bake(g);
}

export function createCups({ scene, board, ui, tock, sfx, sparks, store, enter, exit, soon }) {
  const M = new THREE.Matrix4(); let root = null, on = false, turn = 0, cups = [], prize = null, home = 1, round = 1, phase = 'off', queue = [], now = null, hot = -1, time = 0; // cups[i].at = its place in the row; home = the cup with the gear
  const score = () => ({ best: 0, plays: 0, ...store.data.cups }), keep = (more) => store.keep({ cups: { ...score(), ...more } }), wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); };
  const grip = new THREE.Object3D(), p = V(0, 0, 0), REST = [V(-0.31, TOP - 0.03, -0.41), V(0.31, TOP - 0.03, -0.41)]; grip.userData.type = 'p'; grip.scale.setScalar(TALL / 0.755); let hands = [], shade = null; // grip: what his hand follows when he lifts one cup (tock.carry). hands: both of them while he shuffles (tock.both)

  function build() { // made the first time it's needed
    root = new THREE.Group(); scene.add(root); root.add(grip); cups = X.map((x, i) => { const o = cup(0x4b2d73, 0xe0ab4c); o.scale.setScalar(SIZE); root.add(o); return { o, at: i, p: V(x, TOP, Z), up: 0, lift: 0 }; });
    prize = new THREE.Mesh(merge([{ g: gear(0.04, 12, 0.014, { spokes: 5 }).rotateX(-Math.PI / 2), color: 0xf2bd55 }]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.6, emissive: 0x5a3500 })); root.add(prize);
    const dark = canvasTexture(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 14, 32, 32, 32); k.addColorStop(0, 'rgba(0,0,0,.6)'); k.addColorStop(0.55, 'rgba(0,0,0,.3)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); }); shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(WIDE * 3, WIDE * 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 3); shade.frustumCulled = false; shade.renderOrder = 1; root.add(shade);
  }
  const other = { label: 'Other Games', icon: 'list', on: () => exit() }, show = (title, body, buttons = [], tone = null) => ui.show({ kicker: 'CUPS', title, body, tone, buttons: [...buttons, other] }), run = () => (score().best ? `Your best is *round ${score().best}*.` : 'One miss and the run is over.');
  function open() {
    enter('cups'); if (!root) build(); on = true; board.root.visible = false; root.visible = true; round = 1; line(); cups[home].up = 0.14; phase = 'ready';
    ui.say(score().plays ? 'My hands are quicker than your eyes. Shall we see?' : 'I hide a gear under a cup, and round they go. Follow it!'); show('Follow The Gear', ['Watch the cup with the gear while I slide them about, then point to it.', `Every round is faster. ${run()}`], [{ label: 'Start', kind: 'gold', icon: 'next', on: () => hide() }]);
  }
  function line() { turn++; queue = []; now = null; tock.both = null; hot = -1; cups.forEach((c, i) => { c.at = i; c.up = 0; }); }

  function hide() { // the gear goes under a cup, and off they go
    const was = cups[home].at; line(); phase = 'hide'; home = round === 1 ? was : Math.floor(Math.random() * 3); cups[home].up = 0.14; const { moves, secs, fake } = PACE(round); show(`Round ${round}`, ['Keep your eyes on the gear.']); ui.say(pick(SAY.hide)); grip.position.set(cups[home].p.x, TOP + 0.14, Z); tock.carry(grip, 0.4, 1.1); sfx.coin(1);
    wait(1.15, () => { cups[home].up = 0; }); wait(1.32, () => sfx.place());
    wait(1.75, () => { phase = 'slide'; let last = ''; for (let k = 0; k < moves; k++) { let a, b; do { a = Math.floor(Math.random() * 3); b = (a + 1 + Math.floor(Math.random() * 2)) % 3; } while ([a, b].sort().join() === last && Math.random() < 0.7); last = [a, b].sort().join(); const slow = 1 + 0.9 * (1 - k / (moves - 1)) ** 1.4; queue.push({ a, b, secs: secs * slow, gap: 0.1 + secs * slow * 0.18, fake: k > 0 && Math.random() < fake }); } // slow at first, up to full speed by the last
      queue[0].gap = 0.5; queue.push({ rest: true, gap: 0.5, secs: 0 }); hands = tock.arms.map(a => ({ p: a.p.clone().add(tock.root.position), grip: 0, over: 0 })); tock.both = hands; tock.mood('sly', 30); });
  }
  // One move: his hands hop to two cups (gap) and slide them round each other (secs), one in front and one behind. Halfway the
  // cups glide past each other on their own and his hands trade: the left hand catches the cup that is coming left. So each hand
  // stays on its own side, his arms never cross, and both are ready for the next move.
  function begin(m) {
    const [A, B] = m.rest ? [] : [m.a, m.b].map(n => cups.find(c => c.at === n)).sort((x, y) => x.at - y.at); // A is the left one
    now = { ...m, A, B, t: 0, from: hands.map(h => h.p.clone()), to: m.rest ? REST : [A, B].map(c => c.p.clone().setY(TOP + TALL)), x: m.rest ? null : [X[A.at], X[B.at]], side: Math.random() < 0.5 ? 1 : -1, held: false }; hands.forEach(h => { h.grip = 0; }); // side: does A go round the front
  }
  function ask() { phase = 'pick'; ui.say(pick(SAY.ask)); show('Where Is It?', [`Round ${round}. Point to the cup with the gear.`]); }
  function press(i) {
    if (!on || phase !== 'pick' || !cups[i]) return; turn++; phase = 'open'; hot = -1; cups[i].up = 0.14; sfx.pick(); show('Is It There?', [`Round ${round}.`]);
    if (i === home) return wait(0.4, () => {
      const s = score(), best = round > s.best; if (best) keep({ best: round }); sfx.win(); tock.react(round % 5 ? 'no' : 'cheer'); sparks.burst(p.copy(cups[i].p).setY(TOP + 0.05), best ? 70 : 36, 0.7, { life: 0.9, g: 0.6 }); if (round % 5 === 0) { sparks.gears(16, 0.8); tock.whirl(1.5); } ui.say(pick(SAY[best && s.best ? 'best' : 'right'])); round++;
      show('You Found It!', [best && s.best ? `*Round ${round - 1}*, your best ever!` : `Round ${round - 1} done. The next one is a little faster.`], [{ label: `Round ${round}`, kind: 'gold', icon: 'next', on: hide }], 'win');
    });
    wait(0.45, () => sfx.no()); wait(0.9, () => { const s = score(), got = round - 1; cups[home].up = 0.14; keep({ plays: s.plays + 1 }); tock.react('nod'); ui.say(pick(SAY.wrong)); round = 1; show('Not That One', [got ? `You followed it for *${got}* ${got === 1 ? 'round' : 'rounds'}.` : 'That was a tricky start.', run()], [{ label: 'Play Again', kind: 'gold', on: hide }], 'him'); });
  }
  function stop() { if (!on) return; turn++; on = false; phase = 'off'; queue = []; now = null; tock.both = null; root.visible = false; board.root.visible = true; }

  function update(dt) {
    if (!on) return; time += dt; let left = dt;
    while (left > 0 && phase === 'slide') { // several quick moves can fall into one slow frame without losing time
      if (!now) { if (!queue.length) { tock.both = null; ask(); break; } begin(queue.shift()); } const all = now.gap + now.secs, step = Math.min(left, all - now.t); now.t += step; left -= step;
      if (now.t <= now.gap || now.rest) { const k = ease(Math.min(1, now.t / now.gap)); hands.forEach((h, i) => { h.p.lerpVectors(now.from[i], now.to[i], k); h.p.y += Math.sin(k * Math.PI) * Math.min(0.05, now.from[i].distanceTo(now.to[i]) * 0.4); h.over *= 1 - k; }); }
      if (now.t >= now.gap && !now.rest) {
        if (!now.held) { now.held = true; sfx.drum(); } const { A, B, x, side } = now, u = Math.min(1, (now.t - now.gap) / now.secs), k = (u + ease(u)) / 2, a = (now.fake ? Math.sin(ease(u) * Math.PI) * 0.33 : k) * Math.PI, mid = (x[0] + x[1]) / 2, half = x[0] - mid, deep = half < -0.15 ? 0.185 : 0.125; // deep: the outer two go well clear of the one in the middle
        A.p.set(mid + half * Math.cos(a), TOP, Z + side * deep * Math.sin(a)); B.p.set(mid - half * Math.cos(a), TOP, Z - side * deep * Math.sin(a)); const w = Math.min(1, Math.max(0, (a / Math.PI - TRADE) / (1 - TRADE * 2))), e = ease(w); // w: how far through the trade
        hands.forEach((h, i) => { h.p.lerpVectors((i ? B : A).p, (i ? A : B).p, now.fake ? 0 : e); h.p.y += TALL + Math.sin(e * Math.PI) * 0.035; h.p.x += (i ? 1 : -1) * Math.sin(e * Math.PI) * 0.045; h.grip = w > 0 && w < 1 && !now.fake ? 0.2 : 1; }); hands.forEach((h, i) => { h.over = Math.min(1, Math.max(0, (h.p.z - hands[1 - i].p.z) / 0.15)); }); // the arm that reaches further goes over the other hand
      }
      if (now.t >= all - 1e-6) { if (!now.rest && !now.fake) [now.A.at, now.B.at] = [now.B.at, now.A.at]; now = null; }
    }
    if (phase === 'slide') tock.lookAt(p.copy(hands[0].p).lerp(hands[1].p, 0.5), 0.4); const quick = 1 - Math.exp(-dt * 13); if (phase !== 'slide') for (const c of cups) { p.set(X[c.at], TOP, Z); c.p.lerp(p, quick); }
    cups.forEach((c, i) => { c.lift += (c.up + (phase === 'pick' && hot === i ? 0.012 : 0) - c.lift) * quick; c.o.position.set(c.p.x, c.p.y + c.lift, c.p.z - c.lift * 0.35); c.o.rotation.x = -c.lift * 2.4; shade.setMatrixAt(i, M.makeScale(1 - c.lift * 2, 1, 1 - c.lift * 2).setPosition(c.p.x, TOP + 0.0012, c.p.z)); }); shade.instanceMatrix.needsUpdate = true; if (phase === 'hide') grip.position.copy(cups[home].o.position); prize.position.set(cups[home].p.x, TOP + 0.002, cups[home].p.z); prize.rotation.y = time * 0.8; prize.visible = cups[home].lift > 0.004;
  }

  // ---- pointing at a cup
  const box = new THREE.Box3(), at = V(0, 0, 0), around = (i, grow) => { const c = cups[i].p; box.min.set(c.x - WIDE - grow, TOP, c.z - WIDE - grow); box.max.set(c.x + WIDE + grow, TOP + TALL + grow, c.z + WIDE + grow); return box; }, live = () => on && phase === 'pick';
  return {
    open, stop, update, press, FACES, SEAT, get on() { return on; }, get state() { return { phase, round, home, best: score().best, x: cups.map(c => c.p.x), cups, hands, now, gear: prize?.visible, at: prize?.position }; }, set round(n) { round = n; }, hide, get sub() { return score().best ? `Best: Round ${score().best}` : 'Follow The Gear'; },
    ray(r) { if (!live()) return null; let out = null; for (let i = 0; i < 3; i++) if (r.intersectBox(around(i, 0.006), at)) { const d = at.distanceTo(r.origin); if (!out || d < out.d) out = { d, i }; } return out; },
    near(v) { if (!live()) return null; for (let i = 0; i < 3; i++) if (around(i, 0.012).containsPoint(v)) return { d: around(i, 0).containsPoint(v) ? -0.001 : 0.01, i }; return null; }, heat(i) { hot = i; },
  };
}
