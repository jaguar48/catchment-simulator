// ════════════════════════════════════════════════════════════════════════════
//  RUSSIA — EIGHT PLACES, EIGHT WAYS A CHANGING CLIMATE MEETS THE LAND
//
//  Black Sea coast, Caucasus glaciers, southern steppe and grain belt, the
//  peat bogs east of Moscow, Siberian taiga, Arctic permafrost and the Kola
//  smelter barrens. Each level carries:
//
//    climate.trend    the site's measured warming (see config/sites.js)
//    climate.worse    what that warming has made harder here
//    climate.better   what it has made easier, where the sources say so
//    climate.people   what has actually been done about it
//    climate.sources  where every number came from
//
//  Statements tagged (model) are what this simulation shows, not a citation.
//  Advisors are fictional characters.
// ════════════════════════════════════════════════════════════════════════════

import { PRESSURES } from './pressures.js';

// Authored fallback objectives, in the same shape as the measured ones. They
// are replaced by calibrated targets (config/targets.js) once `npm run
// calibrate` has been run for the level.
const obj = (stat, dir, target, label, impact) => ({
  id: stat, stat, label, impact, target,
  test: s => (dir === 'up' ? (s[stat] ?? 0) >= target : (s[stat] ?? 0) <= target),
  progress: s => {
    const v = s[stat] ?? 0;
    return dir === 'up' ? (target > 0 ? v / target : 1) : Math.max(0, Math.min(1, (target * 2 - v) / target));
  },
});

const flatSky = { mountains: false };

export const KALMYKIA = {
  calibrate: { stats: ['perennialExtent', 'nativeCover', 'crust', 'matureTrees'] },
  demoPlan: ['fence', 'seed', 'plant', 'seed', 'fence'],
  id: 'kalmykia', region: 'south', pressure: PRESSURES.kalmykia,
  name: 'The Black Lands', subtitle: 'Kalmykia, Europe\'s first human-made desert',
  blurb: 'Feather-grass steppe grazed down to moving sand, recovered once, and slipping again in the dry years.',
  terrain: {
    size: 900, baseElevation: 20, relief: 14, macroScale: 0.0016, detailScale: 0.012, detailAmp: 1.6,
    tilt: 0.004,
    channel: { depth: 1.5, width: 18, sinuosity: 30, wavelength: 0.006, branches: 2, seed: 41 },
    dunes: { amp: 7, wavelength: 0.016, angle: 0.4, sharpness: 1.5 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 20000, erosionStrength: 0.12,
  },
  site: 'elista', materials: 'steppe', speciesSet: 'steppe',
  palette: {
    sand: 0xc2ad86, bare: 0xa88f66, rock: 0x8f7a5c, crust: 0xb39d7a,
    grass: 0x9c9a5a, lush: 0x6f7d44, shade: 0x4f5734,
    sky: { turbidity: 7.5, rayleigh: 1.4, mie: 0.01 }, fog: { color: 0xd7cdb4, density: 0.0008 },
    exposure: 1.02,
  },
  treatments: ['seed', 'plant', 'fence', 'agree'],
  toolText: {
    plant: { sub: 'Shelterbelt saplings: Russian olive, elm' },
    fence: { sub: 'Rest a paddock from the flocks' },
    agree: { name: 'Agree a grazing plan', sub: 'Meet the sheep farmers', desc: 'Lower stocking and rotation across the whole range, including ground you cannot fence. Lapses unless renewed.' },
  },
  livestock: 1.6,
  maxStemsPerHa: 60, remnantStemsPerHa: 0.6,
  horizon: flatSky, startFunds: 1100, yearsAllowed: 30,
  objectives: [
    obj('perennialExtent', 'up', 0.2, 'Perennial grass across 20% of the range',
      'Bunchgrass roots are what hold the sand. Annuals die back and let it move.'),
    obj('nativeCover', 'up', 0.12, 'Native ground cover over 12%',
      'Cover is the difference between steppe and moving sand.'),
  ],
  climate: {
    headline: 'Hotter summers dry the soil out faster, just as the flocks are growing again.',
    worse: [
      'Since the 2010s, dry years and growing herds have set the sands moving again, after two decades of recovery (Surkova et al. 2022).',
      'Bare sand brings gerbils, and with them a renewed risk of plague in the steppe (Surkova et al. 2022).',
      'Warmer air takes more water back: the same 390 mm of rain leaves less in the soil each decade (model).',
    ],
    better: [
      'No climate benefit for this pasture was found in the sources used here.',
    ],
    people: [
      'By the late 1980s, 47.8% of Kalmykia was strongly degraded (Ochir-Goryaeva et al. 2020).',
      'When flocks shrank in the 1990s, bare ground fell from about 15,000 km² (1985) to under 5,000 km² (2011), helped by sowing and UN-supported planting on the dunes (Ochir-Goryaeva et al. 2020).',
      'The Chernye Zemli reserve became a UNESCO biosphere reserve in 1993.',
    ],
    sources: [
      'Surkova G.V. et al. (2022) Priroda, no. 8',
      'Ochir-Goryaeva M.A. et al. (2020) Oriental Studies',
      'Roshydromet / Institute of Global Climate and Ecology: Russia warmed 0.51 °C per decade, 1976–2020',
      ['Elista 1991–2020 normals', 'https://en.wikipedia.org/wiki/Elista'],
    ],
  },
};

export const KUBAN = {
  calibrate: { mode: 'full', stats: ['perennialExtent', 'matureTrees', 'loss', 'nativeCover'] },
  demoPlan: ['fence', 'seed', 'plant', 'weed', 'plant', 'bund'],
  id: 'kuban', region: 'south', pressure: PRESSURES.kuban,
  name: 'The Grain Belt', subtitle: 'Kuban chernozem, Krasnodar Krai',
  blurb: 'The richest soil in Europe, ploughed to the edge, under summers that are getting hotter and drier.',
  terrain: {
    size: 800, baseElevation: 40, relief: 12, macroScale: 0.0018, detailScale: 0.01, detailAmp: 0.8,
    tilt: 0.012,
    channel: { depth: 4, width: 20, sinuosity: 28, wavelength: 0.006, branches: 3, seed: 17 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 40000, erosionStrength: 0.25,
  },
  site: 'krasnodar', materials: 'chernozem', speciesSet: 'chernozem',
  crop: { green: 0x6f8f3c, gold: 0xc8a659, stubble: 0x9c8762 },
  palette: {
    sand: 0x4a3c30, bare: 0x3b3027, rock: 0x6b5a48, crust: 0x5c4c3c,
    grass: 0xa49a4e, lush: 0x667d34, shade: 0x3e4a26,
    sky: { turbidity: 5.5, rayleigh: 1.8, mie: 0.008 }, fog: { color: 0xcbd2d4, density: 0.0007 },
    exposure: 1.0,
  },
  treatments: ['plant', 'seed', 'weed', 'fence', 'bund', 'agree'],
  toolText: {
    plant: { name: 'Plant a shelterbelt', short: 'Shelterbelt', sub: 'Oak, black locust, field maple' },
    seed: { sub: 'Perennial grass for strips and waterways' },
    weed: { name: 'Pull ragweed', short: 'Pull ragweed', sub: 'Ambrosia artemisiifolia' },
    fence: { name: 'Set-aside strip', short: 'Set-aside', sub: 'Taken out of cultivation for good',
             rule: 'The plough no longer reaches it, and that is land that grows no crop.',
             desc: 'Stops tillage on the ground you draw, so grass and trees there can last.' },
    bund: { name: 'Contour bank', short: 'Contour bank', sub: 'Earth bank across the slope' },
    agree: { name: 'Agree no-till farming', sub: 'Meet the farm managers',
             desc: 'Less ploughing and cover crops across the whole field. Lapses unless renewed.' },
  },
  livestock: 0, wildlife: false,
  // farmers give up a strip of field more readily than herders give up range
  fenceConsent: 0.3,
  maxStemsPerHa: 140, remnantStemsPerHa: 1.0,
  horizon: flatSky, startFunds: 1300, yearsAllowed: 30,
  objectives: [
    obj('perennialExtent', 'up', 0.12, 'Permanent grass on 12% of the field',
      'Grass strips and waterways stop the black soil leaving in summer storms.'),
    obj('matureTrees', 'up', 60, 'Grow about 60 shelterbelt trees',
      'A belt of trees cuts wind across the field and holds snow on it in winter.'),
  ],
  climate: {
    headline: 'A longer season, but hotter, drier summers: 2025 was a disaster year.',
    worse: [
      'The 2025 drought cost Krasnodar Krai about 46 billion roubles (~$572m) and about 2.8 Mt of grain, with emergencies in 9 districts (Moscow Times, 20 Aug 2025).',
      'Kuban wheat yields fell from 64.7 to 48.8 centners per hectare (bne IntelliNews, 3 Aug 2025).',
      'Summer rainfall has been falling across southern European Russia (Roshydromet).',
    ],
    better: [
      'Warmer winters lengthen the frost-free season (model: count the growing days).',
      'Russia\'s grain belt is moving north: Ryazan, Kursk and Tambov had stronger 2025 harvests while Kuban lost (bne IntelliNews, 3 Aug 2025). Good for them, not for here.',
    ],
    people: [
      'Forest shelterbelts were planted across the southern steppe from the late 1940s to stop dust storms and hold snow on the fields.',
      'No-till and cover crops keep the soil covered between harvests.',
    ],
    sources: [
      'The Moscow Times, 20 August 2025',
      'bne IntelliNews, 3 August 2025',
      'Roshydromet / Institute of Global Climate and Ecology',
      ['Krasnodar 1991–2020 normals', 'https://en.wikipedia.org/wiki/Climate_of_Krasnodar'],
    ],
  },
};

export const MESHCHERA = {
  calibrate: { mode: 'wide', stats: ['invasive', 'rewetShare', 'nativeCover'] },
  demoPlan: ['rewet', 'seed', 'rewet', 'firebreak', 'seed'],
  id: 'meshchera', region: 'centre', pressure: PRESSURES.meshchera,
  name: 'The Smoke Bogs', subtitle: 'Drained peatland, Shatura, Moscow Oblast',
  blurb: 'Peat dug for a power station, drained and left. In the 2010 heatwave it burned and Moscow choked.',
  terrain: {
    size: 700, baseElevation: 125, relief: 3, macroScale: 0.003, detailScale: 0.02, detailAmp: 0.5,
    tilt: 0.002,
    channel: { depth: 1.6, width: 6, sinuosity: 4, wavelength: 0.02, branches: 10, seed: 9 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 8000, erosionStrength: 0.05,
  },
  site: 'shatura', materials: 'peat', speciesSet: 'peat',
  palette: {
    sand: 0x5a4636, bare: 0x4a3a2e, rock: 0x6a5e50, crust: 0x6b5644,
    grass: 0x8c8a4a, lush: 0x56702e, shade: 0x34442a,
    sky: { turbidity: 4.5, rayleigh: 2.0, mie: 0.009 }, fog: { color: 0xc4c8c4, density: 0.0009 },
    exposure: 0.95,
  },
  treatments: ['rewet', 'seed', 'plant', 'firebreak', 'agree'],
  toolText: {
    seed: { sub: 'Moss fragments and cottongrass' },
    agree: { name: 'Agree a burning ban', sub: 'Meet the villages and dacha owners',
             desc: 'Fewer spring grass fires across the whole site. Lapses unless renewed.' },
  },
  livestock: 0, wildlife: false,
  maxStemsPerHa: 300, remnantStemsPerHa: 8,
  remnantMix: { betula_p: 0.65, pinus_s: 0.35 },
  standingForest: true,
  horizon: flatSky, startFunds: 1300, yearsAllowed: 30,
  objectives: [
    obj('rewetShare', 'up', 0.25, 'Rewet a quarter of the old peat field',
      'Wet peat cannot burn. Every hectare rewetted is a hectare that will not smoke over Moscow.'),
    obj('invasive', 'down', 0.15, 'Hold small-reed under 15%',
      'Reed-grass on dry peat is next spring\'s fire.'),
  ],
  climate: {
    headline: 'Hotter summers turn drained peat into fuel. 2010 showed what that means.',
    worse: [
      'In 2010 Moscow reached 38.2 °C on 29 July, its all-time record, after the hottest summer measured there.',
      'By the end of July 2010 more than 40 peat fires were burning south and east of Moscow, and pollution reached five times normal (Met Office).',
      'Moscow officials reported nearly 11,000 deaths during the summer heatwave (AFP, 17 Sep 2010).',
      'Moscow\'s decade-average temperature rose from 4.8 °C (1969–78) to 6.8 °C (2009–18).',
    ],
    better: [
      'Nothing here gains: a warmer, drier summer is exactly what dry peat needs to burn.',
    ],
    people: [
      'After 2010 more than 40,000 ha of drained peatland in Moscow Oblast were rewetted, with about 5,000 ha more in Tver, supported by German climate funding through KfW with Wetlands International, the Succow Foundation, Greifswald and the RAS Institute of Forest Science.',
      'When fires broke out in 2014, those in rewetted Tver peatlands were contained.',
    ],
    sources: [
      ['Climate of Moscow (VDNKh normals, 2010 records)', 'https://en.wikipedia.org/wiki/Climate_of_Moscow'],
      ['Met Office case study: the 2010 Russian heatwave', 'https://weather.metoffice.gov.uk/learn-about/weather/case-studies/russian-heatwave'],
      ['AFP via SEJ, 17 Sep 2010', 'https://www.sej.org/node/6256'],
      'Wetlands International / Succow Foundation: peatland rewetting in European Russia',
    ],
  },
};

export const SOCHI = {
  calibrate: { stats: ['hostTrees', 'canopy', 'loss', 'bio'] },
  demoPlan: ['protect', 'plant', 'protect', 'seed'],
  id: 'sochi', region: 'south', pressure: PRESSURES.sochi,
  name: 'The Box Forest', subtitle: 'Colchic forest on the Black Sea, Sochi',
  blurb: 'Centuries-old evergreen box under beech and hornbeam, and a moth that arrived with the Olympics.',
  terrain: {
    size: 700, baseElevation: 60, relief: 90, macroScale: 0.003, detailScale: 0.011, detailAmp: 7,
    tilt: 0.12,
    channel: { depth: 26, width: 16, sinuosity: 34, wavelength: 0.0065, branches: 8, seed: 31 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 100000, erosionStrength: 0.42,
    sea: { level: 14 },
  },
  site: 'sochi', materials: 'colchic', speciesSet: 'colchic',
  palette: {
    sand: 0x8a7258, bare: 0x6e5a44, rock: 0x77705f, crust: 0x8a7a62,
    grass: 0x4f6e2a, lush: 0x2c4c22, shade: 0x1a321a,
    sky: { turbidity: 3.8, rayleigh: 2.5, mie: 0.007 }, fog: { color: 0xb4c4c8, density: 0.0009 },
    exposure: 0.92,
  },
  waterColor: { shallow: [0.20, 0.36, 0.40], deep: [0.03, 0.12, 0.20] },
  treatments: ['protect', 'plant', 'seed', 'agree'],
  toolText: {
    plant: { sub: 'Nursery box, hornbeam, beech, yew' },
    agree: { name: 'Quarantine on box imports', sub: 'Meet the nurseries and the city',
             desc: 'Stops infested plants arriving and slows clearing at the forest edge. Lapses unless renewed.' },
  },
  livestock: 0, wildlife: false,
  maxStemsPerHa: 450, remnantStemsPerHa: 220, litter: 0.8,
  remnantMix: { buxus: 0.4, carpinus: 0.25, fagus: 0.25, taxus: 0.1 },
  standingForest: true,
  hostNoun: 'mature box trees',
  scenarioNotes: {
    past: 'Here, the moth does not arrive until 2012, after a run that starts in 1985 has ended. Play it to see the forest as it was.',
  },
  horizon: { mountains: true, height: 650 }, startFunds: 1300, yearsAllowed: 25,
  objectives: [
    obj('hostTrees', 'up', 60, 'Keep about 60 mature box trees alive',
      'Colchic box grows for centuries. A tree lost now is not replaced in anyone\'s lifetime.'),
    obj('canopy', 'up', 0.35, 'Keep canopy over 35% of the slope',
      'Shade keeps the forest floor cool and the weeds out.'),
  ],
  climate: {
    headline: 'Mild winters and long summers are the moth\'s best friend.',
    worse: [
      'The box tree moth was found in Sochi in September 2012, on box plants imported from Italy for the Olympic landscaping (Undark).',
      'Sochi\'s climate lets it breed up to four generations a year; about 99.9% of the neighbouring Abkhazian box forest was eaten within two years (Undark).',
      'Parasitic wasps brought from China to control it did not establish (Undark).',
      'Each extra degree adds degree-days above 10 °C, and with them moth generations (model).',
    ],
    better: [
      'Nothing that helps the box: the warmth that suits people here suits the moth too.',
    ],
    people: [
      'Spraying with Bacillus thuringiensis protects trees that are treated, for a season or two.',
      'Quarantine on imported box is the only way to stop new arrivals.',
    ],
    sources: [
      'Undark Magazine: the box tree moth in the Caucasus',
      ['Sochi 1991–2020 normals', 'https://en.wikipedia.org/wiki/Climate_of_Sochi'],
      'Roshydromet / Institute of Global Climate and Ecology',
    ],
  },
};

export const ELBRUS = {
  calibrate: { stats: ['nativeCover', 'perennialExtent', 'matureTrees', 'loss'] },
  demoPlan: ['fence', 'seed', 'bund', 'plant', 'seed'],
  id: 'elbrus', region: 'south', pressure: PRESSURES.elbrus,
  name: 'Below the Ice', subtitle: 'Baksan valley under Mount Elbrus',
  blurb: 'Glaciers retreating up the mountain, new ground opening below them, and summer pasture on the slopes.',
  terrain: {
    size: 900, baseElevation: 300, relief: 220, macroScale: 0.0024, detailScale: 0.012, detailAmp: 12,
    tilt: 0.2,
    channel: { depth: 36, width: 22, sinuosity: 30, wavelength: 0.006, branches: 6, seed: 53 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 140000, erosionStrength: 0.5,
    talus: 1.0,          // 45°: steeper walls slump (they drew as thin grey blades)
  },
  // the highest ground carries permanent ice; its lower edge moves up the
  // slope by ~150 m for every degree of warming (a 6.5 °C/km lapse rate)
  glacier: { top: 0.32, perDegree: 150, siteRange: [2100, 2700] },
  site: 'terskol', materials: 'alpine', speciesSet: 'alpine',
  palette: {
    sand: 0x9d978a, bare: 0x8a8474, rock: 0x938e86, crust: 0x9a9284,
    grass: 0x7d8c45, lush: 0x52702e, shade: 0x34482a,
    sky: { turbidity: 2.4, rayleigh: 1.6, mie: 0.004 }, fog: { color: 0xc6d2dc, density: 0.0007 },
    exposure: 1.05,
  },
  treatments: ['seed', 'plant', 'fence', 'bund', 'agree'],
  toolText: {
    seed: { sub: 'Native alpine grass and forb seed' },
    plant: { sub: 'Caucasian pine and birch at the treeline' },
    fence: { sub: 'Keep flocks and skiers off a slope' },
    bund: { name: 'Gabion check dam', short: 'Check dam', sub: 'Stone baskets across a gully' },
    agree: { name: 'Agree a pasture plan', sub: 'Meet the herders and the ski resort',
             desc: 'Fewer animals and marked routes across the whole valley. Lapses unless renewed.' },
  },
  livestock: 1.0,
  maxStemsPerHa: 200, remnantStemsPerHa: 2,
  horizon: { mountains: true, height: 1500 }, startFunds: 1200, yearsAllowed: 30,
  objectives: [
    obj('perennialExtent', 'up', 0.3, 'Closed turf on 30% of the slopes',
      'Turf holds the soil. Broken turf on moraine goes down the valley in one storm.'),
    obj('loss', 'down', 3, 'Cut soil loss below 3 t/ha/yr',
      'Soil forms at roughly a tonne a hectare a year; above that you are spending capital.'),
  ],
  climate: {
    headline: 'The ice is going whatever happens here. What grows in its place is up to you.',
    worse: [
      'Elbrus glaciers shrank from 125.76 to 112.20 km² (−10.8%) and lost 22.8% of their volume between 1997 and 2017 (Kutuzov et al. 2019).',
      'They lost mass about three times faster in 1997–2017 than in 1957–1997, about 0.55 m of water a year (Kutuzov et al. 2019).',
      'Growing glacier lakes raise the risk of outburst floods down the Baksan valley (Kutuzov et al. 2019).',
    ],
    better: [
      'Ice-free ground is new habitat: meadow and trees can establish higher as summers warm (model: watch the treeline).',
    ],
    people: [
      'Rested pasture and marked ski routes let turf close again on the slopes.',
      'Check dams in gullies stop the moraine washing out in storms.',
    ],
    sources: [
      'Kutuzov S. et al. (2019) Frontiers in Earth Science 7:153',
      'Approximate site climate from 10-year gridded averages (airpult.com)',
    ],
  },
};

export const TAIGA = {
  calibrate: { stats: ['hostTrees', 'matureTrees', 'canopy', 'bio'] },
  demoPlan: ['protect', 'plant', 'firebreak', 'protect', 'plant'],
  id: 'taiga', region: 'siberia', pressure: PRESSURES.taiga,
  name: 'The Grey Taiga', subtitle: 'Yenisei taiga, Krasnoyarsk Krai',
  blurb: 'Dark fir and Siberian pine forest, and a native moth that warmer summers have turned into a plague.',
  terrain: {
    size: 800, baseElevation: 250, relief: 60, macroScale: 0.0025, detailScale: 0.012, detailAmp: 5,
    tilt: 0.02,
    channel: { depth: 12, width: 14, sinuosity: 36, wavelength: 0.006, branches: 6, seed: 61 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 60000, erosionStrength: 0.32,
  },
  site: 'krasnoyarsk', materials: 'taiga', speciesSet: 'taiga',
  palette: {
    sand: 0x6b5a46, bare: 0x5a4a3a, rock: 0x6c6a64, crust: 0x7a6a56,
    grass: 0x6a7a3a, lush: 0x3e5a2a, shade: 0x1e3020,
    sky: { turbidity: 3.2, rayleigh: 2.2, mie: 0.006 }, fog: { color: 0xb8c4c4, density: 0.0007 },
    exposure: 0.95,
  },
  treatments: ['protect', 'plant', 'firebreak', 'seed', 'agree'],
  toolText: {
    plant: { sub: 'Larch, spruce, birch, and fir if you dare' },
    agree: { name: 'Agree salvage rules', sub: 'Meet the forestry and logging firms',
             desc: 'Less logging of live trees during an outbreak, across the whole block. Lapses unless renewed.' },
  },
  livestock: 0, wildlife: false,
  maxStemsPerHa: 500, remnantStemsPerHa: 260, litter: 0.5,
  remnantMix: { abies: 0.35, pinus_sib: 0.25, picea_o: 0.15, betula_pd: 0.15, larix: 0.1 },
  standingForest: true,
  hostNoun: 'mature fir and Siberian pine',
  horizon: { mountains: true, height: 380 }, startFunds: 1300, yearsAllowed: 30,
  objectives: [
    obj('canopy', 'up', 0.35, 'Keep canopy over 35% of the block',
      'A closed canopy keeps the floor damp and the reed-grass that carries fire out.'),
    obj('matureTrees', 'up', 1500, 'Keep about 1,500 mature trees standing',
      'Each dead stand is fuel for the next fire and carbon going back to the air.'),
  ],
  climate: {
    headline: 'Warmer summers let the silk moth breed every year instead of every other.',
    worse: [
      'The 2014–2017 outbreak on the Yenisei covered about 800,000 ha and killed conifers on about 300,000 ha (Kharuk et al. 2017).',
      'Since 2000 the summer temperature sum has risen by about 120 °C, with nine more warm days; the moth\'s life cycle has shortened from two years to one and its range has moved 150–500 km north (Kharuk et al. 2017).',
      'Dead fir stands dry out and burn.',
    ],
    better: [
      'A longer growing season speeds the birch and aspen that fill the gaps, and the moth does not eat birch (model).',
    ],
    people: [
      'Aerial spraying with biological insecticide is used against silk moth outbreaks.',
      'Replanting with species the moth eats less, such as larch and birch, spreads the risk.',
    ],
    sources: [
      'Kharuk V.I. et al. (2017) Forests 8(8):301',
      'Roshydromet / Institute of Global Climate and Ecology',
      'Krasnoyarsk WMO 1991–2020 normals',
    ],
  },
};

export const KOLYMA = {
  calibrate: { stats: ['permafrostT', 'steppeGrass', 'activeLayer'] },
  demoPlan: ['herd', 'seed', 'herd', 'plant'],
  id: 'kolyma', region: 'arctic', pressure: PRESSURES.kolyma,
  name: 'The Frozen Ground', subtitle: 'Kolyma lowland, Chersky, Yakutia',
  blurb: 'Permafrost to hundreds of metres, warming faster than almost anywhere, and a park of horses and bison trying to keep it frozen.',
  terrain: {
    size: 800, baseElevation: 20, relief: 4, macroScale: 0.003, detailScale: 0.02, detailAmp: 0.6,
    tilt: 0.002,
    channel: { depth: 2, width: 10, sinuosity: 40, wavelength: 0.008, branches: 5, seed: 71 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 8000, erosionStrength: 0.05,
  },
  permafrost: { iceRich: 0.8 },
  site: 'chersky', materials: 'tundra', speciesSet: 'tundra',
  palette: {
    sand: 0x7c6e58, bare: 0x6a5e4c, rock: 0x7a746a, crust: 0x857860,
    grass: 0x8a8a4c, lush: 0x5c6e36, shade: 0x3a4428,
    sky: { turbidity: 2.6, rayleigh: 2.4, mie: 0.004 }, fog: { color: 0xcfd6da, density: 0.0007 },
    exposure: 1.0,
  },
  treatments: ['herd', 'seed', 'plant'],
  toolText: {
    seed: { sub: 'Grass seed for the mammoth steppe' },
    plant: { sub: 'Cajander larch' },
  },
  livestock: 0, wildlife: false,
  maxStemsPerHa: 80, remnantStemsPerHa: 2,
  horizon: { mountains: true, height: 260 }, startFunds: 1200, yearsAllowed: 30,
  objectives: [
    obj('permafrostT', 'down', -4, 'Keep the ground colder than −4 °C',
      'Below this the ice-rich ground holds. Above about −1 °C it starts to collapse.'),
    obj('steppeGrass', 'up', 0.25, 'Grazed grassland across a quarter of the tundra',
      'Grassland reflects more sun and traps less snow than shrubs and moss.'),
  ],
  climate: {
    headline: 'Here the warming is the pressure. There is no one to negotiate with.',
    worse: [
      'In 2024 the Russian Arctic was 1.24 °C warmer than its 1991–2020 average; its Siberian sector has warmed 0.7 °C per decade since 1976 (Roshydromet, via Interfax 2025).',
      'Ice-rich ground that thaws subsides into hollows that fill as thermokarst lakes, which grow by metres a year (MPI Biogeochemistry field site, Cherskii).',
      'About two thirds of Russia is underlain by permafrost (Roshydromet).',
    ],
    better: [
      'Longer, warmer summers make the tundra greener: shrubs grow faster (model). But shrubs trap snow, and snow keeps the ground warm. The gain feeds the thaw.',
    ],
    people: [
      'Pleistocene Park keeps about 114 large herbivores per km². Snow there is about half as deep and the soil about 1.9 °C colder at 90 cm (Beer et al. 2020).',
      'Scaled up, the same effect could cut permafrost loss by about 37% under a high-emissions scenario. That is a theoretical upper bound, not a forecast (Beer et al. 2020).',
    ],
    sources: [
      'Beer C. et al. (2020) Scientific Reports 10:4170',
      'Roshydromet Arctic climate review, via Interfax (2025)',
      ['MPI-BGC field site: Cherskii', 'https://www.bgc-jena.mpg.de/en/servicegroups/fieldexperiements/locations/cherskii'],
      ['JMA world normals, Cherskiy (25123)', 'https://www.data.jma.go.jp/cpd/monitor/nrmlist/NrmMonth.php?stn=25123'],
    ],
  },
};

export const KOLA = {
  calibrate: { stats: ['toxicity', 'nativeCover', 'matureTrees'] },
  demoPlan: ['lime', 'seed', 'plant', 'lime', 'seed'],
  id: 'kola', region: 'arctic', pressure: PRESSURES.kola,
  name: 'After the Smoke', subtitle: 'Smelter barrens, Monchegorsk, Kola Peninsula',
  blurb: 'Dead ground around a nickel smelter. Emissions have fallen, the summers are longer. Can the forest come back?',
  terrain: {
    size: 800, baseElevation: 200, relief: 70, macroScale: 0.003, detailScale: 0.012, detailAmp: 6,
    tilt: 0.03,
    channel: { depth: 8, width: 12, sinuosity: 30, wavelength: 0.007, branches: 5, seed: 83 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 6, scale: 0.004, threshold: 0.7 },
    erosionDroplets: 50000, erosionStrength: 0.3,
  },
  site: 'monchegorsk', materials: 'kola', speciesSet: 'kola',
  saltLabel: 'Metal contamination',
  palette: {
    sand: 0x7a6e60, bare: 0x6a5f54, rock: 0x6e6a66, crust: 0x7c7064,
    grass: 0x7e8448, lush: 0x56682e, shade: 0x2e3a26,
    sky: { turbidity: 3.0, rayleigh: 2.3, mie: 0.006 }, fog: { color: 0xc6ccd0, density: 0.0008 },
    exposure: 0.98,
  },
  treatments: ['lime', 'seed', 'plant', 'agree'],
  toolText: {
    seed: { sub: 'Metal-tolerant grass and dwarf shrubs' },
    plant: { sub: 'Mountain birch, Scots pine, spruce' },
    agree: { name: 'Press for emission cuts', sub: 'Meet the smelter and the regulator',
             desc: 'Lower emissions from the plant. Lapses unless renewed.' },
  },
  livestock: 0, wildlife: false,
  maxStemsPerHa: 250, remnantStemsPerHa: 1.5,
  remnantMix: { betula_c: 0.7, pinus_k: 0.3 },
  scenarioNotes: {
    past: 'From 1985 the smelter runs at full output until the cuts that began around 2000. The barrens are at their worst.',
    future: 'Emissions stay at their 2021 level; the extra warmth is the only thing that changes.',
  },
  horizon: { mountains: true, height: 520 }, startFunds: 1200, yearsAllowed: 30,
  objectives: [
    obj('nativeCover', 'up', 0.2, 'Ground cover over 20%',
      'Cover stops the barren eroding and starts building a clean litter layer.'),
    obj('toxicity', 'down', 0.25, 'Bring soil toxicity under 25%',
      'Below this the commoner trees and shrubs can root again.'),
  ],
  climate: {
    headline: 'A rare good-news story: cleaner air, and longer summers helping the trees back.',
    worse: [
      'Warming does not clean the soil: nickel and copper in the forest litter are still elevated after emissions fell (Lyanguzova & Katjutin 2023).',
    ],
    better: [
      'SO₂ from the plant fell from 46,000 t (1999) to 13,000 t (2021), nickel from 1,127 t to 72 t (Forests 17:147, 2026).',
      'Pine radial growth in the impact zone rose from 0.40 to 0.61 mm a year as emissions fell (Lyanguzova & Katjutin 2023).',
      'A longer, warmer growing season helps trees at the northern edge of their range grow back faster (model).',
    ],
    people: [
      'Emission cuts did most of the work. Liming, fertilising and sowing tolerant grasses have been tested to speed recovery on the barrens.',
    ],
    sources: [
      'Lyanguzova I.V., Katjutin P.N. (2023) Forests 14(8):1650',
      ['Forests 17(1):147 (2026): emissions and climate near Monchegorsk', 'https://www.mdpi.com/1999-4907/17/1/147'],
      'Evdokimov & Yarmishko (2023) RUDN Journal of Ecology 31(1):115–126',
    ],
  },
};

export const RUSSIA_BIOMES = {
  kalmykia: KALMYKIA, kuban: KUBAN, meshchera: MESHCHERA, sochi: SOCHI,
  elbrus: ELBRUS, taiga: TAIGA, kolyma: KOLYMA, kola: KOLA,
};

// South to north: Black Sea and Caucasus, steppe and grain, central Russia,
// Siberia, the Arctic
export const RUSSIA_ORDER = ['sochi', 'elbrus', 'kuban', 'kalmykia', 'meshchera', 'taiga', 'kola', 'kolyma'];
