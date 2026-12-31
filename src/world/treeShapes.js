// ════════════════════════════════════════════════════════════════════════════
//  TREE AND PLANT SHAPES
//  Procedural geometry for crowns, shrubs and grass, built once and shared by
//  every instance. Three things make these read as plants rather than as
//  coloured primitives:
//
//  - silhouette: a spruce is a stack of drooping branch tiers with ragged
//    edges, a broadleaf crown is a cluster of lumpy masses, grass is blades;
//  - self-shading: a vertex colour darkens the inside and underside of each
//    crown, the way real foliage shades itself (ambient occlusion, baked);
//  - a leaf texture, so a crown up close has clumps and gaps, not a flat fill.
//
//  The shared foliage material also carries the snow: snow is laid on faces
//  that point up, in the shader, so a winter spruce has white on its branch
//  tops and dark green beneath, instead of the whole crown fading to grey.
// ════════════════════════════════════════════════════════════════════════════

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// deterministic 3D value noise, enough to make lumps and ragged edges
const h3 = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => h3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v),
           L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
let SEED = 1;
const rand = () => { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; };

// Leaf texture coordinates, projected face by face along whichever axis the
// face looks down. Wrapping the texture round the crown like a globe pinched
// it to streaks over the top, which is the part of a crown the camera sees.
function sphericalUV(geo, rep = 3) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const k = rep * 0.55;
  if (geo.index) {
    // shared vertices: pick each vertex's axis from its own normal
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const nn = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
      uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }
  for (let f = 0; f + 2 < p.count; f += 3) {
    a.fromBufferAttribute(p, f); b.fromBufferAttribute(p, f + 1); c.fromBufferAttribute(p, f + 2);
    n.subVectors(c, b).cross(b.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let j = 0; j < 3; j++) {
      const i = f + j, x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
      uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// baked self-shading: darker low down and towards the middle of the crown
function bakeShade(geo, { low = -1, high = 1, core = 0.45, floor = 0.42 } = {}) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const up = Math.min(1, Math.max(0, (y - low) / (high - low)));
    const out = Math.min(1, Math.hypot(x, z) / core);
    const v = floor + (1 - floor) * (0.45 * up + 0.55 * Math.pow(out, 0.7)) * (0.92 + 0.16 * noise3(x * 6, y * 6, z * 6));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.min(1.08, v);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// How much each vertex faces the sky, from the true surface normal. Snow is
// laid by this, not by the softened lighting normals, so it settles on the
// tops of branches and never on their undersides.
function bakeUp(geo) {
  const n = geo.attributes.normal, up = new Float32Array(n.count);
  for (let i = 0; i < n.count; i++) up[i] = n.getY(i);
  geo.setAttribute('up', new THREE.BufferAttribute(up, 1));
  return geo;
}

// Displace a shape into lumps. The vertices are welded first, so the normals
// come out smooth: three's polyhedra are unwelded, which shaded every crown
// as a cut gem.
function lumpy(geo, amp, freq, seed = 0) {
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * freq + seed, v.y * freq + seed * 1.7, v.z * freq - seed) - 0.5;
    v.multiplyScalar(1 + n * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ── conifer: a spire of drooping, ragged branch tiers ──────────────────────
// Spans y -1..1 and radius 1, matching the crown the simulation sizes.
export function coniferGeometry({ tiers = 9, segs = 18, slim = 1 } = {}) {
  SEED = 7;
  const parts = [];
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1);                         // 0 bottom, 1 top
    const yBase = -1 + f * 1.72;
    const r = Math.pow(1 - f, 0.92) * 0.98 * slim + 0.06;
    const h = 0.42 - f * 0.12;
    const pos = [], idx = [];
    pos.push(0, yBase + h, 0);                          // apex of the tier
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2 + k * 0.7;
      const tip = i % 2 === 0;
      const rr = r * (tip ? 1 : 0.68) * (0.86 + rand() * 0.28);
      const droop = tip ? 0.12 + rand() * 0.08 : 0.02;
      pos.push(Math.cos(a) * rr, yBase - droop, Math.sin(a) * rr);
    }
    // underside, back in to the stem, so a tier has thickness
    pos.push(0, yBase + h * 0.15, 0);
    const under = segs + 2;
    for (let i = 1; i <= segs; i++) {
      idx.push(0, i + 1, i);
      idx.push(under, i, i + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  bakeUp(geo);
  // soften the normals towards "out and up", so a tier lights like a mass of
  // needles rather than a hard cone
  const n = geo.attributes.normal, p = geo.attributes.position;
  for (let i = 0; i < n.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) || 1;
    const nx = n.getX(i) * 0.5 + (x / d) * 0.5, ny = Math.abs(n.getY(i)) * 0.5 + 0.35, nz = n.getZ(i) * 0.5 + (z / d) * 0.5;
    const l = Math.hypot(nx, ny, nz);
    n.setXYZ(i, nx / l, ny / l, nz / l);
  }
  // the simulation's crown radius is for spacing; drawn at that width the
  // spires read as needles from above, so the drawn crown is a little fuller
  geo.scale(1.3, 1, 1.3);
  sphericalUV(geo, 4);
  bakeShade(geo, { low: -1, high: 1, core: 0.9, floor: 0.38 });
  return geo;
}

// ── broadleaf: a dome of lumpy leaf masses ─────────────────────────────────
// Roughly a unit sphere, centred, like the crown it replaces.
export function broadleafGeometry({ masses = 8, detail = 1 } = {}) {
  SEED = 11;
  const parts = [];
  for (let k = 0; k < masses; k++) {
    const a = (k / masses) * Math.PI * 2 + rand() * 0.6;
    const ring = k === 0 ? 0 : 0.42 + rand() * 0.18;
    const y = k === 0 ? 0.25 : (rand() - 0.35) * 0.55;
    // more masses, each smaller, so the crown edge breaks up instead of
    // reading as one smooth puffball
    const r = (k === 0 ? 0.62 : 0.4 + rand() * 0.16) * (masses > 8 ? 0.82 : 1);
    const g = lumpy(new THREE.IcosahedronGeometry(r, detail), 0.32, 3.2, k * 3.1);
    g.translate(Math.cos(a) * ring, y, Math.sin(a) * ring);
    parts.push(g);
  }
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()));
  bakeUp(geo);
  sphericalUV(geo, 3);
  bakeShade(geo, { low: -0.9, high: 0.9, core: 0.85, floor: 0.45 });
  return geo;
}

// ── umbrella: the flat crown of an acacia, layered pads of foliage ─────────
export function umbrellaGeometry() {
  SEED = 23;
  const parts = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rand();
    const ring = k === 0 ? 0 : 0.45 + rand() * 0.2;
    let g = new THREE.SphereGeometry(k === 0 ? 0.62 : 0.42 + rand() * 0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    g.scale(1, 0.5, 1);
    g = lumpy(g, 0.25, 4, k);
    g.translate(Math.cos(a) * ring, 0.05 + rand() * 0.12, Math.sin(a) * ring);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts);
  bakeUp(geo);
  sphericalUV(geo, 3);
  bakeShade(geo, { low: 0, high: 0.45, core: 0.9, floor: 0.5 });
  return geo;
}

// ── far crowns: cheap, but smooth and a little lumpy ───────────────────────
export function farGeometry(kind = 'round') {
  // a far spruce is three drooping skirts stacked up, not one smooth cone:
  // a single cone read as a field of traffic cones
  const g = kind === 'cone'
    ? mergeGeometries([[0.95, 1.05, -0.5], [0.72, 0.95, 0.08], [0.46, 0.85, 0.6]].map(([r, h, y], i) => {
        const t = lumpy(new THREE.ConeGeometry(r, h, 9, 2, true), 0.2, 2.5, 5 + i);
        t.translate(0, y, 0);
        return t.toNonIndexed();
      }))
    : lumpy(new THREE.IcosahedronGeometry(1, 2), 0.22, 2.5, 5);
  bakeUp(g);
  if (kind === 'cone') {
    const up = g.attributes.up;
    for (let i = 0; i < up.count; i++) up.setX(i, Math.min(1, up.getX(i) * 1.25));
  }
  sphericalUV(g, 2);
  bakeShade(g, { low: -1, high: 1, core: 0.8, floor: 0.55 });
  return g;
}

// ── a leafless broadleaf: the branch skeleton, not a ball ─────────────────
// Fills the same unit sphere as a leafy crown, so the simulation's sizing
// holds: primary limbs fork up and out from the top of the trunk, and each
// carries a few twigs.
export function bareGeometry() {
  SEED = 53;
  const parts = [];
  const limb = (a, b, r0, r1) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 5, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(a.x, a.y, a.z);
    parts.push(g);
  };
  const base = new THREE.Vector3(0, -1, 0);
  limb(base, new THREE.Vector3(0, -0.2, 0), 0.07, 0.055);       // the stem into the crown
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rand() * 0.5;
    const start = new THREE.Vector3(0, -0.55 + rand() * 0.4, 0);
    const end = new THREE.Vector3(Math.cos(a) * (0.55 + rand() * 0.3), 0.2 + rand() * 0.6, Math.sin(a) * (0.55 + rand() * 0.3));
    limb(start, end, 0.045, 0.02);
    for (let t = 0; t < 3; t++) {
      const from = start.clone().lerp(end, 0.45 + t * 0.2);
      const out = from.clone().add(new THREE.Vector3((rand() - 0.5) * 0.6, 0.25 + rand() * 0.3, (rand() - 0.5) * 0.6));
      out.clampLength(0, 1);
      limb(from, out, 0.02, 0.008);
    }
  }
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()));
  geo.computeVertexNormals();
  bakeUp(geo);
  sphericalUV(geo, 2);
  bakeShade(geo, { low: -1, high: 1, core: 0.9, floor: 0.6 });
  return geo;
}

// ── a leafless larch: the stem runs to the top, with whorls of thin
// branches that droop and then sweep up at the tips, narrowing upward.
// Same unit space as the conifer crown it stands in for (y -1..1).
export function bareConiferGeometry({ whorls = 11 } = {}) {
  SEED = 67;
  const parts = [];
  const limb = (a, b, r0, r1) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 4, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(a.x, a.y, a.z);
    parts.push(g);
  };
  limb(new THREE.Vector3(0, -1.3, 0), new THREE.Vector3(0, 1.05, 0), 0.05, 0.01);
  for (let k = 0; k < whorls; k++) {
    const f = k / (whorls - 1), y = -0.85 + f * 1.75;
    const R = (1 - f) * 0.95 + 0.08, m = 4 + ((rand() * 3) | 0);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k * 1.3 + rand() * 0.5;
      const dx = Math.cos(a), dz = Math.sin(a);
      const mid = new THREE.Vector3(dx * R * 0.55, y - 0.1 * R, dz * R * 0.55);
      const tip = new THREE.Vector3(dx * R, y + 0.06 * R, dz * R);
      const from = new THREE.Vector3(0, y, 0);
      limb(from, mid, 0.016, 0.01);
      limb(mid, tip, 0.01, 0.004);
      // a few short side twigs
      for (let t = 0; t < 2; t++) {
        const at = from.clone().lerp(mid, 0.5 + t * 0.4);
        limb(at, at.clone().add(new THREE.Vector3(-dz * (rand() - 0.5) * 0.4 * R, 0.05, dx * (rand() - 0.5) * 0.4 * R)), 0.006, 0.003);
      }
    }
  }
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()));
  geo.computeVertexNormals();
  bakeUp(geo);
  // drawn with the leaf-card material: every limb samples the atlas's solid
  // patch, or the cut-out would take the branches away
  const uv = new Float32Array(geo.attributes.position.count * 2);
  for (let k = 0; k < uv.length; k += 2) { uv[k] = SOLID_UV[0]; uv[k + 1] = SOLID_UV[1]; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  bakeShade(geo, { low: -1, high: 1, core: 0.9, floor: 0.6 });
  return geo;
}

// ── shrub: a low, lumpy mound ──────────────────────────────────────────────
export function shrubGeometry() {
  SEED = 31;
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const g = lumpy(new THREE.IcosahedronGeometry(0.55 + rand() * 0.2, 1), 0.35, 3, k);
    g.translate((rand() - 0.5) * 0.7, 0.55 + rand() * 0.25, (rand() - 0.5) * 0.7);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts);
  bakeUp(geo);
  sphericalUV(geo, 2);
  bakeShade(geo, { low: 0, high: 1.3, core: 0.7, floor: 0.45 });
  return geo;
}

// ── grass: a tuft of tapering, curving blades ──────────────────────────────
// Spans y 0..2 like the cone it replaces. Normals lean up so the blades take
// sky light the way a lawn does, rather than going black on their backs.
export function grassTuftGeometry({ blades = 5 } = {}) {
  SEED = 41;
  const pos = [], nor = [], col = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rand() * 0.8;
    const lean = 0.25 + rand() * 0.45, h = 1.4 + rand() * 0.6, w = 0.07 + rand() * 0.04;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const ox = (rand() - 0.5) * 0.25, oz = (rand() - 0.5) * 0.25;
    const seg = 3;
    const pt = t => {
      const y = h * t, bend = lean * t * t;
      return [ox + dx * bend, y, oz + dz * bend];
    };
    for (let s = 0; s < seg; s++) {
      const t0 = s / seg, t1 = (s + 1) / seg;
      const [x0, y0, z0] = pt(t0), [x1, y1, z1] = pt(t1);
      const w0 = w * (1 - t0), w1 = w * (1 - t1) + 0.002;
      const A = [x0 - px * w0, y0, z0 - pz * w0], B = [x0 + px * w0, y0, z0 + pz * w0];
      const C = [x1 - px * w1, y1, z1 - pz * w1], D = [x1 + px * w1, y1, z1 + pz * w1];
      for (const v of [A, B, C, C, B, D]) {
        pos.push(...v);
        nor.push(dx * 0.35, 0.92, dz * 0.35);
        const shade = 0.5 + 0.6 * (v[1] / h);
        col.push(shade, shade, shade);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('up', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(0.6), 1));
  return g;
}

// ── leaf texture: clumps of leaves with darker gaps between them ───────────
let LEAF = null;
export function leafTexture() {
  if (LEAF) return LEAF;
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(150,150,150)'; ctx.fillRect(0, 0, S, S);
  SEED = 3;
  for (let k = 0; k < 2600; k++) {
    const x = rand() * S, y = rand() * S, r = 1.5 + rand() * 3.5, v = 120 + rand() * 135;
    ctx.fillStyle = `rgba(${v},${v},${v},0.9)`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, rand() * Math.PI, 0, Math.PI * 2); ctx.fill();
    // wrap at the edges so the texture tiles
    if (x < 6 || y < 6) { ctx.beginPath(); ctx.ellipse(x + (x < 6 ? S : 0), y + (y < 6 ? S : 0), r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  for (let k = 0; k < 500; k++) {
    const x = rand() * S, y = rand() * S, r = 1 + rand() * 2.5;
    ctx.fillStyle = 'rgba(40,40,40,0.55)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  LEAF = new THREE.CanvasTexture(cv);
  LEAF.wrapS = LEAF.wrapT = THREE.RepeatWrapping;
  LEAF.colorSpace = THREE.NoColorSpace;   // a brightness multiplier, not a colour
  LEAF.anisotropy = 4;
  return LEAF;
}

// ── the shared foliage material: wind sway and snow on upward faces ───────
export const FOLIAGE = { snow: { value: 0 }, time: { value: 0 } };

export function foliageMaterial({ wind = 0.03, textured = true, doubleSided = true, brighten = 1.6, snow = true, snowMax = 0.9, cards = false } = {}) {
  // Matte, not PBR: foliage scatters light and has no sky reflection to speak
  // of. A standard material at this roughness still mirrored enough bright
  // sky to wash every dark crown out to pale mint.
  const m = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: cards ? cardAtlas() : textured ? leafTexture() : null, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    color: new THREE.Color(brighten, brighten, brighten),
    // leaf cards are cut-outs: the gaps between leaves are holes
    alphaTest: cards ? 0.42 : 0,
  });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = FOLIAGE.time;
    sh.uniforms.uWind = { value: wind };
    sh.uniforms.uSnow = FOLIAGE.snow;
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\nattribute float up;\nvarying float vUp;\nvarying vec3 vWP;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23;
        #else
          float ph = 0.0;
        #endif
        float gust = sin(uTime * 1.15 + ph * 0.4) * 0.5 + 0.75;
        float infl = max(position.y + 1.0, 0.0) * 0.5;
        transformed.x += sin(uTime * 2.3 + ph) * uWind * gust * infl;
        transformed.z += cos(uTime * 1.9 + ph * 1.3) * uWind * 0.55 * infl;`)
      .replace('#include <defaultnormal_vertex>', `
        #include <defaultnormal_vertex>
        vUp = up;`)
      .replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        {
          vec4 wp4 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp4 = instanceMatrix * wp4;
          #endif
          vWP = (modelMatrix * wp4).xyz;
        }`);
    if (cards) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
    sh.fragmentShader = 'uniform float uSnow;\nvarying float vUp;\nvarying vec3 vWP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        if (${snow ? 'true' : 'false'} && uSnow > 0.001) {
          float patchy = 0.75 + 0.25 * sin(vWP.x * 1.7 + sin(vWP.z * 1.3) * 2.0);
          float lay = smoothstep(0.5, 0.88, vUp) * smoothstep(0.0, 0.7, uSnow * patchy) * ${snowMax.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), lay);
        }`);
  };
  m.customProgramCacheKey = () => `foliage-${wind}-${textured}-${snow}-${snowMax}-${cards}`;
  return m;
}

// Snow on anything solid: rocks, stumps, roofs. Laid on faces that point up,
// in world space, by the same seasonal amount as the foliage.
export function addSnow(mat, { min = 0.55, max = 0.85 } = {}) {
  if (!mat || mat.userData.snowy || mat.isSpriteMaterial) return mat;
  mat.userData.snowy = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uSnowAmt = FOLIAGE.snow;
    sh.vertexShader = 'varying float vSnowUp;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', `
      #include <defaultnormal_vertex>
      {
        vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wn = mat3(instanceMatrix) * wn;
        #endif
        vSnowUp = normalize(mat3(modelMatrix) * wn).y;
      }`);
    sh.fragmentShader = 'uniform float uSnowAmt;\nvarying float vSnowUp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93),
        smoothstep(${min.toFixed(2)}, ${max.toFixed(2)}, vSnowUp) * clamp(uSnowAmt, 0.0, 1.0) * 0.95);`);
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|snow';
  return mat;
}

// ════════════════════════════════════════════════════════════════════════════
//  LEAF-CARD CROWNS
//  Up close a crown made of solid lumps reads as a game asset whatever its
//  colour. Real foliage is ragged at the edge and you see sky and branches
//  through it. These crowns are made the way most real-time foliage is: a
//  dense core for body, and around it many small cards, each carrying a
//  cut-out sprig of leaves or a spray of needles. The cards' edges break the
//  silhouette, light falls through the gaps, and each card catches the light
//  at its own angle.
//
//  The texture is an atlas: a broadleaf sprig on the left half, a conifer
//  needle spray on the right, and a small solid patch the cores sample.
//  Its mip levels are built by hand with the alpha thickened at each step,
//  so the cards do not thin away to nothing in the distance.
// ════════════════════════════════════════════════════════════════════════════

const SOLID_UV = [240 / 768, 1 - 240 / 256];
let ATLAS = null;
export function cardAtlas() {
  if (ATLAS) return ATLAS;
  const W = 768, H = 256, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  SEED = 91;
  const grey = v => `rgb(${v},${v},${v})`;

  // ── a broadleaf sprig: a twig with side shoots, leaves along them ──
  const leaf = (x, y, len, ang, v) => {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = grey(v);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.45, -len * 0.32, len, 0);
    c.quadraticCurveTo(len * 0.45, len * 0.32, 0, 0);
    c.fill();
    // the midrib, a little darker
    c.strokeStyle = grey(Math.max(60, v - 55)); c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.9, 0); c.stroke();
    c.restore();
  };
  const twig = (x0, y0, x1, y1, w) => {
    c.strokeStyle = grey(70); c.lineWidth = w; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + 8, (y0 + y1) / 2, x1, y1); c.stroke();
  };
  const shoots = [];
  // main stem from the bottom middle, then side shoots
  twig(128, 250, 120, 20, 3.2);
  for (let k = 0; k < 7; k++) {
    const t = 0.18 + k * 0.11, y = 250 - t * 230, x = 128 - t * 8;
    const side = k % 2 ? 1 : -1, len = 70 + rand() * 40;
    const ex = x + side * len, ey = y - 30 - rand() * 30;
    twig(x, y, ex, ey, 1.8);
    shoots.push([x, y, ex, ey]);
  }
  shoots.push([128, 250, 120, 20]);
  // leaves along every shoot, larger and paler towards the outside
  for (const [x0, y0, x1, y1] of shoots) {
    const n = 9 + (rand() * 4 | 0);
    for (let i = 0; i < n; i++) {
      const t = 0.15 + (i / n) * 0.9, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const dir = Math.atan2(y1 - y0, x1 - x0);
      const ang = dir + (i % 2 ? 1 : -1) * (0.6 + rand() * 0.7);
      leaf(x, y, 22 + rand() * 18, ang, 150 + (rand() * 105 | 0));
    }
  }

  // ── a conifer needle spray: a twig with needles both sides ──
  c.save(); c.translate(256, 0);
  const spray = (x0, y0, x1, y1, n, nl) => {
    c.strokeStyle = grey(80); c.lineWidth = 2;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    for (let i = 0; i < n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      for (const s of [-1, 1]) {
        const a = Math.atan2(uy, ux) + s * (0.9 + rand() * 0.35);
        const l = nl * (0.7 + rand() * 0.5) * (1 - t * 0.45);
        const v = 120 + (rand() * 110 | 0);
        c.strokeStyle = grey(v); c.lineWidth = 1.4 + rand() * 0.8;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
      }
    }
  };
  // the branch runs left to right along the card, with side sprays
  spray(6, 128, 250, 120, 70, 16);
  for (let k = 0; k < 6; k++) {
    const x = 40 + k * 36, side = k % 2 ? 1 : -1;
    spray(x, 126, x + 34, 126 + side * (48 + rand() * 30), 18, 11);
  }
  c.restore();

  // ── bare twigs: a branching spray from the bottom of the card ──
  c.save(); c.translate(512, 0);
  const grow = (x, y, ang, len, w, depth) => {
    const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
    c.strokeStyle = grey(78 + depth * 14); c.lineWidth = w; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo((x + x1) / 2 + (rand() - 0.5) * len * 0.25, (y + y1) / 2, x1, y1); c.stroke();
    if (depth >= 5 || len < 6) return;
    const kids = depth < 2 ? 3 : 2;
    for (let i = 0; i < kids; i++)
      grow(x1, y1, ang + (rand() - 0.5) * 1.2, len * (0.62 + rand() * 0.2), Math.max(0.7, w * 0.62), depth + 1);
  };
  grow(128, 252, -Math.PI / 2, 70, 4.5, 0);
  grow(128, 252, -Math.PI / 2 - 0.55, 50, 3, 1);
  grow(128, 252, -Math.PI / 2 + 0.55, 50, 3, 1);
  c.restore();

  // the solid patch the crown cores sample: mid-grey leaf mass
  c.fillStyle = grey(120); c.fillRect(224, 224, 32, 32);

  // mip levels with the alpha thickened as they shrink
  const levels = [cv];
  let w = W, h = H, src = cv, lvl = 0;
  while (w > 1 || h > 1) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); lvl++;
    const m = document.createElement('canvas'); m.width = w; m.height = h;
    const mc = m.getContext('2d', { willReadFrequently: true });
    mc.drawImage(src, 0, 0, w, h);
    // Leaves and needles are thickened as they shrink, or a distant crown
    // thins away. Bare twigs are not: thickened, a spray of fine lines turned
    // into a solid pale square far off. They fade instead, as twigs do.
    const d = mc.getImageData(0, 0, w, h), boost = Math.min(2.0, 1 + 0.25 * lvl);
    // Needle sprays are thickened less: fully thickened, a snowy spray far
    // off read as a pale slab.
    const needleFrom = Math.floor(w / 3), twigFrom = Math.floor(w * 2 / 3);
    const nBoost = Math.min(1.35, 1 + 0.12 * lvl);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4 + 3;
      d.data[i] = Math.min(255, d.data[i] * (x >= twigFrom ? 0.8 : x >= needleFrom ? nBoost : boost));
    }
    mc.putImageData(d, 0, 0);
    levels.push(m); src = m;
  }
  ATLAS = new THREE.Texture(cv);
  ATLAS.mipmaps = levels;
  ATLAS.generateMipmaps = false;
  ATLAS.minFilter = THREE.LinearMipmapLinearFilter;
  ATLAS.magFilter = THREE.LinearFilter;
  ATLAS.colorSpace = THREE.NoColorSpace;    // a brightness multiplier, not a colour
  ATLAS.anisotropy = 4;
  ATLAS.needsUpdate = true;
  return ATLAS;
}

// Assemble cards and a core into one geometry with the attributes the
// foliage material expects: position, normal, uv, color (self-shading) and
// up (how much the surface faces the sky, for snow).
function cardBuilder() {
  const P = [], N = [], U = [], C = [], UP = [];
  const tri = (a, b, c2, na, nb, nc, ua, ub, uc, sa, sb, sc, upa, upb, upc) => {
    P.push(...a, ...b, ...c2); N.push(...na, ...nb, ...nc); U.push(...ua, ...ub, ...uc);
    C.push(sa, sa, sa, sb, sb, sb, sc, sc, sc); UP.push(upa, upb, upc);
  };
  return {
    // a quad from four corners, with per-corner normal, shade and up
    quad(p, n, uv, shade, up) {
      tri(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], uv[2], shade[0], shade[1], shade[2], up[0], up[1], up[2]);
      tri(p[2], p[1], p[3], n[2], n[1], n[3], uv[2], uv[1], uv[3], shade[2], shade[1], shade[3], up[2], up[1], up[3]);
    },
    // a solid core: every vertex samples the atlas's solid patch
    core(geo, shadeAt) {
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const g = geo.index ? geo.toNonIndexed() : geo;
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i));
        N.push(n.getX(i), n.getY(i), n.getZ(i));
        U.push(SOLID_UV[0], SOLID_UV[1]);
        const s = shadeAt(p.getX(i), p.getY(i), p.getZ(i));
        C.push(s, s, s); UP.push(n.getY(i));
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('up', new THREE.Float32BufferAttribute(UP, 1));
      g.computeBoundingSphere();
      return g;
    },
  };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UV_BROAD = [[0.004, 0.004], [0.329, 0.004], [0.004, 0.996], [0.329, 0.996]];
const UV_NEEDLE = [[0.338, 0.004], [0.662, 0.004], [0.338, 0.996], [0.662, 0.996]];
const UV_TWIG = [[0.671, 0.004], [0.996, 0.004], [0.671, 0.996], [0.996, 0.996]];

// one card: centre, size, its two in-plane axes, the normal used for
// lighting, and the atlas region
function addCard(B, ctr, sx, sy, ax, ay, lightN, uvs, shadeFn) {
  const corners = [
    ctr.clone().addScaledVector(ax, -sx / 2).addScaledVector(ay, -sy / 2),
    ctr.clone().addScaledVector(ax, sx / 2).addScaledVector(ay, -sy / 2),
    ctr.clone().addScaledVector(ax, -sx / 2).addScaledVector(ay, sy / 2),
    ctr.clone().addScaledVector(ax, sx / 2).addScaledVector(ay, sy / 2),
  ];
  const n = [lightN.x, lightN.y, lightN.z];
  B.quad(corners.map(v => [v.x, v.y, v.z]), [n, n, n, n], uvs,
    corners.map(v => shadeFn(v)), corners.map(() => lightN.y));
}

// ── broadleaf: a leafy dome of sprigs round a dense core ──────────────────
// Fills roughly the unit sphere, like the lumpy crown it replaces.
export function broadleafCardGeometry({ cards = 120, coreDetail = 1, cardScale = 1, needles = false } = {}) {
  SEED = 113;
  const B = cardBuilder();
  const shade = v => {
    const up = Math.min(1, Math.max(0, (v.y + 0.9) / 1.8)), out = Math.min(1, v.length() / 0.95);
    return 0.42 + 0.62 * (0.45 * up + 0.55 * Math.pow(out, 0.8));
  };
  // a pine's needle sprays are open, so its core is small or it shows as a dark ball
  const coreR = (coreDetail ? 0.6 : 0.72) * (needles ? 0.62 : 1);
  B.core(lumpy(new THREE.IcosahedronGeometry(coreR, coreDetail), 0.3, 3, 2), (x, y, z) => shade(V(x, y, z)) * 0.72);
  const d = V(0, 0, 0), ax = V(0, 0, 0), ay = V(0, 0, 0), tmp = V(0, 1, 0);
  for (let k = 0; k < cards; k++) {
    // a direction, biased a little upward: light reaches the top of a crown
    const y = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    d.set(Math.cos(a) * r, y * 0.9 + 0.08, Math.sin(a) * r).normalize();
    const lump = 1 + (noise3(d.x * 2.2 + 3, d.y * 2.2, d.z * 2.2) - 0.5) * 0.45;
    const rr = (0.55 + 0.42 * Math.sqrt(rand())) * lump;
    const ctr = d.clone().multiplyScalar(rr);
    // the card faces mostly outward, twisted at random about that
    const n = d.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.9)).normalize();
    tmp.set(0, 1, 0); if (Math.abs(n.y) > 0.92) tmp.set(1, 0, 0);
    ax.crossVectors(tmp, n).normalize(); ay.crossVectors(n, ax).normalize();
    const spin = rand() * Math.PI * 2, ca = Math.cos(spin), sa = Math.sin(spin);
    const ax2 = ax.clone().multiplyScalar(ca).addScaledVector(ay, sa), ay2 = ay.clone().multiplyScalar(ca).addScaledVector(ax, -sa);
    const s = (0.48 + rand() * 0.26) * cardScale;
    // light it like the crown it belongs to, not like a flat card
    const ln = d.clone().multiplyScalar(0.75).addScaledVector(n, 0.25).normalize();
    addCard(B, ctr, s, s, ax2, ay2, ln, needles ? UV_NEEDLE : UV_BROAD, shade);
  }
  return B.build();
}

// ── conifer: whorls of drooping needle sprays round a narrow dark core ────
// Spans y -1..1 like the tiered spire it replaces, a little fuller.
export function coniferCardGeometry({ tiers = 12, slim = 1.3, perBranch = 2 } = {}) {
  SEED = 127;
  const B = cardBuilder();
  const shade = v => {
    const up = Math.min(1, Math.max(0, (v.y + 1) / 2)), out = Math.min(1, Math.hypot(v.x, v.z) / 0.9);
    return 0.38 + 0.66 * (0.4 * up + 0.6 * Math.pow(out, 0.7));
  };
  const core = new THREE.ConeGeometry(0.2 * slim, 1.95, 7, 1, true);
  core.translate(0, -0.02, 0);
  B.core(core, (x, y, z) => 0.3 + 0.2 * (y + 1) / 2);
  const dir = V(0, 0, 0), side = V(0, 0, 0), up = V(0, 1, 0);
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1);                       // 0 bottom, 1 top
    const y0 = -0.7 + f * 1.6;
    const R = (Math.pow(1 - f, 0.9) * 0.95 + 0.1) * slim;
    const m = 6 + Math.round(5 * (1 - f));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k * 0.9 + rand() * 0.4;
      const len = R * (0.8 + rand() * 0.35);
      dir.set(Math.cos(a), 0, Math.sin(a));
      side.crossVectors(up, dir).normalize();
      // the branch droops towards its tip
      const droop = 0.12 + 0.08 * (1 - f);
      const along = dir.clone().multiplyScalar(len).add(V(0, -droop * len, 0)).normalize();
      const ctr = V(0, y0, 0).addScaledVector(along, len * 0.55);
      const w = 0.28 * len + 0.1;
      // two cards per branch: one lying along it, one tilted, for volume
      for (const tilt of perBranch > 1 ? [0, 0.85] : [0.4]) {
        const s2 = side.clone().applyAxisAngle(along, tilt * (rand() < 0.5 ? 1 : -1));
        const n = new THREE.Vector3().crossVectors(along, s2).normalize();
        if (n.y < 0) n.negate();
        const ln = dir.clone().multiplyScalar(0.45).addScaledVector(n, 0.55).normalize();
        ln.y = Math.max(ln.y, 0.35); ln.normalize();
        addCard(B, ctr, len * 1.08, w, along, s2, ln, UV_NEEDLE, shade);
      }
    }
  }
  return B.build();
}

// ── a leafless crown far off, or a stand's worth of them: twig sprays in
// the crown's envelope (a dome, or a cone for larch), see-through, with no
// solid core. Replaces both the solid blob (a boulder) and a stippled one
// (it looked like television static up close).
export function twigCardGeometry({ shape = 'round', cards = 46 } = {}) {
  SEED = shape === 'cone' ? 151 : 149;
  const B = cardBuilder();
  const shade = v => 0.75 + 0.3 * Math.min(1, Math.max(0, (v.y + 1) / 2));
  const tmp = V(0, 1, 0), ax = V(0, 0, 0), ay = V(0, 0, 0);
  for (let k = 0; k < cards; k++) {
    let ctr, out;
    if (shape === 'cone') {
      const f = rand(), y = -0.9 + f * 1.8, R = (1 - f) * 0.9 + 0.05, a = rand() * Math.PI * 2;
      const r = R * (0.3 + 0.7 * Math.sqrt(rand()));
      ctr = V(Math.cos(a) * r, y, Math.sin(a) * r); out = V(Math.cos(a), 0.4, Math.sin(a)).normalize();
    } else {
      const y = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      out = V(Math.cos(a) * r, y * 0.8 + 0.2, Math.sin(a) * r).normalize();
      ctr = out.clone().multiplyScalar(0.35 + 0.6 * Math.sqrt(rand()));
    }
    // a twig spray grows outward and upward from inside the crown
    const grow = out.clone().add(V(0, 0.6, 0)).normalize();
    const n = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    ay.copy(grow);
    ax.crossVectors(ay, n).normalize();
    if (ax.lengthSq() < 0.01) { tmp.set(1, 0, 0); ax.crossVectors(ay, tmp).normalize(); }
    const s = shape === 'cone' ? 0.55 + rand() * 0.2 : 0.75 + rand() * 0.3;
    addCard(B, ctr, s, s, ax, ay, out.clone().lerp(V(0, 1, 0), 0.4).normalize(), UV_TWIG, shade);
  }
  return B.build();
}

// ── a leafless broadleaf, up close: four orders of tapering, smooth limbs
// forking up and out from the top of the stem, ending in sprays of fine
// twigs. Same unit sphere as the leafy crown, so the sizing holds; the stem
// runs down to meet the trunk. Drawn with the card material: the limbs
// sample the atlas's solid patch, the twig sprays its twig region.
export function bareBroadleafGeometry() {
  SEED = 59;
  const B = cardBuilder();
  const Y = V(0, 1, 0);
  const limb = (a, b, r0, r1, segs) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    let g = new THREE.CylinderGeometry(r1, r0, len, segs, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()));
    g.translate(a.x, a.y, a.z);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g);
    g.computeVertexNormals();
    B.core(g, (x, y) => 0.62 + 0.25 * Math.min(1, Math.max(0, (y + 1) / 2)));
  };
  const perp = dir => {
    const p = Math.abs(dir.y) < 0.9 ? new THREE.Vector3().crossVectors(dir, Y) : new THREE.Vector3(1, 0, 0);
    return p.normalize().applyAxisAngle(dir, rand() * Math.PI * 2);
  };
  const KIDS = [4, 3, 2];
  const grow = (from, dir, len, r, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    limb(from, to, r, r * 0.68, depth < 2 ? 5 : 4);
    if (depth === 3) {
      // a spray of twigs carries on from the tip
      for (let i = 0; i < 2; i++) {
        const ax = perp(dir), s = 0.34 + rand() * 0.12;
        addCard(B, to.clone().addScaledVector(dir, s * 0.32), s, s, ax, dir, dir.clone().lerp(Y, 0.5).normalize(), UV_TWIG, () => 0.85);
      }
      return;
    }
    for (let k = 0; k < KIDS[depth]; k++) {
      const at = from.clone().lerp(to, 0.55 + rand() * 0.45);
      const nd = dir.clone().applyAxisAngle(perp(dir), 0.45 + rand() * 0.45).add(V(0, 0.25, 0)).normalize();
      grow(at, nd, len * (0.6 + rand() * 0.12), r * 0.58, depth + 1);
    }
  };
  // the stem through the lower crown, then the main limbs
  limb(V(0, -1.25, 0), V(0, -0.35, 0), 0.075, 0.06, 6);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand() * 0.6;
    const dir = V(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize();
    grow(V(0, -0.45 + rand() * 0.15, 0), dir, 0.46 + rand() * 0.08, 0.05, 0);
  }
  return B.build();
}

// ── the frame under an acacia's umbrella: a short trunk that forks low into
// three or four crooked stems fanning out to the canopy. Unit space: x and z
// in crown radii, y from the ground (0) to the underside of the crown (1).
export function acaciaFrameGeometry() {
  SEED = 71;
  const parts = [];
  const limb = (a, b, r0, r1) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    g.translate(a.x, a.y, a.z);
    parts.push(g.toNonIndexed());
  };
  const fork = V(0.02, 0.3, 0);
  limb(V(0, -0.05, 0), fork, 0.06, 0.05);
  const n = 4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand() * 0.7;
    const out = 0.3 + rand() * 0.25;
    const kink = V(Math.cos(a) * out * 0.45 + (rand() - 0.5) * 0.06, 0.55 + rand() * 0.15, Math.sin(a) * out * 0.45 + (rand() - 0.5) * 0.06);
    const tip = V(Math.cos(a) * out, 1.02, Math.sin(a) * out);
    limb(fork, kink, 0.034, 0.026);
    limb(kink, tip, 0.026, 0.016);
    // a side branch from each stem into the canopy
    const side = kink.clone().lerp(tip, 0.5);
    limb(side, V(side.x * 1.6 + (rand() - 0.5) * 0.2, 1.0, side.z * 1.6 + (rand() - 0.5) * 0.2), 0.016, 0.01);
  }
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  return geo;
}

// ── umbrella: an acacia's flat pads of small sprigs ───────────────────────
export function umbrellaCardGeometry() {
  SEED = 131;
  const B = cardBuilder();
  const shade = v => 0.5 + 0.55 * Math.min(1, Math.max(0, v.y / 0.45)) * (0.6 + 0.4 * Math.min(1, Math.hypot(v.x, v.z)));
  let core = new THREE.SphereGeometry(0.55, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
  core.scale(1.3, 0.35, 1.3); core.translate(0, 0.05, 0);
  B.core(core, (x, y, z) => 0.38 + y);
  const ax = V(0, 0, 0), ay = V(0, 0, 0);
  for (let p = 0; p < 7; p++) {
    const pa = (p / 7) * Math.PI * 2 + rand(), pr = p === 0 ? 0 : 0.5 + rand() * 0.25;
    const px = Math.cos(pa) * pr, pz = Math.sin(pa) * pr, py = 0.12 + rand() * 0.18;
    for (let k = 0; k < 16; k++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.42;
      const ctr = V(px + Math.cos(a) * r, py + (rand() - 0.5) * 0.12, pz + Math.sin(a) * r);
      // nearly flat, facing the sky
      const n = V((rand() - 0.5) * 0.5, 1, (rand() - 0.5) * 0.5).normalize();
      ax.crossVectors(V(Math.cos(a), 0, Math.sin(a)), n).normalize(); ay.crossVectors(n, ax).normalize();
      const s = 0.34 + rand() * 0.16;
      addCard(B, ctr, s, s, ax, ay, n.clone().lerp(V(0, 1, 0), 0.4).normalize(), UV_BROAD, shade);
    }
  }
  return B.build();
}
