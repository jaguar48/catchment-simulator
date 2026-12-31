import * as THREE from 'three';
import { clamp } from '../sim/util.js';
import { TEX } from './textures.js';
import { loadModel, InstancedLOD } from './assets.js';
import { crownRadius, crownCentre, treeHeight as treeHeightOf } from '../sim/canopy.js';

// Trunk thickness (a scale on the unit trunk, about 0.6 m across at 1) in
// proportion to how tall the species grows: a 10 m larch or birch is 25 to
// 35 cm across at the base, a 40 m rainforest emergent a metre or more.
function trunkWidth(s, size) {
  const full = Math.min(1.7, Math.max(0.32, (1.6 + s.height) / 24));
  return full * (0.35 + 0.65 * Math.min(1, size));
}
import { bareBroadleafGeometry, bareConiferGeometry, twigCardGeometry, acaciaFrameGeometry, shrubGeometry, grassTuftGeometry, foliageMaterial, FOLIAGE,
         broadleafCardGeometry, coniferCardGeometry, umbrellaCardGeometry } from './treeShapes.js';


const wind = { value: 0 };
export function setWindTime(t) { wind.value = t; FOLIAGE.time.value = t; }

// Each species gets its own geometry and instance pool, so you can read the
// community composition off the ground: tussocks, brooms, thorn trees.
export class Vegetation {
  constructor(scene, fields, plants) {
    this.F = fields; this.P = plants;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.pools = new Map();

    for (const s of plants.herbs) {
      // shrubs are lumpy mounds, grasses are tufts of curving blades
      const geo = s.form === 'shrub' ? shrubGeometry() : grassTuftGeometry();
      const mat = s.form === 'shrub'
        ? foliageMaterial({ wind: 0.05, brighten: 1.35 })
        : foliageMaterial({ wind: 0.14, textured: false, brighten: 1.1 });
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
      color: 0x6e6257, map: TEX.bark, bumpMap: TEX.barkB, bumpScale: 0.4,
      roughness: 1, envMapIntensity: 0.12,
    });
    this.trunks = new THREE.InstancedMesh(trunk, tm, this.TREE_MAX);
    // flat-crowned acacias stand on a forked frame, not a single pole
    this.frames = new THREE.InstancedMesh(acaciaFrameGeometry(), tm, this.TREE_MAX);
    this.frames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.frames.castShadow = true; this.frames.receiveShadow = true; this.frames.frustumCulled = false;
    this.frames.count = 0;
    scene.add(this.frames);

    // three crown forms, each built as a plant rather than a primitive (see
    // treeShapes.js): layered umbrella pads for acacias, a dome of leaf
    // masses for broadleaves, and drooping ragged tiers for spruce and fir
    // Near crowns are built from leaf cards (cut-out sprigs and needle sprays
    // round a dense core), which is what makes them read as foliage rather
    // than as solid lumps; far crowns stay single low-poly forms.
    this.crownFlat = new THREE.InstancedMesh(umbrellaCardGeometry(), this.crownMat(), this.TREE_MAX);
    this.crownRound = new THREE.InstancedMesh(broadleafCardGeometry(), this.crownMat(), this.TREE_MAX);
    // a pine's crown is rounded but made of needle sprays, near and far
    this.crownPine = new THREE.InstancedMesh(broadleafCardGeometry({ needles: true, cards: 150 }), this.crownMat(), this.TREE_MAX);
    this.crownFarPine = new THREE.InstancedMesh(broadleafCardGeometry({ needles: true, cards: 28, coreDetail: 0, cardScale: 1.35 }), this.farCardMat(), this.TREE_MAX);
    for (const m of [this.crownPine, this.crownFarPine]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m === this.crownPine; m.receiveShadow = m === this.crownPine; m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
    }
    // wider skirts: at the simulation's crown width the spruce read as needles
    this.crownCone = new THREE.InstancedMesh(coniferCardGeometry({ slim: 1.3 }), this.crownMat(), this.TREE_MAX);
    // leafless broadleaves in winter: the bare branch skeleton up close, a
    // grey-purple haze of twigs far off (a snow-capped ball read as a snowball,
    // and a solid brown one as a boulder)
    this.crownBare = new THREE.InstancedMesh(bareBroadleafGeometry(), foliageMaterial({ wind: 0.02, cards: true, snowMax: 0.35, brighten: 1.15 }), this.TREE_MAX);
    const twigMat = foliageMaterial({ wind: 0, cards: true, snow: false, brighten: 1.25 });
    this.crownFarBare = new THREE.InstancedMesh(twigCardGeometry({ shape: 'round', cards: 30 }), twigMat, this.TREE_MAX);
    // a leafless larch is a narrow spire of fine branches, near and far
    this.crownBareCone = new THREE.InstancedMesh(bareConiferGeometry(), this.crownBare.material, this.TREE_MAX);
    this.crownFarBareCone = new THREE.InstancedMesh(twigCardGeometry({ shape: 'cone', cards: 22 }), twigMat, this.TREE_MAX);
    for (const m of [this.crownBare, this.crownFarBare, this.crownBareCone, this.crownFarBareCone]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m === this.crownBare || m === this.crownBareCone;
      m.receiveShadow = m.castShadow;
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
    }

    // ── distance tiers ───────────────────────────────────────────────────
    // Beyond a couple of hundred metres a trunk is a pixel wide and a
    // subdivided crown is wasted, so far trees collapse to a single low-poly
    // form. It is the same trick a glTF LOD chain does, without the download.
    // far crowns are lighter card clusters: a smooth blob is what gave a
    // forest seen across the site its game look
    this.crownFar = new THREE.InstancedMesh(broadleafCardGeometry({ cards: 28, coreDetail: 0, cardScale: 1.35 }), this.farCardMat(), this.TREE_MAX);
    this.crownFarCone = new THREE.InstancedMesh(coniferCardGeometry({ tiers: 7, perBranch: 1 }), this.farCardMat(), this.TREE_MAX);
    for (const m of [this.crownFar, this.crownFarCone]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      scene.add(m);
    }
    this.NEAR_TREE = 220;

    // winter state, set by the caller each refresh: deciduous crowns go bare
    // and evergreen ones carry snow
    this.winter = { bare: 0, snow: 0 };      // both 0..1, eased by the caller
    this.white = new THREE.Color(0xdfe5ec);
    this.bark = new THREE.Color(0x5e5348);

    for (const m of [this.trunks, this.crownFlat, this.crownRound, this.crownCone]) {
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

  // the far crowns have no leaf texture, which on average darkens a near
  // crown by about a third: they are drawn darker to match
  // far off, snow only catches the tops of the crowns
  farCardMat() {
    return this._farCardMat ||= foliageMaterial({ wind: 0, cards: true, brighten: 1.12, snowMax: 0.28 });
  }

  crownMat(textured = true) {
    // the far tier has no leaf texture and no dark gaps in it, so it is lit
    // lower to match the near crowns rather than standing out as lime green
    // far off, snow only catches the tops: a far crown fully whitened turned a
    // spruce forest into pale grey spikes
    return textured
      ? foliageMaterial({ wind: 0.03, cards: true, brighten: 1.12, snowMax: 0.6 })
      : foliageMaterial({ wind: 0.03, textured: false, brighten: 0.82, snowMax: 0.18 });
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
        if(this.detail?.ready && Math.hypot(x-cx,z-cz)<32)continue;
        d.position.set(x, F.groundY(x, z) - 0.12, z);
        // Snow buries what is shorter than it and leaves the rest standing:
        // moss and low sedge vanish under 20 cm, while last summer's reed
        // stems and the tops of the Labrador tea stand up out of it, straw
        // coloured. (Squashing every plant flat made a winter site look bare
        // of everything.) Dead grass still lodges a little.
        const depth = +this.winter.depth || 0;
        const lodge = 1 - 0.2 * Math.min(1, (+this.winter.bare || 0));
        if (s.form === 'shrub') {
          const sc = s.height * (0.4 + g * 0.7) * (0.7 + Math.random() * 0.5);
          const H = sc * 1.3;                         // the mound's height
          if (depth > 0.02 && H <= depth * 1.05) continue;
          const k = depth > 0.02 ? (H - depth) / H : 1;
          d.scale.set(sc * 0.8 * (0.6 + 0.4 * k), sc * 0.7 * k, sc * 0.8 * (0.6 + 0.4 * k));
          d.position.y += depth * 0.92;
        } else {
          const sy = s.height * (0.5 + g) * (0.7 + Math.random() * 0.6) * lodge;
          const H = sy * 1.7;                         // the tuft's height
          if (depth > 0.02 && H <= depth * 1.05) continue;
          d.scale.set(1.2 + Math.random() * 0.7, depth > 0.02 ? (H - depth) / 1.7 : sy, 1.2 + Math.random() * 0.7);
          d.position.y += depth * 0.92;
        }
        d.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * 3.14, (Math.random() - 0.5) * 0.2);
        d.updateMatrix();
        pool.mesh.setMatrixAt(n, d.matrix);
        const m = F.moist[i];
        this.color.setHSL(s.hue + m * 0.07, s.sat + m * 0.18, 0.3 + g * 0.15 + Math.random() * 0.05);
        const dormant = +this.winter.bare || 0;
        if (dormant > 0) {
          // dormant: cured straw, and pressed flat under any snow
          this.straw ||= new THREE.Color();
          this.straw.setHSL(0.1, 0.22, 0.42 + Math.random() * 0.06);
          this.color.lerp(this.straw, dormant);
        }
        pool.mesh.setColorAt(n, this.color);
        n++;
      }
      pool.mesh.count = n;
      pool.mesh.instanceMatrix.needsUpdate = true;
      if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    }
  }

  refreshTrees(isDry, camera) {
    this.detail?.trees(camera,!!isDry);
    const F = this.F, d = this.dummy, trees = this.P.trees;
    let nT = 0, nFlat = 0, nRound = 0, nFar = 0, nCone = 0, nFarCone = 0, nBare = 0, nFarBare = 0, nBareCone = 0, nFarBareCone = 0;
    let nPine = 0, nFarPine = 0, nFrame = 0;
    const W = this.winter;
    // snow is laid on upward-facing foliage in the shader
    FOLIAGE.snow.value = Math.min(1, (+W.snow || 0) * 1.6);
    const cx = camera ? camera.position.x : 0, cz = camera ? camera.position.z : 0;
    const nearSq = this.NEAR_TREE * this.NEAR_TREE;
    for (const lod of this.modelLODs.values()) lod.begin();
    for (let k = 0; k < trees.length && nT < this.TREE_MAX; k++) {
      const t = trees[k], s = t.sp;
      if(this.detail?.near.has(t))continue;
      const h = 1.6 + t.size * s.height;
      const y = F.groundY(t.x, t.z);
      const dx = t.x - cx, dz = t.z - cz;
      const distSq = dx * dx + dz * dz + (camera?(camera.position.y-y-h*.5)**2:0);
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
        // A far crown stands in for the clump around it: a 2 m fir crown is
        // three pixels at 600 m and a conifer forest would vanish entirely,
        // which is not what a forest looks like from a hill.
        const crFar = crownRadius(s, t.size) * t.crownVar * (s.crown === 'cone' ? 1.5 : 1.2);
        // seat the crown on the top of the stem rather than above it, so a
        // trunkless far tree still reads as standing on the ground
        d.position.set(t.x, y + crownCentre(s, t.size) * 0.9, t.z);
        d.rotation.set(0, t.rot, 0);
        const bareFar = s.deciduous ? (+W.bare || 0) : 0;
        const k = 1 - 0.15 * bareFar;
        d.scale.set(crFar * k, crFar * k * (s.crown === 'flat' ? s.crownDepth * 1.4 : s.crownDepth), crFar * k);
        d.updateMatrix();
        const farBare = s.deciduous && (+W.bare || 0) > 0.5;
        const bareCone = farBare && s.crown === 'cone';
        const pine = !farBare && s.needles && s.crown !== 'cone';
        const farMesh = bareCone ? this.crownFarBareCone : farBare ? this.crownFarBare : pine ? this.crownFarPine : s.crown === 'cone' ? this.crownFarCone : this.crownFar;
        farMesh.setMatrixAt(bareCone ? nFarBareCone : farBare ? nFarBare : pine ? nFarPine : s.crown === 'cone' ? nFarCone : nFar, d.matrix);
        this.color.setHSL(s.hue + 0.015 + t.tone * 0.045,
                          clamp(s.sat * 1.45 * (0.62 + t.vigour * 0.5), 0, 0.72),
                          (0.07 + t.vigour * 0.11) * (0.74 + t.size * 0.45));
        if (s.crown === 'cone' && !s.deciduous) this.color.multiplyScalar(0.62);
        // leafless crowns far off are a dark purple-grey haze of twigs, not a pink ball
        if (bareFar > 0) this.color.lerp(this.farTwig ||= new THREE.Color(0x4f4a4c), 0.9 * bareFar);
        if (s.needles && !s.deciduous) this.color.multiplyScalar(0.72);
        if (bareCone) farMesh.setColorAt(nFarBareCone++, this.color);
        else if (pine) farMesh.setColorAt(nFarPine++, this.color);
        else if (farBare) farMesh.setColorAt(nFarBare++, this.color);
        else if (s.crown === 'cone') farMesh.setColorAt(nFarCone++, this.color);
        else farMesh.setColorAt(nFar++, this.color);
        // A pine or a birch carries its crown high on a bare stem. Drawn
        // without it, the far crown hung in the air like a balloon.
        const lift = crownCentre(s, t.size) * 0.9 - crFar * k * (s.crown === 'flat' ? s.crownDepth * 1.4 : s.crownDepth);
        if (lift > 1.2 && nT < this.TREE_MAX) {
          d.position.set(t.x, y - 0.3, t.z);
          d.rotation.set(t.tilt, t.rot, 0);
          const tw = trunkWidth(s, t.size);
          d.scale.set(tw, crownCentre(s, t.size) * 0.9 + 0.3, tw);
          d.updateMatrix();
          this.trunks.setMatrixAt(nT++, d.matrix);
        }
        continue;
      }

      // The trunk stops inside the crown. Drawn to the full tree height, it
      // poked out through the top of every crown that was scaled down for a
      // young or thin tree, and a forest read as a field of sticks.
      const trunkH = Math.min(h, crownCentre(s, t.size) + 0.3);
      d.position.set(t.x, y - 0.3, t.z);
      d.rotation.set(t.tilt, t.rot, 0);
      const tw = trunkWidth(s, t.size);
      const bareish = s.deciduous && (+W.bare || 0) > 0.5;
      if (bareish) d.rotation.set(0, t.rot, 0);
      if (s.crown === 'flat') {
        // the frame reaches out to the crown's own width
        const crw = crownRadius(s, t.size) * t.crownVar;
        d.rotation.set(0, t.rot, 0);
        d.scale.set(crw, crownCentre(s, t.size) + 0.3, crw);
        d.updateMatrix();
        this.frames.setMatrixAt(nFrame++, d.matrix);
      } else {
      d.scale.set(tw, trunkH, tw);
      d.updateMatrix();
      this.trunks.setMatrixAt(nT++, d.matrix);
      }

      // reverse-phenology species stand bare through the rains
      // leaf is 0..1: crowns thin and turn as the season eases in, not at once
      const dryF = +isDry || 0, bareF = +W.bare || 0;
      const leafF = s.reversePhenology ? dryF : s.deciduous ? 1 - bareF : 1;
      // a leafless crown keeps most of its size as twigs; a leafy one is full
      const bareNow = s.deciduous && leafF < 0.5;
      const leaf = bareNow ? 0.95 : 0.18 + 0.82 * leafF;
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
      // saturation held back: at 1.75 broadleaf canopy came out lime
      this.color.setHSL(
        s.hue + 0.015 + t.tone * 0.045,
        clamp(s.sat * 1.45 * (0.62 + t.vigour * 0.5) * (0.9 + t.tone * 0.2), 0, 0.72),
        (0.07 + t.vigour * 0.11) * (0.68 + emergent * 0.5));
      // spruce and fir read near-black from any distance; pale cones looked like mint
      if (s.crown === 'cone' && !s.deciduous) this.color.multiplyScalar(0.62);
      if (s.deciduous && leafF < 1) this.color.lerp(this.bark, 0.8 * (1 - leafF));
      if (bareNow) { d.rotation.set(0, t.rot, 0); d.updateMatrix(); }
      if (bareNow && s.crown === 'cone') {
        // a bare larch keeps its full height: the spire runs the length of the crown
        this.color.copy(this.bark).lerp(this.twig ||= new THREE.Color(0x6a6058), 0.6).multiplyScalar(0.85 + t.tone * 0.1);
        this.crownBareCone.setMatrixAt(nBareCone, d.matrix);
        this.crownBareCone.setColorAt(nBareCone++, this.color);
      } else if (bareNow) {
        this.color.copy(this.bark).lerp(this.twig ||= new THREE.Color(0x6a6058), 0.6).multiplyScalar(0.85 + t.tone * 0.1);
        this.crownBare.setMatrixAt(nBare, d.matrix);
        this.crownBare.setColorAt(nBare++, this.color);
      } else if (s.crown === 'cone') {
        this.crownCone.setMatrixAt(nCone, d.matrix);
        this.crownCone.setColorAt(nCone++, this.color);
      } else if (s.needles) {
        // pine needles are darker and bluer than broadleaf
        this.color.multiplyScalar(0.72);
        this.crownPine.setMatrixAt(nPine, d.matrix);
        this.crownPine.setColorAt(nPine++, this.color);
      } else if (s.crown === 'flat') {
        this.crownFlat.setMatrixAt(nFlat, d.matrix);
        this.crownFlat.setColorAt(nFlat++, this.color);
      } else {
        this.crownRound.setMatrixAt(nRound, d.matrix);
        this.crownRound.setColorAt(nRound++, this.color);
      }
    }
    for (const lod of this.modelLODs.values()) lod.end();
    this.trunks.count = nT;
    this.frames.count = nFrame;
    this.frames.instanceMatrix.needsUpdate = true;
    this.crownFlat.count = nFlat;
    this.crownRound.count = nRound;
    this.crownCone.count = nCone;
    this.crownFar.count = nFar;
    this.crownFarCone.count = nFarCone;
    for (const [m, n] of [[this.crownPine, nPine], [this.crownFarPine, nFarPine],
                          [this.crownBare, nBare], [this.crownFarBare, nFarBare],
                          [this.crownBareCone, nBareCone], [this.crownFarBareCone, nFarBareCone]]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.crownFarCone.instanceMatrix.needsUpdate = true;
    if (this.crownFarCone.instanceColor) this.crownFarCone.instanceColor.needsUpdate = true;
    this.crownCone.instanceMatrix.needsUpdate = true;
    if (this.crownCone.instanceColor) this.crownCone.instanceColor.needsUpdate = true;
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
