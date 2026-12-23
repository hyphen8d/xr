// Chess With Old Tock: the odds in Liar's Dice and how Old Tock plays it. No pictures in here, so it can be tested alone.
// A claim is { n, f }: at least n dice showing face f, out of everyone's. Nothing is wild. He is only ever told how many dice you
// have, never what they show.
//   beats(a, b)   is a a bigger claim than b      chance(claim, own, hidden)   how likely it is, seeing only your own dice
//   choose({ own, hidden, claim, heard }, level) -> { call: true } or { n, f, bluff, twitch }      heard: the claims you made this round
export const roll = (n, rnd = Math.random) => Array.from({ length: n }, () => 1 + Math.floor(rnd() * 6)).sort((a, b) => a - b);
export const beats = (a, b) => !b || a.n > b.n || (a.n === b.n && a.f > b.f), count = (dice, f) => dice.filter(d => d === f).length;
export function atLeast(k, n, p = 1 / 6) { if (k <= 0) return 1; let sum = 0, c = 1; for (let i = 0; i <= n; i++) { if (i >= k) sum += c * p ** i * (1 - p) ** (n - i); c = c * (n - i) / (i + 1); } return sum; }
export const chance = (c, own, hidden, p) => atLeast(c.n - count(own, c.f), hidden, p);

// how tightly he is wound: [how much he guesses, how much he reads into what you say, how often his ear gives a bluff away]
export const WOUND = [[0.5, 0, 1], [0.32, 0, 1], [0.2, 0.05, 0.9], [0.12, 0.1, 0.75], [0.06, 0.14, 0.6], [0.02, 0.18, 0.45]];
export function choose({ own, hidden, claim, heard = [] }, level, rnd = Math.random) {
  const [guess, read, tell] = WOUND[Math.max(0, Math.min(WOUND.length - 1, level))], total = own.length + hidden, p = (f) => 1 / 6 + (heard.some(h => h.f === f) ? read : 0), wobble = () => (rnd() - 0.5) * guess;
  let top = claim ? 1 - chance(claim, own, hidden, p(claim.f)) + wobble() : -1, out = { call: true };
  for (let n = claim?.n || 1; n <= total; n++) for (let f = 1; f <= 6; f++) {
    if (!beats({ n, f }, claim)) continue; const t = chance({ n, f }, own, hidden, p(f)), looks = atLeast(n - 1, total - 1), called = Math.max(0.05, Math.min(1, 1.15 - looks * 1.3)); // looks: how likely it sounds to you, who holds maybe one of them. Big leaps cost a little, so a round climbs step by step
    const v = called * t + (1 - called) * 0.52 - (n - (claim?.n || 1)) * 0.05 + wobble(); if (v > top) { top = v; out = { n, f, bluff: t < 0.45 }; }
  }
  if (!out.call) out.twitch = rnd() < (out.bluff ? tell : 0.05); return out;
}
