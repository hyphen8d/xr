// Kaiju Stomp city themes: every city you visit gets a theme and a fresh random layout.
//   pickCity(level) -> { theme, seed }   call once per buildCity. Rebuilding the same level (Try Again, sandbox B)
//                                         keeps the same city; a new level rolls a new seed and a different theme.
//   cityLine(N)                          the banner line for the next city ("Welcome to Brick Harbor! ...").
// A theme only nudges the plan (cityplan.js planCity) and the building looks (main.js buildCity):
//   downR    downtown radius, as a share of cityHalf (default 0.42)
//   wedges   angles (radians, 0..2π) where old town ends and the suburbs end; the rest is mixed (default [1.75, 2.85])
//   parks    extra parks, plants extra power plants
//   factory  extra share of factories in mixed blocks (0..0.3)
//   taller   extra floors on the tallest towers (costs triangles: keep it small)
//   schemes  [wall, trim] colour pairs by building type (apt, brick, office, factory), used by env.js decorateCity
//   palette  house colours ({ house: [...] }), roofs / oldRoofs: roof colours
// Test flags: ?city=<id> forces a theme, ?seed=<n> forces the layout (neither is saved).
const Q = new URLSearchParams(location.search);

export const CITY_THEMES = [
  { id: 'busy', name: 'Busy City', line: 'A bit of everything!' },
  {
    id: 'sky', name: 'Skyscraper City', line: 'So many glass towers!', downR: 0.6, wedges: [1.3, 2.2], taller: 2,
    schemes: {
      office: [[0x6fb7ff, 0xeef5ff], [0x5ad1d6, 0xf0fbfa], [0x8fa6ff, 0xf2f3ff], [0x4fa3e0, 0xdcefff], [0x9fd8ff, 0x2f5f9a]],
      apt: [[0xd0e1f9, 0x5a7aa6], [0xb9d8f0, 0x40709a], [0xe3f2fd, 0x3d7f86], [0xc3c8ff, 0x5a5aa6]],
    },
  },
  {
    id: 'brick', name: 'Brick Harbor', line: 'Old brick streets and pointy roofs!', downR: 0.28, wedges: [3.4, 4.3],
    schemes: { apt: [[0xd9875f, 0xf3e6d8], [0xc96f4a, 0xfff1e0], [0xe0a070, 0x7a3e26], [0xb86a50, 0xeadbc8]] },
    oldRoofs: [0x8d3b2f, 0x6d4c41, 0x5d4037, 0x9e4b35, 0x2e5d7a, 0x3d6b4f],
  },
  {
    id: 'garden', name: 'Garden Town', line: 'Houses, parks and lots of trees!', downR: 0.3, wedges: [1.1, 4.1], parks: 2,
    palette: { house: ['#fff3c4', '#ffd3b6', '#dcedc1', '#a8e6cf', '#ffaaa5', '#e0bbe4', '#bde0fe', '#ffe0f0', '#d4f5ff'] },
  },
  {
    id: 'factory', name: 'Factory Town', line: 'Smokestacks and power plants!', downR: 0.34, wedges: [1.0, 1.7], plants: 1, factory: 0.22,
    schemes: { factory: [[0xb0bec5, 0xffb300], [0xcfd8dc, 0xf4511e], [0xffcc80, 0x6d4c41], [0xbcaaa4, 0xffca28], [0xfff59d, 0x607d8b]] },
  },
  {
    id: 'candy', name: 'Candy Town', line: 'Everything is sweet colours!',
    schemes: {
      apt: [[0xffafcc, 0xfff0f6], [0xbde0fe, 0xffffff], [0xcaffbf, 0xffffff], [0xfdffb6, 0xff8fab], [0xcdb4db, 0xffffff], [0xffd6a5, 0xff70a6]],
      brick: [[0xff8fab, 0xfff0f6], [0xf497b6, 0xffffff], [0xe07ba6, 0xffe5ec]],
      office: [[0xffc8dd, 0xffffff], [0xbde0fe, 0xffffff], [0xe2c2ff, 0xffffff], [0xc1f7e8, 0xffffff]],
      factory: [[0xe0c3fc, 0x9b5de5], [0xc2e9fb, 0x00bbf9], [0xfbc2eb, 0xf15bb5]],
    },
    palette: { house: ['#ffafcc', '#ffc8dd', '#cdb4db', '#bde0fe', '#caffbf', '#fdffb6'] },
    roofs: [0xff4d8d, 0x9b5de5, 0x00bbf9, 0x00f5d4, 0xfee440],
    oldRoofs: [0xff4d8d, 0x9b5de5, 0xf15bb5],
  },
];

let cur = null, curLevel = -1, lastN = 0, prevN = 0;

export function pickCity(level) {
  if (cur && level === curLevel) return cur; // same city again: Try Again, sandbox rebuild
  const forced = CITY_THEMES.find(t => t.id === Q.get('city'));
  const others = CITY_THEMES.filter(t => !cur || t !== cur.theme); // never the same theme twice in a row
  const theme = forced || others[(Math.random() * others.length) | 0];
  const seed = Q.has('seed') ? (parseInt(Q.get('seed'), 10) | 0) : (Math.random() * 2 ** 31) | 0;
  cur = { theme, seed }; curLevel = level;
  return cur;
}

// main.js tells us the grid size it built, so the banner only says "bigger" when it really is
export function noteSize(N) { prevN = lastN; lastN = N; }

export function cityLine() {
  const t = cur?.theme;
  if (!t) return 'Smash it!';
  return prevN && lastN > prevN ? `A BIGGER city: ${t.name}! Smash it!` : `Welcome to ${t.name}! ${t.line}`;
}

export const cityTheme = () => cur?.theme || CITY_THEMES[0];
