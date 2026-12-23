// Chess With Old Tock: Colors, the fifth of his secret games (games.js). Match the card on the pile by its color or its number, and be the
// first to run out. With one card left you ring the brass bell, or you take two more. He forgets it now and then too: ring it for him.
// The rules and his play are in colorsmind.js, the cards in colorcards.js. On a screen your hand is colorhand.js; in the headset your
// cards stand in a curved wooden stand in front of you: point and pinch, or push one with a finger.
//   const colors = createColors({ ...play.js's parts, scene, camera, sparks, store, enter, exit, soon })   colors.open()   colors.stop()   colors.update(dt)
//   colors.ray, near, heat, press, pinch: the pack (0), the bell (1) and the cards in the stand (2 and up), for control.js, like the card (ui.js)
import * as THREE from 'three';
import { TOP } from './room.js';
import { group, rbox, any, tube, ball, bake, matte, metal, V } from './kit.js';
import { createColorCards, CARD, HUE } from './colorcards.js';
import { createColorHand } from './colorhand.js';
import { HAND, MOST, COLORS, LEVELS, pack, shuffle, fits, sort, name, wants, choose } from './colorsmind.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)], PILE = V(0, TOP + 0.005, -0.01), PACK = V(-0.235, TOP + 0.0415, -0.01), BELL = V(0.24, TOP, 0), RING = 5, KEEP = 8; // RING: seconds to ring the bell. KEEP: cards of the pile that are really there
const FACES = [[-0.3, 1.5, -0.7], [0.3, 1.5, -0.7], [-0.33, TOP, -0.01], [0.33, TOP, -0.01], [0, TOP, 0.6]], SEAT = [[0, 1.98, 0.72], [0, 0.98, -0.3]]; // what a screen has to show, and from where. The front of the table is left free for the hand
const HIS = { r: 0.42, z: -0.655, step: 0.1, turn: 0.16, y: TOP + 0.118 }, MINE = { r: 0.4, z: 0.6, size: 0.5, tilt: -0.5, turn: 0.03, y: TOP + 0.066, up: 0.05 }, MW = CARD.w * MINE.size, MH = CARD.h * MINE.size; // the two stands: arcs round him and round you. turn: every card twists a little, so each lies in front of the one beside it instead of cutting through it
const turned = (x, y, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), FLAT = (a) => turned(-Math.PI / 2, a), DOWN = turned(Math.PI / 2, 0, Math.PI);
const SAY = {
  deal: ['Seven for you, seven for me.', 'Fresh from the shuffle!', 'Click, clack, cards on the stack.'], yours: ['Your turn, my friend.', 'What have you got?', 'Over to you.'], no: ['Not that one, my friend.', 'That one does not match.'], none: ['Hmm. I must take one.', 'Nothing! Another card for me.'],
  jam: ['Clunk! My gears are stuck. Go again!', 'Jammed! You get another turn.'], hisJam: ['Jam! You miss a turn.', 'A spanner in the works! My turn again.'], take: ['Two more for me? Rust and rivets!', 'Oof. My stand is getting full.'], hisTake: ['Two for you! Sorry, my friend.', 'Take two. I could not resist.'],
  bell: ['Ding! One card left!', 'There goes the bell. One card to go!'], won: ['Out of cards! You beat me fair and square.', 'You did it! What a finish!'], lost: ['My last card! I win this one.', 'All gone! Another game?'], early: ['Not yet! The bell is for your last card.', 'Ding! But nobody is down to one card.'],
};

export function createColors({ scene, camera, board, ui, tock, sfx, sparks, store, enter, exit, soon, inVR }) {
  let root = null, stand = null, bell = null, light = null, cards = null, lid = null, hand = null, on = false, turn = 0, phase = 'off', deck = [], used = [], pile = [], you = [], him = [], top = null, want = 0, drew = false, slip = false, only = null, hot = -1, ding = 9, time = 0, vr = false, starts = 0;
  const score = () => ({ won: 0, lost: 0, level: 0, ...store.data.colors }), keep = (more) => store.keep({ colors: { ...score(), ...more } }), wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); };
  const grip = new THREE.Object3D(), p = V(0, 0, 0); grip.userData.type = 'p'; grip.scale.setScalar(0.03); let held = null; // what his hand follows (tock.carry): the card he plays

  function build() { // made the first time it's needed
    root = new THREE.Group(); scene.add(root); root.add(grip); const g = group(), s = group(), b = group(), wood = matte(0x4a2a19), brass = metal(0xd9a24a), arc = (to, { r, z }, n, step, out) => { for (let i = -n; i <= n; i++) { const a = i * step; rbox(r * step * 1.2, 0.024, 0.034, 0.003, wood, Math.sin(a) * r, TOP + 0.014, z + out * Math.cos(a) * r, to, 1).rotation.y = a * out; } };
    any(new THREE.CylinderGeometry(0.47, 0.47, 0.003, 64), matte(0x243a5e), 0, TOP + 0.0015, -0.01, g); any(new THREE.TorusGeometry(0.47, 0.003, 6, 72).rotateX(Math.PI / 2), brass, 0, TOP + 0.002, -0.01, g); // the cloth
    rbox(CARD.w + 0.022, 0.012, CARD.h + 0.022, 0.004, wood, PACK.x, TOP + 0.009, PACK.z, g, 1); rbox(CARD.w - 0.004, 0.026, CARD.h - 0.004, 0.002, matte(0xe9dfc8), PACK.x, TOP + 0.027, PACK.z, g, 1); any(new THREE.CylinderGeometry(0.052, 0.056, 0.012, 36), wood, BELL.x, TOP + 0.009, BELL.z, g); arc(g, HIS, 9, 0.05, 1); root.add(bake(g));
    arc(s, MINE, 14, 0.052, -1); stand = bake(s); root.add(stand);
    any(new THREE.SphereGeometry(0.044, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0, 0, b); any(new THREE.TorusGeometry(0.044, 0.003, 8, 36).rotateX(Math.PI / 2), brass, 0, 0, 0, b); tube(0.004, 0.004, 0.012, brass, 0, 0.048, 0, b); ball(0.009, metal(0xc4472b), 0, 0.057, 0, b); bell = bake(b); bell.position.copy(BELL).y += 0.018; root.add(bell);
    light = new THREE.Mesh(new THREE.RingGeometry(0.064, 0.074, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, toneMapped: false })); light.position.copy(BELL).y += 0.004; root.add(light); // glows when it's time to ring
    cards = createColorCards(56); root.add(cards.mesh); hand = createColorHand({ onPlay: (d) => play(d), onLift: () => { if (phase === 'yours' && !only) tell(); } });
  }

  // ---- where cards go
  const spread = (n, most, all) => Math.min(most, all / Math.max(1, n - 1));
  function settle() { // everyone's cards into place
    him.forEach((d, i) => { const n = him.length, a = (i - (n - 1) / 2) * spread(n, HIS.step, 0.72), r = HIS.r + i * 0.0014; d.o.to.p.set(Math.sin(a) * r, HIS.y, HIS.z + Math.cos(a) * r); d.o.to.q.copy(turned(-0.12, a + Math.PI + HIS.turn)); });
    const may = phase === 'yours'; if (!vr) return hand.show(you, { on: may, ok });
    const n = you.length, step = spread(n, MW * 0.92 / MINE.r, 1.24); you.forEach((d, i) => { const a = (i - (n - 1) / 2) * step, up = may && (hot === i + 2 ? MINE.up : ok(d) ? 0.018 : 0), q = turned(MINE.tilt, MINE.turn - a); d.a = a; d.o.to.p.set(Math.sin(a) * MINE.r, MINE.y, MINE.z - Math.cos(a) * MINE.r).add(p.set(0, up, i * 0.0012).applyQuaternion(q)); d.o.to.q.copy(q); d.o.to.size = MINE.size; d.o.dim = may && !ok(d) ? 0.3 : 1; });
  }
  const ok = (d) => fits(d, top, want) && (!only || only(d));
  const spots = () => new THREE.Vector3(PILE.x, PILE.y + pile.length * 0.0009, PILE.z), corners = (at, q) => { camera.updateMatrixWorld(); return [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => { p.set(x * CARD.w, y * CARD.h, 0).applyQuaternion(q).add(at).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }); };
  function toPile(d, o) { // lay a card on top. o: it's in the room already, and glides there
    const q = FLAT((Math.random() - 0.5) * 0.5), at = spots(); if (o) { o.to.p.copy(at); o.to.q.copy(q); o.to.size = 1; o.dim = 1; } else o = cards.add(d, at, q); d.o = o; pile.push(d); used.push(d); top = d; if (d.c < 4) want = d.c;
    if (pile.length > KEEP) { cards.remove(pile.shift().o); pile.forEach((x, i) => { x.o.to.p.y = PILE.y + i * 0.0009; }); } return o;
  }
  function fresh() { if (!deck.length) { deck = shuffle(used.filter(d => d !== top).map(d => d.v === 'any' ? { c: 4, v: 'any' } : { c: d.c, v: d.v })); used = [top]; ui.say('Empty! Let me shuffle.'); } return deck.pop(); }
  function give(who, secs = 0.35) { // one card off the pack
    const h = who === 'you' ? you : him; if (h.length >= MOST) return null; const d = fresh(); if (!d) return null; h.push(d); sfx.pick(); if (who === 'him' || vr) d.o = cards.add(d, PACK, DOWN); if (who === 'you') sort(you); settle(); if (who === 'you' && !vr) hand.arrive(d, corners(PACK, FLAT(0)), secs); return d;
  }

  // ---- words
  const other = { label: 'Other Games', icon: 'list', on: () => exit() }, counts = () => [{ n: you.length, label: 'Your Cards' }, { n: him.length, label: 'Old Tock' }], show = (title, body, buttons = [], more = {}) => ui.show({ kicker: 'COLORS', title, body, counts: only || !pile.length || phase === 'deal' ? null : counts(), tone: phase === 'his' ? 'him' : null, buttons: [...buttons, other], ...more });
  const how = () => vr ? 'Point at a card and pinch, or push it.' : matchMedia('(pointer: coarse)').matches ? 'Tap a card to lift it. Tap it again to play it.' : 'Click a card to play it.', match = () => top.v === 'any' ? `Play any ${COLORS[want].toLowerCase()} card.` : `Play ${COLORS[want].toLowerCase()}, or any ${top.v === 'jam' ? 'Jam' : top.v === 'take' ? 'Take Two' : top.v}.`;
  const ringer = (gold) => ({ label: 'Ring The Bell', kind: gold ? 'gold' : 'blue', icon: 'bell', on: ring });
  function tell() { // the card while it's your turn
    const d = !vr && hand.lifted, none = !you.some(ok), take = { label: drew ? 'Keep It' : 'Take A Card', kind: none || drew ? 'gold' : 'blue', icon: drew ? 'check' : 'cards', on: draw }, buttons = [take, ...(him.length === 1 ? [ringer(false)] : []), ...(score().taught ? [{ label: 'How To Play', icon: 'chat', on: lesson }] : [])];
    if (d) return show(name(d), [ok(d) ? (matchMedia('(pointer: coarse)').matches ? 'Tap it again to play it.' : 'Click to play it.') : `That one doesn't match. ${match()}`], buttons); show('Your Turn', none ? ['Nothing matches. Take a card.'] : [], buttons, none ? {} : { match: [`${top.v === 'any' ? 'Any ' : ''}${COLORS[want]}`, HUE[want], top.v === 'any' ? null : { jam: 'Jam', take: 'Take Two' }[top.v] || String(top.v)] });
  }

  // ---- a game
  function clear() { turn++; tock.both = null; cards.clear(); hand.clear(); pile = []; you = []; him = []; used = []; top = null; only = null; held = null; drew = slip = false; hot = -1; lid = cards.add(null, PACK, FLAT(0)); lid.card = null; }
  function open() { enter('colors'); document.body.classList.add('cards'); if (!root) build(); on = true; vr = inVR(); stand.visible = vr; hand.root.hidden = vr; board.root.visible = false; root.visible = true; const s = score(); starts = s.won + s.lost; return s.taught ? deal() : lesson(); }
  function start(first, rest) { clear(); phase = 'deal'; deck = rest; toPile(first); }
  function deal(rigged) { // rigged: the pack, last card first, for tests
    let d = rigged; if (!d) { d = shuffle(pack()); const i = d.findLastIndex(c => typeof c.v === 'number'); d.push(...d.splice(i, 1)); } const first = d.pop(); start(first, d); ui.say(pick(SAY.deal)); show('Dealing', ['Seven cards each.']); for (let k = 0; k < HAND * 2; k++) wait(0.4 + k * 0.1, () => give(k % 2 ? 'him' : 'you', 0.22)); wait(0.4 + HAND * 0.2 + 0.4, () => (starts++ % 2 ? his() : yours()));
  }
  const yours = (words) => only ? lesson.next() : ready(words); // in the practice game every turn of yours is its next step
  function ready(words = pick(SAY.yours)) { turn++; phase = 'yours'; settle(); if (words) ui.say(words); tell(); }
  function play(d) { // you play a card
    if (!on || phase !== 'yours' || !you.includes(d)) return; if (!ok(d)) { sfx.no(); tock.react('no'); ui.say(only && fits(d, top, want) ? 'That would work, but try the other one first.' : pick(SAY.no)); return; }
    turn++; phase = 'fly'; slip = false; drew = false; sfx.pick(); const at = spots(), done = () => { sfx.place(); landed('you', d); }; you.splice(you.indexOf(d), 1);
    if (vr) { toPile(d, d.o); hot = -1; settle(); wait(0.35, done); } else { hand.leave(d, corners(at, FLAT(0)), () => { toPile(d); done(); }); settle(); } show(name(d), []);
  }
  function landed(who, d) { // it's on the pile: what now?
    const h = who === 'you' ? you : him; if (!h.length) return over(who === 'you'); if (d.v !== 'any') return last(who, d);
    if (who === 'him') { paint(d, wants(him)); ui.say(`${COLORS[want]}, if you please!`); return wait(1.1, () => last(who, d)); }
    turn++; phase = 'pick'; settle(); ui.say('Any color you like. Which one?'); show('Pick A Color', ['What do I have to match?'], COLORS.map((label, c) => ({ label, icon: ['gear', 'drop', 'night', 'special'][c], kind: only?.color === c ? 'gold' : 'blue', on: () => { if (only?.color != null && only.color !== c) return ui.say(`${COLORS[only.color]} suits your last card better.`); sfx.click(); paint(d, c); last(who, d); } })));
  }
  function paint(d, c) { d.o.card = { c, v: 'any' }; d.c = want = c; sparks.burst(p.copy(PILE).setY(TOP + 0.04), 30, 0.45, { life: 0.7, g: 0.6 }); } // an Any Color card takes the color that was picked
  function last(who, d) { // down to one card: the bell
    const h = who === 'you' ? you : him; if (h.length > 1) return after(who, d);
    if (who === 'him') { if (Math.random() < LEVELS[score().level].forget && !only) { slip = true; return after(who, d); } sfx.bell(); ding = 0; tock.react('nod'); ui.say(pick(SAY.bell)); return wait(1, () => after(who, d)); }
    turn++; phase = 'bell'; settle(); ui.say('Only one left!'); show('Ring The Bell!', ['Quick, before I notice!'], [ringer(true)]); bell.then = () => after(who, d); if (!only) wait(RING, () => { ui.say('Aha! You forgot the bell. Two cards for you.'); tock.react('cheer'); take('you', 2, bell.then); });
  }
  function ring() { // from the button, a tap, or a finger
    if (!on || ding < 0.25) return; ding = 0; sfx.bell(); if (phase === 'bell') { turn++; phase = 'fly'; ui.say(pick(['Ding! Well remembered.', 'Loud and clear!'])); show('One Card Left', []); return wait(0.9, bell.then); }
    if (slip && phase === 'yours') { slip = false; turn++; phase = 'fly'; ui.say('My bell! I forgot. Two for me.'); tock.react('no'); settle(); show('You Caught Me!', ['I forgot to ring it, so I take two.']); return take('him', 2, () => yours('')); }
    if (phase === 'yours' && !only) ui.say(him.length === 1 ? 'I rang it already. Listen closely!' : pick(SAY.early));
  }
  function take(who, n, then) { turn++; phase = 'fly'; settle(); for (let k = 0; k < n; k++) wait(0.35 + k * 0.4, () => give(who)); wait(0.35 + n * 0.4 + 0.45, then); }
  function after(who, d) { // what the card does to the other one
    const mine = who === 'you'; if (d.v === 'jam') { ui.say(pick(SAY[mine ? 'jam' : 'hisJam'])); sfx.tick(); if (mine) { tock.react('no'); return yours(''); } show('You Miss A Turn', [], [], { tone: 'him' }); return wait(1.3, his); }
    if (d.v === 'take') { ui.say(pick(SAY[mine ? 'take' : 'hisTake'])); show(mine ? 'Two For Me' : 'Two For You', [], [], { tone: mine ? null : 'him' }); return take(mine ? 'him' : 'you', 2, mine ? his : () => yours('')); } mine ? wait(0.35, his) : yours();
  }
  function draw() { // take a card, or keep the one you just took
    if (!on || phase !== 'yours' || only) return; slip = false; if (drew) { drew = false; phase = 'fly'; settle(); ui.say('Saving it? Clever.'); return his(); }
    if (you.length >= MOST) { ui.say('Your hand is full, so your turn just ends.'); phase = 'fly'; settle(); turn++; show('A Full Hand', [`${MOST} cards is the most.`]); return wait(1.3, his); }
    turn++; phase = 'fly'; const d = give('you'); settle(); if (!d) return his(); show('Taking A Card', []); wait(0.6, () => { if (fits(d, top, want)) { drew = true; return yours(`${name(d)}! That one matches.`); } ui.say('No match. My turn, then.'); show(name(d), ['It doesn\'t match. My turn.']); wait(1, his); });
  }
  function his() { // Old Tock's turn
    turn++; phase = 'his'; settle(); show('My Turn', []); if (him.length > 2) tock.react('think'); wait(0.9 + Math.random() * 0.5, () => {
      const i = only?.plays ? him.findIndex(d => d.c === only.plays.c && d.v === only.plays.v) : choose(him, top, want, you.length, score().level); if (i >= 0) return lay(him[i]);
      const d = give('him'); ui.say(pick(SAY.none)); if (!d) return yours(); wait(1, () => (fits(d, top, want) ? lay(d) : yours()));
    });
  }
  function lay(d) { // he carries it to the pile
    turn++; him.splice(him.indexOf(d), 1); held = d.o; grip.position.copy(d.o.p); d.o.wait = 0.45; tock.carry(grip, 0.42, 0.5); toPile(d, d.o); wait(0.42, () => sfx.pick()); settle(); wait(0.95, () => { sfx.place(); held = null; ui.say(d.v === 'any' ? '' : `${name(d)}.`); landed('him', d); });
  }
  function over(won) {
    turn++; phase = 'over'; settle(); if (only) return only.end(); const s = score(), level = Math.max(0, Math.min(LEVELS.length - 1, s.level + (won ? 1 : -1))), now = { ...s, won: s.won + won, lost: s.lost + !won, level }; keep(now); if (won) { sfx.win(); tock.react('cheer'); sparks.burst(p.copy(PILE).setY(TOP + 0.06), 90, 0.8, { life: 1, g: 0.6 }); sparks.gears(16, 0.8); } else { sfx.no(); tock.react('tip'); }
    ui.say(pick(SAY[won ? 'won' : 'lost'])); show(won ? 'You Won!' : 'Old Tock Wins', [won ? `I still had *${him.length}*.` : `You had *${you.length}* left.`], [{ label: 'Play Again', kind: 'gold', on: () => deal() }, { label: 'How To Play', icon: 'chat', on: lesson }], { tone: won ? 'win' : 'him', counts: [{ n: now.won, label: 'Your Wins' }, { n: now.lost, label: 'His Wins' }] });
  }
  function stop() { if (!on) return; document.body.classList.remove('cards'); turn++; on = false; phase = 'off'; hand.clear(); hand.root.hidden = true; root.visible = false; board.root.visible = true; }

  // ---- the first time (and from How To Play): a short game with the cards picked beforehand, one new thing at each turn
  function lesson() {
    const C = (c, v) => ({ c, v }), first = C(2, 3), mine = [C(0, 5), C(1, 8), C(2, 7), C(2, 'jam'), C(4, 'any')], his_ = [C(0, 7), C(2, 5), C(1, 4), C(3, 1), C(3, 6)], skip = { label: 'Skip', icon: 'next', on: () => { keep({ taught: true }); deal(); } };
    start(first, [...shuffle(pack()), ...mine.flatMap((d, i) => [d, his_[i]]).reverse()]); const step = (c, v, plays, title, body, words) => { only = Object.assign((d) => d.c === c && d.v === v, { plays, end, color: v === 'any' ? 1 : null }); ready(words); show(title, body, [skip]); };
    const end = () => { sfx.win(); tock.react('cheer'); keep({ taught: true }); ui.say('First one out of cards wins. That is you!'); show('That\'s The Game!', [], [{ label: 'Let\'s Play', kind: 'gold', icon: 'next', on: () => deal() }], { tone: 'win', tips: [{ icon: 'cards', label: 'No match?', text: 'Take a card' }, { icon: 'bell', label: 'I forgot my bell?', text: 'Ring it, and I take two' }] }); };
    const steps = [() => step(2, 7, C(0, 7), 'Match The Color', ['The pile is purple, so play your purple 7.', how()], 'A practice game first. Watch the pile!'), () => step(0, 5, C(2, 5), 'Or Match The Number', ['I put a 7 on your 7. Now copper is the color.', 'Play your copper 5.'], 'Same number, new color!'), () => step(2, 'jam', null, 'Jam My Gears', ['A Jam makes the other one miss a turn. Play it!'], 'What is that spanner for?'), () => step(4, 'any', C(1, 4), 'Any Color', ['This one goes on anything, and you pick the next color.', 'Your last card is teal, so pick teal.'], 'Stuck! Go again.'), () => step(1, 8, null, 'Your Last Card', ['Teal on teal. Play it and you win!'], 'Oh no. Teal!')];
    let at = 0; lesson.next = () => steps[at++]?.(); only = Object.assign(() => false, { end }); ui.say('A practice game first. Watch the pile!'); show('First One Out Wins', ['Get rid of all your cards before I do.'], [skip]); mine.forEach((_, i) => { wait(0.5 + i * 0.24, () => give('you', 0.22)); wait(0.62 + i * 0.24, () => give('him')); }); wait(2.3, lesson.next);
  }

  function update(dt) {
    if (!on) return; time += dt; ding += dt; hand.update(dt); cards.update(dt); if (held) grip.position.copy(held.p); const due = phase === 'bell', w = Math.max(0, 1 - ding / 0.7); bell.rotation.set(Math.sin(ding * 34) * 0.16 * w, 0, Math.cos(ding * 29) * 0.12 * w); bell.scale.setScalar(1 + (due ? 0.05 + Math.sin(time * 9) * 0.05 : hot === 1 ? 0.06 : 0)); light.visible = due || hot === 1; light.material.opacity = due ? 0.65 + Math.sin(time * 9) * 0.35 : 0.5; if (lid) lid.to.p.y = PACK.y + (hot === 0 && phase === 'yours' ? 0.012 : 0);
  }

  // ---- pointing and pushing
  const v = V(0, 0, 0), o = V(0, 0, 0), q = new THREE.Quaternion(), local = new THREE.Ray(), sphere = new THREE.Sphere(BELL.clone().setY(TOP + 0.035), 0.055), plate = new THREE.Box3(V(PACK.x - CARD.w / 2, TOP, PACK.z - CARD.h / 2), V(PACK.x + CARD.w / 2, PACK.y + 0.004, PACK.z + CARD.h / 2)), mine = () => on && phase === 'yours';
  // your cards in the stand: which strip a place is on, standing still so it doesn't flicker as a card rises
  function frame(i, at) { const { a } = you[i]; q.copy(turned(MINE.tilt, MINE.turn - a)).invert(); return at.sub(o.set(Math.sin(a) * MINE.r, MINE.y, MINE.z - Math.cos(a) * MINE.r)).applyQuaternion(q); }
  function strip(i, x, y) { const wide = i === you.length - 1 ? MW : Math.min(MW, (you[i + 1].a - you[i].a) * MINE.r); return x > -MW / 2 - 0.002 && x < -MW / 2 + wide && y > -MH / 2 - 0.01 && y < MH / 2 + MINE.up + 0.01; }
  return {
    open, stop, update, ring, deal, give, FACES, SEAT, placed: (w, h) => hand?.place(w, h), get on() { return on; }, get hand() { return hand; }, get state() { return { phase, you, him, top, want, slip, drew, deck, used, only: !!only }; }, set slip(x) { slip = x; }, play, draw, his, yours, settle,
    get sub() { const s = score(); return s.won + s.lost ? `You ${s.won}, Him ${s.lost}` : 'Match And Ring'; },
    ray(r) {
      if (!on) return null; let out = null; const see = (i, at) => { const d = at.distanceTo(r.origin); if (!out || d < out.d) out = { d, i }; }; if (r.intersectSphere(sphere, v)) see(1, v); if (mine() && r.intersectBox(plate, v)) see(0, v);
      if (vr && mine()) for (let i = 0; i < you.length; i++) { local.origin.copy(frame(i, v.copy(r.origin))); local.direction.copy(r.direction).applyQuaternion(q); const t = -local.origin.z / local.direction.z; if (t > 0 && local.direction.z < 0) { const x = local.origin.x + local.direction.x * t, y = local.origin.y + local.direction.y * t; if (strip(i, x, y) && (!out || t < out.d)) out = { d: t, i: i + 2 }; } } return out;
    },
    near(at) {
      if (!on) return null; let d = at.distanceTo(sphere.center) - 0.045; if (d < 0.04) return { d, i: 1 }; if (!mine()) return null; for (let i = 0; i < you.length; i++) { frame(i, v.copy(at)); if (v.z > -0.03 && v.z < 0.045 && strip(i, v.x, v.y)) return { d: v.z, i: i + 2 }; }
      d = at.y - PACK.y; return d > -0.03 && d < 0.045 && Math.abs(at.x - PACK.x) < CARD.w / 2 && Math.abs(at.z - PACK.z) < CARD.h / 2 ? { d, i: 0 } : null;
    },
    heat(i) { if (i === hot) return; hot = i; if (on && vr && phase === 'yours') settle(); }, press(i) { if (i === 0) draw(); else if (i === 1) ring(); else if (you[i - 2]) play(you[i - 2]); }, pinch() { if (hot > 1 && mine()) play(you[hot - 2]); }, // fingers closing on a card that stands up play it too
  };
}
