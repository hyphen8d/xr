// Monster showcase for the menu: your picked monster stands on a glowing pedestal next to the
// menu panel, breathing and looking around. Picking a monster pops it in with a roar.
// Only used while the menu is open (not in VR).
import * as THREE from 'three';
import { MonsterRig } from './monster.js?v=1';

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
    this.t = 0; this.angle = 0.6; this.pop = 1; this.roarT = 0; this.monster = null;
    this.pos = v3(0, 0, 0);
  }
  build(M) {
    this.monster = M;
    this.rig.build(M); this.rig.snapFeet(); this.rig.lastRoot = null;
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
    const p = this.pop, bounce = p < 1 ? 1 - Math.cos(p * Math.PI * 2.5) * (1 - p) * 0.35 : 1;
    const unit = (0.55 + 0.45 * ease(p)) * bounce;
    this.roarT = Math.max(0, this.roarT - dt);
    const roar = Math.sin(clamp(this.roarT / 1.0, 0, 1) * Math.PI);

    // face the camera, with a slow look around
    const yaw = camAngle + Math.PI + Math.sin(this.t * 0.7) * 0.25;
    const look = Math.sin(this.t * 0.9) * 0.35 * (1 - roar);
    _e.set(-0.08 + roar * 0.3, yaw + look, Math.sin(this.t * 1.3) * 0.06);
    const headQuat = new THREE.Quaternion().setFromEuler(_e);

    // claws: relaxed sway, thrown up high on a roar
    const k = unit * STAND / 1.6;
    const toWorld = (x, y, z) => v3(x, y, z).multiplyScalar(k).applyAxisAngle(_up, yaw).add(this.pos);
    const hands = [-1, 1].map((side) => {
      const sway = Math.sin(this.t * 1.6 + (side > 0 ? 0 : 1.4)) * 0.04;
      const pos = toWorld(side * (0.33 + roar * 0.2), 1.0 + sway + roar * 0.55, -0.12 - roar * 0.05);
      const quat = new THREE.Quaternion().setFromEuler(_e.set(0.25 + roar * 0.9, yaw + side * -0.2, 0));
      return { pos, quat };
    });

    this.rig.update(dt, {
      head: _v.copy(this.pos).setY(STAND * unit), yaw, ground: this.pos.y, unit, stand: STAND, eye: STAND, beat: -1, headQuat, hands,
    });
    this.ring.rotation.z += dt * 0.8;
    this.glow.position.set(this.pos.x - Math.sin(camAngle) * 1.2, 0.9, this.pos.z - Math.cos(camAngle) * 1.2);
    this.glowMat.opacity = 0.5 + roar * 0.3;
    this.ringMat.opacity = 0.6 + Math.sin(this.t * 3) * 0.25 + roar * 0.3;
  }
}
