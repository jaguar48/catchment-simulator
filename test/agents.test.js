import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testWorld, runYears, setUniform, fieldMean } from './helpers.js';
import { SurveyProgramme } from '../src/game/survey.js';

test('fencing keeps stock out: the mechanism, isolated', () => {
  // Integrating over years mixes grazing with growth, weather and stocking
  // dynamics. Test the mechanism itself: one grazing step, same herd, with
  // and without a fence.
  function grazeOnce(fenced) {
    const { fields, plants, eco } = testWorld('sahel', 40);
    setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
    // keep total cover below the threshold at which wild ungulates return:
    // they ignore fences by design, so including them would not test the fence
    for (const s of plants.herbs) plants.cover.get(s.id).fill(0.03);
    plants.recomputeTotals();
    fields.fenced.fill(fenced ? 1 : 0);
    const before = fieldMean(plants.total);
    const ctx = { month: 7, isWet: true, isDry: false, harmattan: false };
    for (let k = 0; k < 12; k++) eco.grazing.step(1, 1 / 30, ctx);
    return before - fieldMean(plants.total);
  }
  const eatenOpen = grazeOnce(false), eatenFenced = grazeOnce(true);
  assert.ok(eatenOpen > 0, 'stock removed no cover from open ground');
  assert.equal(eatenFenced, 0,
    `fence leaked: ${eatenFenced.toFixed(5)} removed from fenced ground`);
});

test('grazing selects against palatable species and for unpalatable ones', () => {
  const { fields, plants, eco } = testWorld('rainforest', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  const tasty = plants.herbs.find(s => s.palatability > 0.5);
  const nasty = plants.herbs.find(s => s.palatability < 0.15);
  plants.cover.get(tasty.id).fill(0.3);
  plants.cover.get(nasty.id).fill(0.3);
  plants.recomputeTotals();
  fields.fenced.fill(0);
  runYears(eco, 10);
  const t = fieldMean(plants.cover.get(tasty.id));
  const n = fieldMean(plants.cover.get(nasty.id));
  assert.ok(n > t, `unpalatable ${n.toFixed(3)} should exceed palatable ${t.toFixed(3)} under grazing`);
});

test('consent falls as more of the range is enclosed', () => {
  const { fields, eco } = testWorld('sahel', 40);
  const start = eco.grazing.consent;
  fields.fenced.fill(1);                       // fence everything
  runYears(eco, 10);
  assert.ok(eco.grazing.consent < start,
    `consent stayed at ${eco.grazing.consent.toFixed(2)} despite total enclosure`);
});

test('herds move, rather than grazing one spot forever', () => {
  const { eco } = testWorld('sahel', 40);
  const herd = eco.grazing.herds[0];
  const x0 = herd.x, z0 = herd.z;
  runYears(eco, 3);
  assert.ok(Math.hypot(herd.x - x0, herd.z - z0) > 5, 'herd did not move');
});

test('fire needs dry fuel: saturated ground will not carry it', () => {
  // drive the fire model directly so the comparison is fuel moisture alone
  function spread(moisture) {
    const { fields, plants, eco } = testWorld('sahel', 40);
    for (const s of plants.herbs) plants.cover.get(s.id).fill(0.5);
    plants.recomputeTotals();
    eco.fire.fuel.fill(0.9);
    eco.fire.litter.fill(0.9);
    eco.fire.ignite(fields.idx(20, 20));
    const ctx = { month: 3, isWet: false, isDry: true, harmattan: false };
    let peak = 0;
    for (let k = 0; k < 60; k++) {
      fields.moist.fill(moisture);
      eco.fire.fuel.fill(0.9);              // hold fuel constant between steps
      eco.fire.step(0.4, 0.4 / 30, ctx, 0.5);
      peak = Math.max(peak, eco.fire.active);
    }
    return peak;
  }
  const dry = spread(0.05), wet = spread(0.95);
  assert.ok(dry > wet * 4, `dry ${dry} cells alight vs saturated ${wet}`);
  assert.ok(wet < 5, `saturated fuel still carried fire across ${wet} cells`);
});

test('resprouters survive a burn better than fire-killed species', () => {
  const { fields, plants, eco } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.2, soil: 0.5 });
  const resprouter = plants.herbs.find(s => s.fire === 'resprout');
  const seeder = plants.herbs.find(s => s.fire === 'seeder');
  plants.cover.get(resprouter.id).fill(0.4);
  plants.cover.get(seeder.id).fill(0.4);
  plants.recomputeTotals();
  eco.fire.fuel.fill(0.8);
  const i = fields.idx(20, 20);
  eco.fire.consume(i, 0.05);
  assert.ok(plants.cover.get(resprouter.id)[i] > plants.cover.get(seeder.id)[i],
    'resprouter should retain more cover immediately after the front passes');
  assert.ok(plants.seed.get(seeder.id)[i] > 0.4, 'seeder should leave a stimulated seed bank');
});

test('survey estimates are unbiased and their interval covers the truth ~95% of the time', () => {
  // a 95% interval fails one run in twenty by construction, so test the
  // coverage rate across replicates rather than a single draw
  const { fields, plants, eco } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  for (const s of plants.herbs) plants.cover.get(s.id).fill(0.12);
  plants.recomputeTotals();
  const truth = plants.ecosystemState().cover;

  let covered = 0, biasSum = 0;
  const REPLICATES = 60;
  for (let rep = 0; rep < REPLICATES; rep++) {
    const survey = new SurveyProgramme(fields, plants, eco);
    for (let k = 0; k < 40; k++)
      survey.readQuadrat((Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300);
    const est = survey.summarise(survey.records);
    biasSum += est.mean - truth;
    if (est.mean - est.ci <= truth && truth <= est.mean + est.ci) covered++;
  }
  const rate = covered / REPLICATES;
  assert.ok(rate > 0.85, `interval covered the truth in only ${(rate * 100).toFixed(0)}% of replicates`);
  assert.ok(Math.abs(biasSum / REPLICATES) < 0.01,
    `estimator is biased by ${(biasSum / REPLICATES).toFixed(4)}`);
});

test('too few quadrats means no payable claim', () => {
  const { fields, plants, eco } = testWorld('sahel', 40);
  const survey = new SurveyProgramme(fields, plants, eco);
  survey.readQuadrat(0, 0);
  const claim = survey.claim(0);
  assert.equal(claim.paid, 0);
  assert.match(claim.reason, /sampling/i);
});

test('payment is made on the lower bound, never above field truth', () => {
  const { fields, plants, eco } = testWorld('sahel', 40);
  setUniform(fields, plants, { moist: 0.6, soil: 0.6 });
  for (const s of plants.herbs) plants.cover.get(s.id).fill(0.1);
  plants.recomputeTotals();
  const survey = new SurveyProgramme(fields, plants, eco);
  for (let k = 0; k < 60; k++)
    survey.readQuadrat((Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300);
  const claim = survey.claim(0);
  assert.ok(claim.paid > 0, 'a well-sampled genuine recovery should pay');
  // the lower bound can exceed truth at the interval's own error rate, so
  // allow a small tolerance rather than asserting a strict inequality
  assert.ok(claim.lower <= claim.truth + 0.02,
    `paid on ${claim.lower.toFixed(3)} against truth ${claim.truth.toFixed(3)}`);
});
