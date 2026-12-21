// Blossom Pond on a phone: the floating 3D menu is too small to read on an iPhone, so on phones the
// same menu views (main.js menuView, endView, pauseView, dev.js, the sound layers) are drawn as a
// plain touch sheet over the garden instead: big buttons, readable text, and room for the notch.
// Portrait: a sheet along the bottom. Landscape: a sheet down the right side. The Begin button stays
// in reach at the bottom of the sheet. In VR (never on a phone, but just in case) the 3D panel is used.
//
//   import { PHONE, phonePanel } from './phone.js';
//   const panel = phonePanel(createPanel(scene), { choose, vr: () => renderer.xr.isPresenting });
//   awake(true | false)  keeps the screen from sleeping during a session (Screen Wake Lock, plus a silent video on iPhone)
//   breathPulse()  a gentle vibration on each breath in where the browser allows it (Android; iPhone Safari
//                  only lets a page vibrate straight after a tap, so there it does nothing)
//
// Phone mode turns on by itself on a small touch screen. Test flags: ?phone=1 forces it, ?phone=0 turns it off.
// This module also asks iOS to keep the sound playing with the ring/silent switch on (a meditation
// app, like a music app), and to keep saved progress (navigator.storage.persist).
import { icon, LOOK } from './menuart.js';

const Q = new URLSearchParams(location.search);
const small = Math.min(screen.width, screen.height) < 600;
export const PHONE = Q.get('phone') === '1' || (Q.get('phone') !== '0' && small && matchMedia('(pointer: coarse)').matches);
export const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

if (PHONE) document.documentElement.classList.add('phone');
if (STANDALONE) document.documentElement.classList.add('standalone');
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} // iOS 16.4+: play through the silent switch
try { navigator.storage?.persist?.(); } catch (e) {} // ask the browser not to clear saved progress
// on an iPhone or iPad in Safari, a hint on the start card: from the Home Screen it opens full screen, no browser bars
{ const h = document.getElementById('a2hs'); if (h && IOS && !STANDALONE) h.hidden = false; }

const CSS = `
#sheet { position: fixed; z-index: 5; display: none; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y;
  left: 0; right: 0; bottom: 0; max-height: 64%; border-radius: 28px 28px 0 0;
  padding: 16px max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left));
  background: linear-gradient(rgba(255,255,255,.9), rgba(255,236,243,.92)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
  box-shadow: 0 -10px 40px rgba(90,40,70,.3); border-top: 2px solid #fff; color: ${LOOK.ink}; font-family: Quicksand, system-ui, sans-serif; }
#sheet.show { display: flex; }
#start:not([style*="none"]) ~ #sheet { display: none; } /* not while the start card is up */
#sheet.card { top: 50%; bottom: auto; left: 50%; right: auto; transform: translate(-50%, -50%); width: min(460px, calc(100% - 24px)); max-height: calc(100% - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); border-radius: 28px; padding: 18px 16px 0; border: 2px solid #fff; }
@media (orientation: landscape) {
  #sheet:not(.card) { left: auto; top: 0; width: min(440px, 56%); max-height: none; border-radius: 28px 0 0 28px; border-top: 0; border-left: 2px solid #fff;
    padding: max(12px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 14px; box-shadow: -10px 0 40px rgba(90,40,70,.3); }
}
#sheet .stats { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 16px; font-weight: 600; color: ${LOOK.soft}; margin: 0 4px 6px; }
#sheet .note { font-size: 14px; color: ${LOOK.soft}; margin: 0 4px 4px; }
#sheet h2 { font-size: 30px; margin: 2px 0 8px; text-align: center; }
#sheet p { margin: 4px 6px 8px; text-align: center; font-size: 17px; color: ${LOOK.soft}; }
#sheet p.big { font-size: 21px; color: ${LOOK.ink}; font-weight: 700; }
#sheet h3 { font-size: 15px; letter-spacing: .4px; text-transform: uppercase; color: ${LOOK.head}; margin: 12px 4px 6px; }
#sheet .grid + .grid { margin-top: 8px; }
#sheet .grid { display: grid; gap: 8px; grid-auto-rows: 1fr; /* even rows: no tall and short buttons side by side */ grid-template-columns: repeat(auto-fill, minmax(var(--min, 140px), 1fr)); }
#sheet button { width: auto; margin: 0; padding: 8px 10px; min-height: 54px; border-radius: 18px; font-size: 18px; display: flex; align-items: center; justify-content: center; gap: 8px;
  background: rgba(255,255,255,.75); border: 2px solid #fff; color: ${LOOK.ink}; box-shadow: 0 2px 8px rgba(120,60,90,.12); -webkit-tap-highlight-color: transparent; line-height: 1.1; text-align: left; }
#sheet button:active { transform: scale(.97); }
#sheet button.on { background: linear-gradient(#ee86a6, #d4557d); color: #fff; }
#sheet button.go .lab { text-align: center; }
#sheet button.go { background: linear-gradient(#ee86a6, #d4557d); color: #fff; font-size: 24px; min-height: 60px; }
#sheet button.locked { opacity: .5; }
#sheet button small { display: block; font-size: 13px; font-weight: 600; opacity: .8; margin-top: 2px; }
#sheet button.card { justify-content: flex-start; padding: 8px 10px; min-height: 62px; }
#sheet button.num { flex-direction: column; gap: 0; min-height: 58px; font-size: 24px; text-align: center; }
#sheet button.num small { font-size: 12px; margin: 0; }
#sheet button canvas { flex: none; width: 30px; height: 30px; }
#sheet button.card canvas { width: 36px; height: 36px; }
#sheet .sw { flex: none; margin-left: auto; width: 44px; height: 26px; border-radius: 13px; border: 2px solid currentColor; position: relative; opacity: .9; }
#sheet .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: currentColor; transition: left .15s; }
#sheet button.on .sw::after { left: 21px; }
#sheet .mixrow { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 58px 58px; gap: 8px; }
#sheet .mixrow button:first-child { justify-content: flex-start; }
#sheet .bar { display: block; height: 8px; border-radius: 4px; background: rgba(0,0,0,.1); margin-top: 6px; overflow: hidden; width: 100%; }
#sheet .bar i { display: block; height: 100%; background: ${LOOK.accent}; }
#sheet .mixrow .lab { flex: 1; }
#sheet .wide { grid-column: 1 / -1; }
#sheet .sticky { position: sticky; bottom: 0; margin: 10px -14px 0; padding: 10px 14px max(12px, env(safe-area-inset-bottom)); background: linear-gradient(rgba(255,236,243,0), rgba(255,236,243,.95) 30%); }
#sheet .pad { height: max(14px, env(safe-area-inset-bottom)); flex: none; }
`;

// a menu icon (menuart.js) drawn on a small canvas, so the phone sheet uses the same pictures
function iconEl(name, white, muted) {
  const c = document.createElement('canvas'), r = 2; c.width = c.height = 40 * r;
  const x = c.getContext('2d'); x.scale(r, r);
  icon(x, name, 20, 20, 34, muted ? LOOK.faint : white ? '#fff' : LOOK.ink, white ? 'rgba(255,255,255,.6)' : LOOK.iconAcc, 2.6);
  if (muted) icon(x, 'mute', 20, 20, 38, LOOK.accent, LOOK.accent, 3); // the slash goes over the picture, as on the 3D menu
  return c;
}

export function phonePanel(panel, { choose, vr }) {
  if (!PHONE) return panel;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'sheet'; document.body.appendChild(el);
  let shown = false, view = null;
  // taps on the sheet are buttons or scrolling, never a look-around drag of the garden behind it
  for (const ev of ['pointerdown', 'pointermove', 'pointerup']) el.addEventListener(ev, (e) => e.stopPropagation());

  function button(it) {
    const b = document.createElement('button'), on = it.state === 'on' || it.state === 'go';
    b.className = it.state === 'small' ? 'off' : it.state;
    const lab = document.createElement('span'); lab.className = 'lab';
    if (it.kind === 'card') { b.classList.add('card'); if (it.icon) b.append(iconEl(it.state === 'locked' ? 'lock' : it.icon, on)); }
    else if (it.icon && it.kind !== 'mix') b.append(iconEl(it.state === 'locked' ? 'lock' : it.icon, on));
    else if (it.kind === 'mix') b.append(iconEl(it.icon, false, !it.value));
    if (/^len:/.test(it.id)) b.classList.add('num');
    lab.textContent = it.kind === 'mix' && !it.value ? `${it.label}: Off` : it.label;
    if (it.sub && it.toggle == null) { const s = document.createElement('small'); s.textContent = it.sub; lab.append(s); }
    if (it.kind === 'mix') { const bar = document.createElement('span'); bar.className = 'bar'; const f = document.createElement('i'); f.style.width = `${Math.round((it.value || 0) * 100)}%`; bar.append(f); lab.append(bar); }
    if (it.phoneSub) { const s = document.createElement('small'); s.textContent = it.phoneSub; lab.append(s); }
    b.append(lab);
    if (it.toggle != null) { const s = document.createElement('span'); s.className = 'sw'; b.append(s); }
    if (it.bar != null) { const bar = document.createElement('span'); bar.className = 'bar'; const f = document.createElement('i'); f.style.width = `${Math.round(it.bar * 100)}%`; bar.append(f); lab.append(bar); }
    b.onclick = () => choose(it.id);
    return b;
  }

  function render(v) {
    el.textContent = ''; const menu = !!v.header;
    el.classList.toggle('card', !menu);
    if (menu) {
      const h = v.header, m = Math.round(h.minutes), s = document.createElement('div'); s.className = 'stats';
      for (const t of [`${h.koi} Koi`, `${h.streak} Day Streak`, `${m} ${m === 1 ? 'Minute' : 'Minutes'} Of Calm`]) { const sp = document.createElement('span'); sp.textContent = t; s.append(sp); }
      el.append(s);
      if (h.next || h.note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = [h.note, h.next && `Next: ${h.next.name} At ${h.next.days} Days`].filter(Boolean).join('  ·  '); el.append(n); }
    }
    if (v.title) { const t = document.createElement('h2'); t.textContent = v.title; el.append(t); }
    for (const [t, , size = 26] of v.lines || []) { const p = document.createElement('p'); p.textContent = t; if (size >= 30) p.className = 'big'; el.append(p); }
    for (const d of v.deco || []) if (d.kind === 'badge') { const p = document.createElement('p'); p.className = 'big'; p.textContent = d.text; el.append(p); } else if (d.el) el.append(d.el()); // a page that builds its own (stats.js)
    // group the items under the menu's headings: the nearest heading above and to the left of each item
    const heads = (v.heads || []).map(([text, hx, hy]) => ({ text, hx, hy, items: [] })), rest = [];
    for (const it of v.items || []) {
      if (it.panelOnly) continue; // the page has its own touch buttons for this (stats.js month arrows)
      let best = null;
      for (const h of heads) if (h.hy <= it.y && h.hx - 40 <= it.x && (!best || h.hy > best.hy || (h.hy === best.hy && h.hx > best.hx))) best = h;
      const lastDiv = Math.max(0, ...(v.dividers || [0]));
      (best && !(lastDiv > best.hy && it.y > lastDiv) ? best.items : rest).push(it);
    }
    const groups = [...heads.filter(h => h.items.length), { text: '', items: rest }];
    let go = null;
    for (const g of groups) {
      if (!g.items.length) continue;
      if (g.text) { const h3 = document.createElement('h3'); h3.textContent = g.text; el.append(h3); }
      const grid = document.createElement('div'); grid.className = 'grid';
      const small = g.items.every(it => it.w <= 72), mid = g.items.every(it => it.w <= 110), cards = g.items.some(it => it.kind === 'card');
      grid.style.setProperty('--min', small ? '44px' : mid ? '88px' : cards ? '160px' : '140px');
      const rows = {};
      for (const it of g.items) {
        if (menu && it.state === 'go') { go = it; continue; } // Begin: kept in reach at the bottom
        const [k] = it.id.split(':');
        if (it.kind === 'mix') { const r = document.createElement('div'); r.className = 'mixrow'; r.append(button(it)); grid.append(r); rows[k] = r; continue; }
        if (rows[k]) { rows[k].append(button(it)); continue; } // the − and + beside their sound level
        const b = button(it); if (!menu || it.w >= 560) b.classList.add('wide'); grid.append(b); // a card (Well Done, Paused, Tools): one button a row
      }
      el.append(grid);
    }
    if (go) { const s = document.createElement('div'); s.className = 'sticky'; const b = button(go); b.style.width = '100%'; s.append(b); el.append(s); }
    else { const pad = document.createElement('div'); pad.className = 'pad'; el.append(pad); }
  }

  return {
    get mesh() { return panel.mesh; },
    draw(v = view) { view = v; panel.draw(v); if (!vr()) render(v); },
    show(v) { shown = v; if (vr()) { panel.show(v); el.classList.remove('show'); } else { panel.show(false); el.classList.toggle('show', v); if (v) el.scrollTop = 0; } },
    hit(ray) { return vr() ? panel.hit(ray) : null; },
    hover(id) { if (vr()) panel.hover(id); },
    place(p, l) { panel.place(p, l); if (vr() && shown) { panel.show(true); el.classList.remove('show'); } },
    get visible() { return shown; },
    get view() { return view; },
  };
}

// Screen Wake Lock: a 20 minute session must not let the phone lock itself (that would stop the sound)
let lock = null, want = false;
async function grab() { try { if (want && !lock && navigator.wakeLock && document.visibilityState === 'visible') { const l = await navigator.wakeLock.request('screen'); if (!want || lock) { l.release().catch(() => {}); return; } /* no longer needed by the time it came */ lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } } catch (e) { lock = null; } }
document.addEventListener('visibilitychange', grab); // the browser drops it when you switch away; take it back on return
// iPhone backup: some iOS versions say yes to the wake lock but let the screen sleep anyway (Home Screen apps
// before iOS 18.4) or have none at all (before 16.4). A tiny silent, muted video playing in a loop keeps an
// iPhone awake there too. It is started from the Begin tap, which iOS needs before a page may play video.
let vid = null;
function video(on) {
  if (!IOS) return;
  if (on && !vid) { vid = document.createElement('video'); Object.assign(vid, { muted: true, loop: true, playsInline: true, src: new URL('awake.mp4', import.meta.url).href }); vid.setAttribute('playsinline', ''); vid.setAttribute('muted', ''); vid.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0'; document.body.appendChild(vid); }
  if (vid) { if (on) vid.play().catch(() => {}); else vid.pause(); }
}
document.addEventListener('visibilitychange', () => { if (want && document.visibilityState === 'visible') video(true); });
export function awake(on) { want = on; video(on); if (on) grab(); else if (lock) { lock.release().catch(() => {}); lock = null; } }

export function breathPulse() { try { navigator.vibrate?.(40); } catch (e) {} }
