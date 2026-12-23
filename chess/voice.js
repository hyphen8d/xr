// Chess Quest: how Old Tock talks. His words appear one at a time while he mumbles them, a sound for every syllable, and
// his jaw and head go with it. The sounds are made here from the letters, so a word always sounds the same.
// Questions rise at the end. His mood (tock.feeling) makes a warning lower and slower, and praise higher and quicker.
//   const voice = createVoice({ sfx, tock, reveal: (n) => ui.reveal(n) })
//   voice.say(text)   start ('' = stop)      voice.skip()   show the rest at once and stop talking      voice.update(now)   every frame, now in ms
import { Save } from './save.js';

const MOOD = { worry: { up: -4, slow: 1.15 }, happy: { up: 3, slow: 0.95 }, think: { up: -1, slow: 1.1 }, grump: { up: -5, slow: 1.12 } }, PLAIN = { up: 0, slow: 1 };
const VOWEL = { a: 0, e: 2, i: 4, o: -3, u: -5, y: 3 }; // how high each vowel sits, in semitones
const LONGEST = 4; // seconds: a long speech is squeezed to fit

// how many syllables, and their vowels: 'square' -> ['a'], 'castle' -> ['a', 'e'], 'e4' -> ['e', 'o']
function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, ''); return (w.replace(/([^aeiouyl])e$/, '$1').match(/[aeiouy]+|\d/g) || ['a']).map(s => VOWEL[s[0]] == null ? 'o' : s[0]);
}
// what he will do and when: words = [the second each word appears], beats = [{ t, up (semitones), v (vowel), hard, end }]
export function plan(text, mood = PLAIN, again = false) {
  const words = [], beats = [], pace = 0.112 * mood.slow * (again ? 0.7 : 1); let t = 0, from = 0;
  for (const w of text.split(' ')) {
    words.push(t); syllables(w).forEach((v, i) => { const hard = i === 0 && w.length > 3; if (!again || i === 0) beats.push({ t, v, hard, up: VOWEL[v] * 0.7 + (hard ? 2 : 0) + mood.up }); t += pace * (hard ? 1.15 : 0.95); });
    t += pace * 0.25; const stop = /[.!?]["')]*$/.test(w); if (/[,;:]$/.test(w)) t += pace * 1.2; if (!stop) continue;
    const line = beats.slice(from), n = line.length, ask = w.includes('?'); line.forEach((b, i) => { b.up += ask ? Math.max(0, 4 - (n - 1 - i)) * 2 - 1 : 2 - 5 * i / n; }); if (n) line[n - 1].end = ask ? '?' : '.'; from = beats.length; t += pace * 2.4;
  }
  const k = Math.min(1, LONGEST / t); return { words: words.map(x => x * k), beats: beats.map(b => ({ ...b, t: b.t * k })), end: (beats.at(-1)?.t || 0) * k + 0.15 };
}

// ---- the sounds. kit = { ctx, noise }, to = where the sound goes, s = when, b = a beat from plan()
const env = (kit, to, s, len, vol, rise = 0.006) => { const g = kit.ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + rise); g.gain.exponentialRampToValueAtTime(0.0001, s + len); g.connect(to); return g; };
const osc = (kit, to, type, s, len, ...f) => { const o = kit.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f[0], s); f.slice(1).forEach((x, i) => o.frequency.exponentialRampToValueAtTime(x, s + len * (i + 1) / (f.length - 1))); o.connect(to); o.start(s); o.stop(s + len + 0.02); return o; };
const band = (kit, to, f, q) => { const b = kit.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
const click = (kit, to, s, f, len, vol, q = 5) => { const n = kit.ctx.createBufferSource(); n.buffer = kit.noise; n.connect(band(kit, env(kit, to, s, len, vol, 0.002), f, q)); n.start(s); n.stop(s + len + 0.02); };
const hz = (base, up) => base * 2 ** (up / 12), MOUTH = { a: [730, 1150], e: [520, 1800], i: [320, 2250], o: [500, 900], u: [340, 780], y: [320, 2000] };
// one syllable. Matthew picked this voice from three: a gruff old machine, a buzz shaped by a mouth, with a ratchet in his throat
export function mumble(kit, to, s, b) {
  const f = hz(118, b.up * 0.6), len = b.hard ? 0.125 : 0.1, g = env(kit, to, s, len, b.hard ? 1.5 : 1.1, 0.014), [f1, f2] = MOUTH[b.v], throat = kit.ctx.createGain(), depth = kit.ctx.createGain(); throat.gain.value = 0.7; depth.gain.value = 0.3; osc(kit, depth, 'square', s, len, 46); depth.connect(throat.gain);
  for (const [fr, q] of [[f1, 5], [f2, 8]]) throat.connect(band(kit, g, fr, q)); osc(kit, throat, 'sawtooth', s, len, f * 1.06, f * (b.end === '?' ? 1.3 : 0.92)); click(kit, to, s, b.hard ? 2600 : 1700, 0.022, 0.4, 3);
}

export function createVoice({ sfx, tock, reveal }) {
  let line = null, out = null, on = Save.json('voice', true) !== false; const heard = new Set();
  // his voice comes from his mouth, and is as loud wherever you sit
  function mouth(kit) { const p = kit.ctx.createPanner(), { x, y, z } = tock.mouth; p.panningModel = 'HRTF'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); p.connect(kit.out); return p; }
  function hush() { if (line?.gain) { const g = line.gain, t = sfx.kit.ctx.currentTime; g.gain.setTargetAtTime(0, t, 0.02); setTimeout(() => g.disconnect(), 300); } line = null; }
  const api = {
    get on() { return on; }, set on(v) { on = !!v; Save.set('voice', on); if (line) line.mute = !on; },
    get talking() { return !!line; },
    say(text) { hush(); if (text) line = { text, plan: null, t0: 0, w: 0, b: 0, gain: null, mute: !on }; }, // starts on the next frame, when his mood is known
    skip() { if (!line?.plan || line.t < 0.15) return; hush(); reveal(Infinity); }, // the press that started a line can't also skip it
    update(now) {
      if (!line) return; const L = line;
      if (!L.plan) { L.plan = plan(L.text, MOOD[tock.feeling], heard.has(L.text)); heard.add(L.text); L.t0 = now; }
      const t = L.t = (now - L.t0) / 1000, { words, beats, end } = L.plan, w = L.w; while (L.w < words.length && words[L.w] <= t) L.w++; if (L.w !== w) reveal(L.w);
      const kit = sfx.kit, first = L.b; for (; L.b < beats.length && beats[L.b].t <= t; L.b++) {
        const b = beats[L.b]; if (t - b.t > 0.15) continue; if (L.b === first) tock.syllable(b.hard ? 1 : 0.65); if (L.mute || kit?.ctx.state !== 'running') continue; // a beat missed in a stutter is dropped, not bunched up
        if (!L.gain) { out ||= mouth(kit); L.gain = kit.ctx.createGain(); L.gain.connect(out); } mumble(kit, L.gain, kit.ctx.currentTime + 0.01, b);
      }
      if (t > end && L.w >= words.length) { const g = L.gain; line = null; if (g) setTimeout(() => g.disconnect(), 1500); }
    },
  };
  return api;
}
