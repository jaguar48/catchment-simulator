import * as THREE from 'three';
import { clamp } from '../sim/util.js';

// ════════════════════════════════════════════════════════════════════════════
//  PEOPLE
//  The simulation already had pastoralist households with herds, consent and
//  grievance, and drew none of them. That mattered: an exclosure that displaces
//  somebody's grazing means very little when you cannot see who. Herders walk
//  with their animals, compounds sit where the households live, and a work
//  crew turns out wherever a treatment is applied.
//
//  Figures are deliberately simple and at correct human scale — 1.7 m — because
//  the point is legibility and a sense of size, not portraiture.
// ════════════════════════════════════════════════════════════════════════════

const SKIN = [0x6b4a33, 0x8a6242, 0x5a3c28, 0x7a5437];
const CLOTH = [0xd8d2c0, 0x9fb8c4, 0xc4a05a, 0xa8503f, 0x4f6b7a, 0xd9c48a];

function figureGeometry() {
  // one merged shape per person keeps the instance count low
  const parts = [];
  const torso = new THREE.CylinderGeometry(0.17, 0.13, 0.62, 6);
  torso.translate(0, 1.05, 0);
  parts.push(torso);
  const legs = new THREE.CylinderGeometry(0.13, 0.09, 0.78, 6);
  legs.translate(0, 0.39, 0);
  parts.push(legs);
  const head = new THREE.SphereGeometry(0.115, 8, 6);
  head.translate(0, 1.49, 0);
  parts.push(head);

  const merged = new THREE.BufferGeometry();
  let vertCount = 0, idxCount = 0;
  for (const p of parts) { vertCount += p.attributes.position.count; idxCount += p.index.count; }
  const pos = new Float32Array(vertCount * 3);
  const nor = new Float32Array(vertCount * 3);
  const idx = new Uint16Array(idxCount);
  let vo = 0, io = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, vo * 3);
    nor.set(p.attributes.normal.array, vo * 3);
    for (let i = 0; i < p.index.count; i++) idx[io + i] = p.index.array[i] + vo;
    vo += p.attributes.position.count;
    io += p.index.count;
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

export class People {
  constructor(scene, fields, eco, biome) {
    this.F = fields;
    this.eco = eco;
    this.biome = biome;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.t = 0;

    const geo = figureGeometry();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.15 });
    this.MAX = 140;
    this.mesh = new THREE.InstancedMesh(geo, mat, this.MAX);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    // a staff or hoe, carried by whoever is working
    const tool = new THREE.CylinderGeometry(0.022, 0.022, 1.5, 4);
    tool.translate(0, 0.75, 0);
    this.tools = new THREE.InstancedMesh(tool,
      new THREE.MeshStandardMaterial({ color: 0x6b5540, roughness: 1 }), this.MAX);
    this.tools.castShadow = true;
    this.tools.frustumCulled = false;
    this.tools.count = 0;
    scene.add(this.tools);

    this.crews = [];       // temporary work parties, with a lifetime
    this.compounds = new THREE.Group();
    scene.add(this.compounds);
    this.buildCompounds();
  }

  // ── where the households live ────────────────────────────────────────────
  buildCompounds() {
    const F = this.F;
    const wall = new THREE.MeshStandardMaterial({ color: 0xc9b391, roughness: 0.95 });
    const thatch = new THREE.MeshStandardMaterial({ color: 0x9c8450, roughness: 1 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b5540, roughness: 1 });

    for (const hh of this.eco.grazing.households) {
      const g = new THREE.Group();
      const y = F.groundY(hh.x, hh.z);

      const huts = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < huts; k++) {
        const a = (k / huts) * Math.PI * 2 + Math.random() * 0.5;
        const r = 5 + Math.random() * 3.5;
        const hx = Math.cos(a) * r, hz = Math.sin(a) * r;
        const hy = F.groundY(hh.x + hx, hh.z + hz) - y;
        const rad = 1.7 + Math.random() * 0.5;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.05, 2.1, 9), wall);
        body.position.set(hx, hy + 1.05, hz);
        body.castShadow = true; body.receiveShadow = true;
        g.add(body);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.35, 1.5, 9), thatch);
        roof.position.set(hx, hy + 2.85, hz);
        roof.castShadow = true;
        g.add(roof);
      }

      // granary on stilts, and a thorn fence around the whole compound
      const gr = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.5, 8), wall);
      gr.position.set(0, 1.9, 0);
      gr.castShadow = true;
      g.add(gr);
      const grRoof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.1, 8), thatch);
      grRoof.position.set(0, 3.15, 0);
      g.add(grRoof);
      for (let l = 0; l < 4; l++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.2, 5), wood);
        leg.position.set((l % 2 ? 0.6 : -0.6), 0.6, (l < 2 ? 0.6 : -0.6));
        g.add(leg);
      }
      for (let p = 0; p < 26; p++) {
        const a = (p / 26) * Math.PI * 2;
        const px = Math.cos(a) * 11, pz = Math.sin(a) * 11;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 4), wood);
        post.position.set(px, F.groundY(hh.x + px, hh.z + pz) - y + 0.65, pz);
        post.rotation.z = (Math.random() - 0.5) * 0.25;
        g.add(post);
      }

      g.position.set(hh.x, y, hh.z);
      this.compounds.add(g);
      hh.compound = g;
    }
  }

  // ── a crew turns out where work has been ordered ────────────────────────
  sendCrew(pts, tool, hectares) {
    const size = clamp(Math.round(hectares * 1.6), 2, 9);
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p.x; cz += p.z; }
    cx /= pts.length; cz /= pts.length;

    const workers = [];
    for (let k = 0; k < size; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * Math.max(8, Math.sqrt(hectares * 10000) * 0.4);
      workers.push({
        x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r,
        phase: Math.random() * 6.28,
        cloth: CLOTH[(Math.random() * CLOTH.length) | 0],
        skin: SKIN[(Math.random() * SKIN.length) | 0],
        carries: tool !== 'fence',
      });
    }
    // the work takes a while, then they go home
    this.crews.push({ workers, life: 26 + hectares * 1.5, tool });
    if (this.crews.length > 6) this.crews.shift();
  }

  update(dt) {
    this.t += dt;
    const F = this.F, d = this.dummy;
    let n = 0, tn = 0;

    const put = (x, z, phase, cloth, skin, carries, working) => {
      if (n >= this.MAX) return;
      const y = F.groundY(x, z);
      // a small bob and sway so a figure reads as alive rather than a post
      const bob = working ? Math.abs(Math.sin(this.t * 2.4 + phase)) * 0.07 : 0;
      const lean = working ? Math.sin(this.t * 2.4 + phase) * 0.22 : 0;
      d.position.set(x, y + bob, z);
      d.rotation.set(lean, phase * 2, 0);
      d.scale.setScalar(0.95 + (phase % 1) * 0.12);
      d.updateMatrix();
      this.mesh.setMatrixAt(n, d.matrix);
      this.color.set(cloth);
      this.mesh.setColorAt(n, this.color);
      n++;

      if (carries && tn < this.MAX) {
        d.position.set(x + Math.cos(phase * 2) * 0.28, y, z + Math.sin(phase * 2) * 0.28);
        d.rotation.set(working ? 0.5 + lean : 0.1, phase * 2, 0);
        d.scale.setScalar(1);
        d.updateMatrix();
        this.tools.setMatrixAt(tn++, d.matrix);
      }
    };

    // ── a herder with each herd ───────────────────────────────────────────
    const herds = this.eco.grazing.herds;
    for (let k = 0; k < herds.length; k++) {
      const h = herds[k];
      const ang = this.t * 0.2 + k;
      put(h.x + Math.cos(ang) * 7, h.z + Math.sin(ang) * 7,
          k * 1.7, CLOTH[k % CLOTH.length], SKIN[k % SKIN.length], true, false);
    }

    // ── people about the compounds ───────────────────────────────────────
    const hhs = this.eco.grazing.households;
    for (let k = 0; k < hhs.length; k++) {
      const hh = hhs[k];
      for (let p = 0; p < 2; p++) {
        const a = this.t * 0.12 + p * 2.1 + k;
        put(hh.x + Math.cos(a) * (4 + p * 2), hh.z + Math.sin(a) * (4 + p * 2),
            k * 2 + p, CLOTH[(k + p) % CLOTH.length], SKIN[(k + p) % SKIN.length], false, false);
      }
    }

    // ── work crews, until the job is done ────────────────────────────────
    for (let c = this.crews.length - 1; c >= 0; c--) {
      const crew = this.crews[c];
      crew.life -= dt;
      if (crew.life <= 0) { this.crews.splice(c, 1); continue; }
      for (const w of crew.workers)
        put(w.x, w.z, w.phase, w.cloth, w.skin, w.carries, true);
    }

    this.mesh.count = n;
    this.tools.count = tn;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tools.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
