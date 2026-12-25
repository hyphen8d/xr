// Xeno: how days together, light and trust work. Only rules and numbers here; mind.js acts on them.
//
// Days: a day counts once he has petted Xeno and played with it. One per date, and missed days cost nothing. Xeno gets a little
//   bigger after each counted day, turns restless on the day before a big change, and changes in front of him on the next one.
// Light: a fruit is a charge of light. Its color is a power, playing uses it up, and when it runs out Xeno sheds a crystal.
// Trust: after enough days together Xeno starts doing new things by itself.
export const DAYS = [0, 3, 9, 20];                     // counted days needed for each stage, so a Cub comes on the 4th day together
export const TRUST = { come: 2, doze: 5, find: 8 };    // counted days before it comes to a held-out hand, naps under one, finds crystals
export const FETCHES = 2, PER_FETCH = 1 / 4;           // fetches that make a day count; light each fetch uses
export const POWERS = { blue: 'float', gold: 'fast' }; // the fruit without a power yet stays a closed bud (things.js)
export const SPEED = 1.9;                              // how much faster gold light makes it run

export const counted = (d) => !!d.counted && d.counted === d.day;      // today is already one of the days together
export const trusts = (d, what) => d.together >= TRUST[what];
export const enough = (d) => d.stage < 4 && d.together >= DAYS[d.stage];
export const restless = (d) => enough(d) && counted(d);                // it will change on the next visit
export const ready = (d) => enough(d) && !counted(d);
export const dayNumber = (d) => d.together + (counted(d) ? 0 : 1);     // "Day 3 Together"
export const power = (d) => (d.light ? POWERS[d.light.food] || null : null);
const between = (d, days) => { const a = DAYS[d.stage - 1], b = DAYS[d.stage] ?? a + 20; return Math.max(0, Math.min(1, (days - a) / (b - a))); };
export const progress = (d) => between(d, d.together);                 // its size within a stage
export const ring = (d) => between(d, d.together + (counted(d) ? 0 : (d.dayPet > 0 ? 0.4 : 0) + Math.min(FETCHES, d.dayFetch) / FETCHES * 0.4)); // the floor ring also shows today

// He petted it or played with it. Returns true when that makes today count. quick (?fast=1) starts a new "day" straight away.
export function careFor(d, quick = false) {
  if (counted(d) || d.dayPet < 1 || d.dayFetch < FETCHES) return false;
  d.together++; if (quick) d.dayPet = d.dayFetch = 0; else d.counted = d.day; return true;
}
// One fetch's worth of light. Returns the food whose light just ran out, or null.
export function useLight(d) {
  if (!d.light) return null; d.light.left -= PER_FETCH; if (d.light.left > 0.01) return null; const f = d.light.food; d.light = null; return f;
}
