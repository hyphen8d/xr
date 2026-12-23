// Chess With Old Tock: the Hologram set. The Classic shapes drawn as light, floating over a small brass projector.
// Solid to the headset (no see-through layers to sort or draw twice): the board you seem to see through a piece is worked
// out in the shader. In a part's finish, glow 0 is ordinary brass, about half is the hologram, 1 is a bright line or lens.
import * as THREE from 'three';
import { fin, finishMaterial } from './finish.js';
import { turned } from './carve.js';

export const PAIRS = { // [body, bright edge] for each side; the first side is always the lighter one
  blue: { name: 'Blue And Orange', w: [0x1c8dff, 0xa8ecff], b: [0xe04a00, 0xffb347] },
  green: { name: 'Green And Purple', w: [0x1fc75a, 0xc4ffc0], b: [0x6a1fe0, 0xc99bff] },
  ice: { name: 'Ice White And Red', w: [0x9fb6c8, 0xffffff], b: [0xc00a1e, 0xff7a6a] },
  pink: { name: 'Aqua And Pink', w: [0x12c4b4, 0xb8fff0], b: [0xd0147c, 0xff9ad2] },
};
export const pair = PAIRS[new URLSearchParams(location.search).get('holo')] || PAIRS.blue;
export const SQUARES = { dark: '#141c2b', light: '#364660' }; // the board under them, also seen "through" them

const BRASS = fin(0xc98f3e, { rough: 0.32, metal: 0.9 }), DARK = fin(0x2a1c12, { rough: 0.6, metal: 0.4 });
export const holoKit = (side) => { const body = fin(0xffffff, { glow: 0.5 }), line = fin(0xffffff, { glow: 1 }); return { main: body, trim: line, cross: line, eye: line, felt: DARK, brass: BRASS, side }; };

// take a Classic piece, lift its body off the foot and stand a projector where the foot was
const FOOT = 3, GAP = 0.215, JOIN = 0.55, NARROW = 0.86;
export function holoShape(classic) {
  return (t, F, side) => {
    const R = { p: 0.31, r: 0.345, n: 0.345, b: 0.33, q: 0.365, k: 0.375 }[t] - 0.03, body = classic(t, F, side).slice(FOOT), out = [];
    const put = (g, f) => [g].flat().forEach(g => out.push({ g, fin: f }));
    put(turned([[[0, 0], [R - 0.02, 0], [R, 0.018]], [[R, 0.018], [R, 0.05]], [[R, 0.05], [R - 0.045, 0.085], [R - 0.075, 0.085]]], 20), F.brass);
    put(turned([[[R - 0.075, 0.085], [R - 0.095, 0.07], [0, 0.07]]], 20), F.trim); // the lens
    const c = { p: 0.31, r: 0.345, n: 0.345, b: 0.33, q: 0.365, k: 0.375 }[t] - 0.075; put(turned([[[0, 0.135], [c, 0.135]]], 20), F.main); // closes the bottom, for when it is lifted
    for (const { g, matrix, fin: f } of [...out.splice(out.length - 1), ...body]) {
      const q = g.clone(); if (matrix) q.applyMatrix4(matrix); const P = q.attributes.position;
      for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < JOIN) { const k = (y - 0.135) / (JOIN - 0.135), s = NARROW + (1 - NARROW) * k; P.setXYZ(i, P.getX(i) * s, GAP + k * (JOIN - GAP), P.getZ(i) * s); } } out.push({ g: q, fin: f });
    }
    return out;
  };
}

export const time = { value: 0 };
export function holoMaterial(side, SQ, Y0) {
  const m = finishMaterial(), base = m.onBeforeCompile, [body, edge] = pair[side].map(c => new THREE.Color(c));
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { uT: time, uBody: { value: body }, uEdge: { value: edge }, uDark: { value: new THREE.Color(SQUARES.dark) }, uLight: { value: new THREE.Color(SQUARES.light) }, uSq: { value: SQ }, uY: { value: Y0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvUp = position.y; vAt = ( modelMatrix * instanceMatrix * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp; uniform float uT, uSq, uY; uniform vec3 uBody, uEdge, uDark, uLight;')
      .replace('#include <colorspace_fragment>', `if ( vFin.w > .25 ) {
          vec3 n = normalize( vNormal ), v = normalize( vViewPosition ), d = normalize( vAt - cameraPosition ); float face = min( abs( dot( n, v ) ), 1. ), rim = pow( 1. - face, 2. );
          vec3 back = uDark * .5; if ( d.y < -.02 ) { vec2 q = ( vAt.xz + d.xz * ( uY - vAt.y ) / d.y ) / uSq; if ( max( abs( q.x ), abs( q.y ) ) < 4. ) back = mod( floor( q.x ) + floor( q.y ), 2. ) < .5 ? uLight : uDark; }
          float up = n.y * .5 + .5, side = dot( n, normalize( vec3( -.5, .3, .8 ) ) ) * .5 + .5;
          float k = vUp * 26. - uT * .7, w = fwidth( k ), line = smoothstep( .62, .8, abs( fract( k ) - .5 ) * 2. ) * ( 1. - smoothstep( .3, .75, w ) );
          float sweep = pow( max( 0., 1. - abs( fract( vUp * .4 - uT * .16 ) - .5 ) * 9. ), 2. ), foot = 1. - smoothstep( .18, .42, vUp );
          vec3 c = back * .7 + uBody * ( .05 + .32 * side * side * side + .1 * up ) + uBody * line * .34 + uEdge * ( rim * 1.05 + sweep * .14 + foot * .1 );
          gl_FragColor.rgb = vFin.w > .75 ? mix( uBody, uEdge, .25 + .6 * side ) : min( c, vec3( 1. ) );
        }
        #include <colorspace_fragment>`);
  };
  m.customProgramCacheKey = () => 'chess-holo'; return m;
}
