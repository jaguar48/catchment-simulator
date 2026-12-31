import * as THREE from 'three';
import { clamp } from '../sim/util.js';
import { TEX, proceduralSurface, loadOrGenerate } from './textures.js';
import { MATERIAL_SETS } from '../config/materials.js';
import { plotAt, cropStage, TRACK } from './fieldPlots.js';

export class TerrainMesh {
  constructor(scene, fields, biome, plants, segments = 240) {
    this.P = plants;
    this.F = fields;
    this.biome = biome;
    const P = biome.palette;

    this.geo = new THREE.PlaneGeometry(fields.SIZE, fields.SIZE, segments, segments);
    this.geo.rotateX(-Math.PI / 2);
    this.pos = this.geo.attributes.position;
    this.col = new THREE.BufferAttribute(new Float32Array(this.pos.count * 3), 3);
    this.geo.setAttribute('color', this.col);

    // ── three-layer triplanar splat ───────────────────────────────────────
    // Terrain UVs stretch badly on slopes, so each layer is sampled from the
    // world position on all three axes and blended by the surface normal.
    // The layer weights come from the simulation: bare ground, rock and
    // vegetated surface, mixed per vertex.
    const set = MATERIAL_SETS[biome.materials || biome.id] || MATERIAL_SETS.sahel;
    const load = (url, repeat, srgb) => {
      const tex = new THREE.TextureLoader().load(url);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat, repeat);
      tex.anisotropy = 8;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const layer = spec => ({
      tex: load(spec.albedo, spec.repeat, true),
      nor: load(spec.normal, spec.repeat, false),
      tint: new THREE.Color(spec.tint),
      scale: spec.repeat,
      roughness: spec.roughness,
    });
    this.layers = [layer(set.ground), layer(set.crust), layer(set.rock), layer(set.veg)];

    const splat = new THREE.BufferAttribute(new Float32Array(this.pos.count * 4), 4);
    this.geo.setAttribute('splat', splat);
    this.splat = splat;
    // Snow on the ground, 0..1 per vertex: the seasonal pack everywhere, and
    // permanent ice above a glacier line where the level has one. Set from
    // the climate each repaint (see setWinter).
    this.snowAttr = new THREE.BufferAttribute(new Float32Array(this.pos.count), 1);
    this.geo.setAttribute('snow', this.snowAttr);
    this.snowCover = 0;
    this.glacierLine = null;
    this.month = 6;

    // ── analysis overlays ─────────────────────────────────────────────────
    // The simulation's fields are pushed into a data texture so any of them can
    // be drawn over the terrain as false colour: the same thing you would do
    // with a raster in a GIS, except it updates every second.
    this.dataSize = fields.N;
    this.dataA = new Uint8Array(this.dataSize * this.dataSize * 4);
    this.dataB = new Uint8Array(this.dataSize * this.dataSize * 4);
    this.texA = new THREE.DataTexture(this.dataA, this.dataSize, this.dataSize, THREE.RGBAFormat);
    this.texB = new THREE.DataTexture(this.dataB, this.dataSize, this.dataSize, THREE.RGBAFormat);
    for (const tx of [this.texA, this.texB]) {
      tx.minFilter = tx.magFilter = THREE.LinearFilter;
      tx.needsUpdate = true;
    }

    this.uniforms = {
      uDataA: { value: this.texA },
      uDataB: { value: this.texB },
      uOverlay: { value: 0 },
      uOverlayMix: { value: 0.82 },
      uWorldSize: { value: fields.SIZE },
      uGround: { value: this.layers[0].tex },
      uCrust:  { value: this.layers[1].tex },
      uRock:   { value: this.layers[2].tex },
      uVeg:    { value: this.layers[3].tex },
      uNormG:  { value: this.layers[0].nor },
      uNormC:  { value: this.layers[1].nor },
      uNormR:  { value: this.layers[2].nor },
      uNormV:  { value: this.layers[3].nor },
      uRough:  { value: new THREE.Vector4(
        this.layers[0].roughness, this.layers[1].roughness,
        this.layers[2].roughness, this.layers[3].roughness) },
      uNormStrength: { value: 1.15 },
      uScale:  { value: new THREE.Vector4(
        1 / (fields.SIZE / this.layers[0].scale),
        1 / (fields.SIZE / this.layers[1].scale),
        1 / (fields.SIZE / this.layers[2].scale),
        1 / (fields.SIZE / this.layers[3].scale)) },
    };

    this.mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.99, metalness: 0,
      envMapIntensity: 0.12,
    });

    this.mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `
        attribute vec4 splat;
        attribute float snow;
        varying float vSnow;
        varying vec4 vSplat;
        varying vec3 vWPos;
        varying vec3 vWNorm;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vSplat = splat;
        vSnow = snow;
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
      `);

      shader.fragmentShader = `
        uniform sampler2D uGround;
        uniform sampler2D uCrust;
        uniform sampler2D uRock;
        uniform sampler2D uVeg;
        uniform sampler2D uNormG;
        uniform sampler2D uNormC;
        uniform sampler2D uNormR;
        uniform sampler2D uNormV;
        uniform vec4 uRough;
        uniform float uNormStrength;
        uniform vec4 uScale;
        uniform sampler2D uDataA;
        uniform sampler2D uDataB;
        uniform int uOverlay;
        uniform float uOverlayMix;
        uniform float uWorldSize;
        varying float vSnow;
        varying vec4 vSplat;
        varying vec3 vWPos;
        varying vec3 vWNorm;

        // value noise for snow drifts: a repeating sine pattern read as wallpaper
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

        // sample a map on all three world axes and blend by the normal, so
        // steep faces are textured as well as flat ground
        vec3 triplanar(sampler2D map, float scale, vec3 p, vec3 n) {
          vec3 w = pow(abs(n), vec3(4.0));
          w /= (w.x + w.y + w.z);
          vec3 x = texture2D(map, p.zy * scale).rgb;
          vec3 y = texture2D(map, p.xz * scale).rgb;
          vec3 z = texture2D(map, p.xy * scale).rgb;
          return x * w.x + y * w.y + z * w.z;
        }

        // for normals, project on the dominant axis only: three full triplanar
        // normal samples per layer would cost nine texture reads for a
        // difference nobody can see on ground this close to horizontal
        vec2 domUV(vec3 p, vec3 n, float s) {
          vec3 a = abs(n);
          if (a.y >= a.x && a.y >= a.z) return p.xz * s;
          if (a.x >= a.z) return p.zy * s;
          return p.xy * s;
        }
        void domBasis(vec3 n, out vec3 T, out vec3 B) {
          vec3 a = abs(n);
          if (a.y >= a.x && a.y >= a.z) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); }
          else if (a.x >= a.z)          { T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); }
          else                          { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
        }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 n = normalize(vWNorm);
        vec4 wsum = max(vSplat, vec4(0.0));
        float total = wsum.x + wsum.y + wsum.z + wsum.w + 1e-4;
        vec4 w4 = wsum / total;
        vec3 surface =
            triplanar(uGround, uScale.x, vWPos, n) * w4.x
          + triplanar(uCrust,  uScale.y, vWPos, n) * w4.y
          + triplanar(uRock,   uScale.z, vWPos, n) * w4.z
          + triplanar(uVeg,    uScale.w, vWPos, n) * w4.w;
        // macro variation breaks the tiling at distance
        float macro = 0.88 + 0.24 * sin(vWPos.x * 0.0037) * cos(vWPos.z * 0.0041);
        float variation=fSn(vWPos.xz*.032)*.6+fSn(vWPos.xz*.19)*.4;
        vec3 grit=texture2D(uRock,mat2(.8,.6,-.6,.8)*vWPos.xz*.73).rgb;
        diffuseColor.rgb = pow(max(diffuseColor.rgb,vec3(.001)),vec3(.68)) *
          surface * macro*(.95+1.32*variation)*clamp(vec3(.81)+grit,.75,1.3);
        // snow lies on flat ground and slides off steep faces
        // Thin snow lies in patches and drifts, thick snow covers: the cover
        // fraction sets a threshold on a drift pattern, so a light fall shows
        // ground between the drifts instead of a uniform grey veil.
        // drifts stretched along the wind and warped, so no two look alike
        vec2 dp = vec2(vWPos.x * 0.011, vWPos.z * 0.024);
        float drift = clamp((fSn(dp + fSn(dp * 0.5 + 3.7) * 1.6) - 0.22) / 0.56, 0.0, 1.0);
        float grain = texture2D(uCrust, vWPos.xz * uScale.y * 0.5).r;
        float sv = clamp(vSnow, 0.0, 1.0);
        float snowW = smoothstep(1.0 - sv * 1.25, 1.2 - sv * 1.25, drift * 0.85 + grain * 0.15)
                    * smoothstep(0.42, 0.82, n.y) * step(0.01, sv);
        snowW = max(snowW, smoothstep(0.85, 1.0, sv) * smoothstep(0.5, 0.85, n.y));
        // fresh snow is bright; old and shaded snow takes a cool blue cast
        vec3 snowCol = mix(vec3(0.66, 0.72, 0.82), vec3(0.86, 0.88, 0.91), clamp(drift * 0.8 + n.y * 0.3, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, snowCol * (0.96 + 0.06 * grain), snowW);

        if (uOverlay > 0) {
          vec2 duv = vWPos.xz / uWorldSize + 0.5;
          vec4 A = texture2D(uDataA, duv);
          vec4 B = texture2D(uDataB, duv);
          float val = 0.0;
          vec3 lo = vec3(0.15), hi = vec3(1.0);
          if (uOverlay == 1) { val = A.r; lo = vec3(0.62, 0.50, 0.32); hi = vec3(0.10, 0.42, 0.72); }
          else if (uOverlay == 2) { val = A.g; lo = vec3(0.18, 0.42, 0.20); hi = vec3(0.80, 0.22, 0.14); }
          else if (uOverlay == 3) { val = A.b; lo = vec3(0.55, 0.42, 0.26); hi = vec3(0.20, 0.68, 0.26); }
          else if (uOverlay == 4) { val = A.a; lo = vec3(0.10, 0.10, 0.16); hi = vec3(0.25, 0.85, 0.95); }
          else if (uOverlay == 5) { val = B.r; lo = vec3(0.30, 0.42, 0.30); hi = vec3(0.92, 0.86, 0.42); }
          else if (uOverlay == 6) { val = B.g; lo = vec3(0.20, 0.20, 0.22); hi = vec3(0.95, 0.45, 0.10); }
          else if (uOverlay == 7) { val = B.b; lo = vec3(0.35, 0.30, 0.22); hi = vec3(0.45, 0.30, 0.85); }
          vec3 ramp = mix(lo, hi, clamp(val, 0.0, 1.0));
          // contour banding, so gradients are readable and not just pretty
          float band = smoothstep(0.42, 0.5, fract(clamp(val, 0.0, 1.0) * 10.0));
          ramp *= 0.86 + 0.14 * band;
          diffuseColor.rgb = mix(diffuseColor.rgb, ramp, uOverlayMix);
        }
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        {
          vec3 nrm = normalize(vWNorm);
          vec4 w4 = max(vSplat, vec4(0.0));
          w4 /= (w4.x + w4.y + w4.z + w4.w + 1e-4);
          roughnessFactor *= dot(uRough, w4);
          roughnessFactor = mix(roughnessFactor, 0.62, clamp(vSnow, 0.0, 1.0) * 0.8);
        }
      `).replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        {
          vec3 gn = normalize(vWNorm);
          vec4 w4 = max(vSplat, vec4(0.0));
          w4 /= (w4.x + w4.y + w4.z + w4.w + 1e-4);
          vec3 ng = texture2D(uNormG, domUV(vWPos, gn, uScale.x)).xyz * 2.0 - 1.0;
          vec3 nc = texture2D(uNormC, domUV(vWPos, gn, uScale.y)).xyz * 2.0 - 1.0;
          vec3 nr = texture2D(uNormR, domUV(vWPos, gn, uScale.z)).xyz * 2.0 - 1.0;
          vec3 nv = texture2D(uNormV, domUV(vWPos, gn, uScale.w)).xyz * 2.0 - 1.0;
          vec3 nb = ng * w4.x + nc * w4.y + nr * w4.z + nv * w4.w;
          vec3 T, B;
          domBasis(gn, T, B);
          vec3 wn = normalize(gn + (T * nb.x + B * nb.y) * uNormStrength);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }
      `);
    };
    this.mat.customProgramCacheKey = () => 'catchment-splat-v2';
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    this.cSand  = new THREE.Color(P.sand);
    this.cBare  = new THREE.Color(P.bare);
    this.cRock  = new THREE.Color(P.rock);
    this.cCrust = new THREE.Color(P.crust);
    this.cGrass = new THREE.Color(P.grass);
    this.cLush  = new THREE.Color(P.lush);
    this.cShade = new THREE.Color(P.shade);
    this.tmp = new THREE.Color();
    // a ploughed field's crop is not simulated, but it is what the eye sees:
    // winter wheat green from autumn, gold by July, stubble after harvest
    if (biome.crop) {
      this.cCropGreen = new THREE.Color(biome.crop.green);
      this.cCropGold = new THREE.Color(biome.crop.gold);
      this.cStubble = new THREE.Color(biome.crop.stubble);
      this.cropSlope = biome.pressure?.maxSlope ?? 0.25;
      this.cCrop = new THREE.Color();
      this.cTrack = new THREE.Color(TRACK);
    }

    this.refreshGeometry();
    this.paint();
  }

  refreshGeometry() {
    const F = this.F;
    for (let v = 0; v < this.pos.count; v++)
      this.pos.setY(v, F.groundY(this.pos.getX(v), this.pos.getZ(v)));
    this.pos.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  paint(fire) {
    const F = this.F, t = this.tmp;
    for (let v = 0; v < this.pos.count; v++) {
      const x = this.pos.getX(v), z = this.pos.getZ(v);
      const g = F.sample(this.P.total, x, z);
      const crust = F.sample(this.P.crust, x, z);
      const sh = F.sample(F.shade, x, z);
      const m = F.sample(F.moist, x, z);
      const so = F.sample(F.soil, x, z);
      const sl = F.sample(F.slope, x, z);
      const wet = F.sample(F.wetness, x, z);
      const burnt = fire ? F.sample(fire.burned, x, z) : 0;
      t.copy(so < 0.1 ? this.cRock : this.cSand);
      t.lerp(this.cCrust, clamp(crust, 0, 1) * 0.75);         // sealed, pale, shedding water
      t.lerp(this.cBare, clamp(0.5 - m, 0, 1) * 0.5);
      t.lerp(this.cGrass, clamp(g * 1.3, 0, 1));
      t.lerp(this.cLush, clamp(g * m * 1.6, 0, 1) * 0.8);
      t.lerp(this.cShade, clamp(sh, 0, 1) * 0.5);
      t.lerp(this.cRock, clamp(sl * 2.2 - 0.3, 0, 1) * 0.85); // laterite scarps
      // damp ground reads darker and slightly cooler for days after water has
      // run over it: this is how a watercourse stays legible between storms
      t.multiplyScalar(1 - clamp(wet, 0, 1) * 0.42);
      t.lerp(this.cShade, clamp(wet, 0, 1) * 0.18);
      if (burnt > 0.05) t.multiplyScalar(1 - clamp(burnt / 3.5, 0, 1) * 0.55);
      // Each field carries its own crop (fieldPlots.js): in winter black
      // autumn ploughing beside thin green wheat, in summer gold wheat beside
      // green sunflower, with a dirt track along every field edge. Only the
      // living part of the crop shows the plant texture; ploughland shows soil.
      let cropW = 0, cropGreen = 0;
      if (this.cCropGreen) {
        const fenced = F.sample(F.fenced, x, z);
        if (fenced < 0.5 && sl < this.cropSlope) {
          const p = plotAt(x, z);
          const [hex, w, green] = cropStage(p.kind, this.month ?? 6);
          this.cCrop.setHex(hex).multiplyScalar(0.9 + p.vary * 0.2);
          cropW = w * (1 - clamp(g * 2, 0, 1));
          t.lerp(this.cCrop, cropW);
          cropGreen = green * cropW;
          if (p.edge < 5) {
            const k = 1 - p.edge / 5;
            t.lerp(this.cTrack, 0.7 * k * (1 - clamp(g * 2, 0, 1)));
            cropGreen *= 1 - k;
          }
        }
      }
      this.col.setXYZ(v, t.r, t.g, t.b);
      const h = F.groundY(x, z);
      let sn = this.snowCover * (1 - clamp(sh * 0.6, 0, 0.6));
      if (this.glacierLine !== null) sn = Math.max(sn, clamp((h - this.glacierLine) / 10, 0, 1));
      this.snowAttr.setX(v, sn);

      // Splat weights straight off the simulation: sand sheet, sealed crust,
      // rock and gravel, vegetated surface. Crust appears in patches where the
      // surface is actually sealed, not as a blanket over the whole site.
      const rockW = clamp(sl * 2.6 - 0.3, 0, 1) + clamp(0.1 - so, 0, 1) * 3;
      const vegW = clamp(g * 1.9 + sh * 1.3 + cropGreen * 1.2, 0, 1);
      const crustW = clamp((crust - 0.32) * 2.2, 0, 1) * (1 - vegW);
      const groundW = clamp(1.2 - vegW - crustW - rockW * 0.8, 0.08, 1);
      this.splat.setXYZW(v, groundW, crustW, clamp(rockW, 0, 1), vegW);
    }
    this.col.needsUpdate = true;
    this.splat.needsUpdate = true;
    this.snowAttr.needsUpdate = true;
  }

  // Called before a repaint with the climate as it stands: seasonal snow,
  // the permanent-ice line on a glacier site, and the month for the crop.
  setWinter({ snowCover = 0, glacierLine = null, month = 6 } = {}) {
    this.snowCover = snowCover;
    this.glacierLine = glacierLine;
    this.month = month;
  }

  // Push the current field values into the overlay textures
  updateData(eco) {
    const F = this.F, P = this.P, N = this.dataSize;
    const A = this.dataA, B = this.dataB;
    let maxAcc = 1;
    for (let i = 0; i < F.acc.length; i++) if (F.acc[i] > maxAcc) maxAcc = F.acc[i];
    const logMax = Math.log(maxAcc + 1);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = F.idx(c, r), o = (r * N + c) * 4;
      A[o]     = F.moist[i] * 255;                              // rooting-zone water
      A[o + 1] = P.crust[i] * 255;                              // surface sealing
      A[o + 2] = Math.min(1, P.total[i]) * 255;                  // vegetation cover
      A[o + 3] = (Math.log(F.acc[i] + 1) / logMax) * 255;         // flow accumulation
      B[o]     = Math.min(1, F.soil[i] / 1.2) * 255;              // soil depth
      B[o + 1] = Math.min(1, (eco?.fire?.fuel[i] ?? 0)) * 255;    // cured fuel
      B[o + 2] = (F.salt ? F.salt[i] : 0) * 255;                  // salinity
      B[o + 3] = 255;
    }
    this.texA.needsUpdate = true;
    this.texB.needsUpdate = true;
  }

  setOverlay(index) {
    this.uniforms.uOverlay.value = index;
  }
}
