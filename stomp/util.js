// Small helpers shared by main.js and the modules split out of it.
import * as THREE from 'three';

export const clamp = THREE.MathUtils.clamp;
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
