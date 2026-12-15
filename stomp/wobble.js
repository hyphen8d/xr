// Kaiju Stomp: wobble and crunch, the look half.
//
// A hit building squashes, bulges out and jiggles like jelly for a moment, with cracks spreading from the hit.
// Tall towers sway, and when a big top section is cut loose it leans over on its edge before it falls.
// It is all done in the vertex shader: a few "wobble slots" (one building each) are sent as uniforms every frame,
// and every block face (and roof cap) inside a slot's footprint bends. No buffers are rewritten, so it costs
// almost nothing on the Quest; with no slot in use the shader loop exits at once.
// Only the world moves: the camera never does (VR comfort).

export const WOB_N = 6;

export function createWobble(THREE, { CS }) {
  const vec4s = () => Array.from({ length: WOB_N }, () => new THREE.Vector4());
  const U = {
    uWobN: { value: 0 },
    uWobA: { value: vec4s() }, // footprint rect: x0, z0, x1, z1
    uWobB: { value: vec4s() }, // centre x, centre z, height, squash (signed: + squashes down, - stretches up)
    uWobC: { value: vec4s() }, // lean/sway dir x, dir z, sway at the top (m), lean angle (rad)
    uWobD: { value: vec4s() }, // lean pivot y, half width along the lean dir, crack strength, crack radius
    uWobE: { value: vec4s() }, // hit point x, y, z
  };
  const slots = []; // { b, t, amp, f, sway, sf, dirX, dirZ, lean, leanT, leanDur, pivot, half, hit, crack, crackR, life }

  function slotFor(b) {
    let s = slots.find(q => q.b === b);
    if (s) return s;
    if (slots.length >= WOB_N) { // reuse the quietest one (never a leaning tower)
      let best = -1, bestV = 1e9;
      slots.forEach((q, i) => { const v = q.leanDur ? 1e8 : envelope(q) + q.crack * 0.01; if (v < bestV) { bestV = v; best = i; } });
      if (best < 0) return null;
      slots.splice(best, 1);
    }
    s = { b, t: 0, amp: 0, f: 4, sway: 0, sf: 1.6, st: 0, dirX: 1, dirZ: 0, lean: 0, leanT: 0, leanDur: 0, pivot: 0, half: 0, hit: new THREE.Vector3(), crack: 0, crackR: CS * 2, life: 0 };
    slots.push(s);
    return s;
  }
  const envelope = (s) => s.amp * Math.exp(-s.t * 4.2);
  const height = (b) => b.ny * CS;

  // A hit of n blocks at pos with a punch of the given power, pushing along dir (may be null).
  function hit(b, pos, n, power = 1, dir = null) {
    const s = slotFor(b); if (!s) return;
    const H = height(b), tall = Math.min(1, Math.max(0, (H - 0.9) / 1.2)); // 0 = squat, 1 = a big tower
    const kick = Math.min(0.11, (0.012 + n * 0.006) * Math.min(power, 2)) * (1 - 0.55 * tall) / (1 + H * 0.6);
    const now = envelope(s);
    s.amp = Math.min(0.1, Math.max(now, 0) + kick * (now > 0.02 ? 0.5 : 1)); s.t = 0;
    s.f = 4.2 - tall * 1.6;
    // towers rock: the top swings away from the hit, then back
    if (dir && (dir.x || dir.z)) { const l = Math.hypot(dir.x, dir.z); s.dirX = dir.x / l; s.dirZ = dir.z / l; }
    const swayNow = s.sway * Math.exp(-s.st * 1.8);
    s.sway = Math.min(0.07, swayNow + tall * Math.min(0.045, 0.006 + n * 0.0025) * Math.min(power, 2)); s.st = 0; s.sf = 1.9 - tall * 0.6;
    // cracks spread from the newest hit
    s.hit.copy(pos);
    s.crack = Math.min(1, s.crack * 0.5 + 0.55 + n * 0.05);
    s.crackR = CS * (1.6 + Math.min(n, 20) * 0.18);
    s.life = 0;
    const hx = b.nx * CS / 2, hz = b.nz * CS / 2;
    s.half = Math.abs(s.dirX) * hx + Math.abs(s.dirZ) * hz;
  }

  // A loose top (everything above pivotY) leans over its edge along dir for dur seconds, speeding up like a real
  // topple. Returns the slot so the faller can carry on from where the lean got to.
  function lean(b, pivotY, dir, dur = 0.6, maxA = 0.2) {
    const s = slotFor(b); if (!s) return null;
    const l = Math.hypot(dir.x, dir.z) || 1;
    s.dirX = dir.x / l; s.dirZ = dir.z / l;
    s.pivot = pivotY; s.leanDur = dur; s.leanT = 0; s.lean = 0; s.leanMax = maxA;
    s.half = Math.abs(s.dirX) * b.nx * CS / 2 + Math.abs(s.dirZ) * b.nz * CS / 2;
    s.sway = Math.max(s.sway * Math.exp(-s.st * 1.8), 0.012); s.st = 0; s.sf = 2.6; // a nervous shiver while it goes
    s.life = 0;
    return s;
  }
  // Where a point at (x, y, z) has got to in a leaning slot (so debris starts where the leaning block was).
  function leanPoint(s, p) {
    if (!s || !s.lean || p.y < s.pivot) return p;
    const cx = s.b.x, cz = s.b.z, a = s.lean, c = Math.cos(a), sn = Math.sin(a);
    const along = (p.x - cx) * s.dirX + (p.z - cz) * s.dirZ - s.half, r = p.y - s.pivot;
    const along2 = along * c + r * sn, r2 = -along * sn + r * c;
    p.x += s.dirX * (along2 - along); p.z += s.dirZ * (along2 - along); p.y = s.pivot + r2;
    return p;
  }
  // how fast the top is tipping, rad/s (for the debris it turns into)
  const leanSpeed = (s) => s && s.leanDur ? 2 * s.leanMax * Math.min(1, s.leanT / s.leanDur) / s.leanDur : 0;
  function endLean(b) { const s = slots.find(q => q.b === b); if (s) { s.leanDur = 0; s.lean = 0; } }
  const slotOf = (b) => slots.find(q => q.b === b) || null;

  function update(dt) {
    for (let i = slots.length - 1; i >= 0; i--) {
      const s = slots[i];
      s.t += dt; s.st += dt; s.life += dt;
      if (s.leanDur) { s.leanT = Math.min(s.leanDur, s.leanT + dt); const k = s.leanT / s.leanDur; s.lean = s.leanMax * k * k; }
      s.crack = Math.max(0, s.crack - dt * (s.life > 1.5 ? 0.45 : 0));
      const alive = s.b.aliveCount > 0;
      if (!alive || (!s.leanDur && envelope(s) < 0.002 && s.sway * Math.exp(-s.st * 1.8) < 0.001 && s.crack <= 0)) slots.splice(i, 1);
    }
    const n = slots.length; U.uWobN.value = n;
    for (let i = 0; i < n; i++) {
      const s = slots[i], b = s.b, pad = CS * 0.5;
      const sq = envelope(s) * Math.sin(s.t * Math.PI * 2 * s.f);
      const sway = s.sway * Math.exp(-s.st * 1.8) * Math.sin(s.st * Math.PI * 2 * s.sf);
      U.uWobA.value[i].set(b.x0 - pad, b.z0 - pad, b.x0 + b.nx * CS + pad, b.z0 + b.nz * CS + pad);
      U.uWobB.value[i].set(b.x, b.z, height(b) + CS, sq);
      U.uWobC.value[i].set(s.dirX, s.dirZ, sway, s.lean);
      U.uWobD.value[i].set(s.leanDur ? s.pivot : 1e4, s.half, Math.min(1, s.crack), s.crackR);
      U.uWobE.value[i].set(s.hit.x, s.hit.y, s.hit.z, 0);
    }
  }
  function reset() { slots.length = 0; U.uWobN.value = 0; }

  // ---- shader patches
  const VERT_HEAD = `#define WOB_N ${WOB_N}
uniform int uWobN;
uniform vec4 uWobA[WOB_N]; uniform vec4 uWobB[WOB_N]; uniform vec4 uWobC[WOB_N]; uniform vec4 uWobD[WOB_N]; uniform vec4 uWobE[WOB_N];
varying vec4 vCrk; varying float vCrkR;
`;
  const VERT_BODY = `vec4 wobP = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wobP = instanceMatrix * wobP;
  vec3 wobI = instanceMatrix[3].xyz; // the block's (or cap's) own spot: the whole block bends together
#else
  vec3 wobI = wobP.xyz;
#endif
  vCrk = vec4( 0.0 ); vCrkR = 1.0;
  for ( int i = 0; i < WOB_N; i ++ ) {
    if ( i >= uWobN ) break;
    vec4 A = uWobA[ i ];
    if ( wobI.x < A.x || wobI.x > A.z || wobI.z < A.y || wobI.z > A.w ) continue;
    vec4 B = uWobB[ i ], C = uWobC[ i ], D = uWobD[ i ];
    vCrk = vec4( wobP.xyz - uWobE[ i ].xyz, D.z ); vCrkR = D.w;
    float h = clamp( wobP.y / B.z, 0.0, 1.0 );
    // jelly: squash down and bulge out (or stretch up and slim in), most in the middle floors
    vec2 fromC = wobP.xz - B.xy;
    wobP.xz += fromC * B.w * 1.3 * sin( h * 3.14159 );
    wobP.y *= 1.0 - B.w * h;
    // sway: the top rocks along the hit direction
    wobP.xz += C.xy * C.z * h * h;
    // lean: blocks above the pivot turn over the far edge, like a tree going over
    if ( C.w > 0.0 && wobI.y >= D.x - 0.001 ) {
      float along = dot( wobP.xz - B.xy, C.xy ) - D.y, r = wobP.y - D.x;
      float c = cos( C.w ), s = sin( C.w );
      float along2 = along * c + r * s, r2 = - along * s + r * c;
      wobP.xz += C.xy * ( along2 - along ); wobP.y = D.x + r2;
    }
  }
  vec4 mvPosition = modelViewMatrix * wobP;
  gl_Position = projectionMatrix * mvPosition;
`;
  const FRAG_HEAD = `varying vec4 vCrk; varying float vCrkR;
float wobHash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
float wobNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( wobHash( i ), wobHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( wobHash( i + vec3( 0, 1, 0 ) ), wobHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( wobHash( i + vec3( 0, 0, 1 ) ), wobHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( wobHash( i + vec3( 0, 1, 1 ) ), wobHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;
  const FRAG_BODY = `
  if ( vCrk.w > 0.0 ) { // dark cracks spreading from the hit
    float wd = length( vCrk.xyz ), wk = 1.0 - wd / vCrkR;
    if ( wk > 0.0 ) {
      vec3 q = vCrk.xyz * ${(3 / CS).toFixed(3)};
      float n1 = wobNoise( q ), n2 = wobNoise( q * 2.1 + 5.3 );
      float line = max( 1.0 - smoothstep( 0.0, 0.05, abs( n1 - 0.5 ) ), 0.7 * ( 1.0 - smoothstep( 0.0, 0.04, abs( n2 - 0.5 ) ) ) );
      diffuseColor.rgb *= 1.0 - 0.8 * line * smoothstep( 0.0, 0.3, wk ) * vCrk.w;
    }
  }
`;
  // Patch a compiled shader (call from a material's onBeforeCompile). cracks: also draw the cracks.
  function patch(sh, cracks = true) {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    if (cracks) sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + FRAG_BODY);
  }
  // Make a plain material wobble too (roofs, water tanks, decorations on top of a building).
  function wobbly(mat) {
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); patch(sh, false); };
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|wob';
    return mat;
  }

  return { hit, lean, leanPoint, leanSpeed, endLean, slotOf, update, reset, patch, wobbly, uniforms: U, get active() { return slots.length; } };
}
