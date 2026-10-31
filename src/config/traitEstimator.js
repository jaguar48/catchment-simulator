// ════════════════════════════════════════════════════════════════════════════
//  FUNCTIONAL-TYPE TRAITS
//
//  The problem this solves, stated plainly: GBIF can tell us which species are
//  actually recorded at a coordinate, but no global database holds the traits
//  the simulation runs on — rooting depth, drought tolerance, fire response.
//  Without traits a species name is just a label the model cannot use.
//
//  So traits are ESTIMATED from two things we do know:
//    · growth form (grass / shrub / tree / succulent / palm), from GBIF+POWO
//    · site aridity, from the descriptor's own rainfall and PET
//
//  The estimates are calibrated against the authored Sahel, delta and forest
//  species in species.js — real values, assigned by hand, for known aridities.
//  A dryland tree is given traits near Senegalia's; a humid forest tree near
//  the Oban canopy species'. That makes the numbers defensible as functional
//  approximations rather than invented.
//
//  WHAT THIS IS NOT: it is not a claim about any individual species. Two
//  acacias at the same site get the same traits here, and in reality they
//  differ. Every estimated row is stamped traitSource:'functional-type' so the
//  distinction stays visible in the game and in anything published from it.
//  Authored species keep traitSource:'authored' and are always preferred.
// ════════════════════════════════════════════════════════════════════════════

// ── site aridity ────────────────────────────────────────────────────────────
// UNEP aridity index: annual precipitation / annual PET.
//   < 0.05 hyper-arid · 0.05-0.20 arid · 0.20-0.50 semi-arid
//   0.50-0.65 dry subhumid · > 0.65 humid
export function aridityIndex(site) {
  const p = site.monthlyRain.reduce((a, b) => a + b, 0);
  const pet = site.monthlyPET.reduce((a, b) => a + b, 0);
  return pet > 0 ? p / pet : 1;
}

export function aridityBand(ai) {
  if (ai < 0.05) return 'hyper-arid';
  if (ai < 0.20) return 'arid';
  if (ai < 0.50) return 'semi-arid';
  if (ai < 0.65) return 'dry-subhumid';
  return 'humid';
}

// ── calibration anchors ─────────────────────────────────────────────────────
// Trait values at the two ends of the moisture gradient, read off the authored
// species. `dry` is the Sahel end (AI ~0.15), `wet` the Oban/Bonny end (AI >1).
// Everything between is interpolated on the aridity index.
const ANCHORS = {
  grass: {
    dry: { rootDepth: 1.2, droughtTol: 0.55, rgr: 3.0, shadeTol: 0.28, palatability: 0.60,
           lifespan: 8,  germMoisture: 0.34, seedLongevity: 4, height: 0.8, hue: 0.14, sat: 0.36 },
    wet: { rootDepth: 0.6, droughtTol: 0.20, rgr: 6.5, shadeTol: 0.45, palatability: 0.70,
           lifespan: 4,  germMoisture: 0.50, seedLongevity: 2, height: 1.4, hue: 0.28, sat: 0.50 },
  },
  shrub: {
    dry: { rootDepth: 3.8, droughtTol: 0.78, rgr: 1.0, shadeTol: 0.35, palatability: 0.22,
           lifespan: 28, germMoisture: 0.35, seedLongevity: 5, height: 2.2, hue: 0.25, sat: 0.25 },
    wet: { rootDepth: 1.8, droughtTol: 0.30, rgr: 2.2, shadeTol: 0.60, palatability: 0.35,
           lifespan: 20, germMoisture: 0.52, seedLongevity: 3, height: 3.0, hue: 0.32, sat: 0.42 },
  },
  tree: {
    dry: { rootDepth: 7.5, droughtTol: 0.70, rgr: 0.48, shadeTol: 0.30, palatability: 0.40,
           lifespan: 60, germMoisture: 0.42, seedLongevity: 7, height: 8.5, hue: 0.21, sat: 0.29 },
    wet: { rootDepth: 3.5, droughtTol: 0.22, rgr: 1.10, shadeTol: 0.55, palatability: 0.25,
           lifespan: 110, germMoisture: 0.56, seedLongevity: 3, height: 24,  hue: 0.30, sat: 0.44 },
  },
  succulent: {
    dry: { rootDepth: 0.8, droughtTol: 0.94, rgr: 0.35, shadeTol: 0.20, palatability: 0.15,
           lifespan: 40, germMoisture: 0.28, seedLongevity: 6, height: 1.6, hue: 0.30, sat: 0.30 },
    wet: { rootDepth: 0.7, droughtTol: 0.75, rgr: 0.60, shadeTol: 0.35, palatability: 0.20,
           lifespan: 30, germMoisture: 0.40, seedLongevity: 4, height: 2.0, hue: 0.33, sat: 0.36 },
  },
  palm: {
    dry: { rootDepth: 4.0, droughtTol: 0.60, rgr: 0.55, shadeTol: 0.40, palatability: 0.25,
           lifespan: 70, germMoisture: 0.45, seedLongevity: 4, height: 9,  hue: 0.24, sat: 0.34 },
    wet: { rootDepth: 2.5, droughtTol: 0.28, rgr: 0.95, shadeTol: 0.62, palatability: 0.25,
           lifespan: 90, germMoisture: 0.58, seedLongevity: 2, height: 16, hue: 0.31, sat: 0.46 },
  },
};

// Aridity index mapped to a 0..1 position on the dry->wet gradient. The anchors
// sit at roughly AI 0.15 (dry) and AI 1.0 (wet); clamp outside that.
function wetness(ai) {
  return Math.max(0, Math.min(1, (ai - 0.15) / (1.0 - 0.15)));
}

const lerp = (a, b, t) => a + (b - a) * t;

// ── fire response by form and fire regime ───────────────────────────────────
// Fire needs fuel that cures. The band that actually carries repeated fire is
// mesic savanna: wet enough to grow grass, dry enough to cure it. Arid systems
// have too little fuel for stand-replacing fire but thin-barked trees die when
// it does come; humid forest rarely burns and its trees are not fire-adapted.
// This matches the authored species: Sahel trees are 'killed', savanna shrubs
// and grasses 'resprout'.
function fireResponse(form, ai, seas) {
  const savanna = ai >= 0.20 && ai <= 0.65 && seas > 0.45;   // curable grass fuel
  if (form === 'grass') return 'resprout';                    // basal meristem, always
  if (form === 'succulent') return 'killed';
  if (form === 'shrub') return seas > 0.45 && ai < 0.75 ? 'resprout' : 'seeder';
  if (form === 'tree') return savanna ? 'resprout' : 'killed';
  return 'seeder';
}

// How concentrated rainfall is into a wet season: 0 = even year round, 1 = all
// in one month. Drives fire regime and germination timing.
export function seasonality(site) {
  const r = site.monthlyRain;
  const total = r.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  const even = total / 12;
  const dev = r.reduce((a, v) => a + Math.abs(v - even), 0) / (2 * total);
  return Math.max(0, Math.min(1, dev * 1.6));
}

// Legume families fix nitrogen. This IS knowable from the taxonomy GBIF returns,
// so it is inferred rather than estimated.
const N_FIXING_FAMILIES = new Set(['Fabaceae', 'Leguminosae', 'Casuarinaceae', 'Myricaceae']);

// ── the estimator ───────────────────────────────────────────────────────────
export function estimateTraits(sp, site) {
  const ai = aridityIndex(site);
  const t = wetness(ai);
  const seas = seasonality(site);
  const form = ANCHORS[sp.form] ? sp.form : 'shrub';
  const A = ANCHORS[form];

  const out = {};
  for (const key of Object.keys(A.dry)) {
    const v = lerp(A.dry[key], A.wet[key], t);
    // Integers where the schema expects them.
    out[key] = ['lifespan', 'seedLongevity'].includes(key) ? Math.round(v) : +v.toFixed(2);
  }

  // Salt tolerance: only meaningful near tidal or saline ground; default low.
  out.saltTol = sp.saltTol ?? (site.landCover === 'mangroves' ? 0.75 : 0.25);
  out.fire = fireResponse(form, ai, seas);
  out.nFix = N_FIXING_FAMILIES.has(sp.family) ? (form === 'tree' ? 1.1 : 0.5) : 0;
  out.dispersal = form === 'grass' ? 'wind' : (form === 'tree' ? 'animal' : 'wind');

  return {
    id: sp.id,
    name: sp.name || sp.latin,
    latin: sp.latin,
    form,
    family: sp.family || null,
    ...out,
    // Provenance. Anything published or defended from this model needs to be
    // able to say which numbers were measured and which were estimated.
    traitSource: 'functional-type',
    traitBasis: `${form} at aridity ${ai.toFixed(2)} (${aridityBand(ai)}), seasonality ${seas.toFixed(2)}`,
    note: `Traits estimated from growth form and site climate, not measured for this species.`,
  };
}

// Build a playable pool from a fetched species list. Authored species always
// win over estimates: pass a map of id -> authored row and they are used as-is.
export function buildPool(speciesList, site, authored = {}) {
  const pool = [];
  for (const sp of speciesList) {
    if (authored[sp.id]) { pool.push({ ...authored[sp.id], traitSource: 'authored' }); continue; }
    pool.push(estimateTraits(sp, site));
  }
  return pool;
}
