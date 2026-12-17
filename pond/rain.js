// Blossom Pond: a light, gentle rain (Matthew, 2026-12-17). Works by day and by night.
//   - thin soft streaks falling all around where you sit: ONE draw call. Every streak moves in the
//     vertex shader from the clock, so nothing is updated per frame on the CPU
//   - little rings where the drops land on the pond, a greyer sky and mistier distance: scene.js (g.setRain)
//   - the sound of it (a soft hiss, drops pattering on leaves, plinks on the pond): audio.js (snd.setRain)
// Rain fades in and out over a few seconds. No streak comes closer than about a metre and a half,
// so nothing falls through your face in the headset.
//
//   const rain = createRain({ scene, garden, snd, center });   rain.set(true | false, instant)   rain.update(dt)
//   center = an Object3D whose position the rain stays around (the dolly, so head moves don't drag it)
import * as THREE from 'three';

const COUNT = 1500, TOP = 9, NEAR = 1.4, FAR = 17;

export function createRain({ scene, garden, snd, center }) {
  const corners = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
  const pos = new Float32Array(COUNT * 6 * 3), drop = new Float32Array(COUNT * 6 * 4), corner = new Float32Array(COUNT * 6 * 2);
  let seed = 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < COUNT; i++) {
    // more drops close by (where you can see them) than far away
    const a = rnd() * Math.PI * 2, r = NEAR + (FAR - NEAR) * Math.pow(rnd(), 1.35);
    const d = [Math.cos(a) * r, Math.sin(a) * r, rnd() * TOP, 4.2 + rnd() * 1.6];
    for (let k = 0; k < 6; k++) { drop.set(d, (i * 6 + k) * 4); corner.set(corners[k], (i * 6 + k) * 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); // unused (the shader places everything)
  geo.setAttribute('drop', new THREE.BufferAttribute(drop, 4));
  geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  const U = { time: { value: 0 }, amount: { value: 0 }, center: { value: new THREE.Vector3() }, color: { value: new THREE.Color(0xe4ecf4) }, opacity: { value: 0.5 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 drop; attribute vec2 corner; uniform float time, amount; uniform vec3 center; varying float vA, vT;
      void main(){
        float y = ${TOP.toFixed(1)} - mod(drop.z + time * drop.w, ${TOP.toFixed(1)});
        vec3 dir = normalize(vec3(0.08, -1.0, 0.05));                 // a breath of wind slants it a little
        vec3 base = vec3(center.x + drop.x + 0.08 * y, y, center.z + drop.y + 0.05 * y);
        vec3 toCam = cameraPosition - base; float dist = length(toCam);
        vec3 side = normalize(cross(dir, toCam)) * (0.0035 + dist * 0.0004); // a touch wider far off, so it doesn't flicker
        vec3 p = base - dir * 0.3 * corner.y + side * corner.x;
        float on = step(fract(drop.z * 7.31 + drop.w * 3.7), amount); // drops join in one by one as the rain starts
        vA = on * smoothstep(${NEAR.toFixed(1)}, 2.6, dist) * (1.0 - smoothstep(13.0, ${FAR.toFixed(1)}, dist)) * smoothstep(0.0, 0.5, y);
        vT = corner.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 color; uniform float opacity; varying float vA, vT;
      void main(){ float a = opacity * vA * (1.0 - vT * 0.85); if (a < 0.01) discard; gl_FragColor = vec4(color, a); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh);

  let target = 0, level = 0, t = 0;
  function set(on, instant = false) { target = on ? 1 : 0; if (instant) level = target; snd.setRain(target); } // instant: already raining when the garden opens
  function update(dt) {
    t += dt; U.time.value = t;
    if (level !== target) level = target > level ? Math.min(target, level + dt / 4) : Math.max(target, level - dt / 3);
    mesh.visible = level > 0.001;
    U.amount.value = Math.min(1, level * 1.15);
    garden.setRain(level);
    center.getWorldPosition(U.center.value);
  }
  // night: dimmer, bluer streaks; day: pale silver
  function setNight(n) { U.color.value.setHex(n ? 0x8c9cc4 : 0xe4ecf4); U.opacity.value = n ? 0.4 : 0.5; }
  return { set, update, setNight, mesh, get level() { return level; }, get on() { return target > 0; } };
}
