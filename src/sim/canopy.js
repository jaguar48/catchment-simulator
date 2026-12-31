// ════════════════════════════════════════════════════════════════════════════
//  CANOPY GEOMETRY
//  Pure functions, no renderer, so the proportions can be tested against real
//  measurements rather than eyeballed in a screenshot.
//
//  crownRatio in the species table is a spread index, not a radius. Real crown
//  diameter runs about 1.0-1.3x tree height for a flat-topped acacia and
//  0.6-0.9x for a rainforest emergent, which is what the coefficient converts
//  it into. Treating the index as a radius directly gave a mature faidherbia a
//  37 m crown on an 11 m trunk: a boulder floating over a buried stem.
// ════════════════════════════════════════════════════════════════════════════

export const CROWN_K = 0.22;
export const SEEDLING_CROWN = 0.18;      // m, so a germinant is visible

export function treeHeight(species, size) {
  return 1.6 + size * species.height;
}

export function crownRadius(species, size) {
  return SEEDLING_CROWN + size * species.height * species.crownRatio * CROWN_K;
}

// Where the centre of the crown sits above ground. A flat-topped canopy rides
// near the top of the stem; a rounded one sits lower and envelops it.
export function crownCentre(species, size) {
  const h = treeHeight(species, size);
  // a spire conifer carries its crown from a quarter of the way up to the tip
  return h * (species.crown === 'flat' ? 0.72 : species.crown === 'cone' ? 0.58 : 0.70);
}

// Vertical half-thickness of the crown, used to check it does not float
export function crownHalfDepth(species, size) {
  const r = crownRadius(species, size);
  return species.crown === 'flat' ? r * species.crownDepth * 1.4 : r * species.crownDepth;
}
