// Chess With Old Tock: Liar's Dice, the third of his secret games (games.js). Five dice each. Yours stand on a rack that only you
// can see, his stay under his cup. You take turns making bigger claims about all the dice together, until someone says "Liar!".
// Claims are made on the board in the middle of the table: tap (or point at, or push) - and + and a face. His right ear gear
// twitches when he bluffs, less often the tighter he is wound. The odds and his play are in liarsmind.js.
//   const liars = createLiars({ ...play.js's parts, scene, sparks, store, enter, exit, soon })   liars.open()   liars.stop()   liars.update(dt)
//   liars.ray, near, heat, press: the claim board, for control.js, like the card (ui.js)
import * as THREE from 'three';
import { TOP } from './room.js';
import { group, rbox, any, bake, merge, matte, metal, roundedBox, canvasTexture, V } from './kit.js';
import { roll, beats, count, chance, choose, WOUND } from './liarsmind.js';

const D = 0.043, HALF = D / 2, pick = (a) => a[Math.floor(Math.random() * a.length)], NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const say = (c) => `${NUM[c.n]} ${c.f}${c.n === 1 ? '' : 's'}`, big = (s) => s[0].toUpperCase() + s.slice(1), dice = (n) => `${n} ${n === 1 ? 'die' : 'dice'}`;
const RACK = V(0, TOP + 0.038, 0.235), LEAN = 0.72, CUPS = [V(-0.33, TOP, 0.2), V(0, TOP, -0.3)], SHOW = V(0, TOP + 0.04, -0.17), GAP = 0.058, BOARD = V(0, TOP + 0.05, 0.05), BW = 0.56, BH = 0.18, PW = 1000, PH = 320, TILT = -1.1, WIDE = GAP * 5 + 0.012; // metres, and the board's picture in pixels
const FACES = [[-0.36, TOP, 0.26], [0.36, TOP, 0.26], [-0.36, TOP, -0.36], [0.36, TOP, -0.36], [-0.24, 1.6, -0.84], [0.24, 1.6, -0.84]], SEAT = [[0, 1.9, 0.74], [0, 1.0, -0.3]]; // what a screen has to show, and from where
const PIPS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, -1], [-1, 1], [1, -1], [1, 1]], 5: [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const OUT = { 1: V(0, 1, 0), 6: V(0, -1, 0), 2: V(0, 0, 1), 5: V(0, 0, -1), 3: V(1, 0, 0), 4: V(-1, 0, 0) }, Z = V(0, 0, 1), UP = V(0, 1, 0), UPRIGHT = Object.fromEntries(Object.entries(OUT).map(([f, v]) => [f, new THREE.Quaternion().setFromUnitVectors(v, UP)])); // turn that face up
const SAY = {
  roll: ['Shake, shake, shake!', 'Rattle them well!', 'No peeking at mine.'], yours: ['You go first. What do you say?', 'Your claim to make.'], call: ['Liar!', 'Liar! Show me!', 'Oh, I do not believe it. Liar!'],
  caught: ['Bah! You caught me. Was it my ear?', 'Rust and rivets! You read me like a clock.', 'Hrmph. You saw right through me.'], honest: ['Ha! I was telling the truth, for once.', 'It was true! Every word.'],
  fooled: ['You fooled me! What a face you have.', 'It was true? Bravo. I lose a die.'], got: ['I knew it! Lovely try.', 'Aha! I smelled a bluff.'],
  won: ['You win! The finest fibber in my hall.', 'All my dice are gone. Bravo!'], lost: ['Your dice are all mine. Once more?', 'I win this one. You had me sweating oil!'],
};

function die(mine) { // face 1 up, every pip a small disc
  const parts = [{ g: roundedBox(D, D, D, D * 0.2, 2), color: mine ? 0xf4ead2 : 0xb9582a }], q = new THREE.Quaternion();
  for (const f in PIPS) { const n = OUT[f]; q.setFromUnitVectors(Z, n); for (const [x, y] of PIPS[f]) { const one = f === '1', p = V(x * D * 0.25, y * D * 0.25, 0).applyQuaternion(q).addScaledVector(n, HALF + 0.0002); parts.push({ g: new THREE.CircleGeometry(D * (one ? 0.15 : 0.098), one ? 12 : 9), color: one ? (mine ? 0xc23b2a : 0xffe08a) : mine ? 0x1c2740 : 0xfff0d2, matrix: new THREE.Matrix4().compose(p, q, V(1, 1, 1)) }); } }
  return merge(parts);
}
export function cup(color, trim) { // upside down, its rim at 0: leather with brass bands
  const g = group(), side = [[0.066, 0], [0.066, 0.006], [0.063, 0.012], [0.056, 0.082], [0.05, 0.092], [0, 0.093]].map(p => new THREE.Vector2(...p)), band = (y, r) => any(new THREE.TorusGeometry(r, 0.003, 6, 30).rotateX(Math.PI / 2), metal(trim), 0, y, 0, g);
  any(new THREE.LatheGeometry(side, 30), matte(color), 0, 0, 0, g); band(0.006, 0.066); band(0.076, 0.0575); any(new THREE.CylinderGeometry(0.012, 0.016, 0.008, 16), metal(trim), 0, 0.096, 0, g); return bake(g);
}

export function createLiars({ scene, board, ui, tock, sfx, sparks, store, enter, exit, soon, inVR }) {
  let root = null, on = false, turn = 0, kinds = [], glow = null, cups = [], sign = null, all = [], left = [5, 5], first = 0, who = 0, hands = [[], []], claim = null, by = 0, mine = { n: 1, f: 1 }, heard = [], phase = 'off', bluff = false, zones = [], hot = -1, lit = [], time = 0, note = '', found = null; // found: how many there really were
  const score = () => ({ won: 0, lost: 0, level: 0, left: null, ...store.data.liars }), keep = (more) => store.keep({ liars: { ...score(), ...more } }), wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); }, total = () => (phase === 'try' ? 5 : left[0] + left[1]);
  const M = new THREE.Matrix4(), S = V(1, 1, 1), q = new THREE.Quaternion(), p = V(0, 0, 0), grip = new THREE.Object3D(); grip.userData.type = 'p'; grip.scale.setScalar(0.156); // what his hand follows (tock.carry): the top of his cup

  function build() { // made the first time it's needed
    root = new THREE.Group(); scene.add(root); root.add(grip); const g = group(), wood = matte(0x5b3521), dark = matte(0x33200f), brass = metal(0xd9a24a), felt = matte(0x24564f);
    rbox(WIDE + 0.01, 0.012, 0.085, 0.004, dark, 0, TOP + 0.006, RACK.z, g, 1); const shelf = group(0, RACK.y, RACK.z, g); shelf.rotation.x = LEAN; rbox(WIDE, 0.006, 0.066, 0.002, wood, 0, -HALF - 0.004, 0, shelf, 1); rbox(WIDE - 0.015, 0.002, 0.054, 0.0005, felt, 0, -HALF - 0.0008, 0, shelf, 1); rbox(WIDE, 0.012, 0.005, 0.002, brass, 0, -HALF + 0.001, 0.032, shelf, 1); rbox(WIDE, 0.034, 0.006, 0.002, wood, 0, -HALF + 0.012, -0.033, shelf, 1); // your rack: a slope you can read, and a back he can't see over
    const stand = group(BOARD.x, BOARD.y, BOARD.z, g); stand.rotation.x = TILT; rbox(BW + 0.024, BH + 0.024, 0.012, 0.006, wood, 0, 0, -0.0075, stand, 2); for (const s of [-1, 1]) { rbox(BW + 0.02, 0.006, 0.006, 0.002, brass, 0, s * (BH / 2 + 0.004), 0.001, stand, 1); rbox(0.03, 0.044, 0.05, 0.006, dark, s * 0.2, TOP + 0.022, BOARD.z - 0.025, g, 1); }
    root.add(bake(g)); cups = [cup(0x1f5f5a, 0xe0ab4c), cup(0x6b2f1c, 0xe0ab4c)]; cups.forEach((c, i) => { c.position.copy(CUPS[i]); c.scale.setScalar(1.22); c.userData = { lift: 0, up: 0, shake: 0 }; root.add(c); });
    const t = canvasTexture(PW, PH, () => {}); sign = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); sign.position.copy(BOARD); sign.rotation.x = TILT; root.add(sign); sign.updateMatrixWorld(true);
    for (const i of [0, 1]) { const k = new THREE.InstancedMesh(die(!i), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: i ? 0.3 : 0 }), 5); k.frustumCulled = false; root.add(k); kinds.push(k); }
    glow = new THREE.InstancedMesh(roundedBox(D * 1.17, D * 1.17, D * 1.17, D * 0.26, 2), new THREE.MeshBasicMaterial({ color: 0xffd35a, side: THREE.BackSide, toneMapped: false }), 10); glow.frustumCulled = false; root.add(glow);
    for (let i = 0; i < 10; i++) all.push({ side: i % 2, i: i >> 1, p: V(0, 0, 0), q: new THREE.Quaternion(), to: V(0, 0, 0), turn: new THREE.Quaternion(), v: 1, wait: 0 });
  }

  // ---- where the dice belong
  const of = (side) => all.filter(d => d.side === side && d.i < left[side]), slope = (a, f) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a).multiply(UPRIGHT[f]);
  function row(side, delay = 0) { const at = side ? SHOW : RACK, a = side ? 0.6 : LEAN, n = left[side]; of(side).forEach((d, k) => { d.v = hands[side][k]; d.to.set((k - (n - 1) / 2) * GAP, at.y, at.z); d.turn.copy(slope(a, d.v)); d.wait = delay + k * 0.05; }); }
  function under(side) { of(side).forEach((d, k) => { const c = CUPS[side]; d.to.set(c.x + (k === 4 ? 0 : (k % 2 - 0.5) * (D + 0.002)), c.y + HALF + (k === 4 ? D : 0), c.z + (k === 4 ? 0 : ((k >> 1) - 0.5) * (D + 0.002))); d.turn.copy(UPRIGHT[1 + (k * 2 + side) % 6]); d.wait = 0; }); }
  function gone() { for (const d of all) if (d.i >= left[d.side]) { d.to.set((d.side ? -1 : 1) * (0.31 + (4 - d.i) % 2 * 0.055), TOP + HALF, -0.23 + ((4 - d.i) >> 1) * 0.056); d.turn.copy(UPRIGHT[d.v || 1]); d.wait = 0; } } // lost dice wait beside the table's edge

  // ---- the board in the middle: the claim so far, and yours in the making
  function draw() {
    const g = sign.material.map.image.getContext('2d'), F = (px) => { g.font = `${px}px "Lilita One", system-ui, sans-serif`; }, box = (x, y, w, h, r, f, s) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); if (s) { g.lineWidth = 8; g.strokeStyle = s; g.stroke(); } };
    const face = (f, x, y, s, dim, ringed) => { box(x, y, s, s, s * 0.2, dim ? '#4a4538' : '#f4ead2', ringed ? '#f2b84b' : null); for (const [a, b] of PIPS[f]) { g.beginPath(); g.arc(x + s / 2 + a * s * 0.26, y + s / 2 - b * s * 0.26, s * (f === 1 ? 0.14 : 0.092), 0, 7); g.fillStyle = dim ? '#25221b' : f === 1 ? '#c23b2a' : '#1c2740'; g.fill(); } };
    g.fillStyle = '#152033'; g.fillRect(0, 0, PW, PH); g.textAlign = 'center'; g.textBaseline = 'middle'; zones = []; const you = yours();
    g.fillStyle = '#f2b84b'; const head = note || (claim ? `${by ? 'Old Tock Says' : 'You Say'} ${say(claim).replace(/^./, c => c.toUpperCase())}` : you ? 'You Go First' : 'Old Tock Goes First'); let px = you ? 66 : 84; F(px); while (g.measureText(head).width > PW - 60) F(px -= 4); g.fillText(head, PW / 2, you ? 56 : 80);
    if (you) {
      const less = lowest(mine.f) < mine.n, more = mine.n < total(), b = (i, x, sign_, ok) => { box(x, 130, 108, 150, 30, ok ? '#33507f' : '#1e2a45', hot === i && ok ? '#f2b84b' : null); g.fillStyle = ok ? '#fbf4e4' : '#5a6785'; g.fillRect(x + 30, 199, 48, 12); if (sign_) g.fillRect(x + 48, 181, 12, 48); zones.push({ i, x, y: 116, w: 108, h: 190, ok }); };
      b(0, 20, false, less); g.fillStyle = '#fbf4e4'; F(118); g.fillText(mine.n, 181, 208); b(1, 236, true, more); for (let f = 1; f <= 6; f++) { const x = 366 + (f - 1) * 104, ok = lowest(f) <= total(); if (f === mine.f) box(x - 9, 146, 112, 118, 24, '#f2b84b'); face(f, x, 158, 94, !ok, hot === f + 1 && ok); zones.push({ i: f + 1, x: x - 5, y: 116, w: 104, h: 190, ok }); }
    } else if (claim) { const n = found ?? claim.n, s = Math.min(120, (PW - 80) / n - 14), w = n * (s + 14) - 14; for (let i = 0; i < n; i++) face(claim.f, (PW - w) / 2 + i * (s + 14), 225 - s / 2, s); }
    sign.material.map.needsUpdate = true;
  }
  const yours = () => phase === 'yours' || phase === 'try'; // try: your turn in the practice round
  const lowest = (f) => (!claim ? 1 : f > claim.f ? claim.n : claim.n + 1);
  function press(i) {
    if (!on || !yours() || !zones.find(z => z.i === i)?.ok) return; if (i < 2) mine.n += i ? 1 : -1; else { mine.f = i - 1; mine.n = Math.max(mine.n, lowest(mine.f)); if (!beats(mine, claim)) mine.n = lowest(mine.f); } sfx.click(); draw(); show();
  }

  // ---- a round
  const sizes = () => `You have ${dice(left[0])}, he has ${left[1]}.`, other = { label: 'Other Games', icon: 'list', on: () => exit() };
  function show() {
    if (phase === 'try') return trying();
    if (phase !== 'yours') return ui.show({ kicker: 'LIAR\'S DICE', title: phase === 'roll' ? 'Rolling' : 'Old Tock Is Thinking', body: [claim ? `You said ${say(claim)}.` : sizes()], buttons: [other] });
    const can = beats(mine, claim) && mine.n <= total();
    ui.show({ kicker: 'LIAR\'S DICE', title: claim ? `He Says ${big(say(claim))}` : 'You Go First', body: [claim ? `Go higher, or call him a liar. ${sizes()}` : `How many are there, counting his? ${sizes()}`], buttons: [...(can ? [{ label: `Say ${big(say(mine))}`, kind: 'gold', icon: 'chat', on: speak }] : []), ...(claim ? [{ label: 'Liar!', kind: 'teal', icon: 'target', on: () => call(0) }] : []), { label: 'Hint', on: hint }, other] });
  }
  function open() { enter('liars'); if (!root) build(); on = true; board.root.visible = false; root.visible = true; const s = score(); left = [5, 5]; hands = [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5]]; phase = 'roll'; note = 'Liar\'s Dice'; claim = found = null; lit = []; if (s.left?.every?.(n => n > 0 && n < 6)) { left = [...s.left]; first = s.first ? 1 : 0; } for (const k of [0, 1]) under(k); gone(); for (const d of all) { d.p.copy(d.to); d.q.copy(d.turn); } draw(); if (s.left && s.taught) { ui.say('Welcome back. I kept count of the dice.'); wait(1.2, round); show(); } else s.taught ? fresh() : lesson(); }
  // ---- the first time (and from How To Play): a practice round with his cup off and a line for each step. No dice are lost
  let trying = () => {};
  function lesson() {
    turn++; phase = 'lesson'; left = [5, 5]; hands = [[2, 4, 4, 5, 6], [1, 3, 4, 4, 6]]; claim = found = null; lit = []; heard = []; note = 'Practice Round'; for (const c of cups) c.userData.up = 0; for (const k of [0, 1]) row(k, 0.2); draw();
    const done = () => { keep({ taught: true }); const s = score(); if (!s.left) return fresh(); left = [...s.left]; first = s.first ? 1 : 0; round(); }, skip = { label: 'Skip', icon: 'next', on: done }, light = (f) => { lit = [...of(0), ...of(1)].filter(d => hands[d.side][d.i] === f); };
    const step = (title, body, label, go, more = {}) => ui.show({ kicker: 'LIAR\'S DICE', title, body, buttons: [{ label, kind: 'gold', icon: 'next', on: go, ...more }, skip, other] });
    const five = () => { ui.say('And that is the whole game!'); lit = []; found = null; claim = null; note = 'Ready?'; draw(); step('Now For Real', ['Whoever was wrong loses a die. Lose all five and you lose the game.', 'This time my cup stays down. You only see your own dice, so you have to guess!'], 'Roll The Dice', done); };
    const four = () => { phase = 'lesson'; light(6); found = 2; note = 'Two 6s: A Bluff!'; draw(); sfx.win(); tock.react('grumble'); ui.say('Bah! You caught me.'); step('You Caught Me!', [`I said ${say(claim)}, but there are only two. I was wrong, so I would lose a die.`, 'If it had been true, you would lose one instead.'], 'Next', five); };
    const three = () => { phase = 'lesson'; claim = { n: Math.max(6, mine.n + 1), f: 6 }; by = 1; lit = []; draw(); sfx.coin(1); tock.mood('sly', 4); tock.twitch(4); ui.say(`Hmm. I say ${say(claim)}!`); step('Do You Believe Me?', [`I say there are ${say(claim)}. Count the 6s on the table.`, 'And watch the gear on my ear. It twitches when I fib!'], 'Liar!', four, { kind: 'teal', icon: 'target' }); };
    const two = () => { phase = 'try'; lit = []; mine = { n: 3, f: 4 }; trying = () => step('Now Go Higher', ['Say more dice, like three 2s. Or the same number with a higher face, like two 5s.', 'Pick on the board: - and + for how many, then a face.'], `Say ${big(say(mine))}`, () => { claim = { ...mine }; by = 0; sfx.coin(2); three(); }, { icon: 'chat' }); draw(); trying(); };
    const one = () => { claim = { n: 2, f: 4 }; by = 1; note = ''; light(4); draw(); sfx.coin(1); ui.say('I say two 4s.'); step('I Make A Claim', ['Two 4s means: in all the dice, yours and mine together, there are at least two 4s.', 'Count the glowing ones. There are four, so what I said is true.'], 'Next', two); };
    ui.say('First a practice round. I will show you my dice, just this once.'); step('Five Dice Each', ['The front ones are yours. The copper ones are mine.', 'In a real game you never see mine.'], 'Next', one);
  }
  const howTo = { label: 'How To Play', icon: 'chat', on: () => lesson() };
  function fresh() { left = [5, 5]; first = Math.random() < 0.5 ? 0 : 1; if (!(score().won + score().lost)) first = 0; round(); }
  function round() {
    turn++; keep({ left, first }); claim = found = null; heard = []; note = 'Rolling'; lit = []; phase = 'roll'; hands = left.map(n => roll(n)); gone(); for (const k of [0, 1]) { cups[k].userData.up = 0.13; under(k); } draw(); show(); ui.say(pick(SAY.roll)); grip.position.copy(CUPS[1]); tock.carry(grip, 0.45, 1.5);
    wait(0.45, () => { for (const c of cups) c.userData.up = 0; }); wait(0.7, () => { for (const c of cups) c.userData.shake = 1; for (let i = 0; i < 9; i++) wait(i * 0.1, () => sfx.place()); });
    wait(1.75, () => { sfx.slap(); cups[0].userData.up = 0.13; row(0, 0.15); wait(0.8, () => { cups[0].userData.up = 0; note = ''; go(first); }); });
  }
  function go(side) {
    turn++; who = side; phase = side ? 'his' : 'yours'; hot = -1;
    if (!side) { if (claim) { const same = lowest(mine.f); mine = same <= total() ? { n: same, f: mine.f } : { n: total(), f: 6 }; } else { const f = [6, 5, 4, 3, 2, 1].sort((a, b) => count(hands[0], b) - count(hands[0], a))[0]; mine = { n: 1, f }; ui.say(pick(SAY.yours)); } draw(); show(); return; }
    draw(); show(); tock.react('think'); wait(1.1 + Math.random() * 0.9, () => {
      const c = choose({ own: hands[1], hidden: left[0], claim, heard }, score().level); if (c.call) return call(1);
      claim = { n: c.n, f: c.f }; by = 1; bluff = c.bluff; tock.react('nod'); if (c.twitch) wait(0.35, () => tock.twitch(1.6)); sfx.coin(1); ui.say(`${pick(['I say', 'Hmm. I say', 'There are', 'I claim'])} ${say(claim)}.`); wait(0.5, () => go(0));
    });
  }
  function speak() { if (phase !== 'yours' || !beats(mine, claim)) return; claim = { ...mine }; by = 0; heard.push(claim); sfx.coin(2); ui.say(''); go(1); }
  function hint() {
    tock.react('nod'); const c = choose({ own: hands[0], hidden: left[1], claim }, WOUND.length - 1); if (c.call) { ui.say(`${big(say(claim))}? You hold ${NUM[count(hands[0], claim.f)]}. That is a stretch. Call it!`); return; }
    mine = { n: c.n, f: c.f }; draw(); show(); ui.say(chance(c, hands[0], left[1]) > 0.5 ? `Try ${say(c)}. That could well be true.` : `Try ${say(c)}. It is a bluff, so keep a straight face!`);
  }
  function call(side) { // both cups lift, and everyone counts
    turn++; phase = 'count'; const n = count(hands[0], claim.f) + count(hands[1], claim.f), truth = n >= claim.n, loser = truth ? side : 1 - side; note = side ? 'Old Tock: "Liar!"' : 'You: "Liar!"'; draw(); sfx.drum(); if (side) { ui.say(pick(SAY.call)); tock.mood('sly', 2); } else { ui.say('You think so? Let us see!'); tock.mood('wow', 1.5); }
    ui.show({ kicker: 'LIAR\'S DICE', title: 'Count The Dice', body: [`Are there ${say(claim)}?`], buttons: [other] }); grip.position.copy(CUPS[1]); wait(0.5, () => tock.carry(grip, 0.45, 0.9)); wait(1, () => { cups[1].userData.up = 0.2; sfx.pick(); }); wait(1.25, () => row(1, 0)); wait(2, () => { cups[1].userData.up = 0; });
    const hits = [...of(0), ...of(1)].filter(d => hands[d.side][d.i] === claim.f); hits.forEach((d, k) => wait(2.1 + k * 0.32, () => { lit.push(d); sfx.coin(k); }));
    wait(2.6 + hits.length * 0.32, () => {
      found = n; note = `${big(say({ n, f: claim.f }))}: ${truth ? 'True!' : 'A Bluff!'}`; draw(); left[loser]--; first = loser; const over = !left[loser]; if (!over) keep({ left, first }); gone(); const dieOut = all.find(d => d.side === loser && d.i === left[loser]); lit = lit.filter(d => d !== dieOut); sfx[loser ? 'take' : 'no']();
      if (over) return end(loser); if (loser) tock.react(side ? 'no' : bluff ? 'grumble' : 'no'); else tock.react('nod'); ui.say(pick(SAY[side ? (truth ? 'fooled' : 'got') : truth ? 'honest' : 'caught']));
      ui.show({ kicker: 'LIAR\'S DICE', title: loser ? 'He Loses A Die!' : 'You Lose A Die', body: [`There ${n === 1 ? 'is' : 'are'} ${say({ n, f: claim.f })}, and ${side ? 'you' : 'he'} said ${say(claim)}.`, sizes()], buttons: [{ label: 'Next Round', kind: 'gold', icon: 'next', on: round }, howTo, other] });
    });
  }
  function end(loser) {
    turn++; phase = 'over'; const s = score(), won = loser === 1, level = Math.max(0, Math.min(WOUND.length - 1, s.level + (won ? 1 : -1))), now = { ...s, won: s.won + (won ? 1 : 0), lost: s.lost + (won ? 0 : 1), level, left: null }; keep(now);
    if (won) { sfx.win(); tock.react('cheer'); tock.whirl(1.5); sparks.gears(18, 0.8); sparks.burst(p.copy(BOARD).setY(TOP + 0.15), 80, 0.9, { life: 1, g: 0.6 }); } else { sfx.coin(2); tock.react('tip'); } ui.say(pick(SAY[won ? 'won' : 'lost']));
    ui.show({ kicker: 'LIAR\'S DICE', title: won ? 'You Won!' : 'Old Tock Wins', body: [`You ${now.won}, Old Tock ${now.lost}.`, ...(won && level > s.level ? ['He winds his springs one turn tighter.'] : [])], buttons: [{ label: 'Play Again', kind: 'gold', on: fresh }, howTo, other] });
  }
  function stop() { if (!on) return; turn++; on = false; phase = 'off'; root.visible = false; board.root.visible = true; for (const c of cups) Object.assign(c.userData, { up: 0, lift: 0, shake: 0 }); }

  function update(dt) {
    if (!on) return; time += dt; const n = [0, 0], k = 1 - Math.exp(-dt * 11);
    cups.forEach((c, i) => { const u = c.userData; u.lift += (u.up - u.lift) * (1 - Math.exp(-dt * 13)); u.shake = Math.max(0, u.shake - dt); const s = Math.min(1, u.shake * 4) * 0.012; c.position.set(CUPS[i].x + Math.sin(time * 47) * s, TOP + u.lift + Math.abs(Math.sin(time * 33)) * s, CUPS[i].z + Math.cos(time * 39) * s - (i ? u.lift * 0.4 : 0)); c.rotation.z = Math.sin(time * 41) * s * 5; }); grip.position.copy(cups[1].position);
    for (const d of all) { if ((d.wait -= dt) <= 0) { const far = Math.hypot(d.to.x - d.p.x, d.to.z - d.p.z); d.p.lerp(d.to, k); if (far > 0.03) d.p.y += dt * 0.5; d.q.slerp(d.turn, k); } const m = kinds[d.side]; m.setMatrixAt(n[d.side]++, M.compose(d.p, d.q, S)); } for (const m of kinds) m.instanceMatrix.needsUpdate = true;
    glow.count = lit.length; lit.forEach((d, i) => glow.setMatrixAt(i, M.compose(d.p, d.q, S))); glow.visible = lit.length > 0; glow.instanceMatrix.needsUpdate = true;
  }

  // ---- a finger, a tap or a pointer on the board
  const at = V(0, 0, 0), dir = V(0, 0, 0), zone = (x, y) => zones.find(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)?.i ?? -1, local = (v) => [(v.x / BW + 0.5) * PW, (0.5 - v.y / BH) * PH], live = () => on && yours();
  return {
    open, stop, update, press, FACES, SEAT, get on() { return on; }, get state() { return { phase, left, claim, mine, hands, lit: lit.length, level: score().level }; }, set hands(h) { hands = h; }, set left(l) { left = l; }, get sign() { return sign; }, claimed(c) { claim = c; by = 1; bluff = true; go(0); }, call, get sub() { const s = score(); return s.left ? 'Continue' : s.won + s.lost ? `You ${s.won}, Him ${s.lost}` : 'Bluff Old Tock'; },
    ray(r) { if (!live()) return null; at.copy(r.origin); sign.worldToLocal(at); q.copy(sign.quaternion).invert(); dir.copy(r.direction).applyQuaternion(q); if (dir.z >= 0) return null; const t = -at.z / dir.z; at.addScaledVector(dir, t); return Math.abs(at.x) > BW / 2 || Math.abs(at.y) > BH / 2 ? null : { d: t, i: zone(...local(at)) }; },
    near(v) { if (!live()) return null; at.copy(v); sign.worldToLocal(at); return Math.abs(at.x) > BW / 2 || Math.abs(at.y) > BH / 2 || at.z > 0.04 || at.z < -0.03 ? null : { d: at.z, i: zone(...local(at)) }; },
    heat(i) { if (i !== hot && live()) { hot = i; draw(); } },
  };
}
