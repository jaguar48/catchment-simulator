// ════════════════════════════════════════════════════════════════════════════
//  SPECIES — defined by function, not by rank
//
//  There is no pioneer/shrub/canopy ladder anywhere in this project. Each
//  species is a bundle of traits, and succession is what happens when those
//  traits meet a site. Add a row and it finds its own niche; nobody assigns it
//  a place in a sequence.
//
//  rootDepth      m, how deep it can reach for water
//  droughtTol     0-1, soil moisture at which it still holds on
//  rgr            relative growth rate per year, unshaded and unlimited
//  shadeTol       0-1, ability to establish and persist under canopy
//  palatability   0-1, how hard herbivores work to eat it
//  nFix           kg N equivalent added to soil per unit cover per year
//  dispersal      how far seed travels: 'wind' | 'animal' | 'gravity'
//  fire           'resprout' | 'seeder' | 'killed'
//  lifespan       years; annuals are 1 and die back every dry season
//  germMoisture   soil moisture needed to trigger germination
//  seedLongevity  years the seed bank survives without recruitment
// ════════════════════════════════════════════════════════════════════════════

export const SAHEL_SPECIES = [
  {
    id: 'cenchrus', name: 'Cram-cram', latin: 'Cenchrus biflorus', form: 'grass',
    rootDepth: 0.35, droughtTol: 0.30, saltTol: 0.25, rgr: 5.2, shadeTol: 0.20, palatability: 0.75,
    nFix: 0, dispersal: 'animal', fire: 'seeder', lifespan: 1,
    germMoisture: 0.30, seedLongevity: 3, height: 0.55, hue: 0.13, sat: 0.42,
    note: 'Annual. Explodes after rain, dies back every year, all seed bank.',
  },
  {
    id: 'panicum', name: 'Afezu grass', latin: 'Panicum turgidum', form: 'grass',
    rootDepth: 1.6, droughtTol: 0.62, saltTol: 0.30, rgr: 1.5, shadeTol: 0.35, palatability: 0.45,
    nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 14,
    germMoisture: 0.38, seedLongevity: 5, height: 1.0, hue: 0.14, sat: 0.30,
    note: 'Perennial bunchgrass. Slow, tough, holds sand and survives drought.',
  },
  {
    id: 'leptadenia', name: 'Marchooba', latin: 'Leptadenia pyrotechnica', form: 'shrub',
    rootDepth: 4.5, droughtTol: 0.85, saltTol: 0.40, rgr: 0.9, shadeTol: 0.25, palatability: 0.10,
    nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 30,
    germMoisture: 0.34, seedLongevity: 4, height: 2.4, hue: 0.26, sat: 0.22,
    note: 'Unpalatable dune coloniser. Grazing pressure selects FOR it.',
  },
  {
    id: 'guiera', name: 'Sabara', latin: 'Guiera senegalensis', form: 'shrub',
    rootDepth: 3.2, droughtTol: 0.70, saltTol: 0.25, rgr: 1.1, shadeTol: 0.45, palatability: 0.35,
    nFix: 0, dispersal: 'animal', fire: 'resprout', lifespan: 25,
    germMoisture: 0.36, seedLongevity: 6, height: 2.0, hue: 0.24, sat: 0.28,
    note: 'Resprouts from rootstock after fire or cutting. The bush that persists.',
  },
  {
    id: 'senegalia', model: 'senegalia.glb', name: 'Gum acacia', latin: 'Senegalia senegal', form: 'tree',
    rootDepth: 6.0, droughtTol: 0.72, saltTol: 0.30, rgr: 0.55, shadeTol: 0.30, palatability: 0.30,
    nFix: 0.9, dispersal: 'animal', fire: 'killed', lifespan: 45,
    germMoisture: 0.40, seedLongevity: 8, height: 7.5, hue: 0.22, sat: 0.30,
    crown: 'flat', crownRatio: 2.4, crownDepth: 0.30,
    note: 'Nitrogen fixer. Builds the soil that everything after it depends on.',
  },
  {
    id: 'faidherbia', model: 'faidherbia.glb', name: 'Faidherbia', latin: 'Faidherbia albida', form: 'tree',
    rootDepth: 12.0, droughtTol: 0.55, saltTol: 0.20, rgr: 0.45, shadeTol: 0.25, palatability: 0.55,
    nFix: 1.5, dispersal: 'animal', fire: 'killed', lifespan: 80,
    germMoisture: 0.46, seedLongevity: 6, height: 11, hue: 0.20, sat: 0.28,
    crown: 'flat', crownRatio: 2.9, crownDepth: 0.34,
    reversePhenology: true,
    note: 'Leafs in the DRY season and sheds in the wet. Crops grow under it.',
  },
  {
    id: 'balanites', model: 'balanites.glb', name: 'Desert date', latin: 'Balanites aegyptiaca', form: 'tree',
    rootDepth: 7.0, droughtTol: 0.80, saltTol: 0.45, rgr: 0.40, shadeTol: 0.35, palatability: 0.60,
    nFix: 0, dispersal: 'animal', fire: 'resprout', lifespan: 60,
    germMoisture: 0.42, seedLongevity: 10, height: 8, hue: 0.23, sat: 0.26,
    crown: 'round', crownRatio: 1.8, crownDepth: 0.75,
    note: 'Thorny, spared by browsers, fruit eaten by people. Survives anything.',
  },
];

export const SAHEL_BY_ID = Object.fromEntries(SAHEL_SPECIES.map(s => [s.id, s]));

// ════════════════════════════════════════════════════════════════════════════
//  MANGROVE DELTA
//  Here the limiting axes are salinity and inundation rather than drought, and
//  the antagonists are invasive: nypa palm, which replaces mangrove outright,
//  and mangrove fern, which occupies cleared ground and blocks regeneration.
//  saltTol is a trait like any other; the site supplies the salinity.
// ════════════════════════════════════════════════════════════════════════════

export const MANGROVE_SPECIES = [
  {
    id: 'paspalum', name: 'Saltmarsh grass', latin: 'Paspalum vaginatum', form: 'grass',
    rootDepth: 0.4, droughtTol: 0.15, saltTol: 0.75, rgr: 3.4, shadeTol: 0.25,
    palatability: 0.55, nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 6,
    germMoisture: 0.45, seedLongevity: 3, height: 0.5, hue: 0.26, sat: 0.4,
    note: 'Binds the mudflat margin and stabilises new sediment.',
  },
  {
    id: 'acrostichum', name: 'Mangrove fern', latin: 'Acrostichum aureum', form: 'shrub',
    rootDepth: 0.8, droughtTol: 0.2, saltTol: 0.6, rgr: 2.8, shadeTol: 0.55,
    palatability: 0.05, nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 12,
    germMoisture: 0.5, seedLongevity: 4, height: 1.8, hue: 0.3, sat: 0.34,
    invasive: true,
    note: 'Seizes cleared ground and shades out mangrove seedlings for decades.',
  },
  {
    id: 'nypa', name: 'Nypa palm', latin: 'Nypa fruticans', form: 'shrub',
    rootDepth: 1.2, droughtTol: 0.25, saltTol: 0.85, rgr: 3.1, shadeTol: 0.4,
    palatability: 0.05, nFix: 0, dispersal: 'wind', fire: 'killed', lifespan: 25,
    germMoisture: 0.55, seedLongevity: 5, height: 3.5, hue: 0.24, sat: 0.3,
    invasive: true,
    note: 'Introduced 1906. Floats in on the tide and replaces mangrove wholesale.',
  },
  {
    id: 'avicennia', model: 'avicennia.glb', name: 'Black mangrove', latin: 'Avicennia germinans', form: 'tree',
    rootDepth: 1.4, droughtTol: 0.35, saltTol: 0.95, rgr: 0.7, shadeTol: 0.3,
    palatability: 0.15, nFix: 0, dispersal: 'wind', fire: 'killed', lifespan: 60,
    germMoisture: 0.55, seedLongevity: 1, height: 9, hue: 0.28, sat: 0.32,
    crown: 'round', crownRatio: 1.9, crownDepth: 0.8,
    note: 'Pneumatophores breathe through anoxic mud. Takes the saltiest ground.',
  },
  {
    id: 'rhizophora', model: 'rhizophora.glb', name: 'Red mangrove', latin: 'Rhizophora racemosa', form: 'tree',
    rootDepth: 1.8, droughtTol: 0.3, saltTol: 0.8, rgr: 0.85, shadeTol: 0.35,
    palatability: 0.1, nFix: 0, dispersal: 'gravity', fire: 'killed', lifespan: 70,
    germMoisture: 0.6, seedLongevity: 1, height: 14, hue: 0.3, sat: 0.36,
    crown: 'round', crownRatio: 1.7, crownDepth: 0.85,
    note: 'Prop roots trap sediment and build the land they stand on.',
  },
  {
    id: 'laguncularia', model: 'avicennia.glb', name: 'White mangrove', latin: 'Laguncularia racemosa', form: 'tree',
    rootDepth: 1.2, droughtTol: 0.4, saltTol: 0.65, rgr: 0.95, shadeTol: 0.25,
    palatability: 0.2, nFix: 0, dispersal: 'wind', fire: 'killed', lifespan: 45,
    germMoisture: 0.5, seedLongevity: 2, height: 10, hue: 0.27, sat: 0.3,
    crown: 'round', crownRatio: 1.6, crownDepth: 0.8,
    note: 'Landward fringe species, first to recolonise where salinity eases.',
  },
];

// ════════════════════════════════════════════════════════════════════════════
//  LOGGED RAINFOREST
//  Light, not water, is the currency. The failure mode is arrest: fast weeds
//  and grass capture the gaps, carry fire into a system with no fire trait,
//  and the canopy never closes again.
// ════════════════════════════════════════════════════════════════════════════

export const FOREST_SPECIES = [
  {
    id: 'chromolaena', name: 'Siam weed', latin: 'Chromolaena odorata', form: 'shrub',
    rootDepth: 0.8, droughtTol: 0.45, saltTol: 0.1, rgr: 6.5, shadeTol: 0.15,
    palatability: 0.05, nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 8,
    germMoisture: 0.35, seedLongevity: 6, height: 2.6, hue: 0.28, sat: 0.42,
    invasive: true,
    note: 'Captures every gap, cures to fuel in the dry, burns, and returns thicker.',
  },
  {
    id: 'pennisetum', name: 'Elephant grass', latin: 'Pennisetum purpureum', form: 'grass',
    rootDepth: 1.1, droughtTol: 0.4, saltTol: 0.1, rgr: 5.8, shadeTol: 0.1,
    palatability: 0.6, nFix: 0, dispersal: 'wind', fire: 'resprout', lifespan: 5,
    germMoisture: 0.35, seedLongevity: 4, height: 2.8, hue: 0.24, sat: 0.4,
    note: 'Three metres of standing fuel. Holds forest out of its own clearings.',
  },
  {
    id: 'musanga', model: 'musanga.glb', name: 'Umbrella tree', latin: 'Musanga cecropioides', form: 'tree',
    rootDepth: 1.6, droughtTol: 0.25, saltTol: 0.05, rgr: 2.4, shadeTol: 0.1,
    palatability: 0.25, nFix: 0, dispersal: 'animal', fire: 'killed', lifespan: 22,
    germMoisture: 0.45, seedLongevity: 12, height: 18, hue: 0.29, sat: 0.34,
    crown: 'flat', crownRatio: 2.0, crownDepth: 0.4,
    note: 'Short-lived nurse. Closes canopy fast, then dies out under what follows.',
  },
  {
    id: 'terminalia', model: 'musanga.glb', name: 'Limba', latin: 'Terminalia superba', form: 'tree',
    rootDepth: 3.0, droughtTol: 0.35, saltTol: 0.05, rgr: 1.1, shadeTol: 0.35,
    palatability: 0.2, nFix: 0, dispersal: 'wind', fire: 'killed', lifespan: 80,
    germMoisture: 0.45, seedLongevity: 3, height: 32, hue: 0.27, sat: 0.32,
    crown: 'flat', crownRatio: 1.9, crownDepth: 0.45,
    note: 'Light-demanding hardwood. Needs a gap, then holds it for a century.',
  },
  {
    id: 'khaya', model: 'khaya.glb', name: 'Mahogany', latin: 'Khaya ivorensis', form: 'tree',
    rootDepth: 4.5, droughtTol: 0.3, saltTol: 0.05, rgr: 0.6, shadeTol: 0.7,
    palatability: 0.15, nFix: 0, dispersal: 'wind', fire: 'killed', lifespan: 180,
    germMoisture: 0.5, seedLongevity: 2, height: 40, hue: 0.26, sat: 0.3,
    crown: 'round', crownRatio: 1.6, crownDepth: 0.9,
    note: 'Establishes in shade and waits. The reason the logging happened.',
  },
  {
    id: 'milicia', model: 'khaya.glb', name: 'Iroko', latin: 'Milicia excelsa', form: 'tree',
    rootDepth: 5.0, droughtTol: 0.4, saltTol: 0.05, rgr: 0.7, shadeTol: 0.45,
    palatability: 0.15, nFix: 0, dispersal: 'animal', fire: 'killed', lifespan: 200,
    germMoisture: 0.48, seedLongevity: 2, height: 45, hue: 0.25, sat: 0.28,
    crown: 'round', crownRatio: 1.8, crownDepth: 0.85,
    note: 'Emergent giant, bat and bird dispersed. Its return means the forest is back.',
  },
];

export const SPECIES_SETS = {
  sahel: SAHEL_SPECIES,
  mangrove: MANGROVE_SPECIES,
  forest: FOREST_SPECIES,
};
