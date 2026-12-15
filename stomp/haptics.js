// Kaiju Stomp: controller rumble (haptics) for the Quest Touch controllers.
//
// One place that owns every buzz, so the feel stays consistent:
//  - pulse(h, strength, ms): one buzz on one hand. A weak tick never cuts off a stronger rumble that is still playing.
//  - all(strength, ms): both hands.
//  - play(name, scale): a named pattern (a short list of [delay, strength, ms] pulses on both hands).
//  - hold(key, strength, style): a steady rumble while you keep calling it every frame (breath); stops by itself.
//  - update(): runs patterns and holds; call once per frame (uses wall-clock time, so slow-mo never slows your hands).
// Never moves the camera (VR comfort): rumble is how big moments are felt.
// ?rumble=0 turns it off, ?rumble=0.5 makes it gentler.

const PATTERNS = {
  // [delay s, strength 0..1, ms]
  topple:   [[0, 0.75, 140], [0.18, 0.5, 120], [0.4, 0.3, 120]],
  down:     [[0, 0.9, 180], [0.22, 0.45, 140]],
  tower:    [[0, 1, 320], [0.35, 0.85, 160], [0.6, 0.7, 160], [0.9, 0.5, 160], [1.25, 0.32, 200], [1.7, 0.18, 220]],
  pound:    [[0, 1, 220], [0.26, 0.55, 120], [0.45, 0.3, 120]],
  roar:     [[0, 0.3, 90], [0.08, 0.45, 90], [0.16, 0.6, 90], [0.24, 0.75, 120], [0.36, 0.6, 140], [0.5, 0.4, 160]],
  levelup:  [[0, 0.5, 80], [0.12, 0.75, 80], [0.24, 1, 260], [0.6, 0.4, 90], [0.75, 0.4, 90]],
  win:      [[0, 0.6, 90], [0.15, 0.6, 90], [0.3, 1, 300], [0.8, 0.5, 120], [1.0, 0.5, 120]],
  grow:     [[0, 0.2, 100], [0.1, 0.35, 100], [0.2, 0.5, 100], [0.3, 0.65, 100], [0.4, 0.8, 160]],
  power:    [[0, 0.7, 90], [0.14, 0.9, 110]],
  heal:     [[0, 0.4, 90], [0.16, 0.6, 120]],
  switch:   [[0, 0.4, 70], [0.1, 0.7, 140]],
  ko:       [[0, 1, 300], [0.4, 0.6, 200], [0.8, 0.3, 300]],
  bossKO:   [[0, 1, 350], [0.45, 0.8, 200], [0.75, 0.6, 200], [1.1, 0.4, 250]],
  wobble:   [[0.07, 0.4, 40], [0.19, 0.3, 40], [0.31, 0.2, 40], [0.43, 0.12, 40]], // the building jiggling after a punch
  creak:    [[0, 0.25, 120], [0.14, 0.35, 120], [0.28, 0.5, 120], [0.42, 0.7, 160]], // a tower leaning, about to go
  outBreath:[[0, 0.35, 60], [0.12, 0.2, 60]],
  breathReady: [[0, 0.25, 40], [0.08, 0.35, 50]],
};

export function createHaptics(hands) {
  const q = new URLSearchParams(location.search).get('rumble');
  let gain = q == null ? 1 : Math.max(0, Math.min(1, parseFloat(q) || 0));
  const busy = new Map();   // hand -> { until (ms), level }
  const queue = [];         // { t, hand|null, strength, ms }
  const holds = new Map();  // key -> { strength, style, ttl, next }
  let clock = performance.now() / 1000; // wall-clock seconds, so patterns keep their rhythm even when frames drop

  function actuate(h, strength, ms) {
    const gp = h && h.src && h.src.gamepad;
    if (!gp) return;
    try {
      const a = gp.hapticActuators && gp.hapticActuators[0];
      if (a && a.pulse) { a.pulse(strength, ms); return; }
      const v = gp.vibrationActuator;
      if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
    } catch (e) { /* some browsers throw while the session is ending */ }
  }

  function pulse(h, strength, ms, force = false) {
    if (!h || gain <= 0) return;
    strength = Math.max(0, Math.min(1, strength * gain)); ms = Math.max(8, Math.min(2000, ms));
    if (strength < 0.02) return;
    const now = performance.now(), b = busy.get(h);
    // a small tick must not cut short a bigger rumble that is still going
    if (!force && b && now < b.until && b.level > strength + 0.05) return;
    busy.set(h, { until: now + ms, level: strength });
    actuate(h, strength, ms);
  }
  const all = (strength, ms) => { for (const h of hands) pulse(h, strength, ms); };

  function play(name, scale = 1, hand = null) {
    clock = performance.now() / 1000;
    const p = PATTERNS[name]; if (!p || gain <= 0) return;
    for (const [d, s, ms] of p) {
      if (d <= 0) { if (hand) pulse(hand, s * scale, ms); else all(s * scale, ms); }
      else queue.push({ t: clock + d, hand, strength: s * scale, ms });
    }
  }

  // steady rumble while you keep calling it (breath). style: 'crackle' (fire), 'hum' (laser), 'hiss' (ice)
  function hold(key, strength, style = 'hum') {
    const h = holds.get(key);
    if (h) { h.strength = strength; h.style = style; h.ttl = 0.12; }
    else holds.set(key, { strength, style, ttl: 0.12, next: 0, ph: 0 });
  }

  function update() {
    const now = performance.now() / 1000, rdt = Math.min(0.1, now - clock); clock = now;
    for (let i = 0; i < queue.length; i++) { // in order, so a pattern's beats land in sequence
      const e = queue[i];
      if (clock < e.t) continue;
      if (e.hand) pulse(e.hand, e.strength, e.ms); else all(e.strength, e.ms);
      queue.splice(i--, 1);
    }
    for (const [key, h] of holds) {
      h.ttl -= rdt; h.next -= rdt; h.ph += rdt;
      if (h.ttl <= 0) { holds.delete(key); continue; }
      if (h.next > 0) continue;
      h.next = 0.05; // re-issued a bit before it runs out, so it feels continuous
      let s = h.strength;
      if (h.style === 'crackle') s *= 0.6 + Math.random() * 0.6;          // fire: uneven, crackly
      else if (h.style === 'hum') s *= 0.9 + Math.sin(h.ph * 40) * 0.1;   // laser: smooth, steady
      else if (h.style === 'hiss') s *= 0.75 + Math.sin(h.ph * 9) * 0.25; // ice: soft waves
      all(s, 70);
    }
  }

  function stop() { queue.length = 0; holds.clear(); busy.clear(); for (const h of hands) actuate(h, 0, 1); }

  return {
    pulse, all, play, hold, update, stop,
    get gain() { return gain; }, set gain(v) { gain = Math.max(0, Math.min(1, v)); },
    patterns: PATTERNS,
  };
}
