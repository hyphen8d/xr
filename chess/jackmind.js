// Chess With Old Tock: the rules of Blackjack, and the advice for a hint. No pictures in here, so it can be tested alone.
// A card is { r: 1 (ace) to 13 (king), s: 0 to 3 }. Get closer to 21 than Old Tock without going over. He takes cards until he has 17.
export const START = 50, BETS = [5, 10, 25]; // brass gears
export function deck(rnd = Math.random) { const d = []; for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push({ r, s }); for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
export function total(cards) { let n = 0, aces = 0; for (const { r } of cards) { n += Math.min(10, r); if (r === 1) aces++; } const soft = aces > 0 && n <= 11; return { n: soft ? n + 10 : n, soft }; } // soft: an ace is counting as 11
export const natural = (cards) => cards.length === 2 && total(cards).n === 21, draws = (cards) => total(cards).n < 17;
// what the bet does: 2 for a Blackjack (21 with the first two cards), 1 for a win, 0 for a tie, -1 for a loss
export function result(you, him) { const a = total(you).n, b = total(him).n; if (a > 21) return -1; if (natural(you)) return natural(him) ? 0 : 2; if (natural(him)) return -1; return b > 21 || a > b ? 1 : a < b ? -1 : 0; }
export function advice(you, up) { const { n, soft } = total(you), u = up.r === 1 ? 11 : Math.min(10, up.r); if (soft) return n < 18 || (n === 18 && u > 8); if (n < 12) return true; if (n > 16) return false; return n === 12 ? u < 4 || u > 6 : u > 6; } // true: take a card
