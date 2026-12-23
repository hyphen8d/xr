// Chess Quest: the view from the hall's windows. The glass works out which way you are looking through it, so the
// city stays far away when you lean (each eye gets its own view). One draw call: sky, stars, moon, drifting clouds,
// two rows of buildings with lights that come and go, and rain on the glass.
import * as THREE from 'three';
import { merge, seeded } from './kit.js';
import { at, WINDOWS, ROOF } from './room.js';

// beam, beamX, beamZ (how far the light leans per metre of height), patch_ and shaft are for skylight.js.
// Everything that changes with the time of day. hemi, rim and lamp are used by hall.js; the light on the board (key) stays nearly the same.
const T = (o) => { for (const k in o) if (typeof o[k] === 'string') o[k] = new THREE.Color(o[k]); return o; };
export const SKIES = {
  sunset: T({ top: '#1c2266', mid: '#b04a7c', low: '#ff9a50', sun: '#ff8a3c', cloud: '#ff9f86', far: '#8a4f7c', near: '#33264f', win: '#ffcf73', clouds: 0.75, stars: 0.35, moon: 0, lit: 0.55, rain: 0, hemiSky: '#dcd4ff', hemiGround: '#5c4a44', hemi: 1.6, rim: '#ff9a62', rimI: 0.9, key: 2.0, lamp: 0.75, beam: '#ff9350', beamX: 0.6, beamZ: -0.5, patch_: 0.2, shaft: 0.12 }),
  night: T({ top: '#070b24', mid: '#142050', low: '#34407c', sun: '#000000', cloud: '#2b3868', far: '#1b2550', near: '#0a0f26', win: '#ffd48a', clouds: 0.5, stars: 1, moon: 1, lit: 0.8, rain: 0, hemiSky: '#aab6ff', hemiGround: '#4c3a3c', hemi: 1.15, rim: '#7f9cff', rimI: 0.7, key: 1.95, lamp: 1.1, beam: '#8ea6ff', beamX: -0.5, beamZ: -0.5, patch_: 0.14, shaft: 0.07 }),
  rain: T({ top: '#262c40', mid: '#4a5268', low: '#7d8094', sun: '#000000', cloud: '#30364a', far: '#4a5168', near: '#1f2436', win: '#ffc778', clouds: 1, stars: 0, moon: 0, lit: 0.72, rain: 1, hemiSky: '#c3cce4', hemiGround: '#54443e', hemi: 1.3, rim: '#a4b2d6', rimI: 0.6, key: 1.95, lamp: 1, beam: '#8d9dc4', beamX: 0.05, beamZ: -0.08, patch_: 0.15, shaft: 0 }),
};

function skyline() { // red: building, green: a lit window, blue: that window's own number. Bottom half = near row, top half = far row
  const w = 2048, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), rnd = seeded(23); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (const [base, tall, wide, cw, ch] of [[h / 2, 150, 46, 3, 4], [h, 175, 92, 5, 7]]) {
    for (let x = 0; x < w;) {
      const bw = Math.min(w - x, wide * (0.55 + rnd() * 0.9)), bh = tall * (0.42 + rnd() ** 2 * 0.58), y = base - bh, roof = rnd(); g.fillStyle = '#f00'; g.fillRect(x, y, bw, bh);
      if (roof < 0.25) { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + bw / 2, y - bw * 0.45); g.lineTo(x + bw, y + 1); g.fill(); } else if (roof < 0.45) { g.fillRect(x + bw * 0.25, y - 12, bw * 0.5, 13); g.fillRect(x + bw * 0.48, y - 34, 2, 24); } else if (roof < 0.55) { g.beginPath(); g.arc(x + bw / 2, y + 1, bw * 0.36, Math.PI, 0); g.fill(); }
      for (let i = x + cw; i < x + bw - cw * 1.6; i += cw * 2.4) for (let j = y + ch; j < base - ch; j += ch * 2) if (rnd() < 0.42) { const b = Math.floor(rnd() * 255), X = Math.round(i), Y = Math.round(j); g.fillStyle = `rgb(255,0,${b})`; g.fillRect(X - 1, Y - 1, cw + 2, ch + 2); g.fillStyle = `rgb(255,255,${b})`; g.fillRect(X, Y, cw, ch); }
      x += bw + (rnd() < 0.25 ? rnd() * wide * 0.25 : 0);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
export function noiseTexture() { // soft clouds that repeat without a seam
  const n = 128, d = new Uint8Array(n * n * 4), rnd = seeded(31), oct = [4, 8, 16, 32].map(k => ({ k, v: Array.from({ length: k * k }, rnd) }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, a = 0.5; for (const { k, v } of oct) { const u = x / n * k, w = y / n * k, i = Math.floor(u), j = Math.floor(w), e = (f) => f * f * (3 - 2 * f), fu = e(u - i), fw = e(w - j), q = (a, b) => v[(b % k) * k + a % k]; s += a * ((q(i, j) * (1 - fu) + q(i + 1, j) * fu) * (1 - fw) + (q(i, j + 1) * (1 - fu) + q(i + 1, j + 1) * fu) * fw); a /= 2; } d.fill(Math.min(255, s / 0.9375 * 255), (y * n + x) * 4, (y * n + x) * 4 + 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createOutside(noise) {
  const s = new THREE.Shape(); s.moveTo(-0.7, 0); s.lineTo(0.7, 0); s.lineTo(0.7, 2); s.absarc(0, 2, 0.7, 0, Math.PI); s.closePath();
  const pane = new THREE.ShapeGeometry(s, 14), o = new THREE.Object3D(); // the shape's uv is its place on the glass in metres
  const g = merge(WINDOWS.map((d, i) => { o.position.copy(at(d, 6.8, 1.2)); o.lookAt(0, 1.2, 0); o.updateMatrixWorld(); return { g: pane, color: new THREE.Color(i / 9, 0, 0), matrix: o.matrixWorld.clone() }; }));
  const uniforms = { uCity: { value: skyline() }, uNoise: { value: noise }, uTime: { value: 0 }, star: { value: new THREE.Vector4() }, starT: { value: -1 }, flash: { value: 0 }, flashAt: { value: new THREE.Vector2() } }; // the last four: skylight.js
  for (const [k, v] of Object.entries(SKIES.sunset)) uniforms[k] = { value: v.isColor ? v.clone() : v };
  const mat = new THREE.ShaderMaterial({ uniforms,
    vertexShader: `varying vec3 vP; varying vec2 vG; void main() { vG = uv + vec2(position.x + position.z, 0.) * 3.; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `
      uniform sampler2D uCity, uNoise; uniform float uTime, flash, clouds, stars, moon, lit, rain; uniform vec3 top, mid, low, sun, cloud, far, near, win; varying vec3 vP; varying vec2 vG;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      // a row of buildings r metres away; ys = lowest and highest metre in the picture, v0 = which half of it
      vec4 row(vec3 d, float r, vec2 ys, float v0, vec3 wall) {
        vec3 p = cameraPosition + d * r / length(d.xz); float v = clamp((p.y - ys.x) / (ys.y - ys.x), 0.004, 0.99), u = atan(p.x, -p.z) / 6.28318 * 5.;
        vec3 t = texture2D(uCity, vec2(u + v0, v0 + v * 0.5)).rgb; float on = step(t.b, lit) * (0.8 + 0.2 * sin(uTime * (0.4 + t.b * 1.3) + t.b * 60.)); // each light breathes slowly on its own
        return vec4(mix(wall, win * 1.3, t.g * t.r * on), t.r);
      }
      void main() {
        vec3 d = normalize(vP - cameraPosition); float wet = 0.;
        if (rain > 0.01) { // drops running down the glass bend the view a little
          vec2 q = vec2(vG.x * 13., vG.y * 0.9); float id = floor(q.x), h = hash(vec2(id, 3.)); q.y += uTime * (0.07 + 0.1 * h) + h * 7.; float f = fract(q.y), x = fract(q.x) - 0.5 + 0.22 * sin(vG.y * 9. + h * 40.);
          wet = smoothstep(0.16, 0.02, abs(x)) * smoothstep(0.02, 0.06, f) * smoothstep(0.75, 0.06, f) * step(0.35, hash(vec2(id, floor(q.y))));
          vec2 b = vG * 34., c = floor(b); float bd = length(fract(b) - 0.5 + 0.3 * (vec2(hash(c), hash(c + 7.)) - 0.5)); wet += 0.7 * smoothstep(0.24, 0.08, bd) * step(0.72, hash(c + 2.)); wet *= rain; d.y += wet * 0.05; d = normalize(d);
        }
        float az = atan(d.x, -d.z) / 6.28318, el = d.y / length(d.xz);
        vec3 c = mix(low, mid, smoothstep(0.03, 0.22, el)); c = mix(c, top, smoothstep(0.14, 0.42, el));
        c += sun * 0.8 * exp(-pow((az - 0.055) * 11., 2.) - pow((el - 0.06) * 6., 2.));
        vec2 s = vec2(az * 260., el * 42.), sc = floor(s); float h = hash(sc); c += stars * step(0.93, h) * smoothstep(0.16, 0.03, length(fract(s) - 0.5)) * (0.6 + 0.4 * sin(uTime * (0.5 + h) + h * 90.)) * smoothstep(0.08, 0.3, el);
        vec2 m = vec2((az + 0.118) * 6.28318, el - 0.3); float md = length(m); c += moon * (vec3(1., 0.95, 0.82) * smoothstep(0.036, 0.033, md) * (0.75 + 0.25 * texture2D(uNoise, m * 9.).r) + vec3(0.2, 0.24, 0.4) * exp(-md * 9.));
        vec2 n = vec2(az * 6., el * 2.4); float k = texture2D(uNoise, n + vec2(uTime * 0.0016, 0.)).r * 0.65 + texture2D(uNoise, n * 2.3 + vec2(uTime * 0.0028, 0.3)).r * 0.35;
        c = mix(c, cloud * (0.75 + 0.5 * k), clouds * smoothstep(0.46, 0.72, k) * smoothstep(0.0, 0.2, el) * 0.85); c += vec3(0.42, 0.5, 0.75) * flash * 0.16 * (0.4 + k);
        vec4 b = row(d, 220., vec2(-16., 62.), 0.5, mix(far, low, 0.25)); c = mix(c, b.rgb, b.a); b = row(d, 70., vec2(-7., 17.), 0., near); c = mix(c, b.rgb, b.a);
        if (rain > 0.01) { c = mix(c, low * 0.8, rain * 0.22); c += rain * 0.05 * smoothstep(0.55, 0.8, texture2D(uNoise, vec2(az * 90., el * 1.6 + uTime * 0.9)).r); c += wet * 0.13 * low; }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  // the glass roof: the same sky overhead, laid out flat above you so it has no pinched middle, and rain running down the slope
  const cone = new THREE.ConeGeometry(ROOF.r, ROOF.h, 36, 1, true); cone.translate(0, ROOF.y + ROOF.h / 2, 0);
  const roof = new THREE.Mesh(cone, new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, // so fireworks far outside show through the glass (celebrate.js)
    vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: `
      uniform sampler2D uNoise; uniform float uTime, clouds, stars, lamp, rain, starT, flash; uniform vec4 star; uniform vec2 flashAt; uniform vec3 top, mid, low, sun, cloud; varying vec3 vP;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      void main() {
        vec3 d = normalize(vP - cameraPosition); float wet = 0.;
        if (rain > 0.01) { // streams down each pane, and drops landing on the glass
          float r = length(vP.xz), a = atan(vP.x, vP.z) * 38.2, id = floor(a), h = hash(vec2(id, 5.)), f = fract(r * 0.5 - uTime * (0.1 + 0.12 * h) + h * 9.);
          wet = 0.6 * smoothstep(0.1 + 0.06 * f, 0.02, abs(fract(a) - 0.5 + 0.09 * sin(r * 2.3 + h * 30.) + 0.3 * (h - 0.5))) * smoothstep(0.35, 0.95, f) * smoothstep(1., 0.98, f) * step(0.5, h) * smoothstep(1., 3., r);
          vec2 q = vP.xz * 5., c = floor(q); float t = uTime * 0.8 + hash(c) * 20., n = floor(t), k = fract(t); vec2 o = vec2(hash(c + n), hash(c + n + 9.)) * 0.5 + 0.25; float dl = length(fract(q) - o);
          wet += smoothstep(0.05, 0.02, abs(dl - k * 0.24)) * (1. - k) * step(0.5, hash(c + n * 1.7)); wet *= rain; d.xz += wet * 0.06;
        }
        vec2 p = d.xz / (max(d.y, 0.) + 0.3); float up = smoothstep(0.35, 1., d.y);
        vec3 c = mix(mix(mid, top, 0.55), top, up); c += sun * 0.22 * smoothstep(0.2, 2.2, -p.y);
        for (float i = 0.; i < 2.; i++) { // a few bright stars and many small ones
          vec2 s = p * (15. + 22. * i) + i * 7., sc = floor(s); float h = hash(sc + 40.), z = hash(sc + 11.); c += stars * step(0.84 - 0.24 * i, h) * (0.25 + 0.75 * z * z) * smoothstep(0.05 + 0.06 * z, 0.015, length(fract(s) - 0.5 - 0.7 * (vec2(hash(sc), hash(sc + 3.)) - 0.5))) * (0.75 + 0.25 * sin(uTime * (0.4 + h) + h * 90.));
        }
        float band = p.x * 0.75 + p.y * 0.66 + 0.25; c += stars * vec3(0.10, 0.11, 0.2) * exp(-band * band * 5.) * (0.25 + texture2D(uNoise, p * 0.6).r) * smoothstep(0.3, 1., stars); // the Milky Way, only at night
        float k = texture2D(uNoise, p * 0.2 + vec2(uTime * 0.0012, 0.)).r * 0.65 + texture2D(uNoise, p * 0.47 + vec2(uTime * 0.002, 0.3)).r * 0.35;
        c = mix(c, cloud * (0.6 + 0.5 * k), clouds * smoothstep(0.48, 0.74, k) * 0.7);
        if (starT > 0.) { // a shooting star: a thin bright head with a tail that thins out behind it
          float L = length(star.zw), hd = starT * L; vec2 u = star.zw / L, w = p - star.xy; float s = dot(w, u), b = smoothstep(hd - 0.55, hd, s) * step(s, hd), e = abs(dot(w, vec2(-u.y, u.x)));
          c += vec3(0.8, 0.9, 1.) * sin(starT * 3.1416) * (1.5 * b * b * smoothstep(0.002 + 0.006 * b, 0., e) + 0.5 * smoothstep(0.013, 0., length(w - u * hd)));
        }
        if (flash > 0.) { vec2 w = p - flashAt; c += vec3(0.42, 0.5, 0.75) * flash * 0.6 * (0.15 + k * k) * (0.25 + exp(-dot(w, w) * 1.6)); } // lightning far off, inside the clouds
        c += wet * 0.16 * low;
        c += vec3(1., 0.62, 0.3) * 0.018 * lamp * smoothstep(0.75, 0.2, d.y); // a breath of lamplight on the lower glass
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  return { mesh: new THREE.Mesh(g, mat), roof, uniforms };
}
