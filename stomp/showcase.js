// Monster showcase for the menu: your picked monster stands on a glowing pedestal next to the
// menu panel, breathing and looking around. Picking a monster pops it in with a roar.
// It blinks, snorts little puffs and fidgets in its own way (personality.js); a pick shows off its victory pose.
// Only used while the menu is open (not in VR).
import * as THREE from 'three';
import { MonsterRig } from './monster.js?v=4';
import { Face, Puffs, bodyPose, personaOf, nostrils, fitArms } from './personality.js?v=2';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = v3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _up = v3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const ease = (p) => p * p * (3 - 2 * p);

const STAND = 1.25;     // same eye height as the desktop monster
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Card portraits for the menu: each monster drawn by the same rig as the 3D showcase, so the cards
// always match the real monster (claws, colours, hat). Drawn once into a small image, not every frame.
export class Portraits {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8f5a, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 6, 5); this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.rig = new MonsterRig(this.group, { head: true, arms: true, renderOrder: 0 });
    this.face = new Face();
  }
  // returns a data URL of monster M, head and shoulders, on a clear background (size: css px, square)
  draw(renderer, M, dress = () => {}, size = 120) {
    const pr = renderer.getPixelRatio(), px = Math.round(size * pr), canvas = renderer.domElement;
    if (canvas.width < px || canvas.height < px) return null;
    this.rig.build(M); this.rig.snapFeet(); this.rig.lastRoot = null;
    this.face.attach(this.rig.head, M); dress(this.rig.head);
    const yaw = Math.PI - 0.38, unit = 1, base = v3(0, 0, 0), k = STAND / 1.6;
    const pose = bodyPose('idle', 0, 0, 0);
    const headQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, yaw + 0.1, 0, 'YXZ'));
    const toWorld = (x, y, z) => v3(x, y, z).multiplyScalar(k).applyAxisAngle(_up, yaw).add(base);
    for (let i = 0; i < 20; i++) {
      const hands = pose.hands.map((h) => ({ pos: toWorld(h.x, h.y, h.z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, yaw + h.ry, 0, 'YXZ')) }));
      fitArms(this.rig, hands, yaw, unit, STAND);
      this.rig.update(1 / 30, { head: v3(0, STAND, 0), yaw, ground: 0, unit, stand: STAND, eye: STAND, beat: -1, headQuat, hands });
    }
    const cam = this.camera; cam.aspect = 1; cam.updateProjectionMatrix();
    const a = yaw - Math.PI, d = 1.3;              // the rig faces the camera at this angle (as in the showcase)
    cam.position.set(Math.sin(a) * d, 1.3, Math.cos(a) * d);
    cam.lookAt(0, 1.04, 0);
    // draw into the bottom-left corner of the game canvas, copy it out, then put the canvas back
    const vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4()), st = renderer.getScissorTest();
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.setViewport(0, 0, size, size); renderer.setScissor(0, 0, size, size); renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
    renderer.render(this.scene, cam);
    const out = document.createElement('canvas'); out.width = out.height = px;
    out.getContext('2d').drawImage(canvas, 0, canvas.height - px, px, px, 0, 0, px, px);
    renderer.setViewport(vp); renderer.setScissor(sc); renderer.setScissorTest(st); renderer.setClearColor(cc, ca); renderer.autoClear = auto;
    return out.toDataURL('image/png');
  }
}

export class Showcase {
  constructor() {
    // its own little scene, drawn on top of the city so nothing ever stands in front of the monster
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8f5a, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(4, 8, 3); this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    this.group = new THREE.Group(); this.group.visible = false; this.scene.add(this.group);
    this.rig = new MonsterRig(this.group, { head: true, arms: true, renderOrder: 0 });
    // pedestal: a glowing ring and a soft disc under the monster's feet
    this.discMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), this.discMat);
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.012; this.group.add(disc);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 48, 1), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.016; this.group.add(this.ring);
    // a soft glow in the monster's colours behind it, so it stands out from the busy city
    this.glowMat = new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    this.glow = new THREE.Sprite(this.glowMat); this.glow.renderOrder = -1; this.glow.scale.set(3.6, 3.6, 1); this.group.add(this.glow);
    this.face = new Face(); this.puffs = new Puffs(this.scene, 16, 2);
    this.onSnort = null;                       // (M) => play the snort sound, if audio is on
    this.act = null; this.actT = 0; this.nextAct = 7; this.nextSnort = 4;
    this.nl = v3(); this.nr = v3();
    this.t = 0; this.angle = 0.6; this.pop = 1; this.roarT = 0; this.monster = null;
    this.pos = v3(0, 0, 0);
  }
  build(M) {
    this.monster = M;
    this.rig.build(M); this.rig.snapFeet(); this.rig.lastRoot = null;
    this.face.attach(this.rig.head, M);
    const glow = new THREE.Color(M.glow || M.spike);
    this.ringMat.color.copy(glow); this.glowMat.color.copy(glow).lerp(new THREE.Color(0xffffff), 0.35); this.discMat.color.copy(new THREE.Color(M.skin));
    // menu: name tag under the pedestal and a colour wash in the monster's colours
    const css = (c) => '#' + new THREE.Color(c).getHexString();
    const name = document.getElementById('stageName'), tag = document.getElementById('stageBreath'), menu = document.getElementById('menu');
    if (name) name.textContent = M.name;
    if (tag) tag.textContent = `${M.emoji} ${M.breathName}`;
    if (menu) { menu.style.setProperty('--wash', css(M.glow || M.skin)); menu.style.setProperty('--wash2', css(M.skin)); }
  }
  // a new monster was picked: pop in with a roar
  pick(M) {
    this.build(M);
    this.pop = 0; this.roarT = 1.0; this.rig.roar();
    this.act = personaOf(M).pose; this.actT = 0; this.actDur = 2.6; this.nextAct = 9; this.nextSnort = 3.2;
  }
  hide() { this.group.visible = false; }

  // draw the monster so it stands in the middle of the stage element (screen px), over what is already drawn
  render(renderer, dt, sx, sy, W, H) {
    this.angle += dt * 0.18;
    const a = Math.sin(this.angle) * 0.55;       // swing gently from side to side, never behind
    const cam = this.camera, d = 4.4, h = 1.7;
    cam.aspect = W / H;
    cam.position.set(this.pos.x + Math.sin(a) * d, h, this.pos.z + Math.cos(a) * d);
    cam.lookAt(this.pos.x, 0.8, this.pos.z);
    cam.setViewOffset(W, H, W / 2 - sx, H / 2 - sy, W, H);
    this.update(dt, a);
    const auto = renderer.autoClear;
    renderer.autoClear = false; renderer.clearDepth();
    renderer.render(this.scene, cam);
    renderer.autoClear = auto;
  }

  update(dt, camAngle) {
    if (!this.monster) return;
    this.group.visible = true;
    this.t += dt;
    this.pop = Math.min(1, this.pop + dt * 2.6);
    const pp = this.pop, bounce = pp < 1 ? 1 - Math.cos(pp * Math.PI * 2.5) * (1 - pp) * 0.35 : 1;
    const unit = (0.55 + 0.45 * ease(pp)) * bounce;
    this.roarT = Math.max(0, this.roarT - dt);
    const roar = Math.sin(clamp(this.roarT / 1.0, 0, 1) * Math.PI);
    const M = this.monster, P = personaOf(M);

    // personality: a fidget now and then, snorts, blinks
    this.nextAct -= dt; this.nextSnort -= dt;
    if (!this.act && this.nextAct <= 0) { this.act = P.fidget; this.actT = 0; this.actDur = P.fidget === 'shiver' ? 1.1 : 1.6; this.nextAct = 8 + Math.random() * 5; }
    let p = 0;
    if (this.act) { this.actT += dt; p = this.actT / this.actDur; if (p >= 1) { this.act = null; p = 0; } }
    const pose = bodyPose(this.act || 'idle', p, this.t, this.act ? roar * 0.3 : roar);
    this.face.update(dt, (this.act === P.pose && roar > 0.3) || this.act === 'shiver' ? 0.6 : 0);

    // face the camera, with a slow look around
    const yaw = camAngle + Math.PI + Math.sin(this.t * 0.7) * 0.25 * pose.look + pose.spin;
    const look = Math.sin(this.t * 0.9) * 0.35 * (1 - roar) * pose.look;
    _e.set(pose.pitch, yaw + look, pose.roll);
    const headQuat = new THREE.Quaternion().setFromEuler(_e);

    // claws: relaxed sway, thrown up high on a roar, or the fidget's moves
    const k = unit * STAND / 1.6;
    const base = _v.copy(this.pos); base.y += pose.hop * k;
    const toWorld = (x, y, z) => v3(x, y, z).multiplyScalar(k).applyAxisAngle(_up, yaw).add(base);
    const hands = pose.hands.map((h) => ({ pos: toWorld(h.x, h.y, h.z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, yaw + h.ry, 0, 'YXZ')) }));

    fitArms(this.rig, hands, yaw, unit, STAND);
    this.rig.update(dt, {
      head: v3(base.x, base.y + STAND * unit, base.z), yaw, ground: base.y, unit, stand: STAND, eye: STAND, beat: -1, headQuat, hands,
    });
    if (this.nextSnort <= 0 && this.rig.head && !this.act) {
      this.nextSnort = 5 + Math.random() * 4;
      nostrils(this.rig.head, this.nl, this.nr);
      this.puffs.snort(M, this.nl, this.nr, _v.set(-Math.sin(yaw), 0, -Math.cos(yaw)), k * 2.4, 0.8);
      if (this.onSnort) this.onSnort(M);
    }
    this.puffs.update(dt);
    this.ring.rotation.z += dt * 0.8;
    this.glow.position.set(this.pos.x - Math.sin(camAngle) * 1.2, 0.9, this.pos.z - Math.cos(camAngle) * 1.2);
    this.glowMat.opacity = 0.5 + roar * 0.3;
    this.ringMat.opacity = 0.6 + Math.sin(this.t * 3) * 0.25 + roar * 0.3;
  }
}
