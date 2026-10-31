import { BIOMES } from '../src/config/biomes.js';
import { SPECIES_SETS } from '../src/config/species.js';
import { Fields } from '../src/sim/fields.js';
import { Ecology } from '../src/sim/ecology.js';

// Small, fast worlds for testing. Same code paths, fewer cells.
export function testWorld(id = 'sahel', N = 48, opts = {}) {
  // structuredClone cannot carry the objective predicates, so clone the data
  // and re-attach the functions by reference
  const src = BIOMES[id];
  const { objectives, ...data } = src;
  const biome = structuredClone(data);
  biome.objectives = objectives;
  biome.terrain.size = opts.size ?? 400;
  biome.terrain.erosionDroplets = opts.droplets ?? 4000;
  const fields = new Fields(biome, N);
  const species = SPECIES_SETS[biome.speciesSet];
  const eco = new Ecology(fields, biome, species);
  return { biome, fields, eco, species, plants: eco.plants };
}

// Run n simulated years
export function runYears(eco, years, stepsPerYear = 24) {
  const SEC_PER_YEAR = 30;
  const dt = SEC_PER_YEAR / stepsPerYear;
  let t = eco._t || 0;
  for (let i = 0; i < years * stepsPerYear; i++) {
    t += dt;
    eco.step(dt, t);
  }
  eco._t = t;
  return eco.stats;
}

export const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

export function fieldMean(arr) { return mean(Array.from(arr)); }

// Fill every cell with a uniform condition, for controlled trait experiments
export function setUniform(fields, plants, { moist = 0.5, soil = 0.5, crust = 0, salt = 0 }) {
  fields.moist.fill(moist);
  fields.soil.fill(soil);
  fields.shade.fill(0);
  fields.water.fill(0);
  fields.salt.fill(salt);
  plants.crust.fill(crust);
  plants.nitrogen.fill(0.5);
}
