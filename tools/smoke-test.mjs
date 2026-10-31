// End-to-end smoke test of everything added, run before committing.
import { BIOMES, LEVEL_ORDER } from '../src/config/biomes.js';
import { SPECIES_SETS } from '../src/config/species.js';
import { resolveSite } from '../src/config/resolveSite.js';
import { composeBiome } from '../src/config/composeBiome.js';
import { syntheticSite } from '../src/config/syntheticSite.js';
import { scaledObjectives, gateTreatments } from '../src/config/siteScaling.js';
import { estimateTraits, aridityIndex } from '../src/config/traitEstimator.js';
import { makeTerrainGenerator } from '../src/sim/terrain.js';
import { validateDem, makeDemTerrainGenerator } from '../src/sim/demTerrain.js';
import { Weather } from '../src/sim/weather.js';
import { Fields } from '../src/sim/fields.js';
import { Ecology, SEC_PER_YEAR } from '../src/sim/ecology.js';
import { SHOW_FIGURES, NullFigures, NullPeople } from '../src/world/figuresDisabled.js';

let fail = 0;
const ok = (cond, msg) => { console.log((cond ? '  PASS ' : '  FAIL ') + msg); if (!cond) fail++; };

console.log('1. Authored levels still boot and simulate');
for (const id of LEVEL_ORDER) {
  const b = BIOMES[id];
  const site = resolveSite(b.site);
  const f = new Fields(b, 40);
  const e = new Ecology(f, b, SPECIES_SETS[b.speciesSet], site);
  const dt = SEC_PER_YEAR / 60;
  for (let i = 0; i < 60; i++) e.step(dt, i * dt);
  ok(Number.isFinite(e.stats.cover) && Number.isFinite(e.stats.crust),
     `${b.name}: 1 simulated year, cover=${e.stats.cover.toFixed(4)} crust=${e.stats.crust.toFixed(3)}`);
}

console.log('2. Dropped pin: synthetic descriptor -> compose -> boot');
for (const [name, lat, lon] of [['Sahel', 14.9, 5.3], ['Amazon', -3.1, -60], ['Outback', -25.3, 131]]) {
  const d = syntheticSite(lat, lon);
  const site = resolveSite(d);
  const biome = composeBiome(d);
  const gen = makeTerrainGenerator(biome);
  const f = new Fields(biome, 40);
  const e = new Ecology(f, biome, SPECIES_SETS[biome.speciesSet], site);
  const dt = SEC_PER_YEAR / 60;
  for (let i = 0; i < 30; i++) e.step(dt, i * dt);
  ok(gen._source === 'dem' && gen.network === null && Number.isFinite(e.stats.cover),
     `${name}: terrain=${gen._source} drainage=derived treatments=[${biome.treatments.join(',')}]`);
}

console.log('3. Real DEM terrain derives drainage from the surface');
const W = 48, data = new Float32Array(W * W);
for (let z = 0; z < W; z++) for (let x = 0; x < W; x++)
  data[z * W + x] = 300 + Math.abs((x - W / 2) / (W / 2)) * 40 - (z / W) * 15;
const dem = validateDem({ width: W, height: W, data, sizeMetres: 1200 });
const g = makeDemTerrainGenerator({}, dem);
ok(g.channelDistance(0, 200) < g.channelDistance(500, 200),
   `valley floor is nearer drainage than the ridge (${g.channelDistance(0,200).toFixed(0)}m vs ${g.channelDistance(500,200).toFixed(0)}m)`);
ok(validateDem({ width: 4, height: 4, data: [1, 2, 3], sizeMetres: 100 }) === null,
   'malformed DEM rejected');

console.log('4. Historical weather replaces invented drought when present');
const hist = { startYear: 1981, monthlyRain: Array.from({ length: 10 }, (_, y) =>
  Array.from({ length: 12 }, (_, m) => Math.round((m > 4 && m < 9 ? 80 : 2) * (y === 3 ? 0.45 : 1))) ) };
const w = new Weather({ monthlyRain: Array(12).fill(30), history: hist });
const plain = new Weather({ monthlyRain: Array(12).fill(30) });
ok(w.mode === 'historical' && w.contextFor(3).calendarYear === 1984 && w.droughtFor(3) > 0.5,
   `1984 read as drought ${w.droughtFor(3).toFixed(2)} from the record`);
ok(plain.mode === 'synthetic' && plain.droughtFor(3) === null,
   'no record -> falls back to the original invented cycle');

console.log('5. Objectives scale to the site; derived Sahel matches authored');
const der = scaledObjectives(resolveSite('tahoua')).map(o => o.label);
ok(der[0].includes('12%') && der[1].includes('30%') && der[2].includes('40 '),
   `Sahel derived: ${der.join(' | ')}`);
const oban = scaledObjectives(resolveSite('oban')).map(o => o.label);
ok(!oban[2].includes('40 '), `Oban scales differently: ${oban[2]}`);

console.log('6. Treatments gate on site conditions');
const dry = gateTreatments(BIOMES.sahel.treatments, resolveSite('tahoua'));
const wet = gateTreatments(BIOMES.rainforest.treatments, resolveSite('oban'));
ok(dry.treatments.includes('bund') && dry.treatments.includes('rip'),
   `dryland keeps earthworks: ${dry.treatments.join(',')}`);
ok(!wet.treatments.includes('burn'), `humid drops burning: ${wet.treatments.join(',')}`);

console.log('7. Trait estimator reproduces authored fire responses');
const t = resolveSite('tahoua');
const fires = ['grass', 'shrub', 'tree'].map(form => estimateTraits({ id: 'x', latin: 'X', form }, t).fire);
ok(fires[0] === 'resprout' && fires[1] === 'resprout' && fires[2] === 'killed',
   `Sahel grass/shrub/tree -> ${fires.join('/')} (authored: resprout/resprout/killed)`);

console.log('8. Figures are stubbed, not deleted');
ok(SHOW_FIGURES === false && typeof new NullFigures().refresh === 'function'
   && typeof new NullPeople().sendCrew === 'function',
   'null objects expose the same interface');

console.log('9. Unplayable pins are refused with a readable reason');
try {
  resolveSite({ ...syntheticSite(0, -140), landCover: 'permanent water', playable: false });
  ok(false, 'ocean pin should have been refused');
} catch (e) { ok(/permanent water/.test(e.message), `refused: "${e.message}"`); }

console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exit(fail ? 1 : 0);
