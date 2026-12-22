// Chess Quest: captured pieces, lined up beside the board. What you took stands on your right, what Old Tock took on your left, whichever colour you play.
//   const tray = createTray(root);   tray.show(game)  after every move, undo or new position (null = put them away)
import * as THREE from 'three';
import { TOP } from './room.js';
import { group, rbox, bake, matte } from './kit.js';
import { makePiece } from './pieces.js';
import { SQ, near } from './board.js';

const SIZE = SQ * 0.66, ACROSS = 0.041, DEEP = 0.052, X = 0.366, Z = -0.075, FELT = 0.0065; // three across, five deep: room for all fifteen
export function createTray(root) {
  const g = group(), wood = matte(0x4a2a1a), felt = matte(0x24564f);
  for (const s of [-1, 1]) { rbox(0.14, 0.01, 0.282, 0.004, wood, s * X, TOP + 0.004, Z - DEEP * 2, g, 1); rbox(0.126, 0.004, 0.268, 0.001, felt, s * X, TOP + FELT + 0.0008, Z - DEEP * 2, g, 0); }
  const base = bake(g); root.add(base);
  const sides = { w: [], b: [] }; // by who captured
  const spot = (side, i, o) => o.position.set((side === near ? 1 : -1) * (X + (i % 3 - 1) * ACROSS), TOP + FELT + 0.002, Z - Math.floor(i / 3) * DEEP);
  let away = false;
  return {
    base, sides,
    hide(on) { away = on; base.visible = !on; for (const side in sides) for (const p of sides[side]) p.o.visible = !on; }, // out of sight: on the Big Board the panel lists them
    list: () => ({ w: sides.w.map(p => p.type), b: sides.b.map(p => p.type) }),
    show(game, wait = 0.1) { // wait: seconds until the piece is really taken (Old Tock's hand has to get there)
      const want = { w: [], b: [] }; if (game) for (const m of game.history({ verbose: true })) if (m.captured) want[m.color].push(m.captured);
      for (const side in want) {
        const have = sides[side], list = want[side]; let keep = 0; while (keep < have.length && have[keep].type === list[keep]) keep++; // they stand in the order they fell, so earlier ones never move
        for (const p of have.splice(keep)) root.remove(p.o);
        for (let i = keep; i < list.length; i++) { const o = makePiece(list[i], side === 'w' ? 'b' : 'w'); o.visible = !away; o.scale.setScalar(0.001); o.rotation.y = near === 'w' ? 0 : Math.PI; spot(side, i, o); root.add(o); have.push({ type: list[i], o, y: o.position.y, t: -wait * 3.5 }); }
      }
    },
    update(dt) { for (const side in sides) for (const p of sides[side]) if (p.t < 1) { p.t = Math.min(1, p.t + dt * 3.5); const k = Math.max(0, p.t), e = 1 - (1 - k) ** 3; p.o.scale.setScalar(Math.max(0.001, SIZE * e)); p.o.position.y = p.y + Math.sin(k * Math.PI) * 0.03; } }, // a small hop as each one arrives
  };
}
