// What's New: kid-friendly patch notes for Kaiju Stomp.
// Pops up once on the menu after each update, and the "What's New" pill opens it again.
//
// To add an update: put a new entry at the TOP of NEWS with a new id (any unique string).
// Everyone who hasn't seen that id gets the pop-up once. `version` is the label from
// ../version.js that the update shipped in, and is shown on the card.
// Open it any time with ?news=1.
const NEWS = [
  {
    id: '2026-12-21-power-and-trophies',
    version: 'Beta 3',
    date: 'Dec 21, 2026',
    title: 'Seven New Trophies!',
    new: [
      ['🏆', 'Trophy Room In VR', 'Crush a city in the headset, then push the Trophy Room button to try things on!'],
      ['🌌', 'New Trophies', 'Frost Trail, Wizard Hat, Magma, Galaxy Trail, Top Hat, Steel and Cosmic Crown: one for every level from 14 to 20.'],
      ['🌟', 'New Powers', 'Levels 11 to 20 each have their own power now. Can you become a KAIJU LEGEND?'],
    ],
    better: [
      ['💾', 'Wins Save Right Away', 'Crushed the city and have to go? Your win is already safe.'],
      ['⏸️', 'Pause Really Pauses', 'The helicopters wait for you now.'],
      ['❄️', 'Goal Hints', 'An ice goal tells you to switch to Blizzorak.'],
    ],
    fixed: ['Next City always shows up after you beat a mech.', 'A knockout can no longer spoil a win.', 'The red warning stops once you win.'],
    ask: 'Which trophy do you want first?',
  },
  {
    id: '2026-12-21-daily-stomp',
    version: 'Beta 3',
    date: 'Dec 21, 2026',
    title: 'You Made The News!',
    new: [
      ['📰', 'The Daily Stomp', 'Leave a city and a newspaper spins in with a giant headline about YOU!'],
      ['📸', 'Front Page Photo', 'News Copter 7 snaps your monster posing in the wreck.'],
      ['👋', 'Swat It Away', 'Done reading? Swat the paper with your claw.'],
    ],
    ask: 'What was your funniest headline?',
  },
  {
    id: '2026-12-21-daily-challenge',
    version: 'Beta 3',
    date: 'Dec 21, 2026',
    title: 'Daily Challenge!',
    new: [
      ['📅', 'Daily Challenge', 'A new smash goal every day. It counts in every city you play!'],
      ['🔥', 'Streaks', 'Finish it every day to grow your streak. How long can you go?'],
    ],
    better: [],
    fixed: [],
    ask: 'Which daily challenge was the most fun?',
  },
  {
    id: '2026-12-21-grab-everything',
    version: 'Beta 3',
    date: 'Dec 21, 2026',
    title: 'Grab Helicopters and Trains!',
    new: [
      ['🚁', 'Grab Helicopters', 'Reach up and squeeze to catch one. Then throw it!'],
      ['🚂', 'Grab The Train', 'Squeeze the train and the whole train comes along. Swing it around and smash!'],
    ],
    ask: 'What should you be able to grab next?',
  },
  {
    id: '2026-12-20-keep-smashing',
    version: 'Beta 2',
    date: 'Dec 20, 2026',
    title: 'New Cities and Victory Laps!',
    new: [
      ['🏙️', 'Themed Cities', 'Skyscraper City, Brick Harbor, Garden Town, Factory Town, Candy Town and Busy City!'],
      ['🗺️', 'Never The Same', 'Every city is built fresh, so the river, roads and parks move around each time.'],
      ['🎉', 'Victory Lap', 'Crushed a city? Keep smashing as long as you want!'],
      ['▶️', 'Next City Button', 'Ready for more? Punch Next City to go on.'],
    ],
    better: [
      ['🏙️', 'No More Surprise Endings', 'The city never vanishes in the middle of your smash.'],
      ['⭐', 'Goals Panel', 'Goals you haven\'t done yet just say Keep Going!'],
    ],
    fixed: ['The banner only says BIGGER city when the city really is bigger.'],
    ask: 'Do you like picking when to go to the next city?',
  },
  {
    id: '2026-12-15-claws-out',
    version: 'Beta 2',
    date: 'Dec 15, 2026',
    title: 'Claws Out!',
    new: [
      ['🦾', 'New Monster Hands', 'Armored claws with real fingers that grab cars and make fists.'],
      ['👑', 'Kaiju King', 'Reach level 10 and your claws turn GOLD!'],
      ['🌑', 'Monster Shadow', 'See your giant shadow over the city.'],
      ['🧱', 'Crumbly Claws', 'Smash a building and bits stick to your knuckles. Shake them off!'],
      ['💥', 'Comic Smash Words', 'Every kind of smash has its own style.'],
    ],
    better: [
      ['🚗', 'Cars, Buses and Trucks', 'Tons more detail. Pick one up and look!'],
      ['🏙️', 'The City', 'Trees, streetlights, rooftop gardens and cooler bosses.'],
      ['⌚', 'Your Watch', 'Simpler: health, breath, city, and one goal at a time.'],
      ['⭐', 'One Monster Level', 'Smash and finish goals to level up and unlock powers and Trophy Room gear.'],
      ['🏠', 'New Menu', 'With your real monsters, and an Advanced Info page.'],
    ],
    fixed: [
      "Cars don't slip out of your hands anymore.",
      'The railway is now the edge of the city.',
      "Monsters' arms don't stretch weird on the menu.",
    ],
    ask: "What's the coolest new thing? What's confusing? What should we make next?",
  },
];

(function () {
  const KEY = 'kaiju:news';
  const latest = NEWS[0];
  const seen = () => { try { return localStorage.getItem(KEY); } catch (e) { return latest.id; } };
  const markSeen = () => { try { localStorage.setItem(KEY, latest.id); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const items = (list) => list.map(([icon, name, text]) =>
    `<li><span class="wn-ic">${icon}</span><div><b>${esc(name)}</b>${esc(text)}</div></li>`).join('');
  function entry(n) {
    let h = `<div class="wn-cols"><div>`;
    if (n.new?.length) h += `<div class="wn-sec"><span class="wn-tag new">NEW!</span></div><ul class="wn-list">${items(n.new)}</ul>`;
    h += `</div><div>`;
    if (n.better?.length) h += `<div class="wn-sec"><span class="wn-tag better">BETTER</span></div><ul class="wn-list">${items(n.better)}</ul>`;
    if (n.fixed?.length) h += `<div class="wn-sec"><span class="wn-tag fixed">FIXED</span></div><ul class="wn-fix">${n.fixed.map((t) => `<li>🔧 ${esc(t)}</li>`).join('')}</ul>`;
    h += `</div></div>`;
    if (n.ask) h += `<div class="wn-ask"><span>🗣️</span><div><b>Tell Us!</b>${esc(n.ask)}</div></div>`;
    return h;
  }

  const box = document.createElement('div');
  box.id = 'news'; box.className = 'overlay'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', "What's New");
  let h = `<div class="panel wn"><button class="wn-x" type="button" aria-label="Close">✕</button>
    <div class="wn-head"><div class="wn-title">What's New!</div>
    <div class="wn-name">🦖 ${esc(latest.title)}</div><div class="wn-meta">${esc(latest.version)} · ${esc(latest.date)}</div></div>
    ${entry(latest)}`;
  if (NEWS.length > 1) {
    h += `<details class="wn-old"><summary>📜 Older Updates</summary>`;
    for (const n of NEWS.slice(1)) h += `<div class="wn-oldhead">🦖 ${esc(n.title)} <small>${esc(n.version)} · ${esc(n.date)}</small></div>${entry(n)}`;
    h += `</details>`;
  }
  h += `<button class="big wn-go" type="button">🦖 Let's Stomp!</button></div>`;
  box.innerHTML = h;
  document.body.appendChild(box);

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'news-pill'; btn.innerHTML = `✨ What's New`;
  const menu = document.getElementById('menu'), panel = menu.querySelector('.panel');
  // wide screens: bottom-right corner over the monster stage; smaller screens: in the panel's flow, under How to Play
  const wide = matchMedia('(min-width: 1000px) and (min-aspect-ratio: 5/4)');
  const home = panel.querySelector('.home');
  // on wide screens, sit just right of All Games at the same size (the panel, and so All Games, is zoomed to fit short windows)
  function align() {
    if (!wide.matches || btn.parentNode !== menu || !home) return;
    const z = +panel.style.zoom || 1, r = home.getBoundingClientRect();
    btn.style.zoom = z;
    btn.style.left = (r.right + 12 * z) / z + 'px';   // fixed positions are scaled by zoom too
    btn.style.top = r.top / z + 'px';
    btn.style.height = r.height / z + 'px';
  }
  function place() {
    if (wide.matches) menu.appendChild(btn); else { panel.appendChild(btn); btn.style.cssText = ''; }
    dispatchEvent(new Event('resize')); // re-run the menu fit
    align();
  }
  wide.addEventListener ? wide.addEventListener('change', place) : wide.addListener(place);
  addEventListener('resize', () => requestAnimationFrame(align));
  new MutationObserver(align).observe(panel, { attributes: true, attributeFilter: ['style'] });
  if (document.fonts) document.fonts.ready.then(align);
  addEventListener('load', align);
  place();

  function open() { box.style.display = 'flex'; box.querySelector('.panel').scrollTop = 0; box.querySelector('.wn-go').focus({ preventScroll: true }); }
  function close() { box.style.display = 'none'; markSeen(); btn.classList.remove('fresh'); }
  btn.onclick = open;
  box.querySelector('.wn-x').onclick = close;
  box.querySelector('.wn-go').onclick = close;
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.style.display === 'flex') { e.stopPropagation(); close(); } }, true);

  const force = new URLSearchParams(location.search).has('news');
  if (seen() !== latest.id) btn.classList.add('fresh');
  if (force || seen() !== latest.id) setTimeout(() => { if (getComputedStyle(menu).display !== 'none') open(); }, 700);
  window.KaijuNews = { open, close, list: NEWS };
})();
