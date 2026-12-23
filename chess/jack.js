// Chess With Old Tock: Blackjack, the third of his secret games (games.js). He deals, you take cards or stop, and you bet brass
// gears, never money. When your gears run out he gives you new ones, so nobody is ever stuck. The rules are in jackmind.js, the
// cards in cards.js.
//   const jack = createJack({ ...play.js's parts, scene, sparks, store, enter, exit, soon })   jack.open()   jack.stop()   jack.update(dt)
import * as THREE from 'three';
import { TOP } from './room.js';
import { gear } from './carve.js';
import { group, rbox, any, bake, merge, matte, metal, V } from './kit.js';
import { createCards, CARD } from './cards.js';
import { START, BETS, deck, total, natural, draws, result, advice } from './jackmind.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)], PACK = V(-0.29, TOP + 0.0335, -0.19), HEAP = V(0.32, TOP + 0.002, 0.0), BET = V(0.2, TOP + 0.004, 0.035), HIS = V(0.27, TOP + 0.002, -0.24), MOST = 40, WORTH = 5; // WORTH: gears that one gear on the table stands for
const FACES = [[-0.36, TOP, 0.27], [0.36, TOP, 0.27], [-0.36, TOP, -0.36], [0.36, TOP, -0.36], [-0.24, 1.6, -0.84], [0.24, 1.6, -0.84]], SEAT = [[0, 1.98, 0.7], [0, 0.98, -0.3]]; // what a screen has to show, and from where
const SAY = {
  bet: ['How many gears do you dare?', 'Place your gears.', 'Feeling lucky?'], deal: ['Here they come!', 'Fresh from the shuffle.', 'Cards, cards, cards.'], hit: ['One more for you.', 'Brave!', 'Here you are.'], stand: ['Very well. My turn.', 'Then let us see mine.'],
  bust: ['Too many! That one spilled over.', 'Over 21. Bad luck, my friend.'], his: ['Too many! My springs got greedy.', 'Over 21! Rust and rivets!'], won: ['You beat me! Take your gears.', 'Well played. They are yours.'], lost: ['Mine is closer. Your gears, please.', 'I win that one. Click, clack.'],
  tie: ['The same! You keep your gears.'], jack: ['Blackjack! Twice the gears for you!'], hisJack: ['Blackjack for me! What a deal.'], broke: ['All out? Here, have fifty of mine.'],
};

export function createJack({ scene, board, ui, tock, sfx, sparks, store, enter, exit, soon }) {
  let root = null, on = false, turn = 0, cards = null, pack = [], you = [], him = [], bet = 0, phase = 'off', tokens = null, coins = [], time = 0;
  const score = () => ({ gears: START, best: START, won: 0, lost: 0, tied: 0, bet: 10, ...store.data.jack }), keep = (more) => store.keep({ jack: { ...score(), ...more } }), wait = (secs, fn) => { const t = turn; soon(secs, () => { if (on && t === turn) fn(); }); };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), E = new THREE.Euler(), p = V(0, 0, 0), grip = new THREE.Object3D(); grip.userData.type = 'p'; grip.scale.setScalar(0.03); // what his hand follows (tock.carry): the card he deals

  function build() { // made the first time it's needed
    root = new THREE.Group(); scene.add(root); root.add(grip); const g = group(), brass = metal(0xd9a24a);
    any(new THREE.CylinderGeometry(0.47, 0.47, 0.003, 64), matte(0x1d5a46), 0, TOP + 0.0015, -0.01, g); any(new THREE.TorusGeometry(0.47, 0.003, 6, 72).rotateX(Math.PI / 2), brass, 0, TOP + 0.002, -0.01, g); any(new THREE.RingGeometry(0.052, 0.056, 40).rotateX(-Math.PI / 2), matte(0xe8c777), BET.x, TOP + 0.0034, BET.z, g); // a round felt cloth, and a ring for the bet
    rbox(CARD.w + 0.022, 0.012, CARD.h + 0.022, 0.004, matte(0x4a2a19), PACK.x, TOP + 0.009, PACK.z, g, 1); rbox(CARD.w - 0.004, 0.018, CARD.h - 0.004, 0.002, matte(0xe9dfc8), PACK.x, TOP + 0.023, PACK.z, g, 1); root.add(bake(g)); // the pack in its tray
    cards = createCards(24); root.add(cards.mesh);
    tokens = new THREE.InstancedMesh(merge([{ g: gear(0.021, 10, 0.0055, { spokes: 4 }).rotateX(-Math.PI / 2), color: 0xe0ab4c }]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.7 }), MOST * 2); tokens.frustumCulled = false; root.add(tokens);
  }

  // ---- the gears on the table. Each stands for five
  const heap = (at, k) => V(at.x + (Math.floor(k / 8) % 2) * 0.049, at.y + 0.003 + (k % 8) * 0.006, at.z + Math.floor(k / 16) * 0.049), pile = (n) => Math.min(MOST, Math.ceil(n / WORTH));
  function money(gears, onBet, fly = 0) { // put them where they belong; new ones come from him
    const want = [...Array.from({ length: pile(gears) }, (_, k) => heap(HEAP, k)), ...Array.from({ length: Math.min(20, onBet / WORTH) }, (_, k) => V(BET.x + (Math.floor(k / 5) % 2 - (onBet > 25 ? 0.5 : 0)) * 0.047, BET.y + 0.003 + (k % 5) * 0.006, BET.z))];
    while (coins.length > want.length) { const c = coins.pop(); c.to = HIS.clone(); c.gone = 0.5; coins.away ||= []; coins.away.push(c); } want.forEach((to, k) => { (coins[k] ||= { p: HIS.clone(), a: k * 1.7 }).to = to; coins[k].wait = fly * (k % 12); });
  }

  // ---- cards
  const place = (side, k, n) => { const gap = Math.min(CARD.w + 0.008, 0.36 / Math.max(1, n - 1)); return V((k - (n - 1) / 2) * gap - (side ? 0 : 0.03), TOP + 0.005 + k * 0.0012, side ? -0.12 : 0.18); };
  const settle = (side) => { const h = side ? him : you; h.forEach((c, k) => { c.item.to = place(side, k, h.length); }); };
  function give(side, up = true) { // one card from the pack, by hand
    const c = pack.pop(), h = side ? him : you; c.item = cards.add(c, PACK, up); h.push(c); settle(side); sfx.pick(); grip.position.copy(PACK); tock.carry(grip, 0.02, 0.4); wait(0.28, () => sfx.tick()); return c;
  }

  // ---- a hand
  const other = { label: 'Other Games', icon: 'list', on: () => exit() }, show = (title, body, buttons, more = {}) => ui.show({ kicker: 'BLACKJACK', title, body, buttons: [...buttons, other], ...more });
  // the two hands on number wheels, and the gears. hidden: his face down card isn't counted
  const table = (hidden) => { const t = total(you), h = hidden ? (him[0].r === 1 ? 11 : Math.min(10, him[0].r)) : total(him).n; return { versus: true, counts: [{ n: t.n, label: hidden && t.soft && t.n < 21 ? `You, Or ${t.n - 10}` : 'You' }, { n: h, label: hidden ? 'He Shows' : 'Old Tock' }], bank: [{ n: bet, label: 'Your Bet' }, { n: score().gears - bet, label: 'Your Gears' }] }; };
  function open() {
    enter('jack'); if (!root) build(); on = true; board.root.visible = false; root.visible = true; clear(); coins = []; const s = score(); money(s.gears, 0); for (const c of coins) c.p.copy(c.to);
    return s.taught ? betting() : lesson();
  }
  // ---- the first time (and from How To Play): one hand with the cards picked beforehand, a line for each step, and nothing bet
  function lesson() {
    turn++; phase = 'lesson'; clear(); money(score().gears, 0); pack = [[9, 3], [5, 0], [6, 1], [6, 2], [12, 3], [8, 0]].map(([r, s]) => ({ r, s })); const done = () => { keep({ taught: true }); betting(); }, skip = { label: 'Skip', icon: 'next', on: done };
    const step = (title, body, label, go) => show(title, body, [{ label, kind: 'gold', icon: 'next', on: () => { turn++; go(); } }, skip]), after = (secs, title, body, label, go) => { show(title, body, [skip]); wait(secs, () => step(title, body, label, go)); };
    ui.say('A practice hand first. No gears on this one!'); show('Get Close To 21', ['We each get two cards. One of mine stays face down.'], [skip]); [[0, true], [1, true], [0, true], [1, false]].forEach(([side, up], k) => wait(0.5 + k * 0.6, () => give(side, up)));
    wait(3.2, () => step('Add Yours Up', ['8 and 6 make 14.', 'You want to be closer to 21 than me, but never over it.'], 'Next', () => step('Hit Or Stand', ['Hit means one more card. Stand means stop.', '14 is a bit low, so take a card.'], 'Hit', () => {
      give(0); sfx.click(); ui.say('One more for you.'); after(1, 'You Have 19', ['14 and 5 make 19. So close to 21!', 'Another card would almost surely go over, and over 21 loses. So stop here.'], 'Stand', () => {
        him[1].item.up = true; sfx.place(); ui.say('Now I turn mine over.'); after(1.1, 'My Turn', ['A queen counts as 10, and so do jacks and kings. With the 6, I have 16.', 'I must keep taking cards until I have 17 or more.'], 'Next', () => {
          give(1); after(1, 'I Went Over!', ['16 and 9 make 25. That is over 21, so you win!', 'One more thing: an ace is 1 or 11, whichever helps you.'], 'Let\'s Play', done); wait(0.6, () => { tock.react('no'); ui.say(pick(SAY.his)); sfx.win(); });
        }); }); })));
  }
  function clear() { cards.clear(); cards.add({ r: 1, s: 0 }, PACK, false); you = []; him = []; bet = 0; }
  function betting() {
    turn++; phase = 'bet'; let { gears } = score(); clear(); if (gears < BETS[0]) { gears = START; keep({ gears }); ui.say(pick(SAY.broke)); tock.react('nod'); sfx.coin(3); money(gears, 0, 0.05); } else { ui.say(pick(SAY.bet)); money(gears, 0); }
    show('Place Your Bet', [], BETS.filter(b => b <= gears).map(b => ({ label: `Bet ${b}`, kind: b === Math.min(score().bet, gears) ? 'gold' : 'blue', icon: 'gear', on: () => deal(b) })).concat({ label: 'How To Play', icon: 'chat', on: lesson }, gears !== START ? { label: 'Start Over', on: sure } : []), { bank: [{ n: gears, label: 'Your Gears' }, { n: score().best, label: 'Your Best' }] });
  }
  function sure() { // never throw his gears away on one press
    const { gears, best } = score(); show('Start Over?', [`Your *${gears}* gears go back, and you begin again with ${START}.`, `Your best, *${best}* gears, is kept.`], [{ label: 'Keep Playing', kind: 'gold', on: betting }, { label: 'Start Over', on: () => { keep({ gears: START }); sfx.coin(3); betting(); } }]);
  }
  function deal(b, rigged) { // rigged: the cards to come, last one first, for tests
    turn++; phase = 'deal'; clear(); bet = b; keep({ bet: b }); pack = rigged || deck(); money(score().gears - b, b); sfx.coin(0); ui.say(pick(SAY.deal)); show('Dealing', [], [], { bank: [{ n: b, label: 'Your Bet' }, { n: score().gears - b, label: 'Your Gears' }] });
    [[0, true], [1, true], [0, true], [1, false]].forEach(([side, up], k) => wait(0.35 + k * 0.5, () => give(side, up))); wait(2.7, () => (natural(you) || natural(him) ? reveal() : yours()));
  }
  function yours() {
    turn++; phase = 'yours'; const t = total(you); if (t.n > 21) return settleUp(); if (t.n === 21) { ui.say('Twenty-one! I had better be good.'); return wait(0.9, reveal); }
    show('Hit Or Stand?', [], [{ label: 'Hit', kind: 'gold', icon: 'next', on: hit }, { label: 'Stand', kind: 'teal', icon: 'check', on: () => { ui.say(pick(SAY.stand)); reveal(); } }, { label: 'Hint', on: hint }], table(true));
  }
  function hit() { if (phase !== 'yours') return; turn++; phase = 'wait'; give(0); ui.say(pick(SAY.hit)); show('One More Card', [], [], table(true)); wait(0.75, yours); }
  function hint() { const more = advice(you, him[0]), { n, soft } = total(you); tock.react('think'); ui.say(more ? (soft ? 'Your ace can still turn into a 1. Take a card, it is safe!' : n < 12 ? 'You cannot go over with one card. Hit!' : 'Risky, but mine looks strong. I would hit.') : n > 16 ? 'That is a fine hand. I would stand.' : 'My card looks weak. Stand, and let me spill over!'); }
  function reveal() { // his face down card turns over, then he draws to 17
    turn++; phase = 'his'; him[1].item.up = true; sfx.place(); show('My Turn', [], [], { ...table(), tone: 'him' }); const more = !natural(you) && !natural(him) && draws(him);
    wait(1, more ? draw : settleUp);
  }
  function draw() { turn++; give(1); tock.react('think'); show('My Turn', [], [], { ...table(), tone: 'him' }); wait(0.95, draws(him) ? draw : settleUp); }
  function settleUp() {
    turn++; phase = 'over'; const r = result(you, him), s = score(), a = total(you).n, b = total(him).n, gears = s.gears + r * bet, now = { ...s, gears, best: Math.max(s.best, gears), won: s.won + (r > 0), lost: s.lost + (r < 0), tied: s.tied + (r === 0) }; keep(now); money(gears, 0, r > 0 ? 0.03 : 0);
    if (r > 0) { sfx.win(); tock.react(r > 1 ? 'cheer' : 'no'); if (r > 1) { tock.whirl(1.5); sparks.gears(16, 0.8); } sparks.burst(p.copy(BET).setY(TOP + 0.05), r > 1 ? 80 : 36, 0.6, { life: 0.9, g: 0.6 }); } else if (r < 0) { sfx.no(); tock.react('tip'); } else { sfx.place(); tock.react('nod'); }
    ui.say(pick(SAY[r > 1 ? 'jack' : r > 0 ? (b > 21 ? 'his' : 'won') : r === 0 ? 'tie' : a > 21 ? 'bust' : natural(him) ? 'hisJack' : 'lost']));
    show(r > 1 ? 'Blackjack!' : r > 0 ? 'You Won!' : r === 0 ? 'A Tie' : a > 21 ? 'Over 21' : 'Old Tock Wins', gears > s.best && r > 0 ? [`*${gears}* gears, your most ever!`] : [], gears < BETS[0] ? [{ label: 'More Gears', kind: 'gold', icon: 'gear', on: betting }] : [...(bet <= gears ? [{ label: `Bet ${bet} Again`, kind: 'gold', icon: 'again', on: () => deal(bet) }] : []), { label: 'Change Bet', icon: 'gear', kind: bet <= gears ? 'blue' : 'gold', on: betting }], { ...table(a > 21), tone: r > 0 ? 'win' : r ? 'him' : null, bank: [{ n: r > 0 ? `+${r * bet}` : r ? `−${bet}` : 0, label: r > 0 ? 'Won' : r ? 'Lost' : 'Even' }, { n: gears, label: 'Your Gears' }] });
  }
  function stop() { if (!on) return; turn++; on = false; phase = 'off'; root.visible = false; board.root.visible = true; }

  function update(dt) {
    if (!on) return; time += dt; cards.update(dt); const top = (him.at(-1)?.item && phase !== 'yours' && phase !== 'over' ? [him.at(-1), you.at(-1)] : [you.at(-1)]).map(c => c?.item).filter(Boolean).sort((a, b) => a.age - b.age)[0]; if (top) grip.position.copy(top.p);
    const away = (coins.away ||= []); let n = 0; for (const c of [...coins, ...away]) { if ((c.wait = (c.wait || 0) - dt) <= 0) { const far = Math.hypot(c.to.x - c.p.x, c.to.z - c.p.z); c.p.lerp(c.to, 1 - Math.exp(-dt * 9)); if (far > 0.03) c.p.y += dt * 0.45; } if (c.gone != null) c.gone -= dt; if (n < MOST * 2) tokens.setMatrixAt(n++, M.compose(c.p, Q.setFromEuler(E.set(0, c.a, 0)), S)); }
    for (let i = away.length - 1; i >= 0; i--) if (away[i].gone <= 0) away.splice(i, 1); tokens.count = n; tokens.visible = n > 0; tokens.instanceMatrix.needsUpdate = true;
  }
  return { open, stop, update, deal, FACES, SEAT, get on() { return on; }, get state() { return { phase, you, him, bet, gears: score().gears }; }, get sub() { const s = score(); return s.won + s.lost + s.tied ? `${s.gears} Gears` : 'Bet Brass Gears'; } };
}
