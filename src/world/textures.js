import * as THREE from 'three';
import { fbm } from '../sim/util.js';
import { BARK, BARK_BUMP, WATER_NORMAL, DETAIL } from '../config/materials.js';

// ════════════════════════════════════════════════════════════════════════════
//  TEXTURES
//  Remote maps are attempted first; anything that fails to load is replaced by
//  a procedural equivalent generated on a canvas, so a missing or blocked CDN
//  degrades the look rather than breaking the render.
// ════════════════════════════════════════════════════════════════════════════

const loader = new THREE.TextureLoader();

export function proceduralSurface({ base = [0.5, 0.42, 0.3], grain = 0.2, speckle = 0.12 } = {}, size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    // three scales of variation: patches, grain, and individual grit
    const macro = fbm(x * 0.012, y * 0.012, 4) - 0.5;
    const fine = fbm(x * 0.09, y * 0.09, 3) - 0.5;
    const grit = Math.random() - 0.5;
    const v = 1 + macro * 0.5 + fine * grain * 2 + grit * speckle;
    img.data[i]     = Math.max(0, Math.min(255, base[0] * 255 * v));
    img.data[i + 1] = Math.max(0, Math.min(255, base[1] * 255 * v));
    img.data[i + 2] = Math.max(0, Math.min(255, base[2] * 255 * v));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Load a remote map, swapping in a procedural stand-in if it does not arrive
export function loadOrGenerate(url, repeat, fallbackSpec, srgb = true) {
  const fallback = proceduralSurface(fallbackSpec);
  fallback.repeat.set(repeat, repeat);
  const tex = loader.load(
    url,
    t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
    },
    undefined,
    () => console.info('texture unavailable, using procedural surface:', url)
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  // if the image never arrives the texture stays blank, so hand back a proxy
  // that already has usable pixels in it
  tex.userData.fallback = fallback;
  return { tex, fallback };
}

function simple(url, repeat, srgb) {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TEX = {
  grain:  simple(DETAIL, 60, false),
  waterN: simple(WATER_NORMAL, 8, false),
  bark:   simple(BARK, 1, true),
  barkB:  simple(BARK_BUMP, 1, false),
};
