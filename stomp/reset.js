// KAIJU STOMP menu extras: a Sandbox Mode button and Reset Progress.
//  - Sandbox Mode reloads the page with ?sb=1 (nothing attacks, every power on tap, nothing is saved).
//    In sandbox the same button reads Leave Sandbox and goes back to the normal game.
//  - Reset Progress sits at the bottom of Advanced Info and asks twice before it clears anything.
//    save.js copies the old save to 'kaiju:backup' first, so a mistake can be undone by hand.
import { Save } from './save.js';

export function initMenuExtras({ sandbox }) {
  const main = document.querySelector('#menu .panel'), help = main.querySelector('details.help');

  // Sandbox button: in the menu flow, under the Trophy Room pill
  const sb = document.createElement('button');
  sb.type = 'button'; sb.className = 'sandbox-pill' + (sandbox ? ' on' : '');
  sb.innerHTML = sandbox ? '◀ Leave Sandbox <em>Back to the real game</em>' : '🧪 Sandbox Mode <em>Nothing attacks. Every power. Just smash!</em>';
  sb.onclick = () => {
    const q = new URLSearchParams(location.search);
    if (sandbox) q.delete('sb'); else q.set('sb', '1');
    const s = q.toString();
    location.href = location.pathname + (s ? '?' + s : '');
  };
  main.insertBefore(sb, help);

  // Reset Progress: last thing in Advanced Info, with a confirm step
  const adv = help.querySelector('details.adv');
  const box = document.createElement('div'); box.className = 'reset-box';
  const ask = () => {
    box.innerHTML = '<button type="button" class="reset-btn" data-r="ask">🗑️ Reset Progress</button>';
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r === 'ask') {
      box.innerHTML = `<div class="reset-q">Erase your monster level, trophies and city, and start over from the very beginning?</div>
        <button type="button" class="reset-btn keep" data-r="keep">Keep My Stuff</button><button type="button" class="reset-btn yes" data-r="yes">Yes, Reset</button>`;
    } else if (b.dataset.r === 'keep') ask();
    else if (b.dataset.r === 'yes') {
      Save.resetProgress();
      const q = new URLSearchParams(location.search); q.delete('sb'); const s = q.toString();
      location.href = location.pathname + (s ? '?' + s : '');
    }
  });
  ask();
  (adv || help).appendChild(box);
}
