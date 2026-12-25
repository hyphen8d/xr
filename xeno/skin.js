// Xeno: how the creature looks: soft wet skin with a rim of light, marks that glow in the colour of what it eats,
// a glow that follows your hand, a wave of light when it swallows, and big bright eyes.
//   const U = skinUniforms()     shared by the body, lids and eyes. glow colour, touch points, wave, flash
//   skinMaterial(U)  lidMaterial(U)  eyeMaterial(U)
import * as THREE from 'three';

export const skinUniforms = () => ({
  uGlow: { value: new THREE.Color(0x4dffd2) }, uPower: { value: 1 }, uTime: { value: 0 },
  uTouch: { value: [new THREE.Vector4(0, -9, 0, 0), new THREE.Vector4(0, -9, 0, 0)] }, // world position and strength of each hand
  uWave: { value: new THREE.Vector2(9, 0) }, uWaveColor: { value: new THREE.Color(1, 1, 1) }, // z in body units, strength
  uLit: { value: new THREE.Vector3(0, 0, 0) }, uLitColor: { value: new THREE.Color(1, 1, 1) }, // light from fruit inside the body: how full it is behind and in front of a line, and that line's z in body units
  uGulp: { value: new THREE.Vector4(0, 0, 0, 0) }, uGulpSize: { value: new THREE.Vector2(0.2, 0) }, // a ball of light inside it (meal.js): where (body units) and how strong; how wide, and how far the skin bulges over it
  uSpread: { value: new THREE.Vector4(0, 0, 0, 1) }, // light spreading from its belly: from which z, how far it has come, strength, and how much shorter the way to the nose is than to the tail
  uWarm: { value: new THREE.Vector3(-9, 0, 0) }, // violet light in its marks (warm.js): lit up to this height (y in body units), strength, and the shine when it is full
  uFlash: { value: 0 }, uScale: { value: 1 },
  uSkinA: { value: [0, 0, 0].map(() => new THREE.Color()) }, uSkinB: { value: [0, 0, 0].map(() => new THREE.Color()) }, uPatA: { value: 0 }, uPatB: { value: 0 }, uSweep: { value: -9 }, // the skin before and after, and how far the change has come (z in body units)
});

// Skins he can put on it (wear.js): dark, middle and light, and a pattern. Its light keeps its own colour: that shows its power.
export const SKINS = {
  own: { colors: [0x000000, 0x000000, 0x000000], pattern: 0 },
  reef: { colors: [0x7a1f33, 0xf0703f, 0xfff0d2], pattern: 1 },
  ember: { colors: [0x0b0910, 0x2c2230, 0xb08a78], pattern: 2 },
};

// Scales: a tiling patch of rounded plates. red, green = slope, blue = height, alpha = a shade for each plate
function scales() {
  const N = 256, G = 9, h = new Float32Array(N * N), id = new Float32Array(N * N); let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pts = Array.from({ length: G * G }, () => [rnd(), rnd(), rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * G, v = y / N * G, cx = Math.floor(u), cy = Math.floor(v); let d1 = 9, d2 = 9, k = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = pts[(cy + j + G) % G * G + (cx + i + G) % G], d = Math.hypot(cx + i + 0.15 + q[0] * 0.7 + ((cy + j) & 1 ? 0.25 : -0.25) * (G % 2 ? 0 : 1) - u, cy + j + 0.15 + q[1] * 0.7 - v); if (d < d1) { d2 = d1; d1 = d; k = q[2]; } else if (d < d2) d2 = d; }
    const e = Math.min(1, (d2 - d1) / 0.75); h[y * N + x] = e * e * (3 - 2 * e) * 0.75 + 0.25 * Math.max(0, 1 - d1 * d1 * 1.6); id[y * N + x] = k;
  }
  for (let r = 0; r < 3; r++) { const o = h.slice(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let t = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += o[(y + j + N) % N * N + (x + i + N) % N]; h[y * N + x] = t / 9; } } // round them off
  const D = new Uint8Array(N * N * 4), at = (x, y) => h[(y + N) % N * N + (x + N) % N], b = (v) => Math.max(0, Math.min(255, (v / 40 + 0.5) * 255));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; D[k] = b((at(x + 1, y) - at(x - 1, y)) * N / 2); D[k + 1] = b((at(x, y + 1) - at(x, y - 1)) * N / 2); D[k + 2] = at(x, y) * 255; D[k + 3] = id[y * N + x] * 255; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}

export function skinMaterial(U) {
  const own = { uScales: { value: scales() }, uHide: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 info; attribute vec3 spot; attribute vec2 mark; varying vec2 vInfo; varying vec3 vSpot; varying vec2 vMark; varying vec3 vRest; varying vec3 vRestN; varying vec3 vWorld; uniform vec4 uGulp; uniform vec2 uGulpSize;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (uGulpSize.y > 0.0 && info.y < 0.5) { vec3 gv = position - uGulp.xyz; transformed += normal * uGulpSize.y * exp(-dot(gv, gv) / 0.022); }\nvInfo = info; vSpot = spot; vMark = mark; vRest = position; vRestN = normal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vInfo; varying vec3 vSpot; varying vec2 vMark; varying vec3 vRest; varying vec3 vRestN; varying vec3 vWorld; uniform sampler2D uScales; uniform float uHide;
      uniform vec3 uGlow, uWaveColor; uniform float uPower, uTime, uFlash, uScale; uniform vec4 uTouch[2]; uniform vec2 uWave; uniform vec3 uLit, uLitColor, uWarm; uniform vec4 uGulp, uSpread; uniform vec2 uGulpSize;
      uniform vec3 uSkinA[3], uSkinB[3]; uniform float uPatA, uPatB, uSweep;
      vec3 dressed(vec3 c, vec3 dk, vec3 md, vec3 lt, float pat, vec3 p) {
        if (pat < 0.5) return c; float l = dot(c, vec3(0.3, 0.6, 0.1)); vec3 o = mix(mix(dk, md, smoothstep(0.0, 0.14, l)), lt, smoothstep(0.3, 0.62, l));
        if (pat < 1.5) { float w = sin(p.z * 15.0 + sin(p.y * 7.0) * 0.9), up = 1.0 - smoothstep(0.3, 0.62, l); o = mix(o, lt, smoothstep(0.62, 0.72, w) * up); o = mix(o, dk, smoothstep(0.42, 0.5, w) * (1.0 - smoothstep(0.62, 0.7, w)) * up); }
        else { vec3 s = p * 9.0 + 0.9 * sin(p.yzx * 6.0); float v = abs(sin(s.x + sin(s.z)) * cos(s.y + s.z * 0.5)); o = mix(vec3(1.0, 0.2, 0.03), o, smoothstep(0.03, 0.09, v)); }
        return o; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float swept = smoothstep(uSweep - 0.03, uSweep + 0.03, vRest.z); if (vInfo.y < 0.5) diffuseColor.rgb = mix(dressed(diffuseColor.rgb, uSkinA[0], uSkinA[1], uSkinA[2], uPatA, vRest), dressed(diffuseColor.rgb, uSkinB[0], uSkinB[1], uSkinB[2], uPatB, vRest), swept);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float hard = step(0.5, vInfo.y) * step(vInfo.y, 2.5); roughnessFactor = mix(roughnessFactor, 0.16, hard); if (vInfo.y > 2.5 && vInfo.y < 3.5) roughnessFactor = 0.25;
        float skinny = 1.0 - step(0.5, vInfo.y);
        // scales, laid on from the three sides and blended: big and raised on the back, fine and flat on the face and belly
        vec3 sn = normalize(vRestN), sw = pow(abs(sn), vec3(4.0)); sw /= sw.x + sw.y + sw.z; vec3 sp = vRest * 4.2;
        vec4 tx = texture2D(uScales, sp.zy), ty = texture2D(uScales, sp.xz), tz = texture2D(uScales, sp.xy);
        vec3 slope = (vec3(0.0, tx.y - 0.5, tx.x - 0.5) * sw.x + vec3(ty.x - 0.5, 0.0, ty.y - 0.5) * sw.y + vec3(tz.x - 0.5, tz.y - 0.5, 0.0) * sw.z) * 40.0 * 4.2;
        float plate = tx.b * sw.x + ty.b * sw.y + tz.b * sw.z, shade = tx.a * sw.x + ty.a * sw.y + tz.a * sw.z, rough = skinny * uHide * (0.35 + 0.65 * smoothstep(-0.3, 0.7, sn.y));
        float away = length(vSpot), pa = max(fwidth(away), 0.04), px = max(fwidth(vMark.x), 0.02), spotK = skinny * max(1.0 - smoothstep(1.0 - pa, 1.0 + pa, away), smoothstep(-px, px, vMark.x));
        float py = max(fwidth(vMark.y), 0.03), gum = skinny * smoothstep(0.5 - py, 0.5 + py, vMark.y), lip = skinny * smoothstep(0.0, 0.5, vMark.y) * (1.0 - gum);
        rough *= (1.0 - gum) * (1.0 - spotK * 0.7) * (1.0 - lip * 0.8);
        diffuseColor.rgb *= 1.0 + rough * ((shade - 0.5) * 0.3 + (plate - 0.75) * 0.34);
        diffuseColor.rgb *= 1.0 - 0.35 * skinny * max(1.0 - smoothstep(1.0, 1.7, away), smoothstep(-0.5, 0.0, vMark.x)) * (1.0 - spotK) - 0.45 * lip * lip;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.09, 0.22), vec3(0.09, 0.008, 0.05), clamp(vMark.y - 0.9, 0.0, 1.0)), gum);
        roughnessFactor = mix(roughnessFactor, 0.55 - 0.16 * plate, rough); roughnessFactor = mix(roughnessFactor, 0.6, gum);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hx = dot(slope, dFdx(vRest)), hy = dot(slope, dFdy(vRest));
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (hx * r1 + hy * r2) * 0.0035 * uScale * rough; normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.6);
          float breathe = 0.82 + 0.18 * sin(uTime * 1.7 + vRest.z * 5.0);
          float lit = max(vInfo.x, spotK * 0.9); float g = lit * uPower * breathe; vec3 e = uGlow * g * 1.25 + mix(uGlow, vec3(1.0), 0.4) * g * g * 0.12;
          e += (uGlow * 0.22 + vec3(0.05, 0.10, 0.2)) * rim * (0.6 + 0.4 * uPower) * (1.0 - gum) * step(vInfo.y, 3.5);
          for (int i = 0; i < 2; i++) { float d = length(vWorld - uTouch[i].xyz) / (0.2 * max(0.45, uScale)); float w = exp(-d * d * 1.6) + 0.45 * exp(-pow((d - fract(uTime * 0.9) * 2.4) * 4.0, 2.0)) * (1.0 - fract(uTime * 0.9)); e += uGlow * w * uTouch[i].w * (0.28 + lit); }
          float wv = exp(-pow((vRest.z - uWave.x) * 5.0, 2.0)) * uWave.y; e += uWaveColor * wv * (0.55 + lit);
          vec3 gv = vRest - uGulp.xyz; float ball = min(1.0, exp(-dot(gv, gv) / (uGulpSize.x * uGulpSize.x)) * uGulp.w) * step(vInfo.y, 0.5); // its color takes over from the skin's, or it would look white on a pale belly
          float far = vRest.z - uSpread.x; far = far > 0.0 ? far * uSpread.w : -far; ball = max(ball, exp(-pow((far - uSpread.y) * 6.0, 2.0)) * uSpread.z * 0.9 * step(vInfo.y, 0.5)); diffuseColor.rgb *= 1.0 - 0.9 * ball; e = mix(e, uWaveColor * (0.85 + 0.4 * ball), ball);
          { // full of light: its own skin goes darker, and the light shows through at the edges, in veins under the scales and in its marks
            float full = mix(uLit.x, uLit.y, smoothstep(-0.05, 0.05, vRest.z - uLit.z)); full = max(full, uSpread.z * (1.0 - smoothstep(uSpread.y - 0.18, uSpread.y, far))) * step(vInfo.y, 0.5); float edge = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 1.8);
            vec3 q = vRest * 5.0; float v1 = abs(sin(q.x * 1.3 + sin(q.y * 1.7 + 1.0) * 1.2 + sin(q.z * 1.1) * 1.3)), v2 = abs(sin(q.z * 1.6 + sin(q.x * 1.4) * 1.1 + sin(q.y * 1.2 + 2.0) * 1.4));
            float vein = (pow(1.0 - v1, 9.0) + 0.7 * pow(1.0 - v2, 11.0)) * (1.0 - lit) * (1.0 - lip), beat = 0.84 + 0.16 * sin(uTime * 2.2 - vRest.z * 4.0);
            float pale = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); vec3 deep = diffuseColor.rgb * mix(diffuseColor.rgb / max(0.05, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), vec3(1.0), 0.2) * 0.85; deep = mix(deep, deep * uLitColor * 1.1, 0.75 * smoothstep(0.15, 0.6, pale)); float glow = full * sqrt(full); // pale skin, like the belly, lets the most light through
            diffuseColor.rgb = mix(diffuseColor.rgb, deep, min(1.0, full * 1.4) * (1.0 - gum)); e *= 1.0 - 0.35 * full;
            e += uLitColor * glow * beat * (0.55 * edge + 1.1 * vein + 0.75 * smoothstep(0.15, 0.6, pale) * (1.0 - lit)) + mix(uLitColor, vec3(1.0), 0.25) * glow * lit * beat * 0.9; }
          { float a = vRest.y - uWarm.x, m = min(1.0, lit) * uWarm.y; vec3 v = vec3(0.62, 0.36, 1.0); // stroked: its marks go dark, then light up one by one in violet behind a thin bright line
            diffuseColor.rgb *= 1.0 - 0.8 * m; e = mix(e, mix(uGlow * 0.15, v * (1.15 + 0.5 * uWarm.z), 1.0 - smoothstep(-0.02, 0.02, a)), m);
            e += v * skinny * uWarm.y * (0.9 * exp(-pow(a * 30.0, 2.0)) * (1.0 - uWarm.z) + 1.5 * rim * uWarm.z); }
          e += uGlow * exp(-pow((vRest.z - uSweep) * 14.0, 2.0)); e *= 1.0 - 0.85 * gum; totalEmissiveRadiance += e; totalEmissiveRadiance = mix(totalEmissiveRadiance, uGlow * 0.6 + 0.9, uFlash); }`);
  };
  m.userData.hide = own.uHide; return m;
}

export function lidMaterial(U, color, lash = 1) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, side: THREE.DoubleSide }); m.customProgramCacheKey = () => `xeno-lid${lash}`;
  m.onBeforeCompile = (s) => { s.uniforms.uFlash = U.uFlash; s.uniforms.uGlow = U.uGlow; // a dark lash line along the edge that meets the other lid
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = position.y / length(position);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; uniform float uFlash; uniform vec3 uGlow;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= mix(${lash ? '0.12' : '0.7'}, 1.0, smoothstep(0.03, 0.16, vEdge)) * (0.86 + 0.14 * smoothstep(0.2, 0.7, vEdge));`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(uGlow * 0.12 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5), uGlow * 0.6 + 0.9, uFlash);'); };
  return m;
}

// The eye faces +z in its own space. uLook is where the pupil points, uPupil how wide it is.
export function eyeMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { uGlow: U.uGlow, uTime: U.uTime, uFlash: U.uFlash, uLook: { value: new THREE.Vector3(0, 0, 1) }, uPupil: { value: 0.5 } },
    vertexShader: `varying vec3 vP, vN, vV; void main(){ vP = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vP, vN, vV; uniform vec3 uGlow, uLook; uniform float uTime, uPupil, uFlash;
      void main(){ vec3 L = normalize(uLook), X = normalize(cross(vec3(0.0, 1.0, 0.0), L)), Y = cross(L, X); vec3 N = normalize(vN), V = normalize(vV);
        float a = acos(clamp(dot(normalize(vP), L), -1.0, 1.0)), q = atan(dot(vP, Y), dot(vP, X)); // angle out from the pupil
        float iris = 1.12, pup = mix(0.26, 0.8, uPupil); float px = pup * (1.0 - 0.10 * (1.0 - uPupil) * abs(cos(q)) * 3.0);
        float ray = 0.5 + 0.5 * sin(q * 26.0 + sin(q * 7.0) * 2.0) * 0.6 + 0.2 * sin(q * 61.0); float t = clamp((a - px) / (iris - px), 0.0, 1.0);
        vec3 inner = mix(uGlow, vec3(1.0, 0.72, 0.12), 0.72), outer = mix(uGlow * 0.4, vec3(0.75, 0.22, 0.02), 0.6);
        vec3 c = mix(inner, outer, smoothstep(0.0, 0.9, t)) * (0.72 + 0.4 * ray); c += inner * 0.5 * smoothstep(0.9, 0.2, dot(vP, Y) + 0.5) * (1.0 - t); // lit from below, like a gem
        c = mix(vec3(0.008, 0.01, 0.03), c, smoothstep(px - 0.035, px + 0.035, a)); c = mix(c, vec3(0.01, 0.02, 0.06), smoothstep(iris - 0.12, iris, a)); c = mix(c, vec3(0.10, 0.22, 0.34), smoothstep(iris + 0.02, iris + 0.14, a));
        c *= 0.72 + 0.28 * smoothstep(-0.4, 0.8, N.y);
        vec3 r = reflect(-V, N); c += vec3(1.0) * smoothstep(0.90, 0.93, dot(r, normalize(vec3(-0.35, 0.75, 0.62)))) + vec3(0.75, 0.9, 1.0) * 0.6 * smoothstep(0.965, 0.98, dot(r, normalize(vec3(0.5, -0.1, 0.8)))) + vec3(0.25, 0.4, 0.6) * pow(1.0 - max(dot(N, V), 0.0), 3.0);
        gl_FragColor = vec4(mix(c, uGlow * 0.6 + 0.9, uFlash), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
