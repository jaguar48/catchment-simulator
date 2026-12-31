import * as THREE from 'three';
import { lerp } from '../sim/util.js';
import { pointInPolygon } from './treatments.js';

const ZONE_COLOR = { seed: 0xd7c04a, plant: 0x5fbf87, bund: 0xc98b3c, fence: 0xb0752f, pond: 0x4fa8c4 };

export class PerimeterTool {
  constructor(scene, renderer, rig, fields, onChange) {
    this.scene = scene; this.rig = rig; this.F = fields; this.onChange = onChange;
    this.pts = []; this.closed = false; this.tool = null;
    this.dummy = new THREE.Object3D();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600), 3));
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x8ef0b4, transparent: true, opacity: 0.95 }));
    this.line.frustumCulled = false;
    scene.add(this.line);

    const postGeo = new THREE.CylinderGeometry(0.5, 0.5, 4.5, 6);
    postGeo.translate(0, 2.25, 0);
    this.posts = new THREE.InstancedMesh(postGeo,
      new THREE.MeshStandardMaterial({ color: 0x9ff0c0, emissive: 0x2f8f5c, emissiveIntensity: 1.1 }), 80);
    this.posts.count = 0; this.posts.frustumCulled = false;
    scene.add(this.posts);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.4, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x8ef0b4, transparent: true, opacity: 0.5, depthWrite: false }));
    this.ring.visible = false;
    scene.add(this.ring);

    this.zones = new THREE.Group();
    scene.add(this.zones);
    // Each treatment adds geometry and a material here. Left uncapped that
    // leaks GPU memory for the length of a session, so the oldest markers are
    // retired and their resources released rather than merely detached.
    this.MAX_ZONES = 60;
    this.zoneMaterial = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.7,
                                                      vertexColors: true });
    this.fenceGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.4, 5);
    this.fenceMat = new THREE.MeshStandardMaterial({ color: 0x6b5844, roughness: 1 });

    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.down = null; this.downT = 0; this.hoverT = 0;
    this.enabled = false;

    const el = renderer.domElement;
    el.addEventListener('pointerdown', e => { this.down = { x: e.clientX, y: e.clientY }; this.downT = performance.now(); });
    el.addEventListener('pointerup', e => this.onUp(e));
    el.addEventListener('pointermove', e => this.onMove(e));
  }

  setTerrain(mesh) { this.terrain = mesh; }

  pick(ev) {
    this.ndc.x = (ev.clientX / innerWidth) * 2 - 1;
    this.ndc.y = -(ev.clientY / innerHeight) * 2 + 1;
    this.ray.setFromCamera(this.ndc, this.rig.camera);
    const hit = this.ray.intersectObject(this.terrain, false)[0];
    return hit ? hit.point : null;
  }

  onUp(ev) {
    if (!this.down) return;
    const moved = Math.hypot(ev.clientX - this.down.x, ev.clientY - this.down.y);
    const quick = performance.now() - this.downT < 450;
    this.down = null;
    if (moved > 6 || !quick || !this.enabled || this.rig.walking) return;
    const p = this.pick(ev);
    if (!p) return;
    if(this.inspect){this.inspect(p);return;}
    if(this.viewOnly)return;
    if (this.closed) this.clear();
    if (this.pts.length > 2 && p.distanceTo(this.pts[0]) < this.F.SIZE * 0.025) { this.close(); return; }
    if (this.pts.length >= 60) return;
    this.pts.push(p.clone());
    this.redraw();
    this.onChange();
  }

  onMove(ev) {
    const now = performance.now();
    if (now - this.hoverT < 60 || !this.enabled || this.rig.walking) return;
    this.hoverT = now;
    const p = this.pick(ev);
    if (p) { this.ring.visible = true; this.ring.position.set(p.x, p.y + 0.5, p.z); }
    else this.ring.visible = false;
  }

  close() {
    if (this.pts.length < 3) return false;
    this.closed = true;
    this.redraw();
    this.onChange();
    return true;
  }

  clear() {
    this.pts = []; this.closed = false;
    this.redraw();
    this.onChange();
  }

  redraw() {
    const F = this.F;
    const n = this.pts.length + (this.closed && this.pts.length > 2 ? 1 : 0);
    const arr = this.line.geometry.attributes.position.array;
    for (let i = 0; i < n; i++) {
      const p = this.pts[i % this.pts.length];
      arr[i * 3] = p.x; arr[i * 3 + 1] = F.groundY(p.x, p.z) + 1.2; arr[i * 3 + 2] = p.z;
    }
    this.line.geometry.setDrawRange(0, Math.max(n, 0));
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.geometry.computeBoundingSphere();

    for (let i = 0; i < this.pts.length && i < 80; i++) {
      const p = this.pts[i];
      this.dummy.position.set(p.x, F.groundY(p.x, p.z) - 0.4, p.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.posts.setMatrixAt(i, this.dummy.matrix);
    }
    this.posts.count = Math.min(this.pts.length, 80);
    this.posts.instanceMatrix.needsUpdate = true;
  }

  // ── physical artifacts ─────────────────────────────────────────────────
  // Most restoration work leaves something on the ground: a line of stones, a
  // ripped furrow, a slash pile, a fence. Without those the player clicks and
  // nothing appears to happen, because the ecological response takes years.
  // These are the works themselves, not a UI overlay.
  buildWorks(pts, tool, eco) {
    const F = this.F;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const inside = [];
    for (let r = Math.floor(F.rowAt(minZ)); r <= Math.ceil(F.rowAt(maxZ)); r++)
      for (let c = Math.floor(F.colAt(minX)); c <= Math.ceil(F.colAt(maxX)); c++) {
        if (c < 0 || r < 0 || c >= F.N || r >= F.N) continue;
        const x = F.worldX(c), z = F.worldZ(r);
        if (pointInPolygon(x, z, pts)) inside.push({ x, z, i: F.idx(c, r) });
      }
    if (!inside.length) return;

    const d = this.dummy;
    const put = (mesh, list, fn) => {
      let k = 0;
      for (const cell of list) {
        if (k >= mesh.count) break;
        fn(cell, k);
        d.updateMatrix();
        mesh.setMatrixAt(k++, d.matrix);
      }
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      this.zones.add(mesh);
    };

    if (tool === 'bund') {
      // lines of stone laid along the contour, several per metre of bund
      const stones = [];
      for (const cell of inside) {
        const band = ((F.h[cell.i] / 2.2) % 1 + 1) % 1;
        if (band < 0.3) for (let n = 0; n < 3; n++) stones.push(cell);
      }
      const mesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ color: 0x8a7b6a, roughness: 1, flatShading: true }),
        Math.min(stones.length, 2600));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.count = Math.min(stones.length, 2600);
      put(mesh, stones, (cell) => {
        const jx = (Math.random() - 0.5) * F.CELL, jz = (Math.random() - 0.5) * F.CELL;
        const s = 0.22 + Math.random() * 0.3;
        d.position.set(cell.x + jx, F.groundY(cell.x + jx, cell.z + jz) + s * 0.25, cell.z + jz);
        d.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        d.scale.set(s * 1.3, s * 0.7, s * 1.1);
      });
    }

    if (tool === 'rip') {
      // furrows: parallel scarifier lines across the slope
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 0.18, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x6b5638, roughness: 1 }),
        Math.min(inside.length * 2, 2400));
      mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.count = Math.min(inside.length * 2, 2400);
      const doubled = inside.flatMap(c => [c, c]);
      put(mesh, doubled, (cell, k) => {
        const off = (k % 2 ? 1 : -1) * F.CELL * 0.22;
        const x = cell.x + off, z = cell.z + (Math.random() - 0.5) * F.CELL * 0.6;
        d.position.set(x, F.groundY(x, z) + 0.02, z);
        d.rotation.set(0, 0.35, 0);
        d.scale.set(F.CELL * 0.85, 1, 1);
      });
    }

    if (tool === 'clear' || tool === 'weed') {
      // cut material stacked in windrows
      const mesh = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ color: 0x5f5334, roughness: 1, flatShading: true }),
        Math.min(inside.length, 900));
      mesh.castShadow = true; mesh.frustumCulled = false;
      mesh.count = Math.min(inside.length, 900);
      put(mesh, inside, (cell) => {
        const s = 0.6 + Math.random() * 0.7;
        d.position.set(cell.x, F.groundY(cell.x, cell.z) + s * 0.3, cell.z);
        d.rotation.set(Math.random(), Math.random() * 3, Math.random());
        d.scale.set(s * 1.6, s * 0.5, s * 1.2);
      });
    }

    if (tool === 'seed') {
      // broadcast seed and mulch: visible as scattered litter until it takes
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.3, 0.04, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xb9a06a, roughness: 1 }),
        Math.min(inside.length * 6, 4000));
      mesh.frustumCulled = false;
      mesh.count = Math.min(inside.length * 6, 4000);
      const many = inside.flatMap(c => [c, c, c, c, c, c]);
      put(mesh, many, (cell) => {
        const x = cell.x + (Math.random() - 0.5) * F.CELL;
        const z = cell.z + (Math.random() - 0.5) * F.CELL;
        d.position.set(x, F.groundY(x, z) + 0.03, z);
        d.rotation.set(0, Math.random() * 3, 0);
        d.scale.setScalar(0.7 + Math.random() * 0.8);
      });
    }
  }

  // treated ground stays marked, so the valley records what you did to it
  markZone(pts, tool, eco) {
    const start=this.zones.children.length;
    if (eco) this.buildWorks(pts, tool, eco);
    const F = this.F, dense = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const steps = Math.max(2, Math.ceil(a.distanceTo(b) / 5));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
        dense.push(new THREE.Vector3(x, F.groundY(x, z) + 0.4, z));
      }
    }
    dense.push(dense[0].clone());
    const geo = new THREE.BufferGeometry().setFromPoints(dense);
    this.zones.add(new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: ZONE_COLOR[tool] || 0xffffff, transparent: true, opacity: 0.7 })));


    if (tool === 'fence') {
      const count = Math.min(dense.length, 300);
      // shared geometry and material: a fence line is thousands of identical posts
      const fm = new THREE.InstancedMesh(this.fenceGeo, this.fenceMat, count);
      fm.castShadow = true;
      let k = 0;
      for (let i = 0; i < dense.length && k < count; i += 2) {
        this.dummy.position.set(dense[i].x, dense[i].y + 0.3, dense[i].z);
        this.dummy.rotation.set(0, Math.random() * 3, (Math.random() - 0.5) * 0.07);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        fm.setMatrixAt(k++, this.dummy.matrix);
      }
      fm.count = k;
      this.zones.add(fm);
    }
    // A line, any earthworks and the shared fence posts retire together.
    this.history ??= [];
    this.history.push(this.zones.children.slice(start));
    while(this.history.length>this.MAX_ZONES){
      for(const mesh of this.history.shift()){
        this.zones.remove(mesh);
        if(mesh.isInstancedMesh)mesh.dispose();
        if(mesh.geometry!==this.fenceGeo)mesh.geometry.dispose();
        if(mesh.material!==this.fenceMat)mesh.material.dispose();
      }
    }
  }
}
