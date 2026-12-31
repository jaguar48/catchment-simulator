import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SITES } from '../src/config/sites.js';
import { BIOMES, RUSSIA_ORDER } from '../src/config/biomes.js';
import { SPECIES_SETS } from '../src/config/species.js';
import { TREATMENTS } from '../src/game/treatments.js';
import { ClimateState, thornthwaitePET, SCENARIOS, thermalActivity } from '../src/sim/climate.js';
import { Fields } from '../src/sim/fields.js';
import { Ecology, SEC_PER_YEAR } from '../src/sim/ecology.js';
import { fireTolerance } from '../src/sim/pressure.js';

// ════════════════════════════════════════════════════════════════════════════
//  RUSSIA: CLIMATE MODEL AND CAMPAIGN
// ════════════════════════════════════════════════════════════════════════════

const russian = RUSSIA_ORDER.map(id => BIOMES[id]);

test('every Russian level names a real site with a warming trend and a source', () => {
  for (const b of russian) {
    const s = SITES[b.site];
    assert.ok(s, `${b.id} points at a missing site`);
    assert.ok(s.warming && s.warming.perDecade > 0 && s.warming.source, `${b.id} has no sourced trend`);
    assert.ok(s.source && s.source.length > 10, `${b.id} site gives no climate source`);
    assert.equal(s.monthlyTemp.length, 12);
  }
});

test('every Russian level tells both sides of its climate story, with sources', () => {
  for (const b of russian) {
    const c = b.climate;
    assert.ok(c?.headline, `${b.id} has no headline`);
    assert.ok(c.worse.length >= 1 && c.better.length >= 1, `${b.id} must say what got worse and what got better`);
    assert.ok(c.people.length >= 1, `${b.id} says nothing about what people have done`);
    assert.ok(c.sources.length >= 2, `${b.id} cites fewer than two sources`);
  }
});

test('every Russian level uses only treatments, species and materials that exist', async () => {
  const { MATERIAL_SETS } = await import('../src/config/materials.js');
  for (const b of russian) {
    for (const t of b.treatments) assert.ok(TREATMENTS[t], `${b.id}: unknown treatment ${t}`);
    assert.ok(SPECIES_SETS[b.speciesSet]?.length, `${b.id}: no species set`);
    assert.ok(MATERIAL_SETS[b.materials], `${b.id}: no material set "${b.materials}"`);
    const ids = new Set(SPECIES_SETS[b.speciesSet].map(s => s.id));
    for (const id of Object.keys(b.remnantMix || {})) assert.ok(ids.has(id), `${b.id}: remnantMix names ${id}`);
  }
});

test('Thornthwaite PET is zero below freezing and rises with temperature', () => {
  const temps = [-10, -5, 0, 5, 10, 15, 20, 15, 10, 5, 0, -5];
  const pet = thornthwaitePET(temps, 55);
  assert.equal(pet[0], 0);
  assert.ok(pet[6] > pet[4] && pet[4] > pet[3]);
  const warmer = thornthwaitePET(temps.map(t => t + 2), 55);
  assert.ok(warmer.reduce((a, b) => a + b) > pet.reduce((a, b) => a + b), 'warming must raise evaporative demand');
});

test('the tropical sites are untouched by the cold-climate model', () => {
  for (const id of ['tahoua', 'bonny', 'oban']) {
    const c = new ClimateState(SITES[id], 'today');
    assert.equal(c.cold, false, `${id} switched on the winter model`);
    assert.equal(c.offset(10), 0);
    for (let m = 0; m < 12; m++) assert.equal(c.petMonth(m, 5), SITES[id].monthlyPET[m]);
  }
});

test('the scenarios are ordered in time and warm in that order', () => {
  const s = SITES.krasnodar;
  const [past, today, future] = ['past', 'today', 'future'].map(id => new ClimateState(s, id));
  assert.ok(SCENARIOS.past.year < SCENARIOS.today.year && SCENARIOS.today.year < SCENARIOS.future.year);
  assert.ok(past.offset(0) < today.offset(0) && today.offset(0) < future.offset(0));
  assert.ok(past.normalGrowingDays(0) <= today.normalGrowingDays(0));
  // and the trend keeps running through a run
  assert.ok(today.offset(30) > today.offset(0));
});

test('snow builds below freezing and melts above it, conserving water', () => {
  const c = new ClimateState(SITES.shatura, 'today');
  c.swe = 0;
  let out = 0;
  for (let k = 0; k < 30; k++) out += c.stepSnow(2, -8, 1 / 365);
  assert.equal(out, 0, 'nothing reaches the ground as liquid at −8 °C');
  assert.equal(c.swe, 60);
  for (let k = 0; k < 60; k++) out += c.stepSnow(0, 6, 1 / 365);
  assert.ok(Math.abs(out - 60) < 1e-9, 'every millimetre stored as snow comes back as melt');
  assert.equal(c.swe, 0);
});

test('growth stops in frozen ground and runs fastest in summer', () => {
  assert.equal(thermalActivity(-5), 0);
  assert.equal(thermalActivity(2), 0);
  assert.ok(thermalActivity(10) > 0 && thermalActivity(10) < 1);
  assert.equal(thermalActivity(20), 1);
});

test('fire response words become numbers, ordered by survival', () => {
  assert.ok(fireTolerance('resprout') > fireTolerance('seeder'));
  assert.ok(fireTolerance('seeder') > fireTolerance('killed'));
  assert.equal(fireTolerance(0.4), 0.4);
});

function runLevel(id, years, scenario = 'today', mutate = null) {
  const biome = { ...BIOMES[id], scenario };
  const F = new Fields(biome, 64);
  const eco = new Ecology(F, biome, SPECIES_SETS[biome.speciesSet]);
  if (mutate) mutate(F, eco);
  let t = 0.2; eco.step(0.2, 0.2);
  const dt = 0.5;
  for (let k = 0; k < years * SEC_PER_YEAR / dt; k++) { t += dt; eco.step(dt, t); }
  return eco;
}

test('the tundra is frozen in winter and carries snow', () => {
  const biome = { ...BIOMES.kolyma, scenario: 'today' };
  const F = new Fields(biome, 48);
  const eco = new Ecology(F, biome, SPECIES_SETS.tundra);
  // January: deep cold, a snowpack, nothing growing
  eco.step(0.2, 0.2);
  assert.ok(eco.airT < -20, `January air at ${eco.airT}`);
  assert.ok(eco.climate.swe > 30, 'no winter snowpack');
  assert.equal(eco.isWet, false, 'January in the Arctic is not a growing season');
  assert.ok(eco.stats.permafrostT < -1, 'the ground starts thawed');
});

test('a dense herd keeps the ground under it colder', () => {
  const plain = runLevel('kolyma', 3);
  const herd = runLevel('kolyma', 3, 'today', (F, eco) => { F.park.fill(1); eco.herdShare = 1; });
  assert.ok(herd.stats.permafrostT < plain.stats.permafrostT - 0.3,
    `herd ${herd.stats.permafrostT.toFixed(2)} vs none ${plain.stats.permafrostT.toFixed(2)}`);
});

test('warming lets the silk moth complete more generations', () => {
  const past = runLevel('taiga', 1, 'past');
  const future = runLevel('taiga', 1, 'future');
  assert.ok(future.pressure.generations > past.pressure.generations,
    `past ${past.pressure.generations} future ${future.pressure.generations}`);
});

test('the smelter emits less after the cuts than before them', () => {
  const past = runLevel('kola', 1, 'past');
  const today = runLevel('kola', 1, 'today');
  assert.ok(today.pressure.emission < past.pressure.emission * 0.5);
});

test('blocking ditches keeps peat wet through the summer', () => {
  const dry = runLevel('meshchera', 1);
  const wet = runLevel('meshchera', 1, 'today', (F, eco) => { F.rewet.fill(1); eco.anyRewet = true; });
  assert.ok(wet.stats.moist > dry.stats.moist, 'rewetting did not raise soil water');
  assert.ok(wet.stats.rewetShare > 0.9);
});

test('every material layer a level uses exists on disk', async () => {
  const { MATERIAL_SETS } = await import('../src/config/materials.js');
  const { existsSync } = await import('node:fs');
  const missing = [];
  for (const set of Object.values(MATERIAL_SETS))
    for (const layer of Object.values(set))
      for (const key of ['albedo', 'normal', 'ao', 'rough'])
        if (!layer[key].startsWith('./') || !existsSync('public/' + layer[key])) missing.push(layer[key]);
  assert.deepEqual(missing, [], `missing textures: ${missing.slice(0, 6).join(', ')}`);
});
