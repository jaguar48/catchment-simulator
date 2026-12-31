import {frameDistance} from './visibility.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp } from '../sim/util.js';

const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class CameraRig {
  constructor(renderer, fields) {
    this.F = fields;
    const S = fields.SIZE;
    this.camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.16, S * 24);
    this.camera.position.set(-S * 0.32, S * 0.2, S * 0.36);

    this.orbit = new OrbitControls(this.camera, renderer.domElement);
    this.orbit.target.set(0, fields.groundY(0, 0), 0);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.06;
    this.orbit.minDistance = 6;
    this.relief=fields.h.reduce((a,x)=>Math.max(a,x),-Infinity)-fields.h.reduce((a,x)=>Math.min(a,x),Infinity);
    this.setLimits();
    this.orbit.addEventListener('start',()=>{this.fly=null;this.fitted=false;});
    this.orbit.maxPolarAngle = Math.PI * 0.462;
    this.orbit.minPolarAngle = Math.PI * 0.012;
    this.orbit.rotateSpeed = 0.55;
    this.orbit.zoomSpeed = 0.8;

    // Walking looks around by dragging, not by pointer lock: the cursor stays
    // free the whole time, so leaving the game window never needs Esc.
    this.dom = renderer.domElement;
    this.walking = false;
    this.look = { yaw: 0, pitch: 0, drag: null };
    this.onWalkChange = null;
    this.bindLook();
    this.player=new THREE.Vector3();
    this.firstPerson=false;
    this.speed=0;
    this.EYE = 1.76;    // standing eye height, raised for a clearer view
    this.move = { f: false, b: false, l: false, r: false, run: false, ccw: false, cw: false };
    this.fly = null;

    this.views = [
      { name: 'Catchment overview', p: [-S * 0.32, S * 0.2, S * 0.36], t: [0, 0, 0] },
      { name: 'Along the wadi',     p: [-S * 0.42, S * 0.09, S * 0.05], t: [S * 0.15, 0, 0] },
      { name: 'Field station',      p: [-S * 0.4, S * 0.11, -S * 0.05], t: [-S * 0.28, 0, -S * 0.2] },
      { name: 'Eastern margin',     p: [S * 0.38, S * 0.14, S * 0.2], t: [0, 0, 0] },
    ];
    this.viewIdx = 0;

    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
  }

  onKey(e, down) {
    if(down&&globalThis.document?.getElementById("life")?.open)return;
    if(down&&e.target?.matches('select,input,textarea'))return;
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
    this.fitted=false;
    this.fly = null;                      // a manual pan cancels any flight
  }

  flyTo(p, t, ms = 1300) {
    this.fitted=false;
    this.fly = { from: this.camera.position.clone(), to: new THREE.Vector3(...p),
                 fromT: this.orbit.target.clone(), toT: new THREE.Vector3(...t), e: 0, ms };
    this.fly.toT.y = this.F.groundY(this.fly.toT.x, this.fly.toT.z);
    this.fly.to.y = this.clearHeight(p[0], p[1], p[2], this.fly.toT.y);
  }

  // Preset views give heights in metres for a site near sea level. On a
  // mountain or a high plateau that puts the camera inside the hill, so the
  // height is lifted to stay well above both the ground below the camera and
  // the ground it is looking at.
  clearHeight(x, y, z, targetY) {
    const under = this.F.groundY(x, z);
    return Math.max(y, under + y * 0.5, targetY + y * 0.6);
  }

  // A slow arrival from high and far, so the site is read before it is played
  establishingShot() {
    const S = this.F.SIZE;
    this.orbit.target.set(0, this.F.groundY(0, 0), 0);
    this.camera.position.set(-S * 0.62, this.clearHeight(-S * 0.62, S * 0.42, S * 0.66, this.orbit.target.y), S * 0.66);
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

  // drag with either mouse button (or one finger) to look around while walking
  bindLook() {
    const L = this.look, el = this.dom;
    el.addEventListener('pointerdown', e => {
      if (!this.walking) return;
      L.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('looking');
    });
    el.addEventListener('pointermove', e => {
      if (!this.walking || !L.drag || L.drag.id !== e.pointerId) return;
      const dx = e.clientX - L.drag.x, dy = e.clientY - L.drag.y;
      L.drag.x = e.clientX; L.drag.y = e.clientY;
      L.yaw -= dx * 0.0042;
      L.pitch = clamp(L.pitch - dy * 0.0042, -1.3, 1.3);
      this.applyLook();
    });
    const end = e => {
      if (L.drag && L.drag.id === e.pointerId) { L.drag = null; el.classList.remove('looking'); }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => { if (this.walking) e.preventDefault(); });
  }

  applyLook() {
    this.camera.quaternion.setFromEuler(new THREE.Euler(this.look.pitch, this.look.yaw, 0, 'YXZ'));
  }

  // move along the ground, whatever the camera is looking at
  stride(forward, right) {
    const yaw = this.look.yaw;
    this.player.x += -Math.sin(yaw) * forward + Math.cos(yaw) * right;
    this.player.z += -Math.cos(yaw) * forward - Math.sin(yaw) * right;
  }

  enterWalk() {
    if (this.walking) return;
    this.fitted=false;this.fly=null;
    this.walking = true;
    this.orbit.enabled = false;
    const lim = this.F.SIZE / 2 - 20;
    let x = clamp(this.orbit.target.x, -lim, lim);
    let z = clamp(this.orbit.target.z, -lim, lim);
    // keep facing the way the overview camera was looking
    const e = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(this.camera.quaternion);
    this.look.yaw = e.y; this.look.pitch = -.155;
    if(this.station&&Math.hypot(x-this.station.x,z-this.station.z)<5){x=this.station.x+1.5;z=this.station.z+8;this.look.yaw=0;}
    this.camera.near=.16;this.camera.updateProjectionMatrix();
    this.player.set(x,this.F.groundY(x,z),z);this.updateWalkView();
    this.applyLook();
    this.dom.classList.add('walking');
    this.onWalkChange?.(true);
  }

  updateWalkView(){
    const p=this.player,c=this.camera;
    p.y=this.F.groundY(p.x,p.z);
    this.applyLook();
    c.position.copy(p);
    c.position.y+=this.firstPerson?this.EYE:1.23;
    if(!this.firstPerson){
      c.translateX(.42);c.translateZ(3.34);
      const floor=this.F.groundY(c.position.x,c.position.z)+.45;
      if(c.position.y<floor){c.position.y=floor;c.lookAt(p.x,p.y+1.21,p.z);}
    }
  }

  exitWalk() {
    if (!this.walking) return;
    this.walking = false;
    this.look.drag = null;
    this.dom.classList.remove('walking', 'looking');
    this.onWalkChange?.(false);
    this.orbit.enabled = true;
    const { x, z } = this.player;
    const y = this.F.groundY(x, z);
    this.orbit.target.set(x, y, z);
    this.flyTo([x - this.F.SIZE * 0.14, y + this.F.SIZE * 0.1, z + this.F.SIZE * 0.16], [x, 0, z]);
  }

  update(dt) {
    if (this.walking) {
      const sp = (this.move.run ? 4.1 : 1.6) * dt;
      const fwd = (this.move.f ? 1 : 0) - (this.move.b ? 1 : 0);
      const side = (this.move.r ? 1 : 0) - (this.move.l ? 1 : 0);
      const norm=Math.hypot(fwd,side);
      this.speed=norm?sp/Math.max(dt,.0001):0;
      if(norm)this.stride(fwd*sp/norm,side*sp/norm);
      const lim = this.F.SIZE / 2 - 6;
      this.player.x = clamp(this.player.x, -lim, lim);
      this.player.z = clamp(this.player.z, -lim, lim);
      // Q and E turn on the spot, for anyone who would rather not use the mouse
      if (this.move.ccw || this.move.cw) {
        this.look.yaw += (this.move.ccw ? 1 : -1) * dt * 1.6;
        this.applyLook();
      }
      this.updateWalkView();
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
    const p=this.camera.position, floor=this.F.groundY(p.x,p.z)+1.8;
    if(p.y<floor){p.y=floor;this.camera.lookAt(this.orbit.target);}
    const near=Math.max(.16,Math.min(15,p.distanceTo(this.orbit.target)*.004,(p.y-floor)*.15));
    if(Math.abs(near-this.camera.near)>.05*this.camera.near){this.camera.near=near;this.camera.updateProjectionMatrix();}
  }

  setLimits(){
    this.fit=frameDistance(this.F.SIZE,this.relief,this.camera.aspect,this.camera.fov);
    this.orbit.maxDistance=Math.max(this.fit*1.05,this.F.SIZE*1.5);
    this.camera.far=Math.max(this.F.SIZE*24,this.fit+this.F.SIZE*8);
  }
  overview(){
    if(this.walking)this.exitWalk();
    this.fly=null;
    this.fitted=true;
    const y=this.F.groundY(0,0);
    // Clear residual damping before setting the exact north-up view.
    this.orbit.enableDamping=false;
    this.orbit.update();
    this.orbit.target.set(0,y,0);
    this.camera.position.set(0,y+this.fit,.044*this.fit);
    this.orbit.update();
    this.orbit.enableDamping=true;
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.setLimits();
    if(this.fitted)this.overview();
    this.camera.updateProjectionMatrix();
  }
}
