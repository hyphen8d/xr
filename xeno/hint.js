// Xeno: one short line of help at a time, floating beside the creature's face. Each hint shows until he does the thing once, then never again.
//   hint.want('feed')   ask to show a hint;  hint.done('feed')   he did it;  hint.flash('Text', 'more', { rank: RANK.wish })   a message for a few seconds
//   One message per moment: only one is ever on the card and nothing lines up behind it. A more important one takes the card over, a less important one that comes
//   while it is up is dropped (flash returns false). Small things, like progress or a good catch, get no message at all: give them a sound and sparks.
//   Also { secs } how long (two lines stay longer than one), and { end: (read) => {} } once it is gone: read = false when it was dropped or taken over before he could read it (words.js brings those back)
//   hint.knows('feed')   has he done it?   hint.onDone = (name) => {}   he just did it for the first time (words.js)
//   hint.onShow = (kind) => {}   a tip about 'fruit', 'orb' or 'maker' just came up, so its station can come forward
//   For fruit and the orb, an arrow on the card, drifting sparkles and the thing itself (things.beckon) show where to reach.
import * as THREE from 'three';
export const RANK = { grew: 5, mission: 4, wish: 3, day: 2, say: 1, word: 0 }; // most important first. say: anything else worth a card;  word: an explanation, which can wait (words.js)
const GATHER = 0.25, MOMENT = 1.5; // seconds: what comes this close together competes for the card; and an equal one may take over after this long
export const HINTS = { egg: ['Warm The Egg', 'Hold Your Hands Close To It.'], pet: ['Pet Xeno', 'Find Its Favorite Spot.'], feed: ['Xeno Wants Light', 'Feed It A Glowing Fruit.'], orb: ['Xeno Wants To Play', 'Grab The Orb And Throw It.'],
  five: ['High Five!', 'Tap Its Paw.'], crystal: ['A Crystal For You!', 'Reach Out And Take It.'], moss: ['Xeno Dug Something Up!', 'Brush The Moss Off.'], blue: ['Xeno Can Float!', 'Throw The Orb High.'], gold: ['Xeno Is Super Fast!', 'Throw The Orb Far.'], come: ['Xeno Trusts You More', 'Hold Out Your Hand.'], maker: ['Wake Up The Maker', 'Drop In Crystals From The Jar.'],
  disc: ['Throw It Flat', 'It Glides A Long Way.'], ribbon: ['Play Tug!', 'Grab The Ribbon And Pull.'], wand: ['Make A Dot Of Light', 'Hold The Wand And Point.'] };
const SCREEN = { egg: 'Press And Hold On It.', pet: 'Press And Drag On It.', feed: 'Drag A Glowing Fruit To Its Mouth.', orb: 'Drag The Orb And Flick Up.', come: 'Hold The Pointer Near It.', crystal: 'Tap It.', moss: 'Rub The Moss Off.', maker: 'Tap The Make Button.', disc: 'Drag It And Flick Up.', ribbon: 'Drag The Ribbon And Pull.', wand: 'Drag The Wand Around.' };
const POINT = { feed: 'fruit', orb: 'orb', blue: 'orb', gold: 'orb', maker: 'maker' };
export function createHint({ scene, save, snd, motes, things }) {
  const seen = save.json('hints', {}) || {}, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); m.renderOrder = 8; m.visible = false; scene.add(m);
  let now = null, next = null, t = 0, k = 0, card = null, age = 0, seenFor = 0, hold = 0, quiet = 9, mode = 'vr', wait = 0, side = 0, dots = 0; let pend = null; const at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(); let placed = false, stale = false;
  function draw(a, b, arrow = 0) { g.clearRect(0, 0, 1024, 256); g.textAlign = 'center'; g.fillStyle = 'rgba(14,12,44,.8)'; g.strokeStyle = 'rgba(120,255,225,.75)'; g.lineWidth = 5; g.beginPath(); g.roundRect(8, 8, 1008, 240, 60); g.fill(); g.stroke(); if (arrow) { const x = arrow > 0 ? 948 : 76; g.fillStyle = '#7dffe0'; g.beginPath(); g.moveTo(x + arrow * 34, 128); g.lineTo(x - arrow * 22, 80); g.lineTo(x - arrow * 22, 176); g.fill(); } const wide = arrow ? 780 : 940; let s = 84; do { g.font = `${s}px "Lilita One", system-ui, sans-serif`; s -= 4; } while (g.measureText(a).width > wide); g.fillStyle = '#eafffa'; g.fillText(a, 512, b ? 118 : 156); if (b) { s = 50; do { g.font = `${s}px "Lilita One", system-ui, sans-serif`; s -= 3; } while (g.measureText(b).width > wide); g.fillStyle = '#7dffe0'; g.fillText(b, 512, 194); } tex.needsUpdate = true; }
  function place(dt, cam, face, home, big) { // just over a small one's head; under a big one's chin, where its horns can't hide the card
    if (placed && !home) return; a.copy(face.p).sub(cam); const far = a.length(); a.divideScalar(far); up.set(0, 1, 0).addScaledVector(a, -a.y).normalize(); // up, as he sees it
    const d = big ? Math.max(0.55, far - face.r * 1.8) : far, w = Math.min(0.62, 0.5 * d); b.copy(cam).addScaledVector(a, d).addScaledVector(up, big ? -(face.r * 1.2 * d / far + w * 0.25) : face.r * 1.25 + w * 0.15);
    if (!placed || k < 0.05) at.copy(b); else at.lerp(b, Math.min(1, dt * 1.6)); placed = true; m.scale.setScalar(w);
  }
  const tip = () => draw(HINTS[now][0], mode === 'vr' ? HINTS[now][1] : SCREEN[now] || HINTS[now][1], (side = POINT[now] === 'fruit' ? -1 : POINT[now] ? 1 : 0));
  const api = {
    get busy() { return !!(card || pend); }, get quiet() { return card || pend ? 0 : quiet; }, /* seconds since the last message */ owe(n, on) { const key = 'owe-' + n; if (!!seen[key] === on) return; if (on) seen[key] = true; else delete seen[key]; save.set('hints', seen); }, owes: (n) => !!seen['owe-' + n], knows: (n) => !!seen[n], onDone: null, get showing() { return now; }, get target() { return now && k > 0.5 && !card && POINT[now] ? things.items.find(o => o.kind === POINT[now] && o.state === 'rest' && o.scale > 0.7) || null : null; }, mesh: m, onShow: null, setMode(x) { mode = x; },
    want(n) { if (seen[n] || now === n || (next && api.busy && n !== 'crystal' && n !== 'moss')) return; next = n; /* the tip waiting behind a message keeps its turn */ if ((n === 'crystal' || n === 'moss') && POINT[now]) { now = null; wait = 0.4; } }, done(n) { if (!seen[n]) { seen[n] = true; save.set('hints', seen); api.onDone?.(n); } if (now === n) { now = null; } if (next === n) next = null; },
    forget(all) { if (all) for (const n in seen) delete seen[n]; now = next = card = pend = null; }, // dev.js: drop the tip on show; all: he has never seen any
    flash(text, sub, { rank = RANK.say, secs = sub ? 4.6 : 3.4, end } = {}) {
      const c = { text, sub, rank, secs, end }; if (pend ? rank <= pend.rank : card && (rank < card.rank || (rank === card.rank && age < MOMENT))) { end?.(false); return false; }
      const old = pend; pend = c; if (!old) hold = GATHER; old?.end?.(false); return true;
    },
    // face: { p, r } the middle and size of its head (or the egg);  home: is it sitting in front of him?
    update(dt, cam, face, home, big) {
      t += dt; wait -= dt; hold -= dt; quiet += dt; if (card) { age += dt; if (m.visible) seenFor += dt; /* the Maker's close-up hides it */ if (age >= card.secs || (pend && hold <= 0)) { const c = card; card = null; quiet = 0; wait = pend ? 0 : 0.4; stale = !!now; c.end?.(seenFor > c.secs * 0.6); } } else if (pend) { if (hold <= 0 && wait <= 0 && k < 0.05) { card = pend; pend = null; age = seenFor = 0; draw(card.text, card.sub); snd.play('scan', { vol: 0.35 }); } } else if (next && !now && wait <= 0) { now = next; next = null; tip(); t = 0; if (POINT[now]) api.onShow?.(POINT[now]); }
      if (stale && k < 0.05) { stale = false; if (now) tip(); } // the message is gone: back to the tip it covered
      const on = !!card || (now && !stale && !pend && t < 25); if (now && t >= 25 && !card) { now = null; wait = 0.6; } k += ((on ? 1 : 0) - k) * Math.min(1, dt * 7); m.visible = k > 0.02; m.material.opacity = k; place(dt, cam, face, home, big); m.position.copy(at); m.position.y += (1 - k) * -0.04 + Math.sin(t * 1.2) * 0.006; m.lookAt(cam.x, cam.y, cam.z);
      const o = api.target; things.beckon = o ? o.kind : null; if (o) { dots += dt; if (dots > 0.09) { dots = 0; const q = (t * 0.6) % 1.5; if (q < 1) { a.lerpVectors(face.p, o.pos, q); a.y += Math.sin(q * Math.PI) * 0.12; motes.puff(a, { n: 3, color: o.color, speed: 0.05, size: 0.045, life: 0.9, spread: 0.012 }); } } }
    } };
  return api;
}
