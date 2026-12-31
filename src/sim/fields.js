import { clamp, lerp, fbm } from './util.js';
import { makeTerrainGenerator } from './terrain.js';

// ════════════════════════════════════════════════════════════════════════════
//  FIELD SUBSTRATE
//  A continuous raster carrying elevation, soil, water, moisture and cover.
//  No tiles: this is the physical substrate, invisible to the player.
// ════════════════════════════════════════════════════════════════════════════

export class Fields {
  constructor(biome, resolution = 192) {
    this.biome = biome;
    // A field owns its random sequence. The reference run starts with a copy.
    this.randomState = [...biome.id].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619),2166136261)>>>0;
    this.N = resolution;
    this.SIZE = biome.terrain.size;
    this.CELL = this.SIZE / this.N;
    const n = this.N * this.N;

    this.h      = new Float32Array(n);   // surface elevation (m)
    this.soil   = new Float32Array(n);   // soil depth (m)
    this.water  = new Float32Array(n);   // surface water (m)
    this.moist  = new Float32Array(n);   // rooting-zone water, fraction of capacity
    this.surface= new Float32Array(n);   // peak topsoil wetting this step
    this.topStore=new Float32Array(n);   // the topsoil store itself, mm
    // Water below the rooting zone. Bare soil cannot evaporate it and shallow
    // roots cannot reach it, so it carries a dryland site through a dry season
    // that takes the rooting zone to wilting point. This is what a phreatophyte
    // such as Faidherbia lives on, and why it can hold leaf in April.
    this.subsoil=new Float32Array(n);    // mm, reached in proportion to rooting depth
    this.grass  = new Float32Array(n);   // herb cover 0..1
    this.shade  = new Float32Array(n);   // canopy shade 0..1
    this.seeded = new Float32Array(n);   // seed bank
    this.fenced = new Uint8Array(n);     // grazing exclosure
    this.acc    = new Float32Array(n);   // flow accumulation
    this.down   = new Int32Array(n);     // D8 steepest descent
    this.slope  = new Float32Array(n);
    this.deposit= new Float32Array(n);   // where erosion left sediment
    this.salt   = new Float32Array(n);   // porewater salinity 0..1 (coastal sites)
    this.infiltrated = new Float32Array(n); // mm that entered the soil this step
    this.wetness = new Float32Array(n);  // visible dampness, 0..1, decays slowly
    // Treatments with a lasting footprint on the ground they cover
    this.rewet  = new Float32Array(n);   // drainage ditch blocked (peatland)
    this.guard  = new Float32Array(n);   // sprayed against defoliating insects, decays
    this.park   = new Float32Array(n);   // grazed by a reintroduced herd (tundra)

    this.gen = makeTerrainGenerator(biome);
    this.build();
  }

  // ── deep copy ───────────────────────────────────────────────────────────
  // Walks its own properties rather than naming the arrays, so adding a field
  // above never leaves a copy silently missing it. The counterfactual runs on
  // one of these, and a missing array there surfaces as an undefined index
  // deep inside the hydrology, a long way from the actual mistake.
  clone() {
    const copy = Object.create(Fields.prototype);
    for (const [key, value] of Object.entries(this)) {
      if (ArrayBuffer.isView(value)) copy[key] = new value.constructor(value);
      else copy[key] = value;            // scalars, and the shared generator
    }
    return copy;
  }

  random() {
    this.randomState=(Math.imul(this.randomState,1664525)+1013904223)>>>0;
    return this.randomState/4294967296;
  }
  idx(c, r) { return r * this.N + c; }
  worldX(c) { return (c / (this.N - 1) - 0.5) * this.SIZE; }
  worldZ(r) { return (r / (this.N - 1) - 0.5) * this.SIZE; }
  colAt(x)  { return clamp((x / this.SIZE + 0.5) * (this.N - 1), 0, this.N - 1); }
  rowAt(z)  { return clamp((z / this.SIZE + 0.5) * (this.N - 1), 0, this.N - 1); }

  sample(arr, x, z) {
    const c = this.colAt(x), r = this.rowAt(z);
    const c0 = Math.floor(c), r0 = Math.floor(r);
    const c1 = Math.min(c0 + 1, this.N - 1), r1 = Math.min(r0 + 1, this.N - 1);
    const fx = c - c0, fz = r - r0;
    return lerp(lerp(arr[this.idx(c0, r0)], arr[this.idx(c1, r0)], fx),
                lerp(arr[this.idx(c0, r1)], arr[this.idx(c1, r1)], fx), fz);
  }
  groundY(x, z) { return this.sample(this.h, x, z); }

  build() {
    const { N } = this;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
      this.h[this.idx(c, r)] = this.gen.bedrock(this.worldX(c), this.worldZ(r));

    // Droplet erosion is unbounded by construction: on near-flat ground a
    // droplet can circulate and deposit into the same cells repeatedly, which
    // grows spikes. Constrain the result to a plausible envelope around the
    // original landform, then relax the surface the way slope processes do.
    if(!this.biome.surveyedSurface){
    const before = Float32Array.from(this.h);
    this.erode(this.biome.terrain.erosionDroplets, this.biome.terrain.erosionStrength);
    const T = this.biome.terrain;
    const maxDev = T.relief * 0.35 + T.channel.depth * 0.6;
    for (let i = 0; i < this.h.length; i++) {
      const d = this.h[i] - before[i];
      if (d > maxDev) this.h[i] = before[i] + maxDev;
      else if (d < -maxDev) this.h[i] = before[i] - maxDev;
    }
    this.relax(2);
    // On a mountain site the carved gorge and the erosion left walls steeper
    // than rock stands, which drew as thin grey blades. Let anything steeper
    // than the site's talus angle slump until it holds.
    if (T.talus) this.talus(T.talus, 40);
    }

    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = this.idx(c, r), x = this.worldX(c), z = this.worldZ(r);
      const d = this.gen.channelDistance(x, z);
      const near = Math.exp(-(d * d) / (2 * 60 * 60));
      this.soil[i]  = clamp(0.08 + fbm(x * 0.01 + 7, z * 0.01 + 3, 3) * 0.28
                            + Math.min(this.deposit[i] * 2.4, 0.6) + near * 0.35, 0.01, 1.6);
      this.moist[i] = clamp(0.05 + near * 0.35, 0, 1);
      // Valley bottoms start with a charged subsoil; interfluves nearly dry.
      this.subsoil[i] = (0.12 + near * 0.55) * 160;
      this.grass[i] = this.moist[i] > 0.24 ? clamp((this.moist[i] - 0.22) * 0.7, 0, 0.3) : 0;
    }
    if (this.biome.terrain.salinity) this.buildSalinity();
    this.computeFlow();
  }

  // Salinity falls with distance from the tidal creek and rises again where
  // evaporation concentrates it on the flats.
  buildSalinity() {
    const S = this.biome.terrain.salinity;
    for (let r = 0; r < this.N; r++) for (let c = 0; c < this.N; c++) {
      const i = this.idx(c, r), x = this.worldX(c), z = this.worldZ(r);
      const d = this.gen.channelDistance(x, z);
      const near = Math.exp(-(d * d) / (2 * S.scale * S.scale));
      this.salt[i] = clamp(S.inland + (S.atChannel - S.inland) * near, 0, 1);
    }
  }

  // ── droplet hydraulic erosion: what turns noise into landscape ──────────
  grad(x, y) {
    const N = this.N;
    const cx = Math.min(Math.floor(x), N - 2), cy = Math.min(Math.floor(y), N - 2);
    const u = x - cx, v = y - cy;
    const nw = this.h[this.idx(cx, cy)],     ne = this.h[this.idx(cx + 1, cy)];
    const sw = this.h[this.idx(cx, cy + 1)], se = this.h[this.idx(cx + 1, cy + 1)];
    return {
      gx: (ne - nw) * (1 - v) + (se - sw) * v,
      gy: (sw - nw) * (1 - u) + (se - ne) * u,
      h: nw * (1 - u) * (1 - v) + ne * u * (1 - v) + sw * (1 - u) * v + se * u * v,
    };
  }

  erode(drops, strength) {
    const N = this.N;
    const INERTIA = 0.055, CAPACITY = 3.2 * strength * 4, MIN_SLOPE = 0.012,
          DEPOSIT = 0.34, ERODE = strength, GRAVITY = 5, EVAP = 0.024, LIFE = 32;
    for (let d = 0; d < drops; d++) {
      let x = this.random() * (N - 2), y = this.random() * (N - 2);
      let dx = 0, dy = 0, water = 1, speed = 1, sed = 0;
      for (let s = 0; s < LIFE; s++) {
        const cx = Math.floor(x), cy = Math.floor(y);
        const u = x - cx, v = y - cy;
        const g = this.grad(x, y);
        dx = dx * INERTIA - g.gx * (1 - INERTIA);
        dy = dy * INERTIA - g.gy * (1 - INERTIA);
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) break;
        dx /= len; dy /= len;
        const nx = x + dx, ny = y + dy;
        if (nx < 1 || ny < 1 || nx > N - 2 || ny > N - 2) break;
        const dh = this.grad(nx, ny).h - g.h;
        const cap = Math.max(-dh * speed * water * CAPACITY, MIN_SLOPE);
        if (dh > 0 || sed > cap) {
          const drop = dh > 0 ? Math.min(dh, sed) : (sed - cap) * DEPOSIT;
          sed -= drop;
          this.h[this.idx(cx, cy)]         += drop * (1 - u) * (1 - v);
          this.h[this.idx(cx + 1, cy)]     += drop * u * (1 - v);
          this.h[this.idx(cx, cy + 1)]     += drop * (1 - u) * v;
          this.h[this.idx(cx + 1, cy + 1)] += drop * u * v;
          this.deposit[this.idx(cx, cy)] += drop;
        } else {
          const take = Math.min((cap - sed) * ERODE, -dh);
          let total = 0;
          for (let jy = -1; jy <= 1; jy++) for (let jx = -1; jx <= 1; jx++) {
            const px = cx + jx, py = cy + jy;
            if (px < 0 || py < 0 || px >= N || py >= N) continue;
            total += Math.max(0, 1.45 - Math.hypot(jx, jy));
          }
          for (let jy = -1; jy <= 1; jy++) for (let jx = -1; jx <= 1; jx++) {
            const px = cx + jx, py = cy + jy;
            if (px < 0 || py < 0 || px >= N || py >= N) continue;
            this.h[this.idx(px, py)] -= take * Math.max(0, 1.45 - Math.hypot(jx, jy)) / total;
          }
          sed += take;
        }
        speed = Math.sqrt(Math.max(0, speed * speed - dh * GRAVITY));
        water *= (1 - EVAP);
        x = nx; y = ny;
        if (water < 0.01) break;
      }
    }
  }

  // Thermal relaxation: material on slopes steeper than the material can hold
  // moves downhill. Cheap, and it removes the spikes droplet erosion leaves.
  relax(passes = 1) {
    const N = this.N;
    const next = new Float32Array(this.h.length);
    for (let p = 0; p < passes; p++) {
      next.set(this.h);
      for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
        const i = this.idx(c, r);
        let sum = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
          sum += this.h[this.idx(c + dc, r + dr)];
        next[i] = this.h[i] * 0.45 + (sum / 9) * 0.55;
      }
      this.h.set(next);
    }
  }

  // Thermal erosion to a talus angle: wherever the drop to a neighbour is
  // steeper than `maxSlope` (rise over run), part of the excess moves down.
  // Repeated, this turns knife-edge walls into slopes that could stand.
  talus(maxSlope, passes = 30) {
    const N = this.N, CELL = this.CELL, h = this.h;
    const nb = [[1, 0, 1], [0, 1, 1], [1, 1, 1.41421], [1, -1, 1.41421]];
    for (let p = 0; p < passes; p++) {
      let moved = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const i = r * N + c;
        for (const [dc, dr, k] of nb) {
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
          const j = nr * N + nc;
          const diff = h[i] - h[j], lim = maxSlope * CELL * k;
          if (diff > lim) { const m = (diff - lim) * 0.25; h[i] -= m; h[j] += m; moved += m; }
          else if (-diff > lim) { const m = (-diff - lim) * 0.25; h[j] -= m; h[i] += m; moved += m; }
        }
      }
      if (moved < 1e-3) break;
    }
  }

  // ── D8 routing and flow accumulation ────────────────────────────────────
  computeFlow() {
    const N = this.N, CELL = this.CELL;
    const order = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = this.idx(c, r);
      let best = -1, bestDrop = 0, maxSlope = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
        const j = this.idx(nc, nr);
        const dist = (dc && dr) ? CELL * 1.41421 : CELL;
        const drop = (this.h[i] - this.h[j]) / dist;
        if (drop > bestDrop) { bestDrop = drop; best = j; }
        if (drop > maxSlope) maxSlope = drop;
      }
      this.down[i] = best;
      this.slope[i] = maxSlope;
      this.acc[i] = 1;
      order.push(i);
    }
    order.sort((a, b) => this.h[b] - this.h[a]);
    for (const i of order) if (this.down[i] >= 0) this.acc[this.down[i]] += this.acc[i];
  }
}
