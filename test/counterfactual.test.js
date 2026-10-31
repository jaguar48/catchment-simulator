import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testWorld, runYears, fieldMean } from './helpers.js';
import { Counterfactual } from '../src/sim/counterfactual.js';
import { applyTreatment } from '../src/game/treatments.js';

// ════════════════════════════════════════════════════════════════════════════
//  THE SHADOW RUN
//  The counterfactual is the only honest score in the game, so it has to be a
//  genuine independent copy: same terrain, same weather, no intervention, and
//  no shared state that would let the treated run leak into it.
// ════════════════════════════════════════════════════════════════════════════

test('a cloned field set carries every array the original has', () => {
  const { fields } = testWorld('sahel', 32);
  const copy = fields.clone();
  const arrays = Object.entries(fields).filter(([, v]) => ArrayBuffer.isView(v));
  assert.ok(arrays.length > 10, 'expected a substantial field set to test against');
  for (const [key, value] of arrays) {
    assert.ok(ArrayBuffer.isView(copy[key]), `clone is missing the ${key} array`);
    assert.equal(copy[key].length, value.length, `${key} has the wrong length`);
    assert.equal(copy[key].constructor, value.constructor, `${key} changed type`);
  }
});

test('and owns them: writing to the copy never touches the original', () => {
  const { fields } = testWorld('sahel', 32);
  const copy = fields.clone();
  for (const [key, value] of Object.entries(fields)) {
    if (!ArrayBuffer.isView(value)) continue;
    assert.notEqual(copy[key], value, `${key} is shared by reference, not copied`);
  }
  copy.soil.fill(1.4);
  copy.fenced.fill(1);
  assert.notEqual(fieldMean(fields.soil), 1.4, 'writing the clone changed the original');
  assert.equal(fields.fenced[0], 0, 'the original exclosure map was modified');
});

test('the shadow steps without reaching for a field it does not have', () => {
  const { fields, biome, species } = testWorld('sahel', 32);
  const shadow = new Counterfactual(biome, species, fields);
  // this is what crashed: a field added to Fields but missed by a hand-written
  // clone surfaces as an undefined index deep inside the hydrology
  assert.doesNotThrow(() => {
    let t = 0;
    for (let i = 0; i < 40; i++) { t += 0.6; shadow.step(0.6, t); }
  });
  assert.ok(Number.isFinite(shadow.stats.cover), 'shadow produced no usable cover figure');
});

test('treating the real site does not change the untreated shadow', () => {
  const { fields, eco, biome, species } = testWorld('sahel', 32);
  const shadow = new Counterfactual(biome, species, fields);

  const beforeShadowSoil = fieldMean(shadow.fields.soil);
  const pts = [
    { x: -80, z: -80 }, { x: 80, z: -80 }, { x: 80, z: 80 }, { x: -80, z: 80 },
  ];
  applyTreatment('pond', pts, fields, eco, species);   // reshapes the terrain
  applyTreatment('fence', pts, fields, eco, species);

  assert.equal(fieldMean(shadow.fields.soil), beforeShadowSoil,
    'treatment leaked into the counterfactual');
  assert.equal(shadow.fields.fenced[shadow.fields.idx(16, 16)], 0,
    'the shadow site was fenced by the real one');
});

test('and after a decade the two runs give different answers', () => {
  const { fields, plants, eco, biome, species } = testWorld('sahel', 32);
  const shadow = new Counterfactual(biome, species, fields);

  // a real intervention on the treated side only
  for (let i = 0; i < fields.h.length; i++) {
    plants.ripSurface(i);
    fields.fenced[i] = 1;
    for (const s of plants.herbs) plants.sow(i, s.id, 1);
  }

  let t = 0;
  const dt = 30 / 24;
  for (let i = 0; i < 24 * 10; i++) {
    t += dt;
    eco.step(dt, t);
    shadow.step(dt, t);
  }

  assert.ok(Number.isFinite(shadow.stats.cover));
  assert.ok(eco.stats.cover > shadow.stats.cover,
    `treated ${(eco.stats.cover * 100).toFixed(2)}% did not beat ` +
    `untreated ${(shadow.stats.cover * 100).toFixed(2)}%`);
});
