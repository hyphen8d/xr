// Chess With Old Tock: your hand of cards in Colors on an iPad, phone or computer: a flat fan along the bottom of the hall. (In the
// headset the cards stand on the table instead, see colors.js.) Tap a card to lift it and tap it again to play it, or drag it to the
// pile, or slide a finger along the hand to look through it. A mouse lifts the card it points at, so one click plays it.
// The hand is cut into upright strips, one a card, at least a fingertip wide. When they'd get too thin it goes into two rows.
//   const hand = createColorHand({ onPlay: (d) => ..., onLift: () => ... })   hand.show(cards, { ok: (d) => fits?, on: may he play? })   hand.place(w, h)   where the hall is on the page
//   hand.arrive(d, corners)   a card flies in from there      hand.leave(d, corners, done)   and out, onto any four corners      hand.clear()   hand.update(dt)
import { paintCard } from './colorcards.js';

const M = 14; // the gap at the sides of the page
export function createColorHand({ onPlay, onLift }) {
  const root = document.createElement('div'), zone = document.createElement('div'); root.id = 'hand'; zone.className = 'zone'; root.append(zone); document.body.append(root); const still = matchMedia('(prefers-reduced-motion: reduce)');
  let cards = [], how = { ok: () => true, on: false }, lifted = null, down = null, W = 0, H = 0, flights = [], box = {};
  const el = (card) => { const e = document.createElement('canvas'); e.width = 240; e.height = 340; paintCard(e.getContext('2d'), card, 240, 340); return e; }, able = () => how.on && !flights.length;

  // lay a card on any four corners of the page, the way it lies on the table
  function quad(e, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) { const a = x1 - x2, b = x3 - x2, s = x0 - x1 + x2 - x3, c = y1 - y2, d = y3 - y2, t = y0 - y1 + y2 - y3, D = a * d - b * c, g = (s * d - b * t) / D, h = (a * t - s * c) / D; e.style.transform = `matrix3d(${(x1 - x0 + g * x1) / 240},${(y1 - y0 + g * y1) / 240},0,${g / 240},${(x3 - x0 + h * x3) / 340},${(y3 - y0 + h * y3) / 340},0,${h / 340},0,0,1,0,${x0},${y0},0,1)`; }
  const corners = (d) => { const [x, y, z] = d.now || d.at, w = box.w * z, h = box.h * z, l = x - (w - box.w) / 2, t = y - (h - box.h); return [[l, t], [l + w, t], [l + w, t + h], [l, t + h]]; };
  function fly(card, from, to, secs, done) { const e = el(card); e.className = 'fly'; root.append(e); quad(e, from); flights.push({ e, from, to, secs: still.matches ? 0.01 : secs, t: 0, done }); }

  function layout() {
    if (!W || !cards.length) { zone.style.height = 0; return; } const n = cards.length, w = Math.max(76, Math.min(128, W * 0.137, H * 0.17)), h = w * 340 / 240, rows = (W - M * 2 - w) / Math.max(1, n - 1) < 38 ? 2 : 1, per = Math.ceil(n / rows), gap = Math.min(w * 0.84, (W - M * 2 - w) / Math.max(1, per - 1)), step = h * 0.5, top = H - h * 0.74 - (rows - 1) * step;
    box = { w, h, rows, per, gap, step, top }; zone.style.top = `${top - h * 0.14}px`; zone.style.height = `${H - top + h * 0.14}px`;
    cards.forEach((d, i) => {
      const r = Math.floor(i / per), k = i - r * per, many = Math.min(per, n - r * per), up = d === lifted, ok = how.on && how.ok(d), t = many > 1 ? k / (many - 1) * 2 - 1 : 0, e = d.el; d.x = (W - (many - 1) * gap - w) / 2 + k * gap; let x = d.x, y = top + r * step + t * t * 9 - (ok ? h * 0.13 : 0), a = t * 3.2, z = 1;
      if (up) { a = 0; z = 1.12; y = top - h - 14; x = Math.max(w * 0.06 + 4, Math.min(W - w * 1.06 - 4, x)); } d.at = [x, y, z]; e.style.width = `${w}px`; e.style.height = `${h}px`; e.style.zIndex = up ? 100 : 10 + i; e.classList.toggle('up', up); e.classList.toggle('dim', how.on && !ok); if (!d.now) e.style.transform = `translate(${x}px,${y}px) rotate(${a}deg) scale(${z})`;
    });
  }
  function lift(d) { d ||= null; if (d === lifted) return; lifted = d; layout(); onLift?.(d); }

  // which card is under this place. A lifted card stands above the hand, so it never covers its neighbors' strips
  function at(x, y) {
    if (lifted) { const [[l, t], , [r, b]] = corners(lifted); if (x > l && x < r && y > t && y < b) return lifted; } if (y < box.top - box.h * 0.14 || !cards.length) return null;
    const r = box.rows > 1 && y > box.top + box.step - box.h * 0.1 ? 1 : 0, row = cards.slice(r * box.per, (r + 1) * box.per); if (!row.length || x < row[0].x || x > row.at(-1).x + box.w) return null; return row[Math.min(row.length - 1, Math.floor((x - row[0].x) / box.gap))];
  }
  root.addEventListener('pointerdown', (e) => { if (down || !able()) return; const d = at(e.clientX, e.clientY); if (!d) return lift(null); root.setPointerCapture(e.pointerId); down = { id: e.pointerId, x: e.clientX, y: e.clientY, d, was: d === lifted, drag: false }; lift(d); });
  root.addEventListener('pointermove', (e) => {
    const x = e.clientX, y = e.clientY; if (!down) { if (e.pointerType === 'mouse' && able()) lift(at(x, y)); return; } if (e.pointerId !== down.id || !lifted) return; const d = lifted;
    if (!down.drag && Math.hypot(x - down.x, y - down.y) > 14 && (y < box.top - box.h * 0.2 || down.y - y > 26)) { down.drag = true; d.el.classList.add('drag'); }
    if (down.drag) { d.now = [x - box.w / 2, y - box.h * 0.6, 1.12]; d.el.style.transform = `translate(${d.now[0]}px,${d.now[1]}px) scale(1.12)`; } else { const o = at(x, y); if (o && o !== d) { lift(o); down.was = false; } }
  });
  const end = (e) => { if (!down || e.pointerId !== down.id) return; const w = down, d = lifted, go = e.type === 'pointerup'; down = null; if (!d) return; d.el.classList.remove('drag'); if (w.drag ? go && e.clientY < box.top - 20 : go && w.was && d === w.d) onPlay(d); d.now = null; layout(); };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end); root.addEventListener('pointerleave', (e) => { if (!down && e.pointerType === 'mouse') lift(null); });
  addEventListener('pointerdown', (e) => { if (lifted && !down && !root.contains(e.target) && !e.target.closest?.('#card')) lift(null); }); // a tap anywhere else puts it back

  return {
    root, at, get cards() { return cards; }, get box() { return box; }, get lifted() { return lifted; }, get busy() { return flights.length > 0; },
    show(list, to) {
      how = to; for (const d of cards) if (!list.includes(d)) { d.el?.remove(); d.el = null; if (d === lifted) lifted = null; } cards = [...list]; if (!how.on) { lifted = null; if (down) { lifted = null; down = null; } } for (const d of cards) { d.now = down && d === lifted ? d.now : null; d.el?.classList.toggle('drag', !!d.now); }
      for (const d of cards) if (!d.el) { d.el = el(d); d.el.classList.add('one'); root.append(d.el); } layout();
    },
    place(w, h) { if (w === W && h === H) return; W = w; H = h; root.style.width = `${w}px`; root.style.height = `${h}px`; layout(); },
    arrive(d, from, secs = 0.35) { if (!d.el) return; d.el.style.visibility = 'hidden'; fly(null, from, corners(d), secs, () => { if (d.el) d.el.style.visibility = ''; }); },
    leave(d, to, done) { const from = corners(d); cards = cards.filter(c => c !== d); d.el?.remove(); d.el = null; d.now = null; lifted = down = null; fly(d, from, to, 0.32, done); layout(); },
    clear() { cards = []; lifted = down = null; flights = []; for (const e of [...root.children]) if (e !== zone) e.remove(); how = { ok: () => true, on: false }; layout(); },
    update(dt) { for (const f of [...flights]) { f.t += dt; const k = 1 - (1 - Math.min(1, f.t / f.secs)) ** 3; quad(f.e, f.from.map((p, i) => [p[0] + (f.to[i][0] - p[0]) * k, p[1] + (f.to[i][1] - p[1]) * k - Math.sin(k * Math.PI) * 26])); if (k >= 1) { f.e.remove(); flights.splice(flights.indexOf(f), 1); f.done?.(); } } },
  };
}
