import { clamp } from './util.js';

// ════════════════════════════════════════════════════════════════════════════
//  PLANT COMMUNITY
//  Herbs and shrubs live as per-species cover fields competing for one shared
//  canopy budget. Trees live as individuals. Nothing has a successional rank:
//  who wins where is decided entirely by traits against site conditions.
//
//  This module also carries the two state variables that make degradation
//  irreversible — the surface crust and the seed bank. Lose both and no amount
//  of rain or fencing brings the community back; the ground has to be broken
//  and reseeded mechanically. That hysteresis is the point.
// ════════════════════════════════════════════════════════════════════════════

export class PlantCommunity {
  constructor(fields, species, biome) {
    this.F = fields;
    this.species = species;
    // A stand's carrying capacity is stems per hectare times its area, not an
    // arbitrary constant. A cap of 3000 over 49 ha is 61 stems/ha, which is
    // open woodland: a rainforest canopy physically cannot close at that
    // density however long it is left.
    const hectares = (fields.SIZE * fields.SIZE) / 10000;
    this.maxTrees = Math.round((biome?.maxStemsPerHa ?? 120) * hectares);
    this.remnantsPerHa = biome?.remnantStemsPerHa ?? 1.2;
    this.herbs = species.filter(s => s.form === 'grass' || s.form === 'shrub');
    this.woody = species.filter(s => s.form === 'tree');
    const n = fields.N * fields.N;

    this.cover = new Map();     // speciesId -> Float32Array cover 0..1
    this.seed  = new Map();     // speciesId -> Float32Array viable seed 0..1
    for (const s of this.herbs) {
      this.cover.set(s.id, new Float32Array(n));
      this.seed.set(s.id, new Float32Array(n));
    }
    for (const s of this.woody) this.seed.set(s.id, new Float32Array(n));

    this.crust = new Float32Array(n);     // sealed surface 0..1
    this.total = new Float32Array(n);     // summed herb+shrub cover
    this.nitrogen = new Float32Array(n);  // built by fixers, drawn down by growth
    this.trees = [];

    this.seedInitial();
  }

  seedInitial() {
    const F = this.F;
    for (let r = 0; r < F.N; r++) for (let c = 0; c < F.N; c++) {
      const i = F.idx(c, r);
      const wet = F.moist[i];
      // a degraded landscape: crust on the bare interfluves, seed only in the
      // wetter ground where something is still growing
      this.crust[i] = clamp(0.55 - wet * 1.1 + F.slope[i] * 0.4, 0, 0.95);
      this.nitrogen[i] = clamp(0.1 + F.soil[i] * 0.25, 0, 1);
      for (const s of this.species) {
        const bank = this.seed.get(s.id);
        bank[i] = wet > 0.2 ? Math.random() * 0.35 * (s.form === 'grass' ? 1 : 0.5) : Math.random() * 0.04;
      }
      for (const s of this.herbs) {
        if (wet > 0.24) this.cover.get(s.id)[i] = Math.random() * 0.12 * (s.form === 'grass' ? 1 : 0.4);
      }
    }
    this.recomputeTotals();
    this.seedRemnants();
  }

  // Degraded is not cleared. A logged block keeps the stems that were not worth
  // taking, and a grazed rangeland keeps the trees stock cannot reach. Without
  // them there is no seed source at all, and since recruitment needs a mature
  // parent, tree cover could never bootstrap on its own.
  seedRemnants() {
    const F = this.F;
    const woody = this.species.filter(s => s.form === 'tree');
    if (!woody.length) return;
    const hectares = (F.SIZE * F.SIZE) / 10000;
    const target = Math.round(hectares * (this.remnantsPerHa ?? 1.2));
    let placed = 0, tries = 0;
    while (placed < target && tries++ < target * 60) {
      const x = (Math.random() - 0.5) * F.SIZE * 0.94;
      const z = (Math.random() - 0.5) * F.SIZE * 0.94;
      const i = F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z)));
      // survivors sit where conditions were least hostile
      let best = null, bestScore = 0.12;
      for (const s of woody) {
        const sc = this.suitability(s, i, F, 0);
        if (sc > bestScore) { bestScore = sc; best = s; }
      }
      if (!best) continue;
      const t = this.plantTree(best, x, z, 0.45 + Math.random() * 0.4);
      if (t) { t.age = 20 + Math.random() * 40; t.vigour = 0.55 + Math.random() * 0.4; }
      placed++;
    }
  }

  // Cover is a share of the ground, so the species in a cell cannot between
  // them occupy more than all of it. Where growth within a step has
  // over-committed the space, everyone is scaled back in proportion — the
  // competitive equivalent of a crowded stand thinning itself.
  recomputeTotals() {
    this.total.fill(0);
    for (const s of this.herbs) {
      const cv = this.cover.get(s.id);
      for (let i = 0; i < this.total.length; i++) this.total[i] += cv[i];
    }
    for (let i = 0; i < this.total.length; i++) {
      if (this.total[i] <= 1) continue;
      const scale = 1 / this.total[i];
      for (const s of this.herbs) this.cover.get(s.id)[i] *= scale;
      this.total[i] = 1;
    }
  }

  // How well a species can do in a cell right now, from traits alone.
  suitability(s, i, F, shade) {
    const m = F.moist[i];
    // Deep roots reach a LARGER SHARE of whatever water is actually there —
    // a multiplier on real moisture, not an independent source of it. The
    // previous version added a soil-depth term on top of moisture, which let
    // it saturate on its own: a deep-rooted species could score above the
    // planting threshold at essentially zero moisture as long as the soil was
    // moderately deep, which is what put trees on visibly dry ground. Depth
    // without water is not water.
    const reach = clamp(0.55 + F.soil[i] * 0.85 + s.rootDepth * 0.045, 0.55, 1.55);
    const water = clamp((m * reach - (1 - s.droughtTol) * 0.34) * 2.0, 0, 1);
    const light = clamp(1 - shade * (1 - s.shadeTol), 0, 1);
    const fert  = clamp(0.35 + this.nitrogen[i] * 0.9, 0, 1);
    // salinity: only species carrying the tolerance can hold saline ground
    const salt = F.salt ? F.salt[i] : 0;
    const saline = salt > 0.01
      ? clamp(1 - Math.max(0, salt - (s.saltTol ?? 0.2)) * 3.4, 0, 1)
      : 1;
    return water * light * fert * saline;
  }

  step(dt, yearFrac, ctx, F, rainIntensity) {
    const season = ctx.month;
    const N = F.N, cells = N * N;

    // ── surface crust ─────────────────────────────────────────────────────
    // Raindrop impact seals bare ground. Roots and litter break it open.
    // Sealing takes years of raindrop impact on bare ground, not months, and
    // wetting-dry cycles plus root action work against it. Ripping therefore
    // buys a window of a few seasons in which seedlings can establish — which
    // is exactly how the intervention works in the field.
    for (let i = 0; i < cells; i++) {
      const bare = clamp(1 - this.total[i] * 1.6, 0, 1);
      const seal = rainIntensity * bare * 0.35 * yearFrac;
      const open = (0.06 + this.total[i] * 0.5 + F.shade[i] * 0.4) * yearFrac;
      this.crust[i] = clamp(this.crust[i] + seal - open, 0, 1);
    }

    // ── herb and shrub layer ──────────────────────────────────────────────
    const wetSeason = ctx.isWet;
    for (const s of this.herbs) {
      const cv = this.cover.get(s.id);
      const bank = this.seed.get(s.id);
      const annual = s.lifespan <= 1;

      for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
        const i = F.idx(c, r);
        const suit = this.suitability(s, i, F, F.shade[i]);
        let x = cv[i];

        // germination: needs seed, moisture, and an unsealed surface
        if (x < 0.015 && bank[i] > 0.01 && F.surface[i] > s.germMoisture &&
            this.crust[i] < 0.62 && Math.random() < yearFrac * 6) {
          x += Math.min(bank[i] * 0.25, 0.05);
          bank[i] *= 0.7;
        }

        // growth into whatever canopy space is left
        const free = clamp(1 - (this.total[i] - x), 0, 1);
        if (suit > 0.03 && x > 0.001) x += x * s.rgr * suit * free * yearFrac;

        // mortality from unsuitability, plus annual dieback
        x -= x * (1 - suit) * 1.1 * yearFrac;
        if (annual && !wetSeason) x -= x * 2.6 * yearFrac;
        else if (!annual) x -= x * (1 / s.lifespan) * yearFrac;

        cv[i] = clamp(x, 0, 1);

        // seed production and decay
        if (wetSeason && cv[i] > 0.05) bank[i] = clamp(bank[i] + cv[i] * 0.7 * yearFrac, 0, 1);
        bank[i] *= (1 - yearFrac / s.seedLongevity);

        if (s.nFix > 0) this.nitrogen[i] = clamp(this.nitrogen[i] + cv[i] * s.nFix * 0.04 * yearFrac, 0, 1);
      }

      // dispersal into neighbouring cells
      const spread = s.dispersal === 'wind' ? 0.10 : s.dispersal === 'animal' ? 0.06 : 0.02;
      for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
        const i = F.idx(c, r);
        if (cv[i] < 0.08) continue;
        const give = cv[i] * spread * yearFrac;
        bank[F.idx(c - 1, r)] = clamp(bank[F.idx(c - 1, r)] + give, 0, 1);
        bank[F.idx(c + 1, r)] = clamp(bank[F.idx(c + 1, r)] + give, 0, 1);
        bank[F.idx(c, r - 1)] = clamp(bank[F.idx(c, r - 1)] + give, 0, 1);
        bank[F.idx(c, r + 1)] = clamp(bank[F.idx(c, r + 1)] + give, 0, 1);
      }
    }
    this.recomputeTotals();

    // ── trees germinate from the seed bank, not only from a live parent ───
    // The bank was being filled and decayed with nothing ever emerging from it,
    // so a site whose last mature tree died could never recover one.
    const woody = this.species.filter(s => s.form === 'tree');
    if (woody.length && this.trees.length < this.maxTrees) {
      const attempts = Math.max(1, Math.round(yearFrac * 90));
      for (let a = 0; a < attempts; a++) {
        const c = 1 + ((Math.random() * (N - 2)) | 0);
        const r = 1 + ((Math.random() * (N - 2)) | 0);
        const i = F.idx(c, r);
        if (this.crust[i] > 0.55 || F.shade[i] > 0.7) continue;
        for (const s of woody) {
          const bank = this.seed.get(s.id);
          if (bank[i] < 0.06) continue;
          if (F.surface[i] < s.germMoisture * 0.8 || F.moist[i] < 0.1) continue;
          if (Math.random() > bank[i] * 0.5) continue;
          const t = this.plantTree(s,
            F.worldX(c) + (Math.random() - 0.5) * F.CELL,
            F.worldZ(r) + (Math.random() - 0.5) * F.CELL, 0.03);
          if (t) bank[i] *= 0.55;
          break;
        }
      }
    }

    // ── trees ─────────────────────────────────────────────────────────────
    F.shade.fill(0);
    let mature = 0;
    for (let k = this.trees.length - 1; k >= 0; k--) {
      const t = this.trees[k];
      const s = t.sp;
      const i = F.idx(Math.round(F.colAt(t.x)), Math.round(F.rowAt(t.z)));
      const suit = this.suitability(s, i, F, 0);
      t.vigour = clamp(t.vigour + (suit - 0.42) * yearFrac * 1.4, 0, 1);
      const juvenile = t.size < 0.22;
      t.size = clamp(t.size + s.rgr * suit * yearFrac * (juvenile ? 0.24 : 0.1) *
                     (1 - t.size / t.max), 0, t.max);
      t.age += yearFrac;
      if ((t.vigour <= 0.002 || t.age > s.lifespan) && Math.random() < yearFrac * 3) {
        this.trees.splice(k, 1); continue;
      }
      if (t.size > 0.5) mature++;

      // Faidherbia carries leaf in the dry season and drops it in the wet.
      // That is why crops grow under it, and it is a trait, not a special case.
      const leafOn = s.reversePhenology ? !wetSeason : (wetSeason || t.size > 0.3);
      const canopy = leafOn ? t.size : t.size * 0.25;

      const rad = Math.max(1, Math.round((t.size * s.crownRatio * 4) / F.CELL));
      const cc = Math.round(F.colAt(t.x)), cr = Math.round(F.rowAt(t.z));
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
        const dd = Math.hypot(dc, dr) / rad;
        if (dd > 1) continue;
        const j = F.idx(nc, nr);
        F.shade[j] = clamp(F.shade[j] + (1 - dd) * canopy * 0.85, 0, 1);
        F.moist[j] = clamp(F.moist[j] - t.size * 0.015 * yearFrac, 0, 1);
        F.soil[j] = clamp(F.soil[j] + t.size * 0.008 * yearFrac, 0, 1.8);
        this.crust[j] = clamp(this.crust[j] - (1 - dd) * canopy * yearFrac * 0.5, 0, 1);
        if (s.nFix > 0) this.nitrogen[j] = clamp(this.nitrogen[j] + (1 - dd) * canopy * s.nFix * 0.03 * yearFrac, 0, 1);
      }

      // recruitment from the seed bank this tree has been filling
      // a fruiting tree fills the local seed bank as well as throwing seedlings
      if (t.size > 0.5) {
        const bank = this.seed.get(s.id);
        if (bank) bank[i] = clamp(bank[i] + t.size * 0.5 * yearFrac, 0, 1);
      }

      if (t.size > 0.45 && this.trees.length < this.maxTrees && Math.random() < yearFrac * 0.7) {
        const dist = s.dispersal === 'animal' ? 15 + Math.random() * 70 : 8 + Math.random() * 25;
        const ang = Math.random() * Math.PI * 2;
        const nx = t.x + Math.cos(ang) * dist, nz = t.z + Math.sin(ang) * dist;
        if (Math.abs(nx) < F.SIZE / 2 - 8 && Math.abs(nz) < F.SIZE / 2 - 8) {
          const j = F.idx(Math.round(F.colAt(nx)), Math.round(F.rowAt(nz)));
          const ok = F.surface[j] > s.germMoisture * 0.8 && F.moist[j] > 0.12 &&
                     this.crust[j] < 0.55 &&
                     this.total[j] > 0.12 && F.shade[j] < 0.65;
          if (ok) this.plantTree(s, nx, nz, 0.03);
        }
      }
    }
    this.matureTrees = mature;
  }

  plantTree(s, x, z, size = 0.05) {
    if (this.trees.length >= this.maxTrees) return null;
    const t = {
      sp: s, x, z, size, age: 0, max: 0.7 + Math.random() * 0.5, vigour: 0.65,
      tilt: (Math.random() - 0.5) * 0.12, rot: Math.random() * Math.PI * 2,
      tone: Math.random() - 0.5,          // individual leaf colour
      crownVar: 0.72 + Math.random() * 0.56,   // crown spread varies widely
    };
    this.trees.push(t);
    return t;
  }

  // ── ecosystem state, read off the community rather than a score ─────────
  // Rangelands sit in states and cross thresholds between them. Recovery from
  // the far side of a threshold is not a matter of waiting.
  ecosystemState() {
    const cells = this.total.length;
    let cover = 0, crust = 0, bank = 0, shrubs = 0, perennial = 0;
    for (let i = 0; i < cells; i++) { cover += this.total[i]; crust += this.crust[i]; }
    for (const s of this.herbs) {
      const cv = this.cover.get(s.id), sb = this.seed.get(s.id);
      let sum = 0, bsum = 0;
      for (let i = 0; i < cells; i++) { sum += cv[i]; bsum += sb[i]; }
      bank += bsum / cells;
      if (s.form === 'shrub') shrubs += sum / cells;
      if (s.lifespan > 1 && s.form === 'grass') perennial += sum / cells;
    }
    cover /= cells; crust /= cells;

    let state, note;
    if (cover < 0.06 && crust > 0.6 && bank < 0.08) {
      state = 'Sealed'; note = 'Crusted and seedless. Rain alone will not fix this.';
    } else if (shrubs > perennial * 2.4 && shrubs > 0.12) {
      state = 'Shrub-encroached'; note = 'Unpalatable shrubs hold the ground. Grazing alone entrenches them.';
    } else if (cover < 0.16) {
      state = 'Degraded'; note = 'Thin cover, active erosion, seed bank still present.';
    } else if (perennial > 0.14 && this.matureTrees > 25) {
      state = 'Recovering woodland'; note = 'Perennial grasses under a building canopy.';
    } else if (perennial > 0.08) {
      state = 'Perennial grassland'; note = 'Deep-rooted grasses established and holding.';
    } else {
      state = 'Annual flush'; note = 'Annual grasses only. Green in the wet, bare by the dry.';
    }
    let invasive = 0;
    for (const s of this.herbs) {
      if (!s.invasive) continue;
      const cv = this.cover.get(s.id);
      let sum = 0;
      for (let i = 0; i < cells; i++) sum += cv[i];
      invasive += sum / cells;
    }
    let shadeTolerant = 0;
    for (const t of this.trees) if (t.sp.shadeTol > 0.5 && t.size > 0.4) shadeTolerant++;

    return { state, note, cover, crust, bank, shrubs, perennial, invasive, shadeTolerant,
             matureTrees: this.matureTrees };
  }

  // Mechanical intervention: the only way back across the sealed threshold.
  ripSurface(i) {
    this.crust[i] = Math.max(0, this.crust[i] - 0.75);
  }
  sow(i, speciesId, amount = 1) {
    const bank = this.seed.get(speciesId);
    if (bank) bank[i] = clamp(bank[i] + amount, 0, 1);
  }
}
