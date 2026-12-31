// ════════════════════════════════════════════════════════════════════════════
//  WHAT IS BREAKING THIS PLACE
//
//  Degraded land is rarely a past injury waiting to be repaired. It is land
//  being used harder than it can carry, by people with good reasons, right
//  now. Each site carries the specific use that is holding it down; it runs
//  every year of play (see sim/pressure.js), in the treated run and in the
//  untreated counterfactual alike — so "what would have happened anyway" is
//  what happens under continued use, not under abandonment.
//
//  Fences stop it on the ground they enclose. Agreements with the people
//  using the land reduce it everywhere. Neither alone is enough.
// ════════════════════════════════════════════════════════════════════════════

export const PRESSURES = {
  sahel: {
    kind: 'cutting', also: 'grazing', intensity: 0.75,
    label: 'Fuelwood cutting and dry-season grazing',
    note: `Nobody here is destroying this land carelessly. Wood is how food gets
           cooked, and the herds that eat the regrowth are the only savings most
           households have. The trees go first because they are worth the most
           and come back the slowest.`,
  },
  delta: {
    kind: 'clearing', also: 'cutting', intensity: 0.85,
    label: 'Mangrove cutting and pond excavation',
    note: `Mangrove is cut for fuel and for fish ponds, and nypa palm takes the
           cleared ground before a mangrove seedling can. Each cleared patch
           widens the front the invasion works from.`,
  },
  rainforest: {
    kind: 'clearing', also: 'logging', intensity: 0.8,
    label: 'Farm encroachment and selective logging',
    note: `The haul road that opened this block is how everyone else gets in.
           Farms follow the road, the big stems go out along it, and the gap
           they leave fills with weed before forest can return.`,
  },

  // ── Russia ────────────────────────────────────────────────────────────────
  kalmykia: {
    kind: 'grazing', also: 'trampling', intensity: 0.75,
    label: 'Sheep and cattle on the open range',
    note: `Soviet stocking targets turned this steppe into Europe's first
           human-made desert by the 1980s. Flocks shrank in the 1990s and the
           grass came back; since the 2010s herds have grown again, and in
           the dry years the sand is moving.`,
  },
  kuban: {
    kind: 'ploughing', also: 'cropping', intensity: 0.8, maxSlope: 0.22,
    label: 'Clean tillage to the field edge',
    note: `Every metre of this black soil is worth money, so it is ploughed to
           the hedge and left bare between crops. The belts of trees planted to
           shelter these fields are old, and many have been cut or lost.`,
  },
  meshchera: {
    kind: 'drainage', also: 'burning', intensity: 0.8,
    label: 'Old drainage ditches and spring grass fires',
    note: `This bog was drained to dig peat for a power station. The ditches
           still run, the peat dries every summer, and last year's dead grass
           is burned every spring — which is how the 2010 fires started.`,
  },
  sochi: {
    kind: 'pest', also: 'cutting', intensity: 0.85, alsoScale: 0.25,
    label: 'Box tree moth, and cutting at the forest edge',
    note: `The moth arrived in 2012 on box plants imported for the Olympic
           landscaping. Sochi's mild winters and long summers give it up to
           four generations a year, and nothing here eats it.`,
    pest: { base: 10, ddPerGen: 500, growth: 0.9, enemies: 0.3, enemyStrength: 0.3,
            enemyLag: 0.25, defol: 0.9, immigration: 0.03, arrival: 2012, winterKill: 0.04,
            start: { past: 0.03, today: 0.25, future: 0.3 } },
  },
  elbrus: {
    kind: 'grazing', also: 'trampling', intensity: 0.7,
    label: 'Summer grazing and ski-slope traffic',
    note: `Flocks come up the Baksan valley every summer, and the ski area
           brings heavy traffic onto the same slopes. Thin mountain turf,
           once broken, washes off the moraine in the next storm.`,
  },
  taiga: {
    kind: 'pest', also: 'logging', intensity: 0.85,
    label: 'Siberian silk moth, and logging in the dead stands',
    note: `The silk moth is native and has always had outbreaks. Warmer
           summers now let it finish its life cycle in one year instead of
           two, so outbreaks come faster, reach further north, and the dead
           fir they leave burns.`,
    pest: { base: 5, g0: 1450, g1: 300, minGens: 0.5, maxGens: 1, growth: 1.7,
            enemies: 0.75, enemyStrength: 1.4, enemyLag: 0.35, droughtBoost: 0.8,
            defol: 1.6, immigration: 0.01, winterKill: 0.05,
            start: { past: 0.02, today: 0.05, future: 0.08 } },
  },
  kolyma: {
    kind: 'none', intensity: 0,
    label: 'Warming itself — no local land use to negotiate with',
    note: `Nobody is overusing this tundra. What is changing it is the air
           above it, warming faster here than almost anywhere on Earth. The
           only local lever is the ground surface: what grows on it, and
           what the snow does.`,
  },
  kola: {
    kind: 'smelter', intensity: 0.9,
    label: 'Sulphur dioxide and metal dust from the nickel smelter',
    note: `Decades of smelting killed the forest for kilometres around the
           plant. Emissions have fallen sharply since 2000, but the nickel and
           copper already in the soil stay there.`,
    // Relative emission, by calendar year. 1999 → 2021 follows the reported
    // fall in SO₂ (46,000 t → 13,000 t). Before 1999 it is held at the 1999
    // level, which understates the 1980s.
    smelter: { x: -0.3, z: 0.1, range: 1.2, initial: 1.0,
               emissions: [[1999, 1], [2021, 0.28]] },
  },
};

// Pins dropped anywhere on Earth borrow an archetype's physics; they get the
// archetype's kind of land use under a generic name, since nothing is known
// about who uses that exact point.
const GENERIC_LABEL = {
  sahel: 'Grazing and fuelwood cutting',
  delta: 'Cutting and clearing',
  rainforest: 'Clearing and logging',
};

export function genericPressure(archetypeKey) {
  const p = PRESSURES[archetypeKey] || PRESSURES.sahel;
  return { ...p, label: GENERIC_LABEL[archetypeKey] || p.label,
           note: 'The land use here is assumed from this kind of place, not known for this exact point.' };
}
