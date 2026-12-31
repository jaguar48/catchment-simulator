import * as THREE from 'three';
import { softDot } from './softDot.js';

// Flame front and smoke, drawn from the cells the fire model says are alight.
export class FireVisual {
  constructor(scene, fields, fire) {
    this.F = fields; this.fire = fire;
    const MAX = 4000;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: 5.5, vertexColors: true, transparent: true, opacity: 0.95, map: softDot(),
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    const sg = new THREE.BufferGeometry();
    this.spos = new Float32Array(MAX * 3);
    sg.setAttribute('position', new THREE.BufferAttribute(this.spos, 3));
    this.smokeGeo = sg;
    this.smoke = new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0x4a423a, size: 14, transparent: true, opacity: 0.35, map: softDot(),
      depthWrite: false, sizeAttenuation: true,
    }));
    this.smoke.frustumCulled = false;
    scene.add(this.smoke);
    this.MAX = MAX;
  }

  refresh(time) {
    const F = this.F, fire = this.fire;
    let n = 0, m = 0;
    for (let i = 0; i < fire.burning.length && n < this.MAX; i++) {
      if (fire.burning[i] <= 0) continue;
      const c = i % F.N, r = (i / F.N) | 0;
      const x = F.worldX(c), z = F.worldZ(r);
      const y = F.h[i];
      const flick = Math.sin(time * 9 + i) * 0.5 + 0.5;
      this.pos[n * 3] = x + (Math.random() - 0.5) * F.CELL;
      this.pos[n * 3 + 1] = y + 1 + flick * 2.5;
      this.pos[n * 3 + 2] = z + (Math.random() - 0.5) * F.CELL;
      this.col[n * 3] = 1;
      this.col[n * 3 + 1] = 0.35 + flick * 0.4;
      this.col[n * 3 + 2] = 0.08;
      n++;
      if (m < this.MAX && Math.random() < 0.6) {
        this.spos[m * 3] = x + (Math.random() - 0.5) * 14;
        this.spos[m * 3 + 1] = y + 5 + Math.random() * 26;
        this.spos[m * 3 + 2] = z + (Math.random() - 0.5) * 14;
        m++;
      }
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.smokeGeo.setDrawRange(0, m);
    this.smokeGeo.attributes.position.needsUpdate = true;
  }
}

// Where quadrats have been read, so a survey leaves a visible record
export class SurveyMarks {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.geo = new THREE.RingGeometry(1.6, 2.1, 16).rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xd9c46a, transparent: true, opacity: 0.6, depthWrite: false });
  }
  add(x, y, z) {
    const m = new THREE.Mesh(this.geo, this.mat);
    m.position.set(x, y + 0.4, z);
    this.group.add(m);
    if (this.group.children.length > 400) this.group.remove(this.group.children[0]);
  }
}
