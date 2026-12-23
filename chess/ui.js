// Chess Quest: the card (what to do now + buttons) and Old Tock's speech bubble. His words appear one at a time (reveal, driven by voice.js).
// In VR both are signs drawn on a canvas; on a screen the same content is plain HTML over the view.
//   ui.show({ kicker, title, body: [..], dots: { n, done }, buttons: [{ label, kind, tick, on }], tiles, rows })   ui.say('...')
//   tiles: big choices with a picture: [{ label, sub, icon | badge, state, kind, tick, on }] (no `on` = can't be pressed yet)
//   hero: one big gold choice above the tiles: { label, sub, icon, on }   plan: steps to follow: [{ label, sub, icon, state: 'done' | 'now' }]   goal: one thing to remember: { label, sub, icon }
//   rows:  settings: [{ label, icon, options: [{ label, sel, on }] }] or [{ label, icon, value, level, less, more }] (level 0 to 4)
// *stars* in body and say() put the words worth noticing in color: 'You have *35* brass gears.' Use it sparingly, about one a line. Nothing else shows or hears the stars.
// Everything that can be pressed has one number, in this order: buttons, tiles, rows, hero. press(i), ray().i and heat(i) use it.
import * as THREE from 'three';
import { drawIcon, iconSVG, drawBadge, badgeSVG } from './icons.js';

const INK = '#152033', CREAM = '#fbf4e4', GOLD = '#f2b84b', TEAL = '#3fd0c0', BLUE = '#33507f', NIGHT = '#121b2e', SOFT = '#d3dcee', COPPER = '#a8420c'; // words worth noticing are GOLD on the dark card and COPPER on the pale bubble (gold can't be read there): .key in index.html
const KIND = { gold: [GOLD, INK], blue: [BLUE, CREAM], teal: [TEAL, INK], dim: ['#1e2a45', '#8794b3'] };
const LILITA = '"Lilita One", system-ui, sans-serif', PLAIN = '700 {px}px system-ui, sans-serif';
const W = 1200, H = 1130, CW = 0.6, PAD = 56;        // the card: pixels, and metres wide
const BW = 900, BH = 330, BM = 0.52;                  // the bubble
const FOOT = 0.97;                                    // the bottom edge of the card stays at this height, so the buttons don't jump about
// the picture on a button, by what it says
const ICON = { Hint: 'hint', 'Which Piece?': 'hint', 'Show Me': 'hint', 'Take Back': 'back', 'Start Over': 'again', 'Try Again': 'again', 'Play Again': 'again', 'New Game': 'again', 'New Set': 'again', 'New Board': 'again', Menu: 'home', 'Stop Here': 'home', 'All Lessons': 'list', 'All Ranks': 'list', 'Coach On': 'chat', 'Coach Off': 'hush', 'Free Board': 'board', Settings: 'gear', Sounds: 'music', Next: 'next', 'See How You Did': 'next', 'Keep Playing': 'next', 'Keep It': 'check', 'Run Test': 'clock', Queen: 'queen', Rook: 'rook', Bishop: 'bishop', Knight: 'knight' };
const PIECE = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }, ORDER = 'qrbnp';
const iconOf = (b) => b.icon || ICON[b.label] || (/^(Next|Continue|Try) /.test(b.label) ? 'next' : null);
const bare = (s) => s.replaceAll('*', ''), runs = (s, on) => s.split('*').map((t, i) => [t, !!(on ^ i & 1)]).filter(([t]) => t), odd = (s) => s.split('*').length % 2 === 0; // *stars*: the text without them, its pieces as [text, colored], and whether a color runs on into the next word or line
const pressables = (m) => [...(m?.buttons || []), ...(m?.tiles || []), ...(m?.rows || []).flatMap(r => r.options || [{ on: r.less }, { on: r.more }]), ...(m?.hero ? [m.hero] : [])];

export function createUI({ scene, card: el, bubble: bel, onPress, onSay, onLayout, swap }) {
  let vr = false, model = null, hot = -1, zones = [], said = '', shown = Infinity, took = null;
  const main = document.getElementById('main'), acts = document.getElementById('acts'), lost = document.getElementById('taken');
  const sign = (w, h, m) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = new THREE.Mesh(new THREE.PlaneGeometry(m, m * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, fog: false })); o.visible = false; o.renderOrder = 5; scene.add(o); return { o, t, g: c.getContext('2d') }; };
  const A = sign(W, H, CW), B = sign(BW, BH, BM);
  A.o.position.set(0.465, FOOT + CW * H / W / 2, -0.3); A.o.rotation.y = -0.54; // turned to face you, about 90 cm away
  B.o.position.set(-0.52, 1.46, -0.56); B.o.rotation.y = 0.34;
  const wrap = (g, s, w) => { const out = ['']; for (const x of s.split(' ')) { const t = out[out.length - 1]; if (t && g.measureText(bare(t + ' ' + x)).width > w) out.push(x); else out[out.length - 1] = t ? t + ' ' + x : x; } return out; };
  const ink = (g, s, x, y, plain, key, on) => { for (const [t, k] of runs(s, on)) { g.fillStyle = k ? key : plain; g.fillText(t, x, y); x += g.measureText(t).width; } return on !== odd(s); }; // one line with its colored words
  const pill = (g, x, y, w, h, r, f, s, lw) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(); } };
  const edge = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })); edge.visible = false; edge.position.z = 0.002; edge.renderOrder = 6; A.o.add(edge); // the outline round what you point at
  // words he hasn't said yet are hidden behind patches in the bubble's own colour, so a new word never redraws the picture (that would stutter in the headset)
  const MOST = 64, patch = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 18), 3)), new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, toneMapped: false, fog: false })); let words = 0; patch.position.z = 0.002; patch.renderOrder = 6; patch.frustumCulled = false; B.o.add(patch);
  const cover = (x, y, w, h) => { if (words >= MOST) return; const k = BM / BW, a = (x - BW / 2) * k, b = (BH / 2 - y) * k, c = a + w * k, d = b - h * k; patch.geometry.attributes.position.array.set([a, d, 0, c, d, 0, c, b, 0, a, d, 0, c, b, 0, a, b, 0], words++ * 18); };
  function reveal() { const n = Math.min(shown, words); patch.visible = n < words; patch.geometry.setDrawRange(n * 6, (words - n) * 6); [...bel.children].forEach((e, i) => { e.style.opacity = i < shown ? 1 : 0; }); }
  const dotsRow = (d, i) => i < d.done ? TEAL : i === d.done ? CREAM : '#44516d';

  const label = (g, x, y, w, h, b, px) => { // icon and words, together in the middle of a button; the words shrink if they have to
    const [f, c] = KIND[b.kind || 'blue'], ic = b.tick ? 'check' : iconOf(b), iw = ic ? px * 1.2 : 0; let p = px; g.font = `${p}px ${LILITA}`; while (g.measureText(b.label).width + iw > w - 28 && p > 22) g.font = `${p -= 2}px ${LILITA}`;
    const tw = g.measureText(b.label).width, X = x + (w - tw - iw) / 2; if (ic) drawIcon(g, ic, X + px * 0.45, y + h / 2, px * 0.95, c, f); g.fillStyle = c; g.textAlign = 'left'; g.fillText(b.label, X + iw, y + h * 0.53);
  };
  function drawCard() {
    const g = A.g, m = model, wide = W - PAD * 2; g.clearRect(0, 0, W, H); zones = []; g.textBaseline = 'middle'; g.textAlign = 'left';
    const btns = m.buttons || [], tiles = m.tiles || [], rows = m.rows || [], zone = (i, x, y, w, h, r) => zones.push({ i, x, y, w, h, r });
    // measure everything first: the card is only as tall as it needs to be, and its bottom edge never moves
    const bh = 100, gap = 20, lines = [[]]; let x = 0; g.font = PLAIN.replace('{px}', 44); const text = (m.body || []).flatMap(s => wrap(g, s, wide));
    g.font = `48px ${LILITA}`; btns.forEach((b, i) => { const w = Math.min(wide, Math.max(210, g.measureText(b.label).width + 76 + (b.tick || iconOf(b) ? 58 : 0))); if (x && x + w > wide) { lines.push([]); x = 0; } lines.at(-1).push({ b, i, w }); x += w + gap; }); if (!btns.length) lines.pop();
    const extra = (m.goal ? 158 : 0) + (m.plan ? m.plan.length * 122 + 14 : 0) + (m.hero ? 206 : 0), cols = tiles.length > 6 ? 4 : 3, trs = Math.ceil(tiles.length / cols), th = tiles.length > 6 ? 212 : tiles.length > 3 ? 262 : m.hero ? 256 : 330, rh = rows.length > 8 ? 80 : rows.length > 6 ? 90 : rows.length > 2 && rows.length < 6 ? 124 : 100;
    const head = 72 + 76 + 62 + text.length * 56 + (text.length ? 10 : 0), tall = Math.min(H - 16, head + extra + trs * (th + gap) + rows.length * rh + (rows.length ? 18 : 0) + lines.length * (bh + gap) - gap + 48), y0 = H - 8 - tall; zones.top = y0;
    pill(g, 8, y0, W - 16, tall, 52, 'rgba(18,27,46,.96)', GOLD, 8);
    let y = y0 + 68; if (m.kicker) { g.font = PLAIN.replace('{px}', 38); g.fillStyle = GOLD; g.fillText(m.kicker, PAD, y); }
    if (m.dots) for (let i = 0; i < m.dots.n; i++) { g.beginPath(); g.arc(W - 72 - (m.dots.n - 1 - i) * 46, y, 15, 0, 7); g.fillStyle = dotsRow(m.dots, i); g.fill(); }
    y += 76; g.font = `82px ${LILITA}`; g.fillStyle = CREAM; g.fillText(m.title, PAD, y); y += 72;
    g.font = PLAIN.replace('{px}', 44); let lit = false; for (const l of text) { lit = ink(g, l, PAD, y, SOFT, GOLD, lit); y += 56; }
    y = y0 + head;
    const fitp = (t, px, w, f) => { g.font = f(px); while (g.measureText(t).width > w && px > 20) g.font = f(--px); }, LF = (px) => `${px}px ${LILITA}`, PF = (px) => PLAIN.replace('{px}', px); g.textAlign = 'left';
    if (m.goal) { pill(g, PAD, y, wide, 138, 34, '#17384a', TEAL, 5); drawIcon(g, m.goal.icon || 'target', PAD + 76, y + 69, 78, TEAL, '#17384a'); g.fillStyle = CREAM; fitp(m.goal.label, 50, wide - 170, LF); g.fillText(m.goal.label, PAD + 142, y + (m.goal.sub ? 48 : 71)); if (m.goal.sub) { g.fillStyle = '#9fe6dd'; fitp(m.goal.sub, 36, wide - 170, PF); g.fillText(m.goal.sub, PAD + 142, y + 101); } y += 158; }
    if (m.plan) { m.plan.forEach((b, k) => { const c = y + 56, st = b.state, f = st === 'done' ? TEAL : st === 'now' ? GOLD : '#33507f'; if (k < m.plan.length - 1) { g.fillStyle = '#33507f'; g.fillRect(PAD + 48, c, 8, 122); } g.beginPath(); g.arc(PAD + 52, c, 47, 0, 7); g.fillStyle = f; g.fill(); drawIcon(g, st === 'done' ? 'check' : b.icon, PAD + 52, c, 54, st ? INK : CREAM, f); g.fillStyle = CREAM; fitp(b.label, 52, wide - 130, LF); g.fillText(b.label, PAD + 126, c - 20); g.fillStyle = SOFT; fitp(b.sub, 38, wide - 130, PF); g.fillText(b.sub, PAD + 126, c + 30); y += 122; }); y += 14; }
    if (m.hero) { pill(g, PAD, y, wide, 186, 40, GOLD); drawIcon(g, m.hero.icon, PAD + 118, y + 93, 134, INK, GOLD); g.fillStyle = INK; g.font = LF(82); g.fillText(m.hero.label, PAD + 220, y + 70); fitp(m.hero.sub, 42, wide - 250, PF); g.fillText(m.hero.sub, PAD + 220, y + 135); zone(pressables(m).length - 1, PAD, y, wide, 186, 40); y += 206; }
    tiles.forEach((b, k) => {
      const row = Math.floor(k / cols), n = Math.min(cols, tiles.length - row * cols), w = (wide - gap * (n - 1)) / n, X = PAD + (k % cols) * (w + gap), Y = y + row * (th + gap), [f, c] = KIND[b.on ? b.kind || 'blue' : 'dim'], pic = th * (b.badge ? 0.6 : 0.46), big = th > 300 ? 54 : 42;
      pill(g, X, Y, w, th, 34, f); const cx = X + w / 2, py = Y + th * (b.sub ? 0.34 : 0.4); b.badge ? drawBadge(g, b.badge, cx, py, pic, b.state) : drawIcon(g, b.icon, cx, py, pic, c, f);
      if (b.tick) { g.beginPath(); g.arc(X + w - 36, Y + 36, 24, 0, 7); g.fillStyle = TEAL; g.fill(); drawIcon(g, 'check', X + w - 36, Y + 36, 28, INK, TEAL); }
      g.textAlign = 'center'; g.fillStyle = c; let px = big; g.font = `${px}px ${LILITA}`; while (g.measureText(b.label).width > w - 24) g.font = `${px -= 2}px ${LILITA}`; g.fillText(b.label, cx, Y + th * (b.sub ? 0.73 : 0.83));
      if (b.sub) { px = 32; g.font = PLAIN.replace('{px}', px); while (g.measureText(b.sub).width > w - 24) g.font = PLAIN.replace('{px}', px -= 1); g.fillText(b.sub, cx, Y + th * 0.89); } g.textAlign = 'left';
      if (b.on) zone(btns.length + k, X, Y, w, th, 34);
    });
    y += trs * (th + gap); let at = btns.length + tiles.length;
    for (const r of rows) {
      const c = y + rh / 2, h = rh - 18, X = PAD + 400, w = wide - 400; if (r.icon) drawIcon(g, r.icon, PAD + 28, c, 50, GOLD, NIGHT); g.textAlign = 'left'; g.font = `44px ${LILITA}`; g.fillStyle = CREAM; g.fillText(r.label, PAD + 76, c + 2);
      if (r.options) { const n = r.options.length, ow = (w - 12 * (n - 1)) / n; r.options.forEach((o, k) => { const ox = X + k * (ow + 12); pill(g, ox, y + 9, ow, h, 26, KIND[o.sel ? 'gold' : 'blue'][0]); g.font = `38px ${LILITA}`; const two = !o.icon && o.label.includes(' ') && g.measureText(o.label).width > ow - 28 ? o.label.split(' ') : [o.label]; two.forEach((t, j) => label(g, ox, y + 9 + (two.length > 1 ? h * (0.1 + 0.4 * j) : 0), ow, two.length > 1 ? h * 0.4 : h, { ...o, label: t, icon: o.icon, kind: o.sel ? 'gold' : 'blue' }, two.length > 1 ? 34 : 38)); zone(at++, ox, y + 9, ow, h, 26); }); }
      else {
        for (const s of [0, 1]) { const ox = s ? X + w - 120 : X; pill(g, ox, y + 9, 120, h, 26, BLUE); g.fillStyle = CREAM; g.fillRect(ox + 42, c - 5, 36, 10); if (s) g.fillRect(ox + 55, c - 18, 10, 36); zone(at++, ox, y + 9, 120, h, 26); }
        if (r.level != null) for (let k = 0; k < 4; k++) pill(g, X + 144 + k * ((w - 276) / 4), c - 17, (w - 276) / 4 - 12, 34, 12, k < r.level ? TEAL : '#33405e'); else { g.textAlign = 'center'; g.fillStyle = CREAM; g.fillText(r.value, X + w / 2, c + 2); }
      } y += rh;
    }
    if (rows.length) y += 18;
    for (const r of lines) { const add = Math.min(lines.length > 1 || r.length > 2 ? 999 : 90, (wide - r.reduce((n, b) => n + b.w, 0) - gap * (r.length - 1)) / r.length); let X = PAD; for (const { b, i, w } of r) { const ww = w + add; pill(g, X, y, ww, bh, bh / 2, KIND[b.kind || 'blue'][0]); label(g, X, y, ww, bh, b, 48); zone(i, X, y, ww, bh, bh / 2); X += ww + gap; } y += bh + gap; }
    A.t.needsUpdate = true; ring();
  }
  function ring() { // the outline round the choice you point at: its own small mesh, so pointing never redraws the card
    const z = vr && model ? zones.find(z => z.i === hot) : null; edge.visible = !!z; if (!z) return;
    const k = CW / W, box = (s, grow) => { const x = (z.x - W / 2 - grow) * k, y = (H / 2 - z.y - z.h - grow) * k, w = (z.w + grow * 2) * k, h = (z.h + grow * 2) * k, r = Math.min((z.r + grow) * k, h / 2); s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
    const s = box(new THREE.Shape(), 9); s.holes.push(box(new THREE.Path(), 1)); edge.geometry.dispose(); edge.geometry = new THREE.ShapeGeometry(s, 6);
  }
  function drawBubble() {
    const g = B.g; g.clearRect(0, 0, BW, BH); let px = 58, lines; do { px -= 4; g.font = PLAIN.replace('{px}', px); lines = wrap(g, said, BW - 130); } while (lines.length * px * 1.25 > BH - 100 && px > 26);
    const h = BH - 56; g.fillStyle = CREAM; pill(g, 16, 12, BW - 32, h - 12, 46, CREAM); g.beginPath(); g.moveTo(BW - 210, h - 2); g.lineTo(BW - 120, h - 2); g.lineTo(BW - 66, BH - 8); g.fill();
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; const y0 = 12 + (h - 12) / 2 - (lines.length - 1) * px * 0.625; words = 0; let lit = false; lines.forEach((s, i) => { const y = y0 + i * px * 1.25; lit = ink(g, s, 62, y, INK, COPPER, lit); let to = ''; for (const w of bare(s).split(' ')) { cover(62 + g.measureText(to).width - 3, y - px * 0.62, g.measureText(w).width + 6, px * 1.24); to += w + ' '; } }); patch.geometry.attributes.position.needsUpdate = true; reveal(); B.t.needsUpdate = true;
  }
  const spell = (e, s, on = false) => { for (const [t, k] of runs(s, on)) { const b = k ? document.createElement('b') : null; if (b) { b.className = 'key'; b.textContent = t; } e.append(b || t); } return on !== odd(s); };
  function html() {
    const m = model, keep = main.scrollTop, same = el.dataset.title === m.title; main.innerHTML = acts.innerHTML = lost.innerHTML = ''; el.dataset.title = m.title; el.classList.toggle('long', !!m.hero || !!m.plan || !!m.rows || m.tiles?.length > 3);
    const add = (tag, cls, text, to = main) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; to.appendChild(e); return e; }, pic = (to, svg, cls = 'ic') => { const e = add('span', cls, '', to); e.innerHTML = svg; return e; };
    const top = add('div', 'top'); add('span', 'kick', m.kicker || '', top); if (m.dots) { const d = add('span', 'dots', '', top); for (let i = 0; i < m.dots.n; i++) add('i', '', '', d).style.background = dotsRow(m.dots, i); }
    add('h2', '', m.title); for (const s of m.body || []) spell(add('p'), s);
    if (m.goal) { const e = add('div', 'goal'); pic(e, iconSVG(m.goal.icon || 'target')); const t = add('div', '', '', e); add('b', '', m.goal.label, t); if (m.goal.sub) add('small', '', m.goal.sub, t); }
    if (m.plan) { const l = add('div', 'plan'); for (const b of m.plan) { const e = add('div', `st ${b.state || ''}`, '', l); pic(e, iconSVG(b.state === 'done' ? 'check' : b.icon)); const t = add('div', '', '', e); add('b', '', b.label, t); add('small', '', b.sub, t); } }
    if (m.hero) { const e = add('button', 'gold hero'); pic(e, iconSVG(m.hero.icon)); const t = add('span', '', '', e); add('b', '', m.hero.label, t); add('small', '', m.hero.sub, t); e.onclick = () => press(pressables(m).length - 1); }
    const nb = m.buttons?.length || 0; let at = nb + (m.tiles?.length || 0);
    if (m.tiles?.length) { const box = add('div', `tiles${m.tiles.length > 6 ? ' many' : m.tiles.length > 3 ? ' some' : ''}`); m.tiles.forEach((b, k) => { const e = add('button', `tile ${b.kind || 'blue'}`, '', box); pic(e, b.badge ? badgeSVG(b.badge, b.state) : iconSVG(b.icon), b.badge ? 'bd' : 'ic'); add('b', '', b.label, e); if (b.sub) add('small', '', b.sub, e); if (b.tick) { pic(e, iconSVG('check'), 'tick'); e.setAttribute('aria-label', `${b.label}, done`); } e.disabled = !b.on; e.onclick = () => press(nb + k); }); }
    for (const r of m.rows || []) {
      const line = add('div', 'row'), name = add('div', 'what', '', line); if (r.icon) pic(name, iconSVG(r.icon)); add('span', '', r.label, name); const box = add('div', r.options ? 'opts' : 'step', '', line);
      const b = (text, cls, i, say) => { const e = add('button', cls, text, box); if (say) e.setAttribute('aria-label', say); e.onclick = () => press(i); return e; };
      if (r.options) for (const o of r.options) b(o.label, o.sel ? 'gold' : 'blue', at++).setAttribute('aria-pressed', !!o.sel); else { b('−', 'blue', at++, `${r.label} down`); if (r.level != null) { const p = add('span', 'pips', '', box); for (let k = 0; k < 4; k++) add('i', k < r.level ? 'on' : '', '', p); } else add('span', 'val', r.value, box); b('+', 'blue', at++, `${r.label} up`); }
    }
    const put = (b, go) => { const e = add('button', b.kind || 'blue', '', acts), ic = b.tick ? 'check' : iconOf(b); if (ic) pic(e, iconSVG(ic)); add('span', '', b.label, e); e.onclick = go; return e; };
    const more = /^(Menu|Stop Here|Other Games|All )/.test(m.buttons?.at(-1)?.label) ? swap?.() : null; (m.buttons || []).forEach((b, i) => { if (more && i && i === nb - 1) put(more, () => { onPress?.(more); more.on(); }).dataset.swap = 1; put(b, () => press(i)); }); // Table View goes just before the last button (Menu, All Ranks...)
    if (took) for (const [i, side] of (took.me === 'b' ? ['b', 'w'] : ['w', 'b']).entries()) if (took[side].length) { // captured pieces, best first
      const line = add('div', 'cap', '', lost), up = i ? -(m.lead || 0) : m.lead || 0; add('span', 'who', `${took.who[i]} took`, line); const box = add('span', `got ${side}`, '', line);
      for (const t of [...took[side]].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))) pic(box, iconSVG(PIECE[t])); if (up > 0) add('b', '', `+${up}`, box);
    }
    main.scrollTop = same ? keep : 0;
  }
  function press(i) { const b = pressables(model)[i]; if (!b?.on) return; onPress?.(b); b.on(); }
  function refresh() { A.o.visible = vr && !!model; B.o.visible = vr && !!said; el.classList.toggle('on', !vr && !!model); bel.style.display = !vr && said ? 'block' : 'none'; edge.visible = false; if (vr) { if (model) drawCard(); if (said) drawBubble(); } else { let lit = false; bel.replaceChildren(...said.split(' ').flatMap(w => { const e = document.createElement('span'); lit = spell(e, w, lit); return [e, ' ']; })); reveal(); if (model) html(); onLayout?.(); } }
  const v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), pl = new THREE.Plane(), hit = new THREE.Vector3();
  document.fonts?.load(`40px ${LILITA}`).then(refresh).catch(() => {});
  // which button is at this world point? -1 none, null = off the card. Leaves v in the card's own space.
  function under(p) { A.o.updateWorldMatrix(true, false); A.o.worldToLocal(p); const x = (p.x / CW + 0.5) * W, y = (0.5 - p.y / (CW * H / W)) * H, top = zones.top || 0; if (x < 0 || y < top || x > W || y > H) return null; const z = zones.find(b => x > b.x - 9 && x < b.x + b.w + 9 && y > b.y - 9 && y < b.y + b.h + 9); return z ? z.i : -1; }
  return {
    get model() { return model; }, card: A.o, bubble: B.o, press,
    setVR(on) { vr = on; hot = -1; refresh(); },
    show(m) { model = m; hot = -1; refresh(); },
    hide() { model = null; said = ''; refresh(); onSay?.(''); },
    took(t) { took = t; }, // the captured pieces listed on a screen: { who: ['You', 'Old Tock'], me: 'w' (your colour, listed first), w: ['n', 'p'], b: [] } or null. Shows with the next card
    redraw() { if (!vr) refresh(); },
    say(s) { if (s === said) return; said = s; shown = onSay ? 0 : Infinity; refresh(); onSay?.(bare(s)); },
    reveal(n) { shown = n; reveal(); }, // how many of his words can be seen
    // where a ray meets the card: { d, i } (i = which button, or -1), or null
    ray(r) { if (!A.o.visible) return null; A.o.getWorldQuaternion(q); n.set(0, 0, 1).applyQuaternion(q); pl.setFromNormalAndCoplanarPoint(n, A.o.position); if (r.direction.dot(n) > 0 || !r.intersectPlane(pl, hit)) return null; const i = under(v.copy(hit)); return i == null ? null : { d: hit.distanceTo(r.origin), i }; },
    // a fingertip close to the card: { d, i } with d = metres in front of it (below 0 = pushed through), or null
    near(p) { if (!A.o.visible) return null; const i = under(v.copy(p)); return i == null || v.z > 0.05 || v.z < -0.06 ? null : { d: v.z, i }; },
    heat(i) { if (i !== hot) { hot = i; ring(); } },
    // the number of the first button with this picture ('hint', 'back'), or -1: the chess clock uses it
    find: (icon) => (model?.buttons || []).findIndex(b => iconOf(b) === icon),
  };
}
