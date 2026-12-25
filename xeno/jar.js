// Xeno: what lies in the crystal jar. Every crystal keeps its color in there, and hearts stay hearts, also after a reload.
//   const pile = createPile({ parent, geometry, material })
//   pile.bind(data, paid)       data.jar is where it is kept (save.js), one letter per crystal, the oldest first;  paid() how many the Maker has had
//   pile.add(color)             a new one lands on top
//   pile.show(count, left)      count: all he ever got. The numbers rule: letters too many are paid ones, missing ones are pale blue
//   pile.next(left)             { color, heart } of the one that just left, with this many still in the jar
// He pays with the pale blue ones first, then the oldest colored ones, and hearts last. The rest of the pile settles, so it never has gaps.
//   pile.with([colors])         the letters with these on top as well (crystals still on their way are saved as if they were here)
import * as THREE from 'three';
import { heartGeometry } from './heart.js';

const KINDS = { y: 0xffb52e, b: 0x3f8cff, p: 0xff4fa8, v: 0x8f7bff, h: 0xff2a1f, o: 0x7fe8ff }, HEART = 'h', OLD = 'o'; // o: from before the jar remembered
const letter = (color) => Object.keys(KINDS).find(k => KINDS[k] === color) || OLD, ROOM = 24; // so many are drawn. Beyond that the newest take the places of the oldest

export function createPile({ parent, geometry, material }) {
  let data = {}, paid = () => 0; const tint = new THREE.Color(), d = new THREE.Object3D(), own = heartGeometry();
  const [gems, hearts] = [geometry, own].map(g => { const m = new THREE.InstancedMesh(g, material, ROOM); m.count = 0; m.visible = false; for (let i = 0; i < ROOM; i++) m.setColorAt(i, tint); parent.add(m); return m; }); // the colors are there from the start, so the shader never changes
  const all = () => data.jar || '';
  const going = (s) => { const at = [[], [], []]; [...s].forEach((k, i) => at[k === OLD ? 0 : k === HEART ? 2 : 1].push(i)); return at.flat(); }, without = (s, n) => { const gone = new Set(going(s).slice(0, n)); return [...s].filter((k, i) => !gone.has(i)).join(''); }; // the order they leave in
  return {
    heart: own,
    bind(where, howMany) { data = where; paid = howMany; },
    add(color) { data.jar = all() + letter(color); },
    show(count, left) {
      const n = Math.max(0, count - paid()), s = all(); data.jar = s.length > n ? without(s, s.length - n) : s.padStart(n, OLD); const now = without(data.jar, n - left); gems.count = hearts.count = 0;
      for (let i = Math.max(0, left - ROOM); i < left; i++) {
        const k = now[i], m = k === HEART ? hearts : gems, j = i % ROOM, q = j * 2.4, r = 0.062 * Math.sqrt((j % 6 + 0.4) / 6);
        d.position.set(Math.cos(q) * r, 0.02 + (j / 6 | 0) * 0.042, Math.sin(q) * r); d.rotation.set(Math.sin(j * 7) * 1.1, j, Math.cos(j * 5) * 1.1); d.scale.setScalar(m === hearts ? 0.025 : 0.026); if (m === hearts) { d.position.set(Math.cos(q) * 0.068, d.position.y + 0.006, Math.sin(q) * 0.068); d.rotation.set(0, Math.PI / 2 - q, Math.sin(j * 7) * 0.35); } /* against the glass, facing out, so they read as hearts */ d.updateMatrix(); m.setMatrixAt(m.count, d.matrix); m.setColorAt(m.count++, tint.set(KINDS[k]));
      }
      for (const m of [gems, hearts]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.boundingSphere = null; }
    },
    next(left) { const s = all(), k = s[going(s)[s.length - left - 1]] || OLD; return { color: KINDS[k], heart: k === HEART }; },
    with: (colors) => all() + colors.map(letter).join(''),
  };
}
