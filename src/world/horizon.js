import * as THREE from 'three';
import { fbm, ridged, clamp } from '../sim/util.js';

// ════════════════════════════════════════════════════════════════════════════
//  HORIZON
//  The single largest thing separating a landscape from a diorama is that a
//  real one does not stop. This continues the terrain past the playable area,
//  puts ridgelines on the skyline where the biome calls for them, and lays a
//  cloud deck overhead — the three things that give a wide shot its depth.
// ════════════════════════════════════════════════════════════════════════════

export function buildHorizon(scene, fields, biome) {
  const S = fields.SIZE;
  const P = biome.palette;
  const H = biome.horizon || {};

  // ── surrounding land, continuing the same landform out to the haze ───────
  const FAR = S * 7;
  const geo = new THREE.PlaneGeometry(FAR, FAR, 150, 150);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  geo.setAttribute('color', col);

  const near = new THREE.Color(P.grass).lerp(new THREE.Color(P.sand), 0.45);
  const far = new THREE.Color(P.fog.color);
  const tmp = new THREE.Color();
  const T = biome.terrain;

  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    const dist = Math.max(Math.abs(x), Math.abs(z));
    // fade the far field in only outside the playable square, so the seam hides
    const mask = clamp((dist - S * 0.48) / (S * 0.35), 0, 1);
    const macro = (fbm(x * T.macroScale * 0.7 + 200, z * T.macroScale * 0.7 + 60, 5) - 0.5)
                  * T.relief * 1.8;
    const ridge = H.mountains
      ? Math.pow(ridged(x * 0.00035 + 9, z * 0.00035 + 4, 4), 2.1) *
        (H.height ?? 320) * clamp((dist - S * 1.1) / (S * 1.6), 0, 1)
      : 0;
    const y = T.baseElevation - S * 0.012 + macro * mask + ridge;
    pos.setY(v, y);
    // aerial perspective baked in: distant ground desaturates toward the haze
    tmp.copy(near).lerp(far, clamp(dist / (S * 2.4), 0, 0.92));
    col.setXYZ(v, tmp.r, tmp.g, tmp.b);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.1,
    fog: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.5;
  mesh.receiveShadow = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  // ── cloud deck ───────────────────────────────────────────────────────────
  const clouds = buildClouds(scene, S, P);

  return { mesh, clouds };
}

// Procedural cumulus painted once into a canvas, scrolling overhead.
function buildClouds(scene, S, P) {
  const size = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    // billowing shapes: fbm warped by another fbm, thresholded soft
    const wx = x * 0.012 + fbm(x * 0.004, y * 0.004, 3) * 4;
    const wy = y * 0.012 + fbm(x * 0.004 + 30, y * 0.004 + 12, 3) * 4;
    let n = fbm(wx, wy, 5);
    n = clamp((n - 0.46) * 3.4, 0, 1);
    const shade = 200 + fbm(wx * 2, wy * 2, 2) * 55;
    img.data[i] = shade;
    img.data[i + 1] = shade;
    img.data[i + 2] = shade * 0.99;
    img.data[i + 3] = Math.pow(n, 1.4) * 235;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 2.4);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.PlaneGeometry(S * 14, S * 14, 1, 1);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity: 0.72, depthWrite: false,
    side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = S * 0.55;
  mesh.renderOrder = -2;
  scene.add(mesh);

  return {
    mesh, tex,
    update(dt) {
      tex.offset.x += dt * 0.0016;
      tex.offset.y += dt * 0.0007;
    },
  };
}
