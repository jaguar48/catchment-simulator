// ════════════════════════════════════════════════════════════════════════════
//  SOIL PROFILES
//  The soil each site stands on, horizon by horizon, as a soil scientist would
//  describe a pit dug there. These are the textbook profiles for each soil
//  type in its region (FAO WRB names, with the Russian classification where it
//  is the one people know), not a survey of the exact spot. Depths are
//  typical, in metres, and every boundary varies by tens of centimetres in the
//  field. The landing page names each site's soil from here.
// ════════════════════════════════════════════════════════════════════════════

export const PROFILE_DEPTH = 2.0;   // metres described for every site

export const SOILS = {
  sahel: {
    name: 'Sandy soil over ironstone', wrb: 'Lixisol on ferricrete',
    horizons: [
      { to: 0.15, label: 'Sandy topsoil', note: 'Seals into a crust when bare', c: '#C9A276', end: 'clear', marks: ['grains'] },
      { to: 0.7, label: 'Red sandy clay', c: '#B06640', end: 'wavy', marks: ['roots'] },
      { to: 1.15, label: 'Laterite ironpan', note: 'Hard enough to build with', c: '#7A3B22', end: 'wavy', marks: ['nodules'] },
      { to: 2, label: 'Weathered sandstone', c: '#C59D79', end: 'diffuse', marks: ['stones'] },
    ],
    rock: { label: 'Sandstone', c: '#B08D6E', marks: ['beds'] },
  },
  delta: {
    name: 'Mangrove mud', wrb: 'Sulfidic Gleysol',
    horizons: [
      { to: 0.08, label: 'Oxidised mud film', c: '#6C5A40', end: 'sharp' },
      { to: 0.8, label: 'Grey mud and root mat', note: 'Under the tide twice a day', c: '#5E6763', end: 'diffuse', marks: ['roots', 'roots'] },
      { to: 1.6, label: 'Black sulfidic mud', note: 'Turns to acid if drained', c: '#2E3431', end: 'clear', marks: ['mottles'] },
      { to: 2, label: 'Delta sand', c: '#A3987E', end: 'diffuse', marks: ['grains'] },
    ],
    rock: { label: 'Delta sand', c: '#A3987E', marks: ['grains'] },
  },
  rainforest: {
    name: 'Deep red forest soil', wrb: 'Acrisol',
    horizons: [
      { to: 0.06, label: 'Leaf litter', c: '#3B2C1E', end: 'sharp' },
      { to: 0.22, label: 'Thin humus', note: 'Almost all the nutrients are here', c: '#5A3D28', end: 'clear', marks: ['roots', 'roots'] },
      { to: 1.3, label: 'Red clay subsoil', c: '#A14A2B', end: 'diffuse', marks: ['roots'] },
      { to: 2, label: 'Mottled saprolite', c: '#C07A4D', end: 'diffuse', marks: ['mottles'] },
    ],
    rock: { label: 'Gneiss', c: '#8B7E74', marks: ['blocks'] },
  },
  sochi: {
    name: 'Yellow forest soil', wrb: 'Acrisol (zheltozem)',
    horizons: [
      { to: 0.05, label: 'Leaf litter', c: '#463724', end: 'sharp' },
      { to: 0.3, label: 'Dark humus', c: '#4D3A27', end: 'clear', marks: ['roots', 'roots'] },
      { to: 1.1, label: 'Yellow clay', note: 'Coloured by hydrated iron', c: '#C1964A', end: 'wavy', marks: ['roots'] },
      { to: 2, label: 'Shale and sandstone', c: '#8C8374', end: 'clear', marks: ['beds', 'stones'] },
    ],
    rock: { label: 'Flysch bedrock', c: '#7D766B', marks: ['beds'] },
  },
  elbrus: {
    name: 'Thin mountain meadow soil', wrb: 'Leptosol',
    horizons: [
      { to: 0.1, label: 'Turf', c: '#3E3A26', end: 'clear', marks: ['roots', 'roots'] },
      { to: 0.35, label: 'Dark humus', c: '#3A332A', end: 'wavy', marks: ['stones'] },
      { to: 0.9, label: 'Stony moraine', note: 'Left by the retreating ice', c: '#8B8378', end: 'wavy', marks: ['stones', 'stones'] },
    ],
    rock: { label: 'Granite and volcanic rock', c: '#6B6864', marks: ['blocks'] },
  },
  kuban: {
    name: 'Chernozem, the black earth', wrb: 'Chernozem',
    horizons: [
      { to: 0.25, label: 'Ploughed layer', c: '#2C251F', end: 'sharp', marks: ['grains'] },
      { to: 0.95, label: 'Black humus', note: 'A metre of it, built by steppe grass roots', c: '#1F1A16', end: 'tongued', marks: ['roots', 'burrows'] },
      { to: 1.35, label: 'Transition with old burrows', c: '#4B3D2E', end: 'diffuse', marks: ['burrows'] },
      { to: 2, label: 'Loess with lime flecks', c: '#B39A72', end: 'diffuse', marks: ['flecks', 'burrows'] },
    ],
    rock: { label: 'Loess', c: '#B39A72', marks: ['flecks'] },
  },
  kalmykia: {
    name: 'Light chestnut soil and solonetz', wrb: 'Kastanozem and Solonetz',
    horizons: [
      { to: 0.12, label: 'Loose sand', note: 'Moves once the grass is gone', c: '#D2B78C', end: 'wavy', marks: ['grains'] },
      { to: 0.3, label: 'Pale chestnut topsoil', c: '#977653', end: 'clear', marks: ['roots'] },
      { to: 0.7, label: 'Dense salty clay', note: 'Columns that roots cannot get through', c: '#7A5B43', end: 'clear', marks: ['columns'] },
      { to: 1.1, label: 'Salt and gypsum', c: '#C3B39A', end: 'diffuse', marks: ['flecks', 'flecks'] },
      { to: 2, label: 'Old Caspian sea sand', c: '#CBB791', end: 'diffuse', marks: ['grains'] },
    ],
    rock: { label: 'Marine sand', c: '#CBB791', marks: ['grains'] },
  },
  meshchera: {
    name: 'Drained peat', wrb: 'Histosol',
    horizons: [
      { to: 0.2, label: 'Dried peat', note: 'The layer that burns', c: '#3A2A1E', end: 'clear', marks: ['cracks'] },
      { to: 0.9, label: 'Moss peat', c: '#6A4A2C', end: 'diffuse', marks: ['fibres'] },
      { to: 1.5, label: 'Dark decomposed peat', note: 'About 9,000 years of moss', c: '#3B2919', end: 'clear', marks: ['fibres'] },
      { to: 2, label: 'Glacial outwash sand', c: '#CBBC9A', end: 'diffuse', marks: ['grains'] },
    ],
    rock: { label: 'Outwash sand', c: '#CBBC9A', marks: ['grains'] },
  },
  taiga: {
    name: 'Podzol', wrb: 'Podzol',
    horizons: [
      { to: 0.08, label: 'Needle litter', c: '#4A3927', end: 'sharp', marks: ['fibres'] },
      { to: 0.25, label: 'Ash-grey leached layer', note: 'Acid from the needles washes it out', c: '#B8B2A5', end: 'tongued' },
      { to: 0.6, label: 'Rusty iron layer', c: '#985830', end: 'diffuse', marks: ['roots'] },
      { to: 2, label: 'Sandy loam', c: '#B5946A', end: 'diffuse', marks: ['stones'] },
    ],
    rock: { label: 'Sandy loam', c: '#B5946A', marks: ['stones'] },
  },
  kola: {
    name: 'Podzol on glacial till', wrb: 'Podzol, metal-contaminated',
    horizons: [
      { to: 0.05, label: 'Litter with nickel and copper', note: 'Where the smelter fallout stays', c: '#2D2925', end: 'sharp' },
      { to: 0.2, label: 'Bleached layer', c: '#BCB6AD', end: 'tongued' },
      { to: 0.5, label: 'Rusty iron layer', c: '#9B5F35', end: 'diffuse' },
      { to: 2, label: 'Stony glacial till', c: '#8C8478', end: 'diffuse', marks: ['stones', 'stones'] },
    ],
    rock: { label: 'Granite and gabbro', c: '#5B5856', marks: ['blocks'] },
  },
  kolyma: {
    name: 'Permafrost', wrb: 'Cryosol',
    // the active layer deepens with warming: these are its depths in each scenario
    activeLayer: { past: 0.38, today: 0.5, future: 0.72 },
    horizons: [
      { to: 0.12, label: 'Moss and peat', c: '#5A5131', end: 'clear', marks: ['fibres'] },
      { to: 'active', label: 'Active layer', note: 'Thaws every summer', c: '#7B6549', end: 'wavy', marks: ['roots'] },
      { to: 2, label: 'Ice-rich permafrost', note: 'Frozen since the last ice age', c: '#8E979A', end: 'diffuse', marks: ['ice'] },
    ],
    rock: { label: 'Frozen silt', c: '#8E979A', marks: ['ice'] },
  },
};

// Short names, the Russian spelling where there is one, and each site's tone
export const SITE_CARD = {
  sahel:      { short: 'Tahoua', tone: '#9A4B2A' },
  delta:      { short: 'Bonny', tone: '#2F5D57' },
  rainforest: { short: 'Oban Hills', tone: '#8B3A1E' },
  sochi:      { short: 'Sochi', ru: 'Сочи', tone: '#2D5E7E' },
  elbrus:     { short: 'Elbrus', ru: 'Эльбрус', tone: '#47627F' },
  kuban:      { short: 'Kuban', ru: 'Кубань', tone: '#2A241E' },
  kalmykia:   { short: 'Kalmykia', ru: 'Калмыкия', tone: '#86603D' },
  meshchera:  { short: 'Meshchera', ru: 'Мещёра', tone: '#5A3A22' },
  taiga:      { short: 'Yenisei', ru: 'Енисей', tone: '#3B5838' },
  kola:       { short: 'Kola', ru: 'Кольский', tone: '#555A68' },
  kolyma:     { short: 'Kolyma', ru: 'Колыма', tone: '#466473' },
};

// Horizons for one site and scenario, with numeric depths
export function horizonsFor(id, scenario = 'today') {
  const s = SOILS[id];
  if (!s) return [];
  const active = s.activeLayer?.[scenario] ?? s.activeLayer?.today;
  let from = 0;
  return s.horizons.map(h => {
    const to = h.to === 'active' ? active : h.to;
    const out = { ...h, from, to };
    from = to;
    return out;
  });
}
