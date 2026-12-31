// ════════════════════════════════════════════════════════════════════════════
//  CLIMATE: TEMPERATURE, SNOW, SEASON LENGTH AND A WARMING TREND
//
//  The tropical levels never needed winter. Every Russian site does: in
//  Chersky the ground is frozen eight months of the year, in Kalmykia the
//  steppe is green for barely five, and what changed most over the last
//  forty years in all of them is temperature, not rainfall.
//
//  So a site may carry a warming trend (°C per decade, observed), and a level
//  may be played from three starting points:
//
//    past    1985   most of the observed warming has not happened yet
//    today   2025   the climate as it is now
//    future  2050   the observed trend simply carried forward
//
//  In every case the trend keeps running through the years you play, so a
//  run that starts in 1985 lives through the warming that actually occurred.
//  "future" is a straight-line continuation of what has been measured, NOT a
//  climate-model projection; the interface says so wherever it is offered.
//
//  Everything here is switched on only for sites with a cold season
//  (a month below 5 °C). The tropical levels are untouched.
// ════════════════════════════════════════════════════════════════════════════

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Monthly normals in sites.js are 1991–2020 means, so they describe ~2005.
export const NORMALS_MID = 2005;

export const SCENARIOS = {
  past:   { id: 'past',   label: '1980s', year: 1985,
            note: 'Before most of the warming that has since been measured.' },
  today:  { id: 'today',  label: 'Today', year: 2025,
            note: 'The climate as it is now, with the trend still running.' },
  future: { id: 'future', label: '2050',  year: 2050,
            note: 'The measured trend carried forward in a straight line — not a climate-model projection.' },
};
export const SCENARIO_ORDER = ['past', 'today', 'future'];

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MID_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];

// Mean daylight hours at mid-month. Clamped at the poles, where the sun does
// not set (or rise) for weeks, so acos never sees an argument outside ±1.
export function daylength(lat, month) {
  const phi = lat * Math.PI / 180;
  const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + MID_DOY[month]) / 365);
  const x = clamp(-Math.tan(phi) * Math.tan(decl), -1, 1);
  return 24 * Math.acos(x) / Math.PI;
}

// Thornthwaite's heat index, from the monthly normals. Held fixed at the
// site's own normals, so a warmer year raises evaporative demand rather than
// renormalising it away.
export function heatIndex(temps) {
  return temps.reduce((a, t) => a + (t > 0 ? Math.pow(t / 5, 1.514) : 0), 0);
}

// Thornthwaite (1948) potential evapotranspiration, mm/month. It is a
// temperature method and it underestimates demand in hot dry continental
// steppe; it is used here because the only inputs it needs are the ones every
// Russian station publishes, and because it is what responds to warming.
export function thornthwaitePET(temps, lat, I = heatIndex(temps)) {
  const a = 6.75e-7 * I ** 3 - 7.71e-5 * I ** 2 + 1.792e-2 * I + 0.49239;
  return temps.map((t, m) => {
    // Daylight is capped at 16 h. Uncapped, the polar day multiplies an
    // already temperature-driven estimate by two and puts July evaporation
    // in the Arctic above that of the Kuban; this is a known failing of the
    // method north of about 60°, and the cap is the usual crude remedy.
    const k = (Math.min(16, daylength(lat, m)) / 12) * (DAYS[m] / 30);
    if (t <= 0) return 0;
    if (t > 26.5) return Math.max(0, (-415.85 + 32.24 * t - 0.43 * t * t)) * k;
    return 16 * k * Math.pow((10 * t) / Math.max(I, 1e-3), a);
  });
}

// Growth responds to warmth between about 3 °C (nothing) and 15 °C (fully
// active). Frozen ground grows nothing at all.
export function thermalActivity(T) {
  return clamp((T - 3) / 12, 0, 1);
}

// Degree-day snowmelt. 3.5 mm of water per °C per day is the middle of the
// published range for open ground.
const DDF = 3.5;
const SNOW_DENSITY = 280;           // kg/m³, settled seasonal snowpack

export class ClimateState {
  constructor(site, scenarioId = 'today') {
    this.site = site;
    this.scenario = SCENARIOS[scenarioId] || SCENARIOS.today;
    // "cold" switches the seasonal model on: any site with a real winter, and
    // any site that carries a measured warming trend (Sochi has no winter to
    // speak of, but its warming is the story). The tropical sites have
    // neither, and run exactly as before.
    this.cold = Math.min(...site.monthlyTemp) < 5 || !!site.warming;
    this.trend = site.warming?.perDecade ?? 0;
    this.I = heatIndex(site.monthlyTemp);
    this.basePET = site.monthlyPET.slice();
    this.thPET0 = thornthwaitePET(site.monthlyTemp, site.lat, this.I);
    // Mean activity over the year under the 1991–2020 normals. Growth is
    // expressed relative to it, so a species grows at its nominal rate in the
    // site's normal climate and faster or slower as the season lengthens or
    // shortens. That is the whole of the "longer growing season" effect.
    this.G0 = Math.max(0.05,
      site.monthlyTemp.reduce((a, t) => a + thermalActivity(t), 0) / 12);
    this.swe = 0;                     // snow water equivalent on the ground, mm
    this.gdd5 = 0; this.gdd10 = 0;    // accumulating this year
    this.last = { gdd5: null, gdd10: null, growingDays: null, maxSwe: 0, year: -1 };
    this.growingDays = 0;
    this.maxSwe = 0;
    this.year = 0;
    if (this.cold) this.spinUpSnow();
  }

  // Calendar year at a point in the run
  calendarYear(runYear) { return this.scenario.year + Math.floor(runYear); }

  // Warming relative to the 1991–2020 normals, at a point in the run
  offset(runYear) {
    return this.trend * ((this.scenario.year - NORMALS_MID) + runYear) / 10;
  }

  // Air temperature, interpolated between monthly means so snowmelt and the
  // onset of growth move smoothly rather than in twelve steps
  tempAt(phase, runYear) {
    const T = this.site.monthlyTemp;
    const x = phase * 12 - 0.5;
    const m0 = ((Math.floor(x) % 12) + 12) % 12, m1 = (m0 + 1) % 12;
    const f = x - Math.floor(x);
    return T[m0] + (T[m1] - T[m0]) * f + this.offset(runYear);
  }

  monthTemp(month, runYear) { return this.site.monthlyTemp[month] + this.offset(runYear); }

  // Evaporative demand for a month this year. Sites that publish PET keep it
  // and scale it by how much more Thornthwaite says the warming adds; sites
  // that do not (all the Russian ones) use Thornthwaite outright.
  petMonth(month, runYear) {
    const dT = this.offset(runYear);
    if (!this.cold && Math.abs(dT) < 1e-6) return this.basePET[month];
    const temps = this.site.monthlyTemp.map(t => t + dT);
    const th = thornthwaitePET(temps, this.site.lat, this.I)[month];
    if (this.site.petMethod === 'thornthwaite') return Math.max(2, th);
    const ref = this.thPET0[month];
    return ref > 1 ? this.basePET[month] * (th / ref) : Math.max(this.basePET[month], th);
  }

  growthMult(T) { return thermalActivity(T) / this.G0; }

  // Precipitation in, liquid water out. Below freezing it accumulates as
  // snow; above, the pack melts at the degree-day rate and that melt arrives
  // as water on ground that may still be frozen underneath.
  stepSnow(precip_mm, T, yearFrac) {
    let liquid = 0;
    if (T < 0.5) this.swe += precip_mm;
    else liquid += precip_mm;
    if (T > 0 && this.swe > 0) {
      const melt = Math.min(this.swe, DDF * T * yearFrac * 365);
      this.swe -= melt;
      liquid += melt;
    }
    if (this.swe > this.maxSwe) this.maxSwe = this.swe;
    return liquid;
  }

  get snowDepth() { return this.swe / SNOW_DENSITY; }            // m
  get snowCover() { return clamp(this.swe / 25, 0, 1); }         // fraction of ground

  // Seasonal counters, rolled over at each new year
  accumulate(T, yearFrac, runYear) {
    const y = Math.floor(runYear);
    if (y !== this.year) {
      this.last = { gdd5: this.gdd5, gdd10: this.gdd10, growingDays: this.growingDays,
                    maxSwe: this.maxSwe, year: this.year };
      this.gdd5 = 0; this.gdd10 = 0; this.growingDays = 0; this.maxSwe = this.swe;
      this.year = y;
    }
    const days = yearFrac * 365;
    if (T > 5) { this.gdd5 += (T - 5) * days; this.growingDays += days; }
    if (T > 10) this.gdd10 += (T - 10) * days;
  }

  // Degree-days in a normal year at a given warming, without running a year.
  // Used for the arrival brief and as the pest model's first-year estimate.
  normalGDD(base, runYear = 0) {
    return this.site.monthlyTemp.reduce((a, t, m) =>
      a + Math.max(0, t + this.offset(runYear) - base) * DAYS[m], 0);
  }
  // the same, for an arbitrary calendar year (e.g. "1985" in a run set today)
  offsetAtYear(cal) { return this.trend * (cal - NORMALS_MID) / 10; }
  // Days above 5 °C in a normal year, counted day by day on the same
  // interpolated curve the simulation runs on, so a degree of warming shows
  // up as days rather than vanishing inside whole months.
  daysAbove(base, dT) {
    let n = 0;
    for (let d = 0; d < 365; d++) {
      const T = this.tempAt((d + 0.5) / 365, 0) - this.offset(0) + dT;
      if (T > base) n++;
    }
    return n;
  }
  normalGrowingDaysAt(cal) { return this.daysAbove(5, this.offsetAtYear(cal)); }
  normalGrowingDays(runYear = 0) { return this.daysAbove(5, this.offset(runYear)); }

  // Two simulated years of the monthly cycle, so a level that starts in
  // winter arrives under the snowpack it should have.
  spinUpSnow() {
    const precip = this.site.monthlyRain;
    for (let k = 0; k < 24; k++) {
      const m = k % 12;
      const T = this.monthTemp(m, 0);
      this.stepSnow(precip[m], T, 1 / 12);
    }
  }
}

// ════════════════════════════════════════════════════════════════════════════
//  PERMAFROST
//
//  The ground under Chersky is frozen to hundreds of metres; only the top
//  half-metre or so — the active layer — thaws each summer. Whether it stays
//  frozen is set by the surface energy balance, and the two things a person
//  can change about that are the snow and the vegetation:
//
//    snow insulates. A deep soft pack keeps the ground far warmer than the
//    −30 °C air above it. Packed snow insulates far less.
//    shrubs trap snow and shade; grass and trampled ground do neither.
//
//  This is the mechanism behind Pleistocene Park: dense herds trample the
//  snow and keep shrubs down, and the ground beneath them is measured colder
//  (Beer et al. 2020, Sci. Rep. 10:4170, report snow depth halved and soil
//  about 1.9 °C colder at 90 cm). The model uses n-factors — the ratio of
//  ground-surface to air degree-days — which is the standard engineering
//  treatment of exactly this problem.
// ════════════════════════════════════════════════════════════════════════════

export class Permafrost {
  constructor(fields, plants, climate, spec = {}) {
    this.F = fields; this.P = plants; this.C = climate;
    const n = fields.N * fields.N;
    this.groundT = new Float32Array(n);     // mean annual ground-surface temp, °C
    this.alt = new Float32Array(n);         // active layer thickness, m
    this.fdd = new Float32Array(n);         // this year's surface freezing °C·days
    this.tdd = new Float32Array(n);         // this year's surface thawing °C·days
    this.iceRich = spec.iceRich ?? 0.8;     // yedoma: ground ice that subsides when it melts
    this.year = 0;
    this.subsided = 0;                      // m, cumulative mean
    // Start from the site's own equilibrium under the normals at this
    // scenario's start, with a little texture from microrelief.
    const base = this.equilibrium(0);
    for (let i = 0; i < n; i++) {
      const v = (fields.moist[i] - 0.2) * 1.2;          // wet ground holds more heat
      this.groundT[i] = base.T + v;
      this.alt[i] = base.alt;
    }
  }

  // n-factors for one cell. Winter: snow depth, trapped by shrubs, packed by
  // herds. Summer: shade and moss keep the surface cooler than the air.
  nFactors(i, snowDepth) {
    const F = this.F, P = this.P;
    let shrub = 0, moss = 0;
    for (const s of P.herbs) {
      const c = P.cover.get(s.id)[i];
      if (s.form === 'shrub') shrub += c;
      if (s.moss) moss += c;
    }
    const park = F.park ? F.park[i] : 0;
    const depth = snowDepth * (1 + 0.6 * clamp(shrub, 0, 1)) * (1 - 0.5 * park);
    const nf = 1 / (1 + 1.6 * depth);
    const nt = clamp(0.95 - 0.25 * F.shade[i] - 0.2 * clamp(moss, 0, 1) - 0.1 * clamp(shrub, 0, 1), 0.5, 1);
    return { nf, nt };
  }

  // Site-level steady state for a normal year, used to initialise the field
  equilibrium(runYear) {
    let fdd = 0, tdd = 0, swe = this.C.swe;
    const precip = this.C.site.monthlyRain;
    for (let m = 0; m < 12; m++) {
      const T = this.C.monthTemp(m, runYear);
      if (T < 0.5) swe += precip[m];
      if (T > 0) swe = Math.max(0, swe - 3.5 * T * 30);
      const depth = swe / 280;
      const nf = 1 / (1 + 1.6 * depth * 1.2);
      if (T < 0) fdd += T * nf * 30.4; else tdd += T * 0.82 * 30.4;
    }
    return { T: (fdd + tdd) / 365, alt: Math.min(3, 0.016 * Math.sqrt(Math.max(0, tdd))) };
  }

  step(yearFrac, T, runYear) {
    const F = this.F, n = F.N * F.N;
    const y = Math.floor(runYear);
    if (y !== this.year) { this.rollYear(); this.year = y; }
    const days = yearFrac * 365;
    const depth = this.C.snowDepth;
    // a coarse stride keeps the per-step cost negligible; every cell is
    // visited within a few steps and the counters are annual sums anyway
    for (let i = 0; i < n; i++) {
      const { nf, nt } = this.nFactors(i, depth);
      if (T < 0) this.fdd[i] += T * nf * days;
      else this.tdd[i] += T * nt * days;
    }
  }

  // The year's surface degree-days become next year's ground temperature,
  // with the thermal lag a few metres of frozen ground actually has.
  rollYear() {
    const F = this.F, n = F.N * F.N;
    let thawing = 0;
    for (let i = 0; i < n; i++) {
      if (this.fdd[i] === 0 && this.tdd[i] === 0) continue;
      const Tg = (this.fdd[i] + this.tdd[i]) / 365;
      this.groundT[i] += (Tg - this.groundT[i]) * 0.35;
      this.alt[i] = Math.min(3, 0.016 * Math.sqrt(Math.max(0, this.tdd[i])));
      // Ice-rich ground near 0 °C starts to melt out from below the active
      // layer, and the surface drops into the space the ice occupied. This
      // is thermokarst, and the hollows it leaves fill with water.
      if (this.groundT[i] > -1.2) {
        const drop = (this.groundT[i] + 1.2) * 0.05 * this.iceRich;
        F.h[i] -= drop; F.soil[i] = Math.max(0.02, F.soil[i] - drop * 0.2);
        thawing += drop;
      }
      this.fdd[i] = 0; this.tdd[i] = 0;
    }
    this.subsided += thawing / n;
    this.dirty = thawing > 0;
  }

  stats() {
    const n = this.groundT.length;
    let T = 0, alt = 0, risk = 0;
    for (let i = 0; i < n; i++) {
      T += this.groundT[i]; alt += this.alt[i];
      if (this.groundT[i] > -1.5) risk++;
    }
    return { permafrostT: T / n, activeLayer: alt / n, thawRisk: risk / n, subsided: this.subsided };
  }
}
