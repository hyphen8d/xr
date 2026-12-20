// Blossom Pond: Eyes Closed (a menu switch, Matthew 2026-12-20). During a session a soft chime marks each
// breath in (two notes going up), breath out (two going down) and hold (audio.js snd.cue), so you can
// follow with your eyes shut. On a phone or iPad the screen also fades almost to black once the breathing
// starts, and the garden draws less often under it (cooler, kinder to the battery). Tap the dark screen to
// peek: the timer and Pause come back for a few seconds, then it fades again. In VR only the chimes play.
//
//   const eyes = createEyes();   eyes.set(true | false)  fade the screen down or back up
//   eyes.dark   true once the screen has fully faded (main.js then draws one frame in four)
export function createEyes() {
  const el = document.createElement('div'); el.id = 'dim';
  el.style.cssText = 'position:fixed;inset:0;z-index:4;background:#05030a;opacity:0;pointer-events:none;-webkit-tap-highlight-color:transparent';
  document.body.appendChild(el);
  let on = false, peekT = null, darkAt = Infinity;
  function fade(v, secs) {
    el.style.transition = `opacity ${secs}s ease`; el.style.opacity = v ? '0.94' : '0'; el.style.pointerEvents = v ? 'auto' : 'none';
    darkAt = v ? performance.now() + secs * 1000 : Infinity;
  }
  // a tap on the dark screen: a peek at the timer and Pause (the tap never reaches the garden behind)
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); if (!on) return;
    fade(false, 0.4); clearTimeout(peekT); peekT = setTimeout(() => { if (on) fade(true, 3); }, 6000);
  });
  return {
    set(v) { if (v === on) return; on = v; clearTimeout(peekT); fade(v, v ? 4 : 0.6); },
    get dark() { return performance.now() > darkAt; },
  };
}
