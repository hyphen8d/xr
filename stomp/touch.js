// KAIJU STOMP: touch controls for iPad / tablets / phones (no WebXR needed).
// Self-contained: builds its own buttons and styles. main.js talks to it through
// Touch.init(hooks), Touch.show(on), Touch.move(), Touch.breath and Touch.active.
//
//   Left thumb:  floating joystick to stomp around.
//   Right thumb: drag anywhere to look / turn. Quick tap = smash.
//   Buttons:     SMASH (hold to keep punching), BREATH (hold, with meter),
//                ROAR, POUND, SWITCH monster, GRAB (hold to pick up a car, let go to throw), pause.

const params = new URLSearchParams(location.search);
const forced = params.get('touch');
const detected = (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) || /iPad|iPhone|Android/.test(navigator.userAgent);

let JOY_R = 64;            // px the knob can travel (smaller on a phone held sideways)
const LOOK_SPEED = 0.006;  // radians per px dragged
const TAP_MS = 230, TAP_PX = 14;

let hooks = null, root = null, shown = false;
const moveVec = [0, 0];
let joyId = null, joyX = 0, joyY = 0;
const looks = new Map(); // pointerId -> { x, y, t0, moved }
let punchSide = 0, smashHeld = false, smashT = 0;

const CSS = `
#pause { z-index: 2; }
#touch { position: fixed; inset: 0; z-index: 1; display: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
#touch .joy { position: absolute; width: ${JOY_R * 2 + 40}px; height: ${JOY_R * 2 + 40}px; margin: ${-(JOY_R + 20)}px 0 0 ${-(JOY_R + 20)}px; border-radius: 50%;
  background: rgba(255,248,232,.28); border: 6px solid rgba(34,34,34,.55); pointer-events: none; transition: opacity .2s; }
#touch .joy.idle { opacity: .55; }
#touch .knob { position: absolute; left: 50%; top: 50%; width: 76px; height: 76px; margin: -38px 0 0 -38px; border-radius: 50%; background: #ffd166; border: 6px solid #222; box-shadow: 0 5px 0 #222; }
#touch .joyhint { position: absolute; left: 0; right: 0; top: 100%; margin-top: 8px; text-align: center; font: 400 18px "Lilita One", system-ui, sans-serif; color: #fff; text-shadow: 0 2px 0 #222, 0 0 6px #222; letter-spacing: 1px; }
#touch .tb { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 6px solid #222; border-radius: 50%;
  box-shadow: 0 7px 0 #222; color: #222; font: 400 17px "Lilita One", system-ui, sans-serif; letter-spacing: 1px; line-height: 1; transition: transform .08s, box-shadow .08s; }
#touch .tb span { font-size: 1.9em; line-height: 1.05; font-family: system-ui, sans-serif; }
#touch .tb.down { transform: translateY(5px); box-shadow: 0 2px 0 #222; filter: brightness(1.1); }
#touch .tb.off { filter: grayscale(.8) brightness(.85); }
#touch .smash { width: 132px; height: 132px; right: 28px; bottom: 30px; background: #ff7b6b; font-size: 21px; }
#touch .breath { width: 112px; height: 112px; right: 176px; bottom: 22px; background: #ea80fc; }
#touch .breath .ring { position: absolute; inset: -16px; border-radius: 50%; z-index: -1; border: 4px solid #222;
  background: conic-gradient(var(--c, #d500f9) calc(var(--p, 1) * 360deg), rgba(255,255,255,.55) 0); }
#touch .breath .count { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; font-size: 44px; color: #fff; -webkit-text-stroke: 3px #222; paint-order: stroke fill; }
#touch .breath.off .count { display: flex; }
#touch .breath.off span, #touch .breath.off b { visibility: hidden; }
#touch .roar { width: 92px; height: 92px; right: 40px; bottom: 186px; background: #7ee081; font-size: 15px; }
#touch .pound { width: 92px; height: 92px; right: 150px; bottom: 160px; background: #ffd166; font-size: 15px; }
#touch .swap { width: 82px; height: 82px; right: 248px; bottom: 150px; background: #8ecae6; font-size: 14px; }
#touch .grab { width: 96px; height: 96px; right: 318px; bottom: 26px; background: #ffb74d; font-size: 15px; }
#touch .tb.pause { width: 64px; height: 64px; right: 18px; top: 16px; bottom: auto; background: #fff8e8; border-width: 5px; box-shadow: 0 5px 0 #222; }
#touch .tb.pause span { font-size: 26px; }
#touch .flash { position: absolute; width: 90px; height: 90px; margin: -45px 0 0 -45px; border-radius: 50%; border: 6px solid #fff; pointer-events: none; animation: tflash .3s ease-out forwards; }
@keyframes tflash { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.2); opacity: 0; } }
@media (max-height: 560px) {
  #touch .smash { width: 108px; height: 108px; right: 20px; bottom: 18px; }
  #touch .breath { width: 92px; height: 92px; right: 144px; bottom: 14px; }
  #touch .roar { width: 76px; height: 76px; right: 30px; bottom: 148px; }
  #touch .pound { width: 76px; height: 76px; right: 122px; bottom: 130px; }
  #touch .swap { width: 68px; height: 68px; right: 206px; bottom: 120px; }
  #touch .grab { width: 80px; height: 80px; right: 256px; bottom: 16px; }
  #touch .tb { font-size: 13px; }
}
/* iPad (both ways round): bigger buttons spread a little wider for bigger hands-and-screen, clear of the home bar. */
@media (min-width: 700px) and (min-height: 700px) {
  #touch .tb { font-size: 19px; border-width: 7px; box-shadow: 0 8px 0 #222; }
  #touch .tb.down { transform: translateY(6px); box-shadow: 0 2px 0 #222; }
  #touch .smash { width: 156px; height: 156px; right: calc(32px + var(--sr, 0px)); bottom: calc(30px + var(--sb, 0px)); font-size: 24px; }
  #touch .breath { width: 128px; height: 128px; right: calc(212px + var(--sr, 0px)); bottom: calc(24px + var(--sb, 0px)); }
  #touch .breath .ring { inset: -18px; }
  #touch .breath .count { font-size: 52px; }
  #touch .grab { width: 108px; height: 108px; right: calc(372px + var(--sr, 0px)); bottom: calc(28px + var(--sb, 0px)); }
  #touch .roar { width: 106px; height: 106px; right: calc(46px + var(--sr, 0px)); bottom: calc(216px + var(--sb, 0px)); }
  #touch .pound { width: 106px; height: 106px; right: calc(176px + var(--sr, 0px)); bottom: calc(190px + var(--sb, 0px)); }
  #touch .swap { width: 94px; height: 94px; right: calc(298px + var(--sr, 0px)); bottom: calc(176px + var(--sb, 0px)); }
  #touch .tb.pause { width: 76px; height: 76px; right: calc(22px + var(--sr, 0px)); top: calc(20px + var(--st, 0px)); }
  #touch .tb.pause span { font-size: 32px; }
  #touch .knob { width: 92px; height: 92px; margin: -46px 0 0 -46px; }
  #touch .joyhint { font-size: 22px; }
}
/* A phone (either way up): smaller buttons hugging the bottom right corner (clear of the notch and home bar), so the city stays in view. */
@media (max-height: 500px), (max-width: 500px) {
  #touch .tb { border-width: 4px; box-shadow: 0 4px 0 #222; font-size: 11px; }
  #touch .tb span { font-size: 1.7em; }
  #touch .tb.down { transform: translateY(3px); box-shadow: 0 1px 0 #222; }
  #touch .smash { width: 88px; height: 88px; right: calc(12px + var(--sr, 0px)); bottom: calc(10px + var(--sb, 0px)); font-size: 14px; }
  #touch .breath { width: 70px; height: 70px; right: calc(116px + var(--sr, 0px)); bottom: calc(8px + var(--sb, 0px)); }
  #touch .breath .ring { inset: -10px; border-width: 3px; }
  #touch .breath .count { font-size: 30px; }
  #touch .grab { width: 60px; height: 60px; right: calc(204px + var(--sr, 0px)); bottom: calc(6px + var(--sb, 0px)); }
  #touch .roar { width: 58px; height: 58px; right: calc(26px + var(--sr, 0px)); bottom: calc(112px + var(--sb, 0px)); }
  #touch .pound { width: 58px; height: 58px; right: calc(100px + var(--sr, 0px)); bottom: calc(96px + var(--sb, 0px)); }
  #touch .swap { width: 54px; height: 54px; right: calc(28px + var(--sr, 0px)); bottom: calc(182px + var(--sb, 0px)); font-size: 10px; letter-spacing: 0; }
  #touch .tb.pause { width: 46px; height: 46px; right: calc(10px + var(--sr, 0px)); top: calc(8px + var(--st, 0px)); border-width: 4px; box-shadow: 0 3px 0 #222; }
  #touch .tb.pause span { font-size: 20px; }
  #touch .joy { border-width: 4px; }
  #touch .knob { width: 54px; height: 54px; margin: -27px 0 0 -27px; border-width: 4px; box-shadow: 0 3px 0 #222; }
  #touch .joyhint { font-size: 13px; margin-top: 4px; }
}
#turn { position: fixed; inset: 0; z-index: 3; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 24px; text-align: center;
  background: rgba(20,12,70,.82); color: #fff; font: 400 30px/1.15 "Lilita One", system-ui, sans-serif; letter-spacing: 1px; }
#turn i { width: 64px; height: 108px; border: 8px solid #ffd23f; border-radius: 16px; animation: turn 2.2s ease-in-out infinite; }
@keyframes turn { 0%, 25% { transform: rotate(0); } 60%, 100% { transform: rotate(-90deg); } }
#turn button { font: inherit; font-size: 20px; color: #222; background: #fff8e8; border: 5px solid #222; border-radius: 999px; padding: 8px 20px; box-shadow: 0 5px 0 #222; }
`;

function btn(cls, emoji, label) {
  const b = document.createElement('div');
  b.className = 'tb ' + cls;
  b.innerHTML = `<span>${emoji}</span>${label ? `<b style="font-weight:400">${label}</b>` : ''}`;
  root.appendChild(b);
  return b;
}

// A button that reacts on finger down (not click) so it feels instant, and never leaks to the look zone.
function press(b, onDown, onUp) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    try { b.setPointerCapture(e.pointerId); } catch (_) {}
    b.classList.add('down');
    onDown?.(e);
  });
  const up = (e) => { e.stopPropagation(); if (!b.classList.contains('down')) return; b.classList.remove('down'); onUp?.(e); };
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('lostpointercapture', up);
}

let joy, knob, joyHint, inset, breathBtn, breathCount, breathEmoji, smashBtn;
function build() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'touch';
  document.body.appendChild(root);

  inset = document.createElement('div');   // reads the notch / home bar gaps in px
  inset.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:0 0 var(--sb,0px) var(--sl,0px)';
  root.appendChild(inset);
  joy = document.createElement('div'); joy.className = 'joy idle';
  knob = document.createElement('div'); knob.className = 'knob';
  joyHint = document.createElement('div'); joyHint.className = 'joyhint'; joyHint.textContent = 'WALK';
  joy.append(knob, joyHint); root.appendChild(joy);
  idleJoy();

  smashBtn = btn('smash', '👊', 'SMASH');
  press(smashBtn, () => { smashHeld = true; smashT = 0; punch(); }, () => { smashHeld = false; });

  breathBtn = btn('breath', '🔥', 'BREATH');
  breathEmoji = breathBtn.querySelector('span');
  const ring = document.createElement('div'); ring.className = 'ring'; breathBtn.appendChild(ring);
  breathCount = document.createElement('div'); breathCount.className = 'count'; breathBtn.appendChild(breathCount);
  press(breathBtn, () => { Touch.breath = true; }, () => { Touch.breath = false; });

  press(btn('roar', '🦖', 'ROAR'), () => hooks.roar());
  press(btn('pound', '💥', 'POUND'), () => hooks.pound());
  press(btn('swap', '🔄', 'SWITCH'), () => hooks.switchMonster());
  press(btn('grab', '✊', 'GRAB'), () => { Touch.grab = true; }, () => { Touch.grab = false; });
  press(btn('pause', '⏸', ''), null, () => hooks.pause());

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  // Stop Safari's pinch zoom / double-tap zoom / long-press menus while playing.
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) root.addEventListener(ev, (e) => e.preventDefault());
  root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  addEventListener('resize', () => { if (joyId === null) idleJoy(); });

  turnCard = document.createElement('div'); turnCard.id = 'turn';
  turnCard.innerHTML = '<i></i><div>Turn your phone sideways to stomp!</div><button type="button">Keep It Upright</button>';
  turnCard.querySelector('button').addEventListener('click', () => { upright = true; showTurn(); });
  document.body.appendChild(turnCard);
  addEventListener('resize', showTurn);

  requestAnimationFrame(tick);
}

// a phone held upright: ask for sideways, and hold the game still until it turns (or they say no)
let turnCard = null, upright = false;
function showTurn() {
  Touch.held = shown && !upright && innerWidth <= 500 && innerHeight > innerWidth;
  if (turnCard) turnCard.style.display = Touch.held ? 'flex' : 'none';
}

const small = () => innerHeight <= 500 || innerWidth <= 500;  // a phone, either way up
const big = () => innerWidth >= 700 && innerHeight >= 700;   // iPad-sized

function sizeJoy() {
  JOY_R = small() ? 44 : big() ? 80 : 64;
  const d = JOY_R * 2 + (small() ? 24 : 40);
  joy.style.width = joy.style.height = d + 'px'; joy.style.margin = `${-d / 2}px 0 0 ${-d / 2}px`;
}

function idleJoy() {
  sizeJoy();
  if (innerHeight <= 500) {   // phone sideways: rest low in the corner, just inside the notch, under the goals
    const cs = getComputedStyle(inset);
    joyX = (parseFloat(cs.paddingLeft) || 0) + 84; joyY = innerHeight - (parseFloat(cs.paddingBottom) || 0) - 76;
  } else if (small()) {      // phone upright: above the buttons, so nothing sits on the stick
    joyX = 76; joyY = innerHeight - (parseFloat(getComputedStyle(inset).paddingBottom) || 0) - 190;
  } else if (big()) {        // iPad: rests in the bottom left corner, above the home bar
    const cs = getComputedStyle(inset);
    joyX = (parseFloat(cs.paddingLeft) || 0) + 150; joyY = innerHeight - (parseFloat(cs.paddingBottom) || 0) - 160;
  } else { joyX = Math.max(130, innerWidth * 0.13); joyY = innerHeight - Math.max(130, innerHeight * 0.2); }
  joy.style.left = joyX + 'px'; joy.style.top = joyY + 'px';
  knob.style.transform = '';
  joy.classList.add('idle');
}

function punch() {
  hooks.punch(punchSide ? 'left' : 'right');
  punchSide ^= 1;
}

function flash(x, y) {
  const f = document.createElement('div'); f.className = 'flash';
  f.style.left = x + 'px'; f.style.top = y + 'px';
  root.appendChild(f); setTimeout(() => f.remove(), 320);
}

function onDown(e) {
  e.preventDefault();
  try { root.setPointerCapture(e.pointerId); } catch (_) {}
  // Left side of the screen: the walk stick appears under your thumb.
  // On an iPad only the bottom left corner is the stick, so dragging anywhere else turns and looks.
  const stickZone = big() ? e.clientX < Math.min(innerWidth * 0.4, 420) && e.clientY > innerHeight * 0.45 : e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3;
  if (joyId === null && stickZone) {
    joyId = e.pointerId; joyX = e.clientX; joyY = e.clientY;
    joy.style.left = joyX + 'px'; joy.style.top = joyY + 'px';
    joy.classList.remove('idle'); joyHint.style.display = 'none';
    moveVec[0] = moveVec[1] = 0;
    return;
  }
  looks.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
}

function onMove(e) {
  if (e.pointerId === joyId) {
    let dx = e.clientX - joyX, dy = e.clientY - joyY;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(d, JOY_R) / JOY_R;
    const k = m < 0.12 ? 0 : (m - 0.12) / 0.88 / Math.max(m, 1e-6); // small dead zone
    moveVec[0] = dx / JOY_R * k; moveVec[1] = dy / JOY_R * k;
    return;
  }
  const l = looks.get(e.pointerId);
  if (!l) return;
  hooks.look((e.clientX - l.x) * LOOK_SPEED, (e.clientY - l.y) * LOOK_SPEED);
  l.x = e.clientX; l.y = e.clientY;
}

function onUp(e) {
  if (e.pointerId === joyId) { joyId = null; moveVec[0] = moveVec[1] = 0; idleJoy(); return; }
  const l = looks.get(e.pointerId);
  if (!l) return;
  looks.delete(e.pointerId);
  if (performance.now() - l.t0 < TAP_MS && Math.hypot(e.clientX - l.x0, e.clientY - l.y0) < TAP_PX) { punch(); flash(e.clientX, e.clientY); }
}

let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (!shown || !hooks) return;
  if (smashHeld) { smashT += dt; if (smashT > 0.3) { smashT = 0; punch(); } }
  const s = hooks.state();
  const off = s.overheat > 0;
  breathBtn.classList.toggle('off', off);
  breathCount.textContent = off ? Math.ceil(s.overheat) : '';
  breathBtn.style.setProperty('--p', off ? (1 - s.overheat / s.cooldown).toFixed(3) : (s.superOn ? 1 : s.energy).toFixed(3));
  breathBtn.style.setProperty('--c', off ? '#9e9e9e' : s.superOn ? '#ffea00' : s.color);
  if (breathEmoji.textContent !== s.emoji) breathEmoji.textContent = s.emoji;
}

export const Touch = {
  active: forced === '1' || (forced !== '0' && detected),
  breath: false,
  grab: false,
  held: false, // true while the turn-your-phone card is up: main.js pauses
  init(h) {
    hooks = h;
    if (!Touch.active) {
      // A touchscreen laptop or a tablet we didn't spot: switch over on the first real touch.
      addEventListener('touchstart', () => { if (Touch.active) return; Touch.active = true; hooks.onActivate?.(); }, { once: true, passive: true });
    }
  },
  show(on) {
    if (on && !root) build();
    shown = !!on;
    if (root) root.style.display = shown ? 'block' : 'none';
    if (!shown) { Touch.breath = false; Touch.grab = false; smashHeld = false; joyId = null; looks.clear(); moveVec[0] = moveVec[1] = 0; if (root) idleJoy(); }
    showTurn();
  },
  move() { return shown && (moveVec[0] || moveVec[1]) ? moveVec : null; },
};
