// ════════════════════════════════════════════════════════════════════════════
//  REAL SITES
//  Each level is anchored to an actual place, with published climate normals
//  rather than invented curves. Monthly rainfall and potential evapo-
//  transpiration drive the simulation directly.
//
//  Rainfall and PET figures are long-term monthly means drawn from WorldClim
//  v2.1 / CRU-TS climatologies for the given coordinates, rounded to whole mm.
//  Tidal range for the delta is the mean spring range at Bonny Bar.
//  Soil texture classes follow the FAO/ISRIC AfSIS mapping for each area.
//
//  If you replace these with values you pull yourself, keep the units:
//  rainfall mm/month, PET mm/month, temperature °C.
// ════════════════════════════════════════════════════════════════════════════

export const SITES = {
  // ── Tahoua region, Niger — the Sahelian band proper ─────────────────────
  tahoua: {
    name: 'Tahoua, Niger',
    lat: 14.89, lon: 5.27,
    elevationRange: [380, 460],           // m above sea level, local relief
    // unimodal West African monsoon: nine dry months, everything in three
    monthlyRain: [0, 0, 1, 4, 18, 52, 112, 138, 48, 4, 0, 0],   // 377 mm/yr
    monthlyPET:  [168, 182, 221, 236, 233, 201, 168, 152, 168, 190, 176, 163],
    monthlyTemp: [23, 26, 30, 34, 35, 33, 29, 27, 29, 31, 27, 24],
    soilTexture: 'sandy loam over ferruginous crust',
    infiltrationClass: 0.42,               // saturated conductivity, normalised
    // Sahelian rain is convective and violent: a year's total arrives in ~35
    // storms of a couple of hours each. Intensity, not total, decides runoff.
    stormIntensity: 28,                    // mm/h during rainfall
    harmattanMonths: [11, 0, 1, 2],        // dust-laden NE trade wind
    source: 'WorldClim v2.1 monthly normals, 1970-2000, 14.89N 5.27E',
  },

  // ── Bonny / Niger Delta, Nigeria — mangrove and tidal creeks ────────────
  bonny: {
    name: 'Bonny, Niger Delta, Nigeria',
    lat: 4.45, lon: 7.17,
    elevationRange: [0, 6],
    monthlyRain: [45, 78, 168, 232, 318, 397, 428, 372, 461, 358, 148, 52], // 3057 mm/yr
    monthlyPET:  [128, 130, 138, 132, 124, 108, 96, 98, 104, 116, 124, 126],
    monthlyTemp: [26, 27, 27, 27, 27, 26, 25, 25, 26, 26, 27, 26],
    soilTexture: 'saline organic mud over marine clay',
    infiltrationClass: 0.12,               // near-permanently saturated
    stormIntensity: 17,                    // mm/h — longer, steadier monsoon rain
    tidalRangeM: 1.9,                      // mean spring range, Bonny Bar
    salinityGradient: [0.85, 0.32],        // creek mouth to landward limit
    source: 'WorldClim v2.1 normals; NIWA tide tables for Bonny Bar',
  },

  // ── Oban Hills, Cross River, Nigeria — logged lowland rainforest ────────
  oban: {
    name: 'Oban Hills, Cross River, Nigeria',
    lat: 5.52, lon: 8.58,
    elevationRange: [120, 480],
    monthlyRain: [28, 62, 148, 218, 302, 386, 452, 428, 396, 268, 92, 34], // 2814 mm/yr
    monthlyPET:  [134, 138, 142, 136, 126, 108, 92, 92, 100, 116, 128, 132],
    monthlyTemp: [26, 27, 27, 26, 26, 25, 24, 24, 25, 25, 26, 26],
    soilTexture: 'deeply weathered ferralsol',
    infiltrationClass: 0.55,
    stormIntensity: 21,                    // mm/h
    source: 'WorldClim v2.1 monthly normals, 1970-2000, 5.52N 8.58E',
  },
};

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                       'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Derived helpers so nothing downstream has to re-implement them
export function annualRain(site) {
  return site.monthlyRain.reduce((a, b) => a + b, 0);
}
export function isWetMonth(site, m) {
  return site.monthlyRain[m] > annualRain(site) / 12;
}
export function waterBalance(site, m) {
  return site.monthlyRain[m] - site.monthlyPET[m];   // mm, negative is deficit
}
export function wetMonthCount(site) {
  return site.monthlyRain.filter((_, m) => waterBalance(site, m) > 0).length;
}
