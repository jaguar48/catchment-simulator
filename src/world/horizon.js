import * as THREE from 'three';
import { fbm, ridged, clamp } from '../sim/util.js';
import { farGeometry, foliageMaterial, twigCardGeometry, broadleafCardGeometry, coniferCardGeometry } from './treeShapes.js';

// Leafless crowns beyond the edge: twig cards, swapped in for the winter.
// Shared, built once.
let TWIGS = null;
const twigs = () => TWIGS ||= {
  round: twigCardGeometry({ shape: 'round', cards: 26 }),
  cone: twigCardGeometry({ shape: 'cone', cards: 18 }),
  mat: foliageMaterial({ wind: 0, cards: true, snow: false, brighten: 1.25 }),
};
import { plotAt, cropStage, beltPoints } from './fieldPlots.js';

const smoothstep01 = t => t * t * (3 - 2 * t);
// one sea colour for the site's water and the sea beyond it
export const SEA_COLOUR = 0x2f5f74;

// What grows beyond the playable square, so the site does not end at a cliff
// of bare ground. Cover is the share of the surround under trees; `low` keeps
// a mountain site's forest to the valley floors.
const SURROUND = {
  taiga:      { cover: 0.95, form: 'cone',  color: '#2E4535' },
  sochi:      { cover: 0.85, form: 'round', color: '#2A4528' },
  rainforest: { cover: 0.95, form: 'round', color: '#284524' },
  delta:      { cover: 0.7,  form: 'round', color: '#2B4530' },
  elbrus:     { cover: 0.4,  form: 'cone',  color: '#30463A', low: 0.45 },
  meshchera:  { cover: 0.5,  form: 'mixed', color: '#2C3B26', bareRounds: true },   // birch among the pine
  kola:       { cover: 0.4,  form: 'cone',  color: '#34483A' },
  kolyma:     { cover: 0.12, form: 'cone',  color: '#39452D', bareCones: true },    // larch drops its needles
  kuban:      { cover: 0.07, form: 'round', color: '#2E4228', belts: true },
  kalmykia:   { cover: 0.02, form: 'round', color: '#4A5034' },
  sahel:      { cover: 0.03, form: 'round', color: '#4F5432' },
};

// ════════════════════════════════════════════════════════════════════════════
//  HORIZON
//  The single largest thing separating a landscape from a diorama is that a
//  real one does not stop. This continues the terrain past the playable area,
//  puts ridgelines on the skyline where the biome calls for them, and lays a
//  cloud deck overhead — the three things that give a wide shot its depth.
// ════════════════════════════════════════════════════════════════════════════

export function buildHorizon(scene, fields, biome, terrain = null) {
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

  const SR = SURROUND[biome.id] || { cover: 0 };
  // The surround used to be one flat colour washed towards the haze, which is
  // what made every site read as a lit tile on a pale plane. It now takes its
  // colour from the site's own painted ground: the colour at the nearest
  // point of the edge where it meets the square, easing into the site's
  // average further out, and into the canopy where the land is forested.
  const fallback = new THREE.Color(P.grass).lerp(new THREE.Color(P.sand), 0.45);
  const mean = new THREE.Color(0, 0, 0);
  let edgeAt = null, splatAt = null;
  const meanSplat = [0, 0, 0, 0];
  const wts = new Float32Array(pos.count * 4);
  if (terrain?.splat) {
    const sp = terrain.splat, n = sp.count;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) meanSplat[k] += Math.max(0, sp.array[i * 4 + k]) / n;
    const seg = Math.round(Math.sqrt(n)) - 1, step = S / seg;
    splatAt = (x, z, out) => {
      const c = clamp(Math.round((x + S / 2) / step), 0, seg), r = clamp(Math.round((z + S / 2) / step), 0, seg);
      const cc = clamp(c + (c === 0 ? 2 : c === seg ? -2 : 0), 0, seg), rr = clamp(r + (r === 0 ? 2 : r === seg ? -2 : 0), 0, seg);
      const i = (rr * (seg + 1) + cc) * 4;
      for (let k = 0; k < 4; k++) out[k] = Math.max(0, sp.array[i + k]);
      return out;
    };
  }
  const sw = [0, 0, 0, 0];
  if (terrain?.col && terrain?.pos) {
    const tc = terrain.col, tp = terrain.pos, n = tp.count;
    for (let i = 0; i < n; i++) mean.r += tc.getX(i), mean.g += tc.getY(i), mean.b += tc.getZ(i);
    mean.multiplyScalar(1 / n);
    const seg = Math.round(Math.sqrt(n)) - 1, step = S / seg;
    edgeAt = (x, z, out) => {
      const c = clamp(Math.round((x + S / 2) / step), 0, seg), r = clamp(Math.round((z + S / 2) / step), 0, seg);
      // average a few cells in from the edge, so one odd cell does not streak outwards
      out.setRGB(0, 0, 0);
      let k = 0;
      for (let d = 1; d <= 4; d++) {
        const cc = clamp(c + (c === 0 ? d : c === seg ? -d : 0), 0, seg);
        const rr = clamp(r + (r === 0 ? d : r === seg ? -d : 0), 0, seg);
        const i = rr * (seg + 1) + cc;
        out.r += tc.getX(i); out.g += tc.getY(i); out.b += tc.getZ(i); k++;
      }
      return out.multiplyScalar(1 / k);
    };
  } else mean.copy(fallback);
  const canopy = new THREE.Color(SR.color || '#2E4228');
  const regional = mean.clone().lerp(canopy, clamp(SR.cover * 0.75, 0, 0.75));
  const far = new THREE.Color(P.fog.color);
  const tmp = new THREE.Color(), edgeC = new THREE.Color();
  const T = biome.terrain;
  const seaLevel = T.sea?.level;

  // An arable site's fields carry on beyond the edge in the same layout, so
  // the surround is a patchwork too, recoloured as the months turn.
  const crop = !!biome.crop;
  const KINDS = ['wheat', 'sunflower', 'maize'];
  const pKind = crop ? new Uint8Array(pos.count) : null;
  const pVary = crop ? new Float32Array(pos.count) : null;
  const pOut = crop ? new Float32Array(pos.count) : null;
  const pMott = crop ? new Float32Array(pos.count) : null;
  const pHaze = crop ? new Float32Array(pos.count) : null;
  const soil = new THREE.Color(P.sand);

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
    // The surround has to meet the site's own edge. A flat plane at the
    // base elevation sat ABOVE any site whose ground slopes below it — on a
    // tilted valley or a coastal slope it covered most of the playable land.
    // Inside the square it now tucks just under the terrain; outside it
    // starts at the height of the nearest edge and blends out to the far
    // landform.
    const half = S / 2;
    const ex = clamp(x, -half, half), ez = clamp(z, -half, half);
    // the lowest ground near this point of the edge: this mesh is far coarser
    // than the terrain, and starting from the height at one point let its
    // triangles poke up over dips in a bumpy edge as a row of grey teeth
    const reach = S * 0.03;
    const edge = Math.min(fields.groundY(ex, ez),
      fields.groundY(clamp(ex + reach, -half, half), ez), fields.groundY(clamp(ex - reach, -half, half), ez),
      fields.groundY(ex, clamp(ez + reach, -half, half)), fields.groundY(ex, clamp(ez - reach, -half, half)));
    let outer = T.baseElevation - S * 0.012 + macro + ridge;
    if(biome.outer){
      const {width:w,height:h,data}=biome.outer;
      const a=clamp((x/FAR+.5)*(w-1),0,w-1),b=clamp((z/FAR+.5)*(h-1),0,h-1);
      const i=Math.min(Math.floor(a),w-2),j=Math.min(Math.floor(b),h-2);
      const line=k=>THREE.MathUtils.lerp(data[k],data[k+1],a-i);
      outer=THREE.MathUtils.lerp(line(j*w+i),line((j+1)*w+i),b-j);
    }
    // Along a coast, where the site's edge is under the sea, the land beyond
    // stays under it too, so the shoreline carries on instead of a flat
    // shelf rising out of the water.
    if (seaLevel != null && edge < seaLevel + 0.5) outer = Math.min(outer, seaLevel - 6 - (dist - half) * 0.01);
    const y = dist < half
      ? edge - 4
      : edge - 1.5 + (outer - edge) * smoothstep01(clamp((dist - half) / (S * (biome.outer?.16:1.3)), 0, 1));
    pos.setY(v, y);
    // colour: the edge's own ground, easing to the regional colour, with a
    // little mottling so it is not a flat sheet
    const out = clamp((dist - half) / (S * 0.2), 0, 1);
    if (edgeAt) edgeAt(ex, ez, edgeC); else edgeC.copy(fallback);
    tmp.copy(edgeC).lerp(regional, smoothstep01(out));
    tmp.multiplyScalar(0.9 + (fbm(x * 0.006 + 11, z * 0.006 + 5, 3) - 0.5) * 0.35);
    // a light touch of aerial perspective far out; the scene fog does the rest
    tmp.lerp(far, clamp((dist - S) / (S * 5), 0, 0.45));
    col.setXYZ(v, tmp.r, tmp.g, tmp.b);
    if (crop) {
      const p = plotAt(x, z);
      pKind[v] = KINDS.indexOf(p.kind); pVary[v] = p.vary;
      pOut[v] = clamp((dist - half) / (S * 0.03), 0, 1);
      pMott[v] = 0.9 + (fbm(x * 0.006 + 11, z * 0.006 + 5, 3) - 0.5) * 0.35;
      pHaze[v] = clamp((dist - S) / (S * 5), 0, 0.45);
    }
    // which of the terrain's ground textures this ground would show
    if (splatAt) {
      splatAt(ex, ez, sw);
      const e = smoothstep01(out);
      let t = 0;
      for (let k = 0; k < 4; k++) { sw[k] += (meanSplat[k] - sw[k]) * e; t += sw[k]; }
      for (let k = 0; k < 4; k++) wts[v * 4 + k] = t > 0 ? sw[k] / t : 0.25;
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const snow = { value: 0 }, iceLine={value:1e6};
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.1,
    fog: true,
  });
  // the surround carries the same snow as the site
  // Snow beyond the edge lies in the same drifts as on the site: the same
  // noise in the same world coordinates, so the patches run on across the
  // boundary. Far off, where the patches would shimmer, it settles to their
  // average whiteness.
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSnow = snow;sh.uniforms.uIceLine=iceLine;
    sh.uniforms.uSize = { value: S };
    sh.vertexShader = 'varying vec3 vHW;\nvarying float vUpN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vUpN = normalize(objectNormal).y;');
    sh.fragmentShader = `uniform float uSnow; uniform float uIceLine;
      uniform float uSize;
      varying vec3 vHW;
      varying float vUpN;
      float hSn(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vSn(vec2 p) {
        vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hSn(i), hSn(i + vec2(1.0, 0.0)), u.x), mix(hSn(i + vec2(0.0, 1.0)), hSn(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fSn(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int k = 0; k < 4; k++) { s += a * vSn(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; }
        return s;
      }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float sv = clamp(max(uSnow,(vHW.y-uIceLine)/10.0), 0.0, 1.0);
        vec2 dp = vec2(vHW.x * 0.011, vHW.z * 0.024);
        float drift = clamp((fSn(dp + fSn(dp * 0.5 + 3.7) * 1.6) - 0.22) / 0.56, 0.0, 1.0);
        float patchy = smoothstep(1.0 - sv * 1.25, 1.2 - sv * 1.25, drift * 0.85 + 0.075) * step(0.01, sv);
        patchy = max(patchy, smoothstep(0.85, 1.0, sv));
        float avg = clamp(sv * 1.1, 0.0, 1.0) * 0.8;
        float far = smoothstep(uSize * 0.9, uSize * 2.2, length(vHW.xz));
        vec3 snowCol = mix(vec3(0.66, 0.72, 0.82), vec3(0.86, 0.88, 0.91), drift);
        // snow slides off steep faces, so mountains show their rock
        float lie = smoothstep(0.62, 0.86, vUpN);
        diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, mix(patchy, avg, far) * 0.95 * lie);
      }`);
  };
  mat.customProgramCacheKey = () => 'horizon-snow-v2';
  // The terrain multiplies its colours by its ground textures (sand, crust,
  // rock, plants) and doubles them. Do the same here with each texture's
  // average colour once the images have loaded, or the surround stays a
  // greyer version of the site and the edge shows as a seam.
  const base = col.array.slice();
  let texMeans = null, month = 0;
  const cc = new THREE.Color(), bc = new THREE.Color(), fc = new THREE.Color();
  const w4 = [0, 0, 0, 0];
  // colour = the ground's own colour (the edge's, or the field's crop this
  // month) times the average of the ground textures it would show
  const recolour = () => {
    for (let v = 0; v < pos.count; v++) {
      bc.fromArray(base, v * 3);
      for (let k = 0; k < 4; k++) w4[k] = wts[v * 4 + k];
      if (crop && pOut[v] > 0) {
        const [hex, w, green] = cropStage(KINDS[pKind[v]], month);
        cc.setHex(hex).multiplyScalar(0.9 + pVary[v] * 0.2);
        fc.copy(soil).lerp(cc, w).multiplyScalar(pMott[v]).lerp(far, pHaze[v]);
        const o = pOut[v];
        bc.lerp(fc, o);
        const gw = green * w;
        w4[0] += (1 - gw - w4[0]) * o; w4[1] *= 1 - o; w4[2] *= 1 - o; w4[3] += (gw - w4[3]) * o;
      }
      if (texMeans) {
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < 4; k++) { const w = w4[k]; r += texMeans[k].r * w; g += texMeans[k].g * w; b += texMeans[k].b * w; }
        // Match the terrain shader's tint and mean coarse texture modulation.
        const tint=(x,k)=>Math.pow(Math.max(.001,x),.68)*k*1.52;
        bc.setRGB(tint(bc.r,r),tint(bc.g,g),tint(bc.b,b));
      }
      col.setXYZ(v, bc.r, bc.g, bc.b);
    }
    col.needsUpdate = true;
  };
  if (crop) recolour();
  if (terrain?.layers && splatAt) {
    const avg = tex => {
      const img = tex?.image;
      if (!img || !img.width) return null;
      const cv = document.createElement('canvas'); cv.width = cv.height = 16;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, 16, 16);
      const d = cx.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
    };
    let tries = 0;
    const apply = () => {
      const means = terrain.layers.map(l => avg(l.tex));
      if (means.some(m => !m)) { if (++tries < 80) setTimeout(apply, 250); return; }
      texMeans = means;
      recolour();
    };
    setTimeout(apply, 0);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.5;
  mesh.receiveShadow = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  // ── a coastal site's sea runs on past the edge to the horizon ──────────
  if (seaLevel != null) {
    const seaMat = new THREE.MeshStandardMaterial({ color: SEA_COLOUR, roughness: 0.32, metalness: 0, envMapIntensity: 0.45 });
    // One surface for the whole sea, under the site as well. Four strips
    // round the square left a band of seabed showing at the edge, where the
    // site's own water dipped to the bottom, and the two waters never matched.
    // The land above sea level covers it, so the land draws the coastline.
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S * 7, S * 7), seaMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, seaLevel + 0.25, 0);
    m.receiveShadow = true;
    scene.add(m);
  }

  // ── the same land cover, continuing past the edge ───────────────────────
  const outer = SR.belts ? buildBelts(scene, geo, S, SR)
    : SR.cover > 0 ? buildOuterForest(scene, geo, S, SR, seaLevel) : null;

  // ── cloud deck ───────────────────────────────────────────────────────────
  const clouds = buildClouds(scene, S, P);

  return {
    mesh, clouds, outer,
    setSnow(v,line) { snow.value = v;iceLine.value=line??1e6; },
    // the crop and the belts follow the calendar
    setMonth(m) {
      if (m == null || m === month) return;
      month = m;
      if (crop) recolour();
      outer?.setMonth?.(m);
    },
  };
}

// Swap a stand's crowns between leaf and bare twigs
function swapBare(mesh, bare, shape, leafMat, leafGeo) {
  if (!mesh) return;
  const T = twigs();
  mesh.geometry = bare ? T[shape] : leafGeo;
  mesh.material = bare ? T.mat : leafMat;
}

// Shelterbelts: rows of oak, ash and black locust along the field edges,
// with poplars standing up out of them here and there. Leafless from
// November to March, when a belt is a grey-brown line of twigs.
function buildBelts(scene, geo, S, SR) {
  const pos = geo.attributes.position;
  const seg = Math.round(Math.sqrt(pos.count)) - 1;
  const FAR = S * 7, cell = FAR / seg;
  const yAt = (x, z) => {
    const c = clamp(Math.round((x + FAR / 2) / cell), 0, seg), r = clamp(Math.round((z + FAR / 2) / cell), 0, seg);
    return pos.getY(r * (seg + 1) + c) - 0.5;
  };
  // outside the site only: inside it the belts are the player's to plant
  const pts = beltPoints(S * 2.3, 7).filter(p => Math.max(Math.abs(p.x), Math.abs(p.z)) > S / 2 + 3);
  const mat = foliageMaterial({ wind: 0, textured: false, brighten: 1.5, snowMax: 0.35 });
  const leafRound = farGeometry('round'), leafCone = farGeometry('cone');
  const rounds = new THREE.InstancedMesh(leafRound, mat, pts.length);
  const tall = new THREE.InstancedMesh(leafCone, mat, pts.length);
  for (const m of [rounds, tall]) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; scene.add(m); }
  // stems, which carry the belt's outline in winter when the crowns are twigs
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.28, 1, 5).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0x4f453c, roughness: 1, envMapIntensity: 0.1 }), pts.length);
  stems.castShadow = false; stems.frustumCulled = false; scene.add(stems);
  const d = new THREE.Object3D(), tone = [], tallTone = [];
  let nR = 0, nT = 0, nS = 0;
  for (const p of pts) {
    const y = yAt(p.x, p.z);
    if (p.main && p.k < 0.08) {
      // Lombardy poplar: 20 to 25 m, narrow
      const h = 20 + p.k * 60;
      d.position.set(p.x, y + h * 0.5, p.z); d.rotation.set(0, p.k * 40, 0);
      d.scale.set(2.2, h * 0.5, 2.2); d.updateMatrix();
      tall.setMatrixAt(nT, d.matrix); tallTone.push(0.85 + p.k * 2); nT++;
    } else {
      // a broad crown down to the shrub layer: belts are dense to the ground
      const r = (p.main ? 4.2 : 3.2) * (0.8 + p.k * 0.45), sy = r * (p.main ? 1.45 : 1.25);
      d.position.set(p.x, y + sy * 0.85, p.z); d.rotation.set(0, p.k * 40, 0);
      d.scale.set(r, sy, r); d.updateMatrix();
      rounds.setMatrixAt(nR, d.matrix); tone.push(0.8 + p.k * 0.4); nR++;
      if (p.k < 0.6) {
        d.position.set(p.x, y - 0.2, p.z); d.rotation.set((p.k - 0.3) * 0.12, 0, (0.3 - p.k) * 0.1);
        d.scale.set(1, sy * 1.5, 1); d.updateMatrix();
        stems.setMatrixAt(nS++, d.matrix);
      }
    }
  }
  rounds.count = nR; tall.count = nT; stems.count = nS;
  const c = new THREE.Color();
  // leaf colour by month, January first
  const LEAF = [0x645b52, 0x645b52, 0x665c50, 0x52603a, 0x3a5228, 0x34492a,
                0x34472a, 0x3b4a2a, 0x48522c, 0x7a6532, 0x5a4c38, 0x645b52];
  const setMonth = m => {
    m = ((m % 12) + 12) % 12;
    const base = new THREE.Color(LEAF[m]);
    // a leafless crown is mostly air: the stems show through it
    const bare = m >= 10 || m <= 2;
    // a leafless belt is twigs you see through, with the stems showing
    swapBare(rounds, bare, 'round', mat, leafRound);
    swapBare(tall, bare, 'cone', mat, leafCone);
    for (let i = 0; i < nR; i++) rounds.setColorAt(i, c.copy(base).multiplyScalar(tone[i]));
    // poplars are bare a little longer and turn yellow in October
    const pb = new THREE.Color(m === 9 ? 0x8a7a34 : m >= 10 || m <= 3 ? 0x4f4a44 : LEAF[m]);
    for (let i = 0; i < nT; i++) tall.setColorAt(i, c.copy(pb).multiplyScalar(tallTone[i]));
    if (rounds.instanceColor) rounds.instanceColor.needsUpdate = true;
    if (tall.instanceColor) tall.instanceColor.needsUpdate = true;
  };
  setMonth(0);
  return { rounds, cones: tall, stems, setMonth };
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
  mesh.position.y = Math.max(S*.82,(P.cloudBase||0)+S*.65);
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

// Trees beyond the playable square: the site's own cover continuing to the
// haze. Heights come from the surround mesh itself so they sit on it.
function buildOuterForest(scene, geo, S, SR, seaLevel = null) {
  const pos = geo.attributes.position;
  const seg = Math.round(Math.sqrt(pos.count)) - 1;     // PlaneGeometry grid
  const FAR = S * 7, cell = FAR / seg;
  const yAt = (x, z) => {
    const c = clamp(Math.round((x + FAR / 2) / cell), 0, seg), r = clamp(Math.round((z + FAR / 2) / cell), 0, seg);
    return pos.getY(r * (seg + 1) + c) - 0.5;
  };
  let yLo = Infinity, yHi = -Infinity;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < yLo) yLo = y; if (y > yHi) yHi = y; }
  const max = Math.round(26000 * SR.cover) + 300;
  // the forest beyond the edge is light card clusters too, so it matches the
  // site's own trees where the two meet
  const make = kind => {
    const geo = kind === 'cone' ? coniferCardGeometry({ tiers: 6, perBranch: 1 }) : broadleafCardGeometry({ cards: 22, coreDetail: 0, cardScale: 1.4 });
    const m = new THREE.InstancedMesh(geo, foliageMaterial({ wind: 0, cards: true, brighten: 1.25, snowMax: 0.22 }), max);
    m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const cones = SR.form === 'cone' || SR.form === 'mixed' ? make('cone') : null;
  const rounds = SR.form === 'round' || SR.form === 'mixed' ? make('round') : null;
  const base = new THREE.Color(SR.color), c = new THREE.Color(), d = new THREE.Object3D();
  let nC = 0, nR = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // The stand noise does not span 0..1 (it sits between about 0.13 and
  // 0.35), so a fixed threshold of 1 - cover let nothing through on any site
  // with less than about 70% cover: Meshchera, Elbrus, Kola and Kolyma had no
  // forest beyond their edge at all. Take the threshold from the noise's own
  // distribution instead, so `cover` really is the share of land in stands.
  const samples = [];
  for (let i = 0; i < 3000; i++) samples.push(fbm((rnd() - 0.5) * S * 4.4 * 0.004 + 31, (rnd() - 0.5) * S * 4.4 * 0.004 + 17, 3));
  samples.sort((a, b) => a - b);
  const standCut = samples[Math.min(samples.length - 1, Math.floor((1 - Math.min(1, SR.cover * 1.15)) * samples.length))];
  const coneBase = [], roundBase = [], stemAt = [];
  for (let a = 0; a < max * 12 && nC + nR < max; a++) {
    // Most trees go in a band just outside the edge, where the camera sees
    // them beside the site's own forest; spread evenly over the whole far
    // field they were a sparse scatter next to a dense stand.
    const nearBand = rnd() < 0.7;
    let x, z;
    if (nearBand) {
      // starts a few metres inside the edge, where the simulation leaves its
      // outermost row of cells empty, so no bare strip frames the site
      const side = (rnd() * 4) | 0, along = (rnd() - 0.5) * S * 2.6, out = S / 2 - 8 + Math.pow(rnd(), 1.35) * S * 1.05;
      [x, z] = side === 0 ? [along, -out] : side === 1 ? [along, out] : side === 2 ? [-out, along] : [out, along];
    } else { x = (rnd() - 0.5) * S * 4.4; z = (rnd() - 0.5) * S * 4.4; }
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge < (nearBand ? S / 2 - 8 : S / 2 + 1)) continue;
    // forest comes in stands, thinning out with distance
    const stand = fbm(x * 0.004 + 31, z * 0.004 + 17, 3);
    if (stand < standCut) continue;
    // Irregular transition from disturbed margins into intact stands.
    const margin=(edge/S-.5)+.21*(fbm(.009*x+52,.009*z,4)-.43);
    if(rnd()>.06+.94*smoothstep01(clamp(margin/.29,0,1)))continue;
    if (rnd() > Math.exp(-Math.max(0, edge - S * 0.75) / (S * 0.9))) continue;
    const y = yAt(x, z);
    // no trees standing in the sea: the far ground runs below sea level along
    // a coast, and the sea plane covers it
    if (seaLevel != null && y < seaLevel + 1.5) continue;
    if (SR.low && (y - yLo) / Math.max(1, yHi - yLo) > SR.low) continue;
    const cone = cones && (!rounds || rnd() < 0.55);
    // far crowns stand for a clump each, so they are drawn wide enough to
    // close into a canopy rather than a field of separate dots
    const hgt = (cone ? 16 : 12) * (0.7 + rnd() * 0.6), r = cone ? hgt * 0.32 : hgt * 0.85;
    d.position.set(x, y + (cone ? hgt * 0.55 : r * 0.9), z);
    d.rotation.set(0, rnd() * 6.28, 0);
    d.scale.set(r, cone ? hgt * 0.5 : r * 0.8, r);
    d.updateMatrix();
    const tone = 0.8 + rnd() * 0.4;
    c.copy(base).multiplyScalar(tone);
    if (cone) { cones.setMatrixAt(nC, d.matrix); cones.setColorAt(nC++, c); coneBase.push(tone); }
    else {
      rounds.setMatrixAt(nR, d.matrix); rounds.setColorAt(nR++, c); roundBase.push(tone);
      if (SR.bareRounds) stemAt.push(x, y, z, hgt);
    }
  }
  // stems for the deciduous crowns, which carry the stand's look in winter
  let stems = null;
  if (SR.bareRounds && stemAt.length) {
    stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.3, 1, 5).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0x8a8279, roughness: 1, envMapIntensity: 0.1 }), stemAt.length / 4);
    stems.castShadow = false; stems.frustumCulled = false;
    for (let i = 0; i < stemAt.length; i += 4) {
      // birch: pale bark, a few stems to each far crown
      d.position.set(stemAt[i], stemAt[i + 1] - 0.2, stemAt[i + 2]);
      d.rotation.set(0, 0, 0); d.scale.set(1, stemAt[i + 3] * 1.2, 1); d.updateMatrix();
      stems.setMatrixAt(i / 4, d.matrix);
    }
    scene.add(stems);
  }
  if (cones) cones.count = nC;
  if (rounds) rounds.count = nR;
  // Deciduous stands follow the calendar: birch bare from November to
  // April and yellow in October; larch yellow in September and bare from
  // October to May.
  const twig = new THREE.Color(0x4d4844), twigLight = new THREE.Color(0x6e655e), birchGold = new THREE.Color(0x8a7a3a), larchGold = new THREE.Color(0x9a7f3a);
  const leafMats = { round: rounds?.material, cone: cones?.material };
  const leafGeos = { round: rounds?.geometry, cone: cones?.geometry };
  const paint = (mesh, tones, col) => {
    if (!mesh) return;
    for (let i = 0; i < tones.length; i++) mesh.setColorAt(i, c.copy(col).multiplyScalar(tones[i]));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  const setMonth = m => {
    if (SR.bareRounds) {
      const bare = m >= 10 || m <= 3;
      paint(rounds, roundBase, bare ? twigLight : m === 9 ? birchGold : base);
      // a leafless crown is twigs you see through
      swapBare(rounds, bare, 'round', leafMats.round, leafGeos.round);
    }
    if (SR.bareCones) {
      const bare = m >= 9 || m <= 4;
      paint(cones, coneBase, bare ? twigLight : m === 8 ? larchGold : base);
      swapBare(cones, bare, 'cone', leafMats.cone, leafGeos.cone);
    }
  };
  if (SR.bareRounds || SR.bareCones) setMonth(0);
  return { cones, rounds, stems, setMonth: SR.bareRounds || SR.bareCones ? setMonth : null };
}
