import { clamp } from './util.js';

// ════════════════════════════════════════════════════════════════════════════
//  HYDROLOGY
//
//  A monthly-timestep catchment model, structured the way real ones are:
//
//   1. INFILTRATION — Green-Ampt. Infiltration capacity falls as the wetting
//      front advances: f = Ks (1 + ψ Δθ / F). Sealing multiplies Ks down,
//      which is the physical mechanism behind a crusted surface shedding rain.
//      (Green & Ampt 1911; Mein & Larson 1973 for the ponded-time form.)
//
//   2. RUNOFF GENERATION — rainfall in excess of infiltration capacity becomes
//      overland flow. This is infiltration-excess (Hortonian) runoff, which is
//      the dominant mechanism on dryland crusts. Saturation-excess is handled
//      too: once the profile fills, everything above field capacity runs off.
//
//   3. ROUTING — steady-state accumulation down the D8 network. At a monthly
//      step, sheet flow has long since equilibrated, so discharge is the
//      integral of upstream runoff, not a travelling wave. Q = Σ q·A.
//
//   4. FLOW DEPTH — Manning's equation solved for normal depth:
//      h = (Q n / (w √S))^(3/5). Vegetated ground has a higher n and therefore
//      a deeper, slower, less erosive flow than bare ground at the same Q.
//
//   5. DEPRESSION STORAGE — depressions are found by priority-flood, which
//      gives every cell the water level at which it would spill to the domain
//      edge (Barnes, Lehman & Mulla 2014, "Priority-flood"). Capacity is the
//      difference between that spill level and the ground, so an excavated
//      basin holds its whole volume rather than one cell's worth. A pond or
//      the ground behind a bund holds a real volume, loses it to evaporation
//      and seepage over weeks, and only overflows once full. This is what you
//      see persisting between storms, and it is why bunds work.
//
//  What this fixes: water no longer flickers on and off with each step.
//  Channels carry a depth as long as there is upstream runoff, and ponds hold
//  water for months after the rain stops.
// ════════════════════════════════════════════════════════════════════════════

const SEC_PER_YEAR = 31_556_952;

export class Hydrology {
  constructor(fields, site) {
    this.F = fields;
    this.site = site;
    const n = fields.N * fields.N;

    // Green-Ampt state
    this.wetFront = new Float32Array(n);     // cumulative infiltration, mm
    // saturated conductivity, mm/h, from the site's soil class
    this.Ks = 4 + site.infiltrationClass * 46;
    this.suction = 110;                      // ψ, mm — sandy loam ≈ 110
    this.porosityDeficit = 0.28;             // Δθ

    this.runoff = new Float32Array(n);       // mm/h generated this step
    this.discharge = new Float32Array(n);    // m³/s routed through each cell
    this.depth = new Float32Array(n);        // flow depth, m
    this.storage = new Float32Array(n);      // depression storage, m³
    this.wetMemory = new Float32Array(n);    // damp ground after water leaves
    // Flowing water held as a draining store rather than recomputed from the
    // instantaneous storm discharge. A storm occupies a small part of a step —
    // half an hour of a seventy-hour step in a Sahel wet season — so reporting
    // the peak flow depth for the whole step drew a permanent metre-deep river
    // down a desert wadi for five months of every year. The store fills during
    // the storm and empties over the following hours, which is what a wadi
    // actually does, and the recession is set in hours so it behaves correctly
    // at whatever step size the caller uses.
    this.flood = new Float32Array(n);        // flowing water depth, m

    this.spill = new Float32Array(n);        // level at which a cell overflows
    this.capacity = new Float32Array(n);     // m3 a cell can hold before spilling
    this.order = null;
    this.reorder();
  }

  // Cells sorted high to low: routing visits every cell after its inflows
  reorder() {
    const F = this.F;
    const idx = Array.from({ length: F.N * F.N }, (_, i) => i);
    idx.sort((a, b) => F.h[b] - F.h[a]);
    this.order = idx;
    this.priorityFlood();
  }

  /**
   * Priority-flood. Starting from the domain edge and always growing from the
   * lowest available cell, each cell is assigned the lowest water level by
   * which it can reach the edge. Where that level is above the ground, the
   * difference is depression storage: the volume the hollow holds before it
   * spills. This is what lets an excavated pond hold its whole volume instead
   * of a single cell's worth.
   */
  priorityFlood() {
    const F = this.F, N = F.N, n = N * N;
    const spill = this.spill;
    spill.fill(Infinity);

    // binary min-heap over (level, index)
    const heapLvl = new Float64Array(n + 1);
    const heapIdx = new Int32Array(n + 1);
    let size = 0;
    const push = (lvl, i) => {
      let k = ++size;
      heapLvl[k] = lvl; heapIdx[k] = i;
      while (k > 1) {
        const p = k >> 1;
        if (heapLvl[p] <= heapLvl[k]) break;
        [heapLvl[p], heapLvl[k]] = [heapLvl[k], heapLvl[p]];
        [heapIdx[p], heapIdx[k]] = [heapIdx[k], heapIdx[p]];
        k = p;
      }
    };
    const pop = () => {
      const topLvl = heapLvl[1], topIdx = heapIdx[1];
      heapLvl[1] = heapLvl[size]; heapIdx[1] = heapIdx[size]; size--;
      let k = 1;
      while (true) {
        const l = k << 1, r = l + 1;
        let m = k;
        if (l <= size && heapLvl[l] < heapLvl[m]) m = l;
        if (r <= size && heapLvl[r] < heapLvl[m]) m = r;
        if (m === k) break;
        [heapLvl[m], heapLvl[k]] = [heapLvl[k], heapLvl[m]];
        [heapIdx[m], heapIdx[k]] = [heapIdx[k], heapIdx[m]];
        k = m;
      }
      return { lvl: topLvl, i: topIdx };
    };

    for (let c = 0; c < N; c++) {
      for (const r of [0, N - 1]) {
        const i = F.idx(c, r);
        spill[i] = F.h[i]; push(F.h[i], i);
      }
    }
    for (let r = 1; r < N - 1; r++) {
      for (const c of [0, N - 1]) {
        const i = F.idx(c, r);
        spill[i] = F.h[i]; push(F.h[i], i);
      }
    }

    while (size > 0) {
      const { i } = pop();
      const c = i % N, r = (i / N) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
        const j = F.idx(nc, nr);
        if (spill[j] !== Infinity) continue;
        spill[j] = Math.max(F.h[j], spill[i]);
        push(spill[j], j);
      }
    }

    const cellArea = F.CELL * F.CELL;
    this.sinks = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const depth = Math.max(0, spill[i] - F.h[i]);
      this.capacity[i] = depth * cellArea;
      this.sinks[i] = depth > 0.01 ? 1 : 0;
      if (this.storage[i] > this.capacity[i]) this.storage[i] = this.capacity[i];
    }
  }

  /**
   * @param yearFrac  fraction of a year elapsed this step
   * @param rain_mm   rainfall this step, mm
   * @param pet_mm    potential evapotranspiration this step, mm
   * @param plants    the plant community, for crust and roughness
   */
  step(yearFrac, rain_mm, pet_mm, plants) {
    const F = this.F, N = F.N;
    const cellArea = F.CELL * F.CELL;
    const hours = yearFrac * SEC_PER_YEAR / 3600;
    if (hours <= 0) return;

    // Rain does not fall at the monthly mean rate. Averaging a month's total
    // across 700 hours gives an intensity of a fraction of a millimetre an
    // hour, which any surface absorbs, and no runoff is ever generated. Real
    // rain arrives in storms: partition the step's total into storm hours at
    // the site's characteristic intensity, and run the infiltration equation
    // against THAT. This is the standard event-based partition and it is the
    // difference between a model that produces runoff and one that cannot.
    const intensity = this.site.stormIntensity || 20;      // mm/h while raining
    const stormHours = Math.min(hours, rain_mm / intensity);
    const dryHours = hours - stormHours;

    // ── 1. infiltration capacity, Green-Ampt ─────────────────────────────
    for (let i = 0; i < N * N; i++) {
      const veg = clamp(plants.total[i] * 0.7 + F.shade[i] * 0.7, 0, 1);
      // crust collapses conductivity; roots and litter restore it
      const seal = 1 - plants.crust[i] * 0.88;
      const Ks = this.Ks * seal * (0.55 + 0.75 * veg) *
                 (1 - clamp(F.slope[i] * 0.35, 0, 0.4));
      const F_cum = Math.max(this.wetFront[i], 0.5);
      const capacity = Ks * (1 + this.suction * this.porosityDeficit / F_cum);  // mm/h

      const infRate = Math.min(intensity, capacity);       // mm/h during the storm
      const inf_mm = infRate * stormHours;
      this.wetFront[i] += inf_mm;
      // the wetting front relaxes between storms as water redistributes
      this.wetFront[i] *= Math.max(0, 1 - (dryHours / 720) * 0.8);

      // excess intensity is runoff, and it only exists while it is raining
      this.runoff[i] = Math.max(0, intensity - capacity);   // mm/h
      this.stormHours = stormHours;
      F.infiltrated[i] = inf_mm;
    }

    // ── 2 and 3. route runoff down the network, filling hollows first ─────
    this.discharge.fill(0);
    const q0 = [];
    for (let i = 0; i < N * N; i++) {
      // m³/s from this cell: mm/h over its own area
      // m3/s while the storm is running
      q0[i] = (this.runoff[i] / 1000 / 3600) * cellArea;
      this.discharge[i] = q0[i];
    }

    for (const i of this.order) {
      const c = i % N, r = (i / N) | 0;
      const edge = (c === 0 || r === 0 || c === N - 1 || r === N - 1);
      let out = this.discharge[i];

      if (this.sinks[i] || F.down[i] < 0) {
        // in a depression: fill storage before anything spills onward
        const cap = this.capacity[i];
        const volumeIn = out * (stormHours * 3600);
        const room = Math.max(0, cap - this.storage[i]);
        const stored = Math.min(volumeIn, room);
        this.storage[i] += stored;
        out = (volumeIn - stored) / Math.max(1, stormHours * 3600);
      }
      if (edge) continue;                    // leaves the catchment
      const d = F.down[i];
      if (d >= 0) this.discharge[d] += out;
    }

    // ── 4. Manning normal depth, and 5. storage losses ───────────────────
    let accMax = 1;
    for (let i = 0; i < F.acc.length; i++) if (F.acc[i] > accMax) accMax = F.acc[i];
    this.logAccMax = Math.log(accMax + 1);
    const openWaterLoss = (pet_mm / 1000) * 1.15;      // m of free-water evaporation
    for (let i = 0; i < N * N; i++) {
      const S = Math.max(F.slope[i], 0.0008);
      // roughness: bare ground n≈0.03, dense cover n≈0.25
      const n = 0.028 + clamp(plants.total[i] + F.shade[i], 0, 1) * 0.22;
      const Q = this.discharge[i];
      // Hydraulic geometry: on a hillslope the flow is a sheet spread across
      // the whole cell, and only where discharge concentrates does it narrow
      // into a channel. Using a fixed narrow width everywhere overestimated
      // hillslope depth several times over, which is what put a visible sheet
      // of water across most of the catchment.
      const chan = clamp((Math.log(F.acc[i] + 1) / this.logAccMax - 0.45) * 2.6, 0, 1);
      const width = F.CELL * (1 - 0.8 * chan) + Math.max(F.CELL * 0.18, 1.2) * chan;
      const h = Q > 1e-7
        ? Math.pow((Q * n) / (width * Math.sqrt(S)), 0.6)
        : 0;

      // ponded depth from depression storage
      const ponded = this.storage[i] / cellArea;

      // evaporation and seepage empty the hollows over weeks
      if (this.storage[i] > 0) {
        const seep = this.storage[i] * clamp(yearFrac * 9, 0, 0.5);
        const evap = openWaterLoss * cellArea;
        this.storage[i] = Math.max(0, this.storage[i] - seep - evap);
        // seepage is not lost: it recharges the soil beneath the pond
        F.infiltrated[i] += (seep / cellArea) * 1000;
      }

      // Fill to the storm's flow depth, then recede on a channel timescale.
      // DRAIN_HOURS is how long water keeps moving through a cell after the
      // rain stops: a few hours for a steep wadi.
      const DRAIN_HOURS = 9;
      if (h > this.flood[i]) this.flood[i] = h;
      this.flood[i] *= Math.max(0, 1 - dryHours / DRAIN_HOURS);
      if (this.flood[i] < 1e-4) this.flood[i] = 0;

      const total = Math.max(this.flood[i], ponded);
      F.water[i] = total;

      // Ground stays visibly damp after the water has gone, and channels that
      // ran during the storm stay dark for days. Without this the surface
      // would flicker between wet and dry as each step's storm begins and ends.
      this.wetMemory[i] = Math.max(total * 6, this.wetMemory[i] - yearFrac * 4);
      F.wetness[i] = clamp(Math.max(total * 8, this.wetMemory[i]), 0, 1);
    }
  }

  // Total water held in hollows across the site, m³ — the number a bund
  // programme is actually trying to move
  get ponded() {
    let v = 0;
    for (let i = 0; i < this.storage.length; i++) v += this.storage[i];
    return v;
  }
}
