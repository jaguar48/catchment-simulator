import * as THREE from 'three';
import { clamp } from '../sim/util.js';

// ════════════════════════════════════════════════════════════════════════════
//  PEOPLE AND ANIMALS
//
//  A restoration site is worked, grazed and lived on, and until now the game
//  showed none of that: livestock were bare cylinders and there were no human
//  figures anywhere. Nothing here is decorative. Herders stand with the herds
//  the grazing model is actually simulating, and the figure count at each
//  settlement follows the consent value, so a place losing its social licence
//  visibly empties out.
//
//  Figures are built from a handful of boxes and cylinders merged into one
//  geometry, then instanced: at 1.7 m tall and usually 50 m away, silhouette
//  and colour are all that read, and a detailed mesh would cost a great deal
//  for something under ten pixels wide.
// ════════════════════════════════════════════════════════════════════════════

function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}
function cyl(rt, rb, h, x, y, z, seg = 6) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

// Merge without pulling in BufferGeometryUtils: these are all non-indexed
// position/normal/uv triples, so concatenation is enough.
function merge(parts) {
  let vertexCount = 0;
  const list = parts.map(p => (p.index ? p.toNonIndexed() : p));
  for (const p of list) vertexCount += p.attributes.position.count;

  const pos = new Float32Array(vertexCount * 3);
  const nor = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  let o = 0, uo = 0;
  for (const p of list) {
    pos.set(p.attributes.position.array, o);
    nor.set(p.attributes.normal.array, o);
    if (p.attributes.uv) uv.set(p.attributes.uv.array, uo);
    o += p.attributes.position.count * 3;
    uo += p.attributes.position.count * 2;
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ── a standing person, 1.72 m ───────────────────────────────────────────────
// Built at true scale so it works as a size reference against the buildings
// and the trees, which is half the reason for putting people in at all.
export function personGeometry({ robe = false, staff = false } = {}) {
  const parts = [
    cyl(0.105, 0.105, 0.24, 0, 1.60, 0, 7),          // head
    cyl(0.055, 0.055, 0.09, 0, 1.44, 0, 5),          // neck
  ];
  if (robe) {
    // a boubou: one falling column, which is the silhouette that reads at range
    parts.push(cyl(0.19, 0.34, 1.16, 0, 0.80, 0, 8));
    parts.push(box(0.60, 0.14, 0.20, 0, 1.30, 0));   // shoulders
  } else {
    parts.push(box(0.36, 0.56, 0.20, 0, 1.12, 0));   // torso
    parts.push(cyl(0.075, 0.075, 0.78, -0.115, 0.39, 0, 5));  // legs
    parts.push(cyl(0.075, 0.075, 0.78, 0.115, 0.39, 0, 5));
    parts.push(cyl(0.055, 0.055, 0.52, -0.235, 1.10, 0, 5));  // arms
    parts.push(cyl(0.055, 0.055, 0.52, 0.235, 1.10, 0, 5));
  }
  if (staff) parts.push(cyl(0.022, 0.022, 1.95, 0.30, 0.97, 0.05, 4));
  return merge(parts);
}

// ── a four-legged animal, sized per kind ────────────────────────────────────
export function animalGeometry(kind) {
  const S = {
    cattle:  { body: [1.55, 0.62, 0.52], legs: 0.78, neck: 0.44, head: 0.34, horns: true, hump: true },
    goat:    { body: [0.82, 0.36, 0.30], legs: 0.46, neck: 0.24, head: 0.22, horns: true, hump: false },
    gazelle: { body: [0.92, 0.38, 0.30], legs: 0.58, neck: 0.34, head: 0.20, horns: true, hump: false },
    oryx:    { body: [1.35, 0.55, 0.45], legs: 0.74, neck: 0.40, head: 0.28, horns: true, hump: false },
  }[kind] || { body: [1.2, 0.5, 0.4], legs: 0.6, neck: 0.3, head: 0.25, horns: false, hump: false };

  const [bl, bh, bw] = S.body;
  const y = S.legs;
  const parts = [box(bl, bh, bw, 0, y + bh / 2, 0)];

  const lx = bl * 0.34, lz = bw * 0.30;
  for (const sx of [-lx, lx]) for (const sz of [-lz, lz])
    parts.push(cyl(0.045, 0.038, y, sx, y / 2, sz, 4));

  // neck rises forward from the shoulder, head on the end of it
  const nx = bl * 0.46;
  parts.push(cyl(0.09, 0.11, S.neck, nx, y + bh * 0.9, 0, 5));
  parts.push(box(S.head, S.head * 0.62, S.head * 0.58, nx + S.head * 0.22,
                 y + bh * 0.9 + S.neck * 0.5, 0));
  if (S.horns) {
    for (const s of [-1, 1])
      parts.push(cyl(0.012, 0.022, S.head * 0.9, nx + S.head * 0.1,
                     y + bh * 0.9 + S.neck * 0.5 + S.head * 0.5, s * S.head * 0.2, 4));
  }
  if (S.hump) parts.push(cyl(0.16, 0.20, 0.22, bl * 0.22, y + bh + 0.08, 0, 6));  // zebu
  parts.push(cyl(0.03, 0.012, bl * 0.42, -bl * 0.5, y + bh * 0.85, 0, 4));        // tail
  return merge(parts);
}

// ════════════════════════════════════════════════════════════════════════════
//  SCENE POPULATION
// ════════════════════════════════════════════════════════════════════════════

export class Figures {
  constructor(scene, fields, biome, grazing) {
    this.F = fields;
    this.G = grazing;
    this.biome = biome;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    const robed = biome.id === 'sahel';
    const skin = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.14 });

    this.people = new THREE.InstancedMesh(
      personGeometry({ robe: robed, staff: robed }), skin, 90);
    this.people.castShadow = true;
    this.people.receiveShadow = true;
    this.people.frustumCulled = false;
    this.people.count = 0;
    scene.add(this.people);

    // one instanced mesh per animal kind, since the geometry differs
    this.animals = new Map();
    for (const kind of ['cattle', 'goat', 'gazelle', 'oryx']) {
      const mesh = new THREE.InstancedMesh(
        animalGeometry(kind),
        new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.15 }),
        420);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.animals.set(kind, mesh);
    }

    // clothing palettes: indigo and white for the Sahel, brighter wax print
    // for the delta and forest
    this.palette = robed
      ? [0x2f3f6b, 0xe4e0d2, 0x8a9ec4, 0xd8cdb4, 0x3c5a7a]
      : [0xb4472f, 0x2f6b58, 0xd8b23c, 0x3f4f8a, 0xc9c2b0];
  }

  // Herders stand with their animals; the rest of the household is at camp
  refresh(time, settlements = []) {
    const F = this.F, d = this.dummy;
    const counts = new Map([...this.animals.keys()].map(k => [k, 0]));
    let p = 0;

    for (const herd of [...this.G.herds, ...this.G.wildlife]) {
      const mesh = this.animals.get(herd.kindId);
      if (!mesh) continue;
      let n = counts.get(herd.kindId);
      const animals = Math.min(Math.round(herd.head), 34);

      for (let a = 0; a < animals && n < 420; a++) {
        // scatter around the herd centre, drifting slowly so it is not a ring
        const ang = (a / animals) * Math.PI * 2 + herd.x * 0.013 + time * 0.02;
        const rad = 2.5 + ((a * 7919) % 11) * 1.15;
        const x = herd.x + Math.cos(ang) * rad;
        const z = herd.z + Math.sin(ang) * rad;
        const y = F.groundY(x, z);
        d.position.set(x, y, z);
        // facing follows the walk, with a slow head-down grazing bob
        d.rotation.set(0, ang + Math.PI / 2 + Math.sin(time * 0.4 + a) * 0.25, 0);
        const cond = 0.82 + herd.condition * 0.3;
        d.scale.set(cond, cond, cond);
        d.updateMatrix();
        mesh.setMatrixAt(n, d.matrix);

        const base = { cattle: 0x6b4a33, goat: 0xb8ab96, gazelle: 0xc79a63, oryx: 0xe4dccb }[herd.kindId];
        this.color.set(base).multiplyScalar(0.62 + herd.condition * 0.45);
        mesh.setColorAt(n, this.color);
        n++;
      }
      counts.set(herd.kindId, n);

      // a herder with each domestic herd, standing off to one side
      if (!herd.kind.wild && p < 90) {
        const hx = herd.x + Math.cos(herd.x * 0.7) * 9;
        const hz = herd.z + Math.sin(herd.z * 0.7) * 9;
        p = this.placePerson(p, hx, hz, time, 1);
      }
    }

    // settlement populations track consent: a place losing its licence empties
    const consent = clamp(this.G.consent, 0, 1);
    for (const s of settlements) {
      const n = Math.round((s.residents ?? 4) * (0.35 + consent * 0.65));
      for (let k = 0; k < n && p < 90; k++) {
        const ang = (k / Math.max(n, 1)) * Math.PI * 2 + s.x;
        const r = 3 + (k % 4) * 2.6;
        p = this.placePerson(p, s.x + Math.cos(ang) * r, s.z + Math.sin(ang) * r, time, k);
      }
    }

    this.people.count = p;
    this.people.instanceMatrix.needsUpdate = true;
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
    for (const [kind, mesh] of this.animals) {
      mesh.count = counts.get(kind);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  placePerson(index, x, z, time, seed) {
    const d = this.dummy;
    const lim = this.F.SIZE / 2 - 4;
    x = clamp(x, -lim, lim); z = clamp(z, -lim, lim);
    d.position.set(x, this.F.groundY(x, z), z);
    // a slow turn on the spot, so figures are not frozen statues
    d.rotation.set(0, seed * 1.7 + Math.sin(time * 0.15 + seed) * 0.6, 0);
    const h = 0.94 + ((seed * 37) % 10) * 0.017;      // adults vary by ~15 cm
    d.scale.set(h, h, h);
    d.updateMatrix();
    this.people.setMatrixAt(index, d.matrix);
    this.color.set(this.palette[seed % this.palette.length]);
    this.people.setColorAt(index, this.color);
    return index + 1;
  }
}
