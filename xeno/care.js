// Xeno: how days together, light and trust work. Only rules and numbers here; mind.js acts on them.
//
// Days: a day counts once he has petted Xeno and played with it. One per date, and missed days cost nothing. Xeno gets a little
//   bigger after each counted day, turns restless on the day before a big change, and changes in front of him on the next one.
// Light: a fruit fills its body with light. The color is a power. Each fetch moves a third of the light into a crystal that grows
//   on the tip of its tail (bud.js), and a full crystal is flicked over to him (present.js). One fruit, three fetches, one crystal.
// Trust: after enough days together Xeno starts doing new things by itself.
export const DAYS = [0, 6, 14, 25];                    // counted days needed for each stage, so a Cub comes on the 7th day together and a Prowler on the 15th
export const TOP = 3;                                  // the biggest stage for now. Stage 4 (Titan) is parked: only ?stage=4 and dev mode show it. Set this to 4 and anyone with enough days grows on
export const TRUST = { come: 2, doze: 5, find: 8 };    // counted days before it comes to a held-out hand, naps under one, finds crystals
export const ON = { wish: false, find: false, come: false }; // parked for now (Matthew): Xeno's daily wish (quests.js), the crystal it finds on a walk, and coming to a hand held out and still. true brings one back, with its Help card and its place in the menu
export const FETCHES = 2, PER_CRYSTAL = 3;             // fetches that make a day count; fetches with light in it that grow a crystal
export const POWERS = { blue: 'float', gold: 'fast' }; // the fruit without a power yet stays a closed bud (things.js)
export const SPEED = 1.9;                              // how much faster gold light makes it run

export const counted = (d) => !!d.counted && d.counted === d.day;      // today is already one of the days together
export const trusts = (d, what) => ON[what] !== false && d.together >= TRUST[what];
// One that began its stage when the days were shorter (save.js, step 3) goes on from the day and the size it had: { stage, day, p }.
const since = (d) => (d.from?.stage === d.stage ? d.from : { day: DAYS[d.stage - 1], p: 0 });
export const least = (d) => since(d).day;                              // the fewest days one at this stage can have
export const enough = (d) => d.stage < TOP && (d.together >= DAYS[d.stage] || since(d).p >= 1);
export const restless = (d) => enough(d) && counted(d);                // it will change on the next visit
export const ready = (d) => enough(d) && !counted(d);
export const dayNumber = (d) => d.together + (counted(d) ? 0 : 1);     // "Day 3 Together"
export const power = (d) => (d.light ? POWERS[d.light.food] || null : null);
const between = (d, days) => { const { day, p } = since(d), b = DAYS[d.stage] ?? day + 20; return p >= 1 ? 1 : p + (1 - p) * Math.max(0, Math.min(1, (days - day) / (b - day))); };
export const progress = (d) => between(d, d.together);                 // its size within a stage
const today = (d) => (d.dayPet > 0 ? 0.4 : 0) + Math.min(FETCHES, d.dayFetch) / FETCHES * 0.4;
export const ring = (d) => (d.stage < TOP ? between(d, d.together + (counted(d) ? 0 : today(d))) : counted(d) ? 1 : today(d)); // the floor ring also shows today, and only today once Xeno is full grown

// The days of this size, for the card and the headset panel: { of: days it takes, done, part: how much of today }, or null when it is full grown
export function growth(d) {
  if (d.stage >= TOP) return null; const span = DAYS[d.stage] - DAYS[d.stage - 1]; if (enough(d)) return { of: span, done: span, part: 0 };
  const left = DAYS[d.stage] - d.together, of = Math.max(left, Math.round(left / (1 - progress(d)))); return { of, done: of - left, part: counted(d) ? 0 : today(d) };
}

// He petted it or played with it. Returns true when that makes today count. quick (?fast=1) starts a new "day" straight away.
export function careFor(d, quick = false) {
  if (counted(d) || d.dayPet < 1 || d.dayFetch < FETCHES) return false;
  d.together++; if (quick) d.dayPet = d.dayFetch = 0; else d.counted = d.day; return true;
}
// The light in its body as games to play: each one uses up one of them (the small fruits beside the crystals). Fed again, it is full again.
export const lights = (d) => ({ n: d.light ? Math.min(PER_CRYSTAL, Math.round(d.light.left * PER_CRYSTAL)) : 0, of: PER_CRYSTAL, food: d.light?.food || '' });
// One fetch's worth of light moves into the crystal. Returns { food, full } (full: the crystal is ready to come loose), or null without light.
export function useLight(d) {
  if (!d.light) return null; const food = d.light.food; d.light.left -= 1 / PER_CRYSTAL; if (d.light.left < 0.05) d.light = null;
  d.bud = (d.bud || 0) + 1; const full = d.bud >= PER_CRYSTAL; if (full) d.bud = 0; return { food, full };
}
