// Xeno dev mode (?dev=1, or Xeno Dev Mode in the hub's Test Mode panel): for grown-ups trying things out. Start over, jump to any
// size or day, add crystals, make or take away things.
//
// It plays on its own save ('xeno-dev:...', see save.js), so Colson's creature is never changed by accident. The only buttons that
// reach his real save are on the Real Save page. They ask first, and a reset keeps a copy that can be put back.
//
// On a screen: the Dev button, or the ` key. In the headset: touch the Dev tag in front of him on the right, or press B or Y.
// Both show the same pages: add a button to PAGES below and it is in both.
import * as THREE from 'three';
import { DAYS, FETCHES, careFor, counted, dayNumber, least } from './care.js';
import { FOOD } from './things.js';
import { RED } from './heart.js';
import { STAGES, fresh } from './mind.js';
import { CATALOG, GOODS, JOBS, TOYS as NAMES, createOwn } from './own.js';
import { Real, Save } from './save.js'; // Save is dev mode's own here
import { SKINS } from './skin.js';

export function createDev({ scene, hands, things, wear, own, data, rig, U, hint, mind, snd, addToy, restage, player, save, mode }) {
  const TOYS = JOBS.filter(j => j.toy).map(j => ({ id: j.toy, name: NAMES[j.toy] || j.toy }));
  const name = (p) => `${STAGES[p.stage - 1]?.name || 'Xeno'}, Day ${dayNumber(p)}`;
  let page = 0, ask = null, open = false, note = '';

  // ---------------------------------------------------------------- changing things
  const refill = (o, from) => { for (const k in o) delete o[k]; Object.assign(o, from); };
  function show() { // the room catches up with own.s and data
    for (const o of [...wear.list]) if (!own.has(o.it.id)) { if (o.hand) o.hand.holding = null; wear.list.splice(wear.list.indexOf(o), 1); things.remove(o); }
    for (const it of CATALOG) if (own.has(it.id) && !wear.list.some(o => o.it === it)) wear.add(it);
    for (const o of wear.list) if (o.slot !== 'skin' && (o.state === 'worn') !== (own.s.worn[o.slot] === o.it.id)) { o.state = o.state === 'worn' ? 'home' : 'worn'; o.t = o.on = 0; }
    const skin = SKINS[own.s.worn.skin || 'own']; skin.colors.forEach((c, i) => U.uSkinB.value[i].set(c)); U.uPatB.value = skin.pattern; U.uSweep.value = -9; rig.tintLids(own.s.worn.skin ? new THREE.Color(skin.colors[1]) : null);
    for (const o of things.items.filter(o => o.toy && o.toy !== 'orb' && !own.hasToy(o.toy))) { if (o.hand) o.hand.holding = null; things.remove(o); }
    for (const t of TOYS) if (own.hasToy(t.id) && !things.items.some(o => o.toy === t.id)) addToy(t.id);
    things.setCount(things.count); own.keep(); save(); window.__xeno?.bunk?.refresh?.();
  }
  function load(pet, things0) { // another creature altogether
    for (const o of things.items.filter(o => o.kind === 'crystal')) things.remove(o);
    refill(data, { ...fresh(), ...pet }); data.together = Math.max(data.together || 0, least(data));
    const blank = createOwn({ save: Save, crystals: () => 0, use: 'blank' }).s; refill(own.s, { ...blank, ...things0, worn: { ...blank.worn, ...things0?.worn } });
    things.setCount(data.crystals || 0); mind.clear(); show(); restage();
  }
  function size(n) { // 0 is the egg. Crystals and things stay
    const keep = { crystals: things.count, jar: data.jar, fav: data.fav }; if (!n) refill(data, { ...fresh(), ...keep }); else Object.assign(data, { born: data.born || Date.now(), stage: n, together: DAYS[n - 1], from: null, counted: '', day: data.day || 'before' }); save(); restage();
  }
  function visit(gone) { // he comes back after this many days
    Object.assign(data, { seen: Date.now() - gone * 864e5, day: 'before', counted: '', foundOn: '', roseOn: '', digOn: '' }); if (own.s.wish?.done) own.s.wish.done = 'before'; own.keep(); save(); restage();
  }
  const days = (n) => { data.together = Math.max(least(data), data.together + n); save(); };
  const finish = () => { data.dayPet = Math.max(1, data.dayPet); data.dayFetch = Math.max(FETCHES, data.dayFetch); careFor(data); save(); };
  const light = (food) => { data.light = food ? { food, left: 1 } : null; save(); };
  const crystals = (n) => { for (let i = 0; i < n; i++) things.setCount(things.count + 1, [...Object.values(FOOD), RED][Math.random() * 4 | 0]); if (!n) { own.s.spent = things.count; own.s.bank = 0; } show(); };
  function toggle(it) { const l = own.s.items, i = l.indexOf(it.id); if (i < 0) l.push(it.id); else { l.splice(i, 1); if (own.s.worn[it.slot] === it.id) own.s.worn[it.slot] = null; } show(); }
  function toy(id) { const l = own.s.toys, i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); show(); }
  function maker(on) { Object.assign(own.s, on ? { job: Math.max(1, own.s.job), jobN: 0 } : { job: 0, jobN: 0, free: 0, bank: 0 }); show(); }
  function all(on) { own.s.items = on ? [...CATALOG, ...GOODS].map(it => it.id) : []; own.s.toys = on ? TOYS.map(t => t.id) : []; if (!on) own.s.worn = { hat: null, neck: null, skin: null }; if (on) maker(true); else show(); }
  const say = (s) => { note = s; }, made = (l) => `${l.filter(it => own.has(it.id)).length} of ${l.length} made.`;

  // ---------------------------------------------------------------- the pages: info() is the line at the top, a button is [label, tap, on, kind]
  const born = () => !!data.born, PAGES = [
    { name: 'Size', info: () => (born() ? `Now: ${name(data)}` : 'Now: Egg'), buttons: () => [['Egg', () => size(0), !born()], ...STAGES.map((s, i) => [s.name, () => size(i + 1), born() && data.stage === i + 1]), ['Start Over', () => { Save.set('hints', {}); hint.forget(true); load({}); say('A new egg, nothing collected, all tips back.'); }]] },
    { name: 'Days', info: () => (born() ? `Day ${dayNumber(data)} together, today ${counted(data) ? 'counted' : 'not counted yet'}.` : 'Hatch the egg first.'), buttons: () => (!born() ? [] : [['1 Day Less', () => days(-1)], ['1 Day More', () => days(1)], ['Finish Today', finish, counted(data)], ['Next Day', () => visit(1)], ['Back After 3 Days', () => visit(3)]]) },
    { name: 'Crystals', info: () => `${own.left()} crystals to spend, ${data.light ? `${data.light.food} light in its body` : 'no light in its body'}.`, buttons: () => [['Add 1', () => crystals(1)], ['Add 10', () => crystals(10)], ['Spend All', () => crystals(0)], ...(born() ? [['Dig Now', () => mind.show('dig')], ['New Heart', () => { data.roseOn = ''; save(); say(`Its favorite spot today: ${data.fav}.`); }]] : []), ...(born() ? [...Object.keys(FOOD).filter(f => things.items.some(o => o.food === f)).map(f => [`${f[0].toUpperCase()}${f.slice(1)} Light`, () => light(f), data.light?.food === f]), ['No Light', () => light(null), !data.light]] : [])] },
    { name: 'Things', info: () => made(CATALOG), buttons: () => [...CATALOG.map(it => [it.name, () => toggle(it), own.has(it.id)]), ...TOYS.map(t => [t.name, () => toy(t.id), own.hasToy(t.id)]), ['Maker Awake', () => maker(!own.awake()), own.awake()], ['Everything', () => all(true)], ['Nothing', () => all(false)]] },
    { name: 'Bunk', info: () => made(GOODS), buttons: () => GOODS.map(it => [it.name, () => toggle(it), own.has(it.id)]) },
    { name: 'Real Save', info: () => { const p = Real.pet(), k = Real.kept(); return `${p ? `Real Xeno on this device: ${name(p)}.` : 'No real Xeno on this device.'}${k ? ` Kept copy: ${name(k)}.` : ''}`; }, buttons: () => [
      ...(Real.pet() ? [['Copy It Into Dev Mode', () => { if (Real.copy()) { load(Save.json('pet', {}), Save.json('own', {})); say('Playing on a copy. The real one is untouched.'); } }],
        ['Reset Real Xeno', () => { ask = { text: `Start the real Xeno over? ${name(Real.pet())} goes back to an egg. A copy is kept.`, yes: 'Reset It', go: () => say(Real.reset() ? 'Done. The real game starts from the egg.' : 'Could not keep a copy, so nothing was reset.') }; }, false, 'warn']] : []),
      ...(Real.kept() ? [['Put Kept Copy Back', () => { ask = { text: `Put ${name(Real.kept())} back in the real game?${Real.pet() ? ` ${name(Real.pet())} is kept instead.` : ''}`, yes: 'Put It Back', go: () => say(Real.restore() ? 'Done. It is back in the real game.' : 'That did not work. Nothing was changed.') }; }, false, 'warn']] : [])] },
  ];
  const view = () => ({ info: ask ? ask.text : note || PAGES[page].info(), buttons: ask ? [['Cancel', () => { ask = null; }], [ask.yes, () => { const a = ask; ask = null; a.go(); }, false, 'warn']] : PAGES[page].buttons() });
  function tap(b) { note = ''; b[1](); snd.play('button', {}); draw(); }
  const turn = (i) => { page = i; ask = null; note = ''; draw(); }, flip = (on = !open) => { open = on; ask = null; note = ''; draw(); };

  // ---------------------------------------------------------------- on a screen
  const css = document.createElement('style'), el = (tag, cls, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }; document.head.append(css);
  css.textContent = `
  #devBtn { position: fixed; z-index: 7; left: max(14px, env(safe-area-inset-left)); bottom: max(14px, env(safe-area-inset-bottom)); height: 46px; padding: 0 18px; border-radius: 14px; font-size: 19px; background: #ffcf87; }
  #devBtn.menu { left: auto; bottom: auto; right: max(14px, env(safe-area-inset-right)); top: max(14px, env(safe-area-inset-top)); }
  #dev { position: fixed; z-index: 8; right: 0; top: 0; bottom: 0; width: min(340px, 100vw); padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) 14px; overflow-y: auto; touch-action: pan-y; background: rgba(14,12,44,.94); border-left: 2px solid #ffcf87; }
  #dev .row { display: flex; flex-wrap: wrap; gap: 8px; } #dev .top { justify-content: space-between; align-items: center; font-size: 24px; color: #ffcf87; margin-bottom: 10px; }
  #dev button { min-height: 44px; padding: 8px 14px; border-radius: 12px; font-size: 17px; background: #cfc8ff; } #dev .tab { background: #39335f; color: #d8d2ff; } #dev .on { background: #4dffd2; color: #0c0a24; } #dev .warn { background: #ffb08a; }
  #dev .info { margin: 14px 0; font: 600 16px/1.4 system-ui, sans-serif; color: #eafffa; } #dev .foot { margin-top: 16px; font: 600 13px/1.4 system-ui, sans-serif; color: #a79fe0; }
  #dev button:focus-visible, #devBtn:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
  @media (max-aspect-ratio: 3/4) and (max-width: 600px) { #dev { top: auto; width: 100vw; max-height: 52vh; border-left: 0; border-top: 2px solid #ffcf87; padding-top: 14px; } }`;
  const btn = el('button', 'menu', 'Dev'), box = el('div', ''); btn.id = 'devBtn'; box.id = 'dev'; box.hidden = true; document.body.append(btn, box); btn.onclick = () => flip();
  addEventListener('keydown', (e) => { if (e.code === 'Backquote') flip(); });
  const leave = el('button', '', 'Leave Dev Mode'); leave.dataset.icon = 'leave'; leave.style.marginTop = '14px'; leave.onclick = () => { location.href = './'; }; // back to the real Xeno
  function drawPage(v) {
    const at = box.scrollTop, top = el('div', 'row top', 'Dev Mode'), tabs = el('div', 'row'), row = el('div', 'row'), x = el('button', '', 'Close'); x.onclick = () => flip(false); top.append(x);
    PAGES.forEach((p, i) => { const b = el('button', `tab${i === page ? ' on' : ''}`, p.name); b.onclick = () => turn(i); tabs.append(b); });
    for (const b of v.buttons) { const e = el('button', b[2] ? 'on' : b[3] || '', b[0]); e.onclick = () => tap(b); row.append(e); }
    box.replaceChildren(top, tabs, el('div', 'info', v.info), row, el('div', 'foot', 'Dev mode has its own save. Only the Real Save page can change the real one.'), leave); box.scrollTop = at;
  }

  // ---------------------------------------------------------------- in the headset: a tag that opens a board, pressed with a fingertip
  const W = 0.46, H = 0.36, PX = 2000, tag = board(0.09, 0.042), big = board(W, H); let spots = [], armed = false, hot = -1, was = '', b5 = false; const a = new THREE.Vector3();
  function board(w, h) { const cv = document.createElement('canvas'); cv.width = w * PX; cv.height = h * PX; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })); m.renderOrder = 9; m.visible = false; scene.add(m); return { m, c: cv.getContext('2d'), tex, w: cv.width, h: cv.height }; }
  const font = (c, s, px, wide) => { do { c.font = `${px}px "Lilita One", system-ui, sans-serif`; px -= 2; } while (px > 16 && c.measureText(s).width > wide); };
  function key(c, x, y, w, h, s, fill, ink = '#0c0a24') { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, 18); c.fill(); font(c, s, 38, w - 20); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x + w / 2, y + h / 2 + 2); }
  function drawBoard(v) {
    const { c, w, h } = big; spots = []; const add = (x, y, bw, bh, s, go, fill, ink) => { const i = spots.length; spots.push({ x, y, w: bw, h: bh, go }); key(c, x, y, bw, bh, s, hot === i ? '#ffffff' : fill, hot === i ? '#0c0a24' : ink); };
    c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(14,12,44,.95)'; c.strokeStyle = '#ffcf87'; c.lineWidth = 5; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 34); c.fill(); c.stroke();
    const n = PAGES.length + 1, tw = (w - 40 - (n - 1) * 10) / n; PAGES.forEach((p, i) => add(20 + i * (tw + 10), 20, tw, 84, p.name, () => turn(i), i === page ? '#4dffd2' : '#39335f', i === page ? undefined : '#d8d2ff')); add(20 + (n - 1) * (tw + 10), 20, tw, 84, 'Close', () => flip(false), '#ffcf87');
    c.fillStyle = '#eafffa'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = '600 32px system-ui, sans-serif'; const lines = ['']; for (const word of v.info.split(' ')) { const t = `${lines.at(-1)} ${word}`.trim(); if (c.measureText(t).width > w - 60) lines.push(word); else lines[lines.length - 1] = t; } lines.slice(0, 3).forEach((l, i) => c.fillText(l, 30, 156 + i * 40));
    const y0 = 262, cols = v.buttons.length > 12 ? 4 : 3, bw = (w - 40 - (cols - 1) * 10) / cols, bh = Math.min(98, (h - y0 - 16) / Math.ceil(v.buttons.length / cols) - 12); v.buttons.forEach((b, i) => add(20 + (i % cols) * (bw + 10), y0 + (i / cols | 0) * (bh + 12), bw, bh, b[0], () => tap(b), b[2] ? '#4dffd2' : b[3] ? '#ffb08a' : '#cfc8ff')); big.tex.needsUpdate = true;
  }
  spotsTag(); function spotsTag() { key(tag.c, 3, 3, tag.w - 6, tag.h - 6, 'Dev', '#ffcf87'); tag.tex.needsUpdate = true; }
  function press(dt) {
    const e = player.eye, on = open ? big : tag; big.m.visible = open; tag.m.visible = !open;
    if (open) big.m.position.set(0.4, e - 0.05, -0.4); else tag.m.position.set(0.4, e - 0.06, -0.42); on.m.lookAt(0, e, 0); on.m.updateMatrixWorld();
    let d = 9, x = 0, y = 0, who = null; const gw = on.w / PX, gh = on.h / PX;
    for (const h of hands.list) { if (!h.on || h.holding) continue; for (const p of [h.tip, ...h.points]) { on.m.worldToLocal(a.copy(p)); if (Math.abs(a.x) < gw / 2 && Math.abs(a.y) < gh / 2 && a.z > -0.05 && a.z < d) { d = a.z; x = (a.x + gw / 2) * PX; y = (gh / 2 - a.y) * PX; who = h; } } }
    const over = open && d < 0.06 ? spots.findIndex(s => x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) : -1; if (over !== hot) { hot = over; draw(); }
    if (d > 0.035) armed = true; else if (d < 0.012 && armed) { armed = false; if (!open) { hands.buzz(who, 0.6, 40); snd.play('button', {}); flip(true); } else if (over >= 0) { hands.buzz(who, 0.6, 40); spots[over].go(); } } // pull back before the next press
    const down = hands.list.some(h => !h.bare && h.src?.gamepad?.buttons?.[5]?.pressed); if (down && !b5) flip(); b5 = down; // B or Y
  }

  function draw() { const v = view(), vr = mode() === 'vr'; was = JSON.stringify([v.info, v.buttons.map(b => [b[0], b[2]])]); box.hidden = !open || vr; if (!open) return; if (vr) drawBoard(v); else drawPage(v); }
  let t = 0, last = 'menu'; if (location.hash === '#panel') flip(true); // he came by tapping the version label
  return {
    PAGES, flip, tap(label) { const b = view().buttons.find(b => b[0] === label); if (!b) throw new Error(`no dev button "${label}"`); tap(b); }, open: (n) => { flip(true); turn(PAGES.findIndex(p => p.name === n)); }, get spots() { return spots; }, board: big.m, tag: tag.m, size: [W, H, PX], // for tests
    update(dt) {
      const m = mode(); if (m !== last) { last = m; btn.classList.toggle('menu', m === 'menu'); big.m.visible = tag.m.visible = false; armed = false; draw(); }
      if (m === 'vr') press(dt); if (open && (t -= dt) < 0) { t = 0.4; const v = view(); if (JSON.stringify([v.info, v.buttons.map(b => [b[0], b[2]])]) !== was) draw(); } // it hatched, a crystal came in
    },
  };
}
