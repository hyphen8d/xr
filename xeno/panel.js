// Xeno: the menu in the headset, a small standing panel on his left: who Xeno is now, what makes today count, Help and Sound.
// On a screen menu.js shows the same things.
//   const panel = createPanel({ scene, snd, buzz, onSound, cards })     cards() = the Help cards for right now
//   panel.setEye(y)   panel.show(on)   panel.set(info)   panel.open('home' | 'help')   panel.at(button id, out)   panel.update(dt, hands)
import * as THREE from 'three';
import { COLORS as C, button, createBoard, gem, grow, lights, live, pips, text, wrap } from './ui.js';
import { picture } from './help.js';

export function createPanel({ scene, snd, buzz, onSound, cards }) {
  const board = createBoard({ scene, snd, buzz, spot: new THREE.Vector3(-0.73, 0, -0.1) }); let was = '', S = null, page = 'home', list = [], i = 0;
  const home = (c, W, H, near) => {
    text(c, S.name, 48, 112, 92, C.teal, 'left', S.lights ? 400 : 540); text(c, S.day, 48, 176, 48, C.gold); if (S.crystals !== undefined) { text(c, String(S.crystals), W - 48, 104, 64, '#bff6ff', 'right'); gem(c, W - 78 - c.measureText(String(S.crystals)).width, 82, 58); if (S.lights) lights(c, S.lights, W - 138 - c.measureText(String(S.crystals)).width, 80, 58); }
    grow(c, S.grow, 48, 204, W - 96);
    S.tasks.forEach(([s, done, got, of], n) => { const y = 304 + n * 66; c.strokeStyle = c.fillStyle = done ? C.teal : '#8d86c8'; c.lineWidth = 6; c.beginPath(); c.arc(70, y - 15, 20, 0, 7); done ? c.fill() : c.stroke(); if (done) { c.strokeStyle = C.ink; c.beginPath(); c.moveTo(60, y - 15); c.lineTo(68, y - 7); c.lineTo(81, y - 23); c.stroke(); } text(c, s, 110, y, 46, done ? C.white : C.lilac, 'left', W - 158 - (done || !of ? 0 : of * 38)); if (!done) pips(c, got, of, W - 88, y - 15); });
    if (S.live) live(c, S.live, 48, 402, W - 96, near === 'live');
    const b = [{ id: 'help', x: 48, y: 546, w: W - 96, h: 176, label: 'Help', icon: 'help', look: 'teal', press: () => open('help') }, { id: 'sound', x: 48, y: 742, w: W - 96, h: 176, label: S.muted ? 'Sound Off' : 'Sound On', icon: S.muted ? 'mute' : 'sound', look: S.muted ? 'off' : 'lilac', press: onSound }]; for (const o of b) button(c, o, near === o.id); if (S.live) b.push({ id: 'live', x: 48, y: 402, w: W - 96, h: 116, press: () => open('help', S.live.card) }); return b; // the Mission opens its card
  };
  const help = (c, W, H, near) => {
    const k = list[i], p = picture(k.id, () => page === 'help' && draw()), w = W - 60, full = Math.round(w * 0.6), h = full - (k.live ? 70 : 0); c.save(); c.beginPath(); c.roundRect(30, 30, w, h, 40); c.fillStyle = '#1b1745'; c.fill(); c.clip(); if (p.complete && p.naturalWidth) c.drawImage(p, 30, 30 - (full - h) / 2, w, full); c.restore();
    if (k.tag) { c.font = '38px "Lilita One", system-ui, sans-serif'; const tw = c.measureText(k.tag).width; c.fillStyle = k.done ? C.teal : C.gold; c.beginPath(); c.roundRect(52, 52, tw + 48, 60, 30); c.fill(); text(c, k.tag, 76, 95, 38, C.ink); }
    text(c, k.title, W / 2, h + 110, 72, C.white, 'center'); wrap(c, k.text, W / 2, h + 168, 42, C.lilac, W - 100, k.live ? 1 : 2); if (k.live) live(c, k.live, 48, h + 204, W - 96);
    const go = (d) => () => { i = (i + d + list.length) % list.length; draw(); }, one = list.length < 2, y = H - 178, b = [{ id: 'back', x: 230, y, w: W - 460, h: 150, label: 'Back', icon: 'back', look: 'lilac', press: () => open('home') }]; if (!one) b.push({ id: 'prev', x: 30, y, w: 176, h: 150, label: '', icon: 'prev', look: 'teal', press: go(-1) }, { id: 'next', x: W - 206, y, w: 176, h: 150, label: '', icon: 'next', look: 'teal', press: go(1) }); for (const o of b) button(c, o, near === o.id);
    return b;
  };
  function draw() { if (S) board.draw(page === 'help' ? help : home); }
  function open(p, card) { page = p; if (p === 'help') { list = cards(); i = Math.max(0, list.findIndex(k => k.id === card)); list.forEach(k => picture(k.id)); } draw(); }
  return { group: board.group, setEye: board.setEye, at: board.at, update: board.update, open, get page() { return page; }, get card() { return page === 'help' ? list[i].id : null; }, show(on) { board.show(on); if (on) open('home'); }, set(o) { const k = JSON.stringify(o); if (k === was) return; was = k; S = o; if (page === 'home') draw(); } };
}
