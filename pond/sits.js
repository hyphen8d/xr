// Blossom Pond: two sessions with no breathing pattern (Matthew, 2026-12-18; adult-grade, no kid language).
//
//   Silent Sit  no guide at all: the blossom rests still and its ring fills slowly over the whole
//               session, a quiet timer. Just the garden, the bells and the minute Gong if it is on.
//   Body Scan   short words lead your attention slowly from the feet up to the crown, then the whole
//               body. The time is shared out over the session length, so a 20 minute scan is unhurried.
//               The ring fills through each part. Breathe however you like.
//
// They sit beside the breathing exercises (progress.js EXERCISES) and work with every length, the
// Gong, streak and koi, and the Gratitude Lantern. guide.js asks ex.cue(t, total) instead of ex.steps:
//   cue(t, total) -> { big, small, k (0..1 ring), breath (how open the blossom is), phase, fade (0..1 word opacity) }

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
// the blossom rests half open, with a drift so slow (40 s) it can't be mistaken for a breath to follow
const rest = (t) => 0.45 + 0.04 * Math.sin(t * 0.157);

function silentCue(t, total) {
  return { big: '', small: '', k: total ? Math.min(1, t / total) : 1, breath: rest(t), phase: 'Silent', fade: 0 };
}

// [part, what to notice], feet to crown. Each weight is its share of the time.
const SCAN = [
  ['Arrive', 'Let The Breath Be Natural', 1],
  ['Feet', 'Soles · Toes · Heels', 1],
  ['Lower Legs', 'Ankles · Calves · Shins', 1],
  ['Knees And Thighs', 'Let Them Be Heavy', 1],
  ['Hips And Seat', 'Weight Settling Down', 1],
  ['Belly', 'Rising And Falling', 1],
  ['Lower Back', 'Let It Soften', 1],
  ['Chest', 'The Breath Moving', 1],
  ['Hands', 'Fingers · Palms · Wrists', 1],
  ['Arms', 'Forearms · Elbows · Upper Arms', 1],
  ['Shoulders', 'Let Them Drop', 1],
  ['Neck And Throat', 'Easy And Open', 1],
  ['Face', 'Jaw · Eyes · Forehead', 1],
  ['Top Of The Head', 'Scalp · Crown', 1],
  ['Whole Body', 'Resting In Awareness', 2.5],
];
// a one-minute scan would rush fifteen parts, so short sessions use fewer, wider ones
const SCAN_SHORT = [
  ['Feet And Legs', 'Weight · Warmth · Contact', 1],
  ['Hips And Belly', 'Rising And Falling', 1],
  ['Chest And Back', 'The Breath Moving', 1],
  ['Hands And Arms', 'Let Them Rest', 1],
  ['Shoulders And Neck', 'Let Them Drop', 1],
  ['Face And Head', 'Jaw · Eyes · Forehead', 1],
  ['Whole Body', 'Resting In Awareness', 1.5],
];
export const scanParts = (total) => (total < 150 ? SCAN_SHORT : SCAN);

function scanCue(t, total) {
  const parts = scanParts(total), sum = parts.reduce((a, p) => a + p[2], 0);
  let at = 0;
  for (let i = 0; i < parts.length; i++) {
    const len = total * parts[i][2] / sum;
    if (t < at + len || i === parts.length - 1) {
      const u = t - at, fadeLen = Math.min(1.5, len * 0.2);
      // the words come in softly and go out softly as attention moves on
      const fade = Math.min(ease(u / fadeLen), i === parts.length - 1 ? 1 : ease((len - u) / fadeLen));
      return { big: parts[i][0], small: parts[i][1], k: Math.min(1, u / len), breath: rest(t), phase: 'Scan', fade, part: i };
    }
    at += len;
  }
}

export const SITS = [
  { id: 'silent', name: 'Silent Sit', icon: 'silent', note: 'No Guide', need: 0, steps: [], cue: silentCue, intro: ['Sit Quietly', 'The Ring Keeps Time'] },
  { id: 'scan', name: 'Body Scan', icon: 'scan', note: 'Feet To Crown', need: 0, steps: [], cue: scanCue, intro: ['Settle In', 'Eyes Soft Or Closed'] },
];
