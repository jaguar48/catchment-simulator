// ════════════════════════════════════════════════════════════════════════════
//  BIOMES
//  Everything that makes one place different from another lives here: the
//  shape of the land, the rainfall regime, the palette, the species and the
//  quality of the light. The generator reads this; nothing else is hardcoded.
// ════════════════════════════════════════════════════════════════════════════

export const SAHEL = {
  id: 'sahel',
  name: 'Desert Bloom',
  subtitle: 'Sahelian dryland reclamation',
  blurb: 'Reclaim degraded farmland on the desert margin before the dunes take it.',

  terrain: {
    size: 900,              // metres across — dryland reads wide, not deep
    baseElevation: 60,
    relief: 26,             // the Sahel is FLAT. This is the fix.
    macroScale: 0.0016,     // long, low undulations
    detailScale: 0.011,
    detailAmp: 2.2,
    tilt: 0.012,            // barely perceptible regional slope
    channel: { depth: 5.5, width: 26, sinuosity: 34, wavelength: 0.0055, branches: 4, seed: 11 },
    dunes: { amp: 9.5, wavelength: 0.014, angle: 0.62, sharpness: 1.6 },
    plateau: { amp: 11.0, scale: 0.0030, threshold: 0.56 },
    erosionDroplets: 55000,
    erosionStrength: 0.22,
  },

  site: 'tahoua',           // real monthly climate, see config/sites.js

  palette: {
    sand:   0xc4a878,
    bare:   0xa8875a,
    rock:   0x8a6b4a,       // laterite, not grey granite
    crust:  0xb09070,
    grass:  0x9a8c46,       // sahelian annuals cure straw-yellow
    lush:   0x6b7c3a,
    shade:  0x4d5530,
    sky:    { turbidity: 9.5, rayleigh: 1.1, mie: 0.012 },
    fog:    { color: 0xd8c9a8, density: 0.0011 },   // dust, not water vapour
    exposure: 1.05,
  },

  // species come from the trait table; nothing here ranks them
  speciesSet: 'sahel',

  treatments: ['seed', 'plant', 'bund', 'rip', 'fence', 'burn', 'pond'],

  // objectives read the community's functional state, not a points total
  objectives: [
    { id: 'perennial', label: 'Establish perennial grass over 12% of the range',
      test: s => s.perennial >= 0.12,
      impact: 'Deep-rooted cover that survives the next drought instead of dying with the annuals' ,
      progress: s => s.perennial / 0.12, },
    { id: 'crust',     label: 'Break surface sealing below 30%',
      test: s => s.crust < 0.30,
      impact: 'Rain soaks in across most of the site instead of sheeting off it' ,
      progress: s => (1 - s.crust) / 0.70, },
    { id: 'trees',     label: 'Grow 40 mature trees',
      test: s => s.matureTrees >= 40,
      impact: 'Enough shade and windbreak to measurably change the site\'s own microclimate' ,
      progress: s => s.matureTrees / 40, },
    { id: 'soil',      label: 'Hold soil loss under 2 t/ha',
      test: s => s.loss < 2,
      impact: 'The topsoil that took centuries to form stops leaving in the runoff' ,
      progress: s => Math.min(1, 2 / Math.max(s.loss, 0.01)), },
    { id: 'consent',   label: 'Keep pastoralist consent above 60%',
      test: s => s.consent >= 0.6,
      impact: 'The households working this land still have somewhere to graze' ,
      progress: s => s.consent / 0.6, },
  ],

  startFunds: 1100,
  yearsAllowed: 30,
};



// ════════════════════════════════════════════════════════════════════════════
//  MANGROVE DELTA
// ════════════════════════════════════════════════════════════════════════════
export const DELTA = {
  id: 'delta',
  name: 'Tidal Ground',
  subtitle: 'Mangrove delta under oil and invasion',
  blurb: 'Cleared creeks, spilled crude, and nypa palm taking the ground mangrove lost.',

  terrain: {
    size: 820, baseElevation: 12, relief: 5.5,       // a delta is nearly level
    macroScale: 0.0022, detailScale: 0.014, detailAmp: 0.9, tilt: 0.004,
    channel: { depth: 4.5, width: 46, sinuosity: 52, wavelength: 0.0042, branches: 12, seed: 5 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 0, scale: 0.003, threshold: 2 },
    erosionDroplets: 20000, erosionStrength: 0.10,
    tidal: { range: 1.9, meanLevel: 9.4 },   // platform sits above mean high water           // water is a floor, not an event
    salinity: { atChannel: 0.85, inland: 0.35, scale: 130 },
  },

  site: 'bonny',

  palette: {
    sand: 0x6b6250, bare: 0x4a4638, rock: 0x554e42, crust: 0x3d4034,
    grass: 0x4d6b38, lush: 0x2c4d28, shade: 0x1e3320,
    sky: { turbidity: 4.2, rayleigh: 2.4, mie: 0.008 },
    fog: { color: 0xa8b4ae, density: 0.0016 },
    exposure: 0.9,
  },

  speciesSet: 'mangrove',
  waterColor: { shallow: [0.30, 0.31, 0.26], deep: [0.05, 0.11, 0.12] },
  treatments: ['propagule', 'clear', 'channel', 'plant', 'fence'],

  objectives: [
    { id: 'canopy', label: 'Close mangrove canopy over 35% of the delta', test: s => s.canopy >= 0.35,
      impact: 'A nursery for the fish and shrimp stocks the creek fishery depends on' ,
      progress: s => s.canopy / 0.35, },
    { id: 'nypa',   label: 'Hold invasive cover under 10%',               test: s => s.invasive < 0.10,
      impact: 'Ground the palm and fern cannot take back once mangrove has a foothold' ,
      progress: s => (1 - s.invasive) / 0.90, },
    { id: 'trees',  label: 'Establish 60 mature mangrove',                test: s => s.matureTrees >= 60,
      impact: 'Prop roots dense enough to actually buffer the shoreline from a storm surge' ,
      progress: s => s.matureTrees / 60, },
    { id: 'consent',label: 'Keep community consent above 60%',            test: s => s.consent >= 0.6,
      progress: s => s.consent / 0.6,
      impact: 'Fishing and gathering access the delta communities have not had to give up' },
  ],
  maxStemsPerHa: 260,
  remnantStemsPerHa: 6,       // mangrove fringes the creeks that were not cut                         // mangrove stands densely
  horizon: { mountains: false },              // a delta horizon is flat water and sky
  startFunds: 1400, yearsAllowed: 25,
};

// ════════════════════════════════════════════════════════════════════════════
//  LOGGED RAINFOREST
// ════════════════════════════════════════════════════════════════════════════
export const RAINFOREST = {
  id: 'rainforest',
  name: 'The Arrested Gap',
  subtitle: 'Logged tropical forest that will not close',
  blurb: 'Skid trails, weed thickets and dry-season fire hold the canopy open. Break the cycle.',

  terrain: {
    // Oban Hills runs 120-480 m over a few kilometres. At 62 m of relief the
    // median slope came out at 4 degrees, which is a floodplain, not a ridge
    // system: dissected humid terrain sits nearer 15-25 degrees with faces
    // above 35. Relief and incision both had to come up to get there.
    size: 700, baseElevation: 180, relief: 190,
    macroScale: 0.0030, detailScale: 0.011, detailAmp: 13, tilt: 0.06,
    channel: { depth: 46, width: 18, sinuosity: 40, wavelength: 0.0068, branches: 14, seed: 23 },
    dunes: { amp: 0, wavelength: 0.02, angle: 0, sharpness: 1 },
    plateau: { amp: 8, scale: 0.004, threshold: 0.70 },
    erosionDroplets: 150000, erosionStrength: 0.5,   // real rain, real carving
  },

  site: 'oban',

  palette: {
    sand: 0x7a6446, bare: 0x6b5334, rock: 0x6e6459, crust: 0x8a7150,
    grass: 0x53701f, lush: 0x24491f, shade: 0x152e18,
    sky: { turbidity: 3.4, rayleigh: 2.8, mie: 0.006 },
    fog: { color: 0xa9bcae, density: 0.0019 },
    exposure: 0.88,
  },

  speciesSet: 'forest',
  treatments: ['weed', 'plant', 'firebreak', 'seed', 'fence'],

  objectives: [
    { id: 'canopy', label: 'Close canopy over 60% of the block',      test: s => s.canopy >= 0.60,
      impact: 'The gap has closed for good — light-hungry weed can no longer get a footing' ,
      progress: s => s.canopy / 0.60, },
    { id: 'weed',   label: 'Suppress weed thicket below 12%',         test: s => s.invasive < 0.12,
      impact: 'Less standing fuel for the next dry season, and less to out-compete new seedlings' ,
      progress: s => (1 - s.invasive) / 0.88, },
    { id: 'shade',  label: 'Establish 25 shade-tolerant hardwoods',   test: s => s.shadeTolerant >= 25,
      impact: 'Species that live centuries, not the decade the fast pioneers manage' ,
      progress: s => s.shadeTolerant / 25, },
    { id: 'fire',   label: 'Go five years without fire in the block', test: s => s.yearsSinceFire >= 5,
      impact: 'The weed/fire feedback that arrests recovery has genuinely been broken' ,
      progress: s => s.yearsSinceFire / 5, },
  ],
  // closed lowland rainforest runs 400-600 stems/ha over 10 cm dbh, and the
  // canopy cannot close at anything less
  // the haul road that opened the block, and the turbines the clearance paid for
  ridgeRoad: { halfWidth: 5, turbines: 4 },
  maxStemsPerHa: 460,
  remnantStemsPerHa: 14,      // logged, not clearfelled: the stems left standing
  horizon: { mountains: true, height: 420 },
  startFunds: 1300, yearsAllowed: 35,
};

export const BIOMES = { sahel: SAHEL, delta: DELTA, rainforest: RAINFOREST };
export const LEVEL_ORDER = ['sahel', 'delta', 'rainforest'];
export default SAHEL;
