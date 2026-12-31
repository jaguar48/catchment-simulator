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

// ════════════════════════════════════════════════════════════════════════════
//  RUSSIA
//  Native species of each region except where a row says otherwise. Traits
//  are set from growth form and published ecology, not fitted to anything.
//  New traits on these rows:
//    deciduous  bare through the cold season (only read where winter exists)
//    moss       a moss or lichen: insulates permafrost, trampled by herds
//    pestHost   the defoliating insect on this site feeds on it
//    saltTol    on the Kola site, tolerance of metal-contaminated soil
//    crown      'cone' for spire-shaped conifers
// ════════════════════════════════════════════════════════════════════════════
const g = (o) => ({ form: 'grass', nFix: 0, saltTol: 0.2, dispersal: 'wind', fire: 'resprout',
  seedLongevity: 4, germMoisture: 0.36, shadeTol: 0.25, ...o });
const sh = (o) => ({ form: 'shrub', nFix: 0, saltTol: 0.2, dispersal: 'animal', fire: 'resprout',
  seedLongevity: 5, germMoisture: 0.38, shadeTol: 0.4, ...o });
const tr = (o) => ({ form: 'tree', nFix: 0, saltTol: 0.2, dispersal: 'wind', fire: 'killed',
  seedLongevity: 3, germMoisture: 0.42, crown: 'round', crownRatio: 1.6, crownDepth: 0.8, ...o });

export const STEPPE_SPECIES = [   // Black Lands, Kalmykia
  g({ id: 'stipa', name: 'Lessing feather grass', latin: 'Stipa lessingiana',
      rootDepth: 1.2, droughtTol: 0.66, rgr: 1.5, palatability: 0.5, lifespan: 15,
      germMoisture: 0.36, seedLongevity: 3, height: 0.6, hue: 0.15, sat: 0.3,
      note: 'The bunchgrass the Black Lands were named for. Slow to return, quick to be grazed out.' }),
  g({ id: 'agropyron', name: 'Desert wheatgrass', latin: 'Agropyron desertorum',
      rootDepth: 1.5, droughtTol: 0.7, rgr: 1.8, palatability: 0.6, lifespan: 12,
      germMoisture: 0.34, height: 0.7, hue: 0.17, sat: 0.32,
      note: 'Sown across Kalmykia to fix the sands. Good forage, and it holds the surface.' }),
  g({ id: 'anisantha', name: 'Downy brome', latin: 'Anisantha tectorum',
      rootDepth: 0.3, droughtTol: 0.3, rgr: 5.0, palatability: 0.45, lifespan: 1,
      germMoisture: 0.28, seedLongevity: 3, fire: 'seeder', height: 0.4, hue: 0.12, sat: 0.35,
      note: 'Annual. Green for a few weeks in spring, then cured fuel and bare sand.' }),
  sh({ id: 'kochia', name: 'Prostrate kochia', latin: 'Kochia prostrata',
      rootDepth: 3.0, droughtTol: 0.82, rgr: 1.0, palatability: 0.55, lifespan: 20,
      height: 0.7, hue: 0.2, sat: 0.22,
      note: 'A forage half-shrub sown in the 1990s recovery. Deep roots, drought-proof.' }),
  sh({ id: 'artemisia', name: 'Lerch wormwood', latin: 'Artemisia lerchiana',
      rootDepth: 1.8, droughtTol: 0.8, rgr: 1.1, palatability: 0.12, lifespan: 20,
      height: 0.5, hue: 0.22, sat: 0.12,
      note: 'Bitter, grey and left by the sheep. Heavy grazing selects for it.' }),
  tr({ id: 'elaeagnus', name: 'Russian olive', latin: 'Elaeagnus angustifolia',
      rootDepth: 5, droughtTol: 0.75, saltTol: 0.6, rgr: 0.65, shadeTol: 0.2, palatability: 0.35,
      nFix: 0.8, dispersal: 'animal', lifespan: 60, height: 7, hue: 0.2, sat: 0.18, deciduous: true,
      crownRatio: 1.7, crownDepth: 0.75,
      note: 'Shelterbelt tree. Fixes nitrogen in its root nodules, takes salt and drought.' }),
  tr({ id: 'ulmus', name: 'Siberian elm', latin: 'Ulmus pumila',
      rootDepth: 4, droughtTol: 0.8, rgr: 0.7, shadeTol: 0.25, palatability: 0.4,
      lifespan: 80, height: 10, hue: 0.24, sat: 0.3, deciduous: true,
      note: 'Planted in steppe shelterbelts across southern Russia. Not native here.' }),
];

export const CHERNOZEM_SPECIES = [   // Kuban, Krasnodar Krai
  g({ id: 'setaria', name: 'Green foxtail', latin: 'Setaria viridis',
      rootDepth: 0.4, droughtTol: 0.35, rgr: 4.6, palatability: 0.5, lifespan: 1,
      germMoisture: 0.3, fire: 'seeder', height: 0.5, hue: 0.2, sat: 0.35,
      note: 'Annual weed of stubble and field edges. Here one season, gone the next.' }),
  g({ id: 'bromus', name: 'Smooth brome', latin: 'Bromus inermis',
      rootDepth: 1.4, droughtTol: 0.5, rgr: 2.1, palatability: 0.7, lifespan: 12,
      height: 0.9, hue: 0.24, sat: 0.36,
      note: 'Sod-forming perennial for field margins and waterways. Holds the black soil in place.' }),
  g({ id: 'festuca', name: 'Steppe fescue', latin: 'Festuca valesiaca',
      rootDepth: 0.9, droughtTol: 0.66, rgr: 1.5, palatability: 0.5, lifespan: 15,
      height: 0.4, hue: 0.18, sat: 0.26,
      note: 'The native bunchgrass of the steppe that the chernozem formed under.' }),
  g({ id: 'ambrosia', name: 'Common ragweed', latin: 'Ambrosia artemisiifolia',
      rootDepth: 0.7, droughtTol: 0.45, rgr: 5.4, palatability: 0.05, lifespan: 1,
      germMoisture: 0.3, seedLongevity: 12, fire: 'seeder', height: 1.2, hue: 0.22, sat: 0.3,
      invasive: true,
      note: 'North American annual. Seeds live for decades; pollen is a major allergen.' }),
  tr({ id: 'quercus', name: 'Pedunculate oak', latin: 'Quercus robur',
      rootDepth: 5, droughtTol: 0.55, rgr: 0.5, shadeTol: 0.4, palatability: 0.3,
      dispersal: 'animal', fire: 'resprout', lifespan: 300, height: 22, hue: 0.25, sat: 0.32,
      deciduous: true, crownRatio: 1.7,
      note: 'The long-lived backbone of a steppe shelterbelt.' }),
  tr({ id: 'robinia', name: 'Black locust', latin: 'Robinia pseudoacacia',
      rootDepth: 3, droughtTol: 0.6, rgr: 1.2, shadeTol: 0.15, palatability: 0.25,
      nFix: 1.0, fire: 'resprout', lifespan: 60, height: 18, hue: 0.23, sat: 0.3,
      deciduous: true, crownRatio: 1.5,
      note: 'North American, fast and nitrogen-fixing; planted in most Kuban forest belts.' }),
  tr({ id: 'acer', name: 'Field maple', latin: 'Acer campestre',
      rootDepth: 2.5, droughtTol: 0.5, rgr: 0.75, shadeTol: 0.55, palatability: 0.35,
      fire: 'resprout', lifespan: 150, height: 14, hue: 0.26, sat: 0.32, deciduous: true,
      note: 'Shade-tolerant understorey of the belt. Keeps it dense near the ground.' }),
];

export const PEAT_SPECIES = [   // Meshchera, Shatura
  g({ id: 'sphagnum', name: 'Peat moss', latin: 'Sphagnum spp.',
      rootDepth: 0.1, droughtTol: 0.05, rgr: 2.0, shadeTol: 0.45, palatability: 0.0,
      lifespan: 40, germMoisture: 0.62, seedLongevity: 2, fire: 'killed', height: 0.12,
      hue: 0.2, sat: 0.45, moss: true, waterlogTol: 1,
      note: 'The plant that makes peat. Only grows with the water table at the surface.' }),
  g({ id: 'eriophorum', name: 'Hare\'s-tail cottongrass', latin: 'Eriophorum vaginatum',
      rootDepth: 0.5, droughtTol: 0.15, rgr: 1.7, palatability: 0.3, lifespan: 20,
      germMoisture: 0.5, height: 0.4, hue: 0.2, sat: 0.3, waterlogTol: 1,
      note: 'Tussocks on wet peat. Often the first thing back on a rewetted field.' }),
  g({ id: 'calamagrostis', name: 'Wood small-reed', latin: 'Calamagrostis epigejos',
      rootDepth: 1.0, droughtTol: 0.55, rgr: 4.0, palatability: 0.3, lifespan: 10,
      height: 1.2, hue: 0.16, sat: 0.3, invasive: true, waterlogTol: 0.08,
      note: 'Native, but on drained peat it takes over and dries to fuel every spring.' }),
  sh({ id: 'ledum', name: 'Marsh Labrador tea', latin: 'Rhododendron tomentosum',
      rootDepth: 0.6, droughtTol: 0.3, rgr: 0.9, palatability: 0.05, lifespan: 30,
      height: 0.8, hue: 0.24, sat: 0.22, waterlogTol: 0.9,
      note: 'Evergreen bog shrub. Holds on between wet and dry.' }),
  tr({ id: 'betula_p', name: 'Downy birch', latin: 'Betula pubescens',
      rootDepth: 2, droughtTol: 0.35, rgr: 1.2, shadeTol: 0.2, palatability: 0.4,
      fire: 'resprout', lifespan: 80, height: 18, hue: 0.24, sat: 0.34, deciduous: true,
      crownRatio: 1.3, crownDepth: 1.0, waterlogTol: 0.3,
      note: 'Pioneer of drained and burnt peat. Its shade is light; its roots dry the peat further.' }),
  tr({ id: 'pinus_s', needles: true, name: 'Scots pine', latin: 'Pinus sylvestris',
      rootDepth: 3, droughtTol: 0.6, rgr: 0.7, shadeTol: 0.2, palatability: 0.2,
      lifespan: 200, height: 24, hue: 0.33, sat: 0.28, crownRatio: 1.3, crownDepth: 0.8, waterlogTol: 0.35,
      note: 'Grows stunted on a living bog, tall on a drained one.' }),
];

export const COLCHIC_SPECIES = [   // Sochi, Black Sea coast
  g({ id: 'brachypodium', name: 'False brome', latin: 'Brachypodium sylvaticum',
      rootDepth: 0.6, droughtTol: 0.35, rgr: 2.0, shadeTol: 0.6, palatability: 0.4, lifespan: 10,
      height: 0.5, hue: 0.24, sat: 0.36,
      note: 'Woodland grass of the forest floor and edges.' }),
  sh({ id: 'ruscus', name: 'Colchic butcher\'s broom', latin: 'Ruscus colchicus',
      rootDepth: 0.8, droughtTol: 0.5, rgr: 0.8, shadeTol: 0.85, palatability: 0.05, lifespan: 30,
      height: 0.6, hue: 0.3, sat: 0.4,
      note: 'Evergreen undershrub found only in the Colchis forests.' }),
  sh({ id: 'hedera', name: 'Colchic ivy', latin: 'Hedera colchica',
      rootDepth: 1.0, droughtTol: 0.45, rgr: 1.1, shadeTol: 0.8, palatability: 0.15, lifespan: 50,
      height: 0.8, hue: 0.3, sat: 0.36,
      note: 'Carpets the floor and climbs the trunks under the closed canopy.' }),
  tr({ id: 'buxus', name: 'Colchic box', latin: 'Buxus colchica',
      rootDepth: 2, droughtTol: 0.4, rgr: 0.35, shadeTol: 0.92, palatability: 0.02,
      dispersal: 'gravity', lifespan: 300, height: 8, hue: 0.3, sat: 0.4, pestHost: true,
      crownRatio: 1.5, crownDepth: 0.9,
      note: 'Evergreen understorey tree, centuries old. The box tree moth strips it bare.' }),
  tr({ id: 'carpinus', name: 'Hornbeam', latin: 'Carpinus betulus',
      rootDepth: 3, droughtTol: 0.45, rgr: 0.85, shadeTol: 0.6, palatability: 0.3,
      fire: 'resprout', lifespan: 150, height: 22, hue: 0.27, sat: 0.34, deciduous: true,
      note: 'Fast broadleaf of the lower slopes. Closes a gap in a few decades.' }),
  tr({ id: 'fagus', name: 'Oriental beech', latin: 'Fagus orientalis',
      rootDepth: 3.5, droughtTol: 0.35, rgr: 0.5, shadeTol: 0.82, palatability: 0.2,
      dispersal: 'animal', lifespan: 300, height: 30, hue: 0.26, sat: 0.34, deciduous: true,
      note: 'The canopy giant of the Colchic forest, and the shade box grows under.' }),
  tr({ id: 'taxus', name: 'Yew', latin: 'Taxus baccata',
      rootDepth: 2.5, droughtTol: 0.45, rgr: 0.25, shadeTol: 0.9, palatability: 0.1,
      dispersal: 'animal', fire: 'resprout', lifespan: 1000, height: 12, hue: 0.36, sat: 0.3,
      crown: 'cone', crownRatio: 0.6, crownDepth: 2.2,
      note: 'Grows with box in the Khosta grove. Slow beyond any human timescale.' }),
];

export const ALPINE_SPECIES = [   // Baksan valley, Elbrus
  g({ id: 'festuca_v', name: 'Variegated fescue', latin: 'Festuca varia',
      rootDepth: 0.7, droughtTol: 0.45, rgr: 1.5, palatability: 0.45, lifespan: 25,
      height: 0.4, hue: 0.2, sat: 0.32,
      note: 'Dense tussocks that hold the steep subalpine slopes together.' }),
  g({ id: 'alchemilla', name: 'Lady\'s mantle', latin: 'Alchemilla caucasica',
      rootDepth: 0.5, droughtTol: 0.35, rgr: 2.0, palatability: 0.65, lifespan: 15,
      height: 0.25, hue: 0.25, sat: 0.38,
      note: 'A palatable meadow forb. First to go under heavy grazing.' }),
  g({ id: 'nardus', name: 'Mat-grass', latin: 'Nardus stricta',
      rootDepth: 0.5, droughtTol: 0.5, rgr: 1.4, palatability: 0.1, lifespan: 25,
      height: 0.2, hue: 0.16, sat: 0.24,
      note: 'Wiry and unpalatable. Overgrazed pasture turns to it.' }),
  sh({ id: 'rhododendron', name: 'Caucasian rhododendron', latin: 'Rhododendron caucasicum',
      rootDepth: 0.8, droughtTol: 0.4, rgr: 0.6, palatability: 0.02, lifespan: 60,
      height: 1.0, hue: 0.3, sat: 0.3,
      note: 'Evergreen thickets under the snow on north faces.' }),
  tr({ id: 'pinus_h', name: 'Caucasian pine', latin: 'Pinus sylvestris var. hamata',
      rootDepth: 2.5, droughtTol: 0.55, rgr: 0.55, shadeTol: 0.2, palatability: 0.2,
      lifespan: 250, height: 22, hue: 0.34, sat: 0.28, crown: 'cone', crownRatio: 0.55, crownDepth: 2.4,
      note: 'Forms the treeline on the Baksan slopes.' }),
  tr({ id: 'betula_l', name: 'Litwinow birch', latin: 'Betula litwinowii',
      rootDepth: 2, droughtTol: 0.4, rgr: 0.9, shadeTol: 0.2, palatability: 0.4,
      fire: 'resprout', lifespan: 120, height: 10, hue: 0.24, sat: 0.32, deciduous: true,
      note: 'Crooked subalpine birch, the first tree above the pines.' }),
];

export const TAIGA_SPECIES = [   // Yenisei taiga, Krasnoyarsk
  g({ id: 'calamagrostis_a', name: 'Reed grass', latin: 'Calamagrostis arundinacea',
      rootDepth: 0.8, droughtTol: 0.45, rgr: 3.5, palatability: 0.3, lifespan: 10,
      height: 1.0, hue: 0.18, sat: 0.32,
      note: 'Floods the light under a dead stand. Cures to fuel by autumn.' }),
  g({ id: 'pleurozium', name: 'Feather moss', latin: 'Pleurozium schreberi',
      rootDepth: 0.05, droughtTol: 0.2, rgr: 1.0, shadeTol: 0.85, palatability: 0, lifespan: 40,
      germMoisture: 0.45, fire: 'killed', height: 0.08, hue: 0.22, sat: 0.4, moss: true,
      note: 'The green carpet of closed taiga. Needs the shade.' }),
  sh({ id: 'vaccinium', name: 'Bilberry', latin: 'Vaccinium myrtillus',
      rootDepth: 0.5, droughtTol: 0.35, rgr: 0.8, shadeTol: 0.75, palatability: 0.3, lifespan: 30,
      height: 0.35, hue: 0.28, sat: 0.36,
      note: 'Dwarf shrub layer under the conifers.' }),
  tr({ id: 'abies', name: 'Siberian fir', latin: 'Abies sibirica',
      rootDepth: 2, droughtTol: 0.35, rgr: 0.6, shadeTol: 0.85, palatability: 0.15,
      lifespan: 200, height: 30, hue: 0.37, sat: 0.3, pestHost: true,
      crown: 'cone', crownRatio: 0.38, crownDepth: 3.6,
      note: 'Shade-tolerant dark conifer. The silk moth\'s preferred food.' }),
  tr({ id: 'pinus_sib', name: 'Siberian pine', latin: 'Pinus sibirica',
      rootDepth: 3, droughtTol: 0.45, rgr: 0.45, shadeTol: 0.6, palatability: 0.15,
      dispersal: 'animal', lifespan: 500, height: 35, hue: 0.35, sat: 0.28, pestHost: true,
      crown: 'cone', crownRatio: 0.5, crownDepth: 2.6,
      note: '"Siberian cedar." Seeds carried by nutcrackers; the moth\'s second host.' }),
  tr({ id: 'picea_o', name: 'Siberian spruce', latin: 'Picea obovata',
      rootDepth: 1.5, droughtTol: 0.35, rgr: 0.55, shadeTol: 0.8, palatability: 0.15,
      lifespan: 250, height: 30, hue: 0.38, sat: 0.26,
      crown: 'cone', crownRatio: 0.36, crownDepth: 3.8,
      note: 'Also eaten in big outbreaks, but less than fir and Siberian pine.' }),
  tr({ id: 'larix', name: 'Siberian larch', latin: 'Larix sibirica',
      rootDepth: 3, droughtTol: 0.6, rgr: 0.9, shadeTol: 0.15, palatability: 0.25,
      fire: 'resprout', lifespan: 400, height: 35, hue: 0.27, sat: 0.32, deciduous: true,
      crown: 'cone', crownRatio: 0.45, crownDepth: 2.6,
      note: 'A conifer that drops its needles. Thick bark survives ground fire.' }),
  tr({ id: 'betula_pd', name: 'Silver birch', latin: 'Betula pendula',
      rootDepth: 2, droughtTol: 0.45, rgr: 1.3, shadeTol: 0.15, palatability: 0.4,
      fire: 'resprout', lifespan: 100, height: 25, hue: 0.24, sat: 0.34, deciduous: true,
      crownRatio: 1.2, crownDepth: 1.0,
      note: 'Pioneer of every gap the conifers leave. The moth does not touch it.' }),
];

export const TUNDRA_SPECIES = [   // Kolyma lowland, Chersky
  g({ id: 'moss_t', name: 'Tundra mosses', latin: 'Sphagnum, Aulacomnium spp.',
      rootDepth: 0.05, droughtTol: 0.2, rgr: 1.2, shadeTol: 0.5, palatability: 0, lifespan: 40,
      germMoisture: 0.45, fire: 'killed', height: 0.1, hue: 0.19, sat: 0.4, moss: true,
      note: 'Insulates the frozen ground in summer. Trampled flat by large herds.' }),
  g({ id: 'eriophorum_t', name: 'Tussock cottongrass', latin: 'Eriophorum vaginatum',
      rootDepth: 0.4, droughtTol: 0.25, rgr: 1.5, palatability: 0.35, lifespan: 20,
      germMoisture: 0.45, height: 0.35, hue: 0.18, sat: 0.3,
      note: 'The tussocks of the wet tundra.' }),
  g({ id: 'poa', name: 'Arctic bluegrass', latin: 'Poa arctica',
      rootDepth: 0.5, droughtTol: 0.4, rgr: 2.2, palatability: 0.7, lifespan: 12,
      germMoisture: 0.38, height: 0.35, hue: 0.22, sat: 0.34, nReq: 0.5,
      note: 'Grows fast under grazing and dung: the grass of the "mammoth steppe".' }),
  sh({ id: 'salix_p', name: 'Diamond-leaf willow', latin: 'Salix pulchra',
      rootDepth: 0.8, droughtTol: 0.3, rgr: 1.4, shadeTol: 0.3, palatability: 0.6, lifespan: 40,
      height: 1.5, hue: 0.26, sat: 0.32,
      note: 'Spreads as summers warm. Traps snow, which keeps the ground beneath it warmer.' }),
  sh({ id: 'betula_n', name: 'Dwarf birch', latin: 'Betula nana',
      rootDepth: 0.6, droughtTol: 0.35, rgr: 1.0, shadeTol: 0.3, palatability: 0.3, lifespan: 50,
      height: 0.8, hue: 0.24, sat: 0.3,
      note: 'Shrub tundra\'s other half. Spreading north with warming.' }),
  tr({ id: 'larix_c', name: 'Cajander larch', latin: 'Larix cajanderi',
      rootDepth: 1.2, droughtTol: 0.5, rgr: 0.5, shadeTol: 0.15, palatability: 0.25,
      fire: 'resprout', lifespan: 300, height: 12, hue: 0.27, sat: 0.3, deciduous: true,
      crown: 'cone', crownRatio: 0.5, crownDepth: 2.4,
      note: 'Shallow-rooted over the permafrost table. The northern edge of the forest.' }),
];

export const KOLA_SPECIES = [   // Monchegorsk; saltTol here is metal tolerance
  g({ id: 'deschampsia', name: 'Wavy hair-grass', latin: 'Deschampsia flexuosa',
      rootDepth: 0.4, droughtTol: 0.5, saltTol: 0.55, rgr: 2.0, palatability: 0.4, lifespan: 15,
      height: 0.4, hue: 0.2, sat: 0.3,
      note: 'Metal-tolerant grass, and the first plant back on the barrens.' }),
  g({ id: 'cladonia', name: 'Reindeer lichen', latin: 'Cladonia rangiferina',
      rootDepth: 0.03, droughtTol: 0.7, saltTol: 0.05, rgr: 0.4, shadeTol: 0.4, palatability: 0.5,
      lifespan: 50, germMoisture: 0.3, fire: 'killed', height: 0.08, hue: 0.14, sat: 0.12, moss: true,
      note: 'Killed by sulphur dioxide at very low levels. Its return means the air is clean.' }),
  sh({ id: 'empetrum', name: 'Crowberry', latin: 'Empetrum hermaphroditum',
      rootDepth: 0.4, droughtTol: 0.6, saltTol: 0.45, rgr: 0.7, palatability: 0.1, lifespan: 40,
      height: 0.2, hue: 0.3, sat: 0.3,
      note: 'Evergreen dwarf shrub that tolerates the contaminated litter.' }),
  sh({ id: 'vaccinium_k', name: 'Bilberry', latin: 'Vaccinium myrtillus',
      rootDepth: 0.5, droughtTol: 0.35, saltTol: 0.25, rgr: 0.8, shadeTol: 0.7, palatability: 0.3, lifespan: 30,
      height: 0.3, hue: 0.28, sat: 0.34,
      note: 'Returns once the soil is less toxic and some shade is back.' }),
  tr({ id: 'betula_c', name: 'Mountain birch', latin: 'Betula pubescens subsp. czerepanovii',
      rootDepth: 1.5, droughtTol: 0.5, saltTol: 0.4, rgr: 0.9, shadeTol: 0.2, palatability: 0.4,
      fire: 'resprout', lifespan: 100, height: 7, hue: 0.24, sat: 0.32, deciduous: true,
      crownRatio: 1.4, crownDepth: 0.9,
      note: 'Multi-stemmed northern birch. The most tolerant tree on this site.' }),
  tr({ id: 'pinus_k', needles: true, name: 'Scots pine', latin: 'Pinus sylvestris',
      rootDepth: 2.5, droughtTol: 0.6, saltTol: 0.2, rgr: 0.55, shadeTol: 0.2, palatability: 0.2,
      lifespan: 300, height: 15, hue: 0.33, sat: 0.28, crownRatio: 1.3, crownDepth: 0.85,
      note: 'Needles scorch in the sulphur plume. Grows back where emissions fell.' }),
  tr({ id: 'picea_k', name: 'Siberian spruce', latin: 'Picea obovata',
      rootDepth: 1.2, droughtTol: 0.35, saltTol: 0.1, rgr: 0.45, shadeTol: 0.75, palatability: 0.15,
      lifespan: 250, height: 14, hue: 0.38, sat: 0.26, crown: 'cone', crownRatio: 0.4, crownDepth: 3.2,
      note: 'The most sensitive conifer here. The last to return.' }),
];

export const SPECIES_SETS = {
  sahel: SAHEL_SPECIES,
  mangrove: MANGROVE_SPECIES,
  forest: FOREST_SPECIES,
  steppe: STEPPE_SPECIES,
  chernozem: CHERNOZEM_SPECIES,
  peat: PEAT_SPECIES,
  colchic: COLCHIC_SPECIES,
  alpine: ALPINE_SPECIES,
  taiga: TAIGA_SPECIES,
  tundra: TUNDRA_SPECIES,
  kola: KOLA_SPECIES,
};
