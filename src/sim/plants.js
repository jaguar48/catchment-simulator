import { clamp } from './util.js';
import { ROOT_ZONE, SUB_CAP } from './soilConstants.js';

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
    this.biome = biome;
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
    // a coast: ground under the sea carries nothing that is not salt-adapted
    this.sea = !!biome?.terrain?.sea;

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
        bank[i] = wet > 0.2 ? this.F.random() * 0.35 * (s.form === 'grass' ? 1 : 0.5) : this.F.random() * 0.04;
      }
      for (const s of this.herbs) {
        if (wet > 0.24) this.cover.get(s.id)[i] = this.F.random() * 0.12 * (s.form === 'grass' ? 1 : 0.4);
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
      const x = (this.F.random() - 0.5) * F.SIZE * 0.94;
      const z = (this.F.random() - 0.5) * F.SIZE * 0.94;
      const i = F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z)));
      // survivors sit where conditions were least hostile
      let best = null, bestScore = 0.12;
      const mix = this.biome?.remnantMix;
      if (mix) {
        // A standing forest has a known composition. Draw from it, and keep
        // the draw only where that species can actually live.
        let r = this.F.random(), pick = null;
        for (const s of woody) { r -= mix[s.id] || 0; if (r <= 0) { pick = s; break; } }
        // A standing forest covers its ground, not just the wet hollows: the
        // stand is placed wherever the species can live at all, and the
        // dynamics decide from there which parts of it hold.
        // The soil-water field has not been spun up yet at this point (it
        // starts dry away from the channels), so a standing forest cannot be
        // placed by it: it goes wherever there is land, and the dynamics
        // decide from there which parts of it hold.
        if (pick && (this.biome.standingForest
          ? !(this.sea && F.water[i] > 0.3) && F.h[i] > (this.biome.terrain.sea?.level ?? -Infinity) + 0.5
          : this.suitability(pick, i, F, 0) > 0.1)) best = pick;
      } else for (const s of woody) {
        const sc = this.suitability(s, i, F, 0);
        if (sc > bestScore) { bestScore = sc; best = s; }
      }
      if (!best) continue;
      const t = this.plantTree(best, x, z, 0.45 + this.F.random() * 0.4);
      if (t) { t.age = 20 + this.F.random() * 40; t.vigour = 0.55 + this.F.random() * 0.4; }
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
    // Rooting-zone water is what every plant gets. A species rooted deeper than
    // the zone itself also taps the store below it, in proportion to how far
    // past the zone its roots go. That store is real water put there by past
    // rain, and reads zero when it is empty, so this is not a depth bonus: it
    // is the difference between a grass that browns off in November and an
    // Acacia still in leaf in April.
    if (this.sea && F.water[i] > 0.6 && (s.saltTol ?? 0) < 0.7) return 0;
    const tap = clamp((s.rootDepth - ROOT_ZONE) / 5.4, 0, 1);
    const sub = tap > 0 && F.subsoil ? (F.subsoil[i] / SUB_CAP) * tap : 0;
    const m = clamp(F.moist[i] + sub * 0.78, 0, 1);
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
    // A species with a nitrogen requirement (nReq) grows only where the soil
    // has been enriched — by dung, by a fixer, by fertiliser. On poor tundra
    // that is what separates a grassland from a moss carpet.
    const fert  = s.nReq
      ? clamp((this.nitrogen[i] - s.nReq * 0.5) * 2.2, 0, 1)
      : clamp(0.35 + this.nitrogen[i] * 0.9, 0, 1);
    // salinity: only species carrying the tolerance can hold saline ground
    const salt = F.salt ? F.salt[i] : 0;
    const saline = salt > 0.01
      ? clamp(1 - Math.max(0, salt - (s.saltTol ?? 0.2)) * 3.4, 0, 1)
      : 1;
    // Ground held at saturation by blocked ditches: bog plants thrive, and
    // anything that needs an aerated root zone (reed-grass, birch on peat)
    // slowly drowns. waterlogTol is that tolerance; most species are middling.
    const logged = F.rewet && F.rewet[i] > 0.5 ? (s.waterlogTol ?? 0.6) : 1;
    return water * light * fert * saline * logged;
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
    // In a cold climate growth follows warmth: nothing grows in frozen
    // ground, and growth through the summer runs faster or slower than the
    // nominal rate as the season is longer or shorter than this site's
    // 1991–2020 normal (see sim/climate.js). Dormant plants are not dying.
    const thermal = ctx.cold ? ctx.thermal : 1;
    const awake = ctx.cold ? (ctx.frozen ? 0.08 : Math.min(1, ctx.thermal * 1.5 + 0.1)) : 1;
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
            this.crust[i] < 0.62 && thermal > (ctx.cold ? 0.2 : -1) && this.F.random() < yearFrac * 6) {
          x += Math.min(bank[i] * 0.25, 0.05);
          bank[i] *= 0.7;
        }

        // growth into whatever canopy space is left
        const free = clamp(1 - (this.total[i] - x), 0, 1);
        if (suit > 0.03 && x > 0.001) x += x * s.rgr * suit * free * yearFrac * thermal;

        // mortality from unsuitability, plus annual dieback
        // Unsuitability mortality has to respect dormancy. A perennial dryland
        // tussock stands as dormant straw through eight rainless months; it is
        // not dying at 110% a year because the surface is dry. Charging it that
        // way meant no perennial grass could hold ground in any seasonal
        // climate, which is what made the Sahel's perennial objective
        // unreachable however well the player managed the site. An annual gets
        // no such relief: it really does die, and the seed bank carries it.
        const dormancy = annual ? 1 : (1 - s.droughtTol) * 0.6;
        x -= x * (1 - suit) * 1.1 * dormancy * yearFrac * awake;
        if (annual && !wetSeason) x -= x * 2.6 * yearFrac;
        else if (!annual) x -= x * (1 / s.lifespan) * yearFrac;

        cv[i] = clamp(x, 0, 1);

        // seed production and decay
        // Seed set is proportional to how much cover there is, with no step
        // threshold. The previous gate at 5% cover meant a sparse dryland stand
        // produced no seed at all while the decay line below still ran every
        // step, so the bank could only ever fall: one flush after sowing, then
        // permanent decline no matter what the player did. Sahel annuals set
        // seed abundantly from a thin stand — that is how they survive the year.
        if (wetSeason && cv[i] > 0.004) bank[i] = clamp(bank[i] + cv[i] * 4.5 * yearFrac, 0, 1);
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
        const c = 1 + ((this.F.random() * (N - 2)) | 0);
        const r = 1 + ((this.F.random() * (N - 2)) | 0);
        const i = F.idx(c, r);
        if (this.crust[i] > 0.55 || F.shade[i] > 0.7) continue;
        if (ctx.cold && (ctx.frozen || thermal < 0.2)) continue;
        for (const s of woody) {
          const bank = this.seed.get(s.id);
          if (bank[i] < 0.06) continue;
          if (F.surface[i] < s.germMoisture * 0.8 || F.moist[i] < 0.1) continue;
          if (this.F.random() > bank[i] * 0.5) continue;
          const t = this.plantTree(s,
            F.worldX(c) + (this.F.random() - 0.5) * F.CELL,
            F.worldZ(r) + (this.F.random() - 0.5) * F.CELL, 0.03);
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
      // Condition is not a symmetric ledger. A drought-deciduous tree in the dry
      // season has shed its leaves and closed down: it is waiting, not dying, and
      // it loses condition far more slowly than a tree of the same size that is
      // trying to hold a canopy it cannot supply. Charging both at one rate was
      // killing every Sahel tree within three years whatever the player did,
      // because three good months could never repay nine bad ones.
      // A stem regrowing from old rootstock is fed by a root system decades
      // deep, so a dry month that would starve a seedling only slows it.
      const d = suit + (t.rootstock ? 0.22 : 0) - 0.42;
      const rate = d >= 0 ? 1.4 : 1.4 * (1 - s.droughtTol * 0.8);
      // a dormant tree in frozen ground neither gains nor loses condition
      const wake = ctx.cold ? (ctx.frozen ? 0 : Math.min(1, ctx.thermal * 2)) : 1;
      t.vigour = clamp(t.vigour + d * yearFrac * rate * wake, 0, 1);
      const juvenile = t.size < 0.22;
      // A stem regrowing from an established rootstock (released by FMNR)
      // draws on a root system decades old and grows several times faster
      // than a seedling of the same height — which is the whole of why FMNR
      // works, and why it gets trees in years where planting gets them in decades.
      const boost = t.rootstock && t.size < 0.55 ? 4 : 1;
      const gsuit = t.rootstock ? Math.max(suit, 0.45) : suit;
      t.size = clamp(t.size + s.rgr * gsuit * yearFrac * (juvenile ? 0.24 : 0.1) * boost * thermal *
                     (1 - t.size / t.max), 0, t.max);
      t.age += yearFrac;
      if ((t.vigour <= 0.002 || t.age > s.lifespan) && this.F.random() < yearFrac * 3) {
        this.trees.splice(k, 1); continue;
      }
      if (t.size > 0.5) mature++;

      // Faidherbia carries leaf in the dry season and drops it in the wet.
      // That is why crops grow under it, and it is a trait, not a special case.
      const leafOn = s.reversePhenology ? !wetSeason
        : s.deciduous && ctx.cold ? wetSeason
        : (wetSeason || t.size > 0.3);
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
        // A tree that lives off the subsoil depletes it. Without this the store
        // would be free water and a dryland site would carry any stocking rate.
        const tp = clamp((s.rootDepth - ROOT_ZONE) / 5.4, 0, 1);
        if (tp > 0) F.subsoil[j] = Math.max(0, F.subsoil[j] - t.size * tp * canopy * 2.6 * yearFrac);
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

      if (t.size > 0.45 && this.trees.length < this.maxTrees && this.F.random() < yearFrac * 0.7 * thermal) {
        const dist = s.dispersal === 'animal' ? 15 + this.F.random() * 70 : 8 + this.F.random() * 25;
        const ang = this.F.random() * Math.PI * 2;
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
      sp: s, x, z, size, age: 0, max: 0.7 + this.F.random() * 0.5, vigour: 0.65,
      tilt: (this.F.random() - 0.5) * 0.12, rot: this.F.random() * Math.PI * 2,
      tone: this.F.random() - 0.5,          // individual leaf colour
      crownVar: 0.72 + this.F.random() * 0.56,   // crown spread varies widely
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
    // Two different questions get asked about perennial grass, and conflating
    // them made an objective unreachable. The state rules below compare it with
    // shrub cover, so they need mean canopy fraction. The objective asks for
    // grass "over 12% of the range", which is areal extent: how much of the
    // site has established perennial grass on it at all. A sparse dryland
    // tussock grassland can hold a third of the range at 4% mean cover, and
    // scoring extent against a cover figure meant the player could restore the
    // range completely and still be told the site was degraded.
    const established = new Float32Array(cells);
    for (const s of this.herbs) {
      const cv = this.cover.get(s.id), sb = this.seed.get(s.id);
      let sum = 0, bsum = 0;
      for (let i = 0; i < cells; i++) { sum += cv[i]; bsum += sb[i]; }
      bank += bsum / cells;
      if (s.form === 'shrub') shrubs += sum / cells;
      if (s.lifespan > 1 && s.form === 'grass') {
        perennial += sum / cells;
        for (let i = 0; i < cells; i++) established[i] += cv[i];
      }
    }
    let occupied = 0;
    for (let i = 0; i < cells; i++) if (established[i] >= 0.04) occupied++;
    const perennialExtent = occupied / cells;
    cover /= cells; crust /= cells;

    let state, note;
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

    // Each biome gets its own state names. These read back to the player as the
    // headline description of their site, and the rangeland vocabulary was being
    // applied to every biome: a mangrove delta reported itself as "Perennial
    // grassland" and a rainforest gap as "Shrub-encroached", which told the
    // player nothing about what they were looking at or what to do next.
    let canopyFrac = 0;
    for (let i = 0; i < cells; i++) canopyFrac += this.F.shade[i] > 0.35 ? 1 : 0;
    canopyFrac /= cells;
    const kind = this.biome?.id ?? 'sahel';

    let moss = 0;
    for (const s of this.herbs) {
      if (!s.moss) continue;
      const cv = this.cover.get(s.id);
      let sum = 0;
      for (let i = 0; i < cells; i++) sum += cv[i];
      moss += sum / cells;
    }
    // grasses that need enriched soil: the grazed "mammoth steppe" grasses,
    // as against tussock and moss that hold poor ground on their own
    let steppeGrass = 0;
    for (const s of this.herbs) {
      if (!s.nReq) continue;
      const cv = this.cover.get(s.id);
      let n = 0;
      for (let i = 0; i < cells; i++) if (cv[i] >= 0.04) n++;
      steppeGrass += n / cells;
    }
    let hostTrees = 0;
    for (const t of this.trees) if (t.sp.pestHost && t.size > 0.3) hostTrees++;
    const named = REGION_STATES[kind]?.({ cover, crust, bank, shrubs, perennial, perennialExtent,
      invasive, shadeTolerant, canopyFrac, moss, hostTrees, steppeGrass, matureTrees: this.matureTrees,
      hostTrees0: this.hostTrees0 ??= hostTrees,
      matureHa: this.matureTrees / ((this.F.SIZE * this.F.SIZE) / 10000) });

    if (named) {
      ({ state, note } = named);
    } else if (kind === 'rainforest') {
      if (invasive > 0.3 && canopyFrac < 0.3) {
        state = 'Arrested thicket';
        note = 'Weed holds the gap open. Nothing shade-tolerant can get above it.';
      } else if (canopyFrac >= 0.6 && shadeTolerant >= 15) {
        state = 'Closing canopy';
        note = 'Hardwoods are into the canopy. The gap is closing on its own now.';
      } else if (canopyFrac >= 0.35) {
        state = 'Pioneer regrowth';
        note = 'Fast pioneers have taken the gap. Hardwoods still need the shade.';
      } else {
        state = 'Open gap';
        note = 'Light reaches the floor. Whatever establishes now decides the next century.';
      }
    } else if (kind === 'delta') {
      if (invasive > 0.25) {
        state = 'Nypa-invaded';
        note = 'Invasive palm holds the mudflat. Mangrove cannot recruit under it.';
      } else if (canopyFrac >= 0.35 && this.matureTrees > 40) {
        state = 'Closing mangrove';
        note = 'Mangrove canopy closing. Propagules are recruiting without help.';
      } else if (this.matureTrees > 10) {
        state = 'Recruiting mangrove';
        note = 'Seedlings established and holding. Canopy still open.';
      } else {
        state = 'Bare mudflat';
        note = 'Exposed sediment. Tidal flushing and salinity decide what takes.';
      }
    } else if (cover < 0.06 && crust > 0.6 && bank < 0.08) {
      state = 'Sealed'; note = 'Crusted and seedless. Rain alone will not fix this.';
    } else if (shrubs > perennial * 2.4 && shrubs > 0.12) {
      state = 'Shrub-encroached'; note = 'Unpalatable shrubs hold the ground. Grazing alone entrenches them.';
    // These read extent rather than mean cover, and sit ahead of the absolute
    // cover gate. A 350 mm site cannot physically carry 16% total cover, so an
    // arid site that had been fully restored still reported "Degraded" in every
    // year of play: the headline never moved however well the player managed
    // the range, which left nothing to read the result off.
    } else if (perennialExtent > 0.5 && this.matureTrees > 25) {
      state = 'Recovering woodland'; note = 'Perennial grasses under a building canopy.';
    } else if (perennialExtent > 0.3) {
      state = 'Perennial grassland'; note = 'Deep-rooted grasses established and holding.';
    } else if (cover < 0.16 && perennialExtent < 0.12) {
      state = 'Degraded'; note = 'Thin cover, active erosion, seed bank still present.';
    } else {
      state = 'Annual flush'; note = 'Annual grasses only. Green in the wet, bare by the dry.';
    }

    return { state, note, cover, crust, bank, shrubs, perennial, perennialExtent, invasive, shadeTolerant,
             matureTrees: this.matureTrees, moss, hostTrees, steppeGrass };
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

// ════════════════════════════════════════════════════════════════════════════
//  STATE NAMES FOR THE RUSSIAN SITES
//  What a field ecologist standing on the ground would call it. Thresholds
//  read the same community measures as the original three sites.
// ════════════════════════════════════════════════════════════════════════════
const REGION_STATES = {
  kalmykia: d =>
      d.cover < 0.06 ? { state: 'Open sand', note: 'Bare, moving sand. Nothing is holding the surface.' }
    : d.shrubs > d.perennial * 2.4 && d.shrubs > 0.1 ? { state: 'Wormwood steppe', note: 'Unpalatable wormwood holds the ground the grazed-out grasses lost.' }
    : d.perennialExtent > 0.3 ? { state: 'Feather-grass steppe', note: 'Perennial bunchgrass across the range. This is what the Black Lands were.' }
    : d.perennialExtent > 0.12 ? { state: 'Recovering pasture', note: 'Perennial grass in patches. A dry year or a bigger flock could still undo it.' }
    : { state: 'Grazed-out pasture', note: 'Annuals and bare ground between the sheep tracks.' },
  kuban: d =>
      d.invasive > 0.18 ? { state: 'Ragweed-infested', note: 'Ragweed has the field margins and the fallow. Its pollen reaches the city.' }
    : d.matureTrees > 40 && d.perennialExtent > 0.12 ? { state: 'Field with shelterbelts', note: 'Tree belts and grass strips break the wind and hold the snow on the field.' }
    : d.perennialExtent > 0.15 ? { state: 'Grass margins holding', note: 'Permanent cover on the strips. The open field between still blows.' }
    : d.cover < 0.08 ? { state: 'Bare tilled field', note: 'Black soil open to the wind and the summer storms.' }
    : { state: 'Worked field', note: 'Cropped every year, nothing permanent on it.' },
  meshchera: d =>
      d.moss > 0.1 ? { state: 'Wet mire returning', note: 'Sphagnum is growing again. Peat forms here instead of burning.' }
    : d.invasive > 0.25 ? { state: 'Reed-grass on dry peat', note: 'Wood small-reed on drained peat: a standing fuel load every spring.' }
    : d.matureHa > 8 ? { state: 'Birch on drained peat', note: 'Birch has colonised the old cuttings. Dry peat lies under it.' }
    : d.cover < 0.06 ? { state: 'Burnt peat', note: 'Bare, scorched peat. It can smoulder underground for months.' }
    : { state: 'Drained peat', note: 'The old milled-peat fields, still drained by their ditches.' },
  sochi: d =>
      d.hostTrees0 > 3 && d.hostTrees < d.hostTrees0 * 0.1 ? { state: 'Box forest lost', note: 'The boxwood is gone. The understorey it shaded is open to light and weed.' }
    : d.hostTrees0 > 3 && d.hostTrees < d.hostTrees0 * 0.6 ? { state: 'Box forest dying', note: 'Defoliated box stands grey under the canopy. Each moth generation takes more.' }
    : d.matureHa > 90 ? { state: 'Colchic forest', note: 'Closed broadleaf forest with an evergreen understorey.' }
    : { state: 'Open forest', note: 'Gaps in the canopy, and the box under it exposed.' },
  elbrus: d =>
      d.cover < 0.08 ? { state: 'Bare moraine', note: 'Rock and till the glacier left behind. Colonisers are only starting.' }
    : d.matureTrees > 25 ? { state: 'Treeline advancing', note: 'Pine and birch establishing above where they grew forty years ago.' }
    : d.perennialExtent > 0.3 ? { state: 'Alpine meadow', note: 'Closed turf on the slopes. It holds the soil the moraine would shed.' }
    : d.crust > 0.4 ? { state: 'Eroding pasture', note: 'Trampled turf breaking open on the slopes, and the soil going downhill.' }
    : { state: 'Grazed meadow', note: 'Summer pasture. Thin turf between the sheep paths.' },
  taiga: d =>
      d.hostTrees < d.hostTrees0 * 0.35 && d.matureHa < 90 ? { state: 'Dead stand', note: 'Grey fir and cedar killed by the silk moth. Dry, standing fuel.' }
    : d.hostTrees < d.hostTrees0 * 0.8 ? { state: 'Silk-moth outbreak', note: 'Defoliation spreading through the dark conifers.' }
    : d.matureHa > 120 ? { state: 'Dark taiga', note: 'Fir, spruce and Siberian pine under a closed canopy.' }
    : { state: 'Birch and aspen regrowth', note: 'Broadleaf pioneers in the gaps the conifers left.' },
  kolyma: d =>
      d.steppeGrass > 0.25 ? { state: 'Grassland returning', note: 'Grass over the tundra: the "mammoth steppe" the park is trying to rebuild.' }
    : d.shrubs > d.perennial * 1.5 && d.shrubs > 0.08 ? { state: 'Shrub tundra', note: 'Willow and dwarf birch spreading. They trap snow, and snow keeps the ground warm.' }
    : d.moss > 0.15 ? { state: 'Moss tundra', note: 'Moss and tussocks over the permafrost.' }
    : { state: 'Mixed tundra', note: 'Grass, moss and shrubs in patches.' },
  kola: d =>
      d.cover < 0.1 ? { state: 'Industrial barren', note: 'Bare, poisoned ground around the smelter. Nothing roots in it.' }
    : d.matureTrees > 300 ? { state: 'Pine forest returning', note: 'Pine growing again where emissions fell. Litter metals are still high.' }
    : d.shrubs + d.perennial > 0.15 ? { state: 'Birch-crowberry recovery', note: 'Metal-tolerant grass, crowberry and birch closing over the barren.' }
    : { state: 'Damaged woodland', note: 'Sparse, stunted trees and patchy ground cover.' },
};
