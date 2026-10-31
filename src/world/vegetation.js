import * as THREE from 'three';
import { clamp } from '../sim/util.js';
import { TEX } from './textures.js';
import { loadModel, InstancedLOD } from './assets.js';
import { crownRadius, crownCentre } from '../sim/canopy.js';

const wind = { value: 0 };
export function setWindTime(t) { wind.value = t; }

function addWind(mat, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind;
    sh.uniforms.uWind = { value: strength };
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23;
       #else
         float ph = 0.0;
       #endif
       float gust = sin(uTime * 1.15 + ph * 0.4) * 0.5 + 0.75;
       float infl = max(position.y, 0.0);
       transformed.x += sin(uTime * 2.3 + ph) * uWind * gust * infl;
       transformed.z += cos(uTime * 1.9 + ph * 1.3) * uWind * 0.55 * infl;`
    );
  };
}

// Each species gets its own geometry and instance pool, so you can read the
// community composition off the ground: tussocks, brooms, thorn trees.
export class Vegetation {
  constructor(scene, fields, plants) {
    this.F = fields; this.P = plants;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.pools = new Map();

    for (const s of plants.herbs) {
      const geo = s.form === 'shrub'
        ? new THREE.IcosahedronGeometry(1, 0)
        : new THREE.ConeGeometry(0.32, 2, 3, 1);
      if (s.form === 'shrub') geo.translate(0, 0.75, 0); else geo.translate(0, 1, 0);
      const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.1,
        flatShading: s.form === 'shrub' });
      addWind(mat, s.form === 'shrub' ? 0.05 : 0.14);
      const max = s.form === 'shrub' ? 9000 : 22000;
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.castShadow = s.form === 'shrub';
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.pools.set(s.id, { mesh, max, species: s });
    }

    // Follow the simulation's own carrying capacity. Closed canopy needs tens
    // of thousands of crowns; the distance tiers below are what make that
    // affordable, since a crown beyond a couple of hundred metres is a blob.
    this.TREE_MAX = Math.min(60000, Math.max(3000, plants.maxTrees));
    const trunk = new THREE.CylinderGeometry(0.13, 0.3, 1, 6);
    trunk.translate(0, 0.5, 0);
    const tm = new THREE.MeshStandardMaterial({
      color: 0x9a8266, map: TEX.bark, bumpMap: TEX.barkB, bumpScale: 0.4,
      roughness: 1, envMapIntensity: 0.12,
    });
    this.trunks = new THREE.InstancedMesh(trunk, tm, this.TREE_MAX);

    // two crown forms: flat umbrella (acacias) and rounded (balanites)
    this.crownFlat = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
      this.crownMat(), this.TREE_MAX);
    this.crownRound = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1), this.crownMat(), this.TREE_MAX);

    // ── distance tiers ───────────────────────────────────────────────────
    // Beyond a couple of hundred metres a trunk is a pixel wide and a
    // subdivided crown is wasted, so far trees collapse to a single low-poly
    // form. It is the same trick a glTF LOD chain does, without the download.
    this.crownFar = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0), this.crownMat(), this.TREE_MAX);
    this.crownFar.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crownFar.castShadow = false;
    this.crownFar.receiveShadow = false;
    this.crownFar.frustumCulled = false;
    scene.add(this.crownFar);
    this.NEAR_TREE = 220;

    for (const m of [this.trunks, this.crownFlat, this.crownRound]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      scene.add(m);
    }
    this.modelLODs = new Map();     // speciesId -> InstancedLOD, when a model loads
    this.rebuildHerbs();
  }

  // Loads a glTF per species where one is configured. Anything that fails to
  // arrive simply keeps the procedural crown, so the game runs with no assets
  // installed at all.
  async loadModels(scene, renderer, species, onReport) {
    const loaded = [];
    for (const s of species) {
      if (!s.model || s.form !== 'tree') continue;
      try {
        const { levels, source } = await loadModel(`models/${s.model}`, {
          renderer, distances: [0, 90, 280],
        });
        if (source !== 'gltf') continue;
        this.modelLODs.set(s.id, new InstancedLOD(scene, levels, this.TREE_MAX));
        loaded.push(s.name);
      } catch { /* keep the procedural crown */ }
    }
    if (onReport) onReport(loaded);
    return loaded;
  }

  crownMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.98, flatShading: true, envMapIntensity: 0.12 });
    addWind(m, 0.03);
    return m;
  }

  rebuildHerbs(camera) {
    const F = this.F, P = this.P, d = this.dummy;
    const cx = camera ? camera.position.x : 0, cz = camera ? camera.position.z : 0;
    const RANGE = 330;
    for (const [id, pool] of this.pools) {
      const s = pool.species;
      const cv = P.cover.get(id);
      let n = 0;
      for (let a = 0; a < pool.max * 2 && n < pool.max; a++) {
        const c = (Math.random() * F.N) | 0, r = (Math.random() * F.N) | 0;
        const i = F.idx(c, r);
        const g = cv[i];
        if (g < 0.03 || Math.random() > g * 1.6 || F.water[i] > 0.02) continue;
        const x = F.worldX(c) + (Math.random() - 0.5) * F.CELL;
        const z = F.worldZ(r) + (Math.random() - 0.5) * F.CELL;
        // thin the tufts out with distance rather than scattering them evenly
        // across the whole site, so the near field can be dense
        if (camera) {
          const dist = Math.hypot(x - cx, z - cz);
          if (dist > RANGE && Math.random() > RANGE / dist * 0.35) continue;
        }
        d.position.set(x, F.groundY(x, z) - 0.12, z);
        if (s.form === 'shrub') {
          const sc = s.height * (0.4 + g * 0.7) * (0.7 + Math.random() * 0.5);
          d.scale.set(sc * 0.8, sc * 0.7, sc * 0.8);
        } else {
          d.scale.set(1.2 + Math.random() * 0.7,
                      s.height * (0.5 + g) * (0.7 + Math.random() * 0.6),
                      1.2 + Math.random() * 0.7);
        }
        d.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * 3.14, (Math.random() - 0.5) * 0.2);
        d.updateMatrix();
        pool.mesh.setMatrixAt(n, d.matrix);
        const m = F.moist[i];
        this.color.setHSL(s.hue + m * 0.07, s.sat + m * 0.18, 0.3 + g * 0.15 + Math.random() * 0.05);
        pool.mesh.setColorAt(n, this.color);
        n++;
      }
      pool.mesh.count = n;
      pool.mesh.instanceMatrix.needsUpdate = true;
      if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    }
  }

  refreshTrees(isDry, camera) {
    const F = this.F, d = this.dummy, trees = this.P.trees;
    let nT = 0, nFlat = 0, nRound = 0, nFar = 0;
    const cx = camera ? camera.position.x : 0, cz = camera ? camera.position.z : 0;
    const nearSq = this.NEAR_TREE * this.NEAR_TREE;
    for (const lod of this.modelLODs.values()) lod.begin();
    for (let k = 0; k < trees.length && nT < this.TREE_MAX; k++) {
      const t = trees[k], s = t.sp;
      const h = 1.6 + t.size * s.height;
      const y = F.groundY(t.x, t.z);
      const dx = t.x - cx, dz = t.z - cz;
      const distSq = dx * dx + dz * dz;
      const far = camera && distSq > nearSq;

      // a real model takes precedence over the procedural crown
      const lod = this.modelLODs.get(s.id);
      if (lod) {
        // the Blender models have their origin at the base of the trunk and
        // are authored at full height, so scale is simply the growth fraction
        const scale = Math.max(0.05, t.size) * (0.85 + t.crownVar * 0.2);
        d.position.set(t.x, y - 0.15, t.z);
        d.rotation.set(t.tilt, t.rot, 0);
        d.scale.set(scale, scale, scale);
        d.updateMatrix();
        this.color.setHSL(s.hue + t.tone * 0.045,
                          clamp(s.sat * 1.75 * (0.62 + t.vigour * 0.5), 0, 0.85),
                          0.07 + t.vigour * 0.11);
        lod.add(d.matrix, Math.sqrt(distSq), this.color);
        continue;
      }

      if (far) {
        // one blob, no trunk, no shadow
        const crFar = crownRadius(s, t.size) * t.crownVar;
        // seat the crown on the top of the stem rather than above it, so a
        // trunkless far tree still reads as standing on the ground
        d.position.set(t.x, y + crownCentre(s, t.size) * 0.9, t.z);
        d.rotation.set(0, t.rot, 0);
        d.scale.set(crFar, crFar * (s.crown === 'flat' ? s.crownDepth * 1.4 : s.crownDepth), crFar);
        d.updateMatrix();
        this.crownFar.setMatrixAt(nFar, d.matrix);
        this.color.setHSL(s.hue + t.tone * 0.045,
                          clamp(s.sat * 1.75 * (0.62 + t.vigour * 0.5), 0, 0.85),
                          (0.07 + t.vigour * 0.11) * (0.78 + t.size * 0.5));
        this.crownFar.setColorAt(nFar++, this.color);
        continue;
      }

      d.position.set(t.x, y - 0.3, t.z);
      d.rotation.set(t.tilt, t.rot, 0);
      d.scale.set(0.45 + t.size * 1.2, h, 0.45 + t.size * 1.2);
      d.updateMatrix();
      this.trunks.setMatrixAt(nT++, d.matrix);

      // reverse-phenology species stand bare through the rains
      const leafOn = s.reversePhenology ? isDry : true;
      const leaf = leafOn ? 1 : 0.18;
      // 0.4 kept crowns clear of each other, which reads as scattered trees no
      // matter how many there are. Real closed canopy is crowns interlocking.
      const cr = crownRadius(s, t.size) * leaf * t.crownVar;
      d.position.set(t.x, y + crownCentre(s, t.size), t.z);
      d.rotation.set(t.tilt, t.rot * 1.7, 0);
      d.scale.set(cr, cr * (s.crown === 'flat' ? s.crownDepth * 1.4 : s.crownDepth), cr);
      d.updateMatrix();
      // Individual variation, and a lightness gradient with height: emergent
      // crowns catch the sun while the sub-canopy sits in shade. Without this
      // a closed canopy reads as one flat green sheet.
      const emergent = clamp(t.size * 1.25, 0, 1);
      // Foliage authored at sat ~0.28 washed out to pale mint under the pale
      // blue hemisphere light. Real leaf colour is far more saturated and
      // darker than it looks by eye, and it has to out-argue the sky.
      this.color.setHSL(
        s.hue + t.tone * 0.045,
        clamp(s.sat * 1.75 * (0.62 + t.vigour * 0.5) * (0.9 + t.tone * 0.2), 0, 0.85),
        (0.07 + t.vigour * 0.11) * (0.72 + emergent * 0.55));
      if (s.crown === 'flat') {
        this.crownFlat.setMatrixAt(nFlat, d.matrix);
        this.crownFlat.setColorAt(nFlat++, this.color);
      } else {
        this.crownRound.setMatrixAt(nRound, d.matrix);
        this.crownRound.setColorAt(nRound++, this.color);
      }
    }
    for (const lod of this.modelLODs.values()) lod.end();
    this.trunks.count = nT;
    this.crownFlat.count = nFlat;
    this.crownRound.count = nRound;
    this.crownFar.count = nFar;
    this.trunks.instanceMatrix.needsUpdate = true;
    this.crownFlat.instanceMatrix.needsUpdate = true;
    this.crownRound.instanceMatrix.needsUpdate = true;
    this.crownFar.instanceMatrix.needsUpdate = true;
    if (this.crownFlat.instanceColor) this.crownFlat.instanceColor.needsUpdate = true;
    if (this.crownRound.instanceColor) this.crownRound.instanceColor.needsUpdate = true;
    if (this.crownFar.instanceColor) this.crownFar.instanceColor.needsUpdate = true;
  }
}

// ── herds, drawn where the agents actually are ─────────────────────────────
