// Xeno: where Colson's own bunk stands in the room, and its five places. Only numbers, so the room (ship.js), the things (bunkitems.js)
// and everything that works with them agree.
//   BUNK        the middle of it on the floor, how it is turned (local +z looks into the room, +x is right as he sees it), how big it is
//   SPOTS[slot] { name, p: where a thing's own origin goes, r: how big it is to point at, size: [w, h, d] a thing may take up, empty, put: what the button says to take it out of the drawer }
//   toRoom(v)   a spot in the bunk -> a spot in the room (changes v)
import * as THREE from 'three';

export const BUNK = { x: 2.45, z: -4.4, turn: -0.5, half: 1, deep: 0.45, top: 0.5 }; // top: the mattress, metres up
export const SPOTS = {
  bed: { name: 'Bed', p: [0, 0.5, 0], r: 0.45, size: [1.86, 0.12, 0.84], empty: 'A Bare Mattress.', put: 'Put It On' },          // on the mattress, y up
  lamp: { name: 'Lamp', p: [0.84, 1.16, -0.26], r: 0.17, size: [0.2, 0.3, 0.2], empty: 'An Empty Socket.', put: 'Set It Up' },     // stands in the cup of a horn arm
  shelf: { name: 'Shelf', p: [-0.6, 0.98, -0.32], r: 0.19, size: [0.24, 0.24, 0.17], empty: 'A Dusty Shelf.', put: 'Put It On' },  // stands on the board
  hook: { name: 'Hook', p: [-0.98, 1.66, -0.12], r: 0.2, size: [0.24, 0.42, 0.24], empty: 'A Hook With Nothing On It.', put: 'Hang It Up' }, // hangs down from here
  frame: { name: 'Frame', p: [0.16, 1.24, -0.39], r: 0.36, size: [0.8, 0.64, 0.06], empty: 'An Empty Frame.', put: 'Set It Up' },  // its middle, facing +z. The picture is 0.64 x 0.48
};
const M = new THREE.Matrix4().makeRotationY(BUNK.turn).setPosition(BUNK.x, 0, BUNK.z);
export const bunkMatrix = () => M.clone(), toRoom = (v) => v.applyMatrix4(M), spotAt = (slot, out = new THREE.Vector3()) => toRoom(out.fromArray(SPOTS[slot].p));
