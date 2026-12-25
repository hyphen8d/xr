// Xeno: how the creature looks: soft wet skin with a rim of light, marks that glow in the colour of what it eats,
// a glow that follows your hand, a wave of light when it swallows, and big bright eyes.
//   const U = skinUniforms()     shared by the body, lids and eyes. glow colour, touch points, wave, flash
//   skinMaterial(U)  lidMaterial(U)  eyeMaterial(U)
import * as THREE from 'three';

export const skinUniforms = () => ({
  uGlow: { value: new THREE.Color(0x4dffd2) }, uPower: { value: 1 }, uTime: { value: 0 },
  uTouch: { value: [new THREE.Vector4(0, -9, 0, 0), new THREE.Vector4(0, -9, 0, 0)] }, // world position and strength of each hand
  uWave: { value: new THREE.Vector2(9, 0) }, uWaveColor: { value: new THREE.Color(1, 1, 1) }, // z in body units, strength
  uFlash: { value: 0 }, uScale: { value: 1 },
});

export function skinMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 info; varying vec2 vInfo; varying vec3 vRest; varying vec3 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info; vRest = position;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vInfo; varying vec3 vRest; varying vec3 vWorld;
      uniform vec3 uGlow, uWaveColor; uniform float uPower, uTime, uFlash, uScale; uniform vec4 uTouch[2]; uniform vec2 uWave;
      float bumps(vec3 p){ p += 0.35 * sin(p.yzx * 0.37); vec3 s = sin(p); return s.x * s.y * s.z; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float hard = step(0.5, vInfo.y) * step(vInfo.y, 2.5); roughnessFactor = mix(roughnessFactor, 0.16, hard); if (vInfo.y > 2.5 && vInfo.y < 3.5) roughnessFactor = 0.25;
        float skinny = 1.0 - step(0.5, vInfo.y); float peb = bumps(vRest * 105.0) * skinny;
        diffuseColor.rgb *= 1.0 + 0.07 * peb; roughnessFactor -= 0.12 * peb;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hx = dFdx(peb) , hy = dFdy(peb); float fade = clamp(1.0 - length(fwidth(vRest)) * 100.0, 0.0, 1.0);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (hx * r1 + hy * r2) * 0.0016 * uScale * fade; normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); float rim = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 2.6);
          float breathe = 0.82 + 0.18 * sin(uTime * 1.7 + vRest.z * 5.0);
          float g = vInfo.x * uPower * breathe; vec3 e = uGlow * g * 1.25 + mix(uGlow, vec3(1.0), 0.4) * g * g * 0.12;
          e += (uGlow * 0.22 + vec3(0.05, 0.10, 0.2)) * rim * (0.6 + 0.4 * uPower);
          for (int i = 0; i < 2; i++) { float d = length(vWorld - uTouch[i].xyz) / (0.2 * max(0.45, uScale)); float w = exp(-d * d * 1.6) + 0.45 * exp(-pow((d - fract(uTime * 0.9) * 2.4) * 4.0, 2.0)) * (1.0 - fract(uTime * 0.9)); e += uGlow * w * uTouch[i].w * (0.28 + vInfo.x); }
          float wv = exp(-pow((vRest.z - uWave.x) * 5.0, 2.0)) * uWave.y; e += uWaveColor * wv * (0.55 + vInfo.x);
          totalEmissiveRadiance += e; totalEmissiveRadiance = mix(totalEmissiveRadiance, uGlow * 0.6 + 0.9, uFlash); }`);
  };
  return m;
}

export function lidMaterial(U, color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uFlash = U.uFlash; s.uniforms.uGlow = U.uGlow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlash; uniform vec3 uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(uGlow * 0.12 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5), uGlow * 0.6 + 0.9, uFlash);'); };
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
