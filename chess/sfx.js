// Chess Quest: small sounds, all made in the browser (wooden pieces, coins, chimes). Old Tock's voice is in voice.js.
export function createSfx() {
  let ctx = null, out = null, noise = null;
  const tone = (f, t, len, vol, type = 'sine', to = f) => { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + len); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, s + len); o.connect(g).connect(out); o.start(s); o.stop(s + len + 0.02); };
  const knock = (f, t, len, vol, q = 3) => { if (!ctx) return; const b = ctx.createBufferSource(), k = ctx.createBiquadFilter(), g = ctx.createGain(), s = ctx.currentTime + t; b.buffer = noise; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + len); b.connect(k).connect(g).connect(out); b.start(s); b.stop(s + len); };
  return {
    get ctx() { return ctx; }, // hall sounds share it (ambience.js)
    get kit() { return ctx && { ctx, out, noise }; }, // what voice.js makes his voice with
    start() { // from a tap or click
      if (ctx) { ctx.resume?.(); return; }
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      out = ctx.createGain(); out.gain.value = 0.6; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },
    pick() { knock(1500, 0, 0.05, 0.25); tone(420, 0, 0.05, 0.05, 'triangle'); },
    place() { knock(420, 0, 0.09, 0.9, 2); tone(170, 0, 0.09, 0.35, 'triangle', 110); },
    take() { knock(700, 0, 0.07, 0.8); knock(380, 0.06, 0.1, 0.9, 2); tone(150, 0.06, 0.1, 0.35, 'triangle', 100); },
    coin(n = 0) { const f = 990 * 2 ** (n * 2 / 12); tone(f, 0, 0.09, 0.16, 'square'); tone(f * 1.335, 0.07, 0.28, 0.14, 'square'); },
    no() { tone(210, 0, 0.12, 0.16, 'triangle', 180); tone(165, 0.12, 0.18, 0.16, 'triangle', 140); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.4, 0.14, 'triangle')); },
    tick() { knock(2400, 0, 0.03, 0.4, 5); tone(880, 0, 0.04, 0.05, 'triangle'); },
    drum() { knock(620 + Math.random() * 160, 0, 0.035, 0.16, 3); tone(240, 0, 0.03, 0.03, 'triangle', 190); }, // one of his fingers on the table
    slap() { knock(300, 0, 0.12, 0.6, 1.5); tone(120, 0, 0.12, 0.25, 'triangle', 80); },
    bell() { [[1, 1.5, 0.2], [2.76, 0.7, 0.09], [5.4, 0.3, 0.05]].forEach(([k, len, vol]) => tone(1320 * k, 0, len, vol)); knock(3200, 0, 0.02, 0.4, 4); }, // the brass bell on the table (colors.js)
    click() { tone(660, 0, 0.05, 0.1, 'triangle'); },
  };
}
