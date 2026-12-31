// ════════════════════════════════════════════════════════════════════════════
//  SITE-SCALED OBJECTIVES AND TREATMENT GATING
//
//  The treatments and objectives were never Nigeria-specific in kind. Bunds,
//  ripping, ponds, seeding and exclosure are universal; the objectives test
//  functional state (perennial cover, surface sealing, mature trees) which is
//  how restoration is measured anywhere.
//
//  What WAS Sahel-specific is the numbers. "12% perennial cover" is a real
//  target on 380 mm of rain and an absurdly low one on 2800 mm. Fixed
//  thresholds are the thing that made a global site play as a Nigerian one.
//
//  So thresholds are derived from what the site can actually support, and
//  treatments are gated on whether they physically make sense there — no
//  burning where fuel never cures, no ponds where there is nothing to hold.
// ════════════════════════════════════════════════════════════════════════════

import { aridityIndex, seasonality } from './traitEstimator.js';

// ── potential cover ─────────────────────────────────────────────────────────
// Rough ceiling on perennial vegetation cover a site can carry, from aridity.
// Anchored on the authored levels: the Sahel at AI ~0.17 tops out near 35%
// cover, humid forest approaches full closure. Saturating rather than linear,
// because cover cannot exceed 1 however wet it gets.
export function potentialCover(site) {
  const ai = aridityIndex(site);
  return Math.max(0.10, Math.min(0.95, 1 - Math.exp(-2.6 * ai)));
}

// Trees a 1 km site can support, again from moisture. Dryland savanna carries
// tens of mature stems per hectare; closed forest carries hundreds.
export function potentialTrees(site) {
  const ai = aridityIndex(site);
  return Math.round(20 + 380 * Math.min(1, ai / 1.2));
}

// Baseline surface sealing risk: crusting is a dryland problem, driven by
// high-intensity rain on bare, low-organic soil. Humid sites seal far less.
// Calibrated so the Sahel (AI ~0.17) reproduces the authored 30% target.
export function crustTarget(site) {
  const ai = aridityIndex(site);
  return Math.max(0.10, Math.min(0.45, 0.45 - 0.88 * Math.min(1, ai)));
}

// ── objectives ──────────────────────────────────────────────────────────────
// Same three functional tests everywhere; thresholds set by what this site can
// actually reach. A target is a fraction of potential, not an absolute number,
// so it is demanding in the same way in a desert and in a rainforest.
export function scaledObjectives(site) {
  const cover = potentialCover(site);
  const trees = potentialTrees(site);
  const crust = crustTarget(site);

  const perennialTarget = +(cover * 0.35).toFixed(3);   // a third of achievable cover
  // 55% of carrying capacity. Calibrated so the Sahel reproduces the authored
  // 40-tree target; everything else follows from its own capacity.
  const treeTarget = Math.max(8, Math.round(trees * 0.55));

  return [
    {
      id: 'perennial',
      label: `Establish perennial cover over ${(perennialTarget * 100).toFixed(0)}% of the site`,
      test: s => s.perennial >= perennialTarget,
      progress: s => s.perennial / perennialTarget,
      impact: 'Deep-rooted cover that survives the next dry period instead of dying back with the annuals',
      basis: `35% of this site's potential cover (${(cover * 100).toFixed(0)}%), set by its aridity`,
    },
    {
      id: 'crust',
      label: `Bring surface sealing below ${(crust * 100).toFixed(0)}%`,
      test: s => s.crust < crust,
      progress: s => (1 - s.crust) / (1 - crust),
      impact: 'Rain soaks in across most of the site instead of sheeting off it',
      basis: `sealing risk scaled to rainfall intensity and aridity`,
    },
    {
      id: 'trees',
      label: `Grow ${treeTarget} mature trees`,
      test: s => s.matureTrees >= treeTarget,
      progress: s => s.matureTrees / treeTarget,
      impact: 'A canopy that persists and seeds itself once support ends',
      basis: `55% of this site's carrying capacity (~${trees} stems)`,
    },
    {
      id: 'consent',
      label: 'Keep local consent above 50%',
      test: s => s.consent >= 0.5,
      progress: s => s.consent / 0.5,
      impact: 'Work the people here have not agreed to is undone once support ends',
      basis: 'social licence; the only lever that reaches ground you cannot fence',
    },
  ];
}

// ── treatment gating ────────────────────────────────────────────────────────
// Whether each treatment physically makes sense here. Conditions are read off
// the descriptor, so a pin decides its own toolkit instead of inheriting one.
const GATES = {
  // Universal earthworks — valid anywhere there is soil and slope.
  seed:      () => true,
  plant:     () => true,
  fence:     () => true,
  rip:       site => aridityIndex(site) < 0.9,          // crusted/compacted ground
  bund:      site => aridityIndex(site) < 0.9,          // runoff worth catching
  pond:      site => aridityIndex(site) < 1.2,          // a dry season to hold water through
  // Fire needs fuel that cures: a real dry season, and enough growth to burn.
  burn:      site => seasonality(site) > 0.40 && aridityIndex(site) > 0.15 && aridityIndex(site) < 0.9,
  firebreak: site => seasonality(site) > 0.35,
  // Tidal treatments need tidal ground.
  propagule: site => site.landCover === 'mangroves' || !!(site.terrain && site.terrain.tidal),
  channel:   site => site.landCover === 'mangroves' || site.landCover === 'herbaceous wetland',
  // Weeding is a humid-site problem: competition, not water, is limiting.
  weed:      site => aridityIndex(site) > 0.6,
  clear:     () => true,
};

export function gateTreatments(list, site) {
  const kept = [], dropped = [];
  for (const id of list) {
    const gate = GATES[id];
    if (!gate || gate(site)) kept.push(id); else dropped.push(id);
  }
  // Never leave the player with nothing to do.
  if (!kept.length) kept.push('seed', 'plant');
  // People use every piece of land, so negotiating is always on the table.
  if (!kept.includes('agree')) kept.push('agree');
  return { treatments: kept, dropped };
}
