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

import { thornthwaitePET } from '../sim/climate.js';

// Russian stations publish temperature and precipitation but not PET, so it
// is estimated from temperature (Thornthwaite 1948) and floored at 2 mm for
// winter sublimation. The method runs low in hot continental steppe, so the
// southern sites are if anything treated as slightly wetter than they are.
function withPET(site) {
  const pet = thornthwaitePET(site.monthlyTemp, site.lat).map(v => Math.max(2, Math.round(v)));
  return { ...site, monthlyPET: pet, petMethod: 'thornthwaite' };
}

// Observed warming. The national figure is Roshydromet's 1976–2020 trend for
// Russia as a whole (0.51 °C per decade, against 0.18 for the globe); it is
// used wherever a regional figure was not found, and each site says which.
const RUSSIA_TREND = {
  perDecade: 0.51,
  basis: 'Russia-wide mean, 1976–2020',
  source: 'Roshydromet / Institute of Global Climate and Ecology (Semenov)',
};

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

// ════════════════════════════════════════════════════════════════════════════
//  RUSSIA
//  1991–2020 normals from the national network (via pogoda.ru.net and the
//  WMO/JMA normals tables) unless a site says otherwise.
// ════════════════════════════════════════════════════════════════════════════
Object.assign(SITES, {
  // ── Black Lands, Kalmykia — Europe's first anthropogenic desert ──────────
  elista: withPET({
    name: 'Black Lands, Kalmykia',
    station: 'Elista',
    lat: 46.31, lon: 44.26,
    elevationRange: [-10, 150],
    monthlyTemp: [-3.9, -3.3, 2.4, 10.2, 17.0, 22.5, 25.4, 24.5, 17.6, 10.3, 2.3, -2.3],
    monthlyRain: [25, 22, 32, 31, 48, 41, 37, 24, 34, 35, 30, 31],          // 390 mm
    soilTexture: 'light chestnut soil on aeolian sand',
    infiltrationClass: 0.58,
    stormIntensity: 18,
    warming: RUSSIA_TREND,
    source: 'Elista 1991–2020 normals, pogoda.ru.net',
  }),

  // ── Kuban, Krasnodar Krai — the chernozem grain belt ─────────────────────
  krasnodar: withPET({
    name: 'Kuban chernozem, Krasnodar Krai',
    station: 'Krasnodar',
    lat: 45.04, lon: 38.98,
    elevationRange: [20, 60],
    monthlyTemp: [0.8, 1.9, 6.5, 12.4, 17.9, 22.2, 24.9, 24.7, 19.2, 12.9, 6.3, 2.4],
    monthlyRain: [65, 53, 65, 49, 65, 80, 66, 41, 51, 61, 66, 69],          // 731 mm
    soilTexture: 'leached chernozem',
    infiltrationClass: 0.5,
    stormIntensity: 24,
    warming: RUSSIA_TREND,
    source: 'Krasnodar 1991–2020 normals, Pogoda i Klimat',
  }),

  // ── Meshchera lowland, Shatura — drained and burnt peatland ──────────────
  shatura: withPET({
    name: 'Meshchera peatlands, Shatura, Moscow Oblast',
    station: 'Moscow (VDNKh), ~130 km west',
    lat: 55.58, lon: 39.54,
    elevationRange: [118, 132],
    monthlyTemp: [-6.2, -5.9, -0.7, 6.9, 13.6, 17.3, 19.7, 17.6, 11.9, 5.8, -0.5, -4.4],
    monthlyRain: [53, 44, 39, 37, 61, 78, 84, 78, 66, 70, 52, 51],          // 713 mm
    soilTexture: 'drained raised-bog and fen peat over sand',
    infiltrationClass: 0.62,
    stormIntensity: 16,
    warming: RUSSIA_TREND,
    source: 'Moscow VDNKh 1991–2020 normals (Wikipedia "Climate of Moscow"); used for Shatura',
  }),

  // ── Sochi, Black Sea coast — Colchic box forest ──────────────────────────
  sochi: withPET({
    name: 'Black Sea coast, Sochi',
    station: 'Sochi',
    lat: 43.58, lon: 39.72,
    elevationRange: [0, 320],
    monthlyTemp: [6.3, 6.5, 8.6, 12.3, 16.6, 20.9, 23.7, 24.3, 20.5, 16.2, 11.4, 8.3],
    monthlyRain: [177, 134, 133, 109, 107, 95, 120, 106, 140, 177, 175, 178], // 1651 mm
    soilTexture: 'brown forest soil on flysch',
    infiltrationClass: 0.45,
    stormIntensity: 30,
    warming: RUSSIA_TREND,
    source: 'Sochi 1991–2020 normals, pogoda.ru.net',
  }),

  // ── Baksan valley under Elbrus — glacier forefield and summer pasture ────
  terskol: withPET({
    name: 'Baksan valley below Elbrus',
    station: 'Terskol area (gridded estimate)',
    lat: 43.26, lon: 42.51,
    elevationRange: [2100, 2700],
    monthlyTemp: [-12, -10, -6, -1.5, 2.5, 8, 11, 12, 6.5, 0.5, -5, -10],
    monthlyRain: [92, 85, 115, 112, 145, 149, 151, 98, 100, 107, 80, 96],    // 1330 mm
    soilTexture: 'moraine till and thin mountain-meadow soil',
    infiltrationClass: 0.5,
    stormIntensity: 15,
    // Kutuzov et al. 2019 report summer warming of 0.5–0.7 °C over thirty
    // years at the glaciers, which is about 0.2 °C a decade — below the
    // national rate. Summer is what melts ice, so it is the rate used.
    warming: { perDecade: 0.2, basis: 'summer warming at the Elbrus glaciers, ~1987–2017',
               source: 'Kutuzov et al. 2019, Front. Earth Sci. 7:153' },
    source: 'Approximate: 10-year gridded averages for Terskol (airpult.com). Replace with Roshydromet Terskol station normals.',
    approximate: true,
  }),

  // ── Yenisei taiga, Krasnoyarsk Krai — the Siberian silk moth ─────────────
  krasnoyarsk: withPET({
    name: 'Yenisei taiga, Krasnoyarsk Krai',
    station: 'Krasnoyarsk',
    lat: 56.01, lon: 92.85,
    elevationRange: [150, 420],
    monthlyTemp: [-15.4, -11.9, -4.4, 4.0, 10.9, 17.3, 19.5, 16.7, 9.8, 2.7, -7.2, -13.1],
    monthlyRain: [17, 15, 19, 29, 48, 65, 70, 76, 55, 42, 39, 31],           // 506 mm
    soilTexture: 'podzolic soil under conifer litter',
    infiltrationClass: 0.6,
    stormIntensity: 14,
    warming: RUSSIA_TREND,
    source: 'Krasnoyarsk WMO 1991–2020 normals (means from published highs and lows)',
  }),

  // ── Kolyma lowland, Chersky — permafrost and Pleistocene Park ────────────
  chersky: withPET({
    name: 'Kolyma lowland, Chersky, Yakutia',
    station: 'Cherskiy',
    lat: 68.75, lon: 161.28,
    elevationRange: [5, 40],
    monthlyTemp: [-32.0, -30.6, -22.0, -12.1, 1.1, 11.0, 13.3, 10.3, 3.8, -8.3, -20.9, -29.7],
    // Monthly totals from the Wikipedia station table, which gives them in
    // inches only (16.3 in/yr). Treat as approximate.
    monthlyRain: [23, 13, 13, 18, 25, 51, 61, 71, 56, 41, 25, 18],           // ~415 mm
    soilTexture: 'ice-rich yedoma silt under moss and tussock',
    infiltrationClass: 0.35,
    stormIntensity: 8,
    // Roshydromet's Arctic review gives 0.7 °C a decade for the Siberian
    // sector of the Russian Arctic, 1976–2024.
    warming: { perDecade: 0.7, basis: 'Siberian sector of the Russian Arctic, 1976–2024',
               source: 'Roshydromet Arctic climate review, via Interfax (2025)' },
    source: 'Temperature: JMA world normals, station 25123. Precipitation: approximate.',
    approximate: true,
  }),

  // ── Monchegorsk, Kola Peninsula — smelter barrens ────────────────────────
  monchegorsk: withPET({
    name: 'Monchegorsk, Kola Peninsula',
    station: 'Monchegorsk',
    lat: 67.94, lon: 32.93,
    elevationRange: [130, 320],
    // January, July and the annual figures are the published 1991–2020
    // values (mean +0.63 °C, 507 mm, July wettest at 69.5 mm); the months in
    // between are interpolated to match them.
    monthlyTemp: [-11.4, -10.8, -6.5, -0.5, 5.0, 11.0, 14.5, 12.0, 6.8, 1.0, -5.0, -8.8],
    monthlyRain: [30, 25, 26, 26, 35, 55, 70, 60, 56, 52, 38, 34],           // 507 mm
    soilTexture: 'Al-Fe-humus podzol on glacial till, metal-contaminated',
    infiltrationClass: 0.55,
    stormIntensity: 10,
    warming: RUSSIA_TREND,
    source: '1991–2020 summary values from Forests 17(1):147 (2026); intermediate months interpolated',
    approximate: true,
  }),
});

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
