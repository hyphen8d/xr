// Chess With Old Tock: the rules of Colors, and how Old Tock plays it. No pictures in here, so it can be tested alone.
// A card is { c: 0 copper, 1 teal, 2 purple, 3 gold (4 = no color yet), v: 0 to 9, 'jam' (the other one misses a turn), 'take' (the
// other one takes two cards) or 'any' (goes on anything, and you pick the next color) }.
export const HAND = 7, MOST = 15; // cards to start with, and the most anyone can hold: past that a turn just ends
export const COLORS = ['Copper', 'Teal', 'Purple', 'Gold'], ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'jam', 'take', 'any'];
export function shuffle(d, rnd = Math.random) { for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
export function pack() { const d = []; for (let c = 0; c < 4; c++) for (const v of ORDER.slice(0, 12)) for (let k = v === 0 ? 1 : 0; k < 2; k++) d.push({ c, v }); for (let k = 0; k < 4; k++) d.push({ c: 4, v: 'any' }); return d; } // 96 cards
export const fits = (card, top, want) => card.v === 'any' || card.c === want || (top.v !== 'any' && card.v === top.v); // want: the color to match
export const sort = (cards) => cards.sort((a, b) => a.c - b.c || ORDER.indexOf(a.v) - ORDER.indexOf(b.v));
export const name = ({ c, v }) => v === 'any' ? 'Any Color' : `${COLORS[c]} ${v === 'jam' ? 'Jam' : v === 'take' ? 'Take Two' : v}`;
// ---- Old Tock. Level 0 to 3: how often he thinks before he plays, and how often he forgets to ring the bell
export const LEVELS = [{ think: 0.25, forget: 0.5 }, { think: 0.55, forget: 0.35 }, { think: 0.8, forget: 0.22 }, { think: 1, forget: 0.12 }];
const most = (cards) => { const n = [0, 0, 0, 0]; for (const { c } of cards) if (c < 4) n[c]++; return n; };
export const wants = (cards) => { const n = most(cards); return n.indexOf(Math.max(...n)); }; // the color he asks for: the one he has most of
export function choose(cards, top, want, yours, level = 0, rnd = Math.random) { // which of his cards he plays, or -1. yours: how many you have left, all he knows about your hand
  const can = cards.map((_, i) => i).filter(i => fits(cards[i], top, want)); if (!can.length) return -1; if (rnd() >= LEVELS[level].think) return can[Math.floor(rnd() * can.length)];
  const n = most(cards), worth = ({ c, v }) => v === 'any' ? (yours < 3 ? 6 : -9) : n[c] + (v === 'jam' || v === 'take' ? (yours < 4 ? 12 : -1.5) : 0); // the color he has most of; tricks once you're nearly out; Any Color last
  return can.reduce((a, b) => worth(cards[b]) > worth(cards[a]) ? b : a);
}
