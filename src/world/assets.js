import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// ════════════════════════════════════════════════════════════════════════════
//  ASSET PIPELINE
//  glTF 2.0 with the metallic-roughness PBR workflow — the interchange format
//  Blender exports natively and Unity imports natively, so a model authored in
//  either drops straight in.
//
//  What this handles that a plain GLTFLoader call does not:
//
//    · Draco mesh compression and KTX2/Basis supercompressed textures, which
//      are what make a real asset budget viable over a network.
//    · LOD chains by naming convention. A file containing meshes named
//      Tree_LOD0 / Tree_LOD1 / Tree_LOD2 becomes a real THREE.LOD, the same
//      convention Unity's LODGroup importer uses.
//    · Instancing. A forest is tens of thousands of one tree, so each LOD level
//      is converted to an InstancedMesh and driven from the simulation, rather
//      than one draw call per plant.
//    · A graceful fall back to the procedural geometry already in the project
//      when an asset is absent, so the game runs with no assets installed at
//      all.
// ════════════════════════════════════════════════════════════════════════════

const DRACO_CDN = 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/';
const BASIS_CDN = 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/basis/';

let loader = null;

export function getLoader(renderer) {
  if (loader) return loader;
  loader = new GLTFLoader();

  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_CDN);
  draco.setDecoderConfig({ type: 'js' });
  loader.setDRACOLoader(draco);

  if (renderer) {
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(BASIS_CDN);
    ktx2.detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
  }
  return loader;
}

// ── material conformance ────────────────────────────────────────────────────
// Blender's Principled BSDF and Unity's Standard shader both export to glTF
// metallic-roughness. This checks what arrived and repairs the cases that
// commonly come through wrong from a hand-authored export.
export function conformMaterial(mat, { doubleSided = false } = {}) {
  if (!mat) return mat;
  const m = Array.isArray(mat) ? mat[0] : mat;

  // glTF stores base colour in sRGB and the data maps linearly. An export that
  // tags roughness or normal as sRGB washes out lighting in a way that is easy
  // to miss and hard to trace.
  if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
  for (const key of ['roughnessMap', 'metalnessMap', 'normalMap', 'aoMap', 'displacementMap'])
    if (m[key]) m[key].colorSpace = THREE.NoColorSpace;

  // foliage authored as a cutout needs alpha testing, not blending, or it sorts
  // incorrectly against itself
  if (m.transparent && m.alphaMap == null && m.map?.image) {
    m.alphaTest = Math.max(m.alphaTest, 0.5);
    m.transparent = false;
    m.depthWrite = true;
  }
  if (doubleSided) m.side = THREE.DoubleSide;

  // vegetation reads as plastic without this: leaves are rough dielectrics
  if (m.metalness === undefined || Number.isNaN(m.metalness)) m.metalness = 0;
  m.envMapIntensity = m.envMapIntensity ?? 0.4;
  return m;
}

// ── LOD extraction by naming convention ─────────────────────────────────────
// Matches Name_LOD0, Name_LOD1 … which is what Blender's exporter produces from
// a collection and what Unity's LODGroup importer expects.
export function extractLODs(root) {
  const levels = new Map();
  root.traverse(node => {
    if (!node.isMesh) return;
    const match = /^(.*?)[_-]LOD(\d+)$/i.exec(node.name);
    if (!match) return;
    const [, base, lod] = match;
    if (!levels.has(base)) levels.set(base, []);
    levels.get(base)[Number(lod)] = node;
  });
  return levels;
}

// Merges everything under a node into one geometry in local space, which is
// what instancing requires: an InstancedMesh draws a single geometry.
export function flattenToGeometry(node) {
  const geometries = [];
  node.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(node.matrixWorld).invert();
  node.traverse(child => {
    if (!child.isMesh) return;
    const g = child.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, child.matrixWorld));
    // merging requires a consistent attribute set
    for (const key of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
    if (!g.attributes.uv)
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    geometries.push(g);
  });
  if (!geometries.length) return null;
  const merged = geometries.length === 1
    ? geometries[0]
    : BufferGeometryUtils.mergeGeometries(geometries, false);
  if (merged) merged.computeBoundingSphere();
  return merged;
}

// ── the thing the game actually asks for ────────────────────────────────────
// Returns { levels: [{ geometry, material, distance }], source } where source
// is 'gltf' or 'procedural', so a caller can report which it got.
export async function loadModel(url, { renderer, fallback, distances = [0, 120, 400] } = {}) {
  try {
    const gltf = await getLoader(renderer).loadAsync(url);
    const lods = extractLODs(gltf.scene);

    if (lods.size) {
      const [, meshes] = [...lods.entries()][0];
      const levels = [];
      meshes.forEach((mesh, i) => {
        if (!mesh) return;
        const geometry = flattenToGeometry(mesh);
        if (!geometry) return;
        levels.push({
          geometry,
          material: conformMaterial(mesh.material, { doubleSided: true }),
          distance: distances[i] ?? distances[distances.length - 1] * (i + 1),
        });
      });
      if (levels.length) return { levels, source: 'gltf' };
    }

    // no LOD naming: take the whole scene as a single level
    const geometry = flattenToGeometry(gltf.scene);
    if (geometry) {
      let material = null;
      gltf.scene.traverse(n => { if (n.isMesh && !material) material = n.material; });
      return {
        levels: [{ geometry, material: conformMaterial(material, { doubleSided: true }), distance: 0 }],
        source: 'gltf',
      };
    }
    throw new Error('glTF contained no meshes');
  } catch (err) {
    if (!fallback) throw err;
    console.info(`asset unavailable (${url}), using procedural geometry:`, err.message);
    return { levels: fallback(), source: 'procedural' };
  }
}

// ── instanced LOD renderer ──────────────────────────────────────────────────
// One InstancedMesh per LOD level. Every frame the caller supplies transforms,
// and each instance is written into the level appropriate to its distance.
export class InstancedLOD {
  constructor(scene, levels, capacity) {
    this.levels = levels;
    this.capacity = capacity;
    this.meshes = levels.map(level => {
      const mesh = new THREE.InstancedMesh(level.geometry, level.material, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = level.distance < 200;      // distant shadows cost more than they show
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    });
    this.counts = new Array(levels.length).fill(0);
    this.colorTmp = new THREE.Color();
  }

  begin() { this.counts.fill(0); }

  // distance decides the level; returns false when that level is full
  add(matrix, distance, color = null) {
    let level = 0;
    for (let i = this.levels.length - 1; i >= 0; i--) {
      if (distance >= this.levels[i].distance) { level = i; break; }
    }
    const n = this.counts[level];
    if (n >= this.capacity) return false;
    this.meshes[level].setMatrixAt(n, matrix);
    if (color) this.meshes[level].setColorAt(n, color);
    this.counts[level]++;
    return true;
  }

  end() {
    this.meshes.forEach((mesh, i) => {
      mesh.count = this.counts[i];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m?.dispose();
      mesh.parent?.remove(mesh);
    }
  }
}
