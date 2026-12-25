// Hidden Test Mode panel on the hub, for grown-ups checking progression without typing URLs
// on the Quest. Tap the version label (bottom right) 5 times quickly to open it.
// Every link uses a test flag that never writes saves, except Pond Tools (?dev=1), which opens
// Blossom Pond's own Tools button (Unlock All, Reset Progress with Undo). Robot Dev Mode (?dev=1) keeps
// only its own slider settings (robot:dev), never game progress.
// Add a link here when a game gets a new test flag (and list the flag in the README).
(function () {
  const LINKS = [
    ['Blossom Pond', [
      ['Pond Tools', 'pond/?dev=1'],
      ['Everything Unlocked', 'pond/?unlock=1'],
      ['Pretend 7 Day Streak', 'pond/?streak=7'],
      ['Full Pond, 30 Day Streak', 'pond/?koi=30&streak=30'],
      ['One-Breath Sessions', 'pond/?unlock=1&fast=1'],
      ['Pond Rain At Night', 'pond/?rain=1&hour=22'],
      ['Gratitude Lantern', 'pond/?lantern=1'],
      ['Pond Phone Menu', 'pond/?phone=1'],
      ['Pond Stats Page', 'pond/?stats=1'],
    ]],
    ['Runaway Robot', [
      ['Robot Dev Mode', 'robot/?dev=1'],
      ['Short Track', 'robot/?short=1'],
      ['No Drones', 'robot/?drones=0'],
      ['Same Track Every Run', 'robot/?seed=42'],
      ['No Crate Walls', 'robot/?climb=0'],
      ['No Jumps Or Slides', 'robot/?ramps=0'],
      ['Touch Pad', 'robot/?touch=1'],
      ['Garage With 2000 Bolts', 'robot/?bolts=2000'],
    ]],
    ['Xeno', [
      ['Xeno Dev Mode', 'https://hyphen8d.github.io/xeno/?dev=1'],
      ['Start From The Egg', 'https://hyphen8d.github.io/xeno/?egg=1'],
      ['Hatchling', 'https://hyphen8d.github.io/xeno/?stage=1'],
      ['Cub', 'https://hyphen8d.github.io/xeno/?stage=2'],
      ['Prowler', 'https://hyphen8d.github.io/xeno/?stage=3'],
      ['Titan', 'https://hyphen8d.github.io/xeno/?stage=4'],
      ['Every Visit Is A Day', 'https://hyphen8d.github.io/xeno/?egg=1&fast=1'],
      ['About To Become A Cub', 'https://hyphen8d.github.io/xeno/?stage=1&days=3'],
      ['Back After 5 Days', 'https://hyphen8d.github.io/xeno/?away=5'],
      ['Maker And 60 Crystals', 'https://hyphen8d.github.io/xeno/?maker=1'],
    ]],
    ['Chess With Old Tock', [
      ['Engine Speed Test', 'https://hyphen8d.github.io/chess/?engine=1'],
      ['Play Old Tock', 'https://hyphen8d.github.io/chess/?game=1'],
      ['Play Pip (Robot 2)', 'https://hyphen8d.github.io/chess/?game=pip'],
      ['Play Rivet (Robot 4)', 'https://hyphen8d.github.io/chess/?game=rivet'],
      ['Play Zenith (Top Robot)', 'https://hyphen8d.github.io/chess/?game=zenith'],
      ['Pawn Challenges', 'https://hyphen8d.github.io/chess/?quest=pawn'],
      ['Checkmate Challenges', 'https://hyphen8d.github.io/chess/?quest=bishop'],
      ['Rook Challenges', 'https://hyphen8d.github.io/chess/?quest=rook'],
      ['Queen Challenges', 'https://hyphen8d.github.io/chess/?quest=queen'],
      ['King Challenges', 'https://hyphen8d.github.io/chess/?quest=king'],
      ['Find My Rank', 'https://hyphen8d.github.io/chess/?quest=place'],
      ['Free Board', 'https://hyphen8d.github.io/chess/?free=1'],
      ['Knight Lesson', 'https://hyphen8d.github.io/chess/?lesson=knight'],
      ['Special Moves Lesson', 'https://hyphen8d.github.io/chess/?lesson=special'],
    ]],
    ['Kaiju Stomp', [
      ['Max Monster Level', 'stomp/?lvl=20'],
      ['Monster Level 1', 'stomp/?lvl=1'],
      ['Boss Fight', 'stomp/?boss=1'],
      ['Sandbox', 'stomp/?sb=1'],
      ['Newspaper Page', 'stomp/?paper=1'],
    ]],
  ];
  const ver = document.querySelector('.ver');
  if (!ver) return;
  ver.style.pointerEvents = 'auto'; ver.style.padding = '12px 0 4px 24px'; ver.style.cursor = 'default';
  let taps = 0, t0 = 0;
  ver.addEventListener('click', () => {
    const now = Date.now(); if (now - t0 > 2500) taps = 0; t0 = now;
    if (++taps >= 5) { taps = 0; open(); }
  });

  function open() {
    if (document.getElementById('testmode')) return;
    const bg = document.createElement('div');
    bg.id = 'testmode';
    bg.style.cssText = 'position:fixed;inset:0;z-index:50;background:rgba(10,6,40,.78);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;color:#222;border:4px solid #222;border-radius:18px;padding:18px 22px;max-width:92vw;max-height:90vh;overflow:auto;box-shadow:0 6px 0 #222';
    box.innerHTML = '<div style="font:700 26px system-ui;margin-bottom:4px">Test Mode</div>' +
      '<div style="font-size:15px;color:#555;margin-bottom:10px">These never touch saved progress, except Reset in Pond Tools.</div>';
    for (const [game, links] of LINKS) {
      const h = document.createElement('div'); h.textContent = game;
      h.style.cssText = 'font:700 18px system-ui;margin:12px 0 6px'; box.appendChild(h);
      const row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
      for (const [label, href] of links) {
        const a = document.createElement('a'); a.href = href; a.textContent = label;
        a.style.cssText = 'display:inline-block;padding:12px 16px;border:3px solid #222;border-radius:999px;background:#ffd23f;color:#222;text-decoration:none;font:600 17px system-ui';
        row.appendChild(a);
      }
      box.appendChild(row);
    }
    const close = document.createElement('button'); close.textContent = 'Close';
    close.style.cssText = 'margin-top:16px;padding:10px 22px;border:3px solid #222;border-radius:999px;background:#eee;font:600 17px system-ui;cursor:pointer';
    close.onclick = () => bg.remove();
    box.appendChild(close);
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    bg.appendChild(box); document.body.appendChild(bg);
  }
  if (new URLSearchParams(location.search).has('test')) open(); // ?test=1 opens the panel straight away
})();
