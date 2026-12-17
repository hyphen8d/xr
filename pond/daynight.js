// Blossom Pond: Day or Night by the real clock (Matthew, 2026-12-17). Auto follows the time where
// you are; Day and Night on the menu override it until you pick Auto again (prefs.time).
// There is no location, so sunrise and sunset are a rough guess from the date: the days are
// longer in summer, summer time (DST) shifts the middle of the day, and the seasons flip south
// of the equator (spotted from which half of the year has summer time). Good to about an hour.
//
//   nightNow(date?)  -> true between dusk and dawn
//   isNight(pref)    -> pref 'auto' | 'day' | 'night'
//   ?hour=N (test flag) pretends the clock says N o'clock

const Q = new URLSearchParams(location.search);

export function sunTimes(d = new Date()) {
  const y = d.getFullYear(), jan = new Date(y, 0, 1).getTimezoneOffset(), jul = new Date(y, 6, 1).getTimezoneOffset();
  const south = jan < jul;                                   // summer time in January: southern hemisphere
  const dst = jan !== jul && d.getTimezoneOffset() < Math.max(jan, jul);
  const doy = (d - new Date(y, 0, 0)) / 864e5;
  const len = 12 + 2.8 * Math.sin(2 * Math.PI * (doy - 80) / 365) * (south ? -1 : 1); // hours of daylight, about 35 degrees from the equator
  const noon = 12.2 + (dst ? 1 : 0);
  return { rise: noon - len / 2, set: noon + len / 2 };
}
export function nightNow(d = new Date()) {
  const h = Q.has('hour') ? +Q.get('hour') : d.getHours() + d.getMinutes() / 60, s = sunTimes(d);
  return h < s.rise - 0.3 || h > s.set + 0.5;                // dusk and dawn still count as day
}
export const isNight = (pref) => (pref === 'night' ? true : pref === 'day' ? false : nightNow());
