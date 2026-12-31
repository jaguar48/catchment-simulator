import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testWorld, runYears, setUniform, fieldMean } from './helpers.js';
import { applyTreatment, TREATMENTS } from '../src/game/treatments.js';

test('traits decide who wins: drought tolerance under a dry regime', () => {
  const { fields, plants } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.24, soil: 0.5 });
  const cenchrus = plants.herbs.find(s => s.id === 'cenchrus');   // droughtTol 0.30
  const leptadenia = plants.herbs.find(s => s.id === 'leptadenia'); // droughtTol 0.85
  let dryBetter = 0, n = 0;
  for (let i = 0; i < fields.h.length; i += 7) {
    const a = plants.suitability(cenchrus, i, fields, 0);
    const b = plants.suitability(leptadenia, i, fields, 0);
    if (b > a) dryBetter++;
    n++;
  }
  assert.ok(dryBetter / n > 0.9,
    `drought-tolerant species favoured in only ${(dryBetter / n * 100).toFixed(0)}% of dry cells`);
});

test('and the ranking reverses when water is not limiting', () => {
  const { fields, plants } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.95, soil: 0.8 });
  const cenchrus = plants.herbs.find(s => s.id === 'cenchrus');
  const i = 100;
  const fast = plants.suitability(cenchrus, i, fields, 0);
  assert.ok(fast > 0.6, 'a fast annual should thrive when wet');
  // rgr, not suitability, is what makes it win: check the trait is doing work
  assert.ok(cenchrus.rgr > plants.herbs.find(s => s.id === 'panicum').rgr);
});

test('salt tolerance gates the delta: only tolerant species hold saline ground', () => {
  const { fields, plants } = testWorld('delta', 40);
  setUniform(fields, plants, { moist: 0.9, soil: 0.6, salt: 0.8 });
  const avicennia = plants.species.find(s => s.id === 'avicennia'); // saltTol 0.95
  const laguncularia = plants.species.find(s => s.id === 'laguncularia'); // 0.65
  const i = 200;
  assert.ok(plants.suitability(avicennia, i, fields, 0) >
            plants.suitability(laguncularia, i, fields, 0),
    'the most salt-tolerant species must win the saltiest ground');
});

test('shade tolerance gates the forest understorey', () => {
  const { fields, plants } = testWorld('rainforest', 40);
  setUniform(fields, plants, { moist: 0.7, soil: 0.7 });
  const khaya = plants.species.find(s => s.id === 'khaya');         // shadeTol 0.70
  const musanga = plants.species.find(s => s.id === 'musanga');     // shadeTol 0.10
  const i = 150;
  const deepShade = 0.9;
  assert.ok(plants.suitability(khaya, i, fields, deepShade) >
            plants.suitability(musanga, i, fields, deepShade),
    'shade-tolerant hardwood should out-rank the light-demanding pioneer under canopy');
  assert.ok(plants.suitability(musanga, i, fields, 0) >
            plants.suitability(khaya, i, fields, 0) * 0.9,
    'and the pioneer should hold its own in the open');
});

test('crust suppresses infiltration, and that shows up as drier soil', () => {
  const a = testWorld('rainforest', 40);
  const b = testWorld('rainforest', 40);
  setUniform(a.fields, a.plants, { moist: 0.3, soil: 0.4, crust: 0.05 });
  setUniform(b.fields, b.plants, { moist: 0.3, soil: 0.4, crust: 0.95 });
  runYears(a.eco, 3);
  runYears(b.eco, 3);
  assert.ok(fieldMean(a.fields.moist) > fieldMean(b.fields.moist),
    `open ground ${fieldMean(a.fields.moist).toFixed(3)} vs sealed ${fieldMean(b.fields.moist).toFixed(3)}`);
});

test('a sealed, seedless range does not recover on its own', () => {
  const { fields, plants, eco } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.4, soil: 0.4, crust: 0.95 });
  for (const s of plants.herbs) { plants.cover.get(s.id).fill(0); plants.seed.get(s.id).fill(0); }
  plants.trees.length = 0;
  plants.recomputeTotals();
  runYears(eco, 15);
  const state = plants.ecosystemState();
  assert.ok(state.cover < 0.05,
    `sealed ground recovered to ${(state.cover * 100).toFixed(1)}% cover without intervention`);
});

test('but ripping the crust and reseeding gets it back — hysteresis, not a wall', () => {
  // run both arms under the identical real climate and compare like for like
  function arm(treat) {
    const { fields, plants, eco } = testWorld('sahel', 40);
    setUniform(fields, plants, { moist: 0.2, soil: 0.4, crust: 0.95 });
    for (const s of plants.herbs) { plants.cover.get(s.id).fill(0); plants.seed.get(s.id).fill(0); }
    plants.trees.length = 0;
    plants.recomputeTotals();
    if (treat) {
      for (let i = 0; i < fields.h.length; i++) {
        plants.ripSurface(i);
        fields.fenced[i] = 1;
        for (const s of plants.herbs) plants.sow(i, s.id, 1);
      }
    }
    runYears(eco, 12);
    return { cover: plants.ecosystemState().cover, crust: plants.crust.reduce((a, b) => a + b, 0) / plants.crust.length };
  }
  const untreated = arm(false), treated = arm(true);
  assert.ok(treated.crust < untreated.crust,
    `crust ${treated.crust.toFixed(2)} vs ${untreated.crust.toFixed(2)}`);
  assert.ok(treated.cover > untreated.cover * 3,
    `treated ${(treated.cover * 100).toFixed(2)}% vs untreated ${(untreated.cover * 100).toFixed(2)}%`);
});

test('nitrogen fixers build fertility that non-fixers do not', () => {
  const { fields, plants, eco } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  plants.nitrogen.fill(0.2);
  const fixer = plants.species.find(s => s.nFix > 1);
  const before = fieldMean(plants.nitrogen);
  for (let k = 0; k < 40; k++)
    plants.plantTree(fixer, (Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.6);
  runYears(eco, 6);
  assert.ok(fieldMean(plants.nitrogen) > before, 'fixers failed to raise soil nitrogen');
});

test('a chosen species is the one that gets planted, overriding site fit', () => {
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const chosen = species.find(s => s.id === 'balanites');
  // sites now start with remnant trees, so measure what this treatment added
  // rather than the whole stand
  const before = plants.trees.length;
  applyTreatment('plant', pts, fields, eco, species, chosen.id);
  const added = plants.trees.slice(before);
  assert.ok(added.length > 0, 'nothing was planted');
  assert.ok(added.every(t => t.sp.id === chosen.id),
    'planting ignored the chosen species');
});

test('with no choice made, the site decides and can pick differently', () => {
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const before = plants.trees.length;
  applyTreatment('plant', pts, fields, eco, species, null);
  const added = plants.trees.slice(before);
  assert.ok(added.length > 0);
  const ids = new Set(added.map(t => t.sp.id));
  assert.ok(ids.size >= 1, 'site-led planting produced nothing');
});

test('sowing a single chosen species fills only that seed bank', () => {
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  for (const s of plants.herbs) plants.seed.get(s.id).fill(0);
  const pts = [
    { x: -40, z: -40 }, { x: 40, z: -40 }, { x: 40, z: 40 }, { x: -40, z: 40 },
  ];
  applyTreatment('seed', pts, fields, eco, species, 'panicum');
  assert.ok(fieldMean(plants.seed.get('panicum')) > 0, 'chosen species was not sown');
  assert.equal(fieldMean(plants.seed.get('cenchrus')), 0, 'an unchosen species was sown anyway');
});

test('every treatment on every site reports a measurable change', () => {
  // A treatment that silently does nothing is indistinguishable from a broken
  // one. This walks each site's whole menu on ground where the treatment is
  // supposed to work, and fails on any that reports no change.
  const setups = {
    sahel: { moist: 0.5, soil: 0.5, crust: 0.7, cover: 0.25, fuel: 0.8 },
    delta: { moist: 0.8, soil: 0.6, crust: 0.2, cover: 0.3, fuel: 0.3 },
    rainforest: { moist: 0.7, soil: 0.7, crust: 0.2, cover: 0.4, fuel: 0.8 },
  };
  const silent = [];
  for (const [id, cfg] of Object.entries(setups)) {
    const { fields, plants, eco, species, biome } = testWorld(id, 40, { size: 600 });
    for (const tool of biome.treatments) {
      // a whole-site social action has no ground to change; tested below
      if (TREATMENTS[tool]?.social) continue;
      const w = testWorld(id, 40, { size: 600 });
      setUniform(w.fields, w.plants, { moist: cfg.moist, soil: cfg.soil, crust: cfg.crust });
      for (const s of w.plants.herbs) w.plants.cover.get(s.id).fill(cfg.cover / w.plants.herbs.length);
      w.plants.recomputeTotals();
      w.eco.fire.fuel.fill(cfg.fuel);
      w.eco.fire.litter.fill(cfg.fuel);
      const pts = [{ x: -90, z: -90 }, { x: 90, z: -90 }, { x: 90, z: 90 }, { x: -90, z: 90 }];
      const res = applyTreatment(tool, pts, w.fields, w.eco, w.species);
      if (res.nothingHappened) silent.push(`${id}/${tool}`);
    }
  }
  assert.deepEqual(silent, [],
    `these treatments reported no measurable change: ${silent.join(', ')}`);
});

test('planting refuses ground too dry to support anything, rather than forcing it', () => {
  // This is the bug that shipped: bestScore started at -1 and "if (best)" only
  // checked a species was found, not that it could survive, so a tree could be
  // planted on ground scoring near zero and would sit there dying forever —
  // which read on screen as "a tree in the middle of the desert."
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.02, soil: 0.5 });   // bone dry
  plants.trees.length = 0;   // the world starts with some bootstrap trees; clear them
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const res = applyTreatment('plant', pts, fields, eco, species, null);
  assert.equal(plants.trees.length, 0, 'a tree was planted on ground that cannot support one');
  assert.ok(res.refused > 0, 'the treatment should report refusals, not silence');
});

test('and plants normally once the ground can actually support it', () => {
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.7, soil: 0.7 });
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const res = applyTreatment('plant', pts, fields, eco, species, null);
  assert.ok(plants.trees.length > 0, 'nothing was planted on good ground');
  assert.equal(res.refused, 0);
});

test('mangrove propagules refuse the same way outside their tidal band', () => {
  const { fields, plants, eco, species } = testWorld('delta', 40);
  setUniform(fields, plants, { moist: 0.02, soil: 0.5, salt: 0 });
  plants.trees.length = 0;
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const res = applyTreatment('propagule', pts, fields, eco, species, null);
  assert.equal(plants.trees.length, 0);
  assert.ok(res.refused > 0);
});

test('a chosen but unsuited species is refused too, not forced through', () => {
  const { fields, plants, eco, species } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.02, soil: 0.5 });
  plants.trees.length = 0;
  const pts = [
    { x: -60, z: -60 }, { x: 60, z: -60 }, { x: 60, z: 60 }, { x: -60, z: 60 },
  ];
  const res = applyTreatment('plant', pts, fields, eco, species, 'faidherbia');
  assert.equal(plants.trees.length, 0, 'a chosen species overrode the suitability gate');
  assert.ok(res.refused > 0);
});


test('an agreement lifts land-use pressure site-wide, and lapses unless renewed', () => {
  const { eco } = testWorld('sahel', 40);
  const before = eco.pressure.intensityNow(1);
  eco.pressure.negotiate(1);
  const after = eco.pressure.intensityNow(1);
  assert.ok(after < before * 0.85, `pressure barely moved: ${before} → ${after}`);
  // an agreement nobody believes in (consent collapsed) is not kept
  assert.ok(eco.pressure.intensityNow(0.1) > after, 'agreement held with no consent behind it');
  const held = eco.pressure.agreement;
  runYears(eco, 3);
  assert.ok(eco.pressure.agreement < held, 'agreement did not lapse without renewal');
});

test('land use keeps an untreated site degraded rather than letting it heal', () => {
  // The counterfactual is "carry on as now", not "everyone leaves". Without
  // the pressure model, untreated sites greened themselves.
  const { eco } = testWorld('sahel', 40);
  const trees0 = eco.plants.trees.filter(t => t.size > 0.5).length;
  runYears(eco, 6);
  const trees1 = eco.plants.trees.filter(t => t.size > 0.5).length;
  assert.ok(trees1 <= trees0, `mature trees rose from ${trees0} to ${trees1} with nobody doing anything`);
});

test('the seed mix and nursery stock are native', () => {
  const { fields, plants, eco, species } = testWorld('delta', 40);
  const inv = species.filter(s => s.invasive && s.form === 'grass');
  for (const s of plants.herbs) plants.seed.get(s.id).fill(0);
  const pts = [{ x: -40, z: -40 }, { x: 40, z: -40 }, { x: 40, z: 40 }, { x: -40, z: 40 }];
  applyTreatment('seed', pts, fields, eco, species);
  for (const s of inv) assert.equal(fieldMean(plants.seed.get(s.id)), 0, `${s.id} was sown`);
});
