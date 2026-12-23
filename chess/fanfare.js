// Chess With Old Tock: the sounds of the celebrations (celebrate.js), made in the browser. Each comes from its own place in the
// hall. They use the game's own volume, not the hall's, so a win is heard even with the clocks turned down.
//   const fan = createFanfare({ sfx });   fan.clocks(places)   fan.cuckoo(p)   fan.fire(p)   fan.boom(p)   fan.clank(p)   fan.topple()   fan.shine()   fan.tune()
export function createFanfare({ sfx }) {
  const kit = () => { const k = sfx.kit; return k?.ctx.state === 'running' ? k : null; };
  function from(k, p, near = 3) { if (!p) return k.out; const n = k.ctx.createPanner(); n.panningModel = 'HRTF'; n.refDistance = near; n.rolloffFactor = 0.7; if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z); n.connect(k.out); return n; }
  function tone(k, to, type, f, s, len, vol, f2 = f, rise = 0.005) { const o = k.ctx.createOscillator(), g = k.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, s + len); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + rise); g.gain.exponentialRampToValueAtTime(0.0001, s + len); o.connect(g).connect(to); o.start(s); o.stop(s + len + 0.02); }
  function hiss(k, to, type, f, f2, s, len, vol, rise) { const n = k.ctx.createBufferSource(), b = k.ctx.createBiquadFilter(), g = k.ctx.createGain(); n.buffer = k.noise; n.loop = true; b.type = type; b.frequency.setValueAtTime(f, s); b.frequency.exponentialRampToValueAtTime(f2, s + len); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + rise); g.gain.exponentialRampToValueAtTime(0.0001, s + len); n.connect(b).connect(g).connect(to); n.start(s); n.stop(s + len + 0.02); }
  const bell = (k, to, f, s, vol, len) => { for (const [m, a, d] of [[0.5, 0.35, 1], [1, 1, 0.9], [1.19, 0.4, 0.6], [2, 0.5, 0.5], [2.74, 0.22, 0.3], [5.4, 0.08, 0.1]]) tone(k, to, 'sine', f * m, s, len * d, vol * a); };
  return {
    clocks(places, times = 3) { // all of them at once, each with its own note, so it rings like a tower
      const k = kit(); if (!k) return; const NOTE = [293.7, 370, 440, 587.3, 740, 880, 1174.7]; places.forEach((p, i) => { const to = from(k, p); for (let n = 0; n < times; n++) bell(k, to, NOTE[i % NOTE.length], k.ctx.currentTime + 0.02 + n * 0.95 + (i % 4) * 0.035, 0.17, 2.6); });
    },
    cuckoo(p, times = 3) { const k = kit(); if (!k) return; const to = from(k, p); for (let n = 0; n < times; n++) for (const [f, at, len] of [[784, 0, 0.2], [622, 0.27, 0.34]]) { const s = k.ctx.currentTime + n * 0.95 + at; tone(k, to, 'triangle', f, s, len, 0.4, f * 0.985, 0.03); tone(k, to, 'sine', f * 2, s, len * 0.8, 0.06, f * 2, 0.03); } },
    fire(p) { const k = kit(); if (k) hiss(k, from(k, p), 'lowpass', 300, 1100, k.ctx.currentTime, 1.6, 1.1, 0.35); },
    boom(p) { const k = kit(); if (!k) return; const to = from(k, p, 14), s = k.ctx.currentTime; hiss(k, to, 'lowpass', 420, 70, s, 0.9, 1.5, 0.01); tone(k, to, 'sine', 95, s, 0.5, 0.6, 42); for (let i = 0; i < 14; i++) hiss(k, to, 'bandpass', 3200, 2600, s + 0.35 + Math.random() * 0.9, 0.03, 0.25, 0.002); },
    clank(p) { const k = kit(); if (!k) return; const to = from(k, p, 1), s = k.ctx.currentTime; hiss(k, to, 'lowpass', 900, 160, s, 0.12, 1.3, 0.003); tone(k, to, 'sine', 150, s, 0.16, 0.7, 70); bell(k, to, 523, s, 0.2, 0.9); bell(k, to, 1318, s + 0.02, 0.07, 0.6); },
    topple(hit = 1) { const k = kit(); if (!k) return; const s = k.ctx.currentTime; hiss(k, k.out, 'bandpass', 520, 380, s, 0.1, 0.9 * hit, 0.002); tone(k, k.out, 'triangle', 165, s, 0.1, 0.35 * hit, 105); },
    roll(len) { const k = kit(); if (k) for (let i = 0; i < 9; i++) hiss(k, k.out, 'bandpass', 700, 600, k.ctx.currentTime + len * (i / 9) ** 1.4, 0.04, 0.22 * (1 - i / 10), 0.003); },
    shine() { const k = kit(); if (k) [1175, 1480, 1760, 2349, 2960].forEach((f, i) => tone(k, k.out, 'sine', f, k.ctx.currentTime + i * 0.055, 0.7, 0.09)); },
    tune() { const k = kit(); if (k) [[587, 0], [587, 0.14], [587, 0.28], [784, 0.44], [740, 0.72], [784, 0.86], [1175, 1.02]].forEach(([f, at]) => { const s = k.ctx.currentTime + at, len = at > 1 ? 1.4 : 0.3; for (const [m, v] of [[1, 0.17], [1.5, 0.06], [0.5, 0.1]]) tone(k, k.out, 'triangle', f * m, s, len, v, f * m, 0.012); }); },
  };
}
