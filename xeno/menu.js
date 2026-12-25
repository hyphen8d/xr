// Xeno: the menu and the Help cards on a screen (iPad, phone, desktop). panel.js shows the same things in the headset.
// It slides in at the side, or from below on an upright screen, so Xeno stays in view and goes on living behind it.
//   const menu = createMenu({ cards, onSound, onLeave, snd })   menu.open('home' | 'help')   menu.close()   menu.set(info)   menu.page (null when shut)
// While it is open body[data-view] is 'menu', which hides the bar at the top.
import { picture } from './help.js';
import './icons.js';
// what he is doing right now, as a small block of its own: { label, text, n, of } from help.js, or null
const pips = (n, of) => (of > 1 ? `<span class="pips" role="img" aria-label="${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>` : '');
export const liveHTML = (l) => (l ? `<span class="tag">${l.label}</span>${pips(l.n, l.of)}<b>${l.text}</b>` : '');

export function createMenu({ cards, onSound, onLeave, snd }) {
  const el = document.createElement('div'), $ = (s) => el.querySelector(s); el.id = 'menu'; el.hidden = true;
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Menu">
    <div class="home"><div class="who"><b></b><span class="gem"><i></i><span></span></span></div><div class="day"></div><div class="bar"></div><ul></ul><div class="live"></div>
      <button data-do="play" class="main" data-icon="resume">Keep Playing</button><div class="row"><button data-do="help" data-icon="help">Help</button><button data-do="sound"></button></div><button data-do="leave" data-icon="leave">Stop Playing</button></div>
    <div class="help"><div class="pic"><img alt=""><em></em></div><h2></h2><p></p><div class="live"></div><div class="dots"></div>
      <div class="row"><button data-do="prev" class="main" data-icon="prev" aria-label="Card Before"></button><button data-do="back" data-icon="back">Back</button><button data-do="next" class="main" data-icon="next" aria-label="Next Card"></button></div></div></div>`;
  document.body.appendChild(el); let page = null, from = null, list = [], i = 0, was = '', S = null;
  function show() {
    el.hidden = !page; if (page) document.body.dataset.view = 'menu'; else if (document.body.dataset.view === 'menu') delete document.body.dataset.view; if (!page) return; $('.home').hidden = page !== 'home'; $('.help').hidden = page !== 'help';
    if (page === 'help') { const k = list[i], img = $('img'); img.src = picture(k.id).src; $('em').textContent = k.tag; $('em').className = k.done ? 'done' : ''; $('h2').textContent = k.title; $('.help p').textContent = k.text; $('.help .live').innerHTML = liveHTML(k.live); $('.help').classList.toggle('now', !!k.live); $('.dots').innerHTML = list.length > 1 ? list.map((_, n) => `<i${n === i ? ' class="on"' : ''}></i>`).join('') : ''; for (const d of ['prev', 'next']) $(`[data-do=${d}]`).hidden = list.length < 2; }
    else if (S) {
      $('.who b').textContent = S.name; $('.who .gem').hidden = S.crystals === undefined; $('.who .gem span').textContent = S.crystals; $('.day').textContent = S.day; $('.bar').style.setProperty('--p', S.p); $('.home .live').innerHTML = liveHTML(S.live); $('[data-do=sound]').textContent = S.muted ? 'Sound Off' : 'Sound On'; $('[data-do=sound]').className = S.muted ? 'off' : ''; $('[data-do=sound]').dataset.icon = S.muted ? 'mute' : 'sound';
      $('ul').innerHTML = S.tasks.map(([s, done, n, of]) => `<li${done ? ' class="done"' : ''}>${s}${done ? '' : pips(n, of)}</li>`).join('');
    }
  }
  const turn = (d) => { i = (i + d + list.length) % list.length; show(); };
  const DO = { play: () => api.close(), help: () => api.open('help', 'home'), sound: onSound, leave: () => { api.close(); onLeave(); }, back: () => (from ? api.open(from) : api.close()), prev: () => turn(-1), next: () => turn(1) };
  el.addEventListener('click', (e) => { if (e.target === el) return api.close(); const b = e.target.closest('button'); if (b) { if (b.dataset.do !== 'sound') snd.play('button', { vol: 0.5 }); DO[b.dataset.do](); } });
  let x0 = null; el.addEventListener('pointerdown', (e) => { x0 = page === 'help' ? e.clientX : null; }); el.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 60 && list.length > 1) turn(e.clientX < x0 ? 1 : -1); x0 = null; }); // swipe through the cards
  addEventListener('keydown', (e) => { if (page === 'help' && list.length > 1 && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) turn(e.code === 'ArrowLeft' ? -1 : 1); });
  const api = {
    get page() { return page; }, get card() { return page === 'help' ? list[i].id : null; },
    open(p = 'home', back = null) { page = p; from = back; if (p === 'help') { list = cards(); i = 0; } show(); $(p === 'help' ? '[data-do=back]' : '.main').focus({ preventScroll: true }); $('.sheet').scrollTop = 0; }, close() { page = null; show(); },
    set(o) { const k = JSON.stringify(o); if (k === was) return; was = k; S = o; if (page === 'home') show(); },
  };
  return api;
}
