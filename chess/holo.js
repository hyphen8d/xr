// Chess With Old Tock: the Hologram set. The Classic shapes drawn as light, floating over a small brass projector.
// Solid to the headset (no see-through layers to sort or draw twice): the board you seem to see through a piece is worked
// out in the shader. In a part's finish, glow 0 is ordinary brass, 0.3 is thin, clear light (the discs in holodiscs.js), about half is the hologram, 1 is a bright line or lens.
import * as THREE from 'three';
import { fin, finishMaterial } from './finish.js';
import { turned } from './carve.js';

// Colson's own idea, and the colors he and his dad picked from four pairs: Ice White And Red.
//   LIVE.wake(piece)   the short flicker when a piece is picked up      createSparks(root).burst(piece)   when one is taken
export const COLORS = { w: [0x9fb6c8, 0xffffff], b: [0xc00a1e, 0xff7a6a], gold: [0xd08a12, 0xffe08a] }; // [body, bright edge] for each side; gold is for crowns in Checkers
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

// what moves: the lines and, for a moment, the piece just picked up. The shader knows that piece by where it stands, so
// the others need nothing extra. The flicker is short and soft on purpose: never a hard flash.
const time = { value: 0 }, woken = { value: new THREE.Vector4(0, -99, 0, 0) }, FLICKER = 0.55; let who = null, age = 0;
export const LIVE = {
  wake(o) { if (!o || (who === o && age < FLICKER)) return; who = o; age = 0; },
  get flicker() { return woken.value.w; },
  update(dt, t) { time.value = t; if (!who) return; age += dt; const k = 1 - age / FLICKER, p = who.position; woken.value.set(p.x, p.y, p.z, Math.max(0, k)); if (k <= 0) who = null; },
};
export function holoMaterial(side, SQ, Y0) {
  const m = finishMaterial(), base = m.onBeforeCompile, [body, edge] = COLORS[side].map(c => new THREE.Color(c));
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { uT: time, uWoken: woken, uBody: { value: body }, uEdge: { value: edge }, uDark: { value: new THREE.Color(SQUARES.dark) }, uLight: { value: new THREE.Color(SQUARES.light) }, uSq: { value: SQ }, uY: { value: Y0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp, vWoken; uniform vec4 uWoken; uniform float uT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWoken = distance( instanceMatrix[ 3 ].xyz, uWoken.xyz ) < .002 ? uWoken.w : 0.; if ( finish.w > .25 ) transformed.x += vWoken * .07 * sin( floor( position.y * 9. ) * 2.4 + floor( uT * 14. ) * 1.7 );')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvUp = position.y; vAt = ( modelMatrix * instanceMatrix * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp, vWoken; uniform float uT, uSq, uY; uniform vec3 uBody, uEdge, uDark, uLight;')
      .replace('#include <colorspace_fragment>', `if ( vFin.w > .25 ) {
          vec3 n = normalize( vNormal ), v = normalize( vViewPosition ), d = normalize( vAt - cameraPosition ); float face = min( abs( dot( n, v ) ), 1. ), rim = pow( 1. - face, 2. );
          vec3 back = uDark * .5; if ( d.y < -.02 ) { vec2 q = ( vAt.xz + d.xz * ( uY - vAt.y ) / d.y ) / uSq; if ( max( abs( q.x ), abs( q.y ) ) < 4. ) back = mod( floor( q.x ) + floor( q.y ), 2. ) < .5 ? uLight : uDark; }
          float up = n.y * .5 + .5, side = dot( n, normalize( vec3( -.5, .3, .8 ) ) ) * .5 + .5;
          float k = vUp * 26. - uT * .7, w = fwidth( k ), line = smoothstep( .62, .8, abs( fract( k ) - .5 ) * 2. ) * ( 1. - smoothstep( .3, .75, w ) );
          float sweep = pow( max( 0., 1. - abs( fract( vUp * .4 - uT * .16 ) - .5 ) * 9. ), 2. ), foot = 1. - smoothstep( .18, .42, vUp ), full = mix( .22, 1., smoothstep( .32, .45, vFin.w ) );
          vec3 c = back * .7 + uBody * ( .05 + .32 * side * side * side + .1 * up ) * full + uBody * line * .34 + uEdge * ( rim * 1.05 + sweep * .14 + foot * .1 * full );
          gl_FragColor.rgb = vFin.w > .75 ? mix( uBody, uEdge, .25 + .6 * side ) : min( c + uEdge * line * vWoken * .3, vec3( 1. ) );
          gl_FragColor.rgb *= 1. - vWoken * .22 * ( .5 + .5 * sin( uT * 24. + vUp * 3. ) );
        }
        #include <colorspace_fragment>`);
  };
  m.customProgramCacheKey = () => 'chess-holo'; return m;
}

// a taken piece breaks into sparks: one draw call, and only while some are flying
export function createSparks(root) {
  const EACH = 60, MANY = EACH * 3, LIFE = 0.9, pos = new Float32Array(MANY * 3), go = new Float32Array(MANY * 3), col = new Float32Array(MANY * 3), born = new Float32Array(MANY).fill(-9), g = new THREE.BufferGeometry(), c = new THREE.Color(); let next = 0, t = 0;
  for (const [k, a, n] of [['position', pos, 3], ['go', go, 3], ['color', col, 3], ['born', born, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, n));
  const u = { uT: { value: 0 }, uH: { value: 900 } }, m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 go, color; attribute float born; uniform float uT, uH; varying vec3 vC; void main() { float a = ( uT - born ) / ${LIFE}, k = clamp( a, 0., 1. ); vec3 p = position + go * ( 1. - ( 1. - k ) * ( 1. - k ) ); vC = color * ( 1. - k ) * ( 1. - k ); vec4 v = modelViewMatrix * vec4( p, 1. ); gl_Position = a < 0. || a > 1. ? vec4( 2., 2., 2., 1. ) : projectionMatrix * v; gl_PointSize = clamp( .0045 * projectionMatrix[ 1 ][ 1 ] * uH * .5 / -v.z, 2., 14. ); }`,
    fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4( vC * smoothstep( .5, .05, length( gl_PointCoord - .5 ) ), 1. );
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; root.add(m);
  m.onBeforeRender = (r) => { u.uH.value = r.xr.isPresenting ? 1760 : r.domElement.height; };
  return { mesh: m,
    burst(o, tall) { // tall: how high the piece is, in metres
      c.set(COLORS[o.userData.color][1]); for (let n = 0; n < EACH; n++) { const i = next++ % MANY, a = Math.random() * 6.283, r = 0.004 + Math.random() * 0.014, f = 0.6 + Math.random() * 1.6; pos.set([o.position.x + Math.cos(a) * r, o.position.y + 0.012 + Math.random() * tall, o.position.z + Math.sin(a) * r], i * 3); go.set([Math.cos(a) * r * f * 2.2, 0.015 + Math.random() * 0.05, Math.sin(a) * r * f * 2.2], i * 3); c.toArray(col, i * 3); born[i] = t; }
      for (const k in g.attributes) g.attributes[k].needsUpdate = true; m.visible = true; m.userData.till = t + LIFE;
    },
    clear() { born.fill(-9); g.attributes.born.needsUpdate = true; m.visible = false; },
    update(dt) { u.uT.value = t += dt; if (m.visible && t > m.userData.till) m.visible = false; } };
}
