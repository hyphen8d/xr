// Blossom Pond: the Stats page. Total minutes, sessions, the streak now and the longest streak, and a
// calendar of the days you sat (one month at a time, back to your first day). Opened with the Stats
// button beside the Breathing heading on the menu.
//
//   const stats = createStats({ prog, choose, demo });  (demo: made-up practice for ?stats=1, never saved)
//   stats.button(x)          the menu's Stats button          stats.view()  the page for panel.draw
//   stats.act(v)             'prev' | 'next' | 'back' -> 'back' when it should close
//   stats.record(min, done)  after a session (main.js wraps prog.finish with it)
//
// The calendar needs more than the 30 day koi log, so each day you sit is kept in pond:days
// ({ 'YYYY-MM-DD': [minutes, finished sessions] }). Saves from before this page have no pond:days:
// the first time it is read it is filled in from what is already known (the koi log and the days of
// the current streak, minutes unknown), and nothing else is changed. The headline numbers come from
// pond:stats as before, so they are always right even where an old day has no minutes.
//
// In the headset and on a computer or iPad the page is drawn on the menu panel (draw); on a phone
// the touch sheet (phone.js) builds it from el.
import { Save } from './save.js';
import { LOOK, rr, chip } from './menuart.js';
import { drawBlossom } from './brand.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const back = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() - n); return d; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sat = (e) => !!e && (e[1] > 0 || e[0] >= 1);

// days from the koi log and the current streak, for saves made before pond:days existed
function seed(st) {
  const days = {};
  const log = Save.json('log', []);
  if (Array.isArray(log)) for (const d of log) if (typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)) { const e = days[d] || (days[d] = [0, 0]); e[1]++; }
  if (/^\d{4}-\d\d-\d\d$/.test(st.lastDay || '') && st.streak > 0) {
    const [y, m, d] = st.lastDay.split('-').map(Number);
    for (let i = 0; i < Math.min(st.streak, 366); i++) { const k = day(new Date(y, m - 1, d - i)); if (!days[k]) days[k] = [0, 1]; }
  }
  return days;
}
// made-up practice for ?stats=1: most days of the last ten weeks, with a few gaps
function demoDays() {
  const days = {};
  for (let i = 0; i < 72; i++) if (i < 9 || ![10, 17, 18, 30, 41, 42, 43, 55].includes(i)) days[day(back(i))] = [[5, 10, 3, 15, 20, 5, 10][i % 7], 1 + (i % 9 === 0)];
  return days;
}
function streaks(days) {
  let cur = 0, best = 0, run = 0, prev = null;
  for (const k of Object.keys(days).filter(k => sat(days[k])).sort()) {
    run = prev && day(back(-1, new Date(prev + 'T12:00'))) === k ? run + 1 : 1; best = Math.max(best, run); prev = k;
  }
  const today = day(new Date()), yest = day(back(1));
  if (prev === today || prev === yest) cur = run;
  return { cur, best };
}

export function createStats({ prog, choose, demo = false }) {
  let off = 0; // months back from this one
  const demoData = demo ? demoDays() : null;
  function days() {
    if (demoData) return demoData;
    const d = Save.json('days', null);
    if (d && typeof d === 'object' && !Array.isArray(d)) return d;
    const s = seed(prog.stats); if (Object.keys(s).length) Save.set('days', s);
    return s;
  }
  function record(minutes, done) {
    if (demoData || !(minutes > 0.05 || done)) return;
    const all = days(), k = day(new Date()), e = all[k] || (all[k] = [0, 0]);
    e[0] = Math.round((e[0] + minutes) * 10) / 10; if (done) e[1]++;
    Save.set('days', all);
  }
  // everything the page shows, worked out fresh each time it is drawn
  function data() {
    const all = days(), now = new Date(), keys = Object.keys(all).filter(k => sat(all[k])).sort();
    const first = keys[0] ? new Date(keys[0] + 'T12:00') : now;
    const maxOff = Math.max(0, (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth());
    off = Math.max(0, Math.min(off, maxOff));
    const mStart = new Date(now.getFullYear(), now.getMonth() - off, 1), y = mStart.getFullYear(), m = mStart.getMonth();
    const n = new Date(y, m + 1, 0).getDate(), today = day(now), cells = [];
    let mDays = 0, mMin = 0, unknown = false; // days filled in from an old save have no minutes
    for (let i = 1; i <= n; i++) {
      const k = day(new Date(y, m, i)), e = all[k];
      cells.push({ d: i, col: (mStart.getDay() + i - 1) % 7, row: Math.floor((mStart.getDay() + i - 1) / 7), sat: sat(e), min: e ? e[0] : 0, today: k === today, future: k > today });
      if (sat(e)) { mDays++; mMin += e[0]; if (!e[0]) unknown = true; }
    }
    let st = prog.stats;
    if (demoData) { const s = streaks(all); st = { minutes: Object.values(all).reduce((a, e) => a + e[0], 0), sessions: Object.values(all).reduce((a, e) => a + e[1], 0), streak: s.cur, best: s.best }; }
    const total = keys.length;
    return {
      month: `${MONTHS[m]} ${y}`, cells, rows: Math.ceil((mStart.getDay() + n) / 7), canPrev: off < maxOff, canNext: off > 0,
      summary: mDays ? `${plural(mDays, 'Day', 'Days')}${mMin >= 1 && !unknown ? `  ·  ${plural(Math.round(mMin), 'Minute', 'Minutes')}` : ''}` : off ? 'No Sessions This Month' : 'No Sessions Yet This Month',
      tiles: [[Math.round(st.minutes), 'Minutes Of Calm'], [st.sessions, st.sessions === 1 ? 'Session' : 'Sessions'], [st.streak, 'Day Streak'], [Math.max(st.best, st.streak), 'Longest Streak']],
      total,
    };
  }

  // ---------------------------------------------------------------- on the panel (1024 x 760)
  const T = (x, t, px, py, size, col, align = 'center') => { x.font = LOOK.font(size); x.fillStyle = col; x.textAlign = align; x.fillText(t, px, py); };
  const CW = 88, CH = 52, GX = 6, GY = 5, CX0 = 512 - (7 * CW + 6 * GX) / 2, CY0 = 314;
  function draw(x, v) {
    x.save(); x.textBaseline = 'middle';
    // four numbers along the top
    v.tiles.forEach(([n, label], i) => {
      const px = 62 + i * 230, py = 112;
      chip(x, px, py, 210, 96); rr(x, px, py, 210, 96, 26); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
      T(x, String(n), px + 105, py + 38, 44, i === 2 && n > 0 ? LOOK.accent : LOOK.ink);
      T(x, label, px + 105, py + 76, 18, LOOK.soft);
    });
    T(x, v.month, 512, 252, 30, LOOK.ink);
    T(x, v.summary, 512, 285, 18, LOOK.soft);
    WEEK.forEach((w, i) => T(x, w, CX0 + i * (CW + GX) + CW / 2, CY0 - 2, 16, LOOK.head));
    const at = (c) => [CX0 + c.col * (CW + GX), CY0 + 14 + c.row * (CH + GY)];
    // days in a row (in the same week) are joined by a soft band, like a little streak
    v.cells.forEach((c, i) => { const nx = v.cells[i + 1]; if (c.sat && nx && nx.sat && nx.row === c.row) { const [px, py] = at(c); x.fillStyle = 'rgba(228,111,147,.25)'; x.fillRect(px + CW / 2, py + 14, CW + GX, CH - 28); } });
    for (const c of v.cells) {
      const [px, py] = at(c);
      rr(x, px, py, CW, CH, 16);
      if (c.sat) { const g = x.createLinearGradient(0, py, 0, py + CH); g.addColorStop(0, '#ee86a6'); g.addColorStop(1, '#d4557d'); x.fillStyle = g; x.fill(); }
      else { x.fillStyle = c.future ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.5)'; x.fill(); }
      if (c.today) { rr(x, px - 3, py - 3, CW + 6, CH + 6, 18); x.strokeStyle = LOOK.accent; x.lineWidth = 3; x.stroke(); }
      const col = c.sat ? '#fff' : c.future ? LOOK.faint : LOOK.soft;
      if (c.sat && c.min >= 1) { T(x, String(c.d), px + CW / 2, py + 18, 21, col); T(x, `${Math.round(c.min)} Min`, px + CW / 2, py + 38, 14, 'rgba(255,246,232,.95)'); }
      else T(x, String(c.d), px + CW / 2, py + CH / 2 + 1, 21, col);
      if (c.sat) drawBlossom(x, px + CW - 12, py + 11, 7, 0.3, 0.95);
    }
    x.restore();
  }

  // ---------------------------------------------------------------- on a phone (phone.js touch sheet)
  let css = false;
  function el(v) {
    if (!css) {
      css = true; const s = document.createElement('style'); s.textContent = `
#sheet .st-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 4px 0 10px; }
#sheet .st-tiles div { background: rgba(255,255,255,.75); border: 2px solid #fff; border-radius: 18px; padding: 8px 6px; text-align: center; font-size: 13px; font-weight: 600; color: ${LOOK.soft}; }
#sheet .st-tiles b { display: block; font-size: 28px; color: ${LOOK.ink}; }
#sheet .st-tiles b.hot { color: ${LOOK.accent}; }
#sheet .st-month { display: grid; grid-template-columns: 54px 1fr 54px; gap: 8px; align-items: center; text-align: center; font-size: 20px; font-weight: 700; }
#sheet .st-month small { display: block; font-size: 13px; color: ${LOOK.soft}; font-weight: 600; }
#sheet .st-month button { min-height: 52px; min-width: 52px; font-size: 24px; padding: 0; }
#sheet .st-month button:disabled { opacity: .3; }
#sheet .st-cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin: 8px 0 4px; }
#sheet .st-cal span { aspect-ratio: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 10px; background: rgba(255,255,255,.55); font-size: 15px; font-weight: 700; color: ${LOOK.soft}; }
#sheet .st-cal span.h { background: none; color: ${LOOK.head}; font-size: 13px; aspect-ratio: auto; }
#sheet .st-cal span.sat { background: linear-gradient(#ee86a6, #d4557d); color: #fff; }
#sheet .st-cal span.fut { opacity: .45; }
#sheet .st-cal span.today { box-shadow: 0 0 0 3px ${LOOK.accent}; }
#sheet .st-cal span i { font-style: normal; font-size: 10px; font-weight: 600; opacity: .9; }`;
      document.head.appendChild(s);
    }
    const root = document.createElement('div'), mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const tiles = mk('div', 'st-tiles');
    v.tiles.forEach(([n, label], i) => { const t = mk('div'); const b = mk('b', i === 2 && n > 0 ? 'hot' : '', String(n)); t.append(b, label); tiles.append(t); });
    const head = mk('div', 'st-month'), prev = mk('button', '', '‹'), next = mk('button', '', '›'), mid = mk('div', '', v.month);
    prev.disabled = !v.canPrev; next.disabled = !v.canNext; prev.onclick = () => choose('stats:prev'); next.onclick = () => choose('stats:next');
    mid.append(mk('small', '', v.summary)); head.append(prev, mid, next);
    const cal = mk('div', 'st-cal');
    for (const w of WEEK) cal.append(mk('span', 'h', w));
    for (let i = 0; i < v.cells[0].col; i++) cal.append(mk('span', 'h'));
    for (const c of v.cells) { const s = mk('span', [c.sat && 'sat', c.future && 'fut', c.today && 'today'].filter(Boolean).join(' '), String(c.d)); if (c.sat && c.min >= 1) s.append(mk('i', '', `${Math.round(c.min)}m`)); cal.append(s); }
    root.append(tiles, head, cal);
    return root;
  }

  function view() {
    const v = data();
    return {
      title: 'Your Stats', titleSize: 52, deco: [{ kind: 'stats', draw: (x) => draw(x, v), el: () => el(v) }],
      items: [
        { id: 'stats:prev', panelOnly: true, x: 236, y: 226, w: 64, h: 56, label: '‹', state: v.canPrev ? 'off' : 'locked', big: 40 },
        { id: 'stats:next', panelOnly: true, x: 724, y: 226, w: 64, h: 56, label: '›', state: v.canNext ? 'off' : 'locked', big: 40 },
        { id: 'stats:back', x: 377, y: 666, w: 270, h: 70, label: 'Back', state: 'go', big: 32 },
      ],
    };
  }
  function act(v) {
    if (v === 'prev') off++; else if (v === 'next') off = Math.max(0, off - 1);
    else { off = 0; return 'back'; }
    return 'stay';
  }
  // the menu button, beside the Practice heading (left of Tools when Tools is shown)
  const button = (tools) => ({ id: 'stats:open', x: tools ? 742 : 866, y: 164, w: 112, h: 38, label: 'Stats', state: 'small', big: 18 });
  days(); // fill pond:days in from older saves now, before a session adds today to the koi log
  return { view, act, record, button, days };
}
