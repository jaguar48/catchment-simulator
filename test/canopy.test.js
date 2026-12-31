import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crownRadius, crownCentre, crownHalfDepth, treeHeight } from '../src/sim/canopy.js';
import { SPECIES_SETS } from '../src/config/species.js';

const TREES = Object.values(SPECIES_SETS).flat().filter(s => s.form === 'tree');

// ════════════════════════════════════════════════════════════════════════════
//  CANOPY PROPORTIONS
//  A crown four times too wide reads as a floating boulder with the trunk
//  buried inside it, and nothing in the simulation objects, because the
//  simulation never looks at the rendered geometry. These pin it to measured
//  reality instead.
// ════════════════════════════════════════════════════════════════════════════

test('crown diameter stays within measured proportions of tree height', () => {
  for (const s of TREES) {
    const h = treeHeight(s, 1);
    const ratio = (crownRadius(s, 1) * 2) / h;
    // open-grown flat-topped savanna trees reach about 1.3; forest emergents
    // are narrower relative to height, around 0.6; spire conifers (fir,
    // spruce, larch) carry a crown only 0.15-0.4 of their height across
    const [lo, hi] = s.crown === 'cone' ? [0.14, 0.45] : [0.5, 1.4];
    assert.ok(ratio > lo && ratio < hi,
      `${s.id}: crown is ${ratio.toFixed(2)}x its height`);
  }
});

test('flat-topped species are broader relative to height than rounded ones', () => {
  const flat = TREES.filter(s => s.crown === 'flat');
  const round = TREES.filter(s => s.crown === 'round');
  const mean = list => list.reduce((a, s) => a + (crownRadius(s, 1) * 2) / treeHeight(s, 1), 0) / list.length;
  assert.ok(mean(flat) > mean(round),
    `flat ${mean(flat).toFixed(2)} should exceed round ${mean(round).toFixed(2)}`);
});

test('the crown sits on the stem: it neither floats nor sinks into the ground', () => {
  for (const s of TREES) {
    for (const size of [0.05, 0.3, 1]) {
      const h = treeHeight(s, size);
      const centre = crownCentre(s, size);
      const half = crownHalfDepth(s, size);
      assert.ok(centre - half < h * 0.75,
        `${s.id} at size ${size}: crown floats above the stem`);
      assert.ok(centre + half < h * 1.12,
        `${s.id} at size ${size}: crown overshoots the tree top`);
      assert.ok(centre - half > -0.5,
        `${s.id} at size ${size}: crown is buried in the ground`);
    }
  }
});

test('a seedling has a small crown and a mature tree a large one', () => {
  for (const s of TREES) {
    const seedling = crownRadius(s, 0.03);
    const mature = crownRadius(s, 1);
    assert.ok(seedling < 1.2, `${s.id}: a germinant has a ${seedling.toFixed(2)} m crown`);
    assert.ok(mature > seedling * 4, `${s.id}: barely grows between seedling and maturity`);
  }
});
