import {diversity} from './diversity.js';
import { clamp, fbm } from './util.js';
import { PlantCommunity } from './plants.js';
import { Grazing } from './herbivores.js';
import { Fire } from './fire.js';
import { Hydrology } from './hydrology.js';
import { SITES, MONTHS, annualRain, isWetMonth } from '../config/sites.js';
import { resolveSite } from '../config/resolveSite.js';
import { Weather } from './weather.js';
import { Pressure } from './pressure.js';
import { ClimateState, Permafrost } from './climate.js';

export const SEC_PER_YEAR = 30;

// Soil water parameters, in millimetres. Defined in soilConstants.js and
// re-exported here so everything that already imports them keeps working.
export { AWC, ROOT_ZONE, TOP_CAP, SUB_CAP } from './soilConstants.js';
import { AWC, ROOT_ZONE, TOP_CAP, SUB_CAP } from './soilConstants.js';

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
    // What is breaking this place, still happening. Without it the model
    // answers "would this recover if everyone left?" — which is yes almost
    // everywhere, and not the question restoration asks. See sim/pressure.js.
    this.pressure = new Pressure(fields, this.plants, this.grazing,
      biome.pressure || { kind: 'grazing', intensity: 0.7, label: 'Grazing pressure' },()=>fields.random());
    {
      const k = this.pressure.kinds;
      // with no livestock on the site, nobody's grievance is about forage
      this.grazing.forageWeight = biome.livestock === 0 ? 0
        : !biome.pressure ? 1
        : k[0] === 'grazing' || k[0] === 'trampling' ? 1
        : k.includes('grazing') || k.includes('trampling') ? 0.6 : 0.3;
    }
    // A caller (main.js) resolves the site once and passes it in, so an
    // authored key and a dropped-pin descriptor arrive here identically. If
    // nothing was passed we resolve biome.site ourselves, keeping older call
    // sites and tests working unchanged.
    this.site = site || resolveSite(biome.site);
    // Where each month's rain comes from: a real recorded series if the site
    // carries one, otherwise the original normals-plus-invented-drought path.
    this.weather = new Weather(this.site, { startOffset: biome.historyStartOffset || 0 });
    // Temperature, snow and the warming trend. Inert for the tropical sites:
    // `cold` is false wherever no month falls below 5 °C, and every branch
    // below that depends on it leaves those levels exactly as they were.
    this.climate = new ClimateState(this.site, biome.scenario || 'today');
    this.cold = this.climate.cold;
    this.permafrost = biome.permafrost && this.cold
      ? new Permafrost(fields, this.plants, this.climate, biome.permafrost) : null;
    this.airT = this.site.monthlyTemp[0];
    this.hydro = new Hydrology(fields, this.site);
    this.annual = annualRain(this.site);
    // The storm multiplier must average exactly one, or the site would not
    // receive its published annual total. Measure it once rather than assume.
    let acc = 0;
    const SAMPLES = 4000;
    for (let k = 0; k < SAMPLES; k++) acc += this.stormFactor(k * 0.37, k % 12);
    this.stormMean = acc / SAMPLES;
    this.rainDelivered = 0;
    // Rain waiting to fall. Each step's share of the month is banked and
    // released as a discrete storm once it amounts to one, which conserves the
    // published total exactly at any step size while still producing dry gaps.
    this.rainBank = 0;
    this.terrainDirty = false;
    this.seasonIdx = 0;
    this.month = 0;
    this.rainNow = 0;
    this.drought = 0;
    this.stats = {
      cover: 0, moist: 0, soil: 0, loss: 0, matureTrees: 0, canopy: 0,
      crust: 0, bank: 0, state: 'Degraded', note: '', consent: 1, stock: 0, wild: 0,
      burning: 0, fuel: 0, drought: 0,
    };
  }

  get trees() { return this.plants.trees; }

  // The invented multi-year drought cycle used where a site has no recorded
  // rainfall series. 0 is a normal year, 1 a total failure of the rains.
  syntheticDrought(year) {
    return clamp(fbm(year * 0.7 + 5, 3.1, 3) * 2.4 - 0.85, 0, 1);
  }

  // A whole year's rain at this site, as the model will deliver it, against
  // the site's normal. The year report reads the year just lived; the
  // seasonal outlook reads the coming one, through a forecast's uncertainty.
  yearRain(year) {
    const real = this.weather.droughtFor(year);
    const ctx = this.weather.contextFor(year);
    const k = real === null ? 1 - this.syntheticDrought(year) * 0.75 : 1;
    // month by month, for the year report's climate diagram
    const months = [], normals = [], temps = [];
    for (let m = 0; m < 12; m++) {
      months.push(this.weather.rainFor(year, m) * k);
      normals.push(this.weather.normals[m]);
      temps.push(this.climate.monthTemp(m, year));
    }
    const mm = months.reduce((a, b) => a + b, 0);
    const normal = ctx ? ctx.normalAnnual : this.annual;
    return {
      mm: Math.round(mm), normal: Math.round(normal),
      ratio: normal > 0 ? mm / normal : 1,
      months, normals, temps,
      calendarYear: ctx ? ctx.calendarYear : (this.cold ? this.climate.calendarYear(year) : null),
    };
  }

  // Instantaneous rain rate, expressed as mm/yr, from the site's monthly mean.
  // Rain does not fall evenly through a month, so the mean is modulated by
  // storm noise: the same total arrives in fewer, harder events.
  stormFactor(t, month) {
    // The multiplier has to stay a smooth, bounded function of time. Rain is
    // delivered as a rate sampled at the frame rate, so a factor that spends
    // most of its time at zero cannot conserve its own integral: the annual
    // total then depends on the step size, and the site over- or under-delivers
    // its published rainfall by a fifth. Storm structure that the player sees
    // is produced where it belongs, in the hydrology, which already resolves
    // each step's rain into a burst at the site's real storm intensity.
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
    // Even a climate with no dry season has a driest month, and that is when
    // people burn. Without this, nothing is ever lit in Borneo.
    {
      const yr = Math.floor(t / SEC_PER_YEAR);
      let lo = Infinity, at = 0;
      for (let m = 0; m < 12; m++) { const r = this.weather.rainFor(yr, m); if (r < lo) { lo = r; at = m; } }
      this.isDriest = month === at;
    }
    this.isHarmattan = (site.harmattanMonths || []).includes(month);
    this.seasonIdx = month;
    const runYear = t / SEC_PER_YEAR;
    let T = null;
    if (this.cold) {
      // In a cold climate the season is set by temperature, not rain: the
      // growing season is the months warm enough to grow, and "dry" means a
      // warm month whose rain falls well short of what the air takes back.
      T = this.climate.tempAt(phase, runYear);
      this.airT = T;
      this.climate.accumulate(T, yearFrac, runYear);
      const growing = T >= 5 && this.climate.swe < 5;
      const monthRain = this.weather.rainFor(Math.floor(runYear), month);
      this.isWet = growing;
      this.isDry = growing && monthRain < this.climate.petMonth(month, runYear) * 0.5;
    }
    const ctx = { month, isWet: this.isWet, isDry: this.isDry, harmattan: this.isHarmattan };
    if (this.cold) {
      ctx.cold = true;
      ctx.T = T;
      ctx.thermal = this.climate.growthMult(T);
      ctx.frozen = T < 0 || this.climate.swe > 5;
      ctx.snow = this.climate.snowCover;
    }

    // Drought. With a real record this is measured: how far below normal the
    // actual year was. Without one it falls back to the original invented
    // multi-year cycle, so authored levels behave exactly as they always have.
    const year = Math.floor(t / SEC_PER_YEAR);
    const realDrought = this.weather.droughtFor(year);
    if (realDrought !== null) {
      this.drought = realDrought;
      this.yearContext = this.weather.contextFor(year);   // e.g. 1984 · 46% of normal
    } else {
      this.drought = this.syntheticDrought(year);
      this.yearContext = null;
    }
    // Historical rainfall already contains the drought — scaling it again would
    // double-count. Only the synthetic path needs the multiplier.
    const droughtFactor = realDrought !== null ? 1 : (1 - this.drought * 0.75);

    const mm = this.monthlyRate(month, phase, t, year) * droughtFactor;
    this.rainNow = mm;
    // snow does not seal a surface; only rain striking bare ground does
    const rainIntensity = this.cold && T < 0.5 ? 0 : clamp(mm / 2400, 0, 1);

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
    // Bank the step's share and release it as a storm once it is worth one. A
    // monthly total delivered every frame is continuous drizzle: it never stops,
    // so a desert wadi never stops running, and no single step ever carries a
    // high-intensity event for the infiltration equation to bite on. Banking
    // conserves the total exactly whatever the step size, which is the thing
    // shaping the rainfall RATE into peaks cannot do — a peaky rate function's
    // integral depends on how often it happens to be sampled.
    if (this.cold) {
      // Below freezing, precipitation is stored as snow and arrives as melt
      // in spring, on ground that has been frozen all winter.
      const liquid = this.climate.stepSnow(mm * yearFrac, T, yearFrac);
      this.rainBank += liquid;
      this.rainNow = yearFrac > 0 ? liquid / yearFrac : 0;
    } else {
      this.rainBank += mm * yearFrac;
    }
    const EVENT_MM = this.site.eventDepth || 11;      // typical storm depth, mm
    let rain_mm = 0;
    if (this.rainBank >= EVENT_MM) { rain_mm = this.rainBank; this.rainBank = 0; }
    this.rainDelivered += rain_mm;
    this.storming = rain_mm > 0;
    const petMonth = this.cold ? this.climate.petMonth(month, runYear) : site.monthlyPET[month];
    const pet_mm = petMonth * 12 * yearFrac * (1 + this.drought * 0.4);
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

    // Blocked ditches hold the water table at the surface. A rewetted peat is
    // wet from below whatever the summer does, which is the entire point:
    // a peat that stays wet cannot burn.
    if (this.anyRewet) {
      for (let i = 0; i < N * N; i++) {
        if (F.rewet[i] < 0.5) continue;
        F.moist[i] = Math.max(F.moist[i], 0.82);
        F.wetness[i] = Math.max(F.wetness[i], 0.65);
        F.subsoil[i] = Math.max(F.subsoil[i], SUB_CAP * 0.9);
        F.topStore[i] = Math.max(F.topStore[i], TOP_CAP * 0.7);
        F.surface[i] = Math.max(F.surface[i], 0.7);
      }
    }
    // A sea is a floor, like a tide, and nothing terrestrial roots in it
    if (this.biome.terrain.sea) {
      const lvl = this.biome.terrain.sea.level;
      for (let i = 0; i < N * N; i++) if (F.h[i] < lvl) { F.water[i] = lvl - F.h[i]; F.wetness[i] = 1; }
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

      // Percolation first, and fast. Water held above the topsoil's own
      // retention drains into the rooting zone within days: a wetting front
      // crosses twenty centimetres of sand in hours. Scaling this by yearFrac
      // made it a 1.6/yr trickle while evaporation below ran at the full
      // monthly rate, so nearly every millimetre that infiltrated left again
      // from the top twenty centimetres and the rooting zone never charged.
      // That single term is why a 400 mm/yr site sat at 6% of capacity through
      // the peak of its own wet season, and why nothing the player did to a
      // dryland site could ever grow perennial grass on it.
      const hold = TOP_CAP * (0.32 + 0.38 * clamp(F.soil[i] / 1.2, 0, 1));
      const perc = Math.max(0, top - hold) * 0.55;
      top -= perc;
      deep = Math.min(cap, deep + perc);

      const shelter = 1 - F.shade[i] * 0.4;
      const et_mm = pet_mm * 0.55 * shelter;
      const fromTop = Math.min(top, et_mm * 0.75 * (0.15 + 0.85 * (top / TOP_CAP)));
      top -= fromTop;
      const fromDeep = Math.min(deep, (et_mm - fromTop) * (0.10 + 0.90 * (deep / cap)));
      deep -= fromDeep;

      // What the rooting zone cannot hold drains below it rather than leaving
      // the model. Sandy soils pass it on readily; a clay-rich profile holds it
      // in the rooting zone where evaporation gets it first.
      const drain = Math.max(0, deep - cap * 0.92) * (0.25 + 0.55 * clamp(1 - F.soil[i] / 1.2, 0, 1));
      deep -= drain;
      let sub = F.subsoil[i] + drain;
      // Slow losses only: deep drainage and capillary rise back into the
      // rooting zone. No bare-soil evaporation reaches this depth.
      const rise = Math.min(sub, (cap - deep) * 0.035 * yearFrac);
      sub -= rise; deep = Math.min(cap, deep + rise);
      sub = Math.max(0, Math.min(SUB_CAP, sub - sub * 0.05 * yearFrac));

      F.subsoil[i] = sub;
      F.topStore[i] = top;
      F.moist[i] = clamp(deep / cap, 0, 1);
    }

    // ── erosion, resisted by roots weighted by rooting depth ─────────────
    // A standing forest protects ground well beyond its crowns: litter, roots
    // and humus under the whole stand. Sites that declare it get that from the
    // local stand density, so clearing the stand still exposes the soil.
    const litter = this.biome.litter ? this.forestFloor(yearFrac) : null;
    const seaLevel = this.biome.terrain.sea ? this.biome.terrain.sea.level : null;
    for (let i = 0; i < N * N; i++) {
      // stream power: discharge times slope, which is what detaches soil
      const q = Math.pow(this.hydro.discharge[i], 0.6) * 3.2;
      const roots = clamp(P.total[i] * 0.6 + F.shade[i] * 0.9 + (litter ? litter[i] : 0), 0, 1);
      if (seaLevel !== null && F.h[i] < seaLevel + 0.5) continue;   // the seabed is not hillslope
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
    // Land use acts last, on the state the year's growth just produced, so
    // the stats the player is shown are what is left after the pressure —
    // which is what they would actually see standing on the ground.
    this.pressure.step(dt, t, {
      consent: this.grazing.consent, fire: this.fire, isDry: this.isDry,
      driest: this.isDriest, t, climate: this.climate, T: T ?? this.airT,
      runYear, scenario: this.climate.scenario.id, drought: this.drought,
    });
    if (this.herdShare > 0) this.herdStep(yearFrac);
    if (this.permafrost) {
      this.permafrost.step(yearFrac, T, runYear);
      if (this.permafrost.dirty) { this.terrainDirty = true; this.permafrost.dirty = false; }
    }

    const cells = N * N;

    // Soil loss, in tonnes per hectare per year, which is the unit the whole
    // field uses and the unit the objective is written in.
    //
    //   `loss` above is metres of soil removed, summed over every cell, in
    //   THIS step. Divide by the cell count for a mean depth, divide by the
    //   step's share of a year for an annual rate, and multiply by bulk
    //   density (≈1.3 t/m³) times 10,000 m²/ha to get mass per hectare.
    //
    //   It was previously reported as that raw sum times 900, which scaled
    //   with grid resolution — the same site read three times worse at 192²
    //   than at 112² — and overstated the rate by roughly six-fold besides.
    //   An eroding dryland hillslope loses tens of tonnes a hectare, not
    //   hundreds; soil forms at about one.
    const instant = yearFrac > 0 ? (loss / cells) / yearFrac * 13000 : 0;
    // Smoothed over roughly a year, because a single storm step is not a rate
    // and the player should be shown a rate.
    this.lossRate = this.lossRate === undefined
      ? instant
      : this.lossRate + (instant - this.lossRate) * Math.min(1, yearFrac * 1.4);

    const st = P.ecosystemState();
    // a biodiversity index built from what is actually present: how much of
    // the species pool is established, how structured the vegetation is, and
    // whether wild ungulates have come back
    const census=diversity(P);
    const richness=census.rich/(census.pool||1);
    const bio = clamp(richness * 0.45 + st.cover * 0.3 +
                      clamp(sumShade / cells * 2.2, 0, 1) * 0.15 +
                      clamp(this.grazing.wild / 40, 0, 1) * 0.1, 0, 1);
    Object.assign(this.stats, {
      cover: st.cover, crust: st.crust, bank: st.bank, state: st.state, note: st.note,
      perennial: st.perennial, perennialExtent: st.perennialExtent,
      shrubs: st.shrubs, matureTrees: st.matureTrees,
      canopy: sumShade / cells, moist: sumMoist / cells, soil: sumSoil / cells,
      loss: this.lossRate, consent: this.grazing.consent, stock: Math.round(this.grazing.stock),
      wild: Math.round(this.grazing.wild), drought: this.drought,
      // Null in synthetic mode; the real calendar year and its anomaly when the
      // site carries a recorded weather series.
      yearContext: this.yearContext ?? null,
      weatherMode: this.weather.mode,
      burning: this.fire.active, ponded: this.hydro.ponded,
      fencedShare: this.grazing.fencedShare ?? 0,
      invasive: st.invasive ?? 0, shadeTolerant: st.shadeTolerant ?? 0, bio, richness, diversity:census,
      // Cover that is not the invader. A drained peatland at 95% ground cover
      // and 94% alang-alang has not recovered, and an objective written
      // against plain cover would call it restored. This is the number that
      // answers "is the native system coming back", and it is what the
      // site objectives are written against.
      nativeCover: Math.max(0, st.cover - (st.invasive ?? 0)),
      yearsSinceFire: this.yearsSinceFire ?? 0,
      steppeGrass: st.steppeGrass ?? 0, moss: st.moss ?? 0,
      pressureLabel: this.pressure.spec.label,
      pressureRelief: this.pressure.relieved,
      fuel: this.fire.fuel.reduce((a, v, k) => k % 5 ? a : a + v, 0) * 5 / cells,
    });
    if (this.cold) this.climateStats(cells);
  }

  // Cold-climate readouts. Calendar year, air temperature, snow and season
  // length, set against the same site's 1980s climate, so the change is a
  // number the player can see rather than a sentence in a briefing.
  climateStats(cells) {
    const C = this.climate, F = this.F, P = this.plants, st = this.stats;
    const ry = (this.yearStamp ?? 0);
    st.calendarYear = C.calendarYear(ry);
    st.airT = this.airT;
    st.snowDepth = C.snowDepth;
    st.snowCover = C.snowCover;
    st.warming = C.offset(ry);
    st.growingDays = C.last.growingDays ?? C.normalGrowingDays(ry);
    st.growingDays1985 = C.normalGrowingDaysAt ? C.normalGrowingDaysAt(1985) : null;
    let tox = 0;
    if (this.biome.pressure?.kind === 'smelter') {
      for (let i = 0; i < cells; i++) tox += F.salt[i];
      st.toxicity = tox / cells;
      st.emission = this.pressure.emission ?? null;
    }
    if (this.biome.pressure?.pest) {
      const hosts = this.pressure.hostIds;
      let alive = 0;
      if (hosts) for (const t of P.trees) if (hosts.has(t.sp.id) && t.size > 0.3) alive++;
      st.hostTrees = alive;
      st.pest = this.pressure.pestM ?? 0;
      st.generations = this.pressure.generations ?? null;
    }
    if (this.permafrost) Object.assign(st, this.permafrost.stats());
    let rewet = 0, park = 0;
    for (let i = 0; i < cells; i += 3) { rewet += F.rewet[i]; park += F.park[i]; }
    st.rewetShare = rewet * 3 / cells;
    st.herdShare = park * 3 / cells;
  }

  // A reintroduced herd inside its paddock: shrubs and tree seedlings are
  // browsed and broken, moss is trampled, and the grass that replaces them is
  // dunged. The snow they trample is handled in the permafrost model.
  herdStep(yf) {
    const F = this.F, P = this.plants, n = F.N * F.N;
    for (const s of P.herbs) {
      const cv = P.cover.get(s.id);
      const k = s.form === 'shrub' ? 0.9 : s.moss ? 0.7 : 0;
      if (!k) continue;
      for (let i = 0; i < n; i++) if (F.park[i] > 0 && cv[i]) cv[i] = Math.max(0, cv[i] - cv[i] * k * F.park[i] * yf);
    }
    for (let i = 0; i < n; i++) if (F.park[i] > 0)
      P.nitrogen[i] = clamp(P.nitrogen[i] + 0.12 * F.park[i] * yf, 0, 1);
    const trees = P.trees;
    for (let j = trees.length - 1; j >= 0; j--) {
      const t = trees[j];
      if (t.size > 0.35) continue;
      const i = F.idx(Math.round(F.colAt(t.x)), Math.round(F.rowAt(t.z)));
      if (F.park[i] > 0 && this.F.random() < 1.4 * yf) trees.splice(j, 1);
    }
  }

  // Shade averaged over a neighbourhood of about 20 m, scaled by the site's
  // litter weight. Recomputed every few steps; it moves at the pace of trees.
  forestFloor() {
    const F = this.F, N = F.N;
    if (this._floor && (this._floorAge = (this._floorAge ?? 0) + 1) % 12) return this._floor;
    const out = this._floor || (this._floor = new Float32Array(N * N));
    const R = Math.max(1, Math.round(10 / F.CELL)), w = this.biome.litter;
    const tmp = new Float32Array(N * N);
    for (let r = 0; r < N; r++) {
      let acc = 0;
      for (let c = -R; c <= R; c++) acc += F.shade[r * N + Math.min(N - 1, Math.max(0, c))];
      for (let c = 0; c < N; c++) {
        tmp[r * N + c] = acc / (2 * R + 1);
        acc += F.shade[r * N + Math.min(N - 1, c + R + 1)] - F.shade[r * N + Math.max(0, c - R)];
      }
    }
    for (let c = 0; c < N; c++) {
      let acc = 0;
      for (let r = -R; r <= R; r++) acc += tmp[Math.min(N - 1, Math.max(0, r)) * N + c];
      for (let r = 0; r < N; r++) {
        out[r * N + c] = clamp(acc / (2 * R + 1) * 10, 0, 1) * w;
        acc += tmp[Math.min(N - 1, r + R + 1) * N + c] - tmp[Math.max(0, r - R) * N + c];
      }
    }
    return out;
  }
}
