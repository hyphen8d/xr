// Dev mode for Runaway Robot (?dev=1, or Dev Mode in the hub's Test Mode panel): a panel of On/Off
// toggles and tuning sliders for grown-ups testing in the headset, built from everything registered
// in tune.js (and any plain group on window.__robot.tune). The game pauses while it's open.
//
// In VR: press B or Y to open or close it. Point with either controller and pull the trigger to tap;
// hold the trigger on a slider and move sideways to drag it, or tap - and + for one step.
// On a screen (iPad, computer): the Dev button at the top left, or the ` key.
// Run Again starts a fresh run with the new values (some, marked "next run", only change then).
// Reset To Defaults puts everything back. Changes are kept (localStorage 'robot:dev') for the next visit.
import * as THREE from 'three';
import { TUNE, DEFAULTS, adopt, set, resetAll, changes, range } from './tune.js';

const CW = 1280, CH = 1024, PW = 1.1, PH = PW * CH / CW; // canvas pixels, panel metres
const ROWH = 92, TOP = 120, LEFT = 300, PER = 8; // 8 values to a page

export function createDevPanel({ renderer, scene, camera, source, again }) {
  let open = false, group = null, page = 0, closedAt = -1, clock = 0;
  const ORDER = ['run', 'track', 'drones', 'pipes', 'ramps', 'combo', 'powerups', 'nearmiss', 'ghost', 'music', 'sound', 'view']; // the rest after these
  const rank = (g) => { const i = ORDER.indexOf(g); return i < 0 ? 99 : i; };
  const groups = () => { for (const g in TUNE) adopt(g); return Object.keys(TUNE).filter(g => DEFAULTS[g] && Object.keys(DEFAULTS[g]).length).sort((a, b) => rank(a) - rank(b)); };
  const fmt = (v, step) => typeof v === 'boolean' ? (v ? 'On' : 'Off') : (+v.toFixed(Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))).toString();
  const snap = (v, lo, hi, step) => Math.max(lo, Math.min(hi, Math.round((v - lo) / step) * step + lo));

  // ------------------------------------------------------------ VR: a canvas panel floating in front of you
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const g2 = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  panel.renderOrder = 30; panel.visible = false; scene.add(panel);
  let hits = [];
  function draw() {
    const list = groups(); if (!list.includes(group)) group = list[0];
    hits = [];
    const g = g2; g.clearRect(0, 0, CW, CH);
    g.fillStyle = 'rgba(27,34,48,0.96)'; g.strokeStyle = '#ffd34a'; g.lineWidth = 10; g.beginPath(); g.roundRect(6, 6, CW - 12, CH - 12, 40); g.fill(); g.stroke();
    g.textBaseline = 'middle'; g.font = 'bold 54px Arial, sans-serif'; g.fillStyle = '#ffd34a'; g.fillText('Dev Mode', 40, 64);
    g.font = '28px Arial, sans-serif'; g.fillStyle = '#9fb0c4'; g.fillText('B or Y to close · game paused', 330, 66);
    // group tabs down the left
    const th = Math.min(74, (CH - 260 - TOP) / list.length);
    list.forEach((name, i) => {
      const y = TOP + i * th, on = name === group, h = th - 10;
      g.fillStyle = on ? '#ffd34a' : '#34404f'; g.beginPath(); g.roundRect(30, y, LEFT - 60, h, h / 2); g.fill();
      g.fillStyle = on ? '#1b2230' : '#fff'; g.font = `bold ${Math.min(32, h * 0.55) | 0}px Arial, sans-serif`; g.fillText(title(name), 56, y + h / 2);
      hits.push({ x: 30, y, w: LEFT - 60, h, tap: () => { group = name; page = 0; draw(); } });
    });
    // the chosen group's values
    const live = TUNE[group] || {};
    const all = Object.keys(DEFAULTS[group] || {}), pages = Math.ceil(all.length / PER);
    if (page >= pages) page = 0;
    if (pages > 1) btn(CW - 330, 30, 290, `More ${page + 1}/${pages}`, () => { page = (page + 1) % pages; draw(); }, '#5ff2ff');
    all.slice(page * PER, page * PER + PER).forEach((k, i) => {
      const y = TOP + i * ROWH, v = live[k], [lo, hi, step, label, when] = range(group, k), changed = v !== DEFAULTS[group][k];
      g.font = 'bold 32px Arial, sans-serif'; g.fillStyle = changed ? '#ffd34a' : '#fff'; g.fillText(label + (when ? '  (next run)' : ''), LEFT, y + 20);
      if (typeof v === 'boolean') {
        g.fillStyle = v ? '#3aff6a' : '#5a6575'; g.beginPath(); g.roundRect(LEFT, y + 40, 150, 46, 23); g.fill();
        g.fillStyle = '#1b2230'; g.font = 'bold 30px Arial, sans-serif'; g.fillText(v ? 'On' : 'Off', LEFT + 48, y + 64);
        hits.push({ x: LEFT, y: y + 36, w: 220, h: 56, tap: () => { set(group, k, !live[k]); draw(); } });
      } else {
        const x0 = LEFT + 70, x1 = CW - 260, t = (v - lo) / (hi - lo);
        btn(LEFT, y + 38, 54, '−', () => { set(group, k, snap(live[k] - step, lo, hi, step)); draw(); });
        btn(x1 + 20, y + 38, 54, '+', () => { set(group, k, snap(live[k] + step, lo, hi, step)); draw(); });
        g.fillStyle = '#34404f'; g.beginPath(); g.roundRect(x0, y + 56, x1 - x0, 16, 8); g.fill();
        const d = (DEFAULTS[group][k] - lo) / (hi - lo); g.fillStyle = '#9fb0c4'; g.fillRect(x0 + d * (x1 - x0) - 2, y + 48, 4, 32); // the default
        g.fillStyle = changed ? '#ffd34a' : '#5ff2ff'; g.beginPath(); g.arc(x0 + Math.max(0, Math.min(1, t)) * (x1 - x0), y + 64, 22, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 34px Arial, sans-serif'; g.fillText(fmt(v, step), x1 + 96, y + 64);
        hits.push({ x: x0 - 20, y: y + 36, w: x1 - x0 + 40, h: 56, drag: (px) => { const nv = snap(lo + (px - x0) / (x1 - x0) * (hi - lo), lo, hi, step); if (nv !== live[k]) { set(group, k, nv); draw(); } } });
      }
    });
    // bottom row
    const by = CH - 110;
    btn(40, by, 330, 'Run Again', () => { close(); again(); }, '#7ee081');
    btn(400, by, 420, 'Reset To Defaults', () => { resetAll(); draw(); }, '#ff9a6a');
    btn(850, by, 390, 'Close', () => close(), '#fff');
    const ch = changes(); g.font = '24px Arial, sans-serif'; g.fillStyle = '#9fb0c4';
    g.fillText(ch.length ? 'Changed: ' + ch.join(' · ').slice(0, 110) : 'Everything is at its default', 40, by - 34);
    tex.needsUpdate = true;
    if (html) fillHtml();
  }
  function btn(x, y, w, text, tap, color = '#ffd34a') {
    const h = w < 80 ? 54 : 74;
    g2.fillStyle = color; g2.beginPath(); g2.roundRect(x, y, w, h, h / 2); g2.fill();
    g2.fillStyle = '#1b2230'; g2.font = `bold ${w < 80 ? 40 : 36}px Arial, sans-serif`; g2.textAlign = 'center'; g2.fillText(text, x + w / 2, y + h / 2 + 2); g2.textAlign = 'left';
    hits.push({ x, y, w, h, tap });
  }
  const NAMES = { powerups: 'Power-Ups', nearmiss: 'Near Miss' };
  const title = (s) => NAMES[s] || s.charAt(0).toUpperCase() + s.slice(1).replace(/([A-Z])/g, ' $1');

  // pointers: a laser from each controller while the panel is open
  const ctrls = [0, 1].map(i => renderer.xr.getController(i));
  const lasers = ctrls.map(c => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffd34a }));
    l.visible = false; c.add(l); return l;
  });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd34a, depthTest: false })); dot.renderOrder = 31; dot.visible = false; scene.add(dot);
  const ray = new THREE.Raycaster(), M = new THREE.Matrix4();
  const held = [null, null], press = [false, false], toggleLatch = [false, false];
  function pointAt(i) {
    const c = ctrls[i]; M.identity().extractRotation(c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(M);
    const h = ray.intersectObject(panel)[0]; if (!h) return null;
    return { px: h.uv.x * CW, py: (1 - h.uv.y) * CH, point: h.point, distance: h.distance };
  }
  const hitAt = (px, py) => hits.find(r => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);

  function place() {
    const head = new THREE.Vector3(), dir = new THREE.Vector3();
    camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    panel.position.copy(head).addScaledVector(dir, 0.95); panel.position.y = head.y - 0.12;
    panel.lookAt(head.x, panel.position.y, head.z);
  }
  function show() {
    if (open) return; open = true; draw();
    if (renderer.xr.isPresenting) { place(); panel.visible = true; lasers.forEach(l => { l.visible = true; }); }
    else { ensureHtml(); html.style.display = 'flex'; fillHtml(); }
  }
  function close() {
    if (!open) return; open = false; closedAt = clock;
    panel.visible = dot.visible = false; lasers.forEach(l => { l.visible = false; }); held[0] = held[1] = null;
    if (html) html.style.display = 'none';
  }

  // ------------------------------------------------------------ screen: an HTML panel (iPad, computer)
  let html = null, btnDev = null;
  function ensureHtml() {
    if (html) return;
    const st = document.createElement('style');
    st.textContent = `#dev{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(10,14,22,.55);font-family:system-ui,sans-serif}
#dev .box{background:#1b2230;color:#fff;border:5px solid #ffd34a;border-radius:24px;width:min(720px,96vw);max-height:92vh;display:flex;flex-direction:column}
#dev .hd{display:flex;align-items:center;gap:12px;padding:14px 18px 6px;font:24px "Lilita One",system-ui;color:#ffd34a}
#dev .tabs{display:flex;flex-wrap:wrap;gap:6px;padding:4px 18px 8px}
#dev .tabs button,#dev .ft button{width:auto;margin:0;padding:8px 14px;font:600 16px system-ui;border:3px solid #222;border-radius:999px;background:#34404f;color:#fff;box-shadow:none}
#dev .tabs button.on{background:#ffd34a;color:#1b2230}
#dev .rows{overflow:auto;padding:4px 18px}
#dev .row{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;padding:8px 0;border-bottom:1px solid #34404f}
#dev .row label{font:600 16px system-ui}#dev .row.ch label{color:#ffd34a}
#dev .row .v{font:700 16px system-ui;min-width:54px;text-align:right}
#dev .row input[type=range]{grid-column:1/3;width:100%;height:34px;accent-color:#5ff2ff}
#dev .row .tg{width:auto;margin:0;padding:6px 18px;font:700 16px system-ui;border:3px solid #222;border-radius:999px;box-shadow:none;background:#5a6575;color:#fff}
#dev .row .tg.on{background:#3aff6a;color:#1b2230}
#dev .chg{padding:6px 18px;font:14px system-ui;color:#9fb0c4;min-height:20px}
#dev .ft{display:flex;flex-wrap:wrap;gap:8px;padding:8px 18px 16px}
#dev .ft .go{background:#7ee081;color:#1b2230}#dev .ft .rs{background:#ff9a6a;color:#1b2230}
#devBtn{position:fixed;left:max(12px,env(safe-area-inset-left));bottom:max(200px,env(safe-area-inset-bottom));z-index:6;width:auto;margin:0;padding:6px 14px;font:18px "Lilita One",system-ui;border:4px solid #222;border-radius:999px;background:#ffd34a;box-shadow:0 4px 0 #222}`;
    document.head.appendChild(st);
    html = document.createElement('div'); html.id = 'dev';
    html.innerHTML = '<div class="box"><div class="hd">Dev Mode <span style="font:14px system-ui;color:#9fb0c4">game paused</span></div><div class="tabs"></div><div class="rows"></div><div class="chg"></div>' +
      '<div class="ft"><button class="go">Run Again</button><button class="rs">Reset To Defaults</button><button class="cl">Close</button></div></div>';
    document.body.appendChild(html);
    html.addEventListener('pointerdown', (e) => e.stopPropagation()); // (no look-dragging behind the panel)
    html.querySelector('.go').onclick = () => { close(); again(); };
    html.querySelector('.rs').onclick = () => { resetAll(); draw(); };
    html.querySelector('.cl').onclick = () => close();
    html.onclick = (e) => { if (e.target === html) close(); };
  }
  function fillHtml() {
    if (!html || !open) return;
    const tabs = html.querySelector('.tabs'), rows = html.querySelector('.rows');
    tabs.innerHTML = ''; rows.innerHTML = '';
    for (const name of groups()) {
      const b = document.createElement('button'); b.textContent = title(name); b.className = name === group ? 'on' : '';
      b.onclick = () => { group = name; draw(); }; tabs.appendChild(b);
    }
    const live = TUNE[group] || {};
    for (const k of Object.keys(DEFAULTS[group] || {})) {
      const [lo, hi, step, label, when] = range(group, k), row = document.createElement('div');
      row.className = 'row' + (live[k] !== DEFAULTS[group][k] ? ' ch' : '');
      const lab = document.createElement('label'); lab.textContent = label + (when ? ' (next run)' : ''); row.appendChild(lab);
      if (typeof live[k] === 'boolean') {
        const b = document.createElement('button'); b.className = 'tg' + (live[k] ? ' on' : ''); b.textContent = live[k] ? 'On' : 'Off';
        b.onclick = () => { set(group, k, !live[k]); draw(); }; row.appendChild(b);
      } else {
        const v = document.createElement('span'); v.className = 'v'; v.textContent = fmt(live[k], step); row.appendChild(v);
        const r = document.createElement('input'); r.type = 'range'; r.min = lo; r.max = hi; r.step = step; r.value = live[k];
        r.oninput = () => { set(group, k, snap(+r.value, lo, hi, step)); v.textContent = fmt(live[k], step); row.classList.toggle('ch', live[k] !== DEFAULTS[group][k]); html.querySelector('.chg').textContent = changedText(); tex.needsUpdate = false; };
        r.onchange = () => draw();
        row.appendChild(r);
      }
      rows.appendChild(row);
    }
    html.querySelector('.chg').textContent = changedText();
  }
  const changedText = () => { const c = changes(); return c.length ? 'Changed: ' + c.join(' · ') : 'Everything is at its default'; };

  btnDev = document.createElement('button'); btnDev.id = 'devBtn'; btnDev.textContent = 'Dev';
  btnDev.onclick = (e) => { e.stopPropagation(); open ? close() : show(); };
  btnDev.addEventListener('pointerdown', (e) => e.stopPropagation());
  ensureHtml(); document.body.appendChild(btnDev);
  addEventListener('keydown', (e) => { if (e.code === 'Backquote') open ? close() : show(); });

  // ------------------------------------------------------------ every frame
  // returns true while the panel is open (main.js pauses the game then)
  function update(dt) {
    clock += dt;
    btnDev.style.display = renderer.xr.isPresenting ? 'none' : 'block';
    if (renderer.xr.isPresenting) {
      if (!open && html?.style.display === 'flex') html.style.display = 'none';
      for (let i = 0; i < 2; i++) {
        const gp = source(i)?.gamepad; if (!gp) continue;
        const b = gp.buttons[5]?.pressed || false; // B (right) or Y (left)
        if (b && !toggleLatch[i]) open ? close() : show();
        toggleLatch[i] = b;
      }
      if (open && !panel.visible) { place(); panel.visible = true; lasers.forEach(l => { l.visible = true; }); }
      if (open) {
        let best = null;
        for (let i = 0; i < 2; i++) {
          const gp = source(i)?.gamepad, p = pointAt(i), down = (gp?.buttons[0]?.value || 0) > 0.5;
          lasers[i].scale.z = p ? p.distance : 1.5;
          if (p && (!best || down)) best = p;
          if (down && !press[i] && p) { const r = hitAt(p.px, p.py); if (r?.tap) r.tap(); else if (r?.drag) { held[i] = r; r.drag(p.px); } if (r) pulse(i); }
          else if (down && held[i] && p) held[i].drag(p.px);
          if (!down) held[i] = null;
          press[i] = down;
        }
        dot.visible = !!best; if (best) dot.position.copy(best.point);
      }
    } else if (panel.visible) { panel.visible = dot.visible = false; lasers.forEach(l => { l.visible = false; }); if (open) { ensureHtml(); html.style.display = 'flex'; fillHtml(); } }
    return open;
  }
  function pulse(i) { const a = source(i)?.gamepad?.hapticActuators?.[0]; if (a) try { a.pulse(0.3, 20); } catch (e) {} }

  return {
    update, show, close, draw,
    get open() { return open; },
    // true just after the panel closed too, so the same trigger pull doesn't also start a run
    get busy() { return open || clock - closedAt < 0.4; },
    hits: () => hits, panel,
  };
}
