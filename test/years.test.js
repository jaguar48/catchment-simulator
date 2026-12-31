import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testWorld } from './helpers.js';
import { outlook, tercileOf, DECISIONS, pickDecision, verdict, affordable } from '../src/game/years.js';
import { TREATMENTS } from '../src/game/treatments.js';

// ════════════════════════════════════════════════════════════════════════════
//  THE YEAR LOOP
// ════════════════════════════════════════════════════════════════════════════

test('the outlook adds up to 100% and leans the right way about seven years in ten', () => {
  let right = 0, n = 0;
  for (const ratio of [0.4, 0.6, 0.8, 0.95, 1.0, 1.1, 1.3, 1.6]) {
    for (let y = 0; y < 60; y++) {
      const o = outlook({ ratio }, `test:${ratio}:${y}`);
      const sum = o.probs.below + o.probs.near + o.probs.above;
      assert.equal(sum, 100);
      assert.ok(o.probs[o.lead] >= Math.max(o.probs.below, o.probs.near, o.probs.above));
      // never leans straight past the truth to the far category
      const truth = tercileOf(ratio);
      if (truth !== 'near') assert.notEqual(o.lead, truth === 'below' ? 'above' : 'below');
      if (o.lead === truth) right++;
      n++;
    }
  }
  assert.ok(right / n > 0.6 && right / n < 0.82, `outlook right ${Math.round(right / n * 100)}% of the time`);
});

test('the outlook is the same every time for the same year', () => {
  const a = outlook({ ratio: 0.7 }, 'sahel:today:4');
  const b = outlook({ ratio: 0.7 }, 'sahel:today:4');
  assert.deepEqual(a, b);
});

test('a year’s rain is reported against the normal the model uses', () => {
  const { eco } = testWorld('sahel', 32);
  for (let y = 0; y < 12; y++) {
    const r = eco.yearRain(y);
    assert.ok(r.mm >= 0 && r.normal > 0);
    assert.ok(Math.abs(r.ratio - r.mm / r.normal) < 0.01);
    // the synthetic drought cycle only ever takes rain away
    assert.ok(r.ratio <= 1.001, `year ${y}: ${r.ratio}`);
  }
});

test('every decision has two choices with costs in the game’s resources', () => {
  const keys = ['funds', 'water', 'seed', 'labour'];
  for (const d of DECISIONS) {
    assert.equal(d.choices.length, 2, d.id);
    for (const c of d.choices) for (const k of Object.keys(c.cost)) assert.ok(keys.includes(k), `${d.id}: ${k}`);
  }
});

test('decisions change the game, and never repeat two years running', () => {
  const { biome, eco } = testWorld('sahel', 32);
  const state = { funds: 500, water: 40, seed: 30, labour: 60 };
  const survey = { credibility: 0.8, currentEstimate: () => ({ n: 10, mean: 0.3, ci: 0.05 }) };
  const shadow = { stats: { cover: 0.05 } };
  eco.stats.cover = 0.3;
  const ctx = { biome, eco, shadow, survey, state, year: 4, outlook: { lead: 'below', probs: { below: 55, near: 30, above: 15 } } };
  // the survey choice pays on solid sampling
  const funder = DECISIONS.find(d => d.id === 'funder');
  const before = state.funds;
  funder.choices[1].apply(ctx);
  assert.ok(state.funds > before);
  // a fire watch lowers the fire risk for the year
  DECISIONS.find(d => d.id === 'firewatch').choices[0].apply(ctx);
  assert.equal(eco.fire.watch, 1);
  for (let y = 0; y < 40; y++) {
    const d = pickDecision({ ...ctx, year: y + 2 }, 'funder', `x:${y}`);
    if (d) assert.notEqual(d.id, 'funder');
  }
  assert.ok(affordable({ funds: 100 }, state));
  assert.ok(!affordable({ funds: 1e6 }, state));
});

test('the year verdict names the weather', () => {
  const base = { rain: { ratio: 1 }, fires: 0, cold: false, start: {}, end: {} };
  assert.equal(verdict({ ...base, rain: { ratio: 0.5 } }), 'The rains failed');
  assert.equal(verdict({ ...base, rain: { ratio: 0.8 } }), 'A dry year');
  assert.equal(verdict({ ...base, rain: { ratio: 1.4 } }), 'A wet year');
  assert.equal(verdict({ ...base, fires: 3 }), 'A fire year');
  assert.equal(verdict(base), 'An ordinary year');
});

test('the decision tools exist in the treatment table', () => {
  // decisions test biome.treatments for these ids; a rename would silently
  // stop the decision from ever appearing
  for (const id of ['seed', 'plant', 'propagule', 'firebreak', 'burn']) assert.ok(TREATMENTS[id], id);
});

import { NOTES, QUIZ, quizFor } from '../src/config/fieldNotes.js';
import { GUIDANCE } from '../src/config/guidance.js';

test('every field note has a quiz question with a valid answer', () => {
  for (const n of NOTES) {
    const q = QUIZ[n.id];
    assert.ok(q, `${n.id} has no question`);
    assert.ok(q.answer >= 0 && q.answer < q.options.length, `${n.id}: answer out of range`);
    assert.ok(q.why && q.q);
  }
});

test('the quiz asks about what was found first, and always has three questions', () => {
  const qs = quizFor(['fire', 'snow']);
  assert.deepEqual(qs.map(q => q.id).slice(0, 2), ['fire', 'snow']);
  assert.equal(qs.length, 3);
  assert.equal(quizFor([]).length, 3);
});

test('field notes unlock from what happened on the site', () => {
  const { eco } = testWorld('sahel', 32);
  const sum = { rain: { ratio: 0.6 }, fires: 2, snowPeak: 0, start: { cover: 0.1, matureTrees: 5 },
                end: { cover: 0.14, matureTrees: 7 } };
  const c = { year: 4, sum, stats: eco.stats, eco, applied: new Set(['rip']), samples: 5, biome: {} };
  const found = NOTES.filter(n => n.when(c)).map(n => n.id);
  for (const id of ['outlook', 'drought', 'infiltration', 'succession', 'fire', 'compare', 'sampling', 'trees'])
    assert.ok(found.includes(id), `${id} should unlock`);
  assert.ok(!found.includes('snow'));
});

test('every site advisor has at least one site note', () => {
  for (const [id, g] of Object.entries(GUIDANCE)) assert.ok((g.tips || []).length >= 1, id);
});
