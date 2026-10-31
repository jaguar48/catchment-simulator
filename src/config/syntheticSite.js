// ════════════════════════════════════════════════════════════════════════════
//  SYNTHETIC SITE DESCRIPTOR
//  A stand-in for real Earth data while the pipeline is being built. Given a
//  coordinate it invents a *plausible* descriptor in the exact shape that
//  resolveSite validates and the simulation consumes.
//
//  This is deliberately the ONLY place the fake data lives. When the Earth
//  Engine Colab is ready it produces the identical shape, the endpoint serves
//  that instead, and this file is simply no longer called — the game never
//  knows the difference.
//
//  The climate model here is intentionally crude but not random: it is a
//  latitude-band climatology with a wet season whose timing flips across the
//  equator and a monsoon bulge in the tropics. It exists to make clicking
//  around the globe produce recognisably different places, not to be accurate.
//  Accuracy is what the real pipeline is for.
// ════════════════════════════════════════════════════════════════════════════

import { syntheticDem, syntheticHistory } from './syntheticLand.js';

const TWO_PI = Math.PI * 2;

// Smooth 0..1 bump centred on `mid` (month index), width in months.
function seasonBump(month, mid, width) {
  let d = month - mid;
  if (d > 6) d -= 12; else if (d < -6) d += 12;      // wrap the year
  return Math.exp(-(d * d) / (2 * width * width));
}

// ── the archetype a coordinate maps to ──────────────────────────────────────
// Latitude decides, per the design choice: the poles-to-equator sequence of
// dryland / grassland / forest, with the existing three biomes as the anchors
// the proof-of-concept can actually render. Coastal wet-tropics read as delta.
export function archetypeFor(lat, annualRain) {
  const a = Math.abs(lat);
  if (a < 10 && annualRain > 2400) return 'rainforest';   // wet equatorial
  if (a < 23 && annualRain > 1800) return 'rainforest';   // humid tropics
  if (a < 23) return 'sahel';                             // dry tropics / savanna
  if (a < 35) return 'sahel';                             // subtropical dry belt
  if (a < 55) return 'rainforest';                        // temperate — nearest wet archetype
  return 'sahel';                                         // cold/dry high latitude — nearest dry archetype
}

// ── the descriptor ──────────────────────────────────────────────────────────
export function syntheticSite(lat, lon) {
  const a = Math.abs(lat);
  const north = lat >= 0;

  // Annual rainfall: a rough banded climatology. Wet on the equator, the dry
  // subtropical belt near 20-30 deg, a temperate rise, then dry at the poles.
  let annual;
  if (a < 10)      annual = 2600 - a * 40;               // equatorial wet
  else if (a < 30) annual = 2200 - (a - 10) * 95;        // falling into the dry belt
  else if (a < 45) annual = 300 + (a - 30) * 60;         // temperate recovery
  else if (a < 60) annual = 1200 - (a - 45) * 40;
  else             annual = 350 - (a - 60) * 4;
  annual = Math.max(120, Math.round(annual));

  // Wet-season centre: tropics get a summer monsoon whose month flips across
  // the equator; higher latitudes get a milder winter-wet / summer-dry split.
  const wetMid = north ? (a < 30 ? 7 : 0) : (a < 30 ? 1 : 6);  // month index
  const wetWidth = a < 23 ? 1.6 : 2.6;                         // tropics: sharp

  // Distribute the annual total across months by the season bump, normalised.
  const raw = [];
  let sum = 0;
  for (let m = 0; m < 12; m++) {
    const v = 0.02 + seasonBump(m, wetMid, wetWidth);           // small dry-season floor
    raw.push(v); sum += v;
  }
  const monthlyRain = raw.map(v => Math.round((v / sum) * annual));

  // Temperature: warm at the equator, colder poleward, with a seasonal swing
  // that grows with latitude and flips hemisphere.
  const meanT = 27 - a * 0.45;
  const swing = a * 0.35;
  const monthlyTemp = [];
  for (let m = 0; m < 12; m++) {
    const phase = Math.cos((TWO_PI * (m - (north ? 6 : 0))) / 12);
    monthlyTemp.push(Math.round(meanT + swing * phase));
  }

  // PET: a Thornthwaite-ish rise with temperature. Crude but monotone, which is
  // all the water balance needs from a placeholder.
  const monthlyPET = monthlyTemp.map(t => Math.max(20, Math.round(8 + 5.2 * Math.max(0, t))));

  // Infiltration: wetter climates here stand in for deeper-weathered, but the
  // real value comes from SoilGrids later. Keep it in the model's 0..1 band.
  const infiltrationClass = Math.min(0.6, Math.max(0.12, 0.12 + annual / 6000));

  const archetype = archetypeFor(lat, annual);

  // Land cover, inferred from climate since there is no satellite here. The
  // real pipeline observes this; the label says which one you are looking at.
  const landCover = annual > 1800 ? 'tree cover'
                  : annual > 900  ? 'shrubland'
                  : annual > 350  ? 'grassland'
                  : 'bare / sparse';

  const site = {
    name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    lat, lon,
    archetype,                             // which biome physics to run
    monthlyRain, monthlyPET, monthlyTemp,
    soilTexture: 'synthetic placeholder',
    infiltrationClass: +infiltrationClass.toFixed(2),
    stormIntensity: a < 23 ? 26 : 16,      // tropics convective, elsewhere frontal
    landCover,
    playable: true,
    source: 'SYNTHETIC latitude climatology — replace with Earth Engine descriptor',
    _origin: 'fetched',
  };

  // A landform, so drainage is derived from a surface rather than carved into
  // one, and a multi-decade rainfall record with persistent droughts. Both are
  // stand-ins that keep the measured-data code paths live until a pin has been
  // fetched for real.
  const dem = syntheticDem(lat, lon, {
    baseElevation: 120 + (a * 6),
    relief: a < 23 ? 38 : 62,              // more relief away from the tropics
  });
  site.dem = dem;
  site.elevationRange = [
    +Math.min(...dem.data).toFixed(1),
    +Math.max(...dem.data).toFixed(1),
  ];
  site.history = syntheticHistory(lat, lon, monthlyRain);

  return site;
}
