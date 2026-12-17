// Blossom Pond: Pocket Mode, and keeping the screen awake. A menu switch (prefs.pocket, OFF unless
// picked) for playing on a phone or iPad: when a session starts the screen fades to almost black and
// the garden stops drawing (saves battery), so you can sit with your eyes closed and breathe with the
// sound: a soft bowl on each breath in, the minute gong if it is on, and the bell at the end.
// Double tap the dark screen to pause. Never used in VR.
//
//   const pocket = createPocket({ onPause });  pocket.start()  pocket.stop()  pocket.active  pocket.left('4:32')
//   awake(true | false)  keeps the screen from sleeping during a session (Screen Wake Lock, where the browser has it)
//   breathPulse()  a gentle vibration on each breath in, where the browser allows it (Android phones;
//                  iPhone and iPad Safari don't let a page vibrate on a timer)

const CSS = `
#pocket { position: fixed; inset: 0; z-index: 8; background: #000; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 0 28px;
  color: rgba(255,214,228,.32); font: 600 18px Quicksand, system-ui, sans-serif; text-align: center; opacity: 0; transition: opacity 2.5s ease; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
#pocket.show { display: flex; }
#pocket.lit { opacity: 1; }
#pocket b { font-size: 22px; color: rgba(255,214,228,.42); }
#pocket .t { font-size: 28px; color: rgba(255,214,228,.22); font-variant-numeric: tabular-nums; }
#pocket .hint { position: absolute; bottom: max(24px, env(safe-area-inset-bottom)); font-size: 15px; color: rgba(255,214,228,.22); }
`;

export function createPocket({ onPause }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'pocket';
  el.innerHTML = '<b>Pocket Mode</b><div>Close Your Eyes And Breathe With The Sound</div><div class="t"></div><div class="hint">Double Tap To Pause</div>';
  document.body.appendChild(el);
  const t = el.querySelector('.t');
  let active = false, lastTap = 0;
  // one tap does nothing (a phone in a pocket or a lap gets bumped); two quick taps pause
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); const now = performance.now(); if (now - lastTap < 450) { lastTap = 0; onPause(); } else lastTap = now; });
  return {
    start() { if (active) return; active = true; el.classList.add('show'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('lit'))); },
    stop() { if (!active) return; active = false; el.classList.remove('show', 'lit'); },
    left(s) { if (active && t.textContent !== s) t.textContent = s; },
    get active() { return active; },
  };
}

// Screen Wake Lock: a 20 minute session must not let the phone lock itself (that would stop the sound)
let lock = null, want = false;
async function grab() { try { if (want && !lock && navigator.wakeLock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { lock = null; } }
document.addEventListener('visibilitychange', grab); // the browser drops it when you switch away; take it back on return
export function awake(on) { want = on; if (on) grab(); else if (lock) { lock.release().catch(() => {}); lock = null; } }

export function breathPulse() { try { navigator.vibrate?.(40); } catch (e) {} }
