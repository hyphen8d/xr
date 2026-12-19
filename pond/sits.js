// Blossom Pond: a session with no breathing pattern (Matthew, 2026-12-18; adult-grade, no kid language).
//
//   Silent Sit  no guide at all: the blossom rests still and its ring fills slowly over the whole
//               session, a quiet timer. Just the garden, the bells and the minute Gong if it is on.
//   (Body Scan was here too; Matthew removed it 2026-12-19.)
//
// It sits beside the breathing exercises (progress.js EXERCISES) and works with every length, the
// Gong, streak and koi, and the Gratitude Lantern. guide.js asks ex.cue(t, total) instead of ex.steps:
//   cue(t, total) -> { big, small, k (0..1 ring), breath (how open the blossom is), phase, fade (0..1 word opacity) }

// the blossom rests half open, with a drift so slow (40 s) it can't be mistaken for a breath to follow
const rest = (t) => 0.45 + 0.04 * Math.sin(t * 0.157);

function silentCue(t, total) {
  return { big: '', small: '', k: total ? Math.min(1, t / total) : 1, breath: rest(t), phase: 'Silent', fade: 0 };
}

export const SITS = [
  { id: 'silent', name: 'Silent Sit', icon: 'silent', note: 'No Guide', need: 0, steps: [], cue: silentCue, intro: ['Sit Quietly', 'The Ring Keeps Time'] },
];
