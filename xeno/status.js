// Xeno: the small card at the top left of a screen. Three parts: growing (one piece per day, the next size's shape at the end),
// crystals, and the Mission he is on. After a while with nothing new only the name and the crystals stay. The headset has the same on panel.js.
//   const status = createStatus({ el, onMission })   el: the empty card in index.html;  onMission: he tapped the Mission
//   status.set({ name, day, grow, crystals, mission })   as often as you like. Something new opens the card.
//     grow: from growth() in help.js, or null when Xeno is full grown;  mission: from missionLive() in help.js, or null
//   status.wake()   open it;   status.update(dt)   closes it when it has been quiet;   status.open
import { liveHTML, growHTML } from './menu.js';

const CALM = 7; // seconds without anything new before it gets small
export function createStatus({ el, onMission }) {
  el.innerHTML = `<button class="top"><span id="who"></span><span class="gem"><i></i><span id="gems">0</span></span></button><div class="fold"><div><div class="days"><span class="day"></span><div class="grow"></div></div><button class="live"></button></div></div>`;
  const $ = (s) => el.querySelector(s), gem = $('.gem'), was = {}; let left = 0, open = false;
  const show = (on) => { open = on; el.classList.toggle('small', !on); $('.top').setAttribute('aria-expanded', on); $('.fold').inert = !on; };
  const wake = () => { left = CALM; if (!open) show(true); };
  const put = (key, html, box) => { if (was[key] === html) return false; was[key] = html; box.innerHTML = html; return true; };
  $('.top').onclick = () => { if (open) { left = 0; show(false); } else wake(); }; $('.live').onclick = () => { wake(); onMission(); }; show(false);
  return {
    wake, get open() { return open; },
    set(o) {
      const first = was.gems === undefined, more = put('gems', String(o.crystals), $('#gems')); if (more && !first) { gem.classList.remove('got'); void gem.offsetWidth; gem.classList.add('got'); }
      const news = [put('who', o.name, $('#who')), put('day', o.day, $('.day')), put('grow', growHTML(o.grow), $('.grow')), put('live', liveHTML(o.mission), $('.live')), more]; if (news.includes(true)) wake();
    },
    update(dt) { if (open && (left -= dt) <= 0) show(false); },
  };
}
