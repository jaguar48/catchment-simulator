import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { clamp } from '../sim/util.js';

const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class CameraRig {
  constructor(renderer, fields) {
    this.F = fields;
    const S = fields.SIZE;
    this.camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.6, S * 20);
    this.camera.position.set(-S * 0.32, S * 0.2, S * 0.36);

    this.orbit = new OrbitControls(this.camera, renderer.domElement);
    this.orbit.target.set(0, fields.groundY(0, 0), 0);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.06;
    this.orbit.minDistance = 40;
    this.orbit.maxDistance = S * 1.5;
    this.orbit.maxPolarAngle = Math.PI * 0.462;
    this.orbit.minPolarAngle = Math.PI * 0.08;
    this.orbit.rotateSpeed = 0.55;
    this.orbit.zoomSpeed = 0.8;

    this.walker = new PointerLockControls(this.camera, renderer.domElement);
    this.walking = false;
    this.EYE = 3.4;    // standing eye height, raised for a clearer view
    this.move = { f: false, b: false, l: false, r: false, run: false, ccw: false, cw: false };
    this.fly = null;

    this.views = [
      { name: 'Catchment overview', p: [-S * 0.32, S * 0.2, S * 0.36], t: [0, 0, 0] },
      { name: 'Along the wadi',     p: [-S * 0.42, S * 0.09, S * 0.05], t: [S * 0.15, 0, 0] },
      { name: 'Field station',      p: [-S * 0.4, S * 0.11, -S * 0.05], t: [-S * 0.28, 0, -S * 0.2] },
      { name: 'Eastern margin',     p: [S * 0.38, S * 0.14, S * 0.2], t: [0, 0, 0] },
    ];
    this.viewIdx = 0;

    this.walker.addEventListener('unlock', () => { if (this.walking) this.exitWalk(); });
    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
  }

  onKey(e, down) {
    const m = this.move;
    if (e.code === 'KeyW') m.f = down;
    if (e.code === 'KeyS') m.b = down;
    if (e.code === 'KeyA') m.l = down;
    if (e.code === 'KeyD') m.r = down;
    if (e.code === 'ShiftLeft') m.run = down;
    if (e.code === 'KeyQ') m.ccw = down;
    if (e.code === 'KeyE') m.cw = down;
    if (e.code === 'ArrowUp') m.f = down;
    if (e.code === 'ArrowDown') m.b = down;
    if (e.code === 'ArrowLeft') m.l = down;
    if (e.code === 'ArrowRight') m.r = down;
  }

  // Drone panning: WASD slides the whole rig across the ground, oriented to
  // where the camera is looking, which is what you expect from an RTS camera.
  panDrone(dt) {
    const m = this.move;

    // Q and E swing the rig around its target, the same as dragging sideways
    if (m.ccw || m.cw) {
      const dir = (m.ccw ? 1 : -1) * dt * 0.9;
      const off = this.camera.position.clone().sub(this.orbit.target);
      const cos = Math.cos(dir), sin = Math.sin(dir);
      const x = off.x * cos - off.z * sin;
      const z = off.x * sin + off.z * cos;
      off.set(x, off.y, z);
      this.camera.position.copy(this.orbit.target).add(off);
      this.fly = null;
    }

    if (!(m.f || m.b || m.l || m.r)) return;
    const dist = this.camera.position.distanceTo(this.orbit.target);
    const speed = (m.run ? 2.4 : 1) * dist * 0.55 * dt;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const delta = new THREE.Vector3();
    if (m.f) delta.addScaledVector(fwd, speed);
    if (m.b) delta.addScaledVector(fwd, -speed);
    if (m.r) delta.addScaledVector(right, speed);
    if (m.l) delta.addScaledVector(right, -speed);
    const lim = this.F.SIZE * 0.62;
    this.orbit.target.x = clamp(this.orbit.target.x + delta.x, -lim, lim);
    this.orbit.target.z = clamp(this.orbit.target.z + delta.z, -lim, lim);
    this.orbit.target.y = this.F.groundY(this.orbit.target.x, this.orbit.target.z);
    this.camera.position.add(delta);
    this.fly = null;                      // a manual pan cancels any flight
  }

  flyTo(p, t, ms = 1300) {
    this.fly = { from: this.camera.position.clone(), to: new THREE.Vector3(...p),
                 fromT: this.orbit.target.clone(), toT: new THREE.Vector3(...t), e: 0, ms };
    this.fly.toT.y = this.F.groundY(this.fly.toT.x, this.fly.toT.z);
  }

  // A slow arrival from high and far, so the site is read before it is played
  establishingShot() {
    const S = this.F.SIZE;
    this.camera.position.set(-S * 0.62, S * 0.42, S * 0.66);
    this.orbit.target.set(0, this.F.groundY(0, 0), 0);
    const v = this.views[0];
    this.flyTo(v.p, v.t, 5200);
  }

  cycleView() {
    if (this.walking) return null;
    this.viewIdx = (this.viewIdx + 1) % this.views.length;
    const v = this.views[this.viewIdx];
    this.flyTo(v.p, v.t);
    return v.name;
  }

  enterWalk() {
    if (this.walking) return;
    this.walking = true;
    this.orbit.enabled = false;
    const lim = this.F.SIZE / 2 - 20;
    const x = clamp(this.orbit.target.x, -lim, lim);
    const z = clamp(this.orbit.target.z, -lim, lim);
    this.camera.position.set(x, this.F.groundY(x, z) + this.EYE, z);
    this.walker.lock();
  }

  exitWalk() {
    if (!this.walking) return;
    this.walking = false;
    this.walker.unlock();
    this.orbit.enabled = true;
    const { x, z } = this.camera.position;
    const y = this.F.groundY(x, z);
    this.orbit.target.set(x, y, z);
    this.flyTo([x - this.F.SIZE * 0.14, y + this.F.SIZE * 0.1, z + this.F.SIZE * 0.16], [x, 0, z]);
  }

  update(dt) {
    if (this.walking) {
      const sp = (this.move.run ? 15 : 5.4) * dt;
      if (this.move.f) this.walker.moveForward(sp);
      if (this.move.b) this.walker.moveForward(-sp);
      if (this.move.l) this.walker.moveRight(-sp);
      if (this.move.r) this.walker.moveRight(sp);
      const lim = this.F.SIZE / 2 - 6;
      this.camera.position.x = clamp(this.camera.position.x, -lim, lim);
      this.camera.position.z = clamp(this.camera.position.z, -lim, lim);
      // Q and E turn on the spot, for anyone who would rather not use the mouse
      if (this.move.ccw || this.move.cw) {
        const euler = new THREE.Euler(0, 0, 0, 'YXZ');
        euler.setFromQuaternion(this.camera.quaternion);
        euler.y += (this.move.ccw ? 1 : -1) * dt * 1.6;
        this.camera.quaternion.setFromEuler(euler);
      }
      const target = this.F.groundY(this.camera.position.x, this.camera.position.z) + this.EYE;
      this.camera.position.y += (target - this.camera.position.y) * Math.min(1, dt * 12);
      return;
    }
    this.panDrone(dt);
    if (this.fly) {
      this.fly.e += dt * 1000;
      const k = easeInOutCubic(Math.min(this.fly.e / this.fly.ms, 1));
      this.camera.position.lerpVectors(this.fly.from, this.fly.to, k);
      this.orbit.target.lerpVectors(this.fly.fromT, this.fly.toT, k);
      if (this.fly.e >= this.fly.ms) this.fly = null;
    }
    this.orbit.update();
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
