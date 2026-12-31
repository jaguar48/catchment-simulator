// ════════════════════════════════════════════════════════════════════════════
//  COMPOSE BIOME FROM DESCRIPTOR
//  A dropped pin gives us a site descriptor (climate, soil, coordinate) and an
//  archetype name. The simulation still needs the *physics recipe* — terrain
//  form, palette, species set, treatments, objectives — which for now we borrow
//  wholesale from the matching authored biome. So a pin in the Australian
//  outback runs the Sahel's physics recipe but the outback's real climate.
//
//  This is the honest seam of the "global" feature: place data is real and
//  per-pin, physics/culture are still one of three authored archetypes. As
//  archetypes and species pools grow, only this mapping gets richer — the boot
//  path does not change.
// ════════════════════════════════════════════════════════════════════════════

import { genericPressure } from './pressures.js';
import { BIOMES } from './biomes.js';
import { buildPool } from './traitEstimator.js';
import { scaledObjectives, gateTreatments } from './siteScaling.js';

// Map a descriptor's archetype to the authored biome that supplies its physics.
// Every archetype the synthetic generator can emit must resolve to a real biome
// here, or the pin cannot boot.
const ARCHETYPE_TO_BIOME = {
  sahel: 'sahel',
  rainforest: 'rainforest',
  delta: 'delta',
};

export function composeBiome(descriptor, authoredSpecies = {}) {
  const key = ARCHETYPE_TO_BIOME[descriptor.archetype] || 'sahel';
  const template = BIOMES[key];
  if (!template) throw new Error(`[composeBiome] no biome for archetype "${descriptor.archetype}"`);

  // If the descriptor carries species actually recorded at this coordinate,
  // build a pool from them with traits estimated for this site's climate.
  // Otherwise fall back to the archetype's authored set — which means the
  // borrowed-flora case, and the biome says so.
  let speciesPool = null;
  if (Array.isArray(descriptor.species) && descriptor.species.length >= 3) {
    speciesPool = buildPool(descriptor.species, descriptor, authoredSpecies);
  }

  // Objectives scaled to what this site can actually support, and treatments
  // filtered to those that physically make sense here. Both were previously
  // inherited wholesale from the archetype, which is what made every pin play
  // to Sahelian targets with a Sahelian toolkit.
  const objectives = scaledObjectives(descriptor);
  const { treatments, dropped } = gateTreatments(template.treatments, descriptor);

  return {
    ...template,
    site: descriptor,                          // the real place
    name: descriptor.name || template.name,    // show the coordinate as the title
    objectives,
    treatments,
    _droppedTreatments: dropped,
    subtitle: speciesPool
      ? `${template.subtitle} · local species, estimated traits`
      : `${template.subtitle} · borrowed species`,
    // When present this overrides SPECIES_SETS[biome.speciesSet] at boot.
    localSpecies: speciesPool,
    _composedFrom: key,                        // for logs / debugging
    pressure: genericPressure(key),
  };
}
