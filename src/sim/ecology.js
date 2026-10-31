import { clamp, fbm } from './util.js';
import { PlantCommunity } from './plants.js';
import { Grazing } from './herbivores.js';
import { Fire } from './fire.js';
import { Hydrology } from './hydrology.js';
import { SITES, MONTHS, annualRain, isWetMonth } from '../config/sites.js';
import { resolveSite } from '../config/resolveSite.js';
import { Weather } from './weather.js';

export const SEC_PER_YEAR = 30;

// Soil water parameters, in millimetres
export const AWC = 90;          // plant-available water per metre of soil
export const ROOT_ZONE = 0.6;   // effective rooting depth for the store, m
export const TOP_CAP = 18;      // topsoil store: what a germinating seed feels

// ════════════════════════════════════════════════════════════════════════════
//  ORCHESTRATOR
//  Hydrology and erosion live here. Vegetation is delegated to the trait-based
//  plant community, and offtake to the herbivore agents. This file no longer
//  knows what a "pioneer" is, because nothing does.
// ════════════════════════════════════════════════════════════════════════════

export class Ecology {
  constructor(fields, biome, species, site) {
    this.F = fields;
    this.biome = biome;
    this.plants = new PlantCommunity(fields, species, biome);
    this.grazing = new Grazing(fields, this.plants);
    this.fire = new Fire(fields, this.plants);
    // A caller (main.js) resolves the site once and passes it in, so an
    // authored key and a dropped-pin descriptor arrive here identically. If
    // nothing was passed we resolve biome.site ourselves, keeping older call
    // sites and tests working unchanged.
    this.site = site || resolveSite(biome.site);
    // Where each month's rain comes from: a real recorded series if the site
    // carries one, otherwise the original normals-plus-invented-drought path.
    this.weather = new Weather(this.site, { startOffset: biome.historyStartOffset || 0 });
    this.hydro = new Hydrology(fields, this.site);
    this.annual = annualRain(this.site);
    // The storm multiplier must average exactly one, or the site would not
    // receive its published annual total. Measure it once rather than assume.
    let acc = 0;
    const SAMPLES = 4000;
    for (let k = 0; k < SAMPLES; k++) acc += this.stormFactor(k * 0.37, k % 12);
    this.stormMean = acc / SAMPLES;
    this.rainDelivered = 0;
    this.terrainDirty = false;
    this.seasonIdx = 0;
    this.rainNow = 0;
    this.drought = 0;
    this.stats = {
      cover: 0, moist: 0, soil: 0, loss: 0, matureTrees: 0, canopy: 0,
      crust: 0, bank: 0, state: 'Degraded', note: '', consent: 1, stock: 0, wild: 0,
      burning: 0, fuel: 0, drought: 0,
    };
  }

  get trees() { return this.plants.trees; }

  // Instantaneous rain rate, expressed as mm/yr, from the site's monthly mean.
  // Rain does not fall evenly through a month, so the mean is modulated by
  // storm noise: the same total arrives in fewer, harder events.
  stormFactor(t, month) {
    return 0.25 + Math.pow(Math.max(0, fbm(t * 1.7, month * 3.3, 3)), 1.6) * 3.1;
  }

  monthlyRate(month, within, t, runYear = 0) {
    // In historical mode this is the rainfall that actually fell that month at
    // this coordinate; in synthetic mode it is the long-term normal, exactly as
    // before. Storm noise still redistributes the total within the month.
    const monthMM = this.weather.rainFor(runYear, month);
    const mean = monthMM * 12;
    return mean * this.stormFactor(t, month) / this.stormMean;
  }

  step(dt, t) {
    const F = this.F, N = F.N, C = this.biome.climate, P = this.plants;
    const yearFrac = dt / SEC_PER_YEAR;
    const phase = (t / SEC_PER_YEAR) % 1;
    const month = Math.floor(phase * 12) % 12;
    const site = this.site;
    this.month = month;
    this.monthName = MONTHS[month];
    this.isWet = isWetMonth(site, month);
    this.isDry = this.weather.rainFor(Math.floor(t / SEC_PER_YEAR), month) < this.annual / 24;
    this.isHarmattan = (site.harmattanMonths || []).includes(month);
    this.seasonIdx = month;
    const ctx = { month, isWet: this.isWet, isDry: this.isDry, harmattan: this.isHarmattan };

    // Drought. With a real record this is measured: how far below normal the
    // actual year was. Without one it falls back to the original invented
    // multi-year cycle, so authored levels behave exactly as they always have.
    const year = Math.floor(t / SEC_PER_YEAR);
    const realDrought = this.weather.droughtFor(year);
    if (realDrought !== null) {
      this.drought = realDrought;
      this.yearContext = this.weather.contextFor(year);   // e.g. 1984 · 46% of normal
    } else {
      this.drought = clamp(fbm(year * 0.7 + 5, 3.1, 3) * 2.4 - 0.85, 0, 1);
      this.yearContext = null;
    }
    // Historical rainfall already contains the drought — scaling it again would
    // double-count. Only the synthetic path needs the multiplier.
    const droughtFactor = realDrought !== null ? 1 : (1 - this.drought * 0.75);

    const mm = this.monthlyRate(month, phase, t, year) * droughtFactor;
    this.rainNow = mm;
    const rainIntensity = clamp(mm / 2400, 0, 1);

    // Tidal sites are flooded twice a day: water is a floor, not an event.
    // This has to be applied AFTER the hydrology step, which writes F.water
    // from its own depth calculation and would otherwise erase the tide.
    const tidal = this.biome.terrain.tidal;
    this.tideLevel = tidal
      ? tidal.meanLevel + Math.sin(t * 1.9) * tidal.range * 0.5
      : null;

    let sumMoist = 0, sumSoil = 0, sumShade = 0, loss = 0;

    // ── soil water balance, in millimetres ────────────────────────────────
    // moist is the fraction of available water capacity that is full, where
    // capacity is the soil depth times its available water content. Rain that
    // cannot infiltrate becomes runoff; what infiltrates is drawn down by
    // evapotranspiration at a rate limited by how much is left.
    // 90 mm of plant-available water per metre of soil, over an effective
    // rooting zone rather than the whole profile
    // ── infiltration and routing ──────────────────────────────────────────
    // Green-Ampt infiltration, steady-state D8 routing, Manning normal depth
    // and depression storage all live in Hydrology. What comes back is how
    // much water entered the soil in each cell, and how deep the water on the
    // surface is — which persists, rather than blinking on and off.
    const rain_mm = mm * yearFrac;
    this.rainDelivered += rain_mm;
    const pet_mm = site.monthlyPET[month] * 12 * yearFrac * (1 + this.drought * 0.4);
    this.hydro.step(yearFrac, rain_mm, pet_mm, P);

    if (this.tideLevel !== null) {
      const level = this.tideLevel;
      for (let i = 0; i < N * N; i++) {
        if (F.h[i] < level) {
          F.water[i] = Math.max(F.water[i], level - F.h[i]);
          F.wetness[i] = 1;
          F.moist[i] = 1;
          F.surface[i] = 1;
          F.topStore[i] = TOP_CAP;
        }
      }
    }

    // ── soil water accounting, in millimetres ─────────────────────────────
    // Two stores, because they do different jobs. A storm wets the top twenty
    // centimetres, which is what a seed responds to; established plants draw
    // on the rooting zone below, which fills slowly and lasts.
    for (let i = 0; i < N * N; i++) {
      const cap = Math.max(10, Math.min(F.soil[i], ROOT_ZONE) * AWC);
      let deep = F.moist[i] * cap;
      let top = F.topStore[i];

      top += F.infiltrated[i];
      const overflow = Math.max(0, top - TOP_CAP);
      top -= overflow;
      deep = Math.min(cap, deep + overflow);
      // Germination responds to the wetting event, not to what is left at the
      // end of a step: in this climate the surface is dry again within days.
      F.surface[i] = clamp(top / TOP_CAP, 0, 1);

      const shelter = 1 - F.shade[i] * 0.4;
      const et_mm = pet_mm * 0.55 * shelter;
      const fromTop = Math.min(top, et_mm * 0.75 * (0.15 + 0.85 * (top / TOP_CAP)));
      top -= fromTop;
      const fromDeep = Math.min(deep, (et_mm - fromTop) * (0.10 + 0.90 * (deep / cap)));
      deep -= fromDeep;

      const perc = Math.min(top, top * 1.6 * yearFrac);
      top -= perc;
      deep = Math.min(cap, deep + perc);

      F.topStore[i] = top;
      F.moist[i] = clamp(deep / cap, 0, 1);
    }

    // ── erosion, resisted by roots weighted by rooting depth ─────────────
    for (let i = 0; i < N * N; i++) {
      // stream power: discharge times slope, which is what detaches soil
      const q = Math.pow(this.hydro.discharge[i], 0.6) * 3.2;
      const roots = clamp(P.total[i] * 0.6 + F.shade[i] * 0.9, 0, 1);
      const strip = Math.min(q * F.slope[i] * (1 - roots) * 1.1, 0.004) * yearFrac;
      if (strip > 0.00002) {
        const taken = Math.min(F.soil[i], strip);
        F.soil[i] -= taken; F.h[i] -= taken * 0.5; loss += taken;
        const d = F.down[i];
        if (d >= 0) {
          const dep = taken * 0.45 * (1 - clamp(F.slope[d] * 3, 0, 0.9));
          F.soil[d] += dep; F.h[d] += dep * 0.5;
        }
        this.terrainDirty = true;
      }
      F.soil[i] = clamp(F.soil[i] + (P.total[i] * 0.005 + F.shade[i] * 0.012) * yearFrac, 0, 1.8);
    }

    P.step(dt, yearFrac, ctx, F, rainIntensity);
    this.grazing.step(dt, yearFrac, ctx);
    this.fire.step(dt, yearFrac, ctx, this.drought);
    this.yearStamp = year;
    this.yearsSinceFire = this.fire.active > 0 ? 0 : (this.yearsSinceFire ?? 0) + yearFrac;

    for (let i = 0; i < N * N; i++) {
      sumMoist += F.moist[i]; sumSoil += F.soil[i]; sumShade += F.shade[i];
    }
    const cells = N * N;
    const st = P.ecosystemState();
    // a biodiversity index built from what is actually present: how much of
    // the species pool is established, how structured the vegetation is, and
    // whether wild ungulates have come back
    let present = 0;
    for (const s of P.herbs) {
      const cv = P.cover.get(s.id);
      let sum = 0;
      for (let i = 0; i < cells; i += 4) sum += cv[i];
      if ((sum * 4) / cells > 0.01) present++;
    }
    const treeSpecies = new Set(P.trees.filter(t => t.size > 0.3).map(t => t.sp.id)).size;
    const richness = (present + treeSpecies) / (P.species.length || 1);
    const bio = clamp(richness * 0.45 + st.cover * 0.3 +
                      clamp(sumShade / cells * 2.2, 0, 1) * 0.15 +
                      clamp(this.grazing.wild / 40, 0, 1) * 0.1, 0, 1);
    Object.assign(this.stats, {
      cover: st.cover, crust: st.crust, bank: st.bank, state: st.state, note: st.note,
      perennial: st.perennial, shrubs: st.shrubs, matureTrees: st.matureTrees,
      canopy: sumShade / cells, moist: sumMoist / cells, soil: sumSoil / cells,
      loss: loss * 900, consent: this.grazing.consent, stock: Math.round(this.grazing.stock),
      wild: Math.round(this.grazing.wild), drought: this.drought,
      // Null in synthetic mode; the real calendar year and its anomaly when the
      // site carries a recorded weather series.
      yearContext: this.yearContext ?? null,
      weatherMode: this.weather.mode,
      burning: this.fire.active, ponded: this.hydro.ponded,
      fencedShare: this.grazing.fencedShare ?? 0,
      invasive: st.invasive ?? 0, shadeTolerant: st.shadeTolerant ?? 0, bio, richness,
      yearsSinceFire: this.yearsSinceFire ?? 0,
      fuel: this.fire.fuel.reduce((a, v, k) => k % 5 ? a : a + v, 0) * 5 / cells,
    });
  }
}
